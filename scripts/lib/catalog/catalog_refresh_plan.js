'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { discoverAllProductCatalogs, getProductGenerationMetadata } = require('./product_metadata_manager.js');
const { safeWriteJsonAtomic } = require('../system/fs_compat.js');
const { resolveOwnedCatalogPath, collectDeclaredCatalogScopes } = require('./catalog_hierarchy');
const ROOT = path.resolve(__dirname, '../../..');
const normalize = text => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function loadProductDefinitions() {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/config/notebooks.json'), 'utf8'));
  const cmapPath = path.join(ROOT, 'scripts/config/chassis_map.json');
  const aliasMap = new Map();
  if (fs.existsSync(cmapPath)) {
    const cmap = JSON.parse(fs.readFileSync(cmapPath, 'utf8'));
    for (const group of Object.values(cmap.chassis_base_skus_by_family_gen || {})) {
      if (!group?.catalogProductId || !group?.skus) continue;
      if (!aliasMap.has(group.catalogProductId)) aliasMap.set(group.catalogProductId, new Set());
      for (const sku of Object.keys(group.skus)) aliasMap.get(group.catalogProductId).add(sku);
    }
  }
  return Object.entries(cfg.notebooks).map(([product, entry]) => {
    const extraAliases = aliasMap.has(product) ? [...aliasMap.get(product)] : [];
    return {
      product, vendor: entry.vendor || 'HPE',
      baseSku: entry.baseSku || null,
      skuAliases: [...new Set([entry.baseSku, ...extraAliases].filter(Boolean))],
      parentProductId: entry.parentProductId, captureViaParent: entry.captureViaParent === true,
      requireExactOcaBase: entry.requireExactOcaBase === true || entry.captureViaParent === true
    };
  });
}

function matchExplicitProduct(text, definitions) {
  const exact = normalize(text);
  return definitions.filter(entry =>
    normalize(entry.product) === exact ||
    (entry.baseSku && normalize(entry.baseSku) === exact) ||
    (Array.isArray(entry.skuAliases) && entry.skuAliases.some(alias => normalize(alias) === exact))
  ).map(entry => entry.product);
}

function _isSharedOptionComponentRow(baseSku, description) {
  if (!baseSku) return false;
  const desc = String(description || '');
  if (/\b(?:configure[ -]+to[ -]+order|\bcto\b\s+(?:server|frame|enclosure|chassis|array)|(?:server|frame)\s+cto)\b/i.test(desc)) return false;
  return /\b(?:enablement\s+kit|cable\s+kit|heat\s*sink\s+kit|fan\s+kit|rail\s+.*kit|drive\s+cage|cage\s+kit|riser(?:\s+enablement)?\s+kit|backplane\s+kit|fio\s+(?:kit|enablement|setting)|adapter|controller|transceiver|memory|ssd|hdd|power\s+supply|battery|heatsink)\b/i.test(desc);
}

