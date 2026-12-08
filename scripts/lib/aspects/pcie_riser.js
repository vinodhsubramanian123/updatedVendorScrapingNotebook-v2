'use strict';
/**
 * scripts/lib/aspects/pcie_riser.js — PCIe Slot Capacity & Riser Aspect Pre-Check
 */

const { cleanBaseSKU, buildCatalogSkuIndex, isOcaModifierTrackingRow } = require('../catalog/sku.js');
const { classifyComponentRole } = require('../catalog/product_meta.js');
const { resolveManifestForKey } = require('../rules/product_manifest_loader.js');

function isGpuComponent(role, desc) {
  if (desc.includes('fio configuration')) return false;
  if (desc.includes('bridge') || desc.includes('nvlink')) return false;
  if (desc.includes('cable') || desc.includes('cord')) return false;
  if (role === 'GPU / Accelerator') return true;
  return desc.includes('nvidia') || desc.includes('a100') || desc.includes('l40s') || 
         desc.includes('h100') || desc.includes('l4') || desc.includes('a16') || 
         desc.includes('a30') || desc.includes('a40') || desc.includes('gpu accelerator');
}

function isExcludedPcieRole(role) {
  return role === 'Transceiver' || role === 'Cable Kit' || role === 'Storage Battery' || 
         role === 'Boot Device' || role === 'Chassis Infrastructure' || 
         role === 'Service & Support' || role === 'Operating System / License' ||
         role === 'PCIe Riser';
}

// Registered dual-GPU factory power cable kits across product lines
const REGISTERED_DUAL_GPU_CABLE_SKUS = new Set([
  'P74700-B21', // HPE ProLiant DL380a Gen12 GPU 16-pin FIO Cable Kit (Powers 2 GPUs)
  'P83526-B21'  // HPE ProLiant DL380a Gen12 GPU Dual Power Cable Kit
]);

// Registered single-GPU auxiliary power cable kits across product lines
const REGISTERED_SINGLE_GPU_CABLE_SKUS = new Set([
  'P52410-B21', // HPE ProLiant DL380 Gen11/Gen12 GPU Power Cable Kit
  'P52411-B21', // HPE ProLiant DL380 Gen11/Gen12 GPU Aux Cable Kit
  'P76450-B21', // HPE ProLiant DL380 Gen12 GPU Auxiliary Power Cable Kit
  'P48816-B21'  // HPE ProLiant DL380 Gen11 GPU Power Cable Kit
]);

function resolveGpuCableCapacity(sku, desc, mandatorySkus = {}) {
  const cleanSku = cleanBaseSKU(sku);
  // 1. Mandatory SKU configuration override (requires exact nonempty SKU match)
  if (mandatorySkus?.GPU_POWER_CABLE_KIT?.sku && cleanSku) {
    const configuredSku = cleanBaseSKU(mandatorySkus.GPU_POWER_CABLE_KIT.sku);
    if (configuredSku && configuredSku === cleanSku) {
      if (Number.isSafeInteger(mandatorySkus.GPU_POWER_CABLE_KIT.capacity) && mandatorySkus.GPU_POWER_CABLE_KIT.capacity > 0) {
        return mandatorySkus.GPU_POWER_CABLE_KIT.capacity;
      }
      if (mandatorySkus.GPU_POWER_CABLE_KIT.dualGpu === true) return 2;
    }
  }

  // 2. Known dual-GPU cable registry
  if (cleanSku && REGISTERED_DUAL_GPU_CABLE_SKUS.has(cleanSku)) return 2;

  // 3. Physical wiring semantics in description
  const d = String(desc || '').toLowerCase();
  const hasDualWiringSemantics =
    d.includes('dual gpu') ||
    d.includes('2-gpu') ||
    d.includes('dual-gpu') ||
    d.includes('12vhpwr dual') ||
    d.includes('dual power cable kit') ||
    d.includes('dual 16-pin') ||
    d.includes('2x 16-pin') ||
    d.includes('2x16-pin');

  if (hasDualWiringSemantics) return 2;

  // 4. Default for evidenced single-GPU cables
  return 1;
}

