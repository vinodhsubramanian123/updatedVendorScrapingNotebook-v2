'use strict';
/**
 * scripts/lib/boq/evaluators/compute_storage_rules.js — Networking, PCIe, Thermal & Storage Domain Rule Validators
 */

const { DEFAULT_MANDATORY_SKUS, getStorageRoleSets } = require('../../catalog/catalog_rules.js');

function isServerPlatform(chassisInfo, topology) {
  const family = String(chassisInfo?.family || '').toLowerCase();
  const formFactor = String(chassisInfo?.formFactor || '').toLowerCase();
  const domain = String(topology?.domain || '').toLowerCase();
  if (domain && domain !== 'server' && domain !== 'ai_cluster' && domain !== 'unknown') return false;
  if (family === 'storeever' || family === 'san' || family === 'alletra') return false;
  if (formFactor.includes('switch') || formFactor.includes('array')) return false;
  return true;
}

function resolveGenerationProfile(chassisInfo, items = []) {
  const genStr = String(chassisInfo?.gen || '').toLowerCase();
  const modelStr = String(chassisInfo?.model || '').toLowerCase();
  const idStr = String(chassisInfo?.id || '').toLowerCase();
  const itemsText = items.map(it => String(it.description || '')).join(' ').toLowerCase();
  const hasGen = tag => genStr.includes(`gen${tag}`) || genStr.includes(tag) || modelStr.includes(`gen${tag}`) || idStr.includes(`gen${tag}`) || itemsText.includes(`gen${tag}`);
  return { isGen12: hasGen('12'), isGen11: hasGen('11'), isGen10: hasGen('10') };
}

function _pushTransceiverGapDep(missingDependencies, warnings, key, rule, res, qty, reason, fallbackDesc, fallbackTag) {
  warnings.push(reason);
  missingDependencies.push({
    key, rule,
    sku: (res.isResolved && res.sku) ? res.sku : null,
    isResolved: Boolean(res.isResolved && res.sku),
    requirementTag: res.requirementTag || fallbackTag,
    description: res.description || fallbackDesc,
    price: res.hasPrice ? res.price : null,
    quantity: Math.max(0, qty), reason, reasoning: reason
  });
}

function _validateSanTransceiversAndFabrics(network, catalogData, warnings, errors, mathDeductions, missingDependencies) {
  const { resolveComponentByRole } = require('../../taxonomy/sku_resolver.js');
  if (network.isMissing32GbTransceivers) {
    const res32 = resolveComponentByRole(catalogData, { role: 'Transceiver', specs: { speedGb: 32, protocol: 'fibre channel' }, preferredSku: 'AJ718A' });
    const reason = `SAN Networking Math: 32Gb Fibre Channel HBAs (${network.fcHbaPortCount32Gb} ports) require 32Gb SFP28/SFP+ optical transceivers. Found ${network.transceiverCount32Gb}.`;
    _pushTransceiverGapDep(missingDependencies, warnings, 'FC_32GB_TRANSCEIVER', 'Fibre Channel Optical Transceiver Requirement', res32, network.fcHbaPortCount32Gb - network.transceiverCount32Gb, reason, '32Gb Short Wave SFP+ Transceiver Enablement Requirement', 'REQUIREMENT_TRANSCEIVER_32GB');
  }
  if (network.isMissing64GbTransceivers) {
    const res64 = resolveComponentByRole(catalogData, { role: 'Transceiver', specs: { speedGb: 64, protocol: 'fibre channel' }, preferredSku: 'R7W32A' });
    const reason = `SAN Networking Math: 64Gb Fibre Channel HBAs (${network.fcHbaPortCount64Gb} ports) require 64Gb optical transceivers. Found ${network.transceiverCount64Gb}.`;
    _pushTransceiverGapDep(missingDependencies, warnings, 'FC_64GB_TRANSCEIVER', '64Gb Fibre Channel Optical Transceiver Requirement', res64, network.fcHbaPortCount64Gb - network.transceiverCount64Gb, reason, '64Gb Short Wave SFP56 Transceiver Enablement Requirement', 'REQUIREMENT_TRANSCEIVER_64GB');
  }
  if (network.isMissingOpticalPatchCables) {
    warnings.push(`SAN Cabling Advisory: Active optical transceivers (${network.activeOpticalTransceiverCount}) require corresponding OM4 LC-LC fiber optic patch cables. Found ${network.opticalPatchCableCount}.`);
  }
  if (network.hasSanSinglePointOfFailure) {
    warnings.push('SAN High-Availability Advisory: Single SAN switch configured with Fibre Channel HBAs. Dual redundant SAN fabrics recommended to eliminate Single Point of Failure (SPOF).');
  }
  if (network.hasSynergyFabricMismatch) {
    network.synergyFabricErrors.forEach(err => { errors.push(err); mathDeductions.push(err); });
  }
}

