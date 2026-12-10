'use strict';
/**
 * scripts/lib/boq/deal_optimizer.js — Deal-Winning Value Engineering & CapEx Optimization Engine
 *
 * Analyzes customer workload DNA, identifies over-provisioned components and bus-speed bottlenecks,
 * and synthesizes CapEx reduction opportunities to give HPE presales teams a competitive edge
 * while guaranteeing 100% buildable and reliable server architectures.
 */

const { getSkuListPrice } = require('./budget_optimizer.js');
const { extractWorkloadDna } = require('../conflict/workload_dna.js');
const { cleanBaseSKU, buildCatalogSkuIndex } = require('../catalog/sku.js');
const { extractCatalogItemLeadTime } = require('../taxonomy/sku_resolver.js');
const { findCatalogAvailabilityMatches } = require('../conflict/strategy_synthesizer.js');

function _hasAspectEvidence(aspects, compute, memory, storage, pcie) {
  if (!aspects) return false;
  return compute.cpuCount != null ||
    memory.totalMemoryGb != null ||
    storage.driveCount != null ||
    pcie.gpuCount != null ||
    compute.maxCpuTdpWatts != null;
}

function _hasItemEvidence(dna) {
  if (!dna) return false;
  return dna.totalCores > 0 || dna.totalMemoryGb > 0 || dna.driveCount > 0 || dna.hasGpu;
}

function _resolveWorkloadDimensions(compute, memory, storage, pcie, dna) {
  const cpuCount = compute.cpuCount != null ? compute.cpuCount : (dna?.totalCores ? Math.ceil(dna.totalCores / 16) : 2);
  const memoryGb = memory.totalMemoryGb != null ? memory.totalMemoryGb : (dna?.totalMemoryGb || 256);
  const driveCount = storage.driveCount != null ? storage.driveCount : (dna?.driveCount || 0);
  const gpuCount = pcie.gpuCount != null ? pcie.gpuCount : (dna?.totalGpuCount || 0);
  const coresPerCpu = compute.coresPerCpu || ((dna?.totalCores && cpuCount > 0) ? (dna.totalCores / cpuCount) : 16);
  const totalCores = dna?.totalCores || (cpuCount * coresPerCpu);
  const ramPerCore = (totalCores > 0 && memoryGb != null) ? (memoryGb / totalCores) : 8;

  return { cpuCount, memoryGb, driveCount, gpuCount, ramPerCore };
}

function _matchWorkloadProfile(gpuCount, driveCount, ramPerCore, maxCpuTdpWatts) {
  if (gpuCount >= 2) {
    return {
      profile: 'AI_ML_ACCELERATED',
      traits: [`High GPU density (${gpuCount} accelerators) requiring auxiliary power and high-perf cooling.`]
    };
  }
  if (driveCount >= 16) {
    return {
      profile: 'HIGH_DENSITY_STORAGE',
      traits: [`High drive capacity (${driveCount} drives) requiring multi-channel controller expansion.`]
    };
  }
  if (ramPerCore >= 16) {
    return {
      profile: 'MEMORY_INTENSIVE_VIRTUALIZATION',
      traits: [`High memory-to-core ratio (${ramPerCore.toFixed(1)} GB/core) optimized for virtualization / in-memory DB.`]
    };
  }
  if (maxCpuTdpWatts >= 270) {
    return {
      profile: 'COMPUTE_INTENSIVE_HPC',
      traits: [`High-frequency compute (${maxCpuTdpWatts}W TDP) requiring performance heatsinks and high-airflow fans.`]
    };
  }
  if (driveCount >= 8 && maxCpuTdpWatts <= 165) {
    return {
      profile: 'COLD_STORAGE_ARCHIVE',
      traits: ['Capacity storage with energy-efficient compute profile.']
    };
  }
  return {
    profile: 'BALANCED_ENTERPRISE',
    traits: []
  };
}

/**
 * Determine primary workload profile from items and aspect telemetry
 * @param {Array<object>} items 
 * @param {object} evalResults 
 * @returns {object} Workload profile
 */
