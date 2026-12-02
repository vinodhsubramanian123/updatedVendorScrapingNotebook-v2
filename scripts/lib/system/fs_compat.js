'use strict';
/**
 * scripts/lib/fs_compat.js — Cross-Platform Filesystem Helpers
 *
 * Safe file movement across drives (Windows EXDEV fallback), path normalization,
 * and safe directory cleanup.
 */

const fs   = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * Move a file cross-platform. Handles EXDEV error when moving across drive boundaries on Windows.
 * @param {string} src
 * @param {string} dest
 */
function moveFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  try {
    fs.renameSync(src, dest);
  } catch (err) {
    if (err.code === 'EXDEV' || err.code === 'EPERM') {
      fs.copyFileSync(src, dest);
      fs.unlinkSync(src);
    } else {
      throw err;
    }
  }
}

/**
 * Normalize path to forward slashes for cross-platform regex matching and Markdown links.
 * @param {string} p
 * @returns {string}
 */
function toForwardSlash(p) {
  if (!p) return '';
  return p.replace(/\\/g, '/');
}

/**
 * Safe PDF cleanup helper — only removes stray PDFs created within maxAgeMs (default: 2 minutes)
 * to avoid deleting unrelated user documents.
 * @param {string} dir
 * @param {string} destPath
 * @param {number} [maxAgeMs=120000]
 */
function cleanStrayPDFs(dir, destPath, maxAgeMs = 120000) {
  if (!fs.existsSync(dir)) return;
  const now = Date.now();
  const files = fs.readdirSync(dir);

  for (const file of files) {
    if (!file.endsWith('.pdf')) continue;
    const fullPath = path.join(dir, file);
    if (path.resolve(fullPath) === path.resolve(destPath)) continue;

    try {
      const stats = fs.statSync(fullPath);
      if (now - stats.mtimeMs <= maxAgeMs) {
        fs.unlinkSync(fullPath);
        console.log(`Cleaned stray temporary PDF: ${file}`);
      }
    } catch (e) {
      console.warn(`[WARN] [FS_COMPAT] Failed cleaning stray PDF ${file}: ${e.message}`);
    }
  }
}

/**
 * Safe atomic JSON write guardrail.
 * Validates JSON structure & non-emptiness before overwriting any rule or catalog JSON file.
 * Creates a .bak backup of existing file before atomic replace via .tmp file.
 * @param {string} destPath Target JSON filepath
 * @param {object} data Object to serialize
 * @param {object} options { minEntriesKey, minCount = 1, validateSchema = false }
 * @returns {object} { success: boolean, backupCreated: boolean, validation: object }
 */
function _checkMinEntriesGuardrail(data, destPath, options) {
  if (options.minEntriesKey) {
    const arr = data[options.minEntriesKey];
    const minCount = options.minCount || 1;
    if (!Array.isArray(arr) || arr.length < minCount) {
      throw new Error(`safeWriteJsonAtomic guardrail triggered: '${options.minEntriesKey}' has ${Array.isArray(arr) ? arr.length : 0} items, expected >= ${minCount}. Aborting overwrite of ${destPath}`);
    }
  }
}

function _validateCatalogSchemaIfApplicable(data, destPath, options) {
  const isCatalogJson = destPath.endsWith('_Catalog.json') || options.validateSchema;
  if (!isCatalogJson || !data.entries) return null;

  try {
    const { validateCatalogData } = require('./data_validator.js');
    const validationResult = validateCatalogData(data, { strictMode: options.strictMode !== false });
    if (!validationResult.isValid && options.rejectInvalid !== false) {
      throw new Error(`safeWriteJsonAtomic aborted: Schema integrity validation failed with ${validationResult.errors.length} error(s):\n  - ${validationResult.errors.join('\n  - ')}`);
    }
    return validationResult;
  } catch (valErr) {
    if (valErr.message.includes('safeWriteJsonAtomic aborted')) {
      throw valErr;
    }
    console.warn(`Warning: Could not run schema validator during safeWriteJsonAtomic for ${destPath}: ${valErr.message}`);
    return null;
  }
}