function validateNetworkingRules(ctx) {
  const { network, serverCount, mandatorySkus, errors, mathDeductions, warnings, missingDependencies } = ctx;
  const ocpSlotsClusterMax = network.maxOcpSlots * serverCount;
  if (network.ocpAdapterCount > ocpSlotsClusterMax) {
    const reason = `Networking Math Failed (INV-39): ${network.ocpAdapterCount} OCP adapters exceeds maximum ${ocpSlotsClusterMax} OCP slot(s) across ${serverCount} server(s). Pivot OCP Storage Controller to PCIe form factor (e.g. MR416i-p).`;
    errors.push(reason);
    mathDeductions.push(reason);
    missingDependencies.push({
      key: 'OCP_SLOT_EXCEEDED', rule: 'OCP Physical Slot Limit Rule (INV-39)', sku: null, isResolved: false,
      requirementTag: 'REQUIREMENT_PCIE_STORAGE_PIVOT', description: 'Pivot OCP controller to PCIe form factor (e.g. MR416i-p)',
      quantity: network.ocpAdapterCount - ocpSlotsClusterMax, reasoning: reason
    });
  }
  if (network.hasConflictingOcpCables) {
    const cpu1OcpSku = mandatorySkus?.CPU1_OCP_CABLE?.sku || 'CPU1_OCP';
    const cpu2OcpSku = mandatorySkus?.CPU2_OCP_CABLE?.sku || 'CPU2_OCP';
    const reason = `CLIC Rule 81355854 Failed: CPU1/OCP2 Enablement Kit (${cpu1OcpSku}) and CPU2/OCP2 Enablement Kit (${cpu2OcpSku}) cannot be selected together. Unselect ${cpu1OcpSku} on dual-CPU servers.`;
    errors.push(reason);
    mathDeductions.push(reason);
  }
  if (network.needsOcpEnablementCable) {
    const enableSku = mandatorySkus?.CPU1_OCP_CABLE?.sku || mandatorySkus?.CPU2_OCP_CABLE?.sku || 'P72203-B21';
    missingDependencies.push({
      key: 'CPU1_OCP_CABLE', rule: 'Dual-OCP Slot Enablement Rule', sku: enableSku,
      description: mandatorySkus?.CPU1_OCP_CABLE?.name || mandatorySkus?.CPU2_OCP_CABLE?.name || 'CPU-to-OCP Enablement Cable Kit',
      quantity: serverCount, reasoning: `Dual OCP adapters require ${enableSku} to enable the second rear OCP slot.`
    });
  }
  _validateSanTransceiversAndFabrics(network, ctx.catalogData, warnings, errors, mathDeductions, missingDependencies);
}

function _checkPcieRiserCableKits(ctx) {
  const { pcie, serverCount, warnings, missingDependencies, mandatorySkus } = ctx;
  if (pcie.needsPrimaryCableKit) {
    const primaryCableSku = mandatorySkus?.PRIMARY_CABLE_KIT?.sku || 'P56073-B21';
    const reason = `CLIC Rule 81356091: Enabling Slot 1 on Primary 3x16 Riser requires Primary Cable Kit (${primaryCableSku}).`;
    warnings.push(reason);
    missingDependencies.push({
      key: 'PRIMARY_RISER_CABLE_KIT', rule: 'CLIC Rule 81356091: Primary 3x16 Riser Cable Enablement',
      sku: primaryCableSku, description: mandatorySkus?.PRIMARY_CABLE_KIT?.name || 'HPE ProLiant DL380 Primary Cable Kit',
      quantity: serverCount, reasoning: reason
    });
  }
  if (pcie.needsSecondaryCableKit) {
    const secCableSku = mandatorySkus?.SECONDARY_CABLE_KIT?.sku || 'P56074-B21';
    const reason = `CLIC Rule 81170920 / 81356092: Enabling Slot 4 on Secondary 3x16 Riser requires Secondary Cable Kit (${secCableSku}).`;
    warnings.push(reason);
    missingDependencies.push({
      key: 'SECONDARY_RISER_CABLE_KIT', rule: 'CLIC Rule 81170920: Secondary 3x16 Riser Cable Enablement',
      sku: secCableSku, description: mandatorySkus?.SECONDARY_CABLE_KIT?.name || 'HPE ProLiant DL380 Secondary Cable Kit',
      quantity: serverCount, reasoning: reason
    });
  }
}

function _checkMissingPcieRiserKits(ctx) {
  const { pcie, serverCount, errors, missingDependencies, mandatorySkus } = ctx;
  if (pcie.needsSecondaryRiser) {
    const secRiserSku = mandatorySkus?.SECONDARY_RISER?.sku || 'P48802-B21';
    missingDependencies.push({
      key: 'SECONDARY_RISER_KIT',
      rule: 'PCIe Secondary Riser Slot Expansion Rule',
      sku: secRiserSku,
      description: mandatorySkus?.SECONDARY_RISER?.name || 'HPE ProLiant DL380 2U x8/x16/x8 Secondary Riser Kit',
      quantity: serverCount,
      reasoning: `PCIe demand (${pcie.requiredPcieCards} cards across ${serverCount} server(s)) exceeds primary riser capacity.`
    });
  }
  if (pcie.needsTertiaryRiser) {
    const isGen12 = resolveGenerationProfile(ctx.chassisInfo, ctx.items).isGen12;
    const tertRiserSku = mandatorySkus?.TERTIARY_RISER?.sku || (isGen12 ? 'P76451-B21' : 'P48804-B21');
    const reason = `CLIC Rule 81392345: PCIe demand (${pcie.requiredPcieCards} cards) exceeds Primary + Secondary capacity across ${serverCount} server(s). Requires Tertiary Riser Kit (${tertRiserSku}).`;
    if (!errors.some(e => e.includes('81392345') || e.includes('81016755'))) errors.push(reason);
    missingDependencies.push({
      key: 'TERTIARY_RISER_KIT',
      rule: 'CLIC Rule 81392345: Tertiary PCIe Riser Slot Expansion',
      sku: tertRiserSku,
      description: mandatorySkus?.TERTIARY_RISER?.name || (isGen12 ? 'HPE ProLiant Compute DL380 Gen12 2U 2x16 Tertiary Riser Kit' : 'HPE ProLiant DL380 Gen11 2U 2x16 Tertiary Riser Kit'),
      quantity: serverCount,
      reasoning: reason
    });
  }
}

