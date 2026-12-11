'use strict';
/**
 * scripts/lib/feedback/post_run_reflection.js — Automated Post-Execution Reflection & Learning Queue (INV-279)
 *
 * Inspects verified execution outcomes (aspect misses, QuickSpecs RAG discrepancies, verified
 * counterfactual repair wins, uncataloged HPE SKUs) while rejecting unverified Tier-0 claims (INV-24).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { safeWriteJsonAtomic, safeWriteTextAtomic, withFileLock } = require('../system/fs_compat.js');
const { cleanBaseSKU } = require('../catalog/sku.js');
const { isValidVendorSku } = require('../adapters/adapter_registry.js');
const { SKU_BLACKLIST } = require('./quarantined_deltas.js');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
const DEFAULT_IMPROVEMENT_QUEUE_PATH = path.join(PROJECT_ROOT, 'outputs', 'history', 'learning', 'instruction_improvement_queue.json');
const DEFAULT_ACTIVE_DIGEST_PATH = path.join(PROJECT_ROOT, '.agents', 'ACTIVE_LEARNINGS_DIGEST.md');

const UNTRUSTED_TERM_RE = /\b(customer\s*(?:boq|quote|tender|upload)|unverified\s*(?:rfp|claim)|partner\s*bom)\b/i;

function _resolveChassisName(context = {}, responseData = {}, analysis = {}) {
  return context.chassisName ||
    analysis?.contextClassification?.platform ||
    responseData?.chassis ||
    (context.chassisDir ? path.basename(context.chassisDir) : null) ||
    'UNSPECIFIED_PLATFORM';
}

function _resolveVendorId(context = {}, responseData = {}, analysis = {}) {
  const raw = analysis?.contextClassification?.detectedVendor || context.vendor || responseData.vendor || null;
  if (!raw) return null;
  const norm = String(raw).trim().toUpperCase();
  return (!norm || norm === 'GENERIC' || norm === 'UNKNOWN') ? null : norm;
}

function _isValidTargetSku(rawSku, vendorId = null) {
  if (!rawSku) return true;
  const clean = cleanBaseSKU(rawSku);
  return isValidVendorSku(clean, vendorId) && !SKU_BLACKLIST.has(clean.toUpperCase());
}

function _isTier0Contaminated(candidate, analysis, responseData, vendorId = null) {
  if (!candidate || typeof candidate !== 'object') return true;
  const text = `${candidate.summary || ''} ${candidate.ruleUpdate || ''} ${candidate.source || ''}`;
  if (UNTRUSTED_TERM_RE.test(text)) return true;
  if (!_isValidTargetSku(candidate.affectedSku, vendorId) || !_isValidTargetSku(candidate.targetSku, vendorId)) return true;

  const isDeterministicSource = [
    'DETERMINISTIC_ASPECT_EVALUATION',
    'SELF_CORRECTION_WIN',
    'CATALOG_COVERAGE_GAP',
    'TELEMETRY_COMPLETENESS_AUDIT',
    'CLIC_RECONCILIATION_AUDIT'
  ].includes(candidate.sourceType);
  const tier = analysis?.epistemicIntegrity?.tier || 'TIER_0_UNTRUSTED_CLAIM';
  if (tier === 'TIER_0_UNTRUSTED_CLAIM' && !isDeterministicSource) return true;
  if (candidate.sourceType === 'DETERMINISTIC_ASPECT_EVALUATION' && responseData?.aspectChecksCompleted === false) return true;
  return false;
}

function _pushMissingDepCandidates(missingDeps, chassis, candidates) {
  for (const dep of missingDeps) {
    const sku = cleanBaseSKU(dep?.affectedSku || dep?.triggerSku || '');
    const rawTarget = dep?.sku ? cleanBaseSKU(dep.sku) : (dep?.key && isValidVendorSku(cleanBaseSKU(dep.key), null) ? cleanBaseSKU(dep.key) : '');
    const targetSku = rawTarget || null;
    const summary = String(dep?.reason || dep?.detail || dep?.name || targetSku || 'Missing mandatory kit').trim();
    if (!summary) continue;
    candidates.push({
      category: 'MANDATORY_DEPENDENCY',
      sourceType: 'DETERMINISTIC_ASPECT_EVALUATION',
      chassis,
      affectedSku: sku || null,
      targetSku: targetSku || null,
      summary,
      ruleUpdate: targetSku ? `Require ${targetSku} when condition applies (${summary})` : summary,
      verifiedPortalOrHumanReceipt: false
    });
  }
}

function _pushDiscrepancyCandidates(discrepancies, chassis, candidates) {
  for (const disc of discrepancies) {
    const summary = String(disc?.detail || disc?.message || disc?.reason || '').trim();
    if (!summary) continue;
    candidates.push({
      category: 'RAG_DISCREPANCY',
      sourceType: 'RAG_DISCREPANCY',
      chassis,
      affectedSku: cleanBaseSKU(disc?.sku || '') || null,
      targetSku: null,
      summary,
      ruleUpdate: `Reconcile QuickSpecs rule delta: ${summary}`,
      verifiedPortalOrHumanReceipt: Boolean(disc?.officialSourceId)
    });
  }
}

function _pushSelfCorrectionCandidates(trail, chassis, candidates) {
  for (const step of trail) {
    if (step?.status !== 'RESOLVED' || step?.verifiedBuildable !== true) continue;
    const actionText = String(step.selfCorrectionAction || step.contestedResourceType || 'Topology pivot').trim();
    candidates.push({
      category: 'SELF_CORRECTION_WIN',
      sourceType: 'SELF_CORRECTION_WIN',
      chassis,
      affectedSku: cleanBaseSKU(step?.pivotFromSku || '') || null,
      targetSku: cleanBaseSKU(step?.pivotToSku || '') || null,
      summary: actionText,
      ruleUpdate: `Prefer verified pivot rule: ${actionText}`,
      verifiedPortalOrHumanReceipt: false
    });
  }
}

function _pushUncatalogedCandidates(uncatalogedSkus, chassis, candidates, vendorId = null) {
  for (const gap of uncatalogedSkus) {
    const sku = cleanBaseSKU(typeof gap === 'string' ? gap : (gap?.sku || ''));
    if (!sku || !isValidVendorSku(sku, vendorId)) continue;
    const vendorLabel = vendorId || 'Vendor';
    candidates.push({
      category: 'CATALOG_COVERAGE_GAP',
      sourceType: 'CATALOG_COVERAGE_GAP',
      chassis,
      affectedSku: sku,
      targetSku: null,
      summary: `Valid ${vendorLabel} SKU ${sku} absent from scraped snapshot for ${chassis}`,
      ruleUpdate: `Queue targeted catalog refresh for missing ${vendorLabel} option SKU ${sku} on ${chassis}`,
      verifiedPortalOrHumanReceipt: false
    });
  }
}

function _addObsGap(candidates, chassis, summary, ruleUpdate) {
  candidates.push({
    category: 'OBSERVABILITY_GAP',
    sourceType: 'TELEMETRY_COMPLETENESS_AUDIT',
    chassis,
    affectedSku: null,
    targetSku: null,
    summary,
    ruleUpdate,
    verifiedPortalOrHumanReceipt: false
  });
}

function _collectPhaseAndHookObsGaps(responseData, analysis, chassis, candidates) {
  const rawPhases = responseData?.evidenceLedger?.phases || analysis?.ledgerPhases;
  const phases = Array.isArray(rawPhases) ? rawPhases : (rawPhases && typeof rawPhases === 'object' ? Object.values(rawPhases) : []);
  if (phases.length > 0) {
    const missingTiming = phases.filter(
      p => ['PASSED', 'FAILED', 'ACTION_REQUIRED'].includes(p?.status) && !Number.isFinite(p?.durationMs)
    );
    if (missingTiming.length > 0) {
      const names = missingTiming.map(p => p?.name || `Phase ${p?.id || '?'}`).join(', ');
      _addObsGap(
        candidates,
        chassis,
        `Evidence ledger completed phase(s) missing durationMs telemetry: ${names}`,
        `Record finite durationMs timing metrics on completed evidence ledger phases (${names})`
      );
    }
  }
  if (responseData?.status === 'FAILED' && !responseData?.error && !(responseData?.errors || []).length) {
    _addObsGap(candidates, chassis, `Evaluation failed on ${chassis} without structured error message`, 'Record structured errors[] whenever evaluation status is FAILED');
  }
  if (analysis?.continuousLearningHook?.hookStatus === 'HOOK_ERROR') {
    const errMsg = analysis.continuousLearningHook.error || 'unknown hook error';
    _addObsGap(
      candidates,
      chassis,
      `Continuous learning hook errored during post-analysis: ${errMsg}`,
      `Add structured error telemetry and recovery guard for continuous learning hook failure (${errMsg})`
    );
  }
  if (responseData?.reflectionError) {
    _addObsGap(
      candidates,
      chassis,
      `Post-evaluation reflection reported error: ${responseData.reflectionError}`,
      `Add diagnostic error telemetry around evaluation reflection failure (${responseData.reflectionError})`
    );
  }
}

function _collectAspectAndCallerObsGaps(responseData, analysis, chassis, candidates) {
  if (responseData?.isDegraded === true && !String(responseData?.degradedReason || '').trim()) {
    _addObsGap(
      candidates,
      chassis,
      `Degraded execution flagged on ${chassis} without an explicit degradedReason`,
      'Always emit explicit degradedReason telemetry whenever isDegraded=true'
    );
  }
  if (Array.isArray(responseData?.aspectChecks)) {
    const unattrUnknown = responseData.aspectChecks.filter(
      c => c?.status === 'UNKNOWN' && !String(c?.reason || c?.detail || c?.message || c?.error || '').trim()
    );
    if (unattrUnknown.length > 0) {
      _addObsGap(
        candidates,
        chassis,
        `${unattrUnknown.length} UNKNOWN aspect check(s) on ${chassis} lack attribution reason/detail`,
        'Require non-empty reason/detail attribution whenever an aspect check resolves to UNKNOWN'
      );
    }
  }
  const explicitGaps = responseData?.telemetryGaps || analysis?.telemetryGaps || [];
  for (const gap of explicitGaps) {
    const msg = String(gap?.summary || gap?.message || '').trim();
    if (!msg) continue;
    _addObsGap(candidates, chassis, msg, String(gap?.recommendation || gap?.ruleUpdate || msg).trim());
  }
}

function _pushObservabilityGapCandidates({ responseData = {}, analysis = {} }, chassis, candidates) {
  _collectPhaseAndHookObsGaps(responseData, analysis, chassis, candidates);
  _collectAspectAndCallerObsGaps(responseData, analysis, chassis, candidates);
}

function _pushClicSurvivingCandidates(clic, chassis, candidates) {
  const hasVerifiedClicReceipt = Boolean(clic?.sourceUcid && clic?.scopeMatched === true);
  for (const finding of (clic?.survivingFindings || [])) {
    const sku = cleanBaseSKU(finding?.sku || '');
    const ruleId = finding?.ruleNumber || 'CLIC_RULE';
    const summary = String(finding?.summary || `CLIC ${ruleId} surviving finding on ${sku}`).trim();
    candidates.push({
      category: 'CLIC_SURVIVING_RULE',
      sourceType: 'CLIC_RECONCILIATION_AUDIT',
      chassis,
      affectedSku: sku || null,
      targetSku: null,
      summary: `CLIC ${ruleId} (${sku || 'BOM'}): ${summary}`,
      ruleUpdate: `Enforce Tier-3 CLIC rule ${ruleId} (${finding?.governanceBucket || 'MANDATORY_BLOCK'}) for ${sku || chassis}: ${summary}`,
      verifiedPortalOrHumanReceipt: hasVerifiedClicReceipt
    });
  }
}

function _pushPlacementDriftCandidates(placementFindings, chassis, candidates) {
  for (const pf of placementFindings) {
    const firstSku = Array.isArray(pf?.skus) ? pf.skus[0] : '';
    const sku = cleanBaseSKU(pf?.sku || firstSku || '');
    const detail = String(pf?.detail || pf?.type || 'Placement ownership drift').trim();
    candidates.push({
      category: 'PLACEMENT_OWNERSHIP_DRIFT',
      sourceType: 'CLIC_RECONCILIATION_AUDIT',
      chassis,
      affectedSku: sku || null,
      targetSku: null,
      summary: `${pf?.type || 'PLACEMENT_DRIFT'}: ${detail}`,
      ruleUpdate: `Guard ${pf?.type || 'PLACEMENT_DRIFT'} during reconciliation (${detail})`,
      verifiedPortalOrHumanReceipt: false
    });
  }
}

function _pushClicAndReconciliationCandidates(responseData, chassis, candidates) {
  _pushClicSurvivingCandidates(responseData.clicAdviceCrossCheck, chassis, candidates);
  const placementFindings = responseData.placementOwnershipAudit?.findings || responseData.placementAudit?.findings || [];
  _pushPlacementDriftCandidates(placementFindings, chassis, candidates);
}

function _extractCandidatesFromRun({ responseData = {}, analysis = {}, context = {} }) {
  const candidates = [];
  const chassis = _resolveChassisName(context, responseData, analysis);
  const vendorId = _resolveVendorId(context, responseData, analysis);
  const missingDeps = responseData.missingDependencies || responseData.evaluation?.missingDependencies || [];
  _pushMissingDepCandidates(missingDeps, chassis, candidates);
  _pushDiscrepancyCandidates(responseData.opinionDiscrepancies || [], chassis, candidates);
  _pushSelfCorrectionCandidates(analysis?.selfCorrectionTrail || responseData.selfCorrectionTrail || [], chassis, candidates);
  _pushUncatalogedCandidates(responseData.uncatalogedSkus || [], chassis, candidates, vendorId);
  _pushClicAndReconciliationCandidates(responseData, chassis, candidates);
  _pushObservabilityGapCandidates({ responseData, analysis }, chassis, candidates);
  return candidates;
}

function _buildRuleKey(candidate) {
  const canonical = [
    candidate.chassis,
    candidate.category,
    candidate.affectedSku || '',
    candidate.targetSku || '',
    candidate.ruleUpdate.toLowerCase().replace(/\s+/g, ' ').trim()
  ].join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

function _loadQueueUnlocked(queuePath) {
  if (fs.existsSync(queuePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(queuePath, 'utf8'));
      if (parsed && Array.isArray(parsed.entries)) return parsed;
    } catch { /* fall through to empty queue */ }
  }
  return { version: '1.0.0', lastUpdated: new Date().toISOString(), entries: [] };
}

