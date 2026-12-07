'use strict';
/**
 * scripts/parse_clic_modal.js — Extract Advice Text & Log Unbuildable CLIC Error Delta
 *
 * Connects to active Chrome session, targets the Advice Text container in the CLIC modal,
 * parses Rule#, Product#, Error Message, Root Cause, Action Required, and logs KnowledgeDelta.
 */

const fs = require('fs');
const xlsx = require('xlsx-js-style');
const { getOCATarget, getAnyPageTarget, connectWS, sendCommand } = require('../lib/scraper/cdp.js');
const { processPortalFeedback } = require('../lib/feedback/feedback_loop.js');
const { buildCatalogSkuIndex, cleanBaseSKU } = require('../lib/catalog/sku.js');

const UNBUILDABLE_ADVICE_MARKERS = [
  'unbuildable', 'is not buildable', 'must include', 'requires', 'cannot be selected', 'not allowed'
];

function _resolveClicSeverityTier(sev, text) {
  const lowerAdvice = text.toLowerCase();
  if (sev === 'p+' ||
    sev.includes('process control') ||
    sev.includes('process-control') ||
    lowerAdvice.includes('process control') ||
    lowerAdvice.includes('base warranty service icon')) return 'PROCESS_CONTROL';
  if (sev === 'u' ||
    sev.includes('unbuildable') ||
    (!sev && UNBUILDABLE_ADVICE_MARKERS.some(marker => lowerAdvice.includes(marker)))) return 'UNBUILDABLE';
  if (sev === 'e' || sev.includes('error')) return 'ERROR';
  if (sev === 'w' ||
    sev.includes('warning') ||
    sev.includes('advisory') ||
    (!sev && (/^warning\b/i.test(text) || lowerAdvice.includes('recommend')))) return 'WARNING';
  return 'INFO';
}

function classifyClicRowSeverity(severity = '', adviceText = '') {
  const sev = String(severity || '').trim().toLowerCase();
  const text = String(adviceText || '').trim();
  const severityTier = _resolveClicSeverityTier(sev, text);
  const isWarning = severityTier === 'WARNING';
  const isPhysicalDeploymentWarning = isWarning &&
    /\b(?:c13|c19|c20|jumper|pdu|power\s+cord|high-line|licensing\s+symmetry|redundant\s+vc|bay\s*\d+)\b/i.test(text);

  return {
    severityTier,
    isUnbuildable: severityTier === 'UNBUILDABLE',
    isProcessControl: severityTier === 'PROCESS_CONTROL',
    isError: severityTier === 'ERROR',
    isWarning,
    isPhysicalDeploymentWarning
  };
}

function _auditInformationSheet(wb, actualCounts) {
  const infoSheet = wb.Sheets['Information'] || wb.Sheets['Info'];
  if (!infoSheet) {
    return { present: false, warningCountDiscrepancy: false, reportedWarnings: null, actualWarnings: actualCounts.warnings };
  }
  const rows = xlsx.utils.sheet_to_json(infoSheet, { header: 1, defval: '' });
  let reportedWarnings = null;
  let reportedUnbuildable = null;
  let reportedErrors = null;
  let reportedProcessControl = null;

  for (const row of rows) {
    const joined = (Array.isArray(row) ? row : []).map(c => String(c ?? '').trim()).join(' ');
    const warnMatch = joined.match(/\bwarnings?\b\s*[:=-]?\s*(\d+)/i);
    if (warnMatch && reportedWarnings === null) reportedWarnings = parseInt(warnMatch[1], 10);
    const unbMatch = joined.match(/\bunbuildables?\b\s*[:=-]?\s*(\d+)/i);
    if (unbMatch && reportedUnbuildable === null) reportedUnbuildable = parseInt(unbMatch[1], 10);
    const errMatch = joined.match(/\berrors?\b\s*[:=-]?\s*(\d+)/i);
    if (errMatch && reportedErrors === null) reportedErrors = parseInt(errMatch[1], 10);
    const pcMatch = joined.match(/\b(?:process\s*control|p\+)\b\s*[:=-]?\s*(\d+)/i);
    if (pcMatch && reportedProcessControl === null) reportedProcessControl = parseInt(pcMatch[1], 10);
  }

  const warningCountDiscrepancy = reportedWarnings !== null && reportedWarnings < actualCounts.warnings;
  return {
    present: true,
    reportedWarnings,
    actualWarnings: actualCounts.warnings,
    reportedUnbuildable,
    actualUnbuildable: actualCounts.unbuildable,
    reportedErrors,
    actualErrors: actualCounts.errors,
    reportedProcessControl,
    actualProcessControl: actualCounts.processControl,
    warningCountDiscrepancy,
    note: warningCountDiscrepancy
      ? `Information sheet reported ${reportedWarnings} Warning(s), but Advice_Text contains ${actualCounts.warnings} Warning row(s). Always inspect Advice_Text directly.`
      : null
  };
}