function validatePCIeRules(ctx) {
  const { pcie, serverCount, compute, errors, mathDeductions } = ctx;
  const pcieSlotsClusterMax = pcie.totalSlotsAvailable * serverCount;
  const activePcieSlotsClusterMax = pcie.activeSlotsAvailable * serverCount;
  if (pcie.requiredPcieCards > pcieSlotsClusterMax) {
    const reason = `PCIe Mechanical Slot Math Failed: ${pcie.requiredPcieCards} required cards exceeds ${pcieSlotsClusterMax} total mechanical slots across ${serverCount} server(s).`;
    errors.push(reason);
    mathDeductions.push(reason);
  } else if (pcie.requiredPcieCards > activePcieSlotsClusterMax) {
    const reason = `PCIe Active Slot Math Failed (CLIC Rule 81016755 / 81354683): ${pcie.requiredPcieCards} cards exceeds ${activePcieSlotsClusterMax} electrically active slots across ${serverCount} server(s). Slot 1 and/or Slot 4 require Riser Cable Kits to be enabled.`;
    errors.push(reason);
    mathDeductions.push(reason);
  }

  _checkPcieRiserCableKits(ctx);
  _checkMissingPcieRiserKits(ctx);

  const cpusPerServer = compute.cpuCount / serverCount;
  if ((pcie.secondaryRiserCount > 0 || pcie.tertiaryRiserCount > 0) && cpusPerServer < 2) {
    const reason = `Compute/PCIe Math Failed: Secondary/Tertiary Risers require 2nd CPU socket. Only ${cpusPerServer} CPU(s) per node found.`;
    errors.push(reason);
    mathDeductions.push(reason);
  }
  if (pcie.hasMcioDirectAttachConflict) {
    const reason = 'Motherboard CPU MCIO Contention (CLIC 81393466 / QuickSpecs): Riser x16 FIO Bundle Kits (P78117-B21/P78120-B21 + P76471-B21) and Direct-Attach NVMe FIO Bundle Triggers (P77961-B21/P77937-B21) compete for the same CPU MCIO connectors and cannot be combined.';
    errors.push(reason);
    mathDeductions.push(reason);
  }
}

function _validateStorageThermalAirflow(ctx, fanQtyPerServer) {
  const { items, compute, storage, serverCount, mandatorySkus, warnings, missingDependencies } = ctx;
  const hasTriModeCage = storage?.hasDriveCage || storage?.needsDriveCageForController || (mandatorySkus?.GENERIC_CAGE?.sku && items?.some(it => ctx.cleanBaseSKU(it.sku) === ctx.cleanBaseSKU(mandatorySkus.GENERIC_CAGE.sku)));
  const needsFansForStorage = hasTriModeCage && storage?.hasStorageController && !compute.hasHighPerfFans;
  if (needsFansForStorage && !missingDependencies.some(d => d.key === 'HIGH_PERF_FAN_KIT')) {
    const reason = `INV-87: Tri-Mode Drive Cage with Storage Controller alters chassis airflow impedance, mandating High-Performance Fan Kit (${mandatorySkus.HIGH_PERF_FAN_KIT.sku}).`;
    warnings.push(reason);
    missingDependencies.push({
      key: 'HIGH_PERF_FAN_KIT', rule: 'INV-87: Storage Thermal Escalation Rule',
      sku: mandatorySkus.HIGH_PERF_FAN_KIT.sku, description: mandatorySkus.HIGH_PERF_FAN_KIT.name,
      quantity: serverCount * fanQtyPerServer, reasoning: reason
    });
  }
}

function _validateCpuAndGpuThermalEnvelope(ctx, fanQtyPerServer) {
  const { compute, pcie, serverCount, mandatorySkus, errors, warnings, mathDeductions, missingDependencies, HIGH_TDP_THRESHOLD_WATTS } = ctx;
  const gpuCount = pcie?.gpuCount || 0;
  if ((compute.maxCpuTdpWatts >= HIGH_TDP_THRESHOLD_WATTS || (gpuCount > 0 && !compute.isDl380aAccelerator)) && !compute.hasHighPerfFans) {
    const reason = gpuCount > 0
      ? `Thermal Math: GPU Accelerator (${gpuCount} GPU(s)) mandates High-Performance Fan Kit (${mandatorySkus.HIGH_PERF_FAN_KIT.sku}) for adequate cooling envelope.`
      : `High TDP Thermal Math Failed: ${compute.maxCpuTdpWatts}W processor exceeds ${HIGH_TDP_THRESHOLD_WATTS}W limit without High-Performance Fan Kit.`;
    if (compute.maxCpuTdpWatts >= HIGH_TDP_THRESHOLD_WATTS) errors.push(reason);
    else warnings.push(reason);
    mathDeductions.push(reason);
    missingDependencies.push({
      key: 'HIGH_PERF_FAN_KIT', rule: 'High TDP Thermal Cooling Rule',
      sku: mandatorySkus.HIGH_PERF_FAN_KIT.sku, description: mandatorySkus.HIGH_PERF_FAN_KIT.name,
      quantity: serverCount * fanQtyPerServer, reasoning: reason
    });
  }
}

