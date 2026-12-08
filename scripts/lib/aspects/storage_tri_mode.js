'use strict';
/**
 * scripts/lib/aspects/storage_tri_mode.js — Storage & Tri-Mode Controller Aspect Pre-Check
 */

const { cleanBaseSKU, buildCatalogSkuIndex, isOcaModifierTrackingRow, resolveEffectiveItemDescription } = require('../catalog/sku.js');
const { classifyComponentRole } = require('../catalog/product_meta.js');
const { getStorageRoleSets } = require('../catalog/catalog_rules.js');

function buildSkuCategoryMap(catalogData) {
  const index = buildCatalogSkuIndex(catalogData);
  const map = new Map();
  for (const [sku, item] of index.entries()) {
    map.set(sku, item.parentCategory || item.subCategory || '');
  }
  return map;
}

function isDriveComponent(role, desc) {
  const isExcluded = desc.includes('no drive') || desc.includes('cage') || desc.includes('backplane') ||
                     desc.includes('controller') || desc.includes('cable') ||
                     desc.includes('tape drive') || desc.includes('fio setting') ||
                     desc.includes('raid setting') || desc.includes('raid service') ||
                     desc.includes('fast fault tolerance');
  if (isExcluded) return false;
  return role === 'Drive Cage / Drive' || desc.includes('hdd') ||
         desc.includes('ssd') || desc.includes('drive') || desc.includes('nvme');
}

function _tallyDriveCount(tally, desc, qty, role) {
  if (!isDriveComponent(role, desc)) return;
  tally.driveCount += qty;
  const isLff = (desc.includes('lff') || desc.includes('3.5in') || desc.includes('3.5"') || desc.includes('3.5 in')) && !desc.includes('cage');
  const isSff = (desc.includes('sff') || desc.includes('2.5in') || desc.includes('2.5"') || desc.includes('2.5 in')) && !desc.includes('cage');
  if (isLff) tally.lffDriveCount = (tally.lffDriveCount || 0) + qty;
  if (isSff) tally.sffDriveCount = (tally.sffDriveCount || 0) + qty;
  if ((desc.includes('sas') || desc.includes('sata')) && !desc.includes('nvme')) tally.hasSasOrSataDrive = true;
  if (desc.includes('nvme')) tally.hasNvmeDrive = true;
}

function _tallyDl380aCageKits(tally, desc, sku, qty, mandatorySkus = {}) {
  if ((desc.includes('4sff') && desc.includes('dl380a')) || (mandatorySkus?.GENERIC_CAGE?.sku && sku === cleanBaseSKU(mandatorySkus.GENERIC_CAGE.sku) && desc.includes('4sff'))) {
    tally.has4SffCage = true;
    tally.hasDriveCage = true;
    tally.hasExplicitFrontCageKit = true;
    tally.cageCapacity = (tally.cageCapacity || 0) + (4 * qty);
  }
  if ((desc.includes('4edsff') && desc.includes('dl380a')) || (mandatorySkus?.PREMIUM_CAGE?.sku && sku === cleanBaseSKU(mandatorySkus.PREMIUM_CAGE.sku) && desc.includes('4edsff'))) {
    tally.has4EdsffCage = true;
    tally.hasDriveCage = true;
    tally.hasExplicitFrontCageKit = true;
    tally.cageCapacity = (tally.cageCapacity || 0) + (4 * qty);
  }
}

function _isDirectConnectCageDesc(desc) {
  return /\b(?:direct[\s-]*attach|direct[\s-]*connect|nvme[\s-]*direct|cpu[\s-]*direct|x1\s*(?:nvme|pcie)?\s*direct|direct[\s-]*cable|emb(?:edded)?[\s-]*direct)\b/i.test(desc);
}

const CAGE_KEYWORDS = ['drive cage', 'sff cage', 'lff cage', 'cage kit', 'box 1', 'box 2', 'backplane'];
const ROUTED_CAGE_KEYWORDS = ['tri-mode', 'tri mode', 'u.3', 'sas', 'sata', '8sff', '12lff'];

function _recordCageRoutingType(tally, desc, isAnyCage, parsedCageBays = 8, qty = 1) {
  if (!isAnyCage || desc.includes('controller') || desc.includes('chassis') || desc.includes('power cable') || desc.includes('cable kit')) return;
  tally.hasExplicitFrontCageKit = true;
  if (_isDirectConnectCageDesc(desc)) tally.hasDirectConnectCage = true;
  else if (ROUTED_CAGE_KEYWORDS.some(k => desc.includes(k))) tally.hasControllerRoutedCage = true;
  _recordCageLaneProfile(tally, desc, isAnyCage, parsedCageBays, qty);
}

function _recordCageLaneProfile(tally, desc, isAnyCage, parsedCageBays, qty) {
  if (!isAnyCage || desc.includes('controller') || desc.includes('chassis')) return;
  if (/\bx4\b/i.test(desc)) tally.x4CageBayCount = (tally.x4CageBayCount || 0) + (parsedCageBays * qty);
  else if (/\bx1\b/i.test(desc)) tally.x1CageBayCount = (tally.x1CageBayCount || 0) + (parsedCageBays * qty);
}

