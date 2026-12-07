'use strict';
/**
 * scripts/lib/conflict/least_delta/memory_combinator_solver.js
 *
 * Exact-capacity Diophantine combinatory solver for invalid memory populations
 * (e.g. 4P 12x128GB = 1,536 GB -> 24x64GB = 1,536 GB on allowed counts {4,8,16,24,32,48,64}).
 */

const { cleanBaseSKU, buildCatalogSkuIndex } = require('../../catalog/sku.js');
const { resolveManifestForKey } = require('../../rules/product_manifest_loader.js');
const { isActiveCatalogOption } = require('./catalog_alternative_finder.js');

const DEFAULT_VALID_COUNTS_BY_CHANNEL = {
  6: [1, 2, 4, 6, 12],
  8: [1, 2, 4, 6, 8, 12, 16],
  12: [1, 2, 4, 6, 8, 10, 12, 24]
};

function computeValidMemoryCountsForSockets(cpusPerNode = 2, channelsPerSocket = 8, validPerSocket = null) {
  const cpus = Math.max(1, parseInt(cpusPerNode, 10) || 2);
  const perSock = Array.isArray(validPerSocket) && validPerSocket.length > 0
    ? validPerSocket
    : (DEFAULT_VALID_COUNTS_BY_CHANNEL[channelsPerSocket] || DEFAULT_VALID_COUNTS_BY_CHANNEL[8]);
  return [...new Set(perSock.map(n => n * cpus).filter(n => Number.isSafeInteger(n) && n > 0))].sort((a, b) => a - b);
}

function _parseDimmAttributes(sku, desc, catalogEntry) {
  const d = String(desc || '');
  const lower = d.toLowerCase();
  if (!/(?:smart\s+(?:fio\s+)?(?:memory|kit)|rdimm|lrdimm|mrdimm|pc[45]-\d{4}|ddr[45]-\d{4})/i.test(d)) return null;
  if (/blank|nvme|ssd|hdd|drive|storage|battery|capacitor/i.test(lower)) return null;
  const gbMatch = d.match(/\b(\d+)\s*gb\b/i);
  if (!gbMatch) return null;
  const capacityGb = parseInt(gbMatch[1], 10);
  if (!Number.isSafeInteger(capacityGb) || capacityGb <= 0 || capacityGb > 1024) return null;

  const mtsMatch = d.match(/(?:pc[45]-|ddr[45][-\s]?)(\d{4,5})/i);
  const speedMts = mtsMatch ? parseInt(mtsMatch[1], 10) : null;
  const rawPrice = catalogEntry?.skuData?.listPrice ?? catalogEntry?.skuData?.['List Price (USD)'] ?? catalogEntry?.skuData?.['Unit Price (USD)'];
  const parsedPrice = Number(String(rawPrice ?? '').replace(/[$,]/g, ''));
  const unitPriceUsd = (rawPrice !== null && rawPrice !== undefined && rawPrice !== '' && Number.isFinite(parsedPrice) && parsedPrice > 0) ? parsedPrice : null;
  const cleanSku = cleanBaseSKU(sku);
  return {
    sku: cleanSku,
    description: d,
    capacityGb,
    speedMts,
    isFio: /-F21$/i.test(cleanSku) || /\bfio\b/i.test(lower),
    is3ds: /\b3ds\b/i.test(lower),
    isDdr5: /\b(?:pc5|ddr5)\b/i.test(lower),
    unitPriceUsd
  };
}

function _collectMemoryCandidates(catalogData, customerAttrs, requiresFio) {
  const candidates = [];
  const skuIndex = buildCatalogSkuIndex(catalogData);
  for (const [sku, entry] of skuIndex.entries()) {
    if (!isActiveCatalogOption(entry)) continue;
    const desc = entry.skuData?.Description || entry.entry?.description || '';
    const parsed = _parseDimmAttributes(sku, desc, entry);
    if (!parsed) continue;
    if (customerAttrs.isDdr5 && !parsed.isDdr5) continue;
    if (requiresFio && !parsed.isFio) continue;
    if (customerAttrs.speedMts && parsed.speedMts && parsed.speedMts !== customerAttrs.speedMts) continue;
    candidates.push(parsed);
  }
  return candidates;
}

