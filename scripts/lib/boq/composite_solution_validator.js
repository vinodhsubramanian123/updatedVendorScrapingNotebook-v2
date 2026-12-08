'use strict';
/**
 * scripts/lib/boq/composite_solution_validator.js — Multi-Domain Composite Fabric,
 * Transceiver Optical Reach & 42U Rack/Power Containment Validator (INV-280)
 */

const { cleanBaseSKU } = require('../catalog/sku.js');
const { resolveManifestForKey } = require('../rules/product_manifest_loader.js');

const DEFAULT_MAX_RACK_U = 42;
const LOW_LINE_DERATING_FACTOR = 0.8;
const DEFAULT_MAX_RACK_KW_HIGH_LINE = 17.2;
const DEFAULT_MAX_RACK_KW_LOW_LINE = 5.76;

function _flattenSolutionItems(solutionInput = {}) {
  const items = [];
  const pushList = (list, domainHint = null) => {
    if (!Array.isArray(list)) return;
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      items.push({ ...raw, domainHint: raw.domain || raw.domainHint || domainHint });
    }
  };
  if (Array.isArray(solutionInput)) {
    pushList(solutionInput);
    return items;
  }
  pushList(solutionInput.items);
  pushList(solutionInput.skuList);
  pushList(solutionInput.skuPartsList);
  pushList(solutionInput.sharedInfrastructure, 'INFRASTRUCTURE');
  for (const cl of (solutionInput.clusters || [])) pushList(cl?.items, 'COMPUTE');
  const cat = solutionInput.categorizedData || solutionInput.internalProductionManifest || {};
  pushList(cat.servers, 'COMPUTE');
  pushList(cat.storage, 'STORAGE');
  pushList(cat.sanFabric, 'SAN_FABRIC');
  pushList(cat.tapeBackup, 'ARCHIVE_TAPE');
  return items;
}

function _isAdHocOrSpareItem(item) {
  const ctx = `${item.configName || item.configurationName || ''} ${item.purpose || ''} ${item.sourceFile || ''}`;
  return item.quantityScope === 'spare' || item.isSpareAllocation === true || /(?:ad-?hoc|adhoc|\bspare\b)/i.test(ctx);
}