function _tallyCageKits(tally, desc, sku, qty, mandatorySkus = {}, roleSets = getStorageRoleSets(mandatorySkus)) {
  const isCableKitDesc = desc.includes('power cable') || desc.includes('cable kit');
  if (!isCableKitDesc && !desc.includes('chassis') && (roleSets.stackingBackplaneSkus.has(sku) || desc.includes('stacking') || desc.includes('backplane'))) {
    tally.hasStackingOrBackplaneKit = true;
  }
  const isGenericCage = !isCableKitDesc && (CAGE_KEYWORDS.some(k => desc.includes(k)) ||
      (mandatorySkus?.GENERIC_CAGE?.sku && sku === cleanBaseSKU(mandatorySkus.GENERIC_CAGE.sku)));
  const isPremium = !isCableKitDesc && (desc.includes('u.3 prem') || desc.includes('premium kit') || desc.includes('premium cage') ||
      (mandatorySkus?.PREMIUM_CAGE?.sku && sku === cleanBaseSKU(mandatorySkus.PREMIUM_CAGE.sku)));

  const cageBayMatch = desc.match(/(\d+)\s*(?:sff|lff|edsff|e3\.?s|nvme|bay)/i);
  const parsedCageBays = cageBayMatch ? parseInt(cageBayMatch[1], 10) : 8;
  _recordCageRoutingType(tally, desc, isGenericCage || isPremium, parsedCageBays, qty);
  if (isGenericCage && !desc.includes('premium') && !desc.includes('u.3 prem')) {
    tally.hasDriveCage = true;
    tally.cageCapacity = (tally.cageCapacity || 0) + (parsedCageBays * qty);
  }
  if (isPremium) {
    tally.hasDriveCage = true;
    tally.hasPremiumCage = true;
    tally.cageCapacity = (tally.cageCapacity || 0) + (parsedCageBays * qty);
  }
  _tallyDl380aCageKits(tally, desc, sku, qty, mandatorySkus);
}

function _tallyChassisBays(tally, desc, qty, role) {
  const isAccessoryKit = desc.includes('cage') || desc.includes('kit') || desc.includes('backplane') || desc.includes('cable');
  if (!isAccessoryKit && (desc.includes('12lff') || desc.includes('4lff') || desc.includes('8lff') || (role === 'Chassis' && desc.includes('lff')))) {
    tally.isLffChassis = true;
    tally.hasDriveCage = true;
    const lffBays = desc.includes('12lff') ? 12 : (desc.includes('8lff') ? 8 : 4);
    tally.cageCapacity = (tally.cageCapacity || 0) + (lffBays * qty);
  }
  const isChassisLine = !isAccessoryKit && (role === 'Chassis' || desc.includes('cto server') || desc.includes('configure-to-order') || desc.includes('base system') || desc.includes('chassis'));
  const sffChassisMatch = isChassisLine ? desc.match(/(\d+)\s*sff/i) : null;
  if (isChassisLine && sffChassisMatch && !/\bnc\b/i.test(desc)) {
    const rawChassisBays = parseInt(sffChassisMatch[1], 10);
    const chassisSffBays = (rawChassisBays === 10 && (desc.includes('hyb') || desc.includes('dl360'))) ? 8 : rawChassisBays;
    tally.hasDriveCage = true;
    tally.cageCapacity = (tally.cageCapacity || 0) + (chassisSffBays * qty);
  }
}

function tallyCagesAndDrives(tally, desc, sku, qty, role, mandatorySkus = {}, roleSets = getStorageRoleSets(mandatorySkus)) {
  _tallyDriveCount(tally, desc, qty, role);
  _tallyCageKits(tally, desc, sku, qty, mandatorySkus, roleSets);
  _tallyChassisBays(tally, desc, qty, role);
}

function _tallyRaidFioSettings(tally, desc, sku, roleSets = getStorageRoleSets()) {
  if (desc.includes('vroc') || desc.includes('virtual raid on cpu') || roleSets.vrocLicenseSkus.has(sku)) {
    tally.hasVroc = true;
  }
  if (desc.includes('ns204i') || desc.includes('boot optimized') || desc.includes('nvme boot') || roleSets.bootControllerSkus.has(sku)) {
    tally.hasBootController = true;
  }
  if (roleSets.raid1FioSkus.has(sku) || (desc.includes('raid 1') && (desc.includes('drive 1') || desc.includes('fio setting')))) {
    tally.hasRaid1FioSetting = true;
  }
  if (roleSets.customerDefinedRaidSkus.has(sku) || desc.includes('customer defined raid')) {
    tally.hasCustomerDefinedRaidSetting = true;
  }
  if (roleSets.raid5FioSkus.has(sku) || (desc.includes('raid 5') && desc.includes('drive 1'))) {
    tally.hasRaid5FioSetting = true;
  }
  if (roleSets.raid5SpFioSkus.has(sku) || (desc.includes('raid 5 w/sp') && desc.includes('drive 1'))) {
    tally.hasRaid5SpFioSetting = true;
  }
}

function _isHardwareStorageController(desc, sku, _tally, roleSets = getStorageRoleSets()) {
  const isBootController = desc.includes('ns204i') || desc.includes('boot optimized') || desc.includes('nvme boot') || roleSets.bootControllerSkus.has(sku);
  const isVroc = desc.includes('vroc') || desc.includes('virtual raid on cpu') || roleSets.vrocLicenseSkus.has(sku);

  return ((desc.includes('controller') || desc.includes('cntlr') || desc.includes('ctrl') || /\b(mr|sr)\d{3}i/i.test(desc) || desc.includes('smart array')) &&
    !isBootController &&
    !isVroc &&
    !desc.includes('cable') &&
    !desc.includes('cbl') &&
    !desc.includes('enablement') &&
    !desc.includes('battery') &&
    !desc.includes('capacitor') &&
    !desc.includes('cage') &&
    !desc.includes('backplane') &&
    !desc.includes('node controller') &&
    !desc.includes('controller node') &&
    !desc.includes('node pair') &&
    !desc.includes('alletra') &&
    !desc.includes('network controller') &&
    !desc.includes('ethernet controller'));
}

