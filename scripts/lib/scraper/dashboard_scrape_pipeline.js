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

function _runNavAndScrapeStages(opts, productId) {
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

  _runNavAndScrapeStages(opts, productId);

  emitProgress(4, 5, 'Onboarding Declarative Product Manifest', 'in_progress', `Inferring ${productId}.json`, { stage: 'ONBOARD_MANIFEST', percent: 85 });
  const located = _findCatalogJsonForChassis(opts.chassis);
  const onboardArgs = ['--product-id', located.productId || productId];
  if (!located.catalogPath) throw new Error('Scrape did not produce a catalog for ' + opts.chassis);
  onboardArgs.push('--catalog-path', located.catalogPath);
  runOnboarding(onboardArgs);

  let syncStatus = null;
  if (opts.syncKnowledge) {
    emitProgress(5, 5, 'Syncing Knowledge Deltas', 'in_progress', 'Updating local RAG / NotebookLM queue', { stage: 'KNOWLEDGE_SYNC', percent: 95 });
    const { triggerPostFlowSyncAsync } = require('../sync/post_flow_sync.js');
    const receipt = await triggerPostFlowSyncAsync(located.productId, 'SCRAPE_E2E', _buildE2eSyncOptions(located.productId, located.dir));
    if (!receipt.success) throw new Error(receipt.error || 'Knowledge sync failed: ' + receipt.syncStatus);
    syncStatus = receipt.syncStatus;
  }

  emitProgress(5, 5, 'E2E Scrape & Manifest Onboarding Complete', 'completed', located.productId || productId, { stage: 'SCRAPE_E2E_COMPLETE', percent: 100 });
  return { status: 'SUCCESS', syncStatus, productId: located.productId || productId, catalogPath: located.catalogPath };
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
  runDashboardE2EScrape
};
