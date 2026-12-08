'use strict';
/**
 * dashboard/routes/notebook.cjs — NotebookLM RAG & Ambiguity Resolution Routes
 *
 * Handles:
 *   POST /api/notebook-sanitization-preview
 *   GET  /api/notebook-scenarios
 *   POST /api/notebook-query
 *   POST /api/notebook-query-async
 *   GET  /api/notebook-query-status/:jobId
 *   GET  /api/test-notebooklm
 *   GET  /api/notebooklm-consultations
 *   POST /api/ask-notebook
 *   POST /api/resolve-ambiguity
 *   POST /api/verify-vendor-bom
 *   POST /api/simulate-error
 *   GET  /api/config/notebooks
 *   POST /api/config/notebooks
 *   GET  /api/feedback-list
 *   POST /api/feedback-submit
 *   POST /api/feedback-mark-completed
 *   POST /api/portal-feedback
 *
 * Extracted from server.cjs (GAP-L3f).
 */

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

const { broadcastSSE } = require('../services/taskManager.cjs');
const { assertSafePath } = require('../services/pathGuard.cjs');
const { asyncHandler, sendErrorResponse } = require('../services/errorHandler.cjs');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const OUTPUTS_DIR = path.join(PROJECT_ROOT, 'outputs');
const CONFIG_DIR = path.join(PROJECT_ROOT, 'scripts', 'config');

// Top-level lib imports
const { safeWriteJsonAtomic } = require('../../scripts/lib/system/fs_compat.js');
const telemetryLib = require('../../scripts/lib/system/telemetry.js');
const feedbackQueue = require('../../scripts/lib/feedback/feedback_queue.js');
const { queryLocalKnowledgeBase } = require('../../scripts/lib/rag/local_rag_search.js');
const {
  getSanitizationBreakdown,
  executeNotebookQuery,
  sanitizeNotebookQuery,
  startAsyncNotebookQueryJob,
  getAsyncNotebookQueryJobStatus,
  cancelNotebookQueryJob,
  resumePendingJobs
} = require('../../scripts/lib/notebook/notebook_query_utils.js');
const logger = require('../../scripts/lib/system/pipeline_logger.js');
const { verifyVendorBOM } = require('../../scripts/lib/boq/vendor_bom_verifier.js');
const { processPortalFeedback } = require('../../scripts/lib/feedback/feedback_loop.js');
const { resolveChassisDirectory } = require('../../scripts/lib/catalog/sku_versioning.js');
const policyResolver = require('../services/policyResolver.cjs');

if (process.env.NODE_ENV !== 'test') {
  const recovery = resumePendingJobs(executeNotebookQuery);
  if (recovery.length > 0) {
    logger.info('NOTEBOOK_ROUTE', `Recovered ${recovery.length} durable NotebookLM job(s) after server startup.`);
  }
}

/** Resolve the notebookId for a chassis from notebooks.json. Returns null if not found. */
function resolveNotebookId(chassis) {
  const notebooksPath = path.join(CONFIG_DIR, 'notebooks.json');
  if (!fs.existsSync(notebooksPath)) return null;
  try {
    const config = JSON.parse(fs.readFileSync(notebooksPath, 'utf-8'));
    const entry = chassis && config.notebooks?.[chassis];
    if (typeof entry !== 'object' || entry?.queryEnabled === false) return null;
    if (!Array.isArray(entry.trustedSourceIds) || entry.trustedSourceIds.length === 0) return null;
    const id = entry.notebookId;
    if (id?.trim()) return id.trim();
  } catch (e) { logger.warn('NOTEBOOK_ROUTE', 'Failed to read notebooks.json', e); }
  return null;
}

// ── Sanitization Preview ──────────────────────────────────────────────────────
router.post('/notebook-sanitization-preview', (req, res) => {
  const { query, chassis } = req.body;
  res.json(getSanitizationBreakdown(query, { chassis }));
});