function isEvidencedGpuPowerCable(sku, desc, role, isDl380a, mandatorySkus = {}) {
  const cleanSku = cleanBaseSKU(sku);
  if (mandatorySkus?.GPU_POWER_CABLE_KIT?.sku && cleanSku === cleanBaseSKU(mandatorySkus.GPU_POWER_CABLE_KIT.sku)) {
    return true;
  }
  if (REGISTERED_DUAL_GPU_CABLE_SKUS.has(cleanSku) || REGISTERED_SINGLE_GPU_CABLE_SKUS.has(cleanSku)) return true;

  const d = String(desc || '').toLowerCase();
  const hasGpuToken = d.includes('gpu') || d.includes('12vhpwr') || (role === 'Power Cable' && d.includes('gpu'));
  if (!hasGpuToken) return false;

  const hasPowerOrCableToken =
    d.includes('power') ||
    d.includes('cable') ||
    d.includes('aux') ||
    d.includes('12vhpwr') ||
    d.includes('16-pin');

  if (hasPowerOrCableToken) return true;
  if (isDl380a && (d.includes('cable kit') || d.includes('power cable'))) return true;

  return false;
}

function _isRiserFioTriggerDesc(desc) {
  return desc.includes('fio bundle') || /\briser\s+x\d+\s+fio\b/i.test(desc);
}

function _tallyGen12McioRiserAndDaTriggers(tally, desc) {
  if (desc.includes('primary') && _isRiserFioTriggerDesc(desc) && !desc.includes('direct attach')) {
    tally.hasPrimaryCableKit = true;
    tally.hasRiserX16FioTrigger = true;
  }
  if (desc.includes('secondary') && _isRiserFioTriggerDesc(desc) && !desc.includes('direct attach')) {
    tally.hasSecondaryCableKit = true;
    tally.hasRiserX16FioTrigger = true;
  }
  if (/\b(24sff|16sff|12edsff|36edsff)\b/.test(desc) && desc.includes('fio bundle') &&
      (desc.includes('direct attach') || desc.includes('ocp balanced') || desc.includes('retimer'))) {
    tally.hasDirectAttachMcioTrigger = true;
  }
}

function tallyPcieCablesAndGpus(tally, desc, sku, qty, role, mandatorySkus = {}) {
  const isPrimaryCable = (desc.includes('primary') && (desc.includes('cable kit') || desc.includes('prim cbl') || desc.includes('riser cable'))) ||
                         desc.includes('riser 1/6') ||
                         (role === 'PCIe Riser Cable' && desc.includes('primary')) ||
                         (mandatorySkus?.PRIMARY_CABLE_KIT?.sku && sku === cleanBaseSKU(mandatorySkus.PRIMARY_CABLE_KIT.sku));
  if (isPrimaryCable) {
    tally.hasPrimaryCableKit = true;
  }

  const isSecondaryCable = (desc.includes('secondary') && (desc.includes('cable kit') || desc.includes('sec cbl') || desc.includes('riser cable'))) ||
                           desc.includes('riser 2/5') ||
                           (role === 'PCIe Riser Cable' && desc.includes('secondary')) ||
                           (mandatorySkus?.SECONDARY_CABLE_KIT?.sku && sku === cleanBaseSKU(mandatorySkus.SECONDARY_CABLE_KIT.sku));
  if (isSecondaryCable) {
    tally.hasSecondaryCableKit = true;
  }

  if (isEvidencedGpuPowerCable(sku, desc, role, tally.isDl380a, mandatorySkus)) {
    tally.hasGpuPowerCableKit = true;
    const capacityPerKit = resolveGpuCableCapacity(sku, desc, mandatorySkus);
    tally.gpuPowerCableKitCount += (qty * capacityPerKit);
  }

  if (isGpuComponent(role, desc)) {
    tally.gpuCount += qty;
  }
}

