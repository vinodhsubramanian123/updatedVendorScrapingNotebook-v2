'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function seedMinimalCharterRepo(tmpDir) {
  const dirs = [
    '.agents/rules',
    'dashboard',
    'docs/sub',
    'scripts/evaluators',
    'scripts/maintenance'
  ];
  dirs.forEach(d => fs.mkdirSync(path.join(tmpDir, d), { recursive: true }));
  fs.writeFileSync(path.join(tmpDir, 'AGENTS.md'), '# Agents\n', 'utf8');
  fs.writeFileSync(path.join(tmpDir, 'GEMINI.md'), '# Gemini\n', 'utf8');
  fs.writeFileSync(path.join(tmpDir, '.agents', 'AGENTS.md'), '# Agents Root\n', 'utf8');
  fs.writeFileSync(path.join(tmpDir, '.agents', 'rules', 'graphify.md'), '# Graphify\n', 'utf8');
  fs.writeFileSync(
    path.join(tmpDir, '.agents', 'rules', 'epistemic_truth_and_deep_reasoning.md'),
    '# Epistemic\n',
    'utf8'
  );
  fs.writeFileSync(path.join(tmpDir, '.agents', 'rules', 'normative_language.md'), '# Normative\n', 'utf8');
  fs.writeFileSync(path.join(tmpDir, 'dashboard', 'README.md'), '# Dashboard\n', 'utf8');
}

