'use strict';
/**
 * scripts/lib/aspects/power_environment.js — Power & Environmental Aspect Pre-Check
 */

const { cleanBaseSKU, buildCatalogSkuIndex, isOcaModifierTrackingRow, resolveEffectiveItemDescription } = require('../catalog/sku.js');
const { classifyComponentRole } = require('../catalog/product_meta.js');
const { resolveManifestForKey } = require('../rules/product_manifest_loader.js');

// GPU TDP lookup by description keyword (watts). Ordered by most-specific first.
// Source: NVIDIA product spec sheets (TDP at max boost).
const GPU_TDP_TABLE = [
  { keywords: ['h200'],  tdpW: 700 },
  { keywords: ['h100'],  tdpW: 700 },
  { keywords: ['a100'],  tdpW: 400 },
  { keywords: ['a800'],  tdpW: 400 },
  { keywords: ['l40s'],  tdpW: 350 },
  { keywords: ['a40'],   tdpW: 300 },
  { keywords: ['a30'],   tdpW: 165 },
  { keywords: ['l40 '],  tdpW: 300 }, // L40 (not L40S)
  { keywords: ['l4'],    tdpW: 72  },
  { keywords: ['a16'],   tdpW: 250 },
  { keywords: ['a2'],    tdpW: 60  },
  { keywords: ['rtx 6000'], tdpW: 300 },
  { keywords: ['rtx 4500'], tdpW: 210 },
];

/**
 * Estimate GPU TDP based on description keywords.
 * Returns watts; defaults to 300W if model not recognized.
 * @param {string} desc - Lowercase item description
 * @returns {number}
 */
function _estimateGpuTdpW(desc) {
  const { lookupGpuQuickSpecs } = require('../catalog/gpu_specs_lookup.js');
  const spec = lookupGpuQuickSpecs(desc);
  if (spec && Number.isFinite(spec.tdpWatts) && spec.tdpWatts > 0) return spec.tdpWatts;
  for (const entry of GPU_TDP_TABLE) {
    if (entry.keywords.some(kw => desc.includes(kw))) return entry.tdpW;
  }
  return 300; // Conservative default for unknown GPU models
}

const GPU_EXCLUSION_RE = /\b(?:cable|cord|baffle|riser|enablement|fio\s*configuration|bridge|nvlink)\b/i;
const GPU_KEYWORD_RE = /\b(?:nvidia|a100|l40s|h100|gpu)\b/i;

function estimateSystemPowerWatts(it, desc, role) {
  const qty = it.quantity || 1;
  let total = 0;
  if (role === 'Processor' || /\b(?:processor|xeon|epyc)\b/i.test(desc)) {
    const tdpMatch = desc.match(/(\d{2,3})\s*w/i);
    total += (tdpMatch ? parseInt(tdpMatch[1], 10) : 205) * qty;
  }
  if ((role === 'GPU / Accelerator' || GPU_KEYWORD_RE.test(desc)) && !GPU_EXCLUSION_RE.test(desc)) {
    total += _estimateGpuTdpW(desc) * qty;
  }
  if (role === 'Memory' || desc.includes('rdimm') || desc.includes('ddr5')) total += 8 * qty;
  if ((role === 'Drive Cage / Drive' || /\b(?:ssd|hdd|nvme)\b/i.test(desc)) && !desc.includes('cage') && !desc.includes('controller')) {
    total += 15 * qty;
  }
  return total;
}

function parseDl380aGpuModeCapacity(desc) {
  if (!desc.includes('dl380a') || !desc.includes('fio configuration')) return 0;
  const match = desc.match(/(\d+)\s*(?:double[\s-]*wide|dw)\b/i);
  return match ? parseInt(match[1], 10) : 0;
}

function isGpuModeConfiguration(desc) {
  return parseDl380aGpuModeCapacity(desc) > 0;
}

function _tallyDl380aGpuFlags(tally, fullDesc, desc, it, role) {
  if (fullDesc.includes('dl380a')) {
    tally.isDl380aGpuChassis = true;
    const isCto = !fullDesc.includes('fio configuration') &&
      (fullDesc.includes('configure-to-order') || fullDesc.includes('cto server') || fullDesc.includes('server'));
    if (isCto) tally.dl380aServerCount += (it.quantity || it.qty || 1);
  }
  const gpuModeCapacity = parseDl380aGpuModeCapacity(desc);
  if (gpuModeCapacity > 0) {
    tally.hasDl380aDoubleWideGpu = true;
    tally.dl380aGpuModeCapacity = Math.max(tally.dl380aGpuModeCapacity, gpuModeCapacity);
  } else if (role === 'GPU / Accelerator' || desc.includes('gpu accelerator')) {
    tally.actualGpuCount += (it.quantity || it.qty || 1);
  }
}