// ── Canned Scenarios ──────────────────────────────────────────────────────────
router.get('/notebook-scenarios', (req, res) => {
  res.json({
    scenarios: [
      { id: 'THERMAL_TDP', title: 'High TDP Thermal Fan Check', icon: 'Thermometer', chassis: 'HPE ProLiant DL380 Gen12 SFF', query: 'Does an Intel Xeon Platinum 8480+ (350W TDP) processor require High Performance Fan Kits and Heatsinks on DL380 Gen12?', description: 'Verifies thermal TDP fan thresholds and cooling requirements against QuickSpecs.' },
      { id: 'TELCO_DC', title: 'Telco -48VDC Cable Lug Kit', icon: 'Zap', chassis: 'HPE ProLiant DL360 Gen12 SFF', query: 'When selecting 800W -48VDC Flex Slot Power Supplies on DL360 Gen12, is the DC power cable lug kit mandatory?', description: 'Checks electrical cable lug dependencies for DC telco environments.' },
      { id: 'STORAGE_CACHE', title: 'Smart Storage Battery Protection', icon: 'Database', chassis: 'HPE ProLiant DL380 Gen12 SFF', query: 'Does the HPE Smart Array P408i-a SR Gen10 Controller require an HPE Smart Storage Hybrid Capacitor or Battery Backup Kit?', description: 'Verifies cache memory battery protection requirements for Smart Array storage controllers.' },
      { id: 'MEMORY_SYMMETRY', title: 'Memory Channel Balance & Symmetry', icon: 'Cpu', chassis: 'HPE ProLiant DL380 Gen12 SFF', query: 'What are the DIMM interleaving and channel symmetry rules when installing 12x 64GB DDR5 DIMMs across 2 sockets?', description: 'Validates multi-socket DDR5 channel population rules.' },
      { id: 'PROCESSOR_SPECS', title: '64+ Core Processor Requirements', icon: 'Sparkles', chassis: 'HPE ProLiant DL380 Gen12 SFF', query: 'What are the power supply, memory speed, and thermal fan rules for 64-core processors in DL380 Gen12?', description: 'Audits ultra-high core density CPU rules.' },
      { id: 'PCIE_EXPANSION', title: 'PCIe Slot & Riser Allocation', icon: 'Layers', chassis: 'HPE ProLiant DL380 Gen12 SFF', query: 'Can Primary Riser 1 and Secondary Riser 2 be populated simultaneously with GPU cards without a second CPU?', description: 'Verifies PCIe socket/riser lane dependencies.' },
      { id: 'AMBIGUITY_HITL', title: 'Ambiguity & Human Fix Reasoning', icon: 'AlertTriangle', chassis: 'HPE ProLiant DL380 Gen12 SFF', query: 'const fs = require("fs"); function check() { return process.env; } Is P49025-B21 compatible with P76453-B21 on DL380 Gen12?', description: 'Tests pre-processor code stripping and natural language reconstruction of raw script input.' }
    ]
  });
});

function isServerOffline() {
  return policyResolver.isServerOffline({ includeRagOnly: true });
}

function resolveNotebookPolicy(reqBody = {}, inheritedPolicy = null, lockInheritedOffline = false) {
  return policyResolver.resolveEffectivePolicy({
    clientOffline: reqBody.offline,
    clientOfflineMode: reqBody.offlineMode,
    enableCloudValidation: reqBody.enableCloudValidation,
    inheritedPolicy,
    defaultOffline: false,
    includeRagOnly: true,
    lockInheritedOffline
  });
}

function findRunOrLatestSnapshot(runId) {
  if (!runId) return null;
  const { getRunById, getRunSnapshot } = require('../services/runState.cjs');
  if (typeof getRunById === 'function') {
    const run = getRunById(runId);
    if (run) return run;
  }
  const latest = getRunSnapshot().latestResult;
  return latest?.runId === runId ? latest : null;
}

function isRunOfflineLocked(runRecord, evalEvent) {
  return Boolean(
    runRecord?.effectivePolicy?.offline === true ||
    runRecord?.inputDescriptor?.offline === true ||
    evalEvent?.effectivePolicy?.offline === true ||
    evalEvent?.inputDescriptor?.offline === true ||
    evalEvent?.data?.effectivePolicy?.offline === true ||
    evalEvent?.data?.evalResults?.offlineMode === true ||
    evalEvent?.data?.offlineMode === true
  );
}

function buildLocalFallbackResult(query, targetChassis, effectivePolicy, notebookId) {
  const localRes = queryLocalKnowledgeBase(query, targetChassis || '');
  const cloudUnavailableReason = effectivePolicy.serverEnforced
    ? 'SERVER_OFFLINE_POLICY'
    : (effectivePolicy.offline ? 'CLIENT_LOCAL_ONLY' : 'NO_DEDICATED_NOTEBOOK');
  const prefix = effectivePolicy.offline
    ? (effectivePolicy.serverEnforced
      ? 'Local Evaluation Engine: Local-only policy enforced by server. Cloud NotebookLM grounding disabled.'
      : 'Local Evaluation Engine: Local-only mode selected. Cloud NotebookLM grounding disabled.')
    : `Local Evaluation Engine: No dedicated notebook configured for "${targetChassis || 'unknown'}".`;
  const answer = localRes.answer ? `${prefix}\n\n${localRes.answer}` : prefix;
  return {
    ...localRes,
    query: localRes.query || sanitizeNotebookQuery(query, { chassis: targetChassis }),
    answer,
    citations: Array.isArray(localRes.citations) ? localRes.citations : [],
    source: notebookId && !effectivePolicy.offline ? 'LOCAL_FALLBACK' : 'LOCAL_RAG_FALLBACK',
    groundingVerification: 'UNVERIFIED',
    isCloudGrounded: false,
    learningEligible: false,
    effectivePolicy,
    cloudUnavailableReason
  };
}

