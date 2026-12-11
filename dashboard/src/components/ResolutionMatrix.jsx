import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, Layers } from 'lucide-react';
import VendorBomVerificationModal from './VendorBomVerificationModal';
import RankCard from './matrix/RankCard';
import MatrixComparisonTable from './matrix/MatrixComparisonTable';
import MatrixToolbar from './matrix/MatrixToolbar';
import RejectionModal from './matrix/RejectionModal';
import MatrixStatusBanners from './matrix/MatrixStatusBanners';
import ConflictGraphInspector from './ConflictGraphInspector';
import { formatPrice, extendedPrice } from '../services/pricing.js';
import { getCandidateExportEligibility } from '../services/exportEligibility.js';

const STANDARD_CATEGORIES = [
  { id: 'chassis', label: 'Chassis Base & Form Factor' },
  { id: 'cpu', label: 'Compute Processors & Thermal TDP' },
  { id: 'cooling', label: 'Thermal Fans & Heatsinks' },
  { id: 'memory', label: 'Memory (DDR5 1DPC / 2DPC)' },
  { id: 'storage_ctrl', label: 'Storage Controllers & Battery' },
  { id: 'storage_drives', label: 'Drive Media & Backplanes' },
  { id: 'power', label: 'Power Infrastructure & Redundancy' },
  { id: 'networking', label: 'Networking & PCIe Risers' },
  { id: 'support', label: 'Pointnext Tech Care Warranty' },
  { id: 'other', label: 'Other Hardware & Kits' }
];

function extractRankedSolutionsFromEval(evalResults) {
  const candidates = [
    evalResults?.conflictGraph?.rankedSolutions,
    evalResults?.rankedSolutions,
    evalResults?.conflictGraph?.recommendedSolutions,
    evalResults?.recommendedSolutions
  ];
  for (const list of candidates) {
    if (Array.isArray(list) && list.length > 0) return list;
  }
  return [];
}

function buildDetailedSwaps(sol, resolvedFixes) {
  if (resolvedFixes.length > 0) {
    return resolvedFixes.map(f => `${f.sku}: ${f.reasoning || f.action}`);
  }
  return [
    `Modifications: ${sol.tradeoffMetrics?.skuModifications ?? 'Not reported'}`,
    `Cost Delta: ${formatPrice(sol.tradeoffMetrics?.costDeltaUsd)}`,
    `Expansion: ${sol.tradeoffMetrics?.capacityExpansion ?? 'Not reported'}`
  ];
}

function formatSolutionCapex(sol) {
  const formattedTotal = formatPrice(sol.estimatedCostUsd);
  if (sol.pricingComplete === false) {
    const missingCount = sol.priceUnavailableSkus?.length || 0;
    const suffix = missingCount === 1 ? '' : 's';
    return `Partial total ${formattedTotal} · ${missingCount} unpriced SKU${suffix}`;
  }
  return formattedTotal;
}

function mapSolutionToTier(sol, evalResults) {
  const resolvedFixes = evalResults?.conflictGraph?.resolvedFixes || evalResults?.resolvedFixes || [];
  const scoreVal = Number.isFinite(sol.score) ? sol.score : null;
  const badgeClass = sol.rank === 1 ? 'badge-emerald' : sol.rank <= 3 ? 'badge-blue' : 'badge-amber';
  const ragSecondOpinion = sol.rank === 1 && evalResults?.ragAnswer ? evalResults.ragAnswer : sol.ragSecondOpinion;

  return {
    rank: sol.rank,
    title: sol.name,
    subtitle: sol.workloadDnaMatch || `Rank ${sol.rank} Solution`,
    score: scoreVal,
    intentMatch: sol.tradeoffMetrics?.intentAlignment ?? (scoreVal === null ? 'Not assessed' : `${Math.round(scoreVal * 100)}%`),
    capex: formatSolutionCapex(sol),
    estimatedCostUsd: Number.isFinite(sol.estimatedCostUsd) ? sol.estimatedCostUsd : null,
    pricingComplete: sol.pricingComplete !== false,
    missingPriceCount: sol.priceUnavailableSkus?.length || 0,
    budgetBreakdown: sol.budgetBreakdown || null,
    badgeClass,
    rationale: sol.reasoning,
    ragSecondOpinion,
    isOptimal: sol.rank === 1,
    swaps: buildDetailedSwaps(sol, resolvedFixes),
    skuPartsList: sol.skuPartsList || [],
    cascadingImpact: sol.cascadingImpact || null,
    leastDeltaAnalysis: sol.leastDeltaAnalysis || null,
    decisionTrace: sol.decisionTrace || [],
    portalConditionalSkus: sol.portalConditionalSkus || [],
    physicalMathClean: sol.physicalMathClean ?? null,
    portalValidationStatus: sol.portalValidationStatus || null,
    supplyMetrics: sol.supplyMetrics || null,
    liveSolutionEdt: sol.liveSolutionEdt || null,
    substitutedPacingItems: sol.substitutedPacingItems || [],
    isLeastDeltaPath: Boolean(sol.leastDeltaAnalysis?.isLeastDeltaPath || sol.isLeastDeltaPath)
  };
}