function _upsertQueueEntries(queue, acceptedCandidates, traceId) {
  const now = new Date().toISOString();
  let enqueuedCount = 0;
  let updatedCount = 0;

  for (const cand of acceptedCandidates) {
    const ruleKey = _buildRuleKey(cand);
    const existing = queue.entries.find(e => e.ruleKey === ruleKey && e.status !== 'RETRACTED');
    if (existing) {
      if (!Array.isArray(existing.distinctTraces)) existing.distinctTraces = [];
      if (!existing.distinctTraces.includes(traceId)) {
        existing.distinctTraces.push(traceId);
        existing.authoritativeObservationCount = existing.distinctTraces.length;
        updatedCount++;
      }
      if (cand.verifiedPortalOrHumanReceipt) existing.verifiedPortalOrHumanReceipt = true;
      existing.readyForPromotion = Boolean(existing.verifiedPortalOrHumanReceipt || existing.authoritativeObservationCount >= 3);
      existing.lastObservedAt = now;
    } else {
      const obsCount = 1;
      queue.entries.push({
        proposalId: `LEARN-${ruleKey.slice(0, 10).toUpperCase()}`,
        ruleKey,
        status: 'PENDING',
        category: cand.category,
        sourceType: cand.sourceType,
        chassis: cand.chassis,
        affectedSku: cand.affectedSku,
        targetSku: cand.targetSku,
        summary: cand.summary,
        ruleUpdate: cand.ruleUpdate,
        distinctTraces: [traceId],
        authoritativeObservationCount: obsCount,
        verifiedPortalOrHumanReceipt: Boolean(cand.verifiedPortalOrHumanReceipt),
        readyForPromotion: Boolean(cand.verifiedPortalOrHumanReceipt || obsCount >= 3),
        firstObservedAt: now,
        lastObservedAt: now
      });
      enqueuedCount++;
    }
  }
  queue.lastUpdated = now;
  return { enqueuedCount, updatedCount };
}