function _validateFanQuantityLimits(ctx) {
  const { compute, serverCount, mandatorySkus, errors, mathDeductions } = ctx;
  if (!compute.fanKitExceedsMax) return;
  const maxKits = compute.maxFanKitsAllowed || 1;
  const reason = compute.isModularFan
    ? `CLIC Rule 81354654 / INV-206 Failed: Modular Fan Kit (${mandatorySkus.HIGH_PERF_FAN_KIT.sku}) is packaged as 1 individual fan rotor per kit. Maximum ${maxKits} kits allowed per server (${compute.fanKitCount} kits ordered for ${serverCount} servers). Normalize to ${maxKits} kits per server.`
    : `CLIC Rule 81354654 Failed: High Performance Fan Kit (${mandatorySkus.HIGH_PERF_FAN_KIT.sku}) contains all 6 chassis fans. Maximum 1 kit allowed per server (${compute.fanKitCount} kits ordered for ${serverCount} servers). Normalize to 1 kit per server.`;
  errors.push(reason);
  mathDeductions.push(reason);
}

function _validateHeatsinkCooling(ctx) {
  const { compute, mandatorySkus, warnings, missingDependencies } = ctx;
  if (compute.hasOverprovisionedMaxHeatsink) {
    warnings.push(`INV-208 Heatsink Right-Sizing & Lead-Time Advisory: Max Performance Heat Sink Kit (P74794-B21, $624/kit, max 1 per 2P server, 45-day lead time) is over-provisioned for ${compute.maxCpuTdpWatts}W TDP processors (<= 270W). Substitute with High Performance Heat Sink Kit (P74792-B21, $316/kit, 2 per 2P server = $632/server, 4-day lead time) to slash cooling lead time by 41 days (45 days -> 4 days) at virtually identical cost ($8/server delta).`);
  }
  const isHeatsinkMandated = (compute.isGen11 && compute.maxCpuTdpWatts >= 270) || (compute.maxCpuTdpWatts >= 300);
  if (isHeatsinkMandated && !compute.hasHeatsinks && compute.highPerfHeatsinkSku) {
    const reason = `High TDP Heatsink Math: ${compute.maxCpuTdpWatts}W processor requires Performance Heatsink (${compute.highPerfHeatsinkSku}).`;
    warnings.push(reason);
    missingDependencies.push({
      key: 'HIGH_PERF_HEATSINK', rule: 'High TDP Performance Heatsink Rule',
      sku: compute.highPerfHeatsinkSku, description: mandatorySkus.HIGH_PERF_HEATSINK?.name || 'HPE ProLiant Performance Heat Sink Kit',
      quantity: compute.cpuCount, reasoning: reason
    });
  }
}

function validateThermalRules(ctx) {
  const { items, compute, storage, errors, mathDeductions } = ctx;
  if (compute.hasMixedCpuModels) {
    const reason = `Processor Architecture Conflict: Multi-socket server configurations require identical processor models (same core count, stepping, and frequency). Detected distinct CPU SKUs: ${(compute.uniqueCpuSkus || []).join(', ')}.`;
    errors.push(reason);
    mathDeductions.push(reason);
  }
  if (compute.hasUnevenCpuPerNode) {
    const reason = `Processor Cluster Symmetry Conflict: ${compute.cpuCount} processor(s) cannot be evenly distributed across ${ctx.serverCount || 1} server nodes.`;
    errors.push(reason);
    mathDeductions.push(reason);
  }
  if (compute.exceedsMaxSockets) {
    const reason = `Processor Socket Limit Exceeded: ${compute.cpusPerServer || compute.cpuCount} CPUs per node exceeds platform maxSockets (${compute.maxSockets}).`;
    errors.push(reason);
    mathDeductions.push(reason);
  }
  const isTapeLibrary = ctx.chassisInfo?.family === 'StoreEver' || storage?.msl3040BaseModuleCount > 0 || items?.some(it => (it.description || '').toLowerCase().includes('msl3040') || it.sku === 'Q6Q62C');
  if (isTapeLibrary) return;

  const fanQtyPerServer = compute.isModularFan ? (compute.maxFanKitsAllowed || 6) : 1;
  _validateStorageThermalAirflow(ctx, fanQtyPerServer);
  _validateCpuAndGpuThermalEnvelope(ctx, fanQtyPerServer);
  _validateFanQuantityLimits(ctx);
  _validateHeatsinkCooling(ctx);
}