function _scoreExactCandidate(cand, validCount, cpusPerNode, channelsPerSocket) {
  const totalCost = cand.unitPriceUsd !== null ? cand.unitPriceUsd * validCount : Number.POSITIVE_INFINITY;
  const dimmsPerCpu = validCount / cpusPerNode;
  const isChannelBalanced = channelsPerSocket > 0 && (dimmsPerCpu % channelsPerSocket === 0);
  return {
    cand,
    perNodeQty: validCount,
    totalCapacityGbPerNode: validCount * cand.capacityGb,
    isChannelBalanced,
    estimatedNodeCostUsd: Number.isFinite(totalCost) ? totalCost : null,
    sortRank: [isChannelBalanced ? 0 : 1, cand.is3ds ? 1 : 0, totalCost, validCount]
  };
}

function _compareScoredCandidates(a, b) {
  for (let i = 0; i < a.sortRank.length; i++) {
    if (a.sortRank[i] !== b.sortRank[i]) return a.sortRank[i] - b.sortRank[i];
  }
  return a.cand.sku.localeCompare(b.cand.sku);
}

function _buildCombinatoryPayloads(customerMemItem, custAttrs, custPrice, perNodeDimms, perNodeTargetGb, validCounts, perNodeCpus, channelsPerSocket, nodes, catalogData, items) {
  const isCto = items.some(it => /configure-to-order|\bcto\b/i.test(String(it.description || '')));
  const requiresFio = custAttrs.isFio || isCto;
  const candidates = _collectMemoryCandidates(catalogData, custAttrs, requiresFio)
    .filter(c => c.sku !== custAttrs.sku);

  const exactMatches = [];
  for (const cand of candidates) {
    for (const count of validCounts) {
      if (count * cand.capacityGb === perNodeTargetGb) {
        exactMatches.push(_scoreExactCandidate(cand, count, perNodeCpus, channelsPerSocket));
      }
    }
  }
  exactMatches.sort(_compareScoredCandidates);
  const best = exactMatches[0] || null;
  const stepCount = validCounts.find(c => c > perNodeDimms) || null;
  const customerBaselineCost = custPrice !== null ? custPrice * perNodeDimms : null;

  const sameSkuStepUp = stepCount ? {
    targetSku: custAttrs.sku,
    targetDesc: customerMemItem.description || custAttrs.description,
    dimmGb: custAttrs.capacityGb,
    perNodeQty: stepCount,
    totalClusterQty: stepCount * nodes,
    totalCapacityGbPerNode: stepCount * custAttrs.capacityGb,
    addedDimmsPerNode: stepCount - perNodeDimms,
    estimatedNodeCostUsd: custPrice !== null ? custPrice * stepCount : null,
    estimatedNodeDeltaUsd: custPrice !== null ? custPrice * (stepCount - perNodeDimms) : null
  } : null;

  const exactCapacityCombo = best ? {
    originalSku: custAttrs.sku,
    originalDesc: customerMemItem.description || custAttrs.description,
    originalPerNodeQty: perNodeDimms,
    originalTotalClusterQty: perNodeDimms * nodes,
    targetSku: best.cand.sku,
    targetDesc: best.cand.description,
    dimmGb: best.cand.capacityGb,
    perNodeQty: best.perNodeQty,
    totalClusterQty: best.perNodeQty * nodes,
    totalCapacityGbPerNode: best.totalCapacityGbPerNode,
    isChannelBalanced: best.isChannelBalanced,
    estimatedNodeCostUsd: best.estimatedNodeCostUsd,
    estimatedNodeSavingsUsd: (customerBaselineCost !== null && best.estimatedNodeCostUsd !== null)
      ? Math.round((customerBaselineCost - best.estimatedNodeCostUsd) * 100) / 100
      : null,
    alternatives: exactMatches.slice(0, 3)
  } : null;

  return {
    exactCapacityCombo,
    sameSkuStepUp,
    validCounts,
    customerBaseline: {
      sku: custAttrs.sku,
      dimmGb: custAttrs.capacityGb,
      perNodeQty: perNodeDimms,
      totalClusterQty: perNodeDimms * nodes,
      totalCapacityGbPerNode: perNodeTargetGb,
      estimatedNodeCostUsd: customerBaselineCost
    }
  };
}