function classifyWorkloadProfile(items, evalResults = {}) {
  const summary = evalResults.evalSummary || evalResults.aspects || {};
  const compute = summary.compute || {};
  const memory = summary.memory || {};
  const storage = summary.storage || {};
  const pcie = summary.pcie || {};

  const hasItems = Array.isArray(items) && items.length > 0;
  const dna = hasItems ? extractWorkloadDna(items) : null;

  const hasAspect = _hasAspectEvidence(summary, compute, memory, storage, pcie);
  const hasItem = _hasItemEvidence(dna);

  if (!hasAspect && !hasItem && !hasItems) {
    return {
      profile: 'UNKNOWN',
      traits: ['No telemetry or hardware items provided for workload classification.'],
      ramPerCore: null,
      cpuCount: 0,
      memoryGb: 0,
      driveCount: 0,
      gpuCount: 0,
      workloadDna: null,
      isUnknown: true
    };
  }

  const dims = _resolveWorkloadDimensions(compute, memory, storage, pcie, dna);
  const matched = _matchWorkloadProfile(dims.gpuCount, dims.driveCount, dims.ramPerCore, compute.maxCpuTdpWatts);

  return {
    profile: matched.profile,
    traits: matched.traits,
    ramPerCore: dims.ramPerCore,
    cpuCount: dims.cpuCount,
    memoryGb: dims.memoryGb,
    driveCount: dims.driveCount,
    gpuCount: dims.gpuCount,
    workloadDna: dna
  };
}

function _resolveObservedUnitPrice(item, catalogData, chassisDir) {
  if (typeof item?.unitListPrice === 'number' && Number.isFinite(item.unitListPrice) && item.unitListPrice >= 0) {
    return item.unitListPrice;
  }
  const p = getSkuListPrice(item?.sku, catalogData, chassisDir);
  return (typeof p === 'number' && Number.isFinite(p) && p >= 0) ? p : null;
}

function _sumObservedCost(items, catalogData, chassisDir) {
  let qty = 0;
  let cost = 0;
  let allPriced = items.length > 0;
  for (const it of items) {
    const q = it.quantity || 1;
    qty += q;
    const p = _resolveObservedUnitPrice(it, catalogData, chassisDir);
    if (p === null) allPriced = false;
    else cost += (p * q);
  }
  return { qty, cost, allPriced };
}

function _computeRealSavings(baselineCost, totalQty, altSku, catalogData, chassisDir, allBaselinePriced) {
  const altPrice = getSkuListPrice(altSku, catalogData, chassisDir);
  if (!allBaselinePriced || typeof altPrice !== 'number' || !Number.isFinite(altPrice)) return null;
  return Math.max(0, baselineCost - (totalQty * altPrice));
}

function _checkMemoryBusAlignment(items, compute, catalogData, chassisDir) {
  const isSilverOrLowTdpCpu = (compute.maxCpuTdpWatts > 0 && compute.maxCpuTdpWatts <= 165) ||
    items.some(it => {
      const d = (it.description || '').toLowerCase();
      return d.includes('silver') || d.includes('4410y') || d.includes('4416+');
    });

  const ddr5600Items = items.filter(it => {
    const d = (it.description || '').toLowerCase();
    return (d.includes('5600') || it.sku === 'P73300-B21' || it.sku === 'P64707-B21') && (d.includes('memory') || d.includes('rdimm'));
  });

  if (!isSilverOrLowTdpCpu || ddr5600Items.length === 0) return null;

  const { qty: totalDdr5600Qty, cost: ddr5600Cost, allPriced } = _sumObservedCost(ddr5600Items, catalogData, chassisDir);
  const recSavings = _computeRealSavings(ddr5600Cost, totalDdr5600Qty, 'P43328-B21', catalogData, chassisDir, allPriced);

  return {
    savings: recSavings,
    opportunity: {
      id: 'VE-OPT-MEMORY-BUS-ALIGNMENT',
      component: 'Memory Architecture',
      type: 'Memory Architecture',
      title: 'Align DIMM Speed to CPU Memory Controller Limit',
      headline: 'Align DIMM Speed to CPU Memory Controller Limit',
      severity: 'OPPORTUNITY',
      currentSelection: `DDR5-5600 DIMMs (${totalDdr5600Qty} units)`,
      recommendedAlternative: 'HPE 32GB 2Rx8 DDR5-4800 Smart Memory (P43328-B21)',
      estimatedSavingsUsd: recSavings,
      potentialSavingsUsd: recSavings,
      pricingUnavailable: recSavings === null,
      rationale: 'Intel Xeon Silver CPUs cap memory bus frequency at 4000-4400 MT/s. Deploying DDR5-5600 yields identical effective bandwidth as DDR5-4800 at a higher acquisition cost.',
      presalesPitch: 'Switching to DDR5-4800 preserves 100% of memory bandwidth and performance while targeting lower memory acquisition cost where catalog pricing confirms savings.'
    }
  };
}