describe('Phase 1-4: Instruction Enforcement & Charter/Doc Parity', () => {
  it('1. agent synthesis audit flags unverified SKUs & unearned Tier-3 CLIC claims', () => {
    const router = require('../../dashboard/routes/agent.cjs');
    const detResult = {
      result: {
        portalValidationStatus: 'PORTAL VALIDATION PENDING',
        items: [{ sku: 'P73282-B21', quantity: 1 }],
        catalogData: { entries: [{ sku: 'P73282-B21', description: 'DL380 Gen12 CTO' }] }
      }
    };
    const hallucinated = 'Use P88888-B21; CLIC verified and certified with 0 CLIC errors.';
    const out = router._verifyAgentSynthesisOutput(hallucinated, detResult);
    assert.equal(out.audit.passed, false);
    assert.ok(out.audit.unverifiedSkus.includes('P88888-B21'));
    assert.equal(out.audit.unearnedClicClaim, true);
    assert.match(out.answer, /\[Synthesis Verification:/);
  });

  it('2. _runQuickSpecsTool enforces assertNotebookHealth & DEGRADED_UNGROUNDED fallback', async () => {
    const { _runQuickSpecsTool } = require('../../scripts/lib/rag/presales_copilot_agent.js');
    const syncModPath = require.resolve('../../scripts/lib/sync/knowledge_sync.js');
    const syncMod = require(syncModPath);
    const origAssert = syncMod.assertNotebookHealth;
    const origLoad = syncMod.loadNotebookConfig;
    try {
      syncMod.loadNotebookConfig = () => ({ dl380_gen12: { healthStatus: 'FAILED', notebookId: 'nb-1' } });
      syncMod.assertNotebookHealth = () => ({ isHealthy: false, status: 'FAILED', reason: 'Simulated auth expiry' });
      const res = await _runQuickSpecsTool({ product: 'DL380_Gen12', query: 'memory rules' }, {});
      assert.equal(res.status, 'DEGRADED_UNGROUNDED');
      assert.match(res.degradedReason, /Simulated auth expiry/);
    } finally {
      syncMod.assertNotebookHealth = origAssert;
      syncMod.loadNotebookConfig = origLoad;
    }
  });

  it('3. deal_optimizer blocks VE on unbuildable configs and preserves null CapEx', () => {
    const { analyzeDealValueEngineering } = require('../../scripts/lib/boq/deal_optimizer.js');
    const blocked = analyzeDealValueEngineering(
      [{ sku: 'P73282-B21', quantity: 1 }],
      { isMathClean: false },
      {}
    );
    assert.equal(blocked.status, 'BLOCKED_UNBUILDABLE');
    assert.equal(blocked.code, 'ERR_VE_ON_UNBUILDABLE');
    assert.equal(blocked.baselineCapExUsd, null);
    assert.deepEqual(blocked.opportunities, []);

    const unpricedClean = analyzeDealValueEngineering(
      [{ sku: 'P99999-B21', quantity: 1 }],
      { isMathClean: true, evalSummary: {} },
      {}
    );
    assert.equal(unpricedClean.baselineCapExUsd, null);
    assert.equal(unpricedClean.optimizedCapExUsd, null);
  });

  it('4. _checkMixedPowerTypes blocks single-node mixed-wattage PSUs but permits matched cluster PSUs', () => {
    const { _checkMixedPowerTypes } = require('../../scripts/lib/boq/evaluators/power_memory_support_rules.js');
    const singleErrors = [];
    const singleDeductions = [];
    _checkMixedPowerTypes(
      { hasMixedWattagePsus: true, platinumPsuCount: 1, titaniumPsuCount: 1 },
      1,
      singleErrors,
      singleDeductions
    );
    assert.ok(singleErrors.some(e => e.includes('INV-91')));

    const clusterErrors = [];
    const clusterDeductions = [];
    _checkMixedPowerTypes(
      { hasMixedWattagePsus: true, hasMixedEfficiencyPsus: true, platinumPsuCount: 2, titaniumPsuCount: 2 },
      2,
      clusterErrors,
      clusterDeductions
    );
    assert.equal(clusterErrors.length, 0);
  });

  it('5. EvidenceLedger accepts CANCELLED terminal phase status', () => {
    const { EvidenceLedger } = require('../../scripts/lib/system/evidence_ledger.js');
    const ledger = new EvidenceLedger({ chassis: 'DL380_Gen12' });
    ledger.startPhase(1, 'Intake');
    ledger.completePhase(1, 'CANCELLED', { reason: 'Operator aborted' });
    assert.equal(ledger.phases.phase_1.status, 'CANCELLED');
    assert.throws(
      () => {
        const badLedger = new EvidenceLedger({ chassis: 'DL380_Gen12' });
        badLedger.startPhase(1, 'Intake');
        badLedger.completePhase(1, 'BOGUS_STATUS', {});
      },
      /Invalid phase status/
    );
  });

  it('6. route_query executes TURNKEY_RACKING_CABLING and SELF_CORRECTION_COUNTERFACTUAL cleanly', async () => {
    const { classifyQueryIntent, executeRoutedQuery } = require('../../scripts/evaluators/route_query.js');
    assert.equal(
      classifyQueryIntent('Provide turnkey racking, Easy Install rail kit, and optical cabling plan').intent,
      'TURNKEY_RACKING_CABLING'
    );
    assert.equal(
      classifyQueryIntent('Run counterfactual backtracking trail and Phase 9 narrative derivation').intent,
      'SELF_CORRECTION_COUNTERFACTUAL'
    );

    const turnkey = await executeRoutedQuery('Turnkey racking rail kit and optical cabling plan for DL380 Gen12');
    assert.equal(turnkey.classification.intent, 'TURNKEY_RACKING_CABLING');
    assert.notEqual(turnkey.result?.status, 'ERROR');

    const counterfactual = await executeRoutedQuery(
      'Run counterfactual backtracking trail and Phase 9 narrative derivation'
    );
    assert.equal(counterfactual.classification.intent, 'SELF_CORRECTION_COUNTERFACTUAL');
    assert.notEqual(counterfactual.result?.status, 'ERROR');
  });

  it('7. RFP_SIZING injects 3Y Tech Care Basic by default and omits support on hardware-only requests', async () => {
    const { executeRoutedQuery } = require('../../scripts/evaluators/route_query.js');
    const withDefaultSupport = await executeRoutedQuery(
      'Size 2x HPE ProLiant DL380 Gen12 servers with 64 cores and 512GB RAM for virtualization'
    );
    assert.equal(withDefaultSupport.classification.intent, 'RFP_SIZING_TO_BOM');
    assert.ok(
      (withDefaultSupport.result?.candidateBOM || []).some(
        i => i.origin === 'STANDARD_DEFAULT' || /Tech Care Basic/i.test(i.description || '')
      )
    );

    const hardwareOnly = await executeRoutedQuery(
      'Size 2x HPE ProLiant DL380 Gen12 servers with 64 cores and 512GB RAM, hardware only without support'
    );
    assert.equal(hardwareOnly.classification.intent, 'RFP_SIZING_TO_BOM');
    assert.equal(
      (hardwareOnly.result?.candidateBOM || []).some(i => (i.category || '') === 'Support Services'),
      false
    );
  });

  it('8. BOM_RECONCILIATION returns FAILED ERR_EMPTY_CUSTOMER_TENDER when customer file is empty', async () => {
    const { executeRoutedQuery } = require('../../scripts/evaluators/route_query.js');
    const tmpDir = makeTempDir('bom-empty-');
    try {
      const vendorCsv = path.join(tmpDir, 'vendor_quote.csv');
      const customerCsv = path.join(tmpDir, 'customer_tender.csv');
      fs.writeFileSync(vendorCsv, 'Part No,Qty,Description\nP73282-B21,1,DL380 Gen12 CTO Server\n', 'utf8');
      fs.writeFileSync(customerCsv, '', 'utf8');

      const res = await executeRoutedQuery('Reconcile vendor quote against customer tender', {
        vendorFilePath: vendorCsv,
        customerFilePath: customerCsv
      });
      assert.equal(res.classification.intent, 'BOM_RECONCILIATION');
      assert.equal(res.result?.status, 'FAILED');
      assert.equal(res.result?.code, 'ERR_EMPTY_CUSTOMER_TENDER');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('9. splitAndWriteClusterWorkbooks throws ERR_QUANTITY_CONSERVATION_VIOLATION on conservation deficits', () => {
    const splitterPath = require.resolve('../../scripts/lib/boq/multi_cluster_splitter.js');
    const qLedgerModPath = require.resolve('../../scripts/lib/boq/quantity_conservation.js');
    const qLedgerMod = require(qLedgerModPath);
    const origFn = qLedgerMod.buildUniversalQuantityConservationLedger;
    const origSplitterCache = require.cache[splitterPath];
    const tmpDir = makeTempDir('split-deficit-');
    try {
      qLedgerMod.buildUniversalQuantityConservationLedger = () => ({
        isFullyConserved: false,
        deficitCount: 1,
        surplusCount: 0,
        unrequestedAdditionsCount: 0,
        totalDiscrepancies: 1,
        discrepancies: [{ sku: 'P73282-B21', deficit: 1 }]
      });
      delete require.cache[splitterPath];
      const splitter = require(splitterPath);
      assert.throws(
        () => splitter.splitAndWriteClusterWorkbooks(
          [{ sku: 'P73282-B21', quantity: 2, description: 'DL380 Gen12 8SFF CTO', category: 'Base Chassis' }],
          tmpDir,
          { strictQuantityConservation: true }
        ),
        /ERR_QUANTITY_CONSERVATION_VIOLATION/
      );
    } finally {
      qLedgerMod.buildUniversalQuantityConservationLedger = origFn;
      if (origSplitterCache) require.cache[splitterPath] = origSplitterCache;
      else delete require.cache[splitterPath];
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('10. boq_core_gates B5 fails arithmetic mismatch and si_policy_gates B25 blocks failed composite containment', () => {
    const { _checkFinancialPricing } = require('../../scripts/lib/boq/gates/boq_core_gates.js');
    const finChecks = _checkFinancialPricing({
      isMathClean: true,
      isWholeSolutionValid: true,
      rankedSolutions: [{
        pricingComplete: true,
        estimatedCostUsd: 5000,
        skuPartsList: [{ sku: 'P73282-B21', quantity: 1, unitPriceUsd: 1000, totalPriceUsd: 1000 }]
      }]
    });
    const b5 = finChecks.find(c => c.id === 'B5');
    assert.ok(b5);
    assert.equal(b5.severity, 'BLOCK');
    assert.equal(b5.status, 'FAILED');

    const { SPECIALIZED_TRACK_VALIDATORS } = require('../../scripts/lib/boq/gates/si_policy_gates.js');
    const failInput = {
      requireCompositeContainment: true,
      compositeContainment: {
        isCompositeMultiDomain: true,
        status: 'FAIL',
        blockers: [{ detail: 'Optical reach mismatch between NIC and switch' }]
      }
    };
    const heteroB25 = SPECIALIZED_TRACK_VALIDATORS.HETEROGENEOUS_TENDER_MODERNIZATION(failInput).find(c => c.id === 'B25');
    const multiB25 = SPECIALIZED_TRACK_VALIDATORS.MULTI_CLUSTER_TENDER(failInput).find(c => c.id === 'B25');
    assert.equal(heteroB25?.status, 'FAILED');
    assert.equal(multiB25?.status, 'FAILED');
  });

  it('11. auditEnterpriseFailureModes flags thermal/power/uncataloged failures deterministically', () => {
    const { auditEnterpriseFailureModes } = require('../../scripts/evaluators/adversarial_agent.js');
    const audit = auditEnterpriseFailureModes({
      errors: ['EU Ecodesign ErP Lot 9 violation: CE Mark missing', 'Uncataloged SKU hallucination detected'],
      missingDependencies: [{ reasoning: 'High-Performance Fan Kit mandatory for high TDP', sku: 'P76455-B21' }]
    });
    assert.equal(audit.passed, false);
    assert.ok(audit.failedModes.some(m => m.id === 5));
    assert.ok(audit.failedModes.some(m => m.id === 6));
    assert.ok(audit.failedModes.some(m => m.id === 11));
  });

  it('12. validateCharterAndDocIntegrity passes live repo and rejects seeded doc drift markers', () => {
    const { validateCharterAndDocIntegrity } = require('../../scripts/maintenance/validate_skills_integrity.js');
    const live = validateCharterAndDocIntegrity(REPO_ROOT);
    assert.equal(live.ok, true, `Unexpected charter/doc issues: ${live.issues.join('; ')}`);

    const tmpRepo = makeTempDir('charter-drift-');
    try {
      seedMinimalCharterRepo(tmpRepo);
      fs.writeFileSync(
        path.join(tmpRepo, 'AGENTS.md'),
        [
          'Query graphify-out/wiki/index.md first.',
          'Phantom SKU P55415-B21 check.',
          'Complexity ratchet CC <= 135 legacy threshold.',
          'Recover port 9222 with kill -9 on frozen browser.',
          'Missing ref docs/nonexistent_doc_ref.md.'
        ].join('\n'),
        'utf8'
      );
      fs.writeFileSync(path.join(tmpRepo, 'docs', 'sub', 'SKILL.md'), '# Stray skill\n', 'utf8');

      const bad = validateCharterAndDocIntegrity(tmpRepo);
      assert.equal(bad.ok, false);
      const joined = bad.issues.join('\n');
      assert.match(joined, /graphify-out\/wiki\/index\.md/);
      assert.match(joined, /P55415-B21/);
      assert.match(joined, /CC <= 135/);
      assert.match(joined, /9222/);
      assert.match(joined, /nonexistent_doc_ref\.md/);
      assert.match(joined, /stray SKILL\.md/);
    } finally {
      fs.rmSync(tmpRepo, { recursive: true, force: true });
    }
  });
});
