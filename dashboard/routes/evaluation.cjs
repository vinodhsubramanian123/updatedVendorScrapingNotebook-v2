'use strict';
/**
 * dashboard/routes/evaluation.cjs — BOQ Upload, Preprocessing & Evaluation Routes
 *
 * Handles:
 *   POST /api/upload-boq
 *   POST /api/preprocess-boq
 *   POST /api/confirm-preflight-split
 *   POST /api/eval-boq  (async SSE-driven)
 *   POST /api/export-boq
 *   POST /api/audit-catalog
 *   POST /api/telemetry
 *   GET  /api/telemetry
 *
 * Extracted from server.cjs (GAP-L3e).
 */

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { spawn, execFile } = require('child_process');
const multer = require('multer');

const { isTaskRunning, getActiveTask, broadcastSSE, releaseTaskMutex, isCancellationRequested, _setActiveTask } = require('../services/taskManager.cjs');
const { isValidRunId, getRunById, runsById } = require('../services/runState.cjs');
const { assertSafePath } = require('../services/pathGuard.cjs');
const { asyncHandler, sendErrorResponse } = require('../services/errorHandler.cjs');
const policyResolver = require('../services/policyResolver.cjs');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const OUTPUTS_DIR = path.join(PROJECT_ROOT, 'outputs');
const TEMP_DIR = path.join(OUTPUTS_DIR, 'temp');
const HISTORY_DIR = path.join(OUTPUTS_DIR, 'history');
const DEFAULT_INTAKE_RETENTION_MS = 2 * 60 * 60 * 1000;

function getIntakeRetentionMs() {
  const parsed = parseInt(process.env.INTAKE_RETENTION_MS || '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_INTAKE_RETENTION_MS;
}

function _collectProtectedTempPaths(retainedInput, now, maxAgeMs) {
  const protectedPaths = new Set();
  if (retainedInput) protectedPaths.add(path.resolve(retainedInput));
  try {
    const { protectedPresalesAttachments } = require('../services/presalesCheckpoint.cjs');
    for (const file of protectedPresalesAttachments()) protectedPaths.add(path.resolve(file));
    for (const run of runsById.values()) {
      const ref = run?.inputDescriptor?.filepath;
      if (!ref) continue;
      const updated = Number(run.updatedAt || run.startTime || 0);
      if (run.status === 'RUNNING' || (run.status === 'ACTION_REQUIRED' && (now - updated) <= maxAgeMs)) {
        protectedPaths.add(path.resolve(ref));
      }
    }
  } catch (_) {}
  return protectedPaths;
}

function pruneStaleTempFiles(retainedInput, maxAgeMs = getIntakeRetentionMs()) {
  try {
    if (!fs.existsSync(TEMP_DIR)) return;
    const now = Date.now();
    const protectedPaths = _collectProtectedTempPaths(retainedInput, now, maxAgeMs);
    const files = fs.readdirSync(TEMP_DIR);
    for (const file of files) {
      if (!/^boq_(?:text_|candidate_)?\d+_[a-zA-Z0-9._-]+$/.test(file)) continue;
      const fullPath = path.join(TEMP_DIR, file);
      if (protectedPaths.has(path.resolve(fullPath))) continue;
      try {
        const stats = fs.statSync(fullPath);
        if (stats.isFile() && now - stats.mtimeMs > maxAgeMs) {
          fs.unlinkSync(fullPath);
        }
      } catch (_) {}
    }
  } catch (_) {}
}

// Multer config — kept local to this route module
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, TEMP_DIR),
  filename: (req, file, cb) => {
    const cleanName = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_');
    cb(null, `boq_${Date.now()}_${cleanName}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.xlsx', '.xls', '.csv', '.tsv', '.json', '.txt', '.pdf', '.png', '.jpg', '.jpeg', '.webp'];
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${ext} not allowed for BOQ ingestion`));
    }
  }
});

// Top-level imports for lib helpers
const crypto = require('crypto');
const { preprocessAndGroupBOQ, savePreprocessingRuleFeedback } = require('../../scripts/lib/boq/boq_preprocessor.js');
const { resolveChassisDirectory } = require('../../scripts/lib/catalog/sku_versioning.js');
const { safeWriteJsonAtomic } = require('../../scripts/lib/system/fs_compat.js');
const { isImageFile, performGeminiOcr } = require('../../scripts/lib/ocr/ocr_service.js');
const { recordCleansingPreflightTelemetry, recordOcrTelemetry } = require('../../scripts/lib/system/telemetry.js');
const telemetryLib = require('../../scripts/lib/system/telemetry.js');
const { generateProfessionalBOQ, _getRankedSolutions, _parseStrictRankTier } = require('../../scripts/lib/boq/generate_boq_xlsx.js');
const { deliveryFingerprint, dependencyAcceptanceState, catalogEvidenceBoundary } = require('../../scripts/lib/boq/solution_evidence.js');
const { verifyDeliveryAuthorization } = require('../../scripts/lib/contracts/workflow_contract.js');
const { safeParseEvalResult } = require('../../scripts/lib/system/schemas.js');
const { spawnObservedChild } = require('../../scripts/lib/system/observed_child_process.js');
const { projectCustomerDecision, isStrictDocumentReviewVerified } = require('../../scripts/lib/boq/decision_projection.js');

function _projectDecisionSafe(evalObj, options) {
  return typeof projectCustomerDecision === 'function' ? projectCustomerDecision(evalObj, options) : null;
}

function _isDocReviewVerifiedSafe(docReview) {
  return typeof isStrictDocumentReviewVerified === 'function' && isStrictDocumentReviewVerified(docReview);
}

function _withSolutionIntelligence(dataObj) {
  if (!dataObj || typeof dataObj !== 'object') return dataObj;
  const projection = _projectDecisionSafe(dataObj);
  return projection ? { ...dataObj, solutionIntelligence: projection } : dataObj;
}

function _combineStoredProjectionInput(storedTop, storedEval) {
  if (!storedTop || storedTop === storedEval) return storedEval;
  return { ...storedTop, ...storedEval, evalResults: storedEval };
}

function _resolveExportDocumentReviewState(storedEval, storedTop = null) {
  const docReview = storedEval?.ephemeralSourceValidation || storedTop?.ephemeralSourceValidation;
  if (_isDocReviewVerifiedSafe(docReview)) return 'DOUBLE_CHECK_PASSED';
  if (docReview && typeof docReview === 'object') {
    if (docReview.doubleCheckVerdict && docReview.doubleCheckVerdict !== 'DOUBLE_CHECK_PASSED') {
      return docReview.doubleCheckVerdict;
    }
    return 'INCOMPLETE_EVIDENCE';
  }
  const offline = Boolean(
    storedEval?.offlineMode === true ||
    storedTop?.offlineMode === true ||
    storedEval?.effectivePolicy?.offline === true ||
    storedTop?.effectivePolicy?.offline === true ||
    storedEval?.executionMode === 'OFFLINE_LOCAL_ONLY'
  );
  return offline ? 'NOT_RUN_LOCAL_ONLY' : 'UNVERIFIED';
}

function isServerOffline() {
  if (typeof policyResolver.isServerOffline === 'function') {
    return policyResolver.isServerOffline({ includeRagOnly: false });
  }
  return ['1', 'true'].includes(String(process.env.OFFLINE_MODE || '').trim().toLowerCase()) ||
    ['1', 'true'].includes(String(process.env.LOCAL_EVAL_ONLY || '').trim().toLowerCase());
}

function safeIsImageFile(filePath) {
  if (typeof isImageFile === 'function') return isImageFile(filePath);
  if (!filePath || typeof filePath !== 'string') return false;
  return ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.tiff', '.pdf'].includes(path.extname(filePath).toLowerCase());
}

function safeRandomHex(bytes = 4) {
  try {
    const cryptoLib = require('crypto');
    if (typeof cryptoLib.randomBytes === 'function') return cryptoLib.randomBytes(bytes).toString('hex');
  } catch (_) {}
  return Math.random().toString(16).slice(2, 2 + bytes * 2).padEnd(bytes * 2, '0');
}

function safeSha256(content) {
  try {
    const cryptoLib = require('crypto');
    if (typeof cryptoLib.createHash === 'function') {
      return cryptoLib.createHash('sha256').update(content || '').digest('hex');
    }
  } catch (_) {}
  return String(Buffer.from(content || '').length);
}

function safeReadBuffer(filePath) {
  if (typeof fs.readFileSync === 'function') return fs.readFileSync(filePath);
  return Buffer.from('');
}

function lookupRunByIdSafe(runId) {
  if (!runId) return null;
  try {
    const rs = require('../services/runState.cjs');
    if (typeof rs.getRunById === 'function') return rs.getRunById(runId);
  } catch (_) {}
  return null;
}

function resolveEffectivePolicySafe(params = {}) {
  if (typeof policyResolver.resolveEffectivePolicy === 'function') {
    return policyResolver.resolveEffectivePolicy(params);
  }
  const serverEnforced = isServerOffline();
  if (serverEnforced) {
    return {
      offline: true,
      offlineMode: true,
      serverEnforced: true,
      source: 'SERVER_ENFORCED',
      clientRequestedOffline: params.clientOffline ?? params.clientOfflineMode ?? null,
      ocrAllowed: false,
      cloudGroundingAllowed: false,
      resolvedAt: new Date().toISOString()
    };
  }
  if (params.inheritedPolicy?.serverEnforced === true || (params.lockInheritedOffline && params.inheritedPolicy?.offline === true)) {
    return {
      offline: true,
      offlineMode: true,
      serverEnforced: Boolean(params.inheritedPolicy.serverEnforced),
      source: params.inheritedPolicy.source || 'INHERITED_RUN_POLICY',
      clientRequestedOffline: params.clientOffline ?? params.clientOfflineMode ?? null,
      ocrAllowed: false,
      cloudGroundingAllowed: false,
      resolvedAt: new Date().toISOString()
    };
  }
  const offline = params.clientOffline === true || params.clientOfflineMode === true
    ? true
    : (params.clientOffline === false || params.clientOfflineMode === false || params.enableCloudValidation === true ? false : Boolean(params.defaultOffline));
  return {
    offline,
    offlineMode: offline,
    serverEnforced: false,
    source: offline ? 'DEFAULT_LOCAL_SAFE' : 'CLIENT_CLOUD_ENABLED',
    clientRequestedOffline: params.clientOffline ?? params.clientOfflineMode ?? null,
    ocrAllowed: !offline,
    cloudGroundingAllowed: !offline,
    resolvedAt: new Date().toISOString()
  };
}

