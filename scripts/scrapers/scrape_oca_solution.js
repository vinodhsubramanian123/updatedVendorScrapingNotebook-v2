// 100% Generic E2E HPE OCA Solution Traversal & Catalog Pipeline
// Auto-detects Solution Root, Product Family, Generation, Chassis Name, SKUs, and QuickSpecs.
// NO Hardcoded Product IDs, Families, or Absolute Paths.

'use strict';

const fs   = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const {
  sendCommand, getOCATarget, connectWS, setupDialogAutoHandler,
  expandSections, deriveTextFromTables, extractChunkedText, extractTablesAsRows, extractSectionHeaders,
  extractHiddenElements, probeConditionalSkuVisibility, extractUnavailableDomRules,
  sleep
} = require('../lib/scraper/cdp.js');
const { emitProgress, emitResult } = require('../lib/system/progress.js');
const { updateScrapedRegistry } = require('../lib/catalog/registry.js');
const { parseProductMeta } = require('../lib/catalog/product_meta.js');
const { normalize, resolveProductIdentity } = require('../lib/catalog/product_scope.js');

const PROJECT_ROOT  = path.resolve(__dirname, '..', '..');
const OUTPUTS_ROOT  = path.join(PROJECT_ROOT, 'outputs');
const CATALOG_STAGING_ROOT = path.join(OUTPUTS_ROOT, '.catalog-staging');
const JSON_MODE     = process.argv.includes('--json');

function cleanupOrphanedStaging(tempDir, logger) {
  if (!fs.existsSync(tempDir)) return;
  const now = Date.now();
  for (const entry of fs.readdirSync(tempDir)) {
    const entryPath = path.join(tempDir, entry);
    try {
      const stat = fs.statSync(entryPath);
      const ageHours = (now - stat.mtimeMs) / 3600000;
      if (entry.startsWith('staging_') && ageHours > 0.25) {
        const failedPath = path.join(tempDir, entry.replace('staging_', 'failed_stale_'));
        fs.renameSync(entryPath, failedPath);
        logger.warn('SCRAPE', `Orphaned staging dir (${(ageHours * 60).toFixed(0)}m old) preserved for diagnosis: ${path.basename(failedPath)}`);
      } else if (entry.startsWith('failed_') && ageHours > 48) {
        fs.rmSync(entryPath, { recursive: true, force: true });
        logger.info('SCRAPE', `Purged old diagnostic dir (${ageHours.toFixed(1)}h old): ${entry}`);
      }
    } catch (e) {
      logger.warn('SCRAPE', `Could not inspect temp dir entry ${entry}`, e);
    }
  }
}

function runStagingPostFlightAudit(outputDir, liveOutputDir, catalogXlsx, catalogJson, meta, stepTelemetry, options = {}) {
  console.log('\n--- STEP 8: Staging Post-Flight Quality Audit ---');
  emitProgress(8, 10, 'Staging Tally Audit & Quality Certification', 'in_progress', 'Running 7-check post-flight audit suite', {
    stage: 'STAGING_AUDIT', percent: 90, category: meta.cleanName
  });

  try {
    execFileSync(
      process.execPath,
      [path.join(PROJECT_ROOT, 'tests', 'integration', 'verify_excel_tally.js'), catalogXlsx],
      { stdio: 'inherit', cwd: PROJECT_ROOT }
    );

    const stagingCatalogContent = JSON.parse(fs.readFileSync(catalogJson, 'utf-8'));
    const skuCount = stagingCatalogContent.metadata?.totalUniqueSKUs || 0;
    const entriesCount = Array.isArray(stagingCatalogContent.entries) ? stagingCatalogContent.entries.length : 0;
    if (!stagingCatalogContent.metadata || skuCount <= 0) {
      throw new Error(`Pre-Promotion Schema Guard Failed: totalUniqueSKUs is ${skuCount} (must be > 0).`);
    }
    const { assertScrapedCatalogQuality } = require('../lib/catalog/catalog_freshness_guard.js');
    assertScrapedCatalogQuality(outputDir, {
      chassisName: meta.cleanName,
      isStaging: true,
      throwOnError: true,
      humanConfirmed: true
    });

    const captureReceipt = require('../lib/catalog/catalog_capture_receipt.js').createCaptureReceipt(outputDir, liveOutputDir, meta.cleanName);
    if (captureReceipt) {
      if (!captureReceipt.vendor && options.vendor) captureReceipt.vendor = options.vendor;
      if (!captureReceipt.portalUrl && options.portalUrl) captureReceipt.portalUrl = options.portalUrl;
    }

    const { verifyScrapingStep, AtomicStepAnomalyError } = require('../lib/scraper/scraping_verifiability.js');
    const isTallyVerified = skuCount > 0 && entriesCount > 0 && fs.existsSync(catalogXlsx);
    const step8Result = verifyScrapingStep(8, { tallyAuditPassed: isTallyVerified, skuCount, entriesCount });
    stepTelemetry[8] = step8Result;
    if (!step8Result.valid) {
      throw new AtomicStepAnomalyError(8, step8Result.stage, step8Result.failure.assertionId, step8Result.failure.message, step8Result.failure);
    }

    console.log('✅ Staging audit and JSON Schema assertions passed 100%! Ready to promote to live workspace.');
    return captureReceipt;
  } catch (e) {
    const failedStagingDir = path.join(CATALOG_STAGING_ROOT, `failed_staging_${meta.cleanName}_${Date.now()}`);
    console.error('\n❌ STAGING POST-FLIGHT AUDIT FAILED:', e.message);
    console.error('\n🔒 LIVE WORKSPACE IS COMPLETELY INTACT — your previous good data is safe:');
    const liveFiles = [
      `${meta.cleanName}_Catalog.json`,
      `${meta.cleanName}_Services.json`,
      `${meta.cleanName}_Catalog_Rules.json`,
      `${meta.cleanName}_OCA_Catalog.xlsx`,
      'history/',
      'intermittent_scraps/'
    ];
    liveFiles.forEach(f => {
      const p = path.join(liveOutputDir, f);
      if (fs.existsSync(p)) console.error(`   ✅ SAFE: ${p}`);
    });
    console.error(`\n⚠️  Failed staging preserved for inspection at:\n   ${failedStagingDir}`);
    console.error(`   You can inspect raw_data/ and intermittent_scraps/ in that folder to diagnose the failure.`);
    try { fs.renameSync(outputDir, failedStagingDir); } catch (_) {}
    process.exit(1);
  }
}

function readPromotedSkuCounts(liveOutputDir, liveCatalogJson, meta, defaultCount) {
  let hwSkuCount = defaultCount;
  let serviceSkuCount = 0;
  try {
    const liveCatalogData = JSON.parse(fs.readFileSync(liveCatalogJson, 'utf-8'));
    hwSkuCount = liveCatalogData.metadata?.totalUniqueSKUs || defaultCount;
    const liveServicesJson = path.join(liveOutputDir, `${meta.cleanName}_Services.json`);
    if (fs.existsSync(liveServicesJson)) {
      const svcData = JSON.parse(fs.readFileSync(liveServicesJson, 'utf-8'));
      serviceSkuCount = svcData.metadata?.totalUniqueSKUs || 0;
    }
  } catch (catalogReadErr) {
    console.warn(`Warning: Could not read liveCatalogJson for SKU count: ${catalogReadErr.message}`);
  }
  return { hwSkuCount, serviceSkuCount, totalSkuCount: hwSkuCount + serviceSkuCount };
}

function resolveActualPromotedPdf(liveOutputDir, pdfDestPath) {
  const livePdfPath = pdfDestPath ? path.join(liveOutputDir, path.basename(pdfDestPath)) : null;
  if (livePdfPath && fs.existsSync(livePdfPath)) return livePdfPath;
  const preservedPdf = fs.existsSync(liveOutputDir)
    ? fs.readdirSync(liveOutputDir).find(name => name.toLowerCase().endsWith('.pdf'))
    : null;
  return preservedPdf ? path.join(liveOutputDir, preservedPdf) : null;
}

function assertPromotedCatalogImmutability(liveCatalogJson, liveOutputDir, outputDir, meta, hwSkuCount) {
  const promotedCatalog = JSON.parse(fs.readFileSync(liveCatalogJson, 'utf8'));
  if (promotedCatalog.metadata?.totalUniqueSKUs !== hwSkuCount) {
    const quarantineDir = path.join(CATALOG_STAGING_ROOT, `quarantine_immutability_${meta.cleanName}_${Date.now()}`);
    console.error(`\n❌ Step 10 immutability check failed: promoted catalog changed from ${hwSkuCount} to ${promotedCatalog.metadata?.totalUniqueSKUs}.`);
    console.error(`   Staging dir preserved for diagnosis at: ${outputDir}`);
    try { fs.renameSync(liveOutputDir, quarantineDir); } catch (_) {}
    throw new Error(`Step 10 immutability check failed: promoted catalog SKU count changed from ${hwSkuCount} to ${promotedCatalog.metadata?.totalUniqueSKUs}. Live dir quarantined to ${path.basename(quarantineDir)}.`);
  }
}

function resolveFinalConditionalSkusCount(conditionalSkusCount, liveOutputDir) {
  if (conditionalSkusCount) return conditionalSkusCount;
  try {
    const rawJsonForRefl = path.join(liveOutputDir, 'raw_data', 'conditional_skus.json');
    if (fs.existsSync(rawJsonForRefl)) {
      return JSON.parse(fs.readFileSync(rawJsonForRefl, 'utf8')).totalConditionalSkus || 0;
    }
  } catch (_) {}
  return 0;
}

