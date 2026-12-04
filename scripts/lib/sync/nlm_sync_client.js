'use strict';
/**
 * scripts/lib/sync/nlm_sync_client.js — NotebookLM CLI Sync Client
 *
 * Handles source deduplication, canonical naming, and uploading markdown
 * payloads to Google NotebookLM via the `nlm` CLI or MCP fallback.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync: defaultExecFileSync } = require('child_process');
const { safeWriteJsonAtomic, withFileLock, sanitizeOperationalEvidence } = require('../system/fs_compat.js');
const { normalizeLearningText } = require('./google_sheets_writer.js');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
const RECOVERY_QUEUE_PATH = path.join(PROJECT_ROOT, 'outputs', 'history', 'source_recovery_queue.json');
const { acquireWorkflowLease } = require('../system/workflow_lease.js');
// Heavy notebooks: RPC_GET_NOTEBOOK embeds every source body. Over httpx HTTP/1.1
// that took 96-416s; through Chrome's fetch (HTTP/3 + Brotli) ~45s. Use CDP only
// for idempotent reads (source list/content); the client retries reads via httpx
// if CDP is unavailable. Override with NLM_SYNC_READ_TRANSPORT=httpx.
function execNlmRead(execFn, args, options = {}, extendedPath = process.env.PATH) {
  return require('../notebook/nlm_transport.js').execNlmReadWithFallback(execFn, args, options, extendedPath);
}
function protectedNotebookSources(config, notebookId) {
  return Object.values(config.notebooks || {}).filter(mapping => mapping.notebookId === notebookId).flatMap(mapping =>
    [mapping.lastSyncedSourceId, mapping.driveSourceId, mapping.runningKnowledgeSourceId,
      ...(mapping.officialSourceIds || []), ...(mapping.certifiedCatalogSourceIds || []),
      ...(mapping.canonicalKnowledgeSourceIds || []), ...(mapping.verifiedLearningSourceIds || []), ...(mapping.trustedSourceIds || [])]).filter(Boolean);
}
function readRecoveryQueue(queuePath = RECOVERY_QUEUE_PATH) {
  const legacy = path.join(PROJECT_ROOT, 'history', 'source_recovery_queue.json');
  if (queuePath === RECOVERY_QUEUE_PATH && !fs.existsSync(queuePath) && fs.existsSync(legacy)) {
    let queue;
    try {
      queue = JSON.parse(fs.readFileSync(legacy, 'utf8'));
      if (!Array.isArray(queue)) throw new Error('Legacy recovery queue is not an array');
    } catch (error) {
      fs.renameSync(legacy, legacy + '.corrupt-' + require('crypto').randomUUID());
      throw new Error('Legacy recovery queue quarantined: ' + error.message);
    }
    safeWriteJsonAtomic(queuePath, queue);
  }
  if (!fs.existsSync(queuePath)) return [];
  try {
    const queue = JSON.parse(fs.readFileSync(queuePath, 'utf8'));
    if (!Array.isArray(queue)) throw new Error('Recovery queue is not an array');
    return queue;
  } catch (error) {
    fs.renameSync(queuePath, queuePath + '.corrupt-' + require('crypto').randomUUID());
    throw new Error('Recovery queue quarantined: ' + error.message);
  }
}
function recordSourceRecoveryAction(entry, options = {}) {
  const queuePath = options.queuePath || RECOVERY_QUEUE_PATH;
  const release = acquireWorkflowLease('source-recovery-queue');
  try {
    const queue = readRecoveryQueue(queuePath);
    const item = { ...entry, id: require('crypto').randomUUID(), timestamp: new Date().toISOString() };
    queue.push(item);
    safeWriteJsonAtomic(queuePath, queue);
    return item.id;
  } finally { release(); }
}
function updateSourceRecoveryAction(id, changes) {
  const release = acquireWorkflowLease('source-recovery-queue');
  try {
    const queue = readRecoveryQueue();
    const item = queue.find(entry => entry.id === id);
    if (!item) throw new Error('Missing recovery attempt');
    Object.assign(item, changes);
    safeWriteJsonAtomic(RECOVERY_QUEUE_PATH, queue);
  } finally { release(); }
}
function _isRecoveryPidActive(ownerPid) {
  if (!ownerPid) return false;
  try {
    process.kill(ownerPid, 0);
    return true;
  } catch (error) {
    return error.code !== 'ESRCH';
  }
}

function _resolveTimeoutCandidateId(item, inventory) {
  if (!Array.isArray(item.previousSourceIds) || !item.ownedTitle) {
    throw new Error('Unknown candidate ownership requires manual audit');
  }
  const isCandidate = source => {
    const t = source.title || source.filename || '';
    const matchTitle = t === item.ownedTitle || (item.payloadFilename && t === item.payloadFilename) || t === `notebook_sync_payload_${item.chassisName}.md`;
    return matchTitle && !item.previousSourceIds.includes(source.id);
  };
  const candidates = inventory.filter(isCandidate);
  if (candidates.length === 0) {
    item.lastPurgeError = 'Upload completion remains unknown; no candidate is visible yet';
    return false;
  }
  if (candidates.length > 1) throw new Error('Candidate discovery remains ambiguous');
  item.sourceId = candidates[0].id;
  item.createdThisRun = true;
  item.matchedTitle = candidates[0].title || candidates[0].filename;
  return true;
}

function _assertPurgeEligibility(item, source, protectedIds, notebookId, configPath) {
  if (item.previousSourceIds?.includes(item.sourceId)) throw new Error('Pre-existing source cannot be purged as an upload candidate');
  if (protectedIds.has(item.sourceId)) throw new Error('Candidate is currently protected or active; deletion blocked');
  const expectedTitles = new Set([item.ownedTitle, item.matchedTitle, item.payloadFilename, `notebook_sync_payload_${item.chassisName}.md`].filter(Boolean));
  if (item.createdThisRun !== true || !item.ownedTitle || (source && !expectedTitles.has(source.title || source.filename))) {
    throw new Error('Candidate ownership is unverified');
  }
  const freshConfig = JSON.parse(fs.readFileSync(configPath || path.join(PROJECT_ROOT, 'scripts/config/notebooks.json'), 'utf8'));
  if (freshConfig.notebooks?.[item.chassisName]?.notebookId !== notebookId || protectedNotebookSources(freshConfig, notebookId).includes(item.sourceId)) {
    throw new Error('Current governance changed; deletion blocked');
  }
}

function _executeSourceDeletion(item, source, notebookId, extendedPath, execFn, inventories) {
  if (!source) return;
  execFn('nlm', ['source', 'delete', item.sourceId, '--confirm'], {
    encoding: 'utf8',
    timeout: 600000,
    env: require('../notebook/nlm_transport.js').nlmEnvironment(extendedPath)
  });
  const after = JSON.parse(execNlmRead(execFn, ['source', 'list', notebookId, '--json'], {
    encoding: 'utf8',
    timeout: 600000
  }, extendedPath));
  if (!Array.isArray(after) || after.some(candidate => candidate.id === item.sourceId)) {
    throw new Error('Source deletion readback is unverified');
  }
  inventories.set(notebookId, after);
}

function processSourceRecoveryQueue(notebookId, extendedPath = process.env.PATH, execFn = defaultExecFileSync, options = {}) {
  if (!notebookId) throw new Error('Scoped notebook identity is required for recovery');
  const release = acquireWorkflowLease('source-recovery-queue');
  try {
    const queuePath = options.queuePath || RECOVERY_QUEUE_PATH;
    const queue = readRecoveryQueue(queuePath);
    const config = JSON.parse(fs.readFileSync(options.configPath || path.join(PROJECT_ROOT, 'scripts/config/notebooks.json'), 'utf8'));
    const inventories = new Map();
    let purged = 0;

    const eligibleItems = queue.filter(entry => entry.notebookId === notebookId && ['PURGE_REQUIRED', 'AUDIT_TIMEOUT_REQUIRED', 'UPLOAD_IN_FLIGHT', 'EPHEMERAL_IN_USE'].includes(entry.status));

    for (const item of eligibleItems) {
      if (_isRecoveryPidActive(item.ownerPid)) continue;
      const mapping = config.notebooks?.[item.chassisName];
      if (!mapping || mapping.notebookId !== notebookId) {
        item.lastPurgeError = 'Current product mapping mismatch';
        continue;
      }
      const protectedIds = new Set(protectedNotebookSources(config, notebookId));
      try {
        if (!inventories.has(notebookId)) {
          const inventory = JSON.parse(execNlmRead(execFn, ['source', 'list', notebookId, '--json'], { encoding: 'utf8', timeout: 600000 }, extendedPath));
          if (!Array.isArray(inventory)) throw new Error('Invalid live source inventory');
          inventories.set(notebookId, inventory);
        }
        const inventory = inventories.get(notebookId);
        if (item.sourceId === 'TIMEOUT_UNKNOWN_ID') {
          const resolved = _resolveTimeoutCandidateId(item, inventory);
          if (!resolved) continue;
        }
        const source = inventory.find(s => s.id === item.sourceId);
        _assertPurgeEligibility(item, source, protectedIds, notebookId, options.configPath);
        _executeSourceDeletion(item, source, notebookId, extendedPath, execFn, inventories);
        item.status = 'PURGED';
        item.purgedAt = new Date().toISOString();
        purged++;
      } catch (error) {
        item.lastPurgeError = error.message;
      }
    }
    safeWriteJsonAtomic(queuePath, queue);
    return { processed: queue.length, purged, pending: queue.filter(item => item.notebookId === notebookId && item.status !== 'PURGED' && item.status !== 'VERIFIED').length };
  } finally { release(); }
}

function refreshMasterCatalogCsv(payloadPath, chassisName) {
  const payloadDir = path.dirname(payloadPath);
  const excelPath = path.join(payloadDir, `${chassisName}_OCA_Catalog.xlsx`);
  const csvPath = path.join(payloadDir, `${chassisName}_Master_Catalog.csv`);
  if (!fs.existsSync(excelPath)) {
    if (!fs.existsSync(csvPath)) throw new Error(`Certified catalog workbook/CSV not found for ${chassisName}`);
    return csvPath;
  }
  const xlsx = require('xlsx-js-style');
  const workbook = xlsx.readFile(excelPath);
  const sheet = workbook.Sheets['All SKUs'];
  if (!sheet) throw new Error(`Certified workbook has no readable sheet: ${excelPath}`);
  const temporaryPath = `${csvPath}.tmp-${process.pid}`;
  fs.writeFileSync(temporaryPath, xlsx.utils.sheet_to_csv(sheet), 'utf8');
  fs.renameSync(temporaryPath, csvPath);
  return csvPath;
}

const ISOLATED_CORE_COMPONENT_RE = /\b(processor|xeon|epyc|ddr4|ddr5|memory\s+kit|chassis\s+cto|system\s+board|motherboard)\b/i;
const CARRYOVER_ACCESSORY_OPTION_RE = /\b(riser|shipping|kit|cable|rail|bracket|fan|bezel|heatsink|power\s*cord|transceiver|adapter|controller)\b/i;
const HPE_SKU_TOKEN_RE = /\b[A-Z0-9]{5,}(?:-[A-Z0-9]{2,3})?\b/;
const VERIFIED_EVIDENCE_MARKER_RE = /Evidence: (?:OFFICIAL_VENDOR_DOC|CERTIFIED_OCA_CATALOG|VERIFIED_PORTAL_RULE); Sources: [A-Za-z0-9_.:-]+(?:,[A-Za-z0-9_.:-]+)*\)/;

function _isVerifiedSharedPayloadLine(line, chassisName) {
  if (ISOLATED_CORE_COMPONENT_RE.test(line)) return false;

  const marker = line.match(/\[SHARED_ACCESSORY_VERIFIED target=([^\]]+)\]/);
  if (marker) {
    const targetListed = marker[1].split(',').some(product =>
      normalizeLearningText(product) === normalizeLearningText(chassisName)
    );
    return targetListed && HPE_SKU_TOKEN_RE.test(line) && VERIFIED_EVIDENCE_MARKER_RE.test(line);
  }

  // In a managed catalog table row or learned delta rule line, non-isolated hardware options
  // (risers, kits, cables, rails, shipping, adapters, controllers) whose official vendor name
  // references a prior product generation (e.g. DL380 Gen11 Riser Kit on DL380 Gen12) are valid.
  const isTableOrDeltaRow = /^\s*\|/.test(line) || /\b(?:DELTA|LEARN)[_-][A-Za-z0-9_-]+/.test(line);
  if (isTableOrDeltaRow) {
    return HPE_SKU_TOKEN_RE.test(line) && CARRYOVER_ACCESSORY_OPTION_RE.test(line);
  }

  return false;
}

function assertPayloadProductIsolation(payloadText, chassisName, notebookCfg) {
  const lines = String(payloadText || '').split(/\r?\n/);
  const otherProducts = Object.keys(notebookCfg?.notebooks || {}).filter(name => name !== chassisName);
  for (const product of otherProducts) {
    const aliases = [product, product.replace(/_/g, ' ')];
    const offendingLine = lines.find(line =>
      aliases.some(alias => new RegExp(`(^|[^A-Za-z0-9])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z0-9]|$)`, 'i').test(line)) &&
      !_isVerifiedSharedPayloadLine(line, chassisName)
    );
    if (offendingLine) {
      throw new Error(`Product isolation rejected ${chassisName} payload: reference to registered product ${product}`);
    }
  }
  return true;
}

function isGroundedCanary(parsed, sourceId, chassisName) {
  const answer = String(parsed?.answer || parsed?.response || parsed?.result || '').toLowerCase();
  const citedIds = new Set([
    ...(Array.isArray(parsed?.sources_used) ? parsed.sources_used : []),
    ...Object.values(parsed?.citations || {})
  ].map(String));
  const rawTarget = String(chassisName || '').toLowerCase();
  const spacedTarget = rawTarget.replace(/_/g, ' ');
  const comparableAnswer = answer.replace(/(\d)[\p{Pd}\s]+(?=port\b)/gu, '$1');
  const mentionsProduct = Boolean(rawTarget && (answer.includes(rawTarget) || comparableAnswer.includes(spacedTarget)));
  return answer.length > 20 && mentionsProduct &&
    citedIds.has(String(sourceId)) && !/no (?:relevant )?source|cannot (?:find|verify)/i.test(answer);
}

function isTargetDriveSourceFresh(output, targetSourceId = null, quarantinedSourceIds = []) {
  const text = String(output || '').trim();
  if (!text) return false;
  if (/all drive sources are up to date/i.test(text) || /(?:sources? (?:are )?up to date|in sync|no stale sources?)/i.test(text)) {
    return true;
  }
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) return true;
      const quarantinedSet = new Set((quarantinedSourceIds || []).map(String));
      if (targetSourceId) {
        // Ensure our specific target canonical source is not reported stale
        const targetIsStale = parsed.some(s => String(s.id || s.source_id) === String(targetSourceId));
        return !targetIsStale;
      }
      const relevantStale = parsed.filter(s => !quarantinedSet.has(String(s.id || s.source_id)));
      return relevantStale.length === 0;
    }
    if (parsed && typeof parsed === 'object') {
      if (parsed.upToDate === true || parsed.stale === false) return true;
      if (Array.isArray(parsed.stale_sources || parsed.staleSources)) {
        const list = parsed.stale_sources || parsed.staleSources;
        if (targetSourceId) {
          return !list.some(s => String(s.id || s.source_id || s) === String(targetSourceId));
        }
        return list.length === 0;
      }
    }
  } catch {
    // Unrecognized or invalid output cannot be verified as fresh
  }
  return false;
}

function isDriveFreshnessReportClean(output) {
  return isTargetDriveSourceFresh(output);
}

function buildTrustedSourceIds(existing = {}, newSourceId = null, driveSourceVerified = null) {
  const quarantined = new Set((existing.quarantinedSourceIds || []).map(String));
  return Array.from(new Set([
    ...(existing.officialSourceIds || []),
    ...(existing.certifiedCatalogSourceIds || []),
    ...(existing.verifiedLearningSourceIds || []),
    newSourceId,
    driveSourceVerified
  ].filter(sourceId => sourceId && !quarantined.has(String(sourceId)))));
}

/**
 * Synchronize knowledge note directly into Gemini NotebookLM via nlm CLI.
 *
 * @param {string} notebookId
 * @param {string} payloadPath
 * @param {string} [chassisName='Unknown_Chassis']
 * @param {number} [totalRulesCount=0]
 * @param {object} [options]
 * @returns {{ success: boolean, mode: string, message: string, newSourceId?: string, newSourceName?: string }}
 */