function formatBomCopyLines(tier) {
  const partLines = tier.skuPartsList.map(p => {
    const priceStr = formatPrice(extendedPrice(p));
    return `${p.quantity}x\t${p.sku}\t${priceStr}\t[${p.category || 'Option'}]\t${p.description}`;
  });
  return [
    `Candidate BOM — ${tier.title}`,
    `Strategy: ${tier.subtitle} | CapEx: ${tier.capex}`,
    `Workload Alignment: ${tier.intentMatch}`,
    `--------------------------------------------------`,
    ...partLines,
    `--------------------------------------------------`,
    `Total Estimated CapEx Budget: ${tier.capex}`
  ];
}

function resolveMatrixProduct(evalResults, selectedChassis) {
  if (!evalResults) return selectedChassis;
  const explicit = evalResults.conflictGraph?.chassisInfo?.id || evalResults.chassisPrefix;
  if (explicit) return explicit;
  const directory = evalResults.chassisDir || evalResults.chassis;
  return directory ? String(directory).split(/[/\\]/).pop() : null;
}

async function performCandidateExport(tier, state) {
  const { setExportingRank, setExportError, evalResults, resolvedChassisId, setExportedFiles, identity, identityRef } = state;
  if (!resolvedChassisId) { setExportError('The evaluated product identity is unavailable. Re-evaluate before export.'); return; }
  const eligibility = getCandidateExportEligibility(evalResults, tier);
  if (!eligibility.eligible) {
    setExportError(eligibility.reason);
    return;
  }
  setExportingRank(tier.rank);
  setExportError(null);
  try {
    const parts = tier.skuPartsList || [];
    const res = await fetch('/api/export-boq-xlsx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: eligibility.runId,
        chassisId: resolvedChassisId,
        rankTier: tier.rank,
        strategyName: tier.title,
        items: parts,
        totalBudgetUsd: tier.capex
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to generate XLSX');
    }

    if (identityRef.current !== identity) return;
    setExportedFiles(prev => ({
      ...prev,
      [tier.rank]: {
        filename: data.filename,
        downloadPath: data.downloadPath,
        candidateSha256: data.candidateSha256,
        workbookSha256: data.workbookSha256,
        evidenceState: data.evidenceState
      }
    }));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('dashboard-export-created', { detail: data }));
    }
  } catch (err) {
    if (identityRef.current === identity) setExportError(err.message);
  } finally {
    if (identityRef.current === identity) setExportingRank(null);
  }
}

function MatrixRunMetaHeader({ evalResults, resolvedChassisId }) {
  if (!evalResults) return null;
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
      {evalResults.runId && <span className="break-all"><strong>Evaluation</strong> {evalResults.runId}</span>}
      <span><strong>Product scope</strong> {resolvedChassisId?.replaceAll('_', ' ') || 'Unavailable'}</span>
      {evalResults.evaluationStartedAt && (
        <span><strong>Started</strong> {new Date(evalResults.evaluationStartedAt).toLocaleString()}</span>
      )}
    </div>
  );
}