function _auditClicBomSheet(wb) {
  const bomSheet = wb.Sheets['BOM'] || wb.Sheets['Bom'];
  if (!bomSheet) {
    return { present: false, rowCount: 0, hasServiceRows: false, omitsIconLevelServices: false, note: null };
  }
  const rows = xlsx.utils.sheet_to_json(bomSheet, { defval: '' });
  const hasServiceRows = rows.some(r => {
    const lineText = Object.values(r).map(v => String(v || '')).join(' ');
    return /\b(?:HU4B[A-Z0-9]+|HA114[A-Z0-9]+|H7J3[A-Z0-9]+|tech\s*care|support\s*service|foundation\s*care)\b/i.test(lineText);
  });
  const omitsIconLevelServices = rows.length > 0 && !hasServiceRows;
  return {
    present: true,
    rowCount: rows.length,
    hasServiceRows,
    omitsIconLevelServices,
    note: omitsIconLevelServices
      ? 'CLIC Advice BOM sheet reflects the hardware container only and omits icon-level support/service lines configured outside the hardware container.'
      : null
  };
}

function _extractMemoryConstraintPaths(text) {
  const countMatch = text.match(/quantities\s+(?:of\s+)?([\d\s/]+)\s+per\s+(\d+)?\s*processor/i);
  if (!countMatch) return null;
  const allowedQuantities = countMatch[1]
    .split('/')
    .map(n => parseInt(n.trim(), 10))
    .filter(n => Number.isFinite(n) && n >= 0);
  const processorScopeCount = countMatch[2] ? parseInt(countMatch[2], 10) : 1;
  const fioCandidateSkus = [];
  const btoCandidateSkus = [];
  for (const line of text.split(/\r?\n/)) {
    const skuMatch = line.match(/^([A-Z0-9]{4,8}-[A-Z0-9]{3}|[A-Z0-9]{6})\b/i);
    if (!skuMatch) continue;
    const sku = cleanBaseSKU(skuMatch[1]);
    if (/\bFIO\b/i.test(line) || /-F21$/i.test(sku)) fioCandidateSkus.push(sku);
    else btoCandidateSkus.push(sku);
  }
  return { allowedQuantities, processorScopeCount, fioCandidateSkus, btoCandidateSkus };
}

function _extractProcessControlLicensePaths(text) {
  const baseMatch = text.match(/Base SKU\s*\(([A-Z0-9-]+)\)/i);
  if (!baseMatch && !/\bCOM\s+SKU\b/i.test(text)) return null;
  const defaultBaseSku = baseMatch ? cleanBaseSKU(baseMatch[1]) : 'R7A11AAE';
  const akaSplit = text.split(/For customers who have a VALID HPE OneView AKA/i);
  const standardSection = akaSplit[0] || '';
  const akaSection = akaSplit[1] || '';
  const skuRx = /\b([RSE][A-Z0-9]{4,8}AAE|[A-Z0-9]{5}[A-Z])\b/g;
  const standardReplacements = [...new Set((standardSection.match(skuRx) || []).map(cleanBaseSKU))].filter(s => s !== defaultBaseSku);
  const akaContractReplacements = [...new Set((akaSection.match(skuRx) || []).map(cleanBaseSKU))].filter(s => s !== defaultBaseSku);
  return { defaultBaseSku, standardReplacements, akaContractReplacements };
}

