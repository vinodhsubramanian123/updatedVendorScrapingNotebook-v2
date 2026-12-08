'use strict';
/**
 * scripts/lib/conflict/decision_trace.js — Decision Chain & Rejected Alternatives Ledger
 *
 * Captures explicit thinking process, trade-offs, and rejected alternatives
 * during conflict resolution and 5-tier strategy synthesis.
 */

function _parseNullableNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

class DecisionTraceLedger {
  constructor(sessionId = null, options = {}) {
    this.sessionId = sessionId || `SESSION-${Date.now()}`;
    this.traceId = options.traceId || null;
    this.chassis = options.chassis || null;
    this.decisions = [];
    this.startTime = Date.now();
  }

  /**
   * Record a decision point with its alternatives and trade-offs.
   * @param {object} param0
   * @param {string} param0.decisionPoint Name/type of decision (e.g. 'PIVOT_STORAGE_CONTROLLER_TO_PCIE')
   * @param {string} param0.trigger What triggered this decision (e.g. 'Contested OCP Slot 1')
   * @param {Array<object>} param0.alternativesEvaluated Array of candidate options
   * @param {object} param0.selectedAlternative Chosen alternative details
   * @param {Array<string>} [param0.downstreamImpact] Cascading cables, fan kits, or licenses
   * @param {number} [param0.confidence] Score 0.0 - 1.0
   * @returns {object} The recorded decision entry
   */
  recordDecision({
    decisionPoint,
    trigger,
    alternativesEvaluated = [],
    selectedAlternative = null,
    downstreamImpact = [],
    confidence = null
  }) {
    const entry = {
      decisionId: `DEC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      decisionPoint: String(decisionPoint || 'GENERAL_RESOLUTION'),
      trigger: String(trigger || 'Aspect check conflict'),
      alternativesCount: alternativesEvaluated.length,
      alternativesEvaluated: alternativesEvaluated.map(alt => ({
        id: alt.id || alt.name || 'OPTION',
        description: alt.description || '',
        capExDeltaUsd: _parseNullableNumber(alt.capExDeltaUsd),
        status: alt.status || (alt.id === selectedAlternative?.id ? 'SELECTED' : 'REJECTED'),
        pros: Array.isArray(alt.pros) ? alt.pros : [],
        cons: Array.isArray(alt.cons) ? alt.cons : [],
        rejectionReason: alt.rejectionReason || null
      })),
      selectedAlternative: selectedAlternative ? {
        id: selectedAlternative.id || selectedAlternative.name || 'SELECTED',
        description: selectedAlternative.description || '',
        capExDeltaUsd: _parseNullableNumber(selectedAlternative.capExDeltaUsd),
        selectionRationale: selectedAlternative.selectionRationale ? String(selectedAlternative.selectionRationale) : null
      } : null,
      downstreamImpact: Array.isArray(downstreamImpact) ? downstreamImpact : [],
      confidence: _parseNullableNumber(confidence)
    };

    this.decisions.push(entry);
    return entry;
  }

  /**
   * Get all recorded decisions.
   * @returns {Array<object>}
   */
  getDecisions() {
    return this.decisions;
  }

  /**
   * Get a concise markdown summary of the thinking process.
   * @returns {string}
   */
  toMarkdownSummary() {
    if (this.decisions.length === 0) {
      return '> ℹ️ No decision records were logged (no alternative substitutions recorded). Buildability and compliance require separate validation evidence.\n';
    }

    let md = `### 🧠 Solution Thinking & Decision Chain (${this.decisions.length} decisions evaluated)\n\n`;
    for (const d of this.decisions) {
      md += `#### 🔹 ${d.decisionPoint}\n`;
      md += `- **Trigger**: ${d.trigger}\n`;
      if (d.selectedAlternative) {
        const rationaleSuffix = d.selectedAlternative.selectionRationale
          ? ` — ${d.selectedAlternative.selectionRationale}`
          : '';
        md += `- **Winning Choice**: **${d.selectedAlternative.id}** (${d.selectedAlternative.description})${rationaleSuffix}\n`;
      }
      if (d.alternativesEvaluated.length > 1) {
        md += `- **Rejected Alternatives**:\n`;
        for (const alt of d.alternativesEvaluated) {
          if (alt.status === 'REJECTED') {
            md += `  - ❌ *${alt.id}*: ${alt.rejectionReason || alt.description}\n`;
          }
        }
      }
      if (d.downstreamImpact.length > 0) {
        md += `- **Cascading Dependencies Injected**: ${d.downstreamImpact.join(', ')}\n`;
      }
      md += `\n`;
    }
    return md;
  }

  /**
   * Persist decision traces atomically to history ledger.
   * @param {string} [outputPath] Optional target path
   * @returns {string|null} Saved path or null
   */
  persistLedger(outputPath = null) {
    if (this.decisions.length === 0) return null;
    const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT);
    if (!outputPath && isTestEnv) return null;
    try {
      const fs = require('fs');
      const path = require('path');
      const { safeWriteJsonAtomic, withFileLock } = require('../system/fs_compat.js');
      const { getTraceId } = require('../system/trace_context.js');
      const targetPath = outputPath || path.join(process.cwd(), 'outputs', 'history', 'decision_traces.json');
      const dir = path.dirname(targetPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      const activeTrace = this.traceId || getTraceId();
      const payload = {
        sessionId: this.sessionId,
        traceId: activeTrace !== 'NO_TRACE_CONTEXT' ? activeTrace : null,
        chassis: this.chassis || null,
        savedAt: new Date().toISOString(),
        decisionsCount: this.decisions.length,
        decisions: this.decisions
      };

      withFileLock(targetPath, () => {
        let existing = [];
        if (fs.existsSync(targetPath)) {
          try {
            const raw = fs.readFileSync(targetPath, 'utf8');
            const parsed = JSON.parse(raw);
            existing = Array.isArray(parsed) ? parsed : (parsed.traces || []);
          } catch (_) {}
        }
        const updated = [payload, ...existing.filter(e => e.sessionId !== this.sessionId)].slice(0, 100);
        safeWriteJsonAtomic(targetPath, updated);
      });
      return targetPath;
    } catch (_) {
      return null;
    }
  }
}

/**
 * Load historical decision traces from ledger.
 * @param {string} [historyDir] 
 * @returns {Array<object>}
 */
function loadHistoricalDecisionTraces(historyDir = null) {
  const fs = require('fs');
  const path = require('path');
  const targetPath = historyDir
    ? path.join(historyDir, 'decision_traces.json')
    : path.join(process.cwd(), 'outputs', 'history', 'decision_traces.json');

  if (!fs.existsSync(targetPath)) return [];
  try {
    const raw = fs.readFileSync(targetPath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : (parsed.traces || []);
  } catch (_) {
    return [];
  }
}

/**
 * Global singleton factory or scoped instance creator.
 */
function createDecisionTraceLedger(sessionId, options = {}) {
  return new DecisionTraceLedger(sessionId, options);
}

module.exports = {
  DecisionTraceLedger,
  createDecisionTraceLedger,
  loadHistoricalDecisionTraces
};

