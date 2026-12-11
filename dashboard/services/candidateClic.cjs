'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { safeWriteJsonAtomic, withFileLock } = require('../../scripts/lib/system/fs_compat.js');
const { acquireWorkflowLease } = require('../../scripts/lib/system/workflow_lease.js');
const { isValidRunId } = require('./runState.cjs');
const { clicError, verifyExactPortalReadback } = require('../../scripts/lib/boq/saved_clic_candidate.js');
const { parsePortalClicSummary, readPortalReceipt, verifyCurrentPortalReceipt } = require('../../scripts/lib/boq/portal_receipt.js');
const { _checkPortalReceiptIntegrity } = require('../../scripts/lib/boq/gates/portal_receipt_gates.js');

function digest(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

const stateHome = process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'state');
const workspaceId = digest(path.resolve(__dirname, '../..')).slice(0, 24);
const defaultDir = path.join(stateHome, 'hpe-oca-dashboard', workspaceId, 'clic');
const pending = 'PORTAL_VALIDATION_PENDING';

function validationDir(runId, rank) {
  if (!isValidRunId(runId) || !Number.isSafeInteger(rank) || rank < 1) {
    throw clicError('INVALID_CLIC_CANDIDATE', 'The run ID or saved rank is invalid.', 400);
  }
  return path.join(process.env.DASHBOARD_CLIC_EVIDENCE_DIR || defaultDir, runId, String(rank));
}

function recordPath(runId, rank) {
  return path.join(validationDir(runId, rank), 'status.json');
}

function readRecord(runId, rank) {
  try { return JSON.parse(fs.readFileSync(recordPath(runId, rank), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return null; }
}

function attemptPath(candidate, record) {
  if (!/^[0-9a-f-]{36}$/i.test(record.attemptId || '') || record.runId !== candidate.runId || record.rank !== candidate.rank) {
    throw clicError('CLIC_RECORD_INVALID', 'The saved validation attempt is invalid.');
  }
  return path.join(validationDir(candidate.runId, candidate.rank), record.attemptId);
}

function saveRecord(record) {
  const filename = recordPath(record.runId, record.rank);
  fs.mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 });
  withFileLock(filename, () => safeWriteJsonAtomic(filename, record));
}

function parseCheckedAt(check) {
  return /\b(?:GMT|UTC)\b/i.test(check?.checkDate || '') ? Date.parse(check.checkDate.replace(/[\u00a0\u202f]/g, ' ')) : NaN;
}

function validateCheck(candidate, record, capture) {
  const before = Date.parse(capture.before?.capturedAt);
  const after = Date.parse(capture.after?.capturedAt);
  const checked = Date.parse(capture.check?.capturedAt);
  const vendor = parseCheckedAt(capture.check);
  const start = Date.parse(record.startedAt);
  const raw = capture.check?.text || '';
  const ucidFromModal = raw.match(/^UCID\s*:\s*([^\s]+)/im)?.[1];
  const dateFromModal = raw.match(/Check Date\s*:\s*([^\r\n]+)/i)?.[1]?.trim();
  const summary = parsePortalClicSummary(raw);
  if (!summary || ucidFromModal !== record.ucid || dateFromModal !== capture.check?.checkDate || ![start, before, after, checked, vendor].every(Number.isFinite) ||
      before < start || checked < before || after < checked || vendor < Math.floor(start / 1000) * 1000 ||
      vendor > checked + 60000 || after > Date.now() + 60000 || after - before > 15 * 60000) {
    throw clicError('CLIC_CHECK_UNCONFIRMED', 'The CLIC result could not be tied to a fresh check of the requested UCID.');
  }
  if (summary.status !== 'OK' || summary.unbuildables || summary.errors || summary.warnings || summary.processControl ||
      /Config Status\s*(?:Unbuildable|Warning|Process Control)\b/i.test(capture.after.text || '')) {
    throw clicError('ERR_CLIC_VALIDATION_REJECTED', 'OCA reported CLIC issues or a warning. Delivery is still blocked.', 409, summary);
  }
  return verifyExactPortalReadback(candidate, record.ucid, capture.after);
}

function exactCaptureScope(candidate, record, capture) {
  const before = verifyExactPortalReadback(candidate, record.ucid, capture.before);
  const after = validateCheck(candidate, record, capture);
  if (before.nativeRowsSha256 !== after.nativeRowsSha256) {
    throw clicError('ERR_MANIFEST_READBACK_MISMATCH', 'Native BOM rows or option placement changed during the CLIC check.');
  }
  return after;
}

function writeCaptures(candidate, record, capture) {
  const capturedScope = exactCaptureScope(candidate, record, capture);
  const attempt = attemptPath(candidate, record);
  const dir = path.join(attempt, 'evidence');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const prePath = path.join(dir, 'clic_precheck_bom.json');
  safeWriteJsonAtomic(prePath, capture.before);
  safeWriteJsonAtomic(path.join(dir, 'clic_corrected_bom.json'), { ...capture.after, capturedScope });
  safeWriteJsonAtomic(path.join(dir, 'clic_corrected_configuration.json'), { ...capture.check, capturedScope });
  const receipt = readPortalReceipt(attempt);
  if (!receipt) throw clicError('CLIC_RECEIPT_INVALID', 'The saved OCA readback and CLIC check did not produce a complete receipt.');
  return { bomSha256: receipt.bomSha256, checkSha256: receipt.checkSha256,
    precheckSha256: digest(fs.readFileSync(prePath)), capturedAt: receipt.capturedAt };
}

