'use strict';
/**
 * scripts/lib/aspects/networking_ocp.js — Networking & OCP 3.0 Interconnect Aspect Pre-Check
 */

const { cleanBaseSKU, buildCatalogSkuIndex, isOcaModifierTrackingRow } = require('../catalog/sku.js');
const { classifyComponentRole } = require('../catalog/product_meta.js');
const { resolveManifestForKey } = require('../rules/product_manifest_loader.js');

function buildSkuCategoryMap(catalogData) {
  const index = buildCatalogSkuIndex(catalogData);
  const map = new Map();
  for (const [sku, item] of index.entries()) {
    map.set(sku, item.parentCategory || item.subCategory || '');
  }
  return map;
}

function parseAdapterPortCount(desc) {
  const explicitPortMatch = desc.match(/(\d+)\s*-?\s*port/i) || desc.match(/\b(1|2|4|8)\s*p\b/i);
  if (explicitPortMatch) {
    return parseInt(explicitPortMatch[1], 10) || 2;
  }
  if (desc.match(/\b(quad|4x|4-port)\b/i)) return 4;
  if (desc.match(/\b(dual|2x|2-port)\b/i)) return 2;
  if (desc.match(/\b(single|1x|1-port)\b/i)) return 1;
  return 2;
}

function parseSynergyMezzanine(it, desc, sku) {
  let mezzSlot = 0;
  if (desc.includes('mezzanine 1') || desc.includes('mezz 1')) mezzSlot = 1;
  else if (desc.includes('mezzanine 2') || desc.includes('mezz 2')) mezzSlot = 2;
  else if (desc.includes('mezzanine 3') || desc.includes('mezz 3')) mezzSlot = 3;

  let type = 'ethernet';
  if (desc.includes('fc ') || desc.includes('fibre channel')) type = 'fc';
  else if (desc.includes('sas')) type = 'sas';

  return { it, desc, sku, mezzSlot, type };
}

function _isBackplaneStorageCableDesc(desc) {
  return desc.includes('controller cable') || desc.includes('ctrl cable') ||
    desc.includes('storage controller') || desc.includes('stacking') ||
    desc.includes('backplane') || desc.includes('splitter cable') ||
    /\bbox\s*\d/i.test(desc);
}

function _hasAnyKeyword(desc, keywords) {
  return keywords.some(kw => desc.includes(kw));
}

function _matchesOcpEnablementDesc(desc, slotKeywords, excludedKeywords) {
  if (!desc.includes('ocp') || _isBackplaneStorageCableDesc(desc)) return false;
  if (_hasAnyKeyword(desc, excludedKeywords)) return false;
  const hasEnablementOrCpuCable = desc.includes('enablement') ||
    (desc.includes('cable') && _hasAnyKeyword(desc, ['cpu1', 'cpu2', 'slotb', 'slot b', 'ocp2']));
  return hasEnablementOrCpuCable && _hasAnyKeyword(desc, slotKeywords);
}

function _classifyOcpEnablementSlot(desc, sku, mandatorySkus = {}) {
  const cpu1Sku = mandatorySkus?.CPU1_OCP_CABLE?.sku ? cleanBaseSKU(mandatorySkus.CPU1_OCP_CABLE.sku) : null;
  const cpu2Sku = mandatorySkus?.CPU2_OCP_CABLE?.sku ? cleanBaseSKU(mandatorySkus.CPU2_OCP_CABLE.sku) : null;
  if (cpu1Sku && sku === cpu1Sku) return 'CPU1';
  if (cpu2Sku && sku === cpu2Sku) return 'CPU2';
  const cpu1Keywords = ['pri', 'primary', 'cpu1', 'slotb', 'slot b'];
  if (_matchesOcpEnablementDesc(desc, cpu1Keywords, ['cpu2', 'secondary'])) return 'CPU1';
  if (_matchesOcpEnablementDesc(desc, ['sec', 'secondary', 'cpu2', 'ocp2'], cpu1Keywords)) return 'CPU2';
  return null;
}