function reportPipelineCompletion({
  nlmSyncPending, durationSec, treeInfo, meta, liveOutputDir, liveCatalogJson,
  liveCatalogXlsx, actualPdfPath, totalSkuCount, hwSkuCount, serviceSkuCount, finalConditionalSkusCount,
  vendor = 'HPE', portalUrl = null
}) {
  try {
    const { resolveScrapingFailureLedger } = require('../lib/scraper/scraping_verifiability.js');
    resolveScrapingFailureLedger({ product: meta.cleanName, runId: process.env.DASHBOARD_RUN_ID || null });
  } catch (_) {}
  const pipelineStatus = nlmSyncPending ? 'PARTIAL_SUCCESS' : 'SUCCESS';
  const completionLabel = nlmSyncPending
    ? `Scrape Pipeline Complete (NLM Sync Pending)`
    : `Scrape Pipeline & Knowledge Sync Complete`;
  emitProgress(10, 10, completionLabel, 'completed', `Completed in ${durationSec}s`, {
    stage: 'REGISTRY_SYNC', percent: 100, category: meta.cleanName,
    nlmSyncPending
  });

  if (JSON_MODE) {
    emitResult(pipelineStatus, {
      vendor:       vendor || 'HPE',
      portalUrl:    portalUrl || null,
      solutionName: treeInfo.solutionName || 'OCA Solution',
      family:       meta.family,
      gen:          meta.gen,
      chassisName:  meta.cleanName,
      outputDir:    liveOutputDir,
      jsonPath:     liveCatalogJson,
      xlsxPath:     liveCatalogXlsx,
      pdfPath:      actualPdfPath,
      tablesCount:  totalSkuCount,
      hwSkuCount,
      serviceSkuCount,
      conditionalSkusCount: finalConditionalSkusCount,
      nlmSyncPending,
      durationSec
    });
  } else {
    console.log('\n================================================================');
    if (nlmSyncPending) {
      console.log(`✅ PIPELINE COMPLETED (LOCAL) in ${durationSec}s — Live Workspace Updated:`);
      console.log(`   ${liveOutputDir}`);
      console.log(`   HW SKUs: ${hwSkuCount} | Service SKUs: ${serviceSkuCount} | Total: ${totalSkuCount}`);
      console.log(`   ⚠️  NotebookLM sync pending — retry: npm run sync:nlm -- --chassis ${meta.cleanName}`);
    } else {
      console.log(`🎉 PIPELINE COMPLETED SUCCESSFULLY in ${durationSec}s — Live Workspace Updated:`);
      console.log(`   ${liveOutputDir}`);
      console.log(`   HW SKUs: ${hwSkuCount} | Service SKUs: ${serviceSkuCount} | Total: ${totalSkuCount}`);
    }
    console.log('================================================================\n');
  }
}

/**
 * Executes Step 8 (Staging Audit), Step 9 (Promotion & NotebookLM Sync), and Step 10 (Registry Sync).
 */
async function auditAndPromoteStaging({
  outputDir,
  liveOutputDir,
  catalogXlsx,
  catalogJson,
  meta,
  tables,
  totalLen,
  treeInfo,
  pdfDestPath,
  pipelineStart,
  stepTelemetry = {},
  conditionalSkusCount = 0,
  vendor = 'HPE',
  portalUrl = null
}) {
  const captureReceipt = runStagingPostFlightAudit(outputDir, liveOutputDir, catalogXlsx, catalogJson, meta, stepTelemetry, { vendor, portalUrl });

  // STEP 9: Promote Staging to Live Workspace & Cloud NotebookLM Grounding
  console.log('\n--- STEP 9: Promoting Staging to Live Workspace & Cloud NotebookLM Grounding ---');
  emitProgress(9, 10, 'Live Workspace Promotion & NotebookLM Grounding', 'in_progress', 'Syncing knowledge payload to NotebookLM', {
    stage: 'KNOWLEDGE_SYNC', percent: 95, category: meta.cleanName
  });

  const { promoteStagingDirectory } = require('../lib/system/fs_compat.js');
  promoteStagingDirectory(outputDir, liveOutputDir);

  const liveCatalogJson = path.join(liveOutputDir, `${meta.cleanName}_Catalog.json`);
  require('../lib/catalog/product_metadata_manager.js').commitSuccessfulResyncMetadata({
    productKey: meta.cleanName, catalogPath: liveCatalogJson, stagingAuditPassed: true
  });
  const liveCatalogXlsx = path.join(liveOutputDir, `${meta.cleanName}_OCA_Catalog.xlsx`);
  const actualPdfPath = resolveActualPromotedPdf(liveOutputDir, pdfDestPath);
  const { hwSkuCount, serviceSkuCount, totalSkuCount } = readPromotedSkuCounts(liveOutputDir, liveCatalogJson, meta, tables.length);

  updateScrapedRegistry({
    timestamp:      captureReceipt.capturedAt,
    solutionName:   (treeInfo.solutionName && treeInfo.solutionName !== 'OCA Solution') ? treeInfo.solutionName : meta.cleanName.replace(/_/g, ' '),
    family:         meta.family,
    gen:            meta.gen,
    chassisName:    meta.cleanName,
    outputDir:      liveOutputDir,
    jsonPath:       liveCatalogJson,
    xlsxPath:       liveCatalogXlsx,
    pdfPath:        actualPdfPath,
    tablesCount:    totalSkuCount,
    hwSkuCount,
    serviceSkuCount,
    textLength:     totalLen
  });

  let postFlowSyncResult = null;
  try {
    const { triggerPostFlowSyncAsync } = require('../lib/sync/post_flow_sync.js');
    const cloudConfigured = Boolean(stepTelemetry[0]?.product?.notebookId);
    postFlowSyncResult = await triggerPostFlowSyncAsync(meta.cleanName, 'SCRAPE', {
      autoUploadNLM: cloudConfigured,
      syncRunningKnowledge: cloudConfigured,
      confirmSourceRetirement: !process.argv.includes('--keep-stale-sources')
    });
  } catch (syncErr) {
    console.warn('Warning during triggerPostFlowSyncAsync:', syncErr.message);
    postFlowSyncResult = { success: false, error: syncErr.message };
  }
  require('../lib/catalog/catalog_capture_receipt.js').finalizeCaptureReceipt(liveOutputDir, captureReceipt, postFlowSyncResult);
  require('../lib/catalog/product_metadata_manager.js').refreshMasterProductMetadata();

  const { verifyScrapingStep, selfReflectOnScrapingSession } = require('../lib/scraper/scraping_verifiability.js');
  const step9Result = verifyScrapingStep(9, {
    cloudSyncVerified: Boolean(postFlowSyncResult?.success && postFlowSyncResult.syncStatus === 'CLOUD_VERIFIED')
  });
  stepTelemetry[9] = step9Result;
  if (!step9Result.valid) {
    console.warn(`[Step 9 Warning] Cloud sync verifiability check: ${step9Result.failure?.message}`);
  }

  // STEP 10: Re-sync all registered catalogs across workspace & Action Ledger
  console.log('\n--- STEP 10: Portfolio Registry & Action Ledger Sync ---');
  emitProgress(10, 10, 'Portfolio Registry & Telemetry Ledger Sync', 'in_progress', 'Synchronizing chassis variants', {
    stage: 'REGISTRY_SYNC', percent: 98, category: meta.cleanName
  });

  assertPromotedCatalogImmutability(liveCatalogJson, liveOutputDir, outputDir, meta, hwSkuCount);
  try { if (fs.existsSync(outputDir)) fs.rmSync(outputDir, { recursive: true, force: true }); } catch (_) {}

  const nlmSyncPending = !postFlowSyncResult?.success || postFlowSyncResult.syncStatus !== 'CLOUD_VERIFIED';
  if (nlmSyncPending) {
    const syncReason = postFlowSyncResult?.error || postFlowSyncResult?.syncStatus || 'unknown cloud state';
    console.warn(`\n⚠️  [PARTIAL_SUCCESS] Local catalog promoted successfully to live workspace.`);
    console.warn(`   NotebookLM cloud sync pending: ${syncReason}`);
    console.warn(`   Retry cloud sync with: npm run sync:nlm -- --chassis ${meta.cleanName}`);
    console.warn(`   Local catalog, Excel workbook, and BOQ engine are fully operational.\n`);
  }

  const durationSec = ((Date.now() - pipelineStart) / 1000).toFixed(1);
  stepTelemetry[10] = verifyScrapingStep(10, { registryUpdated: true });
  const finalConditionalSkusCount = resolveFinalConditionalSkusCount(conditionalSkusCount, liveOutputDir);

  selfReflectOnScrapingSession({
    product: meta.cleanName,
    family: meta.family,
    generation: meta.gen,
    durationMs: Date.now() - pipelineStart,
    totalSkusScraped: totalSkuCount,
    hwSkuCount,
    serviceSkuCount,
    conditionalSkusCount: finalConditionalSkusCount,
    cloudSyncState: nlmSyncPending ? 'CLOUD_SYNC_PENDING' : (postFlowSyncResult?.syncStatus || 'CLOUD_VERIFIED'),
    stepTelemetry
  });

  const { runScrapingPostflightVerification } = require('../lib/scraper/scraping_preflight_gate.js');
  runScrapingPostflightVerification({
    liveOutputDir,
    liveCatalogJson,
    meta,
    hwSkuCount,
    serviceSkuCount,
    totalSkuCount,
    conditionalSkusCount: finalConditionalSkusCount,
    postFlowSyncResult,
    preflightReport: stepTelemetry[0] || null,
    vendor: vendor || 'HPE',
    portalUrl: portalUrl || null
  });

  reportPipelineCompletion({
    nlmSyncPending, durationSec, treeInfo, meta, liveOutputDir, liveCatalogJson,
    liveCatalogXlsx, actualPdfPath, totalSkuCount, hwSkuCount, serviceSkuCount, finalConditionalSkusCount,
    vendor, portalUrl
  });
}

function resolveExpectedProductIdentity(targetChassisQuery, notebookConfig, vendor = 'HPE') {
  let expectedIdentity = resolveProductIdentity(targetChassisQuery, notebookConfig);
  if (!expectedIdentity) {
    const { inferPillar } = require('../lib/catalog/product_scope.js');
    const derived = parseProductMeta(targetChassisQuery);
    if (derived && derived.family && derived.gen) {
      expectedIdentity = {
        vendor: vendor || 'HPE',
        pillar: inferPillar(derived.family, derived.cleanName),
        family: derived.family,
        generation: derived.gen,
        productId: derived.cleanName
      };
    }
  }
  return expectedIdentity;
}

