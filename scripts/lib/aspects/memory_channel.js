'use strict';
/**
 * scripts/lib/aspects/memory_channel.js — Memory & Channel Symmetry Aspect Pre-Check
 */

const { cleanBaseSKU, buildCatalogSkuIndex, isOcaModifierTrackingRow, resolveEffectiveItemDescription } = require('../catalog/sku.js');
const { classifyComponentRole } = require('../catalog/product_meta.js');
const { validateNumaMemoryTopology } = require('../conflict/workload_dna.js');
const { resolveManifestForKey } = require('../rules/product_manifest_loader.js');

function isDriveOrStorageItem(desc, role = '', catRole = '') {
  return (
    role.includes('Drive') ||
    role.includes('Storage') ||
    role === 'Boot Device' ||
    catRole.includes('Drive') ||
    catRole.includes('Storage') ||
    desc.includes('storage memory') ||
    desc.includes('flash memory') ||
    desc.includes('nvme') ||
    desc.includes('ssd') ||
    desc.includes('hdd') ||
    desc.includes('hard drive') ||
    desc.includes('solid state') ||
    desc.includes('storage drive') ||
    desc.includes('battery') ||
    desc.includes('capacitor') ||
    desc.includes('controller') ||
    desc.includes('dimm blank') ||
    desc.includes('memory blank')
  );
}

function isDdr4Token(desc) {
  return desc.includes('ddr4') || /\bpc4\b/i.test(desc) || desc.includes('pc4-') || desc.includes('pc4_');
}

function isDdr5Token(desc) {
  return desc.includes('ddr5') || /\bpc5\b/i.test(desc) || desc.includes('pc5-') || desc.includes('pc5_');
}

function _isCtoChassis(items, isCtoChassis) {
  if (isCtoChassis) return true;
  return items.some(it => {
    const desc = (it.description || '').toLowerCase();
    const opt = (it.optionType || '').toUpperCase();
    return desc.includes('configure-to-order') || desc.includes('cto') || opt === 'CTO';
  });
}

function _extractDimmCapacityGb(desc) {
  const tbMatch = desc.match(/(\d+(?:\.\d+)?)\s*tb\b/i);
  if (tbMatch) return Math.round(parseFloat(tbMatch[1]) * 1024);
  const gbMatch = desc.match(/(\d+)\s*gb\b/i);
  return gbMatch ? parseInt(gbMatch[1], 10) : 0;
}

function _recordDimmTypeAndSpecs(desc, capGb, qty, ctx) {
  const isLrdimm = desc.includes('lrdimm') || desc.includes('load-reduced') || desc.includes('load reduced');
  const isMrdimm = desc.includes('mrdimm') || desc.includes('multiplexed');
  const isRdimm = (desc.includes('rdimm') || desc.includes('registered')) && !isLrdimm && !isMrdimm;
  if (isRdimm) ctx.hasRdimm = true;
  if (isLrdimm) ctx.hasLrdimm = true;
  if (isMrdimm) ctx.hasMrdimm = true;

  if (capGb > 0) {
    ctx.totalMemoryGb += (capGb * qty);
    ctx.capacitiesGb.add(capGb);
  }
  const mtsMatch = desc.match(/(?:ddr[45][-\s]?|pc[45][-\s]?|@)(\d{4,5})/i);
  if (mtsMatch) ctx.speedsMts.add(parseInt(mtsMatch[1], 10));
  const rankMatch = desc.match(/\b([124]rx[48])\b/i);
  if (rankMatch) ctx.ranks.add(rankMatch[1].toLowerCase());
}

function _processMemoryLine(it, desc, rawSku, isDdr4, isDdr5, isCto, ctx) {
  const qty = it.quantity || 1;
  ctx.memoryCount += qty;
  ctx.memoryItems.push(it);
  if (isDdr4) ctx.hasDdr4Memory = true;
  if (isDdr5) ctx.hasDdr5Memory = true;

  _recordDimmTypeAndSpecs(desc, _extractDimmCapacityGb(desc), qty, ctx);
  if (isCto && rawSku.endsWith('-B21') && !desc.includes('fio') && !desc.includes('factory integrated')) {
    const fioSku = rawSku.replace(/-B21$/i, '-F21');
    ctx.btoMemoryViolations.push({
      btoSku: rawSku,
      fioSku,
      description: it.description || 'HPE Smart Memory Kit',
      quantity: qty,
      reason: `CLIC Violation: Standalone BTO Memory SKU ${rawSku} is not allowed in a CTO Base Model. Must use Factory Integrated Option (FIO) SKU ${fioSku}.`
    });
  }
  _collectStandaloneMemorySupplyErrors(it, rawSku, desc, isDdr5, isCto, ctx);
}