function _resolveDriveCageAndCableSkus(isDl380a, isGen12, mandatorySkus) {
  return {
    cageSku: mandatorySkus.GENERIC_CAGE?.sku || (isDl380a ? 'P74710-B21' : (isGen12 ? 'P75741-B21' : 'P48813-B21')),
    cageDesc: mandatorySkus.GENERIC_CAGE?.name || (isDl380a ? 'HPE ProLiant Compute DL380a Gen12 4SFF U.3 FIO Drive Cage Kit' : (isGen12 ? 'HPE ProLiant Compute DL3XX Gen12 8SFF x4 U.3 Tri-Mode Drive Cage Kit' : 'HPE ProLiant DL380 Gen11 8SFF Tri-Mode Drive Cage Kit')),
    cableSku: mandatorySkus.CONTROLLER_CABLE_KIT?.sku || (isGen12 ? 'P76456-B21' : 'P48918-B21'),
    cableDesc: mandatorySkus.CONTROLLER_CABLE_KIT?.name || (isGen12 ? 'HPE ProLiant Compute DL380 Gen12 8SFF x2 PCIe Box 2 Controller Cable Kit' : 'HPE ProLiant Storage Controller Enablement Cable Kit'),
    cageLabel: isDl380a ? '4SFF Drive Cage' : '8SFF Drive Cage'
  };
}

function _checkDriveCageAndCables(ctx, isServer, isGen12) {
  const { items, storage, power, serverCount, mandatorySkus, warnings, missingDependencies } = ctx;
  const isTapeLibrary = ctx.chassisInfo?.family === 'StoreEver' || storage?.msl3040BaseModuleCount > 0 || items?.some(it => (it.description || '').toLowerCase().includes('msl3040') || it.sku === 'Q6Q62C');
  const is1UChassis = ctx.chassisInfo?.model?.includes('DL360') || items?.some(it => (it.description || '').toLowerCase().includes('dl360') || ['P52499-B21', 'P52498-B21', 'P52497-B21'].includes(it.sku));
  const hasBackplaneKit = items?.some(it => (it.description || '').toLowerCase().includes('backplane') || it.sku === 'P48895-B21');
  if (!isServer || storage.isLffChassis || isTapeLibrary || is1UChassis || hasBackplaneKit || (!storage.needsDriveCageForController && !storage.hasControllerNoDriveConflict)) return;

  const isDl380a = power?.isDl380aGpuChassis || items.some(it => (it.description || '').toLowerCase().includes('dl380a'));
  const { cageSku, cageDesc, cableSku, cableDesc, cageLabel } = _resolveDriveCageAndCableSkus(isDl380a, isGen12, mandatorySkus);
  const reason = `INV-87: Storage Controller requires physical drive cage and backplane cabling. Internal RAID controller cannot cable into chassis with No Drive Kit. Adding ${cageLabel} (${cageSku}) and Box 2 Cable Kit (${cableSku}).`;
  warnings.push(reason);
  missingDependencies.push(
    { key: 'DRIVE_CAGE_KIT', rule: 'INV-87: Storage Controller Backplane Cabling Rule', sku: cageSku, description: cageDesc, quantity: serverCount, reasoning: reason },
    { key: 'CONTROLLER_DRIVE_CABLE_KIT', rule: 'INV-87: Storage Controller Box 2 Cabling Rule', sku: cableSku, description: cableDesc, quantity: serverCount, reasoning: reason }
  );
}

const VALID_NS204_ENABLEMENT_SKUS = new Set([
  'P52152-B21', 'P54542-B21', 'P48920-B21', 'P54702-B21', 'P75284-B21', 'P74755-B21'
]);

const NS204_ENABLEMENT_DESC_RE = /\b(?:enablement|rear mount|front cage|cable kit|internal cable|rear cable|fio bundle)\b/i;

function _hasNs204BootDevice(items) {
  return items.some(it => {
    const d = String(it.description || '').toLowerCase();
    const s = String(it.sku || '').toLowerCase();
    return d.includes('ns204') || d.includes('boot device') || s.includes('ns204');
  });
}

function _hasNs204EnablementKit(items, mandatorySkus, cleanFn) {
  const mandatorySku = mandatorySkus?.BOOT_DEVICE_ENABLEMENT?.sku ? cleanFn(mandatorySkus.BOOT_DEVICE_ENABLEMENT.sku) : '';
  return items.some(it => {
    const d = String(it.description || '').toLowerCase();
    const clean = cleanFn(it.sku);
    return (d.includes('ns204') && NS204_ENABLEMENT_DESC_RE.test(d)) ||
      VALID_NS204_ENABLEMENT_SKUS.has(clean) ||
      (mandatorySku && clean === mandatorySku);
  });
}

function _checkNs204BootEnablement(ctx, isGen12) {
  const { items, serverCount, mandatorySkus, warnings, missingDependencies, chassisInfo } = ctx;
  const modelUpper = `${chassisInfo?.model || ''} ${chassisInfo?.id || ''}`.toUpperCase();
  if (modelUpper.includes('DL560') || items.some(it => ctx.cleanBaseSKU(it.sku) === 'P55181-B21')) return;
  if (!_hasNs204BootDevice(items) || _hasNs204EnablementKit(items, mandatorySkus, ctx.cleanBaseSKU)) return;

  const is1U = modelUpper.includes('DL360');
  const fallbackSku = isGen12 ? 'P74755-B21' : (is1U ? 'P48920-B21' : 'P52152-B21');
  const enablementSku = mandatorySkus.BOOT_DEVICE_ENABLEMENT?.sku || fallbackSku;
  const reason = `INV-87: NS204i-u Boot Storage Device requires NS204i-u Enablement / Cable Kit (${enablementSku}).`;
  warnings.push(reason);
  missingDependencies.push({
    key: 'NS204_ENABLEMENT_KIT',
    rule: 'INV-87: NS204 Boot Enablement Rule',
    sku: enablementSku,
    description: mandatorySkus.BOOT_DEVICE_ENABLEMENT?.name || 'HPE ProLiant NS204i-u Cable / Enablement Kit',
    quantity: serverCount,
    reasoning: reason
  });
}