function findProducts(text, definitions) {
  const canonical = String(text || '').replace(/_/g, ' ');
  return definitions.filter(entry => {
    const tokens = entry.product.split('_').map(token => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const exact = new RegExp(`(^|[^a-z0-9])${tokens.join('[\\s_-]+')}([^a-z0-9]|$)`, 'i');
    if (exact.test(canonical)) return true;
    if (entry.baseSku && new RegExp(`(^|[^a-z0-9])${entry.baseSku}([^a-z0-9]|$)`, 'i').test(canonical)) return true;
    const parsed = require('./product_meta.js').parseProductMeta(canonical);
    return normalize(parsed.cleanName) === normalize(entry.product);
  }).map(entry => entry.product);
}

function getSheetLayout(rows) {
  const header = rows.findIndex(row => row.some(cell => ['product', 'productnumber', 'partnumber', 'sku'].includes(normalize(cell)))
    && row.some(cell => ['description', 'productdescription'].includes(normalize(cell))));
  const columns = (rows[header] || []).map(normalize);
  return {
    header,
    sku: columns.findIndex(cell => ['product', 'productnumber', 'partnumber', 'sku'].includes(cell)),
    description: columns.findIndex(cell => ['description', 'productdescription'].includes(cell)),
    owner: columns.indexOf('configname'),
    isSummary: header === -1 && rows.some(row => {
      const names = row.map(normalize);
      return names.includes('category') && names.includes('categorylistpriceusd') && names.includes('totallistpriceusd');
    })
  };
}

function isUnmappedBase(row, layout) {
  const sku = String(layout.sku >= 0 ? row[layout.sku] ?? '' : '').trim();
  const baseSku = sku.split(/\s+/)[0];
  const description = String(layout.description >= 0 ? row[layout.description] ?? '' : row.join(' '));
  if (_isSharedOptionComponentRow(baseSku, description)) return false;
  if (/\b(?:(?:cto|configure[ -]+to[ -]+order)\s+(?:server|base|frame|rack|enclosure|chassis|compute module)|(?:DL|ML|RL)\s*\d{3}[a-z]?\b.*\bGen\s*\d+|poweredge|cisco\s+ucs)\b/i.test(description)) return true;
  const ownerLabel = String(row[layout.owner] || '');
  const owner = ownerLabel.replace(/\s*#\d+\s*$/, '');
  return Boolean(owner && normalize(description).endsWith(normalize(owner)) &&
    (/\s#\d+\s*$/.test(ownerLabel) || /\b(?:frame link module|(?:fibre|fiber) channel module|compute module|interconnect module|virtual connect)\b/i.test(owner)));
}

function inspectWorkbookSheet(name, inputRows, definitions, add, unresolved, explicitProducts) {
  const layout = getSheetLayout(inputRows);
  const ignored = layout.isSummary || require('../boq/boq_parser.js').isNonBomSheet(name);
  const products = new Set();
  if (!ignored) inputRows.forEach((row, index) => {
    if (index <= layout.header) return;
    const sku = String(row[layout.sku] || '').trim();
    const origin = { source: 'WORKBOOK', sheet: name, row: index + 1 };
    const baseSku = sku.split(/\s+/)[0];
    const exact = baseSku ? matchExplicitProduct(baseSku, definitions) : [];
    if (exact.length > 1) {
      unresolved.push({ ...origin, sku: baseSku, products: exact, reason: 'AMBIGUOUS_EXACT_BASE_SKU' });
      return;
    }
    const description = layout.description >= 0 ? row[layout.description] : row.join(' ');
    const eligibleDefinitions = baseSku ? definitions.filter(entry => !entry.requireExactOcaBase) : definitions;
    const inferred = (exact.length || _isSharedOptionComponentRow(baseSku, description)) ? [] : findProducts(description, eligibleDefinitions);
    const matches = exact.length ? add(baseSku, origin, true) : inferred.flatMap(product => add(product, origin, true));
    matches.forEach(product => products.add(product));
    if (!matches.length && isUnmappedBase(row, layout)) {
      unresolved.push({ ...origin, sku: sku || null, reason: 'UNRESOLVED_BASE_PRODUCT' });
    }
  });
  if (!ignored && inputRows.length && !products.size && !explicitProducts) {
    unresolved.push({ sheet: name, reason: 'NO_EXACT_PRODUCT_IN_SHEET' });
  }
  return { name, rows: inputRows.length, status: ignored ? 'NON_BOM_SHEET' : 'INSPECTED', products: [...products] };
}

function expandOwnedRefreshScopes(rows, unresolved, definitions, { includeOwned, declaredScopes }) {
  const registry = Object.fromEntries(definitions.map(definition => [definition.product, definition]));
  const selected = new Set(rows.map(row => row.product));
  if (includeOwned) {
    for (const product of selected) {
      const children = new Set(definitions.filter(entry => entry.parentProductId === product).map(entry => entry.product));
      for (const [id, scope] of declaredScopes) if (scope.parentProductId === product) children.add(id);
      for (const child of children) {
        if (selected.has(child)) continue;
        if (!registry[child] || declaredScopes.get(child)?.declarationIssue) {
          unresolved.push({ product: child, parentProduct: product, reason: 'UNRESOLVED_OWNED_SCOPE' });
          continue;
        }
        selected.add(child);
        rows.push({ product: child, parentProduct: product, source: 'OWNED_DESCENDANT' });
      }
    }
  }
  const ordered = new Map();
  for (const product of selected) {
    try {
      const path = registry[product]?.captureViaParent ? resolveOwnedCatalogPath(product, registry) : [];
      for (const [index, entry] of path.entries()) {
        const scopePath = path.slice(0, index + 1).map(({ productId, baseSku }) => ({ productId, baseSku }));
        if (!selected.has(entry.productId) && !ordered.has(entry.productId)) rows.push({ product: entry.productId, source: 'OWNERSHIP_ANCESTOR' });
        ordered.set(entry.productId, scopePath);
      }
      if (!ordered.has(product)) ordered.set(product, null);
    } catch (error) { unresolved.push({ product, reason: 'INVALID_CATALOG_OWNERSHIP', detail: error.message }); }
  }
  return ordered;
}

function refreshTask(product, scopePath, { identity, current, audit, vendor, force, origins }) {
  const supported = normalize(vendor) === 'hpe' && normalize(identity.vendor) === 'hpe';
  const inventoryUnverified = audit?.coverageIssues?.some(issue => issue.startsWith('OWNED_MENU_INVENTORY_UNVERIFIED:'));
  const captureNeeded = force || current.needsResync || inventoryUnverified || (audit && audit.captureStatus !== 'VERIFIED');
  const publishNeeded = current.notebook?.syncState !== 'VERIFIED' || !current.notebook?.catalogMatches || (audit && audit.publishedCaptureMatches !== true);
  const action = !supported ? 'UNSUPPORTED_VENDOR' : captureNeeded ? (current.exists ? 'REFRESH' : 'FIRST_CAPTURE') : publishNeeded ? 'SYNC_ONLY' : 'REUSE';
  return { product, vendor: identity.vendor, action, capturedAt: current.scrapeTimestamp || null,
    catalogSha256: current.catalogSha256 || null, ...(scopePath ? { scopePath } : {}), origins };
}

function buildRefreshPlan({ products = [], filePath = null, query = null, vendor = 'HPE', force = false, includeOwned = false,
  definitions = loadProductDefinitions(), metadata = getProductGenerationMetadata,
  declaredScopes = collectDeclaredCatalogScopes(require('../../config/chassis_map.json').chassis_base_skus_by_family_gen) } = {}) {
  const discovered = discoverAllProductCatalogs();
  const rows = [];
  const unresolved = [];
  const sheets = [];
  const add = (text, origin, explicit = false) => {
    const matches = explicit ? matchExplicitProduct(text, definitions) : findProducts(text, definitions);
    if (!matches.length && explicit) unresolved.push({ ...origin, reason: 'EXACT_PRODUCT_MAPPING_REQUIRED', requested: text });
    if (explicit && matches.length > 1) {
      unresolved.push({ ...origin, reason: 'AMBIGUOUS_EXACT_BASE_SKU', requested: text, products: matches });
      return [];
    }
    for (const product of matches) rows.push({ ...origin, product });
    return matches;
  };
  for (const product of products) add(product, { source: 'EXPLICIT_PRODUCT' }, true);
  if (query && !add(query, { source: 'QUERY' }).length) unresolved.push({ source: 'QUERY', reason: 'EXACT_PRODUCT_MAPPING_REQUIRED' });
  if (filePath) {
    const xlsx = require('xlsx-js-style');
    const wb = xlsx.readFile(filePath);
    for (const name of wb.SheetNames) {
      const inputRows = xlsx.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '' });
      sheets.push(inspectWorkbookSheet(name, inputRows, definitions, add, unresolved, products.length > 0));
    }
  }
  const scopes = expandOwnedRefreshScopes(rows, unresolved, definitions, { includeOwned, declaredScopes });
  const coverage = metadata === getProductGenerationMetadata ? require('./catalog_portfolio').getCatalogPortfolioCoverage() : [];
  const coverageByProduct = new Map(coverage.map(item => [item.product, item]));
  const tasks = [...scopes].map(([product, scopePath]) => {
    const identity = definitions.find(entry => entry.product === product);
    const current = metadata(product, discovered);
    const audit = coverageByProduct.get(product);
    if (includeOwned) for (const issue of audit?.coverageIssues || []) {
      if (/OBSERVED_OWNED_SKU|OBSERVED_MENU_WITHOUT_BASE_SKU|OWNED_SCOPE_REGISTRY_MISMATCH/.test(issue)) unresolved.push({ product, reason: issue });
    }
    return refreshTask(product, scopePath, { identity, current, audit, vendor, force, origins: rows.filter(row => row.product === product) });
  });
  return { schemaVersion: 1, createdAt: new Date().toISOString(), vendor, sheets, tasks, unresolved,
    ready: tasks.length > 0 && !unresolved.length && tasks.every(task => task.action !== 'UNSUPPORTED_VENDOR') };
}

function verifyRefreshResult(product, metadata) {
  const after = metadata(product);
  const audit = metadata === getProductGenerationMetadata ? require('./catalog_portfolio').getCatalogPortfolioCoverage().find(item => item.product === product) : null;
  if (after.needsResync || after.notebook?.syncState !== 'VERIFIED' || !after.notebook?.catalogMatches ||
      (audit && (audit.coverageIssues.length || audit.publishedCaptureMatches !== true))) {
    throw new Error('Post-run freshness or cloud fingerprint verification incomplete');
  }
  return after;
}

// Sequential on purpose: the authenticated OCA browser is one mutable session.
function executeRefreshPlan(plan, { run = execFileSync, metadata = getProductGenerationMetadata } = {}) {
  if (!plan.ready) throw new Error('CATALOG_PLAN_UNRESOLVED: See exact product/vendor/sheet gaps in the plan');
  const results = [];
  for (const task of plan.tasks) {
    if (task.action === 'REUSE') {
      try { verifyRefreshResult(task.product, metadata); results.push({ ...task, status: 'REUSED' }); }
      catch (error) { results.push({ ...task, status: 'FAILED', error: error.message }); break; }
      continue;
    }
    const dir = path.join(ROOT, 'outputs', 'history', 'catalog_refresh_runs');
    fs.mkdirSync(dir, { recursive: true });
    const id = `${Date.now()}-${process.pid}-${task.product}`;
    const logPath = path.join(dir, `${id}.log`);
    const fd = fs.openSync(logPath, 'w');
    const args = task.action === 'SYNC_ONLY'
      ? [path.join(ROOT, 'scripts/lib/sync/knowledge_sync.js'), '--chassis', task.product, '--auto-upload-nlm', '--confirm-source-retirement']
      : [path.join(ROOT, 'scripts/scrapers/scrape_oca_solution.js'), '--chassis', task.product, '--confirm-source-retirement'];
    let result;
    try {
      run(process.execPath, args, { cwd: ROOT, stdio: ['ignore', fd, fd], timeout: 45 * 60 * 1000, windowsHide: true });
      const after = verifyRefreshResult(task.product, metadata);
      result = { ...task, status: 'VERIFIED', logPath, capturedAt: after.scrapeTimestamp, catalogSha256: after.catalogSha256 };
    } catch (error) {
      result = { ...task, status: 'FAILED', logPath, error: error.message };
    } finally { fs.closeSync(fd); }
    safeWriteJsonAtomic(path.join(dir, `${id}.json`), result);
    results.push(result);
    if (result.status === 'FAILED') break;
  }
  return { success: results.length === plan.tasks.length && results.every(result => result.status !== 'FAILED'), results };
}
module.exports = { buildRefreshPlan, executeRefreshPlan, findProducts };
