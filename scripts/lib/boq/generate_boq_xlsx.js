'use strict';
const XLSX = require('xlsx-js-style');
const fs = require('fs');
const path = require('path');
const { outputQuantities } = require('./configuration_context');
const { solutionFingerprint, deliveryFingerprint, candidateReviewCurrent, blocksDependencyAcceptance, catalogEvidenceBoundary } = require('./solution_evidence');
const { assertDeliveryAuthorization } = require('../contracts/workflow_contract');
const { receiptMatches, verifyCurrentPortalReceipt } = require('./portal_receipt');
const { projectCustomerDecision } = require('./decision_projection');

function portalLabel(candidate) {
  if (candidate?.clicReadbackScope) {
    return verifyRankClicReceipt(candidate) ? `CLIC ACCEPTED — ${candidate.portalReceipt.capturedAt}` : 'PORTAL VALIDATION PENDING';
  }
  return candidate && receiptMatches(candidate.portalReceipt, candidate) ? `CLIC ACCEPTED — ${candidate.portalReceipt.capturedAt}` : 'PORTAL VALIDATION PENDING';
}

function rankClicEvidence(candidate) {
  const scope = candidate.clicReadbackScope;
  const parts = candidate.skuPartsList || candidate.skuList || [];
  const items = parts.map(part => ({
    sku: part.sku || part['Product #'], quantity: outputQuantities(part, scope.serverCount).totalQty, quantityScope: 'global'
  }));
  return { ...scope, items, portalValidationStatus: 'CLIC_ACCEPTED', portalReceipt: candidate.portalReceipt };
}

function verifyRankClicReceipt(candidate) {
  return verifyCurrentPortalReceipt(rankClicEvidence(candidate));
}

function appendClicSummary(rows, candidate, diagnostic) {
  if (diagnostic || !candidate?.clicReadbackScope) return;
  rows.push(['Verified OCA UCID', candidate.clicReadbackScope.configurationId]);
  rows.push(['CLIC manifest SHA-256', candidate.portalReceipt.manifestSha256]);
}

function rankReviewBadge(evaluation, candidate) {
  const review = evaluation.ephemeralSourceValidation;
  const verdict = review?.rankVerdicts?.find(row => String(row.rank) === String(candidate.rank));
  return review?.isCloudGrounded === true && review.manifestSha256 === solutionFingerprint(evaluation) && verdict ? `CANDIDATE DOCUMENT REVIEW: ${verdict.verdict}` : 'CANDIDATE DOCUMENT REVIEW: UNVERIFIED';
}

function _parseStrictRankTier(rankTier) {
  if (rankTier === undefined || rankTier === null) return 1;
  if (typeof rankTier === 'boolean') {
    throw new Error(`Invalid strategy rank tier: expected positive integer >= 1, received boolean (${rankTier}).`);
  }
  if (typeof rankTier === 'number') {
    if (!Number.isSafeInteger(rankTier) || rankTier < 1) {
      throw new Error(`Invalid strategy rank tier: expected positive integer >= 1, received ${rankTier}.`);
    }
    return rankTier;
  }
  const trimmed = String(rankTier).trim();
  if (!/^[1-9]\d*$/.test(trimmed)) {
    throw new Error(`Invalid strategy rank tier: expected positive integer >= 1, received "${rankTier}".`);
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`Invalid strategy rank tier: out-of-range rank "${rankTier}".`);
  }
  return parsed;
}

function _enforceDeliveryAuthorization(evaluation, options = {}, targetChassis = '') {
  if (options.diagnostic === true) {
    return true;
  }
  if (blocksDependencyAcceptance(evaluation?.dependencyInvalidation) ||
      blocksDependencyAcceptance(catalogEvidenceBoundary(evaluation?.catalogEvidence))) {
    throw new Error('Cannot export deliverable: Evidence dependency validity is not confirmed.');
  }
  if (!evaluation?.acceptanceGate || evaluation.acceptanceGate.isValid !== true) {
    throw new Error(`Cannot export deliverable: Pre-presentation acceptance failed (${evaluation?.acceptanceGate?.blockersCount || 0} blocker(s)).`);
  }
  const fingerprint = deliveryFingerprint(evaluation);
  const resolvedChassis = targetChassis || evaluation?.chassis || evaluation?.chassisVariant || evaluation?.model || options.chassisKey || 'PROLIANT_SERVER';
  return assertDeliveryAuthorization(evaluation?.deliveryAuthorization, fingerprint, {
    chassisKey: resolvedChassis,
    profile: options.profile || 'BOQ_EVALUATION'
  });
}

function _appendCandidatePortalSheets(workbook, validCandidates, evaluation, options = {}) {
  const mult = evaluation?.clusterSizing?.serverCount || evaluation?.clusterSizing?.totalNodes || evaluation?.serverCount || 1;
  for (const candidate of validCandidates) {
    const candidateWorkbook = generatePartnerPortalUploadBOM([{
      name: candidate.name,
      multiplier: mult,
      items: candidate.skuPartsList || candidate.skuList || []
    }], null, options);
    const firstSheet = candidateWorkbook.SheetNames[0];
    if (firstSheet && candidateWorkbook.Sheets[firstSheet]) {
      XLSX.utils.book_append_sheet(workbook, candidateWorkbook.Sheets[firstSheet], `Rank ${candidate.rank}`);
    }
  }
}

function _appendFallbackPortalSheet(workbook, fallbackItems, evaluation, options = {}) {
  const mult = evaluation?.clusterSizing?.serverCount || evaluation?.clusterSizing?.totalNodes || evaluation?.serverCount || 1;
  const candidateWorkbook = generatePartnerPortalUploadBOM([{
    name: evaluation?.chassis || 'Base_Configuration',
    multiplier: mult,
    items: fallbackItems
  }], null, options);
  const firstSheet = candidateWorkbook.SheetNames[0];
  if (firstSheet && candidateWorkbook.Sheets[firstSheet]) {
    XLSX.utils.book_append_sheet(workbook, candidateWorkbook.Sheets[firstSheet], 'BOM');
  }
}

function generateRankedPortalWorkbook(evaluation, exportPath, options = {}) {
  _enforceDeliveryAuthorization(evaluation, options, options.chassisKey);
  const workbook = XLSX.utils.book_new();
  const isDiagnostic = options.diagnostic === true;
  const candidates = _getRankedSolutions(evaluation, {
    allowRawFallback: isDiagnostic,
    preferRankedList: options.preferRankedList === true,
    diagnostic: isDiagnostic
  });
  const validCandidates = (candidates || []).filter(candidate => (candidate.skuPartsList || candidate.skuList || []).length > 0);
  const fallbackItems = isDiagnostic ? (evaluation?.items || evaluation?.parsedItems || []) : [];

  if (validCandidates.length > 0) {
    _appendCandidatePortalSheets(workbook, validCandidates, evaluation, options);
  } else if (isDiagnostic && Array.isArray(fallbackItems) && fallbackItems.length > 0) {
    _appendFallbackPortalSheet(workbook, fallbackItems, evaluation, options);
  } else {
    throw new Error('Cannot export a portal workbook without validated candidate BOM items.');
  }
  if (exportPath && workbook.SheetNames.length > 0) {
    const outDir = path.dirname(exportPath);
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    XLSX.writeFile(workbook, exportPath);
  }
  return workbook;
}

function _resolveAllSkusWithFixes(rankedSolution, evalResults) {
  if (!rankedSolution) {
    throw new Error('Cannot export BOQ: No valid ranked solution found for the requested strategy rank.');
  }
  let allSkus = rankedSolution.skuList || rankedSolution.skuPartsList || [];
  if (allSkus.length === 0) {
    throw new Error(`Cannot export BOQ: Strategy Rank ${rankedSolution.rank} contains zero candidate items.`);
  }

  if (!allSkus.some(s => s.isFixInjected || s.category === 'Mandatory Aspect Fix') && (evalResults.conflictGraph?.resolvedFixes?.length || evalResults.missingDependencies?.length)) {
    const fixes = (evalResults.conflictGraph?.resolvedFixes || evalResults.missingDependencies || []).map(f => ({
      ...f,
      sku: f.sku || f.key,
      isFixInjected: true,
      category: 'Mandatory Aspect Fix'
    }));
    const existingSkus = new Set(allSkus.map(s => s.sku));
    const fixesToAdd = fixes.filter(f => !existingSkus.has(f.sku));
    return [...allSkus.map(it => ({ ...it, isFixInjected: it.isFixInjected || false })), ...fixesToAdd];
  }

  return allSkus;
}