function syncToNotebookLM(notebookId, payloadPath, chassisName = 'Unknown_Chassis', totalRulesCount = 0, options = {}) {
  let release;
  try {
    release = require('../system/workflow_lease.js').acquireWorkflowLease('notebook-catalog-sync', options.locksRoot);
    const result = syncToNotebookLMWithinLease(notebookId, payloadPath, chassisName, totalRulesCount, options);
    _reconcileVerifiedCapturePublication(payloadPath, chassisName, result);
    return result;
  } catch (error) {
    return { success: false, cloudVerified: false, mode: 'SYNC_BLOCKED', message: error.message };
  } finally { release?.(); }
}

function _attemptCandidatePurge(sourceId, previousSourceIds, configPath, chassisName, effectiveNotebookId, ownedTitle, extendedPath, execFileSync) {
  if (previousSourceIds.includes(sourceId)) return { attempted: false, succeeded: false, error: 'Pre-existing source cannot be purged' };
  if (!sourceId) return { attempted: false, succeeded: false, error: 'No candidate source ID' };
  try {
    const governance = JSON.parse(fs.readFileSync(configPath || path.join(PROJECT_ROOT, 'scripts/config/notebooks.json'), 'utf8'));
    const mapping = governance.notebooks?.[chassisName];
    const protectedIds = protectedNotebookSources(governance, effectiveNotebookId);
    if (mapping?.notebookId !== effectiveNotebookId || protectedIds.includes(sourceId)) throw new Error('Current source governance blocks candidate purge');
    const inventory = JSON.parse(execNlmRead(execFileSync, ['source', 'list', effectiveNotebookId, '--json'], { encoding: 'utf8', timeout: 600000 }, extendedPath));
    const source = Array.isArray(inventory) && inventory.find(item => item.id === sourceId);
    if (!source || (source.title || source.filename) !== ownedTitle) throw new Error('Candidate ownership is not verified in live inventory');
    execFileSync('nlm', ['source', 'delete', sourceId, '--confirm'], {
      encoding: 'utf-8', timeout: 600000, env: require('../notebook/nlm_transport.js').nlmEnvironment(extendedPath)
    });
    const after = JSON.parse(execNlmRead(execFileSync, ['source', 'list', effectiveNotebookId, '--json'], { encoding: 'utf8', timeout: 600000 }, extendedPath));
    if (!Array.isArray(after) || after.some(item => item.id === sourceId)) throw new Error('Candidate deletion readback is unverified');
    return { attempted: true, succeeded: true };
  } catch (delErr) {
    return { attempted: true, succeeded: false, error: delErr.message };
  }
}