// ── Synchronous Notebook Query ────────────────────────────────────────────────
router.post('/notebook-query', asyncHandler(async (req, res) => {
  const { query, chassis, chassisId, runId } = req.body || {};
  if (!query) return sendErrorResponse(res, 400, 'Query string is required', { source: 'NOTEBOOK_ROUTER' });

  const targetChassis = chassis || chassisId || '';
  const parentRun = runId ? findRunOrLatestSnapshot(runId) : null;
  const effectivePolicy = resolveNotebookPolicy(req.body, parentRun?.effectivePolicy || null, Boolean(runId));
  const sanitizationDetails = getSanitizationBreakdown(query, { chassis: targetChassis });
  const notebookId = resolveNotebookId(targetChassis);

  if (effectivePolicy.offline || !notebookId) {
    const localFallback = buildLocalFallbackResult(query, targetChassis, effectivePolicy, notebookId);
    return res.json({
      ...localFallback,
      sanitizationDetails,
      scenario: sanitizationDetails.scenario,
      source: 'LOCAL_FALLBACK'
    });
  }

  try {
    const startTime = Date.now();
    const result = await executeNotebookQuery(notebookId, query, {
      context: { chassis: targetChassis },
      offline: false,
      offlineMode: false,
      effectivePolicy
    });
    const durationMs = Date.now() - startTime;
    const { computeGroundedAgreementScore } = require('../../scripts/lib/notebook/agreement_scorer.js');
    telemetryLib.recordNotebookConsultationTelemetry({
      query: result.query, sanitizedQuery: sanitizationDetails.sanitizedQuery, answer: result.answer,
      citations: result.citations, durationMs, scenario: sanitizationDetails.scenario, chassis: targetChassis,
      agreementScore: computeGroundedAgreementScore({
        ragAnswer: result.answer,
        citations: result.citations,
        isCloudGrounded: Boolean(result.isCloudGrounded)
      }),
      nextActionExecuted: result.isCloudGrounded ? 'DEPENDENCY_VALIDATED_AND_DOUBLE_PROOFED' : 'LOCAL_FALLBACK_ADVISORY'
    });
    res.json({ ...result, effectivePolicy, durationMs, sanitizationDetails, scenario: sanitizationDetails.scenario, timestamps: { requestSentAt: new Date(startTime).toISOString(), responseReceivedAt: new Date().toISOString() } });
  } catch (err) {
    res.json({
      query: sanitizeNotebookQuery(query, { chassis: targetChassis }),
      sanitizationDetails,
      scenario: sanitizationDetails.scenario,
      answer: `NotebookLM Query Fallback: ${err.message || 'Timeout exceeded'}`,
      citations: [],
      source: 'FALLBACK',
      isCloudGrounded: false,
      groundingVerification: 'UNVERIFIED',
      learningEligible: false,
      effectivePolicy,
      cloudUnavailableReason: 'NOTEBOOK_QUERY_ERROR'
    });
  }
}));

// ── Async Notebook Query ──────────────────────────────────────────────────────
function validateEvaluationQueryContext(runId, query, chassis) {
  if (!runId) return null;
  const runRecord = findRunOrLatestSnapshot(runId);
  const evalEvent = runRecord?.result || runRecord;
  if (isServerOffline() || isRunOfflineLocked(runRecord, evalEvent)) {
    throw new Error('Local-only run: deferred cloud notebook query is prohibited.');
  }
  const expectedPayload = evalEvent?.data?.notebookPayload;
  const expectedQuery = typeof expectedPayload === 'string' ? expectedPayload : expectedPayload?.query;
  if (!evalEvent || evalEvent.runId !== runId || expectedQuery !== query) {
    throw new Error('Notebook query does not match the current evaluation payload');
  }
  const target = evalEvent.data?.chassisDir;
  const resolvedTarget = target ? path.resolve(resolveChassisDirectory(target)) : '';
  const resolvedChassis = chassis ? path.resolve(resolveChassisDirectory(chassis)) : '';
  if (!target || !chassis || (resolvedTarget !== resolvedChassis && path.basename(resolvedTarget).toLowerCase() !== path.basename(resolvedChassis).toLowerCase())) {
    throw new Error('Notebook query product does not match the evaluated product');
  }
  return runRecord;
}

router.post('/notebook-query-async', (req, res) => {
  const { query: rawQueryInput, chassis, learningEligible, chassisDir, runId } = req.body || {};
  const query = typeof rawQueryInput === 'string' ? rawQueryInput : (rawQueryInput?.query || String(rawQueryInput || ''));
  if (!query || !query.trim()) return sendErrorResponse(res, 400, 'Query string is required', { source: 'NOTEBOOK_ROUTER' });
  let runRecord = null;
  try {
    runRecord = validateEvaluationQueryContext(runId, query, chassis);
  } catch (err) {
    return sendErrorResponse(res, 409, err, { source: 'NOTEBOOK_ROUTER', runId });
  }

  let safeChassisDir = null;
  if (learningEligible) {
    if (!chassisDir || !chassis) return sendErrorResponse(res, 400, 'learningEligible queries require exact chassis and chassisDir values', { source: 'NOTEBOOK_ROUTER' });
    try {
      safeChassisDir = assertSafePath(chassisDir);
      const expectedDir = resolveChassisDirectory(chassis);
      if (!expectedDir || !fs.existsSync(expectedDir) || path.resolve(expectedDir) !== path.resolve(safeChassisDir)) {
        return sendErrorResponse(res, 409, 'Learning target does not match the queried product generation; cross-product persistence blocked', { source: 'NOTEBOOK_ROUTER' });
      }
    } catch (err) {
      return sendErrorResponse(res, 403, err, { source: 'NOTEBOOK_ROUTER' });
    }
  }

  const effectivePolicy = resolveNotebookPolicy(
    req.body,
    runRecord?.effectivePolicy || runRecord?.result?.effectivePolicy || null,
    Boolean(runId)
  );
  if (runId && effectivePolicy.offline) {
    return sendErrorResponse(res, 409, 'This evaluation was configured for local-only execution', {
      source: 'NOTEBOOK_ROUTER',
      runId,
      effectivePolicy
    });
  }

  const notebookId = resolveNotebookId(chassis);
  if (effectivePolicy.offline || !notebookId) {
    const localFallback = buildLocalFallbackResult(query, chassis, effectivePolicy, notebookId);
    return res.status(202).json({
      ...localFallback,
      jobId: `job_${Date.now()}_local`,
      status: 'LOCAL_FALLBACK',
      effectivePolicy,
      result: {
        ...localFallback,
        source: 'LOCAL_FALLBACK'
      }
    });
  }

  const jobInfo = startAsyncNotebookQueryJob(notebookId, query, {
    context: { chassis, learningEligible: Boolean(learningEligible), chassisDir: safeChassisDir, runId: runId || null },
    offline: false,
    offlineMode: false,
    effectivePolicy
  });
  if (runId) {
    const { registerRagJob } = require('../services/runState.cjs');
    registerRagJob(runId, jobInfo.jobId);
  }
  broadcastSSE({ type: 'LOG', text: `🤖 [ASYNC_RAG_LAUNCHED] Job ${jobInfo.jobId} started for ${chassis || 'unspecified chassis'}`, stream: 'stdout', runId });
  res.status(202).json({ ...jobInfo, effectivePolicy });
});