function _collectStandaloneMemorySupplyErrors(it, rawSku, desc, isDdr5, isCto, ctx) {
  const qty = it.quantity || 1;
  const isNonFioBto = rawSku.endsWith('-B21') && !desc.includes('fio') && !desc.includes('factory integrated');
  if (!isCto && isDdr5 && isNonFioBto) {
    ctx.standaloneMemorySupplyErrors.push({
      sku: rawSku,
      description: it.description || 'HPE Smart Memory Kit',
      quantity: qty,
      clicRule: '91001655',
      severity: 'Error',
      reason: `CLIC Rule 91001655: Standalone BTO DDR5 memory SKU ${rawSku} is unavailable as a Standalone SKU in Ad-Hoc/Spares due to global memory supply constraints (triggers Quote/Order Process Control). Rely on Tech Care/warranty replacement or order <=64GB -F21 memory inside a CTO server.`
    });
  }
  if (isDdr5 && /\b(?:128|256)\s*gb\b/i.test(desc)) {
    ctx.highCapacityMemorySupplyAdvisories.push({
      sku: rawSku,
      description: it.description || 'HPE Smart Memory Kit',
      quantity: qty,
      clicRule: '91001659',
      severity: 'Error',
      reason: `CLIC Rule 91001659: High-capacity DDR5 memory SKU ${rawSku} (128GB/256GB) is under an active supply-availability campaign triggering Quote/Order Process Control. Consider 2:1 64GB -F21 substitution (e.g., P69728-F21) where supported.`
    });
  }
}

function _isMemoryDescription(desc, role, isDdr4, isDdr5, isNonMemoryAccessory) {
  return (
    role === 'Memory' ||
    desc.includes('memory') ||
    desc.includes('rdimm') ||
    desc.includes('lrdimm') ||
    desc.includes('mrdimm') ||
    (desc.includes('smart kit') && !isNonMemoryAccessory) ||
    isDdr4 ||
    isDdr5
  );
}

function _inspectMemoryOrCpuItem(it, skuIndex, isCto, hasExplicitCpuCount, ctx) {
  const desc = resolveEffectiveItemDescription(it, skuIndex).toLowerCase();
  const rawSku = (it.sku || '').toUpperCase().trim();
  const catalogItem = skuIndex.get(cleanBaseSKU(it.sku));
  const role = catalogItem ? classifyComponentRole(catalogItem.parentCategory, desc) : classifyComponentRole('', desc);
  const catRole = catalogItem?.skuData?.['Component Role'] || '';

  const isNonMemoryAccessory = /\b(?:fan|rail|cable|bezel|cage|power\s*supply|psu|heat\s*sink|heatsink|baffle|blank|riser|adapter|gpu|nvidia|vram|hbm)\b/i.test(desc);
  const isDriveOrStorage = isDriveOrStorageItem(desc, role, catRole) || isNonMemoryAccessory;
  const isDdr4 = !isDriveOrStorage && isDdr4Token(desc);
  const isDdr5 = !isDriveOrStorage && isDdr5Token(desc);

  if (!isDriveOrStorage && _isMemoryDescription(desc, role, isDdr4, isDdr5, isNonMemoryAccessory)) {
    _processMemoryLine(it, desc, rawSku, isDdr4, isDdr5, isCto, ctx);
    return 0;
  }

  const CPU_EXCLUSIONS = /heatsink|heat sink|fan|cable|baffle/i;
  const CPU_KEYWORDS = /processor|xeon|epyc|cpu/i;
  return (!hasExplicitCpuCount && CPU_KEYWORDS.test(desc) && !CPU_EXCLUSIONS.test(desc)) ? (it.quantity || 1) : 0;
}

function _extractSupplyMetrics(ctx) {
  return {
    standaloneMemorySupplyErrors: ctx.standaloneMemorySupplyErrors,
    hasStandaloneDdr5MemoryBlock: ctx.standaloneMemorySupplyErrors.length > 0,
    highCapacityMemorySupplyAdvisories: ctx.highCapacityMemorySupplyAdvisories
  };
}

function _computeCompatibilityFlags(ctx, dimmsPerCpu, chWidth) {
  const { hasDdr4Memory, hasDdr5Memory, hasRdimm, hasLrdimm, hasMrdimm, speedsMts, ranks } = ctx;
  const distinctDimmCapacitiesGb = Array.from(ctx.capacitiesGb || []).sort((a, b) => a - b);
  return {
    hasMixedDdrGeneration: hasDdr4Memory && hasDdr5Memory,
    hasMixedMemoryTypes: (hasRdimm && (hasLrdimm || hasMrdimm)) || (hasLrdimm && hasMrdimm),
    hasMixedSpeeds: speedsMts.size > 1,
    hasMixedRanks: ranks.size > 1,
    distinctDimmCapacitiesGb,
    hasMixedDimmCapacities: distinctDimmCapacitiesGb.length > 1,
    is2DpcSpeedDerated: (chWidth > 0 ? dimmsPerCpu / chWidth : 0) > 1 && Math.max(0, ...speedsMts) >= 4800
  };
}