function tallyOcpAndCables(tally, it, desc, sku, qty, role, mandatorySkus = {}) {
  const ocpCableSlot = _classifyOcpEnablementSlot(desc, sku, mandatorySkus);
  if (ocpCableSlot === 'CPU1') {
    tally.hasCpu1Ocp2Cable = true;
    tally.ocpCableItems.push(it);
  } else if (ocpCableSlot === 'CPU2') {
    tally.hasCpu2Ocp2Cable = true;
    tally.ocpCableItems.push(it);
  }

  // OCP Storage Controllers (exclude internal controller/enablement cables and backplanes whose text mentions 'OCP' and 'controller')
  const isInternalCableOrKit = role === 'Internal Cable' || role === 'Cable Kit' || desc.includes('cable') || desc.includes('enablement') || desc.includes('backplane');
  const isOcpStorage = !isInternalCableOrKit &&
                       (role === 'Storage Controller' || desc.includes('controller') || desc.includes('raid')) &&
                       (desc.includes('ocp') || /\b(mr|sr)\d{3}i-o\b/i.test(desc));
  if (isOcpStorage) {
    tally.ocpAdapterCount += qty;
  }
}

function tallyFcHbas(tally, desc, sku, qty, role) {
  const isFcRole = role === 'Fibre Channel HBA' || role === 'Host Bus Adapter' || desc.includes('fc hba') || desc.includes('fibre channel host bus adapter') || desc.includes('fibre channel');
  if (!isFcRole) return;

  if (desc.includes('host bus adapter') || desc.includes('hba')) {
    tally.fcHbaCount += qty;
    let ports = 2;
    if (desc.includes('1-port') || desc.includes('1p') || desc.match(/1\s*-?port/i)) ports = 1;
    if (desc.includes('4-port') || desc.includes('4p') || desc.match(/4\s*-?port/i)) ports = 4;

    const totalPorts = ports * qty;
    const cleanSku = cleanBaseSKU(sku);
    // HPE SN1610Q / SN1610E / SN1620E include optical transceivers pre-installed in the box per HPE QuickSpecs
    const includesTransceivers = PRE_INSTALLED_OPTIC_SKUS.has(cleanSku);

    if (desc.includes('32gb')) {
      tally.fcHbaPortCount32Gb += totalPorts;
      if (includesTransceivers) {
        tally.includedTransceiverCount32Gb += totalPorts;
      }
    } else if (desc.includes('64gb')) {
      tally.fcHbaPortCount64Gb += totalPorts;
      if (includesTransceivers) {
        tally.includedTransceiverCount64Gb += totalPorts;
      }
    }
  }
}

function tallyTransceiversAndSanSwitches(tally, desc, sku, qty, role) {
  const isSwitch = role === 'SAN Switch' || /\b(?:san|fibre channel|fc)\s+switch\b/i.test(desc);
  const isBundle = role === 'Port Upgrade Bundle' || /\bupgrade\s+license\s+with\s+transceiver\s+kit\b/i.test(desc);
  const isTransceiverRole = !isSwitch && !isBundle && (role === 'Transceiver' || desc.includes('transceiver') || desc.includes('sfp') || desc.includes('qsfp'));
  if (isTransceiverRole) {
    const packSize = Number(desc.match(/\b(\d+)\s*-?\s*pack\b/i)?.[1] || 1);
    const opticQty = qty * packSize;
    if (desc.includes('32gb') || desc.includes('32g fc') || desc.includes('32gbs') || desc.includes('32g')) {
      tally.transceiverCount32Gb += opticQty;
      tally.activeOpticalTransceiverCount += opticQty;
    }
    if (desc.includes('64gb') || desc.includes('64g fc') || desc.includes('64gbs') || desc.includes('64g')) {
      tally.transceiverCount64Gb += opticQty;
      tally.activeOpticalTransceiverCount += opticQty;
    }
  }
  if (isSwitch) tally.sanSwitchCount += qty;
  if (desc.includes('om4') && /lc[-/]lc/i.test(desc) && desc.includes('cable')) tally.opticalPatchCableCount += qty;
  if (desc.includes('100gb qsfp28 to 4x 25gb sfp28') || (desc.includes('100gb') && desc.includes('breakout'))) tally.qsfp28BreakoutCableCount += qty;
}

function tallyFcHbasAndSan(tally, desc, sku, qty, role) {
  tallyFcHbas(tally, desc, sku, qty, role);
  tallyTransceiversAndSanSwitches(tally, desc, sku, qty, role);
}

