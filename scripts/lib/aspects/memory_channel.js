'use strict';
/**
 * scripts/lib/aspects/memory_channel.js — Memory & Channel Symmetry Aspect Pre-Check
 */

const { cleanBaseSKU, buildCatalogSkuIndex, isOcaModifierTrackingRow } = require('../catalog/sku.js');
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

function _processMemoryLine(it, desc, rawSku, isDdr4, isDdr5, isCto, ctx) {
  const qty = it.quantity || 1;
  ctx.memoryCount += qty;
  ctx.memoryItems.push(it);

  if (isDdr4) ctx.hasDdr4Memory = true;
  if (isDdr5) ctx.hasDdr5Memory = true;

  const isLrdimm = desc.includes('lrdimm') || desc.includes('load-reduced') || desc.includes('load reduced');
  const isMrdimm = desc.includes('mrdimm') || desc.includes('multiplexed');
  const isRdimm = (desc.includes('rdimm') || desc.includes('registered')) && !isLrdimm && !isMrdimm;

  if (isRdimm) ctx.hasRdimm = true;
  if (isLrdimm) ctx.hasLrdimm = true;
  if (isMrdimm) ctx.hasMrdimm = true;

  const gbMatch = desc.match(/(\d+)\s*gb/i);
  if (gbMatch) ctx.totalMemoryGb += (parseInt(gbMatch[1], 10) * qty);
  const mtsMatch = desc.match(/(?:ddr[45][-\s]?|pc[45][-\s]?|@)(\d{4,5})/i);
  if (mtsMatch) ctx.speedsMts.add(parseInt(mtsMatch[1], 10));
  const rankMatch = desc.match(/\b([124]rx[48])\b/i);
  if (rankMatch) ctx.ranks.add(rankMatch[1].toLowerCase());
  // Check BTO (-B21) vs FIO (-F21) within CTO base models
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

function _inspectMemoryOrCpuItem(it, skuIndex, isCto, hasExplicitCpuCount, ctx) {
  const desc = (it.description || '').toLowerCase();
  const rawSku = (it.sku || '').toUpperCase().trim();
  const cleanSku = cleanBaseSKU(it.sku);
  let role = classifyComponentRole('', desc);
  const catalogItem = skuIndex.get(cleanSku);
  if (catalogItem) {
    role = classifyComponentRole(catalogItem.parentCategory, desc);
  }
  const catRole = catalogItem?.skuData?.['Component Role'] || '';

  const isDriveOrStorage = isDriveOrStorageItem(desc, role, catRole);
  const isDdr4 = !isDriveOrStorage && isDdr4Token(desc);
  const isDdr5 = !isDriveOrStorage && isDdr5Token(desc);

  const isMemoryItem = !isDriveOrStorage && (
    role === 'Memory' ||
    desc.includes('memory') ||
    desc.includes('rdimm') ||
    desc.includes('lrdimm') ||
    desc.includes('mrdimm') ||
    desc.includes('smart kit') ||
    isDdr4 ||
    isDdr5
  );

  if (isMemoryItem) {
    _processMemoryLine(it, desc, rawSku, isDdr4, isDdr5, isCto, ctx);
    return 0;
  }

  const CPU_EXCLUSIONS = /heatsink|heat sink|fan|cable|baffle/i;
  const CPU_KEYWORDS = /processor|xeon|epyc|cpu/i;
  if (!hasExplicitCpuCount && CPU_KEYWORDS.test(desc) && !CPU_EXCLUSIONS.test(desc)) {
    return (it.quantity || 1);
  }
  return 0;
}

function _extractSupplyMetrics(ctx) {
  return {
    standaloneMemorySupplyErrors: ctx.standaloneMemorySupplyErrors,
    hasStandaloneDdr5MemoryBlock: ctx.standaloneMemorySupplyErrors.length > 0,
    highCapacityMemorySupplyAdvisories: ctx.highCapacityMemorySupplyAdvisories
  };
}

function _buildMemoryMetrics(ctx, cpuCount, chWidth) {
  const { memoryCount, totalMemoryGb, hasDdr4Memory, hasDdr5Memory, hasRdimm, hasLrdimm, hasMrdimm, btoMemoryViolations, memoryItems, speedsMts, ranks } = ctx;

  const dimmsPerCpu = cpuCount > 0 ? (memoryCount / cpuCount) : 0;
  const maxDimmsPerCpu = chWidth * 2;
  const validPopulationsByChannel = {
    6: [1, 2, 4, 6, 12],
    8: [1, 2, 4, 6, 8, 12, 16],
    12: [1, 2, 4, 6, 8, 10, 12, 24]
  };
  const validPopulations = validPopulationsByChannel[chWidth] || [1, 2, 4, 6, 8, 12, 16];
  const exceedsMaxDimms = cpuCount > 0 && dimmsPerCpu > maxDimmsPerCpu;
  const isSupportedPopulation = cpuCount > 0 && memoryCount > 0 && (memoryCount % cpuCount === 0) && validPopulations.includes(dimmsPerCpu) && !exceedsMaxDimms;
  const isBalancedChannel = cpuCount > 0 && memoryCount > 0 && (memoryCount % cpuCount === 0) && ((memoryCount / cpuCount) % chWidth === 0) && !exceedsMaxDimms;
  const hasMixedDdrGeneration = hasDdr4Memory && hasDdr5Memory;
  const hasMixedMemoryTypes = (hasRdimm && (hasLrdimm || hasMrdimm)) || (hasLrdimm && hasMrdimm);
  const hasMixedSpeeds = speedsMts.size > 1;
  const hasMixedRanks = ranks.size > 1;
  const dimmsPerChannel = chWidth > 0 ? dimmsPerCpu / chWidth : 0;
  const is2DpcSpeedDerated = dimmsPerChannel > 1 && Math.max(0, ...speedsMts) >= 5600;
  const isInvalidChannelConfiguration = (memoryCount > 0 && cpuCount > 0 && !isSupportedPopulation) || (memoryCount > 0 && cpuCount === 0);
  const needsMemory = cpuCount > 0 && memoryCount === 0;
  const numaTopology = validateNumaMemoryTopology([], {
    channelWidth: chWidth,
    cpuSockets: cpuCount,
    dimmCount: memoryCount,
    totalMemoryGb
  });

  return Object.assign({
    cpuCount,
    memoryCount,
    totalMemoryGb,
    channelWidth: chWidth,
    channelsPerCpu: chWidth,
    dimmsPerCpu,
    isSupportedPopulation,
    isBalancedChannel,
    isInvalidChannelConfiguration,
    needsMemory,
    btoMemoryViolations,
    hasBtoMemoryInCto: btoMemoryViolations.length > 0,
    hasDdr4Memory,
    hasDdr5Memory,
    hasMixedDdrGeneration,
    hasRdimm,
    hasLrdimm,
    hasMrdimm,
    hasMixedMemoryTypes,
    speedsMts: Array.from(speedsMts).sort((a, b) => a - b),
    ranks: Array.from(ranks).sort(),
    hasMixedSpeeds,
    hasMixedRanks,
    is2DpcSpeedDerated,
    numaTopology,
    memoryItems
  }, _extractSupplyMetrics(ctx));
}

function evalMemoryChannel(items, passedCpuCount = 0, catalogData = null, isCtoChassis = false, channelWidth = null) {
  const hasExplicitCpuCount = (typeof passedCpuCount === 'number' && passedCpuCount > 0);
  let cpuCount = hasExplicitCpuCount ? passedCpuCount : 0;
  const activeCatalog = (typeof passedCpuCount === 'object' && passedCpuCount !== null) ? passedCpuCount : catalogData;
  const prodId = String(activeCatalog?.metadata?.productId || activeCatalog?.metadata?.chassis || '');
  const manifestChannels = Number(resolveManifestForKey(prodId)?.memoryArchitecture?.channelsPerSocket);
  const metaChannels = Number(activeCatalog?.metadata?.channelsPerSocket);
  const inferredWidth = /dl145/i.test(prodId)
    ? 6
    : (/dl385|dl325|dl345/i.test(prodId) ? 12 : 8);
  const chWidth = Math.max(1, parseInt(channelWidth ?? (Number.isFinite(metaChannels) && metaChannels > 0 ? metaChannels : (Number.isFinite(manifestChannels) && manifestChannels > 0 ? manifestChannels : inferredWidth)), 10) || 8);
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
    ranks: new Set()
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

