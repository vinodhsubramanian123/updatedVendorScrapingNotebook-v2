'use strict';
/**
 * scripts/lib/aspects/support_manufacturing.js — Support & Manufacturing Aspect Pre-Check
 */

const { cleanBaseSKU, buildCatalogSkuIndex, isOcaModifierTrackingRow } = require('../catalog/sku.js');
const { classifyComponentRole, isBaseChassis } = require('../catalog/product_meta.js');

function isCtoServerItem(it, skuIndex = null) {
  if (isOcaModifierTrackingRow(it.sku, it.description)) return false;
  const desc = String(it.description || '').toLowerCase();
  const catDesc = skuIndex ? String(skuIndex.get(cleanBaseSKU(it.sku))?.skuData?.Description || '').toLowerCase() : '';
  const fullDesc = `${desc} ${catDesc}`.trim();
  const rawCat = String(it.category || '').toLowerCase();
  const opt = String(it.optionType || '').toUpperCase();

  if (/\b(?:kit|cable|cooling|baffle|heatsink|heat sink|bracket|bezel|blank)\b/i.test(desc) && !/\b(?:server|chassis)\b/i.test(desc)) {
    return false;
  }
  if (isBaseChassis(desc) || (catDesc && isBaseChassis(catDesc)) || isBaseChassis(fullDesc)) {
    return true;
  }
  if (rawCat.includes('base server chassis') || rawCat.includes('chassis')) {
    if (fullDesc.includes('cto') || fullDesc.includes('configure-to-order') || opt === 'CTO' || fullDesc.includes('server')) {
      return true;
    }
  }
  if ((fullDesc.includes('server') || fullDesc.includes('compute module')) &&
      (fullDesc.includes('cto') || fullDesc.includes('configure-to-order') || opt === 'CTO')) {
    return true;
  }
  return false;
}

// Recognized management license SKUs that satisfy HPE CLIC Rule 81322276 on ProLiant Gen11/Gen12 CTO servers (INV-207).
const VALID_MANAGEMENT_SKUS = new Set([
  'R7A11AAE', // Base COM 3yr SaaS (Satisfies CLIC Rule 81322276)
  'R7A12AAE', // COM 5yr
  'S2E10AAE', // COM 7yr
  'S5E59AAE', // COM Adv 3yr
  'S5E60AAE', // COM Adv 5yr
  'S5E61AAE', // COM Adv 7yr
  'E5Y43A',   // OneView Advanced FIO
  'P8B31A'    // OneView Advanced w/o iLO FIO
]);

// Unsolicited Optional Services & FIO Pre-Claiming Tokens (INV-32 & INV-207: Never inject unless explicitly requested)
// Note: S1A05A (HPE Compute Cloud Management Server FIO Enablement, $1) is an optional factory pre-claiming token
// that is NOT required to pass CLIC Rule 81322276 when R7A11AAE is present, even though OCA scrapes its subcategory as constraint="required".
const UNSOLICITED_OPTIONAL_SERVICE_SKUS = new Set([
  'S1A05A',    // Optional FIO GreenLake cloud pre-claim token (not required when R7A11AAE is present)
  'HA114A1',   // HPE Installation and Startup Service
  'HA114A1 5A6', // HPE ProLiant DL/ML ONS Startup SVC
  'HA124A1',   // HPE Premier Installation Service
  'H7J38A1'    // HPE Implementation Service
]);

function isUnsolicitedOptionalService(sku, description = '') {
  const clean = cleanBaseSKU(sku);
  const desc = (description || '').toLowerCase();
  if (UNSOLICITED_OPTIONAL_SERVICE_SKUS.has(clean) || UNSOLICITED_OPTIONAL_SERVICE_SKUS.has(sku)) {
    return true;
  }
  if (desc.includes('installation and startup') || desc.includes('ons startup svc') || desc.includes('startup service')) {
    return true;
  }
  return false;
}

function isOnsiteInstallationService(sku, description = '') {
  const clean = cleanBaseSKU(sku);
  const desc = (description || '').toLowerCase();
  if (['HA114A1', 'HA124A1', 'H7J38A1', 'H7J34A'].includes(clean) || clean.startsWith('HA114A1') || clean.startsWith('HA124A1')) {
    return true;
  }
  return /(?:onsite|on-site).*(?:install|startup|deploy|service)|(?:install|startup|deploy|implementation).*(?:onsite|on-site)/i.test(desc) ||
    /\bons startup\b/i.test(desc);
}