function _resolveControllerLaneAndPorts(desc) {
  if (desc.includes('932i') || desc.includes('32-port') || desc.includes('32 port') || desc.includes('x32 lanes')) {
    return { lanes: 32, x8Ports: 4, is16Plus: true };
  }
  if (desc.includes('416i') || desc.includes('216i') || desc.includes('16-port') || desc.includes('16 port') || desc.includes('x16 lanes')) {
    return { lanes: 16, x8Ports: 2, is16Plus: true };
  }
  return { lanes: 8, x8Ports: 1, is16Plus: false };
}

function _tallyHardwareStorageController(tally, desc, sku, roleSets = getStorageRoleSets(), qty = 1) {
  if (!_isHardwareStorageController(desc, sku, tally, roleSets)) return;

  tally.hasStorageController = true;
  const isCacheless = desc.includes('without cache') || /\b(?:mr216i|e208i|h240)\b/i.test(desc);
  if (isCacheless) tally.hasCachelessController = true;
  else tally.hasCachedStorageController = true;
  const spec = _resolveControllerLaneAndPorts(desc);
  if (spec.is16Plus) tally.has16PortController = true;
  tally.controllerPortCapacity = (tally.controllerPortCapacity || 0) + (spec.lanes * qty);
  tally.controllerX8PortCount = (tally.controllerX8PortCount || 0) + (spec.x8Ports * qty);
  if (desc.includes('-o') || desc.includes('ocp') || /\b(mr|sr)\d{3}i-o\b/i.test(desc)) {
    tally.hasOcpController = true;
  }
  if (desc.includes('-p') || /\b(mr|sr)\d{3}i-p\b/i.test(desc)) {
    tally.hasPcieController = true;
  }
  if (/\bmr216i-o\b/i.test(desc)) {
    tally.hasMr216iO = true;
  }
}

function tallyRaidControllers(tally, desc, sku, roleSets = getStorageRoleSets(), qty = 1) {
  _tallyRaidFioSettings(tally, desc, sku, roleSets);
  _tallyHardwareStorageController(tally, desc, sku, roleSets, qty);
}

function _isSidebandEnablementCable(desc, sku, mandatorySkus = {}, roleSets = getStorageRoleSets(mandatorySkus)) {
  const isBattery = roleSets.smartStorageBatterySkus.has(sku) || desc.includes('battery') || desc.includes('capacitor');
  if (isBattery) return false;
  return roleSets.sidebandEnablementSkus.has(sku) ||
    desc.includes('storage controller enablement cable') || desc.includes('controller enablement cable') ||
    desc.includes('controller enablement kit');
}

function _classifyBackplaneSignalCable(desc, sku, mandatorySkus = {}, roleSets = getStorageRoleSets(mandatorySkus)) {
  if (desc.includes('power cable') || desc.includes('cpu1 to rear ocp') || desc.includes('cpu2 to')) return null;
  if (roleSets.backplaneOcpSignalSkus.has(sku)) return 'OCP';
  if (roleSets.backplanePcieSignalSkus.has(sku)) return 'PCIE';
  const hasSignalDesc = (desc.includes('controller cable') || desc.includes('ctrl cable') || desc.includes('splitter cable') ||
    desc.includes('tri-mode pcie fio cable kit') || desc.includes('nvme to tri-mode')) && !desc.includes('enablement cable');
  if (!hasSignalDesc) return null;
  if ((desc.includes('ocp') || desc.includes('slota') || desc.includes('slot a')) && !desc.includes('pcie')) return 'OCP';
  if (desc.includes('pcie') || desc.includes('splitter cable') || desc.includes('slot1') || desc.includes('box')) return 'PCIE';
  return 'GENERIC';
}

function _itemQty(it) {
  return Number(it?.quantity ?? it?.qty ?? 1) || 1;
}

function _isSplitterCable(desc, sku, mandatorySkus = {}) {
  if (desc.includes('splitter cable') || desc.includes('tm y-cbl') || desc.includes('tri-mode splitter') || desc.includes('y-cable')) {
    return true;
  }
  return Boolean(mandatorySkus?.TRI_MODE_SPLITTER_CABLE?.sku && sku === cleanBaseSKU(mandatorySkus.TRI_MODE_SPLITTER_CABLE.sku));
}