function _parseUploadedSourceId(stdout) {
  let newSourceId = null;
  try {
    const parsed = JSON.parse(stdout);
    newSourceId = parsed.source_id || parsed.id || parsed.sourceId || parsed.source?.id;
  } catch {}
  if (!newSourceId) {
    const idMatch = stdout.match(/source[^:]*(?:added|id)[^:]*:\s*([\w-]+)/i) ||
                    stdout.match(/"id"\s*:\s*"([^"]+)"/i) ||
                    stdout.match(/\bsrc_([\w-]+)/i);
    if (idMatch) newSourceId = idMatch[1];
  }
  return newSourceId;
}

function _verifyUploadedCandidateContent(effectiveNotebookId, newSourceId, chassisName, canonicalSourceName, extendedPath, execFileSync, payloadPath, legacyFingerprint) {
  if (!newSourceId) throw new Error('Uploaded candidate has no source ID; restricted verification cannot run.');
  const canaryArgs = [
    'notebook', 'query', effectiveNotebookId,
    `Read the Target Product field in the selected source. Quote its exact identifier as written, including any underscores. Then name one SKU from its catalog and cite the selected source.`
  ];
  canaryArgs.push('--source-ids', newSourceId);
  const canaryTimeoutMs = parseInt(process.env.NLM_SYNC_CANARY_TIMEOUT_MS || '600000', 10);
  canaryArgs.push('--timeout', String(Math.ceil(canaryTimeoutMs / 1000)), '--new-conversation', '--json');
  const canaryOutput = execNlmRead(execFileSync, canaryArgs, {
    encoding: 'utf-8',
    timeout: canaryTimeoutMs,
    maxBuffer: 32 * 1024 * 1024
  }, extendedPath);
  const parsedCanary = JSON.parse(canaryOutput);
  if (!isGroundedCanary(parsedCanary, newSourceId, chassisName)) {
    throw new Error(`Canary verification failed for ${canonicalSourceName}`);
  }

  const indexedContent = execNlmRead(execFileSync, ['source', 'content', newSourceId, '--json'], {
    encoding: 'utf-8', timeout: 600000, maxBuffer: 32 * 1024 * 1024
  }, extendedPath);

  if (!legacyFingerprint || !String(indexedContent).includes(legacyFingerprint)) {
    throw new Error('Legacy source lacks the current complete-workbook fingerprint');
  }

  require('./semantic_workbook_projection').verifySemanticProjectionReadback(
    fs.readFileSync(payloadPath, 'utf8'), indexedContent);
}

function uploadAndVerifyLegacyFileCandidate({
  effectiveNotebookId,
  payloadPath,
  canonicalSourceName,
  chassisName,
  execFileSync,
  extendedPath,
  legacyFingerprint,
  configPath
}) {
  processSourceRecoveryQueue(effectiveNotebookId, extendedPath, execFileSync, { configPath });
  const ownedTitle = canonicalSourceName + '_' + require('crypto').randomUUID();
  const before = JSON.parse(execNlmRead(execFileSync, ['source', 'list', effectiveNotebookId, '--json'], { encoding: 'utf8', timeout: 600000 }, extendedPath));
  if (!Array.isArray(before)) throw new Error('Cannot establish candidate ownership before upload.');
  const previousSourceIds = before.map(source => source.id);
  const attemptId = recordSourceRecoveryAction({ notebookId: effectiveNotebookId, chassisName, canonicalSourceName, ownedTitle, payloadFilename: path.basename(payloadPath), previousSourceIds, sourceId: 'TIMEOUT_UNKNOWN_ID', status: 'UPLOAD_IN_FLIGHT' });

  let stdout = '';
  let newSourceId = null;
  try {
    stdout = execFileSync('nlm', [
      'source', 'add', effectiveNotebookId,
      '--file', payloadPath,
      '--title', ownedTitle,
      '--wait',
      '--json'
    ], {
      encoding: 'utf-8',
      timeout: 600000,
      maxBuffer: 32 * 1024 * 1024,
      env: require('../notebook/nlm_transport.js').nlmEnvironment(extendedPath)
    });
    newSourceId = _parseUploadedSourceId(stdout);
  } catch (uploadErr) {
    const cliDetail = String(uploadErr.stdout || '').trim().slice(-2000);
    const reason = cliDetail ? `${uploadErr.message} | CLI output: ${cliDetail}` : uploadErr.message;
    updateSourceRecoveryAction(attemptId, { status: 'AUDIT_TIMEOUT_REQUIRED', reason });
    throw new Error(`Transactional Sync Aborted during Candidate Upload: ${reason}. Old source remains active.`);
  }

  function attemptCandidatePurge(sourceId) {
    return _attemptCandidatePurge(
      sourceId, previousSourceIds, configPath, chassisName, effectiveNotebookId, ownedTitle, extendedPath, execFileSync
    );
  }

  try {
    _verifyUploadedCandidateContent(
      effectiveNotebookId, newSourceId, chassisName, canonicalSourceName, extendedPath, execFileSync, payloadPath, legacyFingerprint
    );
    updateSourceRecoveryAction(attemptId, { sourceId: newSourceId, status: 'VERIFIED', createdThisRun: true });
    return { newSourceId, stdout };
  } catch (verifyErr) {
    const purge = attemptCandidatePurge(newSourceId);
    updateSourceRecoveryAction(attemptId, {
      sourceId: newSourceId || 'TIMEOUT_UNKNOWN_ID',
      createdThisRun: Boolean(newSourceId && !previousSourceIds.includes(newSourceId)),
      status: purge.succeeded ? 'PURGED' : 'PURGE_REQUIRED',
      lastPurgeError: purge.error || verifyErr.message
    });

    const purgeDetail = purge.succeeded
      ? `Candidate ${newSourceId} was purged.`
      : `Candidate ${newSourceId} purge failed (${purge.error || 'unknown error'}); recorded in durable recovery queue for automatic cleanup.`;
    throw new Error(`Transactional Sync Failed Candidate Verification for ${canonicalSourceName} (${verifyErr.message}). ${purgeDetail} Old source remains active.`);
  }
}