function _checkStorageCardinalityLimits(ctx) {
  const { storage, serverCount, errors, mathDeductions } = ctx;
  const nodes = Math.max(1, serverCount || 1);
  if ((storage.sidebandEnablementQty || 0) > nodes) {
    const reason = `CLIC Rule 81354647 Failed: Storage Controller Enablement Cable Kit (P48918-B21) is capped at maximum 1 per server (${storage.sidebandEnablementQty} ordered for ${nodes} server(s)).`;
    errors.push(reason);
    mathDeductions.push(reason);
  }
  if ((storage.smartBatteryQty || 0) > nodes) {
    const reason = `CLIC Rule 81354647 Failed: Smart Storage Battery / Hybrid Capacitor is capped at maximum 1 per server (${storage.smartBatteryQty} ordered for ${nodes} server(s)).`;
    errors.push(reason);
    mathDeductions.push(reason);
  }
  if ((storage.dimmBlankKitQty || 0) > nodes) {
    const reason = `DIMM Blank Kit Cardinality Exceeded: P07818-B21 (DIMM Blank Kit) is capped at maximum 1 kit per server (${storage.dimmBlankKitQty} ordered for ${nodes} server(s)).`;
    errors.push(reason);
    mathDeductions.push(reason);
  }
}

function _hasStorageSidebandCable(ctx, roleSets) {
  const { items, storage, cleanBaseSKU } = ctx;
  if (storage.hasSidebandEnablementCable || (!storage.hasStackingOrBackplaneKit && storage.hasOcpCable)) return true;
  return items.some(it => {
    const clean = cleanBaseSKU(it.sku);
    const d = (it.description || '').toLowerCase();
    if (roleSets.smartStorageBatterySkus.has(clean) || d.includes('battery') || d.includes('capacitor')) return false;
    return roleSets.sidebandEnablementSkus.has(clean) || d.includes('storage controller enablement cable') || d.includes('tri-mode pcie fio cable kit');
  });
}

function _checkEnablementAndBatteryDependencies(ctx) {
  const { storage, serverCount, mandatorySkus, warnings, mathDeductions, missingDependencies } = ctx;
  _checkStorageCardinalityLimits(ctx);
  const needsBatteryForCtrl = storage.hasCachedStorageController ?? storage.hasStorageController;
  if ((needsBatteryForCtrl || storage.hasSidebandEnablementCable) && !storage.hasSmartBattery) {
    const isCableRule = !needsBatteryForCtrl && storage.hasSidebandEnablementCable;
    const reason = isCableRule
      ? 'CLIC Rule 81392247: Storage Controller Enablement Cable Kit (P48918-B21) requires a Smart Storage Battery (P01366-B21) or Hybrid Capacitor (P02377-B21 / P65038-B21).'
      : 'Storage Math Failed: Storage controller requires Smart Storage Battery to protect write cache.';
    warnings.push(reason);
    mathDeductions.push(reason);
    missingDependencies.push({ key: 'SMART_STORAGE_BATTERY', rule: isCableRule ? 'CLIC Rule 81392247: Enablement Cable Battery Requirement' : 'Controller Cache Protection Rule', sku: mandatorySkus.SMART_STORAGE_BATTERY.sku, description: mandatorySkus.SMART_STORAGE_BATTERY.name, quantity: serverCount, reasoning: reason });
  }
  const controllerCableSku = mandatorySkus.CONTROLLER_CABLE_KIT?.sku || DEFAULT_MANDATORY_SKUS.CONTROLLER_CABLE_KIT.sku;
  const controllerCableName = mandatorySkus.CONTROLLER_CABLE_KIT?.name || DEFAULT_MANDATORY_SKUS.CONTROLLER_CABLE_KIT.name;
  const roleSets = getStorageRoleSets(mandatorySkus);
  const needsSidebandForCtrl = storage.hasCachedStorageController ?? storage.hasStorageController;
  if (storage.needsCapacitorCable || (needsSidebandForCtrl && !_hasStorageSidebandCable(ctx, roleSets))) {
    const reason = `CLIC Rule 81354652: Smart Storage Hybrid Capacitor / Battery and Controller require Storage Controller Enablement Cable Kit (${controllerCableSku}) to connect power and sideband telemetry.`;
    warnings.push(reason);
    missingDependencies.push({ key: 'STORAGE_CONTROLLER_ENABLEMENT_CABLE', rule: 'CLIC Rule 81354652: Capacitor Power Link Requirement', sku: controllerCableSku, description: controllerCableName, quantity: serverCount, reasoning: reason });
  }
}