function summarizeUnifiedLearningState(options = {}) {
  const queuePath = path.resolve(options.queuePath || DEFAULT_IMPROVEMENT_QUEUE_PATH);
  const queue = _loadQueueUnlocked(queuePath);
  const entries = Array.isArray(queue.entries) ? queue.entries : [];
  let quarantinedCount = 0;
  let quarantinedActiveCount = 0;
  try {
    const { getQuarantinedDeltas } = require('./quarantined_deltas.js');
    const qList = getQuarantinedDeltas();
    quarantinedCount = qList.filter(d => (d.governanceStatus || d.status) === 'QUARANTINED').length;
    quarantinedActiveCount = qList.filter(d => ['ACTIVE', 'PROMOTED'].includes(d.governanceStatus || d.status)).length;
  } catch { /* non-blocking if quarantine file absent */ }
  const pending = entries.filter(e => e.status === 'PENDING');
  return {
    queueTotal: entries.length,
    pendingProposals: pending.length,
    readyForPromotion: pending.filter(e => e.readyForPromotion).length,
    pendingObsGaps: pending.filter(e => e.category === 'OBSERVABILITY_GAP').length,
    promotedInstructions: entries.filter(e => e.status === 'PROMOTED').length,
    quarantinedDeltasPending: quarantinedCount,
    quarantinedDeltasPromoted: quarantinedActiveCount,
    lastUpdated: queue.lastUpdated || null
  };
}