function _writeCanonicalKnowledgeSheet(payloadPath, chassisName, sheetId, extendedPath, execFileSync) {
  const masterCsvPath = refreshMasterCatalogCsv(payloadPath, chassisName);
  const writerArgs = [path.join(__dirname, 'google_sheets_writer.js')];
  if (sheetId) {
    writerArgs.push(sheetId, masterCsvPath, payloadPath, chassisName);
  } else {
    writerArgs.push('--create', `${chassisName} Canonical Knowledge`, masterCsvPath, payloadPath, chassisName);
  }
  const writerOutput = execFileSync(process.execPath, writerArgs, {
    encoding: 'utf-8',
    timeout: 600000,
    env: require('../notebook/nlm_transport.js').nlmEnvironment(extendedPath)
  });
  const writerResult = JSON.parse(writerOutput);
  if (writerResult.success !== true || writerResult.readbackVerified !== true || !writerResult.fingerprints?.combined) {
    throw new Error('Canonical workbook write lacks verified readback and content fingerprints');
  }
  const resolvedSheetId = writerResult.spreadsheetId || sheetId;
  const sheetUrl = writerResult.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${resolvedSheetId}/edit`;
  return {
    sheetId: resolvedSheetId,
    sheetUrl,
    contentFingerprints: writerResult.fingerprints || null
  };
}

function _resolveOrAddDriveSource(effectiveNotebookId, sheetId, chassisName, sourceId, extendedPath, execFileSync) {
  if (sourceId) {
    const liveSourceOutput = execNlmRead(execFileSync, ['source', 'list', effectiveNotebookId, '--json'], {
      encoding: 'utf-8',
      timeout: 600000
    }, extendedPath);
    const liveSources = JSON.parse(liveSourceOutput);
    if (Array.isArray(liveSources) && liveSources.some(source => source.id === sourceId)) {
      execFileSync('nlm', [
        'source', 'sync', effectiveNotebookId,
        '--source-ids', sourceId,
        '--confirm'
      ], {
        encoding: 'utf-8',
        timeout: 600000,
        env: require('../notebook/nlm_transport.js').nlmEnvironment(extendedPath)
      });
      return sourceId;
    }
  }

  const addDriveOutput = execFileSync('nlm', [
    'source', 'add', effectiveNotebookId,
    '--drive', sheetId,
    '--type', 'sheets',
    '--title', `${chassisName} Canonical Knowledge`,
    '--wait',
    '--json'
  ], {
    encoding: 'utf-8',
    timeout: 600000,
    env: require('../notebook/nlm_transport.js').nlmEnvironment(extendedPath)
  });
  const addedDrive = JSON.parse(addDriveOutput);
  let resolvedId = addedDrive.source_id || addedDrive.id || addedDrive.sourceId || addedDrive.source?.id || null;
  if (!resolvedId && typeof addDriveOutput === 'string') {
    const match = addDriveOutput.match(/source_id["']?\s*:\s*["']?([\w-]+)/i) ||
                  addDriveOutput.match(/"id"\s*:\s*"([^"]+)"/i) ||
                  addDriveOutput.match(/\bsrc_([\w-]+)/i);
    if (match) resolvedId = match[1];
  }
  if (!resolvedId) throw new Error('NotebookLM did not return a Drive source ID');
  return resolvedId;
}

function _verifyCanonicalDriveFreshnessAndCanary(effectiveNotebookId, sourceId, chassisName, contentFingerprints, cfgEntry, extendedPath, execFileSync) {
  const staleOutput = execNlmRead(execFileSync, ['source', 'stale', effectiveNotebookId, '--json'], {
    encoding: 'utf-8',
    timeout: 600000
  }, extendedPath);
  const quarantined = cfgEntry?.quarantinedSourceIds || [];
  if (!isTargetDriveSourceFresh(staleOutput, sourceId, quarantined)) {
    throw new Error(`NotebookLM reports canonical Drive source (${sourceId}) is still stale after synchronization: ${String(staleOutput).trim()}`);
  }

  const driveCanaryOutput = execNlmRead(execFileSync, [
    'notebook', 'query', effectiveNotebookId,
    `Drive source canary: identify ${chassisName} and summarize one certified catalog change or verified rule.`,
    '--source-ids', sourceId,
    '--timeout', '600',
    '--new-conversation',
    '--json'
  ], {
    encoding: 'utf-8',
    timeout: 600000
  }, extendedPath);
  const driveCanary = JSON.parse(driveCanaryOutput);
  if (!isGroundedCanary(driveCanary, sourceId, chassisName)) {
    throw new Error('restricted Drive-source canary did not return a grounded answer');
  }

  const indexedContent = execNlmRead(execFileSync, ['source', 'content', sourceId, '--json'], {
    encoding: 'utf-8', timeout: 600000, maxBuffer: 32 * 1024 * 1024
  }, extendedPath);
  if (!String(indexedContent).includes(contentFingerprints.combined)) {
    throw new Error('NotebookLM indexed source does not contain the current workbook fingerprint');
  }
}

function syncAndVerifyCanonicalDriveWorkbook({
  effectiveNotebookId,
  payloadPath,
  chassisName,
  cfgEntry,
  execFileSync,
  extendedPath,
  canonicalDriveSheetId,
  canonicalDriveSheetUrl,
  canonicalDriveSourceId
}) {
  try {
    const { sheetId, sheetUrl, contentFingerprints } = _writeCanonicalKnowledgeSheet(
      payloadPath, chassisName, canonicalDriveSheetId, extendedPath, execFileSync
    );
    const sourceId = _resolveOrAddDriveSource(
      effectiveNotebookId, sheetId, chassisName, canonicalDriveSourceId, extendedPath, execFileSync
    );
    _verifyCanonicalDriveFreshnessAndCanary(
      effectiveNotebookId, sourceId, chassisName, contentFingerprints, cfgEntry, extendedPath, execFileSync
    );

    return {
      newSourceId: sourceId,
      canonicalDriveSheetId: sheetId,
      canonicalDriveSheetUrl: sheetUrl,
      canonicalDriveSourceId: sourceId,
      contentFingerprints,
      driveSyncStatus: 'KNOWLEDGE_WORKBOOK_WRITTEN_REFRESHED_AND_CANARY_VERIFIED',
      driveSourceVerified: sourceId
    };
  } catch (driveErr) {
    throw new Error(`Canonical Google Sheet synchronization failed before retirement: ${driveErr.message}. Old source remains active.`);
  }
}

function _isManagedNotebookSourceTitle(title, chassisName) {
  const str = String(title || '');
  return str.startsWith(`${chassisName}_OCA_Catalog_`)
    || str === `notebook_sync_payload_${chassisName}.md`
    || str === `${chassisName} Canonical Knowledge`
    || str.includes(`${chassisName} Canonical Knowledge`)
    || str.includes(`${chassisName}_OCA_Catalog`)
    || str.includes(`${chassisName} Master Catalog`);
}

function _identifyStaleSources(sources, chassisName, canonicalDriveSheetId, protectedIds, quarantinedIds, newSourceId) {
  if (!Array.isArray(sources)) throw new Error('Unrecognized NotebookLM source inventory');
  if (!sources.some(source => source.id === newSourceId)) throw new Error('Verified source absent from notebook inventory');

  return sources.filter(s => {
    const title = String(s.title || s.filename || '');
    const isDriveDuplicate = canonicalDriveSheetId && (s.drive_id === canonicalDriveSheetId || s.doc_id === canonicalDriveSheetId);
    const isManagedSource = _isManagedNotebookSourceTitle(title, chassisName) || isDriveDuplicate || quarantinedIds.has(s.id);
    return (
      isManagedSource &&
      s.id !== undefined &&
      !protectedIds.has(s.id) &&
      s.id !== newSourceId
    );
  });
}

function _recordSyncAttempt(payloadPath, chassisName, effectiveNotebookId, newSourceId, allowSourceDeletion, remainingSourceIds, contentFingerprints, legacyFingerprint) {
  const attemptDir = path.join(path.dirname(payloadPath), 'history', 'source_sync_attempts');
  fs.mkdirSync(attemptDir, { recursive: true });
  const attemptPath = path.join(attemptDir, `${Date.now()}-${process.pid}.json`);
  const attempt = {
    product: chassisName,
    notebookId: effectiveNotebookId,
    replacementSourceId: newSourceId,
    verifiedAt: new Date().toISOString(),
    contentFingerprints,
    legacyFingerprint,
    retirementRequested: allowSourceDeletion,
    plannedRetirementIds: remainingSourceIds,
    status: 'REPLACEMENT_VERIFIED'
  };
  safeWriteJsonAtomic(attemptPath, attempt);
  return { attemptPath, attempt };
}

function _executeSourceDeletions(candidatesToRetire, execFileSync, extendedPath) {
  const retiredSourceIds = [];
  const retirementErrors = [];
  for (const stale of candidatesToRetire) {
    try {
      execFileSync('nlm', ['source', 'delete', stale.id, '--confirm'], {
        encoding: 'utf-8',
        timeout: 600000,
        env: require('../notebook/nlm_transport.js').nlmEnvironment(extendedPath)
      });
      retiredSourceIds.push(stale.id);
    } catch (error) {
      retirementErrors.push(error.message);
    }
  }
  return { retiredSourceIds, retirementErrors };
}

function _cleanupQuarantinedIdsInConfig(configPath, chassisName, retiredSourceIds, quarantinedIds) {
  if (!configPath || !fs.existsSync(configPath) || !retiredSourceIds.some(id => quarantinedIds.has(id))) {
    return;
  }
  try {
    withFileLock(configPath, () => {
      const cfg = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      const entry = cfg.notebooks?.[chassisName];
      if (entry && typeof entry === 'object' && Array.isArray(entry.quarantinedSourceIds)) {
        entry.quarantinedSourceIds = entry.quarantinedSourceIds.filter(id => !retiredSourceIds.includes(id));
        safeWriteJsonAtomic(configPath, cfg);
      }
    });
  } catch { /* ignore */ }
}

function _verifyPostRetirementInventory(execFileSync, effectiveNotebookId, extendedPath, newSourceId, protectedIds, quarantinedIds, chassisName) {
  const after = JSON.parse(execNlmRead(execFileSync, ['source', 'list', effectiveNotebookId, '--json'], {
    encoding: 'utf-8',
    timeout: 600000,
    maxBuffer: 32 * 1024 * 1024
  }, extendedPath));
  if (!Array.isArray(after) || !after.some(source => source.id === newSourceId)) {
    throw new Error('Replacement source missing from post-retirement inventory');
  }
  return after
    .filter(source => source.id !== newSourceId && !protectedIds.has(source.id) && (_isManagedNotebookSourceTitle(source.title || source.filename, chassisName) || quarantinedIds.has(source.id)))
    .map(source => source.id);
}

function retireStaleNotebookSources({
  effectiveNotebookId,
  chassisName,
  newSourceId,
  previousSourceId,
  canonicalDriveSheetId,
  allowSourceDeletion,
  cfgEntry,
  execFileSync,
  extendedPath,
  payloadPath,
  contentFingerprints,
  legacyFingerprint,
  configPath
}) {
  let retiredSourceIds = [];
  let retirementErrors = [];
  let remainingSourceIds = [previousSourceId].filter(id => id && id !== newSourceId);

  try {
    const listOutput = execNlmRead(execFileSync, ['source', 'list', effectiveNotebookId, '--json'], {
      encoding: 'utf-8',
      timeout: 600000,
      maxBuffer: 32 * 1024 * 1024
    }, extendedPath);
    const sources = JSON.parse(listOutput);
    const protectedIds = new Set([...(cfgEntry?.officialSourceIds || []), ...(cfgEntry?.verifiedLearningSourceIds || []), cfgEntry?.runningKnowledgeSourceId].filter(Boolean));
    const quarantinedIds = new Set(Array.isArray(cfgEntry?.quarantinedSourceIds) ? cfgEntry.quarantinedSourceIds.filter(Boolean) : []);

    const staleSources = _identifyStaleSources(sources, chassisName, canonicalDriveSheetId, protectedIds, quarantinedIds, newSourceId);
    remainingSourceIds = staleSources.map(source => source.id);

    const { attemptPath, attempt } = _recordSyncAttempt(payloadPath, chassisName, effectiveNotebookId, newSourceId, allowSourceDeletion, remainingSourceIds, contentFingerprints, legacyFingerprint);

    const ownedIds = new Set([
      previousSourceId,
      cfgEntry?.lastSyncedSourceId,
      cfgEntry?.driveSourceId,
      ...(cfgEntry?.certifiedCatalogSourceIds || []),
      ...(cfgEntry?.canonicalKnowledgeSourceIds || []),
      ...quarantinedIds
    ].filter(Boolean));

    const isCatalogSnapshotTitle = title => String(title || '').startsWith(`${chassisName}_OCA_Catalog_`)
      || String(title || '') === `notebook_sync_payload_${chassisName}.md`
      || String(title || '') === `${chassisName} Canonical Knowledge`;

    const candidatesToRetire = allowSourceDeletion
      ? staleSources.filter(source => ownedIds.has(source.id) || isCatalogSnapshotTitle(source.title || source.filename))
      : [];

    if (allowSourceDeletion) {
      const delResult = _executeSourceDeletions(candidatesToRetire, execFileSync, extendedPath);
      retiredSourceIds = delResult.retiredSourceIds;
      retirementErrors = delResult.retirementErrors;

      remainingSourceIds = _verifyPostRetirementInventory(execFileSync, effectiveNotebookId, extendedPath, newSourceId, protectedIds, quarantinedIds, chassisName);
      _cleanupQuarantinedIdsInConfig(configPath, chassisName, retiredSourceIds, quarantinedIds);
    }

    safeWriteJsonAtomic(attemptPath, {
      ...attempt,
      retiredSourceIds,
      remainingSourceIds,
      retirementErrors,
      status: remainingSourceIds.length || retirementErrors.length ? 'RETIREMENT_PENDING' : 'CONSOLIDATED'
    });
  } catch (error) {
    retirementErrors.push(error.message);
  }

  if (allowSourceDeletion && (retirementErrors.length || remainingSourceIds.length)) {
    throw new Error(`Source retirement unverified: ${remainingSourceIds.length} old source(s); ${retirementErrors.join('; ')}`);
  }

  return { retiredSourceIds, remainingSourceIds, retirementErrors };
}

function _loadAndResolveNotebookConfig(configPath, chassisName, notebookId) {
  let notebookCfg = {};
  if (fs.existsSync(configPath)) {
    try {
      notebookCfg = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    } catch { /* ignore */ }
  }

  const mapped = notebookCfg.notebooks?.[chassisName];
  const mappedId = typeof mapped === 'string' ? mapped : mapped?.notebookId;
  const effectiveNotebookId = mappedId && (!notebookId || notebookId.trim() === mappedId.trim())
    ? mappedId.trim() : null;
  const cfgEntry = (notebookCfg.notebooks && notebookCfg.notebooks[chassisName]) || null;

  return { notebookCfg, cfgEntry, effectiveNotebookId };
}

function _runSyncPreflightValidations({ options, execFileSync, extendedPath, payloadPath, chassisName, notebookCfg }) {
  if (!options.skipAuthPreflight && execFileSync === defaultExecFileSync) {
    try {
      const authCheck = execFileSync('nlm', ['login', '--check'], {
        encoding: 'utf-8',
        timeout: 75000,
        windowsHide: true,
        env: require('../notebook/nlm_transport.js').nlmEnvironment(extendedPath)
      });
      if (!authCheck.includes('Authentication valid')) {
        throw new Error('nlm login --check returned invalid authentication');
      }
    } catch (authErr) {
      let healed = null;
      try {
        const { checkAuthHealth } = require('../../maintenance/check_nlm_auth.js');
        healed = checkAuthHealth({ autoHeal: true });
      } catch (healCallErr) {
        healed = { valid: false, healError: healCallErr.message };
      }
      if (!healed || !healed.valid) {
        const healDiag = [healed?.healStatus, healed?.healError || healed?.error].filter(Boolean).join(': ');
        throw new Error(
          `NotebookLM credentials are stale or expired (${authErr.message.trim()}` +
          `${healDiag ? `; heal=${healDiag}` : ''}). ` +
          `Please re-authenticate proactively by running in PowerShell: npm run auth:nlm:heal`
        );
      }
    }
  }

  const payloadDir = path.dirname(payloadPath);
  if (options.skipCatalogQualityCheck) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('[INV-105] skipCatalogQualityCheck is strictly prohibited in production.');
    }
    const testsRoot = path.resolve(__dirname, '../../../tests');
    const entry = path.resolve(process.argv[1] || '.');
    const relative = path.relative(testsRoot, entry);
    const isEnclosedTest = !relative.startsWith('..') && !path.isAbsolute(relative) && /^test_.*\.js$/i.test(path.basename(entry));
    const isTestContext = Boolean(process.env.NODE_TEST_CONTEXT) || process.env.NODE_ENV === 'test' || isEnclosedTest;
    if (!isTestContext) {
      throw new Error('[INV-105] skipCatalogQualityCheck is restricted to test harnesses only.');
    }
  } else {
    const { assertScrapedCatalogQuality } = require('../catalog/catalog_freshness_guard.js');
    assertScrapedCatalogQuality(payloadDir, {
      chassisName,
      throwOnError: true,
      requireHumanConfirmation: options.requireHumanConfirmation === true,
      humanConfirmed: options.humanConfirmed === true
    });
  }

  assertPayloadProductIsolation(fs.readFileSync(payloadPath, 'utf8'), chassisName, notebookCfg);
}

function _prepareMarkdownPayloadIfLegacy({ payloadPath, chassisName, cfgEntry, execFileSync, extendedPath }) {
  const payloadDir = path.dirname(payloadPath);
  const csv = refreshMasterCatalogCsv(payloadPath, chassisName);
  const humanWorkbook = require('./human_workbook_sync.js').publishHumanWorkbook({
    cfgEntry, chassisName, csvPath: csv, payloadPath, run: execFileSync,
    env: require('../notebook/nlm_transport.js').nlmEnvironment(extendedPath)
  });
  let driveSyncStatus = 'NOT_CONFIGURED';
  let canonicalDriveSheetId = null;
  let canonicalDriveSheetUrl = null;

  if (humanWorkbook) {
    driveSyncStatus = 'HUMAN_WORKBOOK_WRITTEN_AND_READBACK_VERIFIED';
    canonicalDriveSheetId = humanWorkbook.spreadsheetId;
    canonicalDriveSheetUrl = humanWorkbook.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${humanWorkbook.spreadsheetId}/edit`;
    safeWriteJsonAtomic(path.join(payloadDir, 'history', 'human_workbook_sync.json'), sanitizeOperationalEvidence(humanWorkbook));
  }
  const datasets = require('./google_sheets_writer.js').buildKnowledgeWorkbookDatasets(csv, payloadPath, { chassisName });
  const legacyFingerprint = datasets.fingerprints.combined;
  const baseText = fs.readFileSync(payloadPath, 'utf8').split('\n<!-- MANAGED_FULL_CATALOG -->')[0];
  const projection = require('./semantic_workbook_projection').projectWorkbookToMarkdown(datasets.workbookTabs);
  const fullPayloadContent = `${baseText}\n<!-- MANAGED_FULL_CATALOG -->\nContent fingerprint: ${legacyFingerprint}\n\n${projection.markdown}\n`;
  const tmpProjPath = `${payloadPath}.${Date.now()}.proj.tmp`;
  fs.writeFileSync(tmpProjPath, fullPayloadContent, 'utf8');
  try { if (fs.existsSync(payloadPath)) fs.unlinkSync(payloadPath); } catch (_) {}
  try {
    fs.renameSync(tmpProjPath, payloadPath);
  } catch (_) {
    fs.copyFileSync(tmpProjPath, payloadPath);
    try { fs.unlinkSync(tmpProjPath); } catch (__) {}
  }

  return { legacyFingerprint, canonicalDriveSheetId, canonicalDriveSheetUrl, driveSyncStatus };
}

