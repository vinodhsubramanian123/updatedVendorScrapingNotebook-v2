'use strict';

// Preprocessing boundary: ownership is established before quantity arithmetic.
// A mixed/frame BOM must be split into explicitly owned configurations first.
// NOTE: isCtoBaseChassis inlined here to avoid circular dependency with cto_normalizer.js

const { loadAllProductManifests } = require('../rules/product_manifest_loader.js');

const COMPAT_CTO_SKU_PREFIXES = [
  'P76706', 'P56900', 'P52533', 'P73282', 'R0Q21', 'P52534', 'P76449'
];

function _buildDynamicCtoPrefixSet() {
  const prefixes = new Set(COMPAT_CTO_SKU_PREFIXES);
  try {
    for (const manifest of loadAllProductManifests().values()) {
      for (const alias of (manifest.skuAliases || [])) {
        const clean = String(alias || '').replace(/[^a-zA-Z0-9-]/g, '').trim().toUpperCase();
        if (/^[A-Z0-9]{4,8}(?:-[A-Z0-9]+)?$/.test(clean)) prefixes.add(clean.replace(/-.*/, ''));
      }
    }
  } catch (_) {}
  return prefixes;
}

const KNOWN_CTO_SKU_PREFIXES = _buildDynamicCtoPrefixSet();


function isCtoBaseChassis(it) {
  const desc = (it.description || '').toLowerCase();
  const clean = (it.sku || '').replace(/[^a-zA-Z0-9-]/g, '').trim();
  const prefix = clean.replace(/-.*/, '');
  if (KNOWN_CTO_SKU_PREFIXES.has(prefix)) return true;
  if (desc.includes('configure-to-order') || desc.includes('cto server') || desc.includes('cto chassis')) return true;
  return false;
}

function ambiguity(message) {
  const error = new Error(`CONFIGURATION_OWNERSHIP_AMBIGUOUS: ${message}`);
  error.code = 'CONFIGURATION_OWNERSHIP_AMBIGUOUS';
  return error;
}