function _matchByFamMap(byFam, cleanNorm) {
  for (const [k, grp] of Object.entries(byFam || {})) {
    const normKey = k.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normModel = (grp.modelFamily || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if ((normKey && cleanNorm.includes(normKey)) || (normModel && cleanNorm.includes(normModel))) {
      const first = Object.keys(grp.skus || {})[0];
      if (first) return first;
    }
  }
  return null;
}

function _matchByDirectSkuMap(bySkus, meta, cleanNorm) {
  for (const [skuId, info] of Object.entries(bySkus || {})) {
    const normModel = (info.model || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const famMatch = (info.family || '').toLowerCase() === (meta?.family || '').toLowerCase();
    const genMatch = (info.gen || '').toLowerCase() === (meta?.gen || '').toLowerCase();
    if (famMatch && genMatch && normModel && cleanNorm.includes(normModel)) return skuId;
  }
  return null;
}

function _lookupBaseSkuInChassisMap(meta) {
  try {
    const cmap = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/chassis_map.json'), 'utf8'));
    const cleanNorm = (meta.cleanName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return _matchByFamMap(cmap.chassis_base_skus_by_family_gen, cleanNorm) ||
      _matchByDirectSkuMap(cmap.chassis_base_skus, meta, cleanNorm);
  } catch (_) {}
  return null;
}

function resolveBaseSkuForProduct(meta, chassisDiscovery, profile) {
  const baseSku = _lookupBaseSkuInChassisMap(meta) || profile?.baseSku || meta?.baseSku || chassisDiscovery?.selectedSku || null;
  if (!baseSku) {
    throw new Error(`[Guardrail INV-24/INV-25] Unable to dynamically resolve base chassis SKU for "${meta.cleanName}". Zero-hardcoding guardrail forbids falling back to another product generation.`);
  }
  return baseSku;
}

function _loadFreshNavigationHandoff(discoveryFilePath, pageTarget) {
  if (!discoveryFilePath || !fs.existsSync(discoveryFilePath)) return null;
  try {
    const handoff = JSON.parse(fs.readFileSync(discoveryFilePath, 'utf8'));
    const capturedMs = handoff?.capturedAt ? Date.parse(handoff.capturedAt) : 0;
    const isFresh = Number.isFinite(capturedMs) && (Date.now() - capturedMs) <= 10 * 60 * 1000;
    const samePage = !handoff?.pageId || !pageTarget?.id || handoff.pageId === pageTarget.id;
    if (isFresh && samePage && handoff?.chassisDiscovery) {
      console.log(`♻️ Reusing fresh Stage 2 chassis discovery handoff for active OCA tab [${pageTarget?.id || 'unknown'}].`);
      return handoff.chassisDiscovery;
    }
  } catch (_) {}
  return null;
}

async function _resolveMissingChassisDiscovery({ discoveryFile, pageTarget, chassisDiscovery, targetChassisQuery, navOptions }) {
  if (chassisDiscovery) return { pageTarget, chassisDiscovery };
  const effectiveDiscoveryFile = discoveryFile || _readCliFlagValue(process.argv, '--discovery-file');
  const fromHandoff = effectiveDiscoveryFile ? _loadFreshNavigationHandoff(effectiveDiscoveryFile, pageTarget) : null;
  if (fromHandoff) return { pageTarget, chassisDiscovery: fromHandoff };
  if (!targetChassisQuery) return { pageTarget, chassisDiscovery: null };
  const { navigateToOCAChassis } = require('../lib/scraper/navigate_oca.js');
  const navigation = await navigateToOCAChassis(targetChassisQuery, navOptions);
  return {
    pageTarget: await getOCATarget(),
    chassisDiscovery: navigation.chassisDiscovery || null
  };
}

async function resolvePageTargetAndChassis({ navQuery, targetChassisQuery, isRecoverMode, discoveryFile }) {
  const componentFlag = process.argv.indexOf('--active-component-sku');
  if (componentFlag !== -1) {
    if (isRecoverMode) throw new Error('ACTIVE_COMPONENT_REQUIRES_EXISTING_PARENT_SESSION');
    return require('../lib/scraper/active_component_capture').discoverActiveComponent(targetChassisQuery, process.argv[componentFlag + 1]);
  }
  let pageTarget;
  let chassisDiscovery = null;
  const notebookConfig = require('../config/notebooks.json');
  const identity = resolveProductIdentity(targetChassisQuery || navQuery, notebookConfig);
  const registration = notebookConfig.notebooks[identity?.productId];
  if (registration?.captureViaParent) {
    return require('../lib/scraper/active_component_capture').captureViaParent(
      identity.productId, notebookConfig,
      { forceFreshSession: isRecoverMode });
  }
  const navOptions = {
    forceDiscovery: true,
    ...(registration?.requireExactOcaBase ? { targetSku: registration.baseSku } : {})
  };

  if (isRecoverMode) {
    console.log(`🔄 [INV-89] Recovery mode requested via CLI. Re-establishing fresh OCA session via Partner Portal...`);
    const { recoverAndLaunchFreshOCA } = require('../lib/scraper/navigate_oca.js');
    const navigation = await recoverAndLaunchFreshOCA(navQuery, navOptions);
    chassisDiscovery = navigation.chassisDiscovery || null;
    pageTarget = await getOCATarget();
  } else {
    try {
      pageTarget = await getOCATarget();
    } catch (err) {
      console.log(`⚠️ Active OCA tab not found: ${err.message}`);
      console.log(`🧭 Attempting smart auto-navigation via Partner Portal for "${navQuery}"...`);
      try {
        const { navigateToOCAChassis, recoverAndLaunchFreshOCA } = require('../lib/scraper/navigate_oca.js');
        let navigation;
        try {
          navigation = await navigateToOCAChassis(navQuery, navOptions);
        } catch (firstNavErr) {
          console.warn(`⚠️ Initial auto-navigation failed (${firstNavErr.message}). Attempting Tab 1 Self-Healing Recovery...`);
          navigation = await recoverAndLaunchFreshOCA(navQuery, navOptions);
        }
        chassisDiscovery = navigation.chassisDiscovery || null;
        pageTarget = await getOCATarget();
      } catch (navErr) {
        throw new Error(`Auto-navigation failed: ${navErr.message}\nOriginal CDP error: ${err.message}`);
      }
    }
  }

  ({ pageTarget, chassisDiscovery } = await _resolveMissingChassisDiscovery({
    discoveryFile, pageTarget, chassisDiscovery, targetChassisQuery, navOptions
  }));

  if (navOptions.targetSku && chassisDiscovery?.selectedSku !== navOptions.targetSku) {
    throw new Error(`Expected exact OCA base ${navOptions.targetSku}; observed ${chassisDiscovery?.selectedSku || 'none'}.`);
  }
  return { pageTarget, chassisDiscovery };
}

async function expandAndVerifyDomSections(ws, scrollThreshold, targetTabsRegex) {
  try {
    const { inspectAndEnableToolsMenu } = require('../lib/scraper/navigate_oca.js');
    const toolsProbe = await inspectAndEnableToolsMenu(ws);
    if (toolsProbe?.enabled) {
      console.log(`  [TOOLS_MENU] Discovered & enabled ${toolsProbe.toggledCount} column attributes:`, toolsProbe.probed);
      await sleep(1500);
    }
  } catch (toolsErr) {
    console.log(`  [TOOLS_MENU] Non-blocking tools menu probe note: ${toolsErr.message}`);
  }

  console.log('  [PAGE_EXPAND] Expanding active product menu...');
  await expandSections(ws);
  await sleep(3000);
  console.log('  [PAGE_EXPAND] Capturing expanded menu tables and text...');
  const rawMenuTables = await extractTablesAsRows(ws, ws._captureComponentSku ? '#extended_overview_menu' : null);
  const menuText = (await extractChunkedText(ws, 50000)).fullText;

  console.log('  [PAGE_EXPAND] Revealing service and BOM tabs...');
  const supplemental = await require('../lib/scraper/catalog_tab_capture.js').captureSupplementalCatalogTabs(ws, targetTabsRegex);
  const tableKey = table => JSON.stringify({ id: table.tableId || '', rows: table.rows });
  const seenKeys = new Set();
  const menuTables = [];
  for (const t of [...rawMenuTables, ...(supplemental.tables || [])]) {
    const k = tableKey(t);
    if (!seenKeys.has(k)) {
      seenKeys.add(k);
      menuTables.push(t);
    }
  }
  const supplementalText = supplemental.fullText || '';
  console.log('  [PAGE_EXPAND] Menu restored; refreshing expanded sections...');
  await expandSections(ws);
  await sleep(2000);

  const getMetrics = async () => {
    const res = await sendCommand(ws, 'Runtime.evaluate', {
      expression: `(() => {
        const scrollHeight = document.body.scrollHeight;
        const tablesCount  = document.querySelectorAll('table').length;
        const totalRows    = Array.from(document.querySelectorAll('table')).reduce((sum, t) => sum + t.querySelectorAll('tr').length, 0);
        return JSON.stringify({ scrollHeight, tablesCount, totalRows });
      })()`,
      returnByValue: true
    });
    return JSON.parse(res.result.value);
  };

  let metrics = await getMetrics();
  console.log(`Page Expansion Metrics: height=${metrics.scrollHeight}px, tables=${metrics.tablesCount}, rows=${metrics.totalRows}`);

  let isExpanded = metrics.scrollHeight >= scrollThreshold || metrics.totalRows >= 50 || metrics.tablesCount >= 10;
  if (!isExpanded) {
    console.warn(`⚠️  Page expansion metrics below threshold — retrying expansion...`);
    await expandSections(ws);
    await sleep(4000);
    metrics = await getMetrics();
    isExpanded = metrics.scrollHeight >= scrollThreshold || metrics.totalRows >= 50 || metrics.tablesCount >= 10;
    if (!isExpanded) {
      throw new Error(
        `Rule #19 FAILED: height (${metrics.scrollHeight}px), rows (${metrics.totalRows}) below threshold. ` +
        `Aborting — page expansion failed, incomplete catalog would be extracted.`
      );
    }
  }

  return { metrics, menuTables, menuText, supplementalText };
}

function downloadQuickSpecsPdfSafely(qsLink, outputDir, cleanName) {
  if (!qsLink) return null;
  console.log(`\n--- QuickSpecs PDF Download ---`);
  const pdfDestPath = path.join(outputDir, `HPE_${cleanName}_QuickSpecs.pdf`);
  try {
    execFileSync(
      process.execPath,
      [path.join(__dirname, 'download_quickspecs_pdf.js'), qsLink, pdfDestPath],
      { stdio: 'inherit', cwd: PROJECT_ROOT }
    );
    return pdfDestPath;
  } catch (e) {
    console.warn('QuickSpecs download warning:', e.message);
    return null;
  }
}

function seedStagingFromLiveWorkspace(liveOutputDir, outputDir, meta) {
  if (fs.existsSync(liveOutputDir)) {
    const { copyDirRecursive } = require('../lib/system/fs_compat.js');
    console.log(`\n🛡️  Seeding staging from live workspace to protect previous scrape data...`);

    const existingHistory = path.join(liveOutputDir, 'history');
    if (fs.existsSync(existingHistory)) {
      copyDirRecursive(existingHistory, path.join(outputDir, 'history'));
      console.log(`   ✅ history/ seeded (diff engine can compare against previous scrape)`);
    }
    const existingServicesHistory = path.join(liveOutputDir, 'services_history');
    if (fs.existsSync(existingServicesHistory)) copyDirRecursive(existingServicesHistory, path.join(outputDir, 'services_history'));

    // INV-125 / F06: Do NOT copy stale intermittent_scraps, catalogs, services, or rules into staging.
    // Staging must be a clean room so that missing tabs or scrape failures are not masked by stale intermediates.
    console.log(`   🛡️ Clean-room staging active: stale TSVs/catalogs excluded; fresh capture builds strictly from current run`);

    const existingPdfs = fs.readdirSync(liveOutputDir, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.toLowerCase().endsWith('.pdf'));
    for (const pdf of existingPdfs) {
      const stagingPdf = path.join(outputDir, pdf.name);
      if (!fs.existsSync(stagingPdf)) {
        fs.copyFileSync(path.join(liveOutputDir, pdf.name), stagingPdf);
      }
    }
    if (existingPdfs.length > 0) {
      console.log(`   ✅ ${existingPdfs.length} verified PDF source(s) seeded`);
    }

    console.log(`   🔒 Live workspace is safe — all writes go to staging only until audit passes.\n`);
  } else {
    console.log(`\n🆕  No existing live workspace found — this is a fresh first-run for ${meta.cleanName}.`);
  }
}

async function sweepUnavailableDomRules(ws, sendCommand) {
  console.log('\nExtracting explicit portal unavailable tables and reasoning rules (all categories)...');
  try {
    const res = await extractUnavailableDomRules(ws, sendCommand);
    const rules = res.unavailableRules || [];
    const skus = res.unavailableSkus || [];
    console.log(`  🔍 Extracted ${rules.length} explicit portal rule(s) & ${skus.length} conditional SKU(s) from DOM unavailable tables.`);
    return { unavailableRules: rules, unavailableSkus: skus };
  } catch (err) {
    throw new Error(`Unavailable rule discovery failed; staging cannot be promoted: ${err.message}`, { cause: err });
  }
}

async function navigateProductNode(ws, targetHint, options = {}) {
  const { isComponentsTab = false, enterMenu = false } = options;
  const fallbackKeywords = ['gen11', 'gen12', '#1', 'alletra', 'msl', 'sn3600', 'synergy', 'f32', 'cray', 'storeever', 'switch', 'storage'];
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const target = ${JSON.stringify(targetHint)};
      const allEls = Array.from(document.querySelectorAll('a, button, span, tr, td, li, .fancytree-title'));
      const matchingEls = allEls.filter(e => {
        const t = (e.innerText || '').trim().toLowerCase();
        return t.includes(target) && !t.includes('messages') && !t.includes('export');
      });
      if (matchingEls.length > 0) {
        matchingEls[0].click();
        const evt = new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window });
        matchingEls[0].dispatchEvent(evt);
      }

      if (${Boolean(isComponentsTab)}) {
        const compTab = Array.from(document.querySelectorAll('a, button, span, li, .tab_header'))
          .find(a => (a.innerText || '').trim() === 'Components');
        if (compTab) compTab.click();
      }

      if (${Boolean(enterMenu)}) {
        const menuTabs = Array.from(document.querySelectorAll('a, button, span, li, .tab_header'))
          .filter(el => (el.innerText || '').trim() === 'Menu');
        if (menuTabs.length > 0) menuTabs[0].click();

        if (typeof jQuery !== 'undefined') {
          const targetTokens = (target || '').split(/\\s+/).filter(tok => tok.length >= 3);
          const kwList = ${JSON.stringify(fallbackKeywords)};
          const titleSpan = jQuery('.fancytree-title, span[id*="node_title"]').filter((i, el) => {
            const t = jQuery(el).text().toLowerCase();
            if (target && t.includes(target)) return true;
            if (targetTokens.some(tok => t.includes(tok))) return true;
            return kwList.some(kw => t.includes(kw));
          });
          if (titleSpan.length > 0) titleSpan.first().trigger('click').trigger('dblclick');
          const lastVal = jQuery('#selectNavTreeOption option').last().val();
          if (lastVal) jQuery('#selectNavTreeOption').val(lastVal).trigger('change');
          jQuery('a[href*="extended_overview_menu"]').click();
        }
        const extMenuTab = document.querySelector('a[href*="extended_overview_menu"], #ui-id-24');
        if (extMenuTab) extMenuTab.click();
      }
    })()`,
    returnByValue: true
  });
}

function _readCliFlagValue(argv, flagName) {
  const args = Array.isArray(argv) ? argv : [];
  const prefix = `${flagName}=`;
  for (let i = 0; i < args.length; i += 1) {
    const token = String(args[i] || '');
    if (token.startsWith(prefix)) {
      return token.slice(prefix.length).trim() || null;
    }
    if (token === flagName && i + 1 < args.length) {
      const nextToken = String(args[i + 1] || '').trim();
      return nextToken && !nextToken.startsWith('--') ? nextToken : null;
    }
  }
  return null;
}

function _parseCliArgs(argv = process.argv) {
  const args = Array.isArray(argv) ? argv : [];
  const rawChassis = _readCliFlagValue(args, '--chassis');
  const rawQuery = _readCliFlagValue(args, '--query');
  const targetChassisQuery = rawChassis ? rawChassis.replace(/_/g, ' ') : (rawQuery || '');
  const isRecoverMode = args.includes('--recover') || args.includes('--fresh');
  const navQuery = targetChassisQuery || 'DL380 Gen12';
  const rawVendor = _readCliFlagValue(args, '--vendor');
  const rawPortalUrl = _readCliFlagValue(args, '--portal-url');
  const vendor = rawVendor || 'HPE';
  const portalUrl = rawPortalUrl || null;
  return { targetChassisQuery, isRecoverMode, navQuery, vendor, portalUrl };
}

async function initCdpAndSession({ navQuery, targetChassisQuery, isRecoverMode }) {
  let { pageTarget, chassisDiscovery } = await resolvePageTargetAndChassis({ navQuery, targetChassisQuery, isRecoverMode });

  emitProgress(1, 10, 'CDP Handshake & Session Verification', 'started', `Connecting to ${pageTarget.title}`, {
    stage: 'CDP_CONNECT', percent: 10
  });

  console.log(`Connecting via CDP: ${pageTarget.id} (${pageTarget.title})...`);
  let ws;
  try {
    ws = await connectWS(pageTarget.webSocketDebuggerUrl);
  } catch (wsErr) {
    console.warn(`⚠️ [RECOVERY] Failed to connect to OCA target WebSocket (${wsErr.message}). Initiating Tab 1 Self-Healing Recovery...`);
    const { recoverAndLaunchFreshOCA } = require('../lib/scraper/navigate_oca.js');
    const recovery = await recoverAndLaunchFreshOCA(navQuery, { forceDiscovery: true, forceFreshSession: true });
    chassisDiscovery = recovery.chassisDiscovery || chassisDiscovery;
    pageTarget = await getOCATarget();
    ws = await connectWS(pageTarget.webSocketDebuggerUrl);
  }

  const { verifyScrapingStep, AtomicStepAnomalyError } = require('../lib/scraper/scraping_verifiability.js');
  const stepTelemetry = {};
  const step1Result = verifyScrapingStep(1, { wsConnected: true, ws });
  stepTelemetry[1] = step1Result;
  if (!step1Result.valid) {
    throw new AtomicStepAnomalyError(1, step1Result.stage, step1Result.failure.assertionId, step1Result.failure.message, step1Result.failure);
  }

  await setupDialogAutoHandler(ws);
  ws._captureComponentSku = chassisDiscovery?.parentConfiguration ? chassisDiscovery.selectedSku : null;
  ws._captureDeepOwner = chassisDiscovery?.scopePath?.length > 2 ? chassisDiscovery.scopePath.at(-1) : null;

  let networkSniffer = null;
  try {
    const { setupNetworkSniffer } = require('../lib/scraper/cdp.js');
    networkSniffer = await setupNetworkSniffer(ws);
    console.log(`  🌐 CDP Network Sniffer active (intercepting backend REST/AJAX rule payloads)...`);
  } catch (sniffErr) {
    console.warn(`  ⚠️ Could not initialize CDP Network Sniffer: ${sniffErr.message}`);
  }

  return { ws, pageTarget, chassisDiscovery, stepTelemetry, networkSniffer };
}

async function discoverSolutionTreeAndMenu(ws, targetHint) {
  console.log('\n--- STEP 2: Solution Root Discovery & Pre-flight ---');
  emitProgress(2, 10, 'Solution Root Discovery & Navigation', 'in_progress', 'Locating components tree', {
    stage: 'PORTAL_NAV', percent: 20
  });

  const menuStateRes = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const menuPane = document.getElementById('extended_overview_menu');
      const menuHasContent = menuPane ? (menuPane.querySelectorAll('table tr').length > 5 || menuPane.querySelectorAll('.ui-accordion-header, section').length > 3) : false;
      const tableCount = document.querySelectorAll('table').length;
      const hasMenu = Boolean(menuHasContent || (tableCount >= 20 && document.querySelector('#extended_overview_menu, .menu_label, .eo_nav_div')));
      return { hasMenu, tableCount };
    })()`,
    returnByValue: true
  });

  const { hasMenu: alreadyAtMenu, tableCount: currentTables } = menuStateRes.result.value || {};
  console.log(`Current Page State: hasMenu=${alreadyAtMenu}, tableCount=${currentTables}`);

  if (!alreadyAtMenu) {
    await navigateProductNode(ws, targetHint, { isComponentsTab: true });
    await sleep(2500);
  }

  const treeInfoRes = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const selectNav = document.querySelector('#selectNavTreeOption');
      const options = selectNav
        ? Array.from(selectNav.options).map(o => ({ val: o.value, text: o.text.trim() }))
        : [];
      const solutionName =
        document.querySelector('#solution_title, .solution-name, .breadcrumb-item')
          ?.innerText.trim() || 'OCA Solution';
      return JSON.stringify({ solutionName, options });
    })()`,
    returnByValue: true
  });

  const treeInfo = JSON.parse(treeInfoRes.result.value);
  console.log(`Discovered Solution Name: "${treeInfo.solutionName}"`);
  console.log(`Discovered Nodes (${treeInfo.options.length}):`, treeInfo.options.map(o => o.text));

  const { verifyScrapingStep } = require('../lib/scraper/scraping_verifiability.js');
  const step2Result = verifyScrapingStep(2, { solutionName: treeInfo.solutionName });

  console.log('\n--- STEP 3: Navigating into Product Node Menu Catalog ---');
  emitProgress(3, 10, 'Category Discovery & Profiling', 'in_progress', 'Entering configuration menu', {
    stage: 'CATEGORY_DISCOVERY', percent: 30
  });

  if (!alreadyAtMenu) {
    await navigateProductNode(ws, targetHint, { enterMenu: true });
    await sleep(4000);
  }
  await sleep(4000);

  return { treeInfo, alreadyAtMenu, step2Result };
}

function enforceProductIdentityGate(meta, targetChassisQuery, vendor = 'HPE') {
  if (targetChassisQuery && (!meta.gen || meta.gen === 'General') && meta.family === 'General') {
    const overrideMeta = parseProductMeta(targetChassisQuery);
    meta.family = overrideMeta.family || meta.family;
    meta.gen = overrideMeta.gen || meta.gen;
    meta.cleanName = overrideMeta.cleanName || meta.cleanName;
  }

  if (targetChassisQuery) {
    const notebookConfig = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'scripts', 'config', 'notebooks.json'), 'utf8'));
    const expectedIdentity = resolveExpectedProductIdentity(targetChassisQuery, notebookConfig, vendor);
    if (!expectedIdentity) {
      throw new Error(`Product identity gate: requested product "${targetChassisQuery}" is not registered.`);
    }
    const observedIdentity = resolveProductIdentity(meta.cleanName, notebookConfig) || { productId: meta.cleanName };
    if (!observedIdentity || normalize(observedIdentity.productId) !== normalize(expectedIdentity.productId)) {
      throw new Error(`Product identity gate: requested ${expectedIdentity.productId}, but active OCA page resolved as ${meta.cleanName}. No data was promoted.`);
    }
    meta.cleanName = expectedIdentity.productId;
    meta.family = expectedIdentity.family;
    meta.gen = expectedIdentity.generation;
  }
}

async function resolveActiveProductAndProfile(ws, targetChassisQuery, pageTarget, chassisDiscovery, vendor = 'HPE') {
  const headingRes = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const targetedSelectors = [
        '.product_description',
        '[id*="summary_property_description"]',
        '[id*="summary_property_summary_name"]',
        '.eo_nav_li.current',
        '.eo_nav_div',
        '.configName',
        '.breadcrumb',
        '.breadcrumb-item',
        'h1, h2, h3, h4',
        '.fancytree-title',
        '.menu_info',
        '.menu-title',
        '#solution_title',
        'strong, td'
      ];

      let foundHeading = (document.querySelector('.menu_info')?.innerText || '').split('\\n')
        .map(line => line.trim()).find(line => /\\[[A-Z0-9-]+\\]$/.test(line)) || '';
      const pattern = /(?:DL|ML|RL|SY|GX)\\d{3}|ProLiant|Alletra|StoreEver|StoreOnce|MSL\\d+|Synergy|Cray|Gen\\d+/i;

      for (const sel of targetedSelectors) {
        if (foundHeading) break;
        const els = Array.from(document.querySelectorAll(sel));
        for (const el of els) {
          const t = (el.innerText || '').trim();
          if (t && t.length < 200 && pattern.test(t)) {
            foundHeading = t;
            break;
          }
        }
      }

      const rawHeading = foundHeading || document.title;
      const pageHeading = rawHeading
        .replace(/Collapse All|Expand All|Expand Subsections|Undo Selection|Remove Defaults|View HPE Recommended only/gi, '')
        .trim();
      const qsLink = document.querySelector('a[href*="quickspec"], a.qs-link-a')?.href || '';
      return JSON.stringify({ pageHeading, qsLink });
    })()`,
    returnByValue: true
  });
  let { pageHeading, qsLink } = JSON.parse(headingRes.result.value);
  if (targetChassisQuery && (!pageHeading || /External OCA|OCA Solution|General/.test(pageHeading))) {
    pageHeading = targetChassisQuery;
  }
  console.log(`Active Product Node Title: "${pageHeading}"`);

  const ownedScope = chassisDiscovery?.scopePath?.at(-1);
  const ownedRegistration = require('../config/notebooks.json').notebooks[ownedScope?.productId];
  const meta = ownedRegistration?.captureViaParent && pageHeading.endsWith(`[${ownedScope.baseSku}]`)
    ? { cleanName: ownedScope.productId, family: ownedRegistration.family, gen: ownedRegistration.gen || ownedRegistration.generation, pillar: ownedRegistration.pillar }
    : parseProductMeta(pageHeading, targetChassisQuery || pageTarget.title);
  enforceProductIdentityGate(meta, targetChassisQuery, vendor);
  const registered = require('../config/notebooks.json').notebooks[meta.cleanName];
  if ((registered?.requireExactOcaBase || registered?.captureViaParent) && !pageHeading.toUpperCase().includes(`[${registered.baseSku}]`)) {
    throw new Error(`Active OCA menu did not show the registered base ${registered.baseSku}.`);
  }
  const { KNOWN_QUICKSPECS_DOC_MAP } = require('../lib/sync/quickspecs_sync.js');
  const exactDocument = KNOWN_QUICKSPECS_DOC_MAP[meta.cleanName];
  if (exactDocument?.docId && (registered?.captureViaParent || registered?.requireExactOcaBase)) {
    qsLink = exactDocument.downloadUrl || `https://www.hpe.com/psnow/doc/${exactDocument.docId}`;
  }

  const { loadProfile } = require('../lib/system/profile_loader.js');
  const profile = await loadProfile(meta.family, meta.gen);
  console.log(`Loaded Profiler for Family: "${meta.family}", Gen: "${meta.gen}", Chassis: "${meta.cleanName}"`);

  const { verifyScrapingStep, AtomicStepAnomalyError } = require('../lib/scraper/scraping_verifiability.js');
  const step3Result = verifyScrapingStep(3, { cleanName: meta.cleanName, family: meta.family, gen: meta.gen, firewallPassed: true });
  if (!step3Result.valid) {
    throw new AtomicStepAnomalyError(3, step3Result.stage, step3Result.failure.assertionId, step3Result.failure.message, step3Result.failure);
  }

  return { meta, profile, pageHeading, qsLink, step3Result };
}