function tallyChassisFormFactor(tally, it, desc, sku, role, skuIndex = null) {
  const catDesc = skuIndex ? (skuIndex.get(sku)?.skuData?.Description || '').toLowerCase() : '';
  const fullDesc = `${desc} ${catDesc}`;

  if (fullDesc.includes('synergy') && fullDesc.includes('12000') && (fullDesc.includes('frame') || fullDesc.includes('configure-to-order'))) {
    tally.isSynergy12000Frame = true;
  }
  if (fullDesc.includes('alletra')) tally.isAlletraStorage = true;
  if (fullDesc.includes('storeever') || fullDesc.includes('msl3040')) tally.isStoreEverTape = true;
  if (fullDesc.includes('switch') || fullDesc.includes('aruba') || fullDesc.includes('sn3600')) tally.isNetworkSwitch = true;
  if (fullDesc.includes('dl145')) tally.isDl145EdgeChassis = true;
  if (fullDesc.includes('dl560') || fullDesc.includes('dl580')) tally.isFourSocketChassis = true;
  _tallyDl380aGpuFlags(tally, fullDesc, desc, it, role);
}

function _tallyPsuWattageAndCurrent(tally, desc, it, sku) {
  const qty = it.quantity || it.qty || 1;
  tally.psuCount += qty;
  if (sku && !tally.existingPsuSku) tally.existingPsuSku = sku;
  const psuWMatch = desc.match(/(\d{3,4})\s*w/i);
  if (psuWMatch) {
    const w = parseInt(psuWMatch[1], 10);
    if (w > tally.maxPsuWattage) tally.maxPsuWattage = w;
    tally.psuWattages.add(w);
  }
  const isDc = /(?:\d\s*v\s*dc\b|\bdc\b)/i.test(desc) || desc.includes('hvdc');
  if (isDc) {
    tally.hasDcPowerSupply = true;
    tally.dcPsuCount = (tally.dcPsuCount || 0) + qty;
  } else {
    tally.hasAcPowerSupply = true;
    tally.acPsuCount = (tally.acPsuCount || 0) + qty;
  }
}

function _isPsuDescription(desc) {
  if (/\b(?:blank|cable|cord|jumper|adapter|lug|enablement|baffle|holder)\b/i.test(desc)) return false;
  return desc.includes('power supply') || desc.includes('pwr sply') ||
    desc.includes('pwr supply') || desc.includes('flex slot') ||
    desc.includes('psu') || /\bfs\s+(?:plat|tit)/i.test(desc);
}

function _tallyPsuEfficiency(tally, desc, it) {
  const qty = it.quantity || it.qty || 1;
  if (desc.includes('platinum') || desc.includes('plat psu') || /\bfs\s+plat\b|\bplat\s+ht\s+plg\b/i.test(desc)) {
    tally.hasPlatinumPsu = true;
    tally.platinumPsuCount = (tally.platinumPsuCount || 0) + qty;
  }
  if (desc.includes('titanium') || desc.includes('titn psu') || /\bfs\s+tit/i.test(desc)) {
    tally.hasTitaniumPsu = true;
    tally.titaniumPsuCount = (tally.titaniumPsuCount || 0) + qty;
  }
  if (desc.includes('2650w') && desc.includes('titanium')) {
    tally.synergyTitanium2650wCount += qty;
  }
}

function _tallyPowerKits(tally, desc, sku, dcLugSku, mandatorySkus = {}) {
  if ((dcLugSku && sku === dcLugSku) || desc.includes('lug kit') || desc.includes('cable lug') ||
      (mandatorySkus?.DC_LUG_KIT?.sku && sku === cleanBaseSKU(mandatorySkus.DC_LUG_KIT.sku))) {
    tally.hasDcLugKit = true;
  }
  if (desc.includes('ce mark removal') || desc.includes('ce mark') ||
      (mandatorySkus?.CE_REMOVAL_KIT?.sku && sku === cleanBaseSKU(mandatorySkus.CE_REMOVAL_KIT.sku))) {
    tally.hasCeRemovalKit = true;
  }
}

function tallyPsuAndCabling(tally, it, desc, sku, role, dcLugSku, mandatorySkus = {}) {
  if ((role === 'Power Supply' || _isPsuDescription(desc)) && !/\b(?:blank|cable|cord|jumper|adapter|lug|enablement|baffle|holder)\b/i.test(desc)) {
    _tallyPsuWattageAndCurrent(tally, desc, it, sku);
    _tallyPsuEfficiency(tally, desc, it);
  }
  _tallyPowerKits(tally, desc, sku, dcLugSku, mandatorySkus);
}

