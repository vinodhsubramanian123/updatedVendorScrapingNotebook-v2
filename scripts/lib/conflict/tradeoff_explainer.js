'use strict';
/**
 * scripts/lib/conflict/tradeoff_explainer.js — Day-2 Runway & Marginal CapEx Trade-Off Scoring (INV-280)
 *
 * Computes nullable Day-2 expansion runway percentages (DIMM, PCIe, drive bays, PSU wattage)
 * and marginal trade-off deltas against baseline without ever fabricating missing CapEx or capacity.
 */

function _finiteNumber(val) {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function _computeFreePct(used, total) {
  const u = _finiteNumber(used);
  const t = _finiteNumber(total);
  if (u === null || t === null || t <= 0 || u < 0) return null;
  const free = Math.max(0, t - u);
  return parseFloat(((free / t) * 100).toFixed(1));
}

function computeDay2Runway(candidate = {}, context = {}) {
  const profile = context.platformLimits || candidate.platformLimits || {};
  const dimmUsed = candidate.dimmCount ?? candidate.usedDimmSlots ?? candidate.memorySlotsUsed;
  const dimmMax = candidate.maxDimmSlots ?? profile.maxDimmSlots;
  const pcieUsed = candidate.pcieSlotsUsed ?? candidate.usedPcieSlots;
  const pcieMax = candidate.maxPcieSlots ?? profile.maxPcieSlots;
  const baysUsed = candidate.driveCount ?? candidate.usedDriveBays;
  const baysMax = candidate.maxDriveBays ?? profile.maxDriveBays;
  const nodeWatts = candidate.peakWatts ?? candidate.estimatedNodeWattage;
  const psuCapacityWatts = candidate.totalPsuCapacityWatts ?? candidate.maxPsuWattage;

  return {
    dimmSlotsFreePct: _computeFreePct(dimmUsed, dimmMax),
    pcieSlotsFreePct: _computeFreePct(pcieUsed, pcieMax),
    driveBaysFreePct: _computeFreePct(baysUsed, baysMax),
    psuWattageMarginPct: _computeFreePct(nodeWatts, psuCapacityWatts)
  };
}

function _extractComparableCostUsd(cand = {}) {
  if (cand.pricingComplete === false) return null;
  const candidates = [cand.estimatedCostUsd, cand.capexListUsd, cand.capexUsd, cand.totalCostUsd];
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) return val;
  }
  return null;
}

function _extractLeadTimeDays(cand = {}) {
  const candidates = [
    cand.supplyMetrics?.solutionEdtDays,
    cand.supplyMetrics?.maxLeadTimeDays,
    cand.maxLeadTimeDays,
    cand.leadTimeDays
  ];
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) return val;
  }
  return null;
}

function _extractSkuSet(cand = {}) {
  const list = cand.skuPartsList || cand.skuList || cand.candidateBom || cand.items || [];
  const set = new Set();
  for (const part of list) {
    const s = String(part?.sku || part?.['Product #'] || '').trim().toUpperCase();
    if (s) set.add(s);
  }
  return set;
}

function _formatCapExDeltaText(capExDeltaUsd, capExDeltaPct) {
  if (capExDeltaUsd === null) return 'Pricing incomplete — CapEx delta unmeasured (null)';
  const sign = capExDeltaUsd >= 0 ? '+' : '-';
  const usdText = `${sign}$${Math.abs(capExDeltaUsd).toLocaleString()}`;
  if (typeof capExDeltaPct !== 'number' || !Number.isFinite(capExDeltaPct)) return usdText;
  return `${usdText} (${capExDeltaPct >= 0 ? '+' : ''}${capExDeltaPct}%)`;
}

function _buildTradeOffSummary(isBaseline, capExDeltaUsd, capExDeltaPct, addedCapabilities, sacrificedCapabilities) {
  if (isBaseline) return 'Baseline customer intent reference.';
  const parts = [_formatCapExDeltaText(capExDeltaUsd, capExDeltaPct)];
  if (addedCapabilities.length > 0) parts.push(`gains: ${addedCapabilities.slice(0, 3).join(', ')}`);
  if (sacrificedCapabilities.length > 0) parts.push(`trades off: ${sacrificedCapabilities.slice(0, 3).join(', ')}`);
  return parts.join('; ');
}