function _tallyStorageCabling(tally, it, desc, sku, mandatorySkus = {}, roleSets = getStorageRoleSets(mandatorySkus)) {
  if (_isSplitterCable(desc, sku, mandatorySkus)) {
    tally.hasYCable = true;
    tally.conflictingCableItems.push(it);
  }
  if (_isSidebandEnablementCable(desc, sku, mandatorySkus, roleSets)) {
    tally.hasSidebandEnablementCable = true;
    tally.hasOcpCable = true;
    tally.sidebandEnablementQty += _itemQty(it);
  }
  const signalKind = _classifyBackplaneSignalCable(desc, sku, mandatorySkus, roleSets);
  if (signalKind) {
    tally.hasBackplaneSignalCable = true;
    tally.hasOcpCable = true;
    if (signalKind === 'OCP') tally.hasBackplaneOcpSignalCable = true;
    if (signalKind === 'PCIE') tally.hasBackplanePcieSignalCable = true;
  }
  if (desc.includes('sas expander') || desc.includes('expander card') || (mandatorySkus?.SAS_EXPANDER?.sku && sku === cleanBaseSKU(mandatorySkus.SAS_EXPANDER.sku))) {
    tally.hasSasExpander = true;
  }
  if (desc.includes('tri-mode switch') || desc.includes('switch card') || (mandatorySkus?.TRI_MODE_SWITCH?.sku && sku === cleanBaseSKU(mandatorySkus.TRI_MODE_SWITCH.sku))) {
    tally.hasTriModeSwitch = true;
  }
}

function _tallyBatteryAndNoDrive(tally, desc, sku, qty, role, batterySku, noDriveSku, mandatorySkus = {}, roleSets = getStorageRoleSets(mandatorySkus)) {
  if (role === 'Storage Battery' || (batterySku && sku === batterySku) || roleSets.smartStorageBatterySkus.has(sku) || (desc.includes('smart storage') && desc.includes('battery')) || desc.includes('lithium-ion battery') || desc.includes('hybrid capacitor') || desc.includes('bbu') ||
      (mandatorySkus?.SMART_STORAGE_BATTERY?.sku && sku === cleanBaseSKU(mandatorySkus.SMART_STORAGE_BATTERY.sku))) {
    tally.hasSmartBattery = true;
    tally.smartBatteryQty = (tally.smartBatteryQty || 0) + qty;
  }
  if ((noDriveSku && sku === noDriveSku) || desc.includes('no drive') || desc.includes('diskless') ||
      (mandatorySkus?.NO_DRIVE_FIO_KIT?.sku && sku === cleanBaseSKU(mandatorySkus.NO_DRIVE_FIO_KIT.sku))) {
    tally.hasNoDriveKit = true;
  }
}

function tallyStorageCablingAndBatteries(tally, it, desc, sku, role, batterySku, noDriveSku, mandatorySkus = {}, roleSets = getStorageRoleSets(mandatorySkus)) {
  const qty = it?.quantity || it?.qty || 1;
  _tallyStorageCabling(tally, it, desc, sku, mandatorySkus, roleSets);
  _tallyBatteryAndNoDrive(tally, desc, sku, qty, role, batterySku, noDriveSku, mandatorySkus, roleSets);
}

function tallyAlletraStorage(tally, desc, sku, qty) {
  if (desc.includes('alletra')) tally.isAlletraArray = true;
  if (desc.includes('controller node') || desc.includes('node controller')) tally.controllerNodeCount += qty;
  if (desc.includes('host bus adapter') || desc.includes('hba') || desc.includes('pcie fc') || desc.includes('iscsi adapter')) tally.hbaCount += qty;
  if (desc.includes('expansion shelf') || desc.includes('j2000') || (desc.includes('d3940') && !desc.includes('synergy'))) tally.expansionShelfCount += qty;
  if (desc.includes('sas mini-hd to mini-hd') || desc.includes('sas daisy') || (desc.includes('daisy chain') && desc.includes('sas'))) tally.sasDaisyChainCableCount += qty;
  if (desc.includes('ssd')) tally.ssdCount += qty;
  if (desc.includes('raid 6') || desc.includes('raid-6')) tally.hasRaid6 = true;
  if (desc.includes('raid 10') || desc.includes('raid-10')) tally.hasRaid10 = true;
}

function tallySynergyStorage(tally, desc) {
  if (desc.includes('d3940') || desc.includes('synergy d3940')) tally.hasD3940 = true;
  if (desc.includes('sy480') || desc.includes('sy660') || (desc.includes('synergy') && desc.includes('compute module'))) tally.hasSynergyCompute = true;
  if (desc.includes('synergy') && desc.includes('sas') && desc.includes('mezzanine')) tally.hasSasMezzanine = true;
  if (desc.includes('synergy') && desc.includes('sas') && desc.includes('connection module')) tally.hasSasConnectionModule = true;
}

function _tallyTapeDrives(tally, desc, qty) {
  const isDrive = desc.includes('tape drive') || desc.includes('ultrium 30750') || desc.includes('lto-8') || desc.includes('lto-9');
  if (!isDrive) return;
  if (desc.includes('sas') && !desc.includes('mini sas') && !desc.includes('cable') && !desc.includes('cartridge')) {
    tally.ltoSasDriveCount += qty;
  }
  if ((desc.includes('fc') || desc.includes('fibre channel')) && !desc.includes('transceiver') && !desc.includes('cartridge')) {
    tally.ltoFcDriveCount += qty;
  }
}

function tallyStoreEverTapeStorage(tally, desc, sku, qty) {
  _tallyTapeDrives(tally, desc, qty);
  if (desc.includes('mini sas high density') || desc.includes('mini-sas hd') || desc.includes('mini sas hd')) tally.miniSasHdCableCount += qty;
  if ((desc.includes('short wave') || desc.includes('fibre channel')) && desc.includes('transceiver')) tally.fcTransceiverCount += qty;
  if (desc.includes('msl3040') || desc.includes('tape library')) {
    if (desc.includes('base module')) tally.msl3040BaseModuleCount += qty;
    if (desc.includes('expansion module')) tally.msl3040ExpansionModuleCount += qty;
  }
  if ((desc.includes('lto-') || desc.includes('ultrium')) && (desc.includes('data cartridge') || desc.includes('rw data'))) tally.dataCartridgeCount += qty;
}

