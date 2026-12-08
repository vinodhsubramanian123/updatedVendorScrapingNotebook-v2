'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { computeGroundedAgreementScore } = require('../../scripts/lib/notebook/agreement_scorer.js');
const { computeCalibrationSummary, computeCalibratedProbability } = require('../../scripts/lib/system/confidence_calibrator.js');
const { deriveExtendedDomainProofs } = require('../../scripts/lib/system/domain_math_proofs.js');
const { runPostExecutionReflection, summarizeUnifiedLearningState } = require('../../scripts/lib/feedback/post_run_reflection.js');
const { buildReasoningAnalyticsSnapshot } = require('../../scripts/lib/system/reasoning_analytics_engine.js');
const { recordEvaluationTelemetry, recordCalibrationObservation } = require('../../scripts/lib/system/telemetry.js');

describe('Reasoning Analytics, Claim Agreement & Empirical Calibration Suite', () => {
  it('1) agreement_scorer returns null when ungrounded and penalizes LOCAL_RULE_OVERRIDE contradictions', () => {
    assert.equal(computeGroundedAgreementScore({ isCloudGrounded: false, citations: [{ sourceId: 'qs-1' }] }), null);
    assert.equal(computeGroundedAgreementScore({ isCloudGrounded: true, citations: [] }), null);

    const cleanScore = computeGroundedAgreementScore({
      isCloudGrounded: true,
      citations: [{ sourceId: 'qs-1' }, { sourceId: 'qs-2' }],
      ragAnswer: 'Configuration is fully compatible with DL380 Gen12.',
      claimAdjudication: { counts: { total: 4, supported: 4, contradicted: 0 } }
    });
    assert.equal(cleanScore, 1);

    const contradictedScore = computeGroundedAgreementScore({
      isCloudGrounded: true,
      citations: [{ sourceId: 'qs-1' }],
      ragAnswer: 'Fully compatible.',
      opinionDiscrepancies: [{ type: 'LOCAL_RULE_OVERRIDE' }]
    });
    assert.ok(contradictedScore < 0.5, `Expected penalty below 0.5, got ${contradictedScore}`);
  });

  it('2) confidence_calibrator enforces minSamples=10 nullability and computes empirical Brier score at >=10', () => {
    const few = Array.from({ length: 5 }, () => ({ predictedClean: true, predictedScore: 0.9, observedVendorAccepted: true }));
    const underRes = computeCalibratedProbability(0.9, few);
    assert.equal(underRes.calibratedProbability, null);
    assert.equal(underRes.calibrationStatus, 'INSUFFICIENT_TIER3_SAMPLES');

    const sufficient = [
      ...Array.from({ length: 8 }, () => ({ predictedClean: true, predictedScore: 0.9, observedVendorAccepted: true })),
      ...Array.from({ length: 2 }, () => ({ predictedClean: false, predictedScore: 0.2, observedVendorAccepted: false }))
    ];
    const summary = computeCalibrationSummary(sufficient);
    assert.equal(summary.calibrationStatus, 'CALIBRATED');
    assert.equal(summary.agreementRate, 1);
    assert.ok(summary.brierScore < 0.05);

    const cal = computeCalibratedProbability(0.9, sufficient);
    assert.equal(cal.calibrationStatus, 'CALIBRATED');
    assert.ok(cal.calibratedProbability > 0.7 && cal.calibratedProbability <= 1);
  });

  it('3) domain_math_proofs generates deterministic proofs across Storage, Synergy, Alletra MP, and Composite B25', () => {
    const proofs = deriveExtendedDomainProofs({
      storage: { backplaneLaneMode: '3x P75740-B21 (x1)', requiredControllerPorts: 3, availableControllerPorts: 4, cachePolicy: 'CACHELESS_HBA' },
      synergyCablingAudit: { frameCount: 2, qsfp28EndpointsUsed: 12, qsfp28CageCapacity: 16, planes: [1, 2, 3, 4, 5, 6] },
      alletraMpAudit: { model: 'B10120', externalJbofCount: 0, maxExternalJbofs: 0, internalDriveCount: 24, fcPortsPerNode: 8 },
      compositeContainment: { status: 'PASS', totalRackUnits: 8, checks: [{ id: 'SAN_FABRIC_PORT_BUDGET', supplyPorts: 64, demandPorts: 18 }] }
    });
    assert.equal(proofs.length, 4);
    assert.match(proofs[0], /Storage Topology Proof/);
    assert.match(proofs[1], /Synergy 6-Plane Proof/);
    assert.match(proofs[2], /Alletra MP Containment Proof/);
    assert.match(proofs[3], /Composite Fabric Proof/);
  });

  it('4) post_run_reflection promotes scope-matched CLIC advice into READY reflection proposals', t => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reflect-clic-'));
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    const queuePath = path.join(tmpDir, 'queue.json');
    const digestPath = path.join(tmpDir, 'digest.md');

    const res = runPostExecutionReflection({
      context: { chassisName: 'DL380_Gen12' },
      responseData: {
        chassis: 'DL380_Gen12',
        clicAdviceCrossCheck: {
          sourceUcid: '5158914841-01',
          scopeMatched: true,
          survivingFindings: [
            { ruleNumber: '91001655', sku: 'P69728-B21', governanceBucket: 'REPLACEABLE_SUPPLY_BLOCK', summary: 'Standalone DDR5 supply hold' }
          ]
        }
      },
      analysis: { epistemicIntegrity: { tier: 'TIER_3_OFFICIAL_VENDOR_ACCEPTANCE' } },
      traceId: 'TRC-CLIC-REFLECT-1',
      options: { forceReflection: true, queuePath, digestPath }
    });
    assert.equal(res.enqueuedCount, 1);
    const unified = summarizeUnifiedLearningState({ queuePath });
    assert.equal(unified.pendingProposals, 1);
    assert.equal(unified.readyForPromotion, 1);
  });

  it('5) reasoning_analytics_engine aggregates canonical 9-phase latencies and calibration cleanly', t => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reason-analytics-'));
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    const telemetryFile = path.join(tmpDir, 'telemetry.json');
    const queuePath = path.join(tmpDir, 'queue.json');

    recordEvaluationTelemetry({
      chassis: 'DL380_Gen12',
      confidence: { score: 0.92 },
      conflictGraph: { chassisInfo: { model: 'DL380 Gen12' }, totalRulesEvaluated: 120 },
      evidenceLedger: { phases: { phase_1: { durationMs: 12 }, phase_3: { durationMs: 420 }, phase_9: { durationMs: 8 } } }
    }, 'boq.xlsx', 450, { telemetryFile });
    recordCalibrationObservation({ chassis: 'DL380_Gen12', predictedClean: true, predictedScore: 0.92, observedVendorAccepted: true }, { telemetryFile });

    const snap = buildReasoningAnalyticsSnapshot({ telemetryFile, queuePath });
    assert.equal(snap.canonicalPhaseLatencies.length, 9);
    assert.equal(snap.canonicalPhaseLatencies.find(p => p.key === 'phase_3')?.p50Ms, 420);
    assert.equal(snap.canonicalPhaseLatencies.find(p => p.key === 'phase_9')?.p50Ms, 8);
    assert.equal(snap.calibration.sampleCount, 1);
    assert.equal(snap.calibration.calibrationStatus, 'INSUFFICIENT_TIER3_SAMPLES');
    assert.equal(snap.calibration.agreementRate, 1);
  });
});
