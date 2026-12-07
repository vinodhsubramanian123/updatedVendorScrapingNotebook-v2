'use strict';
/**
 * scripts/lib/boq/reconciliation_auditors.js
 *
 * Pure reconciliation auditors for split-UCID vendor BOM verification (INV-293):
 * - CLIC_Advice_*.xlsx ingestion & surviving-SKU cross-check
 * - CTO (0D1) vs Loose/Ad-Hoc placement ownership verification
 * - Multi-piece kit UOM anomaly guard
 * - StoreMore DRR tracking placement & Support Tier consistency checks
 * - Nullable pricing integrity summary (delegating to pricing_presence.js)
 */

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx-js-style');
const { cleanBaseSKU } = require('../catalog/sku.js');
const { evaluateItemPricing } = require('./pricing_presence.js');

const KNOWN_MULTI_PIECE_KITS = {
  'P48820-B21': { label: 'DL380/DL560 Gen11 2U High Performance Fan Kit (6 fans/kit)', maxPerServer: 1 },
  'P07818-B21': { label: 'DDR4/DDR5 DIMM Blank Kit (multi-blank pack)', maxPerServer: 1 },
  'P48918-B21': { label: 'Storage Controller Enablement Cable Kit (max 1/server)', maxPerServer: 1 }
};

const STOREMORE_TRACKING_SKUS = new Set(['H52PMAS', 'H52PLAS', 'H52PQAS']);

function _readSheetRows(wb, name) {
  const ws = wb.Sheets[name];
  return ws ? XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) : [];
}

function parseClicAdviceWorkbook(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const wb = XLSX.readFile(filePath);
  const infoRows = _readSheetRows(wb, 'Information');
  let ucid = null;
  let overallStatus = null;
  for (const r of infoRows) {
    const k = String(r[0] || '').trim().toLowerCase();
    const v = String(r[1] || '').trim();
    if (k === 'ucid' && v) ucid = v;
    if (k === 'overall status' && v) overallStatus = v;
  }
  const adviceRows = _readSheetRows(wb, 'Advice_Text');
  const rules = [];
  for (let i = 1; i < adviceRows.length; i++) {
    const r = adviceRows[i];
    if (!r || r.every(c => String(c || '').trim() === '')) continue;
    rules.push({
      item: String(r[0] || '').trim(),
      subitem: String(r[1] || '').trim(),
      severity: String(r[2] || '').trim(),
      ruleNumber: String(r[3] || '').trim(),
      sku: cleanBaseSKU(String(r[4] || '').trim()),
      adviceText: String(r[5] || '').trim()
    });
  }
  return { filePath: path.resolve(filePath), ucid, overallStatus, rules };
}

function _isStandaloneMemoryRuleMatch(rule, item) {
  const rawSku = String(item.sku || '').toUpperCase();
  if (cleanBaseSKU(rawSku) !== rule.sku) return false;
  if (/-F21\b/i.test(rawSku)) return false;
  const cfg = String(item.configName || item.sourceFile || '');
  return !item.isFactoryIntegrated || /(?:ad-?hoc|adhoc|\bspare\b)/i.test(cfg);
}

function _ruleSurvivesInBom(rule, vendorItems) {
  const sev = rule.severity.toLowerCase();
  if (!/(error|unbuildable|process control|p\+)/.test(sev)) return [];

  if (rule.ruleNumber === '91001655') {
    return vendorItems.filter(it => _isStandaloneMemoryRuleMatch(rule, it));
  }
  if (rule.ruleNumber === '91001677') {
    return vendorItems.filter(it => cleanBaseSKU(it.sku) === rule.sku);
  }
  if (rule.ruleNumber === '81392247') {
    return vendorItems.filter(it => cleanBaseSKU(it.sku) === 'P48918-B21' && /DL380\s*Gen12/i.test(it.configName || ''));
  }
  if (rule.ruleNumber === '81322276') {
    const hasCom = vendorItems.some(it => /^(?:R7A11AAE|R7A12AAE|S2E10AAE|S5E59AAE|E5Y43A|P8B31A)$/i.test(cleanBaseSKU(it.sku)));
    return hasCom ? [] : vendorItems.filter(it => cleanBaseSKU(it.sku) === rule.sku);
  }
  if (rule.ruleNumber === '81356113' || rule.ruleNumber === '81395565') {
    return vendorItems.filter(it => cleanBaseSKU(it.sku) === 'P01366-B21' && /(?:ad-?hoc|adhoc)/i.test(it.configName || ''));
  }
  return [];
}