function MatrixEmptyOrNoMatch({ evalResults, tiersCount, restoringEvaluation, evaluationRunning, onOpenUploader }) {
  if (!evalResults) {
    const emptyMessage = restoringEvaluation
      ? 'Restoring previous evaluation…'
      : evaluationRunning ? 'Evaluation in progress…' : 'Load or evaluate a BOQ to compare candidates.';
    return (
      <div role="status" className="glass-card flex flex-wrap items-center justify-between gap-4 p-5 text-sm text-slate-700">
        <div className="flex items-center gap-3">
          {restoringEvaluation || evaluationRunning ? (
            <RefreshCw className="w-4 h-4 text-emerald-600 motion-safe:animate-spin shrink-0" />
          ) : (
            <Layers className="w-4 h-4 text-slate-400 shrink-0" />
          )}
          <span>{emptyMessage}</span>
        </div>
        {!restoringEvaluation && !evaluationRunning && onOpenUploader && (
          <button type="button" onClick={onOpenUploader} className="btn-primary text-xs">
            Load / Evaluate BOQ
          </button>
        )}
      </div>
    );
  }
  const showNoMatch = !evalResults.clarificationRequired && !evalResults.isProvisional &&
    !['ERROR', 'CANCELLED', 'ACTION_REQUIRED'].includes(evalResults.status) && tiersCount === 0;
  if (!showNoMatch) return null;
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
      No candidate passed the buildability, uniqueness, Pareto, and customer-closeness gates. Review the reported conflicts before exporting a BOM.
    </div>
  );
}

function MatrixTiersBody({
  tiers,
  matrixViewMode,
  expandedParts,
  setExpandedParts,
  handleCopyBomText,
  copyStatus,
  handleExportXlsx,
  exportingRank,
  exportedFiles,
  evalResults,
  setVendorVerificationModal,
  setRejectionModal,
  setRejectionText,
  setRejectionConfirmed,
  setRejectionError
}) {
  if (tiers.length === 0) return null;
  if (matrixViewMode === 'vertical-matrix') {
    return <MatrixComparisonTable tiers={tiers} standardCategories={STANDARD_CATEGORIES} />;
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {tiers.map((tier) => (
        <RankCard
          key={tier.rank}
          tier={tier}
          runId={evalResults.runId}
          isExpanded={!!expandedParts[tier.rank]}
          onToggleExpand={(rank) => setExpandedParts(prev => ({ ...prev, [rank]: !prev[rank] }))}
          onCopyBom={handleCopyBomText}
          isCopied={!!copyStatus[tier.rank]}
          onExportXlsx={handleExportXlsx}
          isExporting={exportingRank === tier.rank}
          exportedFile={exportedFiles[tier.rank]}
          exportEligibility={getCandidateExportEligibility(evalResults, tier)}
          onOpenVendorVerification={(t) => setVendorVerificationModal(t)}
          onOpenRejectionModal={(t) => {
            setRejectionModal(t);
            setRejectionText('');
            setRejectionConfirmed(null);
            setRejectionError(null);
          }}
        />
      ))}
    </div>
  );
}

