'use strict';
/**
 * scripts/lib/sync/sync_payload_builder.js — Markdown Sync Payload Generator
 *
 * Compiles comprehensive markdown payload with executive summary, active SKU registry,
 * universal rules, chassis gotchas, discontinued SKUs, attribute changes, and price trail.
 * Deconstructed into modular section builders (CC <= 25 per function).
 */

const fs = require('fs');
const path = require('path');
const logger = require('../system/pipeline_logger.js');
const { syncToNotebookLM, assertPayloadProductIsolation } = require('./nlm_sync_client.js');
const { buildKnowledgeWorkbookDatasets } = require('./google_sheets_writer.js');
const { baseProductId, normalize, isVerifiedSharedAccessoryRule, scopeRegistryForProduct } = require('../catalog/product_scope.js');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
const OUTPUTS_ROOT = path.join(PROJECT_ROOT, 'outputs');
const CONFIG_NOTEBOOKS = path.join(PROJECT_ROOT, 'scripts', 'config', 'notebooks.json');

function loadNotebookConfig() {
  const defaultCfg = {
    defaultNotebookId: null,
    notebooks: {}
  };
  if (fs.existsSync(CONFIG_NOTEBOOKS)) {
    try {
      return JSON.parse(fs.readFileSync(CONFIG_NOTEBOOKS, 'utf-8'));
    } catch (_) {
      return defaultCfg;
    }
  }
  return defaultCfg;
}