function crossCheckClicAdviceAgainstBom(clicAdvice, vendorItems = []) {
  if (!clicAdvice || !Array.isArray(clicAdvice.rules)) return null;
  const survivingFindings = [];
  let blockingRulesChecked = 0;

  for (const rule of clicAdvice.rules) {
    if (!/(error|unbuildable|process control|p\+)/i.test(rule.severity)) continue;
    blockingRulesChecked++;
    const hits = _ruleSurvivesInBom(rule, vendorItems);
    if (hits.length > 0) {
      const affectedQty = hits.reduce((s, h) => s + (h.quantity || 1), 0);
      const affectedValueUsd = hits.reduce((s, h) => s + (h.extendedPriceUsd || 0), 0);
      survivingFindings.push({
        ruleNumber: rule.ruleNumber,
        severity: rule.severity,
        sku: rule.sku,
        affectedQty,
        affectedValueUsd: affectedValueUsd > 0 ? Number(affectedValueUsd.toFixed(2)) : null,
        locations: hits.map(h => h.configName || h.sourceFile || 'BOM'),
        summary: rule.adviceText.slice(0, 220)
      });
    }
  }
  return {
    sourceUcid: clicAdvice.ucid,
    overallStatus: clicAdvice.overallStatus,
    blockingRulesChecked,
    resolvedCount: Math.max(0, blockingRulesChecked - survivingFindings.length),
    survivingFindings
  };
}

function _isLooseAllocation(item) {
  const ctx = `${item.configName || ''} ${item.purpose || ''} ${item.sourceFile || ''}`;
  if (item.quantityScope === 'spare' || item.isSpareAllocation === true) return true;
  return /(?:ad-?hoc|adhoc|\bspare\b)/i.test(ctx);
}

function _tallyInstalledVsLoose(items = []) {
  const map = new Map();
  for (const it of items) {
    const sku = cleanBaseSKU(it.sku);
    if (!sku) continue;
    const qty = Number(it.quantity ?? it.qty ?? 1) || 0;
    if (qty <= 0) continue;
    if (!map.has(sku)) {
      map.set(sku, { sku, description: it.description || '', installed: 0, loose: 0, total: 0, installedFio: 0, configs: new Set() });
    }
    const rec = map.get(sku);
    rec.total += qty;
    if (it.configName) rec.configs.add(it.configName);
    if (_isLooseAllocation(it)) {
      rec.loose += qty;
    } else {
      rec.installed += qty;
      if (it.isFactoryIntegrated) rec.installedFio += qty;
    }
  }
  return map;
}

function _countServersBySku(items = [], targetSkus = []) {
  const targets = new Set(targetSkus);
  return items.reduce((sum, it) => (targets.has(cleanBaseSKU(it.sku)) ? sum + (Number(it.quantity ?? 1) || 0) : sum), 0);
}

function _checkPlacementShifts(custMap, vendMap, findings) {
  for (const [sku, c] of custMap.entries()) {
    const v = vendMap.get(sku);
    if (!v) continue;
    if (c.loose > 0 && v.loose < c.loose && v.installed > c.installed) {
      findings.push({
        type: 'SPARE_MOUNTED_AS_CTO_0D1',
        sku,
        description: v.description || c.description,
        customerInstalled: c.installed,
        customerLoose: c.loose,
        vendorInstalled: v.installed,
        vendorLoose: v.loose,
        vendorInstalledFio: v.installedFio,
        detail: `${sku}: Customer requested ${c.installed} installed + ${c.loose} loose spare, but vendor placed ${v.installed} installed (0D1=${v.installedFio}) and ${v.loose} loose.`
      });
    } else if (c.installed > 0 && v.loose > c.loose && v.installed < c.installed) {
      findings.push({
        type: 'CTO_SPILLED_TO_ADHOC',
        sku,
        description: v.description || c.description,
        customerInstalled: c.installed,
        customerLoose: c.loose,
        vendorInstalled: v.installed,
        vendorLoose: v.loose,
        detail: `${sku}: ${v.loose - c.loose} unit(s) moved from CTO (${c.installed}->${v.installed}) to Ad-Hoc/loose (${c.loose}->${v.loose}).`
      });
    }
  }
}

