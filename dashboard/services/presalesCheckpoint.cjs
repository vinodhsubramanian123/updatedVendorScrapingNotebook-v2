'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { safeWriteJsonAtomic } = require('../../scripts/lib/system/fs_compat.js');
const { acquireWorkflowLease } = require('../../scripts/lib/system/workflow_lease.js');
const { isValidRunId } = require('./runState.cjs');

const WORKSPACE_ID = hash(path.resolve(__dirname, '../..')).slice(0, 24);
const STATE_DIR = process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'state');
const DEFAULT_DIR = path.join(STATE_DIR, 'hpe-oca-dashboard', WORKSPACE_ID, 'presales-checkpoints');
const ATTACHMENTS = ['filePath', 'file', 'secondaryFilePath', 'vendorFilePath', 'customerFilePath'];
const RESUME_CONTEXT = [...ATTACHMENTS, 'chassisName', 'chassisDir', 'targetSheet'];
const SAVED_CONTEXT = [...RESUME_CONTEXT, 'items', 'baselineItems', 'proposedSolution', 'requirements', 'budget',
  'nodeMultiplier', 'nodes', 'intent', 'effectivePolicy', 'targetPlatform', 'executeOcr', 'executeCompoundSteps',
  'continueEvaluation', 'continueDownstream', 'downstreamIntent', 'reconciliationMode', 'baselineProvided',
  'skipQuarantine', 'skipTelemetry', 'userId', 'requirementAccounting', 'exclusions', 'tenderText', 'userPrompt',
  'enableCloudValidation', 'offline', 'offlineMode', 'autoUploadNLM', 'rows', 'remarksByRow', 'headerIndex'];
const SAFE_REPLAY = new Set(['FREEFORM_QA', 'CATALOG_INTELLIGENCE', 'HARDWARE_ENVELOPE_ANALYTICS',
  'SOLUTION_COMPARISON', 'OCR_QUOTE_INGESTION', 'REMARKS_RECONCILIATION']);
const ATTACHMENT_BLOCKERS = new Set(['PRESALES_ATTACHMENT_MISSING', 'PRESALES_ATTACHMENT_CHANGED']);

function storeDir() {
  return process.env.DASHBOARD_PRESALES_CHECKPOINT_DIR || DEFAULT_DIR;
}

function enabled() {
  return process.env.NODE_ENV !== 'test' || Boolean(process.env.DASHBOARD_PRESALES_CHECKPOINT_DIR);
}

function failure(code, message, status = 409) {
  return Object.assign(new Error(message), { code, status });
}

function fileFor(runId) {
  if (!isValidRunId(runId)) throw failure('INVALID_RUN_ID', 'Invalid presales run ID.', 400);
  return path.join(storeDir(), `${runId}.json`);
}

