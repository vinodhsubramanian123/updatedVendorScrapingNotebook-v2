'use strict';
/**
 * scripts/lib/vendor_bom_verifier.js
 *
 * Post-Build Vendor Partner Portal BOM Re-Ingestion & Bi-Directional Cross-Verification Engine:
 * 1. Parses official Vendor Partner Portal BOM (Excel/CSV/JSON/CLIC export).
 * 2. Cross-verifies Vendor BOM against proposed Rank solution (Rank 1 to 5).
 * 3. Identifies deltas:
 *    - ADDED_BY_VENDOR (New SKUs auto-inserted by HPE portal)
 *    - REMOVED_BY_VENDOR (SKUs dropped by HPE portal)
 *    - PRICE_DELTA (List price variance)
 *    - UNCATALOGED_SKU (SKUs not present in local scraped catalog JSON)
 * 4. Triggers closed-loop delta learning & flags fresh CDP scraping when uncataloged SKUs are found.
 */

const fs = require('fs');
const path = require('path');
const { parseAndConsolidateBOQDetailed } = require('./boq_evaluator.js');
const { processPortalFeedback } = require('../feedback/feedback_loop.js');
const { isValidHpeSKU, cleanBaseSKU } = require('../catalog/sku.js');
const { normalizeSku } = require('./portal_receipt');
const {
  parseClicAdviceWorkbook,
  crossCheckClicAdviceAgainstBom,
  auditPlacementOwnership,
  summarizeSplitPricingIntegrity
} = require('./reconciliation_auditors.js');

function _loadCatalogFileIntoMaps(jsonPath, catalogSkus, catalogPriceMap) {
  if (!fs.existsSync(jsonPath)) return;
  try {
    const cat = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
    (cat.entries || []).forEach(entry => {
      (entry.skus || []).forEach(s => {
        const sku = s['Product #'] || s.sku;
        if (!sku) return;
        const exact = normalizeSku(sku);
        catalogSkus.add(exact);
        const price = parseFloat(String(s['Unit Price (USD)'] || s['Price (USD)'] || '0').replace(/[^0-9.]/g, '')) || 0;
        if (!catalogPriceMap.has(exact) || price > 0) catalogPriceMap.set(exact, price);
      });
    });
  } catch (_) {
    const _logger = require('../system/pipeline_logger.js');
    _logger.warn('ERROR', 'vendor_bom_verifier.js', _);
  }
}

function loadCatalogSkusAndPrices(chassisDir) {
  const chassisPrefix = path.basename(chassisDir || '');
  const catalogSkus = new Set();
  const catalogPriceMap = new Map();
  if (chassisDir) {
    _loadCatalogFileIntoMaps(path.join(chassisDir, `${chassisPrefix}_Catalog.json`), catalogSkus, catalogPriceMap);
    _loadCatalogFileIntoMaps(path.join(chassisDir, `${chassisPrefix}_Services.json`), catalogSkus, catalogPriceMap);
  }
  return { catalogSkus, catalogPriceMap };
}

function _parseItemUnitPrice(it, qty) {
  const rawPrice = it.unitPriceUsd ?? it.price ?? it['Unit Price (USD)'];
  const priceText = String(rawPrice ?? '').trim();
  const unitPrice = /^(?:USD\s*|\$)?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/i.test(priceText)
    ? Number(priceText.replace(/^(?:USD\s*|\$)/i, '').replace(/,/g, '')) : NaN;
  const pricingComplete = Number.isFinite(unitPrice) && (unitPrice > 0 || (unitPrice === 0 && it.isConfirmedZeroPrice === true));
  const knownExtendedPriceUsd = pricingComplete ? qty * unitPrice : 0;
  return { unitPrice, pricingComplete, knownExtendedPriceUsd };
}

function _buildItemIdentity(it, exact) {
  const multiplier = it.configurationMultiplier ?? 1;
  if (!Number.isSafeInteger(Number(multiplier)) || Number(multiplier) <= 0) {
    throw new Error('BOM audit requires a positive integer configuration multiplier.');
  }
  return JSON.stringify([
    exact, it.configurationId || null, it.configurationName || it.configName || null,
    it.ownerId || null, it.parentId || null, it.subParentId || null,
    it.quantityScope || 'configuration', Number(multiplier),
    it.quantityBasis || 'base', Boolean(it.isClusterPreMultiplied)
  ]);
}

function aggregateItemQuantities(items) {
  const map = new Map();
  for (const it of items) {
    const rawSku = String(it.sku || it['Product #'] || '').trim();
    const exact = normalizeSku(rawSku);
    const rawQuantity = it.quantity ?? it.qty;
    const qty = Number(rawQuantity);
    if (!exact || !['number', 'string'].includes(typeof rawQuantity) || !Number.isSafeInteger(qty) || qty <= 0) {
      throw new Error('BOM audit requires a SKU and positive integer quantity for every row.');
    }
    const identity = _buildItemIdentity(it, exact);
    const { unitPrice, pricingComplete, knownExtendedPriceUsd } = _parseItemUnitPrice(it, qty);
    const existing = map.get(identity);
    if (existing) {
      existing.quantity += qty;
      if (!Number.isSafeInteger(existing.quantity)) throw new Error('BOM audit aggregate quantity exceeds the safe integer range.');
      existing.rawRows.push(it);
      if (!existing.description && it.description) existing.description = it.description;
      existing.knownExtendedPriceUsd += knownExtendedPriceUsd;
      existing.pricingComplete = existing.pricingComplete && pricingComplete && Number.isFinite(existing.knownExtendedPriceUsd);
      existing.unitPriceUsd = existing.pricingComplete ? existing.knownExtendedPriceUsd / existing.quantity : null;
    } else {
      map.set(identity, {
        sku: exact,
        rawSku,
        quantity: qty,
        description: it.description || '',
        unitPriceUsd: pricingComplete && Number.isFinite(knownExtendedPriceUsd) ? unitPrice : null,
        pricingComplete: pricingComplete && Number.isFinite(knownExtendedPriceUsd),
        knownExtendedPriceUsd,
        rawRows: [it]
      });
    }
  }
  return map;
}

function _classifySingleVendorItem(vItem, catalogSkus, catalogPriceMap, state) {
  const rawSku = String(vItem.sku || vItem['Product #'] || '').trim();
  const clean = cleanBaseSKU(rawSku);
  if (!clean) return;
  const exact = normalizeSku(rawSku);
  state.vendorSkuSet.add(exact);

  const inCatalog = catalogSkus.has(exact);
  const validFormat = isValidHpeSKU(rawSku) || isValidHpeSKU(clean);

  if (!validFormat) {
    state.invalidFormatSkus.push({
      sku: rawSku,
      quantity: Number(vItem.quantity ?? vItem.qty ?? 1),
      description: vItem.description || '',
      reason: 'Unrecognized SKU format; potential typo or non-HPE part number.'
    });
  }

  if (!inCatalog) {
    state.uncatalogedSkus.push({
      sku: rawSku,
      cleanSku: clean,
      quantity: Number(vItem.quantity ?? vItem.qty ?? 1),
      description: vItem.description || '',
      reason: catalogSkus.size === 0
        ? 'Catalog data missing or empty; SKU cannot be certified.'
        : 'SKU present in Vendor quote but missing from local scraped catalog.'
    });
  } else {
    const catalogPrice = catalogPriceMap.get(exact) || 0;
    state.catalogMatchedSkus.push({
      sku: rawSku,
      cleanSku: clean,
      quantity: Number(vItem.quantity ?? vItem.qty ?? 1),
      description: vItem.description || '',
      catalogPriceUsd: catalogPrice
    });
  }
}