function _checkKitUomAnomalies(vendorItems, vendMap, findings) {
  const gen11Count = _countServersBySku(vendorItems, ['P52534-B21']);
  const gen12Count = _countServersBySku(vendorItems, ['P73282-B21']);
  const serverCount = Math.max(1, gen11Count + gen12Count);

  for (const [kitSku, meta] of Object.entries(KNOWN_MULTI_PIECE_KITS)) {
    const v = vendMap.get(kitSku);
    if (!v) continue;
    const cap = kitSku === 'P07818-B21' ? Math.max(1, gen11Count) : serverCount;
    if (v.total > cap * meta.maxPerServer) {
      findings.push({
        type: 'UOM_KIT_PACK_ANOMALY',
        sku: kitSku,
        quotedQty: v.total,
        expectedMaxKits: cap * meta.maxPerServer,
        detail: `${kitSku} (${meta.label}): quoted ${v.total} kits across ${cap} server(s); confirm customer intended kits vs individual pieces.`
      });
    }
  }
}

function _checkStoreMoreAndSupportConsistency(vendorItems, findings) {
  const adHocStoreMore = vendorItems.filter(it => STOREMORE_TRACKING_SKUS.has(cleanBaseSKU(it.sku)) && _isLooseAllocation(it));
  const mainStoreMore = vendorItems.filter(it => STOREMORE_TRACKING_SKUS.has(cleanBaseSKU(it.sku)) && !_isLooseAllocation(it));
  if (adHocStoreMore.length > 0 && mainStoreMore.length === 0) {
    findings.push({
      type: 'MISPLACED_TRACKING_SKUS',
      skus: [...new Set(adHocStoreMore.map(i => cleanBaseSKU(i.sku)))],
      detail: 'StoreMore DRR/NRD/ORR tracking SKUs (H52PMAS/H52PLAS/H52PQAS) are on the Ad-Hoc UCID instead of the Main array UCID.'
    });
  }

  const hasDmrOnSwitch = vendorItems.some(it => /^HU4B3A3/i.test(cleanBaseSKU(it.sku)) && /SN6700B|Swch/i.test(`${it.configName || ''} ${it.description || ''}`));
  const hasBasicNoDmrServer = vendorItems.some(it => /^HU4B2A3/i.test(cleanBaseSKU(it.sku)));
  if (hasDmrOnSwitch && hasBasicNoDmrServer) {
    findings.push({
      type: 'SUPPORT_TIER_INCONSISTENCY',
      detail: 'SN6700B SAN switches carry 3Y Tech Care Basic w/ DMR (HU4B3A3) despite having no storage drives, while DL380 servers carry Basic without DMR (HU4B2A3).'
    });
  }
}

function auditPlacementOwnership(customerItems = [], vendorItems = []) {
  const custMap = _tallyInstalledVsLoose(customerItems);
  const vendMap = _tallyInstalledVsLoose(vendorItems);
  const findings = [];

  _checkPlacementShifts(custMap, vendMap, findings);
  _checkKitUomAnomalies(vendorItems, vendMap, findings);
  _checkStoreMoreAndSupportConsistency(vendorItems, findings);

  return {
    passed: findings.length === 0,
    findingCount: findings.length,
    findings
  };
}

function summarizeSplitPricingIntegrity(vendorItems = []) {
  let knownSubtotalUsd = 0;
  const unpricedSkus = new Set();
  const confirmedZeroSkus = new Set();

  for (const it of vendorItems) {
    const qty = Number(it.quantity ?? it.qty ?? 1) || 1;
    const { isPriced, unitPriceUsd, isConfirmedZero } = evaluateItemPricing(it);
    if (isPriced) {
      if (isConfirmedZero) confirmedZeroSkus.add(it.sku);
      else knownSubtotalUsd += unitPriceUsd * qty;
    } else if (it.sku) {
      unpricedSkus.add(it.sku);
    }
  }
  const unpricedList = [...unpricedSkus];
  return {
    pricingComplete: unpricedList.length === 0,
    knownSubtotalUsd: Number(knownSubtotalUsd.toFixed(2)),
    totalOrderCostUsd: unpricedList.length === 0 ? Number(knownSubtotalUsd.toFixed(2)) : null,
    unpricedSkus: unpricedList,
    confirmedZeroSkus: [...confirmedZeroSkus]
  };
}

module.exports = {
  parseClicAdviceWorkbook,
  crossCheckClicAdviceAgainstBom,
  auditPlacementOwnership,
  summarizeSplitPricingIntegrity
};