function tallyPowerHardware(tally, it, desc, sku, role, dcLugSku, skuIndex = null, mandatorySkus = {}) {
  tallyChassisFormFactor(tally, it, desc, sku, role, skuIndex);
  tallyPsuAndCabling(tally, it, desc, sku, role, dcLugSku, mandatorySkus);
}

function getDl380aPsuRequirement(tally) {
  if (!tally.isDl380aGpuChassis) return { modeCapacity: 0, requiredCountPerServer: 0, requiredCount: 0 };
  const serverCount = Math.max(1, tally.dl380aServerCount);
  const modeCapacity = tally.dl380aGpuModeCapacity || Math.ceil(tally.actualGpuCount / serverCount);
  if (modeCapacity <= 0) return { modeCapacity: 0, requiredCountPerServer: 0, requiredCount: 0 };
  const requiredCountPerServer = modeCapacity > 4 ? 8 : 5;
  return { modeCapacity, requiredCountPerServer, requiredCount: requiredCountPerServer * serverCount };
}

function checkDl380aPsuCompliance(tally) {
  const requirement = getDl380aPsuRequirement(tally);
  const wattages = [...tally.psuWattages];
  const hasMixedWattages = wattages.length > 1;
  const hasSupportedWattage = wattages.length === 1 && (wattages[0] === 2400 || wattages[0] === 3200);
  return {
    ...requirement,
    hasMixedWattages,
    hasSupportedWattage,
    hasShortage: requirement.requiredCount > 0 && (
      tally.psuCount < requirement.requiredCount || !hasSupportedWattage || hasMixedWattages
    )
  };
}

function checkLot9CeRemovalNeeds(tally, estimatedNodeWattage) {
  return tally.hasPlatinumPsu && !tally.hasTitaniumPsu && estimatedNodeWattage >= 500 && !tally.hasCeRemovalKit;
}

function _isMultiClusterHeterogeneousTender(items, serverCount) {
  if (!serverCount || serverCount <= 1 || !Array.isArray(items)) return false;
  const psuRows = items.filter(it => !isOcaModifierTrackingRow(it.sku, it.description) && _isPsuDescription((it.description || '').toLowerCase()));
  if (psuRows.length < 2) return false;
  const allEvenPairs = psuRows.every(it => { const q = it.quantity || it.qty || 1; return q >= 2 && q % 2 === 0; });
  if (!allEvenPairs) return false;
  const cpuSkus = new Set(items.filter(it => /\b(?:processor|xeon|epyc)\b/i.test(it.description || '') && !/\b(?:heat\s*sink|heatsink|fan|cable|baffle)\b/i.test(it.description || '')).map(it => cleanBaseSKU(it.sku || it.description)));
  const ctoSkus = new Set(items.filter(it => /\b(?:configure-to-order|cto\s*server)\b/i.test(it.description || '')).map(it => cleanBaseSKU(it.sku || it.description)));
  return cpuSkus.size > 1 || ctoSkus.size > 1;
}

function checkMixedWattagePsus(tally, items, serverCount) {
  if (_isMultiClusterHeterogeneousTender(items, serverCount)) return false;
  if (tally.psuWattages.size > 1) return true;
  if (serverCount <= 1 || !serverCount) return false;
  return items.filter(it => {
    if (isOcaModifierTrackingRow(it.sku, it.description)) return false;
    return _isPsuDescription((it.description || '').toLowerCase());
  }).some(it => ((it.quantity || it.qty || 1) % 2) !== 0);
}

function checkMixedEfficiencyPsus(tally, serverCount = 1, items = []) {
  if (_isMultiClusterHeterogeneousTender(items, serverCount)) return false;
  return tally.hasPlatinumPsu && tally.hasTitaniumPsu;
}

function checkDl145PsuOversizing(tally) {
  return tally.isDl145EdgeChassis && tally.maxPsuWattage > 1000;
}

function _resolveEffectiveServerCount(serverCount, catalogData) {
  if (typeof serverCount === 'number' && serverCount > 0) {
    return serverCount;
  }
  if (typeof serverCount === 'object' && serverCount && typeof serverCount.serverCount === 'number') {
    return serverCount.serverCount;
  }
  if (typeof catalogData === 'object' && catalogData && typeof catalogData.serverCount === 'number') {
    return catalogData.serverCount;
  }
  return 1;
}