function tallyControllersAndCables(tally, it, desc, sku, role, batterySku, noDriveSku, mandatorySkus = {}, roleSets = getStorageRoleSets(mandatorySkus)) {
  const qty = it?.quantity || 1;
  tallyRaidControllers(tally, desc, sku, roleSets, qty);
  tallyStorageCablingAndBatteries(tally, it, desc, sku, role, batterySku, noDriveSku, mandatorySkus, roleSets);
}

function tallyModularAndTapeStorage(tally, desc, sku, qty) {
  tallyAlletraStorage(tally, desc, sku, qty);
  tallySynergyStorage(tally, desc);
  tallyStoreEverTapeStorage(tally, desc, sku, qty);
}

function _createEmptyStorageTally() {
  return {
    driveCount: 0, hasStorageController: false, hasCachedStorageController: false, hasCachelessController: false,
    sidebandEnablementQty: 0, smartBatteryQty: 0, dimmBlankKitQty: 0, has16PortController: false,
    hasOcpController: false, hasPcieController: false, hasSmartBattery: false, hasNoDriveKit: false,
    hasDriveCage: false, hasPremiumCage: false, hasYCable: false, hasOcpCable: false,
    hasSidebandEnablementCable: false, hasBackplaneSignalCable: false, hasBackplaneOcpSignalCable: false, hasBackplanePcieSignalCable: false,
    hasStackingOrBackplaneKit: false, hasSasExpander: false, hasTriModeSwitch: false, isAlletraArray: false,
    controllerNodeCount: 0, hbaCount: 0, expansionShelfCount: 0, sasDaisyChainCableCount: 0,
    ssdCount: 0, hasRaid6: false, hasRaid10: false, conflictingCableItems: [],
    hasD3940: false, hasSynergyCompute: false, hasSasMezzanine: false, hasSasConnectionModule: false,
    ltoSasDriveCount: 0, ltoFcDriveCount: 0, miniSasHdCableCount: 0, fcTransceiverCount: 0,
    msl3040BaseModuleCount: 0, msl3040ExpansionModuleCount: 0, dataCartridgeCount: 0, lffDriveCount: 0,
    sffDriveCount: 0, has4SffCage: false, has4EdsffCage: false, hasMr216iO: false,
    isLffChassis: false, hasVroc: false, hasBootController: false, hasRaid1FioSetting: false,
    hasCustomerDefinedRaidSetting: false, hasRaid5FioSetting: false, hasRaid5SpFioSetting: false, hasExplicitFrontCageKit: false,
    hasDirectConnectCage: false, hasControllerRoutedCage: false, x4CageBayCount: 0, x1CageBayCount: 0,
    controllerX8PortCount: 0, hasSasOrSataDrive: false, hasNvmeDrive: false
  };
}

function tallyStorageItems(items, skuCategoryMap, batterySku, noDriveSku, mandatorySkus = {}, catalogData = null) {
  const tally = _createEmptyStorageTally();

  const roleSets = getStorageRoleSets(mandatorySkus);
  const skuIndex = buildCatalogSkuIndex(catalogData);

  for (const it of items) {
    if (isOcaModifierTrackingRow(it.sku, it.description)) continue;
    const desc = resolveEffectiveItemDescription(it, skuIndex).toLowerCase();
    const sku = cleanBaseSKU(it.sku);
    const qty = it.quantity || 1;
    const mappedCategory = skuCategoryMap.get(sku) || '';
    const role = classifyComponentRole(mappedCategory, desc);

    if (sku === 'P07818-B21' || desc.includes('dimm blank') || desc.includes('memory blank')) {
      tally.dimmBlankKitQty += qty;
    }
    tallyCagesAndDrives(tally, desc, sku, qty, role, mandatorySkus, roleSets);
    tallyControllersAndCables(tally, it, desc, sku, role, batterySku, noDriveSku, mandatorySkus, roleSets);
    tallyModularAndTapeStorage(tally, desc, sku, qty);
  }

  return tally;
}

function validateAlletraStorage(t) {
  return {
    hasMissingControllerNode: t.isAlletraArray && t.controllerNodeCount !== 2,
    hasAsymmetricHbas: t.isAlletraArray && t.hbaCount > 0 && t.hbaCount % 2 !== 0,
    missingDaisyChainCables: t.isAlletraArray && t.expansionShelfCount > 0 && t.sasDaisyChainCableCount < (t.expansionShelfCount * 2),
    insufficientRaid6Drives: t.isAlletraArray && t.hasRaid6 && t.ssdCount < 6,
    insufficientRaid10Drives: t.isAlletraArray && t.hasRaid10 && t.ssdCount < 4
  };
}

function validateStoreEverStorage(t) {
  const effectiveExpansionModules = Math.min(t.msl3040ExpansionModuleCount, 6);
  const totalMsl3040Slots = (t.msl3040BaseModuleCount > 0 ? 40 : 0) + (effectiveExpansionModules * 40);

  return {
    needsMiniSasHdCable: t.ltoSasDriveCount > t.miniSasHdCableCount,
    needsFcTransceiver: t.ltoFcDriveCount > t.fcTransceiverCount,
    exceedsMaxMsl3040Slots: t.msl3040ExpansionModuleCount > 6,
    totalMsl3040Slots,
    exceedsSlotCapacity: t.dataCartridgeCount > totalMsl3040Slots
  };
}