function _isPcieExcluded(role, desc, isDl380a) {
  if (isExcludedPcieRole(role)) return true;
  if (role === 'Drive Cage / Drive' || role === 'Chassis' || role === 'Power Supply') return true;
  if (/\b(?:ssd|hdd|hard\s*drive|solid\s*state|u\.3|u\.2|edsff|e3\.s|cto\s*server|power\s*supply\s*adapter)\b/i.test(desc)) return true;
  if (desc.includes('fio configuration')) return true;
  if (desc.includes('bridge') || desc.includes('nvlink')) return true;
  if (desc.includes('rear fio kit') || desc.includes('pcie rear kit') || (desc.includes('rear') && desc.includes('fio kit'))) return true;
  if (isDl380a && isGpuComponent(role, desc)) return true;
  return false;
}

function _isInternalOrOcp(desc) {
  return desc.includes('ocp') || desc.includes('embedded') || 
         desc.includes('lom') || desc.includes('cable') || 
         desc.includes('cage') || desc.includes('battery') || 
         desc.includes('cache expansion') || desc.includes('cache module');
}

function _isX16PcieCard(role, desc) {
  return role === 'GPU / Accelerator' || desc.includes('gpu') ||
         desc.includes('x16') || desc.includes('100gb') ||
         desc.includes('200gb') || desc.includes('400gb') ||
         desc.includes('infiniband') || desc.includes('mellanox') ||
         desc.includes('nvidia') || /\b(h100|h200|l40|l4|a100|rtx|b200|mi300|gaudi)\b/i.test(desc);
}

function tallyPcieCardDemand(tally, desc, qty, role, isDl380a = false) {
  if (_isPcieExcluded(role, desc, isDl380a)) return;

  const isPcieCandidate = role === 'GPU / Accelerator' || role === 'Network Adapter' || 
                          role === 'Storage Controller' || role === 'Fibre Channel HBA' || 
                          desc.includes('adapter') || desc.includes('controller') || 
                          desc.includes('hba') || desc.includes('nvidia') || 
                          desc.includes('pcie') || desc.includes('gpu');

  if (isPcieCandidate && !_isInternalOrOcp(desc)) {
    tally.requiredPcieCards += qty;
    if (_isX16PcieCard(role, desc)) {
      tally.x16RequiredCount += qty;
    }
  }
}

function isRiserCableOrAccessory(role, desc, sku) {
  if (_isRiserFioTriggerDesc(desc)) return true;
  if (role === 'Cable Kit' || role === 'PCIe Riser Cable') return true;
  if (desc.includes('cable') || desc.includes('cbl') || desc.includes('cord')) return true;
  if (sku === 'P56073-B21' || sku === 'P56074-B21') return true;
  if (desc.includes('blank') || desc.includes('bracket') || desc.includes('baffle')) return true;
  return false;
}

function tallyRiserCards(tally, desc, sku, qty, role) {
  if (isRiserCableOrAccessory(role, desc, sku)) return;
  if (role === 'PCIe Riser' || desc.includes('riser') || desc.includes('rear fio kit') || (desc.includes('pcie rear') && desc.includes('kit'))) {
    const parsedSlots = parseRiserSlotCount(desc);
    const position = desc.includes('secondary') || desc.includes('sec riser')
      ? 'SECONDARY'
      : (desc.includes('tertiary') || desc.includes('tert riser') ? 'TERTIARY' : 'PRIMARY');
    tally.riserEvidence.push({ sku, description: desc, position, quantity: qty, slotsPerRiser: parsedSlots.slots, evidence: parsedSlots.evidence });
    if (position === 'PRIMARY') {
      tally.primaryRiserCount += qty;
    } else if (position === 'SECONDARY') {
      tally.secondaryRiserCount += qty;
    } else if (position === 'TERTIARY') {
      tally.tertiaryRiserCount += qty;
    }
  }
}

