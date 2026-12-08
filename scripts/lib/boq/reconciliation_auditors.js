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

function _cellText(value) {
  return String(value ?? '').trim();
}

function parseClicAdviceWorkbook(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const wb = XLSX.readFile(filePath);
  const infoRows = _readSheetRows(wb, 'Information');
  let ucid = null;
  let overallStatus = null;
  for (const r of infoRows) {
    const k = _cellText(r[0]).toLowerCase();
    const v = _cellText(r[1]);
    if (k === 'ucid' && v) ucid = v;
    if (k === 'overall status' && v) overallStatus = v;
  }
  const adviceRows = _readSheetRows(wb, 'Advice_Text');
  const configColumn = (adviceRows[0] || []).findIndex(label => /^config(?:uration)? name$/i.test(String(label).trim()));
  if (!adviceRows.length) throw new Error('Missing Advice_Text table in ' + filePath);
  const rules = [];
  for (let i = 1; i < adviceRows.length; i++) {
    const r = adviceRows[i];
    if (!r || r.every(c => String(c || '').trim() === '')) continue;
    rules.push({
      configName: _cellText(r[configColumn]),
      item: _cellText(r[0]),
      subitem: _cellText(r[1]),
      severity: _cellText(r[2]),
      ruleNumber: _cellText(r[3]),
      sku: cleanBaseSKU(_cellText(r[4])),
      adviceText: _cellText(r[5])
    });
  }
  return { filePath: path.resolve(filePath), ucid, overallStatus, rules };
}

function _isStandaloneMemoryRuleMatch(rule, item) {
  const rawSku = String(item.sku || '').toUpperCase();
  if (cleanBaseSKU(rawSku) !== rule.sku) return false;
  if (/-F21\b/i.test(rawSku)) return false;
  const cfg = String(item.configName || item.sourceFile || '');
  return !item.isFactoryIntegrated || /(?:ad-?hoc|adhoc|\bspares?\b)/i.test(cfg);
}

function _hasSku(items, sku) {
  const target = cleanBaseSKU(sku);
  return items.some(it => cleanBaseSKU(it.sku) === target);
}

function _matchDirectSku(rule, vendorItems) {
  return vendorItems.filter(it => cleanBaseSKU(it.sku) === rule.sku);
}

function _matchDl380aEdsffCable(rule, vendorItems) {
  const needsCable = _hasSku(vendorItems, 'P74712-B21') && _hasSku(vendorItems, 'P75005-B21') && !_hasSku(vendorItems, 'P74716-B21');
  return needsCable ? vendorItems.filter(it => cleanBaseSKU(it.sku) === 'P74712-B21' || cleanBaseSKU(it.sku) === rule.sku) : [];
}

function _matchS3u30cGpuEnablement(rule, vendorItems) {
  if (!_hasSku(vendorItems, 'S3U30C')) return [];
  const missingEnablement = !_hasSku(vendorItems, 'P81130-B21') || !_hasSku(vendorItems, 'P74787-B21') || !_hasSku(vendorItems, 'P93055-B21');
  return missingEnablement ? vendorItems.filter(it => cleanBaseSKU(it.sku) === 'S3U30C' || cleanBaseSKU(it.sku) === rule.sku) : [];
}

function _matchMissingSubscription(rule, vendorItems) {
  const subscriptions = vendorItems.filter(it => /^(?:R7A11AAE|R7A12AAE|S2E10AAE|S5E59AAE|E5Y43A|P8B31A)$/i.test(cleanBaseSKU(it.sku)));
  return vendorItems.filter(it => cleanBaseSKU(it.sku) === rule.sku &&
    !subscriptions.some(sub => sub.configName && sub.configName === it.configName));
}

