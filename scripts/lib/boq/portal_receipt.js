'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { outputQuantities } = require('./configuration_context');

const normalizeSku = value => String(value || '').trim().toUpperCase().replace(/\s+/g, '#');
const parsePrice = value => /^\d+(?:,\d{3})*(?:\.\d+)?$/.test(String(value ?? '').trim()) ? Number(String(value).replace(/,/g, '')) : NaN;
const canonicalScope = scope => JSON.stringify(scope, (_key, value) => value && typeof value === 'object' && !Array.isArray(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);

function parsePortalClicSummary(text = '') {
  const match = String(text).match(/Overall Status:\s*([^\r\n]+?)\s+Unbuildables\s*:?\s*(\d+)\s+Errors\s*:?\s*(\d+)\s+Warnings\s*:?\s*(\d+)\s+Process control\s*:?\s*(\d+)\b/i);
  if (!match) return null;
  const [, status, unbuildables, errors, warnings, processControl] = match;
  const ruleIds = [...new Set([...String(text).matchAll(/\bRule(?:\s+(?:ID|Number)|\s*#)\s*:?\s*(\d{6,12})\b/gi)].map(row => row[1]))];
  return { status: status.trim().toUpperCase(), unbuildables: Number(unbuildables), errors: Number(errors),
    warnings: Number(warnings), processControl: Number(processControl), ruleIds };
}

function serializeManifest(rows) {
  const totals = new Map();
  for (const row of rows) {
    const sku = normalizeSku(row.sku || row['Product #']);
    const rawQuantity = row.quantity ?? row.qty;
    const quantity = Number(rawQuantity);
    if (!sku || !['number', 'string'].includes(typeof rawQuantity) || !Number.isSafeInteger(quantity) || quantity <= 0) throw new Error('Invalid portal manifest row');
    const total = (totals.get(sku) || 0) + quantity;
    if (!Number.isSafeInteger(total)) throw new Error('Invalid portal manifest total');
    totals.set(sku, total);
  }
  return JSON.stringify([...totals].sort(([a], [b]) => a.localeCompare(b)));
}

function _verifyReceiptTimestampsAndStatus(bom, check) {
  const times = [Date.parse(bom.capturedAt), Date.parse(check.capturedAt)];
  if (times.some(time => !Number.isFinite(time) || time > Date.now() + 60000)) return null;
  if (/partial BOM/i.test(bom.text || '')) return null;
  const summary = parsePortalClicSummary(check.text);
  if (!summary || summary.status !== 'OK' || summary.unbuildables || summary.errors || summary.warnings || summary.processControl) return null;
  if (Math.abs(Date.parse(bom.capturedAt) - Date.parse(check.capturedAt)) > 15 * 60000) return null;
  if (times.some(time => Date.now() - time > 24 * 3600000)) return null;
  return times;
}

function nativeFactoryCompanion(row, parent) {
  const match = row.sku.match(/^(.+)#(0D1|B19)$/);
  if (!match || !parent || match[1] !== parent.sku || row.quantity !== parent.quantity) return false;
  if (row.configurationName !== parent.configurationName || row.depth !== parent.depth + 1 || row.unitPriceUsd !== 0 || row.extendedPriceUsd !== 0) return false;
  return match[2] === 'B19' ? parent.depth === 1 : /^Factory Integrated$/i.test(row.description);
}

function _mapReceiptTableRows(table, h) {
  return table.rows.slice(1).filter(r => r[h.indexOf('Product #')]).map(r => ({
    depth: Number(String(r[h.indexOf('Hierarchy')] || '').match(/^\s*\((\d+)\)\s*$/)?.[1]) || null,
    sku: normalizeSku(r[h.indexOf('Product #')]),
    quantity: Number(r[h.indexOf('Qty')]),
    description: r[h.indexOf('Product Description')],
    configurationName: r[h.indexOf('Config Name')],
    unitPriceUsd: parsePrice(r[h.indexOf('Unit Price (USD)')]),
    extendedPriceUsd: parsePrice(r[h.indexOf('Ext. Price (USD)')])
  }));
}

function _receiptRowsValid(rows) {
  const hasInvalidRow = rows.some(r =>
    !Number.isSafeInteger(r.quantity) ||
    r.quantity <= 0 ||
    !Number.isFinite(r.unitPriceUsd) ||
    !Number.isFinite(r.extendedPriceUsd) ||
    Math.abs(r.quantity * r.unitPriceUsd - r.extendedPriceUsd) > 0.01
  );
  if (hasInvalidRow) return false;
  if (rows.some(row => !String(row.configurationName || '').trim())) return false;
  return new Set(rows.map(row => row.configurationName)).size === 1;
}

function _parseReceiptBomTable(bom, options = {}) {
  const tables = (bom.tables || []).filter(t => t.rows?.length > 1 && t.rows[0].includes('Hierarchy') && t.rows[0].includes('Unit Price (USD)'));
  if (tables.length !== 1) return null;
  const [table] = tables;
  const h = table.rows[0];
  const requiredHeaders = ['Qty', 'Product #', 'Product Description', 'Config Name', 'Unit Price (USD)', 'Ext. Price (USD)'];
  if (!requiredHeaders.every(name => h.includes(name))) return null;

  const rows = _mapReceiptTableRows(table, h);
  if (!rows.length || !_receiptRowsValid(rows)) return null;

  const totalUsd = rows.reduce((sum, row) => sum + row.extendedPriceUsd, 0);
  const displayedTotal = parsePrice((bom.text || '').match(/Solution List Price\s*[⇄\s]*USD\s*([\d,.]+)/)?.[1]);
  if (!Number.isFinite(displayedTotal) || Math.abs(totalUsd - displayedTotal) > 0.01) return null;

  const digest = crypto.createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  const physicalRows = options.foldFactoryCompanions === true ? rows.filter((row, index) => !nativeFactoryCompanion(row, rows[index - 1])) : rows;
  return { rows: physicalRows, totalUsd, nativeRowsSha256: digest };
}

function _verifyReceiptScope(bom, check, rows) {
  const scope = bom.capturedScope;
  if (!scope || !check.capturedScope) return false;
  if (typeof scope.chassis !== 'string' || !scope.chassis.trim()) return false;
  if (typeof scope.baseSku !== 'string' || !scope.baseSku.trim()) return false;
  if (scope.configurationName !== rows[0].configurationName) return false;
  if (!scope.selectors || typeof scope.selectors !== 'object' || Array.isArray(scope.selectors)) return false;

  const selectorsValid = Object.values(scope.selectors).every(
    value => typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))
  );
  if (!selectorsValid) return false;

  if (canonicalScope(scope) !== canonicalScope(check.capturedScope)) return false;
  return rows.some(row => row.sku === normalizeSku(scope.baseSku));
}

/**
 * Read captured vendor evidence. A receipt only applies to the exact complete
 * SKU/quantity manifest and bound scope; it cannot certify a later substitution or another BOM.
 *
 * @param {string} targetDir - Directory containing evidence folder
 * @returns {object|null}
 */
function readPortalReceipt(targetDir) {
  try {
    const bomPath = path.join(targetDir, 'evidence', 'clic_corrected_bom.json');
    const checkPath = path.join(targetDir, 'evidence', 'clic_corrected_configuration.json');
    const bomBytes = fs.readFileSync(bomPath);
    const checkBytes = fs.readFileSync(checkPath);
    const bom = JSON.parse(bomBytes);
    const check = JSON.parse(checkBytes);

    const times = _verifyReceiptTimestampsAndStatus(bom, check);
    if (!times) return null;

    const parsedTable = _parseReceiptBomTable(bom, { foldFactoryCompanions: bom.capturedScope?.foldFactoryCompanions === true });
    if (!parsedTable) return null;
    const { rows, totalUsd } = parsedTable;

    const scopeVerified = _verifyReceiptScope(bom, check, rows);
    const scope = bom.capturedScope;
    const manifestStr = serializeManifest(rows);
    const manifestSha256 = crypto.createHash('sha256').update(manifestStr).digest('hex');

    return {
      status: scopeVerified ? 'CLIC_ACCEPTED' : 'CLIC_OBSERVED_UNSCOPED',
      capturedAt: new Date(Math.min(...times)).toISOString(),
      chassis: scopeVerified ? scope.chassis : null,
      baseSku: scopeVerified ? normalizeSku(scope.baseSku) : null,
      configurationName: rows[0].configurationName,
      configurationId: scopeVerified ? scope.configurationId || null : null,
      selectors: scopeVerified ? scope.selectors : null,
      rows,
      totalUsd,
      bomPath,
      checkPath,
      nativeRowsSha256: parsedTable.nativeRowsSha256,
      manifestSha256,
      bomSha256: crypto.createHash('sha256').update(bomBytes).digest('hex'),
      checkSha256: crypto.createHash('sha256').update(checkBytes).digest('hex')
    };
  } catch {
    return null;
  }
}

function _matchesReceiptChassis(receipt, candidate, options) {
  const candidateChassis = String(options.chassisKey || options.chassis || candidate.chassis || candidate.model || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const receiptChassis = String(receipt.chassis || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!candidateChassis || !receiptChassis || candidateChassis !== receiptChassis) return false;
  return true;
}

function _matchesReceiptBaseSku(receipt, candidate, options) {
  const candidateBase = options.baseSku || candidate.baseSku;
  if (!candidateBase || !receipt.baseSku) return false;
  return normalizeSku(candidateBase) === normalizeSku(receipt.baseSku);
}

function _matchesReceiptConfig(receipt, candidate, options, items) {
  const owner = options.configurationName || candidate.configurationName;
  if (!owner || String(receipt.configurationName).trim() !== String(owner).trim()) return false;

  const candidateConfigId = options.configurationId || candidate.configurationId || null;
  const receiptConfigId = receipt.configurationId || null;
  if (receiptConfigId !== candidateConfigId) return false;

  return !items.some(item =>
    (item.configurationName && item.configurationName !== owner) ||
    (item.configurationId && item.configurationId !== receiptConfigId) ||
    item.ownerId || item.parentId || item.subParentId
  );
}

function _matchesReceiptSelectors(receipt, candidate, options) {
  const expectedSelectors = options.selectors || candidate.selectors;
  if (!expectedSelectors || !receipt.selectors) return false;
  const keys = Object.keys(expectedSelectors).sort();
  if (JSON.stringify(keys) !== JSON.stringify(Object.keys(receipt.selectors).sort())) return false;
  return !keys.some(key => receipt.selectors[key] !== expectedSelectors[key]);
}

function _matchesReceiptManifest(receipt, candidate, options, items) {
  try {
    const manifest = serializeManifest(receipt.rows);
    const multiplier = options.serverCount ?? candidate.clusterSizing?.serverCount ?? candidate.serverCount ?? candidate.nodeCount ?? 1;
    const orderedItems = items.map(item => {
      serializeManifest([item]);
      return { ...item, quantity: outputQuantities(item, multiplier).totalQty };
    });
    return crypto.createHash('sha256').update(manifest).digest('hex') === receipt.manifestSha256 &&
      manifest === serializeManifest(orderedItems);
  } catch {
    return false;
  }
}

/**
 * Validates whether a candidate solution matches a scoped portal acceptance receipt.
 * Enforces product model, base SKU, owning configuration, selectors, and manifest equality.
 *
 * @param {object} receipt - Captured portal receipt from readPortalReceipt()
 * @param {Array|object} candidate - Candidate items array or solution object
 * @param {object} [options] - Additional expected scope attributes
 * @returns {boolean}
 */
function receiptMatches(receipt, candidate, options = {}) {
  if (!receipt || receipt.status !== 'CLIC_ACCEPTED' || !candidate) return false;
  const captured = Date.parse(receipt.capturedAt);
  if (!Number.isFinite(captured) || captured > Date.now() + 60000 || Date.now() - captured > 24 * 3600000) return false;

  const items = Array.isArray(candidate) ? candidate : (candidate.skuPartsList || candidate.skuList || candidate.items || []);
  if (!Array.isArray(items) || items.length === 0) return false;

  if (!_matchesReceiptChassis(receipt, candidate, options)) return false;
  if (!_matchesReceiptBaseSku(receipt, candidate, options)) return false;
  if (!_matchesReceiptConfig(receipt, candidate, options, items)) return false;
  if (!_matchesReceiptSelectors(receipt, candidate, options)) return false;
  return _matchesReceiptManifest(receipt, candidate, options, items);
}

function currentReceiptScope(output, context) {
  return { ...context, chassis: output.chassis || context.chassis,
    baseSku: output.baseSku || context.baseSku,
    configurationName: output.configurationName || context.configurationName,
    configurationId: output.configurationId || context.configurationId,
    selectors: output.selectors || context.selectors };
}

/** Re-read original captures; caller-supplied status and hashes are never proof. */
function verifyCurrentPortalReceipt(output = {}, context = {}) {
  try {
    const accepted = new Set(['ACCEPTED_BY_VENDOR', 'CLIC_ACCEPTED', 'CORRECTED_CANDIDATE_CLIC_ACCEPTED']);
    if ([output.portalValidationStatus, context.portalValidationStatus].some(s => s && !accepted.has(s))) return null;
    const raw = output.sessionReceipt || output.sessionReceiptPath || output.portalReceipt || output.clicReceipt ||
      context.sessionReceipt || context.sessionReceiptPath || context.portalReceipt;
    let targetDir;
    if (typeof raw === 'string') {
      targetDir = fs.statSync(raw).isDirectory() ? raw : path.dirname(path.dirname(raw));
    } else if (raw && typeof raw.bomPath === 'string' && path.basename(raw.bomPath) === 'clic_corrected_bom.json') {
      targetDir = path.dirname(path.dirname(raw.bomPath));
    }
    if (!targetDir || output.clicValidation?.isValid === false || context.clicValidation?.isValid === false) return null;
    const receipt = readPortalReceipt(targetDir);
    const scope = currentReceiptScope(output, context);
    const candidate = { ...output, items: output.items || output.skuPartsList || context.items || context.skuPartsList };
    if (!receiptMatches(receipt, candidate, scope)) return null;
    if (raw && typeof raw === 'object' && ['bomSha256', 'checkSha256', 'manifestSha256'].some(k => raw[k] && raw[k] !== receipt[k])) return null;
    return receipt;
  } catch {
    return null;
  }
}

module.exports = {
  verifyCurrentPortalReceipt,
  readPortalReceipt,
  receiptMatches,
  normalizeSku,
  serializeManifest,
  parsePortalBom: _parseReceiptBomTable,
  parsePortalClicSummary
};