function _checkPsuDerating(tally, estimatedNodeWattage, options = {}) {
  const inputVoltage = String(options.inputVoltage || '').toLowerCase();
  const isLowLine = /\b(?:100v|110v|115v|120v|127v|low[\s-]*line)\b/i.test(inputVoltage);
  const isHighLine = /\b(?:200v|208v|220v|230v|240v|high[\s-]*line)\b/i.test(inputVoltage);

  let deratedWattage = tally.maxPsuWattage;
  let hasLowLineDerating = false;
  let lowLineUnsupported = false;

  if (isLowLine) {
    if (tally.hasTitaniumPsu || tally.maxPsuWattage > 1600) {
      deratedWattage = 0;
      lowLineUnsupported = true;
      hasLowLineDerating = true;
    } else if (tally.maxPsuWattage === 1600) {
      deratedWattage = 1000;
      hasLowLineDerating = true;
    }
  }

  const hasDeratedDeficit = isLowLine && (lowLineUnsupported || deratedWattage < estimatedNodeWattage);
  const isInputVoltageUnspecified = !isLowLine && !isHighLine && !tally.hasDcPowerSupply;

  return {
    isLowLine,
    isHighLine,
    deratedWattage,
    hasLowLineDerating,
    lowLineUnsupported,
    hasDeratedDeficit,
    isInputVoltageUnspecified
  };
}

function _resolveMaxPsuBaysPerNode(tally) {
  if (Number.isFinite(Number(tally.manifestMaxPsuBays)) && Number(tally.manifestMaxPsuBays) > 0) {
    return Number(tally.manifestMaxPsuBays);
  }
  if (tally.isSynergy12000Frame) return 12;
  if (tally.isDl380aGpuChassis) return 8;
  if (tally.isFourSocketChassis) return 4;
  return 2;
}

function _buildPowerEvaluationResult(tally, items, effectiveServerCount, totalHardwareWatts, options = {}) {
  if (tally.psuCount > 0 && tally.maxPsuWattage === 0) {
    tally.maxPsuWattage = 800;
  }

  const estimatedHardwareWattsPerNode = Math.round(totalHardwareWatts / effectiveServerCount);
  const estimatedNodeWattage = estimatedHardwareWattsPerNode + 150;
  const requiredWattageWithHeadroom = Math.ceil(estimatedNodeWattage * 1.20);
  const rawPsusPerNode = Math.max(1, Math.floor(tally.psuCount / effectiveServerCount));
  const psusPerNode = Math.min(rawPsusPerNode, _resolveMaxPsuBaysPerNode(tally));
  const redundantActivePsus = psusPerNode >= 2 ? (psusPerNode - 1) : 1;
  const effectiveNodePsuCapacityW = tally.maxPsuWattage * redundantActivePsus;
  const derating = _checkPsuDerating(tally, estimatedNodeWattage, { ...options, redundantActivePsus });
  const hasPsuHeadroomDeficit = tally.psuCount > 0 && effectiveNodePsuCapacityW < requiredWattageWithHeadroom;
  const hasPsuWattageDeficit = (tally.psuCount > 0 && effectiveNodePsuCapacityW < estimatedNodeWattage) || derating.hasDeratedDeficit;
  const needsHighLine220v = (estimatedNodeWattage > 800 && tally.maxPsuWattage >= 1600) || derating.hasDeratedDeficit;
  const needsCeRemovalKit = checkLot9CeRemovalNeeds(tally, estimatedNodeWattage);
  const hasSynergyRedundantPowerError = tally.isSynergy12000Frame && ![6, 12].includes(tally.synergyTitanium2650wCount);
  const dl380aPsu = checkDl380aPsuCompliance(tally);

  const hasIntegratedPower = Boolean(tally.isAlletraStorage || tally.isStoreEverTape || tally.isNetworkSwitch);
  return {
    hasAcPowerSupply: tally.hasAcPowerSupply,
    hasDcPowerSupply: tally.hasDcPowerSupply,
    hasMixedAcDcPower: tally.hasAcPowerSupply && tally.hasDcPowerSupply,
    acPsuCount: tally.acPsuCount,
    dcPsuCount: tally.dcPsuCount,
    hasDcLugKit: tally.hasDcLugKit,
    hasPlatinumPsu: tally.hasPlatinumPsu,
    hasTitaniumPsu: tally.hasTitaniumPsu,
    hasCeRemovalKit: tally.hasCeRemovalKit,
    needsCeRemovalKit,
    psuCount: tally.psuCount,
    existingPsuSku: tally.existingPsuSku || null,
    maxPsuWattage: tally.maxPsuWattage,
    activePsuWattage: effectiveNodePsuCapacityW,
    psuHeadroomLimit: Math.round(effectiveNodePsuCapacityW * 0.8),
    derating,
    estimatedNodeWattage,
    requiredWattageWithHeadroom,
    hasPsuHeadroomDeficit,
    hasPsuWattageDeficit,
    needsHighLine220v,
    isSynergy12000Frame: tally.isSynergy12000Frame,
    synergyTitanium2650wCount: tally.synergyTitanium2650wCount,
    hasSynergyRedundantPowerError,
    isDl380aGpuChassis: tally.isDl380aGpuChassis,
    dl380aGpuModeCapacity: dl380aPsu.modeCapacity,
    requiredDl380aPsuCountPerServer: dl380aPsu.requiredCountPerServer,
    requiredDl380aPsuCount: dl380aPsu.requiredCount,
    hasMixedPsuWattages: dl380aPsu.hasMixedWattages,
    hasMixedWattagePsus: checkMixedWattagePsus(tally, items, effectiveServerCount),
    hasMixedEfficiencyPsus: checkMixedEfficiencyPsus(tally, effectiveServerCount, items),
    platinumPsuCount: tally.platinumPsuCount || 0,
    titaniumPsuCount: tally.titaniumPsuCount || 0,
    hasSupportedDl380aPsuWattage: dl380aPsu.hasSupportedWattage,
    hasDl380aGpuPsuShortage: dl380aPsu.hasShortage,
    isDl145EdgeChassis: tally.isDl145EdgeChassis,
    hasDl145PsuOversizing: checkDl145PsuOversizing(tally),
    hasIntegratedPower,
    minPsusRequired: hasIntegratedPower ? 0 : effectiveServerCount,
    hasZeroPsus: tally.psuCount === 0 && !hasIntegratedPower
  };
}