function _extractSupplySteeringTarget(text) {
  const m = text.match(/driving\s+demand\s+toward\s+SKU\s*\(?([A-Z0-9-]+)\)?/i) ||
    text.match(/(?:substitute|replace)\s+(?:with\s+)?SKU\s*\(?([A-Z0-9-]+)\)?/i);
  return m ? cleanBaseSKU(m[1]) : null;
}

function _extractSkuPriceAndCapacity(entry) {
  if (!entry) return { listPrice: null, capacityGb: null };
  const s = entry.skuData || entry;
  const rawPrice = s.listPrice ?? s['List Price (USD)'] ?? s['Unit Price (USD)'];
  const parsedPrice = Number(String(rawPrice ?? '').replace(/[$,]/g, ''));
  const listPrice = Number.isFinite(parsedPrice) && rawPrice !== null && rawPrice !== '' ? parsedPrice : null;
  let capacityGb = Number(s.canonicalSpecs?.capacityGb);
  if (!Number.isFinite(capacityGb) || capacityGb <= 0) {
    const desc = String(s.Description || s.description || '');
    const tb = desc.match(/(\d+(?:\.\d+)?)\s*tb\b/i);
    const gb = desc.match(/(\d+)\s*gb\b/i);
    capacityGb = tb ? parseFloat(tb[1]) * 1000 : (gb ? parseFloat(gb[1]) : null);
  }
  return { listPrice, capacityGb: Number.isFinite(capacityGb) ? capacityGb : null };
}

function _evaluateSteeredSkuParity(sourceSku, targetSku, catalogData) {
  if (!targetSku || !catalogData) return { verified: false, reason: 'No catalog context supplied for target parity check' };
  const idx = buildCatalogSkuIndex(catalogData);
  const srcEntry = idx.get(cleanBaseSKU(sourceSku));
  const tgtEntry = idx.get(cleanBaseSKU(targetSku));
  if (!srcEntry || !tgtEntry) return { verified: false, reason: `Missing ${!srcEntry ? sourceSku : targetSku} in target catalog` };
  const src = _extractSkuPriceAndCapacity(srcEntry);
  const tgt = _extractSkuPriceAndCapacity(tgtEntry);
  const capacityOk = src.capacityGb === null || tgt.capacityGb === null || tgt.capacityGb >= src.capacityGb;
  const priceOk = src.listPrice !== null && tgt.listPrice !== null && tgt.listPrice <= src.listPrice;
  const unitSavingsUsd = src.listPrice !== null && tgt.listPrice !== null ? (src.listPrice - tgt.listPrice) : null;
  return { verified: capacityOk && priceOk, capacityOk, priceOk, sourceListPrice: src.listPrice, targetListPrice: tgt.listPrice, unitSavingsUsd };
}

function extractResolutionPaths(adviceText) {
  const text = String(adviceText || '');
  const resolutionPaths = [];
  const memConstraint = _extractMemoryConstraintPaths(text);
  if (memConstraint) {
    resolutionPaths.push({
      pathId: 'COMBINATORY_EXACT_CAPACITY',
      strategy: 'EXACT_CAPACITY_DIMM_SUBSTITUTION',
      allowedQuantities: memConstraint.allowedQuantities,
      processorScopeCount: memConstraint.processorScopeCount,
      candidateSkus: memConstraint.fioCandidateSkus,
      btoCandidateSkus: memConstraint.btoCandidateSkus
    });
    resolutionPaths.push({
      pathId: 'SAME_SKU_COUNT_STEP_UP',
      strategy: 'MIN_VALID_COUNT_STEP_UP',
      allowedQuantities: memConstraint.allowedQuantities,
      processorScopeCount: memConstraint.processorScopeCount
    });
  }
  const pcLicense = _extractProcessControlLicensePaths(text);
  if (pcLicense) {
    resolutionPaths.push({
      pathId: 'PROCESS_CONTROL_DEFAULT_BASE',
      sku: pcLicense.defaultBaseSku,
      standardReplacements: pcLicense.standardReplacements,
      akaContractReplacements: pcLicense.akaContractReplacements
    });
  }
  const steeredTargetSku = _extractSupplySteeringTarget(text);
  if (steeredTargetSku) {
    resolutionPaths.push({ pathId: 'SUPPLY_STEERING_TARGET', targetSku: steeredTargetSku, isSupplySteering: true });
  }
  if (/\b(?:or|alternatively|instead)\b/i.test(text)) {
    text.split(/\b(?:or|alternatively|instead)\b/i).forEach((p, idx) => {
      if (p.trim().length > 3) resolutionPaths.push({ pathId: `Path_${String.fromCharCode(65 + idx)}`, suggestion: p.trim() });
    });
  }
  return resolutionPaths;
}