const CLIC_SURVIVAL_MATCHERS = new Map([
  ['91001655', (rule, items) => items.filter(it => _isStandaloneMemoryRuleMatch(rule, it))],
  ['91001677', _matchDirectSku],
  ['91001659', _matchDirectSku],
  ['91001695', _matchDirectSku],
  ['81392247', (_rule, items) => items.filter(it => cleanBaseSKU(it.sku) === 'P48918-B21' && /DL380\s*Gen12/i.test(it.configName || ''))],
  ['81393806', (rule, items) => (_hasSku(items, 'P76453-B21') ? [] : _matchDirectSku(rule, items))],
  ['81016791', _matchDl380aEdsffCable],
  ['81018761', _matchDl380aEdsffCable],
  ['81180802', (_rule, items) => { const rows = items.filter(it => /^(?:BD505A|E5Y36A)$/i.test(cleanBaseSKU(it.sku))); return rows.length > 1 ? rows : []; }],
  ['81394864', _matchS3u30cGpuEnablement],
  ['81394865', _matchS3u30cGpuEnablement],
  ['81395455', _matchS3u30cGpuEnablement],
  ['81322276', _matchMissingSubscription],
  ['81356113', (_rule, items) => items.filter(it => cleanBaseSKU(it.sku) === 'P01366-B21' && /(?:ad-?hoc|adhoc)/i.test(it.configName || ''))],
  ['81395565', (_rule, items) => items.filter(it => cleanBaseSKU(it.sku) === 'P01366-B21' && /(?:ad-?hoc|adhoc)/i.test(it.configName || ''))]
]);

function _ruleSurvivesInBom(rule, vendorItems) {
  const sev = rule.severity.toLowerCase();
  if (!/(error|unbuildable|process control|p\+)/.test(sev)) return [];
  const matcher = CLIC_SURVIVAL_MATCHERS.get(rule.ruleNumber);
  return matcher ? matcher(rule, vendorItems) : null;
}

function _classifyGovernanceBucket(rule) {
  if (rule.ruleNumber === '91001695') return 'TWEAKABLE_CUSTOMER_ASK';
  if (rule.ruleNumber === '91001655' || rule.ruleNumber === '91001659' || rule.ruleNumber === '91001677') {
    return 'REPLACEABLE_SUPPLY_BLOCK';
  }
  return 'MANDATORY_BLOCK';
}