function _createFileBackup(destPath) {
  if (!fs.existsSync(destPath)) return false;
  try {
    fs.copyFileSync(destPath, `${destPath}.bak`);
    return true;
  } catch (bakErr) {
    console.warn(`Warning: Could not create backup file for ${destPath}: ${bakErr.message}`);
    return false;
  }
}

function _writeAndVerifyTmpFile(destPath, jsonString) {
  const trimmedJson = jsonString ? jsonString.trim() : '';
  if (!jsonString || (jsonString.length < 10 && trimmedJson !== '{}' && trimmedJson !== '[]')) {
    throw new Error(`safeWriteJsonAtomic aborted: generated JSON string is suspiciously small (${jsonString?.length || 0} bytes) for ${destPath}`);
  }

  const dir = path.dirname(destPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const tmpPath = `${destPath}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, jsonString, 'utf-8');

  try {
    const verifyRead = JSON.parse(fs.readFileSync(tmpPath, 'utf-8'));
    if (!verifyRead || typeof verifyRead !== 'object') {
      throw new Error('Temporary file verification failed');
    }
  } catch (verifyErr) {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    throw new Error(`safeWriteJsonAtomic verification failed for ${tmpPath}: ${verifyErr.message}`);
  }
  return tmpPath;
}

function _verifyFinalAndCleanup(destPath, backupCreated) {
  const bakPath = `${destPath}.bak`;
  try {
    const finalRead = JSON.parse(fs.readFileSync(destPath, 'utf-8'));
    if (!finalRead || typeof finalRead !== 'object') throw new Error('Final file is not a valid object');
    if (backupCreated && fs.existsSync(bakPath)) {
      fs.unlinkSync(bakPath);
    }
  } catch (finalVerifyErr) {
    console.error(`[ERROR] [FS_COMPAT] Final verification failed for ${destPath} — restoring from .bak: ${finalVerifyErr.message}`);
    if (backupCreated && fs.existsSync(bakPath)) {
      fs.copyFileSync(bakPath, destPath);
      console.warn(`[WARN] [FS_COMPAT] Restored ${destPath} from backup`);
    }
    throw new Error(`safeWriteJsonAtomic: final verification failed, reverted from backup: ${finalVerifyErr.message}`);
  }
}

function safeWriteJsonAtomic(destPath, data, options = {}) {
  if (!data || typeof data !== 'object') {
    throw new Error(`safeWriteJsonAtomic aborted: data is not a valid object for ${destPath}`);
  }

  _checkMinEntriesGuardrail(data, destPath, options);
  const validationResult = _validateCatalogSchemaIfApplicable(data, destPath, options);
  const jsonString = JSON.stringify(data, null, 2);
  const backupCreated = _createFileBackup(destPath);
  const tmpPath = _writeAndVerifyTmpFile(destPath, jsonString);

  moveFile(tmpPath, destPath);
  _verifyFinalAndCleanup(destPath, backupCreated);

  return { success: true, backupCreated, validation: validationResult };
}

/**
 * Recursively copy directory contents from srcDir to destDir.
 * @param {string} srcDir 
 * @param {string} destDir 
 */
function copyDirRecursive(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function _sleepSyncMs(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch (_) {}
}

function moveDirWithFallback(src, dest) {
  const retryable = new Set(['EPERM', 'EBUSY', 'EACCES']);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      fs.renameSync(src, dest);
      return;
    } catch (err) {
      if (attempt < 4 && retryable.has(err.code)) {
        _sleepSyncMs(150 * (attempt + 1));
        continue;
      }
      if (err.code === 'EXDEV' || retryable.has(err.code)) {
        copyDirRecursive(src, dest);
        try { fs.rmSync(src, { recursive: true, force: true }); } catch (_) {}
        return;
      }
      throw err;
    }
  }
}

/**
 * Promote an isolated staging directory to live workspace output path.
 * Prepare a complete sibling snapshot, then swap directories. Never merge a
 * partial capture into the active directory. Retain the prior snapshot/journal
 * for recovery; Windows has a short gap between the two rename operations.
 * @param {string} stagingDir Path to temporary staging folder
 * @param {string} liveTargetDir Destination live workspace path
 * @returns {object} { success: boolean, liveTargetDir: string }
 */
function mergeDirRecursive(sourceDir, destDir) {
  if (!fs.existsSync(sourceDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(sourceDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(sourceDir, entry.name);
    const dstPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      mergeDirRecursive(srcPath, dstPath);
    } else if (!fs.existsSync(dstPath)) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function preservePriorProductFiles(target, prepared) {
  if (!fs.existsSync(target)) return;
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.(?:xlsx?|xlsm|csv|pdf)$/i.test(entry.name)) continue;
    if (/_(?:OCA_Catalog\.xlsx|Master_Catalog\.csv)$/i.test(entry.name)) continue;
    const destination = path.join(prepared, entry.name);
    if (!fs.existsSync(destination)) fs.copyFileSync(path.join(target, entry.name), destination);
  }
  const legacyDeltas = path.join(target, 'catalog_deltas.json');
  const archivedDeltas = path.join(prepared, 'history', 'legacy_catalog_deltas.json');
  if (fs.existsSync(legacyDeltas) && !fs.existsSync(archivedDeltas)) {
    fs.mkdirSync(path.dirname(archivedDeltas), { recursive: true });
    fs.copyFileSync(legacyDeltas, archivedDeltas);
  }
}

function promotionLease(target) {
  const name = 'promotion-' + require('crypto').createHash('sha256').update(target.toLowerCase()).digest('hex').slice(0, 24);
  return require('./workflow_lease.js').acquireWorkflowLease(name, path.join(path.dirname(target), '.promotion-locks'));
}

function recoverPromotionUnderLease(target) {
  const parent = path.dirname(target);
  const prefix = path.join(parent, '.' + path.basename(target) + '.promotion');
  if (fs.existsSync(prefix + '.lock')) throw new Error('Legacy promotion lock requires verified owner recovery.');
  const journalFiles = fs.existsSync(parent) ? fs.readdirSync(parent)
    .filter(name => name.startsWith(path.basename(prefix) + '.') && name.endsWith('.json')) : [];
  const recoveries = [];
  for (const file of journalFiles) {
    const journalPath = path.join(parent, file);
    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8'));
    const identity = prefix + '.' + journal.transactionId;
    if (!/^[a-z0-9-]+$/i.test(journal.transactionId || '') || path.resolve(journal.target || '') !== target ||
        journalPath !== identity + '.json' || journal.backup !== identity + '.previous' ||
        journal.prepared !== identity + '.next') throw new Error('Invalid promotion journal paths.');
    for (const location of [target, journal.backup, journal.prepared]) {
      if (fs.existsSync(location) && (!fs.lstatSync(location).isDirectory() || fs.lstatSync(location).isSymbolicLink())) throw new Error('Promotion recovery requires real directories.');
    }
    if (['COMMITTED', 'ROLLED_BACK'].includes(journal.status)) continue;
    if (fs.existsSync(journal.backup)) {
      if (fs.existsSync(target)) {
        if (fs.existsSync(journal.prepared)) throw new Error('Ambiguous promotion recovery; preserve all snapshots.');
        moveDirWithFallback(target, journal.prepared);
      }
      moveDirWithFallback(journal.backup, target);
    } else if (journal.baselineExisted === false && fs.existsSync(target) && !fs.existsSync(journal.prepared)) {
      moveDirWithFallback(target, journal.prepared);
    } else if (!fs.existsSync(journal.prepared)) {
      throw new Error('Promotion recovery has no verified prior/prepared snapshot.');
    }
    journal.status = 'ROLLED_BACK';
    journal.recoveryNote = 'Baseline restored; uncommitted snapshot retained';
    safeWriteJsonAtomic(journalPath, journal);
    recoveries.push({ file, action: 'RECOVERED_BASELINE' });
  }
  return { recovered: recoveries.length > 0, recoveries };
}

function recoverUnfinishedPromotion(liveTargetDir) {
  const target = path.resolve(liveTargetDir);
  if (target === path.parse(target).root) throw new Error('Root recovery is forbidden.');
  const release = promotionLease(target);
  try { return recoverPromotionUnderLease(target); } finally { release(); }
}

function _assertPromotionDirectoriesValid(stage, target) {
  const within = (parent, child) => { const rel = path.relative(parent, child); return !rel || (!rel.startsWith('..') && !path.isAbsolute(rel)); };
  if (within(stage, target) || within(target, stage) || target === path.parse(target).root) {
    throw new Error('Overlapping or root promotion paths are forbidden.');
  }
  if (!fs.statSync(stage).isDirectory() || fs.lstatSync(stage).isSymbolicLink()) {
    throw new Error('Staging must be a real directory.');
  }
  if (fs.existsSync(target) && (!fs.statSync(target).isDirectory() || fs.lstatSync(target).isSymbolicLink())) {
    throw new Error('Live target must be a real directory.');
  }
}

function _preparePromotionStagedCopy(stage, target, prepared, parent, prefix, journalPath, journal) {
  for (const file of fs.readdirSync(parent).filter(name => name.startsWith(path.basename(prefix)) && name.endsWith('.json'))) {
    const previous = JSON.parse(fs.readFileSync(path.join(parent, file), 'utf8'));
    if (!['COMMITTED', 'ROLLED_BACK'].includes(previous.status)) throw new Error(`Unfinished promotion requires recovery: ${file}`);
  }
  safeWriteJsonAtomic(journalPath, journal);
  copyDirRecursive(stage, prepared);
  for (const folder of ['history', 'services_history', 'evidence', 'reports']) {
    const prior = path.join(target, folder);
    const next = path.join(prepared, folder);
    if (fs.existsSync(prior)) mergeDirRecursive(prior, next);
  }
  preservePriorProductFiles(target, prepared);
}

function _rollbackPromotionTransaction(target, prepared, backup, journal, journalPath, baselineMoved, preparedPublished, error) {
  if (baselineMoved) {
    if (fs.existsSync(target) && !fs.existsSync(prepared)) moveDirWithFallback(target, prepared);
    if (!fs.existsSync(target)) moveDirWithFallback(backup, target);
  } else if (preparedPublished && journal.baselineExisted === false && fs.existsSync(target) && !fs.existsSync(prepared)) {
    moveDirWithFallback(target, prepared);
  }
  if (fs.existsSync(journalPath)) {
    journal.status = fs.existsSync(prepared) ? 'ROLLED_BACK' : 'RECOVERY_REQUIRED';
    journal.error = error.message;
    safeWriteJsonAtomic(journalPath, journal);
  }
}

function promoteStagingDirectory(stagingDir, liveTargetDir) {
  const stage = path.resolve(stagingDir);
  const target = path.resolve(liveTargetDir);
  _assertPromotionDirectoriesValid(stage, target);
  const parent = path.dirname(target);
  fs.mkdirSync(parent, { recursive: true });
  const prefix = path.join(parent, `.${path.basename(target)}.promotion`);
  const release = promotionLease(target);
  const transactionId = require('crypto').randomUUID();
  const prepared = `${prefix}.${transactionId}.next`;
  const backup = `${prefix}.${transactionId}.previous`;
  const journalPath = `${prefix}.${transactionId}.json`;
  let baselineMoved = false;
  let preparedPublished = false;
  const journal = { transactionId, stage, target, prepared, backup, status: 'PREPARING', baselineExisted: fs.existsSync(target), startedAt: new Date().toISOString() };
  try {
    recoverPromotionUnderLease(target);
    _preparePromotionStagedCopy(stage, target, prepared, parent, prefix, journalPath, journal);
    journal.status = 'PREPARED';
    safeWriteJsonAtomic(journalPath, journal);
    if (fs.existsSync(target)) { moveDirWithFallback(target, backup); baselineMoved = true; }
    journal.status = 'BASELINE_MOVED';
    safeWriteJsonAtomic(journalPath, journal);
    moveDirWithFallback(prepared, target);
    preparedPublished = true;
    journal.status = 'COMMITTED';
    safeWriteJsonAtomic(journalPath, journal);
    return { success: true, liveTargetDir: target, backupDir: baselineMoved ? backup : null, journalPath };
  } catch (error) {
    _rollbackPromotionTransaction(target, prepared, backup, journal, journalPath, baselineMoved, preparedPublished, error);
    throw new Error(`Failed to promote staging directory: ${error.message}`);
  } finally {
    release();
  }
}

/**
 * Safe atomic text write guardrail.
 * Writes text/markdown to a temporary buffer file first, then atomically replaces target.
 * Handles Windows EXDEV/EPERM file locks via moveFile fallback.
 * @param {string} destPath Target file path
 * @param {string} textContent String content to write
 * @returns {boolean} True if successfully written
 */
function safeWriteTextAtomic(destPath, textContent) {
  if (typeof textContent !== 'string') {
    throw new Error(`safeWriteTextAtomic aborted: content is not a string for ${destPath}`);
  }

  const dir = path.dirname(destPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const tmpPath = `${destPath}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
  fs.writeFileSync(tmpPath, textContent, 'utf-8');

  moveFile(tmpPath, destPath);
  return true;
}

/**
 * Execute a critical file read-modify-write transaction under a workflow lease.
 * Guarantees cross-process mutual exclusion to prevent lost updates across parallel runners.
 * @param {string} targetFilePath
 * @param {Function} fn
 * @param {object} [options={}]
 * @returns {*} Result of fn()
 */
function withFileLock(targetFilePath, fn, options = {}) {
  const resolved = path.resolve(targetFilePath);
  const lockDir = path.join(path.dirname(resolved), '.file-locks');
  const name = 'lock-' + crypto.createHash('sha256').update(resolved.toLowerCase()).digest('hex').slice(0, 24);
  const { acquireWorkflowLease } = require('./workflow_lease.js');
  const release = acquireWorkflowLease(name, lockDir, options);
  try {
    return fn();
  } finally {
    release();
  }
}

// Keep published operational receipts portable without changing captured source bytes.
function sanitizeOperationalEvidence(value) {
  const projectRoot = path.resolve(__dirname, '../../..').replace(/\\/g, '/');
  const escapedRoot = projectRoot.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&');
  const projectPrefix = new RegExp(escapedRoot + '/', process.platform === 'win32' ? 'gi' : 'g');
  const homePrefix = /\b[A-Z]:[\\/]Users[\\/][^\\/\r\n]+(?=[\\/])/gi;
  return JSON.parse(JSON.stringify(value, (key, field) => {
    if (typeof field !== 'string') return field;
    if (key === 'account' && /^[^@\s]+@[^@\s]+$/.test(field)) return 'authenticated';
    const normalized = field.replace(/\\/g, '/');
    const portable = normalized.replace(projectPrefix, '');
    return (portable !== normalized ? portable : field).replace(homePrefix, '[local-home]');
  }));
}

module.exports = {
  sanitizeOperationalEvidence,
  moveFile,
  toForwardSlash,
  cleanStrayPDFs,
  safeWriteJsonAtomic,
  safeWriteTextAtomic,
  withFileLock,
  copyDirRecursive,
  mergeDirRecursive,
  moveDirWithFallback,
  promoteStagingDirectory,
  recoverUnfinishedPromotion
};