function _triageErrorSeverityItem(ruleNum, productNum, text, catalogData) {
  const steeredTargetSku = _extractSupplySteeringTarget(text);
  const isHardSupplyBlock = /\bunavailable\s+due\s+to\s+global\b/i.test(text) || /process\s+control\s+will\s+appear/i.test(text);
  if (steeredTargetSku && !isHardSupplyBlock) {
    const parity = _evaluateSteeredSkuParity(productNum, steeredTargetSku, catalogData);
    return parity.verified
      ? {
          severityTier: 'ERROR',
          actionDisposition: 'AUTO_REMEDIATE_BENEFICIAL_ERROR',
          requiresBomMutation: true,
          preserveCustomerAsk: false,
          steeredTargetSku,
          parity
        }
      : {
          severityTier: 'ERROR',
          actionDisposition: 'TWEAKABLE_CUSTOMER_CONFIRMATION',
          requiresBomMutation: false,
          preserveCustomerAsk: true,
          steeredTargetSku,
          parity
        };
  }
  return {
    severityTier: 'ERROR',
    actionDisposition: isHardSupplyBlock ? 'BLOCKING_SUPPLY_CONSTRAINT' : 'TWEAKABLE_CUSTOMER_CONFIRMATION',
    requiresBomMutation: isHardSupplyBlock,
    preserveCustomerAsk: !isHardSupplyBlock,
    steeredTargetSku
  };
}

function triageClicAdviceItem(rowFields = {}, catalogData = null) {
  const classification = classifyClicRowSeverity(rowFields.severity, rowFields.adviceText);
  const text = String(rowFields.adviceText || '');
  const ruleNum = String(rowFields.ruleNum || '');
  const productNum = cleanBaseSKU(rowFields.productNum || '');

  if (classification.isUnbuildable) {
    return {
      severityTier: 'UNBUILDABLE',
      actionDisposition: 'MANDATORY_FIX',
      requiresBomMutation: true,
      preserveCustomerAsk: false,
      resolutionPaths: extractResolutionPaths(text)
    };
  }
  if (classification.isProcessControl) {
    return {
      severityTier: 'PROCESS_CONTROL',
      actionDisposition: 'MANDATORY_PROCESS_CONTROL',
      requiresBomMutation: true,
      preserveCustomerAsk: false,
      licensePaths: _extractProcessControlLicensePaths(text)
    };
  }
  if (classification.isError) {
    return _triageErrorSeverityItem(ruleNum, productNum, text, catalogData);
  }
  return {
    severityTier: classification.severityTier,
    actionDisposition: 'ADVISORY_REMARK_ONLY',
    requiresBomMutation: false,
    preserveCustomerAsk: true,
    isPhysicalDeploymentWarning: classification.isPhysicalDeploymentWarning
  };
}

function _pickRowField(r, keys) {
  for (const k of keys) {
    const val = r[k];
    if (val !== undefined && val !== null && String(val).trim() !== '') return String(val).trim();
  }
  return '';
}

function _extractClicRowFields(r) {
  return {
    itemNum: _pickRowField(r, ['Item', 'Item#', 'Item #']),
    subitemNum: _pickRowField(r, ['Subitem', 'Subitem#', 'Sub-Item']),
    ruleNum: _pickRowField(r, ['Rule Number', 'Rule#', 'Rule #', 'Rule', 'Rule ID']),
    productNum: _pickRowField(r, ['Product Number', 'Product#', 'Product #', 'Product', 'SKU']),
    adviceText: _pickRowField(r, ['Advice Text', 'AdviceText', 'Message']),
    desc: _pickRowField(r, ['Description']),
    severity: _pickRowField(r, ['Severity', 'Type', 'Level']).toLowerCase()
  };
}