// ── Async Notebook Query Status ───────────────────────────────────────────────
router.get('/notebook-query-status/:jobId', (req, res) => {
  const status = getAsyncNotebookQueryJobStatus(req.params.jobId);
  if (!status) return sendErrorResponse(res, 404, `Query job '${req.params.jobId}' not found.`, { source: 'NOTEBOOK_ROUTER' });
  res.json(status);
});

router.post('/notebook-query-cancel/:jobId', (req, res) => {
  const cancelled = cancelNotebookQueryJob(req.params.jobId, req.body?.reason || 'CANCELLED_BY_CLIENT');
  if (!cancelled) {
    return sendErrorResponse(res, 409, `Query job '${req.params.jobId}' is not actively processing.`, { source: 'NOTEBOOK_ROUTER' });
  }
  res.json({ jobId: req.params.jobId, status: 'CANCELLED' });
});

// ── NotebookLM Health Test ────────────────────────────────────────────────────
let _nlmHealthCache = { ts: 0, data: null, pending: null };
const NLM_HEALTH_TTL_MS = 30000;

function _parseNlmHealthStdout(err, stdout) {
  if (err && err.killed) return { status: 'DEGRADED', error: 'NotebookLM health check timed out.' };
  try {
    const lines = String(stdout || '').split('\n');
    const jsonStartChar = String.fromCharCode(123);
    const start = lines.findIndex(l => l.trim().startsWith(jsonStartChar));
    if (start !== -1) return JSON.parse(lines.slice(start).join('\n'));
  } catch (_) {}
  return { status: err ? 'DEGRADED' : 'HEALTHY', raw: stdout };
}

function _runNlmHealthProbe() {
  if (_nlmHealthCache.pending) return _nlmHealthCache.pending;
  const testScript = path.join(PROJECT_ROOT, 'tests', 'unit', 'test_notebooklm_mcp.js');
  if (!fs.existsSync(testScript)) {
    return Promise.resolve({ status: 'DEGRADED', error: 'test_notebooklm_mcp.js not found', _notFound: true });
  }
  const promise = new Promise((resolve) => {
    execFile(process.execPath, [testScript], { cwd: PROJECT_ROOT, timeout: 15000, windowsHide: true }, (err, stdout) => {
      resolve(_parseNlmHealthStdout(err, stdout));
    });
  }).then((result) => {
    _nlmHealthCache = { ts: Date.now(), data: result, pending: null };
    return result;
  }).catch((err) => {
    _nlmHealthCache.pending = null;
    return { status: 'DEGRADED', error: err.message };
  });
  _nlmHealthCache.pending = promise;
  return promise;
}

router.get('/test-notebooklm', async (req, res) => {
  if (isServerOffline()) return res.json({ status: 'STANDBY', mode: 'LOCAL_RAG', offline: true });
  const forceRefresh = req.query.force === '1' || req.query.force === 'true';
  if (!forceRefresh && _nlmHealthCache.data && (Date.now() - _nlmHealthCache.ts) < NLM_HEALTH_TTL_MS) {
    return res.json(_nlmHealthCache.data);
  }
  const result = await _runNlmHealthProbe();
  if (result._notFound) return sendErrorResponse(res, 404, 'test_notebooklm_mcp.js not found', { source: 'NOTEBOOK_ROUTER' });
  return res.json(result);
});

// ── NotebookLM Consultation Log ───────────────────────────────────────────────
router.get('/notebooklm-consultations', (req, res) => {
  const data = telemetryLib.loadTelemetry();
  const logs = data.notebookConsultations || [];
  res.json({
    totalQueries: data.totalNlmQueries || logs.length,
    citationMatches: logs.reduce((acc, c) => acc + (c.citations?.length || 0), 0),
    avgNlmResponseTimeMs: data.avgNlmResponseTimeMs || 140,
    nlmAgreementIndex: data.nlmAgreementIndex || 95,
    nlmCitationMatchRate: data.nlmCitationMatchRate || 100,
    nlmScenarioBreakdown: data.nlmScenarioBreakdown || {},
    log: logs
  });
});