// ── Upload BOQ ────────────────────────────────────────────────────────────────
router.post('/upload-boq', (req, res) => {
  upload.single('boqFile')(req, res, err => {
    if (err) return sendErrorResponse(res, 400, err.message || 'File upload failed', { source: 'EVALUATION_ROUTER' });
    if (!req.file) return sendErrorResponse(res, 400, 'No BOQ file uploaded', { source: 'EVALUATION_ROUTER' });
    if (safeIsImageFile(req.file.path) && req.file.size > 25 * 1024 * 1024) {
      try { fs.unlinkSync(req.file.path); } catch (_) {}
      return sendErrorResponse(res, 400, `Image/PDF file exceeds maximum allowed OCR size of 25MB. Please upload a file under 25MB or provide CSV/XLSX text.`, { source: 'EVALUATION_ROUTER' });
    }
    res.json({ message: 'BOQ uploaded successfully', filepath: req.file.path, filename: req.file.originalname });
  });
});

// ── Preprocess BOQ ────────────────────────────────────────────────────────────
function _buildOfflineInputBlockedPayload(effectivePolicy) {
  return {
    status: 'OFFLINE_INPUT_REQUIRED',
    error: 'Local-only execution is active. Image and scanned PDF OCR require cloud processing. Please provide pasted text or upload CSV/XLSX.',
    remediationAction: 'Provide pasted text or upload CSV/XLSX.',
    isOcrProcessed: false,
    effectivePolicy
  };
}

router.post('/preprocess-boq', asyncHandler(async (req, res) => {
  const { filepath, rawText, chassisDir, offline, offlineMode, enableCloudValidation, parentRunId, runId } = req.body || {};
  const parentRun = lookupRunByIdSafe(parentRunId || runId);
  const effectivePolicy = resolveEffectivePolicySafe({
    clientOffline: offline,
    clientOfflineMode: offlineMode,
    enableCloudValidation,
    inheritedPolicy: parentRun?.effectivePolicy || null,
    defaultOffline: false,
    lockInheritedOffline: true
  });
  const isOffline = effectivePolicy.offline;
  let targetPath = null, inputContent = rawText || '', ocrResult = null;

  if (filepath) {
    try {
      targetPath = assertSafePath(filepath);
    } catch (err) {
      return sendErrorResponse(res, 403, err, { source: 'EVALUATION_ROUTER', effectivePolicy });
    }
    if (fs.existsSync(targetPath)) {
      if (safeIsImageFile(targetPath)) {
        if (isOffline) {
          return res.status(422).json(_buildOfflineInputBlockedPayload(effectivePolicy));
        }
        broadcastSSE({ type: 'LOG', text: `📸 [OCR_SERVICE] Performing Gemini Vision OCR on ${path.basename(targetPath)}...`, stream: 'stdout' });
        ocrResult = await performGeminiOcr(targetPath, { offline: isOffline, offlineMode: isOffline, effectivePolicy });
        if (!ocrResult || !ocrResult.isOcrProcessed || ocrResult.ocrStatus === 'OFFLINE_BLOCKED' || ocrResult.ocrStatus !== 'SUCCESS') {
          const msg = ocrResult?.rawError || ocrResult?.remediationAction || ocrResult?.text || 'OCR processing could not extract items.';
          return res.status(422).json({
            status: ocrResult?.ocrStatus === 'OFFLINE_BLOCKED' ? 'OFFLINE_INPUT_REQUIRED' : 'OCR_EXTRACTION_FAILED',
            error: msg,
            remediationAction: ocrResult?.remediationAction || 'Provide pasted text or upload CSV/XLSX.',
            isOcrProcessed: false,
            effectivePolicy
          });
        }
        inputContent = ocrResult.text;
        const sizeBytes = typeof fs.statSync === 'function' ? fs.statSync(targetPath).size : Buffer.byteLength(inputContent || '');
        recordOcrTelemetry({ fileName: path.basename(targetPath), fileSizeBytes: sizeBytes, charLength: ocrResult.text?.length || 0, extractedSkusCount: ocrResult.detectedSkus?.length || 0 });
        broadcastSSE({ type: 'LOG', text: `✅ [OCR_SERVICE] Extracted ${ocrResult.lineCount} lines and ${ocrResult.detectedSkus.length} SKU(s).`, stream: 'stdout' });
      } else if (!targetPath.endsWith('.xlsx') && !targetPath.endsWith('.xls') && typeof fs.readFileSync === 'function') {
        inputContent = fs.readFileSync(targetPath, 'utf-8');
      }
    }
  }

  try {
    const preflightResult = preprocessAndGroupBOQ(inputContent, targetPath || '', { chassisDir, ocrResult });
    let targetDir = HISTORY_DIR;
    if (chassisDir) {
      try {
        const safeDir = assertSafePath(resolveChassisDirectory(chassisDir));
        if (fs.existsSync(safeDir)) targetDir = safeDir;
      } catch (_) {}
    }
    safeWriteJsonAtomic(path.join(targetDir, 'preflight_audit_log.json'), preflightResult);
    if (preflightResult.preflightPipeline) {
      recordCleansingPreflightTelemetry(preflightResult.preflightPipeline, targetPath || 'BOQ_Text');
    }
    res.json({ status: 'SUCCESS', preflightData: preflightResult, isOcrProcessed: !!ocrResult, effectivePolicy });
  } catch (err) { sendErrorResponse(res, 500, `Preprocessing failed: ${err.message}`, { source: 'EVALUATION_ROUTER' }); }
}));

// ── Confirm Preflight Split ───────────────────────────────────────────────────
router.post('/confirm-preflight-split', (req, res) => {
  const { configId, splitReason, notes, chassisDir } = req.body;
  try {
    if (!chassisDir) return sendErrorResponse(res, 400, 'Exact chassisDir is required for preflight confirmation', { source: 'EVALUATION_ROUTER' });
    const targetDir = assertSafePath(resolveChassisDirectory(chassisDir));
    if (!fs.existsSync(targetDir)) return sendErrorResponse(res, 404, 'Product-generation directory does not exist', { source: 'EVALUATION_ROUTER' });
    const record = savePreprocessingRuleFeedback({ configId, splitReason, notes }, targetDir);
    res.json({ status: 'SUCCESS', record, governanceStatus: 'PREPROCESSING_HISTORY_ONLY', message: 'Split confirmation saved for preprocessing audit; active hardware knowledge was not changed.' });
  } catch (err) {
    const status = err.message?.startsWith('HTTP 403') ? 403 : 500;
    sendErrorResponse(res, status, err, { source: 'EVALUATION_ROUTER' });
  }
});

// ── Evaluate BOQ (async SSE-driven) ──────────────────────────────────────────
function _resolveRequestedRunId(rawRunId, defaultPrefix = 'run') {
  if (rawRunId === undefined || rawRunId === null || rawRunId === '') {
    return { runId: `${defaultPrefix}_${Date.now()}_${safeRandomHex(2)}` };
  }
  const candidate = String(rawRunId);
  if (!isValidRunId(candidate)) {
    return { errorStatus: 400, errorCode: 'INVALID_RUN_ID', errorMessage: 'Invalid runId format' };
  }
  if (getRunById(candidate)) {
    return { errorStatus: 409, errorCode: 'RUN_ID_ALREADY_EXISTS', errorMessage: `Run ID ${candidate} already exists` };
  }
  return { runId: candidate };
}

function _persistEvalTrace(runId, evalStartTime, durationMs, exitCode, logs, extra = {}) {
  const traceDir = path.join(OUTPUTS_DIR, 'history', 'runs');
  if (!fs.existsSync(traceDir)) fs.mkdirSync(traceDir, { recursive: true });
  try {
    safeWriteJsonAtomic(path.join(traceDir, `${runId}.json`), {
      runId,
      taskType: 'EVAL_BOQ',
      startTime: new Date(evalStartTime).toISOString(),
      durationMs,
      exitCode,
      ...extra,
      logs
    });
  } catch (e) {
    console.error(`[evaluation.cjs] Failed to persist trace ${runId}:`, e.message);
  }
}

function _extractStatusJsonPayload(stdoutBuffer) {
  const openBrace = String.fromCharCode(123);
  const closeBrace = String.fromCharCode(125);
  const markers = ['"SUCCESS"', ' "SUCCESS"', '"ERROR"', ' "ERROR"'].map(s => `${openBrace}"status":${s}`);
  const statusIdx = Math.max(...markers.map(m => stdoutBuffer.lastIndexOf(m)));
  if (statusIdx === -1) return null;
  const closeIdx = stdoutBuffer.lastIndexOf(closeBrace);
  if (closeIdx <= statusIdx) return null;
  try { return JSON.parse(stdoutBuffer.substring(statusIdx, closeIdx + 1)); } catch (_) { return null; }
}

function _extractLineJsonPayload(stdoutBuffer) {
  const lines = stdoutBuffer.split('\n').map(l => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const obj = JSON.parse(lines[i]);
      if (obj && (obj.status === 'SUCCESS' || obj.status === 'ERROR' || obj.data)) return obj;
    } catch (_) {}
  }
  return null;
}

function _isEvalTransportSentinelLine(line) {
  return typeof line === 'string' && line.includes('__EVAL_RESULT_JSON__');
}

function _parseEvalResultPayload(ipcResultPayload, stdoutBuffer) {
  if (ipcResultPayload) return ipcResultPayload;
  const markerTag = '__EVAL_RESULT_JSON__';
  const firstMarker = stdoutBuffer.indexOf(markerTag);
  const lastMarker = stdoutBuffer.lastIndexOf(markerTag);
  if (firstMarker !== -1 && lastMarker > firstMarker) {
    try { return JSON.parse(stdoutBuffer.substring(firstMarker + markerTag.length, lastMarker).trim()); } catch (_) {}
  }
  return _extractStatusJsonPayload(stdoutBuffer) || _extractLineJsonPayload(stdoutBuffer);
}

