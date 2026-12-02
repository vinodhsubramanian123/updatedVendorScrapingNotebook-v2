'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { runPostExecutionReflection } = require('../../scripts/lib/feedback/post_run_reflection.js');
const { promoteLearnedInstructions } = require('../../scripts/lib/feedback/instruction_promoter.js');
const { performReasoningPostAnalysis } = require('../../scripts/lib/system/reasoning_post_analyzer.js');

describe('Post-Run Reflection Telemetry Gaps, Multi-Vendor Filtering & Hook Alignment', () => {
  it('1) emits OBSERVABILITY_GAP signals for missing phase timings, hook/reflection errors, unattributed degraded/UNKNOWN states, and explicit gaps', t => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'refl-obs-'));
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    const queuePath = path.join(tmpDir, 'queue.json');
    const digestPath = path.join(tmpDir, 'ACTIVE_LEARNINGS_DIGEST.md');

    const res = runPostExecutionReflection({
      responseData: {
        chassis: 'DL380_Gen12',
        isDegraded: true,
        degradedReason: '',
        reflectionError: 'timeout persisting secondary index',
        aspectChecksCompleted: true,
        aspectChecks: [{ name: 'THERMAL', status: 'UNKNOWN' }],
        evidenceLedger: { phases: [{ id: 3, name: 'Physical Math', status: 'PASSED' }] },
        telemetryGaps: [{ summary: 'Missing NIC link speed log in preflight', recommendation: 'Log negotiated NIC speed' }]
      },
      analysis: {
        epistemicIntegrity: { tier: 'TIER_1_PHYSICAL_SANITY' },
        continuousLearningHook: { hookStatus: 'HOOK_ERROR', error: 'lock contention' }
      },
      traceId: 'TRC-OBS-001',
      options: { forceReflection: true, queuePath, digestPath }
    });

    assert.equal(res.status, 'REFLECTION_QUEUED');
    assert.equal(res.enqueuedCount, 6);
    const queue = JSON.parse(fs.readFileSync(queuePath, 'utf8'));
    assert.ok(queue.entries.every(e => e.category === 'OBSERVABILITY_GAP' && e.sourceType === 'TELEMETRY_COMPLETENESS_AUDIT'));
    const digestText = fs.readFileSync(digestPath, 'utf8');
    assert.match(digestText, /\*\*Pending Observability \/ Telemetry Gaps\*\*:\s*6/);
  });

  it('2) promotes eligible OBSERVABILITY_GAP items to registry and digest without mutating hardware Catalog_Rules.json', async t => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'refl-prom-'));
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    const queuePath = path.join(tmpDir, 'queue.json');
    const digestPath = path.join(tmpDir, 'digest.md');
    const regPath = path.join(tmpDir, 'master_registry.json');
    const rulesPath = path.join(tmpDir, 'DL380_Gen12_Catalog_Rules.json');

    fs.writeFileSync(regPath, JSON.stringify({ registryVersion: '2.0.0', deltas: [], chassisSpecificRules: [] }));
    fs.writeFileSync(rulesPath, JSON.stringify([]));

    const payload = {
      responseData: { chassis: 'DL380_Gen12', isDegraded: true },
      analysis: { epistemicIntegrity: { tier: 'TIER_0_UNTRUSTED_CLAIM' } },
      options: { forceReflection: true, queuePath, digestPath }
    };
    runPostExecutionReflection({ ...payload, traceId: 'TRC-P1' });
    runPostExecutionReflection({ ...payload, traceId: 'TRC-P2' });
    runPostExecutionReflection({ ...payload, traceId: 'TRC-P3' });

    const promo = await promoteLearnedInstructions({
      apply: true,
      queuePath,
      digestPath,
      masterRegistryPath: regPath,
      catalogRulesMap: { DL380_Gen12: rulesPath }
    });
    assert.equal(promo.status, 'PROMOTED');
    assert.equal(promo.promotedCount, 1);

    const rulesAfter = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
    assert.equal(rulesAfter.length, 0, 'OBSERVABILITY_GAP proposals must not pollute hardware Catalog_Rules.json');

    const regAfter = JSON.parse(fs.readFileSync(regPath, 'utf8'));
    assert.equal(regAfter.deltas.length, 1);
    assert.equal(regAfter.deltas[0].ruleType, 'OBSERVABILITY_GAP');
  });

  it('3) validates multi-vendor uncataloged SKUs via adapter_registry while rejecting non-SKU noise', t => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'refl-mv-'));
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    const queuePath = path.join(tmpDir, 'queue.json');
    const digestPath = path.join(tmpDir, 'digest.md');

    const res = runPostExecutionReflection({
      responseData: {
        chassis: 'PowerEdge_R760',
        uncatalogedSkus: ['210-BFRZ', 'UCS-CPU-I8480', '7945AC1', '02353123', 'P67088-B21', 'DDR5-5600']
      },
      analysis: { epistemicIntegrity: { tier: 'TIER_0_UNTRUSTED_CLAIM' } },
      traceId: 'TRC-MV-001',
      options: { forceReflection: true, queuePath, digestPath }
    });

    assert.equal(res.enqueuedCount, 5);
    assert.equal(res.rejectedTier0Count, 0);
    const queue = JSON.parse(fs.readFileSync(queuePath, 'utf8'));
    const skus = queue.entries.map(e => e.affectedSku).sort();
    assert.deepEqual(skus, ['02353123', '210-BFRZ', '7945AC1', 'P67088-B21', 'UCS-CPU-I8480']);
  });

  it('4) auto-enables continuous learning hook on non-test runs and respects opt-out/isolation flags', t => {
    const feedback = require('../../scripts/lib/feedback/feedback_loop.js');
    let calls = 0;
    t.mock.method(feedback, 'processPortalFeedback', () => {
      calls++;
      return { governanceStatus: 'QUARANTINED' };
    });

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'refl-hook-'));
    const tmpQueue = path.join(tmpDir, 'queue.json');
    const tmpDigest = path.join(tmpDir, 'digest.md');
    const origEnv = process.env.NODE_ENV;
    const origCtx = process.env.NODE_TEST_CONTEXT;
    const createdEvidence = [];
    process.env.NODE_ENV = 'production';
    delete process.env.NODE_TEST_CONTEXT;
    t.after(() => {
      if (origEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = origEnv;
      if (origCtx === undefined) delete process.env.NODE_TEST_CONTEXT; else process.env.NODE_TEST_CONTEXT = origCtx;
      for (const p of createdEvidence) {
        try {
          if (p && fs.existsSync(p)) fs.unlinkSync(p);
          const md = p && p.replace('.json', '.md').replace('evidence_log_', 'evidence_summary_');
          if (md && fs.existsSync(md)) fs.unlinkSync(md);
        } catch (_) {}
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    const autoResp = { missingDependencies: [{ sku: 'P48820-B21', reason: 'High-TDP requires performance fan' }] };
    const autoOn = performReasoningPostAnalysis({
      responseData: autoResp,
      context: { chassisDir: __dirname, reflectionOptions: { queuePath: tmpQueue, digestPath: tmpDigest, forceReflection: false } },
      traceId: 'TRC-HOOK-1'
    });
    if (autoResp.evidenceLogPath) createdEvidence.push(autoResp.evidenceLogPath);
    assert.equal(calls, 1);
    assert.equal(autoOn.continuousLearningHook.hookStatus, 'DELTAS_PROPOSED_AND_QUARANTINED');

    const optedOut = performReasoningPostAnalysis({
      responseData: { missingDependencies: ['P48820-B21'] },
      context: { chassisDir: __dirname, persistLedger: false, enableFeedback: false, reflectionOptions: { queuePath: tmpQueue, digestPath: tmpDigest } },
      traceId: 'TRC-HOOK-2'
    });
    assert.equal(optedOut.continuousLearningHook.hookStatus, 'DISABLED');

    const isolated = performReasoningPostAnalysis({
      responseData: { missingDependencies: ['P48820-B21'] },
      context: { chassisDir: __dirname, persistLedger: false, isolatedMode: true, reflectionOptions: { queuePath: tmpQueue, digestPath: tmpDigest } },
      traceId: 'TRC-HOOK-3'
    });
    assert.equal(isolated.continuousLearningHook.hookStatus, 'DISABLED');

    process.env.NODE_ENV = 'test';
    const testEnv = performReasoningPostAnalysis({
      responseData: { missingDependencies: ['P48820-B21'] },
      context: { chassisDir: __dirname, persistLedger: false, reflectionOptions: { queuePath: tmpQueue, digestPath: tmpDigest } },
      traceId: 'TRC-HOOK-4'
    });
    assert.equal(testEnv.continuousLearningHook.hookStatus, 'DISABLED');
    assert.equal(calls, 1);
  });
});