function isRemoteInstallationService(sku, description = '') {
  const clean = cleanBaseSKU(sku);
  const desc = (description || '').toLowerCase();
  if (['HA454A1', 'H7J32A'].includes(clean) || clean.startsWith('HA454A1')) {
    return true;
  }
  return /\bremote\b.*(?:install|startup|deploy|service|setup)|(?:install|startup|deploy|setup).*\bremote\b/i.test(desc);
}

function isSaasSoftwareSubscription(sku, description = '') {
  const clean = cleanBaseSKU(sku);
  const desc = (description || '').toLowerCase();
  if (VALID_MANAGEMENT_SKUS.has(clean) || clean === 'S1A05A' || clean.endsWith('AAE')) {
    return true;
  }
  return desc.includes('saas') || desc.includes('compute ops management') || desc.includes('ops management') ||
    desc.includes('greenlake') || desc.includes('cloud subscription') || desc.includes('e-ltu');
}

function isHardwareBreakFixSupport(sku, description = '') {
  const clean = cleanBaseSKU(sku);
  const desc = (description || '').toLowerCase();
  if (clean.startsWith('HU4B') || clean.startsWith('H7J3') || clean.startsWith('H8Q')) {
    return true;
  }
  return desc.includes('tech care') || desc.includes('foundation care') || desc.includes('proactive care') ||
    desc.includes('hardware support') || desc.includes('pointnext') || (desc.includes('warranty') && !desc.includes('saas'));
}

function parseCpuInfo(desc, qty) {
  let coresPerCpu = 16;
  const coreMatch = desc.match(/(\d+)\s*-?\s*core/i) || desc.match(/\b(\d+)\s*c(?:ores?)?\b/i);
  if (coreMatch) {
    coresPerCpu = parseInt(coreMatch[1], 10) || 16;
  }
  return {
    cores: coresPerCpu * qty,
    sockets: qty,
    vmwareTarget: Math.max(16, coresPerCpu) * qty
  };
}

const MANAGEMENT_LICENSE_METADATA = Object.freeze({
  R7A11AAE: { tier: 'COM_STANDARD', termYears: 3 },
  R7A12AAE: { tier: 'COM_STANDARD', termYears: 5 },
  S2E10AAE: { tier: 'COM_STANDARD', termYears: 7 },
  S5E59AAE: { tier: 'COM_ENHANCED', termYears: 3 },
  S5E60AAE: { tier: 'COM_ENHANCED', termYears: 5 },
  S5E61AAE: { tier: 'COM_ENHANCED', termYears: 7 },
  E5Y43A: { tier: 'ONEVIEW_ADV', termYears: null },
  E5Y43AAE: { tier: 'ONEVIEW_ADV', termYears: null },
  E5Y35AAE: { tier: 'ONEVIEW_ADV', termYears: null },
  P8B31A: { tier: 'ONEVIEW_NO_ILO', termYears: null }
});

function extractManagementLicenseMetadata(sku = '', description = '') {
  const clean = cleanBaseSKU(sku);
  const desc = String(description || '').toLowerCase();
  if (MANAGEMENT_LICENSE_METADATA[clean]) {
    return { sku: clean, ...MANAGEMENT_LICENSE_METADATA[clean] };
  }
  if (clean === 'S1A05A') return { sku: clean, tier: 'FIO_PRECLAIM_TOKEN', termYears: null };
  if (!desc.includes('compute ops management') && !desc.includes('oneview') && !desc.includes('com adv')) {
    return null;
  }
  const yrMatch = desc.match(/\b(\d+)\s*-?\s*(?:year|yr|y)\b/i);
  const termYears = yrMatch ? parseInt(yrMatch[1], 10) : null;
  const tier = desc.includes('oneview')
    ? 'ONEVIEW_ADV'
    : (desc.includes('enhanced') || desc.includes('adv') ? 'COM_ENHANCED' : 'COM_STANDARD');
  return { sku: clean || sku, tier, termYears };
}

function extractSupportTermYears(sku = '', description = '') {
  const clean = cleanBaseSKU(sku);
  const desc = String(description || '').toLowerCase();
  const yrMatch = desc.match(/\b(\d+)\s*-?\s*(?:year|yr|y)\b/i);
  if (yrMatch) return parseInt(yrMatch[1], 10);
  const suffixMatch = clean.match(/^H[A-Z0-9]{4}A([13457])\b/i);
  if (suffixMatch) return parseInt(suffixMatch[1], 10);
  return null;
}