function calculateBackplaneCapacity(t, serverCount = 1) {
  const nodes = Math.max(1, serverCount || 1);
  if (t.isAlletraArray) {
    return (24 + (t.expansionShelfCount * 24)) * nodes;
  }
  if (t.hasDriveCage && t.cageCapacity > 0) {
    return t.cageCapacity;
  }
  if (t.has4SffCage || t.has4EdsffCage) {
    return 4 * nodes;
  }
  if (t.isLffChassis) {
    return (t.cageCapacity > 0 ? t.cageCapacity : 12) * nodes;
  }
  if (t.cageCapacity > 0) {
    return t.cageCapacity;
  }
  return 8 * nodes;
}

function _evaluateBackplaneSignalCableGap(t, isServerChassis) {
  if (!isServerChassis || !t.hasStorageController || !t.hasStackingOrBackplaneKit || t.hasDirectConnectCage) {
    return { needsBackplaneSignalCable: false, missingSignalReason: null };
  }
  if (t.hasOcpController && !t.hasBackplaneOcpSignalCable) {
    return {
      needsBackplaneSignalCable: true,
      missingSignalReason: 'OCP storage controller with stacking/backplane kit requires an OCP backplane-to-controller signal cable (e.g. P72600-B21 / P72603-B21); sideband enablement (P48918-B21) and CPU-to-OCP NIC cables (P72203-B21) do not provide the drive signal path.'
    };
  }
  if (t.hasPcieController && !t.hasBackplanePcieSignalCable && !t.hasYCable) {
    return {
      needsBackplaneSignalCable: true,
      missingSignalReason: 'PCIe storage controller with stacking/backplane kit requires a PCIe backplane-to-controller signal cable (e.g. P72604-B21 / P72602-B21).'
    };
  }
  if (!t.hasOcpController && !t.hasPcieController && !t.hasBackplaneSignalCable && !t.hasYCable) {
    return {
      needsBackplaneSignalCable: true,
      missingSignalReason: 'Storage cable kit required for backplane-to-controller signal path.'
    };
  }
  return { needsBackplaneSignalCable: false, missingSignalReason: null };
}

function _computeCageRequirements(t, isServerChassis) {
  const needsStorageControllerForCage = Boolean(
    isServerChassis && t.hasControllerRoutedCage && !t.hasDirectConnectCage && !t.hasNoDriveKit && !t.hasStorageController && !t.hasVroc
  );
  const needsDriveCageForController = Boolean(
    isServerChassis && !t.isLffChassis && t.hasStorageController && !t.hasDriveCage && !t.has4SffCage && !t.has4EdsffCage
  );
  const hasControllerNoDriveConflict = Boolean(isServerChassis && t.hasStorageController && t.hasNoDriveKit);
  return { needsStorageControllerForCage, needsDriveCageForController, hasControllerNoDriveConflict };
}

function _computeCablingRequirements(t, isServerChassis, perNodeDrives, controllerDirectCapacity) {
  const hasControllerCable = Boolean(t.hasOcpCable || (t.hasYCable && !t.hasIncompatibleYCable));
  const signalGap = _evaluateBackplaneSignalCableGap(t, isServerChassis);
  const needsCableKit = Boolean((isServerChassis && t.hasStorageController && !hasControllerCable) || signalGap.needsBackplaneSignalCable);
  const hasCapacitorCable = Boolean(t.hasSidebandEnablementCable || (!t.hasStackingOrBackplaneKit && t.hasOcpCable));
  const needsCapacitorCable = Boolean(isServerChassis && t.hasSmartBattery && !hasCapacitorCable);
  const needsSasExpander = Boolean(t.hasStorageController && perNodeDrives > controllerDirectCapacity && !t.hasSasExpander && !t.hasTriModeSwitch);
  const hasIncompatibleYCable = Boolean(t.hasYCable && (!t.hasPcieController || !t.hasPremiumCage));
  return { ...signalGap, needsCableKit, needsCapacitorCable, needsSasExpander, hasIncompatibleYCable };
}

function _evaluateCageControllerLaneFit(t, isServerChassis, nodes) {
  const minCageLanesRequired = ((t.x4CageBayCount || 0) * 2) + (t.x1CageBayCount || 0);
  const minControllerX8PortsRequired = ((t.x4CageBayCount || 0) / 4) + ((t.x1CageBayCount || 0) / 8);
  const hasCageLaneOverflow = Boolean(
    isServerChassis && t.hasStorageController && !t.hasDirectConnectCage &&
    !t.hasSasExpander && !t.hasTriModeSwitch && (t.x4CageBayCount || 0) > 0 &&
    (t.controllerPortCapacity || 0) > 0 && minCageLanesRequired > t.controllerPortCapacity
  );
  if (!hasCageLaneOverflow) {
    return { hasCageLaneOverflow: false, minCageLanesRequired, minControllerX8PortsRequired, cageLaneOverflowReason: null };
  }
  const x4BaysPerNode = (t.x4CageBayCount || 0) / nodes;
  const minLanesPerNode = minCageLanesRequired / nodes;
  const ctrlLanesPerNode = (t.controllerPortCapacity || 0) / nodes;
  const minPortsPerNode = minControllerX8PortsRequired / nodes;
  const ctrlPortsPerNode = (t.controllerX8PortCount || 0) / nodes;
  return {
    hasCageLaneOverflow: true,
    minCageLanesRequired,
    minControllerX8PortsRequired,
    cageLaneOverflowReason: `CLIC Rule 81393466 Port/Lane Overflow: 4-plug x4 cages (${x4BaysPerNode} bays/node) require 2-to-4 Y-cables (min x2 = ${minPortsPerNode} controller x8 ports / ${minLanesPerNode} lanes/node; no 1-to-4 x1 cable exists), exceeding ${ctrlPortsPerNode} controller x8 ports (${ctrlLanesPerNode} lanes)/node. Fixes: (1) swap x4 cages to 1-plug x1 cages (P75740-B21 + P76453-B21 = ${x4BaysPerNode / 8} x8 ports) to keep 24 bays & controllers, (2) reduce x4 cages to fit (2x P75741-B21 + 2x P76456-B21), or (3) pivot to 24SFF x2 Direct Attach (P77961-B21, no HW RAID, only if riser x16 MCIO triggers are free).`
  };
}