function _hasVerifiedCurrentCatalogPublication(existing, chassisName, payloadPath) {
  if (!existing || typeof existing !== 'object') return false;
  if (!existing.lastSyncedSourceId || !Array.isArray(existing.certifiedCatalogSourceIds) || existing.certifiedCatalogSourceIds.length === 0) {
    return false;
  }
  const expectedCatSha = existing.lastArtifactHashes?.['Catalog.json'] || existing.lastCatalogSha256;
  if (!expectedCatSha || !payloadPath) return false;
  const catPath = path.join(path.dirname(payloadPath), `${chassisName}_Catalog.json`);
  if (!fs.existsSync(catPath)) return false;
  try {
    const currentCatSha = require('crypto').createHash('sha256').update(fs.readFileSync(catPath)).digest('hex');
    return currentCatSha === expectedCatSha;
  } catch {
    return false;
  }
}

function _recordFailedSyncAttempt(configPath, chassisName, cliErr, payloadPath = null) {
  if (fs.existsSync(configPath)) {
    try {
      const { sanitizeNlmCliError } = require('../notebook/nlm_transport.js');
      const cleanErrMsg = sanitizeNlmCliError(cliErr);
      withFileLock(configPath, () => {
        const cfg = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (cfg.notebooks && cfg.notebooks[chassisName]) {
          const existing = cfg.notebooks[chassisName];
          const preserveVerified = _hasVerifiedCurrentCatalogPublication(existing, chassisName, payloadPath);
          cfg.notebooks[chassisName] = {
            ...(typeof existing === 'object' ? existing : { notebookId: existing }),
            lastSyncAttemptAt: new Date().toISOString(),
            lastSyncAttemptStatus: preserveVerified ? 'FAILED_PRESERVED_VERIFIED_PUBLICATION' : 'FAILED',
            lastSyncError: cleanErrMsg,
            cloudSyncState: preserveVerified ? 'VERIFIED' : 'FAILED'
          };
          safeWriteJsonAtomic(configPath, cfg);
        }
      });
    } catch {}
  }
}

