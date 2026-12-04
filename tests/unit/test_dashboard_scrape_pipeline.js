'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parsePipelineArgs,
  buildNavigateArgs,
  buildScrapeArgs,
  _readFreshCloudVerifiedReceipt,
  _resolveStep5KnowledgeSync
} = require('../../scripts/lib/scraper/dashboard_scrape_pipeline.js');

test('parsePipelineArgs parses chassis, mode, recover, sync-knowledge, and skip-navigate flags', () => {
  const opts = parsePipelineArgs([
    '--chassis', 'Alletra MP B10000',
    '--mode', 'storage',
    '--recover',
    '--sync-knowledge',
    '--skip-navigate'
  ]);
  assert.deepEqual(opts, {
    mode: 'storage',
    recover: true,
    syncKnowledge: true,
    skipNavigate: true,
    chassis: 'Alletra MP B10000'
  });
});

test('buildNavigateArgs and buildScrapeArgs avoid duplicate --recover when navigation already ran', () => {
  const withNav = { chassis: 'DL380_Gen12', recover: true, skipNavigate: false };
  assert.deepEqual(buildNavigateArgs(withNav), ['DL380_Gen12', '--recover']);
  assert.deepEqual(buildScrapeArgs(withNav), ['--chassis', 'DL380_Gen12']);

  const skipNav = { chassis: 'DL380_Gen12', recover: true, skipNavigate: true };
  assert.deepEqual(buildScrapeArgs(skipNav), ['--chassis', 'DL380_Gen12', '--recover']);

  const withVendor = parsePipelineArgs(['--chassis', 'PowerEdge R760', '--vendor', 'Dell']);
  assert.equal(withVendor.vendor, 'Dell');
  assert.equal(withVendor.chassis, 'PowerEdge R760');
});

test('buildNavigateArgs and buildScrapeArgs pass discovery handoff file only when Stage 2 runs', () => {
  const withHandoff = { chassis: 'DL380_Gen12', recover: false, skipNavigate: false, handoffFile: 'outputs/history/oca_sessions/h1.json' };
  assert.deepEqual(buildNavigateArgs(withHandoff), ['DL380_Gen12', '--handoff-file', 'outputs/history/oca_sessions/h1.json']);
  assert.deepEqual(buildScrapeArgs(withHandoff), ['--chassis', 'DL380_Gen12', '--discovery-file', 'outputs/history/oca_sessions/h1.json']);

  const skipWithHandoff = { chassis: 'DL380_Gen12', recover: true, skipNavigate: true, handoffFile: 'outputs/history/oca_sessions/h1.json' };
  assert.deepEqual(buildScrapeArgs(skipWithHandoff), ['--chassis', 'DL380_Gen12', '--recover']);
});