function evalPowerEnvironment(items, catalogData = null, mandatorySkus = {}, serverCount = 1, options = {}) {
  const effectiveServerCount = Math.max(1, _resolveEffectiveServerCount(serverCount, catalogData));
  const chassisKey = catalogData?.metadata?.productId || catalogData?.metadata?.chassis || mandatorySkus?._chassisId || '';
  const manifest = resolveManifestForKey(chassisKey);
  const manifestMaxPsuBays = catalogData?.metadata?.maxPsuBays ?? manifest?.maxPsuBays ?? null;

  const tally = {
    manifestMaxPsuBays,
    hasAcPowerSupply: false,
    hasDcPowerSupply: false,
    acPsuCount: 0,
    dcPsuCount: 0,
    hasDcLugKit: false,
    hasPlatinumPsu: false,
    hasTitaniumPsu: false,
    hasCeRemovalKit: false,
    psuCount: 0,
    maxPsuWattage: 0,
    psuWattages: new Set(),
    isSynergy12000Frame: false,
    synergyTitanium2650wCount: 0,
    isDl380aGpuChassis: false,
    hasDl380aDoubleWideGpu: false,
    dl380aGpuModeCapacity: 0,
    dl380aServerCount: 0,
    actualGpuCount: 0,
    isDl145EdgeChassis: false
  };

  let totalHardwareWatts = 0;
  const { resolveComponentByRole } = require('../taxonomy/sku_resolver.js');
  const resolvedDcLug = resolveComponentByRole(catalogData, { role: 'Cable Kit', keywords: ['dc lug', 'lug kit'], preferredSku: mandatorySkus.DC_LUG_KIT?.sku });
  const dcLugSku = cleanBaseSKU(resolvedDcLug.sku || mandatorySkus.DC_LUG_KIT?.sku || '');
  const skuIndex = buildCatalogSkuIndex(catalogData);

  for (const it of items) {
    if (isOcaModifierTrackingRow(it.sku, it.description)) continue;
    const desc = resolveEffectiveItemDescription(it, skuIndex).toLowerCase();
    const sku = cleanBaseSKU(it.sku);

    let role = classifyComponentRole('', desc);
    const catalogItem = skuIndex.get(sku);
    if (catalogItem) {
      role = classifyComponentRole(catalogItem.parentCategory, desc);
    }

    if (!isGpuModeConfiguration(desc)) {
      totalHardwareWatts += estimateSystemPowerWatts(it, desc, role);
    }
    tallyPowerHardware(tally, it, desc, sku, role, dcLugSku, skuIndex, mandatorySkus);
  }

  return _buildPowerEvaluationResult(tally, items, effectiveServerCount, totalHardwareWatts, options);
}

module.exports = {
  evalPowerEnvironment
};