// ── Ask Notebook (MCP Bridge) ─────────────────────────────────────────────────
router.post('/ask-notebook', asyncHandler(async (req, res) => {
  const { prompt, chassis, runId } = req.body || {};
  if (!prompt) return sendErrorResponse(res, 400, 'prompt is required', { source: 'NOTEBOOK_ROUTER' });

  const parentRun = runId ? findRunOrLatestSnapshot(runId) : null;
  const effectivePolicy = resolveNotebookPolicy(req.body, parentRun?.effectivePolicy || null, Boolean(runId));
  const notebookId = resolveNotebookId(chassis);
  if (effectivePolicy.offline || !notebookId) {
    if (!notebookId) {
      logger.warn('NOTEBOOK_ROUTE', `No notebook configured for chassis "${chassis || 'unknown'}". Routing to LOCAL_RAG_FALLBACK.`);
    }
    const localRes = buildLocalFallbackResult(prompt, chassis || '', effectivePolicy, notebookId);
    return res.json({
      ...localRes,
      warning: effectivePolicy.offline
        ? 'Local-only execution policy is active; cloud NotebookLM disabled.'
        : `No notebook configured for chassis "${chassis || 'unknown'}"`
    });
  }

  try {
    const result = await executeNotebookQuery(notebookId, prompt, {
      context: { chassis },
      offline: false,
      offlineMode: false,
      effectivePolicy
    });
    res.json({
      answer: result.answer,
      citations: result.citations || [],
      query: result.query,
      source: result.source,
      groundingVerification: result.groundingVerification,
      isCloudGrounded: result.isCloudGrounded === true,
      learningEligible: result.isCloudGrounded === true && result.groundingVerification === 'VERIFIED_GROUNDED' && (result.citations || []).length > 0,
      effectivePolicy
    });
  } catch (err) {
    res.json({
      answer: `NotebookLM is unavailable or did not return verified grounding. No hardware rule was inferred. Continue with deterministic local checks or submit evidence for human review. (${err.message})`,
      citations: [],
      query: sanitizeNotebookQuery(prompt, { chassis }),
      source: 'NOTEBOOK_LM_UNAVAILABLE',
      groundingVerification: 'UNVERIFIED',
      isCloudGrounded: false,
      learningEligible: false,
      effectivePolicy,
      cloudUnavailableReason: 'NOTEBOOK_LM_UNAVAILABLE'
    });
  }
}));

// ── Resolve Ambiguity (HITL) ──────────────────────────────────────────────────
router.post('/resolve-ambiguity', (req, res) => {
  const { ruleUpdate, chassis, affectedSku, requiredDependencySku, humanReasoning, scopeTaxonomy, solutionType, reviewer, evidence, confirmedVerified, supersedesRuleIds } = req.body;
  if (!chassis || !affectedSku || !ruleUpdate || !humanReasoning || !reviewer || !scopeTaxonomy) {
    return sendErrorResponse(res, 400, 'chassis, affectedSku, ruleUpdate, humanReasoning, reviewer, and scopeTaxonomy are required', { source: 'NOTEBOOK_ROUTER' });
  }
  if (String(ruleUpdate).trim().length < 20 || String(humanReasoning).trim().length < 20) {
    return sendErrorResponse(res, 400, 'ruleUpdate and humanReasoning must each contain at least 20 characters', { source: 'NOTEBOOK_ROUTER' });
  }
  if (confirmedVerified !== true || !Array.isArray(evidence) || evidence.length === 0) {
    return sendErrorResponse(res, 400, 'Explicit verification and at least one traceable evidence record are required', { source: 'NOTEBOOK_ROUTER' });
  }
  const outputDir = resolveChassisDirectory(chassis);
  if (!outputDir || !fs.existsSync(outputDir) || !path.resolve(outputDir).startsWith(`${OUTPUTS_DIR}${path.sep}`)) {
    return sendErrorResponse(res, 404, `No exact product-generation catalog found for chassis '${chassis}'`, { source: 'NOTEBOOK_ROUTER' });
  }

  try {
    const result = processPortalFeedback(ruleUpdate, outputDir, {
      affectedSku,
      requiredDependencySku: requiredDependencySku || null,
      ruleUpdate,
      humanReasoning,
      scopeTaxonomy,
      solutionType,
      sourceAgent: 'DASHBOARD_HITL_REVIEW',
      citations: evidence.map(item => item.id || item.url).filter(Boolean),
      humanReview: {
        reviewer,
        reasoning: humanReasoning,
        decision: 'APPROVE',
        verified: true,
        evidence,
        supersedesRuleIds: Array.isArray(supersedesRuleIds) ? supersedesRuleIds : []
      }
    });
    if (result.governanceStatus === 'REJECTED') {
      return res.status(422).json({ success: false, promoted: false, deltaId: result.deltaId, governanceStatus: 'REJECTED', reasons: result.rejectionReasons || [], message: 'Candidate rejected by knowledge governance; no active knowledge was changed' });
    }
    const promoted = result.governanceStatus === 'ACTIVE';
    broadcastSSE({ type: 'LOG', text: promoted ? `💡 [KNOWLEDGE_PROMOTED] ${result.deltaId} activated after evidence-backed review.` : `🛡️ [KNOWLEDGE_QUARANTINED] ${result.deltaId} retained for further review; no rule or NotebookLM source was updated.`, stream: promoted ? 'stdout' : 'stderr' });
    return res.status(promoted ? 200 : 202).json({ success: true, promoted, deltaId: result.deltaId, quarantineId: result.quarantineId || null, governanceStatus: result.governanceStatus, reasons: result.quarantineReasons || result.rejectionReasons || [], scopeTaxonomy: result.scopeTaxonomy, message: promoted ? 'Verified human decision activated and queued for knowledge sync' : 'Decision retained in quarantine; no active knowledge was changed' });
  } catch (err) {
    return sendErrorResponse(res, 422, err, { source: 'NOTEBOOK_ROUTER' });
  }
});