const CERTIFIED_FORENSIC_HIGHLIGHTS = [
  '- **Certified Forensic Rule (`INV-293`, `2026-12-07`)**: Multi-section LOM `set` multipliers propagate per-section (`fromTabularSetBanner`), blank `CLIC Status` + `UCID:` exports stay `PORTAL VALIDATION PENDING`, split-UCID `--vendor` + `--clic-advice` reconciliation (`reconciliation_auditors.js`) catches `SPARE_MOUNTED_AS_CTO_0D1`, surviving `91001655` standalone DDR5 holds, `UOM_KIT_PACK_ANOMALY`, misplaced Ad-Hoc `H52PMAS`/`PLAS`/`PQAS`, and Switchless `B10120` (`0` external JBOFs) vs `S3V78A`/`S4Q37A` exclusions.',
  '- **Certified Forensic Rule (`INV-294`, `2026-12-08`)**: Epistemic telemetry separates `highConfidenceRunRate` (BOQ Clean Rate) from `adjudicatedAccuracyRate` (`null`/`Unadjudicated` until Tier-3 observations), `computeGroundedAgreementScore()` removes hardcoded `0.95`/`0.50` defaults, `verifyVendorBOM`/`verifySplitVendorBOMs` close the Tier-3 reflection + calibration loop (`confidence_calibrator.js`), `domain_math_proofs.js` extends proofs across Storage MCIO/Synergy/Alletra/Composite, SI-10 certifies `68/68` (`34/34` dev + `34/34` held-out), and `reasoning_analytics_engine.js` serves `GET /api/reasoning-analytics` in `ReasoningAnalyticsPanel.jsx`.',
  '- **Certified Forensic Rule (`INV-295`, `2026-12-10`)**: Runtime code now mechanically enforces charter rules previously only in prose (`_verifyAgentSynthesisOutput` SKU/Tier-3 CLIC audit, `assertNotebookHealth` gating in `_runQuickSpecsTool`, `BLOCKED_UNBUILDABLE` VE blocking, single-node mixed-wattage PSU rejection, `ERR_EMPTY_CUSTOMER_TENDER` fail-closed guard, `B5` arithmetic + `B25` composite containment gates, and strict cluster quantity conservation). `validate_skills_integrity.js` (`40/40` skills + `[charter-and-doc-parity]`) and `ci.yml` enforce doc-vs-code parity in CI, verified alongside `test_instruction_enforcement_and_doc_parity.js` (`12/12`), `40/40` `test:domain:boq`, and `70/70` SI-10.',
  '- **Latest Certified Forensic Rule (`2026-12-11`)**: Compound presales execution saves per-step checkpoints, attachment/catalog hashes, and `artifactKey` reconciliation workbooks (`presalesCheckpoint.cjs`) for automatic backend restart recovery and clarification continuation while halting unverified interrupted mutations (`INTERRUPTED_STEP_NEEDS_REVIEW`). Fixed compound competitor-quote OCR ownership (`CROSS_VENDOR_TRANSFORMATION` in `route_query.js`) and explicit-hardware RFP clarification boundaries (`_mergeRfpClarificationRequirements`), closed all `unclassified` test-matrix coverage gaps (`run_test_matrix.js` + `test:domain:router` in `ci.yml`), and bannered `docs/GAP_ANALYSIS_REVIEW.md` as a frozen snapshot.'
];