function validQuantity(value) {
  return (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) &&
    Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function isGlobalItem(it, multiplier = 1) {
  if (it.quantityScope) return it.quantityScope === 'global';
  const desc = (it.description || '').trim();
  const sku = String(it.sku || '').trim().toUpperCase();
  if (/\b(?:spare|order.level|bulk accessory|lift handle)\b/i.test(desc) ||
    /^(?:HPE )?(?:Installation Service|\d+Y\s+Tech\s+Care(?:\s+(?:Basic|Essential|Critical))?\s+Service)$/i.test(desc) ||
    /^(?:HA113A1|HU4A6A5|HU4B2A3|HU4A6A3|HU4B2A5)$/i.test(sku)) {
    return true;
  }
  // Transceivers, switches, racks, cables that cannot divide evenly into the configuration multiplier are order-level infrastructure
  if (multiplier > 1 && /\b(?:transceiver|switch|rack|pdu|ups|cable|dac|aoc|kvm)\b/i.test(it.description || '')) {
    const raw = Number(it.quantity ?? it.qty ?? 1);
    if (!Number.isInteger(raw / multiplier)) {
      return true;
    }
  }
  return false;
}

function _validateSingleConfigurationAnchors(items, options = {}) {
  const anchors = items.filter(isCtoBaseChassis);
  const anchor = anchors[0];
  const explicitCount = options?.serverCount ?? options?.nodeCount;
  const fallbackCount = !anchor && explicitCount !== undefined ? explicitCount : undefined;
  const multiplierValue = anchor?.configurationMultiplier ?? anchor?.quantity ?? (fallbackCount !== undefined ? fallbackCount : 1);
  if (!validQuantity(multiplierValue)) throw ambiguity('Invalid configuration count.');
  const multiplier = Number(multiplierValue);
  const local = items.filter(it => !isGlobalItem(it, multiplier));
  const owners = new Set(local.map(it => it.configurationId).filter(Boolean));
  const nested = local.some(it => it.parentId || it.subParentId || /synergy.*(?:frame|enclosure)|(?:frame|enclosure).*synergy/i.test(it.description || ''));
  if (owners.size > 1 || anchors.length > 1 || nested) {
    throw ambiguity('Multiple configurations or parent/sub-parent hierarchy require separate owned base BOMs; no multiplier was applied.');
  }
  if (!Number.isInteger(multiplier) || multiplier < 1) throw ambiguity('Invalid configuration count.');
  const configurationId = anchor?.configurationId || [...owners][0] || 'configuration-1';
  return { anchor, multiplier, configurationId };
}

function _normalizeGlobalConfigurationItem(it, raw, unitPriceUsd) {
  const extendedPriceUsd = unitPriceUsd !== null ? raw * unitPriceUsd : null;
  return {
    ...it,
    quantityScope: 'global',
    quantityBasis: 'total',
    configurationMultiplier: 1,
    atomicQuantity: raw,
    totalQuantity: raw,
    isIntegerDivisor: true,
    unitPriceUsd,
    isConfirmedZeroPrice: it.isConfirmedZeroPrice || false,
    extendedPriceUsd
  };
}

function _normalizeLocalConfigurationItem(it, raw, unitPriceUsd, multiplier, configurationId) {
  if (it.configurationId && it.configurationId !== configurationId) {
    throw ambiguity(`Foreign owner for ${it.sku}.`);
  }
  const base = it.quantityBasis === 'base' ? raw : raw / multiplier;
  if (!Number.isInteger(base) || base < 1) {
    throw ambiguity(`${it.sku}: ${raw} cannot be assigned evenly to ${multiplier} configurations; mark global/spare or clarify ownership.`);
  }
  const extendedPriceUsd = unitPriceUsd !== null ? base * unitPriceUsd : null;
  return {
    ...it,
    quantity: base,
    atomicQuantity: base,
    perNodeQuantity: base,
    isIntegerDivisor: true,
    quantityBasis: 'base',
    quantityScope: 'configuration',
    configurationId,
    configurationMultiplier: multiplier,
    totalQuantity: base * multiplier,
    unitPriceUsd,
    isConfirmedZeroPrice: it.isConfirmedZeroPrice || false,
    extendedPriceUsd
  };
}

function normalizeConfiguration(items, options = {}) {
  const { anchor, multiplier, configurationId } = _validateSingleConfigurationAnchors(items, options);

  const normalized = items.map(it => {
    const quantity = it.quantity ?? it.qty ?? 1;
    if (!validQuantity(quantity)) throw ambiguity(`Invalid quantity for ${it.sku}.`);
    const raw = Number(quantity);
    if (!Number.isInteger(raw) || raw < 1) throw ambiguity(`Invalid quantity for ${it.sku}.`);

    const rawUnitPrice = it.unitPriceUsd;
    const isPriced = typeof rawUnitPrice === 'number' && Number.isFinite(rawUnitPrice) && rawUnitPrice >= 0;
    const unitPriceUsd = isPriced ? rawUnitPrice : null;

    if (isGlobalItem(it, multiplier)) {
      return _normalizeGlobalConfigurationItem(it, raw, unitPriceUsd);
    }
    return _normalizeLocalConfigurationItem(it, raw, unitPriceUsd, multiplier, configurationId);
  });

  return {
    items: normalized,
    configurationId,
    multiplier,
    baseChassisQuantity: anchor ? 1 : null,
    ownershipEvidence: anchor ? 'SINGLE_CTO_CONFIGURATION' : 'SINGLE_UNIT_INPUT'
  };
}

function outputQuantities(item, multiplier = 1) {
  const quantity = item.quantity ?? item.qty ?? 1;
  if (!validQuantity(quantity)) throw ambiguity(`Invalid export quantity for ${item.sku}.`);
  const raw = Number(quantity);
  if (item.quantityScope === 'global') return { perNodeQty: raw, nodeMult: 1, totalQty: raw };
  const multiplierValue = item.configurationMultiplier ?? multiplier;
  if (!validQuantity(multiplierValue)) throw ambiguity(`Invalid export multiplier for ${item.sku}.`);
  const nodeMult = Number(multiplierValue);
  // Untagged candidate parts are base quantities by contract, never guessed by divisibility.
  const perNodeQty = item.quantityBasis === 'total' || item.isClusterPreMultiplied
    ? raw / nodeMult : raw;
  if (!Number.isSafeInteger(perNodeQty) || perNodeQty < 1 || !Number.isSafeInteger(perNodeQty * nodeMult)) {
    throw ambiguity(`Invalid export quantity for ${item.sku}.`);
  }
  return { perNodeQty, nodeMult, totalQty: perNodeQty * nodeMult };
}

function _scaleCandidateInContext(candidate, globals, context, summarizeCandidatePricing) {
  candidate.skuPartsList = (candidate.skuPartsList || []).filter(it => it.quantityScope !== 'global').map(it => ({
    ...it, quantityBasis: 'base', quantityScope: 'configuration',
    configurationId: context.configurationId, configurationMultiplier: context.multiplier,
    perNodeQuantity: it.quantity, totalQuantity: it.quantity * context.multiplier
  })).concat(globals);
  candidate.skuList = candidate.skuPartsList;
  const summary = summarizeCandidatePricing(candidate.skuPartsList, context.multiplier, candidate.priceUnavailableSkus || [], outputQuantities);
  candidate.priceUnavailableSkus = summary.priceUnavailableSkus;
  candidate.pricingComplete = summary.pricingComplete;
  candidate.knownOrderSubtotalUsd = summary.knownOrderSubtotalUsd;
  candidate.totalOrderCostUsd = summary.totalOrderCostUsd;
  candidate.estimatedCostUsd = summary.totalOrderCostUsd;
}

function _refreshRankedCostAndPareto(rankedList, multiplier) {
  if (!Array.isArray(rankedList) || rankedList.length === 0) return;
  const baseCost = rankedList[0]?.totalOrderCostUsd;
  for (const c of rankedList) {
    if (c.proximityMetrics && c.pricingComplete && Number.isFinite(c.totalOrderCostUsd) && Number.isFinite(baseCost) && baseCost > 0) {
      c.proximityMetrics.costDeltaFromRank1Usd = c.totalOrderCostUsd - baseCost;
      c.proximityMetrics.costDeltaPct = parseFloat((((c.totalOrderCostUsd - baseCost) / baseCost) * 100).toFixed(2));
    } else if (c.proximityMetrics && !c.pricingComplete) {
      c.proximityMetrics.costDeltaFromRank1Usd = null;
      c.proximityMetrics.costDeltaPct = null;
    }
    if (c.tradeOffVsBaseline && Number.isFinite(c.tradeOffVsBaseline.capExDeltaUsd) && multiplier > 1) {
      c.tradeOffVsBaseline.capExDeltaUsd = c.pricingComplete ? c.tradeOffVsBaseline.capExDeltaUsd * multiplier : null;
    }
  }
  const { computeParetoFrontier } = require('../conflict/sizing/pareto_ranker.js');
  const refreshed = computeParetoFrontier(rankedList);
  Object.defineProperty(rankedList, 'paretoFrontier', { value: refreshed, enumerable: false, configurable: true });
  Object.defineProperty(rankedList, 'evaluatedCandidateSet', { value: refreshed.evaluatedCandidateSet, enumerable: false, configurable: true });
}

function _scaleClusterSizing(result, multiplier) {
  if (!result.clusterSizing) return;
  result.baseConfigurationSizing = { ...result.clusterSizing };
  result.clusterSizing = { ...result.clusterSizing, serverCount: multiplier, totalNodes: multiplier };
  for (const key of ['totalRackUnits', 'totalFacilityPowerKw']) {
    if (Number.isFinite(result.clusterSizing[key])) result.clusterSizing[key] *= multiplier;
  }
  result.clusterSizing.standard42uRacksRequired = Math.ceil(result.clusterSizing.totalRackUnits / 42);
  if (result.clusterSizing.railKitCoverage) {
    result.clusterSizing.railKitCoverage = { ...result.clusterSizing.railKitCoverage,
      required: Number.isFinite(result.clusterSizing.railKitCoverage.required) ? result.clusterSizing.railKitCoverage.required * multiplier : result.clusterSizing.railKitCoverage.required,
      providedCount: Number.isFinite(result.clusterSizing.railKitCoverage.providedCount) ? result.clusterSizing.railKitCoverage.providedCount * multiplier : result.clusterSizing.railKitCoverage.providedCount };
  }
}

function applyConfigurationContext(result, context) {
  result.configurationContext = context;
  result.items = context.items;
  const globals = context.items.filter(it => it.quantityScope === 'global');
  const graph = result.conflictGraph || {};
  const candidates = new Set([...(graph.rankedSolutions || []), ...(graph.recommendedSolutions || [])]);
  const { summarizeCandidatePricing } = require('./pricing_presence.js');
  for (const candidate of candidates) _scaleCandidateInContext(candidate, globals, context, summarizeCandidatePricing);
  _refreshRankedCostAndPareto(graph.rankedSolutions, context.multiplier);
  _scaleClusterSizing(result, context.multiplier);
  return result;
}

module.exports = { normalizeConfiguration, outputQuantities, applyConfigurationContext, isGlobalItem, isCtoBaseChassis };