function _checkPowerSupplyRightSizing(power, items = [], catalogData = null, chassisDir = null) {
  const estimatedWatts = power.estimatedNodeWattage || 350;
  const psuWattage = power.maxPsuWattage || 800;
  const psuCount = power.psuCount || 2;

  if (estimatedWatts >= 450 || psuWattage < 1600 || psuCount < 2) return null;

  const psuItems = (items || []).filter(it => /\b(?:psu|power\s*supply|flex\s*slot)\b/i.test(`${it.category || ''} ${it.description || ''}`));
  const { qty: measuredQty, cost: currentPsuCost, allPriced } = _sumObservedCost(psuItems, catalogData, chassisDir);
  const effectiveQty = measuredQty > 0 ? measuredQty : psuCount;
  const psuSavings = _computeRealSavings(currentPsuCost, effectiveQty, 'P38995-B21', catalogData, chassisDir, psuItems.length > 0 && allPriced);

  return {
    savings: psuSavings,
    opportunity: {
      id: 'VE-OPT-PSU-RIGHT-SIZING',
      component: 'Power Distribution',
      type: 'Power Distribution',
      title: 'Right-Size Power Supply Capacity for Node Draw',
      headline: 'Right-Size Power Supply Capacity for Node Draw',
      severity: 'OPPORTUNITY',
      currentSelection: `${psuWattage}W Power Supplies (${psuCount} units)`,
      recommendedAlternative: 'HPE 800W Flex Slot Platinum Hot Plug Power Supply (P38995-B21)',
      estimatedSavingsUsd: psuSavings,
      potentialSavingsUsd: psuSavings,
      pricingUnavailable: psuSavings === null,
      rationale: `Total estimated node draw is ${estimatedWatts}W. 800W power supplies provide full N+1 redundancy while operating closer to the optimal 50% efficiency sweet-spot.`,
      presalesPitch: 'Right-sizing to 800W Platinum PSUs optimizes electrical efficiency and may lower CapEx when verified against live catalog pricing.'
    }
  };
}

function _checkUnsolicitedServices(support, catalogData, chassisDir) {
  if (!support.unsolicitedOptionalItems || support.unsolicitedOptionalItems.length === 0) return null;

  let serviceCost = 0;
  let allPriced = true;
  const itemNames = [];
  for (const it of support.unsolicitedOptionalItems) {
    const q = it.quantity || 1;
    const p = _resolveObservedUnitPrice(it, catalogData, chassisDir);
    if (p === null) allPriced = false;
    else serviceCost += (p * q);
    itemNames.push(`${it.sku} (${it.description || 'Optional Service'})`);
  }
  const savings = (allPriced || serviceCost > 0) ? serviceCost : null;

  return {
    savings,
    opportunity: {
      id: 'VE-OPT-UNSOLICITED-SERVICES',
      component: 'Commercial Services & Add-Ons',
      type: 'Commercial Services & Add-Ons',
      title: 'Unbundle Unrequested Startup Services & Add-On Software',
      headline: 'Unbundle Unrequested Startup Services & Add-On Software',
      severity: 'RECOMMENDATION',
      currentSelection: itemNames.join(', '),
      recommendedAlternative: 'Offer as optional a-la-carte lines rather than embedded mandatory BOM items',
      estimatedSavingsUsd: savings,
      potentialSavingsUsd: savings,
      pricingUnavailable: !allPriced,
      rationale: 'Unsolicited services inflate headline quotation figures and weaken bid competitiveness in price-sensitive customer tenders.',
      presalesPitch: 'Presenting core hardware independently and offering implementation as optional a-la-carte ensures a more competitive bid price.'
    }
  };
}