function read(runId) {
  if (!enabled() || !isValidRunId(runId)) return null;
  try {
    const saved = JSON.parse(fs.readFileSync(fileFor(runId), 'utf8'));
    if (saved.version === 1 && saved.runId === runId && Array.isArray(saved.completed)) return saved;
    throw failure('INVALID_PRESALES_CHECKPOINT', 'The saved presales run has an unrecognized format.');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function save(record) {
  fs.mkdirSync(storeDir(), { recursive: true });
  record.updatedAt = Date.now();
  safeWriteJsonAtomic(fileFor(record.runId), record);
}

function hash(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function attachmentHashes(context) {
  const result = {};
  const files = new Map();
  for (const field of ATTACHMENTS) {
    const file = context[field];
    if (!file) continue;
    if (!files.has(file)) {
      try { files.set(file, hash(fs.readFileSync(file))); }
      catch (error) {
        if (error.code !== 'ENOENT') throw error;
        files.set(file, null);
      }
    }
    result[field] = files.get(file);
  }
  return result;
}

function catalogBinding(scope, context) {
  const directory = scope?.catalogDir;
  const model = directory && path.basename(directory);
  const hashes = model ? ['Catalog', 'Services'].map(kind => {
    const file = path.join(directory, `${model}_${kind}.json`);
    return fs.existsSync(file) ? hash(fs.readFileSync(file)) : null;
  }) : [];
  return hash(JSON.stringify([scope?.chassisKey, directory, context.chassisName, context.targetSheet, hashes]));
}

function mayReplay(record) {
  const operation = record.activeStep?.operation;
  if (!operation || SAFE_REPLAY.has(operation)) return true;
  const prior = new Set(record.completed.map(step => step.operation));
  if (operation === 'BOM_RECONCILIATION') return prior.has('OCR_QUOTE_INGESTION');
  if (operation === 'WORKBOOK_GENERATION') return prior.has('BOM_RECONCILIATION') && prior.has('REMARKS_RECONCILIATION');
  return false;
}

function summary(record) {
  if (!record) return null;
  const resumable = ['RUNNING', 'WAITING_FOR_CLARIFICATION', 'BLOCKED', 'FAILED'].includes(record.status) && mayReplay(record);
  return {
    runId: record.runId, status: record.status, resumable,
    completedCount: record.completed.length, totalSteps: record.plan?.length || null,
    nextOperation: record.activeStep?.operation || record.plan?.[record.completed.length]?.operation || null,
    code: mayReplay(record) ? record.code || null : 'INTERRUPTED_STEP_NEEDS_REVIEW',
    message: record.recoveryMessage || null
  };
}

function makeCheckpoint(record, context) {
  return {
    originalQuery: () => record.query,
    operations: () => record.plan,
    completed: () => record.completed,
    artifactKey: step => hash(`${record.artifactNamespace || record.runId}:${step.stepId}`).slice(0, 32),
    prepare(plan, scope) {
      const next = plan.steps.map(({ stepId, operation, role, orderSource }) => ({ stepId, operation, role, source: orderSource }));
      if (record.plan && JSON.stringify(record.plan.map(s => s.stepId)) !== JSON.stringify(next.map(s => s.stepId))) {
        throw failure('PRESALES_PLAN_CHANGED', 'This clarification changes the saved workflow steps. Start a new run for the changed request.');
      }
      const binding = catalogBinding(scope, context);
      if (record.catalogBinding && record.completed.some(step => step.operation !== 'OCR_QUOTE_INGESTION') && binding !== record.catalogBinding) {
        throw failure('PRESALES_SCOPE_CHANGED', 'The catalog or product scope changed after a completed step. Start a new run to revalidate it.');
      }
      record.plan = next;
      record.catalogBinding = binding;
      save(record);
    },
    startStep({ stepId, operation }) {
      record.activeStep = { stepId, operation };
      save(record);
    },
    completeStep({ stepId, operation }, result) {
      record.completed.push({ stepId, operation, result });
      record.activeStep = null;
      save(record);
    }
  };
}

function finalize(record, context, envelope) {
  if (context.signal?.aborted && context.signal.reason?.code === 'PRESALES_SERVER_RESTART') return envelope;
  const status = envelope.result?.status || '';
  const workflow = envelope.compoundWorkflow?.status;
  record.code = envelope.result?.code || envelope.compoundWorkflow?.blockerCode || envelope.result?.error?.code || null;
  if (context.signal?.aborted || status === 'CANCELLED' || workflow === 'CANCELLED') record.status = 'CANCELLED';
  else if (['PRESALES_PLAN_CHANGED', 'PRESALES_SCOPE_CHANGED'].includes(record.code)) record.status = 'RESTART_REQUIRED';
  else if (workflow === 'FAILED' || ['ERROR', 'FAILED'].includes(status)) record.status = 'FAILED';
  else if (envelope.result?.requiresHumanClarification || ['REQUIRES_HUMAN_CLARIFICATION', 'ACTION_REQUIRED'].includes(status)) {
    record.status = 'WAITING_FOR_CLARIFICATION';
    record.activeStep = null;
  } else if (workflow === 'BLOCKED' || status === 'OFFLINE_INPUT_REQUIRED') {
    record.status = 'BLOCKED';
    record.activeStep = null;
  } else {
    record.status = 'COMPLETED';
    record.activeStep = null;
  }
  envelope.presalesResume = summary(record);
  record.envelope = envelope;
  save(record);
  return envelope;
}

function selectFields(input, fields) {
  return Object.fromEntries(fields.filter(field => input[field] !== undefined).map(field => [field, input[field]]));
}

async function withRunLease(runId, fn) {
  fileFor(runId);
  let release;
  try { release = acquireWorkflowLease(runId, path.join(storeDir(), '.locks')); }
  catch (error) {
    if (error.message.startsWith('WORKFLOW_BUSY')) throw failure('PRESALES_RUN_BUSY', 'This presales run is active.');
    throw error;
  }
  try { return await fn(); }
  finally { release(); }
}

async function executeNewPresalesQuery(query, context, execute) {
  if (!enabled()) return execute(query, context);
  const { runId } = context;
  return withRunLease(runId, async () => {
    if (read(runId)) throw failure('RUN_ID_ALREADY_EXISTS', 'This presales run already exists.');
    const record = {
      version: 1, runId, query, context: selectFields(context, SAVED_CONTEXT), clarifications: [],
      inputs: attachmentHashes(context), status: 'RUNNING', completed: [], artifactNamespace: crypto.randomUUID()
    };
    save(record);
    return finalize(record, context, await execute(query, context, makeCheckpoint(record, context)));
  });
}

function attachmentLabel(file) {
  return path.basename(file).replace(/^boq_\d+_/, '');
}

function verifyResumeInputs(record, patch, context) {
  const hashes = attachmentHashes(context);
  for (const field of ATTACHMENTS) {
    const old = record.inputs[field];
    if (context[field] && !hashes[field]) {
      throw failure('PRESALES_ATTACHMENT_MISSING', `Reattach the original ${attachmentLabel(context[field])} to continue this run.`);
    }
    if (!record.context[field] || !old) continue;
    if (hashes[field] !== old) {
      const file = attachmentLabel(record.context[field]);
      throw failure('PRESALES_ATTACHMENT_CHANGED', `Reattach the original ${file} to resume, or start a new run with the changed file.`);
    }
  }
  for (const field of ['chassisName', 'chassisDir', 'targetSheet']) {
    if (patch[field] && record.context[field] !== patch[field] && record.completed.some(step => step.operation !== 'OCR_QUOTE_INGESTION')) {
      throw failure('PRESALES_SCOPE_CHANGED', 'The changed scope affects a completed step. Start a new run for that scope.');
    }
  }
  return hashes;
}

function recoverInputHashes(record, patch, context, startup) {
  try { return verifyResumeInputs(record, patch, context); }
  catch (error) {
    if (startup && ATTACHMENT_BLOCKERS.has(error.code)) {
      record.status = 'WAITING_FOR_CLARIFICATION';
      record.code = error.code;
      record.recoveryMessage = error.message;
      save(record);
    }
    throw error;
  }
}

async function resumePresalesQuery(runId, input, resolveContext, execute, { startup = false } = {}) {
  return withRunLease(runId, async () => {
    const record = read(runId);
    if (!record) throw failure('PRESALES_CHECKPOINT_NOT_FOUND', 'No saved presales checkpoint exists for this run.', 404);
    if (!summary(record).resumable) throw failure('PRESALES_RESUME_UNAVAILABLE', 'The saved run is terminal or has an interrupted action requiring review.');
    const patch = selectFields(input.context || {}, RESUME_CONTEXT);
    const clarification = typeof input.clarification === 'string' ? input.clarification.trim() : '';
    let context;
    try { context = resolveContext({ ...record.context, ...patch, runId }); }
    catch (error) { throw failure('INVALID_PRESALES_CONTEXT', error.message, 400); }
    record.inputs = recoverInputHashes(record, patch, context, startup);
    record.context = selectFields(context, SAVED_CONTEXT);
    if (clarification && !record.clarifications.includes(clarification)) record.clarifications.push(clarification);
    record.status = 'RUNNING';
    record.code = null;
    delete record.recoveryMessage;
    save(record);
    const clarifications = record.clarifications.map(answer => `Clarification: ${answer}`);
    const query = [record.query, ...clarifications].join('\n');
    if (context.tenderText && clarifications.length) context.tenderText = [context.tenderText, ...clarifications].join('\n');
    return execute(query, context, makeCheckpoint(record, context), envelope => finalize(record, context, envelope));
  });
}

function listCheckpoints() {
  if (!enabled() || !fs.existsSync(storeDir())) return [];
  return fs.readdirSync(storeDir()).filter(file => file.endsWith('.json')).flatMap(file => {
    try {
      const record = read(file.slice(0, -5));
      return record ? [record] : [];
    } catch (error) {
      console.warn('Unable to inspect saved presales run:', error.message);
      return [];
    }
  });
}

function pendingPresalesRuns() {
  return listCheckpoints().filter(record => record.status === 'RUNNING' && mayReplay(record)).map(record => record.runId);
}

function protectedPresalesAttachments() {
  return listCheckpoints().filter(record => summary(record).resumable)
    .flatMap(({ context }) => ATTACHMENTS.map(field => context[field]).filter(Boolean));
}

function readPresalesRecovery(runId) {
  const record = read(runId);
  return record ? { summary: summary(record), envelope: record.envelope || null } : null;
}

module.exports = { executeNewPresalesQuery, resumePresalesQuery, pendingPresalesRuns, readPresalesRecovery, protectedPresalesAttachments };