function _applyPostflightSyncDetails(postflight, newSourceId, details, verifiedAt) {
  postflight.cloudSyncState = 'CLOUD_VERIFIED';
  if (details.notebookId) postflight.notebookId = details.notebookId;
  if (newSourceId) postflight.verifiedSourceId = newSourceId;
  if (details.verifiedSourceName) postflight.verifiedSourceName = details.verifiedSourceName;
  if (details.payloadSha256) postflight.payloadSha256 = details.payloadSha256;
  if (details.readbackVerified !== undefined) postflight.readbackVerified = Boolean(details.readbackVerified);
  if (details.canaryVerified !== undefined) postflight.canaryVerified = details.canaryVerified;
  postflight.cloudVerifiedAt = verifiedAt;
}

function _syncPostflightVerificationReceipt(payloadDir, newSourceId, details = {}) {
  if (!payloadDir) return;
  const receiptPath = path.join(payloadDir, 'scraping_verification_receipt.json');
  if (!fs.existsSync(receiptPath)) return;
  try {
    const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf-8'));
    if (receipt?.postflight && typeof receipt.postflight === 'object') {
      const verifiedAt = new Date().toISOString();
      _applyPostflightSyncDetails(receipt.postflight, newSourceId, details, verifiedAt);
      if (receipt.postflight.qualityAuditPassed && receipt.postflight.diffSummaryPresent) {
        receipt.postflight.pass = true;
        receipt.postflight.status = 'VERIFIED';
        receipt.verifiedAt = verifiedAt;
        receipt.overallPass = Boolean(receipt.preflight?.pass !== false);
      }
      safeWriteJsonAtomic(receiptPath, sanitizeOperationalEvidence(receipt));
    }
  } catch {}
}

function _computeRawFileSha256(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    return require('crypto').createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
  } catch {
    return null;
  }
}