function _compareItemWithProposed(identity, vItem, pItem, catalogSkus, discrepancies) {
  const inCatalog = catalogSkus.has(vItem.sku);
  if (!inCatalog) {
    discrepancies.uncatalogedSkus.push({
      sku: vItem.rawSku,
      scopeIdentity: identity,
      quantity: vItem.quantity,
      description: vItem.description,
      reason: catalogSkus.size === 0
        ? 'Catalog data missing or empty; SKU cannot be certified.'
        : 'SKU present in Vendor Portal BOM but missing from local scraped catalog JSON.'
    });
  }

  if (!pItem) {
    discrepancies.addedByVendor.push({
      sku: vItem.rawSku,
      scopeIdentity: identity,
      quantity: vItem.quantity,
      description: vItem.description,
      reason: 'Vendor quote contains a scoped line absent from the proposed manifest; insertion origin is unverified.'
    });
    return;
  }

  _compareScopedCommercialTerms(identity, vItem, pItem, discrepancies);
}

function _compareScopedCommercialTerms(identity, vItem, pItem, discrepancies) {
  const qtyDiff = vItem.quantity - pItem.quantity;
  const vPrice = vItem.unitPriceUsd;
  const pPrice = pItem.unitPriceUsd;
  const pricingComplete = vItem.pricingComplete && pItem.pricingComplete;
  if (!pricingComplete) {
    discrepancies.pricingGaps.push({
      sku: vItem.rawSku,
      scopeIdentity: identity,
      proposedQty: pItem.quantity,
      vendorQty: vItem.quantity,
      vendorPriceKnown: vItem.pricingComplete,
      proposedPriceKnown: pItem.pricingComplete,
      reason: 'Missing, malformed or unconfirmed-zero quote price; catalog prices do not prove commercial parity.'
    });
  }

  const priceDiff = Math.abs(vPrice - pPrice);
  const hasPriceDelta = pricingComplete && (priceDiff > 0.01 ||
    (qtyDiff === 0 && Math.abs(vItem.knownExtendedPriceUsd - pItem.knownExtendedPriceUsd) > 0.01));

  if (hasPriceDelta) {
    discrepancies.priceDeltas.push({
      sku: vItem.rawSku,
      scopeIdentity: identity,
      proposedQty: pItem.quantity,
      vendorQty: vItem.quantity,
      proposedPriceUsd: pPrice,
      vendorPriceUsd: vPrice,
      priceDeltaUsd: vPrice - pPrice,
      percentChange: pPrice === 0 ? null : (((vPrice - pPrice) / pPrice) * 100).toFixed(2) + '%'
    });
  }

  if (qtyDiff !== 0) {
    discrepancies.quantityDeltas.push({
      sku: vItem.rawSku,
      scopeIdentity: identity,
      proposedQty: pItem.quantity,
      vendorQty: vItem.quantity,
      qtyDelta: qtyDiff,
      qtyDiff,
      reason: `Quantity mismatch: Proposed has ${pItem.quantity}, but Vendor quote has ${vItem.quantity}.`
    });
  }

  if (qtyDiff === 0 && pricingComplete && !hasPriceDelta) {
    discrepancies.exactMatches.push({
      sku: vItem.rawSku,
      scopeIdentity: identity,
      proposedQty: pItem.quantity,
      vendorQty: vItem.quantity,
      qtyMatch: true,
      descriptionMatch: Boolean(pItem.description) && String(pItem.description).trim() === String(vItem.description).trim()
    });
  }
}

function _quarantineAddedVendorItems(addedByVendor, chassisDir) {
  const quarantinedObservations = [];
  const observationErrors = [];
  if (!addedByVendor || addedByVendor.length === 0) {
    return { quarantinedObservations, observationErrors };
  }
  const { isBaseChassis } = require('../catalog/product_meta.js');
  addedByVendor.forEach(added => {
    try {
      if (isBaseChassis(added.description || '')) return;
      const feedbackMsg = `Unverified vendor observation: SKU ${added.sku} (Qty ${added.quantity}) is absent from the proposed scoped manifest: ${added.description}`;
      const observation = processPortalFeedback(feedbackMsg, chassisDir);
      if (observation.governanceStatus === 'QUARANTINED') {
        quarantinedObservations.push(observation.quarantineId);
      } else {
        observationErrors.push({ sku: added.sku, reasons: observation.rejectionReasons || ['Observation was not quarantined'] });
      }
    } catch (error) {
      observationErrors.push({ sku: added.sku, reasons: [error.message] });
      const _logger = require('../system/pipeline_logger.js');
      _logger.warn('Failed to quarantine vendor observation', { error: error.message, sku: added.sku });
    }
  });
  return { quarantinedObservations, observationErrors };
}

/**
 * Truthful single-file audit that does NOT invent comparison discrepancies (addedByVendor/removedByVendor)
 * and does NOT send items to feedback quarantine.
 *
 * @param {string|Array<object>} vendorBomInput File path or raw array of vendor items
 * @param {string} chassisDir Target chassis catalog directory
 * @param {object} [options]
 * @returns {object} Audit report with catalog membership, valid format, and uncataloged analysis
 */
function _loadVendorBomInput(vendorBomInput, emptyMessage) {
  let vendorItems = [];
  let clicStatusSummary = null;
  if (typeof vendorBomInput === 'string' && fs.existsSync(vendorBomInput)) {
    const rawContent = fs.readFileSync(vendorBomInput, 'utf-8');
    const parsedVendor = parseAndConsolidateBOQDetailed(rawContent, vendorBomInput);
    vendorItems = parsedVendor.items;
    clicStatusSummary = parsedVendor.clicStatusSummary || null;
  } else if (Array.isArray(vendorBomInput)) {
    vendorItems = vendorBomInput;
  } else {
    throw new Error('Invalid Vendor BOM input. Must be a valid file path or item array.');
  }
  if (vendorItems.length === 0) {
    throw new Error(emptyMessage);
  }
  return { vendorItems, clicStatusSummary };
}