function _buildSummarySheet(evalResults, chassisId, rankedSolution, tier, headerStyle, currencyStyle, options = {}) {
  const isDiagnostic = options.diagnostic === true;
  const titlePrefix = isDiagnostic ? 'HPE BOQ EVALUATION REPORT - [INTERNAL DIAGNOSTIC] - STRATEGY RANK ' : 'HPE BOQ EVALUATION REPORT - STRATEGY RANK ';
  const summaryData = [
    [titlePrefix + tier],
    [],
    ['Field', 'Value'],
    ['Chassis Variant', chassisId || 'Unknown'],
    ['Strategy Name', rankedSolution?.name || 'N/A'],
    ['Intent Match', rankedSolution?.tradeoffMetrics?.intentAlignment || 'N/A'],
    ['Base BOM Cost', (evalResults.budgetOptimization?.currentBomCostUsd !== null && evalResults.budgetOptimization?.currentBomCostUsd !== undefined) ? evalResults.budgetOptimization.currentBomCostUsd : (evalResults.budgetOptimization?.knownCurrentBomCostUsd ? `Known Subtotal: $${evalResults.budgetOptimization.knownCurrentBomCostUsd.toLocaleString()}` : 'INCOMPLETE')],
    ['Fix Cost', rankedSolution?.budgetBreakdown?.fixCost || 0],
    ['Strategy Add-on Cost', rankedSolution?.budgetBreakdown?.strategyAddonCost || 0],
    ['Total Estimated CapEx', rankedSolution?.pricingComplete === false ? 'INCOMPLETE' : rankedSolution?.totalOrderCostUsd ?? rankedSolution?.estimatedCostUsd ?? 'UNRESOLVED'],
    [],
    ['NotebookLM RAG Reasoning'],
    [rankedSolution?.reasoning || 'N/A']
  ];
  if (isDiagnostic) {
    summaryData.push(['Diagnostic Mode', 'INTERNAL DIAGNOSTIC OVERRIDE - NOT FOR PRESENTATION']);
  }
  summaryData.push(['Validation', isDiagnostic ? 'DIAGNOSTIC (AUTHORIZATION BYPASSED)' : portalLabel(rankedSolution)]);
  appendClicSummary(summaryData, rankedSolution, isDiagnostic);
  summaryData.push(['Pricing completeness', rankedSolution?.pricingComplete === false ? `INCOMPLETE — ${(rankedSolution.priceUnavailableSkus || rankedSolution.unresolvedPriceSkus)?.length || 0} SKU(s) unresolved` : 'Consult line pricing evidence']);

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  wsSummary['A1'].s = { font: { sz: 14, bold: true, color: { rgb: '0072C6' } } };
  wsSummary['A3'].s = headerStyle;
  wsSummary['B3'].s = headerStyle;
  wsSummary['A12'].s = { font: { bold: true, color: { rgb: '0F172A' } }, fill: { fgColor: { rgb: 'E2E8F0' } } };
  wsSummary['B7'].s = currencyStyle;
  wsSummary['B8'].s = currencyStyle;
  wsSummary['B9'].s = currencyStyle;
  wsSummary['B10'].s = Object.assign({ font: { bold: true, color: { rgb: '15803D' } } }, currencyStyle);

  wsSummary['!cols'] = [{ wch: 25 }, { wch: 80 }];
  return wsSummary;
}

function _determinePricingRole(s, uPrice) {
  if (uPrice === 0) return s.isConfirmedZeroPrice === true ? 'CONFIRMED ZERO-PRICE SERVICE PARENT' : 'PRICE UNAVAILABLE / ZERO PRICE UNCONFIRMED';
  if (uPrice <= 1) return 'ℹ️ Nominal Factory Enablement ($1.00)';
  if (s.isFixInjected) return '⚡ Mandatory Rule Fix';
  return 'Standard Option';
}

function _applySkusSheetStyling(ws, skus, rowNum, headerStyle, currencyStyle) {
  for (let c = 0; c < 7; c++) {
    const cellRef = XLSX.utils.encode_cell({ r: 0, c });
    if (ws[cellRef]) ws[cellRef].s = headerStyle;
  }
  for (let r = 1; r < rowNum; r++) {
    const skuData = skus[r - 1];
    const fillStyle = skuData?.status === 'Discontinued' ? { fill: { fgColor: { rgb: 'FFC000' } } } : {};
    const setStyle = (col, extra) => {
      if (ws[`${col}${r + 1}`]) ws[`${col}${r + 1}`].s = { ...fillStyle, ...extra };
    };
    setStyle('A', { font: { name: 'Courier New', bold: true }, locked: true });
    setStyle('B', { locked: false });
    setStyle('C', {});
    setStyle('D', {});
    setStyle('E', { locked: true, ...currencyStyle });
    setStyle('F', { locked: true, ...currencyStyle });
  }
  if (skus.length > 0) {
    ws[`A${rowNum}`].s = { font: { bold: true }, locked: true };
    ws[`F${rowNum}`].s = { font: { bold: true }, locked: true, ...currencyStyle };
    ws['!autofilter'] = { ref: `A1:F${rowNum - 1}` };
  }
  ws['!protect'] = { password: 'hpe', selectLockedCells: true, selectUnlockedCells: true, formatCells: false };
}

function _createSkusSheet(wb, skus, sheetName, emptyMessage, evalResults, headerStyle, currencyStyle, options = {}) {
  const data = [['SKU', 'Quantity', 'Description', 'Category', 'Unit Price (USD)', 'Extended Price (USD)', 'Pricing Impact & Role']];
  let rowNum = 2;
  const serverCount = evalResults.clusterSizing?.serverCount || 1;
  const diagLabel = options.diagnostic === true ? '[INTERNAL DIAGNOSTIC]' : '';
  const diagSuffix = diagLabel ? ` ${diagLabel}` : '';

  skus.forEach(s => {
    const uPrice = typeof s.unitPriceUsd === 'number' && Number.isFinite(s.unitPriceUsd) ? s.unitPriceUsd : null;
    const totalQty = outputQuantities(s, serverCount).totalQty;
    const isPriceKnown = uPrice !== null && (uPrice > 0 || s.isConfirmedZeroPrice === true);
    data.push([
      s.sku || s['Product #'], totalQty, s.description || '', s.category || 'Standard',
      isPriceKnown ? uPrice : 'UNRESOLVED',
      isPriceKnown ? { t: 'n', f: `B${rowNum}*E${rowNum}`, v: totalQty * uPrice } : 'UNRESOLVED',
      _determinePricingRole(s, uPrice ?? 0) + diagSuffix
    ]);
    rowNum++;
  });

  if (skus.length === 0) {
    data.push([emptyMessage, '', '', '', '', '', diagLabel]);
  } else {
    const totalLabel = skus.some(item => !(item.unitPriceUsd > 0) && !item.isConfirmedZeroPrice) ? 'KNOWN-PRICE SUBTOTAL (INCOMPLETE)' : 'TOTAL';
    data.push([totalLabel, '', '', '', '', { t: 'n', f: `SUM(F2:F${rowNum - 1})` }, diagLabel]);
  }

  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = [{ wch: 20 }, { wch: 10 }, { wch: 75 }, { wch: 20 }, { wch: 15 }, { wch: 20 }, { wch: 32 }];
  _applySkusSheetStyling(ws, skus, rowNum, headerStyle, currencyStyle);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
}