function parseRiserSlotCount(description) {
  const desc = String(description || '').toLowerCase();
  const repeatedLanes = desc.match(/\bx(?:4|8|16)(?:\s*\/\s*x(?:4|8|16))+/i);
  if (repeatedLanes) return { slots: repeatedLanes[0].split('/').length, evidence: 'CATALOG_LANE_LAYOUT' };
  const multiplier = desc.match(/\b(\d+)\s*x\s*(?:4|8|16)\b/i) || desc.match(/\b(\d+)x(?:4|8|16)\b/i);
  if (multiplier) return { slots: Number(multiplier[1]), evidence: 'CATALOG_LANE_MULTIPLIER' };
  return { slots: desc.includes('tertiary') ? 2 : 3, evidence: 'LEGACY_POSITION_FALLBACK' };
}

function _isCtoServerBaseEntry(sku, desc, role, catalogItem) {
  if (!desc || desc.includes('synergy') || desc.includes('compute module')) return false;
  if (role === 'Chassis Infrastructure' || role === 'Cable Kit') return false;
  if (desc.includes('drive cage') || desc.includes('riser') || desc.includes('adapter') || desc.includes('processor')) return false;
  const optType = String(catalogItem?.skuData?.['Option Type'] || '').toUpperCase();
  const catRole = String(catalogItem?.skuData?.['Component Role'] || '').toLowerCase();
  if (optType === 'CTO' || catRole.includes('base chassis') || catRole.includes('server chassis')) return true;
  return /configure-to-order|\b(?:nc\s*)?cto\s*server\b|\bnc\s+cto\b|\bcto\s*\d+u\b/i.test(desc);
}

function tallyPcieItems(items, catalogData, mandatorySkus = {}) {
  const skuIndex = buildCatalogSkuIndex(catalogData);
  const tally = {
    requiredPcieCards: 0,
    x16RequiredCount: 0,
    gpuCount: 0,
    primaryRiserCount: 0,
    secondaryRiserCount: 0,
    tertiaryRiserCount: 0,
    hasCtoServerBase: false,
    hasPrimaryCableKit: false,
    hasSecondaryCableKit: false,
    hasRiserX16FioTrigger: false,
    hasDirectAttachMcioTrigger: false,
    gpuPowerCableKitCount: 0,
    hasGpuPowerCableKit: false,
    riserEvidence: [],
    isDl380a: false
  };

  const isDl380a = items.some(it => {
    const d = (it.description || '').toLowerCase();
    if (d.includes('dl380a')) return true;
    const catItem = skuIndex.get(cleanBaseSKU(it.sku));
    const catDesc = (catItem?.skuData?.Description || catItem?.skuData?.description || '').toLowerCase();
    return catDesc.includes('dl380a');
  });
  tally.isDl380a = isDl380a;

  for (const it of items) {
    if (isOcaModifierTrackingRow(it.sku, it.description)) continue;
    let desc = (it.description || '').toLowerCase();
    const sku = cleanBaseSKU(it.sku);
    const qty = it.quantity || 1;

    let role = classifyComponentRole('', desc);
    const catalogItem = skuIndex.get(sku);
    if (catalogItem) {
      const catalogDescription = catalogItem.skuData?.Description || catalogItem.skuData?.description || desc;
      desc = String(catalogDescription).toLowerCase();
      const descriptionRole = classifyComponentRole('', desc);
      role = descriptionRole !== 'Option Component'
        ? descriptionRole
        : (catalogItem.skuData?.['Component Role'] || classifyComponentRole(catalogItem.parentCategory, desc));
    }

    if (_isCtoServerBaseEntry(sku, desc, role, catalogItem)) tally.hasCtoServerBase = true;
    tallyPcieCablesAndGpus(tally, desc, sku, qty, role, mandatorySkus);
    _tallyGen12McioRiserAndDaTriggers(tally, desc);
    tallyPcieCardDemand(tally, desc, qty, role, isDl380a);
    tallyRiserCards(tally, desc, sku, qty, role);
  }

  return tally;
}