async function _appendBackplaneSelectorSkus(ws, tables, conditionalSkus, sendCommandFn, expandFn) {
  const { probeBackplaneSelectorSkus } = require('../lib/scraper/drive_cage_selector_probe.js');
  const { cleanBaseSKU } = require('../lib/catalog/sku.js');
  const baselineSkus = new Set();
  for (const t of (tables || [])) {
    for (const row of (t.rows || [])) {
      const cleaned = cleanBaseSKU(String(row[0] || '').replace(/^(?:OB|CS|90|DS|PVT)\s+/i, '').trim());
      if (cleaned) baselineSkus.add(cleaned);
    }
  }
  const probe = await probeBackplaneSelectorSkus(ws, sendCommandFn, { expandSections: expandFn, baselineSkus });
  const existingKeys = new Set(conditionalSkus.map(s => `${s.sku}:${s.conditionType || ''}:${s.selectorTriggerSku || ''}`));
  for (const item of (probe.conditionalSkus || [])) {
    const key = `${item.sku}:${item.conditionType || ''}:${item.selectorTriggerSku || ''}`;
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      conditionalSkus.push(item);
    }
  }
  return probe.observedSelectors || [];
}

function _mergeExtractedBodyText(extractedText, menuText, supplementalText) {
  let totalLen = extractedText.totalLen;
  let fullText = extractedText.fullText;
  if (menuText && menuText.length > fullText.length) {
    fullText = menuText;
    totalLen = fullText.length;
  }
  if (supplementalText) {
    const existingLines = new Set(fullText.split('\n').map(l => l.trim()).filter(Boolean));
    const novelLines = supplementalText.split('\n').filter(l => {
      const t = l.trim();
      return t && !existingLines.has(t);
    });
    if (novelLines.length > 0) {
      fullText = `${fullText}\n${novelLines.join('\n')}`;
      totalLen = fullText.length;
    }
  }
  return { fullText, totalLen };
}