function _processClicAdviceRow(rowFields, targetCatalogDir, buckets, options = {}) {
  const { itemNum, subitemNum, ruleNum, productNum, adviceText, desc, severity } = rowFields;
  const classification = classifyClicRowSeverity(severity, adviceText);
  const triage = triageClicAdviceItem(rowFields, options.catalogData || null);

  if (classification.isWarning || triage.severityTier === 'INFO') {
    const warnEntry = {
      itemNum, subitemNum, ruleNum, productNum, description: desc, adviceText,
      severity: 'WARNING', severityTier: classification.severityTier,
      isPhysicalDeploymentWarning: classification.isPhysicalDeploymentWarning, triage
    };
    buckets.advisories.push(warnEntry);
    if (classification.isPhysicalDeploymentWarning) buckets.physicalDeploymentWarnings.push(warnEntry);
    console.log(`  ℹ️ Advisory Warning (Ignored for buildability): Rule ${ruleNum.padEnd(10)} | SKU: ${productNum}`);
    return;
  }

  if (classification.isProcessControl) {
    buckets.processControlBlockers.push({
      itemNum, subitemNum, ruleNum, productNum, description: desc, adviceText,
      severity: 'PROCESS_CONTROL', severityTier: classification.severityTier, triage
    });
    console.log(`  🚦 Process Control (P+) Release Blocker: Rule ${ruleNum.padEnd(10)} | SKU: ${productNum}`);
    return;
  }

  if (classification.isError && !classification.isUnbuildable) {
    buckets.nonUnbuildableErrors.push({
      itemNum, subitemNum, ruleNum, productNum, description: desc, adviceText,
      severity: 'ERROR', severityTier: classification.severityTier, triage
    });
    console.log(`  ⚠️ Error [${triage.actionDisposition}]: Rule ${ruleNum.padEnd(10)} | SKU: ${productNum}`);
    return;
  }

  const resolutionPaths = extractResolutionPaths(adviceText);
  const feedbackPayload = `[CLIC RULE ${ruleNum || 'PORTAL'}] Product ${productNum}: ${adviceText}`;
  let delta = { deltaId: null, ruleUpdate: null };
  if (options.persistFeedback !== false) {
    try {
      delta = processPortalFeedback(feedbackPayload, targetCatalogDir);
    } catch (err) {
      console.warn(`  ⚠️ Failed to log feedback for rule ${ruleNum}:`, err.message);
    }
  }
  buckets.results.push({
    itemNum, subitemNum, ruleNum, productNum, description: desc, adviceText,
    severity: 'UNBUILDABLE', severityTier: classification.severityTier,
    resolutionPaths, triage, deltaId: delta.deltaId, ruleUpdate: delta.ruleUpdate
  });
  console.log(`  ✅ Logged Unbuildable Rule ${ruleNum.padEnd(10)} | SKU: ${productNum.padEnd(12)} -> Delta: ${delta.deltaId || 'READ_ONLY'}`);
}

/**
 * Parse an exported CLIC Advice Excel file (e.g. CLIC_Advice_TempUCID.xlsx)
 * @param {string} excelPath Path to CLIC advice workbook
 * @param {string} targetCatalogDir Target catalog directory
 * @param {object} [options] Optional controls ({ persistFeedback, catalogData })
 */