function _pickFirstValue(values, fallback = null) {
  for (const v of values) {
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return fallback;
}

function _resolveMemoryCombinatorContext({ evalResults, memory, compute, serverCount }) {
  const mem = memory || evalResults?.aspects?.memory;
  const comp = compute || evalResults?.aspects?.compute;
  if (!mem || mem.isInvalidChannelConfiguration !== true || !(mem.memoryCount > 0)) return null;

  const nodes = Math.max(1, Number(_pickFirstValue([serverCount, evalResults?.clusterSizing?.serverCount], 1)) || 1);
  const totalCpus = Number(_pickFirstValue([mem.cpuCount, comp?.cpuCount], 0));
  const perNodeCpus = totalCpus / nodes;
  if (!Number.isSafeInteger(perNodeCpus) || perNodeCpus <= 0) return null;
  return { mem, nodes, perNodeCpus };
}

function _resolveCustomerDimmTarget(mem, catalogData) {
  const memItems = Array.isArray(mem.memoryItems) ? mem.memoryItems : [];
  const distinctSkus = [...new Set(memItems.map(it => cleanBaseSKU(it.sku)).filter(Boolean))];
  if (distinctSkus.length !== 1) return null;

  const customerMemItem = memItems[0];
  const custCatEntry = buildCatalogSkuIndex(catalogData).get(distinctSkus[0]);
  const desc = _pickFirstValue([customerMemItem.description, custCatEntry?.skuData?.Description], '');
  const custAttrs = _parseDimmAttributes(distinctSkus[0], desc, custCatEntry);
  if (!custAttrs) return null;

  const itemPrice = typeof customerMemItem.unitPriceUsd === 'number' && customerMemItem.unitPriceUsd > 0
    ? customerMemItem.unitPriceUsd
    : null;
  const custPrice = custAttrs.unitPriceUsd ?? itemPrice;
  return { customerMemItem, custAttrs, custPrice };
}

function solveExactCapacityMemoryCombinator({ items = [], evalResults = {}, memory = null, compute = null, catalogData = null, chassisInfo = {}, serverCount = null }) {
  const ctx = _resolveMemoryCombinatorContext({ evalResults, memory, compute, serverCount });
  if (!ctx) return null;
  const { mem, nodes, perNodeCpus } = ctx;

  const target = _resolveCustomerDimmTarget(mem, catalogData);
  if (!target) return null;
  const { customerMemItem, custAttrs, custPrice } = target;

  const manifestKey = _pickFirstValue([chassisInfo?.model, chassisInfo?.id, chassisInfo?.catalogDir], '');
  const manifest = resolveManifestForKey(manifestKey);
  const arch = manifest?.memoryArchitecture || {};
  const channelsPerSocket = Number(_pickFirstValue([mem.channelsPerCpu, mem.channelWidth, arch.channelsPerSocket], 8));
  const validPerSocket = Array.isArray(arch.validBalancedCountsPerSocket) ? arch.validBalancedCountsPerSocket : null;
  const validCounts = computeValidMemoryCountsForSockets(perNodeCpus, channelsPerSocket, validPerSocket);

  const perNodeDimms = mem.memoryCount / nodes;
  if (!Number.isSafeInteger(perNodeDimms) || validCounts.includes(perNodeDimms)) return null;

  const perNodeTargetGb = perNodeDimms * custAttrs.capacityGb;
  return _buildCombinatoryPayloads(customerMemItem, custAttrs, custPrice, perNodeDimms, perNodeTargetGb, validCounts, perNodeCpus, channelsPerSocket, nodes, catalogData, items);
}

function _parseSteeringPriceAndCap(entry) {
  const s = entry?.skuData || {};
  const rawPrice = _pickFirstValue([s.listPrice, s['List Price (USD)'], s['Unit Price (USD)']], null);
  const parsed = Number(String(rawPrice ?? '').replace(/[$,]/g, ''));
  const price = rawPrice !== null && Number.isFinite(parsed) ? parsed : null;
  const rawLt = _pickFirstValue([s.leadTimeDays, s.leadTime, s['Lead Time']], null);
  const leadTimeDays = rawLt !== null && Number.isFinite(Number(rawLt)) ? Number(rawLt) : null;
  const capGb = Number(s.canonicalSpecs?.capacityGb) || null;
  const desc = _pickFirstValue([s.Description, entry?.entry?.description], '');
  return { price, capGb, desc, leadTimeDays };
}

function _buildSingleSteeringReplacement(cleanSku, it, rule, skuIndex) {
  const targetSku = cleanBaseSKU(rule.requiredDependencySku);
  const srcEntry = skuIndex.get(cleanSku);
  const tgtEntry = skuIndex.get(targetSku);
  if (!srcEntry || !tgtEntry || !isActiveCatalogOption(tgtEntry)) return null;

  const src = _parseSteeringPriceAndCap(srcEntry);
  const tgt = _parseSteeringPriceAndCap(tgtEntry);
  const capOk = src.capGb === null || tgt.capGb === null || tgt.capGb >= src.capGb;
  const priceBeneficial = src.price !== null && tgt.price !== null && tgt.price < src.price;
  const leadTimeImproved = src.leadTimeDays !== null && tgt.leadTimeDays !== null && src.leadTimeDays >= 60 && tgt.leadTimeDays <= 14;
  if (!capOk || (!priceBeneficial && !leadTimeImproved)) return null;

  const savings = (src.price !== null && tgt.price !== null) ? Math.round((src.price - tgt.price) * 100) / 100 : 0;
  return {
    type: 'BENEFICIAL_SUPPLY_STEERING_SUBSTITUTION',
    originalSku: cleanSku,
    originalDesc: _pickFirstValue([it.description, src.desc], cleanSku),
    troublesomeReason: `CLIC supply-steering Error on ${cleanSku}: ${rule.ruleUpdate || `HPE is driving demand toward ${targetSku}`}.`,
    alternativeSku: targetSku,
    alternativeDesc: tgt.desc || targetSku,
    unitSavingsUsd: savings,
    action: 'SUBSTITUTE_BENEFICIAL_SUPPLY_STEERING',
    functionalEquivalence: `${targetSku} matches or exceeds capacity/tier of ${cleanSku}${savings > 0 ? ` while saving $${savings.toLocaleString()}/unit` : ''}.`,
    cascadingSkusEliminated: [],
    presalesValuePitch: `Substituting ${cleanSku} with active HPE-steered ${targetSku} clears supply-steering Errors${savings > 0 ? ` and reduces CapEx by $${savings.toLocaleString()}/unit` : ''}.`
  };
}

function findBeneficialSupplySteeringSubstitutions(items, subRules, catalogData, occupiedSkus) {
  if (!Array.isArray(subRules) || subRules.length === 0 || !Array.isArray(catalogData?.entries)) return [];
  const skuIndex = buildCatalogSkuIndex(catalogData);
  const results = [];
  for (const it of items) {
    const cleanSku = cleanBaseSKU(it.sku);
    if (!cleanSku || occupiedSkus.has(cleanSku)) continue;
    const rule = subRules.find(r => cleanBaseSKU(r.affectedSku) === cleanSku && cleanBaseSKU(r.requiredDependencySku));
    if (!rule) continue;
    const built = _buildSingleSteeringReplacement(cleanSku, it, rule, skuIndex);
    if (!built) continue;
    occupiedSkus.add(cleanSku);
    results.push(built);
  }
  return results;
}

module.exports = {
  computeValidMemoryCountsForSockets,
  solveExactCapacityMemoryCombinator,
  findBeneficialSupplySteeringSubstitutions
};