function refreshActiveLearningsDigest(queue, digestPath = DEFAULT_ACTIVE_DIGEST_PATH) {
  const entries = Array.isArray(queue?.entries) ? queue.entries : [];
  const pending = entries.filter(e => e.status === 'PENDING');
  const ready = pending.filter(e => e.readyForPromotion);
  const obsGaps = pending.filter(e => e.category === 'OBSERVABILITY_GAP');
  const promoted = entries.filter(e => e.status === 'PROMOTED');
  const unified = summarizeUnifiedLearningState({ queuePath: DEFAULT_IMPROVEMENT_QUEUE_PATH });

  const lines = [
    '# Active Learnings Digest',
    '',
    '> Auto-updated summary of certified repository rules, active product deltas, and pending reflection queue items (`INV-279`). Run `npm run learn:promote -- --dry-run` to inspect promotable learnings.',
    '',
    '- **Portfolio Baseline**: `17` active live-scraped HPE product lines (`CLOUD_VERIFIED`) + `2` quarantined legacy stubs (`Alletra_Storage_System`, `GX5000_General_RACK`).',
    ...CERTIFIED_FORENSIC_HIGHLIGHTS,
    '- **Two-Lane Reflection**: Non-test CLI and Dashboard evaluations emit `PostRunReflectionReceipt` proposals to `outputs/history/learning/instruction_improvement_queue.json` without trusting unverified customer claims (`INV-24`).',
    '- **Promotion Rule**: Only items with `>= 3` independent authoritative observations (`INV-225`) or verified portal/human receipts promote into `Catalog_Rules.json` and `master_knowledge_registry.json`, gated by `validate_skills_integrity.js` and `evaluate_solution_intelligence_quality.js`.',
    '',
    '## Reflection Queue Status',
    `- **Pending Proposals**: ${pending.length} (${ready.length} ready for promotion)`,
    `- **Pending Observability / Telemetry Gaps**: ${obsGaps.length}`,
    `- **Promoted Instructions / Rules**: ${promoted.length}`,
    `- **Product Quarantine Deltas (Pending / Active)**: ${unified.quarantinedDeltasPending} / ${unified.quarantinedDeltasPromoted}`,
    `- **Last Updated**: ${queue?.lastUpdated || new Date().toISOString()}`
  ];

  if (pending.length > 0) {
    lines.push('', '## Pending Reflection Proposals (Top 10)');
    for (const item of pending.slice(0, 10)) {
      lines.push(`- \`${item.proposalId}\` [${item.chassis}] (${item.authoritativeObservationCount} obs${item.readyForPromotion ? ', READY' : ''}): ${item.summary}`);
    }
  }

  safeWriteTextAtomic(digestPath, `${lines.join('\n')}\n`);
  return digestPath;
}