function _isNativeActiveX8X16X8Secondary(t) {
  if ((t.secondaryRiserCount || 0) <= 0) return false;
  const secRisers = (t.riserEvidence || []).filter(r => r.position === 'SECONDARY');
  if (secRisers.length === 0) return false;
  return secRisers.every(r =>
    r.sku === 'P48802-B21' ||
    (/\bx8\s*\/\s*x16\s*\/\s*x8\b/i.test(r.description || '') && !/\b3\s*x\s*16\b|\bx16\s*\/\s*x16\s*\/\s*x16\b/i.test(r.description || ''))
  );
}

function _resolveTertiaryX16Lanes(t, perNodeTertiaryRiser) {
  if (perNodeTertiaryRiser <= 0) return 0;
  const has2x16 = (t.riserEvidence || []).some(r =>
    r.position === 'TERTIARY' && (r.sku === 'P76451-B21' || /\b2\s*x\s*16\b|\bx16\s*\/\s*x16\b/i.test(r.description || ''))
  );
  return has2x16 ? 2 : 1;
}

function _resolveX16LanesAvailable(t, isDl380a, hasEmbeddedDefaultPrimary, perNodePrimaryRiser, perNodeSecondaryRiser, perNodeTertiaryRiser) {
  let primaryX16Lanes = 0;
  if (perNodePrimaryRiser > 0) {
    primaryX16Lanes = t.hasPrimaryCableKit ? 2 : 1;
  } else if (isDl380a || hasEmbeddedDefaultPrimary) {
    primaryX16Lanes = 1;
  }
  const nativeX8X16X8Sec = _isNativeActiveX8X16X8Secondary(t);
  const secondaryX16 = perNodeSecondaryRiser > 0 ? ((nativeX8X16X8Sec || !t.hasSecondaryCableKit) ? 1 : 2) : 0;
  const tertiaryX16 = _resolveTertiaryX16Lanes(t, perNodeTertiaryRiser);
  return primaryX16Lanes + secondaryX16 + tertiaryX16;
}

function _resolveActiveSlotEnvelope(t, perNodePrimaryRiser, perNodeSecondaryRiser, perNodeTertiaryRiser, baseMechanicalSlots) {
  const isDl380a = t.isDl380a || t.riserEvidence.some(r => r.sku === 'P74690-B21' || (r.description && r.description.includes('dl380a')));
  const hasEmbeddedDefaultPrimary = !isDl380a && Boolean(t.hasCtoServerBase) && perNodePrimaryRiser === 0 && !t.hasPrimaryCableKit && baseMechanicalSlots > 0;
  const embeddedSlots = baseMechanicalSlots >= 6 ? baseMechanicalSlots : Math.min(3, baseMechanicalSlots);
  let activePrimarySlots = hasEmbeddedDefaultPrimary ? embeddedSlots : 0;
  if (isDl380a) activePrimarySlots = 3;
  else if (perNodePrimaryRiser > 0) activePrimarySlots = t.hasPrimaryCableKit ? 3 : 2;
  const nativeX8X16X8Sec = _isNativeActiveX8X16X8Secondary(t);
  const activeSecondarySlots = perNodeSecondaryRiser > 0 ? (nativeX8X16X8Sec || t.hasSecondaryCableKit ? 3 : 2) : 0;
  const activeTertiarySlots = perNodeTertiaryRiser > 0 ? 2 : 0;
  const activeSlotsAvailable = activePrimarySlots + activeSecondarySlots + activeTertiarySlots;
  const x16LanesAvailable = _resolveX16LanesAvailable(t, isDl380a, hasEmbeddedDefaultPrimary, perNodePrimaryRiser, perNodeSecondaryRiser, perNodeTertiaryRiser);
  return { isDl380a, hasEmbeddedDefaultPrimary, nativeX8X16X8Sec, activePrimarySlots, activeSecondarySlots, activeTertiarySlots, activeSlotsAvailable, x16LanesAvailable };
}

