#!/usr/bin/env node
'use strict';
/**
 * scripts/lib/scraper/dashboard_scrape_pipeline.js
 *
 * Orchestrates 1-Click Dashboard E2E Scraping & Product Onboarding:
 *   1. Verify/launch Chrome CDP session (port 9222, preserves .chrome_sso_profile)
 *   2. Navigate HPE Partner Portal & OCA to target product (supports --recover)
 *   3. Run live OCA scrape (with Step 8 7-check staging audit & atomic promotion)
 *   4. Infer & write ProductCapabilityManifestSchema JSON via onboard_product.js
 *   5. Optionally trigger post-flow NotebookLM sync
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { ensureChromeBrowserRunning, getConfiguredCdpPort } = require('./browser_launcher.js');
const { resolveChassisDirectory } = require('../catalog/sku_versioning.js');
const { runOnboarding } = require('../../maintenance/onboard_product.js');
const { emitProgress } = require('../system/progress.js');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');

function parsePipelineArgs(argv = process.argv.slice(2)) {
  const opts = { mode: 'solution', recover: false, syncKnowledge: false, skipNavigate: false, chassis: '' };
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok === '--chassis' && argv[i + 1]) opts.chassis = String(argv[++i]).trim();
    else if (tok === '--mode' && argv[i + 1]) opts.mode = String(argv[++i]).trim();
    else if (tok === '--vendor' && argv[i + 1]) opts.vendor = String(argv[++i]).trim();
    else if (tok === '--recover') opts.recover = true;
    else if (tok === '--sync-knowledge') opts.syncKnowledge = true;
    else if (tok === '--skip-navigate') opts.skipNavigate = true;
  }
  return opts;
}

function _runChildNodeScript(relScript, args = []) {
  const fullPath = path.join(PROJECT_ROOT, relScript);
  const res = spawnSync(process.execPath, [fullPath, ...args], {
    cwd: PROJECT_ROOT,
    env: { ...process.env, STRUCTURED_PROGRESS: '1' },
    stdio: 'inherit'
  });
  if (res.status !== 0) {
    throw new Error(`${relScript} exited with code ${res.status}`);
  }
}

function _findCatalogJsonForChassis(chassis) {
  const dir = resolveChassisDirectory(chassis);
  if (!dir || !fs.existsSync(dir)) return { dir: null, catalogPath: null, productId: null };
  const productId = path.basename(dir);
  const files = fs.readdirSync(dir);
  const catFile = files.find(f => /Catalog\.json$/i.test(f));
  return { dir, productId, catalogPath: catFile ? path.join(dir, catFile) : null };
}

function buildNavigateArgs(opts) {
  const args = [opts.chassis];
  if (opts.recover) args.push('--recover');
  if (opts.handoffFile) args.push('--handoff-file', opts.handoffFile);
  return args;
}

function buildScrapeArgs(opts) {
  const args = ['--chassis', opts.chassis];
  // Only forward --recover to the scraper when navigation was skipped; otherwise Step 2 already opened a fresh session.
  if (opts.recover && opts.skipNavigate) args.push('--recover');
  if (opts.handoffFile && !opts.skipNavigate) args.push('--discovery-file', opts.handoffFile);
  return args;
}

function _buildE2eSyncOptions(productId, targetDir) {
  let cloudConfigured = false;
  try {
    const nbPath = path.join(PROJECT_ROOT, 'scripts', 'config', 'notebooks.json');
    if (fs.existsSync(nbPath)) {
      const cfg = JSON.parse(fs.readFileSync(nbPath, 'utf8'));
      const entry = cfg?.notebooks?.[productId];
      cloudConfigured = Boolean(typeof entry === 'object' ? entry?.notebookId : entry);
    }
  } catch (_) {}
  return {
    targetDir,
    autoUploadNLM: cloudConfigured,
    syncRunningKnowledge: cloudConfigured,
    syncQuickSpecs: cloudConfigured,
    confirmSourceRetirement: true
  };
}

function _createHandoffFilePath(productId) {
  const safeId = String(productId || 'chassis').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const dir = path.join(PROJECT_ROOT, 'outputs', 'history', 'oca_sessions');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `handoff_${safeId}_${Date.now()}.json`);
}

function _cleanupHandoffFile(handoffFile) {
  if (!handoffFile) return;
  try {
    if (fs.existsSync(handoffFile)) fs.unlinkSync(handoffFile);
  } catch (_) {}
}

function resolveNavigationOptions(opts, config) {
  if (opts.mode === 'storage' || opts.skipNavigate) return opts;
  const { resolveProductIdentity } = require('../catalog/product_scope.js');
  const identity = resolveProductIdentity(opts.chassis, config);
  if (!config.notebooks?.[identity?.productId]?.captureViaParent) return opts;
  return { ...opts, skipNavigate: true };
}

function _runNavAndScrapeStages(requestedOpts, productId) {
  const opts = resolveNavigationOptions(requestedOpts, require('../../config/notebooks.json'));
  if (opts.skipNavigate && !requestedOpts.skipNavigate) {
    emitProgress(2, 5, 'Resolving owned OCA catalog', 'in_progress', 'The scraper will navigate through the registered parent', { stage: 'OCA_NAVIGATE', percent: 25 });
  }
  const handoffFile = !opts.skipNavigate ? _createHandoffFilePath(productId) : null;
  const navOpts = handoffFile ? { ...opts, handoffFile } : opts;
  try {
    if (!opts.skipNavigate) {
      emitProgress(2, 5, 'Navigating HPE Partner Portal & OCA', 'in_progress', `Selecting ${opts.chassis}`, { stage: 'OCA_NAVIGATE', percent: 25 });
      _runChildNodeScript('scripts/lib/scraper/navigate_oca.js', buildNavigateArgs(navOpts));
    }
    emitProgress(3, 5, 'Running Live OCA Scrape & Staging Audit', 'in_progress', `Mode: ${opts.mode}`, { stage: 'OCA_SCRAPE', percent: 50 });
    const scrapeRel = opts.mode === 'storage' ? 'scripts/scrapers/scrape_oca_storage_solution.js' : 'scripts/scrapers/scrape_oca_solution.js';
    _runChildNodeScript(scrapeRel, buildScrapeArgs(navOpts));
  } finally {
    _cleanupHandoffFile(handoffFile);
  }
}

function _computeManifestSha256(productId) {
  if (!productId) return null;
  const manifestPath = path.join(PROJECT_ROOT, 'scripts', 'config', 'products', `${productId}.json`);
  if (!fs.existsSync(manifestPath)) return null;
  return crypto.createHash('sha256').update(fs.readFileSync(manifestPath)).digest('hex');
}

function _readFreshCloudVerifiedReceipt(targetDir, runStartedAtMs, productId) {
  if (!targetDir) return null;
  const receiptPath = path.join(targetDir, 'scraping_verification_receipt.json');
  if (!fs.existsSync(receiptPath)) return null;
  try {
    const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
    const post = receipt?.postflight;
    if (
      post?.pass !== true ||
      post?.cloudSyncState !== 'CLOUD_VERIFIED' ||
      post?.readbackVerified !== true ||
      post?.canaryVerified !== true
    ) {
      return null;
    }
    if (!productId || receipt.productId !== productId || !post.verifiedSourceId || !post.payloadSha256) return null;
    const payloadPath = path.join(targetDir, `notebook_sync_payload_${productId}.md`);
    const payloadHash = crypto.createHash('sha256').update(fs.readFileSync(payloadPath)).digest('hex');
    if (payloadHash !== post.payloadSha256) return null;
    const verifiedMs = Date.parse(post.cloudVerifiedAt || receipt.verifiedAt || '');
    if (!Number.isFinite(verifiedMs) || verifiedMs < Number(runStartedAtMs || 0)) {
      return null;
    }
    return receipt;
  } catch (_) {
    return null;
  }
}

async function _resolveStep5KnowledgeSync(opts, productId, located, manifestChanged, runStartedAtMs, sync = null) {
  if (!opts.syncKnowledge) return null;
  const freshReceipt = !manifestChanged ? _readFreshCloudVerifiedReceipt(located.dir, runStartedAtMs, productId) : null;
  if (freshReceipt) {
    const srcId = freshReceipt.postflight?.verifiedSourceId || 'verified';
    const msg = `Step 3 already completed CLOUD_VERIFIED sync (sourceId=${srcId}, readback=true, canary=true) and product manifest is unchanged; skipping redundant duplicate cloud upload.`;
    console.log(`[SCRAPE_E2E] ${msg}`);
    emitProgress(5, 5, 'Cloud Sync Already Verified in Step 3', 'in_progress', msg, { stage: 'KNOWLEDGE_SYNC', percent: 95 });
    return 'CLOUD_VERIFIED';
  }
  emitProgress(5, 5, 'Syncing Knowledge Deltas', 'in_progress', 'Updating local RAG / NotebookLM queue', { stage: 'KNOWLEDGE_SYNC', percent: 95 });
  const syncProduct = sync || require('../sync/post_flow_sync.js').triggerPostFlowSyncAsync;
  const receipt = await syncProduct(located.productId || productId, 'SCRAPE_E2E', _buildE2eSyncOptions(located.productId || productId, located.dir));
  if (receipt.success !== true || receipt.syncStatus !== 'CLOUD_VERIFIED' ||
      receipt.readbackVerified !== true || receipt.canaryVerified !== true) {
    throw new Error(receipt.error || `Knowledge sync did not verify cloud readback and canary: ${receipt.syncStatus}`);
  }
  return receipt.syncStatus;
}

async function runDashboardE2EScrape(opts) {
  if (!opts.chassis) throw new Error('--chassis <product> is required for E2E scrape pipeline');
  const productId = opts.chassis.replace(/\s+/g, '_');
  const { resolveVendorPortalLaunchUrl, inferVendor } = require('./vendor_portal_router.js');
  let vendor = opts.vendor || '';
  if (!vendor) {
    try { vendor = inferVendor(opts.chassis, ''); } catch { vendor = 'HPE'; }
  }
  const launchUrl = resolveVendorPortalLaunchUrl(vendor, opts.chassis);

  emitProgress(1, 5, 'Checking Chrome CDP Session', 'in_progress', `Target: ${opts.chassis} (${vendor})`, { stage: 'CDP_PREFLIGHT', percent: 10 });
  const cdpPort = typeof getConfiguredCdpPort === 'function' ? getConfiguredCdpPort() : 9222;
  const cdpReady = await ensureChromeBrowserRunning(cdpPort, launchUrl || 'https://partner.hpe.com/group/prp', {
    autoSelectFreePort: true,
    ensurePortalTab: true
  });
  if (!cdpReady?.ok) {
    throw new Error(cdpReady?.error || `Chrome CDP port ${cdpPort} is not ready for portal navigation.`);
  }
  if (vendor.toUpperCase() !== 'HPE') {
    throw new Error(`VENDOR_SCRAPER_NOT_IMPLEMENTED: Portal opened for ${vendor} (${launchUrl || 'custom URL'}), but automated DOM extraction is currently only implemented for HPE OCA.`);
  }

  const runStartedAtMs = Date.now();
  _runNavAndScrapeStages(opts, productId);

  emitProgress(4, 5, 'Onboarding Declarative Product Manifest', 'in_progress', `Inferring ${productId}.json`, { stage: 'ONBOARD_MANIFEST', percent: 85 });
  const located = _findCatalogJsonForChassis(opts.chassis);
  const resolvedProductId = located.productId || productId;
  const onboardArgs = ['--product-id', resolvedProductId];
  if (!located.catalogPath) throw new Error('Scrape did not produce a catalog for ' + opts.chassis);
  onboardArgs.push('--catalog-path', located.catalogPath);
  const manifestHashBefore = _computeManifestSha256(resolvedProductId);
  runOnboarding(onboardArgs);
  const manifestHashAfter = _computeManifestSha256(resolvedProductId);
  const manifestChanged = manifestHashBefore === null || manifestHashBefore !== manifestHashAfter;

  const syncStatus = await _resolveStep5KnowledgeSync(opts, resolvedProductId, located, manifestChanged, runStartedAtMs);

  emitProgress(5, 5, 'E2E Scrape & Manifest Onboarding Complete', 'completed', resolvedProductId, { stage: 'SCRAPE_E2E_COMPLETE', percent: 100 });
  return { status: 'SUCCESS', syncStatus, productId: resolvedProductId, catalogPath: located.catalogPath };
}

if (require.main === module) {
  const cliOpts = parsePipelineArgs();
  runDashboardE2EScrape(cliOpts)
    .then(res => console.log(JSON.stringify(res, null, 2)))
    .catch(err => {
      try {
        const { recordScrapingFailureLedger } = require('./scraping_verifiability.js');
        const product = (cliOpts.chassis || 'UNKNOWN_PRODUCT').replace(/\s+/g, '_');
        recordScrapingFailureLedger({
          runId: process.env.DASHBOARD_RUN_ID || null,
          product,
          stage: 'SCRAPE_E2E',
          errorCode: err.code || 'SCRAPE_E2E_FAILED',
          errorMessage: err.message || String(err)
        });
      } catch (_) {}
      console.error(`SCRAPE_E2E_FAILED: ${err.message}`);
      process.exit(1);
    });
}

module.exports = {
  DASHBOARD_SCRAPE_PIPELINE_PATH: __filename,
  parsePipelineArgs,
  buildNavigateArgs,
  buildScrapeArgs,
  resolveNavigationOptions,
  runDashboardE2EScrape,
  _computeManifestSha256,
  _readFreshCloudVerifiedReceipt,
  _resolveStep5KnowledgeSync
};
