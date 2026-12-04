/**
 * dashboard/src/services/topologyGraphBuilder.js
 *
 * Universal transformation service that constructs an interactive hierarchical mindmap
 * graph from BOQ evaluation results, multi-product configurations, conflict graphs,
 * and strategy matrix tiers.
 *
 * Supported Product Topologies:
 *   1. ProLiant Rack Servers (DL380, DL360, DL385, Gen11, Gen12)
 *   2. Synergy Composable Infrastructure (Synergy 12000 Frame -> Compute & VC Modules)
 *   3. Alletra / Nimble Storage Systems (Base Controller -> Drive Enclosures)
 *   4. StoreEver Tape Libraries (Base Module -> Expansion Drawers -> LTO Drives)
 *   5. Cray Supercomputing (GX5000 Rack -> Slingshot Nodes)
 *   6. Multi-Chassis / Multi-Node Solution Quotes (Cluster Nodes A/B/C)
 */

export const SUBSYSTEM_DEFS = [
  { id: 'COMPUTE', label: 'Compute & Sockets', icon: 'Cpu', color: 'emerald' },
  { id: 'MEMORY', label: 'Memory Channels', icon: 'Layers', color: 'purple' },
  { id: 'STORAGE', label: 'Storage & Controllers', icon: 'HardDrive', color: 'blue' },
  { id: 'PCIE_NETWORK', label: 'PCIe & Networking', icon: 'Network', color: 'cyan' },
  { id: 'POWER_THERMAL', label: 'Power & Thermal', icon: 'Zap', color: 'amber' },
  { id: 'SERVICES', label: 'Services & Care', icon: 'ShieldCheck', color: 'indigo' }
];

const PRODUCT_FAMILY_RULES = [
  { family: 'Synergy', pattern: /\b(?:synergy|vc\s*100gb|sy\s*480|sy\s*660|sy\s*100gb|f32)\b/i },
  { family: 'Alletra', pattern: /\b(?:alletra|nimble|storeonce|msa\d*)\b/i },
  { family: 'StoreEver', pattern: /\b(?:storeever|msl\d*|tape)\b/i },
  { family: 'Cray', pattern: /\b(?:cray|gx\s*\d{4}|slingshot)\b/i },
  { family: 'SAN', pattern: /\b(?:sn\s*\d{4}[a-z]?|storefabric|fibre\s+channel\s+switch|b-series|fc\s+switch)\b/i },
  { family: 'ProLiant', pattern: /\b(?:proliant|microserver|[dmrx]l\s*\d{3}[a-z]?)\b/i }
];