function generateProfessionalBOQ(evalResults, exportPath, chassisId, rankTier, options = {}) {
  _enforceDeliveryAuthorization(evalResults, options, chassisId);
  const wb = XLSX.utils.book_new();
  const isDiagnostic = options.diagnostic === true;
  const tier = _parseStrictRankTier(rankTier);
  const rankedSolutions = _getRankedSolutions(evalResults, {
    allowRawFallback: isDiagnostic,
    preferRankedList: true,
    diagnostic: isDiagnostic
  });
  const rankedSolution = rankedSolutions.find(s => Number(s.rank) === tier) || null;
  if (!rankedSolution) {
    throw new Error(`Cannot export BOQ: Strategy Rank ${tier} does not exist in evaluation results.`);
  }
  if (!isDiagnostic && rankedSolution.physicalMathClean === false) {
    throw new Error(`Cannot export BOQ: Strategy Rank ${tier} failed physical buildability verification.`);
  }
  const liveScope = rankedSolution.clicReadbackScope;
  if (liveScope && !verifyRankClicReceipt(rankedSolution)) throw new Error('Cannot export: the saved CLIC receipt no longer matches this BOM.');
  const allSkus = liveScope ? rankedSolution.skuPartsList || rankedSolution.skuList : _resolveAllSkusWithFixes(rankedSolution, evalResults);
  const quantityContext = liveScope
    ? { ...evalResults, clusterSizing: { ...evalResults.clusterSizing, serverCount: liveScope.serverCount } } : evalResults;

  const baseSkus = allSkus.filter(s => !s.isFixInjected && s.category !== 'Strategy Add-on' && s.category !== 'Aspect Rule Fix' && s.category !== 'Mandatory Aspect Fix');
  const missingDeps = allSkus.filter(s => s.isFixInjected || s.category === 'Aspect Rule Fix' || s.category === 'Mandatory Aspect Fix');
  const strategyOptions = allSkus.filter(s => s.category === 'Strategy Add-on');

  const headerStyle = {
    font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { fgColor: { rgb: '0F172A' } },
    alignment: { vertical: 'center', horizontal: 'center' },
    border: { top: { style: 'thin', color: { auto: 1 } }, bottom: { style: 'thin', color: { auto: 1 } } }
  };

  const currencyStyle = { numFmt: '"$"#,##0.00' };

  const wsSummary = _buildSummarySheet(evalResults, chassisId, rankedSolution, tier, headerStyle, currencyStyle, options);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  _createSkusSheet(wb, baseSkus, 'Base BOM', 'No base SKUs found in this tier.', quantityContext, headerStyle, currencyStyle, options);
  _createSkusSheet(wb, missingDeps, 'Missing Dependencies', 'No missing physical dependencies injected.', quantityContext, headerStyle, currencyStyle, options);
  _createSkusSheet(wb, strategyOptions, 'Strategy Add-ons', 'No strategy up-sell add-ons for this tier.', quantityContext, headerStyle, currencyStyle, options);
  _appendDecisionAndEvidenceSheet(wb, evalResults, liveScope && rankClicEvidence(rankedSolution));

  if (exportPath) XLSX.writeFile(wb, exportPath);
  return exportPath || wb;
}

/**
 * Generate standardized Partner Portal Upload & Reconciliation BOM (INV-32).
 * Formats data with exact 7-column contract required by ReactVendorSolution:
 * ['Part No', 'Qty', 'Set', ' Description', 'Unit List Price (USD)', 'Extended Price (USD)', 'Portal / CLIC Status']
 *
 * @param {Array<object>} clusters - Array of cluster objects [{ name, multiplier, items }]
 * @param {string} exportPath - Output xlsx file path
 * @param {object} [options] - Optional title/config metadata
 */
function _normalizeClusterList(clusters, options = {}) {
  if (Array.isArray(clusters)) return clusters;
  if (clusters && typeof clusters === 'object') {
    if (Array.isArray(clusters.clusters) && clusters.clusters.length > 0) {
      return clusters.clusters;
    }
    const isDiagnostic = options.diagnostic === true;
    const serverCount = clusters.clusterSizing?.serverCount || clusters.clusterSizing?.totalNodes || clusters.serverCount || clusters.multiplier || 1;
    const rankedSolution = _getRankedSolutions(clusters, {
      allowRawFallback: isDiagnostic,
      preferRankedList: options.preferRankedList === true,
      diagnostic: isDiagnostic
    })[0];
    const items = rankedSolution?.skuPartsList || rankedSolution?.skuList || (isDiagnostic ? (clusters.parsedItems || clusters.items || []) : []);
    return [{
      name: clusters.chassis || 'Server_Cluster',
      multiplier: serverCount,
      items: Array.isArray(items) ? items : []
    }];
  }
  return [{ name: 'Default_Cluster', multiplier: 1, items: [] }];
}

function _resolveObservedPortalUnitPrice(it) {
  const rawPrice = it.unitPriceUsd ?? it.price ?? it.unitPrice;
  if (rawPrice === null || rawPrice === undefined || rawPrice === '') return { unitPrice: null, isPriceKnown: false };
  const parsed = Number(rawPrice);
  const isPriceKnown = Number.isFinite(parsed) && (parsed > 0 || it.isConfirmedZeroPrice === true);
  return { unitPrice: isPriceKnown ? parsed : null, isPriceKnown };
}

function _formatPortalItemRow(it, mult, cluster) {
  const { perNodeQty: perServerQty, nodeMult: nodeMultiplier } = outputQuantities(it, mult);
  const { unitPrice, isPriceKnown } = _resolveObservedPortalUnitPrice(it);
  const ext = isPriceKnown ? perServerQty * nodeMultiplier * unitPrice : 0;

  const statusBase = it.portalStatus || it.clicStatus || (receiptMatches(cluster.portalReceipt, cluster) ? `CLIC ACCEPTED — ${cluster.portalReceipt.capturedAt}` : 'Ready for Portal Upload');
  const portalStatus = statusBase + (it.priceKnown === false || !isPriceKnown ? '; PRICE UNAVAILABLE / UNCONFIRMED' : '');

  const row = [
    it.sku || it['Product #'] || '',
    perServerQty,
    nodeMultiplier,
    it.description || it.desc || '',
    isPriceKnown ? unitPrice : 'UNRESOLVED',
    isPriceKnown ? ext : 'UNRESOLVED',
    portalStatus
  ];
  return { row, ext };
}

function _hasClusterIncompletePrices(items) {
  return items.some(item => !_resolveObservedPortalUnitPrice(item).isPriceKnown);
}

function _buildPortalRowsForClusters(clusterList, options = {}) {
  const portalData = [];
  let grandTotal = 0;
  let totalServerNodes = 0;
  const diagTag = options.diagnostic === true ? '[INTERNAL DIAGNOSTIC] ' : '';

  clusterList.forEach((cluster, cIdx) => {
    const mult = cluster.multiplier || cluster.nodeCount || 1;
    totalServerNodes += mult;
    const clusterTitle = cluster.name || cluster.clusterName || 'Server Node';

    if (cIdx > 0) {
      portalData.push([]);
      portalData.push([]);
      portalData.push([`CONFIGURATION #${cIdx + 1}: ${mult}x ${clusterTitle}`]);
      portalData.push([`Scope: ${mult} Servers | Portal validation receipt required`]);
    }
    portalData.push(['Part No', 'Qty', 'Set', ' Description', 'Unit List Price (USD)', 'Extended Price (USD)', 'Portal / CLIC Status']);

    let configSubtotal = 0;
    const items = cluster.items || cluster.parts || cluster.skuPartsList || [];

    items.forEach(it => {
      const { row, ext } = _formatPortalItemRow(it, mult, cluster);
      configSubtotal += ext;
      portalData.push(row);
    });

    grandTotal += configSubtotal;
    const hasIncompletePrices = _hasClusterIncompletePrices(items);
    portalData.push(['', '', `CONFIG #${cIdx + 1} SUBTOTAL:${hasIncompletePrices ? ' (KNOWN-PRICE INCOMPLETE)' : ''}`, '', '', configSubtotal, `${diagTag}${mult} Nodes Ready for Portal Feed`]);
  });

  if (clusterList.length > 1) {
    portalData.push([]);
    portalData.push([]);
    portalData.push(['GRAND TOTAL (ALL CONFIGURATIONS):', '', `${totalServerNodes} Total Server Nodes`, '', '', grandTotal, `${diagTag}Portal validation pending`]);
  }
  if (options.diagnostic === true) {
    portalData.push(['[INTERNAL DIAGNOSTIC] NOT VALIDATED FOR CUSTOMER PRESENTATION — DIAGNOSTIC MODE']);
  }

  return { portalData, grandTotal, totalServerNodes };
}

function _formatPortalCell(ws, addr, c, r, rowMeta, styles) {
  const { C_DARK, C_EMERALD, C_SLATE, C_ROW_ALT, C_WHITE, cellStyle, headerStyle } = styles;
  const { isHeader, isSubtotal, isGrandTotal, isTitle, isScope } = rowMeta;

  if (isHeader) {
    ws[addr].s = headerStyle(C_DARK, C_WHITE, 10);
  } else if (isSubtotal) {
    ws[addr].s = cellStyle(C_EMERALD, true, (c === 4 || c === 5) ? 'right' : (c === 2 ? 'center' : 'left'), C_WHITE, 10);
    if (c === 4 || c === 5) ws[addr].z = '$#,##0.00';
  } else if (isGrandTotal) {
    ws[addr].s = cellStyle(C_DARK, true, (c === 4 || c === 5) ? 'right' : (c === 2 ? 'center' : 'left'), C_WHITE, 11);
    if (c === 4 || c === 5) ws[addr].z = '$#,##0.00';
  } else if (isTitle) {
    ws[addr].s = headerStyle(C_DARK, C_WHITE, 11);
  } else if (isScope) {
    ws[addr].s = cellStyle(C_SLATE, false, 'left', C_WHITE, 9);
  } else {
    const bg = (r % 2 === 0) ? C_ROW_ALT : C_WHITE;
    const align = (c === 1 || c === 2) ? 'center' : (c === 4 || c === 5) ? 'right' : 'left';
    ws[addr].s = cellStyle(bg, c === 0 || c === 5, align, '000000', 9);
    if (c === 4 || c === 5) ws[addr].z = '$#,##0.00';
  }
}