function validateStorageCablingAndBackplane(t, serverCount = 1) {
  const nodes = Math.max(1, serverCount || 1);
  const perNodeDrives = t.driveCount / nodes;
  const controllerDirectCapacity = t.hasStorageController
    ? (t.controllerPortCapacity > 0 ? t.controllerPortCapacity : (t.has16PortController ? 16 : 8))
    : 0;
  const isServerChassis = !t.isAlletraArray && !t.ltoSasDriveCount && !t.ltoFcDriveCount && !t.msl3040BaseModuleCount;
  const backplaneCapacity = calculateBackplaneCapacity(t, nodes);
  const perNodeBackplaneCapacity = backplaneCapacity / nodes;
  const cageReqs = _computeCageRequirements(t, isServerChassis);
  const cableReqs = _computeCablingRequirements(t, isServerChassis, perNodeDrives, controllerDirectCapacity);
  const laneFit = _evaluateCageControllerLaneFit(t, isServerChassis, nodes);

  return {
    controllerDirectCapacity,
    ...cageReqs,
    ...cableReqs,
    ...laneFit,
    isBackplaneCapacityExceeded: Boolean(isServerChassis && perNodeDrives > perNodeBackplaneCapacity),
    backplaneCapacity,
    isServerChassis
  };
}

function checkChassisDriveCompatibility(t, perNodeDrives = 0) {
  const hasRaid1MultiDriveConflict = Boolean(t.hasRaid1FioSetting && perNodeDrives > 2);
  const needsRaid1FioPruning = Boolean(hasRaid1MultiDriveConflict && t.hasBootController);
  const needsCustomerDefinedRaidTranspilation = Boolean(hasRaid1MultiDriveConflict && !t.hasBootController && !t.hasCustomerDefinedRaidSetting);

  return {
    hasD3940ConnectivityError: (t.hasD3940 && t.hasSynergyCompute) && (!t.hasSasMezzanine || !t.hasSasConnectionModule),
    hasLffDrivesInSffChassis: !t.isLffChassis && !t.isAlletraArray && !t.ltoSasDriveCount && !t.ltoFcDriveCount && t.lffDriveCount > 0,
    hasDriveCageMixingConflict: t.has4SffCage && t.has4EdsffCage,
    hasMr216iORaid56Risk: t.hasMr216iO && (t.hasRaid6 || (t.driveCount > 2 && !t.hasSmartBattery)),
    hasRaid1MultiDriveConflict,
    needsRaid1FioPruning,
    needsCustomerDefinedRaidTranspilation
  };
}

function _buildModularStorageSummary(t, alletra, storeEver, compat) {
  return {
    conflictingCableItems: t.conflictingCableItems, isAlletraArray: t.isAlletraArray, controllerNodeCount: t.controllerNodeCount,
    hbaCount: t.hbaCount, expansionShelfCount: t.expansionShelfCount, sasDaisyChainCableCount: t.sasDaisyChainCableCount,
    ssdCount: t.ssdCount, hasRaid6: t.hasRaid6, hasRaid10: t.hasRaid10,
    hasMissingControllerNode: alletra.hasMissingControllerNode, hasAsymmetricHbas: alletra.hasAsymmetricHbas, missingDaisyChainCables: alletra.missingDaisyChainCables,
    insufficientRaid6Drives: alletra.insufficientRaid6Drives, insufficientRaid10Drives: alletra.insufficientRaid10Drives, hasD3940ConnectivityError: compat.hasD3940ConnectivityError,
    ltoSasDriveCount: t.ltoSasDriveCount, ltoFcDriveCount: t.ltoFcDriveCount, needsMiniSasHdCable: storeEver.needsMiniSasHdCable,
    needsFcTransceiver: storeEver.needsFcTransceiver, totalMsl3040Slots: storeEver.totalMsl3040Slots, exceedsMaxMsl3040Slots: storeEver.exceedsMaxMsl3040Slots,
    exceedsSlotCapacity: storeEver.exceedsSlotCapacity, lffDriveCount: t.lffDriveCount, sffDriveCount: t.sffDriveCount,
    hasLffDrivesInSffChassis: compat.hasLffDrivesInSffChassis, hasDriveCageMixingConflict: compat.hasDriveCageMixingConflict, hasMr216iORaid56Risk: compat.hasMr216iORaid56Risk,
    hasVroc: t.hasVroc, hasBootController: t.hasBootController, hasRaid1FioSetting: t.hasRaid1FioSetting,
    hasCustomerDefinedRaidSetting: t.hasCustomerDefinedRaidSetting, hasRaid5FioSetting: t.hasRaid5FioSetting, hasRaid5SpFioSetting: t.hasRaid5SpFioSetting,
    hasExplicitFrontCageKit: t.hasExplicitFrontCageKit, hasDirectConnectCage: t.hasDirectConnectCage, hasControllerRoutedCage: t.hasControllerRoutedCage,
    hasRaid1MultiDriveConflict: compat.hasRaid1MultiDriveConflict, needsRaid1FioPruning: compat.needsRaid1FioPruning, needsCustomerDefinedRaidTranspilation: compat.needsCustomerDefinedRaidTranspilation
  };
}

