const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { buildMasterKnowledgeRegistry, generateNotebookSyncPayload, inspectKnowledgeDrift } = require('./knowledge_sync.js');
const logger = require('../system/pipeline_logger.js');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');

function _computeFileSha256(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
  } catch {
    return null;
  }
}

function _buildSyncConfirmationFields(uploadResult, drift, payloadPath, syncStatus) {
  const cloudSynced = Boolean(syncStatus === 'CLOUD_VERIFIED' && uploadResult?.success === true);
  return {
    cloudSynced,
    ...(syncStatus === 'CLOUD_FAILED' ? {
      error: uploadResult?.error || uploadResult?.message || 'NotebookLM verification failed'
    } : {}),
    notebookId: uploadResult?.notebookId || drift?.notebookId || null,
    verifiedSourceId: uploadResult?.newSourceId || null,
    verifiedSourceName: uploadResult?.newSourceName || uploadResult?.canonicalSourceName || null,
    payloadSha256: uploadResult?.payloadSha256 || _computeFileSha256(payloadPath),
    readbackVerified: Boolean(uploadResult?.readbackVerified ?? cloudSynced),
    canaryVerified: uploadResult?.canaryVerified ?? null
  };
}

// GAP-7 FIX: Patterns matching ephemeral test chassis payload files that
// should never accumulate in outputs/history/.
const TEST_PAYLOAD_PATTERNS = [
  /^notebook_sync_payload_edge-test-/,
  /^notebook_sync_payload_hpe-chaos-test-/,
  /^notebook_sync_payload_tmp[_-]test/,
  /^notebook_sync_payload_test[_-]/
];

/**
 * Remove stale test payload .md files from outputs/ and subdirectories.
 * Called automatically at the end of each production sync.
 */
function cleanTestPayloads() {
  const OUTPUTS_DIR = path.join(PROJECT_ROOT, 'outputs');
  if (!fs.existsSync(OUTPUTS_DIR)) return;
  let cleaned = 0;

  function scanAndClean(dir) {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const fullPath = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        scanAndClean(fullPath);
      } else if (ent.isFile() && ent.name.endsWith('.md')) {
        if (TEST_PAYLOAD_PATTERNS.some(p => p.test(ent.name))) {
          try {
            fs.unlinkSync(fullPath);
            cleaned++;
          } catch (e) {
            logger.warn('POST_FLOW_SYNC', `Could not remove test payload ${ent.name}: ${e.message}`);
          }
        }
      }
    }
  }

  scanAndClean(OUTPUTS_DIR);
  if (cleaned > 0) {
    logger.info('POST_FLOW_SYNC', `Cleaned ${cleaned} stale test payload file(s) from outputs/`);
  }
}

/**
 * Trigger post-flow knowledge synchronization.
 * @param {string} chassisName Target chassis identifier
 * @param {string} flowType E.g. 'EVALUATION', 'SCRAPE', 'PORTAL_FEEDBACK', 'GUARDRAIL'
 * @param {object} [options] Optional settings { autoUploadNLM: false }
 * @returns {object} Sync result summary
 */
function _resolveSyncStatus(autoUpload, payload) {
  if (!autoUpload) return 'LOCAL_PAYLOAD_ONLY';
  return payload.uploadResult?.success ? 'CLOUD_VERIFIED' : 'CLOUD_FAILED';
}

function _startOptionalRunningKnowledgeSync(opts) {
  if (!opts.syncRunningKnowledge) return null;
  try {
    const { syncRunningKnowledge } = require('../../services/running_knowledge_sync.js');
    return syncRunningKnowledge({ dryRun: false });
  } catch (rkErr) {
    logger.warn('POST_FLOW_SYNC', `Running knowledge sync advisory: ${rkErr.message}`);
    return null;
  }
}

function _startOptionalQuickSpecsSync(chassisName, flowType, opts, shouldPersist, autoUpload) {
  const isScrapeFlow = flowType === 'SCRAPE' || flowType === 'SCRAPE_E2E';
  const shouldSync = shouldPersist && (autoUpload || opts.syncQuickSpecs === true) && (isScrapeFlow || opts.syncQuickSpecs === true);
  if (!shouldSync) return null;
  try {
    const { verifyNotebookQuickSpecs } = require('./quickspecs_sync.js');
    return verifyNotebookQuickSpecs(chassisName, { autoUpload: true, persistOfficialSource: true })
      .catch(qsErr => {
        logger.warn('POST_FLOW_SYNC', `QuickSpecs sync advisory: ${qsErr.message}`);
        return { success: false, status: 'QUICKSPECS_SYNC_ERROR', error: qsErr.message };
      });
  } catch (qsErr) {
    logger.warn('POST_FLOW_SYNC', `QuickSpecs sync advisory: ${qsErr.message}`);
    return null;
  }
}

function _shouldRetireStaleSources(flowType, opts) {
  if (opts.confirmSourceRetirement !== undefined) return opts.confirmSourceRetirement === true;
  return flowType === 'SCRAPE' || flowType === 'SCRAPE_E2E' || process.env.AUTO_RETIRE_STALE_SOURCES === '1';
}