function auditSingleVendorBOM(vendorBomInput, chassisDir, _options = {}) {
  const { vendorItems, clicStatusSummary } = _loadVendorBomInput(vendorBomInput, 'Vendor BOM input contains zero items.');
  const auditedItems = aggregateItemQuantities(vendorItems); // Reject malformed rows; do not silently omit them.
  const pricingGaps = [...auditedItems].filter(([, item]) => !item.pricingComplete).map(([identity, item]) => ({
    sku: item.rawSku, scopeIdentity: identity, reason: 'Quote price is missing, malformed or an unconfirmed zero.'
  }));

  const chassisPrefix = path.basename(chassisDir || '');
  const { catalogSkus, catalogPriceMap } = loadCatalogSkusAndPrices(chassisDir);

  const state = {
    uncatalogedSkus: [],
    catalogMatchedSkus: [],
    invalidFormatSkus: [],
    vendorSkuSet: new Set()
  };

  vendorItems.forEach(vItem => _classifySingleVendorItem(vItem, catalogSkus, catalogPriceMap, state));

  const { uncatalogedSkus, catalogMatchedSkus, invalidFormatSkus, vendorSkuSet } = state;
  const requiresFreshScrape = catalogSkus.size === 0 || uncatalogedSkus.length > 0;

  return {
    chassisModel: chassisPrefix || 'Unknown_Chassis',
    isSingleFileAudit: true,
    isTwoBaselineComparison: false,
    totalVendorSkus: vendorItems.length,
    totalUniqueSkus: vendorSkuSet.size,
    catalogSkuCount: catalogSkus.size,
    catalogMissing: catalogSkus.size === 0,
    isCatalogClean: catalogSkus.size > 0 && uncatalogedSkus.length === 0,
    requiresFreshScrape,
    clicStatusSummary,
    portalValidationStatus: clicStatusSummary?.status || 'PORTAL VALIDATION PENDING',
    is100PercentMatch: false,
    hasDiscrepancies: uncatalogedSkus.length > 0 || invalidFormatSkus.length > 0 || pricingGaps.length > 0,
    pricingComplete: pricingGaps.length === 0,
    quarantinedObservationCount: 0,
    quarantinedObservationIds: [],
    uncatalogedSkus,
    catalogMatchedSkus,
    invalidFormatSkus,
    discrepancies: {
      addedByVendor: [],
      removedByVendor: [],
      priceDeltas: [],
      pricingGaps,
      quantityDeltas: [],
      uncatalogedSkus,
      exactMatches: []
    },
    verificationTimestamp: new Date().toISOString()
  };
}

/**
 * Cross-verify uploaded Vendor Partner Portal BOM against proposed solution rank.
 * @param {string|Array<object>} vendorBomInput File path or raw array of vendor items
 * @param {object} proposedRankSolution Target rank object from evalResults (e.g. Rank 1)
 * @param {string} chassisDir Target chassis catalog directory
 * @param {object} [options]
 * @returns {object} Audit report & discrepancy analysis
 */
function _collectVendorProposedDiscrepancies(vendorAgg, proposedAgg, catalogSkus) {
  const discrepancies = {
    addedByVendor: [],
    removedByVendor: [],
    priceDeltas: [],
    pricingGaps: [],
    quantityDeltas: [],
    uncatalogedSkus: [],
    exactMatches: []
  };
  for (const [identity, vItem] of vendorAgg) {
    _compareItemWithProposed(identity, vItem, proposedAgg.get(identity), catalogSkus, discrepancies);
  }
  for (const [identity, pItem] of proposedAgg) {
    if (!vendorAgg.has(identity)) {
      discrepancies.removedByVendor.push({
        sku: pItem.rawSku,
        scopeIdentity: identity,
        quantity: pItem.quantity,
        description: pItem.description,
        reason: 'Proposed scoped line is absent from the vendor quote; removal origin is unverified.'
      });
    }
  }
  return discrepancies;
}

function _buildVendorAuditReport({ chassisDir, proposedRankSolution, vendorItems, proposedItems, vendorAgg, proposedAgg, discrepancies, clicStatusSummary, quarantinedObservations, observationErrors }) {
  const hasDiscrepancies = discrepancies.addedByVendor.length > 0 ||
    discrepancies.removedByVendor.length > 0 ||
    discrepancies.uncatalogedSkus.length > 0 ||
    discrepancies.priceDeltas.length > 0 ||
    discrepancies.pricingGaps.length > 0 ||
    discrepancies.quantityDeltas.length > 0;

  const { pricingComplete, netCapexDelta } = _summarizeReconciliationPrices(vendorAgg, proposedAgg);
  return {
    chassisModel: path.basename(chassisDir || ''),
    proposedRank: proposedRankSolution?.rank || 1,
    totalVendorSkus: vendorItems.length,
    totalProposedSkus: proposedItems.length,
    isTwoBaselineComparison: true,
    isSingleFileAudit: false,
    is100PercentMatch: !hasDiscrepancies,
    isStructuralMatch: discrepancies.addedByVendor.length === 0 && discrepancies.removedByVendor.length === 0 && discrepancies.quantityDeltas.length === 0,
    pricingComplete,
    netCapexDelta,
    hasDiscrepancies,
    requiresFreshScrape: discrepancies.uncatalogedSkus.length > 0,
    learnedDeltaCount: 0,
    clicStatusSummary,
    portalValidationStatus: clicStatusSummary?.status || 'PORTAL VALIDATION PENDING',
    quarantinedObservationCount: quarantinedObservations.length,
    quarantinedObservationIds: quarantinedObservations,
    observationErrors,
    discrepancies,
    verificationTimestamp: new Date().toISOString()
  };
}

function _summarizeReconciliationPrices(vendorAgg, proposedAgg) {
  const vendor = [...vendorAgg.values()];
  const proposed = [...proposedAgg.values()];
  const total = items => items.reduce((sum, item) => sum + item.knownExtendedPriceUsd, 0);
  const difference = total(vendor) - total(proposed);
  const pricingComplete = Number.isFinite(difference) && [...vendor, ...proposed].every(item => item.pricingComplete);
  return { pricingComplete, netCapexDelta: pricingComplete ? difference : null };
}

function _resolvePredictedCalibrationFields(proposedRankSolution) {
  if (!proposedRankSolution || typeof proposedRankSolution !== 'object') return { predictedClean: null, predictedScore: null };
  const predictedClean = typeof proposedRankSolution.isMathClean === 'boolean'
    ? proposedRankSolution.isMathClean
    : (typeof proposedRankSolution.physicalMathClean === 'boolean' ? proposedRankSolution.physicalMathClean : null);
  const rawScore = proposedRankSolution.confidence?.score ?? proposedRankSolution.confidenceScore ?? proposedRankSolution.score ?? null;
  let predictedScore = null;
  if (typeof rawScore === 'number' && Number.isFinite(rawScore)) {
    predictedScore = rawScore > 1 && rawScore <= 100 ? Number((rawScore / 100).toFixed(4)) : (rawScore >= 0 && rawScore <= 1 ? rawScore : null);
  }
  return { predictedClean, predictedScore };
}