function _hasParsedEvalDataPayload(parsedData) {
  if (!parsedData?.data) return false;
  if (['SUCCESS', 'ACTION_REQUIRED'].includes(parsedData.status)) return true;
  return Boolean(parsedData.data.items || parsedData.data.evalResults);
}

function _buildSchemaInvalidOutcomeEvent(parsedData, validated, runId) {
  const issues = validated.errors || validated.error?.issues;
  return {
    type: 'EVAL_RESULT',
    status: 'SCHEMA_INVALID',
    customerDisposition: 'DELIVERY_BLOCKED_UNBUILDABLE',
    error: {
      code: 'SCHEMA_VALIDATION_FAILED',
      message: 'Evaluator output failed runtime schema contract validation',
      issues,
      runId
    },
    data: {
      ...parsedData.data,
      isContractInvalid: true,
      schemaErrors: issues,
      customerDisposition: 'DELIVERY_BLOCKED_UNBUILDABLE'
    },
    runId
  };
}

function _publishClosedEvalOutcome({ parsedData, cancelled, lastErrorMessage, runId, publishEvaluation }) {
  if (cancelled) {
    publishEvaluation({ type: 'EVAL_RESULT', status: 'CANCELLED', error: { status: 'CANCELLED', message: 'Evaluation cancelled by user' }, runId });
    return;
  }
  if (_hasParsedEvalDataPayload(parsedData)) {
    const validated = safeParseEvalResult(parsedData.data);
    if (!validated.success) {
      publishEvaluation(_buildSchemaInvalidOutcomeEvent(parsedData, validated, runId));
      return;
    }
    const blocked = validated.data.customerDisposition === 'DELIVERY_BLOCKED_UNBUILDABLE' ||
      validated.data.evalResults?.customerDisposition === 'DELIVERY_BLOCKED_UNBUILDABLE';
    const resultStatus = blocked && parsedData.status !== 'ERROR' ? 'ACTION_REQUIRED' : (parsedData.status || validated.data.status);
    publishEvaluation({ type: 'EVAL_RESULT', data: _withSolutionIntelligence({ ...validated.data, status: resultStatus }), runId });
    return;
  }
  publishEvaluation({ type: 'EVAL_RESULT', error: parsedData || lastErrorMessage || 'Failed to parse evaluator JSON', runId });
}

router.post('/eval-boq', (req, res) => {
  if (isTaskRunning()) return sendErrorResponse(res, 409, 'Another task is currently running', { source: 'EVALUATION_ROUTER', context: { task: getActiveTask()?.type } });

  const idCheck = _resolveRequestedRunId(req.body?.runId, 'run');
  if (idCheck.errorStatus) {
    return sendErrorResponse(res, idCheck.errorStatus, idCheck.errorMessage, { source: 'EVALUATION_ROUTER', code: idCheck.errorCode });
  }
  const runId = idCheck.runId;

  const { filepath, rawText } = req.body;
  const chassisDir = req.body.chassisDir || req.body.candidateReference?.chassisDir || req.body.candidateReference?.product;
  let safeFilepath = null, safeChassisDir = null;
  try {
    if (filepath) safeFilepath = assertSafePath(filepath);
    if (chassisDir) {
      safeChassisDir = assertSafePath(chassisDir);
      if (!fs.existsSync(safeChassisDir) && !String(chassisDir).includes('..') && !path.isAbsolute(String(chassisDir))) {
        const resolved = resolveChassisDirectory(chassisDir);
        if (resolved) safeChassisDir = assertSafePath(resolved);
      }
    }
  } catch (err) { return sendErrorResponse(res, 403, err, { source: 'EVALUATION_ROUTER' }); }

  const structuredItems = Array.isArray(req.body.candidateReference?.items) && req.body.candidateReference.items.length > 0
    ? req.body.candidateReference.items
    : (Array.isArray(req.body.items) && req.body.items.length > 0 ? req.body.items : null);
  let targetPath = safeFilepath;
  if (!targetPath && structuredItems) {
    targetPath = path.join(TEMP_DIR, `boq_candidate_${Date.now()}_${safeRandomHex(4)}.json`);
    fs.writeFileSync(targetPath, JSON.stringify({
      items: structuredItems,
      candidateReference: req.body.candidateReference || null
    }, null, 2), 'utf-8');
  } else if (!targetPath && rawText) {
    targetPath = path.join(TEMP_DIR, `boq_text_${Date.now()}_${safeRandomHex(4)}.txt`);
    fs.writeFileSync(targetPath, rawText, 'utf-8');
  }

  const logs = [];
  if (req.body.inputSha256) {
    const retentionMs = getIntakeRetentionMs();
    const expired = !targetPath || !fs.existsSync(targetPath) ||
      (typeof fs.statSync === 'function' && (Date.now() - fs.statSync(targetPath).mtimeMs) > retentionMs);
    if (expired) {
      return sendErrorResponse(res, 410, 'Original uploaded intake expired. Please re-upload the BOQ file.', {
        source: 'EVALUATION_ROUTER',
        code: 'INTAKE_EXPIRED',
        remediationAction: 'REUPLOAD_REQUIRED'
      });
    }
  }

  if (!targetPath || !fs.existsSync(targetPath)) {
    const errorMsg = 'Valid BOQ file or text input is required';
    _persistEvalTrace(runId, Date.now(), 0, 1, logs, { status: 'FAILED' });
    broadcastSSE({ type: 'TASK_STARTED', task: 'EVAL_BOQ', runId });
    broadcastSSE({ type: 'LOG', text: errorMsg, stream: 'stderr', runId });
    broadcastSSE({ type: 'TASK_COMPLETED', code: 1, task: 'EVAL_BOQ', runId, durationMs: 0 });
    return res.status(400).json({ error: errorMsg });
  }

  const evalScript = path.join(PROJECT_ROOT, 'scripts', 'evaluators', 'eval_boq.js');
  const inputSha256 = safeSha256(safeReadBuffer(targetPath));
  if (req.body.inputSha256 && req.body.inputSha256 !== inputSha256) {
    return sendErrorResponse(res, 409, 'Original intake content changed. Upload or review the input again.', {
      source: 'EVALUATION_ROUTER',
      code: 'INTAKE_CHANGED',
      remediationAction: 'REUPLOAD_REQUIRED'
    });
  }

  const candidateRef = req.body.candidateReference;
  const parentRun = lookupRunByIdSafe(candidateRef?.parentRunId || req.body.parentRunId);
  const effectivePolicy = resolveEffectivePolicySafe({
    clientOffline: req.body.offline !== undefined ? req.body.offline : candidateRef?.offlineMode,
    clientOfflineMode: req.body.offlineMode,
    enableCloudValidation: req.body.enableCloudValidation,
    inheritedPolicy: parentRun?.effectivePolicy || candidateRef?.effectivePolicy || req.body?.effectivePolicy || null,
    defaultOffline: false,
    lockInheritedOffline: true
  });
  const isOffline = effectivePolicy.offline;

  if (safeIsImageFile(targetPath) && isOffline) {
    const errorMsg = 'Local-only execution is active. Image and scanned PDF OCR require cloud processing. Please provide pasted text or upload CSV/XLSX.';
    return sendErrorResponse(res, 422, errorMsg, {
      source: 'EVALUATION_ROUTER',
      status: 'OFFLINE_INPUT_REQUIRED',
      isOcrProcessed: false,
      effectivePolicy,
      remediationAction: 'Provide pasted text or upload CSV/XLSX.'
    });
  }

  const inputDescriptor = { filepath: targetPath, sha256: inputSha256, offline: isOffline, effectivePolicy };
  const publishEvaluation = event => broadcastSSE({ ...event, inputDescriptor, effectivePolicy });
  const args = [evalScript, targetPath, '--json', '--defer-rag'];
  if (safeChassisDir) args.push('--chassis', safeChassisDir);
  if (isOffline) args.push('--offline');
  if (candidateRef?.serverCount || candidateRef?.nodeCount || req.body.serverCount) {
    args.push('--server-count', String(candidateRef?.serverCount || candidateRef?.nodeCount || req.body.serverCount));
  }
  if (candidateRef?.parentRunId || req.body.parentRunId) {
    args.push('--parent-run-id', String(candidateRef?.parentRunId || req.body.parentRunId));
  }
  if (candidateRef?.digest || req.body.candidateDigest) {
    args.push('--candidate-digest', String(candidateRef?.digest || req.body.candidateDigest));
  }

  const ownedCli = process.env.PRESALES_TERMINAL_OWNER === '1';
  const proc = spawnObservedChild('eval_boq', __filename, (extraEnv) =>
    spawn('node', args, {
      cwd: PROJECT_ROOT,
      env: { ...process.env, STRUCTURED_PROGRESS: '1', DASHBOARD_EFFECTIVE_POLICY: JSON.stringify(effectivePolicy), ...extraEnv },
      ...(ownedCli ? { stdio: ['pipe', 'pipe', 'pipe', 'ipc'] } : {})
    })
  );
  if (ownedCli) proc._presalesCooperativeCancellation = true;

  const targetProduct = req.body.chassisName || candidateRef?.product || (safeChassisDir ? path.basename(safeChassisDir) : null);
  const evalStartTime = Date.now();
  _setActiveTask({ type: 'EVAL_BOQ', runId, pid: proc.pid, process: proc, startTime: evalStartTime, product: targetProduct });
  broadcastSSE({ type: 'TASK_STARTED', task: 'EVAL_BOQ', runId, product: targetProduct, effectivePolicy, inputDescriptor });
  res.status(202).json({ status: 'ACCEPTED', runId, product: targetProduct, effectivePolicy, inputDescriptor, message: 'Evaluation job started in background' });

  let stdoutBuffer = '';
  let ipcResultPayload = null;
  const lineBuffers = { stdout: '', stderr: '' };
  let completed = false;
  let lastErrorMessage = null;

  if (proc.on && typeof proc.on === 'function') {
    proc.on('message', (msg) => {
      if (msg?.type === 'EVAL_RESULT_PAYLOAD') ipcResultPayload = msg;
    });
  }

  const handleData = (data, streamType) => {
    const chunkStr = data.toString();
    if (streamType === 'stdout') stdoutBuffer += chunkStr;
    const fullStr = lineBuffers[streamType] + chunkStr;
    const lines = fullStr.split('\n');
    lineBuffers[streamType] = lines.pop() || '';
    lines.forEach(line => {
      if (!line.trim() || _isEvalTransportSentinelLine(line)) return;
      if (logs.length >= 5000) logs.shift();
      logs.push({ timestamp: new Date().toISOString(), stream: streamType, text: line });
      try {
        const parsed = JSON.parse(line);
        if (parsed.type === 'progress' || parsed.type === 'log') {
          broadcastSSE({ ...parsed, type: parsed.type.toUpperCase(), task: parsed.task || 'EVAL_BOQ', runId, stream: streamType });
          return;
        }
      } catch (_) {}
      broadcastSSE({ type: 'LOG', text: line, stream: streamType, runId });
    });
  };

  if (proc.stdout && typeof proc.stdout.on === 'function') proc.stdout.on('data', data => handleData(data, 'stdout'));
  if (proc.stderr && typeof proc.stderr.on === 'function') proc.stderr.on('data', data => handleData(data, 'stderr'));

  proc.on('error', (err) => {
    lastErrorMessage = err.message;
    broadcastSSE({ type: 'LOG', text: `Evaluator process error: ${err.message}`, stream: 'stderr', runId });
    const hasLivePid = Boolean(proc && typeof proc.pid === 'number' && proc.pid > 0);
    if (!hasLivePid && !completed) {
      completed = true;
      const cancelled = isCancellationRequested(runId);
      publishEvaluation({ type: 'EVAL_RESULT', error: cancelled ? { status: 'CANCELLED', message: 'Evaluation cancelled by user' } : err.message, runId });
      broadcastSSE({ type: 'TASK_COMPLETED', code: 1, task: 'EVAL_BOQ', runId, durationMs: 0, cancelled });
      _persistEvalTrace(runId, evalStartTime, 0, 1, logs, { product: targetProduct, status: cancelled ? 'CANCELLED' : 'FAILED' });
      releaseTaskMutex(runId, proc);
    }
  });

  proc.on('close', (code) => {
    if (completed) return;
    completed = true;

    ['stdout', 'stderr'].forEach(st => {
      if (lineBuffers[st]?.trim() && !_isEvalTransportSentinelLine(lineBuffers[st])) {
        logs.push({ timestamp: new Date().toISOString(), stream: st, text: lineBuffers[st] });
        broadcastSSE({ type: 'LOG', text: lineBuffers[st], stream: st, runId });
      }
    });

    const durationMs = Date.now() - evalStartTime;
    const parsedData = _parseEvalResultPayload(ipcResultPayload, stdoutBuffer);
    const cancelled = Boolean(isCancellationRequested(runId) || parsedData?.status === 'CANCELLED');

    _publishClosedEvalOutcome({ parsedData, cancelled, lastErrorMessage, runId, publishEvaluation });
    pruneStaleTempFiles(targetPath);
    broadcastSSE({ type: 'TASK_COMPLETED', code, task: 'EVAL_BOQ', runId, durationMs, cancelled });
    _persistEvalTrace(runId, evalStartTime, durationMs, code, logs, {
      product: targetProduct,
      status: cancelled ? 'CANCELLED' : undefined
    });
    releaseTaskMutex(runId, proc);
  });
});