function _applyPortalSheetFormatting(ws, portalData) {
  const C_DARK = '0B192C';
  const C_EMERALD = '008559';
  const C_SLATE = '1E3E62';
  const C_ROW_ALT = 'F4F8F6';
  const C_WHITE = 'FFFFFF';
  const C_BORDER = 'DDE4E1';

  const borderThin = {
    top: { style: 'thin', color: { rgb: C_BORDER } },
    bottom: { style: 'thin', color: { rgb: C_BORDER } },
    left: { style: 'thin', color: { rgb: C_BORDER } },
    right: { style: 'thin', color: { rgb: C_BORDER } }
  };

  const fontBase = (bold = false, color = '000000', size = 10) => ({
    name: 'Segoe UI',
    sz: size,
    bold,
    color: { rgb: color }
  });

  const cellStyle = (fillRgb = C_WHITE, bold = false, align = 'left', textRgb = '000000', size = 10) => ({
    fill: { fgColor: { rgb: fillRgb } },
    font: fontBase(bold, textRgb, size),
    alignment: { horizontal: align, vertical: 'center', wrapText: true },
    border: borderThin
  });

  const headerStyle = (fillRgb = C_DARK, textRgb = C_WHITE, size = 10) => ({
    fill: { fgColor: { rgb: fillRgb } },
    font: fontBase(true, textRgb, size),
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: borderThin
  });

  const styles = { C_DARK, C_EMERALD, C_SLATE, C_ROW_ALT, C_WHITE, cellStyle, headerStyle };

  for (let r = 0; r < portalData.length; r++) {
    const row = portalData[r];
    if (!row || row.length === 0) continue;

    const firstCell = String(row[0] || '');
    const rowMeta = {
      isHeader: row[0] === 'Part No',
      isSubtotal: String(row[2] || '').includes('SUBTOTAL:'),
      isGrandTotal: firstCell.startsWith('GRAND TOTAL'),
      isTitle: firstCell.startsWith('CONFIGURATION #'),
      isScope: firstCell.startsWith('Scope:')
    };

    for (let c = 0; c < 7; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (ws[addr]) {
        _formatPortalCell(ws, addr, c, r, rowMeta, styles);
      }
    }
  }
}

function generatePartnerPortalUploadBOM(clusters, exportPath, _options = {}) {
  if (exportPath) {
    if (Array.isArray(clusters) && _options.diagnostic !== true) {
      throw new Error('Presentation export blocked: Raw clusters have no DeliveryAuthorization. Use the canonical evaluated manifest or explicit diagnostic mode.');
    }
    _enforceDeliveryAuthorization(clusters, _options, _options.chassisKey || clusters?.chassis);
  }
  const wb = XLSX.utils.book_new();

  const clusterList = _normalizeClusterList(clusters, _options);
  if (exportPath) {
    const totalItems = clusterList.reduce((sum, c) => sum + ((c?.items || c?.parts || c?.skuPartsList || []).length), 0);
    if (totalItems === 0) {
      throw new Error('Cannot export Partner Portal BOM without valid candidate items.');
    }
  }
  const { portalData } = _buildPortalRowsForClusters(clusterList, _options);

  const ws = XLSX.utils.aoa_to_sheet(portalData);
  ws['!cols'] = [
    { wch: 18 }, { wch: 8 }, { wch: 22 }, { wch: 65 }, { wch: 22 }, { wch: 22 }, { wch: 32 }
  ];

  _applyPortalSheetFormatting(ws, portalData);

  XLSX.utils.book_append_sheet(wb, ws, 'Partner Portal Upload BOM');
  if (exportPath) {
    const outDir = path.dirname(exportPath);
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    XLSX.writeFile(wb, exportPath);
  }
  return wb;
}

/**
 * Generate a comprehensive multi-rank solution workbook (.xlsx) containing all 5 strategy tiers,
 * an executive summary with 7-aspect verification, and technical audit ledgers.
 *
 * @param {object} evalResults - Full evaluation output
 * @param {string} [exportPath] - Optional file path to write to
 * @param {string} [chassisId] - Target chassis model identifier
 * @param {object} [options] - Options (title, driveSync, etc.)
 * @returns {object} XLSX workbook
 */
function _getWorkbookStyles() {
  const C_DARK = '0B192C';
  const C_EMERALD = '008559';
  const C_SLATE = '1E3E62';
  const C_ROW_ALT = 'F4F8F6';
  const C_WHITE = 'FFFFFF';
  const C_BORDER = 'DDE4E1';
  const C_SOFT_EMERALD = 'ECFDF5';

  const borderThin = {
    top: { style: 'thin', color: { rgb: C_BORDER } },
    bottom: { style: 'thin', color: { rgb: C_BORDER } },
    left: { style: 'thin', color: { rgb: C_BORDER } },
    right: { style: 'thin', color: { rgb: C_BORDER } }
  };

  const fontBase = (bold = false, color = '000000', size = 10) => ({
    name: 'Segoe UI',
    sz: size,
    bold,
    color: { rgb: color }
  });

  const cellStyle = (fillRgb = C_WHITE, bold = false, align = 'left', textRgb = '000000', size = 10) => ({
    fill: { fgColor: { rgb: fillRgb } },
    font: fontBase(bold, textRgb, size),
    alignment: { horizontal: align, vertical: 'center', wrapText: true },
    border: borderThin
  });

  const headerStyle = (fillRgb = C_DARK, textRgb = C_WHITE, size = 10) => ({
    fill: { fgColor: { rgb: fillRgb } },
    font: fontBase(true, textRgb, size),
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: borderThin
  });

  return { C_DARK, C_EMERALD, C_SLATE, C_ROW_ALT, C_WHITE, C_BORDER, C_SOFT_EMERALD, cellStyle, headerStyle };
}

function _filterCleanCandidates(list, allowUnbuildable = false) {
  if (!Array.isArray(list)) return [];
  if (allowUnbuildable) return list;
  return list.filter(s => s && s.physicalMathClean === true && s.isUniqueBom !== false && s.isParetoOptimal !== false);
}

function _extractCandidateArray(evalResults, options = {}) {
  const graph = evalResults?.conflictGraph || {};
  const preferRanked = options.preferRankedList === true;
  const allowUnbuildable = options.diagnostic === true;

  if (evalResults?.productType === 'SAN') {
    const sanList = graph.rankedSolutions?.length ? graph.rankedSolutions : evalResults?.rankedSolutions;
    if (Array.isArray(sanList) && sanList.length > 0) {
      return sanList.map(candidate => ({
        ...candidate,
        isDraft: !receiptMatches(candidate.portalReceipt, candidate),
        isCertified: false
      }));
    }
  }

  const sources = preferRanked
    ? [
      { list: graph.rankedSolutions, filter: true },
      { list: evalResults?.rankedSolutions, filter: true },
      { list: graph.recommendedSolutions, filter: false },
      { list: evalResults?.recommendedSolutions, filter: false }
    ]
    : [
      { list: graph.recommendedSolutions, filter: false },
      { list: evalResults?.recommendedSolutions, filter: false },
      { list: graph.rankedSolutions, filter: true },
      { list: evalResults?.rankedSolutions, filter: true }
    ];

  for (const { list, filter } of sources) {
    if (Array.isArray(list) && list.length > 0) {
      return filter ? _filterCleanCandidates(list, allowUnbuildable) : list;
    }
  }
  return null;
}

function _buildRawDraftFallback(evalResults) {
  const isClean = evalResults.isMathClean === true && evalResults.conflictGraph?.isWholeSolutionValid === true && Array.isArray(evalResults.aspectChecks) && evalResults.aspectChecks.length >= 7 && evalResults.aspectChecks.every(a => a.status === 'PASS') && (!evalResults.missingDependencies || evalResults.missingDependencies.length === 0);
  const baseItems = (evalResults.items || []).map(it => ({ ...it, isFixInjected: false }));
  const { summarizeCandidatePricing } = require('./pricing_presence.js');
  const pricingSummary = summarizeCandidatePricing(
    baseItems,
    evalResults.clusterSizing?.serverCount || 1,
    [],
    outputQuantities
  );
  return [{
    rank: 1,
    name: isClean ? 'Customer Intent Preserved (Deterministic Verified)' : 'Customer Intent (Unresolved Physical Gaps - Draft)',
    reasoning: isClean ? 'Baseline configuration with all mandatory 7-aspect hardware dependency kits satisfied.' : 'Uncertified baseline configuration with pending physical requirements or conflicts.',
    estimatedCostUsd: pricingSummary.totalOrderCostUsd ?? evalResults.budgetOptimization?.currentBomCostUsd ?? null,
    totalOrderCostUsd: pricingSummary.totalOrderCostUsd,
    knownOrderSubtotalUsd: pricingSummary.knownOrderSubtotalUsd,
    pricingComplete: pricingSummary.pricingComplete,
    priceUnavailableSkus: pricingSummary.priceUnavailableSkus,
    skuPartsList: baseItems,
    tradeoffMetrics: { intentAlignment: isClean ? '100%' : 'PENDING_RESOLUTION' },
    isDraft: !isClean,
    isCertified: false,
    buildabilityStatus: isClean ? 'LOCAL_RULE_CHECKED' : 'UNRESOLVED_PHYSICAL_GAPS'
  }];
}

