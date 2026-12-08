'use strict';
/**
 * scripts/lib/notebook/agreement_scorer.js — Claim-Based Grounded Agreement Scorer
 *
 * Pure leaf module computing an epistemic agreement score in [0, 1] when cloud
 * NotebookLM grounding is backed by authoritative citations, or null when ungrounded.
 * Never fabricates default 0.95 / 0.50 scores on ungrounded or unmeasured answers.
 */

const NEGATION_RE = /\b(?:no|not|never|zero|none|without|hardly|unlikely|isn't|aren't)\b/i;
const FALSE_NEGATION_IDIOM_RE = /\b(?:no\s+doubt|without\s+question|not\s+only|cannot\s+deny|never\s+ignore)\b/i;
const COMPLIANCE_PHRASES = ['fully compatible', 'no issues detected', '100% buildable'];
const VIOLATION_PHRASES = [
  'incompatible', 'not supported', 'unsupported', 'conflict detected', 'violation', 'cannot be used',
  'not compatible', 'requires', 'missing mandatory', 'missing the mandatory', 'will not work',
  'mismatch', 'conflicts', 'blocked', 'prohibited', 'not allowed', 'exceeds maximum', 'exceeds limit'
];
const CONDITIONAL_CAVEAT_RE = /\b(?:only\s+supported\s+(?:when|if|with)|supported\s+only\s+(?:when|if)|requires\b[^.]{1,60}\bunless)\b/i;
const ABSTENTION_RE = /\b(?:could\s+not\s+find|no\s+information\s+(?:found|available)|unable\s+to\s+verify|insufficient\s+information)\b/i;

function _hasAuthoritativeCitations(citations) {
  if (!Array.isArray(citations) || citations.length === 0) return false;
  return citations.some(c => {
    if (!c || typeof c !== 'object' || c.isEphemeral === true || c.isMock === true) return false;
    return Boolean(c.sourceId || c.source_id || c.id || c.title || c.source || c.excerpt || c.passage || c.snippet);
  });
}

function _isBenignIncludedRequirement(clause, phrase) {
  return phrase === 'requires' && /\brequires\b[^.]{0,50}\((?:included|already\s+included)\)/i.test(clause);
}

function _hasUnnegatedMatch(clause, phrases, isCompliance) {
  for (const phrase of phrases) {
    if (!isCompliance && _isBenignIncludedRequirement(clause, phrase)) continue;
    let idx = clause.indexOf(phrase);
    while (idx !== -1) {
      const lookback = clause.slice(Math.max(0, idx - 24), idx);
      const idiomNeutralized = !isCompliance && FALSE_NEGATION_IDIOM_RE.test(lookback);
      const negated = !idiomNeutralized && NEGATION_RE.test(lookback) &&
        (isCompliance ? !phrase.startsWith('no ') : (!phrase.startsWith('not ') && !phrase.startsWith('cannot ')));
      if (!negated) return phrase;
      idx = clause.indexOf(phrase, idx + phrase.length);
    }
  }
  return null;
}

function _analyzeAnswerPolarity(ragAnswer) {
  const rawText = String(ragAnswer || '').toLowerCase();
  const clauses = rawText.split(/[\n.;!?,]+/).map(s => s.trim()).filter(Boolean);
  let claimsCompliant = false;
  let flagsViolation = false;
  for (const clause of clauses) {
    if (_hasUnnegatedMatch(clause, COMPLIANCE_PHRASES, true)) claimsCompliant = true;
    if (_hasUnnegatedMatch(clause, VIOLATION_PHRASES, false)) flagsViolation = true;
  }
  const hasExplicitDisqualifier = clauses.some(c => /\b(?:not compatible|not 100% buildable|not fully compatible)\b/i.test(c));
  const hasConditionalCaveat = CONDITIONAL_CAVEAT_RE.test(rawText);
  const isAbstention = ABSTENTION_RE.test(rawText);
  return {
    claimsCompliant: claimsCompliant && !flagsViolation && !hasExplicitDisqualifier && !isAbstention,
    flagsViolation,
    hasConditionalCaveat,
    isAbstention
  };
}

function _scoreFromClaimAdjudication(claimAdjudication) {
  if (!claimAdjudication || typeof claimAdjudication !== 'object') return null;
  const counts = claimAdjudication.counts || {};
  const total = Number(counts.total ?? claimAdjudication.claims?.length ?? 0);
  if (!Number.isFinite(total) || total <= 0) return null;
  const supported = Number(counts.supported || 0);
  const contradicted = Number(counts.contradicted || 0);
  const ratio = Math.max(0, (supported - contradicted * 0.5) / total);
  return Number(Math.min(1, ratio).toFixed(2));
}

function _computeConflictPenalty({ localErrors = [], opinionDiscrepancies = [], ragViolationDetected = null, ragAnswer = '' }) {
  const hasOverride = Array.isArray(opinionDiscrepancies) && opinionDiscrepancies.some(d => d?.type === 'LOCAL_RULE_OVERRIDE');
  if (hasOverride) return 0.5;
  const { claimsCompliant, flagsViolation } = _analyzeAnswerPolarity(ragAnswer);
  const hasLocalErrors = Array.isArray(localErrors) && localErrors.length > 0;
  if (hasLocalErrors && claimsCompliant) return 0.5;
  if (ragViolationDetected || (flagsViolation && !hasLocalErrors)) return 0.25;
  return 0;
}

/**
 * Compute grounded agreement score between deterministic rules and cloud RAG citations.
 * Returns null when ungrounded, fallback-only, or lacking authoritative citations.
 */
function computeGroundedAgreementScore({
  ragAnswer = '',
  citations = [],
  localErrors = [],
  opinionDiscrepancies = [],
  isCloudGrounded = false,
  claimAdjudication = null,
  ragViolationDetected = null
} = {}) {
  if (isCloudGrounded !== true || !_hasAuthoritativeCitations(citations)) {
    return null;
  }
  const claimScore = _scoreFromClaimAdjudication(claimAdjudication);
  const citationBase = citations.length >= 2 ? 0.9 : 0.8;
  const base = claimScore !== null ? claimScore : citationBase;
  const penalty = _computeConflictPenalty({ localErrors, opinionDiscrepancies, ragViolationDetected, ragAnswer });
  return Number(Math.max(0.05, Math.min(1, base - penalty)).toFixed(2));
}

module.exports = { computeGroundedAgreementScore };