// ── Export Corrected BOQ (Server-Owned Candidate & Cryptographic Gate) ───────
function _hasDiagnosticOverride(req) {
  const b = req.body || {};
  const q = req.query || {};
  return b.diagnostic !== undefined || b.isDiagnostic !== undefined || b.allowDiagnostic !== undefined ||
    q.diagnostic !== undefined || q.isDiagnostic !== undefined || q.allowDiagnostic !== undefined;
}

function _normalizeExportProductKey(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\b(hpe|proliant|synergy|alletra|storefabric|storeever|cray|cto|server|node|frame|enclosure)\b/gi, ' ')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/(?:_(?:8sff|24sff|8lff|12lff|edsff|sff|lff|nhp|rack|module))+$/i, '')
    .replace(/^_+|_+$/g, '');
}

function _isMatchingExportProduct(requestedChassis, storedTop, storedEval, serverRun) {
  const reqNorm = _normalizeExportProductKey(requestedChassis);
  if (!reqNorm || reqNorm === 'unknown') return true;
  const candidates = [
    storedEval?.chassis,
    storedEval?.chassisVariant,
    storedEval?.model,
    storedTop?.chassisPrefix,
    storedTop?.chassisDir ? path.basename(storedTop.chassisDir) : null,
    serverRun?.product
  ].filter(Boolean);
  if (candidates.length === 0) return true;
  return candidates.some(c => {
    const norm = _normalizeExportProductKey(c);
    return !norm || norm === 'unknown' || norm === reqNorm;
  });
}

function _resolveServerRunForExport(requestedRunId) {
  if (!requestedRunId || typeof requestedRunId !== 'string') return null;
  const { getRunSnapshot } = require('../services/taskManager.cjs');
  const { getRunById } = require('../services/runState.cjs');
  const direct = typeof getRunById === 'function' ? getRunById(requestedRunId) : null;
  if (direct) return direct;
  const snap = getRunSnapshot();
  if (snap.latestResult?.runId === requestedRunId) return snap.latestResult;
  return null;
}

function _extractStoredEvalFromRun(serverRun) {
  const routed = serverRun?.queryResult?.data?.result;
  const routedEvaluation = routed?.evalResults || routed?.conflictGraph ? routed : routed?.evaluatedSolution || routed?.evaluation;
  const top = serverRun?.result?.data || serverRun?.data || serverRun?.result || routedEvaluation || null;
  if (!top || typeof top !== 'object') return { top: null, evalObj: null };
  const inner = top.evalResults && typeof top.evalResults === 'object' ? top.evalResults : top;
  return { top, evalObj: inner };
}

function _getSavedClicSelection(runId, rawRank) {
  const { buildSavedClicCandidate, clicError } = require('../../scripts/lib/boq/saved_clic_candidate.js');
  const { isServerOffline } = require('../../scripts/lib/system/policy_resolver.js');
  const serverRun = _resolveServerRunForExport(runId);
  if (!serverRun) throw clicError('RUN_NOT_FOUND', 'The saved evaluation run was not found.', 404);
  const { top, evalObj } = _extractStoredEvalFromRun(serverRun);
  if (!evalObj || ['RUNNING', 'CANCELLED', 'INTERRUPTED'].includes(serverRun.status) ||
      evalObj.isContractInvalid || top?.isContractInvalid) {
    throw clicError('CANDIDATE_MISSING', 'Select a completed evaluation run with a saved candidate.');
  }
  let rank;
  try { rank = _parseStrictRankTier(rawRank); }
  catch (error) { throw clicError('INVALID_RANK', error.message, 422); }
  const selected = _getRankedSolutions(evalObj, { allowRawFallback: false, preferRankedList: true }).find(entry => Number(entry.rank) === rank);
  if (!selected) throw clicError('UNSUPPORTED_RANK', 'This rank is absent from the saved evaluation.', 422);
  const dependencyStates = [top?.dependencyInvalidation, evalObj.dependencyInvalidation, catalogEvidenceBoundary(evalObj.catalogEvidence)].map(dependencyAcceptanceState);
  if (dependencyStates.some(state => state === 'STALE_INVALIDATED' || state === 'UNKNOWN')) {
    throw clicError('CLIC_DEPENDENCIES_STALE', 'Re-evaluate the candidate against the current catalog before validating it in OCA.');
  }
  const offline = isServerOffline() || [serverRun, top, evalObj].some(data => data?.offlineMode === true || data?.effectivePolicy?.offline === true);
  return { candidate: buildSavedClicCandidate({ runId, rank, evaluation: evalObj, candidate: selected }), offline };
}

function _sendClicError(res, error, runId) {
  const known = typeof error.status === 'number';
  const busy = error.message?.startsWith('WORKFLOW_BUSY');
  return sendErrorResponse(res, busy ? 409 : known ? error.status : 500,
    busy ? 'Another CLIC validation is already running.' : known ? error.message : 'Could not complete the saved candidate validation.',
    { source: 'SAVED_CANDIDATE_CLIC', code: busy ? 'CLIC_WORKFLOW_BUSY' : error.code,
      context: error.details, runId });
}

router.get('/runs/:runId/clic/:rank', (req, res) => {
  try {
    const { candidate, offline } = _getSavedClicSelection(req.params.runId, req.params.rank);
    const { candidateClicStatus } = require('../services/candidateClic.cjs');
    return res.json({ ...candidateClicStatus(candidate), offline, configurationName: candidate.configurationName,
      baseSku: candidate.baseSku, chassis: candidate.chassis, manifestSha256: candidate.manifestSha256 });
  } catch (error) { return _sendClicError(res, error, req.params.runId); }
});

router.get('/runs/:runId/clic/:rank/import-workbook', (req, res) => {
  try {
    const { candidate } = _getSavedClicSelection(req.params.runId, req.params.rank);
    const XLSX = require('xlsx-js-style');
    const workbook = XLSX.utils.book_new();
    const rows = [['Product #', 'Product Description', 'Qty', 'Config Name'],
      ...candidate.rows.map(row => [row.portalSku, row.description, row.quantity, candidate.configurationName])];
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'OCA Import BOM');
    res.attachment(`OCA-validation-rank-${candidate.rank}.xlsx`);
    return res.send(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }));
  } catch (error) { return _sendClicError(res, error, req.params.runId); }
});