function tallyNetworkAdaptersAndInterconnects(tally, it, desc, sku, qty, role) {
  // Synergy Interconnects
  if (desc.includes('synergy') && (desc.includes('interconnect') || desc.includes('virtual connect') || desc.includes('switch module'))) {
    tally.synergyInterconnects.push({ it, desc, sku });
  }

  // Synergy Mezzanines
  if (desc.includes('synergy') && desc.includes('mezzanine')) {
    tally.synergyMezzCards.push(parseSynergyMezzanine(it, desc, sku));
  }

  // Standard Network Adapters
  const isAdapter = role === 'Network Adapter' || desc.includes('adapter') || desc.includes('ethernet') || desc.includes('nic') || desc.includes('sfp28') || desc.includes('baset') || desc.includes('flr');
  if (isAdapter && !desc.includes('interconnect') && !desc.includes('switch') && !desc.includes('transceiver') && !desc.includes('cable') && !desc.includes('mezzanine') && !desc.includes('enablement')) {
    const isStandupPcie = desc.includes('standup') || (desc.includes('pcie') && !desc.includes('ocp'));
    const isOcpFormFactor = !isStandupPcie && (desc.includes('ocp') || desc.includes('flexiblelom') || desc.includes('flexlom') || /\bflr\b/.test(desc));
    if (isOcpFormFactor) {
      tally.hasOcpAdapter = true;
      tally.ocpAdapterCount += qty;
    }

    const portsPerCard = parseAdapterPortCount(desc);
    tally.networkPortsCount += (portsPerCard * qty);
  }
}

function tallyNetworkingItems(items, skuCategoryMap, mandatorySkus = {}) {
  const tally = {
    networkPortsCount: 0,
    ocpAdapterCount: 0,
    hasOcpAdapter: false,
    hasCpu1Ocp2Cable: false,
    hasCpu2Ocp2Cable: false,
    ocpCableItems: [],
    fcHbaCount: 0,
    fcHbaPortCount32Gb: 0,
    fcHbaPortCount64Gb: 0,
    transceiverCount32Gb: 0,
    transceiverCount64Gb: 0,
    includedTransceiverCount32Gb: 0,
    includedTransceiverCount64Gb: 0,
    sanSwitchCount: 0,
    opticalPatchCableCount: 0,
    activeOpticalTransceiverCount: 0,
    qsfp28BreakoutCableCount: 0,
    synergyMezzCards: [],
    synergyInterconnects: []
  };

  for (const it of items) {
    if (isOcaModifierTrackingRow(it.sku, it.description)) continue;
    const desc = (it.description || '').toLowerCase();
    const sku = cleanBaseSKU(it.sku);
    const qty = it.quantity || 1;
    const mappedCategory = skuCategoryMap.get(sku) || '';
    const role = classifyComponentRole(mappedCategory, desc);

    tallyOcpAndCables(tally, it, desc, sku, qty, role, mandatorySkus);
    tallyFcHbasAndSan(tally, desc, sku, qty, role);
    tallyNetworkAdaptersAndInterconnects(tally, it, desc, sku, qty, role);
  }

  return tally;
}

function validateSanTransceivers(t) {
  const effective32Gb = t.transceiverCount32Gb + (t.includedTransceiverCount32Gb || 0);
  const effective64Gb = t.transceiverCount64Gb + (t.includedTransceiverCount64Gb || 0);
  return {
    isMissing32GbTransceivers: t.fcHbaPortCount32Gb > effective32Gb,
    isMissing64GbTransceivers: t.fcHbaPortCount64Gb > effective64Gb,
    isMissingOpticalPatchCables: t.activeOpticalTransceiverCount > t.opticalPatchCableCount,
    hasSanSinglePointOfFailure: t.fcHbaCount > 0 && t.sanSwitchCount === 1
  };
}

