'use strict';
/**
 * scripts/lib/system/reasoning_analytics_engine.js — Cross-Run Reasoning & Intelligence Analytics
 *
 * Aggregates canonical 9-phase p50/p95 latencies, routed query epistemic tier distributions,
 * 3-tier agentic & guardrail ROI, empirical Tier-1 vs Tier-3 calibration metrics,
 * SI-10 benchmark receipt freshness, unified learning funnel, decision trace patterns,
 * and open fault ledgers into a single ReasoningAnalyticsSnapshot.
 */

const fs = require('fs');
const path = require('path');
const { loadTelemetry } = require('./telemetry.js');
const { CANONICAL_EXECUTION_PHASES } = require('../contracts/workflow_contract.js');
const { computeCalibrationSummary } = require('./confidence_calibrator.js');
const { summarizeUnifiedLearningState } = require('../feedback/post_run_reflection.js');
const { loadHistoricalDecisionTraces } = require('../conflict/decision_trace.js');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
const DEFAULT_SI10_RECEIPT = path.join(PROJECT_ROOT, 'outputs', 'history', 'solution_intelligence', 'si10_quality_evaluation_receipt.json');
const DEFAULT_SCRAPE_LEDGER = path.join(PROJECT_ROOT, 'outputs', 'history', 'scraping_failure_ledger.json');
const DEFAULT_TEST_LEDGER = path.join(PROJECT_ROOT, 'outputs', 'history', 'test_failure_ledger.json');