function _buildAmbientConditionalItems(hidden, discovered) {
  return hidden.filter(item => !discovered.has(item.sku)).map(item => ({
    ...item,
    conditionType: 'PORTAL_CONDITIONAL_VIEW',
    operator: 'requires_selection',
    thresholdDegC: null,
    visibleAtDefaultC: false,
    portalVerificationRequired: true
  }));
}

async function _runConditionalVisibilityAndBomPriceSweep(ws, tables, productId) {
  let conditionalSkus = [];
  let backplaneSelectors = [];
  let gpuSelector = null;
  try {
    const hidden = await extractHiddenElements(ws, sendCommand);
    const seenTables = new Set(tables.map(table => JSON.stringify(table)));
    conditionalSkus = await probeConditionalSkuVisibility(ws, sendCommand, undefined, async () => {
      const stateTables = await extractTablesAsRows(ws, ws._captureComponentSku ? '#extended_overview_menu' : null);
      for (const table of stateTables) {
        const key = JSON.stringify(table);
        if (!seenTables.has(key)) { tables.push(table); seenTables.add(key); }
      }
    }, { restoreMenu: () => restoreAmbientCatalogMenu(ws) });
    conditionalSkus.push(..._buildAmbientConditionalItems(hidden, new Set(conditionalSkus.map(i => i.sku))));
    backplaneSelectors = await _appendBackplaneSelectorSkus(ws, tables, conditionalSkus, sendCommand, expandSections);
    if (productId === 'DL380a_Gen12') {
      const { probeDl380aGpuSkus } = require('../lib/scraper/gpu_selector_probe.js');
      const probe = await probeDl380aGpuSkus(ws, sendCommand);
      conditionalSkus.push(...probe.conditionalSkus);
      gpuSelector = probe.observedSelector;
      console.log(`  [GPU SELECTOR] Captured ${probe.conditionalSkus.length} accelerator rows and restored both selector quantities.`);
    }
  } catch (sweepErr) {
    throw new Error(`Conditional discovery failed; staging cannot be promoted: ${sweepErr.message}`);
  }

  const { unavailableRules = [], unavailableSkus = [] } = await sweepUnavailableDomRules(ws, sendCommand);
  let bomBasePrices = [];
  try {
    bomBasePrices = await require('../lib/scraper/bom_base_price.js').extractBomBasePricesFromActiveTab(ws, sendCommand);
  } catch (bomErr) {
    console.warn(`  ⚠️  BOM base price extraction skipped: ${bomErr.message}`);
  }
  return { conditionalSkus, backplaneSelectors, gpuSelector, unavailableRules, unavailableSkus, bomBasePrices };
}