function validateSynergyFabrics(synergyInterconnects, synergyMezzCards) {
  let hasSynergyFabricMismatch = false;
  const synergyFabricErrors = [];

  for (const ic of synergyInterconnects) {
    const bays = [];
    if (ic.desc.match(/bay\s*1\/?4/i)) bays.push(1, 4);
    else if (ic.desc.match(/bay\s*2\/?5/i)) bays.push(2, 5);
    else if (ic.desc.match(/bay\s*3\/?6/i)) bays.push(3, 6);

    let icType = 'ethernet';
    if (ic.desc.includes('fc ') || ic.desc.includes('fibre channel')) icType = 'fc';
    if (ic.desc.includes('sas')) icType = 'sas';
    ic.bays = bays;
    ic.type = icType;
  }

  for (const mezz of synergyMezzCards) {
    const expectedBays = mezz.mezzSlot === 1 ? [1, 4] : (mezz.mezzSlot === 2 ? [2, 5] : (mezz.mezzSlot === 3 ? [3, 6] : []));
    if (expectedBays.length > 0) {
      for (const ic of synergyInterconnects) {
        if (ic.bays.some(b => expectedBays.includes(b))) {
          if (mezz.type === 'ethernet' && ic.type === 'fc') {
            hasSynergyFabricMismatch = true;
            synergyFabricErrors.push(`Fabric mismatch: Ethernet Mezzanine in Mezz ${mezz.mezzSlot} routes to FC Interconnect in Bay(s) ${expectedBays.join('/')}.`);
          }
        }
      }
    }
  }

  return { hasSynergyFabricMismatch, synergyFabricErrors };
}

function _readCatalogOcpEntryMaxQty(entries) {
  if (!entries) return null;
  const ocpEntry = entries.find(e => {
    const sub = (e.subCategory || '').toLowerCase();
    const cat = (e.parentCategory || '').toLowerCase();
    return (sub.includes('ocp') && !cat.includes('storage')) || (!sub && cat.includes('network'));
  });
  return (ocpEntry && typeof ocpEntry.maxQty === 'number' && ocpEntry.maxQty > 0) ? ocpEntry.maxQty : null;
}

function _resolveMaxOcpSlots(catalogData, mandatorySkus) {
  const rawChassisKey = catalogData?.metadata?.productId || catalogData?.metadata?.chassis || mandatorySkus?._chassisId || '';
  const rawMetaSlots = catalogData?.metadata?.ocpSlots;
  const metaSlots = (rawMetaSlots !== null && rawMetaSlots !== undefined && rawMetaSlots !== '') ? Number(rawMetaSlots) : NaN;
  if (Number.isFinite(metaSlots) && metaSlots >= 0) return metaSlots;

  const manifest = resolveManifestForKey(rawChassisKey);
  const manifestSlots = Number(manifest?.ocpSlots ?? manifest?.slots?.ocpSlots);
  if (Number.isFinite(manifestSlots) && manifestSlots >= 0) return manifestSlots;

  let maxOcpSlots = 2;
  const chassisId = String(rawChassisKey).toLowerCase();
  if (chassisId.includes('synergy')) maxOcpSlots = 0;
  else if (chassisId.includes('dl145') || chassisId.includes('dl325') || chassisId.includes('dl345')) maxOcpSlots = 1;

  const entryMax = _readCatalogOcpEntryMaxQty(catalogData?.entries);
  if (entryMax !== null) maxOcpSlots = entryMax;
  return maxOcpSlots;
}