router.post('/runs/:runId/clic/:rank', async (req, res) => {
  const { runId, rank } = req.params;
  const { parseUcid, clicError } = require('../../scripts/lib/boq/saved_clic_candidate.js');
  const { validateSavedCandidate } = require('../services/candidateClic.cjs');
  let jobId;
  let code = 1;
  const abortController = new AbortController();
  try {
    const { candidate, offline } = _getSavedClicSelection(runId, rank);
    if (offline) throw clicError('CLIC_OFFLINE_BLOCKED', 'Live CLIC is unavailable for this local-only evaluation.');
    const ucid = parseUcid(req.body?.ucid);
    if (isTaskRunning()) throw clicError('CLIC_WORKFLOW_BUSY', 'Wait for the active dashboard workflow to finish.');
    jobId = `clic_${crypto.randomUUID()}`;
    _setActiveTask({ type: 'CLIC_VALIDATION', runId: jobId, abortController, startTime: Date.now(), product: candidate.chassis });
    broadcastSSE({ type: 'TASK_STARTED', task: 'CLIC_VALIDATION', runId: jobId, product: candidate.chassis });
    const result = await validateSavedCandidate(candidate, ucid, { signal: abortController.signal });
    code = 0;
    return res.json({ ...result, runId, rank: candidate.rank });
  } catch (error) { return _sendClicError(res, error, runId); }
  finally {
    if (jobId) {
      broadcastSSE({ type: 'TASK_COMPLETED', task: 'CLIC_VALIDATION', runId: jobId, code, cancelled: abortController.signal.aborted });
      releaseTaskMutex(jobId);
    }
  }
});

function _normalizeItemSignatureList(items) {
  if (!Array.isArray(items)) return [];
  return items
    .map(it => ({
      sku: String(it?.sku || it?.['Product #'] || '').trim().toUpperCase(),
      qty: Number(it?.quantity ?? it?.qty ?? 1)
    }))
    .filter(it => it.sku);
}

function _clientItemsDiffer(reqBody, clientEval, tier, storedCandidate) {
  const storedItems = _normalizeItemSignatureList(storedCandidate?.skuPartsList || storedCandidate?.skuList || []);
  const storedJson = JSON.stringify(storedItems);

  if (Array.isArray(reqBody.items) && reqBody.items.length > 0) {
    if (JSON.stringify(_normalizeItemSignatureList(reqBody.items)) !== storedJson) {
      return 'Requested items/quantities differ from stored candidate BOM';
    }
  }

  const clientSolutions = clientEval?.conflictGraph?.rankedSolutions || clientEval?.rankedSolutions || clientEval?.conflictGraph?.recommendedSolutions || [];
  const clientCandidate = Array.isArray(clientSolutions) ? clientSolutions.find(s => Number(s?.rank) === tier) : null;
  if (clientCandidate) {
    const clientItems = _normalizeItemSignatureList(clientCandidate.skuPartsList || clientCandidate.skuList || []);
    if (clientItems.length > 0 && JSON.stringify(clientItems) !== storedJson) {
      return 'Submitted candidate manifest differs from stored candidate BOM';
    }
  }
  return null;
}

function _verifyStoredDeliveryAuth(reqBody, storedTop, storedEval, storedProduct, tier, storedCandidate) {
  if (storedEval.isContractInvalid === true || storedTop?.isContractInvalid === true || storedEval.customerDisposition === 'DELIVERY_BLOCKED_UNBUILDABLE') {
    return { status: 422, code: 'CANDIDATE_BLOCKED', error: 'Export blocked: Candidate configuration is blocked or invalid' };
  }
  if (storedCandidate?.physicalMathClean === false) {
    return { status: 422, code: 'CANDIDATE_BLOCKED', error: `Export blocked: Strategy Rank ${tier} failed physical math checks` };
  }
  const acceptanceGate = storedEval.acceptanceGate || storedTop?.acceptanceGate;
  if (acceptanceGate?.isValid !== true) {
    const detail = storedEval.deliveryAuthError || acceptanceGate?.blockers?.map(b => b.detail || b.name || b.id).join('; ') || 'Pre-presentation acceptance gate did not pass';
    return { status: 403, code: 'DELIVERY_NOT_AUTHORIZED', error: `Export blocked: ${detail}` };
  }

  const storedAuth = storedEval.deliveryAuthorization || storedTop?.deliveryAuthorization || null;
  const authChassis = storedAuth?.chassisKey || storedEval.chassis || storedProduct;
  const fingerprint = deliveryFingerprint(storedEval);
  if (!verifyDeliveryAuthorization(storedAuth, fingerprint, { chassisKey: authChassis, profile: 'BOQ_EVALUATION' })) {
    return { status: 403, code: 'DELIVERY_NOT_AUTHORIZED', error: 'Export blocked: Stored DeliveryAuthorization is missing, expired, or failed cryptographic verification against the current candidate manifest' };
  }

  if (reqBody.deliveryAuthorization) {
    const reqAuth = reqBody.deliveryAuthorization;
    if (reqAuth.token !== storedAuth.token || reqAuth.signature !== storedAuth.signature) {
      return { status: 403, code: 'DELIVERY_NOT_AUTHORIZED', error: 'Export blocked: Submitted deliveryAuthorization does not match server-held run authorization' };
    }
  }
  return { ok: true, storedAuth, authChassis, tier };
}

function _getLiveClicExport(runId, tier, required) {
  const { readRecord, currentCandidateReceipt } = require('../services/candidateClic.cjs');
  if (!required && !readRecord(runId, tier)) return null;
  const { candidate } = _getSavedClicSelection(runId, tier);
  return { candidate, receipt: currentCandidateReceipt(candidate, { required: true }) };
}

function _getRenewableClicAuth(authCheck, evaluation, top, body) {
  if (authCheck.ok || authCheck.code === 'CANDIDATE_BLOCKED') return authCheck;
  const { verifyExpiredDeliveryAuthorization } = require('../../scripts/lib/contracts/workflow_contract.js');
  const gate = evaluation.acceptanceGate || top?.acceptanceGate;
  const previous = evaluation.deliveryAuthorization || top?.deliveryAuthorization;
  if (gate?.isValid !== true || !previous || body.deliveryAuthorization) return authCheck;
  const { chassisKey } = previous;
  const renewable = verifyExpiredDeliveryAuthorization(previous, deliveryFingerprint(evaluation), { chassisKey, profile: 'BOQ_EVALUATION' });
  return renewable ? { ok: true, authChassis: chassisKey } : authCheck;
}

function _resolveEvalCatalogContext(evaluation, top, fallbackChassis) {
  let targetDir = top?.chassisDir || evaluation?.chassisDir || evaluation?.targetDir || null;
  if (!targetDir && fallbackChassis) {
    try { targetDir = resolveChassisDirectory(fallbackChassis); } catch (_) { targetDir = null; }
  }
  let catalogData = top?.catalogData || evaluation?.catalogData || evaluation?.chassisInfo?.catalogData || null;
  if (!catalogData && targetDir && fs.existsSync(targetDir)) {
    const prefix = path.basename(targetDir);
    const catalogPath = path.join(targetDir, `${prefix}_Catalog.json`);
    if (fs.existsSync(catalogPath)) {
      try { catalogData = JSON.parse(fs.readFileSync(catalogPath, 'utf-8')); } catch (_) {}
    }
  }
  return { targetDir, catalogData };
}

function _recomputePostClicGate(bound, evaluation, top, candidate, currentAuth, body) {
  if (currentAuth.ok) {
    return { ok: true, acceptanceGate: evaluation.acceptanceGate || top?.acceptanceGate, authChassis: currentAuth.authChassis };
  }
  const previous = evaluation.deliveryAuthorization || top?.deliveryAuthorization;
  if (currentAuth.code !== 'DELIVERY_NOT_AUTHORIZED' || previous || body.deliveryAuthorization) {
    return { ok: false, failure: currentAuth };
  }
  const { verifyPrePresentationAcceptance } = require('../../scripts/lib/boq/bom_verifier.js');
  const { targetDir, catalogData } = _resolveEvalCatalogContext(evaluation, top, candidate.chassis);
  const recomputedGate = verifyPrePresentationAcceptance(bound, 'BOQ_EVALUATION', { targetDir, catalogData });
  if (!recomputedGate?.isValid) {
    return { ok: false, failure: currentAuth };
  }
  const authChassis = evaluation.chassis || top?.chassisPrefix || (targetDir ? path.basename(targetDir) : '') || candidate.chassis;
  return { ok: true, acceptanceGate: recomputedGate, authChassis };
}

function _bindClicDelivery(evaluation, top, storedCandidate, live, authCheck, body) {
  const currentAuth = _getRenewableClicAuth(authCheck, evaluation, top, body);
  if (!currentAuth.ok && currentAuth.code === 'CANDIDATE_BLOCKED') return currentAuth;
  const { receipt, candidate } = live;
  const { issueDeliveryAuthorization } = require('../../scripts/lib/contracts/workflow_contract.js');
  const scope = { chassis: candidate.chassis, baseSku: candidate.baseSku, configurationName: candidate.configurationName,
    configurationId: receipt.configurationId, selectors: candidate.selectors, serverCount: candidate.serverCount };
  const boundRank = { ...storedCandidate, portalValidationStatus: receipt.status, portalReceipt: receipt, clicReadbackScope: scope };
  // The customer writer receives only the authorized rank. No sibling rank
  // inherits vendor acceptance from the selected candidate's receipt.
  const boundDraft = { ...evaluation, rankedSolutions: [boundRank],
    conflictGraph: { ...evaluation.conflictGraph, rankedSolutions: [boundRank], recommendedSolutions: [boundRank] } };
  const resolved = _recomputePostClicGate(boundDraft, evaluation, top, candidate, currentAuth, body);
  if (!resolved.ok) return resolved.failure;
  const bound = { ...boundDraft, acceptanceGate: resolved.acceptanceGate };
  const authChassis = resolved.authChassis;
  const storedAuth = issueDeliveryAuthorization({ manifestFingerprint: deliveryFingerprint(bound), chassisKey: authChassis,
    acceptanceDecision: { isApproved: true, profile: 'BOQ_EVALUATION' } });
  const portalEvidence = { ...scope, portalValidationStatus: receipt.status, portalReceipt: receipt,
    items: candidate.rows.map(row => ({ sku: row.sku, quantity: row.quantity, quantityScope: 'global' })) };
  return { ok: true, authChassis, storedAuth, portalEvidence, evaluation: { ...bound, deliveryAuthorization: storedAuth } };
}