function verifyBoundRecord(candidate, record) {
  if (record.evaluationSha256 !== candidate.evaluationSha256 || record.manifestSha256 !== candidate.manifestSha256) {
    throw clicError('CLIC_CANDIDATE_CHANGED', 'The saved candidate changed after portal validation. Run a fresh CLIC check.');
  }
  if (record.status !== 'CLIC_ACCEPTED') throw clicError(record.code || 'CLIC_VALIDATION_PENDING', record.message || 'Complete live CLIC validation before resuming this delivery.');
  const attempt = attemptPath(candidate, record);
  const evidenceDir = path.join(attempt, 'evidence');
  const bomPath = path.join(evidenceDir, 'clic_corrected_bom.json');
  const precheck = fs.readFileSync(path.join(evidenceDir, 'clic_precheck_bom.json'));
  if (digest(precheck) !== record.precheckSha256) throw clicError('CLIC_RECEIPT_INVALID', 'The pre-check BOM evidence changed.');
  const capture = {
    before: JSON.parse(precheck), after: JSON.parse(fs.readFileSync(bomPath, 'utf8')),
    check: JSON.parse(fs.readFileSync(path.join(evidenceDir, 'clic_corrected_configuration.json'), 'utf8'))
  };
  const scope = exactCaptureScope(candidate, record, capture);
  const output = { ...scope, items: candidate.rows.map(row => ({ ...row, quantityScope: 'global' })),
    portalValidationStatus: 'CLIC_ACCEPTED', portalReceipt: { bomPath, bomSha256: record.bomSha256,
      checkSha256: record.checkSha256, manifestSha256: candidate.manifestSha256 } };
  const receipt = verifyCurrentPortalReceipt(output);
  if (!receipt || _checkPortalReceiptIntegrity(output, {}).status !== 'PASSED') {
    throw clicError('CLIC_RECEIPT_INVALID', 'The portal receipt is stale, changed, or no longer matches the saved candidate.');
  }
  return receipt;
}

function currentCandidateReceipt(candidate, { required = false } = {}) {
  try {
    const record = readRecord(candidate.runId, candidate.rank);
    if (!record && !required) return null;
    if (!record) throw clicError('CLIC_VALIDATION_PENDING', 'Complete live CLIC validation before resuming this delivery.');
    return verifyBoundRecord(candidate, record);
  } catch (error) {
    if (error.code && error.status) throw error;
    throw clicError('CLIC_RECEIPT_INVALID', 'The saved portal validation evidence could not be read.');
  }
}

function candidateClicStatus(candidate) {
  const record = readRecord(candidate.runId, candidate.rank);
  if (!record) return { portalValidationStatus: pending };
  try {
    const receipt = verifyBoundRecord(candidate, record);
    return { portalValidationStatus: receipt.status, ucid: record.ucid, capturedAt: receipt.capturedAt,
      manifestSha256: receipt.manifestSha256, totalUsd: receipt.totalUsd };
  } catch (error) {
    return { portalValidationStatus: pending, ucid: record.ucid,
      code: error.status ? error.code : 'CLIC_RECEIPT_INVALID',
      message: error.status ? error.message : 'The saved portal validation evidence could not be read.' };
  }
}

async function validateSavedCandidate(candidate, ucid, { signal, capture } = {}) {
  const dir = validationDir(candidate.runId, candidate.rank);
  const release = acquireWorkflowLease('candidate-clic', path.join(path.dirname(path.dirname(dir)), '.locks'));
  const record = { runId: candidate.runId, rank: candidate.rank, ucid,
    evaluationSha256: candidate.evaluationSha256, manifestSha256: candidate.manifestSha256,
    attemptId: crypto.randomUUID(), startedAt: new Date().toISOString(), status: 'VALIDATING' };
  try {
    saveRecord(record);
    if (candidate.savedUcid && candidate.savedUcid !== ucid) {
      throw clicError('CLIC_UCID_MISMATCH', 'Open the OCA UCID already bound to this saved candidate.');
    }
    const runner = capture || require('../../scripts/lib/scraper/live_candidate_clic.js').captureCandidateClic;
    const observations = await runner(candidate, ucid, { signal });
    signal?.throwIfAborted();
    Object.assign(record, writeCaptures(candidate, record, observations), { status: 'CLIC_ACCEPTED' });
    verifyBoundRecord(candidate, record);
    saveRecord(record);
    return candidateClicStatus(candidate);
  } catch (error) {
    record.status = pending;
    record.code = error.code || 'CLIC_CHECK_UNCONFIRMED';
    record.message = error.status ? error.message : 'The live portal check did not complete. Confirm the OCA session and try again.';
    if (error.details) record.details = error.details;
    saveRecord(record);
    throw error.status ? error : clicError(record.code, record.message);
  } finally {
    release();
  }
}

module.exports = { candidateClicStatus, currentCandidateReceipt, validateSavedCandidate, readRecord };