function _resolveCandidateLabel(candidate) {
  return [candidate?.strategyId, candidate?.candidateId, candidate?.platform, candidate?.name]
    .find(Boolean) || 'BASELINE';
}

function _isPreferredBaselineCandidate(candidate, baselineId) {
  if (!candidate) return false;
  if (candidate.strategyId === 'STRATEGY_CLOSEST_INTENT') return true;
  if (candidate.strategyIdentity === 'STRATEGY_CLOSEST_INTENT') return true;
  if (baselineId && (candidate.candidateId === baselineId || candidate.platform === baselineId)) return true;
  return candidate.rank === 1;
}

function _selectBaselineCandidate(candidates, context = {}) {
  const baseline = candidates.find(c => _isPreferredBaselineCandidate(c, context.baselineId)) || candidates[0];
  return {
    baseline,
    baselineId: _resolveCandidateLabel(baseline),
    baseCost: _extractComparableCostUsd(baseline),
    baseLead: _extractLeadTimeDays(baseline),
    baseSkus: _extractSkuSet(baseline)
  };
}

function _computeCapExDelta(isBaseline, baseCost, candCost) {
  if (baseCost === null) return { capExDeltaUsd: null, capExDeltaPct: null };
  if (isBaseline) return { capExDeltaUsd: 0, capExDeltaPct: 0 };
  if (candCost === null) return { capExDeltaUsd: null, capExDeltaPct: null };
  const capExDeltaUsd = Number((candCost - baseCost).toFixed(2));
  const capExDeltaPct = baseCost > 0 ? Number(((capExDeltaUsd / baseCost) * 100).toFixed(1)) : null;
  return { capExDeltaUsd, capExDeltaPct };
}

function _buildCandidateTradeOff(cand, baselineState, context) {
  const isBaseline = cand === baselineState.baseline;
  const day2Runway = cand.day2Runway || computeDay2Runway(cand, context);
  const candCost = _extractComparableCostUsd(cand);
  const candLead = _extractLeadTimeDays(cand);
  const { capExDeltaUsd, capExDeltaPct } = _computeCapExDelta(isBaseline, baselineState.baseCost, candCost);

  const hasLeadTimes = baselineState.baseLead !== null && candLead !== null;
  const leadTimeDeltaDays = hasLeadTimes ? Number((candLead - baselineState.baseLead).toFixed(1)) : null;
  const candSkus = _extractSkuSet(cand);
  const addedCapabilities = [...candSkus].filter(s => !baselineState.baseSkus.has(s));
  const sacrificedCapabilities = [...baselineState.baseSkus].filter(s => !candSkus.has(s));

  if (leadTimeDeltaDays !== null && leadTimeDeltaDays < 0) {
    addedCapabilities.push(`${Math.abs(leadTimeDeltaDays)}d faster delivery`);
  }
  if (cand.hasDowngradedComponents) {
    sacrificedCapabilities.push('Down-tiered performance/redundancy envelope');
  }

  return {
    ...cand,
    day2Runway,
    tradeOffVsBaseline: {
      baselineId: baselineState.baselineId,
      capExDeltaUsd,
      capExDeltaPct,
      leadTimeDeltaDays,
      addedCapabilities,
      sacrificedCapabilities,
      summary: _buildTradeOffSummary(isBaseline, capExDeltaUsd, capExDeltaPct, addedCapabilities, sacrificedCapabilities)
    }
  };
}

function _preserveArrayMetadata(source, target) {
  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(source))) {
    if (key === 'length' || /^\d+$/.test(key)) continue;
    Object.defineProperty(target, key, descriptor);
  }
  return target;
}

function computeCandidateRunwayAndTradeOffs(candidates = [], context = {}) {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];
  const baselineState = _selectBaselineCandidate(candidates, context);
  const enriched = candidates.map(cand => _buildCandidateTradeOff(cand, baselineState, context));
  return _preserveArrayMetadata(candidates, enriched);
}

module.exports = {
  computeDay2Runway,
  computeCandidateRunwayAndTradeOffs
};