function _getRankedSolutions(evalResults, options = {}) {
  const allowRawFallback = options.allowRawFallback !== false;
  const resolved = _extractCandidateArray(evalResults || {}, options);
  if (resolved !== null) {
    return resolved;
  }
  if (!allowRawFallback) {
    return [];
  }
  return _buildRawDraftFallback(evalResults || {});
}

function _buildSummaryMetrics(evalResults, chassis, serverCount, rankedSolutions, options = {}) {
  const isDiagnostic = options.diagnostic === true;
  const title = isDiagnostic
    ? 'HPE PROLIANT AI STUDIO - [INTERNAL DIAGNOSTIC] - MULTI-RANK SOLUTION WORKBOOK'
    : 'HPE PROLIANT AI STUDIO - MULTI-RANK SOLUTION WORKBOOK';
  const subtitle = isDiagnostic
    ? `Target Platform: ${chassis} | Scope: ${serverCount} Server Node(s) | [INTERNAL DIAGNOSTIC] Authorization bypassed for review only`
    : `Target Platform: ${chassis} | Scope: ${serverCount} Server Node(s) | Evaluation draft; consult individual validation gates`;
  return [
    [title],
    [subtitle],
    [],
    ['SOLUTION METRICS & EVALUATION STATUS'],
    ['Target Server / Chassis', chassis],
    ['Total Server Nodes', serverCount],
    ['Overall Physical Build Status', evalResults.isMathClean === true ? 'LOCAL_RULE_CHECKED; ' + portalLabel(rankedSolutions[0]) : 'ACTION REQUIRED — UNVERIFIED OR PHYSICAL GAPS'],
    ['Dual-Brain Verification Badge', candidateReviewCurrent(evalResults) ? 'CANDIDATE DOCUMENT REVIEW PASSED; ' + portalLabel(rankedSolutions[0]) : 'CANDIDATE REVIEW NOT VERIFIED'],
    ['NotebookLM Knowledge Tier', evalResults.notebookLmStatus?.groundingTier || (evalResults.cloudGroundingStatus === 'CLOUD_VERIFIED' ? 'TIER_1_LIVE_CLOUD_GROUNDED' : 'TIER_2_VERIFIED_LOCAL_SAFETY_NET')],
    ['QuickSpecs Citations Verified', evalResults.notebookLmStatus?.citationsCount ? `${evalResults.notebookLmStatus.citationsCount} Authoritative Citations` : 'Deterministic Catalog Grounding'],
    ['Evaluation Timestamp', evalResults.metadata?.generatedAt || new Date().toISOString()],
    [],
    ['STRATEGY RESOLUTION MATRIX COMPARISON (5 TIERS)'],
    ['Rank Tier', 'Strategy Name', 'Estimated CapEx (USD)', 'Fix Delta (USD)', 'Intent Alignment', 'Buildability Status']
  ];
}

function _buildSummaryStrategyRows(rankedSolutions, evalResults) {
  return rankedSolutions.map(s => {
    const vendorStatus = portalLabel(s);
    const buildStatus = vendorStatus !== 'PORTAL VALIDATION PENDING' ? vendorStatus
      : s.physicalMathClean === false || evalResults.isMathClean === false ? '❌ UNRESOLVED PHYSICAL GAPS'
        : s.physicalMathClean === true ? 'LOCAL_RULE_CHECKED; PORTAL VALIDATION PENDING' : 'UNVERIFIED; PORTAL VALIDATION PENDING';
    return [
      `Rank ${s.rank}`,
      s.name || `Strategy Rank ${s.rank}`,
      s.pricingComplete === false ? 'INCOMPLETE' : s.totalOrderCostUsd ?? s.estimatedCostUsd ?? 'UNRESOLVED',
      s.budgetBreakdown?.fixCost || 0,
      s.tradeoffMetrics?.intentAlignment || (evalResults.isMathClean === true ? '100%' : 'PENDING'),
      buildStatus + (s.pricingComplete === false ? `; INCOMPLETE — ${(s.priceUnavailableSkus || s.unresolvedPriceSkus)?.length || 0} SKU(s) unresolved` : '')
    ];
  });
}

function _buildSummaryAspectRows(evalResults) {
  const rows = [
    [],
    ['7-ASPECT PHYSICAL INTEGRITY AUDIT'],
    ['Aspect #', 'Aspect Domain', 'Validation Status', 'Key Technical Rule / Evaluation Finding']
  ];
  const aspectChecks = evalResults.aspectChecks || [];
  if (aspectChecks.length > 0) {
    aspectChecks.forEach(a => {
      rows.push([
        `Aspect ${a.id}`,
        a.name,
        a.status === 'PASS' ? '✅ PASS' : (a.status === 'WARN' ? '⚠️ WARN' : (a.status === 'UNKNOWN' ? '❓ UNKNOWN' : '❌ FAIL')),
        a.detail || a.defaultRule || ''
      ]);
    });
  } else {
    const defaultStatus = evalResults.isMathClean === false ? '❌ FAIL' : '⚠️ UNCHECKED';
    const defaultMsg = evalResults.isMathClean === false ? 'Physical gaps or missing dependencies identified during evaluation.' : 'Detailed individual aspect breakdown was not populated.';
    rows.push(['Aspect 1-7', 'Comprehensive Aspects', defaultStatus, defaultMsg]);
  }
  return rows;
}

function _buildSummaryAuditRows(rankedSolutions, evalResults) {
  const rows = [
    [],
    ['DUAL-BRAIN & NOTEBOOKLM COMPREHENSIVE VERIFICATION AUDIT (ALL RANKS)'],
    ['Rank Tier', 'Strategy Name', '7-Aspect Physical Math', 'Gemini NotebookLM Badge', 'Agentic Guardrail Trace', 'Multi-Agent / Codex Review', 'Citations & Grounding Reference', 'Knowledge Delta Sync Status']
  ];
  rankedSolutions.forEach(s => {
    const aspectPass = s.physicalMathClean === true;
    const aspectBadge = aspectPass ? 'LOCAL PHYSICAL CHECK PASSED' : 'UNVERIFIED OR ASPECT ISSUES';
    const nlmBadge = rankReviewBadge(evalResults, s);
    const guardrailTrace = s.reasoning || 'No candidate decision rationale recorded';
    const citations = JSON.stringify(evalResults.ephemeralSourceValidation?.rankVerdicts?.find(r => r.rank === s.rank)?.citations || []);
    const syncBadge = evalResults.postFlowSync?.syncStatus === 'CLOUD_VERIFIED'
      ? '✅ SYNCED (catalog_deltas & master_registry)'
      : (evalResults.postFlowSync?.syncStatus ? `⚠️ SYNC: ${evalResults.postFlowSync.syncStatus}` : 'SYNC PENDING');

    rows.push([
      `Rank ${s.rank}`,
      s.name || `Strategy Rank ${s.rank}`,
      aspectBadge,
      nlmBadge,
      guardrailTrace,
      'Ready for Automated Cross-Verification',
      citations,
      syncBadge
    ]);
  });
  return rows;
}

function _buildSummaryData(evalResults, chassis = 'DL380_Gen12', serverCount = 1, rankedSolutions = [], options = {}) {
  if (Array.isArray(chassis) && (!Array.isArray(rankedSolutions) || !rankedSolutions.length)) {
    rankedSolutions = chassis;
    chassis = evalResults?.targetChassis || 'DL380_Gen12';
    serverCount = 1;
  }
  if (!Array.isArray(rankedSolutions)) {
    rankedSolutions = [];
  }
  return [
    ..._buildSummaryMetrics(evalResults, chassis, serverCount, rankedSolutions, options),
    ..._buildSummaryStrategyRows(rankedSolutions, evalResults),
    ..._buildSummaryAspectRows(evalResults),
    ..._buildSummaryAuditRows(rankedSolutions, evalResults)
  ];
}