function _buildStorageEvalResult(t, alletra, storeEver, cabling, compat) {
  return {
    driveCount: t.driveCount, hasStorageController: t.hasStorageController, hasCachedStorageController: t.hasCachedStorageController,
    hasCachelessController: t.hasCachelessController, sidebandEnablementQty: t.sidebandEnablementQty || 0,
    smartBatteryQty: t.smartBatteryQty || 0, dimmBlankKitQty: t.dimmBlankKitQty || 0,
    hasOcpController: t.hasOcpController, hasPcieController: t.hasPcieController, hasSmartBattery: t.hasSmartBattery,
    hasNoDriveKit: t.hasNoDriveKit, hasDriveCage: t.hasDriveCage, hasPremiumCage: t.hasPremiumCage, isLffChassis: t.isLffChassis,
    hasYCable: t.hasYCable, hasIncompatibleYCable: cabling.hasIncompatibleYCable, hasOcpCable: t.hasOcpCable,
    hasSasExpander: t.hasSasExpander, hasTriModeSwitch: t.hasTriModeSwitch, needsSasExpander: cabling.needsSasExpander,
    needsDriveCageForController: cabling.needsDriveCageForController, hasControllerNoDriveConflict: cabling.hasControllerNoDriveConflict,
    needsSmartStorageBattery: Boolean(cabling.isServerChassis && (t.hasCachedStorageController || t.hasSidebandEnablementCable) && !t.hasSmartBattery),
    needsCapacitorCable: cabling.needsCapacitorCable, needsCableKit: cabling.needsCableKit, needsBackplaneSignalCable: cabling.needsBackplaneSignalCable,
    missingSignalReason: cabling.missingSignalReason, hasSidebandEnablementCable: t.hasSidebandEnablementCable, hasBackplaneSignalCable: t.hasBackplaneSignalCable,
    hasBackplaneOcpSignalCable: t.hasBackplaneOcpSignalCable, hasBackplanePcieSignalCable: t.hasBackplanePcieSignalCable, hasStackingOrBackplaneKit: t.hasStackingOrBackplaneKit,
    hasCageLaneOverflow: cabling.hasCageLaneOverflow, x4CageBayCount: t.x4CageBayCount, x1CageBayCount: t.x1CageBayCount,
    controllerX8PortCount: t.controllerX8PortCount || 0, minControllerX8PortsRequired: cabling.minControllerX8PortsRequired,
    minCageLanesRequired: cabling.minCageLanesRequired, cageLaneOverflowReason: cabling.cageLaneOverflowReason,
    isBackplaneCapacityExceeded: cabling.isBackplaneCapacityExceeded, backplaneCapacity: cabling.backplaneCapacity,
    controllerDirectCapacity: cabling.controllerDirectCapacity, needsStorageControllerForCage: cabling.needsStorageControllerForCage,
    ..._buildModularStorageSummary(t, alletra, storeEver, compat)
  };
}

function evalStorageTriMode(items, catalogData = null, mandatorySkus = {}, serverCount = 1) {
  const { resolveComponentByRole } = require('../taxonomy/sku_resolver.js');
  const resolvedBattery = resolveComponentByRole(catalogData, { role: 'Storage Battery', preferredSku: mandatorySkus.SMART_STORAGE_BATTERY?.sku });
  const resolvedNoDrive = resolveComponentByRole(catalogData, { role: 'Drive Cage / Drive', keywords: ['no drive', 'diskless'], preferredSku: mandatorySkus.NO_DRIVE_FIO_KIT?.sku });
  const batterySku = (resolvedBattery.isResolved && resolvedBattery.sku) ? cleanBaseSKU(resolvedBattery.sku) : cleanBaseSKU(mandatorySkus.SMART_STORAGE_BATTERY?.sku || '');
  const noDriveSku = (resolvedNoDrive.isResolved && resolvedNoDrive.sku) ? cleanBaseSKU(resolvedNoDrive.sku) : cleanBaseSKU(mandatorySkus.NO_DRIVE_FIO_KIT?.sku || '');
  const skuCategoryMap = buildSkuCategoryMap(catalogData);

  const t = tallyStorageItems(items, skuCategoryMap, batterySku, noDriveSku, mandatorySkus, catalogData);
  const nodes = Math.max(1, serverCount || 1);
  const perNodeDrives = t.driveCount / nodes;

  // Alletra, StoreEver, cabling, and compatibility sub-aspect validations
  const alletra = validateAlletraStorage(t);
  const storeEver = validateStoreEverStorage(t);
  const cabling = validateStorageCablingAndBackplane(t, serverCount);
  const compat = checkChassisDriveCompatibility(t, perNodeDrives);

  return _buildStorageEvalResult(t, alletra, storeEver, cabling, compat);
}

module.exports = {
  evalStorageTriMode
};