const DOMAIN_RULES = [
  ['SUPPORT', (t, s) => /^H[A-Z0-9]{5,12}(?:#|$)/i.test(s) || /\b(?:tech\s*care|support\s+svc|startup\s+svc|virtual\s+rack\s+service|supp)\b/i.test(t)],
  ['SAN_PORT_LICENSE', (t, s) => /\bpod\b.*(?:upgrade|license)|ports?\s*on\s*demand/i.test(t) || s === 'R6B09A'],
  ['SAN_FABRIC', (t, s, h) => h === 'SAN_FABRIC' || /\b(?:sn3600b|sn4000b|sn6600b|sn6650b|sn6700b|brocade|san\s*switch|fibre\s*channel\s*switch|fc\s*switch|mds)\b/i.test(t) || s === 'R6B05A'],
  ['ARCHIVE_TAPE', (t, _s, h) => h === 'ARCHIVE_TAPE' || /\b(?:storeever|msl\d+|lto-\d|tape\s*library)\b/i.test(t)]
];

function _classifyDomain(item) {
  const t = `${item.description || ''} ${item.desc || ''} ${item.category || ''} ${item.role || ''} ${item.domainHint || ''}`.toLowerCase();
  const s = cleanBaseSKU(item.sku || item.pn || item['Product #'] || '');
  for (const [dom, pred] of DOMAIN_RULES) {
    if (pred(t, s, item.domainHint)) return dom;
  }
  const isAdapter = /\b(?:ethernet.*adapter|network\s*adapter|host\s*bus\s*adapter|ocp3?\s*adapter|\bnic\b|\bhba\b)\b/i.test(t);
  if (!isAdapter && /\b(?:transceiver|optic|sfp28|sfp\+|qsfp|fc\s*transceiver|dac\b|aoc\b|om4|om3|single[- ]mode|multimode|patch\s*cord|fiber.*cable)\b/i.test(t)) return 'OPTICS_CABLING';
  if (item.domainHint === 'STORAGE' || /\b(?:alletra|nimble|storeonce|jbof|storage\s*array)\b/i.test(t) || /^S[01][A-Z]\d+/i.test(s)) return 'STORAGE';
  if (/\b(?:proliant|dl\d{3}|sy\d{3}|cto\s*server|hba|host\s*bus|ethernet\s*adapter|nic\b|xeon|epyc)\b/i.test(t) || isAdapter) return 'COMPUTE';
  return item.domainHint || 'GENERAL';
}

function _extractQuantity(item) {
  const q = Number(item.quantity ?? item.qty ?? 1);
  return Number.isFinite(q) && q > 0 ? q : 1;
}

function _extractPortsPerSwitch(item) {
  if (typeof item.licensedPorts === 'number' && Number.isFinite(item.licensedPorts) && item.licensedPorts > 0) return item.licensedPorts;
  if (typeof item.ports === 'number' && Number.isFinite(item.ports) && item.ports > 0) return item.ports;
  const text = `${item.description || ''} ${item.desc || ''}`;
  const m = text.match(/\b(\d{1,3})\s*(?:-?\s*port|p\s*active|ports?)\b/i);
  return m ? parseInt(m[1], 10) : null;
}

function _computeSanSupplyPorts(sanSwitches, podLicenses, options) {
  let supplyPorts = 0;
  for (const sw of sanSwitches) {
    const perUnit = _extractPortsPerSwitch(sw) ?? options.sanSwitchPortsPerUnit ?? null;
    if (perUnit === null) {
      return {
        supplyPorts: null,
        error: `Licensed port count unavailable for SAN switch ${sw.sku || sw.description || ''}.`
      };
    }
    supplyPorts += perUnit * sw._qty;
  }
  for (const pod of podLicenses) {
    const podPorts = _extractPortsPerSwitch(pod);
    if (podPorts !== null) supplyPorts += podPorts * pod._qty;
  }
  return { supplyPorts, error: null };
}

function _extractEndpointPortCount(ep) {
  if (typeof ep.ports === 'number' && ep.ports > 0) return ep.ports;
  const desc = ep.description || '';
  const m = desc.match(/\b(\d{1,2})\s*(?:-?\s*ports?|p\b)/i);
  if (m) return parseInt(m[1], 10);
  if (/\bsingle[- ]?port\b/i.test(desc)) return 1;
  if (/\bdual[- ]?port\b/i.test(desc)) return 2;
  if (/\bquad[- ]?port\b/i.test(desc)) return 4;
  return null;
}

function _computeSanDemandPorts(fcEndpoints, options) {
  if (typeof options.fcDemandPorts === 'number' && Number.isFinite(options.fcDemandPorts)) {
    return { demandPorts: options.fcDemandPorts, error: null };
  }
  if (fcEndpoints.length === 0) {
    return { demandPorts: null, error: 'SAN switches present without explicit FC host/storage target port demand denominator.' };
  }
  let computed = 0;
  for (const ep of fcEndpoints) {
    const perUnit = _extractEndpointPortCount(ep);
    if (perUnit === null) {
      return { demandPorts: null, error: `FC port count unavailable for endpoint ${ep.sku || ep.description || ''}.` };
    }
    computed += perUnit * ep._qty;
  }
  return { demandPorts: computed, error: null };
}

function _checkSanFabricPortBudget(items, domainsPresent, options = {}) {
  const requireDualFabric = options.requireDualFabric !== false;
  const sanSwitches = items.filter(it => it._domain === 'SAN_FABRIC' && !it._isSpare);
  const podLicenses = items.filter(it => it._domain === 'SAN_PORT_LICENSE' && !it._isSpare);
  const fcEndpoints = items.filter(it =>
    !it._isSpare &&
    !['SAN_FABRIC', 'SAN_PORT_LICENSE', 'OPTICS_CABLING', 'SUPPORT'].includes(it._domain) &&
    /\b(?:fc\s*hba|fibre\s*channel|sn1[126]00[eq]|lpe3\d+|qle\d+|fc\s*target|lto-\d.*fc|alletra.*fc)\b/i.test(`${it.description || ''} ${it.category || ''} ${it.role || ''}`)
  );

  if (sanSwitches.length === 0 && fcEndpoints.length === 0 && !options.requireSanContainment) {
    return { id: 'SAN_FABRIC_PORT_BUDGET', status: 'NOT_APPLICABLE', detail: 'No SAN switch or Fibre Channel endpoints in solution.', supplyPorts: 0, demandPorts: 0 };
  }
  const switchCount = sanSwitches.reduce((sum, it) => sum + it._qty, 0);
  if (requireDualFabric && switchCount > 0 && switchCount < 2) {
    return { id: 'SAN_FABRIC_PORT_BUDGET', status: 'FAIL', detail: `Single SAN switch (${switchCount}) violates 2N dual-fabric redundancy requirement.`, supplyPorts: null, demandPorts: null };
  }
  if (switchCount === 0 && (options.requireSanContainment || fcEndpoints.length > 0)) {
    return { id: 'SAN_FABRIC_PORT_BUDGET', status: 'FAIL', detail: 'FC storage/host endpoints present without SAN fabric switches.', supplyPorts: 0, demandPorts: null };
  }

  const supply = _computeSanSupplyPorts(sanSwitches, podLicenses, options);
  if (supply.error) {
    return { id: 'SAN_FABRIC_PORT_BUDGET', status: 'UNKNOWN', detail: supply.error, supplyPorts: null, demandPorts: null };
  }
  const demand = _computeSanDemandPorts(fcEndpoints, options);
  if (demand.error) {
    return { id: 'SAN_FABRIC_PORT_BUDGET', status: 'UNKNOWN', detail: demand.error, supplyPorts: supply.supplyPorts, demandPorts: null };
  }
  if (demand.demandPorts > supply.supplyPorts) {
    return { id: 'SAN_FABRIC_PORT_BUDGET', status: 'FAIL', detail: `SAN fabric port deficit: ${demand.demandPorts} required ports exceed ${supply.supplyPorts} licensed switch ports.`, supplyPorts: supply.supplyPorts, demandPorts: demand.demandPorts };
  }
  return { id: 'SAN_FABRIC_PORT_BUDGET', status: 'PASS', detail: `2N SAN fabric port budget satisfied (${demand.demandPorts}/${supply.supplyPorts} ports allocated, ${domainsPresent.length} domains).`, supplyPorts: supply.supplyPorts, demandPorts: demand.demandPorts };
}

function _parseOpticalTraits(text = '') {
  const lower = String(text || '').toLowerCase();
  const isEthSpeed = /\b(?:10gbe|25gbe|10\/25gb|40gbe|50gbe|100gbe|200gbe|400gbe|eth|ethernet|sr\d*|lr\d*)\b/i.test(lower);
  const isFcSignal = /\b(?:fc|fibre\s*channel|short\s*wave|long\s*wave|swl?|lwl?|16gfc|32gfc|64gfc|16gb|32gb|64gb)\b/i.test(lower);
  const protocol = isFcSignal && !isEthSpeed
    ? 'FC'
    : ((isEthSpeed || /\b(?:sfp28|qsfp28|qsfp-dd)\b/i.test(lower)) ? 'ETH' : null);
  const speedMatch = lower.match(/\b(400|200|100|64|50|40|32|25|16|10)\s*g(?:b|be|fc)?\b/i);
  const speedGb = speedMatch ? parseInt(speedMatch[1], 10) : null;
  const media = /\b(?:om3|om4|om5|mmf|multimode|short\s*wave|swl?|sr\d*)\b/i.test(lower)
    ? 'MM'
    : (/\b(?:smf|single[- ]?mode|os2|long\s*wave|lwl?|lr\d*|er\d*)\b/i.test(lower) ? 'SM' : null);
  return { protocol, speedGb, media };
}

function _isCompatibleOpticDriver(dt, opTraits) {
  if (dt.protocol && opTraits.protocol && dt.protocol !== opTraits.protocol) return false;
  if (dt.speedGb && opTraits.speedGb && dt.speedGb !== opTraits.speedGb) {
    return dt.protocol === 'FC' && opTraits.speedGb * 2 === dt.speedGb;
  }
  return true;
}

function _checkMediaMixByProtocol(opticTraits) {
  const byProtocol = new Map();
  for (const op of opticTraits) {
    const proto = op.traits.protocol || 'UNSPECIFIED';
    if (!byProtocol.has(proto)) byProtocol.set(proto, new Set());
    if (op.traits.media) byProtocol.get(proto).add(op.traits.media);
  }
  for (const [proto, mediaSet] of byProtocol.entries()) {
    if (mediaSet.has('MM') && mediaSet.has('SM')) {
      return { id: 'TRANSCEIVER_OPTICAL_COMPATIBILITY', status: 'FAIL', detail: `Optical media mismatch on ${proto} fabric: multimode (MM/OM4/SR/SW) and single-mode (SM/LR/LW) optics/cables mixed.` };
    }
  }
  return null;
}

function _validateSingleOpticAgainstDrivers(op, driverTraits) {
  if (!op.traits.protocol && !op.traits.speedGb) return null;
  const sameProtoDrivers = op.traits.protocol
    ? driverTraits.filter(dt => !dt.protocol || dt.protocol === op.traits.protocol)
    : driverTraits;
  if (op.traits.protocol && sameProtoDrivers.length === 0) {
    return {
      id: 'TRANSCEIVER_OPTICAL_COMPATIBILITY',
      status: 'FAIL',
      detail: `Protocol mismatch: ${op.traits.protocol} transceiver (${op.item.sku || op.item.description || ''}) has no matching ${op.traits.protocol} port/switch.`
    };
  }
  if (sameProtoDrivers.length > 0 && !sameProtoDrivers.some(dt => _isCompatibleOpticDriver(dt, op.traits))) {
    const targetSpeed = sameProtoDrivers.find(d => d.speedGb)?.speedGb;
    return {
      id: 'TRANSCEIVER_OPTICAL_COMPATIBILITY',
      status: 'FAIL',
      detail: `Optical speed mismatch: ${targetSpeed || '?'}G ${op.traits.protocol || ''} port paired with ${op.traits.speedGb}G optic (${op.item.sku || ''}).`
    };
  }
  return null;
}

function _checkTransceiverOpticalCompatibility(items) {
  const opticalDrivers = items.filter(it => it._domain === 'SAN_FABRIC' || /\b(?:10g|25g|100g|400g|32g|64g|sfp|qsfp|fc\s*hba|switch)\b/i.test(it.description || ''));
  const optics = items.filter(it => it._domain === 'OPTICS_CABLING');
  if (opticalDrivers.length === 0 && optics.length === 0) {
    return { id: 'TRANSCEIVER_OPTICAL_COMPATIBILITY', status: 'NOT_APPLICABLE', detail: 'No high-speed optical fabric or transceivers detected.' };
  }
  const hasBundledOptics = opticalDrivers.some(d => /\b(?:with\s*optics|bundled\s*sfp|transceivers?\s*included)\b/i.test(d.description || ''));
  if (optics.length === 0 && !hasBundledOptics) {
    return { id: 'TRANSCEIVER_OPTICAL_COMPATIBILITY', status: 'UNKNOWN', detail: 'Optical switch/adapter hardware present without specified transceivers or optical media.' };
  }
  const opticTraits = optics.map(o => ({ item: o, traits: _parseOpticalTraits(`${o.description || ''} ${o.desc || ''}`) }));
  const mediaFailure = _checkMediaMixByProtocol(opticTraits);
  if (mediaFailure) return mediaFailure;

  const driverTraits = opticalDrivers.map(d => _parseOpticalTraits(d.description || ''));
  for (const op of opticTraits) {
    const fail = _validateSingleOpticAgainstDrivers(op, driverTraits);
    if (fail) return fail;
  }
  return { id: 'TRANSCEIVER_OPTICAL_COMPATIBILITY', status: 'PASS', detail: `Verified ${optics.length} optical/transceiver item(s) compatible with target fabric speeds and media.` };
}

function _resolveManifestRackUnits(item) {
  const manifest = resolveManifestForKey(item.productId || item.chassisId || item.sku || item.description);
  const ff = String(manifest?.formFactor || '');
  const ffMatch = ff.match(/\b([1-8])u\b/i);
  if (ffMatch) return parseInt(ffMatch[1], 10);
  return /blade|compute module/i.test(ff) ? 0 : null;
}

const ZERO_U_ITEM_RE = /\b(?:ssd|hdd|drive|psu|power\s*supply|cord|hba|adapter|ltu|e-ltu|saas|license|software|tracking|controller\s+node|kit\b|riser|bezel|rail|heatsink|heat\s*sink|fan|cage|backplane|battery|cable|controller|processor|xeon|epyc|memory|dimm)\b/i;

function _estimateRackDomainUnits(domain, text) {
  if (domain === 'SAN_FABRIC') return 1;
  if (domain === 'ARCHIVE_TAPE') return 3;
  if (domain === 'STORAGE' && /\b(?:chassis|enclosure|shelf|jbof|array|storage\s+mp)\b/i.test(text)) return /\b4u\b/.test(text) ? 4 : 2;
  if (domain === 'COMPUTE' && /\b(?:dl\d{3}|cto\s*server|server\s*chassis)\b/i.test(text)) {
    return /\bdl360\b|\bdl325\b|\bdl320\b|\bdl145\b/.test(text) ? 1 : (/\bdl580\b/.test(text) ? 4 : 2);
  }
  return 0;
}

function _estimateItemRackUnits(item, hasPhysicalStorageChassis = false) {
  if (typeof item.rackUnits === 'number' && Number.isFinite(item.rackUnits)) return item.rackUnits;
  if (['OPTICS_CABLING', 'SUPPORT', 'SAN_PORT_LICENSE'].includes(item._domain)) return 0;
  const text = String(item.description || item.desc || '').toLowerCase();
  if (ZERO_U_ITEM_RE.test(text) || (/\bbase\s+configuration\b/i.test(text) && hasPhysicalStorageChassis)) return 0;
  const manifestU = _resolveManifestRackUnits(item);
  if (manifestU !== null) return manifestU;
  const uMatch = text.match(/\b([1-8])u\b/);
  if (uMatch && /\b(?:chassis|enclosure|shelf|jbof|frame|server)\b/i.test(text)) return parseInt(uMatch[1], 10);
  return _estimateRackDomainUnits(item._domain, text);
}

function _estimateItemWatts(item) {
  if (typeof item.watts === 'number' && Number.isFinite(item.watts)) return item.watts;
  if (typeof item.peakWatts === 'number' && Number.isFinite(item.peakWatts)) return item.peakWatts;
  const text = String(item.description || '').toLowerCase();
  const wMatch = text.match(/\b(\d{3,4})\s*w\b/);
  if (wMatch && /\b(?:psu|power\s*supply|watt|switch|array|jbof)\b/i.test(text)) {
    return Math.round(parseInt(wMatch[1], 10) * 0.75);
  }
  return null;
}

function _evaluateRackPowerStatus(totalRackUnits, rackCount42U, wattageObserved, isLowLine, lowLineKw, highLineKw, rackLimitKw, options, maxRackU) {
  if (options.singleRackRequired && totalRackUnits > maxRackU) {
    return { status: 'FAIL', detail: `Rack U-height overflow: ${totalRackUnits}U exceeds single ${maxRackU}U rack ceiling.` };
  }
  if (!wattageObserved) {
    return { status: 'UNKNOWN', detail: `Rack footprint ${totalRackUnits}U calculated, but component wattage denominators unavailable (power envelope UNKNOWN).` };
  }
  const effectiveKw = isLowLine ? lowLineKw : highLineKw;
  const perRackKw = rackCount42U ? effectiveKw / rackCount42U : effectiveKw;
  if (perRackKw > rackLimitKw) {
    return { status: 'FAIL', detail: `Power density overflow (${isLowLine ? 'low-line derated' : 'high-line'}): ${perRackKw.toFixed(2)} kW/rack exceeds ${rackLimitKw} kW ceiling.` };
  }
  return { status: 'PASS', detail: `Rack footprint: ${totalRackUnits}U (${rackCount42U ?? 0} x ${maxRackU}U rack); power ${highLineKw} kW high-line / ${lowLineKw} kW low-line.` };
}

function _checkRackPowerEnvelope(items, options = {}) {
  const maxRackU = options.maxRackU || DEFAULT_MAX_RACK_U;
  const hasPhysicalStorageChassis = items.some(it => /\b(?:2u\s+chassis|expansion\s+shelf|jbof)\b/i.test(it.description || ''));
  let totalRackUnits = 0;
  let totalWatts = 0;
  let wattageObserved = false;

  for (const it of items) {
    totalRackUnits += _estimateItemRackUnits(it, hasPhysicalStorageChassis) * it._qty;
    const w = _estimateItemWatts(it);
    if (w !== null) { totalWatts += w * it._qty; wattageObserved = true; }
  }
  if (typeof options.totalWattsOverride === 'number' && Number.isFinite(options.totalWattsOverride)) {
    totalWatts = options.totalWattsOverride;
    wattageObserved = true;
  }

  const rackCount42U = totalRackUnits > 0 ? Math.ceil(totalRackUnits / maxRackU) : null;
  const highLineKw = wattageObserved ? Number((totalWatts / 1000).toFixed(2)) : null;
  const lowLineKw = wattageObserved ? Number(((totalWatts / 1000) / LOW_LINE_DERATING_FACTOR).toFixed(2)) : null;
  const isLowLine = String(options.utilityLineVoltage || '').toUpperCase().includes('LOW') || Number(options.voltage) <= 120;
  const rackLimitKw = options.maxRackKw || (isLowLine ? DEFAULT_MAX_RACK_KW_LOW_LINE : DEFAULT_MAX_RACK_KW_HIGH_LINE);
  const { status, detail } = _evaluateRackPowerStatus(totalRackUnits, rackCount42U, wattageObserved, isLowLine, lowLineKw, highLineKw, rackLimitKw, options, maxRackU);

  return { id: 'RACK_POWER_THERMAL_ENVELOPE', status, detail, totalRackUnits, rackCount42U, highLineKw, lowLineKw, rackLimitKw };
}

function _collectFabricAndOpticAdvisories(items, sanCheck) {
  const advisories = [];
  const demandPorts = sanCheck.demandPorts || 0;
  const fcPatchCables = items
    .filter(it => !it._isSpare && it._domain === 'OPTICS_CABLING' && /\b(?:om[345]|lc\/lc|premier\s*flex|fiber.*cable)\b/i.test(it.description || ''))
    .reduce((sum, it) => sum + it._qty, 0);
  if (demandPorts > 0 && fcPatchCables > demandPorts) {
    advisories.push({
      id: 'FC_PATCH_CABLE_OVERPROVISIONED',
      detail: `Quoted ${fcPatchCables} FC OM4 patch cables vs ${demandPorts} active FC host/storage ports (${fcPatchCables - demandPorts} excess cables).`
    });
  }
  const sfp28EthPorts = items
    .filter(it => !it._isSpare && it._domain === 'COMPUTE' && /\b(?:sfp28|10\/25gb|25gbe)\b/i.test(it.description || '') && !/base-t|rj45/i.test(it.description || ''))
    .reduce((sum, it) => sum + (_extractEndpointPortCount(it) || 2) * it._qty, 0);
  const ethOptics = items
    .filter(it => !it._isSpare && it._domain === 'OPTICS_CABLING' && _parseOpticalTraits(it.description || '').protocol === 'ETH')
    .reduce((sum, it) => sum + it._qty, 0);
  if (sfp28EthPorts > 0 && ethOptics === 0) {
    advisories.push({
      id: 'MISSING_ETHERNET_SFP28_OPTICS',
      detail: `${sfp28EthPorts} installed 10/25GbE SFP28 Ethernet NIC ports have 0 Ethernet transceivers or DACs quoted; verify customer-supplied optics.`
    });
  }
  return advisories;
}

function validateCompositeSolutionContainment(solutionInput = {}, options = {}) {
  const flatItems = _flattenSolutionItems(solutionInput).map(it => ({
    ...it,
    _domain: _classifyDomain(it),
    _isSpare: _isAdHocOrSpareItem(it),
    _qty: _extractQuantity(it)
  }));
  const domainsPresent = [...new Set(flatItems.map(it => it._domain).filter(d => !['GENERAL', 'OPTICS_CABLING', 'SUPPORT', 'SAN_PORT_LICENSE'].includes(d)))];

  const sanCheck = _checkSanFabricPortBudget(flatItems, domainsPresent, options);
  const opticsCheck = _checkTransceiverOpticalCompatibility(flatItems.filter(it => !it._isSpare && it._domain !== 'SUPPORT'));
  const rackCheck = _checkRackPowerEnvelope(flatItems.filter(it => !it._isSpare && it._domain !== 'SUPPORT'), options);
  const checks = [sanCheck, opticsCheck, rackCheck];
  const advisories = _collectFabricAndOpticAdvisories(flatItems, sanCheck);

  const blockers = checks.filter(c => c.status === 'FAIL').map(c => ({ id: c.id, detail: c.detail }));
  const unknowns = checks.filter(c => c.status === 'UNKNOWN').map(c => ({ id: c.id, detail: c.detail }));
  const status = blockers.length > 0 ? 'FAIL' : (unknowns.length > 0 ? 'UNKNOWN' : 'PASS');

  return {
    schemaVersion: '1.0',
    status,
    isCompositeMultiDomain: domainsPresent.length >= 2,
    domainsPresent,
    totalItemsChecked: flatItems.length,
    totalRackUnits: rackCheck.totalRackUnits,
    rackCount42U: rackCheck.rackCount42U,
    highLineKw: rackCheck.highLineKw,
    lowLineKw: rackCheck.lowLineKw,
    blockers,
    unknowns,
    advisories,
    checks
  };
}

module.exports = {
  validateCompositeSolutionContainment,
  _checkSanFabricPortBudget,
  _checkTransceiverOpticalCompatibility,
  _checkRackPowerEnvelope
};