function parseClicAdviceExcel(excelPath, targetCatalogDir = 'outputs/ProLiant/Gen11/DL380_Gen11', options = {}) {
  if (!fs.existsSync(excelPath)) {
    throw new Error(`CLIC Advice Excel file not found: ${excelPath}`);
  }

  const wb = xlsx.readFile(excelPath);
  const adviceSheet = wb.Sheets['Advice_Text'] || wb.Sheets['Advice Text'] || wb.Sheets['Advice'] || wb.Sheets[wb.SheetNames[0]];
  if (!adviceSheet) {
    throw new Error(`Could not find Advice_Text sheet in ${excelPath}`);
  }

  const rows = xlsx.utils.sheet_to_json(adviceSheet);
  console.log(`📑 Ingesting ${rows.length} CLIC advice items from: ${excelPath}`);

  const buckets = {
    results: [],
    advisories: [],
    physicalDeploymentWarnings: [],
    processControlBlockers: [],
    nonUnbuildableErrors: []
  };
  const seenRules = new Set();

  for (const r of rows) {
    const rowFields = _extractClicRowFields(r);
    if (!rowFields.adviceText || rowFields.adviceText.length < 5) continue;

    const dedupKey = `${rowFields.itemNum}_${rowFields.subitemNum}_${rowFields.ruleNum}_${rowFields.productNum}_${rowFields.adviceText.substring(0, 40)}`;
    if (seenRules.has(dedupKey)) continue;
    seenRules.add(dedupKey);

    _processClicAdviceRow(rowFields, targetCatalogDir, buckets, options);
  }

  const { results, advisories, physicalDeploymentWarnings, processControlBlockers, nonUnbuildableErrors } = buckets;
  const informationSheetSummary = _auditInformationSheet(wb, {
    warnings: advisories.length,
    unbuildable: results.length,
    errors: nonUnbuildableErrors.length,
    processControl: processControlBlockers.length
  });
  const bomSheetSummary = _auditClicBomSheet(wb);

  results.unbuildableErrors = results;
  results.processControlBlockers = processControlBlockers;
  results.nonUnbuildableErrors = nonUnbuildableErrors;
  results.advisories = advisories;
  results.warnings = advisories;
  results.physicalDeploymentWarnings = physicalDeploymentWarnings;
  results.informationSheetSummary = informationSheetSummary;
  results.bomSheetSummary = bomSheetSummary;
  results.totalIngested = results.length + advisories.length + processControlBlockers.length + nonUnbuildableErrors.length;

  return results;
}

async function parseLiveCdpModal(targetCatalogDir = 'outputs/ProLiant/Gen12/DL380_Gen12_SFF') {
  console.log(`🔍 Connecting to live browser on port 9222...`);
  let target = await getOCATarget();
  if (!target) target = await getAnyPageTarget();

  if (!target) {
    console.error(`❌ No active browser target found on port 9222.`);
    process.exit(1);
  }

  const ws = await connectWS(target.webSocketDebuggerUrl);

  const adviceRes = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const adviceBox = document.querySelector('.advice-text, [class*="AdviceText"], [class*="advice"], #adviceTextContainer, .ui-dialog-content');
      const tableRows = Array.from(document.querySelectorAll('table tr')).map(r => r.innerText.trim());
      const fullText = document.body ? document.body.innerText : '';
      return {
        fullTextSnippet: fullText.substring(0, 1500),
        tableRowsSnippet: tableRows.filter(t => t.includes('Unbuildable') || t.includes('Rule#')).join('\n')
      };
    })()`,
    returnByValue: true
  });

  const adviceData = (adviceRes && adviceRes.result) ? adviceRes.result.value : {};
  console.log(`📋 Live Advice Scraped:`, adviceData.tableRowsSnippet || adviceData.fullTextSnippet);

  ws.close();
}

async function main() {
  console.log(`================================================================`);
  console.log(`🔍 CLIC ADVICE INGESTION & UNBUILDABLE ROOT CAUSE LOGGER`);
  console.log(`================================================================\n`);

  const args = process.argv.slice(2);
  const excelFile = args.find(a => a.endsWith('.xlsx') || a.endsWith('.xls') || a.endsWith('.csv'));

  if (excelFile) {
    const targetDir = args.find(a => a.startsWith('outputs/')) || 'outputs/ProLiant/Gen11/DL380_Gen11';
    const deltas = parseClicAdviceExcel(excelFile, targetDir);
    console.log(`\n🎉 Processed ${deltas.length} CLIC knowledge rules successfully.`);
  } else {
    await parseLiveCdpModal();
  }

  console.log(`\n================================================================`);
  console.log(`🎉 CLIC ADVICE PROCESSING COMPLETE`);
  console.log(`================================================================\n`);
}

if (require.main === module) {
  main().catch(err => {
    console.error('Error parsing CLIC modal:', err);
    process.exit(1);
  });
}

module.exports = {
  classifyClicRowSeverity,
  extractResolutionPaths,
  triageClicAdviceItem,
  parseClicAdviceExcel,
  parseLiveCdpModal
};
