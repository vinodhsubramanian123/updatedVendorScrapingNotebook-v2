'use strict';
/**
 * scripts/lib/system/confidence_calibrator.js — Empirical Confidence Calibration Engine
 *
 * Computes empirical probability calibration and Brier score from verified Tier-3
 * CLIC / vendor reconciliation observations (calibrationHistory). Never fabricates
 * calibrated probabilities when fewer than minSamples observations exist.
 */

function _finiteScore(val) {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= 1 ? val : null;
}

function _isAdjudicatedEntry(entry) {
  return entry && typeof entry === 'object' &&
    typeof entry.observedVendorAccepted === 'boolean' &&
    (_finiteScore(entry.predictedScore) !== null || typeof entry.predictedClean === 'boolean');
}

function _effectivePredictedProb(entry) {
  const score = _finiteScore(entry.predictedScore);
  if (score !== null) return score;
  return entry.predictedClean ? 0.9 : 0.2;
}

function _assignBinIndex(prob, binCount) {
  return Math.min(binCount - 1, Math.max(0, Math.floor(prob * binCount)));
}

/**
 * Compute summary statistics and reliability bins from calibrationHistory.
 */
function computeCalibrationSummary(calibrationHistory = [], options = {}) {
  const minSamples = Number.isInteger(options.minSamples) && options.minSamples > 0 ? options.minSamples : 10;
  const binCount = Number.isInteger(options.binCount) && options.binCount > 0 ? options.binCount : 5;
  const valid = (Array.isArray(calibrationHistory) ? calibrationHistory : []).filter(_isAdjudicatedEntry);

  const bins = Array.from({ length: binCount }, (_, idx) => ({
    binIndex: idx,
    rangeMin: Number((idx / binCount).toFixed(2)),
    rangeMax: Number(((idx + 1) / binCount).toFixed(2)),
    count: 0,
    acceptedCount: 0,
    avgPredicted: null,
    empiricalRate: null
  }));

  let brierSum = 0;
  let agreementCount = 0;
  let disagreementCount = 0;
  const binPredSums = Array.from({ length: binCount }, () => 0);

  for (const entry of valid) {
    const p = _effectivePredictedProb(entry);
    const y = entry.observedVendorAccepted ? 1 : 0;
    brierSum += (p - y) * (p - y);
    if (typeof entry.predictedClean === 'boolean') {
      if (entry.predictedClean === entry.observedVendorAccepted) agreementCount++;
      else disagreementCount++;
    }
    const bIdx = _assignBinIndex(p, binCount);
    bins[bIdx].count++;
    bins[bIdx].acceptedCount += y;
    binPredSums[bIdx] += p;
  }

  for (let i = 0; i < binCount; i++) {
    if (bins[i].count > 0) {
      bins[i].avgPredicted = Number((binPredSums[i] / bins[i].count).toFixed(4));
      bins[i].empiricalRate = Number((bins[i].acceptedCount / bins[i].count).toFixed(4));
    }
  }

  const sufficient = valid.length >= minSamples;
  const brierScore = valid.length > 0 ? Number((brierSum / valid.length).toFixed(4)) : null;
  return {
    sampleCount: valid.length,
    minSamplesRequired: minSamples,
    calibrationStatus: sufficient ? 'CALIBRATED' : 'INSUFFICIENT_TIER3_SAMPLES',
    brierScore,
    agreementCount,
    disagreementCount,
    agreementRate: (agreementCount + disagreementCount) > 0
      ? Number((agreementCount / (agreementCount + disagreementCount)).toFixed(4))
      : null,
    bins
  };
}

/**
 * Map a raw confidence score to an empirical calibrated probability using
 * Laplace-smoothed reliability bins over verified Tier-3 outcomes.
 */
function computeCalibratedProbability(rawScore, calibrationHistory = [], options = {}) {
  const score = _finiteScore(rawScore);
  const summary = computeCalibrationSummary(calibrationHistory, options);
  if (score === null || summary.calibrationStatus !== 'CALIBRATED') {
    return {
      calibratedProbability: null,
      sampleCount: summary.sampleCount,
      calibrationStatus: summary.calibrationStatus,
      brierScore: summary.brierScore
    };
  }
  const binCount = summary.bins.length;
  const bin = summary.bins[_assignBinIndex(score, binCount)];
  // Laplace smoothing: shrink populated bins toward empirical overallRate, but keep
  // unobserved sparse bins anchored on raw score so low raw scores never invert to ~1.0.
  const totalAccepted = summary.bins.reduce((s, b) => s + b.acceptedCount, 0);
  const overallRate = summary.sampleCount > 0 ? totalAccepted / summary.sampleCount : score;
  const priorCenter = bin.count > 0 ? overallRate : score;
  const priorWeight = 2;
  const calibrated = (bin.acceptedCount + priorWeight * priorCenter) / (bin.count + priorWeight);
  return {
    calibratedProbability: Number(Math.max(0, Math.min(1, calibrated)).toFixed(4)),
    sampleCount: summary.sampleCount,
    calibrationStatus: 'CALIBRATED',
    brierScore: summary.brierScore,
    binSparse: bin.count === 0
  };
}

module.exports = {
  computeCalibrationSummary,
  computeCalibratedProbability
};