function _recordVendorVerificationSideEffects(auditReport, proposedRankSolution, clicStatusSummary, options = {}) {
  try {
    const { recordReconciliationTelemetry, recordCalibrationObservation } = require('../system/telemetry.js');
    recordReconciliationTelemetry(auditReport);
    const { predictedClean, predictedScore } = _resolvePredictedCalibrationFields(proposedRankSolution);
    if (typeof predictedClean === 'boolean' && clicStatusSummary?.hasClicStatusColumn) {
      const observedAccepted = clicStatusSummary.status === 'PORTAL_VALIDATED';
      recordCalibrationObservation({
        chassis: auditReport.chassisModel || 'UNSPECIFIED_PLATFORM',
        ucid: clicStatusSummary?.ucid || null,
        predictedClean,
        predictedScore,
        observedVendorAccepted: observedAccepted,
        disagreementType: predictedClean === observedAccepted ? null : 'TIER1_VS_TIER3_RECONCILIATION'
      }, options);
    }
    if (options.skipReflection !== true) {
      const { runPostExecutionReflection } = require('../feedback/post_run_reflection.js');
      const epistemicTier = clicStatusSummary?.portalValidatedFromBom
        ? 'TIER_3_OFFICIAL_VENDOR_ACCEPTANCE'
        : 'TIER_1_PHYSICAL_SANITY';
      runPostExecutionReflection({
        context: { chassisName: auditReport.chassisModel, ...options },
        responseData: auditReport,
        analysis: { epistemicIntegrity: { tier: epistemicTier } },
        options: options.reflectionOptions || {}
      });
    }
  } catch (err) {
    const _logger = require('../system/pipeline_logger.js');
    _logger.warn('VENDOR_BOM', 'Telemetry/reflection recording advisory', err);
  }
}

function verifyVendorBOM(vendorBomInput, proposedRankSolution, chassisDir, options = {}) {
  const proposedItems = proposedRankSolution?.skuList || proposedRankSolution?.skuPartsList || [];
  if (options.isSingleFileAudit === true || !proposedRankSolution || proposedItems.length === 0) {
    return auditSingleVendorBOM(vendorBomInput, chassisDir, options);
  }

  const { vendorItems, clicStatusSummary } = _loadVendorBomInput(vendorBomInput, 'Comparison mode requires non-empty vendor BOM items.');
  const { catalogSkus } = loadCatalogSkusAndPrices(chassisDir);
  const vendorAgg = aggregateItemQuantities(vendorItems);
  const proposedAgg = aggregateItemQuantities(proposedItems);
  const discrepancies = _collectVendorProposedDiscrepancies(vendorAgg, proposedAgg, catalogSkus);

  const { quarantinedObservations, observationErrors } = options.skipQuarantine === true
    ? { quarantinedObservations: [], observationErrors: [] }
    : _quarantineAddedVendorItems(discrepancies.addedByVendor, chassisDir);

  const auditReport = _buildVendorAuditReport({
    chassisDir, proposedRankSolution, vendorItems, proposedItems, vendorAgg, proposedAgg,
    discrepancies, clicStatusSummary, quarantinedObservations, observationErrors
  });
  _recordVendorVerificationSideEffects(auditReport, proposedRankSolution, clicStatusSummary, options);
  return auditReport;
}

/**
 * Parse and validate quantity strictly. Rejects booleans, arrays, negatives, and non-safe integers.
 */