function _buildCandidateAndWorkbookDigests(requestedRunId, authChassis, tier, candidateItems, exportPath) {
  const manifestPayload = {
    runId: requestedRunId,
    product: authChassis,
    rank: tier,
    items: candidateItems.map(it => ({
      sku: String(it.sku || it['Product #'] || '').trim(),
      qty: Number(it.quantity ?? it.qty ?? 1)
    }))
  };
  const candidateSha256 = crypto.createHash('sha256').update(JSON.stringify(manifestPayload)).digest('hex');
  const workbookSha256 = crypto.createHash('sha256').update(fs.readFileSync(exportPath)).digest('hex');
  return { candidateSha256, workbookSha256 };
}

router.post(['/export-boq', '/export-boq-xlsx'], (req, res) => {
  const body = req.body || {};
  if (_hasDiagnosticOverride(req)) {
    return sendErrorResponse(res, 400, 'Diagnostic export overrides are prohibited on customer export endpoints', { source: 'EVALUATION_ROUTER', code: 'DIAGNOSTIC_OVERRIDE_REJECTED' });
  }

  const clientPayload = body.evalResults && typeof body.evalResults === 'object' ? body.evalResults : {};
  const actualClientEval = clientPayload.evalResults || clientPayload.data?.evalResults || clientPayload;
  if (
    clientPayload.isContractInvalid === true ||
    clientPayload.data?.isContractInvalid === true ||
    actualClientEval.isContractInvalid === true ||
    clientPayload.status === 'SCHEMA_INVALID' ||
    actualClientEval.customerDisposition === 'DELIVERY_BLOCKED_UNBUILDABLE'
  ) {
    return sendErrorResponse(res, 422, 'Cannot export BOQ: Evaluator output failed schema contract validation or delivery authorization', { source: 'EVALUATION_ROUTER', code: 'SCHEMA_INVALID' });
  }

  const rawRank = body.rankTier !== undefined ? body.rankTier : body.rank;
  let tier;
  try {
    tier = _parseStrictRankTier(rawRank);
  } catch (rankErr) {
    return sendErrorResponse(res, 422, rankErr.message, { source: 'EVALUATION_ROUTER', code: 'INVALID_RANK' });
  }

  const requestedRunId = body.runId || clientPayload.runId || actualClientEval.runId || null;
  const serverRun = _resolveServerRunForExport(requestedRunId);
  if (!serverRun) {
    return sendErrorResponse(res, 404, 'Export blocked: Server-held evaluation run not found. Re-evaluate the BOQ before customer export.', { source: 'EVALUATION_ROUTER', code: 'RUN_NOT_FOUND', runId: requestedRunId });
  }

  const { top: storedTop, evalObj: storedEval } = _extractStoredEvalFromRun(serverRun);
  if (!storedEval) {
    return sendErrorResponse(res, 409, 'Export blocked: Stored run has no completed evaluation candidate', { source: 'EVALUATION_ROUTER', code: 'CANDIDATE_MISSING', runId: requestedRunId });
  }

  const dependencyStates = [storedTop?.dependencyInvalidation, storedEval.dependencyInvalidation,
    catalogEvidenceBoundary(storedEval.catalogEvidence)].map(dependencyAcceptanceState);
  if (dependencyStates.includes('STALE_INVALIDATED')) {
    return sendErrorResponse(
      res,
      409,
      'Export blocked: Evaluation dependencies are stale or invalidated. Re-evaluate the BOQ before customer export.',
      { source: 'EVALUATION_ROUTER', code: 'STALE_INVALIDATED_DEPENDENCY', runId: requestedRunId }
    );
  }
  if (dependencyStates.includes('UNKNOWN')) {
    return sendErrorResponse(res, 409, 'Export blocked: Evaluation dependency validity is unconfirmed. Re-evaluate the BOQ before customer export.', {
      source: 'EVALUATION_ROUTER', code: 'UNKNOWN_DEPENDENCY', runId: requestedRunId
    });
  }

  const storedProduct = storedEval.chassis || storedTop?.chassisPrefix || (storedTop?.chassisDir ? path.basename(storedTop.chassisDir) : '') || serverRun.product || 'unknown';
  const requestedChassis = body.chassisId || actualClientEval.chassis || actualClientEval.chassisVariant || actualClientEval.model || '';
  if (!_isMatchingExportProduct(requestedChassis, storedTop, storedEval, serverRun)) {
    return sendErrorResponse(res, 409, `Product mismatch: Export requested for ${requestedChassis} but evaluation run ${requestedRunId} belongs to ${storedProduct}`, { source: 'EVALUATION_ROUTER', code: 'PRODUCT_MISMATCH', runId: requestedRunId });
  }

  const storedSolutions = _getRankedSolutions(storedEval, { allowRawFallback: false, preferRankedList: true, diagnostic: false });
  const storedCandidate = storedSolutions.find(s => Number(s?.rank) === tier) || null;
  if (!storedCandidate) {
    return sendErrorResponse(res, 422, `Cannot export BOQ: Strategy Rank ${tier} does not exist in stored evaluation results`, { source: 'EVALUATION_ROUTER', code: 'UNSUPPORTED_RANK', runId: requestedRunId });
  }

  const candidateItems = storedCandidate.skuPartsList || storedCandidate.skuList || [];
  if (candidateItems.length === 0) {
    return sendErrorResponse(res, 422, `Cannot export BOQ: Strategy Rank ${tier} has no candidate items`, { source: 'EVALUATION_ROUTER', code: 'CANDIDATE_EMPTY', runId: requestedRunId });
  }

  const mismatchReason = _clientItemsDiffer(body, actualClientEval, tier, storedCandidate);
  if (mismatchReason) {
    return sendErrorResponse(res, 409, `Candidate mismatch: ${mismatchReason}`, { source: 'EVALUATION_ROUTER', code: 'CANDIDATE_MISMATCH', runId: requestedRunId });
  }

  let authCheck = _verifyStoredDeliveryAuth(body, storedTop, storedEval, storedProduct, tier, storedCandidate);
  let live;
  try {
    live = _getLiveClicExport(requestedRunId, tier, body.requireLiveClic === true);
    if (live) authCheck = _bindClicDelivery(storedEval, storedTop, storedCandidate, live, authCheck, body);
  } catch (error) {
    return _sendClicError(res, error, requestedRunId);
  }
  if (!authCheck.ok) {
    return sendErrorResponse(res, authCheck.status, authCheck.error, { source: 'EVALUATION_ROUTER', code: authCheck.code, runId: requestedRunId });
  }

  const timestamp = Date.now();
  const exportDir = path.join(OUTPUTS_DIR, 'temp', 'exports');
  if (!fs.existsSync(exportDir)) fs.mkdirSync(exportDir, { recursive: true });
  const cleanChassisId = String(authCheck.authChassis).replace(/[^a-zA-Z0-9_-]/g, '_');
  const exportFilename = `corrected_boq_rank${tier}_${cleanChassisId}_${timestamp}.xlsx`;
  const exportPath = path.join(exportDir, exportFilename);

  try {
    generateProfessionalBOQ(authCheck.evaluation || storedEval, exportPath, authCheck.authChassis, tier, {
      diagnostic: false,
      chassisKey: authCheck.authChassis,
      profile: 'BOQ_EVALUATION'
    });
  } catch (err) {
    return sendErrorResponse(res, 403, `Export blocked: ${err.message}`, { source: 'EVALUATION_ROUTER', code: 'EXPORT_GENERATION_BLOCKED', runId: requestedRunId });
  }

  const { candidateSha256, workbookSha256 } = _buildCandidateAndWorkbookDigests(requestedRunId, authCheck.authChassis, tier, candidateItems, exportPath);
  const reviewState = _resolveExportDocumentReviewState(storedEval, storedTop);
  const combinedProjectionInput = _combineStoredProjectionInput(storedTop, authCheck.evaluation || storedEval);
  const solutionIntelligence = _projectDecisionSafe(combinedProjectionInput, { rankPortalEvidence: authCheck.portalEvidence });
  const evidenceState = {
    vendorAcceptance: live?.receipt.status || storedEval.portalValidationStatus || storedTop?.portalValidationStatus || 'PORTAL_VALIDATION_PENDING',
    ...(live ? { ucid: live.receipt.configurationId, clicManifestSha256: live.receipt.manifestSha256, clicCapturedAt: live.receipt.capturedAt } : {}),
    candidateDocumentReview: reviewState,
    deliveryAuthorization: 'AUTHORIZED',
    deliveryTokenPrefix: String(authCheck.storedAuth.token).slice(0, 22)
  };

  const historyExportsDir = path.join(OUTPUTS_DIR, 'history', 'exports');
  if (!fs.existsSync(historyExportsDir)) fs.mkdirSync(historyExportsDir, { recursive: true });
  const metadata = {
    id: `${timestamp}-${tier}`,
    filename: exportFilename,
    chassisId: authCheck.authChassis,
    product: storedProduct,
    rank: tier,
    solutionName: storedCandidate.name || 'N/A',
    estimatedCostUsd: storedCandidate.estimatedCostUsd ?? null,
    pricingComplete: storedCandidate.pricingComplete ?? null,
    runId: requestedRunId,
    isDiagnostic: false,
    candidateSha256,
    workbookSha256,
    evidenceState,
    downloadPath: `/artifacts/temp/exports/${exportFilename}`,
    exportedAt: new Date(timestamp).toISOString()
  };
  try {
    safeWriteJsonAtomic(path.join(historyExportsDir, `${timestamp}-${tier}.json`), metadata);
  } catch (e) {
    console.warn('[EVALUATION_ROUTER] Failed to persist export metadata:', e?.message);
  }
  try { telemetryLib.recordExportTelemetry(metadata); } catch (_) {}
  return res.json({
    success: true,
    message: `Rank ${tier} corrected BOQ Excel exported`,
    filename: exportFilename,
    runId: requestedRunId,
    chassisId: authCheck.authChassis,
    rank: tier,
    downloadPath: metadata.downloadPath,
    exportedAt: metadata.exportedAt,
    candidateSha256,
    workbookSha256,
    evidenceState,
    ...(solutionIntelligence ? { solutionIntelligence } : {})
  });
});