test('_readFreshCloudVerifiedReceipt and _resolveStep5KnowledgeSync reuse fresh Step 3 cloud receipt when manifest is unchanged', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-receipt-'));
  try {
    const productId = 'DL380_Gen11';
    const payload = path.join(tmpDir, 'notebook_sync_payload_DL380_Gen11.md');
    fs.writeFileSync(payload, 'verified content');
    const payloadSha256 = require('node:crypto').createHash('sha256').update('verified content').digest('hex');
    const runStartedAtMs = Date.now() - 5000;
    fs.writeFileSync(path.join(tmpDir, 'scraping_verification_receipt.json'), JSON.stringify({
      productId, verifiedAt: new Date().toISOString(),
      postflight: {
        pass: true,
        cloudSyncState: 'CLOUD_VERIFIED',
        verifiedSourceId: 'src-123', payloadSha256,
        readbackVerified: true,
        canaryVerified: true,
        cloudVerifiedAt: new Date().toISOString()
      }
    }));

    assert.ok(_readFreshCloudVerifiedReceipt(tmpDir, runStartedAtMs, productId));
    assert.equal(_readFreshCloudVerifiedReceipt(tmpDir, Date.now() + 60000, productId), null);

    const status = await _resolveStep5KnowledgeSync(
      { syncKnowledge: true },
      'DL380_Gen11',
      { dir: tmpDir, productId: 'DL380_Gen11' },
      false,
      runStartedAtMs
    );
    assert.equal(status, 'CLOUD_VERIFIED');
    assert.equal(_readFreshCloudVerifiedReceipt(tmpDir, runStartedAtMs, 'DL380_Gen12'), null);
    fs.appendFileSync(payload, ' changed');
    assert.equal(_readFreshCloudVerifiedReceipt(tmpDir, runStartedAtMs, productId), null);
    fs.writeFileSync(payload, 'verified content');

    fs.writeFileSync(path.join(tmpDir, 'scraping_verification_receipt.json'), JSON.stringify({
      verifiedAt: new Date().toISOString(),
      productId, postflight: { payloadSha256, verifiedSourceId: 'src-123', pass: true, cloudSyncState: 'CLOUD_VERIFIED', readbackVerified: true, canaryVerified: false }
    }));
    assert.equal(_readFreshCloudVerifiedReceipt(tmpDir, runStartedAtMs, productId), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('requested dashboard cloud sync rejects unverified fallback outcomes', async () => {
  const productId = 'DL380a_Gen12';
  const options = { syncKnowledge: true };
  const located = { productId, dir: os.tmpdir() };
  const verify = receipt => _resolveStep5KnowledgeSync(options, productId, located, true, Date.now(), async () => receipt);
  const verified = { success: true, syncStatus: 'CLOUD_VERIFIED', readbackVerified: true, canaryVerified: true };

  await assert.rejects(verify({ success: true, syncStatus: 'LOCAL_ONLY' }), /did not verify/);
  await assert.rejects(verify({ ...verified, readbackVerified: false }), /did not verify/);
  await assert.rejects(verify({ ...verified, canaryVerified: false }), /did not verify/);
  assert.equal(await verify(verified), 'CLOUD_VERIFIED');
});

test('product payload excludes mixed-platform workflow rules while retaining the source registry', () => {
  const { isolateLearnedRulesForPayload } = require('../../scripts/lib/sync/sync_payload_builder.js');
  const product = 'DL380a_Gen12';
  const cfg = { notebooks: { [product]: {}, DL380_Gen12: {} } };
  const local = { deltaId: 'local', ruleUpdate: 'Record the selected accelerator mode.' };
  const mixed = { deltaId: 'mixed', ruleUpdate: 'Compare DL380a Gen12 and DL380 Gen12 lead times.' };
  const registry = { target: null, universalRules: [], familyGenRules: [], chassisSpecificRules: [local, mixed] };
  const payload = isolateLearnedRulesForPayload(registry, product, cfg);
  assert.deepEqual(payload.chassisSpecificRules, [local]);
  assert.equal(payload.totalLearnedRules, 1);
  assert.deepEqual(registry.chassisSpecificRules, [local, mixed]);
});

test('verified publication updates the matching capture receipt and its history', () => {
  const { reconcileCapturePublication } = require('../../scripts/lib/catalog/catalog_capture_receipt.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-publication-'));
  const product = 'DL380a_Gen12';
  const auditedAt = '2026-12-03T13:20:37.810Z';
  const file = path.join(dir, 'capture_receipt.json');
  const archive = path.join(dir, 'history', 'capture_receipts');
  const initial = { product, auditedAt, status: 'LOCAL_PROMOTED', cloud: { status: 'CLOUD_FAILED' } };
  const verified = { newSourceId: 'new-source', success: true, readbackVerified: true, canaryVerified: true };
  try {
    fs.mkdirSync(archive, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(initial));
    assert.equal(reconcileCapturePublication(dir, 'DL380_Gen12', verified), false);
    assert.equal(reconcileCapturePublication(dir, product, { ...verified, canaryVerified: false }), false);
    assert.equal(reconcileCapturePublication(dir, product, verified), true);
    const current = JSON.parse(fs.readFileSync(file));
    assert.equal(current.cloud.status, 'CLOUD_VERIFIED');
    assert.equal(current.cloud.sourceId, 'new-source');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(archive, fs.readdirSync(archive)[0]))), current);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('dashboard delegates registered Synergy child navigation to the owning scraper', () => {
  const { resolveNavigationOptions } = require('../../scripts/lib/scraper/dashboard_scrape_pipeline.js');
  const cfg = require('../../scripts/config/notebooks.json');
  const owned = { chassis: 'Synergy_4Port_Frame_Link_Module', mode: 'solution', recover: true };
  const root = { chassis: 'Synergy_12000_Frame', mode: 'solution', recover: true };
  const compute = { chassis: 'SY480_Gen12', mode: 'solution', recover: false };
  assert.deepEqual(buildScrapeArgs(resolveNavigationOptions(owned, cfg)), ['--chassis', owned.chassis, '--recover']);
  assert.deepEqual(resolveNavigationOptions(root, cfg), root);
  assert.deepEqual(resolveNavigationOptions(compute, cfg), compute);
});