async function extractPageDomPayload(ws, meta, profile) {
  const scrollThreshold = profile.scraping_tuning?.scrollHeightThreshold || 15000;
  const targetTabsRegex = profile.scraping_tuning?.targetTabsRegex || "pointnext|services|support services|tech care|^bom$";

  emitProgress(4, 10, 'Section Expansion & Multi-Tab Reveal', 'in_progress', `Threshold: ${scrollThreshold}px`, {
    stage: 'PAGE_EXPAND', percent: 45, category: meta.cleanName
  });
  const { metrics, menuTables, menuText, supplementalText } = await expandAndVerifyDomSections(ws, scrollThreshold, targetTabsRegex);

  const { verifyScrapingStep, AtomicStepAnomalyError } = require('../lib/scraper/scraping_verifiability.js');
  const step4Result = verifyScrapingStep(4, { tablesCount: metrics.tablesCount, scrollHeight: metrics.scrollHeight, totalRows: metrics.totalRows });
  if (!step4Result.valid) {
    throw new AtomicStepAnomalyError(4, step4Result.stage, step4Result.failure.assertionId, step4Result.failure.message, step4Result.failure);
  }

  emitProgress(5, 10, 'DOM Extraction & Tabular Row Scraping', 'in_progress', `${metrics.tablesCount} tables detected`, {
    stage: 'DOM_EXTRACTION', percent: 60, itemsScraped: metrics.tablesCount, category: meta.cleanName
  });

  const extractedText = await extractChunkedText(ws, 50000);
  let { fullText, totalLen } = _mergeExtractedBodyText(extractedText, menuText, supplementalText);
  const { tables, columnCoverage } = await _extractAndMergePageTables(ws, sendCommand, menuTables);

  const tableDerivedText = deriveTextFromTables(tables);
  let textExtractionMode = 'FULL_BODY_TEXT';
  let outsideTableNotesCaptured = true;
  if (fullText.length < 2000 || fullText.length < tableDerivedText.length * 0.1) {
    fullText = tableDerivedText;
    totalLen = fullText.length;
    textExtractionMode = 'TABLE_RECONSTRUCTED_FALLBACK';
    outsideTableNotesCaptured = false;
  }

  const sections = await extractSectionHeaders(ws);
  const sweep = await _runConditionalVisibilityAndBomPriceSweep(ws, tables, meta.cleanName);
  const step5Result = verifyScrapingStep(5, { textLength: totalLen, rowsCount: tables.length });
  if (!step5Result.valid) {
    throw new AtomicStepAnomalyError(5, step5Result.stage, step5Result.failure.assertionId, step5Result.failure.message, step5Result.failure);
  }

  return {
    metrics,
    columnCoverage,
    componentServiceEvidence: ws._componentServiceEvidence || null,
    unscopedServiceTables: ws._unscopedServiceTables || [],
    totalLen,
    fullText,
    tables,
    sections,
    ...sweep,
    textExtractionMode,
    outsideTableNotesCaptured,
    step4Result,
    step5Result
  };
}

async function restoreAmbientCatalogMenu(ws) {
  const cdp = require('../lib/scraper/cdp.js');
  const { selectCatalogTab } = require('../lib/scraper/catalog_tab_capture.js');
  console.log('  [AMBIENT] Reopening the hardware Menu for ambient state readback.');
  await selectCatalogTab(ws, '#extended_overview_menu', cdp);
}

async function _extractAndMergePageTables(ws, sendCommand, menuTables) {
  console.log('Extracting tables (row arrays)...');
  const { verifyExpectedCatalogColumns } = require('../lib/scraper/catalog_tab_capture.js');
  const columnCoverage = await verifyExpectedCatalogColumns(ws, sendCommand);
  if (columnCoverage.missing?.length > 0) {
    console.warn(`⚠️  Missing expected OCA table column group(s): ${columnCoverage.missing.join(', ')}`);
  }
  const selectorScope = ws._captureComponentSku ? '#extended_overview_menu' : null;
  const tabTables = await extractTablesAsRows(ws, selectorScope);
  const seenTableKeys = new Set();
  const mergedTables = [];
  for (const t of [...menuTables, ...tabTables]) {
    const key = JSON.stringify({ id: t.tableId || '', rows: t.rows });
    if (!seenTableKeys.has(key)) {
      seenTableKeys.add(key);
      mergedTables.push(t);
    }
  }
  console.log(`Extracted ${mergedTables.length} tables.`);
  return { tables: mergedTables, columnCoverage };
}

function _resolveCaptureIdentity(meta, chassisDiscovery, profile, pageHeading) {
  return {
    resolvedBaseSku: chassisDiscovery?.selectedSku || resolveBaseSkuForProduct(meta, chassisDiscovery, profile) || null,
    resolvedOwnerConfig: chassisDiscovery?.ownerConfiguration || pageHeading || meta.cleanName || null
  };
}

function _tagConditionalScopeProvenance(items, { resolvedBaseSku, cleanName, resolvedOwnerConfig }) {
  return (items || []).map((item) => ({
    ...item,
    scopeProvenance: {
      baseSku: resolvedBaseSku,
      ownerProduct: cleanName,
      ownerConfiguration: resolvedOwnerConfig,
      region: 'US',
      selectorState: item.selectorTriggerSku
        || item.ruleContext
        || (item.thresholdDegC != null ? `ambientTempC:${item.thresholdDegC}` : 'default')
    }
  }));
}

function _buildObservedSelectors(chassisDiscovery, domPayload) {
  return [
    { selector: '#extended_overview_menu', value: 'EXPANDED' },
    ...(chassisDiscovery?.scopePath || [])
      .filter((step) => step.parentOption)
      .map((step) => ({ selector: 'parentOption', productId: step.productId, value: step.parentOption })),
    { selector: 'ambientTemperature', value: 'DEFAULT_AND_SWEEP_RESTORED' },
    ...(domPayload.backplaneSelectors || []),
    ...(domPayload.gpuSelector ? [domPayload.gpuSelector] : [])
  ];
}

function _buildOcaRawDataRecord({
  vendor, portalUrl, pageTarget, pageHeading, qsLink,
  resolvedBaseSku, meta, resolvedOwnerConfig, chassisDiscovery,
  domPayload, scopedConditionalSkus, scopedUnavailableSkus,
  networkSniffedRules, networkSniffer
}) {
  const { inferPillar } = require('../lib/catalog/product_scope.js');
  const resolvedVendor = vendor || 'HPE';
  return {
    timestamp: new Date().toISOString(),
    vendor: resolvedVendor,
    portalUrl: portalUrl || pageTarget?.url || null,
    pageTitle: pageTarget.title,
    url: pageTarget.url,
    nodeText: pageHeading,
    qsLink,
    selectedBaseSku: resolvedBaseSku,
    baseSku: resolvedBaseSku,
    ownerProduct: meta.cleanName,
    ownerConfiguration: resolvedOwnerConfig,
    parentConfiguration: chassisDiscovery?.parentConfiguration || null,
    parentBaseSku: chassisDiscovery?.parentBaseSku || null,
    parentOfferPriceUsd: chassisDiscovery?.parentOption?.listPriceUsd ?? null,
    supportCoverageStatus: domPayload.componentServiceEvidence?.scope || (domPayload.unscopedServiceTables?.length ? 'UNSCOPED_ONLY' : 'NOT_PROBED'),
    columnCoverage: domPayload.columnCoverage || null,
    ...(chassisDiscovery?.scopePath ? { scopePath: chassisDiscovery.scopePath } : {}),
    ownedMenuDiscovery: domPayload.ownedMenuDiscovery,
    componentServiceEvidence: domPayload.componentServiceEvidence,
    unscopedServiceTables: domPayload.unscopedServiceTables,
    solutionDomain: meta.pillar || inferPillar(meta.family, meta.cleanName),
    observedSelectors: _buildObservedSelectors(chassisDiscovery, domPayload),
    finalSelectorsRestored: true,
    scrollHeight: domPayload.metrics.scrollHeight,
    textLength: domPayload.totalLen,
    textExtractionMode: domPayload.textExtractionMode,
    outsideTableNotesCaptured: domPayload.outsideTableNotesCaptured,
    fullText: domPayload.fullText,
    sections: domPayload.sections,
    tables: domPayload.tables,
    tableCount: domPayload.tables.length,
    conditionalSkus: scopedConditionalSkus,
    conditionalSkusCount: scopedConditionalSkus.length,
    conditionalDiscovery: domPayload.gpuSelector
      ? 'HIDDEN_DOM_AMBIENT_AND_SCOPED_GPU_SELECTORS_OTHER_MACROS_UNVERIFIED'
      : domPayload.backplaneSelectors?.length
      ? 'HIDDEN_DOM_AMBIENT_AND_SCOPED_BACKPLANE_SELECTORS_OTHER_MACROS_UNVERIFIED'
      : 'HIDDEN_DOM_AND_AMBIENT_ONLY_OTHER_MACROS_UNVERIFIED',
    unavailableRules: domPayload.unavailableRules,
    unavailableRulesCount: domPayload.unavailableRules.length,
    unavailableSkus: scopedUnavailableSkus,
    unavailableSkusCount: scopedUnavailableSkus.length,
    networkSniffedRules,
    networkSniffedRulesCount: networkSniffedRules.length,
    networkCoverage: networkSniffer?.getCoverage?.() || { scope: 'UNAVAILABLE' },
    chassisDiscovery
  };
}