function _commitCandidateActivation({ CONFIG_NOTEBOOKS, chassisName, effectiveNotebookId, result, totalRulesCount, driveSourceVerified, payloadPath }) {
  let activationCommitted = false;
  const payloadSha256 = _computeRawFileSha256(payloadPath);
  let updatedResult = {
    ...result,
    notebookId: result?.notebookId || effectiveNotebookId,
    ...(payloadSha256 ? { payloadSha256 } : {})
  };

  try {
    const payloadDir = path.dirname(payloadPath);
    withFileLock(CONFIG_NOTEBOOKS, () => {
      const cfg = JSON.parse(fs.readFileSync(CONFIG_NOTEBOOKS, 'utf-8'));
      if (!cfg.notebooks?.[chassisName] || (cfg.notebooks[chassisName].notebookId || cfg.notebooks[chassisName]) !== effectiveNotebookId) {
        throw new Error('Notebook mapping changed or disappeared before candidate activation.');
      }
      const existing = typeof cfg.notebooks[chassisName] === 'string'
        ? { notebookId: cfg.notebooks[chassisName] }
        : cfg.notebooks[chassisName];
      let payloadChecksum = null;
      if (payloadPath && fs.existsSync(payloadPath)) {
        try {
          const crypto = require('crypto');
          const normalizedPayload = normalizeLearningText(fs.readFileSync(payloadPath, 'utf8'));
          payloadChecksum = crypto.createHash('sha256').update(normalizedPayload).digest('hex');
        } catch {}
      }

      const catPath = path.join(payloadDir, `${chassisName}_Catalog.json`);
      const lastCatalogSha256 = fs.existsSync(catPath) ? require('crypto').createHash('sha256').update(fs.readFileSync(catPath)).digest('hex') : null;

      const lastArtifactHashes = Object.fromEntries(['Catalog.json', 'Services.json', 'Catalog_Rules.json', 'OCA_Catalog.xlsx'].map(suffix => {
        const artPath = path.join(payloadDir, `${chassisName}_${suffix}`);
        return [suffix, fs.existsSync(artPath) ? require('crypto').createHash('sha256').update(fs.readFileSync(artPath)).digest('hex') : null];
      }));

      cfg.notebooks[chassisName] = {
        ...existing,
        queryEnabled: true,
        lastSyncedAt: new Date().toISOString(),
        lastSyncDeltaCount: totalRulesCount,
        cloudSyncState: 'VERIFIED',
        lastSyncAttemptStatus: 'VERIFIED',
        lastSyncError: null,
        isolationLevel: 'CHASSIS_SPECIFIC',
        lastSyncedSourceName: result.newSourceName,
        trustedSourceIds: buildTrustedSourceIds({ ...existing, certifiedCatalogSourceIds: [] }, result.newSourceId, driveSourceVerified),
        lastCatalogSha256,
        lastArtifactHashes,
        canonicalKnowledgeSourceIds: Array.from(new Set([result.newSourceId, driveSourceVerified].filter(Boolean))),
        certifiedCatalogSourceIds: Array.from(new Set([result.newSourceId, driveSourceVerified].filter(Boolean))),
        ...(payloadChecksum ? { lastPayloadChecksum: payloadChecksum } : {}),
        ...(result.contentFingerprints ? { lastContentFingerprints: result.contentFingerprints } : {}),
        ...(result.canonicalDriveSheetId ? { driveSheetId: result.canonicalDriveSheetId } : {}),
        ...(result.canonicalDriveSheetUrl ? { driveSheetUrl: result.canonicalDriveSheetUrl } : {}),
        ...(result.canonicalDriveSourceId ? { driveSourceId: result.canonicalDriveSourceId } : {}),
        ...(result.newSourceId ? { lastSyncedSourceId: result.newSourceId } : {})
      };
      safeWriteJsonAtomic(CONFIG_NOTEBOOKS, cfg);
    });
    _syncPostflightVerificationReceipt(payloadDir, result.newSourceId, {
      notebookId: effectiveNotebookId,
      verifiedSourceName: result.newSourceName,
      payloadSha256,
      readbackVerified: result.readbackVerified,
      canaryVerified: result.canaryVerified
    });
    activationCommitted = true;
  } catch (metadataErr) {
    updatedResult = {
      ...updatedResult,
      success: false,
      mode: 'CLOUD_VERIFIED_METADATA_FAILED',
      message: `${updatedResult.message} Local NotebookLM trust metadata could not be persisted: ${metadataErr.message}`,
      activationStatus: 'ACTIVATION_PENDING',
      candidateCleanupPending: true
    };
    try {
      const pendingPath = path.join(path.dirname(payloadPath), 'history', 'source_sync_attempts', `${Date.now()}-${process.pid}-activation-pending.json`);
      safeWriteJsonAtomic(pendingPath, {
        product: chassisName, notebookId: effectiveNotebookId,
        sourceId: result.newSourceId, status: 'ACTIVATION_PENDING', candidateCleanupPending: true,
        previousSourcePreserved: true, error: metadataErr.message, recordedAt: new Date().toISOString()
      });
      updatedResult.pendingAttemptPath = pendingPath;
    } catch (receiptError) { updatedResult.pendingReceiptError = receiptError.message; }
  }

  return { updatedResult, activationCommitted };
}

function _retireOldSourcesAfterCommit({ result, retirementRequest, options }) {
  try {
    const retirement = retireStaleNotebookSources(retirementRequest);
    result.retiredSourceIds = [...new Set(retirement.retiredSourceIds)];
    result.staleSourceIds = retirement.remainingSourceIds;
    result.retirementErrors = retirement.retirementErrors;
    result.consolidationVerified = retirement.remainingSourceIds.length === 0;
  } catch (error) {
    if (options.confirmSourceRetirement === true) {
      result.success = false;
      result.message = `Source retirement failed: ${error.message}`;
    }
    result.consolidationVerified = false;
    result.retirementErrors = [error.message];
  }
}

function _performCandidateUpload(params) {
  const {
    useCanonicalDrive, effectiveNotebookId, payloadPath, canonicalSourceName,
    chassisName, cfgEntry, execFileSync, extendedPath, legacyFingerprint,
    initialCanonicalDriveSheetId, initialCanonicalDriveSheetUrl, canonicalDriveSourceId,
    CONFIG_NOTEBOOKS
  } = params;

  let newSourceId = null;
  let canonicalDriveSheetId = initialCanonicalDriveSheetId;
  let canonicalDriveSheetUrl = initialCanonicalDriveSheetUrl;
  let driveSyncStatus = 'NOT_CONFIGURED';
  let driveSourceVerified = null;
  let contentFingerprints = null;

  if (!useCanonicalDrive) {
    const legacyResult = uploadAndVerifyLegacyFileCandidate({
      effectiveNotebookId,
      payloadPath,
      canonicalSourceName,
      chassisName,
      execFileSync,
      extendedPath,
      legacyFingerprint,
      configPath: CONFIG_NOTEBOOKS
    });
    newSourceId = legacyResult.newSourceId;
    if (!newSourceId && legacyResult.stdout) {
      const idMatchFallback = legacyResult.stdout.match(/source[^:]*(?:added|id)[^:]*:\s*([\w-]+)/i) ||
                              legacyResult.stdout.match(/"id"\s*:\s*"([^"]+)"/i) ||
                              legacyResult.stdout.match(/\bsrc_([\w-]+)/i);
      if (idMatchFallback) newSourceId = idMatchFallback[1];
    }
  } else {
    const driveResult = syncAndVerifyCanonicalDriveWorkbook({
      effectiveNotebookId,
      payloadPath,
      chassisName,
      cfgEntry,
      execFileSync,
      extendedPath,
      canonicalDriveSheetId,
      canonicalDriveSheetUrl,
      canonicalDriveSourceId
    });
    newSourceId = driveResult.newSourceId;
    canonicalDriveSheetId = driveResult.canonicalDriveSheetId;
    canonicalDriveSheetUrl = driveResult.canonicalDriveSheetUrl;
    driveSyncStatus = driveResult.driveSyncStatus;
    driveSourceVerified = driveResult.driveSourceVerified;
    contentFingerprints = driveResult.contentFingerprints;
  }

  if (!newSourceId) {
    throw new Error(`Transactional Sync Failed: no verified canonical source is active for ${chassisName}. Old source remains active.`);
  }

  return {
    newSourceId,
    canonicalDriveSheetId,
    canonicalDriveSheetUrl,
    canonicalDriveSourceId,
    driveSyncStatus,
    driveSourceVerified,
    contentFingerprints
  };
}