function _formatSummaryRow(wsSummary, row, r, firstCell, styles) {
  const { C_DARK, C_SLATE, C_ROW_ALT, C_WHITE, cellStyle, headerStyle } = styles;
  if (r === 0) {
    const addr = XLSX.utils.encode_cell({ r, c: 0 });
    if (wsSummary[addr]) wsSummary[addr].s = headerStyle(C_DARK, C_WHITE, 12);
    return;
  }
  if (r === 1) {
    const addr = XLSX.utils.encode_cell({ r, c: 0 });
    if (wsSummary[addr]) wsSummary[addr].s = cellStyle(C_SLATE, true, 'left', C_WHITE, 10);
    return;
  }
  const isSectionHeader = firstCell.endsWith('STATUS') || firstCell.endsWith('COMPARISON (5 TIERS)') || firstCell.endsWith('INTEGRITY AUDIT') || firstCell.endsWith('VERIFICATION AUDIT (ALL RANKS)');
  if (isSectionHeader) {
    const addr = XLSX.utils.encode_cell({ r, c: 0 });
    if (wsSummary[addr]) wsSummary[addr].s = cellStyle(C_ROW_ALT, true, 'left', C_SLATE, 11);
    return;
  }
  if (row[0] === 'Rank Tier' || row[0] === 'Aspect #') {
    for (let c = 0; c < row.length; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (wsSummary[addr]) wsSummary[addr].s = headerStyle(C_DARK, C_WHITE, 10);
    }
    return;
  }
  const isWideRank = firstCell.startsWith('Rank ') && row.length > 6;
  const isStandardRank = firstCell.startsWith('Rank ');
  const isAspect = firstCell.startsWith('Aspect ');
  if (isWideRank || isStandardRank || isAspect) {
    for (let c = 0; c < row.length; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (!wsSummary[addr]) continue;
      const isNum = isStandardRank && !isWideRank && (c === 2 || c === 3);
      const fontSize = isWideRank ? 9 : 10;
      wsSummary[addr].s = cellStyle(r % 2 === 0 ? C_ROW_ALT : C_WHITE, c === 0, isNum ? 'right' : 'left', '000000', fontSize);
      if (isNum) wsSummary[addr].z = '$#,##0.00';
    }
  }
}

function _styleSummarySheet(wsSummary, summaryData, styles) {
  wsSummary['!cols'] = [
    { wch: 15 }, { wch: 35 }, { wch: 24 }, { wch: 32 }, { wch: 45 }, { wch: 35 }, { wch: 35 }, { wch: 32 }
  ];

  for (let r = 0; r < summaryData.length; r++) {
    const row = summaryData[r];
    if (!row || row.length === 0) continue;
    const firstCell = String(row[0] || '');
    _formatSummaryRow(wsSummary, row, r, firstCell, styles);
  }
}

function _buildRankItemRow(it, rowNum, serverCount, s, evalResults, options = {}) {
  const { perNodeQty, nodeMult, totalQty } = outputQuantities(it, serverCount);
  const unitPrice = it.unitPriceUsd || it.price || 0;
  const extPrice = totalQty * unitPrice;

  const isFix = Boolean(it.isFixInjected || it.category === 'Mandatory Aspect Fix' || it.category === 'Aspect Rule Fix');
  const isModernized = Boolean(it.category === 'Modernized Platform Hardware' || it.role === 'Modernized Platform Hardware');
  const role = it.role || it.category || 'Standard Option';
  const rationale = it.reasoning || it.rationale || (isFix ? 'Mandatory physical dependency kit identified by 7-aspect rule engine' : (isModernized ? 'Modernized 5th Gen Emerald Rapids + DDR5-5600 Smart FIO architecture' : 'Customer specified baseline component'));
  const diagPrefix = options.diagnostic === true ? '[INTERNAL DIAGNOSTIC] ' : '';

  const row = [
    it.sku || it['Product #'] || '',
    perNodeQty,
    nodeMult,
    { t: 'n', f: `B${rowNum}*C${rowNum}`, v: totalQty },
    it.description || it.desc || '',
    role,
    unitPrice > 0 || it.isConfirmedZeroPrice === true ? unitPrice : 'UNRESOLVED',
    unitPrice > 0 || it.isConfirmedZeroPrice === true ? { t: 'n', f: `D${rowNum}*G${rowNum}`, v: extPrice } : 'UNRESOLVED',
    rationale,
    rankReviewBadge(evalResults, s),
    it.reasoning || s.reasoning || 'No candidate validation evidence recorded',
    diagPrefix + (s.physicalMathClean === true ? 'LOCAL_RULE_CHECKED; ' + portalLabel(s) : 'DRAFT; ' + portalLabel(s))
  ];
  return { row, extPrice };
}

function _buildRankSheetData(s, serverCount, evalResults = {}, options = {}) {
  const rankData = [];
  const diagLabel = options.diagnostic === true ? '[INTERNAL DIAGNOSTIC] — ' : '';
  rankData.push([`HPE SOLUTION SPECIFICATION — ${diagLabel}RANK ${s.rank}: ${s.name || ''}`]);
  rankData.push([`Estimated CapEx: $${s.pricingComplete === false ? 'INCOMPLETE' : (s.estimatedCostUsd ?? 'UNRESOLVED').toLocaleString()} | Alignment: ${s.tradeoffMetrics?.intentAlignment || (evalResults.isMathClean === true ? '100%' : 'PENDING')} | Server Nodes: ${serverCount}`]);
  rankData.push([
    'Part No',
    'Per-Node Qty',
    'Node Multiplier',
    'Total Qty',
    'Description',
    'Component Role',
    'Unit Price (USD)',
    'Extended Price (USD)',
    'Physical Math & Rule Engine Rationale',
    'Gemini NotebookLM Badge',
    'Agentic Guardrail & Evals Trace',
    'CLIC Status / Rule Trace'
  ]);

  const items = s.skuPartsList || s.skuList || [];
  let rowStart = 4;
  let rowNum = rowStart;
  let rankSubtotal = 0;

  items.forEach((it) => {
    const { row, extPrice } = _buildRankItemRow(it, rowNum, serverCount, s, evalResults, options);
    rankSubtotal += extPrice;
    rankData.push(row);
    rowNum++;
  });

  // Subtotal Row
  rankData.push([
    s.pricingComplete === false ? 'KNOWN-PRICE SUBTOTAL (INCOMPLETE)' : 'SUBTOTAL / ESTIMATED CAPEX',
    '',
    '',
    '',
    '',
    '',
    '',
    { t: 'n', f: `SUM(H${rowStart}:H${rowNum - 1})`, v: rankSubtotal },
    `${serverCount} Node(s)`,
    rankReviewBadge(evalResults, s),
    s.physicalMathClean === true ? 'LOCAL_RULE_CHECKED' : 'UNVERIFIED',
    (options.diagnostic === true ? '[INTERNAL DIAGNOSTIC] ' : '') + portalLabel(s)
  ]);

  return { rankData, items };
}

function _formatRankCell(wsRank, addr, c, r, isLastRow, it, styles) {
  const { C_EMERALD, C_ROW_ALT, C_WHITE, C_SOFT_EMERALD, cellStyle } = styles;
  if (isLastRow) {
    wsRank[addr].s = cellStyle(C_EMERALD, true, (c === 6 || c === 7) ? 'right' : (c === 0 ? 'left' : 'center'), C_WHITE, 10);
    if (c === 6 || c === 7) wsRank[addr].z = '$#,##0.00';
    return;
  }
  const isFix = Boolean(it && (it.isFixInjected || it.category === 'Mandatory Aspect Fix' || it.category === 'Aspect Rule Fix'));
  const bg = isFix ? C_SOFT_EMERALD : ((r % 2 === 0) ? C_ROW_ALT : C_WHITE);
  const isNum = (c === 6 || c === 7);
  const isCenter = (c === 1 || c === 2 || c === 3);
  const align = isNum ? 'right' : (isCenter ? 'center' : 'left');
  wsRank[addr].s = cellStyle(bg, c === 0 || isFix, align, isFix ? '065F46' : '000000', 9);
  if (isNum) wsRank[addr].z = '$#,##0.00';
}

