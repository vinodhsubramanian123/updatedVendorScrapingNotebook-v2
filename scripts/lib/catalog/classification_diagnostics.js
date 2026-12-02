'use strict';
/**
 * scripts/lib/catalog/classification_diagnostics.js
 * 
 * Structured Catalog Ingestion & Classification Diagnostics Observability Engine.
 * Captures granular table-level decisions, taxonomy matching rationale, SKU extraction anomalies,
 * and rule provenance to provide immediate root-cause visibility during audits and test runs.
 */

const path = require('path');
const { safeWriteJsonAtomic } = require('../system/fs_compat.js');

const _isPresent = value => Boolean(value) && value !== '';

function _tallyOneSku(s, acc, summary) {
  const cs = s['CLIC Status'] || 'Unpublished';
  const ls = s['Lifecycle Status'] || 'Active';
  acc.clicDist[cs] = (acc.clicDist[cs] || 0) + 1;
  acc.lifeDist[ls] = (acc.lifeDist[ls] || 0) + 1;
  if (s['Lead Time'] && s['Lead Time'] !== 'Unpublished' && Number.isFinite(s.leadTimeDays)) acc.skusWithLeadTime++;
  else summary.unmeasuredLeadTimeCount++;
  if (s.priceState === 'PARSE_FAILED' || s.priceState === 'CONFLICTING_EVIDENCE') {
    summary.parseFailedPriceCount++;
  }
  if (_isPresent(s['Cost (USD)'])) acc.skusWithCost++;
  if (_isPresent(s['Price Delta (USD)'])) acc.skusWithPriceDelta++;
  if (_isPresent(s['Price per GB (USD)'])) acc.skusWithPricePerGb++;
}

function _tallyAttributeFidelity(entries, summary) {
  const acc = {
    dist: {}, clicDist: {}, lifeDist: {},
    skusWithLeadTime: 0, skusWithCost: 0, skusWithPriceDelta: 0, skusWithPricePerGb: 0
  };
  entries.forEach(e => {
    acc.dist[e.parentCategory] = (acc.dist[e.parentCategory] || 0) + (e.skuCount || (e.skus || []).length);
    (e.skus || []).forEach(s => _tallyOneSku(s, acc, summary));
  });
  return acc;
}

class ClassificationDiagnostics {
  /**
   * @param {string} chassisName 
   * @param {string} targetDir 
   */
  constructor(chassisName, targetDir) {
    this.chassisName = chassisName;
    this.targetDir = targetDir;
    this.startTime = Date.now();
    this.trace = {
      version: '1.0.0',
      chassis: chassisName,
      generatedAt: new Date().toISOString(),
      executionDurationMs: 0,
      summary: {
        totalRawTables: 0,
        validProductTables: 0,
        skippedTablesCount: 0,
        rejectedRowsCount: 0,
        parseFailedPriceCount: 0,
        unmeasuredLeadTimeCount: 0,
        selfHealedTablesCount: 0,
        selfHealedSkusCount: 0,
        totalExtractedSKUs: 0,
        totalUniqueSKUs: 0,
        totalRulesExtracted: 0,
        chassisVariantsCount: 0,
      },
      skippedTables: [],
      rejectedRows: [],
      selfHealedTables: [],
      tableDecisions: [],
      categoryDistribution: {},
      chassisVariantsMatrix: {},
      dataAnomalies: {
        priceInconsistencies: [],
        unparseablePrices: [],
        filteredPhantomSKUs: [],
        duplicateSKUs: []
      }
    };
  }

  setRawTableCount(count) {
    this.trace.summary.totalRawTables = count;
  }

  recordSkippedTable(tableIndex, reason, sampleRow = null) {
    this.trace.skippedTables.push({
      tableIndex,
      reason,
      sampleSnippet: sampleRow ? String(sampleRow).substring(0, 100) : null
    });
    this.trace.summary.skippedTablesCount++;
  }

  recordTableDecision(decision) {
    this.trace.tableDecisions.push({
      tableIndex: decision.tableIndex,
      subCategory: decision.subCategory,
      parentCategory: decision.parentCategory,
      matchedVia: decision.matchedVia || 'taxonomy_keyword',
      detectedRole: decision.detectedRole || 'Unknown',
      constraint: decision.constraint || 'N/A',
      minQty: decision.minQty || 0,
      maxQty: decision.maxQty !== undefined ? decision.maxQty : null,
      maxQtySemantics: decision.maxQtySemantics || null,
      skuCount: decision.skuCount || 0,
      rulesCount: (decision.rules || []).length
    });
  }

  recordRejectedRow(detail) {
    if (!detail) return;
    if (this.trace.rejectedRows.length < 200) {
      this.trace.rejectedRows.push(detail);
    }
    this.trace.summary.rejectedRowsCount = (this.trace.summary.rejectedRowsCount || 0) + 1;
  }

  recordAnomaly(type, detail) {
    if (this.trace.dataAnomalies[type]) {
      this.trace.dataAnomalies[type].push(detail);
    }
  }

  recordSelfHealedTable(tableIndex, parentCategory, subCategory, skuCount = 0) {
    this.trace.selfHealedTables.push({
      tableIndex,
      parentCategory,
      subCategory,
      skuCount
    });
    this.trace.summary.selfHealedTablesCount = (this.trace.summary.selfHealedTablesCount || 0) + 1;
    this.trace.summary.selfHealedSkusCount = (this.trace.summary.selfHealedSkusCount || 0) + skuCount;
  }

  finalize(finalCatalog, rulesObj) {
    this.trace.executionDurationMs = Date.now() - this.startTime;
    this.trace.summary.validProductTables = this.trace.tableDecisions.length;
    this.trace.summary.totalUniqueSKUs = finalCatalog.metadata?.totalUniqueSKUs || 0;
    this.trace.summary.totalExtractedSKUs = (finalCatalog.entries || []).reduce((acc, e) => acc + (e.skuCount || (e.skus || []).length), 0);
    this.trace.summary.totalRulesExtracted = (rulesObj.rules || []).length;
    this.trace.summary.chassisVariantsCount = (rulesObj.chassisVariants || []).length;

    const fidelity = _tallyAttributeFidelity(finalCatalog.entries || [], this.trace.summary);
    this.trace.categoryDistribution = fidelity.dist;
    this.trace.attributeFidelity = {
      skusWithLeadTime: fidelity.skusWithLeadTime,
      skusWithCost: fidelity.skusWithCost,
      skusWithPriceDelta: fidelity.skusWithPriceDelta,
      skusWithPricePerGb: fidelity.skusWithPricePerGb,
      clicStatusDistribution: fidelity.clicDist,
      lifecycleStatusDistribution: fidelity.lifeDist
    };

    // Record variants matrix summary
    this.trace.chassisVariantsMatrix = Object.keys(rulesObj.chassisVariantMatrix || {}).reduce((acc, sku) => {
      const v = rulesObj.chassisVariantMatrix[sku];
      acc[sku] = {
        description: v.description,
        formFactor: v.formFactor,
        listPrice: v.listPrice,
        diffStatus: v.diffStatus || 'BASELINE'
      };
      return acc;
    }, {});

    const historyDir = path.join(this.targetDir, 'history');
    const diagPath = path.join(historyDir, 'classification_diagnostics.json');
    safeWriteJsonAtomic(diagPath, this.trace, { validateSchema: false });
    return diagPath;
  }
}

module.exports = {
  ClassificationDiagnostics
};