function triggerPostFlowSync(chassisName = 'Unknown_Chassis', flowType = 'EVALUATION', options = {}) {
  const opts = typeof options === 'string' ? { targetDir: options } : (options || {});
  if (opts.persist === false || process.env.NODE_ENV === 'test') return {
    success: true, skipped: true, syncStatus: 'SKIPPED', flowType, chassisName,
    payloadPath: null, cloudUploaded: false, cloudSynced: false, runningKnowledgeSynced: false,
    notebookId: null, verifiedSourceId: null, verifiedSourceName: null, payloadSha256: null,
    readbackVerified: false, canaryVerified: null, quickSpecsSync: null,
    uploadResult: null, reason: 'Persistence and publishing disabled for this invocation'
  };
  try {
    logger.info('POST_FLOW_SYNC', `Triggering post-flow knowledge sync for ${chassisName} (Flow: ${flowType})`);

    // 1. Build / Update Master Knowledge Registry
    const shouldPersist = opts.persist !== false && process.env.NODE_ENV !== 'test';
    const registry = buildMasterKnowledgeRegistry({ persist: shouldPersist });

    // 2. Generate updated sync payload for target chassis
    const autoUpload = opts.autoUploadNLM === undefined ? process.env.AUTO_UPLOAD_NLM === '1' : opts.autoUploadNLM === true;
    const confirmRetirement = _shouldRetireStaleSources(flowType, opts);
    const payload = shouldPersist
      ? generateNotebookSyncPayload(chassisName, autoUpload, { confirmSourceRetirement: confirmRetirement, targetDir: opts.targetDir })
      : { success: true, localPayloadPath: null, skipped: true };

    // 3. Inspect drift metrics
    const drift = inspectKnowledgeDrift(chassisName);
    const syncStatus = _resolveSyncStatus(autoUpload, payload);

    logger.info('POST_FLOW_SYNC', `Post-flow sync complete. Status: ${syncStatus} (Drift: ${drift.status}), Total Rules: ${registry.totalLearnedRules}, Unsynced: ${drift.unSyncedDeltasCount}`);

    // 4. GAP-7 FIX: Clean up stale test payload files from outputs/history/
    cleanTestPayloads();

    // 5. Optionally trigger running knowledge charter and QuickSpecs syncs
    const runningKnowledgePromise = _startOptionalRunningKnowledgeSync(opts);
    const quickSpecsSyncPromise = _startOptionalQuickSpecsSync(chassisName, flowType, opts, shouldPersist, autoUpload);

    const confirmationFields = _buildSyncConfirmationFields(payload.uploadResult || null, drift, payload.payloadPath, syncStatus);
    const result = {
      success: syncStatus !== 'CLOUD_FAILED',
      syncStatus,
      cloudUploaded: Boolean(autoUpload && payload.uploadResult?.success),
      ...confirmationFields,
      flowType,
      chassisName,
      masterRegistryRulesCount: registry.totalLearnedRules,
      payloadPath: payload.payloadPath,
      driftStatus: drift.status,
      unSyncedDeltasCount: drift.unSyncedDeltasCount,
      uploadResult: payload.uploadResult || null,
      runningKnowledgeSynced: false,
      quickSpecsSync: null,
      runningKnowledgePromise,
      quickSpecsSyncPromise
    };

    if (runningKnowledgePromise) {
      runningKnowledgePromise.then((res) => {
        result.runningKnowledgeSynced = res?.success === true;
      }).catch(() => {
        result.runningKnowledgeSynced = false;
      });
    }

    return result;
  } catch (err) {
    logger.error('POST_FLOW_SYNC', `Failed post-flow knowledge sync for ${chassisName}`, err);
    return {
      success: false,
      cloudSynced: false,
      notebookId: null,
      verifiedSourceId: null,
      verifiedSourceName: null,
      payloadSha256: null,
      readbackVerified: false,
      canaryVerified: null,
      quickSpecsSync: null,
      flowType,
      chassisName,
      error: err.message
    };
  }
}

async function _awaitQuickSpecsSync(result) {
  if (!result.quickSpecsSyncPromise) return;
  try {
    const qsRes = await result.quickSpecsSyncPromise;
    result.quickSpecsSync = qsRes || { success: false, status: 'QUICKSPECS_SYNC_EMPTY' };
  } catch (qsErr) {
    result.quickSpecsSync = { success: false, status: 'QUICKSPECS_SYNC_ERROR', error: qsErr?.message || 'QuickSpecs sync failed' };
  } finally {
    delete result.quickSpecsSyncPromise;
  }
}

async function triggerPostFlowSyncAsync(chassisName = 'Unknown_Chassis', flowType = 'EVALUATION', options = {}) {
  const result = triggerPostFlowSync(chassisName, flowType, options);
  if (result.runningKnowledgePromise) {
    try {
      const rkRes = await result.runningKnowledgePromise;
      result.runningKnowledgeSynced = rkRes?.success === true;
    } catch (_) {
      result.runningKnowledgeSynced = false;
    }
  }
  delete result.runningKnowledgePromise;
  await _awaitQuickSpecsSync(result);
  if (options.syncRunningKnowledge && !result.runningKnowledgeSynced) {
    // GAP-2 FIX: Do not override result.success to false here.
    // A failure in running knowledge sync should be an advisory warning, not a fatal flow error.
    logger.warn('POST_FLOW_SYNC', 'Running knowledge synchronization did not complete successfully (non-fatal)');
  }
  return result;
}

module.exports = { triggerPostFlowSync, triggerPostFlowSyncAsync, cleanTestPayloads };