function crossCheckClicAdviceAgainstBom(clicAdvice, vendorItems = []) {
  if (!clicAdvice || !Array.isArray(clicAdvice.rules)) return null;
  const survivingFindings = [];
  const unevaluatedRules = [];
  const scopedItems = vendorItems.filter(it => clicAdvice.ucid && it.ucid === clicAdvice.ucid);
  let blockingRulesChecked = 0;

  for (const rule of clicAdvice.rules) {
    if (!/(error|unbuildable|process control|p\+)/i.test(rule.severity)) continue;
    blockingRulesChecked++;
    const scope = rule.configName
      ? scopedItems.filter(it => it.configName === rule.configName)
      : scopedItems;
    const hits = scope.length && rule.sku ? _ruleSurvivesInBom(rule, scope) : null;
    if (hits === null) {
      const skuPresentInScope = Boolean(scope.length && rule.sku && _hasSku(scope, rule.sku));
      unevaluatedRules.push({
        ...rule,
        skuPresentInScope,
        reason: scope.length ? 'NO_APPLICABLE_RULE_CHECK' : 'UNMATCHED_ADVICE_SCOPE'
      });
      continue;
    }
    if (hits.length > 0) {
      const affectedQty = hits.reduce((s, h) => s + (h.quantity || 1), 0);
      const affectedValueUsd = hits.reduce((s, h) => s + (h.extendedPriceUsd || 0), 0);
      survivingFindings.push({
        ruleNumber: rule.ruleNumber,
        severity: rule.severity,
        governanceBucket: _classifyGovernanceBucket(rule),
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
    scopeMatched: scopedItems.length > 0,
    overallStatus: clicAdvice.overallStatus,
    blockingRulesChecked,
    resolvedCount: blockingRulesChecked - survivingFindings.length - unevaluatedRules.length,
    unevaluatedRules,
    survivingFindings,
    mandatoryBlocks: survivingFindings.filter(f => f.governanceBucket === 'MANDATORY_BLOCK'),
    replaceableSupplyBlocks: survivingFindings.filter(f => f.governanceBucket === 'REPLACEABLE_SUPPLY_BLOCK'),
    tweakableCustomerAsks: survivingFindings.filter(f => f.governanceBucket === 'TWEAKABLE_CUSTOMER_ASK')
  };
}

function _isLooseAllocation(item) {
  const ctx = `${item.configName || item.sourceFile || ''} ${item.purpose || ''}`;
  if (item.quantityScope === 'spare' || item.isSpareAllocation === true) return true;
  return /(?:ad-?hoc|adhoc|\bspares?\b)/i.test(ctx);
}

function _tallyInstalledVsLoose(items = []) {
  const map = new Map();
  for (const it of items) {
    const sku = cleanBaseSKU(it.sku).replace(/-F21$/i, '-B21');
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

function _ownerName(item, aliases) {
  const name = String(item.configName || item.configurationId || '').trim();
  const qualified = item.ucid && aliases[item.ucid];
  return (qualified && Object.hasOwn(qualified, name) ? qualified[name] : name);
}

function _groupByOwner(items, aliases) {
  const groups = new Map();
  for (const item of items) {
    const owner = _ownerName(item, aliases);
    if (!owner) continue;
    if (!groups.has(owner)) groups.set(owner, []);
    groups.get(owner).push(item);
  }
  return groups;
}

function _auditOwnerAllocations(customerItems, vendorItems, aliases, findings) {
  const requested = _groupByOwner(customerItems, {});
  const supplied = _groupByOwner(vendorItems, aliases);
  for (const [owner, rows] of requested) {
    if (!supplied.has(owner)) {
      findings.push({ type: 'OWNER_MAPPING_REQUIRED', owner, skus: [...new Set(rows.map(it => it.sku))] });
      continue;
    }
    const actual = _tallyInstalledVsLoose(supplied.get(owner));
    for (const [sku, expected] of _tallyInstalledVsLoose(rows)) {
      const quoted = actual.get(sku);
      if (expected.installed <= (quoted?.installed || 0) && expected.loose <= (quoted?.loose || 0)) continue;
      findings.push({ type: 'OWNER_ALLOCATION_SHORTFALL', owner, sku,
        customerInstalled: expected.installed, customerLoose: expected.loose,
        vendorInstalled: quoted?.installed || 0, vendorLoose: quoted?.loose || 0 });
    }
  }
}

function _reportDeviation(note, customerItems, vendorItems) {
  const { sku, reason, remainingAction, customerConfigs, vendorLocations } = note;
  if (!sku || !reason || !remainingAction || !Array.isArray(customerConfigs) || !Array.isArray(vendorLocations)) {
    throw new Error('A deviation requires sku, reason, remainingAction, customerConfigs and vendorLocations.');
  }
  const requested = customerItems.filter(it => customerConfigs.includes(it.configName || ''));
  const quoted = vendorItems.filter(it => vendorLocations.some(loc => loc.ucid && loc.ucid === it.ucid && loc.configName === it.configName));
  function counts(items) {
    const record = _tallyInstalledVsLoose(items).get(cleanBaseSKU(sku).replace(/-F21$/i, '-B21'));
    return { installed: record?.installed || 0, loose: record?.loose || 0 };
  }
  return { ...note, requested: counts(requested), quoted: counts(quoted) };
}

function auditPlacementOwnership(customerItems = [], vendorItems = [], context = {}) {
  const custMap = _tallyInstalledVsLoose(customerItems);
  const vendMap = _tallyInstalledVsLoose(vendorItems);
  const findings = [];

  _auditOwnerAllocations(customerItems, vendorItems, context.ownerAliases || {}, findings);
  _checkPlacementShifts(custMap, vendMap, findings);
  _checkKitUomAnomalies(vendorItems, vendMap, findings);
  _checkStoreMoreAndSupportConsistency(vendorItems, findings);

  return {
    passed: findings.length === 0,
    deviations: (context.deviations || []).map(note => _reportDeviation(note, customerItems, vendorItems)),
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