function _styleRankSheet(wsRank, rankData, items, styles) {
  const { C_DARK, C_SLATE, C_WHITE, cellStyle, headerStyle } = styles;
  wsRank['!cols'] = [
    { wch: 18 }, { wch: 14 }, { wch: 15 }, { wch: 12 }, { wch: 45 },
    { wch: 22 }, { wch: 18 }, { wch: 20 }, { wch: 45 }, { wch: 35 },
    { wch: 55 }, { wch: 25 }
  ];

  for (let r = 0; r < rankData.length; r++) {
    const row = rankData[r];
    if (!row || row.length === 0) continue;

    if (r === 0) {
      const addr = XLSX.utils.encode_cell({ r, c: 0 });
      if (wsRank[addr]) wsRank[addr].s = headerStyle(C_DARK, C_WHITE, 11);
    } else if (r === 1) {
      const addr = XLSX.utils.encode_cell({ r, c: 0 });
      if (wsRank[addr]) wsRank[addr].s = cellStyle(C_SLATE, false, 'left', C_WHITE, 9);
    } else if (r === 2) {
      for (let c = 0; c < 12; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (wsRank[addr]) wsRank[addr].s = headerStyle(C_DARK, C_WHITE, 10);
      }
    } else {
      const isLastRow = (r === rankData.length - 1);
      const it = items[r - 3];
      for (let c = 0; c < 12; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (wsRank[addr]) {
          _formatRankCell(wsRank, addr, c, r, isLastRow, it, styles);
        }
      }
    }
  }
}

/**
 * Generate a standardized multi-sheet solution deliverable workbook (.xlsx).
 * Features an Executive Summary & Aspects overview sheet, plus individual sheets
 * for Rank 1 through Rank 5 containing 12 columns with formula Extended Prices.
 *
 * @param {object} evalResults - Full evaluation output
 * @param {string} [exportPath] - Optional destination file path
 * @param {string} [chassisId] - Target chassis model identifier
 * @param {object} [options] - Options (title, driveSync, etc.)
 * @returns {object} XLSX workbook
 */
function _hasDecisionEvidenceContext(evalResults) {
  if (!evalResults || typeof evalResults !== 'object') return false;
  return Boolean(
    evalResults.requirementAccounting ||
    evalResults.requirementResolution?.requirementAccounting ||
    evalResults.claimAdjudication ||
    evalResults.ephemeralSourceValidation?.claimAdjudication ||
    evalResults.solutionIntelligence ||
    evalResults.dependencyInvalidation
  );
}

function _buildDecisionOutcomeAndEvidenceRows(projection) {
  const out = projection.outcome;
  const es = projection.evidenceStates;
  return [
    ['HPE SOLUTION INTELLIGENCE — DECISION & EVIDENCE PROJECTION'],
    ['Schema Version', projection.schemaVersion],
    [],
    ['OUTCOME & INDEPENDENT EVIDENCE STATES', 'Value'],
    ['Outcome Disposition', out.disposition],
    ['Is Buildable', String(out.isBuildable)],
    ['Selected Rank', out.selectedRank ?? 'NONE'],
    ['Candidate Count', out.candidateCount],
    ['Outcome Summary', out.summary],
    ['Local Physical Checks', es.localPhysicalChecks],
    ['Document Grounding', es.documentGrounding],
    ['Live Vendor Acceptance', es.liveVendorAcceptance],
    ['Cloud Synchronization', es.cloudSynchronization],
    ['Delivery Authorization', es.deliveryAuthorization],
    ['Dependency Invalidation Status', es.dependencyInvalidationStatus]
  ];
}

function _buildDecisionCoverageAndChangesRows(projection) {
  const rc = projection.requirementCoverage;
  const rows = [
    [],
    ['REQUIREMENT COVERAGE', 'Count'],
    ['Total Clauses', rc.totalClauses],
    ['Hard Requirements', rc.hardRequirementsCount],
    ['Omitted Clauses', rc.omittedClausesCount],
    ['Violated Hard Requirements', rc.violatedHardCount],
    ['Unresolved Hard Requirements', rc.unresolvedHardCount]
  ];
  if (rc.clauses.length > 0) {
    rows.push(['Requirement ID', 'Clause', 'Hardness', 'Disposition', 'Reason']);
    rc.clauses.forEach(c => rows.push([c.id, c.rawText, c.hardness, c.disposition, c.reason || '']));
  }
  rows.push([], ['CHANGES & FACTUAL RATIONALES']);
  if (projection.changesAndRationales.length > 0) {
    rows.push(['SKU', 'Action', 'Before Qty', 'After Qty', 'Reason', 'Source Ref']);
    projection.changesAndRationales.forEach(ch => {
      rows.push([ch.sku, ch.action, ch.beforeQty ?? '', ch.afterQty ?? '', ch.reason, ch.sourceRef]);
    });
  } else {
    rows.push(['No configuration deltas recorded.']);
  }
  return rows;
}

function _buildDecisionAlternativesAndUncertaintyRows(projection) {
  const cm = projection.confidenceMetrics;
  const rows = [
    [],
    ['EVALUATED ALTERNATIVES'],
    ['Rank', 'Name', 'Cost (USD)', 'Pricing Complete', 'Lead Time (Days)', 'Lead Time Status', 'Qualified', 'Trade-off Notes']
  ];
  projection.alternatives.forEach(alt => {
    const notes = Array.isArray(alt.tradeOffNotes) ? alt.tradeOffNotes.join('; ') : '';
    rows.push([
      alt.rank ?? '',
      alt.name,
      alt.pricingComplete && alt.costUsd !== null ? alt.costUsd : 'INCOMPLETE (NULL)',
      String(alt.pricingComplete),
      alt.leadTimeDays !== null ? alt.leadTimeDays : 'UNKNOWN',
      alt.leadTimeStatus,
      String(alt.qualifiedForRecommendation),
      notes
    ]);
  });
  rows.push(
    [],
    ['CONFIDENCE METRICS (UNCOLLAPSED)', 'Value'],
    ['Routing Score', cm.routingScore ?? 'UNASSESSED'],
    ['Similarity Score', cm.similarityScore ?? 'UNASSESSED'],
    ['Evidence Coverage', cm.evidenceCoverage ?? 'UNASSESSED'],
    ['Calibrated Probability', cm.calibratedProbability ?? 'UNASSESSED'],
    [],
    ['UNRESOLVED FACTS & UNCERTAINTIES'],
    ['Uncertainty ID', 'Kind', 'Affected Decision', 'Missing Fact', 'Impact', 'Next Evidence Action']
  );
  if (projection.uncertainties.length === 0) {
    rows.push(['NONE', 'NONE', 'NONE', 'No unresolved uncertainties recorded', 'NONE', 'NONE']);
  } else {
    projection.uncertainties.forEach(u => rows.push([u.id, u.kind, u.affectedDecision, u.missingFact, u.impact, u.nextEvidenceAction]));
  }
  return rows;
}

function _styleDecisionAndEvidenceSheet(ws, rows, styles) {
  ws['!cols'] = [{ wch: 30 }, { wch: 38 }, { wch: 22 }, { wch: 20 }, { wch: 28 }, { wch: 34 }, { wch: 16 }, { wch: 42 }];
  if (ws.A1) ws.A1.s = styles.headerStyle(styles.C_DARK, styles.C_WHITE, 12);
  const sectionTitles = new Set([
    'OUTCOME & INDEPENDENT EVIDENCE STATES',
    'REQUIREMENT COVERAGE',
    'CHANGES & FACTUAL RATIONALES',
    'EVALUATED ALTERNATIVES',
    'CONFIDENCE METRICS (UNCOLLAPSED)',
    'UNRESOLVED FACTS & UNCERTAINTIES'
  ]);
  for (let r = 1; r < rows.length; r++) {
    const first = String(rows[r]?.[0] || '');
    if (sectionTitles.has(first)) {
      for (let c = 0; c < rows[r].length; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (ws[addr]) ws[addr].s = styles.headerStyle(styles.C_SLATE, styles.C_WHITE, 10);
      }
    }
  }
}