function _checkBackplaneSignalCableDependency(ctx) {
  const { storage, serverCount, mandatorySkus, warnings, missingDependencies } = ctx;
  if (!storage.needsBackplaneSignalCable) return;
  const isOcpCtrl = Boolean(storage.hasOcpController);
  const signalCableCfg = isOcpCtrl ? mandatorySkus.OCP_BOX12_CABLE : (mandatorySkus.TRI_MODE_BOX12_CABLE || mandatorySkus.TRI_MODE_SPLITTER_CABLE);
  const signalCableSku = signalCableCfg?.sku || (isOcpCtrl ? 'OCP_BOX12_CABLE' : 'TRI_MODE_BOX12_CABLE');
  const signalCableDesc = signalCableCfg?.name || (isOcpCtrl ? 'Backplane Rear OCP Controller Signal Cable Kit' : 'Backplane PCIe Controller Signal Cable Kit');
  const signalReason = storage.missingSignalReason || `Backplane-to-controller storage signal path requires ${signalCableSku}.`;
  warnings.push(signalReason);
  missingDependencies.push({ key: 'CONTROLLER_DRIVE_CABLE_KIT', rule: 'Backplane-to-Controller Signal Cable Requirement', sku: signalCableSku, description: signalCableDesc, quantity: serverCount, reasoning: signalReason });
}

function _checkGen12X1CagePcieCable(ctx, isServer, isGen12) {
  const { items, storage, serverCount, warnings, missingDependencies, cleanBaseSKU } = ctx;
  if (!isServer || !isGen12 || !storage?.hasPcieController || storage?.hasDirectConnectCage) return;
  const has8SffX1Cage = items.some(it => cleanBaseSKU(it.sku) === 'P75740-B21');
  if (!has8SffX1Cage) return;
  const pcieCableSkus = new Set(['P76453-B21', 'P76456-B21', 'P84481-B21', 'P72602-B21', 'P72604-B21', 'P77961-B21']);
  const hasCable = items.some(it => pcieCableSkus.has(cleanBaseSKU(it.sku)) || /\b8sff\s*x1\s*(?:pcie|umb).*cable\b/i.test(String(it.description || '')));
  if (hasCable) return;
  const reason = 'CLIC Rule 81393806: DL380 Gen12 with 8SFF x1 U.3 Cage (P75740-B21) and PCIe storage controller requires P76453-B21 (2SFF B1/8SFF x1 PCIe Cable).';
  warnings.push(reason);
  missingDependencies.push({
    key: 'CONTROLLER_DRIVE_CABLE_KIT',
    rule: 'CLIC Rule 81393806: Gen12 8SFF x1 PCIe Controller Signal Cable',
    sku: 'P76453-B21',
    description: 'HPE ProLiant Compute DL380 Gen12 8SFF/2SFF UMB PCIe Cable Kit',
    quantity: serverCount || 1,
    reasoning: reason
  });
}

function _checkControllerCablesAndBatteries(ctx, isServer = true, isGen12 = false) {
  const { storage, mandatorySkus, errors, mathDeductions } = ctx;
  if (storage.hasIncompatibleYCable) {
    const splitterCableSku = mandatorySkus.TRI_MODE_SPLITTER_CABLE?.sku || 'TRI_MODE_SPLITTER';
    const enablementCableSku = mandatorySkus.CONTROLLER_CABLE_KIT?.sku || 'P48918-B21';
    const reason = `CLIC Rules 81354627 & 81354632 Failed: Tri-Mode Splitter Cable Kit (${splitterCableSku}) requires PCIe-type RAID controller and Premium Cage. Not compatible with OCP storage controllers or standard cages. Remove ${splitterCableSku} and use ${enablementCableSku}.`;
    errors.push(reason);
    mathDeductions.push(reason);
  }
  _checkEnablementAndBatteryDependencies(ctx);
  _checkGen12X1CagePcieCable(ctx, isServer, isGen12);
  _checkBackplaneSignalCableDependency(ctx);
}