function parseSafeQuantity(raw) {
  if (typeof raw === 'boolean' || Array.isArray(raw) || raw === null || raw === undefined) return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

/**
 * Reconcile cross-vendor customer BOQ against partner quotation using bidirectional Option-ID bridge
 * @param {Array<object>} customerItems
 * @param {Array<object>} vendorItems
 * @param {object} [options={}]
 * @returns {object} Reconciliation audit
 */
function _extractSafeItemPrice(item) {
  if (!item) return null;
  const p = item.unitPriceUsd ?? item.price;
  return (typeof p === 'number' && Number.isFinite(p) && p >= 0) ? p : null;
}

function _matchesVendorItem(c, cIdentifiers, v) {
  const vIdentifiers = [v.partNumber, v.sku, v.optionId]
    .filter(Boolean)
    .map(s => String(s).trim().toUpperCase());
  const idMatch = cIdentifiers.some(cid => vIdentifiers.includes(cid));
  if (!idMatch) return false;

  if (c.configurationId && v.configurationId && c.configurationId !== v.configurationId) return false;
  if (c.parentId && v.parentId && c.parentId !== v.parentId) return false;

  return true;
}

function _buildMatchedRecord(c, rawCpn, cIdentifiers, v, customerQty, cPrice) {
  const vendorQty = parseSafeQuantity(v.quantity ?? v.qty);
  const vPrice = _extractSafeItemPrice(v);

  const qtyValid = customerQty !== null && vendorQty !== null;
  const qtyMatch = qtyValid && customerQty === vendorQty;

  const vIdentifiers = [v.partNumber, v.sku, v.optionId].filter(Boolean).map(s => String(s).trim().toUpperCase());
  const isDirectSku = Boolean(c.sku && v.sku && c.sku.toUpperCase() === v.sku.toUpperCase());
  const isOptionBridge = !isDirectSku && cIdentifiers.some(cid => vIdentifiers.includes(cid));

  const priceDelta = (cPrice !== null && vPrice !== null) ? vPrice - cPrice : null;

  return {
    customerPartNumber: rawCpn,
    customerOptionId: c.optionId || null,
    vendorOptionId: v.optionId || null,
    vendorSku: v.sku || null,
    description: v.description || c.description || '',
    customerQty,
    vendorQty,
    qtyMatch,
    qtyValid,
    matchType: isOptionBridge ? 'OPTION_ID_BRIDGE' : 'DIRECT_SKU',
    customerUnitPrice: cPrice,
    vendorUnitPrice: vPrice,
    unitPriceDelta: priceDelta,
    extendedPriceDelta: (priceDelta !== null && customerQty !== null) ? priceDelta * customerQty : null
  };
}

function _buildUnsolicitedExtras(vendorExtras) {
  return vendorExtras.map(v => {
    const vQty = parseSafeQuantity(v.quantity ?? v.qty);
    const vPrice = _extractSafeItemPrice(v);
    return {
      partNumber: v.sku || v.optionId || v.partNumber || '',
      optionId: v.optionId || null,
      description: v.description || '',
      quantity: vQty,
      qtyValid: vQty !== null,
      vendorUnitPrice: vPrice
    };
  });
}

function _evaluateParityGates(matches, totalCustomer, totalVendor, unresolvedRequirements, unsolicitedExtras) {
  const hasStructuralMatch = totalCustomer > 0 &&
                             totalVendor > 0 &&
                             unresolvedRequirements.length === 0 &&
                             matches.length === totalCustomer &&
                             unsolicitedExtras.length === 0 &&
                             matches.every(m => m.qtyMatch && m.qtyValid);

  const pricingItems = matches.filter(m => m.customerUnitPrice !== null && m.vendorUnitPrice !== null);
  const hasCompletePricing = matches.length > 0 && pricingItems.length === matches.length;
  const hasFinancialParity = hasCompletePricing && matches.every(m => Math.abs(m.unitPriceDelta || 0) < 0.01);
  const netPriceDeltaUsd = pricingItems.reduce((acc, m) => acc + (m.extendedPriceDelta || 0), 0);
  const pricingGaps = matches.filter(m => (m.customerUnitPrice !== null && m.vendorUnitPrice === null) || (m.customerUnitPrice === null && m.vendorUnitPrice !== null));

  const is100PercentMatch = hasStructuralMatch && (!hasCompletePricing || hasFinancialParity);

  return {
    hasStructuralMatch,
    hasCompletePricing,
    hasFinancialParity,
    netPriceDeltaUsd,
    pricingGapsCount: pricingGaps.length,
    is100PercentMatch
  };
}

function reconcileCrossVendorBOMs(customerItems, vendorItems, options = {}) {
  const matches = [];
  const missingInVendor = [];
  const vendorExtras = [...(vendorItems || [])];
  const unresolvedRequirements = options.unresolvedRequirements || [];

  const validCustomerItems = (customerItems || []).filter(c => Boolean(c.partNumber || c.sku || c.optionId));
  const totalCustomer = validCustomerItems.length;
  const totalVendor = (vendorItems || []).length;

  for (const c of validCustomerItems) {
    const rawCpn = String(c.partNumber || c.sku || c.optionId || '').trim();
    const cIdentifiers = [c.partNumber, c.sku, c.optionId]
      .filter(Boolean)
      .map(s => String(s).trim().toUpperCase());
    if (cIdentifiers.length === 0) continue;

    const vIdx = vendorExtras.findIndex(v => _matchesVendorItem(c, cIdentifiers, v));
    const customerQty = parseSafeQuantity(c.quantity ?? c.qty);
    const cPrice = _extractSafeItemPrice(c);

    if (vIdx !== -1) {
      const v = vendorExtras.splice(vIdx, 1)[0];
      matches.push(_buildMatchedRecord(c, rawCpn, cIdentifiers, v, customerQty, cPrice));
    } else {
      missingInVendor.push({
        partNumber: rawCpn,
        optionId: c.optionId || null,
        description: c.description || '',
        quantity: customerQty,
        qtyValid: customerQty !== null
      });
    }
  }

  const unsolicitedExtras = _buildUnsolicitedExtras(vendorExtras);
  const parity = _evaluateParityGates(matches, totalCustomer, totalVendor, unresolvedRequirements, unsolicitedExtras);

  return {
    isCrossVendorReconciliation: true,
    totalCustomer,
    totalVendor,
    matchedCount: matches.length,
    optionIdBridges: matches.filter(m => m.matchType === 'OPTION_ID_BRIDGE').length,
    directMatches: matches.filter(m => m.matchType === 'DIRECT_SKU').length,
    missingCount: missingInVendor.length + unresolvedRequirements.length,
    unresolvedRequirements,
    vendorExtrasCount: vendorExtras.length,
    unsolicitedExtrasCount: unsolicitedExtras.length,
    is100PercentStructuralMatch: parity.hasStructuralMatch,
    is100PercentMatch: parity.is100PercentMatch,
    hasCompletePricing: parity.hasCompletePricing,
    hasFinancialParity: parity.hasFinancialParity,
    netPriceDeltaUsd: parity.netPriceDeltaUsd,
    pricingGapsCount: parity.pricingGapsCount,
    matches,
    missingInVendor,
    vendorExtras,
    unsolicitedExtras,
    timestamp: new Date().toISOString()
  };
}

function _consumeScoredOrNumericFlag(flag, val, state) {
  if (flag === '--vendor') {
    val.split(',').map(s => s.trim()).filter(Boolean).forEach(f => state.vendorFiles.push(f));
    return 1;
  }
  if (flag === '--nodes' || flag === '--multiplier') {
    const mult = parseInt(val, 10);
    if (Number.isInteger(mult) && mult > 1) state.nodeMultiplier = mult;
    return 1;
  }
  if (flag === '--predicted-clean') { state.predictedClean = val === 'true' ? true : (val === 'false' ? false : null); return 1; }
  if (flag === '--predicted-score') {
    const sc = Number(val);
    if (Number.isFinite(sc) && sc >= 0 && sc <= 1) state.predictedScore = sc;
    return 1;
  }
  return 0;
}

function _consumeCliToken(args, idx, state) {
  const flag = args[idx];
  const val = args[idx + 1];
  const valueFlags = { '--customer': 'customerFile', '--clic-advice': 'clicAdviceFile', '--reconciliation-context': 'contextFile', '--catalog': 'catalogDir' };
  if (valueFlags[flag] && val) { state[valueFlags[flag]] = val; return 1; }
  if (val && ['--vendor', '--nodes', '--multiplier', '--predicted-clean', '--predicted-score'].includes(flag)) {
    return _consumeScoredOrNumericFlag(flag, val, state);
  }
  if (flag === '--no-quarantine') { state.skipQuarantine = true; return 0; }
  if (flag === '--json') { state.jsonOutput = true; return 0; }
  if (!flag.startsWith('--')) {
    if (state.vendorFiles.length === 0) state.vendorFiles.push(flag);
    else if (!state.customerFile) state.customerFile = flag;
    else if (!state.catalogDir) state.catalogDir = flag;
  }
  return 0;
}

function _parseCliArgs(args) {
  const state = {
    customerFile: null, vendorFiles: [], clicAdviceFile: null,
    catalogDir: null, jsonOutput: false, nodeMultiplier: 1, skipQuarantine: false
  };
  for (let i = 0; i < args.length; i++) i += _consumeCliToken(args, i, state);
  return { ...state, vendorFile: state.vendorFiles[0] || null };
}

function _resolveChassisCatalogDir(candidateName) {
  if (!candidateName) return null;
  const match = candidateName.match(/(DL\d{3}[a-z]?_Gen\d{2}|DL\d{3}[a-z]?|SY\d{3}|MSL\d{4}|GX\d{4}|Alletra)/i);
  if (!match) return null;

  const chassisName = match[1];
  const outputsDir = path.resolve(__dirname, '..', '..', '..', 'outputs');
  for (const fam of ['ProLiant', 'Synergy', 'StoreEver', 'Cray', 'Alletra']) {
    const famDir = path.join(outputsDir, fam);
    if (!fs.existsSync(famDir)) continue;
    for (const gen of fs.readdirSync(famDir)) {
      const genDir = path.join(famDir, gen);
      if (!fs.existsSync(genDir) || !fs.statSync(genDir).isDirectory()) continue;
      for (const mod of fs.readdirSync(genDir)) {
        if (mod.toLowerCase().includes(chassisName.toLowerCase()) || chassisName.toLowerCase().includes(mod.toLowerCase())) {
          return path.join(genDir, mod);
        }
      }
    }
  }
  return null;
}

function _handleNonHpeVendorFlow(customerFile, vendorFile, jsonOutput) {
  const { detectInputVendorAndProduct } = require('../taxonomy/vendor_agnostic_schema.js');
  let custSnippet = '';
  let vendSnippet = '';
  try {
    if (customerFile && fs.existsSync(customerFile)) custSnippet = fs.readFileSync(customerFile, 'utf-8').slice(0, 2000);
    if (vendorFile && fs.existsSync(vendorFile)) vendSnippet = fs.readFileSync(vendorFile, 'utf-8').slice(0, 2000);
  } catch { /* ignore read error */ }

  const custDetection = customerFile ? detectInputVendorAndProduct(custSnippet, { filePath: customerFile }) : null;
  const vendDetection = vendorFile ? detectInputVendorAndProduct(vendSnippet, { filePath: vendorFile }) : null;

  const isNonHpeVendor = (custDetection && !custDetection.isHpe) || (vendDetection && !vendDetection.isHpe);
  if (!isNonHpeVendor || !customerFile || !vendorFile) return false;

  const activeDetection = (vendDetection && !vendDetection.isHpe) ? vendDetection : (custDetection || { vendor: 'Cross-Vendor', productFamily: 'Hardware' });
  const { parseAndConsolidateBOQDetailed } = require('./boq_evaluator.js');
  const customerRaw = fs.readFileSync(customerFile, 'utf-8');
  const vendorRaw = fs.readFileSync(vendorFile, 'utf-8');
  const customerParsed = parseAndConsolidateBOQDetailed(customerRaw, customerFile);
  const vendorParsed = parseAndConsolidateBOQDetailed(vendorRaw, vendorFile);

  const customerItems = customerParsed.items;
  const vendorItems = vendorParsed.items;
  const unresolvedRequirements = [
    ...(customerParsed.unresolvedRequirements || []),
    ...(customerParsed.unmatchedSkus || [])
  ];

  const crossReport = reconcileCrossVendorBOMs(customerItems, vendorItems, { unresolvedRequirements });
  if (jsonOutput) {
    console.log(JSON.stringify(crossReport, null, 2));
  } else {
    console.log(`\n============================================================`);
    console.log(`📊 Cross-Vendor BOM Reconciliation (${activeDetection.vendor} ${activeDetection.productFamily})`);
    console.log(`============================================================`);
    console.log(`Customer Items: ${crossReport.totalCustomer}`);
    console.log(`Vendor Items  : ${crossReport.totalVendor}`);
    console.log(`Matched       : ${crossReport.matchedCount} (${crossReport.is100PercentMatch ? '100% PASS' : 'GAPS DETECTED'})`);
    console.log(`Missing       : ${crossReport.missingCount}`);
    console.log(`Extras        : ${crossReport.unsolicitedExtrasCount}`);
  }
  process.exit(crossReport.is100PercentMatch ? 0 : 2);
}

async function _loadBoqSolutionItems(customerFile) {
  const { parseAndConsolidateBOQDetailed, evaluateBOQMultiAspect } = require('./boq_evaluator.js');
  const parsed = parseAndConsolidateBOQDetailed('', customerFile);
  if (parsed?.items?.length) return { baseItems: parsed.items, inferredClean: null, inferredScore: null };
  const evalRes = await evaluateBOQMultiAspect(customerFile, { enableCloudValidation: false, offline: true });
  return {
    baseItems: evalRes?.items || evalRes?.parsedItems || evalRes?.matrix?.rank1?.skuList || [],
    inferredClean: typeof evalRes?.isMathClean === 'boolean' ? evalRes.isMathClean : null,
    inferredScore: typeof evalRes?.confidence?.score === 'number' ? evalRes.confidence.score : null
  };
}

async function _loadProposedSolution(customerFile, options = {}) {
  if (!customerFile || !fs.existsSync(customerFile)) return null;
  if (customerFile.endsWith('.json')) {
    try {
      const rawJson = JSON.parse(fs.readFileSync(customerFile, 'utf-8'));
      return rawJson.matrix?.rank1 || rawJson.rank1 || rawJson;
    } catch (err) {
      console.error(`Error parsing customer JSON: ${err.message}`);
      process.exit(1);
    }
  }
  const { baseItems, inferredClean, inferredScore } = await _loadBoqSolutionItems(customerFile);
  const mult = Number.isInteger(options.nodeMultiplier) && options.nodeMultiplier > 1 ? options.nodeMultiplier : 1;
  const { isGlobalItem } = require('./configuration_context.js');
  const scaledItems = mult > 1
    ? baseItems.map(it => (isGlobalItem(it, 1) ? { ...it, quantityScope: 'global' } : { ...it, quantity: (it.quantity || 1) * mult }))
    : baseItems;
  return { rank: 1, name: 'Baseline Customer Tender Intent', isMathClean: inferredClean, confidenceScore: inferredScore, skuList: scaledItems };
}

function _printReconciliationReport(report) {
  console.log('\n===============================================================');
  console.log(`📊 VENDOR BOM RECONCILIATION REPORT: ${report.chassisModel}`);
  console.log('===============================================================');
  console.log(`- 100% Match: ${report.is100PercentMatch ? '✅ YES' : '❌ NO'}`);
  console.log(`- Total Vendor SKUs: ${report.totalVendorSkus}`);
  console.log(`- Total Proposed SKUs: ${report.totalProposedSkus || 0}`);
  console.log(`- Uncataloged SKUs: ${report.discrepancies.uncatalogedSkus.length}`);
  console.log(`- Added by Vendor: ${report.discrepancies.addedByVendor.length}`);
  console.log(`- Dropped by Vendor: ${report.discrepancies.removedByVendor.length}`);
  console.log(`- Quantity Deltas: ${report.discrepancies.quantityDeltas?.length || 0}`);
  console.log(`- Price Deltas: ${report.discrepancies.priceDeltas.length}`);
  if (report.clicStatusSummary?.hasClicStatusColumn) {
    const cs = report.clicStatusSummary;
    console.log(`- CLIC Portal Status: ${cs.status}${cs.ucid ? ` (UCID ${cs.ucid})` : ''} | Unbuildables: ${cs.unbuildableCount}, Errors: ${cs.errorCount}, Warnings: ${cs.warningCount}`);
  }

  if (report.discrepancies.uncatalogedSkus.length > 0) {
    console.log('\n⚠️ UNCATALOGED SKUs (Require CDP Scraping):');
    report.discrepancies.uncatalogedSkus.forEach(s => console.log(`  - [${s.sku}] (Qty ${s.quantity}): ${s.description}`));
  }

  if (report.discrepancies.addedByVendor.length > 0) {
    console.log('\n➕ ADDED BY VENDOR (Auto-inserted into quote):');
    report.discrepancies.addedByVendor.forEach(s => console.log(`  - [${s.sku}] (Qty ${s.quantity}): ${s.description}`));
  }

  if (report.discrepancies.removedByVendor.length > 0) {
    console.log('\n➖ REMOVED BY VENDOR (Dropped from customer request):');
    report.discrepancies.removedByVendor.forEach(s => console.log(`  - [${s.sku}] (Qty ${s.quantity}): ${s.description}`));
  }

  if (report.discrepancies.quantityDeltas?.length > 0) {
    console.log('\n⚖️ QUANTITY DELTAS:');
    report.discrepancies.quantityDeltas.forEach(q => console.log(`  - [${q.sku}]: Proposed Qty ${q.proposedQty} vs Vendor Qty ${q.vendorQty} (Delta: ${q.qtyDelta})`));
  }

  if (report.discrepancies.priceDeltas.length > 0) {
    console.log('\n💲 PRICE DELTAS:');
    report.discrepancies.priceDeltas.forEach(d => console.log(`  - [${d.sku}]: Proposed $${d.proposedPriceUsd} vs Vendor $${d.vendorPriceUsd} (${d.percentChange})`));
  }
  console.log('===============================================================\n');
}

function _tallyFlatByBaseSku(items = []) {
  const map = new Map();
  for (const it of items) {
    const sku = cleanBaseSKU(it.sku || it['Product #'] || '');
    if (!sku) continue;
    const qty = Number(it.quantity ?? it.qty ?? 1) || 0;
    if (qty <= 0) continue;
    const entry = map.get(sku) || { sku, description: it.description || '', quantity: 0, ucids: new Set() };
    entry.quantity += qty;
    if (it.ucid) entry.ucids.add(it.ucid);
    if (!entry.description && it.description) entry.description = it.description;
    map.set(sku, entry);
  }
  return map;
}

function _buildFioEquivalenceMap(vendMap) {
  const map = new Map();
  for (const [vSku, vEntry] of vendMap.entries()) {
    if (/-F21$/i.test(vSku)) {
      const b21 = vSku.replace(/-F21$/i, '-B21');
      if (!map.has(b21)) map.set(b21, []);
      map.get(b21).push(vEntry);
    }
  }
  return map;
}

function _reconcileSplitSkuTotals(customerItems, vendorItems) {
  const custMap = _tallyFlatByBaseSku(customerItems);
  const vendMap = _tallyFlatByBaseSku(vendorItems);
  const fioMap = _buildFioEquivalenceMap(vendMap);
  const matched = [];
  const quantityDeltas = [];
  const missingInVendor = [];
  const accountedVendorSkus = new Set();

  for (const [sku, c] of custMap.entries()) {
    const direct = vendMap.get(sku);
    const fioEq = fioMap.get(sku) || [];
    const totalVendorQty = (direct?.quantity || 0) + fioEq.reduce((s, e) => s + e.quantity, 0);
    if (direct) accountedVendorSkus.add(sku);
    fioEq.forEach(e => accountedVendorSkus.add(e.sku));

    if (totalVendorQty === 0) {
      missingInVendor.push({ sku, customerQty: c.quantity, description: c.description });
    } else if (totalVendorQty === c.quantity) {
      matched.push({ sku, qty: c.quantity, viaFioSubstitution: fioEq.map(e => e.sku) });
    } else {
      quantityDeltas.push({
        sku,
        customerQty: c.quantity,
        vendorQty: totalVendorQty,
        delta: totalVendorQty - c.quantity,
        description: c.description
      });
    }
  }

  const vendorExtras = [];
  for (const [sku, v] of vendMap.entries()) {
    if (!accountedVendorSkus.has(sku)) {
      vendorExtras.push({ sku, vendorQty: v.quantity, description: v.description, ucids: [...v.ucids] });
    }
  }
  return { matched, quantityDeltas, missingInVendor, vendorExtras };
}

function _mergeSplitClicSummaries(parsedVendors) {
  const ucids = parsedVendors.map(v => v.clicSummary?.ucid).filter(Boolean);
  const allValidated = parsedVendors.length > 0 && parsedVendors.every(v => v.clicSummary?.portalValidatedFromBom);
  const hasFailures = parsedVendors.some(v => v.clicSummary?.status === 'PORTAL_VALIDATION_FAILED');
  return {
    ucids,
    status: hasFailures ? 'PORTAL_VALIDATION_FAILED' : (allValidated ? 'PORTAL_VALIDATED' : 'PORTAL VALIDATION PENDING'),
    perFile: parsedVendors.map(v => ({ file: path.basename(v.filePath), ucid: v.clicSummary?.ucid || null, status: v.clicSummary?.status || 'PORTAL VALIDATION PENDING' }))
  };
}

function _isSplitCleanSignOffReady({ clicStatusSummary, pricingIntegrity, totalsReconciliation, placementOwnershipAudit, clicAdviceCrossCheck }) {
  if (clicStatusSummary.status !== 'PORTAL_VALIDATED') return false;
  if (!pricingIntegrity.pricingComplete || !placementOwnershipAudit.passed) return false;
  if (totalsReconciliation.missingInVendor.length > 0 || totalsReconciliation.quantityDeltas.length > 0) return false;
  if (!clicAdviceCrossCheck) return true;
  return Boolean(
    clicAdviceCrossCheck.scopeMatched &&
    clicAdviceCrossCheck.survivingFindings.length === 0 &&
    clicAdviceCrossCheck.unevaluatedRules.length === 0
  );
}

function _recordSplitReconciliationSideEffects(splitReport, clicStatusSummary, clicAdviceCrossCheck, options = {}) {
  try {
    const { recordCalibrationObservation } = require('../system/telemetry.js');
    const { runPostExecutionReflection } = require('../feedback/post_run_reflection.js');
    if (clicAdviceCrossCheck?.scopeMatched) {
      const survivingCount = clicAdviceCrossCheck.survivingFindings.length;
      recordCalibrationObservation({
        chassis: options.chassisName || 'SPLIT_UCID_SOLUTION',
        ucid: clicAdviceCrossCheck.sourceUcid || clicStatusSummary.ucids?.[0] || null,
        predictedClean: typeof options.predictedClean === 'boolean' ? options.predictedClean : null,
        predictedScore: options.predictedScore ?? null,
        observedVendorAccepted: survivingCount === 0 && clicStatusSummary.status === 'PORTAL_VALIDATED',
        disagreementType: survivingCount > 0 ? 'CLIC_ADVICE_SURVIVING_BLOCK' : null,
        ruleNumbers: clicAdviceCrossCheck.survivingFindings.map(f => f.ruleNumber).filter(Boolean)
      }, options);
    }
    if (options.skipReflection !== true) {
      const tier = clicAdviceCrossCheck?.scopeMatched ? 'TIER_3_OFFICIAL_VENDOR_ACCEPTANCE' : 'TIER_1_PHYSICAL_SANITY';
      runPostExecutionReflection({
        context: { chassisName: options.chassisName || 'SPLIT_UCID_SOLUTION', ...options },
        responseData: splitReport,
        analysis: { epistemicIntegrity: { tier } },
        options: options.reflectionOptions || {}
      });
    }
  } catch (err) {
    const _logger = require('../system/pipeline_logger.js');
    _logger.warn('VENDOR_BOM', 'Split reconciliation telemetry advisory', err);
  }
}

function verifySplitVendorBOMs(vendorFilePaths = [], customerFilePath = null, options = {}) {
  const vendorList = (Array.isArray(vendorFilePaths) ? vendorFilePaths : [vendorFilePaths]).filter(Boolean);
  if (vendorList.length === 0) throw new Error('verifySplitVendorBOMs requires at least one vendor BOM file.');

  const parsedVendors = vendorList.map(fp => {
    const abs = path.resolve(fp);
    const parsed = parseAndConsolidateBOQDetailed('', abs);
    const ucid = parsed.clicStatusSummary?.ucid || null;
    return {
      filePath: abs,
      clicSummary: parsed.clicStatusSummary,
      items: (parsed.items || []).map(it => ({ ...it, sourceFile: path.basename(abs), ucid }))
    };
  });

  const allVendorItems = parsedVendors.flatMap(v => v.items);
  const customerItems = (customerFilePath ? parseAndConsolidateBOQDetailed('', path.resolve(customerFilePath)).items : null) || [];
  const totalsReconciliation = _reconcileSplitSkuTotals(customerItems, allVendorItems);
  const placementOwnershipAudit = auditPlacementOwnership(customerItems, allVendorItems, options.context);
  const pricingIntegrity = summarizeSplitPricingIntegrity(allVendorItems);
  const clicAdvice = options.clicAdviceFile ? parseClicAdviceWorkbook(path.resolve(options.clicAdviceFile)) : null;
  if (options.clicAdviceFile && !clicAdvice) throw new Error('Unable to read CLIC advice: ' + options.clicAdviceFile);
  const clicAdviceCrossCheck = clicAdvice ? crossCheckClicAdviceAgainstBom(clicAdvice, allVendorItems) : null;
  const clicStatusSummary = _mergeSplitClicSummaries(parsedVendors);

  const splitReport = {
    mode: 'SPLIT_UCID_RECONCILIATION',
    customerFile: customerFilePath ? path.resolve(customerFilePath) : null,
    vendorFiles: parsedVendors.map(v => v.filePath),
    clicStatusSummary,
    pricingIntegrity,
    totalsReconciliation,
    placementOwnershipAudit,
    clicAdviceCrossCheck,
    isCleanSignOffReady: _isSplitCleanSignOffReady({
      clicStatusSummary, pricingIntegrity, totalsReconciliation, placementOwnershipAudit, clicAdviceCrossCheck
    }),
    timestamp: new Date().toISOString()
  };
  _recordSplitReconciliationSideEffects(splitReport, clicStatusSummary, clicAdviceCrossCheck, options);
  return splitReport;
}

function _printSplitReconciliationReport(report) {
  console.log('\n===============================================================');
  console.log('📊 SPLIT-UCID VENDOR BOM RECONCILIATION');
  console.log('===============================================================');
  console.log(`- UCIDs: ${report.clicStatusSummary.ucids.join(', ') || 'UNKNOWN'} (${report.clicStatusSummary.status})`);
  console.log(`- Known Subtotal: $${report.pricingIntegrity.knownSubtotalUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })} | Pricing Complete: ${report.pricingIntegrity.pricingComplete ? 'YES' : `NO (${report.pricingIntegrity.unpricedSkus.join(', ')})`}`);
  console.log(`- Missing SKUs: ${report.totalsReconciliation.missingInVendor.length} | Qty Deltas: ${report.totalsReconciliation.quantityDeltas.length} | Vendor Extras: ${report.totalsReconciliation.vendorExtras.length}`);
  console.log(`- Placement & UOM Findings: ${report.placementOwnershipAudit.findingCount}`);
  for (const note of report.placementOwnershipAudit.deviations) {
    console.log(`- ${note.sku}: ${note.reason}. Requested installed/loose ${note.requested.installed}/${note.requested.loose}, quoted ${note.quoted.installed}/${note.quoted.loose}. ${note.remainingAction}`);
  }
  if (report.clicAdviceCrossCheck) {
    console.log(`- CLIC Advice Cross-Check (${report.clicAdviceCrossCheck.sourceUcid}): ${report.clicAdviceCrossCheck.survivingFindings.length} surviving finding(s), ${report.clicAdviceCrossCheck.unevaluatedRules.length} unevaluated`);
  }
  console.log('===============================================================\n');
}

// ── CLI Runner ─────────────────────────────────────────────────────────────
async function runCli(args = process.argv.slice(2)) {
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log('Usage: node scripts/lib/boq/vendor_bom_verifier.js --vendor <vendor_quote.xlsx> [--vendor <adhoc.xlsx>] [--customer <customer_boq.xlsx>] [--clic-advice <advice.xlsx>] [--reconciliation-context <context.json>] [--catalog <catalog_dir>] [--json]');
    console.log('       node scripts/lib/boq/vendor_bom_verifier.js <vendor_quote.xlsx> [customer_boq.xlsx] [catalog_dir] [--json]');
    process.exit(0);
  }

  const { customerFile, vendorFile, vendorFiles, clicAdviceFile, contextFile, catalogDir, jsonOutput, nodeMultiplier, skipQuarantine, predictedClean: cliPredictedClean, predictedScore: cliPredictedScore } = _parseCliArgs(args);

  if (vendorFiles.length === 0) {
    console.error('Usage: node scripts/lib/boq/vendor_bom_verifier.js --vendor <vendor_quote.xlsx> [--vendor <adhoc.xlsx>] [--customer <customer_boq.xlsx>] [--clic-advice <advice.xlsx>] [--reconciliation-context <context.json>] [--catalog <catalog_dir>] [--nodes <n>] [--json]');
    process.exit(1);
  }

  if (vendorFiles.length > 1 || clicAdviceFile || contextFile) {
    const context = contextFile ? JSON.parse(fs.readFileSync(contextFile, 'utf8').replace(/^\uFEFF/, '')) : undefined;
    const proposed = customerFile ? await _loadProposedSolution(customerFile, { nodeMultiplier }) : null;
    const { predictedClean, predictedScore } = _resolvePredictedCalibrationFields(proposed);
    const splitReport = verifySplitVendorBOMs(vendorFiles, customerFile, {
      clicAdviceFile, context,
      predictedClean: cliPredictedClean ?? predictedClean,
      predictedScore: cliPredictedScore ?? predictedScore
    });
    if (jsonOutput) console.log(JSON.stringify(splitReport, null, 2));
    else _printSplitReconciliationReport(splitReport);
    return;
  }

  let resolvedCatalogDir = catalogDir ? path.resolve(catalogDir) : null;
  if (!resolvedCatalogDir) {
    resolvedCatalogDir = _resolveChassisCatalogDir(path.basename(customerFile || vendorFile));
  }

  if (!resolvedCatalogDir) {
    _handleNonHpeVendorFlow(customerFile, vendorFile, jsonOutput);
    console.error('Error: Please specify target catalog directory via --catalog <dir> (e.g. --catalog outputs/ProLiant/Gen11/DL360_Gen11). Zero-hardcoding guardrail forbids defaulting.');
    process.exit(1);
  }

  const proposedSolution = await _loadProposedSolution(customerFile, { nodeMultiplier });

  try {
    const report = proposedSolution
      ? verifyVendorBOM(path.resolve(vendorFile), proposedSolution, resolvedCatalogDir, { skipQuarantine })
      : auditSingleVendorBOM(path.resolve(vendorFile), resolvedCatalogDir);

    if (jsonOutput) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      _printReconciliationReport(report);
    }
  } catch (err) {
    console.error(`Reconciliation failed: ${err.message}`);
    process.exit(1);
  }
}

if (require.main === module) {
  runCli().catch(err => {
    console.error(`Reconciliation failed: ${err.message}`);
    process.exit(1);
  });
}

module.exports = {
  verifyVendorBOM,
  verifySplitVendorBOMs,
  auditSingleVendorBOM,
  reconcileCrossVendorBOMs,
  runCli
};