function calculatePcieSlots(t, serverCount = 1) {
  const nodes = Math.max(1, serverCount || 1);
  const perNodeCards = t.requiredPcieCards / nodes;
  const perNodePrimaryRiser = t.primaryRiserCount / nodes;
  const perNodeSecondaryRiser = t.secondaryRiserCount / nodes;
  const perNodeTertiaryRiser = t.tertiaryRiserCount / nodes;

  const baseMechanicalSlots = Number.isFinite(t.platformBaseMechanicalSlots) ? t.platformBaseMechanicalSlots : 3;
  const envelope = _resolveActiveSlotEnvelope(t, perNodePrimaryRiser, perNodeSecondaryRiser, perNodeTertiaryRiser, baseMechanicalSlots);
  const { isDl380a, hasEmbeddedDefaultPrimary, nativeX8X16X8Sec, activePrimarySlots, activeSecondarySlots, activeTertiarySlots, activeSlotsAvailable, x16LanesAvailable } = envelope;

  const installedRiserSlots = t.riserEvidence.reduce((sum, riser) => sum + (riser.slotsPerRiser * (riser.quantity / nodes)), 0);
  const totalPhysicalSlots = baseMechanicalSlots + installedRiserSlots;

  const isExceedingTotalSlots = perNodeCards > totalPhysicalSlots && totalPhysicalSlots > 0;
  const isExceedingActiveSlots = perNodeCards > activeSlotsAvailable;

  const needsPrimaryRiser = !isDl380a && !hasEmbeddedDefaultPrimary && perNodeCards > 0 && perNodePrimaryRiser === 0;
  const needsPrimaryCableKit = !isDl380a && perNodePrimaryRiser > 0 && !t.hasPrimaryCableKit &&
    (perNodeCards >= 5 || perNodeCards > (2 + activeSecondarySlots + activeTertiarySlots));
  const needsSecondaryCableKit = !nativeX8X16X8Sec && perNodeSecondaryRiser > 0 && !t.hasSecondaryCableKit &&
    (perNodeCards >= 5 || perNodeCards > (activePrimarySlots + 2 + activeTertiarySlots) || perNodeCards > 4);
  const needsSecondaryRiser = perNodeCards > (baseMechanicalSlots + (perNodePrimaryRiser * 3)) && perNodeSecondaryRiser === 0;
  const needsTertiaryRiser = !isDl380a && perNodeCards > (baseMechanicalSlots + (perNodePrimaryRiser * 3) + (perNodeSecondaryRiser * 3)) && perNodeTertiaryRiser === 0;
  const needsGpuPowerCableKit = (t.gpuCount / nodes) > (t.gpuPowerCableKitCount / nodes);

  return {
    baseMechanicalSlots,
    totalPhysicalSlots,
    activeSlotsAvailable,
    hasEmbeddedDefaultPrimary,
    isExceedingTotalSlots,
    isExceedingActiveSlots,
    needsPrimaryRiser,
    needsPrimaryCableKit,
    needsSecondaryCableKit,
    needsSecondaryRiser,
    needsTertiaryRiser,
    needsGpuPowerCableKit,
    x16LanesAvailable,
    laneBifurcationConstraint: (t.x16RequiredCount / nodes) > x16LanesAvailable,
    installedRiserSlots
  };
}