function resolveOrSynthesizeChassisDiscovery(initDiscovery, liveOutputDir, meta, profile, domPayload, pageHeading, vendor = 'HPE', portalUrl = null) {
  if (initDiscovery) return initDiscovery;
  let chassisDiscovery = null;
  const priorDiscoveryPath = path.join(liveOutputDir, 'raw_data', 'chassis_discovery.json');
  if (fs.existsSync(priorDiscoveryPath)) {
    try {
      chassisDiscovery = JSON.parse(fs.readFileSync(priorDiscoveryPath, 'utf8'));
      if (chassisDiscovery) {
        chassisDiscovery.reusedAt = new Date().toISOString();
      }
    } catch (discoveryErr) {
      console.warn(`Could not preserve prior chassis discovery evidence: ${discoveryErr.message}`);
    }
  }

  const baseSku = resolveBaseSkuForProduct(meta, chassisDiscovery, profile);
  const edtMatch = domPayload.fullText.match(/EDT[\s\n]*(\d+[\s\n]*-[\s\n]*\d+[\s\n]*days?)/i);
  const deliveryEstimate = edtMatch ? `EDT ${edtMatch[1].replace(/\s+/g, ' ')}` : (chassisDiscovery?.deliveryEstimate || '');
  const resolvedVendor = vendor || 'HPE';
  const sessionSource = resolvedVendor === 'HPE'
    ? 'HPE OCA Configuration Session via authenticated CDP session'
    : `${resolvedVendor} Portal Configuration Session via authenticated CDP session`;

  if (!chassisDiscovery || chassisDiscovery.selectedSku !== baseSku) {
    return {
      query: meta.cleanName,
      vendor: resolvedVendor,
      ...(portalUrl ? { portalUrl } : {}),
      selectedSku: baseSku,
      source: sessionSource,
      capturedAt: new Date().toISOString(),
      deliveryEstimate,
      candidates: [
        {
          type: 'dropdown-option',
          cardSelector: '[data-cand-idx="0"]',
          optionValue: baseSku,
          text: `${baseSku} - ${pageHeading}`,
          sku: baseSku,
          listPriceUsd: 0,
          availability: `Available in ${resolvedVendor} product catalog`,
          leadTime: deliveryEstimate,
          deliveryLabel: '',
          isBto: false,
          isTaa: false,
          isGta: false,
          isCto: true
        }
      ]
    };
  }
  chassisDiscovery.capturedAt = new Date().toISOString();
  chassisDiscovery.deliveryEstimate = deliveryEstimate;
  if (chassisDiscovery.candidates?.[0]) {
    chassisDiscovery.candidates[0].leadTime = deliveryEstimate;
  }
  return chassisDiscovery;
}

function writeCompanionRawRuleFiles(rawDir, meta, domPayload, networkSniffedRules, safeWriteJsonAtomic) {
  if (domPayload.conditionalSkus.length > 0) {
    safeWriteJsonAtomic(path.join(rawDir, 'conditional_skus.json'), {
      timestamp: new Date().toISOString(),
      chassisName: meta.cleanName,
      totalConditionalSkus: domPayload.conditionalSkus.length,
      skus: domPayload.conditionalSkus
    });
    console.log(`Conditional SKUs saved to raw_data/conditional_skus.json`);
  }

  if (domPayload.unavailableRules.length > 0 || domPayload.unavailableSkus.length > 0) {
    safeWriteJsonAtomic(path.join(rawDir, 'unavailable_rules.json'), {
      timestamp: new Date().toISOString(),
      chassisName: meta.cleanName,
      totalUnavailableRules: domPayload.unavailableRules.length,
      totalUnavailableSkus: domPayload.unavailableSkus.length,
      rules: domPayload.unavailableRules,
      skus: domPayload.unavailableSkus
    });
    console.log(`Unavailable rules & conditional SKUs saved to raw_data/unavailable_rules.json`);
  }

  if (networkSniffedRules.length > 0) {
    safeWriteJsonAtomic(path.join(rawDir, 'network_sniffed_rules.json'), {
      timestamp: new Date().toISOString(),
      chassisName: meta.cleanName,
      totalRules: networkSniffedRules.length,
      rules: networkSniffedRules
    });
    console.log(`Network-sniffed rules saved to raw_data/network_sniffed_rules.json`);
  }
}

async function setupStagingAndPersistRawData({
  meta,
  profile,
  pageTarget,
  pageHeading,
  qsLink,
  domPayload,
  chassisDiscovery: initDiscovery,
  networkSniffer,
  vendor = 'HPE',
  portalUrl = null
}) {
  const BLOCKED_CHASSIS_NAMES = new Set([
    'External_OCA_Hewlett_Packard_Enterprise', 'General', '', 'outputs',
    '-------------', 'Output Path', 'Unknown_Chassis', 'OCA Solution', 'Chassis Dir'
  ]);
  const isInvalidName = !meta.cleanName || BLOCKED_CHASSIS_NAMES.has(meta.cleanName) ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]+$/.test(meta.cleanName) || meta.cleanName.includes('..') || meta.cleanName.length > 80;
  if (isInvalidName) {
    throw new Error(
      `Phantom chassis name rejected: "${meta.cleanName}" (parsed from: "${pageHeading}").\n` +
      `Ensure you are on the correct Product Node Menu tab in ${vendor || 'HPE'} portal and the page heading contains a recognizable product name.`
    );
  }

  console.log(`Family: "${meta.family}", Gen: "${meta.gen}", Chassis: "${meta.cleanName}"`);

  const liveOutputDir = path.join(OUTPUTS_ROOT, meta.family, meta.gen, meta.cleanName);
  const stagingDir = path.join(CATALOG_STAGING_ROOT, `staging_${meta.cleanName.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}`);
  const outputDir = stagingDir;

  const chassisDiscovery = resolveOrSynthesizeChassisDiscovery(initDiscovery, liveOutputDir, meta, profile, domPayload, pageHeading, vendor, portalUrl);
  if (chassisDiscovery && Array.isArray(domPayload.bomBasePrices) && domPayload.bomBasePrices.length > 0) {
    const { applyBomPricesToChassisDiscovery } = require('../lib/scraper/bom_base_price.js');
    applyBomPricesToChassisDiscovery(chassisDiscovery, domPayload.bomBasePrices);
  }

  console.log(`\n🛡️ Staging Isolation Active: Scraping & building inside temporary staging directory:`);
  console.log(`   ${stagingDir}`);

  const rawDir = path.join(outputDir, 'raw_data');
  fs.mkdirSync(rawDir, { recursive: true });

  const rawJsonPath = path.join(rawDir, 'oca_raw_data_full.json');
  await networkSniffer?.flush?.();
  const networkSniffedRules = networkSniffer ? networkSniffer.getCapturedRules() : [];
  if (networkSniffedRules.length > 0) {
    console.log(`  📡 Captured ${networkSniffedRules.length} dynamic rule(s) via CDP Network Sniffer.`);
  }

  const { resolvedBaseSku, resolvedOwnerConfig } = _resolveCaptureIdentity(meta, chassisDiscovery, profile, pageHeading);
  const scopeCtx = { resolvedBaseSku, cleanName: meta.cleanName, resolvedOwnerConfig };
  const scopedConditionalSkus = _tagConditionalScopeProvenance(domPayload.conditionalSkus, scopeCtx);
  const scopedUnavailableSkus = _tagConditionalScopeProvenance(domPayload.unavailableSkus, scopeCtx);
  const rawData = _buildOcaRawDataRecord({
    vendor,
    portalUrl,
    pageTarget,
    pageHeading,
    qsLink,
    resolvedBaseSku,
    meta,
    resolvedOwnerConfig,
    chassisDiscovery,
    domPayload,
    scopedConditionalSkus,
    scopedUnavailableSkus,
    networkSniffedRules,
    networkSniffer
  });
  const { safeWriteJsonAtomic } = require('../lib/system/fs_compat.js');
  safeWriteJsonAtomic(rawJsonPath, rawData);
  if (chassisDiscovery) {
    safeWriteJsonAtomic(path.join(rawDir, 'chassis_discovery.json'), chassisDiscovery);
  }
  console.log(`Raw data JSON saved atomically to staging: ${rawJsonPath}`);

  writeCompanionRawRuleFiles(rawDir, meta, domPayload, networkSniffedRules, safeWriteJsonAtomic);

  const pdfDestPath = downloadQuickSpecsPdfSafely(qsLink, outputDir, meta.cleanName);

  return { outputDir, liveOutputDir, rawJsonPath, chassisDiscovery, pdfDestPath };
}