function evalNetworkingOcp(items, catalogData = null, mandatorySkus = {}, serverCount = 1) {
  const maxOcpSlots = _resolveMaxOcpSlots(catalogData, mandatorySkus);
  const skuCategoryMap = buildSkuCategoryMap(catalogData);
  const t = tallyNetworkingItems(items, skuCategoryMap, mandatorySkus);

  const san = validateSanTransceivers(t);
  const synergy = validateSynergyFabrics(t.synergyInterconnects, t.synergyMezzCards);
  const nodes = Math.max(1, serverCount || 1);
  const perNodeOcp = t.ocpAdapterCount / nodes;
  const needsOcpEnablementCable = perNodeOcp >= 2 && !t.hasCpu1Ocp2Cable && !t.hasCpu2Ocp2Cable;

  return {
    fcHbaCount: t.fcHbaCount,
    fcHbaPortCount32Gb: t.fcHbaPortCount32Gb,
    fcHbaPortCount64Gb: t.fcHbaPortCount64Gb,
    transceiverCount32Gb: t.transceiverCount32Gb,
    transceiverCount64Gb: t.transceiverCount64Gb,
    sanSwitchCount: t.sanSwitchCount,
    opticalPatchCableCount: t.opticalPatchCableCount,
    activeOpticalTransceiverCount: t.activeOpticalTransceiverCount,
    qsfp28BreakoutCableCount: t.qsfp28BreakoutCableCount,
    isMissing32GbTransceivers: san.isMissing32GbTransceivers,
    isMissing64GbTransceivers: san.isMissing64GbTransceivers,
    isMissingOpticalPatchCables: san.isMissingOpticalPatchCables,
    hasSanSinglePointOfFailure: san.hasSanSinglePointOfFailure,
    networkPortsCount: t.networkPortsCount,
    hasOcpAdapter: t.hasOcpAdapter,
    ocpAdapterCount: t.ocpAdapterCount,
    maxOcpSlots,
    isExceedingOcpSlots: t.ocpAdapterCount > (maxOcpSlots * nodes),
    needsOcpEnablementCable,
    hasCpu1Ocp2Cable: t.hasCpu1Ocp2Cable,
    hasCpu2Ocp2Cable: t.hasCpu2Ocp2Cable,
    hasConflictingOcpCables: t.hasCpu1Ocp2Cable && t.hasCpu2Ocp2Cable,
    ocpCableItems: t.ocpCableItems,
    hasSynergyFabricMismatch: synergy.hasSynergyFabricMismatch,
    synergyFabricErrors: synergy.synergyFabricErrors
  };
}

const PRE_INSTALLED_OPTIC_SKUS = new Set([
  'R2E09A', 'R2E08A', 'R2J62A', 'R2J63A', 'S4S01A', 'S4T09A'
]);

const SPEED_TIER_PATTERNS = [
  { tier: '400G', form: 'QSFP-DD', regex: /\b400g(?:b|be)?\b/i },
  { tier: '200G', form: 'QSFP56',  regex: /\b200g(?:b|be)?\b/i },
  { tier: '100G', form: 'QSFP28',  regex: /\b100g(?:b|be)?\b/i },
  { tier: '40G',  form: 'QSFP+',   regex: /\b40g(?:b|be)?\b/i },
  { tier: '25G',  form: 'SFP28',   regex: /\b(?:25g(?:b|be)?|10\/25gb)\b/i },
  { tier: '64G_FC', form: 'SFP+',  regex: /\b(?:64gb|64g fc|64gbs)\b/i },
  { tier: '32G_FC', form: 'SFP+',  regex: /\b(?:32gb|32g fc|32gbs)\b/i },
  { tier: '10G',  form: 'SFP+',    regex: /\b10g(?:b|be)?\b/i },
  { tier: '400G', form: 'QSFP-DD', regex: /\b(?:qsfp-dd|osfp)\b/i },
  { tier: '200G', form: 'QSFP56',  regex: /\bqsfp56\b/i },
  { tier: '100G', form: 'QSFP28',  regex: /\bqsfp28\b/i },
  { tier: '40G',  form: 'QSFP+',   regex: /\bqsfp\+\b/i },
  { tier: '25G',  form: 'SFP28',   regex: /\bsfp28\b/i },
  { tier: '10G',  form: 'SFP+',    regex: /\bsfp\+\b/i }
];

function _resolveSpeedTierFromText(text) {
  for (const entry of SPEED_TIER_PATTERNS) {
    if (entry.regex.test(text)) {
      return { speedTier: entry.tier, formFactor: entry.form };
    }
  }
  return null;
}

function classifyOpticalNicPort(desc, sku) {
  const d = String(desc || '').toLowerCase();
  const clean = cleanBaseSKU(sku);

  if (/\b(?:base-t|10gbase-t|rj-45|twisted pair)\b/i.test(d)) {
    return null;
  }
  if (!/\b(?:adapter|flr|ocp3|nic|hba|host bus adapter)\b/i.test(d)) {
    return null;
  }

  const resolved = _resolveSpeedTierFromText(d);
  if (!resolved) return null;

  const ports = parseAdapterPortCount(d);
  const includesOptics = PRE_INSTALLED_OPTIC_SKUS.has(clean);
  return { ...resolved, ports, includesOptics };
}