export default function ResolutionMatrix({
  restoringEvaluation = false,
  evaluationRunning = false,
  evalResults,
  onOpenPortalFeedback,
  selectedChassis,
  onTriggerDemoBoq,
  onOpenTopology,
  onOpenUploader
}) {
  const [exportingRank, setExportingRank] = useState(null);
  const [exportedFiles, setExportedFiles] = useState({});
  const [exportError, setExportError] = useState(null);
  const [rejectionModal, setRejectionModal] = useState(null);
  const [vendorVerificationModal, setVendorVerificationModal] = useState(null);
  const [rejectionText, setRejectionText] = useState('');
  const [isSubmittingRejection, setIsSubmittingRejection] = useState(false);
  const [rejectionConfirmed, setRejectionConfirmed] = useState(null);
  const [rejectionError, setRejectionError] = useState(null);

  const [matrixViewMode, setMatrixViewMode] = useState('cards');
  const [expandedParts, setExpandedParts] = useState({});
  const [copyStatus, setCopyStatus] = useState({});
  const [showConflictInspector, setShowConflictInspector] = useState(false);

  const clearRejectionModal = () => {
    setRejectionModal(null);
    setRejectionText('');
    setRejectionConfirmed(null);
    setRejectionError(null);
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && rejectionModal) {
        clearRejectionModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rejectionModal]);

  const handleCopyBomText = async (tier) => {
    if (!tier.skuPartsList || tier.skuPartsList.length === 0) return;
    try { await navigator.clipboard.writeText(formatBomCopyLines(tier).join('\n')); }
    catch (err) { setExportError(`Copy failed: ${err.message}`); return; }
    setCopyStatus(prev => ({ ...prev, [tier.rank]: true }));
    setTimeout(() => {
      setCopyStatus(prev => ({ ...prev, [tier.rank]: false }));
    }, 2500);
  };

  const rankedFromEval = extractRankedSolutionsFromEval(evalResults);
  const tiers = rankedFromEval.map(sol => mapSolutionToTier(sol, evalResults));
  const resolvedChassisId = resolveMatrixProduct(evalResults, selectedChassis);
  const resultIdentity = JSON.stringify([evalResults?.runId, evalResults?.traceId, evalResults?.manifestSha256, rankedFromEval]);
  const identityRef = useRef(resultIdentity);
  identityRef.current = resultIdentity;
  useEffect(() => {
    setExportedFiles({});
    setExportError(null);
    setCopyStatus({});
  }, [resultIdentity]);

  const handleExportXlsx = tier => performCandidateExport(tier,
    { setExportingRank, setExportError, evalResults, resolvedChassisId, setExportedFiles, identity: resultIdentity, identityRef });

  const handleRejectionSubmit = async (e) => {
    e.preventDefault();
    if (!rejectionText.trim() || !rejectionModal) return;

    setIsSubmittingRejection(true);
    setRejectionError(null);

    try {
      const res = await fetch('/api/simulate-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chassis: resolvedChassisId,
          errorMessage: `[Rank ${rejectionModal.rank} - ${rejectionModal.title}] ${rejectionText}`
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to record rejection feedback');
      }

      setRejectionConfirmed(data.delta || { deltaId: 'QUARANTINED_OBSERVATION' });
      if (onOpenPortalFeedback) {
        onOpenPortalFeedback(data.delta);
      }
    } catch (err) {
      setRejectionError(err.message);
    } finally {
      setIsSubmittingRejection(false);
    }
  };

  return (
    <div className="space-y-6">
      <MatrixToolbar
        viewMode={matrixViewMode}
        setViewMode={setMatrixViewMode}
        evalResults={evalResults}
        onTriggerDemoBoq={onTriggerDemoBoq}
        exportError={exportError}
        onOpenTopology={onOpenTopology}
        onOpenUploader={onOpenUploader}
        showConflictInspector={showConflictInspector}
        onToggleConflictInspector={() => setShowConflictInspector(v => !v)}
      />

      <MatrixRunMetaHeader evalResults={evalResults} resolvedChassisId={resolvedChassisId} />

      <MatrixStatusBanners evalResults={evalResults} />

      {showConflictInspector && evalResults && (
        <ConflictGraphInspector
          evalResults={evalResults}
          chassisName={resolvedChassisId}
          selectedChassis={resolvedChassisId}
        />
      )}

      <MatrixEmptyOrNoMatch
        evalResults={evalResults}
        tiersCount={tiers.length}
        restoringEvaluation={restoringEvaluation}
        evaluationRunning={evaluationRunning}
        onOpenUploader={onOpenUploader}
      />

      <MatrixTiersBody
        tiers={tiers}
        matrixViewMode={matrixViewMode}
        expandedParts={expandedParts}
        setExpandedParts={setExpandedParts}
        handleCopyBomText={handleCopyBomText}
        copyStatus={copyStatus}
        handleExportXlsx={handleExportXlsx}
        exportingRank={exportingRank}
        exportedFiles={exportedFiles}
        evalResults={evalResults}
        setVendorVerificationModal={setVendorVerificationModal}
        setRejectionModal={setRejectionModal}
        setRejectionText={setRejectionText}
        setRejectionConfirmed={setRejectionConfirmed}
        setRejectionError={setRejectionError}
      />

      <RejectionModal
        modalData={rejectionModal}
        onClose={clearRejectionModal}
        rejectionText={rejectionText}
        setRejectionText={setRejectionText}
        onSubmit={handleRejectionSubmit}
        isSubmitting={isSubmittingRejection}
        rejectionConfirmed={rejectionConfirmed}
        rejectionError={rejectionError}
      />

      {vendorVerificationModal && (
        <VendorBomVerificationModal
          rankSolution={vendorVerificationModal}
          selectedChassis={resolvedChassisId}
          onClose={() => setVendorVerificationModal(null)}
          onApplyReconciliation={(_result) => {
            setVendorVerificationModal(null);
          }}
        />
      )}
    </div>
  );
}