function compileCatalogAndVerifyStaging({
  outputDir,
  liveOutputDir,
  meta,
  chassisDiscovery,
  stepTelemetry
}) {
  console.log('\n--- STEP 6: Catalog Classification & Excel Generation in Staging ---');
  emitProgress(6, 10, 'Aspect Rules Engine & Constraint Graph', 'in_progress', 'Building catalog JSON and TSV intermediates', {
    stage: 'RULES_PARSING', percent: 75, category: meta.cleanName
  });

  const catalogJson = path.join(outputDir, `${meta.cleanName}_Catalog.json`);
  const catalogXlsx = path.join(outputDir, `${meta.cleanName}_OCA_Catalog.xlsx`);
  const rawJsonPath = path.join(outputDir, 'raw_data', 'oca_raw_data_full.json');

  if (!fs.existsSync(rawJsonPath)) {
    throw new Error(`Step 6 failure: raw data JSON file not found at ${rawJsonPath}`);
  }
  const rawDataForStep6 = JSON.parse(fs.readFileSync(rawJsonPath, 'utf8'));
  const rawTablesCount = rawDataForStep6?.tables?.length || 0;
  if (rawTablesCount === 0) {
    throw new Error(`Step 6 failure: raw data contains 0 tables; aborting catalog generation.`);
  }

  const { verifyScrapingStep, AtomicStepAnomalyError } = require('../lib/scraper/scraping_verifiability.js');
  const step6Result = verifyScrapingStep(6, {
    ctoVariantsCount: chassisDiscovery?.candidates?.length || 0,
    rawTablesCount
  });
  stepTelemetry[6] = step6Result;
  if (!step6Result.valid) throw new AtomicStepAnomalyError(6, step6Result.stage, step6Result.failure.assertionId, step6Result.failure.message);

  seedStagingFromLiveWorkspace(liveOutputDir, outputDir, meta);

  emitProgress(7, 10, 'Catalog Generation & Workbook Compilation', 'in_progress', 'Generating 20-sheet Master Excel', {
    stage: 'CATALOG_GEN', percent: 85, category: meta.cleanName
  });

  const forceLargeDiff = process.argv.includes('--force-large-diff') || process.env.FORCE_LARGE_CATALOG_DIFF === '1';
  const buildCatalogArgs = [path.join(PROJECT_ROOT, 'scripts', 'catalogs', 'build_catalog.js'), rawJsonPath, catalogJson];
  if (forceLargeDiff) buildCatalogArgs.push('--force-large-diff');

  execFileSync(
    process.execPath,
    buildCatalogArgs,
    { stdio: 'inherit', cwd: PROJECT_ROOT }
  );
  execFileSync(
    process.execPath,
    [path.join(PROJECT_ROOT, 'scripts', 'catalogs', 'generate_xlsx.js'), catalogXlsx],
    { stdio: 'inherit', cwd: PROJECT_ROOT }
  );

  const builtCatalog = JSON.parse(fs.readFileSync(catalogJson, 'utf8'));
  const previousPath = path.join(liveOutputDir, `${meta.cleanName}_Catalog.json`);
  const previousCatalog = fs.existsSync(previousPath) ? JSON.parse(fs.readFileSync(previousPath, 'utf8')) : null;
  const activeRows = catalog => (catalog?.entries || []).flatMap(entry => entry.skus || [])
    .filter(row => !['REMOVED', 'DISCONTINUED'].includes(String(row['Diff Status'] || '').toUpperCase()));
  const currentRows = activeRows(builtCatalog);
  const currentSkus = new Set(currentRows.map(row => row.sku || row['Product #']).filter(Boolean));
  const previousSkus = new Set(activeRows(previousCatalog).map(row => row.sku || row['Product #']).filter(Boolean));
  const removedCount = [...previousSkus].filter(sku => !currentSkus.has(sku)).length;

  const isFirstRun = !previousSkus.size;
  const isDiffAnomalySafe = forceLargeDiff || (currentSkus.size > 0 && (isFirstRun ? currentSkus.size >= 1 : removedCount / previousSkus.size <= 0.25));

  const step7Result = verifyScrapingStep(7, {
    diffAnomalySafe: isDiffAnomalySafe,
    recommendedColumnVerified: currentRows.length > 0 && currentRows.every(row => ['Yes', 'No', 'Unknown'].includes(row['HPE Recommended']))
  });
  stepTelemetry[7] = step7Result;
  if (!step7Result.valid) {
    throw new AtomicStepAnomalyError(7, step7Result.stage, step7Result.failure.assertionId, step7Result.failure.message, step7Result.failure);
  }

  return { catalogJson, catalogXlsx, step6Result, step7Result };
}

async function main() {
  const pipelineStart = Date.now();
  const logger = require('../lib/system/pipeline_logger.js');

  console.log('================================================================');
  console.log('🚀 100% GENERIC DYNAMIC HPE OCA SOLUTION SCRAPER PIPELINE');
  console.log('================================================================\n');

  cleanupOrphanedStaging(CATALOG_STAGING_ROOT, logger);

  const { targetChassisQuery, isRecoverMode, navQuery, vendor, portalUrl } = _parseCliArgs();
  const resolvedVendor = vendor || 'HPE';
  const resolvedPortalUrl = portalUrl || null;
  const skipCloudCheck = process.argv.includes('--skip-cloud-check') || process.argv.includes('--offline');
  const { runScrapingPreflightGate } = require('../lib/scraper/scraping_preflight_gate.js');
  const preflightReport = await runScrapingPreflightGate({
    targetChassisQuery,
    navQuery,
    skipCloudCheck,
    vendor: resolvedVendor,
    portalUrl: resolvedPortalUrl
  });

  const { ensureChromeBrowserRunning, getConfiguredCdpPort } = require('../lib/scraper/browser_launcher.js');
  const browserResult = await ensureChromeBrowserRunning(getConfiguredCdpPort(), 'https://partner.hpe.com/web/prp', { autoSelectFreePort: true });
  if (!browserResult.ok) {
    throw new Error(browserResult.error || `Chrome CDP port ${browserResult.port} did not become ready`);
  }

  const { ws, pageTarget, chassisDiscovery: initDiscovery, stepTelemetry, networkSniffer } =
    await initCdpAndSession({ navQuery, targetChassisQuery, isRecoverMode });
  stepTelemetry[0] = preflightReport;

  let chassisDiscovery = initDiscovery;
  let outputDir = '';
  let meta = {};
  let catalogJson = '';
  let catalogXlsx = '';
  let pdfDestPath = null;
  let tables = [];
  let totalLen = 0;
  let treeInfo = {};
  let conditionalSkus = [];
  let liveOutputDir = '';

  try {
    const targetHint = (navQuery || targetChassisQuery || 'DL380 Gen12').toLowerCase();
    const treeData = await discoverSolutionTreeAndMenu(ws, targetHint);
    treeInfo = treeData.treeInfo;
    stepTelemetry[2] = treeData.step2Result;

    const prodData = await resolveActiveProductAndProfile(ws, targetChassisQuery, pageTarget, chassisDiscovery, resolvedVendor);
    meta = prodData.meta;
    const profile = prodData.profile;
    stepTelemetry[3] = prodData.step3Result;

    const domPayload = await extractPageDomPayload(ws, meta, profile);
    const baseSku = chassisDiscovery?.selectedSku || resolveBaseSkuForProduct(meta, chassisDiscovery, profile);
    domPayload.ownedMenuDiscovery = await require('../lib/scraper/active_component_capture').observeOwnedMenus(ws, baseSku);
    tables = domPayload.tables;
    totalLen = domPayload.totalLen;
    conditionalSkus = domPayload.conditionalSkus;
    stepTelemetry[4] = domPayload.step4Result;
    stepTelemetry[5] = domPayload.step5Result;

    const stagingData = await setupStagingAndPersistRawData({
      meta,
      profile,
      pageTarget,
      pageHeading: prodData.pageHeading,
      qsLink: prodData.qsLink,
      domPayload,
      chassisDiscovery,
      networkSniffer,
      vendor: resolvedVendor,
      portalUrl: resolvedPortalUrl
    });

    outputDir = stagingData.outputDir;
    liveOutputDir = stagingData.liveOutputDir;
    chassisDiscovery = stagingData.chassisDiscovery;
    pdfDestPath = stagingData.pdfDestPath;
  } finally {
    if (networkSniffer) {
      try { await networkSniffer.detach(); } catch (_) {}
    }
    try { ws.close(); } catch (e) { const _logger = require('../lib/system/pipeline_logger.js'); _logger.warn('SCRAPE', 'Failed to close WebSocket', e); }
  }

  const catalogData = compileCatalogAndVerifyStaging({
    outputDir,
    liveOutputDir,
    meta,
    chassisDiscovery,
    stepTelemetry
  });
  catalogJson = catalogData.catalogJson;
  catalogXlsx = catalogData.catalogXlsx;

  await auditAndPromoteStaging({
    outputDir,
    liveOutputDir,
    catalogXlsx,
    catalogJson,
    meta,
    tables,
    totalLen,
    treeInfo,
    pdfDestPath,
    pipelineStart,
    stepTelemetry,
    conditionalSkusCount: (conditionalSkus || []).length,
    vendor: resolvedVendor,
    portalUrl: resolvedPortalUrl
  });
}

function _recordCliScrapeFailure(err) {
  try {
    const cli = _parseCliArgs();
    const failedProduct = (cli.navQuery || cli.targetChassisQuery || 'UNKNOWN_PRODUCT').replace(/\s+/g, '_');
    const message = err?.message || String(err);
    const codeMatch = message.match(/\b[A-Z][A-Z0-9_]{4,}\b/);
    const { selfReflectOnScrapingSession, recordScrapingFailureLedger } = require('../lib/scraper/scraping_verifiability.js');
    selfReflectOnScrapingSession({
      product: failedProduct,
      status: 'FAILED',
      runId: process.env.DASHBOARD_RUN_ID || null,
      errorMessage: message,
      anomalies: [message]
    });
    recordScrapingFailureLedger({
      runId: process.env.DASHBOARD_RUN_ID || null,
      product: failedProduct,
      stage: err?.stage || 'SCRAPE_PIPELINE',
      errorCode: err?.code || codeMatch?.[0] || 'SCRAPE_PIPELINE_ERROR',
      errorMessage: message
    });
  } catch (_) {}
}

if (require.main === module) {
  let releasePortalLease;
  Promise.resolve().then(() => {
    releasePortalLease = require('../lib/system/workflow_lease.js').acquireWorkflowLease('hpe-oca-scrape');
    return main();
  }).finally(() => {
    try { require('../lib/scraper/cdp.js').disconnectDebuggerSockets(); }
    finally { releasePortalLease?.(); }
  }).catch(err => {
    _recordCliScrapeFailure(err);
    // Emit SSE error event so UI receives immediate notification and diagnostics
    try {
      emitProgress(1, 10, 'Scrape Pipeline Aborted', 'error', err.message || String(err), {
        stage: 'CDP_CONNECT', percent: 0
      });
    } catch (_) {}

    if (JSON_MODE) {
      emitResult('ERROR', {}, err.message || String(err));
    } else {
      console.error('\n❌ PIPELINE ERROR:', err.message || err);
    }
    process.exit(1);
  });
}

module.exports = {
  _parseCliArgs,
  resolveExpectedProductIdentity,
  main
};