const KNOWN_OPTIC_SKUS = {
  '845398-B21': { speedTier: '25G', formFactor: 'SFP28' },
  '845396-B21': { speedTier: '25G', formFactor: 'SFP28' },
  '866529-B21': { speedTier: '100G', formFactor: 'QSFP28' },
  '845404-B21': { speedTier: '100G', formFactor: 'QSFP28' },
  '845408-B21': { speedTier: '100G', formFactor: 'QSFP28' },
  'P00842-B21': { speedTier: '100G', formFactor: 'QSFP28' },
  'P21153-B21': { speedTier: '100G', formFactor: 'QSFP28' },
  '455883-B21': { speedTier: '10G', formFactor: 'SFP+' },
  'AJ716B': { speedTier: '10G', formFactor: 'SFP+' },
  'AJ717A': { speedTier: '10G', formFactor: 'SFP+' }
};

function classifyTransceiver(desc, sku) {
  const d = String(desc || '').toLowerCase();
  const clean = cleanBaseSKU(sku);

  if (/\b(?:adapter|switch|controller)\b/i.test(d) && !/\b(?:switch card|transceiver|dac)\b/i.test(d)) {
    return null;
  }

  const packMatch = d.match(/\b(\d+)\s*-?\s*pack\b/i);
  const packSize = packMatch ? parseInt(packMatch[1], 10) : 1;

  if (KNOWN_OPTIC_SKUS[clean]) {
    return { ...KNOWN_OPTIC_SKUS[clean], packSize };
  }

  if (!/\b(?:transceiver|optical|sfp|qsfp|direct attach|dac|aoc|active optical)\b/i.test(d)) {
    return null;
  }

  const resolved = _resolveSpeedTierFromText(d);
  if (!resolved) return null;

  return { ...resolved, packSize };
}

function auditOpticalLinkEndpoints(parts) {
  const demands = {};
  const supplies = {};
  const opticalNics = [];
  const transceivers = [];

  for (const p of parts) {
    if (isOcaModifierTrackingRow(p.sku, p.desc || p.description)) continue;
    const qty = Number(p.qty ?? p.quantity) || 0;
    if (qty <= 0) continue;

    const desc = p.desc || p.description || '';
    const nicInfo = classifyOpticalNicPort(desc, p.sku);
    if (nicInfo) {
      opticalNics.push({ ...p, ...nicInfo, qty });
      const totalPorts = nicInfo.ports * qty;
      demands[nicInfo.speedTier] = (demands[nicInfo.speedTier] || 0) + totalPorts;
      if (nicInfo.includesOptics) {
        supplies[nicInfo.speedTier] = (supplies[nicInfo.speedTier] || 0) + totalPorts;
      }
    }

    const trInfo = classifyTransceiver(desc, p.sku);
    if (trInfo) {
      transceivers.push({ ...p, ...trInfo, qty });
      const totalCount = trInfo.packSize * qty;
      supplies[trInfo.speedTier] = (supplies[trInfo.speedTier] || 0) + totalCount;
    }
  }

  const mismatches = [];
  const missing = [];
  const deficits = [];

  for (const [tier, needed] of Object.entries(demands)) {
    const available = supplies[tier] || 0;
    if (available === 0) {
      const otherSuppliedTiers = Object.keys(supplies).filter(k => supplies[k] > 0 && k !== tier);
      if (otherSuppliedTiers.length > 0) {
        mismatches.push(`Speed/form-factor mismatch: ${tier} optical adapter ports cannot use ${otherSuppliedTiers.join(', ')} transceivers`);
      } else {
        missing.push(`Matching optical transceivers or DAC cables for ${tier} ports (requires ${needed})`);
      }
    } else if (available < needed) {
      deficits.push(`Optical transceiver quantity (${available}) insufficient for ${needed} ${tier} ports`);
    }
  }

  const isCompatible = opticalNics.length === 0 || (mismatches.length === 0 && missing.length === 0 && deficits.length === 0);
  return {
    isCompatible,
    opticalNics,
    transceivers,
    demands,
    supplies,
    mismatches,
    missing,
    deficits
  };
}

module.exports = {
  evalNetworkingOcp,
  classifyOpticalNicPort,
  classifyTransceiver,
  auditOpticalLinkEndpoints
};