function _shouldSkipReflectionPersistence(context = {}, options = {}, queuePath) {
  const isDefaultQueue = path.resolve(queuePath) === path.resolve(DEFAULT_IMPROVEMENT_QUEUE_PATH);
  const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT);
  if (context.persistLedger === false || context.isolatedMode === true || Boolean(process.env.SKILL_ISOLATION_ROOT)) {
    return !(options.forceReflection === true && !isDefaultQueue);
  }
  if (isTestEnv) {
    return !(options.forceReflection === true && !isDefaultQueue);
  }
  return false;
}

function runPostExecutionReflection({
  context = {},
  responseData = {},
  analysis = {},
  traceId = null,
  options = {}
} = {}) {
  const queuePath = path.resolve(options.queuePath || DEFAULT_IMPROVEMENT_QUEUE_PATH);
  const digestPath = path.resolve(options.digestPath || DEFAULT_ACTIVE_DIGEST_PATH);
  const effectiveTraceId = traceId || analysis?.traceId || responseData?.traceId || `TRC-${Date.now()}`;

  const vendorId = _resolveVendorId(context, responseData, analysis);
  const rawCandidates = _extractCandidatesFromRun({ responseData, analysis, context });
  const accepted = [];
  let rejectedTier0Count = 0;

  for (const cand of rawCandidates) {
    if (_isTier0Contaminated(cand, analysis, responseData, vendorId)) {
      rejectedTier0Count++;
    } else {
      accepted.push(cand);
    }
  }

  if (_shouldSkipReflectionPersistence(context, options, queuePath)) {
    return {
      status: 'SKIPPED_ISOLATED_OR_TEST',
      traceId: effectiveTraceId,
      inspectedCount: rawCandidates.length,
      acceptedCount: accepted.length,
      rejectedTier0Count,
      enqueuedCount: 0,
      updatedCount: 0,
      queuePath: null
    };
  }

  fs.mkdirSync(path.dirname(queuePath), { recursive: true });
  const outcome = withFileLock(queuePath, () => {
    const queue = _loadQueueUnlocked(queuePath);
    const { enqueuedCount, updatedCount } = _upsertQueueEntries(queue, accepted, effectiveTraceId);
    safeWriteJsonAtomic(queuePath, queue);
    if (options.refreshDigest !== false) {
      refreshActiveLearningsDigest(queue, digestPath);
    }
    return { enqueuedCount, updatedCount, queueSize: queue.entries.length };
  });

  return {
    status: (outcome.enqueuedCount + outcome.updatedCount) > 0 ? 'REFLECTION_QUEUED' : 'AUDITED_NO_NEW_DELTAS',
    traceId: effectiveTraceId,
    inspectedCount: rawCandidates.length,
    acceptedCount: accepted.length,
    rejectedTier0Count,
    ...outcome,
    queuePath,
    digestPath: options.refreshDigest !== false ? digestPath : null
  };
}

module.exports = {
  runPostExecutionReflection,
  refreshActiveLearningsDigest,
  summarizeUnifiedLearningState,
  DEFAULT_IMPROVEMENT_QUEUE_PATH,
  DEFAULT_ACTIVE_DIGEST_PATH
};
