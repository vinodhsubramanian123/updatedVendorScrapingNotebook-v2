'use strict';
/**
 * scripts/lib/system/evidence_ledger.js — Unified Pipeline Shared State & Evidence Ledger
 *
 * Implements an auditable, chronological transaction log capturing every step,
 * decision, physical math check, active knowledge rule reached, and SKU mutation
 * across all 9 execution phases of the Antigravity evaluation engine.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getTraceId } = require('./trace_context.js');
const { execFileSync } = require('child_process');
const { safeWriteJsonAtomic, safeWriteTextAtomic } = require('./fs_compat.js');
const { CANONICAL_EXECUTION_PHASES, getCanonicalPhaseDescriptor } = require('../contracts/workflow_contract.js');
const logger = require('./pipeline_logger.js');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
const EVIDENCE_LOGS_DIR = path.join(PROJECT_ROOT, 'outputs', 'history', 'evidence_logs');
const _cachedExecutionManifest = { cacheKey: null, value: null };

function _computeExecutionFingerprint() {
  const execution = { nodeVersion: process.version, platform: process.platform, gitRevision: null, workingDiffSha256: null };
  try {
    const gitRevision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: PROJECT_ROOT, encoding: 'utf8', timeout: 5000 }).trim();
    const workingDiffSha256 = crypto.createHash('sha256')
      .update(execFileSync('git', ['diff', 'HEAD', '--', 'scripts', 'dashboard'], { cwd: PROJECT_ROOT, timeout: 5000, maxBuffer: 10 * 1024 * 1024 }))
      .digest('hex');
    const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard', '--', 'scripts', 'dashboard', 'tests'], { cwd: PROJECT_ROOT, encoding: 'utf8', timeout: 5000 }).trim();
    const cacheKey = `${gitRevision}:${workingDiffSha256}:${crypto.createHash('sha256').update(untracked).digest('hex')}`;
    if (_cachedExecutionManifest.cacheKey === cacheKey && _cachedExecutionManifest.value) {
      return {
        ..._cachedExecutionManifest.value,
        nodeVersion: process.version,
        platform: process.platform
      };
    }
    const names = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'scripts', 'dashboard', 'tests', 'package.json', 'package-lock.json'], { cwd: PROJECT_ROOT, maxBuffer: 10 * 1024 * 1024 }).toString().split('\0').filter(Boolean);
    const sourceManifest = [...new Set(names)].sort().map(name => {
      const file = path.join(PROJECT_ROOT, name);
      return { path: name, sha256: fs.existsSync(file) && fs.statSync(file).isFile() ? crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') : null };
    });
    const sourceManifestSha256 = crypto.createHash('sha256').update(JSON.stringify(sourceManifest)).digest('hex');
    Object.assign(execution, { gitRevision, workingDiffSha256, sourceManifest, sourceManifestSha256 });
    _cachedExecutionManifest.cacheKey = cacheKey;
    _cachedExecutionManifest.value = { gitRevision, workingDiffSha256, sourceManifest, sourceManifestSha256 };
  } catch (error) {
    execution.revisionError = error.message;
  }
  return execution;
}

function evidenceSnapshot(value) {
  const copy = JSON.parse(JSON.stringify(value));
  const freeze = entry => {
    if (entry && typeof entry === 'object') {
      Object.values(entry).forEach(freeze);
      Object.freeze(entry);
    }
    return entry;
  };
  return freeze(copy);
}

function _resolveWorkflowStatus(phases, phaseResolutions, workflowFailures, gaps) {
  const outcomes = Object.values(phases).map(p => (p.status === 'ACTION_REQUIRED' &&
    phaseResolutions.some(resolution => resolution.phaseNum === p.phaseNumber) ? 'RESOLVED' : p.status));
  if (workflowFailures.length || outcomes.includes('FAILED')) return 'FAILED';
  const allClean = outcomes.every(s => s === 'PASSED' || s === 'RESOLVED' || s === 'SKIPPED');
  return allClean && gaps.length === 0 ? 'COMPLETE' : 'INCOMPLETE';
}

class EvidenceLedger {
  constructor(options = {}) {
    this.traceId = options.traceId || (getTraceId() !== 'NO_TRACE_CONTEXT' ? getTraceId() : `TRC-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`);
    this.startedAt = new Date().toISOString();
    this.chassis = options.chassis || (options.chassisDir ? path.basename(options.chassisDir) : (options.CHASSIS_OVERRIDE || 'UNKNOWN_CHASSIS'));
    this.customerInput = {
      filePath: options.filePath || options.inputFile || options.BOQ_FILE || null,
      serverCount: options.serverCount || 1,
      totalRequestedLines: options.totalRequestedLines || 0
    };
    this.phases = {};
    this.skuAuditLedger = [];
    this.activeRulesReached = [];
    this.notebookLmTraces = [];
    this.arbitrationDecisions = [];
    this.modernizationDecisions = [];
    this.artifacts = [];
    this.events = [];
    this.sharedState = {
      currentChassis: this.chassis,
      nodeMultiplier: options.serverCount || 1,
      detectedFormFactor: options.formFactor || 'Standard',
      aspectChecksCompleted: false,
      conflictGraphCompleted: false,
      strategySynthesized: false,
      dualBrainVerified: false,
      activeDeltaCount: 0
    };
    this.candidateAttempts = [];
    this.phaseResolutions = [];
    this.workflowFailures = [];
  }

  /**
   * Append an immutable candidate resolution attempt to the ledger
   */
  recordCandidateAttempt(attemptData = {}) {
    const attempt = evidenceSnapshot({
      ...attemptData,
      attemptIndex: this.candidateAttempts.length + 1,
      timestamp: new Date().toISOString()
    });
    this.candidateAttempts.push(attempt);
    this.events.push({
      sequence: this.events.length + 1,
      event: 'CANDIDATE_ATTEMPT',
      attemptIndex: this.candidateAttempts.length,
      timestamp: new Date().toISOString()
    });
    return attempt;
  }

  recordPhaseResolution(phaseNum, evidence = {}) {
    const phase = this.phases[`phase_${phaseNum}`];
    if (!phase?.completedAt || phase.status !== 'ACTION_REQUIRED' || evidence.candidateGatePassed !== true ||
        evidence.documentReviewVerified !== true || !/^[a-f0-9]{64}$/i.test(evidence.manifestSha256 || '')) {
      throw new Error('Phase resolution requires completed baseline diagnostics and current candidate validation evidence.');
    }
    const resolution = evidenceSnapshot({ ...evidence, phaseNum, baselineStatus: phase.status,
      status: 'RESOLVED', timestamp: new Date().toISOString() });
    this.phaseResolutions.push(resolution);
    this.events.push({ sequence: this.events.length + 1, phaseNum, event: 'CANDIDATE_RESOLUTION',
      resolutionIndex: this.phaseResolutions.length, timestamp: resolution.timestamp });
    return resolution;
  }

  recordWorkflowFailure(error) {
    const failure = evidenceSnapshot({ message: error.message || String(error), timestamp: new Date().toISOString() });
    this.workflowFailures.push(failure);
    this.events.push({ sequence: this.events.length + 1, event: 'WORKFLOW_FAILED', ...failure });
  }

  /**
   * Dynamically update target chassis once detected from BOM
   */
  updateTargetChassis(chassis, chassisDir = '') {
    if (chassis) {
      this.chassis = chassis;
      this.sharedState.currentChassis = chassis;
    }
    if (chassisDir) {
      this.customerInput.chassisDir = chassisDir;
    }
  }

  /**
   * Get an immutable snapshot of current ledger state
   */
  getSummarySnapshot() {
    return {
      traceId: this.traceId,
      chassis: this.chassis,
      sharedState: { ...this.sharedState },
      dualBrainVerified: this.sharedState.dualBrainVerified,
      phasesCount: Object.keys(this.phases).length
    };
  }

  /**
   * Start a named phase in the pipeline
   */
  startPhase(phaseNum, phaseName, inputSummary = {}, startedAtOverride = null) {
    if (this.phases[`phase_${phaseNum}`]) throw new Error(`Phase already started: ${phaseNum}`);
    const resolvedPhaseName = phaseName || getCanonicalPhaseDescriptor(phaseNum)?.name || `Phase ${phaseNum}`;
    const startedAt = startedAtOverride || new Date().toISOString();
    this.events.push({ sequence: this.events.length + 1, phaseNum, event: 'STARTED', timestamp: startedAt });
    const key = `phase_${phaseNum}`;
    this.phases[key] = {
      phaseNumber: phaseNum,
      phaseName: resolvedPhaseName,
      status: 'RUNNING',
      startedAt,
      completedAt: null,
      durationMs: 0,
      inputSummary,
      outputSummary: null,
      checks: [],
      warnings: [],
      errors: []
    };
    logger.info('EVIDENCE_LEDGER', `[Phase ${phaseNum}: ${resolvedPhaseName}] STARTED (Trace: ${this.traceId})`);
  }

  /**
   * Complete a named phase with results and verification checks
   */
  completePhase(phaseNum, status, outputSummary = {}, checks = [], warnings = [], errors = []) {
    if (!status) {
      throw new Error(`[INV-105 ZERO_DEFAULT_SUCCESS] completePhase(phaseNum=${phaseNum}) called without explicit status.`);
    }
    const VALID_STATUSES = ['PASSED', 'FAILED', 'WARNING', 'SKIPPED', 'DEGRADED', 'ACTION_REQUIRED', 'RESOLVED', 'NOT_REACHED', 'NOT_RUN', 'CANCELLED'];
    if (!VALID_STATUSES.includes(status)) {
      throw new Error(`[INV-105] Invalid phase status "${status}". Allowed statuses: ${VALID_STATUSES.join(', ')}`);
    }
    const key = `phase_${phaseNum}`;
    if (!this.phases[key]) {
      throw new Error(`[INV-105 ILLEGAL_TRANSITION] completePhase(phaseNum=${phaseNum}) called on phase that was never started. Phases must be started via startPhase() before completion.`);
    }
    const phase = this.phases[key];
    if (phase.completedAt) {
      throw new Error(`Completed phase is immutable: ${phaseNum}; append candidate resolution evidence instead.`);
    }
    if (status === 'SKIPPED') {
      const skipReason = outputSummary?.skipReason || outputSummary?.reason;
      const policyCode = outputSummary?.policyCode || outputSummary?.policy;
      if (!skipReason || !policyCode) {
        throw new Error(`[INV-105 SKIPPED_STAGE_POLICY] completePhase(phaseNum=${phaseNum}) marked SKIPPED must provide both skipReason and policyCode.`);
      }
      phase.skipReason = skipReason;
      phase.policyCode = policyCode;
    }
    phase.completedAt = new Date().toISOString();
    phase.durationMs = Math.max(1, new Date(phase.completedAt) - new Date(phase.startedAt));
    phase.status = status;
    phase.outputSummary = outputSummary;
    phase.checks = Array.isArray(checks) ? checks : [];
    phase.warnings = Array.isArray(warnings) ? warnings : [];
    phase.errors = Array.isArray(errors) ? errors : [];
    this.phases[key] = evidenceSnapshot(phase);
    this.events.push({ sequence: this.events.length + 1, phaseNum, event: status, timestamp: phase.completedAt });

    // Execution completion and validation outcome are separate facts.
    const executed = !['RUNNING', 'SKIPPED', 'NOT_RUN'].includes(status);
    if (phaseNum === 3) {
      this.sharedState.aspectChecksCompleted = executed;
      this.sharedState.aspectChecksStatus = status;
    } else if (phaseNum === 4) {
      this.sharedState.conflictGraphCompleted = executed;
      this.sharedState.conflictGraphStatus = status;
    } else if (phaseNum === 6) {
      this.sharedState.strategySynthesized = executed;
      this.sharedState.strategyStatus = status;
    }

    logger.info('EVIDENCE_LEDGER', `[Phase ${phaseNum}: ${phase.phaseName}] COMPLETED (${status}) in ${phase.durationMs}ms`);
  }

  /**
   * Record an audit trail entry for a specific SKU decision
   */
  recordSkuAudit(sku, action, reason, ruleId = 'RULE_BASELINE', componentRole = 'Standard Option', details = {}) {
    this.skuAuditLedger.push({
      timestamp: new Date().toISOString(),
      sku: String(sku || '').trim().toUpperCase(),
      action, // e.g. 'RETAINED_BASELINE', 'INJECTED_MANDATORY_FIX', 'MODERNIZED_PLATFORM', 'PRUNED_OBSOLETE'
      reason,
      ruleId,
      componentRole,
      details
    });
  }

  /**
   * Record that a learned knowledge delta or registry rule was reached and applied
   */
  recordActiveRuleReached(rule) {
    if (!rule) return;
    this.activeRulesReached.push({
      ruleId: rule.ruleId || rule.deltaId || 'LEARNED_RULE',
      ruleType: rule.ruleType || rule.errorType || 'KNOWLEDGE_DELTA',
      chassis: rule.chassis || this.chassis,
      affectedSku: rule.affectedSku || null,
      targetSku: rule.requiredDependencySku || rule.targetSku || null,
      reasoning: rule.reasoning || rule.ruleUpdate || rule.rawMessage || '',
      scopeTaxonomy: rule.scopeTaxonomy || 'CHASSIS_SPECIFIC',
      timestamp: new Date().toISOString()
    });
    this.sharedState.activeDeltaCount = this.activeRulesReached.length;
  }

  /**
   * Record a NotebookLM RAG grounded verification query and response
   */
  recordNotebookLmTrace(queryPayload, responseSummary = {}, citations = [], status = 'VERIFIED_GROUNDED') {
    const isCloudVerified = status === 'VERIFIED_GROUNDED' && responseSummary?.isCloudGrounded === true && Array.isArray(citations) && citations.length > 0;
    const recordedStatus = isCloudVerified ? 'VERIFIED_GROUNDED' : (status === 'VERIFIED_GROUNDED' ? 'LOCAL_RAG_FALLBACK' : status);

    this.notebookLmTraces.push({
      timestamp: new Date().toISOString(),
      querySummary: typeof queryPayload === 'string' ? queryPayload : (queryPayload?.intent || 'RAG_GROUNDING_CHECK'),
      queryPayload,
      querySha256: crypto.createHash('sha256').update(JSON.stringify(queryPayload ?? null)).digest('hex'),
      status: recordedStatus,
      citations: Array.isArray(citations) ? citations : [],
      responseSummary
    });
    this.sharedState.dualBrainVerified = Boolean(isCloudVerified);
  }

  recordInlineArtifact(role, content) {
    const bytes = Buffer.from(typeof content === 'string' ? content : JSON.stringify(content));
    const artifact = { role, filePath: 'IN_MEMORY_BOM', storage: 'INLINE', content,
      exists: true, sizeBytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
      recordedAt: new Date().toISOString() };
    this.artifacts.push(artifact);
    return artifact;
  }

  recordArtifact(role, filePath, details = {}) {
    const artifact = { role, filePath, ...details, recordedAt: new Date().toISOString(), exists: false };
    if (filePath && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const bytes = fs.readFileSync(filePath);
      Object.assign(artifact, { exists: true, sizeBytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
    }
    this.artifacts.push(artifact);
    return artifact;
  }

  _collectHealthGaps() {
    const gaps = [];
    const abortedInPhase1 = this.phases?.phase_1?.status === 'FAILED'
      && this.phases?.phase_2?.status === 'NOT_REACHED';
    if (!this.customerInput.filePath) gaps.push('INPUT_NOT_IDENTIFIED');
    if ((!this.chassis || this.chassis === 'UNKNOWN_CHASSIS') && !abortedInPhase1) gaps.push('CHASSIS_NOT_IDENTIFIED');

    const mandatoryPhaseKeys = this.mandatoryPhaseKeys || Array.from({ length: 9 }, (_, i) => `phase_${i + 1}`);
    for (const key of mandatoryPhaseKeys) {
      const phase = this.phases[key];
      const nStr = key.replace(/^phase_/, '').toUpperCase();
      if (!phase) gaps.push(`PHASE_${nStr}_MISSING`);
      else if (phase.status === 'RUNNING') gaps.push(`PHASE_${nStr}_UNFINISHED`);
    }
    if (!this.skuAuditLedger.length && !abortedInPhase1) gaps.push('SKU_DECISIONS_MISSING');
    if (!this.artifacts.some(a => a.role === 'CUSTOMER_INPUT' && a.sha256) && !abortedInPhase1) gaps.push('INPUT_FINGERPRINT_MISSING');
    return gaps;
  }

  getHealth() {
    const gaps = this._collectHealthGaps();
    const workflowStatus = _resolveWorkflowStatus(this.phases, this.phaseResolutions, this.workflowFailures, gaps);
    return {
      healthy: gaps.length === 0,
      structurallyComplete: gaps.length === 0,
      hasUnresolvedPhases: workflowStatus !== 'COMPLETE',
      gaps,
      workflowStatus
    };
  }

  /**
   * Finalize the ledger and export JSON and Markdown evidence files
   */
  finalizeAndExport(exportDir = EVIDENCE_LOGS_DIR) {
    this.completedAt = new Date().toISOString();
    const phaseStarts = Object.values(this.phases)
      .map(p => (p?.startedAt ? Date.parse(p.startedAt) : NaN))
      .filter(Number.isFinite);
    const baseStartMs = Date.parse(this.startedAt);
    const effectiveStartMs = phaseStarts.length > 0 ? Math.min(baseStartMs, ...phaseStarts) : baseStartMs;
    if (Number.isFinite(effectiveStartMs) && effectiveStartMs < baseStartMs) {
      this.startedAt = new Date(effectiveStartMs).toISOString();
    }
    this.totalDurationMs = Math.max(1, Date.parse(this.completedAt) - effectiveStartMs);

    if (!fs.existsSync(exportDir)) {
      fs.mkdirSync(exportDir, { recursive: true });
    }

    const execution = _computeExecutionFingerprint();
    const payload = {
      version: '2.0.0',
      execution,
      health: this.getHealth(),
      events: this.events,
      candidateAttempts: this.candidateAttempts,
      phaseResolutions: this.phaseResolutions,
      workflowFailures: this.workflowFailures,
      artifacts: this.artifacts,
      traceId: this.traceId,
      startedAt: this.startedAt,
      completedAt: this.completedAt,
      totalDurationMs: this.totalDurationMs,
      chassis: this.chassis,
      customerInput: this.customerInput,
      sharedState: this.sharedState,
      phases: this.phases,
      ...(Array.isArray(this.mandatoryPhaseKeys) ? { mandatoryPhaseKeys: this.mandatoryPhaseKeys } : {}),
      activeRulesReached: this.activeRulesReached,
      arbitrationDecisions: this.arbitrationDecisions,
      modernizationDecisions: this.modernizationDecisions,
      skuAuditLedger: this.skuAuditLedger,
      notebookLmTraces: this.notebookLmTraces
    };

    const jsonPath = path.join(exportDir, `evidence_log_${this.traceId}.json`);
    safeWriteJsonAtomic(jsonPath, payload);

    // Also generate markdown summary for human audit atomically to prevent Windows EPERM crashes
    const mdSummary = this._renderMarkdownSummary();
    const mdPath = path.join(exportDir, `evidence_summary_${this.traceId}.md`);
    safeWriteTextAtomic(mdPath, mdSummary);

    return { jsonPath, mdPath, payload };
  }

  /**
   * Render concise human-readable Markdown summary
   */
  _renderMarkdownSummary() {
    const lines = [
      `# Antigravity Execution Trace & Shared State Evidence Log`,
      `**Trace ID:** \`${this.traceId}\` | **Chassis:** \`${this.chassis}\` | **Duration:** ${this.totalDurationMs}ms`,
      `**Timestamp:** ${this.startedAt} to ${this.completedAt}`,
      `**Evidence health:** ${JSON.stringify(this.getHealth())}`,
      '',
      `## 1. Pipeline Execution Phases & Status`,
      `| Phase | Name | Status | Duration (ms) | Key Output |`,
      `| :--- | :--- | :---: | :---: | :--- |`
    ];

    Object.values(this.phases).forEach(p => {
      const summaryText = p.outputSummary ? (typeof p.outputSummary === 'string' ? p.outputSummary : JSON.stringify(p.outputSummary).slice(0, 60)) : 'N/A';
      lines.push(`| ${p.phaseNumber} | ${p.phaseName} | **${p.status}** | ${p.durationMs}ms | ${summaryText} |`);
    });

    lines.push('');
    lines.push(`## 2. Active Knowledge Rules Reached & Applied (${this.activeRulesReached.length})`);
    if (this.activeRulesReached.length === 0) {
      lines.push(`*No specific delta overrides required; baseline catalog rules applied.*`);
    } else {
      lines.push(`| Rule ID | Type | Affected SKU | Target SKU | Rationale |`);
      lines.push(`| :--- | :--- | :--- | :--- | :--- |`);
      this.activeRulesReached.forEach(r => {
        lines.push(`| \`${r.ruleId}\` | ${r.ruleType} | \`${r.affectedSku || 'N/A'}\` | \`${r.targetSku || 'N/A'}\` | ${r.reasoning.slice(0, 80)} |`);
      });
    }

    const phase3 = this.phases.phase_3;
    if (phase3 && Array.isArray(phase3.checks) && phase3.checks.length > 0) {
      lines.push('', '## 3. Physical Pre-Flight Math & Constraint Proofs');
      lines.push('| Aspect | Status | Formula / Arithmetic Verification | Detail |');
      lines.push('| :--- | :---: | :--- | :--- |');
      phase3.checks.forEach(c => {
        const formula = c.equation || c.formula || 'NOT_RECORDED';
        lines.push(`| ${c.name || c.id || 'Aspect'} | **${c.status || 'UNKNOWN'}** | \`${formula}\` | ${c.detail || ''} |`);
      });
    }

    lines.push('');
    lines.push(`## 3. SKU Audit Ledger Decisions (${this.skuAuditLedger.length})`);
    lines.push(`| SKU | Action | Role | Rule ID | Rationale |`);
    lines.push(`| :--- | :--- | :--- | :--- | :--- |`);
    this.skuAuditLedger.slice(0, 50).forEach(s => {
      lines.push(`| \`${s.sku}\` | **${s.action}** | ${s.componentRole} | \`${s.ruleId}\` | ${s.reason.slice(0, 80)} |`);
    });
    if (this.skuAuditLedger.length > 50) {
      lines.push(`*... and ${this.skuAuditLedger.length - 50} more items recorded in JSON log.*`);
    }

    lines.push('', '## 4. NotebookLM verification', '```json', JSON.stringify(this.notebookLmTraces, null, 2), '```');
    lines.push('', '## 5. Artifact fingerprints and delivery receipts', '```json', JSON.stringify(this.artifacts, null, 2), '```');
    lines.push('', '## 6. Complete phase inputs, decisions, checks and outcomes', '```json', JSON.stringify(this.phases, null, 2), '```');
    return lines.join('\n');
  }
}

function createEvidenceLedger(options = {}) {
  return new EvidenceLedger(options);
}

module.exports = {
  EvidenceLedger,
  createEvidenceLedger,
  EVIDENCE_LOGS_DIR,
  CANONICAL_EXECUTION_PHASES
};