function _checkProcessorTierAlignment(items, isHighComputeWorkload, catalogData, chassisDir) {
  if (isHighComputeWorkload) return null;

  const highTierCpuItems = items.filter(it => {
    const d = (it.description || '').toLowerCase();
    const isCpu = d.includes('processor') || d.includes('xeon') || d.includes('cpu');
    const isPlatinum = d.includes('platinum') || d.includes('8480') || d.includes('8580') || d.includes('8562');
    const isHighTdpGold = (d.includes('gold') && (d.includes('6548') || d.includes('6544') || d.includes('6542')));
    return isCpu && (isPlatinum || isHighTdpGold);
  });

  if (highTierCpuItems.length === 0) return null;

  const { qty: totalCpuQty, cost: totalCpuCost, allPriced } = _sumObservedCost(highTierCpuItems, catalogData, chassisDir);
  const cpuNames = highTierCpuItems.map(it => it.sku);
  const cpuSavings = _computeRealSavings(totalCpuCost, totalCpuQty, 'P67096-B21', catalogData, chassisDir, allPriced);

  return {
    savings: cpuSavings,
    opportunity: {
      id: 'VE-OPT-CPU-TIER-ALIGNMENT',
      component: 'Compute Architecture',
      type: 'Compute Architecture',
      title: 'Right-Size Processor Tier to Real Workload Bottleneck',
      headline: 'Right-Size Processor Tier to Real Workload Bottleneck',
      severity: 'OPPORTUNITY',
      currentSelection: `${cpuNames.join(', ')} (${totalCpuQty} units)`,
      recommendedAlternative: 'Intel Xeon Gold 6530 2.1GHz 32-core 185W Processor (P67096-B21)',
      estimatedSavingsUsd: cpuSavings,
      potentialSavingsUsd: cpuSavings,
      pricingUnavailable: cpuSavings === null,
      rationale: 'Workload DNA is storage/balanced rather than compute-bound. High-frequency Platinum/high-TDP processors operate under-utilized while driving up initial CapEx and power consumption.',
      presalesPitch: 'Switching to Intel Xeon Gold preserves storage throughput and application response while reducing CPU cost when verified against catalog pricing.'
    }
  };
}

function _checkNicTierAlignment(items, isHighComputeWorkload, catalogData, chassisDir) {
  if (isHighComputeWorkload) return null;

  const highSpeedNicItems = items.filter(it => {
    const d = (it.description || '').toLowerCase();
    const isHighSpeed = d.includes('100gb') || d.includes('200gb') || d.includes('infiniband') || it.sku === 'P25960-B21' || it.sku === 'P21112-B21';
    const isNic = d.includes('adapter') || d.includes('ethernet') || d.includes('ocp3') || d.includes('qsfp');
    return isHighSpeed && isNic;
  });

  if (highSpeedNicItems.length === 0) return null;

  const { qty: totalNicQty, cost: totalNicCost, allPriced } = _sumObservedCost(highSpeedNicItems, catalogData, chassisDir);
  const nicNames = highSpeedNicItems.map(it => it.sku);
  const nicSavings = _computeRealSavings(totalNicCost, totalNicQty, 'P26262-B21', catalogData, chassisDir, allPriced);

  return {
    savings: nicSavings,
    opportunity: {
      id: 'VE-OPT-NIC-TIER-ALIGNMENT',
      component: 'Network Fabric',
      type: 'Network Fabric',
      title: 'Optimize Network Interface Tier for Core Infrastructure Fabric',
      headline: 'Optimize Network Interface Tier for Core Infrastructure Fabric',
      severity: 'OPPORTUNITY',
      currentSelection: `${nicNames.join(', ')} (${totalNicQty} units)`,
      recommendedAlternative: 'Broadcom BCM57414 Ethernet 10/25Gb 2-port SFP28 Adapter (P26262-B21)',
      estimatedSavingsUsd: nicSavings,
      potentialSavingsUsd: nicSavings,
      pricingUnavailable: nicSavings === null,
      rationale: '100GbE/200GbE interfaces require high-cost 100G switching and specialized optics. Dual 25GbE provides ample bandwidth for standard enterprise virtualization.',
      presalesPitch: 'Aligning NICs to dual 25GbE maintains redundancy while lowering adapter and optic complexity.'
    }
  };
}