function _readJsonSafe(filePath) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function _percentile(sorted, pct) {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

function _computeCanonicalPhaseLatencies(history = []) {
  const latest = history[0] || null;
  return CANONICAL_EXECUTION_PHASES.map(phase => {
    const vals = history
      .map(h => h?.phaseDurationsMs?.[phase.key])
      .filter(v => typeof v === 'number' && Number.isFinite(v) && v >= 0)
      .sort((a, b) => a - b);
    const latestVal = latest?.phaseDurationsMs?.[phase.key];
    return {
      phaseNumber: phase.phaseNumber,
      key: phase.key,
      name: phase.name,
      observedCount: vals.length,
      p50Ms: _percentile(vals, 50),
      p95Ms: _percentile(vals, 95),
      latestMs: typeof latestVal === 'number' && Number.isFinite(latestVal) ? Math.round(latestVal) : null
    };
  });
}

function _computeRoutedQueryAnalytics(routedQueries = [], totalRouted = 0) {
  const intentBreakdown = {};
  const epistemicTierBreakdown = {};
  let withMeasuredPhases = 0;

  let phaseCoverageSum = 0;
  for (const rq of routedQueries) {
    const intent = rq?.intent || 'UNKNOWN';
    const tier = rq?.epistemicTier || 'UNMEASURED';
    intentBreakdown[intent] = (intentBreakdown[intent] || 0) + 1;
    epistemicTierBreakdown[tier] = (epistemicTierBreakdown[tier] || 0) + 1;
    const phaseVals = Object.values(rq?.phaseDurationsMs || {});
    const measuredCount = phaseVals.filter(v => typeof v === 'number' && Number.isFinite(v)).length;
    if (measuredCount > 0) {
      withMeasuredPhases++;
      phaseCoverageSum += Math.min(1, measuredCount / CANONICAL_EXECUTION_PHASES.length);
    }
  }
  const sampleSize = routedQueries.length;
  return {
    totalRouted: totalRouted || sampleSize,
    sampledCount: sampleSize,
    intentBreakdown,
    epistemicTierBreakdown,
    measuredRunCount: withMeasuredPhases,
    phaseCoveragePct: sampleSize > 0 ? Number(((phaseCoverageSum / sampleSize) * 100).toFixed(1)) : null
  };
}

function _computeAgenticAndGuardrailRoi(telemetry = {}) {
  const guardrails = Array.isArray(telemetry.guardrailHistory) ? telemetry.guardrailHistory : [];
  const effectiveRuns = guardrails.filter(g => {
    if (!((g?.totalToolCalls || 0) > 0)) return false;
    const st = String(g?.status || '').toUpperCase();
    return st !== 'FAILED' && st !== 'ROLLED_BACK' && st !== 'UNAVAILABLE';
  }).length;
  const lifts = guardrails
    .map(g => g?.confidenceLift)
    .filter(v => typeof v === 'number' && Number.isFinite(v));
  const avgLift = lifts.length > 0
    ? Number((lifts.reduce((a, b) => a + b, 0) / lifts.length).toFixed(2))
    : null;
  return {
    totalAgentRuns: telemetry.totalAgentRuns || 0,
    agentTierBreakdown: telemetry.agentTierBreakdown || {},
    avgAgentDurationMs: telemetry.avgAgentDurationMs ?? null,
    providerFallbackCount: telemetry.providerFallbackCount || 0,
    providerRecoveryCounts: telemetry.providerRecoveryCounts || {},
    guardrailTotalRuns: telemetry.totalGuardrailRuns || guardrails.length,
    guardrailSampledRuns: guardrails.length,
    guardrailEffectiveToolRuns: effectiveRuns,
    guardrailEffectiveRatePct: guardrails.length > 0 ? Number(((effectiveRuns / guardrails.length) * 100).toFixed(1)) : null,
    avgGuardrailConfidenceLift: avgLift
  };
}

function _summarizeSi10Receipt(receiptPath) {
  const receipt = _readJsonSafe(receiptPath);
  if (!receipt || !receipt.overall) return null;
  const evaluatedAtMs = Date.parse(receipt.evaluatedAt || '');
  const ageDays = Number.isFinite(evaluatedAtMs)
    ? Number(((Date.now() - evaluatedAtMs) / (1000 * 60 * 60 * 24)).toFixed(1))
    : null;
  return {
    evaluatedAt: receipt.evaluatedAt || null,
    ageDays,
    familyCount: receipt.familyCount ?? null,
    totalCases: receipt.overall.totalCases ?? 0,
    passedCases: receipt.overall.passedCases ?? 0,
    passRate: receipt.overall.passRate ?? null,
    devPassRate: receipt.splits?.dev?.passRate ?? null,
    heldOutPassRate: receipt.splits?.held_out?.passRate ?? null,
    falseAcceptanceCount: receipt.overall.falseAcceptance?.count ?? null,
    unsupportedPositiveAcceptances: receipt.overall.materialClaimSupport?.unsupportedPositiveAcceptances ?? null,
    releaseGatePassed: receipt.overall.releaseGate?.passed === true,
    liveQualificationStatus: receipt.liveQualificationStatus || 'NOT_RUN_OFFLINE_CERTIFICATION_ONLY'
  };
}

function _summarizeDecisionTraces(traces = []) {
  const decisionPointCounts = {};
  let totalDecisions = 0;
  for (const session of traces) {
    for (const dec of (session?.decisions || [])) {
      totalDecisions++;
      const dp = dec?.decisionPoint || 'GENERAL_RESOLUTION';
      decisionPointCounts[dp] = (decisionPointCounts[dp] || 0) + 1;
    }
  }
  const topDecisionPoints = Object.entries(decisionPointCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([decisionPoint, count]) => ({ decisionPoint, count }));
  return {
    sessionCount: traces.length,
    totalDecisions,
    topDecisionPoints
  };
}

function _summarizeFaultLedgers(scrapeLedgerPath, testLedgerPath) {
  const scrape = _readJsonSafe(scrapeLedgerPath);
  const test = _readJsonSafe(testLedgerPath);
  const openScrapeFaults = Number.isFinite(scrape?.openCount)
    ? scrape.openCount
    : (Array.isArray(scrape?.entries) ? scrape.entries.filter(e => e?.status !== 'RESOLVED').length : 0);
  const openTestFailures = Number.isFinite(test?.totalFailed)
    ? test.totalFailed
    : (Array.isArray(test?.failures) ? test.failures.length : 0);
  return {
    openScrapeFaults,
    resolvedScrapeFaults: scrape?.resolvedCount || 0,
    openTestFailures,
    lastTestRunAt: test?.lastRun || null
  };
}

/**
 * Build a unified ReasoningAnalyticsSnapshot from telemetry, calibration, SI-10, learning, traces, and ledgers.
 */
function buildReasoningAnalyticsSnapshot(options = {}) {
  const telemetry = loadTelemetry({ telemetryFile: options.telemetryFile, persist: false });
  const history = Array.isArray(telemetry.history) ? telemetry.history : [];
  const routedQueries = Array.isArray(telemetry.routedQueries) ? telemetry.routedQueries : [];
  const calibration = computeCalibrationSummary(telemetry.calibrationHistory || []);
  const si10QualityGate = _summarizeSi10Receipt(options.si10ReceiptPath || DEFAULT_SI10_RECEIPT);
  const learningQueue = summarizeUnifiedLearningState({ queuePath: options.queuePath });
  const traces = options.decisionTraces || loadHistoricalDecisionTraces(options.historyDir);

  return {
    generatedAt: new Date().toISOString(),
    telemetryVersion: telemetry.version || '2.1.0',
    canonicalPhaseLatencies: _computeCanonicalPhaseLatencies(history),
    routedQueryAnalytics: _computeRoutedQueryAnalytics(routedQueries, telemetry.totalRoutedQueries),
    agenticAndGuardrailRoi: _computeAgenticAndGuardrailRoi(telemetry),
    calibration,
    si10QualityGate,
    learningFunnel: {
      ...learningQueue,
      ...telemetry.learningEffectiveness
    },
    decisionTraceSummary: _summarizeDecisionTraces(traces),
    faultLedgers: _summarizeFaultLedgers(
      options.scrapeLedgerPath || DEFAULT_SCRAPE_LEDGER,
      options.testLedgerPath || DEFAULT_TEST_LEDGER
    )
  };
}

module.exports = {
  buildReasoningAnalyticsSnapshot
};