function extractIloLicenseMetadata(sku = '', description = '') {
  const clean = cleanBaseSKU(sku);
  const desc = String(description || '').toLowerCase();
  if (clean === '512485-B21') {
    return { sku: clean, tier: 'ILO_ADVANCED_DISCONTINUED', isDiscontinued: true };
  }
  if (['BD505A', 'BD506A', 'BD507A', 'E6U59ABE', 'E6U64ABE'].includes(clean) ||
      (desc.includes('ilo') && (desc.includes('advanced') || desc.includes('essentials') || desc.includes('scale')))) {
    const tier = desc.includes('essentials') ? 'ILO_ESSENTIALS' : 'ILO_ADVANCED';
    return { sku: clean || sku, tier, isDiscontinued: false };
  }
  return null;
}

function _createEmptySupportTally() {
  return {
    hasSupportService: false,
    hasManagementLicense: false,
    hasCtoServer: false,
    hasWindowsServer: false,
    windowsBaseLicenses: 0,
    windowsAddonCores: 0,
    totalUnsolicitedCostUsd: 0,
    hasVmware: false,
    vmwareLicensedCores: 0,
    hasLinux: false,
    linuxSubscriptions: 0,
    dataCartridgeCount: 0,
    cleaningCartridgeCount: 0,
    barcodeLabelCount: 0,
    parsedCpuCores: 0,
    detectedCpuSockets: 0,
    targetVmwareCores: 0,
    hasOnsiteInstallService: false,
    hasRemoteInstallService: false,
    hasSaasSubscription: false,
    hasHardwareSupport: false,
    onsiteInstallItems: [],
    remoteInstallItems: [],
    unsolicitedOptionalItems: [],
    managementLicenses: [],
    hardwareSupportTerms: [],
    iloLicenses: [],
    managementLicenseCount: 0,
    iloLicenseCount: 0,
    childSupportCount: 0,
    parentSupportWrapperCount: 0
  };
}

function _tallyInstallationAndServices(it, tally) {
  if (isOnsiteInstallationService(it.sku, it.description)) {
    tally.hasOnsiteInstallService = true;
    tally.onsiteInstallItems.push(it);
  }
  if (isRemoteInstallationService(it.sku, it.description)) {
    tally.hasRemoteInstallService = true;
    tally.remoteInstallItems.push(it);
  }
  if (isSaasSoftwareSubscription(it.sku, it.description)) {
    tally.hasSaasSubscription = true;
  }
  if (isHardwareBreakFixSupport(it.sku, it.description)) {
    tally.hasHardwareSupport = true;
  }
}

function _tallyUnsolicitedOptional(it, sku, qty, tally) {
  if (!isUnsolicitedOptionalService(it.sku, it.description)) return;
  const rawPrice = it.unitPrice ?? it.price ?? it['Unit Price (USD)'] ?? null;
  const parsed = rawPrice !== null && rawPrice !== undefined && rawPrice !== ''
    ? parseFloat(String(rawPrice).replace(/[^0-9.]/g, ''))
    : NaN;
  const uPrice = Number.isFinite(parsed) && (parsed > 0 || it.isConfirmedZeroPrice === true) ? parsed : null;
  const extPrice = uPrice !== null ? uPrice * qty : null;
  if (extPrice !== null) tally.totalUnsolicitedCostUsd += extPrice;
  const isFioCloudToken = sku === 'S1A05A';
  tally.unsolicitedOptionalItems.push({
    sku: it.sku,
    description: it.description,
    quantity: qty,
    unitPriceUsd: uPrice,
    extendedPriceUsd: extPrice,
    reason: isFioCloudToken
      ? 'Optional FIO GreenLake cloud pre-claim token (INV-32 / INV-207): Not required by CLIC Rule 81322276 when R7A11AAE is present; safe to remove unless customer explicitly requests factory GreenLake workspace binding.'
      : 'Optional software / startup service not requested by customer (INV-32)'
  });
}