function _computePopulationFlags(ctx, cpuCount, chWidth) {
  const { memoryCount } = ctx;
  const dimmsPerCpu = cpuCount > 0 ? (memoryCount / cpuCount) : 0;
  const maxDimmsPerCpu = chWidth * 2;
  const validByCh = { 6: [1, 2, 4, 6, 12], 8: [1, 2, 4, 6, 8, 12, 16], 12: [1, 2, 4, 6, 8, 10, 12, 24] };
  const validPopulations = validByCh[chWidth] || validByCh[8];
  const exceedsMaxDimms = cpuCount > 0 && dimmsPerCpu > maxDimmsPerCpu;
  const isDivisible = cpuCount > 0 && memoryCount > 0 && (memoryCount % cpuCount === 0);
  const isSupportedPopulation = isDivisible && validPopulations.includes(dimmsPerCpu) && !exceedsMaxDimms;
  const isBalancedChannel = isDivisible && ((memoryCount / cpuCount) % chWidth === 0) && !exceedsMaxDimms;

  return {
    dimmsPerCpu,
    isSupportedPopulation,
    isBalancedChannel,
    isInvalidChannelConfiguration: (memoryCount > 0 && cpuCount > 0 && !isSupportedPopulation) || (memoryCount > 0 && cpuCount === 0),
    needsMemory: cpuCount > 0 && memoryCount === 0,
    ..._computeCompatibilityFlags(ctx, dimmsPerCpu, chWidth)
  };
}

function _buildMemoryMetrics(ctx, cpuCount, chWidth) {
  const { memoryCount, totalMemoryGb, hasDdr4Memory, hasDdr5Memory, hasRdimm, hasLrdimm, hasMrdimm, btoMemoryViolations, memoryItems, speedsMts, ranks } = ctx;
  const flags = _computePopulationFlags(ctx, cpuCount, chWidth);
  const numaTopology = validateNumaMemoryTopology([], { channelWidth: chWidth, cpuSockets: cpuCount, dimmCount: memoryCount, totalMemoryGb });

  return Object.assign({
    cpuCount, memoryCount, totalMemoryGb, channelWidth: chWidth, channelsPerCpu: chWidth,
    btoMemoryViolations, hasBtoMemoryInCto: btoMemoryViolations.length > 0,
    hasDdr4Memory, hasDdr5Memory, hasRdimm, hasLrdimm, hasMrdimm,
    speedsMts: Array.from(speedsMts).sort((a, b) => a - b),
    ranks: Array.from(ranks).sort(),
    numaTopology, memoryItems
  }, flags, _extractSupplyMetrics(ctx));
}

function _resolveChannelWidth(activeCatalog, items, channelWidth) {
  if (channelWidth !== null && channelWidth !== undefined) return Math.max(1, parseInt(channelWidth, 10) || 8);
  const metaChannels = Number(activeCatalog?.metadata?.channelsPerSocket);
  if (Number.isFinite(metaChannels) && metaChannels > 0) return metaChannels;
  const prodId = String(activeCatalog?.metadata?.productId || activeCatalog?.metadata?.chassis || '');
  const manifestChannels = Number(resolveManifestForKey(prodId)?.memoryArchitecture?.channelsPerSocket);
  if (Number.isFinite(manifestChannels) && manifestChannels > 0) return manifestChannels;
  const inferredSource = `${prodId} ${(items || []).map(i => i?.description || '').join(' ')}`;
  if (/dl145/i.test(inferredSource)) return 6;
  return /dl385|dl325|dl345|dl365/i.test(inferredSource) ? 12 : 8;
}

function evalMemoryChannel(items, passedCpuCount = 0, catalogData = null, isCtoChassis = false, channelWidth = null) {
  const hasExplicitCpuCount = (typeof passedCpuCount === 'number' && passedCpuCount > 0);
  let cpuCount = hasExplicitCpuCount ? passedCpuCount : 0;
  const activeCatalog = (typeof passedCpuCount === 'object' && passedCpuCount !== null) ? passedCpuCount : catalogData;
  const chWidth = _resolveChannelWidth(activeCatalog, items, channelWidth);
  const skuIndex = buildCatalogSkuIndex(activeCatalog);
  const isCto = _isCtoChassis(items, isCtoChassis);

  const ctx = {
    memoryCount: 0,
    totalMemoryGb: 0,
    hasDdr4Memory: false,
    hasDdr5Memory: false,
    hasRdimm: false,
    hasLrdimm: false,
    hasMrdimm: false,
    btoMemoryViolations: [],
    standaloneMemorySupplyErrors: [],
    highCapacityMemorySupplyAdvisories: [],
    memoryItems: [],
    speedsMts: new Set(),
    ranks: new Set(),
    capacitiesGb: new Set()
  };

  for (const it of items) {
    if (isOcaModifierTrackingRow(it.sku, it.description)) continue;
    cpuCount += _inspectMemoryOrCpuItem(it, skuIndex, isCto, hasExplicitCpuCount, ctx);
  }

  return _buildMemoryMetrics(ctx, cpuCount, chWidth);
}

module.exports = {
  evalMemoryChannel
};