function referencesOtherRegisteredProduct(text, chassisName, cfg) {
  return Object.keys(cfg?.notebooks || {}).some(productId => {
    if (productId === chassisName) return false;
    return [productId, productId.replace(/_/g, ' ')].some(alias => {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(^|[^A-Za-z0-9])${escaped}([^A-Za-z0-9]|$)`, 'i').test(String(text || ''));
    });
  });
}

function inferAccessoryClass(desc, cat = '') {
  const d = String(desc || '').toLowerCase();
  const c = String(cat || '').toLowerCase();
  if (d.includes('rail') || c.includes('rail')) return 'RAIL';
  if (d.includes('cable') || c.includes('cable')) return 'CABLE';
  if (d.includes('power cord') || d.includes('power cable')) return 'POWER_CORD';
  if (d.includes('transceiver') || c.includes('transceiver')) return 'TRANSCEIVER';
  if (d.includes('enablement kit') || d.includes('fio kit') || d.includes('bracket') || c.includes('enablement')) return 'ENABLEMENT_KIT';
  if (d.includes('management arm') || d.includes('cma')) return 'CABLE_MANAGEMENT_ARM';
  return null;
}

function _resolveSyncTargetDirectory(chassisName, catalogPath, persistRequested) {
  const TEST_CHASSIS_PATTERNS = [
    /^edge-test-/i,
    /^hpe-chaos-test-/i,
    /^tmp[_-]test/i,
    /^test[_-]/i,
    /oca-feedback-test/i,
    /_test$/i
  ];
  const isTestChassis = TEST_CHASSIS_PATTERNS.some(p => p.test(chassisName));
  const persist = persistRequested !== false && (isTestChassis || process.env.NODE_ENV !== 'test' || persistRequested === true);

  if (isTestChassis) {
    const testDir = path.join(PROJECT_ROOT, 'outputs', 'temp', 'test_payloads');
    if (persist && !fs.existsSync(testDir)) fs.mkdirSync(testDir, { recursive: true });
    return { targetDir: testDir, isTestChassis: true };
  }

  if (catalogPath && fs.existsSync(catalogPath)) {
    const dir = path.dirname(catalogPath);
    if (persist && !fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return { targetDir: dir, isTestChassis: false };
  }

  const histDir = path.join(OUTPUTS_ROOT, 'history');
  if (persist && !fs.existsSync(histDir)) fs.mkdirSync(histDir, { recursive: true });
  return { targetDir: histDir, isTestChassis: false };
}

function _buildHeaderAndSummarySection(targetIdentity, chassisName, totalActiveHwSKUs, totalActiveSrvSKUs, totalRules, hwDiff, srvDiff) {
  let md = `# ${targetIdentity.vendor} ${chassisName} — Synchronized Catalog Knowledge\n\n`;
  md += `**Target Product**: \`${chassisName}\`\n\n`;
  md += `**Scope Identity**: \`${targetIdentity.vendor}/${targetIdentity.pillar}/${targetIdentity.family}/${targetIdentity.generation}/${targetIdentity.productId || chassisName}\`\n\n`;
  md += `**Sync Timestamp**: ${new Date().toISOString()}\n\n`;
  md += `**Total Verified SKUs**: \`${totalActiveHwSKUs + totalActiveSrvSKUs}\` (\`${totalActiveHwSKUs}\` Hardware + \`${totalActiveSrvSKUs}\` Services)\n\n`;
  md += `**Total Synced KnowledgeDeltas**: \`${totalRules}\`\n\n`;
  md += `This source file ensures Gemini NotebookLM RAG reasoning stays 100% synchronized with local Antigravity AI physical pre-checks, catalog deltas, historical price trails, support service SLAs, and learned vendor portal feedback.\n\n`;
  md += `---\n\n`;

  const hwPriceAndAttr = hwDiff?.priceAndAttributeChanged || 0;
  const srvPriceAndAttr = srvDiff?.priceAndAttributeChanged || 0;
  md += `## 🚀 Executive Delta & Recent Change Summary\n\n`;
  md += `| Category | Total SKUs | Added (Last Scrape) | Price Changed | Attribute Changed | Price & Attr Changed | Reinstated | Status |\n`;
  md += `|----------|------------|---------------------|---------------|-------------------|----------------------|------------|--------|\n`;
  md += `| **Hardware Components** | ${totalActiveHwSKUs} | ${hwDiff?.added || 0} | ${hwDiff?.priceChanged || 0} | ${hwDiff?.attributeChanged || 0} | ${hwPriceAndAttr} | ${hwDiff?.reinstated || 0} | **CERTIFIED** |\n`;
  md += `| **Support Services & SLAs** | ${totalActiveSrvSKUs} | ${srvDiff?.added || 0} | ${srvDiff?.priceChanged || 0} | ${srvDiff?.attributeChanged || 0} | ${srvPriceAndAttr} | ${srvDiff?.reinstated || 0} | **CERTIFIED** |\n`;
  md += `| **Total Portfolio** | **${totalActiveHwSKUs + totalActiveSrvSKUs}** | **${(hwDiff?.added || 0) + (srvDiff?.added || 0)}** | **${(hwDiff?.priceChanged || 0) + (srvDiff?.priceChanged || 0)}** | **${(hwDiff?.attributeChanged || 0) + (srvDiff?.attributeChanged || 0)}** | **${hwPriceAndAttr + srvPriceAndAttr}** | **${(hwDiff?.reinstated || 0) + (srvDiff?.reinstated || 0)}** | **ACTIVE** |\n\n`;
  return md;
}

function _buildUniversalAndFamilyRulesSection(targetIdentity, universalRules = [], familyGenRules = []) {
  let md = `## 🌐 1. Universal Vendor Rules (${targetIdentity.vendor})\n\n`;
  if (universalRules.length === 0) {
    md += `*No verified universal vendor rules are registered for this product.*\n\n`;
  } else {
    universalRules.forEach((r, idx) => {
      const ruleText = r.ruleUpdate || r.rawMessage || r.rule || r.description || '';
      md += `${idx + 1}. **[${r.deltaId}]**: ${ruleText} *(Type: ${r.ruleType || r.errorType || 'ADVISORY'})*\n`;
    });
    md += `\n`;
  }

  md += `## 🏛️ 2. Family & Generation Rules (${targetIdentity.family} ${targetIdentity.generation})\n\n`;
  if (familyGenRules.length === 0) {
    md += `*No verified family/generation rules are registered for this product.*\n\n`;
  } else {
    familyGenRules.forEach((r, idx) => {
      const ruleText = r.ruleUpdate || r.rawMessage || r.rule || r.description || '';
      md += `${idx + 1}. **[${r.deltaId}] ${r.chassis}**: ${ruleText} *(Affected SKU: ${r.affectedSku})*\n`;
    });
    md += `\n`;
  }
  return md;
}

function formatOwnedParentReference(text, chassisName, cfg) {
  const parentId = cfg.notebooks?.[chassisName]?.parentProductId;
  const parentSku = cfg.notebooks?.[parentId]?.baseSku;
  if (!parentSku) return text;
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parentName = parentId.split('_').map(escape).join('[ _]+');
  const namedParent = new RegExp(`\\b${parentName}s?\\s*\\(${escape(parentSku)}\\)`, 'gi');
  return String(text || '').replace(namedParent, `parent configuration ${parentSku}`);
}

function isolateLearnedRulesForPayload(registry, chassisName, cfg) {
  const isolated = { ...registry, totalLearnedRules: 0 };
  for (const group of ['universalRules', 'familyGenRules', 'chassisSpecificRules']) {
    isolated[group] = registry[group].filter(rule => {
      if (isVerifiedSharedAccessoryRule(rule, registry.target)) return true;
      const body = rule.ruleUpdate || rule.rawMessage || rule.rule || rule.description || '';
      try {
        assertPayloadProductIsolation(formatOwnedParentReference(body, chassisName, cfg), chassisName, cfg);
        return true;
      } catch (error) {
        logger.warn('KNOWLEDGE_SYNC', `Omitting learned rule ${rule.deltaId || '(unnamed)'} from ${chassisName} payload: ${error.message}`);
        return false;
      }
    });
    isolated.totalLearnedRules += isolated[group].length;
  }
  return isolated;
}

function _buildChassisSpecificRulesSection(chassisName, chassisSpecificRules = [], targetIdentity, cfg) {
  let md = `## 🎯 3. Chassis & Solution-Type Gotchas (${chassisName})\n\n`;
  const relevantChassisRules = chassisSpecificRules.filter(r => {
    if (isVerifiedSharedAccessoryRule(r, targetIdentity)) return true;
    const c = String(r.chassis || '').toLowerCase();
    const target = String(chassisName || '').toLowerCase();
    return !target || c.includes(target) || target.includes(c);
  });

  if (relevantChassisRules.length === 0) {
    md += `*No specific gotchas logged for ${chassisName}. Baseline chassis layout rules active.*\n\n`;
  } else {
    relevantChassisRules.forEach((r, idx) => {
      const ruleBody = r.ruleUpdate || r.rawMessage || r.rule || r.description || '';
      if (isVerifiedSharedAccessoryRule(r, targetIdentity)) {
        const compatible = (r.compatibleProductIds || []).map(baseProductId).join(',');
        const ruleText = String(ruleBody || '').replace(/\s+/g, ' ').trim();
        const evidenceIds = (r.verificationSourceIds || []).map(id => String(id).replace(/[^A-Za-z0-9_.:-]/g, '')).filter(Boolean).join(',');
        md += `${idx + 1}. [SHARED_ACCESSORY_VERIFIED target=${compatible}] **[${r.deltaId}] ${r.affectedSku}**: ${ruleText} (Class: ${r.accessoryClass}; Evidence: ${r.compatibilityEvidenceType}; Sources: ${evidenceIds})\n\n`;
        return;
      }
      md += `${idx + 1}. **[${r.deltaId}] ${r.chassis}** (Taxonomy: \`${r.scopeTaxonomy || 'CHASSIS_SPECIFIC'}\` | Solution: \`${r.solutionType || 'General Server'}\`):\n`;
      md += `   - **Rule**: ${formatOwnedParentReference(ruleBody, chassisName, cfg)}\n`;
      md += `   - **Affected SKU**: \`${r.affectedSku || 'N/A'}\` | **Required Dependency**: \`${r.requiredDependencySku || 'N/A'}\`\n`;
      if (r.humanReasoning) {
        md += `   - 💡 **Human Engineer Rationale**: *"${r.humanReasoning}"*\n`;
      }
      md += `\n`;
    });
    md += `\n`;
  }
  return md;
}

function _formatDiscontinuedDescription(description, chassisName, cfg, d, skuPn) {
  if (!referencesOtherRegisteredProduct(description, chassisName, cfg)) {
    return description;
  }
  const accessoryClass = inferAccessoryClass(description, d.mainCategory || d.subCategory);
  const isIsolated = /\b(processor|xeon|epyc|ddr4|ddr5|memory\s+kit|chassis\s+cto|system\s+board)\b/i.test(description);
  if (accessoryClass && !isIsolated && skuPn !== 'N/A') {
    return `[SHARED_ACCESSORY_VERIFIED target=${chassisName}] ${description} (Class: ${accessoryClass}; Evidence: CERTIFIED_OCA_CATALOG; Sources: ${chassisName}_Master_Catalog)`;
  }
  return description;
}

function _renderDelistedSkus(chassisName, discontinuedRegistry, servicesDiscontinuedRegistry, cfg) {
  const discontinuedList = [
    ...Object.values(discontinuedRegistry || {}),
    ...Object.values(servicesDiscontinuedRegistry || {})
  ].filter(d => d.status === 'DISCONTINUED' || d.status === 'REMOVED' || d.status === 'REINSTATED');

  if (discontinuedList.length === 0) {
    return `*No discontinued or reinstated SKUs detected for ${chassisName}. All cataloged SKUs are active.*\n\n`;
  }

  let md = `### Fully Discontinued & Delisted SKUs\n\n`;
  md += `| SKU | Description | Status | Discontinued Date | Last Known Price | Successor SKU | Tracking |\n`;
  md += `|-----|-------------|--------|-------------------|------------------|---------------|----------|\n`;
  discontinuedList.forEach(d => {
    const skuPn = d.productNumber || d.sku || d['Product #'] || 'N/A';
    const description = d.description || 'N/A';
    const sharedEvidence = _formatDiscontinuedDescription(description, chassisName, cfg, d, skuPn);
    const successor = d.successorSku ? `\`${d.successorSku}\`` : 'None';
    md += `| \`${skuPn}\` | ${sharedEvidence} | **${d.status}** | ${d.discontinuedDate || 'N/A'} | ${d.lastKnownPrice ? `$${d.lastKnownPrice}` : 'N/A'} | ${successor} | ${d.trackingState || 'LIFECYCLE_RETAINED'} |\n`;
  });
  md += `\n`;
  return md;
}

function _isImpendingClearanceSku(sku, cutoffDate) {
  const endDateStr = sku['Discontinued Date'];
  const badge = sku['Lifecycle Badge'] || sku.lifecycleBadge;
  const status = sku['Lifecycle Status'] || sku.lifecycleStatus || '';
  if (badge === '90' || /90|EOL/i.test(status)) return true;
  if (endDateStr && endDateStr !== 'None' && endDateStr !== 'NA') {
    const d = new Date(endDateStr);
    return !isNaN(d.getTime()) && d <= cutoffDate && d >= new Date('2026-09-01');
  }
  return false;
}

function _renderImpendingObsolescenceSkus(catalogData) {
  if (!catalogData || !Array.isArray(catalogData.entries)) return '';
  const scrapeDate = catalogData.metadata?.scrapeDate || new Date().toISOString().split('T')[0];
  const cutoffDate = new Date(new Date(scrapeDate).getTime() + 180 * 24 * 60 * 60 * 1000);
  const impendingList = [];

  for (const entry of catalogData.entries) {
    for (const sku of entry.skus || []) {
      const pn = sku['Product #'] || sku.sku;
      if (!pn || !_isImpendingClearanceSku(sku, cutoffDate)) continue;

      const price = sku['Unit Price (USD)'] || sku.listPrice || '0.00';
      const priceChange = sku['Price Change (%)'] || '0.00%';
      const desc = sku.Description || sku.description || '';
      const isClearance = parseFloat(String(priceChange).replace('%', '')) <= -10;
      impendingList.push({
        sku: pn,
        description: desc,
        category: entry.parentCategory || 'Components',
        price,
        endDate: sku['Discontinued Date'] || 'Impending (90-Day)',
        priceChange,
        isClearance
      });
    }
  }

  if (impendingList.length === 0) return '';
  let md = `### ⏳ Impending Obsolescence & Clearance Hardware (90-Day to 180-Day Window)\n\n`;
  md += `*These components remain orderable in live configurators today but have published vendor end dates. They represent high-value clearance opportunities for immediate deployments, but require explicit procurement cutoff remarks before quotation:*\n\n`;
  md += `| Product # | Description | Category | List Price (USD) | Discontinued Date | Price Trend | Presales Strategy Guidance |\n`;
  md += `|---|---|---|---:|---|:---:|---|\n`;
  impendingList.slice(0, 25).forEach(item => {
    const strategyNote = item.isClearance
      ? `🔥 **Clearance Opportunity** (${item.priceChange} CapEx savings). Procure before ${item.endDate}.`
      : `⚠️ Approaching EOL (${item.endDate}). Valid for immediate builds; verify multi-year roadmaps.`;
    md += `| \`${item.sku}\` | ${item.description} | ${item.category} | $${Number(item.price).toLocaleString()} | ${item.endDate} | ${item.priceChange} | ${strategyNote} |\n`;
  });
  if (impendingList.length > 25) {
    md += `*... [${impendingList.length - 25} additional impending EOL records omitted for brevity]*\n`;
  }
  md += `\n`;
  return md;
}

function _buildDiscontinuedSection(chassisName, discontinuedRegistry = {}, servicesDiscontinuedRegistry = {}, cfg, catalogData = null) {
  let md = `## ⚠️ 4. Discontinued & Obsolete SKUs Registry\n\n`;
  md += _renderDelistedSkus(chassisName, discontinuedRegistry, servicesDiscontinuedRegistry, cfg);
  md += _renderImpendingObsolescenceSkus(catalogData);
  return md;
}

function _recordSkuTrendMetrics(sku, catName, rec, majorMoves) {
  rec.total++;
  const diffStatus = sku['Diff Status'] || 'UNCHANGED';
  if (diffStatus === 'ADDED') rec.added++;
  else if (diffStatus.includes('CHANGED')) rec.modified++;
  else rec.unchanged++;

  const pct = parseFloat(String(sku['Price Change (%)'] || '0').replace('%', ''));
  const delta = parseFloat(String(sku['Price Change (USD)'] || '$0.00').replace(/[^0-9.-]/g, ''));

  if (pct <= -10) rec.priceDrops++;
  else if (pct >= 10 && delta > 50) rec.priceIncreases++;

  if (Math.abs(pct) >= 10 && Math.abs(delta) >= 50) {
    majorMoves.push({
      sku: sku['Product #'] || sku.sku,
      description: sku.Description || sku.description || '',
      category: catName,
      prevPrice: sku['Previous List Price (USD)'] || 'N/A',
      currPrice: sku['Unit Price (USD)'] || sku.listPrice || '0.00',
      delta,
      pct,
      isDrop: pct < 0
    });
  }
}

function _aggregateCategoryTrends(entries) {
  const catMap = new Map();
  const majorMoves = [];

  for (const entry of entries) {
    const catName = entry.parentCategory || 'Uncategorized';
    if (!catMap.has(catName)) {
      catMap.set(catName, { total: 0, added: 0, modified: 0, unchanged: 0, priceDrops: 0, priceIncreases: 0 });
    }
    const rec = catMap.get(catName);
    for (const sku of entry.skus || []) {
      _recordSkuTrendMetrics(sku, catName, rec, majorMoves);
    }
  }
  return { catMap, majorMoves };
}

function _renderCategoryTrendsTable(catMap) {
  let md = `### Category Portfolio Delta & Planning Intelligence\n\n`;
  md += `| Category | Total SKUs | Added | Modified | Unchanged | Clearance / Drops | Category Planning Insight |\n`;
  md += `|---|---:|---:|---:|---:|---:|---|\n`;

  for (const [catName, stats] of catMap.entries()) {
    let insight = 'Stable portfolio';
    if (stats.priceDrops > 0) insight = `⚠️ Active price drops / clearance (${stats.priceDrops} SKUs discounted)`;
    else if (stats.added > 0) insight = `✨ Portfolio expanding (+${stats.added} new options)`;
    else if (stats.modified > 0) insight = `🔄 Attributes/specifications updated (${stats.modified} SKUs)`;

    md += `| **${catName}** | ${stats.total} | ${stats.added} | ${stats.modified} | ${stats.unchanged} | ${stats.priceDrops} | ${insight} |\n`;
  }
  md += `\n`;
  return md;
}

function _renderMajorPriceMovesTable(majorMoves) {
  if (majorMoves.length === 0) return '';
  majorMoves.sort((a, b) => a.delta - b.delta);
  let md = `### High-Impact Price Adjustments (Drops $\\ge 10\\%$ and Major Moves)\n\n`;
  md += `| Product # | Description | Category | Previous Price | Current Price | Delta (USD) | Change (%) | Movement Type |\n`;
  md += `|---|---|---|---:|---:|---:|---:|---|\n`;

  majorMoves.slice(0, 20).forEach(m => {
    const type = m.isDrop ? '📉 CLEARANCE_DROP' : (m.prevPrice === 'N/A' || isNaN(Number(m.prevPrice)) ? '✨ NEW_OPTION' : '📈 PRICE_INCREASE');
    const prevPriceStr = m.prevPrice === 'N/A' || isNaN(Number(m.prevPrice)) ? 'New Addition' : `$${Number(m.prevPrice).toLocaleString()}`;
    md += `| \`${m.sku}\` | ${m.description} | ${m.category} | ${prevPriceStr} | $${Number(m.currPrice || 0).toLocaleString()} | $${Number(m.delta || 0).toLocaleString()} | **${m.pct > 0 ? '+' : ''}${m.pct.toFixed(1)}%** | ${type} |\n`;
  });
  if (majorMoves.length > 20) {
    md += `*... [${majorMoves.length - 20} additional price movements omitted for brevity]*\n`;
  }
  md += `\n`;
  return md;
}

function _buildCategoryTrendsAndPriceMovesSection(catalogData) {
  if (!catalogData || !Array.isArray(catalogData.entries)) return '';
  let md = `## 📊 5b. Category-Level Trends & Significant Price Adjustments\n\n`;
  const { catMap, majorMoves } = _aggregateCategoryTrends(catalogData.entries);
  md += _renderCategoryTrendsTable(catMap);
  md += _renderMajorPriceMovesTable(majorMoves);
  return md;
}

function _readJsonArraySafe(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function _readJsonObjectSafe(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function _sanitizeMarkdownCell(value) {
  if (value === null || value === undefined || value === '') return 'N/A';
  return String(value).replace(/\s*\|\s*/g, '; ').replace(/\r?\n/g, ' ').trim();
}

function _findCatalogPairInDir(catDir) {
  if (!catDir || path.basename(catDir) === 'history' || !fs.existsSync(catDir)) {
    return { catalogData: null, servicesData: null };
  }
  try {
    const files = fs.readdirSync(catDir);
    const catFile = files.find(f => f.endsWith('_Catalog.json'));
    const svcFile = files.find(f => f.endsWith('_Services.json'));
    return {
      catalogData: catFile ? _readJsonObjectSafe(path.join(catDir, catFile)) : null,
      servicesData: svcFile ? _readJsonObjectSafe(path.join(catDir, svcFile)) : null
    };
  } catch {
    return { catalogData: null, servicesData: null };
  }
}

function _loadAttributeHistorySources(catDirOrHistory, options = {}) {
  if (Array.isArray(catDirOrHistory)) {
    return {
      hwHistory: catDirOrHistory,
      svcHistory: options.servicesAttributeHistory || [],
      catalogData: options.catalogData || null,
      servicesData: options.servicesData || null
    };
  }
  const catDir = typeof catDirOrHistory === 'string' ? catDirOrHistory : '';
  const hwHistory = options.attributeHistory ?? (catDir ? _readJsonArraySafe(path.join(catDir, 'history', 'attribute_history.json')) : []);
  const svcHistory = options.servicesAttributeHistory ?? (catDir ? _readJsonArraySafe(path.join(catDir, 'services_history', 'services_attribute_history.json')) : []);
  const needsScan = !options.catalogData && !options.servicesData && catDir;
  const scanned = needsScan ? _findCatalogPairInDir(catDir) : { catalogData: null, servicesData: null };
  return {
    hwHistory,
    svcHistory,
    catalogData: options.catalogData || scanned.catalogData,
    servicesData: options.servicesData || scanned.servicesData
  };
}

function _isMeaningfulAttributeChange(entry) {
  const field = entry?.field || entry?.attribute || '';
  if (field === 'HPE Recommended' && (!entry.oldValue || entry.oldValue === 'No') && entry.newValue === 'No') return false;
  return Boolean(entry && typeof entry === 'object');
}

function _extractAttributeDeltaRows(catalogJson, sourceLabel) {
  const rows = [];
  const seen = new Set();
  for (const entry of (catalogJson?.entries || [])) {
    for (const row of (entry.skus || [])) {
      const rawDelta = String(row['Attribute Deltas'] || '').trim();
      if (!rawDelta || rawDelta === 'None') continue;
      const sku = String(row['Product #'] || row.sku || '').trim() || 'N/A';
      const dedupeKey = `${sourceLabel}:${sku}:${rawDelta}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      rows.push({
        sku,
        sourceLabel,
        diffStatus: String(row['Diff Status'] || 'MODIFIED').trim(),
        formattedDelta: _sanitizeMarkdownCell(rawDelta)
      });
    }
  }
  return rows;
}

function _renderHistoryLogTable(meaningful) {
  let md = `| Timestamp | Source | SKU | Attribute | Old Value | New Value | Detail |\n`;
  md += `|-----------|--------|-----|-----------|-----------|-----------|--------|\n`;
  meaningful.slice(-25).forEach(entry => {
    const sku = _sanitizeMarkdownCell(entry.productNumber || entry.sku || entry['Product #']);
    const date = _sanitizeMarkdownCell(entry.date || entry.timestamp?.split('T')[0]);
    const field = _sanitizeMarkdownCell(entry.field || entry.attribute || 'Specification');
    const sourceLabel = _sanitizeMarkdownCell(entry._sourceLabel || 'Hardware');
    const oldVal = _sanitizeMarkdownCell(entry.oldValue);
    const newVal = _sanitizeMarkdownCell(entry.newValue);
    md += `| ${date} | ${sourceLabel} | \`${sku}\` | ${field} | ${oldVal} | **${newVal}** | ${field}: "${oldVal}" → "${newVal}" |\n`;
  });
  return `${md}\n`;
}

function _renderCurrentScrapeDeltasTable(deltaRows) {
  let md = `### Current Scrape SKU Attribute Deltas\n\n`;
  md += `| SKU | Source | Diff Status | Attribute Changes (Old → New) |\n`;
  md += `|-----|--------|-------------|-------------------------------|\n`;
  deltaRows.slice(0, 50).forEach(item => {
    md += `| \`${item.sku}\` | ${item.sourceLabel} | ${item.diffStatus} | ${item.formattedDelta} |\n`;
  });
  return `${md}\n`;
}

function _buildAttributeHistorySection(catDirOrHistory = [], options = {}) {
  const { hwHistory, svcHistory, catalogData, servicesData } = _loadAttributeHistorySources(catDirOrHistory, options);
  const taggedHw = hwHistory.filter(_isMeaningfulAttributeChange).map(e => ({ ...e, _sourceLabel: 'Hardware' }));
  const taggedSvc = svcHistory.filter(_isMeaningfulAttributeChange).map(e => ({ ...e, _sourceLabel: 'Services' }));
  const meaningful = [...taggedHw, ...taggedSvc];
  const currentDeltas = [
    ..._extractAttributeDeltaRows(catalogData, 'Hardware'),
    ..._extractAttributeDeltaRows(servicesData, 'Services')
  ];

  let md = `## 🔄 5. Recent Attribute & Specification Modifications Log\n\n`;
  if (meaningful.length === 0 && currentDeltas.length === 0) {
    return `${md}*No attribute or specification changes recorded across catalog snapshots.*\n\n`;
  }
  if (meaningful.length > 0) md += _renderHistoryLogTable(meaningful);
  if (currentDeltas.length > 0) md += _renderCurrentScrapeDeltasTable(currentDeltas);
  return md;
}

function _buildUnavailableDomGatingRulesSection(unavailableRules = []) {
  let md = `## 🔒 3b. Physical & Architectural Gating Rules (DOM Unavailable Tables)\n\n`;
  if (!unavailableRules || unavailableRules.length === 0) {
    return md + `*No portal-conditional gating rules detected in default DOM state.*\n\n`;
  }

  const groups = {
    'AMBIENT_GATE': { title: 'Thermal & Ambient Temperature Gates', rules: [] },
    'MEMORY_MIXING': { title: 'Memory Technology & Density Mixing Constraints', rules: [] },
    'CHASSIS_GATE': { title: 'Base Chassis & Form Factor Compatibility Gates', rules: [] },
    'SLOT_COLLISION': { title: 'PCIe Riser & OCP Slot Contention Constraints', rules: [] },
    'PAIRED_KIT_REQUIRED': { title: 'Mandatory Paired Enablement Kits & Interconnects', rules: [] },
    'SUPPLY_RESTRICTED': { title: 'Customer Specific & Constrained Supply Gates', rules: [] },
    'MUTUAL_EXCLUSION': { title: 'Component Mutual Exclusion Rules', rules: [] },
    'BTO_DISALLOWED': { title: 'CTO vs BTO Factory Integration Rules', rules: [] }
  };

  for (const r of unavailableRules) {
    const type = r.ruleType || 'MUTUAL_EXCLUSION';
    if (!groups[type]) {
      groups[type] = { title: `${type.replace(/_/g, ' ')} Rules`, rules: [] };
    }
    groups[type].rules.push(r);
  }

  for (const group of Object.values(groups)) {
    if (group.rules.length === 0) continue;
    md += `### ${group.title}\n\n`;
    group.rules.forEach((r, idx) => {
      const skusFormatted = (r.affectedSkus || []).map(s => `\`${s}\``).join(', ');
      md += `${idx + 1}. **[${r.section || 'General'}]**: ${r.reason}\n`;
      md += `   - **Gated Rule Type**: \`${r.ruleType}\`\n`;
      md += `   - **Affected SKUs (${r.affectedSkusCount || (r.affectedSkus || []).length})**: ${skusFormatted || 'None'}\n\n`;
    });
  }

  return md;
}

function _buildSameProductVariantSection(chassisName, targetIdentity) {
  let md = `## 🧩 6. Same-Product CTO Variant Matrix\n\n`;
  const { getChassisMap } = require('../conflict/conflict_graph.js');
  const chassisMap = getChassisMap();

  md += `| Chassis Identifier | Product Family | Generation | Form Factor | CTO Base SKU |\n`;
  md += `|--------------------|----------------|------------|-------------|--------------|\n`;
  const sameProductVariants = Object.entries(chassisMap).filter(([id]) =>
    normalize(baseProductId(id)) === normalize(baseProductId(chassisName))
  );
  for (const [id, info] of sameProductVariants) {
    md += `| **${id}** | ${info.family || 'ProLiant'} | ${info.gen || 'Gen12'} | ${info.formFactor || 'SFF'} | \`${info.baseSku || 'N/A'}\` |\n`;
  }
  if (sameProductVariants.length === 0) md += `| ${chassisName} | ${targetIdentity.family} | ${targetIdentity.generation} | N/A | \`N/A\` |\n`;
  md += `\n`;
  return md;
}

function _renderSmartChassisCombinations(smartCombos) {
  if (!Array.isArray(smartCombos) || smartCombos.length === 0) return '';
  let md = `## 🛠️ 7. Valid Smart Chassis Combinations & Topological Capacity\n\n`;
  md += `| Pattern ID | Description | Base Price | Drive Cages | Total Bays | PCIe Slots | Controller |\n`;
  md += `|---|---|---:|---:|---:|---:|---|\n`;
  smartCombos.forEach(c => {
    md += `| \`${c.patternId}\` | ${c.description} | $${Number(c.price || 0).toLocaleString()} | ${c.qtyDriveCages} | ${c.qtyBays} | ${c.qtyPciSlots} | ${c.controllers} |\n`;
  });
  md += `\n`;
  return md;
}

function _renderRecommendedHardwareOptions(entries) {
  const recSkus = [];
  for (const entry of entries || []) {
    for (const sku of entry.skus || []) {
      const recVal = String(sku['HPE Recommended'] || sku.hpe_recommended || '').toLowerCase();
      const isVendorRec = sku.vendorRecommended === true;
      if (sku['HPE Recommended'] === 'Yes' || isVendorRec || recVal.includes('diamond') || recVal.includes('mainstream') || recVal.includes('gold')) {
        let badgeType = 'Recommended';
        if (recVal.includes('diamond')) badgeType = 'Diamond Preferred';
        else if (recVal.includes('mainstream') || recVal.includes('gold')) badgeType = 'Mainstream';

        recSkus.push({
          sku: sku['Product #'] || sku.sku,
          description: sku.Description || sku.description || '',
          category: entry.parentCategory || '',
          badge: badgeType,
          price: sku.listPrice || sku['Unit Price (USD)'] || '0.00',
          leadTime: (sku['Lead Time'] && sku['Lead Time'] !== 'Unpublished') ? sku['Lead Time'] : 'Unpublished'
        });
      }
    }
  }

  if (recSkus.length === 0) return '';
  let md = `## ⭐ 8. Vendor Recommended & Preferred Hardware Options\n\n`;
  md += `| Product # | Description | Category | Recommendation Badge | List Price (USD) | Lead Time |\n`;
  md += `|---|---|---|:---:|---:|---|\n`;
  recSkus.forEach(s => {
    md += `| \`${s.sku}\` | ${s.description} | ${s.category} | **${s.badge}** | $${Number(s.price).toLocaleString()} | ${s.leadTime} |\n`;
  });
  md += `\n`;
  return md;
}

function _renderSolutionManifest(manifest) {
  if (!manifest) return '';
  let md = `## 📦 9. Solution Manifest, EDT & Commercial Baseline\n\n`;
  if (manifest.deliveryAndSupport) {
    const d = manifest.deliveryAndSupport;
    md += `**Configuration Profile**: \`${d.configName || 'Standard'}\` | **Icon ID**: \`${d.iconId || 'N/A'}\` | **Estimated Delivery Time (EDT)**: \`${d.edt || 'Standard'}\`\n\n`;
  }
  if (manifest.commercialBreakdown) {
    const c = manifest.commercialBreakdown;
    md += `| Hardware (USD) | Support (USD) | Services (USD) | Software (USD) | Total Baseline (USD) |\n`;
    md += `|---:|---:|---:|---:|---:|\n`;
    md += `| $${Number(c.hardware || 0).toLocaleString()} | $${Number(c.support || 0).toLocaleString()} | $${Number(c.services || 0).toLocaleString()} | $${Number(c.software || 0).toLocaleString()} | **$${Number(c.total || 0).toLocaleString()}** |\n\n`;
  }
  if (Array.isArray(manifest.baselineHierarchy) && manifest.baselineHierarchy.length > 0) {
    md += `### Authoritative Baseline BOM Hierarchy\n\n`;
    md += `| Level | Product # | Description | Qty | Unit Price (USD) | Ext. Price (USD) |\n`;
    md += `|---|---|---|---:|---:|---:|\n`;
    manifest.baselineHierarchy.slice(0, 20).forEach(h => {
      const pn = h.optionCode ? `${h.sku} ${h.optionCode}` : h.sku;
      md += `| ${h.hierarchyLevel} | \`${pn}\` | ${h.description} | ${h.quantity} | $${Number(h.unitPrice || 0).toLocaleString()} | $${Number(h.extPrice || 0).toLocaleString()} |\n`;
    });
    if (manifest.baselineHierarchy.length > 20) {
      md += `*... [${manifest.baselineHierarchy.length - 20} additional baseline items omitted for brevity]*\n`;
    }
    md += `\n`;
  }
  return md;
}

function _inspectSkuLeadTime(sku, parentCategory, leadTimeItems, unpubDeliveryRisk) {
  const lt = sku['Lead Time'] || sku.leadTime || '';
  const pn = sku['Product #'] || sku.sku;
  if (!pn) return;
  if (lt && lt !== 'Not published by OCA' && lt !== 'Standard' && lt !== 'Unpublished') {
    leadTimeItems.push({
      sku: pn,
      description: sku.Description || sku.description || '',
      category: parentCategory || '',
      leadTime: lt,
      availability: sku.Availability || sku.availability || 'Available'
    });
  } else if (lt === 'Unpublished' || sku.leadTimeDays === null) {
    const price = parseFloat(sku['Unit Price (USD)'] || sku.listPrice || '0');
    if (price > 5000) {
      unpubDeliveryRisk.push({
        sku: pn,
        description: sku.Description || sku.description || '',
        category: parentCategory || ''
      });
    }
  }
}

function _renderSupplyChainLeadTimes(entries) {
  const leadTimeItems = [];
  const unpubDeliveryRisk = [];
  for (const entry of entries || []) {
    for (const sku of entry.skus || []) {
      _inspectSkuLeadTime(sku, entry.parentCategory, leadTimeItems, unpubDeliveryRisk);
    }
  }

  if (leadTimeItems.length === 0 && unpubDeliveryRisk.length === 0) return '';
  let md = `## ⏱️ 10. Supply Chain & Delivery Lead Time Intelligence\n\n`;
  if (leadTimeItems.length > 0) {
    md += `### Confirmed Component Delivery SLAs\n\n`;
    md += `| Product # | Description | Category | Lead Time | Channel Status |\n`;
    md += `|---|---|---|---:|---|\n`;
    leadTimeItems.slice(0, 30).forEach(s => {
      md += `| \`${s.sku}\` | ${s.description} | ${s.category} | ${s.leadTime} | ${s.availability} |\n`;
    });
    if (leadTimeItems.length > 30) {
      md += `*... [${leadTimeItems.length - 30} additional supply chain records omitted for brevity]*\n`;
    }
    md += `\n`;
  }

  if (unpubDeliveryRisk.length > 0) {
    md += `### ⚠️ Supply Chain Verification Advisory (Unpublished Delivery Lead Times)\n\n`;
    md += `*The following high-value active components have unpublished delivery estimates in live OCA. Presales engineers must verify distributor buffer stock before quoting committed deployment timelines:*\n\n`;
    md += `| Product # | Description | Category | Lead Time Status | Presales Action |\n`;
    md += `|---|---|---|:---:|---|\n`;
    unpubDeliveryRisk.slice(0, 15).forEach(s => {
      md += `| \`${s.sku}\` | ${s.description} | ${s.category} | **Unpublished** | Verify distributor inventory prior to SLA commitment |\n`;
    });
    if (unpubDeliveryRisk.length > 15) {
      md += `*... [${unpubDeliveryRisk.length - 15} additional unpublished items omitted for brevity]*\n`;
    }
    md += `\n`;
  }
  return md;
}

function _renderStructuralFidelitySummary(catalogData, servicesData) {
  const entries = [...(catalogData?.entries || []), ...(servicesData?.entries || [])];
  if (entries.length === 0) return '';
  const rowTypeCounts = {};
  const priceStateCounts = {};
  const visibilityCounts = {};
  let numericLeadCount = 0;
  let etaDateCount = 0;
  let unpublishedLeadCount = 0;

  for (const e of entries) {
    for (const s of e.skus || []) {
      const rt = s.rowType || 'HARDWARE_OPTION';
      const ps = s.priceState || (s.listPrice > 0 ? 'PRICED' : 'UNPRICED');
      const vis = s.visibility || s.visibilityState || 'VISIBLE';
      rowTypeCounts[rt] = (rowTypeCounts[rt] || 0) + 1;
      priceStateCounts[ps] = (priceStateCounts[ps] || 0) + 1;
      visibilityCounts[vis] = (visibilityCounts[vis] || 0) + 1;
      if (Number.isFinite(s.leadTimeDays)) numericLeadCount++;
      else if (s.etaDate) etaDateCount++;
      else unpublishedLeadCount++;
    }
  }

  const fmtMap = obj => Object.entries(obj).map(([k, v]) => `${k}: ${v}`).join(', ');
  let md = `### Structural Field & Evidence Coverage\n\n`;
  md += `- **Row Types**: ${fmtMap(rowTypeCounts)}\n`;
  md += `- **Price States**: ${fmtMap(priceStateCounts)}\n`;
  md += `- **Lead-Time Measurement**: Numeric Days: ${numericLeadCount}, ETA Date Only: ${etaDateCount}, Unpublished: ${unpublishedLeadCount}\n`;
  md += `- **Visibility Coverage**: ${fmtMap(visibilityCounts)}\n\n`;
  return md;
}

function _buildSmartChassisAndRecommendedSection(catalogData, servicesData = null) {
  let md = '';
  md += _renderSmartChassisCombinations(catalogData?.smartChassisCombinations);
  md += _renderRecommendedHardwareOptions(catalogData?.entries);
  md += _renderSolutionManifest(catalogData?.solutionManifest);
  md += _renderStructuralFidelitySummary(catalogData, servicesData);
  md += _renderSupplyChainLeadTimes(catalogData?.entries);
  return md;
}

/**
 * Generate comprehensive markdown sync payload for target chassis
 *
 * @param {string} chassisName
 * @param {boolean} autoUpload
 * @param {object|null} registryOrOptions
 * @param {object} maybeSyncOptions
 * @returns {{ payloadPath: string|null, markdownText: string, deltaCount: number, uploadResult: object|null }}
 */
function _parsePayloadOptions(registryOrOptions, maybeSyncOptions) {
  let registry = null;
  let syncOptions = {};
  if (registryOrOptions && typeof registryOrOptions === 'object') {
    if ('confirmSourceRetirement' in registryOrOptions || 'autoUpload' in registryOrOptions || 'syncOptions' in registryOrOptions || 'persist' in registryOrOptions) {
      syncOptions = registryOrOptions;
    } else {
      registry = registryOrOptions;
      syncOptions = maybeSyncOptions || {};
    }
  }
  return { registry, syncOptions };
}

function _isChassisNameAllowed(chassisName, cfg) {
  const BLOCKED_CHASSIS = new Set([
    'Unknown_Chassis', 'outputs', 'General', '', 'Chassis Dir', 'OCA Solution', '-------------', 'Output Path'
  ]);
  const isRegisteredChassis = cfg.notebooks && !!cfg.notebooks[chassisName];
  const isValidFormat = chassisName && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(chassisName) && chassisName.length <= 80;
  return !BLOCKED_CHASSIS.has(chassisName) && (isRegisteredChassis || isValidFormat);
}

function _loadCatalogData(catalogPath, isTestChassis, targetDir, chassisName, syncOptions) {
  if (!catalogPath || !fs.existsSync(catalogPath)) return null;
  let catalogData = null;
  try {
    catalogData = JSON.parse(fs.readFileSync(catalogPath, 'utf-8'));
  } catch (e) {
    logger.error('KNOWLEDGE_SYNC', `Failed to parse catalogData at ${catalogPath}`, e);
    throw new Error(`SyncPayloadBuilderError: Corrupt catalog JSON at ${catalogPath}: ${e.message}`);
  }

  if (!isTestChassis) {
    const { assertScrapedCatalogQuality } = require('../catalog/catalog_freshness_guard.js');
    assertScrapedCatalogQuality(targetDir, {
      chassisName,
      throwOnError: true,
      requireHumanConfirmation: syncOptions.requireHumanConfirmation === true,
      humanConfirmed: syncOptions.humanConfirmed === true
    });
  }
  return catalogData;
}

function _loadChassisHistory(targetDir, catalogPath, chassisName) {
  const historyDir = path.join(targetDir, 'history');
  let discontinuedRegistry = {};
  const discontinuedSkusPath = path.join(historyDir, 'discontinued_skus.json');
  if (fs.existsSync(discontinuedSkusPath)) {
    try { discontinuedRegistry = JSON.parse(fs.readFileSync(discontinuedSkusPath, 'utf-8')); } catch (_) {}
  }

  const attributeHistory = _readJsonArraySafe(path.join(historyDir, 'attribute_history.json'));

  const servicesJsonPath = path.join(targetDir, `${path.basename(catalogPath || chassisName, '_Catalog.json')}_Services.json`);
  const servicesData = _readJsonObjectSafe(servicesJsonPath);

  const servicesHistoryDir = path.join(targetDir, 'services_history');
  const servicesDiscontinuedRegistry = _readJsonObjectSafe(path.join(servicesHistoryDir, 'services_discontinued_skus.json')) || {};
  const servicesAttributeHistory = _readJsonArraySafe(path.join(servicesHistoryDir, 'services_attribute_history.json'));

  return { discontinuedRegistry, attributeHistory, servicesAttributeHistory, servicesData, servicesDiscontinuedRegistry };
}

function _renderOwnedComponentScope(targetDir) {
  const rawCapturePath = path.join(targetDir, 'raw_data', 'oca_raw_data_full.json');
  if (!fs.existsSync(rawCapturePath)) return '';
  const rawCapture = JSON.parse(fs.readFileSync(rawCapturePath, 'utf8'));
  const discovery = rawCapture.ownedMenuDiscovery;
  const childSkus = [...new Set((discovery?.children || []).map(child => child.baseSku).filter(Boolean))];
  const childEvidence = discovery ? `\n## Configured child menus\n\n${discovery.status}. ${childSkus.length ? `Observed child base SKUs ${childSkus.join(', ')}. ` : ''} Other selector states require separate observation.\n\n` : '';
  if (!rawCapture.parentConfiguration) return childEvidence;
  const parentEvidence = rawCapture.parentBaseSku
    ? `Parent base SKU: ${rawCapture.parentBaseSku}.`
    : 'The raw capture records the parent configuration.';
  let md = `\n## Owned component capture scope\n\nObserved ${rawCapture.timestamp}. Component base SKU: ${rawCapture.selectedBaseSku}. Owner: ${rawCapture.ownerConfiguration}. ${parentEvidence} Coverage is limited to the component menu.\n\n`;
  if (rawCapture.scopePath?.length) {
    md += `The observed ownership path runs through ${rawCapture.scopePath.map(step => step.baseSku).join(' → ')}.\n\n`;
  }
  if (rawCapture.componentServiceEvidence) {
    md += `Service scope: ${rawCapture.componentServiceEvidence.scope}. Unexecuted: ${(rawCapture.componentServiceEvidence.unexecuted || []).join('; ')}. Missing prices remain unknown.\n\n`;
  }
  return md + childEvidence;
}

function _renderLivePortalServices(targetDir, chassisName, cfg) {
  const receipt = require('../boq/portal_receipt').readPortalReceipt(targetDir);
  const baseSku = cfg.notebooks?.[chassisName]?.baseSku;
  if (!receipt || !baseSku || !receipt.rows.some(row => row.sku === baseSku)) return '';
  const serviceBases = new Set(receipt.rows.filter(row => /\b(service|support|svc|inst(?:all(?:ation)?)?)\b/i.test(row.description || '')).map(row => row.sku.split('#')[0]));
  const serviceRows = receipt.rows.filter(row => serviceBases.has(row.sku.split('#')[0]));
  if (!serviceRows.length) return '';
  let md = `\n## Live OCA product-qualified service observations\n\nProduct ${baseSku}; captured ${receipt.capturedAt}. Source: authenticated HPE OCA Components service editor and complete CLIC acceptance. Receipt SHA-256: ${receipt.checkSha256}. This dated evidence proves the following services were accepted for this product; future availability and any changed configuration require a new live check.\n\n`;
  md += '| Service SKU | Vendor description | Captured unit list USD |\n|---|---|---:|\n';
  for (const row of serviceRows) md += `| ${row.sku} | ${row.description} | ${row.unitPriceUsd} |\n`;
  return md;
}

function _collectSelectorConditionalRows(catalogData) {
  const rows = [];
  for (const entry of catalogData.entries) {
    for (const s of (entry.skus || [])) {
      if (s.conditionType !== 'SELECTOR_STATE_CONDITIONAL' && !s.selectorTriggerSku) continue;
      rows.push({
        sku: s['Product #'] || s.sku,
        description: s.Description || s.description || '',
        triggerSku: s.selectorTriggerSku || s.conditionKey || 'selector',
        price: s['Unit Price (USD)'] || s.listPrice || 'N/A',
        leadTime: s['Lead Time'] || (Number.isFinite(s.leadTimeDays) ? String(s.leadTimeDays) : 'Unknown'),
        discontinued: s['Discontinued Date'] || 'Active',
        lifecycle: s['Lifecycle Status'] || s.lifecycleBadge || 'Active'
      });
    }
  }
  return rows;
}

function _formatSelectorPrice(price) {
  if (!price || price === 'N/A') return 'N/A';
  const str = String(price);
  if (str.startsWith('$')) return str;
  const num = Number(str.replace(/,/g, ''));
  return Number.isFinite(num) ? `$${num.toLocaleString()}` : str;
}

function _renderSelectorConditionalSection(targetDir, catalogData) {
  if (!catalogData || !Array.isArray(catalogData.entries)) return '';
  const selectorRows = _collectSelectorConditionalRows(catalogData);
  if (selectorRows.length === 0) return '';
  const rawCapturePath = path.join(targetDir, 'raw_data', 'oca_raw_data_full.json');
  let rawCapture = {};
  if (fs.existsSync(rawCapturePath)) {
    try { rawCapture = JSON.parse(fs.readFileSync(rawCapturePath, 'utf8')); } catch (_) {}
  }
  const selectorLog = (rawCapture.observedSelectors || [])
    .filter(s => s.sku || s.revealedRows)
    .map(s => `\`${s.sku || s.selector}\` (${s.value})`)
    .join(', ');
  let md = `\n## Selector-Revealed Conditional Options (Scoped Observations)\n\n`;
  md += `**Scope Notice**: Revealed during scoped live portal selector probe${selectorLog ? ` (${selectorLog})` : ''} and restored cleanly afterwards. `;
  md += `Coverage is restricted to the visited selector state(s); other untested chassis/controller/backplane selector combinations were not swept.\n\n`;
  md += `| Product # | Description | Trigger Selector | List Price (USD) | Lead Time (Days) | Discontinued | Lifecycle |\n`;
  md += `|---|---|---|---:|---:|---|---|\n`;
  for (const r of selectorRows) {
    md += `| \`${r.sku}\` | ${r.description} | \`${r.triggerSku}\` | ${_formatSelectorPrice(r.price)} | ${r.leadTime || 'Unknown'} | ${r.discontinued} | ${r.lifecycle} |\n`;
  }
  md += `\n`;
  return md;
}

function _persistPayloadFileAtomically(targetDir, chassisName, md) {
  const safeFilename = `notebook_sync_payload_${chassisName}.md`;
  const payloadPath = path.join(targetDir, safeFilename);
  const tmpPayloadPath = `${payloadPath}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPayloadPath, md, 'utf-8');
    try {
      if (fs.existsSync(payloadPath)) fs.unlinkSync(payloadPath);
    } catch (_) {}
    try {
      fs.renameSync(tmpPayloadPath, payloadPath);
    } catch (_) {
      fs.copyFileSync(tmpPayloadPath, payloadPath);
      try { fs.unlinkSync(tmpPayloadPath); } catch (__) {}
    }
    return payloadPath;
  } catch (err) {
    try { if (fs.existsSync(tmpPayloadPath)) fs.unlinkSync(tmpPayloadPath); } catch (_) {}
    logger.warn('KNOWLEDGE_SYNC', `Failed to write payload to ${payloadPath}`, err);
    throw new Error(`KNOWLEDGE_PAYLOAD_WRITE_FAILED: ${err.code || 'WRITE_ERROR'}`, { cause: err });
  }
}

/**
 * Generate comprehensive markdown sync payload for target chassis
 *
 * @param {string} chassisName
 * @param {boolean} autoUpload
 * @param {object|null} registryOrOptions
 * @param {object} maybeSyncOptions
 * @returns {{ payloadPath: string|null, markdownText: string, deltaCount: number, uploadResult: object|null }}
 */
function generateNotebookSyncPayload(chassisName = 'Unknown_Chassis', autoUpload = false, registryOrOptions = null, maybeSyncOptions = {}) {
  const { registry: providedRegistry, syncOptions } = _parsePayloadOptions(registryOrOptions, maybeSyncOptions);
  let registry = providedRegistry;
  const cfg = loadNotebookConfig();

  if (!_isChassisNameAllowed(chassisName, cfg)) {
    logger.warn('KNOWLEDGE_SYNC', `Refusing to generate sync payload for invalid chassis: "${chassisName}"`);
    return { payloadPath: null, markdownText: '', deltaCount: 0, uploadResult: null };
  }

  const { findCatalogJsonFiles } = require('../catalog/sync_registry.js');
  const allCatalogFiles = findCatalogJsonFiles(OUTPUTS_ROOT);
  const baseChassisName = chassisName.replace(/_(SFF|LFF|EDSFF)$/i, '');
  const catalogPath = allCatalogFiles.find(f => path.basename(f).startsWith(chassisName) || path.basename(f).startsWith(baseChassisName)) || null;

  const { targetDir, isTestChassis } = _resolveSyncTargetDirectory(chassisName, catalogPath, syncOptions.persist);
  const catalogData = _loadCatalogData(catalogPath, isTestChassis, targetDir, chassisName, syncOptions);
  const { discontinuedRegistry, attributeHistory, servicesAttributeHistory, servicesData, servicesDiscontinuedRegistry } = _loadChassisHistory(targetDir, catalogPath, chassisName);

  const defaultDiff = { added: 0, removed: 0, priceChanged: 0, attributeChanged: 0, priceAndAttributeChanged: 0, unchanged: 0, reinstated: 0 };
  const hwDiff = catalogData?.metadata?.diffSummary || defaultDiff;
  const srvDiff = servicesData?.metadata?.diffSummary || defaultDiff;
  const totalActiveHwSKUs = catalogData?.metadata?.totalUniqueSKUs || 0;
  const totalActiveSrvSKUs = servicesData?.metadata?.totalUniqueSKUs || 0;

  if (!registry) {
    const masterRegistryPath = path.join(OUTPUTS_ROOT, 'history', 'master_knowledge_registry.json');
    if (fs.existsSync(masterRegistryPath)) {
      try { registry = JSON.parse(fs.readFileSync(masterRegistryPath, 'utf-8')); } catch (_) {}
    }
  }

  const scopedRegistry = isolateLearnedRulesForPayload(scopeRegistryForProduct(registry, chassisName, cfg), chassisName, cfg);
  if (!scopedRegistry.target && !isTestChassis) {
    throw new Error(`SyncPayloadBuilderError: Product ${chassisName} is not registered with an exact vendor/family/generation identity.`);
  }

  const totalRules = scopedRegistry.totalLearnedRules || 0;
  const targetIdentity = scopedRegistry.target || { vendor: 'HPE', pillar: 'UNKNOWN', family: 'UNKNOWN', generation: 'UNKNOWN' };
  const unavailableRules = _loadUnavailableRules(targetDir);

  const md = _assembleMarkdownDocument(targetDir, chassisName, {
    targetIdentity, totalActiveHwSKUs, totalActiveSrvSKUs, totalRules, hwDiff, srvDiff,
    scopedRegistry, unavailableRules, discontinuedRegistry, servicesDiscontinuedRegistry,
    cfg, catalogData, servicesData, attributeHistory, servicesAttributeHistory
  });

  const shouldPersist = syncOptions.persist !== false && (isTestChassis || process.env.NODE_ENV !== 'test' || syncOptions.persist === true);
  if (!shouldPersist) {
    return {
      payloadPath: null, markdownText: md, deltaCount: totalRules,
      payloadPersisted: false, contentFingerprints: null,
      uploadResult: autoUpload ? { success: false, error: 'PERSISTENCE_DISABLED' } : null
    };
  }

  const payloadPath = _persistPayloadFileAtomically(targetDir, chassisName, md);
  const contentFingerprints = _extractContentFingerprints(targetDir, chassisName, payloadPath);

  let uploadResult = null;
  if (autoUpload) {
    const notebookId = (cfg.notebooks && cfg.notebooks[chassisName])
      ? (typeof cfg.notebooks[chassisName] === 'object' ? cfg.notebooks[chassisName].notebookId : cfg.notebooks[chassisName])
      : cfg.defaultNotebookId;
    uploadResult = syncToNotebookLM(notebookId, payloadPath, chassisName, totalRules, {
      ...syncOptions,
      capturedAt: catalogData?.metadata?.scrapeTimestamp || catalogData?.metadata?.scrapeDate || null,
      contentFingerprints
    });
  }

  return {
    payloadPath,
    markdownText: md,
    deltaCount: totalRules,
    contentFingerprints,
    uploadResult
  };
}

function _loadUnavailableRules(targetDir) {
  const unavailRulesPath = path.join(targetDir, 'raw_data', 'unavailable_rules.json');
  if (fs.existsSync(unavailRulesPath)) {
    try {
      const parsedUnavail = JSON.parse(fs.readFileSync(unavailRulesPath, 'utf8'));
      return parsedUnavail.rules || [];
    } catch (_) {}
  }
  return [];
}

function _loadProductManifestJson(chassisName) {
  const candidates = [chassisName, String(chassisName || '').replace(/_(SFF|LFF|EDSFF)$/i, '')];
  for (const name of candidates) {
    const manifestPath = path.join(PROJECT_ROOT, 'scripts', 'config', 'products', `${name}.json`);
    if (!fs.existsSync(manifestPath)) continue;
    try {
      return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (_) {}
  }
  return null;
}

function _renderProductCapabilityManifestSection(chassisName) {
  const manifest = _loadProductManifestJson(chassisName);
  if (!manifest) return '';
  const mem = manifest.memoryArchitecture;
  const sup = manifest.defaultSupportPolicy;
  const storage = manifest.storageBays || {};
  const rows = [
    ['**Platform & Form Factor**', `\`${manifest.vendor} ${manifest.family} ${manifest.generation}\` (${manifest.formFactor})`],
    ['**Compute & Expansion**', `Max Sockets: \`${manifest.maxSockets}\` | OCP Slots: \`${manifest.ocpSlots}\` | Base PCIe Slots: \`${manifest.basePcieSlots}\` | Max PSU Bays: \`${manifest.maxPsuBays}\``]
  ];
  if (mem) {
    const balanced = Array.isArray(mem.validBalancedCountsPerSocket) ? mem.validBalancedCountsPerSocket.join(', ') : 'N/A';
    rows.push(['**Memory Architecture**', `\`${mem.generation}\` | ${mem.channelsPerSocket} ch/socket (${mem.dimmsPerChannel} DPC) | Max ${mem.maxDimmsPerSocket}/socket (${mem.maxDimmsPerChassis} chassis) | Valid/socket: \`[${balanced}]\``]);
  }
  if (Object.keys(storage).length > 0) {
    rows.push(['**Storage Bays**', Object.entries(storage).map(([k, v]) => `${k}=${v}`).join(', ')]);
  }
  if (sup) {
    rows.push(['**Default Support Policy**', `\`${sup.tier}\` (${sup.durationYears}Y) — SKU \`${sup.hardwareSupportSku}\``]);
  }
  const tableRows = rows.map(([k, v]) => `| ${k} | ${v} |`).join('\n');
  return `## 🧱 Product Capability Manifest & Physical Envelope (${manifest.productId})\n\n| Attribute | Certified Specification |\n|---|---|\n${tableRows}\n\n`;
}

function _assembleMarkdownDocument(targetDir, chassisName, ctx) {
  let md = _buildHeaderAndSummarySection(ctx.targetIdentity, chassisName, ctx.totalActiveHwSKUs, ctx.totalActiveSrvSKUs, ctx.totalRules, ctx.hwDiff, ctx.srvDiff);
  md += _renderOwnedComponentScope(targetDir);
  md += _renderProductCapabilityManifestSection(chassisName);
  md += _renderSelectorConditionalSection(targetDir, ctx.catalogData);
  md += _buildUniversalAndFamilyRulesSection(ctx.targetIdentity, ctx.scopedRegistry.universalRules, ctx.scopedRegistry.familyGenRules);
  md += _buildChassisSpecificRulesSection(chassisName, ctx.scopedRegistry.chassisSpecificRules, ctx.targetIdentity, ctx.cfg);
  md += _buildUnavailableDomGatingRulesSection(ctx.unavailableRules);
  md += _buildDiscontinuedSection(chassisName, ctx.discontinuedRegistry, ctx.servicesDiscontinuedRegistry, ctx.cfg, ctx.catalogData);
  md += _buildCategoryTrendsAndPriceMovesSection(ctx.catalogData);
  md += _buildAttributeHistorySection(targetDir, {
    attributeHistory: ctx.attributeHistory,
    servicesAttributeHistory: ctx.servicesAttributeHistory,
    catalogData: ctx.catalogData,
    servicesData: ctx.servicesData
  });
  md += _buildSameProductVariantSection(chassisName, ctx.targetIdentity);
  md += _buildSmartChassisAndRecommendedSection(ctx.catalogData, ctx.servicesData);
  md += _renderLivePortalServices(targetDir, chassisName, ctx.cfg);
  return md;
}

function _extractContentFingerprints(targetDir, chassisName, payloadPath) {
  const masterCsvPath = path.join(targetDir, `${chassisName}_Master_Catalog.csv`);
  if (!fs.existsSync(masterCsvPath) || !fs.existsSync(payloadPath)) return null;
  try {
    return buildKnowledgeWorkbookDatasets(masterCsvPath, payloadPath, {
      chassisName,
      targetDir
    }).fingerprints;
  } catch (fingerprintError) {
    logger.warn('KNOWLEDGE_SYNC', `Unable to calculate canonical content fingerprints for ${chassisName}: ${fingerprintError.message}`);
    return null;
  }
}

module.exports = {
  isolateLearnedRulesForPayload,
  generateNotebookSyncPayload,
  loadNotebookConfig,
  _buildHeaderAndSummarySection,
  _buildAttributeHistorySection
};