function _tallyProcessorMetrics(desc, qty, role, tally) {
  if (role === 'Processor' || desc.includes('xeon') || desc.includes('epyc') || desc.includes('processor')) {
    const cpu = parseCpuInfo(desc, qty);
    tally.parsedCpuCores += cpu.cores;
    tally.detectedCpuSockets += cpu.sockets;
    tally.targetVmwareCores += cpu.vmwareTarget;
  }
}

function _tallyLicenseAndSupportQuantities(sku, desc, qty, mgmtMeta, iloMeta, tally) {
  if (mgmtMeta && mgmtMeta.tier !== 'FIO_PRECLAIM_TOKEN') {
    tally.managementLicenseCount += qty;
  }
  if (iloMeta && !iloMeta.isDiscontinued) {
    tally.iloLicenseCount += qty;
  }
  if (isHardwareBreakFixSupport(sku, desc)) {
    if (/^(?:HU4|H7J|H8Q)[A-Z0-9]{4}$/i.test(sku)) {
      tally.parentSupportWrapperCount += qty;
    } else if (/^(?:HU4|H7J|H8Q)[A-Z0-9]{4}(?:[A-Z0-9]{3,4}|#[A-Z0-9]{3,4})$/i.test(sku)) {
      tally.childSupportCount += qty;
    }
  }
}

function _tallySupportAndManagement(sku, desc, role, tally, qty = 1) {
  if (role === 'Service & Support' || desc.includes('tech care') || desc.includes('support') || desc.includes('warranty') || /^h[a-z0-9]{6}/i.test(sku)) {
    tally.hasSupportService = true;
    if (isHardwareBreakFixSupport(sku, desc)) {
      const term = extractSupportTermYears(sku, desc);
      if (term) tally.hardwareSupportTerms.push(term);
    }
  }
  let mgmtMeta = null;
  if (VALID_MANAGEMENT_SKUS.has(sku) || desc.includes('compute ops management') || desc.includes('oneview') || desc.includes('com adv')) {
    tally.hasManagementLicense = true;
    mgmtMeta = extractManagementLicenseMetadata(sku, desc);
    if (mgmtMeta) tally.managementLicenses.push(mgmtMeta);
  }
  const iloMeta = extractIloLicenseMetadata(sku, desc);
  if (iloMeta) tally.iloLicenses.push(iloMeta);
  _tallyLicenseAndSupportQuantities(sku, desc, qty, mgmtMeta, iloMeta, tally);
}

function _tallyOsHypervisorLicensing(desc, qty, tally) {
  if (desc.includes('windows server') || desc.includes('win server') || desc.includes('ms ws') || /\bws20(19|22|25)\b/i.test(desc)) {
    tally.hasWindowsServer = true;
    if (desc.includes('16-core') || desc.includes('16 core') || desc.includes('base')) {
      tally.windowsBaseLicenses += qty;
    }
    if (desc.includes('additional core') || desc.includes('add-on') || desc.includes('2-core') || desc.includes('4-core')) {
      const addonMatch = desc.match(/(\d+)\s*-?\s*core/i);
      const coresInPack = addonMatch ? parseInt(addonMatch[1], 10) : 16;
      tally.windowsAddonCores += (coresInPack * qty);
    }
  }

  if (desc.includes('vmware')) {
    tally.hasVmware = true;
    const vmwareCoreMatch = desc.match(/(\d+)\s*-?\s*core/i);
    tally.vmwareLicensedCores += vmwareCoreMatch ? (parseInt(vmwareCoreMatch[1], 10) * qty) : (desc.includes('core') ? qty : 0);
  }

  if (desc.includes('rhel') || desc.includes('red hat') || desc.includes('sles') || desc.includes('suse')) {
    tally.hasLinux = true;
    tally.linuxSubscriptions += qty;
  }
}

function _tallyTapeMedia(sku, desc, qty, tally) {
  if ((desc.includes('lto-') || desc.includes('ultrium')) && (desc.includes('data cartridge') || desc.includes('rw data') || desc.includes('rw custom') || desc.includes('non custom'))) {
    tally.dataCartridgeCount += qty;
  }
  if (sku === 'C7978A' || desc.includes('universal cleaning') || desc.includes('cleaning cartridge')) {
    tally.cleaningCartridgeCount += qty;
  }
  if (desc.includes('bar code label') || desc.includes('barcode label') || desc.includes('label pack') || sku === 'Q2014A') {
    tally.barcodeLabelCount += qty;
  }
}

function tallySupportItems(items, catalogData) {
  const skuIndex = buildCatalogSkuIndex(catalogData);
  const tally = _createEmptySupportTally();

  for (const it of items) {
    if (isOcaModifierTrackingRow(it.sku, it.description)) continue;
    const desc = (it.description || '').toLowerCase();
    const sku = cleanBaseSKU(it.sku);
    const qty = it.quantity || 1;

    if (isCtoServerItem(it, skuIndex)) {
      tally.hasCtoServer = true;
    }

    _tallyInstallationAndServices(it, tally);
    _tallyUnsolicitedOptional(it, sku, qty, tally);

    let role = classifyComponentRole('', desc);
    const catalogItem = skuIndex.get(sku);
    if (catalogItem) {
      role = classifyComponentRole(catalogItem.parentCategory, desc);
    }

    _tallyProcessorMetrics(desc, qty, role, tally);
    _tallySupportAndManagement(sku, desc, role, tally, qty);
    _tallyOsHypervisorLicensing(desc, qty, tally);
    _tallyTapeMedia(sku, desc, qty, tally);
  }

  return tally;
}

function computeWindowsLicensing(nodes, detectedCpuCores, windowsBaseLicenses, windowsAddonCores, hasWindowsServer) {
  const minClusterWindowsCores = 16 * nodes;
  const requiredWindowsCores = Math.max(minClusterWindowsCores, detectedCpuCores || minClusterWindowsCores);
  const totalCoveredWindowsCores = (windowsBaseLicenses * 16) + windowsAddonCores;
  const isWindowsLicenseUnderprovisioned = hasWindowsServer && (windowsBaseLicenses < nodes || totalCoveredWindowsCores < requiredWindowsCores);
  const missingCoreLicenses = isWindowsLicenseUnderprovisioned ? Math.max(0, requiredWindowsCores - totalCoveredWindowsCores) : 0;

  return {
    requiredWindowsCores,
    totalCoveredWindowsCores,
    isWindowsLicenseUnderprovisioned,
    needsAdditionalWindowsCores: isWindowsLicenseUnderprovisioned,
    missingCoreLicenses
  };
}

function computeVmwareLicensing(targetVmwareCores, detectedCpuSockets, vmwareLicensedCores, hasVmware) {
  const requiredVmwareCores = targetVmwareCores || Math.max(16, (detectedCpuSockets || 1) * 16);
  const isVmwareLicenseUnderprovisioned = hasVmware && (vmwareLicensedCores < requiredVmwareCores);
  const missingVmwareCores = isVmwareLicenseUnderprovisioned ? Math.max(0, requiredVmwareCores - vmwareLicensedCores) : 0;

  return {
    requiredVmwareCores,
    isVmwareLicenseUnderprovisioned,
    needsAdditionalVmwareCores: isVmwareLicenseUnderprovisioned,
    missingVmwareCores
  };
}

function computeLinuxLicensing(detectedCpuSockets, linuxSubscriptions, hasLinux) {
  const requiredLinuxSubscriptions = Math.ceil((detectedCpuSockets || 1) / 2);
  const isLinuxSubscriptionUnderprovisioned = hasLinux && (linuxSubscriptions < requiredLinuxSubscriptions);
  const missingLinuxSubscriptions = isLinuxSubscriptionUnderprovisioned ? Math.max(0, requiredLinuxSubscriptions - linuxSubscriptions) : 0;

  return {
    requiredLinuxSubscriptions,
    isLinuxSubscriptionUnderprovisioned,
    needsAdditionalLinuxSubscriptions: isLinuxSubscriptionUnderprovisioned,
    missingLinuxSubscriptions
  };
}

function computeTapeAutomationMath(dataCartridgeCount, cleaningCartridgeCount, barcodeLabelCount) {
  const expectedCleaningCartridges = dataCartridgeCount > 0 ? Math.ceil(dataCartridgeCount / 20) : 0;
  const needsMoreCleaningCartridges = cleaningCartridgeCount < expectedCleaningCartridges;
  const missingCleaningCartridges = Math.max(0, expectedCleaningCartridges - cleaningCartridgeCount);

  const expectedBarcodeLabels = dataCartridgeCount > 0 ? Math.ceil(dataCartridgeCount / 100) : 0;
  const needsMoreBarcodeLabels = barcodeLabelCount < expectedBarcodeLabels;
  const missingBarcodeLabels = Math.max(0, expectedBarcodeLabels - barcodeLabelCount);

  return {
    expectedCleaningCartridges,
    needsMoreCleaningCartridges,
    missingCleaningCartridges,
    expectedBarcodeLabels,
    needsMoreBarcodeLabels,
    missingBarcodeLabels
  };
}

function _computeSupportQuantityDeficits(t, nodes) {
  const isManagementLicenseUnderprovisioned = Boolean(
    t.hasManagementLicense && t.managementLicenseCount > 0 && t.managementLicenseCount < nodes
  );
  const missingManagementLicenses = (t.hasManagementLicense && t.managementLicenseCount > 0)
    ? Math.max(0, nodes - t.managementLicenseCount)
    : 0;
  const isIloLicenseUnderprovisioned = Boolean(t.iloLicenseCount > 0 && t.iloLicenseCount < nodes);
  const missingIloLicenses = t.iloLicenseCount > 0 ? Math.max(0, nodes - t.iloLicenseCount) : 0;
  const isChildSupportUnderprovisioned = Boolean(t.childSupportCount > 0 && t.childSupportCount < nodes);
  return {
    managementLicenseCount: t.managementLicenseCount,
    isManagementLicenseUnderprovisioned,
    missingManagementLicenses,
    iloLicenseCount: t.iloLicenseCount,
    isIloLicenseUnderprovisioned,
    missingIloLicenses,
    childSupportCount: t.childSupportCount,
    parentSupportWrapperCount: t.parentSupportWrapperCount,
    isChildSupportUnderprovisioned
  };
}

function _computeManagementTermAlignment(t) {
  const mgmtTerms = [...new Set(t.managementLicenses.map(m => m.termYears).filter(Boolean))];
  const hwTerms = [...new Set(t.hardwareSupportTerms.filter(Boolean))];
  return {
    managementTermYears: mgmtTerms.length === 1 ? mgmtTerms[0] : null,
    managementTier: t.managementLicenses[0]?.tier || null,
    hardwareSupportTermYears: hwTerms.length === 1 ? hwTerms[0] : null,
    hasManagementSupportTermMismatch: mgmtTerms.length === 1 && hwTerms.length === 1 && mgmtTerms[0] !== hwTerms[0]
  };
}

function _resolveProductDefaultSupportSku(items, catalogData, options) {
  const { resolveManifestForKey } = require('../rules/product_manifest_loader.js');
  const directKey = catalogData?.metadata?.productId || catalogData?.metadata?.chassis || options?.chassisId;
  if (directKey) {
    return resolveManifestForKey(directKey)?.defaultSupportPolicy?.hardwareSupportSku || null;
  }
  for (const it of (items || [])) {
    const manifest = resolveManifestForKey(it?.sku) || resolveManifestForKey(it?.description);
    if (manifest?.defaultSupportPolicy?.hardwareSupportSku) {
      return manifest.defaultSupportPolicy.hardwareSupportSku;
    }
  }
  return null;
}

function evalSupportManufacturing(items, catalogData = null, totalSocketCores = 0, serverCount = 1, options = {}) {
  const nodes = Math.max(1, parseInt(serverCount, 10) || 1);
  const t = tallySupportItems(items, catalogData);
  const hasCtoServer = t.hasCtoServer || Boolean(options && (options.isCtoChassis || options.hasCtoServer));

  const effectiveCores = (typeof totalSocketCores === 'number' && !isNaN(totalSocketCores) && totalSocketCores > 0) ? totalSocketCores : 0;
  const detectedCpuCores = t.parsedCpuCores > 0 ? t.parsedCpuCores : effectiveCores;
  const win = computeWindowsLicensing(nodes, detectedCpuCores, t.windowsBaseLicenses, t.windowsAddonCores, t.hasWindowsServer);
  const vmware = computeVmwareLicensing(t.targetVmwareCores, t.detectedCpuSockets, t.vmwareLicensedCores, t.hasVmware);
  const linux = computeLinuxLicensing(t.detectedCpuSockets, t.linuxSubscriptions, t.hasLinux);
  const tape = computeTapeAutomationMath(t.dataCartridgeCount, t.cleaningCartridgeCount, t.barcodeLabelCount);

  return {
    hasSupportService: t.hasSupportService,
    hasManagementLicense: t.hasManagementLicense,
    hasCtoServer,
    hasWindowsServer: t.hasWindowsServer,
    windowsBaseLicenses: t.windowsBaseLicenses,
    windowsAddonCores: t.windowsAddonCores,
    totalCoveredWindowsCores: win.totalCoveredWindowsCores,
    totalWindowsLicensedCores: win.totalCoveredWindowsCores,
    requiredWindowsCores: win.requiredWindowsCores,
    isWindowsLicenseUnderprovisioned: win.isWindowsLicenseUnderprovisioned,
    needsAdditionalWindowsCores: win.needsAdditionalWindowsCores,
    missingCoreLicenses: win.missingCoreLicenses,
    
    detectedCpuCores: win.requiredWindowsCores,
    targetCores: win.requiredWindowsCores,
    detectedCpuSockets: Math.max(1, t.detectedCpuSockets),
    targetCpuSockets: Math.max(1, t.detectedCpuSockets),
    
    hasVmware: t.hasVmware,
    vmwareLicensedCores: t.vmwareLicensedCores,
    requiredVmwareCores: vmware.requiredVmwareCores,
    targetVmwareCores: vmware.requiredVmwareCores,
    isVmwareLicenseUnderprovisioned: vmware.isVmwareLicenseUnderprovisioned,
    needsAdditionalVmwareCores: vmware.needsAdditionalVmwareCores,
    missingVmwareCores: vmware.missingVmwareCores,
    
    hasLinux: t.hasLinux,
    linuxSubscriptions: t.linuxSubscriptions,
    requiredLinuxSubscriptions: linux.requiredLinuxSubscriptions,
    targetLinuxSubscriptions: linux.requiredLinuxSubscriptions,
    isLinuxSubscriptionUnderprovisioned: linux.isLinuxSubscriptionUnderprovisioned,
    needsAdditionalLinuxSubscriptions: linux.needsAdditionalLinuxSubscriptions,
    missingLinuxSubscriptions: linux.missingLinuxSubscriptions,
    
    dataCartridgeCount: t.dataCartridgeCount,
    cleaningCartridgeCount: t.cleaningCartridgeCount,
    expectedCleaningCartridges: tape.expectedCleaningCartridges,
    needsMoreCleaningCartridges: tape.needsMoreCleaningCartridges,
    missingCleaningCartridges: tape.missingCleaningCartridges,
    barcodeLabelCount: t.barcodeLabelCount,
    expectedBarcodeLabels: tape.expectedBarcodeLabels,
    needsMoreBarcodeLabels: tape.needsMoreBarcodeLabels,
    missingBarcodeLabels: tape.missingBarcodeLabels,
    
    unsolicitedOptionalItems: t.unsolicitedOptionalItems,
    totalUnsolicitedCostUsd: t.totalUnsolicitedCostUsd,
    hasOnsiteInstallService: t.hasOnsiteInstallService,
    hasRemoteInstallService: t.hasRemoteInstallService,
    hasContradictoryInstallServices: t.hasOnsiteInstallService && t.hasRemoteInstallService,
    hasSaasSubscription: t.hasSaasSubscription,
    hasHardwareSupport: t.hasHardwareSupport,
    hasSaasWithoutHardwareSupport: t.hasSaasSubscription && !t.hasHardwareSupport,
    onsiteInstallItems: t.onsiteInstallItems,
    remoteInstallItems: t.remoteInstallItems,
    serverCount: nodes,
    defaultSupportSku: _resolveProductDefaultSupportSku(items, catalogData, options),
    supportPolicy: require('../boq/support_policy').resolveSupportPolicy(items),
    defaultManagementSku: null,
    managementLicenses: t.managementLicenses,
    ..._computeManagementTermAlignment(t),
    iloLicenses: t.iloLicenses,
    hasDiscontinuedIloLicense: t.iloLicenses.some(i => i.isDiscontinued),
    ..._computeSupportQuantityDeficits(t, nodes)
  };
}

module.exports = {
  evalSupportManufacturing,
  isUnsolicitedOptionalService,
  isOnsiteInstallationService,
  isRemoteInstallationService,
  isSaasSoftwareSubscription,
  isHardwareBreakFixSupport,
  isCtoServerItem,
  extractManagementLicenseMetadata,
  extractSupportTermYears,
  extractIloLicenseMetadata,
  VALID_MANAGEMENT_SKUS,
  UNSOLICITED_OPTIONAL_SERVICE_SKUS
};