function _checkSasExpanderAndRaidTranspilation(storage, serverCount, mandatorySkus, warnings, missingDependencies) {
  if (storage.needsSasExpander) {
    const sasExpanderSku = mandatorySkus.SAS_EXPANDER?.sku || 'P48835-B21';
    const triModeSwitchSku = mandatorySkus.TRI_MODE_SWITCH?.sku || 'P55806-B21';
    const reason = `Storage Expander Math: ${storage.driveCount} drives exceeds direct controller capacity (${storage.controllerDirectCapacity} drives). Requires SAS Expander Card (${sasExpanderSku}) or Tri-Mode Switch Card (${triModeSwitchSku}).`;
    warnings.push(reason);
    missingDependencies.push({ key: 'SAS_EXPANDER_CARD', rule: 'Storage Expander & Multi-Drive Channel Rule', sku: sasExpanderSku, description: mandatorySkus.SAS_EXPANDER?.name || 'HPE ProLiant SAS Expander Card Kit', quantity: serverCount, reasoning: reason });
  }
  if (!storage.hasRaid1MultiDriveConflict) return;
  if (storage.needsRaid1FioPruning) {
    const reason = 'RAID 1 FIO Redundancy: 339778-B21 (HPE RAID 1 Drive 1 FIO Setting) is redundant because hardware boot mirroring is already handled by dedicated boot device (P78279-B21). 339778-B21 with >2 data drives blocks factory order acceptance and should be pruned.';
    warnings.push(reason);
    missingDependencies.push({ key: 'PRUNE_REDUNDANT_RAID1_FIO', rule: 'CLIC Factory Array Geometry Constraint (INV-228)', sku: '339778-B21', description: 'HPE RAID 1 Drive 1 FIO Setting', action: 'PRUNE_REDUNDANT_RAID1_FIO', category: 'Storage Controllers', ruleType: 'ARRAY_GEOMETRY_BUILD_BLOCKER', pruneCandidate: true, reasoning: reason });
  } else if (storage.needsCustomerDefinedRaidTranspilation) {
    const reason = `CLIC Factory Array Geometry Conflict: 339778-B21 (HPE RAID 1 Drive 1 FIO Setting) enforces Drive Count == 2. Configuration contains ${storage.driveCount} drives, leaving remaining drives unassigned in factory configuration. Transpiling to 389692-B21 (HPE Customer Defined RAID Setting Service) required for factory buildability.`;
    warnings.push(reason);
    missingDependencies.push({ key: 'TRANSPILE_TO_CUSTOMER_DEFINED_RAID', rule: 'CLIC Factory Array Geometry Constraint (INV-228)', sku: '389692-B21', originalSku: '339778-B21', description: 'HPE Customer Defined RAID Setting Service', action: 'TRANSPILE_TO_CUSTOMER_DEFINED_RAID', category: 'Storage Controllers', ruleType: 'ARRAY_GEOMETRY_BUILD_BLOCKER', quantity: 1, reasoning: reason });
  }
}

function _checkCageControllerLaneOverflow(ctx, isServer) {
  const { storage, serverCount, errors, mathDeductions, missingDependencies } = ctx;
  if (!isServer || !storage?.hasCageLaneOverflow) return;
  const reason = storage.cageLaneOverflowReason;
  errors.push(reason);
  mathDeductions.push(reason);
  missingDependencies.push({
    key: 'DRIVE_CAGE_LANE_OVERFLOW',
    rule: 'CLIC Rule 81393466: x4 Drive Cage vs Controller Lane Overflow',
    sku: 'P75740-B21',
    description: 'Swap x4 cages to x1 U.3 cages (P75740-B21 + P76453-B21) or reduce x4 cage count to match controller lane budget',
    quantity: serverCount || 1,
    reasoning: reason
  });
}

function validateStorageRules(ctx) {
  const { items, storage, serverCount, mandatorySkus, errors, warnings, mathDeductions, missingDependencies, catalogData } = ctx;
  if (storage.hasLffDrivesInSffChassis) {
    const reason = `Storage Form Factor Conflict: 3.5" LFF drives (${storage.lffDriveCount}) cannot be installed in a 2.5" SFF chassis backplane.`;
    errors.push(reason);
    mathDeductions.push(reason);
  }
  const isServer = isServerPlatform(ctx.chassisInfo, ctx.topology);
  const { isGen12 } = resolveGenerationProfile(ctx.chassisInfo, items);
  if (isServer && storage.driveCount === 0 && !storage.hasNoDriveKit && !storage.hasStorageController) {
    const reason = 'Storage Math Failed: 0 drives detected. Requires HPE No Drive Configuration FIO Kit.';
    warnings.push(reason);
    mathDeductions.push(reason);
    missingDependencies.push({ key: 'NO_DRIVE_FIO_KIT', rule: 'Drive-less Chassis Configuration Rule', sku: mandatorySkus.NO_DRIVE_FIO_KIT.sku, description: mandatorySkus.NO_DRIVE_FIO_KIT.name, quantity: serverCount, reasoning: reason });
  }
  _checkDriveCageAndCables(ctx, isServer, isGen12);
  _checkCageControllerLaneOverflow(ctx, isServer);
  if (isServer && storage.needsStorageControllerForCage) {
    const { resolveComponentByRole } = require('../../taxonomy/sku_resolver.js');
    const ctrl = resolveComponentByRole(catalogData, { role: 'Storage Controller', keywords: ['mr416i', 'mr408i', 'sr932i', 'controller'], preferredSku: 'P47777-B21' });
    const sku = (ctrl.isResolved && ctrl.sku) ? ctrl.sku : 'P47777-B21';
    const reason = `Storage Topology Rule: Controller-routed front drive cage requires a hardware Storage Controller (${sku}) plus enablement cable & cache battery — drives alone do not dictate controller selection; only No-Drive FIO or Direct-Connect NVMe cages omit a controller.`;
    warnings.push(reason);
    missingDependencies.push({ key: 'STORAGE_CONTROLLER_FOR_CAGE', rule: 'Drive Cage Topology Storage Controller Mandate', sku, isResolved: Boolean(ctrl.isResolved && ctrl.sku), description: ctrl.description || 'HPE Tri-Mode / SAS Storage Controller', quantity: serverCount, reasoning: reason });
  }
  _checkNs204BootEnablement(ctx, isGen12);
  _checkControllerCablesAndBatteries(ctx, isServer, isGen12);
  _checkSasExpanderAndRaidTranspilation(storage, serverCount, mandatorySkus, warnings, missingDependencies);
}

module.exports = {
  isServerPlatform,
  resolveGenerationProfile,
  validateNetworkingRules,
  validatePCIeRules,
  validateThermalRules,
  validateStorageRules
};