// ── Isolated Internal Diagnostic Export (Excluded from Customer History) ───────
router.post('/export-boq-diagnostic', (req, res) => {
  const body = req.body || {};
  const rawRank = body.rankTier !== undefined ? body.rankTier : body.rank;
  let tier;
  try {
    tier = _parseStrictRankTier(rawRank);
  } catch (rankErr) {
    return sendErrorResponse(res, 422, rankErr.message, { source: 'EVALUATION_ROUTER', code: 'INVALID_RANK' });
  }

  let targetEval = body.evalResults ? (body.evalResults.evalResults || body.evalResults.data?.evalResults || body.evalResults) : null;
  if (!targetEval && body.runId) {
    const serverRun = _resolveServerRunForExport(body.runId);
    targetEval = _extractStoredEvalFromRun(serverRun).evalObj;
  }
  if (!targetEval || typeof targetEval !== 'object') {
    return sendErrorResponse(res, 400, 'evalResults or runId payload is required for diagnostic export', { source: 'EVALUATION_ROUTER' });
  }

  const targetChassis = body.chassisId || targetEval.chassis || targetEval.chassisVariant || targetEval.model || 'unknown';
  const diagDir = path.join(OUTPUTS_DIR, 'temp', 'diagnostic_exports');
  if (!fs.existsSync(diagDir)) fs.mkdirSync(diagDir, { recursive: true });
  const timestamp = Date.now();
  const cleanChassisId = String(targetChassis).replace(/[^a-zA-Z0-9_-]/g, '_');
  const exportFilename = `INTERNAL_DIAGNOSTIC_rank${tier}_${cleanChassisId}_${timestamp}.xlsx`;
  const exportPath = path.join(diagDir, exportFilename);

  try {
    generateProfessionalBOQ(targetEval, exportPath, targetChassis, tier, { diagnostic: true });
  } catch (err) {
    return sendErrorResponse(res, 422, `Diagnostic export failed: ${err.message}`, { source: 'EVALUATION_ROUTER', code: 'DIAGNOSTIC_EXPORT_FAILED' });
  }

  return res.json({
    success: true,
    diagnostic: true,
    message: `Rank ${tier} internal diagnostic workbook generated (excluded from customer export history)`,
    filename: exportFilename,
    rank: tier,
    chassisId: targetChassis,
    downloadPath: `/artifacts/temp/diagnostic_exports/${exportFilename}`,
    exportedAt: new Date(timestamp).toISOString()
  });
});