function evalPcieRiserSlots(items, catalogData = null, mandatorySkus = {}, serverCount = 1) {
  const t = tallyPcieItems(items, catalogData, mandatorySkus);
  const rawChassisKey = catalogData?.metadata?.productId || catalogData?.metadata?.chassis || mandatorySkus?._chassisId || '';
  const chassisId = String(rawChassisKey).toLowerCase();
  const manifest = resolveManifestForKey(rawChassisKey);
  const manifestBase = Number(manifest?.basePcieSlots ?? manifest?.slots?.basePcieSlots);
  const metaBase = Number(catalogData?.metadata?.basePcieSlots);
  if (Number.isFinite(manifestBase) && manifestBase >= 0) t.platformBaseMechanicalSlots = manifestBase;
  else if (Number.isFinite(metaBase) && metaBase >= 0) t.platformBaseMechanicalSlots = metaBase;
  else if (chassisId.includes('dl145')) t.platformBaseMechanicalSlots = 1;
  else if (chassisId.includes('dl360')) t.platformBaseMechanicalSlots = 2;
  const s = calculatePcieSlots(t, serverCount);

  return {
    requiredPcieCards: t.requiredPcieCards,
    x16RequiredCount: t.x16RequiredCount,
    x16LanesAvailable: s.x16LanesAvailable,
    laneBifurcationConstraint: s.laneBifurcationConstraint,
    gpuCount: t.gpuCount,
    primaryRiserCount: t.primaryRiserCount,
    secondaryRiserCount: t.secondaryRiserCount,
    tertiaryRiserCount: t.tertiaryRiserCount,
    totalPhysicalSlots: s.totalPhysicalSlots,
    totalSlotsAvailable: s.totalPhysicalSlots,
    activeSlotsAvailable: s.activeSlotsAvailable,
    hasPrimaryCableKit: t.hasPrimaryCableKit,
    hasSecondaryCableKit: t.hasSecondaryCableKit,
    gpuPowerCableKitCount: t.gpuPowerCableKitCount,
    hasGpuPowerCableKit: t.hasGpuPowerCableKit,
    needsGpuPowerCableKit: s.needsGpuPowerCableKit,
    needsPrimaryCableKit: s.needsPrimaryCableKit,
    needsSecondaryCableKit: s.needsSecondaryCableKit,
    isExceedingActiveSlots: s.isExceedingActiveSlots,
    isExceedingTotalSlots: s.isExceedingTotalSlots,
    hasRiserX16FioTrigger: t.hasRiserX16FioTrigger,
    hasDirectAttachMcioTrigger: t.hasDirectAttachMcioTrigger,
    hasMcioDirectAttachConflict: Boolean(t.hasRiserX16FioTrigger && t.hasDirectAttachMcioTrigger),
    needsPrimaryRiser: s.needsPrimaryRiser,
    needsSecondaryRiser: s.needsSecondaryRiser,
    needsTertiaryRiser: s.needsTertiaryRiser,
    slotLayout: {
      scope: 'PER_NODE',
      platformBaseMechanicalSlots: s.baseMechanicalSlots,
      installedRiserMechanicalSlots: s.installedRiserSlots,
      totalMechanicalSlots: s.totalPhysicalSlots,
      electricallyActiveSlots: s.activeSlotsAvailable,
      x16CapableSlots: s.x16LanesAvailable,
      inputDemandPcieCards: t.requiredPcieCards,
      inputDemandGpuCards: t.gpuCount,
      risers: t.riserEvidence,
      evidenceConfidence: t.riserEvidence.length === 0 ? 0.6 : (t.riserEvidence.some(r => r.evidence === 'LEGACY_POSITION_FALLBACK') ? 0.7 : 0.95),
      requiresNotebookVerification: t.riserEvidence.length === 0 || t.riserEvidence.some(r => r.evidence === 'LEGACY_POSITION_FALLBACK')
    }
  };
}

module.exports = {
  evalPcieRiserSlots,
  parseRiserSlotCount,
  resolveGpuCableCapacity,
  REGISTERED_DUAL_GPU_CABLE_SKUS,
  REGISTERED_SINGLE_GPU_CABLE_SKUS,
  isEvidencedGpuPowerCable
};