function _appendDecisionAndEvidenceSheet(wb, evalResults, clicEvidence) {
  if (!clicEvidence && !_hasDecisionEvidenceContext(evalResults)) return;
  const projection = projectCustomerDecision(evalResults, { rankPortalEvidence: clicEvidence });
  const rows = [
    ..._buildDecisionOutcomeAndEvidenceRows(projection),
    ..._buildDecisionCoverageAndChangesRows(projection),
    ..._buildDecisionAlternativesAndUncertaintyRows(projection)
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  _styleDecisionAndEvidenceSheet(ws, rows, _getWorkbookStyles());
  XLSX.utils.book_append_sheet(wb, ws, 'Decision & Evidence');
}

function _appendRankedWorkbookSheets(wb, rankedSolutions, serverCount, evalResults, options, styles) {
  for (const s of rankedSolutions) {
    const cleanName = (s.name || 'Solution').slice(0, 20).replace(/[/\\?*[\]:]/g, '');
    const sheetTitle = `Rank ${s.rank} - ${cleanName}`.trim().slice(0, 31);
    const { rankData, items } = _buildRankSheetData(s, serverCount, evalResults, options);
    const wsRank = XLSX.utils.aoa_to_sheet(rankData);
    _styleRankSheet(wsRank, rankData, items, styles);
    XLSX.utils.book_append_sheet(wb, wsRank, sheetTitle);
  }
}

function generateMultiRankSolutionWorkbook(evalResults, exportPath = '', chassisId = '', options = {}) {
  _enforceDeliveryAuthorization(evalResults, options, chassisId);
  const wb = XLSX.utils.book_new();
  const isDiagnostic = options.diagnostic === true;
  const chassis = chassisId || evalResults.chassis || evalResults.chassisVariant || evalResults.model || 'Unknown_Chassis';
  const serverCount = evalResults.clusterSizing?.serverCount || evalResults.clusterSizing?.totalNodes || evalResults.serverCount || 1;
  const styles = _getWorkbookStyles();

  const rankedSolutions = _getRankedSolutions(evalResults, {
    allowRawFallback: isDiagnostic,
    preferRankedList: true,
    diagnostic: isDiagnostic
  });
  const hasCandidateItems = rankedSolutions.some(s => (s.skuPartsList || s.skuList || []).length > 0);
  if (!hasCandidateItems) {
    throw new Error('Cannot export multi-rank workbook without validated candidate solutions.');
  }

  const summaryData = _buildSummaryData(evalResults, chassis, serverCount, rankedSolutions, options);
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  _styleSummarySheet(wsSummary, summaryData, styles);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary & Aspects');

  _appendRankedWorkbookSheets(wb, rankedSolutions, serverCount, evalResults, options, styles);
  _appendDecisionAndEvidenceSheet(wb, evalResults);

  if (exportPath) {
    fs.mkdirSync(path.dirname(exportPath), { recursive: true });
    XLSX.writeFile(wb, exportPath);
  }

  return wb;
}

function _escapeCsvCell(val) {
  if (val === null || val === undefined) return '""';
  const str = String(val).trim();
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return `"${str}"`;
}

function _formatCsvSolutionItem(it, s, serverCount, evalResults, options = {}) {
  const { perNodeQty, nodeMult, totalQty } = outputQuantities(it, serverCount);
  const unitPrice = it.unitPriceUsd || it.price || 0;
  const extPrice = totalQty * unitPrice;
  const isFix = Boolean(it.isFixInjected || it.category === 'Mandatory Aspect Fix' || it.category === 'Aspect Rule Fix');
  const isModernized = Boolean(it.category === 'Modernized Platform Hardware' || it.role === 'Modernized Platform Hardware');
  const role = it.role || it.category || 'Standard Option';
  const rationale = it.reasoning || it.rationale || (isFix ? 'Mandatory physical dependency kit identified by 7-aspect rule engine' : (isModernized ? 'Modernized 5th Gen Emerald Rapids + DDR5-5600 Smart FIO architecture' : 'Customer specified baseline component'));
  const diagPrefix = options.diagnostic === true ? '[INTERNAL DIAGNOSTIC] ' : '';

  return [
    _escapeCsvCell(`Rank ${s.rank}`),
    _escapeCsvCell(s.name || `Strategy Rank ${s.rank}`),
    _escapeCsvCell(it.sku || it['Product #'] || ''),
    _escapeCsvCell(perNodeQty),
    _escapeCsvCell(nodeMult),
    _escapeCsvCell(totalQty),
    _escapeCsvCell(it.description || it.desc || ''),
    _escapeCsvCell(role),
    _escapeCsvCell(unitPrice),
    _escapeCsvCell(extPrice),
    _escapeCsvCell(rationale),
    _escapeCsvCell(rankReviewBadge(evalResults, s)),
    _escapeCsvCell(s.reasoning || 'No candidate validation evidence recorded'),
    _escapeCsvCell(diagPrefix + portalLabel(s))
  ].join(',');
}

/**
 * Generate a flattened, token-efficient Multi-Rank Solution CSV companion
 * suitable for ephemeral source attachment to Gemini NotebookLM via source_add.
 *
 * @param {object} evalResults - Full evaluation output
 * @param {string} [exportPath] - Optional destination file path
 * @param {object} [options] - Options (chassis, delimiter)
 * @returns {string} CSV string content
 */
function generateMultiRankSolutionCsv(evalResults, exportPath = '', options = {}) {
  _enforceDeliveryAuthorization(evalResults, options, options.chassisKey);
  const isDiagnostic = options.diagnostic === true;
  const serverCount = evalResults.clusterSizing?.serverCount || evalResults.clusterSizing?.totalNodes || evalResults.serverCount || 1;
  const rankedSolutions = _getRankedSolutions(evalResults, {
    allowRawFallback: isDiagnostic,
    preferRankedList: true,
    diagnostic: isDiagnostic
  });
  const hasCandidateItems = rankedSolutions.some(s => (s.skuPartsList || s.skuList || []).length > 0);
  if (!hasCandidateItems) {
    throw new Error('Cannot export multi-rank CSV without validated candidate solutions.');
  }

  const headers = [
    'Strategy Rank',
    'Strategy Name',
    'Part No',
    'Per-Node Qty',
    'Node Multiplier',
    'Total Qty',
    'Description',
    'Component Role',
    'Unit Price (USD)',
    'Extended Price (USD)',
    'Physical Math & Rule Engine Rationale',
    'Gemini NotebookLM Badge',
    'Agentic Guardrail & Evals Trace',
    'CLIC Status / Rule Trace'
  ];

  const rows = [headers.map(_escapeCsvCell).join(',')];

  rankedSolutions.forEach(s => {
    const items = s.skuPartsList || s.skuList || [];
    items.forEach(it => {
      rows.push(_formatCsvSolutionItem(it, s, serverCount, evalResults, options));
    });
  });

  const csvContent = rows.join('\n');
  if (exportPath) {
    const outDir = path.dirname(exportPath);
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(exportPath, csvContent, 'utf-8');
  }
  return csvContent;
}

module.exports = {
  generateRankedPortalWorkbook,
  generateProfessionalBOQ,
  generatePartnerPortalUploadBOM,
  generatePartnerPortalReadyWorkbook: generatePartnerPortalUploadBOM,
  generateMultiRankSolutionWorkbook,
  generateMultiRankSolutionCsv,
  _buildSummaryData,
  _getRankedSolutions,
  _parseStrictRankTier
};

// ── CLI Runner ─────────────────────────────────────────────────────────────
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log('Usage: node scripts/lib/boq/generate_boq_xlsx.js <input_file> [output_path.xlsx] [--tier <rank>] [--partner-portal]');
    console.log('  <input_file>        Evaluation JSON or BOQ file (.csv, .xlsx)');
    console.log('  [output_path.xlsx]  Target output path (default: outputs/temp/<name>_evaluated.xlsx)');
    console.log('  --tier <rank>       Candidate rank to export (default: 1)');
    console.log('  --partner-portal    Generate 7-column Partner Portal Upload format');
    process.exit(0);
  }

  const inputFile = path.resolve(args[0]);
  const isPartnerPortal = args.includes('--partner-portal');
  const tierIdx = args.indexOf('--tier');
  const rankTier = tierIdx !== -1 && args[tierIdx + 1] ? parseInt(args[tierIdx + 1], 10) : 1;

  let outPath = null;
  if (args[1] && !args[1].startsWith('--')) {
    outPath = path.resolve(args[1]);
  } else {
    const baseName = path.basename(inputFile, path.extname(inputFile));
    const modeName = isPartnerPortal ? 'partner_portal_upload' : `rank${rankTier}_executive`;
    outPath = path.resolve(path.join(__dirname, '..', '..', '..', 'outputs', 'temp', `${baseName}_${modeName}.xlsx`));
  }

  try {
    let evalResults = null;
    if (inputFile.endsWith('.json')) {
      evalResults = JSON.parse(fs.readFileSync(inputFile, 'utf-8'));
    } else {
      const { evaluateBOQMultiAspect } = require('./boq_evaluator.js');
      evalResults = evaluateBOQMultiAspect(inputFile);
    }

    if (isPartnerPortal) {
      generateRankedPortalWorkbook(evalResults, outPath);
      console.log(`\n✅ Generated Partner Portal Upload Workbook: ${outPath}`);
    } else {
      generateProfessionalBOQ(evalResults, outPath, evalResults.chassis || evalResults.chassisVariant || evalResults.model || 'Unknown_Chassis', rankTier);
      console.log(`\n✅ Generated Executive BOQ Workbook (Rank ${rankTier}): ${outPath}`);
    }
  } catch (err) {
    console.error(`Workbook generation error: ${err.message}`);
    process.exit(1);
  }
}