// ── Audit Catalog ─────────────────────────────────────────────────────────────
router.post('/audit-catalog', (req, res) => {
  const { xlsxPath } = req.body;
  if (!xlsxPath) return sendErrorResponse(res, 400, 'xlsxPath required', { source: 'EVALUATION_ROUTER' });
  let fullXlsxPath;
  try { fullXlsxPath = assertSafePath(xlsxPath.replace(/^\/artifacts\//, '')); } catch (err) { return sendErrorResponse(res, 403, err, { source: 'EVALUATION_ROUTER' }); }
  const verifyScript = path.join(PROJECT_ROOT, 'tests', 'integration', 'verify_excel_tally.js');
  execFile('node', [verifyScript, fullXlsxPath, '--json'], (err, stdout) => {
    try { res.json(JSON.parse(stdout)); } catch (_) { res.json({ passed: false, error: err?.message || 'Audit output unparseable', raw: stdout }); }
  });
});

// ── Recompute Strategy Matrix with Grounded RAG ──────────────────────────────
function resolveRecomputeProduct(evalData, requestedDirectory) {
  const directory = evalData.chassisDir || evalData.evalResults?.chassisDir;
  const expected = assertSafePath(resolveChassisDirectory(directory));
  if (requestedDirectory && assertSafePath(resolveChassisDirectory(requestedDirectory)) !== expected) {
    const error = new Error('Product does not match the stored evaluation');
    error.status = 409;
    throw error;
  }
  return expected;
}

async function _runPostRecomputeEphemeralValidation(updatedData, safeChassisDir) {
  const { validateSolutionWithEphemeralSource } = require('../../scripts/lib/sync/nlm_solution_source_validator.js');
  const { verifyPrePresentationAcceptance } = require('../../scripts/lib/boq/bom_verifier.js');
  const { issueDeliveryAuthorization } = require('../../scripts/lib/contracts/workflow_contract.js');
  const targetEval = updatedData.evalResults || updatedData;
  const chassisName = path.basename(safeChassisDir || '') || targetEval.chassis || updatedData.chassis;
  if (!targetEval.ephemeralSourceValidation) {
    try {
      const ephResult = await validateSolutionWithEphemeralSource(targetEval, { targetDir: safeChassisDir, chassisName, isMock: false });
      if (ephResult) {
        const dc = { status: ephResult.doubleCheckVerdict || 'DOUBLE_CHECK_PASSED', verdict: ephResult.doubleCheckVerdict,
          sourceId: ephResult.sourceId, citationsCount: (ephResult.citations || []).length, extractedDeltasCount: (ephResult.extractedDeltas || []).length };
        updatedData = { ...updatedData, ephemeralSourceValidation: ephResult, solutionDoubleCheck: dc,
          evalResults: { ...targetEval, ephemeralSourceValidation: ephResult, solutionDoubleCheck: dc } };
      }
    } catch (_) {}
  }
  const inner = updatedData.evalResults || updatedData;
  const { catalogData } = _resolveEvalCatalogContext(inner, updatedData, chassisName);
  const acceptance = verifyPrePresentationAcceptance(inner, 'BOQ_EVALUATION', { targetDir: safeChassisDir, catalogData });
  const fp = deliveryFingerprint(inner);
  const auth = acceptance.isValid ? issueDeliveryAuthorization({ manifestFingerprint: fp, chassisKey: chassisName, acceptanceDecision: { isApproved: true, profile: 'BOQ_EVALUATION' } }) : null;
  const nextInner = { ...inner, acceptanceGate: acceptance, manifestFingerprint: fp, deliveryAuthorization: auth };
  return { ...updatedData, acceptanceGate: acceptance, manifestFingerprint: fp, deliveryAuthorization: auth, evalResults: nextInner };
}

router.post('/recompute-matrix', asyncHandler(async (req, res) => {
  const { getRunSnapshot } = require('../services/taskManager.cjs');
  const { ragResult, chassisDir, runId } = req.body;
  const snapshot = getRunSnapshot();
  const stored = snapshot.latestResult;
  if (snapshot.activeTask?.task === 'EVAL_BOQ' && snapshot.activeTask.runId !== runId) {
    return sendErrorResponse(res, 409, 'A newer evaluation is running', { source: 'EVALUATION_ROUTER' });
  }
  if (!runId || stored?.runId !== runId || !stored.data) {
    return sendErrorResponse(res, 409, 'Recompute requires the current server-held evaluation run', { source: 'EVALUATION_ROUTER' });
  }
  const evalData = stored.data;
  const runRecord = lookupRunByIdSafe(runId);
  const offlineLocked = isServerOffline() ||
    runRecord?.effectivePolicy?.offline === true ||
    runRecord?.inputDescriptor?.offline === true ||
    stored?.effectivePolicy?.offline === true ||
    stored?.inputDescriptor?.offline === true ||
    evalData?.effectivePolicy?.offline === true ||
    evalData?.evalResults?.offlineMode === true ||
    evalData?.offlineMode === true;
  if (offlineLocked) {
    return sendErrorResponse(res, 409, 'Local-only run: deferred cloud recomputation is prohibited', { source: 'EVALUATION_ROUTER', runId });
  }
  if (!evalData || !ragResult) {
    return sendErrorResponse(res, 400, 'evalData and ragResult payloads are required', { source: 'EVALUATION_ROUTER' });
  }
  const { recomputeStrategyMatrixWithRag } = require('../../scripts/evaluators/eval_boq.js');
  let safeChassisDir;
  try { safeChassisDir = resolveRecomputeProduct(evalData, chassisDir); }
  catch (err) { return sendErrorResponse(res, err.status || 403, err, { source: 'EVALUATION_ROUTER' }); }
  let nextData = recomputeStrategyMatrixWithRag(evalData, ragResult, safeChassisDir);
  if (ragResult.isCloudGrounded === true) {
    nextData = await _runPostRecomputeEphemeralValidation(nextData, safeChassisDir);
  }
  const updatedData = _withSolutionIntelligence(nextData);
  broadcastSSE({ type: 'EVAL_RESULT_UPDATED', data: updatedData, runId, inputDescriptor: stored.inputDescriptor });
  res.json({ success: true, data: updatedData });
}));

// ── Telemetry ─────────────────────────────────────────────────────────────────
router.get('/telemetry', (req, res) => {
  const { summarizeCatalogProbes } = require('../../scripts/lib/catalog/catalog_probe_queue.js');
  const { getQuarantinedDeltas } = require('../../scripts/lib/feedback/quarantined_deltas.js');
  const { buildReasoningAnalyticsSnapshot } = require('../../scripts/lib/system/reasoning_analytics_engine.js');
  const pendingRuleObservations = getQuarantinedDeltas()
    .filter(delta => (delta.governanceStatus || delta.status) === 'QUARANTINED')
    .map(({ errorType, chassis, affectedSku }) => ({ errorType, chassis, affectedSku, governanceStatus: 'QUARANTINED' }));
  let reasoningAnalytics = null;
  try {
    reasoningAnalytics = buildReasoningAnalyticsSnapshot({ historyDir: HISTORY_DIR });
  } catch (_) {}
  res.json({
    ...telemetryLib.loadTelemetry(),
    pendingRuleObservations,
    catalogProbeQueue: summarizeCatalogProbes(),
    reasoningAnalytics
  });
});

router.get('/reasoning-analytics', (req, res) => {
  try {
    const { buildReasoningAnalyticsSnapshot } = require('../../scripts/lib/system/reasoning_analytics_engine.js');
    res.json({ status: 'SUCCESS', ...buildReasoningAnalyticsSnapshot({ historyDir: HISTORY_DIR }) });
  } catch (err) {
    sendErrorResponse(res, 500, err, { source: 'EVALUATION_ROUTER' });
  }
});

// ── Decision Traces (GAP 7) ───────────────────────────────────────────────────
router.get('/decision-traces', (req, res) => {
  try {
    const { loadHistoricalDecisionTraces } = require('../../scripts/lib/conflict/decision_trace.js');
    const traces = loadHistoricalDecisionTraces(HISTORY_DIR);
    res.json(traces);
  } catch (err) {
    sendErrorResponse(res, 500, err, { source: 'EVALUATION_ROUTER' });
  }
});

// ── Presales Intent Query Router ──────────────────────────────────────────────
function resolveQueryContext(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Query context must be an object');
  const context = { ...input };
  const parentRun = lookupRunByIdSafe(context.parentRunId || context.runId);
  const priorPricing = lookupRunByIdSafe(context.priorPriceDriftRunId)?.queryResult?.data;
  context.previousPriceDriftScope = priorPricing?.cancellationRequested ? null : priorPricing?.result?.priceDriftScope;
  delete context.availableCatalogs;
  const effectivePolicy = resolveEffectivePolicySafe({
    clientOffline: context.offline,
    clientOfflineMode: context.offlineMode,
    enableCloudValidation: context.enableCloudValidation,
    inheritedPolicy: context.effectivePolicy || parentRun?.effectivePolicy || null,
    defaultOffline: false,
    lockInheritedOffline: true
  });
  context.effectivePolicy = effectivePolicy;
  context.offlineMode = effectivePolicy.offline;
  context.offline = effectivePolicy.offline;
  context.enableCloudValidation = effectivePolicy.offline ? false : true;
  for (const key of ['filePath', 'file', 'secondaryFilePath', 'vendorFilePath', 'customerFilePath']) {
    if (context[key]) context[key] = assertSafePath(context[key]);
  }
  if (context.chassisDir) context.chassisDir = assertSafePath(resolveChassisDirectory(context.chassisDir));
  return context;
}

async function _runRoutedPresalesAttempt(query, context, resume = null) {
  const { executeNewPresalesQuery } = require('../services/presalesCheckpoint.cjs');
  const { executeRoutedQuery } = require('../../scripts/evaluators/route_query.js');
  const { runId } = context;
  if (isTaskRunning()) throw Object.assign(new Error('Another workflow is currently running'), { status: 409 });
  const startTime = Date.now();
  const abortController = new AbortController();
  const product = context.chassisName || (context.chassisDir ? path.basename(context.chassisDir) : null);
  context.signal = abortController.signal;
  context.onProgress = ({ percent, stage, action }) => broadcastSSE({
    type: 'PROGRESS', task: 'PRESALES_QUERY', runId, percent, currentStep: stage, stage, action
  });
  context.onLog = text => broadcastSSE({ type: 'LOG', task: 'PRESALES_QUERY', runId, text, stream: 'stdout' });
  _setActiveTask({ type: 'PRESALES_QUERY', runId, startTime, abortController, product });
  broadcastSSE({ type: 'TASK_STARTED', task: 'PRESALES_QUERY', runId, product, resumed: Boolean(resume), effectivePolicy: context.effectivePolicy });
  let code = 1;
  let actionRequired = false;
  try {
    const result = resume
      ? resume.complete(await executeRoutedQuery(query, context, resume.checkpoint))
      : await executeNewPresalesQuery(query, context, executeRoutedQuery);
    const cancelled = Boolean(abortController.signal.aborted || isCancellationRequested(runId) || result.result?.status === 'CANCELLED');
    result.runId = runId;
    result.effectivePolicy = context.effectivePolicy;
    result.cancellationRequested = cancelled;
    const blocked = result.result?.status === 'OFFLINE_INPUT_REQUIRED';
    const compoundIncomplete = result.compoundWorkflow && result.compoundWorkflow.status !== 'COMPLETED';
    actionRequired = ['WAITING_FOR_CLARIFICATION', 'BLOCKED'].includes(result.presalesResume?.status);
    code = (compoundIncomplete || ['ERROR', 'FAILED'].includes(result.result?.status) || blocked || cancelled) ? 1 : 0;
    context.onProgress({ percent: code === 0 ? 100 : undefined, stage: 'ROUTED_COMPLETE', action: 'Presales query result available' });
    broadcastSSE({ type: 'ROUTED_RESULT', runId, product, effectivePolicy: context.effectivePolicy, data: result, cancellationRequested: cancelled });
    return result;
  } finally {
    const interrupted = abortController.signal.reason?.code === 'PRESALES_SERVER_RESTART';
    const cancelled = !interrupted && Boolean(abortController.signal.aborted || isCancellationRequested(runId));
    broadcastSSE({ type: 'TASK_COMPLETED', task: 'PRESALES_QUERY', runId, code, actionRequired, interrupted, durationMs: Date.now() - startTime, cancelled });
    releaseTaskMutex(runId);
  }
}

function _sendRoutedPresalesResult(res, result) {
  if (result.result?.status !== 'OFFLINE_INPUT_REQUIRED') return res.json(result);
  return res.status(422).json({
    ...result, status: 'OFFLINE_INPUT_REQUIRED', error: result.result.error,
    remediationAction: result.result.remediationAction || 'Provide pasted text or upload CSV/XLSX.'
  });
}

router.post('/query/route', async (req, res) => {
  if (isTaskRunning()) return sendErrorResponse(res, 409, 'Another workflow is currently running', { source: 'EVALUATION_ROUTER' });
  const { query, context: inputContext } = req.body || {};
  let context;
  try { context = resolveQueryContext(inputContext || {}); }
  catch (err) { return sendErrorResponse(res, 400, err, { source: 'EVALUATION_ROUTER' }); }
  const hasAttachedFile = Boolean(context.filePath || context.file || context.secondaryFilePath || context.vendorFilePath || context.customerFilePath);
  if ((typeof query !== 'string' || !query.trim()) && !hasAttachedFile) {
    return sendErrorResponse(res, 400, 'Missing query parameter', { source: 'EVALUATION_ROUTER' });
  }
  const effectiveQuery = typeof query === 'string' && query.trim() ? query : '';

  const idCheck = _resolveRequestedRunId(req.body?.runId || context.runId, 'query');
  if (idCheck.errorStatus) {
    return sendErrorResponse(res, idCheck.errorStatus, idCheck.errorMessage, { source: 'EVALUATION_ROUTER', code: idCheck.errorCode });
  }
  context.runId = idCheck.runId;
  try {
    return _sendRoutedPresalesResult(res, await _runRoutedPresalesAttempt(effectiveQuery, context));
  } catch (err) {
    return sendErrorResponse(res, err.status || 500, err, { source: 'EVALUATION_ROUTER', code: err.code });
  }
});

function _resumeRoutedPresales(runId, input, options) {
  const { resumePresalesQuery } = require('../services/presalesCheckpoint.cjs');
  return resumePresalesQuery(runId, input, resolveQueryContext, (query, context, checkpoint, complete) =>
    _runRoutedPresalesAttempt(query, context, { checkpoint, complete }), options);
}

router.post('/query/resume/:runId', async (req, res) => {
  if (isTaskRunning()) return sendErrorResponse(res, 409, 'Another workflow is currently running', { source: 'EVALUATION_ROUTER' });
  try {
    return _sendRoutedPresalesResult(res, await _resumeRoutedPresales(req.params.runId, req.body || {}));
  } catch (error) {
    return sendErrorResponse(res, error.status || 500, error, { source: 'EVALUATION_ROUTER', code: error.code });
  }
});

async function resumeInterruptedPresales() {
  const { pendingPresalesRuns } = require('../services/presalesCheckpoint.cjs');
  for (const runId of pendingPresalesRuns()) {
    if (isTaskRunning()) return;
    try { await _resumeRoutedPresales(runId, {}, { startup: true }); }
    catch (error) { console.warn(`Could not resume presales run ${runId}: ${error.message}`); }
  }
}

router.post('/query/classify', (req, res) => {
  try {
    const { classifyQueryIntent } = require('../../scripts/evaluators/route_query.js');
    const { query, context } = req.body || {};
    const hasAttachedFile = Boolean(context?.filePath || context?.file || context?.secondaryFilePath || context?.vendorFilePath || context?.customerFilePath);
    if ((!query || !String(query).trim()) && !hasAttachedFile) {
      return sendErrorResponse(res, 400, 'Missing query parameter', { source: 'EVALUATION_ROUTER' });
    }
    const classification = classifyQueryIntent(typeof query === 'string' ? query : '', context || {});
    const { listAllCatalogs } = require('../../scripts/lib/catalog/catalog_discovery.js');
    const { resolveCatalogQueryScope } = require('../../scripts/lib/catalog/catalog_query_engine.js');
    const catalogs = listAllCatalogs();
    const named = resolveCatalogQueryScope(query, catalogs);
    const pinned = context?.chassisName;
    const resolved = resolveCatalogQueryScope(query, catalogs, pinned);
    const isCrossVendor = classification.intent === 'CROSS_VENDOR_TRANSFORMATION';
    const conflicts = pinned && (
      (!isCrossVendor && named.unresolvedProducts.length > 0) ||
      resolved.products.some(id => id !== pinned) ||
      (resolved.products.length === 0 && /\b(?:across\s+(?:all\s+)?(?:catalogs|products|solutions)|portfolio[ -]wide|entire\s+portfolio)\b/i.test(query))
    );
    const products = resolved.products.map(id => {
      const catalog = catalogs.find(item => item.id === id);
      return { id, label: catalog?.chassis || id, chassisDir: catalog?.chassisDir };
    });
    res.json({
      ...classification,
      scope: {
        products,
        generations: resolved.generations,
        unresolvedProducts: resolved.unresolvedProducts,
        conflict: conflicts ? 'The request and pinned product have different scopes. Switch to Auto or edit the request.' : null
      }
    });
  } catch (err) {
    sendErrorResponse(res, 500, err, { source: 'EVALUATION_ROUTER' });
  }
});

module.exports = router;
module.exports.resolveQueryContext = resolveQueryContext;
module.exports._resolveRequestedRunId = _resolveRequestedRunId;
module.exports.resumeInterruptedPresales = resumeInterruptedPresales;