function _normalizeTopologyText(rawText) {
  return String(rawText || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

function _matchProductFamilyText(rawText) {
  const normalized = _normalizeTopologyText(rawText);
  if (!normalized) return null;
  for (const rule of PRODUCT_FAMILY_RULES) {
    if (rule.pattern.test(normalized)) return rule.family;
  }
  return null;
}

function _findItemBySku(items, value) {
  if (!value) return null;
  const sku = String(value).trim().toUpperCase();
  return items.find(item => item?.sku && String(item.sku).trim().toUpperCase() === sku);
}

function _findExplicitChassisItem(evalResults, items) {
  const chassisInfo = evalResults?.conflictGraph?.chassisInfo;
  return _findItemBySku(items, chassisInfo?.chassisSku)
    || _findItemBySku(items, chassisInfo?.baseSku)
    || _findItemBySku(items, evalResults?.chassis)
    || _findItemBySku(items, evalResults?.detectedChassis)
    || _findItemBySku(items, evalResults?.variations?.[0]?.baseChassisSku);
}

function _describeTopologyItem(item) {
  return [item?.sku, item?.description, item?.category].join(' ');
}

/**
 * Detect product family from explicit chassis info first, then BOM items.
 */
export function detectProductFamily(evalResults, items = []) {
  const itemList = Array.isArray(items) ? items : [];
  const chassisInfo = evalResults?.conflictGraph?.chassisInfo;
  const explicitItem = _findExplicitChassisItem(evalResults, itemList);
  const sources = [
    chassisInfo?.model,
    evalResults?.chassis,
    evalResults?.detectedChassis,
    _describeTopologyItem(explicitItem),
    chassisInfo?.formFactor,
    evalResults?.workloadDna?.detectedChassis,
    itemList.map(_describeTopologyItem).join(' ')
  ];
  for (const source of sources) {
    const family = _matchProductFamilyText(source);
    if (family) return family;
  }
  return 'ProLiant';
}

const SUBSYSTEM_PATTERNS = [
  { subsystem: 'SERVICES', regex: /service|support|care|tech care|complete care|installation|proactive|warranty|license/i },
  { subsystem: 'COMPUTE', regex: /processor|cpu|xeon|epyc|heatsink|cto\s+server|configure[\s-]+to[\s-]+order|base\s+chassis|compute\s+module/i },
  { subsystem: 'MEMORY', regex: /memory|dimm|ddr5|ddr4|rdimm|lrdimm|mrdimm|pc4|pc5|smart memory/i },
  { subsystem: 'PCIE_NETWORK', regex: /network|pcie|adapter|riser|gpu|ocp|ethernet|fibre channel|accelerator|virtual connect|transceiver/i },
  { subsystem: 'STORAGE', regex: /storage|drive|controller|ssd|nvme|hdd|smart array|tri-mode|storage battery|drive cage|cage|tape/i },
  { subsystem: 'POWER_THERMAL', regex: /power|psu|thermal|fan|power supply|lug kit|flex slot|cable|pdu|ambient|flm|power cord/i }
];

const CARE_PACK_SKU_RE = /^H[A-Z0-9]{4,}/i;

/**
 * Categorize a SKU item into one of the 6 canonical subsystem buckets.
 */
export function getSubsystemForSku(item) {
  const sku = String(item?.sku || '').trim();
  const cat = String(item?.category || '').toLowerCase();
  const sub = String(item?.subCategory || '').toLowerCase();
  const desc = String(item?.description || '').toLowerCase();
  const combined = `${cat} ${sub} ${desc}`;

  if (CARE_PACK_SKU_RE.test(sku) && !/hdd|ssd|nvme|cable|controller/i.test(combined)) {
    return 'SERVICES';
  }
  for (const entry of SUBSYSTEM_PATTERNS) {
    if (entry.regex.test(combined)) {
      return entry.subsystem;
    }
  }
  return 'COMPUTE';
}

/**
 * Identify distinct sub-products or modular chassis in the BOM (e.g. multi-node quotes or Synergy modules).
 */
export function identifySubProducts(items = [], productFamily = 'ProLiant') {
  const subProducts = [];

  // Group by base chassis / compute modules
  const chassisItems = items.filter(it => {
    if (!it || typeof it !== 'object') return false;
    const desc = String(it.description || '').toLowerCase();
    const cat = String(it.category || '').toLowerCase();
    return desc.includes('cto server') || desc.includes('base chassis') || desc.includes('compute module') || desc.includes('module') || desc.includes('enclosure') || cat.includes('chassis') || cat.includes('base');
  });

  if (chassisItems.length > 1) {
    chassisItems.forEach((ch, idx) => {
      subProducts.push({
        id: `subprod-${ch.sku || idx}-${idx}`,
        sku: ch.sku || `MODULE-${idx + 1}`,
        name: ch.description || ch.sku || `Chassis Node ${idx + 1}`,
        quantity: ch.quantity || 1,
        type: 'SUB_PRODUCT_MODULE'
      });
    });
  }

  return subProducts;
}

const FAMILY_CHASSIS_LABELS = {
  Synergy: 'HPE Synergy 12000 Composable Frame Solution',
  Alletra: 'HPE Alletra Storage System (Base Controller Array)',
  StoreEver: 'HPE StoreEver MSL3040 Tape Library System',
  Cray: 'HPE Cray Supercomputing GX5000 Rack',
  SAN: 'HPE StoreFabric SN3600B Fibre Channel Switch'
};

function resolveChassisDisplayName(productFamily, resolvedModel, evalResults) {
  if (FAMILY_CHASSIS_LABELS[productFamily]) {
    return resolvedModel || FAMILY_CHASSIS_LABELS[productFamily];
  }
  const cleanModel = resolvedModel ? String(resolvedModel).replace(/_/g, ' ') : null;
  if (cleanModel) {
    return /^hpe\b/i.test(cleanModel) ? cleanModel : `HPE ProLiant ${cleanModel}`;
  }
  const formFactor = evalResults.conflictGraph?.chassisInfo?.formFactor;
  return formFactor ? `HPE Evaluated Platform (${formFactor})` : 'HPE Server Chassis (CTO Base)';
}

function resolveChassisBaseSku(evalResults, firstChassisItem, productFamily) {
  const chassisInfo = evalResults.conflictGraph?.chassisInfo;
  return chassisInfo?.chassisSku
    || chassisInfo?.baseSku
    || firstChassisItem?.sku
    || evalResults.chassis
    || evalResults.detectedChassis
    || evalResults.variations?.[0]?.baseChassisSku
    || evalResults.workloadDna?.detectedChassis
    || (productFamily === 'Synergy' ? 'SY12000-FRAME' : 'UNKNOWN_BASE_SKU');
}

function _findFamilyChassisItem(items, productFamily, explicitModel) {
  const candidates = items.filter(item => item &&
    /cto\b|chassis|server|switch|library|array/i.test(_describeTopologyItem(item) + ' ' + (item.subCategory || ''))
  );
  const familyCandidates = candidates.filter(item => _matchProductFamilyText(_describeTopologyItem(item)) === productFamily);
  const modelText = _normalizeTopologyText(explicitModel);
  const modelMatch = modelText && familyCandidates.find(item => _normalizeTopologyText(item.description).includes(modelText));
  if (modelMatch) return modelMatch;
  const neutralCandidate = candidates.find(item => !_matchProductFamilyText(_describeTopologyItem(item)));
  return neutralCandidate || familyCandidates[0];
}

function resolveRootAndSubProducts(evalResults, rawItems, productFamily) {
  const subProducts = identifySubProducts(rawItems, productFamily);
  const explicitModel = evalResults.conflictGraph?.chassisInfo?.model || evalResults.chassis || evalResults.detectedChassis;
  const firstChassisItem = _findExplicitChassisItem(evalResults, rawItems)
    || _findFamilyChassisItem(rawItems, productFamily, explicitModel);
  const chassisSku = resolveChassisBaseSku(evalResults, firstChassisItem, productFamily);
  const resolvedModel = explicitModel || firstChassisItem?.description || null;
  const chassisName = resolveChassisDisplayName(productFamily, resolvedModel, evalResults);
  const formFactor = evalResults.conflictGraph?.chassisInfo?.formFactor || (productFamily === 'Synergy' ? '10U Frame' : 'Evaluated Base');
  const nodeQuantity = evalResults.serverCount || evalResults.nodeCount || evalResults.configurationContext?.multiplier || evalResults.preflightData?.ctoNodeMultiplier || 1;
  const rootNode = {
    id: 'node-chassis-root',
    type: 'CHASSIS_ROOT',
    sku: chassisSku,
    label: chassisName,
    formFactor,
    subsystem: 'ROOT',
    productFamily,
    status: 'VALID',
    category: 'Solution Root Enclosure',
    quantity: nodeQuantity,
    details: {
      productFamily,
      formFactor,
      maxSockets: evalResults.conflictGraph?.chassisInfo?.maxSockets || 2,
      maxDimms: evalResults.conflictGraph?.chassisInfo?.maxDimms || 32,
      maxPcieSlots: evalResults.totalPcieSlotsAvailable || 8,
      detectedTdp: evalResults.maxCpuTdpWatts || 0,
      subProductsCount: subProducts.length
    }
  };

  return { rootNode, subProducts };
}

function _isSkuItemAmbiguous(item, evalResults) {
  if (item.isAmbiguous || item.needsHumanClarification || item.category === 'Unknown') {
    return true;
  }
  if (evalResults.unclassifiedSkus?.includes(item.sku)) {
    return true;
  }
  return Boolean(
    evalResults.errors?.some(
      e => typeof e === 'string' && e.includes(item.sku) && (e.includes('ambiguous') || e.includes('unknown'))
    )
  );
}

function _parseNullableItemPrice(item) {
  const rawUnitPrice = item.unitPriceUsd ?? item.price ?? null;
  if (rawUnitPrice === null || rawUnitPrice === undefined || rawUnitPrice === '') return null;
  const num = Number(rawUnitPrice);
  return Number.isFinite(num) ? num : null;
}

function _buildSkuNode(item, idx, subsystem, productFamily, status, isAmbiguous) {
  const quantity = Number(item.quantity || item.qty || 1);
  const unitPriceUsd = _parseNullableItemPrice(item);
  const extendedPriceUsd = Number.isFinite(item.extendedPriceUsd)
    ? item.extendedPriceUsd
    : (unitPriceUsd !== null ? quantity * unitPriceUsd : null);
  return {
    id: `node-sku-${item.sku || idx}-${idx}`,
    type: 'SKU_ITEM',
    sku: item.sku || `ITEM-${idx + 1}`,
    label: item.description || item.sku || 'Server Component',
    category: item.category || 'Hardware',
    subCategory: item.subCategory || '',
    quantity,
    unitPriceUsd,
    extendedPriceUsd,
    subsystem,
    productFamily,
    status,
    optionType: item.optionType || 'CTO',
    rationale: item.rationale || item.rule || (isAmbiguous ? 'Requires Human-in-the-Loop review & classification.' : null)
  };
}

function populateTopologySkuNodes(activeItems, evalResults, productFamily, nodes, edges, fixes, ambiguities) {
  activeItems.forEach((item, idx) => {
    const subsystem = getSubsystemForSku(item);
    const isFixInjected = Boolean(item.isFixInjected || item.isResolved || item.rule?.includes('CLIC'));
    const isAmbiguous = _isSkuItemAmbiguous(item, evalResults);

    let status = 'VALID';
    if (isAmbiguous) {
      status = 'NEEDS_HUMAN_CLARIFICATION';
    } else if (isFixInjected) {
      status = 'FIX_APPLIED';
    }

    const skuNode = _buildSkuNode(item, idx, subsystem, productFamily, status, isAmbiguous);
    nodes.push(skuNode);

    if (isFixInjected) fixes.push(skuNode);
    if (isAmbiguous) ambiguities.push(skuNode);

    edges.push({
      id: `edge-${subsystem}-to-${skuNode.id}`,
      source: `node-sub-${subsystem}`,
      target: skuNode.id,
      type: 'COMPONENT_LINK',
      status
    });
  });
}

function _shouldFlagMemoryBalanceGap(evalResults, errors) {
  const hasDimms = Number(evalResults.memoryCount || 0) > 0;
  return (evalResults.isBalancedChannel === false && hasDimms)
    || errors.some(e => typeof e === 'string' && (e.toLowerCase().includes('memory') || e.toLowerCase().includes('dimm')));
}

function detectTopologyBaselineGaps(evalResults, nodes, edges, gaps) {
  const errors = evalResults.errors || [];
  const missingDeps = evalResults.missingDependencies || [];

  if (evalResults.hasHighPerfFans === false || errors.some(e => typeof e === 'string' && e.toLowerCase().includes('fan'))) {
    const gapNode = {
      id: 'gap-thermal-fans',
      type: 'GAP_MISSING',
      subsystem: 'COMPUTE',
      sku: 'P69728-B21/P67000-B21',
      label: 'Missing High-Performance Fan Kit',
      reason: `Processors exceed 300W TDP (${evalResults.maxCpuTdpWatts || 350}W detected). Standard fans will cause thermal throttling.`,
      severity: 'CRITICAL',
      status: 'GAP_MISSING',
      suggestedFix: 'HPE DL380 Gen12 High Performance Fan Kit',
      category: 'Thermal Subsystem'
    };
    nodes.push(gapNode);
    gaps.push(gapNode);
    edges.push({
      id: 'edge-gap-thermal-fans',
      source: 'node-sub-COMPUTE',
      target: gapNode.id,
      type: 'DEPENDENCY_GAP',
      status: 'GAP_MISSING'
    });
  }

  if (_shouldFlagMemoryBalanceGap(evalResults, errors)) {
    const gapNode = {
      id: 'gap-memory-balance',
      type: 'GAP_MISSING',
      subsystem: 'MEMORY',
      sku: 'DIMM-SYMMETRY',
      label: 'Unbalanced Memory Channel Population',
      reason: `${evalResults.memoryCount || 0} DIMMs populated across sockets. Requires 8 or 16 DIMMs per CPU for 100% bus bandwidth.`,
      severity: 'WARNING',
      status: 'GAP_MISSING',
      suggestedFix: 'Populate DIMMs in multiples of 8 per socket (1DPC)',
      category: 'Memory Subsystem'
    };
    nodes.push(gapNode);
    gaps.push(gapNode);
    edges.push({
      id: 'edge-gap-memory-balance',
      source: 'node-sub-MEMORY',
      target: gapNode.id,
      type: 'DEPENDENCY_GAP',
      status: 'GAP_MISSING'
    });
  }

  if (evalResults.hasSmartBattery === false && evalResults.hasStorageController === true) {
    const gapNode = {
      id: 'gap-storage-battery',
      type: 'GAP_MISSING',
      subsystem: 'STORAGE',
      sku: 'P01366-B21 / P02377-B21',
      label: 'Missing Smart Storage Hybrid Battery / Capacitor',
      reason: 'Tri-Mode / MR Storage Controller is selected with Write-Back Cache, but no battery backup capacitor is present in BOM.',
      severity: 'CRITICAL',
      status: 'GAP_MISSING',
      suggestedFix: 'HPE 96W Smart Storage Battery (145mm Cable) Kit',
      category: 'Storage Controllers'
    };
    nodes.push(gapNode);
    gaps.push(gapNode);
    edges.push({
      id: 'edge-gap-storage-battery',
      source: 'node-sub-STORAGE',
      target: gapNode.id,
      type: 'DEPENDENCY_GAP',
      status: 'GAP_MISSING'
    });
  }

  if (evalResults.hasDcPowerSupply === true && evalResults.hasDcLugKit === false) {
    const gapNode = {
      id: 'gap-power-dc-lug',
      type: 'GAP_MISSING',
      subsystem: 'POWER_THERMAL',
      sku: '800W-DC-LUG-KIT',
      label: 'Missing -48VDC Power Supply Cable Lug Kit',
      reason: 'DC Flex Slot Power Supplies selected without mandatory terminal lug cable connection kit.',
      severity: 'CRITICAL',
      status: 'GAP_MISSING',
      suggestedFix: 'HPE DC Power Cable Lug Kit',
      category: 'Power Infrastructure'
    };
    nodes.push(gapNode);
    gaps.push(gapNode);
    edges.push({
      id: 'edge-gap-power-dc-lug',
      source: 'node-sub-POWER_THERMAL',
      target: gapNode.id,
      type: 'DEPENDENCY_GAP',
      status: 'GAP_MISSING'
    });
  }

  _appendMissingDependencyGaps(missingDeps, nodes, edges, gaps);
}

function _resolveGapLabel(dep) {
  if (typeof dep === 'string') return dep;
  if (dep && typeof dep === 'object') {
    return dep.description || dep.name || dep.text || dep.rule || dep.message || dep.sku || 'Missing Mandatory Dependency';
  }
  return 'Missing Mandatory Dependency';
}

function _resolveGapReason(dep) {
  if (!dep || typeof dep !== 'object') return 'Required companion SKU missing from customer quote.';
  return dep.reasoning || dep.reason || dep.detail || 'Required companion SKU missing from customer quote.';
}

function _appendMissingDependencyGaps(missingDeps, nodes, edges, gaps) {
  missingDeps.forEach((dep, idx) => {
    const label = _resolveGapLabel(dep);
    const reason = _resolveGapReason(dep);
    const gapNode = {
      id: `gap-eval-dep-${idx}`,
      type: 'GAP_MISSING',
      subsystem: getSubsystemForSku({ sku: dep?.sku, description: label, category: dep?.category || dep?.rule }),
      sku: dep?.sku || 'DEPENDENCY-GAP',
      label,
      reason,
      severity: 'CRITICAL',
      status: 'GAP_MISSING',
      suggestedFix: dep?.suggestedSku || dep?.sku || 'Auto-inject mandatory SKU',
      category: 'Aspect Rule Check'
    };
    nodes.push(gapNode);
    gaps.push(gapNode);
    edges.push({
      id: `edge-gap-dep-${idx}`,
      source: `node-sub-${gapNode.subsystem}`,
      target: gapNode.id,
      type: 'DEPENDENCY_GAP',
      status: 'GAP_MISSING'
    });
  });
}

function computeTopologyStatsAndDiagnostics(nodes, edges, gaps, fixes, ambiguities, rootNode, subProducts, productFamily, startTime) {
  SUBSYSTEM_DEFS.forEach(sub => {
    const hub = nodes.find(n => n.id === `node-sub-${sub.id}`);
    if (hub) {
      hub.itemCount = nodes.filter(n => n.subsystem === sub.id && n.type !== 'SUBSYSTEM_HUB').length;
      hub.hasGaps = nodes.some(n => n.subsystem === sub.id && n.type === 'GAP_MISSING');
    }
  });

  const validCount = nodes.filter(n => n.status === 'VALID' && n.type === 'SKU_ITEM').length;
  const gapCount = gaps.length;
  const fixCount = fixes.length;
  const skuCount = validCount + fixCount + ambiguities.length;
  const denom = skuCount + gapCount;
  const completenessScore = denom === 0
    ? 0
    : (gapCount === 0 && ambiguities.length === 0
      ? 100
      : Math.max(0, Math.round(((validCount + fixCount) / denom) * 100)));
  const renderLatencyMs = Date.now() - startTime;

  return {
    rootNode,
    subProducts,
    nodes,
    edges,
    gaps,
    fixes,
    ambiguities,
    stats: {
      totalNodes: nodes.length,
      skuCount,
      validCount,
      gapCount,
      fixCount,
      ambiguityCount: ambiguities.length,
      isBuildable: gapCount === 0 && ambiguities.length === 0,
      subsystemsCount: SUBSYSTEM_DEFS.length
    },
    diagnostics: {
      renderLatencyMs,
      productFamily,
      subProductsCount: subProducts.length,
      totalSkusMapped: validCount + fixCount,
      completenessScore,
      validationTimestamp: new Date().toISOString()
    }
  };
}

/**
 * Build the topology graph for a specific rank or baseline.
 *
 * @param {object} evalResults Normalized evalResults object
 * @param {string|number} selectedRank 'BASELINE' or 1, 2, 3, 4, 5
 * @returns {object} { rootNode, subProducts: [], nodes: [], edges: [], gaps: [], fixes: [], stats: {}, diagnostics: {} }
 */
export function buildTopologyGraph(evalResults, selectedRank = 'BASELINE') {
  const startTime = Date.now();

  if (!evalResults) {
    return {
      rootNode: null,
      subProducts: [],
      nodes: [],
      edges: [],
      gaps: [],
      fixes: [],
      stats: { totalNodes: 0, validCount: 0, gapCount: 0, fixCount: 0, isBuildable: false },
      diagnostics: { renderLatencyMs: 0, productFamily: 'ProLiant', subProductsCount: 0 }
    };
  }

  const nodes = [];
  const edges = [];
  const gaps = [];
  const fixes = [];
  const ambiguities = [];
  const rawItems = evalResults.items?.length
    ? evalResults.items
    : evalResults.bomItems?.length
    ? evalResults.bomItems
    : (evalResults.variations && Array.isArray(evalResults.variations))
    ? evalResults.variations.flatMap(v => v.items || [])
    : (evalResults.configVariations && Array.isArray(evalResults.configVariations))
    ? evalResults.configVariations.flatMap(v => v.items || [])
    : (evalResults.rawVariations && Array.isArray(evalResults.rawVariations))
    ? evalResults.rawVariations.flatMap(v => v.items || [])
    : [];

  const productFamily = detectProductFamily(evalResults, rawItems);

  // 1. Identify Solution / Chassis Root Node
  const { rootNode, subProducts } = resolveRootAndSubProducts(evalResults, rawItems, productFamily);
  nodes.push(rootNode);

  // 2. Add Sub-Product Module Nodes if Composable / Multi-Node Solution
  if (subProducts.length > 0) {
    subProducts.forEach(sp => {
      const spNode = {
        id: sp.id,
        type: 'SUB_PRODUCT_MODULE',
        sku: sp.sku,
        label: sp.name,
        subsystem: 'ROOT',
        productFamily,
        status: 'VALID',
        category: 'Sub-Product Assembly',
        quantity: sp.quantity
      };
      nodes.push(spNode);
      edges.push({
        id: `edge-root-to-${sp.id}`,
        source: rootNode.id,
        target: sp.id,
        type: 'MODULE_BAY_LINK',
        status: 'VALID'
      });
    });
  }

  // 3. Create Subsystem Hub Nodes
  SUBSYSTEM_DEFS.forEach(sub => {
    const subNode = {
      id: `node-sub-${sub.id}`,
      type: 'SUBSYSTEM_HUB',
      subsystem: sub.id,
      label: sub.label,
      icon: sub.icon,
      color: sub.color,
      productFamily,
      status: 'VALID',
      sku: '',
      itemCount: 0
    };
    nodes.push(subNode);

    edges.push({
      id: `edge-root-to-${sub.id}`,
      source: rootNode.id,
      target: subNode.id,
      type: 'BUS_LINK',
      status: 'VALID'
    });
  });

  // 4. Collect active items based on selected rank
  let activeItems = [];
  if (selectedRank === 'BASELINE' || !evalResults.rankedSolutions) {
    activeItems = [...rawItems];
  } else {
    const tier = (evalResults.rankedSolutions || []).find(r => String(r.rank) === String(selectedRank));
    activeItems = (tier && tier.items && tier.items.length > 0) ? [...tier.items] : [...rawItems];
  }

  // 5. Populate SKU Nodes
  populateTopologySkuNodes(activeItems, evalResults, productFamily, nodes, edges, fixes, ambiguities);

  // 6. Detect Gaps / Missing Mandatory Hardware (when in BASELINE mode)
  if (selectedRank === 'BASELINE') {
    detectTopologyBaselineGaps(evalResults, nodes, edges, gaps);
  }

  return computeTopologyStatsAndDiagnostics(nodes, edges, gaps, fixes, ambiguities, rootNode, subProducts, productFamily, startTime);
}