function syncToNotebookLMWithinLease(notebookId, payloadPath, chassisName = 'Unknown_Chassis', totalRulesCount = 0, options = {}) {
  const execFileSync = options.execFileSync || defaultExecFileSync;
  const CONFIG_NOTEBOOKS = options.notebookConfigPath || path.join(PROJECT_ROOT, 'scripts', 'config', 'notebooks.json');
  let result = null;
  let retirementRequest = null;
  let driveSyncStatus = 'NOT_CONFIGURED';
  let driveSourceVerified = null;
  let contentFingerprints = options.contentFingerprints || null;
  const capturedAt = require('../catalog/catalog_freshness_guard.js').safeDate(options.capturedAt);
  const captureDate = capturedAt ? capturedAt.toISOString().slice(0, 10) : 'capture_date_unknown';
  const canonicalSourceName = `${chassisName}_OCA_Catalog_${captureDate}`;

  const { notebookCfg, cfgEntry, effectiveNotebookId } = _loadAndResolveNotebookConfig(CONFIG_NOTEBOOKS, chassisName, notebookId);

  if (!effectiveNotebookId) {
    return {
      success: false,
      mode: 'FAIL_CLOSED_UNMAPPED',
      notebookId: null,
      payloadPath,
      canonicalSourceName,
      message: `Sync aborted: No dedicated NotebookLM mapping configured for "${chassisName}". Fails closed to local evaluation without corrupting other product notebooks.`
    };
  }

  // CI / Offline Guardrail
  if (process.env.CI || process.env.GITHUB_ACTIONS) {
    return {
      success: false,
      cloudVerified: false,
      mode: 'CI_OFFLINE_LOCAL_ONLY',
      notebookId: effectiveNotebookId,
      payloadPath,
      canonicalSourceName,
      message: `CI Mode: local payload verified at ${payloadPath}; no NotebookLM cloud synchronization was attempted.`
    };
  }

  try {
    const envPath = process.env.PATH || '';
    const homeBin = path.join(os.homedir(), '.local', 'bin');
    const extendedPath = [homeBin, envPath].filter(Boolean).join(path.delimiter);

    const previousSourceId = (cfgEntry && typeof cfgEntry === 'object') ? cfgEntry.lastSyncedSourceId : null;
    const allowSourceDeletion = options.confirmSourceRetirement === true;
    const useCanonicalDrive = cfgEntry?.canonicalDriveEnabled === true;
    let canonicalDriveSheetId = cfgEntry?.driveSheetId || null;
    let canonicalDriveSheetUrl = cfgEntry?.driveSheetUrl || null;
    let canonicalDriveSourceId = cfgEntry?.driveSourceId || null;

    _runSyncPreflightValidations({ options, execFileSync, extendedPath, payloadPath, chassisName, notebookCfg });

    let legacyFingerprint = null;
    if (!useCanonicalDrive) {
      const legacyPrep = _prepareMarkdownPayloadIfLegacy({ payloadPath, chassisName, cfgEntry, execFileSync, extendedPath });
      legacyFingerprint = legacyPrep.legacyFingerprint;
      if (legacyPrep.driveSyncStatus !== 'NOT_CONFIGURED') {
        driveSyncStatus = legacyPrep.driveSyncStatus;
        canonicalDriveSheetId = legacyPrep.canonicalDriveSheetId;
        canonicalDriveSheetUrl = legacyPrep.canonicalDriveSheetUrl;
      }
    }

    const uploadOutcome = _performCandidateUpload({
      useCanonicalDrive,
      effectiveNotebookId,
      payloadPath,
      canonicalSourceName,
      chassisName,
      cfgEntry,
      execFileSync,
      extendedPath,
      legacyFingerprint,
      initialCanonicalDriveSheetId: canonicalDriveSheetId,
      initialCanonicalDriveSheetUrl: canonicalDriveSheetUrl,
      canonicalDriveSourceId,
      CONFIG_NOTEBOOKS
    });

    const newSourceId = uploadOutcome.newSourceId;
    canonicalDriveSheetId = uploadOutcome.canonicalDriveSheetId;
    canonicalDriveSheetUrl = uploadOutcome.canonicalDriveSheetUrl;
    canonicalDriveSourceId = uploadOutcome.canonicalDriveSourceId;
    contentFingerprints = uploadOutcome.contentFingerprints;
    driveSyncStatus = uploadOutcome.driveSyncStatus;
    driveSourceVerified = uploadOutcome.driveSourceVerified;

    retirementRequest = {
      effectiveNotebookId,
      chassisName,
      newSourceId,
      previousSourceId,
      canonicalDriveSheetId,
      allowSourceDeletion,
      cfgEntry,
      execFileSync,
      extendedPath,
      payloadPath,
      contentFingerprints,
      legacyFingerprint,
      configPath: CONFIG_NOTEBOOKS
    };
    const remainingSourceIds = [previousSourceId].filter(id => id && id !== newSourceId);

    result = {
      success: true,
      cloudVerified: true,
      mode: 'CLI',
      notebookId: effectiveNotebookId,
      newSourceId,
      newSourceName: useCanonicalDrive ? `${chassisName} Canonical Knowledge` : canonicalSourceName,
      readbackVerified: true,
      canaryVerified: true,
      driveSyncStatus,
      consolidationVerified: remainingSourceIds.length === 0,
      retiredSourceIds: [],
      retirementErrors: [],
      contentFingerprints,
      canonicalDriveSheetId,
      canonicalDriveSheetUrl,
      canonicalDriveSourceId,
      staleSourceIds: remainingSourceIds,
      message: `${useCanonicalDrive ? 'Refreshed' : 'Uploaded'} and canary-verified "${useCanonicalDrive ? `${chassisName} Canonical Knowledge` : canonicalSourceName}" in NotebookLM (${effectiveNotebookId}). Existing sources were preserved unless explicit retirement was confirmed.`
    };
  } catch (cliErr) {
    result = {
      success: false,
      cloudVerified: false,
      mode: 'MCP_OR_MANUAL',
      notebookId: effectiveNotebookId,
      payloadPath,
      canonicalSourceName,
      mcpToolName: 'source_add',
      mcpServer: 'gemini-notebook-mcp',
      message: `CLI sync unavailable (${cliErr.message}). Payload ready at ${payloadPath}. Upload as "${canonicalSourceName}" via gemini-notebook-mcp source_add or nlm CLI.`
    };

    _recordFailedSyncAttempt(CONFIG_NOTEBOOKS, chassisName, cliErr, payloadPath);
  }

  // Activate the verified candidate durably before retiring any prior source.
  let activationCommitted = false;
  if (result && result.success) {
    const commitOutcome = _commitCandidateActivation({
      CONFIG_NOTEBOOKS,
      chassisName,
      effectiveNotebookId,
      result,
      totalRulesCount,
      driveSourceVerified,
      payloadPath
    });
    result = commitOutcome.updatedResult;
    activationCommitted = commitOutcome.activationCommitted;
  }

  if (result?.success && activationCommitted && retirementRequest) {
    _retireOldSourcesAfterCommit({ result, retirementRequest, options });
  }

  return result;
}

function _reconcileVerifiedCapturePublication(payloadPath, chassisName, result) {
  if (!result?.success || !result.payloadSha256) return;
  try {
    require('../catalog/catalog_capture_receipt.js').reconcileCapturePublication(path.dirname(payloadPath), chassisName, result);
  } catch (error) {
    console.warn(`Capture publication receipt could not be updated for ${chassisName}: ${error.message}`);
  }
}

module.exports = {
  assertPayloadProductIsolation,
  buildTrustedSourceIds,
  isGroundedCanary,
  isDriveFreshnessReportClean,
  isTargetDriveSourceFresh,
  refreshMasterCatalogCsv,
  syncToNotebookLM,
  recordSourceRecoveryAction,
  updateSourceRecoveryAction,
  processSourceRecoveryQueue,
  readRecoveryQueue,
  _recordFailedSyncAttempt,
  _hasVerifiedCurrentCatalogPublication,
  RECOVERY_QUEUE_PATH
};