function _computeObservedLeadTimeDelta(maxPerfItems, altSku, catalogData) {
  const index = catalogData?.entries ? buildCatalogSkuIndex(catalogData) : null;
  const origDays = maxPerfItems
    .map(it => it.leadTimeDays ?? index?.get(cleanBaseSKU(it.sku))?.leadTimeDays ?? extractCatalogItemLeadTime(index?.get(cleanBaseSKU(it.sku))?.skuData || it)?.days ?? null)
    .find(d => Number.isFinite(d));
  const altEntry = index?.get(cleanBaseSKU(altSku));
  const altDays = altEntry?.leadTimeDays ?? extractCatalogItemLeadTime(altEntry?.skuData || {})?.days ?? null;
  if (Number.isFinite(origDays) && Number.isFinite(altDays) && origDays > altDays) {
    return origDays - altDays;
  }
  return null;
}

function _checkHeatsinkLeadTimeRightSizing(items, compute, workload, catalogData, chassisDir) {
  const maxPerfHeatsinkItems = items.filter(it => {
    const raw = String(it.sku || '').trim().toUpperCase();
    const d = (it.description || '').toLowerCase();
    if (/(?:\s+|#)(?:0D1|OD1|B19)\b/i.test(raw) || d === 'factory integrated') return false;
    return raw.startsWith('P74794-B21') || d.includes('max performance heat sink');
  });

  if (maxPerfHeatsinkItems.length === 0 || (workload.gpuCount || 0) > 0) return null;

  let detectedMaxTdp = compute.maxCpuTdpWatts || 0;
  if (!detectedMaxTdp) {
    for (const it of items) {
      const d = (it.description || '').toLowerCase();
      if (d.includes('processor') || d.includes('xeon') || d.includes('epyc')) {
        const m = d.match(/(\d{2,3})\s*w/i);
        if (m) detectedMaxTdp = Math.max(detectedMaxTdp, parseInt(m[1], 10));
      }
    }
  }

  if (detectedMaxTdp <= 0 || detectedMaxTdp > 270) return null;

  const { qty: totalMaxHsQty, cost: totalMaxHsCost, allPriced } = _sumObservedCost(maxPerfHeatsinkItems, catalogData, chassisDir);
  const altUnitPrice = getSkuListPrice('P74792-B21', catalogData, chassisDir);
  const totalCpuQty = compute.cpuCount || (totalMaxHsQty * 2);
  const targetHighPerfQty = Math.max(totalCpuQty, totalMaxHsQty);
  const hsSavings = (allPriced && typeof altUnitPrice === 'number' && Number.isFinite(altUnitPrice))
    ? Math.max(0, totalMaxHsCost - (targetHighPerfQty * altUnitPrice))
    : null;
  const leadTimeSavedDays = _computeObservedLeadTimeDelta(maxPerfHeatsinkItems, 'P74792-B21', catalogData);

  return {
    savings: hsSavings,
    opportunity: {
      id: 'VE-OPT-HEATSINK-TIER-RIGHT-SIZING',
      component: 'Cooling & Thermal Envelope',
      type: 'Cooling & Thermal Envelope',
      title: 'Right-Size Max Performance Heatsink to High Performance Heatsink (INV-208)',
      headline: 'Right-Size Max Performance Heatsink to High Performance Heatsink (INV-208)',
      severity: 'OPPORTUNITY',
      currentSelection: `P74794-B21 Max Performance Heat Sink Kit (${totalMaxHsQty} kit(s), max 1/server)`,
      recommendedAlternative: `HPE ProLiant Compute DL380 Gen12 2U High Performance Heat Sink Kit (P74792-B21, ${targetHighPerfQty} kit(s), 1/socket)`,
      leadTimeSavedDays,
      estimatedSavingsUsd: hsSavings,
      potentialSavingsUsd: hsSavings,
      pricingUnavailable: hsSavings === null,
      rationale: `Processors <= 270W TDP (${detectedMaxTdp}W detected) are thermally supported by the High Performance Heat Sink (P74792-B21, 1 kit per socket).`,
      presalesPitch: 'Using P74792-B21 instead of P74794-B21 eliminates Max Performance heatsink supply bottlenecks for <= 270W CPUs (confirm live price and EDT in OCA).'
    }
  };
}

function _buildLeadTimeOpp(it, curLead, best, curPrice, candidatePrice) {
  const daysSaved = curLead - best.leadTimeDays;
  const qty = it.quantity || 1;
  const savingsUsd = (curPrice !== null && candidatePrice !== null && curPrice > candidatePrice)
    ? (curPrice - candidatePrice) * qty
    : null;
  const cleanSku = cleanBaseSKU(it.sku);
  return {
    savingsUsd,
    opp: {
      id: `VE-OPT-LEADTIME-${cleanSku}`,
      component: it.category || 'Hardware Option',
      type: 'Supply Chain & Lead-Time Availability',
      title: `Faster catalog availability for ${cleanSku} (${curLead}d → ${best.leadTimeDays}d)`,
      headline: `Faster catalog availability for ${cleanSku} (${curLead}d → ${best.leadTimeDays}d)`,
      severity: 'OPPORTUNITY',
      currentSelection: `${cleanSku} (${curLead}-day lead time)`,
      recommendedAlternative: `${best.description} (${best.sku}, ${best.leadTimeDays}-day lead time)`,
      leadTimeSavedDays: daysSaved,
      estimatedSavingsUsd: savingsUsd,
      potentialSavingsUsd: savingsUsd,
      pricingUnavailable: savingsUsd === null,
      rationale: `Catalog match ${best.sku} has a component estimate ${daysSaved} days earlier.`,
      presalesPitch: 'Check compatibility and the delivery estimate for the complete configuration in OCA.'
    }
  };
}

function _checkGeneralAvailabilityLeadTimeOpportunities(items, catalogData, chassisDir) {
  if (!catalogData || !Array.isArray(catalogData.entries)) return null;
  const catalogIndex = buildCatalogSkuIndex(catalogData);
  const foundOpps = [];
  let totalSavings = 0;
  let anyPricedSavings = false;

  for (const it of items) {
    const cleanSku = cleanBaseSKU(it.sku);
    const catItem = cleanSku ? catalogIndex.get(cleanSku) : null;
    const curLead = it.leadTimeDays ?? catItem?.leadTimeDays ?? extractCatalogItemLeadTime(catItem?.skuData || it)?.days ?? null;
    const best = (Number.isFinite(curLead) && curLead >= 21)
      ? findCatalogAvailabilityMatches(it, curLead, catalogIndex).find(match => curLead - match.leadTimeDays >= 14)
      : null;
    if (!best) continue;

    const { savingsUsd, opp } = _buildLeadTimeOpp(
      it, curLead, best,
      _resolveObservedUnitPrice(it, catalogData, chassisDir),
      getSkuListPrice(best.sku, catalogData, chassisDir)
    );
    totalSavings += savingsUsd ?? 0;
    anyPricedSavings = anyPricedSavings || savingsUsd !== null;
    foundOpps.push(opp);
  }

  return foundOpps.length > 0 ? { savings: anyPricedSavings ? totalSavings : null, opportunities: foundOpps } : null;
}

function _sumBaselineBomCost(items, catalogData, chassisDir) {
  let totalUsd = 0;
  let complete = items.length > 0;
  for (const it of items) {
    const unitPrice = _resolveObservedUnitPrice(it, catalogData, chassisDir);
    if (unitPrice === null) complete = false;
    else totalUsd += (unitPrice * (it.quantity || 1));
  }
  return { baselineTotalUsd: totalUsd, hasCompleteBaselinePricing: complete };
}

function _runDealCheckers(items, evalResults, workload, catalogData, chassisDir) {
  const summary = evalResults.evalSummary || evalResults.aspects || {};
  const compute = summary.compute || {};
  const power = summary.power || {};
  const support = summary.support || {};
  const isHighCompute = workload.profile === 'COMPUTE_INTENSIVE_HPC' || workload.profile === 'AI_ML_ACCELERATED';

  const opportunities = [];
  let knownSavingsUsd = 0;
  let hasKnownSavings = false;
  const checkers = [
    () => _checkMemoryBusAlignment(items, compute, catalogData, chassisDir),
    () => _checkPowerSupplyRightSizing(power, items, catalogData, chassisDir),
    () => _checkUnsolicitedServices(support, catalogData, chassisDir),
    () => _checkProcessorTierAlignment(items, isHighCompute, catalogData, chassisDir),
    () => _checkNicTierAlignment(items, isHighCompute, catalogData, chassisDir),
    () => _checkHeatsinkLeadTimeRightSizing(items, compute, workload, catalogData, chassisDir)
  ];
  for (const run of checkers) {
    const res = run();
    if (!res?.opportunity) continue;
    if (typeof res.savings === 'number' && Number.isFinite(res.savings)) { knownSavingsUsd += res.savings; hasKnownSavings = true; }
    opportunities.push(res.opportunity);
  }
  const availRes = _checkGeneralAvailabilityLeadTimeOpportunities(items, catalogData, chassisDir);
  for (const opp of (availRes?.opportunities || [])) {
    const dupHeatsink = opportunities.some(e => e.recommendedAlternative?.includes('P74792-B21') && opp.currentSelection?.includes('P74794-B21'));
    if (dupHeatsink) continue;
    if (typeof opp.estimatedSavingsUsd === 'number' && Number.isFinite(opp.estimatedSavingsUsd)) { knownSavingsUsd += opp.estimatedSavingsUsd; hasKnownSavings = true; }
    opportunities.push(opp);
  }
  return { opportunities, knownSavingsUsd, hasKnownSavings };
}

function _buildBlockedUnbuildableVeResult(reason) {
  return {
    status: 'BLOCKED_UNBUILDABLE',
    code: 'ERR_VE_ON_UNBUILDABLE',
    reason,
    profile: 'BLOCKED_UNBUILDABLE',
    workloadProfile: { profileName: 'BLOCKED_UNBUILDABLE', rationale: reason },
    workloadTraits: [],
    workloadDna: null,
    hasQuotedPricing: false,
    hasCompleteBaselinePricing: false,
    baselineCapExUsd: null,
    optimizedCapExUsd: null,
    potentialSavingsUsd: null,
    totalEstimatedSavingsUsd: null,
    capexSavingsPercent: null,
    opportunitiesCount: 0,
    opportunities: [],
    generatedAt: new Date().toISOString()
  };
}

function analyzeDealValueEngineering(items, evalResults = {}, catalogData = null, chassisDir = null) {
  if (evalResults?.isMathClean === false || evalResults?.isGraphClean === false) {
    return _buildBlockedUnbuildableVeResult('INV-76 / HALT-VE1: Baseline BOM failed physical math or dependency checks.');
  }
  const workload = classifyWorkloadProfile(items, evalResults);
  const { baselineTotalUsd, hasCompleteBaselinePricing } = _sumBaselineBomCost(items, catalogData, chassisDir);
  const { opportunities, knownSavingsUsd, hasKnownSavings } = _runDealCheckers(items, evalResults, workload, catalogData, chassisDir);

  const potentialSavingsUsd = hasKnownSavings ? knownSavingsUsd : (opportunities.length > 0 ? null : 0);
  const effectiveBaseline = (hasCompleteBaselinePricing || baselineTotalUsd > 0) ? baselineTotalUsd : null;
  const optimizedTotalUsd = (effectiveBaseline !== null && potentialSavingsUsd !== null)
    ? Math.max(0, effectiveBaseline - potentialSavingsUsd)
    : effectiveBaseline;
  const capexSavingsPercent = (effectiveBaseline > 0 && potentialSavingsUsd !== null)
    ? ((potentialSavingsUsd / effectiveBaseline) * 100)
    : null;

  const profileName = workload.profile;
  const rationale = workload.traits?.length ? workload.traits.join('; ') : (workload.isUnknown ? 'No workload telemetry available' : 'Standard enterprise profile');
  const workloadProfile = { profileName, rationale };
  Object.defineProperty(workloadProfile, 'toString', { value: () => profileName, enumerable: false, configurable: true });

  return {
    profile: profileName,
    workloadProfile,
    workloadTraits: workload.traits,
    workloadDna: workload.workloadDna || null,
    hasQuotedPricing: items.some(it => typeof it.unitListPrice === 'number'),
    hasCompleteBaselinePricing,
    baselineCapExUsd: effectiveBaseline,
    optimizedCapExUsd: optimizedTotalUsd,
    potentialSavingsUsd,
    totalEstimatedSavingsUsd: potentialSavingsUsd,
    capexSavingsPercent,
    opportunitiesCount: opportunities.length,
    opportunities,
    generatedAt: new Date().toISOString()
  };
}

module.exports = {
  classifyWorkloadProfile,
  analyzeDealValueEngineering,
  evaluateDealOptimizations: analyzeDealValueEngineering
};