// ── Vendor BOM Cross-Verification ─────────────────────────────────────────────
router.post('/parse-vendor-quote', (req, res) => {
  const { rawText } = req.body || {};
  if (typeof rawText !== 'string' || !rawText.trim()) return sendErrorResponse(res, 400, 'Quote text is required', { source: 'NOTEBOOK_ROUTER' });
  try {
    let parsed;
    if (/^\s*\[/.test(rawText)) parsed = { items: JSON.parse(rawText) };
    else {
      const { parseSkuLines } = require('../../scripts/lib/boq/boq_parser.js');
      parsed = parseSkuLines(rawText.split(/\r?\n/));
    }
    if (!Array.isArray(parsed.items) || !parsed.items.length) throw new Error('No quote line items could be parsed');
    if (parsed.unmatchedSkus?.length || parsed.unresolvedRequirements?.length) throw new Error('Quote contains unresolved lines. Review the canonical intake before reconciliation.');
    for (const item of parsed.items) {
      if (!item.sku || !Number.isSafeInteger(item.quantity) || item.quantity <= 0) throw new Error('Every quote item requires a SKU and positive integer quantity');
    }
    res.json({ items: parsed.items });
  } catch (err) { sendErrorResponse(res, 400, err, { source: 'NOTEBOOK_ROUTER' }); }
});

router.post('/verify-vendor-bom', (req, res) => {
  const { vendorItems, proposedRankSolution, chassisDir } = req.body;
  if (!vendorItems || !Array.isArray(vendorItems)) return sendErrorResponse(res, 400, 'vendorItems array is required', { source: 'NOTEBOOK_ROUTER' });
  if (!chassisDir) return sendErrorResponse(res, 400, 'Exact chassisDir is required for vendor BOM verification', { source: 'NOTEBOOK_ROUTER' });
  let safeChassisDir;
  try {
    safeChassisDir = assertSafePath(resolveChassisDirectory(chassisDir));
    if (!fs.existsSync(safeChassisDir)) return sendErrorResponse(res, 404, 'Exact product-generation directory does not exist', { source: 'NOTEBOOK_ROUTER' });
  } catch (err) { return sendErrorResponse(res, 403, err, { source: 'NOTEBOOK_ROUTER' }); }
  try {
    const skipQuarantine = process.env.DASHBOARD_RECONCILIATION_READ_ONLY === '1';
    const auditReport = verifyVendorBOM(vendorItems, proposedRankSolution, safeChassisDir, { skipQuarantine });
    broadcastSSE({ type: 'LOG', text: auditReport.requiresFreshScrape ? '⚠️ [VENDOR_BOM_AUDIT] Uncataloged SKUs found. Fresh targeted CDP scrape recommended.' : `✅ [VENDOR_BOM_AUDIT] Vendor BOM cross-verified (${auditReport.is100PercentMatch ? '100% Match' : `${auditReport.quarantinedObservationCount} observations quarantined`}).`, stream: auditReport.requiresFreshScrape ? 'stderr' : 'stdout' });

    // Only already-promoted knowledge may trigger sync. Raw vendor differences
    // remain quarantined observations and cannot change NotebookLM sources.
    if (auditReport.learnedDeltaCount > 0) {
      setImmediate(() => {
        try {
          const { triggerPostFlowSync } = require('../../scripts/lib/sync/post_flow_sync.js');
          const chassisName = path.basename(safeChassisDir);
          const syncResult = triggerPostFlowSync(chassisName, 'RECONCILIATION');
          broadcastSSE({ type: 'LOG', text: `🔄 [AUTO_SYNC] Post-reconciliation knowledge sync: ${syncResult.syncStatus || 'FAILED'} (${syncResult.masterRegistryRulesCount ?? 'unknown'} rules, ${syncResult.unSyncedDeltasCount ?? 'unknown'} unsynced)`, stream: syncResult.success ? 'stdout' : 'stderr', syncStatus: syncResult.syncStatus, cloudUploaded: syncResult.cloudUploaded === true, driftStatus: syncResult.driftStatus });
        } catch (syncErr) {
          broadcastSSE({ type: 'LOG', text: `⚠️ [AUTO_SYNC] Post-reconciliation sync failed: ${syncErr.message}`, stream: 'stderr' });
        }
      });
    }

    res.json({ ...auditReport, knowledgeSyncTriggered: auditReport.learnedDeltaCount > 0 });
  } catch (err) { sendErrorResponse(res, 500, err, { source: 'NOTEBOOK_ROUTER' }); }
});

// ── Simulate Portal Rejection ─────────────────────────────────────────────────
router.post('/simulate-error', (req, res) => {
  const { boqPath, errorMessage, chassis } = req.body;
  if (!errorMessage || !chassis) return sendErrorResponse(res, 400, 'errorMessage and exact chassis are required', { source: 'NOTEBOOK_ROUTER' });
  const outputDir = resolveChassisDirectory(chassis);
  if (!outputDir || !fs.existsSync(outputDir) || !path.resolve(outputDir).startsWith(`${OUTPUTS_DIR}${path.sep}`)) {
    return sendErrorResponse(res, 404, `No exact product-generation catalog found for chassis '${chassis}'`, { source: 'NOTEBOOK_ROUTER' });
  }
  const delta = processPortalFeedback(errorMessage, outputDir, {
    scopeTaxonomy: 'CHASSIS_SPECIFIC',
    solutionType: 'Portal Trial',
    source: 'OFFICIAL_VENDOR_PORTAL_OBSERVATION',
    sourceAgent: 'DASHBOARD_HITL_REVIEW',
    runtimeBoqReference: boqPath || null
  });
  if (delta.governanceStatus === 'REJECTED') {
    return res.status(422).json({ message: 'Portal observation rejected by validation; no knowledge was changed', delta });
  }
  const promoted = delta.governanceStatus === 'ACTIVE' || delta.status === 'PROMOTED';
  broadcastSSE({ type: 'LOG', text: promoted ? `💡 [PORTAL_OBSERVATION_ACTIVATED] ${delta.deltaId} learned and activated into live rules.` : `⚠️ [PORTAL_OBSERVATION] ${delta.deltaId} quarantined for review.`, stream: 'stdout' });
  res.status(promoted ? 200 : 202).json({ success: true, promoted, message: promoted ? 'Portal error learned and activated into rules' : 'Portal observation quarantined', delta });
});

// ── Quarantined Deltas API ────────────────────────────────────────────────────
function handleGetQuarantinedDeltas(req, res) {
  const { getQuarantinedDeltas } = require('../../scripts/lib/feedback/quarantined_deltas.js');
  const deltas = getQuarantinedDeltas();
  res.json({ totalCount: deltas.length, deltas });
}

function handlePromoteQuarantinedDelta(req, res) {
  const { promoteQuarantinedDelta } = require('../../scripts/lib/feedback/quarantined_deltas.js');
  const approver = req.body?.approver || 'SINGLE_USER_LEAD_ARCHITECT';
  const promoted = promoteQuarantinedDelta(req.params.id, approver, {
    humanReview: req.body?.humanReview
  });
  if (!promoted) {
    return sendErrorResponse(res, 422, `Failed to promote quarantined delta '${req.params.id}'`, { source: 'NOTEBOOK_ROUTER' });
  }
  broadcastSSE({ type: 'LOG', text: `💡 [KNOWLEDGE_PROMOTED] ${promoted.deltaId || req.params.id} activated into rules and catalog deltas.`, stream: 'stdout' });
  res.json({ success: true, promoted });
}

function handleRejectQuarantinedDelta(req, res) {
  const { rejectQuarantinedDelta } = require('../../scripts/lib/feedback/quarantined_deltas.js');
  const approver = req.body?.approver || 'SINGLE_USER_LEAD_ARCHITECT';
  const reason = req.body?.reason || 'Discarded by lead architect';
  const deleted = rejectQuarantinedDelta(req.params.id, reason, { reviewer: approver });
  if (!deleted) {
    return sendErrorResponse(res, 404, `Quarantined delta '${req.params.id}' not found`, { source: 'NOTEBOOK_ROUTER' });
  }
  res.json({ success: true, message: `Quarantined delta '${req.params.id}' deleted` });
}

router.get('/quarantined-deltas', handleGetQuarantinedDeltas);
router.get('/notebook/quarantined-deltas', handleGetQuarantinedDeltas);
router.post('/quarantined-deltas/:id/promote', handlePromoteQuarantinedDelta);
router.post('/notebook/quarantined-deltas/:id/promote', handlePromoteQuarantinedDelta);
router.delete('/quarantined-deltas/:id', handleRejectQuarantinedDelta);
router.delete('/notebook/quarantined-deltas/:id', handleRejectQuarantinedDelta);

// ── Notebook Config Registry ──────────────────────────────────────────────────
router.get('/config/notebooks', (req, res) => {
  const { configRevision } = require('../services/notebookConfig.cjs');
  const notebooksPath = path.join(CONFIG_DIR, 'notebooks.json');
  if (!fs.existsSync(notebooksPath)) {
    const config = { defaultNotebookId: '', notebooks: {} };
    return res.json({ ...config, revision: configRevision(config) });
  }
  try {
    const config = JSON.parse(fs.readFileSync(notebooksPath, 'utf-8'));
    res.json({ ...config, revision: configRevision(config) });
  } catch (err) { sendErrorResponse(res, 500, err, { source: 'NOTEBOOK_ROUTER' }); }
});

router.post('/config/notebooks', (req, res) => {
  const { configRevision, updateConfig } = require('../services/notebookConfig.cjs');
  const notebooksPath = path.join(CONFIG_DIR, 'notebooks.json');
  try {
    const existing = fs.existsSync(notebooksPath) ? JSON.parse(fs.readFileSync(notebooksPath, 'utf-8')) : { defaultNotebookId: '', notebooks: {} };
    const updated = updateConfig(existing, req.body);
    safeWriteJsonAtomic(notebooksPath, updated);
    res.json({ message: 'Notebook registry updated', config: { ...updated, revision: configRevision(updated) } });
  } catch (err) { sendErrorResponse(res, err.status || 400, err, { source: 'NOTEBOOK_ROUTER' }); }
});

// ── Feedback Queue ────────────────────────────────────────────────────
router.post('/feedback/rule-proposal', (req, res) => {
  const { chassis, ruleUpdate, affectedSku, requiredDependencySku, runId } = req.body || {};
  if (typeof chassis !== 'string' || !chassis.trim() || typeof ruleUpdate !== 'string' || !ruleUpdate.trim()) {
    return sendErrorResponse(res, 400, 'A product and proposed rule are required', { source: 'NOTEBOOK_ROUTER' });
  }
  const { saveQuarantinedDelta } = require('../../scripts/lib/feedback/quarantined_deltas.js');
  const delta = saveQuarantinedDelta({
    source: 'STUDIO_FEEDBACK', sourceAgent: 'PRESALES_STUDIO', scopeTaxonomy: 'CHASSIS_SPECIFIC',
    chassis: chassis.trim(), ruleUpdate: ruleUpdate.trim(), affectedSku, requiredDependencySku, runId
  }, ['Studio proposal requires independent supporting evidence']);
  res.status(202).json({ governanceStatus: delta.governanceStatus, quarantineId: delta.quarantineId });
});

router.get('/feedback-list', (req, res) => res.json(feedbackQueue.listFeedback()));

router.post('/feedback-submit', (req, res) => {
  const { text, category, context } = req.body;
  if (!text) return sendErrorResponse(res, 400, 'Feedback text is required', { source: 'NOTEBOOK_ROUTER' });
  const entry = feedbackQueue.appendFeedback(text, category, context);

  res.json({ entry, agentPrompt: feedbackQueue.formatAgentTaskPrompt(entry), governanceStatus: 'PENDING_REVIEW', message: 'Feedback queued only; no knowledge source or active rule was changed.' });
});

router.post('/feedback-mark-completed', (req, res) => {
  const { feedbackId, resolution } = req.body;
  if (feedbackId) {
    const entry = feedbackQueue.markProcessed(feedbackId, resolution || 'Resolved by Antigravity AI', 'COMPLETED');
    if (!entry) return sendErrorResponse(res, 404, 'Feedback entry not found', { source: 'NOTEBOOK_ROUTER' });
    return res.json({ success: true, entry });
  }
  const pending = feedbackQueue.listFeedback('PENDING');
  const resolved = pending.map(p => feedbackQueue.markProcessed(p.id, resolution || 'Resolved by Antigravity AI', 'COMPLETED'));
  res.json({ success: true, count: resolved.length });
});

router.post('/portal-feedback', (req, res) => {
  const { rank, title, feedbackText } = req.body;
  const text = `[Portal Feedback Rank ${rank} - ${title}] ${feedbackText}`;
  const entry = feedbackQueue.appendFeedback(text, 'portal_feedback', { rank, title });
  res.json({ success: true, entry });
});

// ── Automated Run Reflection Queue & Promotion (INV-279) ─────────────────────
router.get('/learning/proposals', (_req, res) => {
  const { DEFAULT_IMPROVEMENT_QUEUE_PATH, summarizeUnifiedLearningState } = require('../../scripts/lib/feedback/post_run_reflection.js');
  const unifiedStats = summarizeUnifiedLearningState();
  if (!fs.existsSync(DEFAULT_IMPROVEMENT_QUEUE_PATH)) {
    return res.json({ version: '1.0.0', lastUpdated: null, entries: [], stats: { total: 0, pending: 0, readyForPromotion: 0, promoted: 0 }, unifiedStats });
  }
  try {
    const queue = JSON.parse(fs.readFileSync(DEFAULT_IMPROVEMENT_QUEUE_PATH, 'utf8'));
    const entries = Array.isArray(queue.entries) ? queue.entries : [];
    res.json({
      version: queue.version || '1.0.0',
      lastUpdated: queue.lastUpdated || null,
      entries,
      stats: {
        total: entries.length,
        pending: entries.filter(e => e.status === 'PENDING').length,
        readyForPromotion: entries.filter(e => e.status === 'PENDING' && e.readyForPromotion).length,
        promoted: entries.filter(e => e.status === 'PROMOTED').length
      },
      unifiedStats
    });
  } catch (err) {
    sendErrorResponse(res, 500, err, { source: 'NOTEBOOK_ROUTER' });
  }
});

router.post('/learning/promote', asyncHandler(async (req, res) => {
  const { apply = true } = req.body || {};
  const { promoteLearnedInstructions } = require('../../scripts/maintenance/promote_learned_instructions.js');
  const { runValidation } = require('../../scripts/maintenance/validate_skills_integrity.js');
  const validatorFn = apply
    ? async () => {
      const skills = runValidation({ quiet: true });
      return skills.ok ? { ok: true, skillsOk: true } : { ok: false, error: `Skills gate failed (${skills.failed})` };
    }
    : undefined;
  const result = await promoteLearnedInstructions({ apply: Boolean(apply), validatorFn });
  if (result.rolledBack) return res.status(422).json({ success: false, ...result });
  if (result.promotedCount > 0) {
    broadcastSSE({ type: 'LOG', text: `🎓 [LEARNING_PROMOTED] Promoted ${result.promotedCount} verified run-reflection rule(s).`, stream: 'stdout' });
  }
  res.json({ success: true, ...result });
}));

module.exports = router;
