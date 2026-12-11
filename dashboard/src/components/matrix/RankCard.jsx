import React, { useState } from 'react';
import { Award, Check, Info, MessageSquare, Download, Loader, Sparkles, ShieldCheck, Copy, CheckCircle, Zap, Brain, GitFork, ChevronDown, ChevronUp, XCircle } from 'lucide-react';
import { getCategoryStyle } from '../../utils/categoryStyles';
import ClosureStatusStrip from './ClosureStatusStrip.jsx';
import CandidateClicPanel from './CandidateClicPanel.jsx';
import { formatPrice, extendedPrice } from '../../services/pricing.js';
import { humanizeEnum } from '../../utils/formatters.js';
import MarkdownText from '../MarkdownText.jsx';

function RankSkuPartsSection({ tier, isExpanded, onToggleExpand, onCopyBom, isCopied }) {
  if (!tier.skuPartsList?.length) return null;

  return (
    <div className="mt-4 pt-3 border-t border-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
          Full Configuration BOM ({tier.skuPartsList.length} SKUs)
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onCopyBom(tier)}
            className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            title="Copy BOM to clipboard"
          >
            {isCopied ? (
              <>
                <CheckCircle className="w-3 h-3 text-emerald-600" />
                <span className="text-emerald-700">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                Copy BOM
              </>
            )}
          </button>
          <button
            aria-expanded={isExpanded}
            onClick={() => onToggleExpand(tier.rank)}
            className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer whitespace-nowrap"
          >
            {isExpanded ? 'Collapse' : 'Expand'}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="disclosure-content max-h-60 overflow-y-auto border border-slate-200 rounded-lg text-[11px]">
          <table className="w-full text-left">
            <thead className="bg-slate-100 text-slate-700 font-semibold sticky top-0">
              <tr>
                <th className="px-2 py-1">Qty</th>
                <th className="px-2 py-1">SKU</th>
                <th className="px-2 py-1">Price</th>
                <th className="px-2 py-1">Category</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {tier.skuPartsList.map((part, pIdx) => (
                <tr key={pIdx} className={part.isFixInjected ? 'bg-emerald-50/50' : 'hover:bg-slate-50'}>
                  <td className="px-2 py-1 font-bold text-slate-800">
                    {part.quantity}x
                    {part.quantityScope === 'global' ? (
                      <span className="ml-1 px-1 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-normal">global</span>
                    ) : (part.configurationMultiplier > 1 && (
                      <span className="ml-1 px-1 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[9px] font-normal">
                        ({part.totalQuantity ?? (part.quantity * part.configurationMultiplier)} total)
                      </span>
                    ))}
                  </td>
                  <td className="px-2 py-1 font-mono font-semibold text-slate-900" title={part.description}>
                    {part.sku}
                  </td>
                  <td className="px-2 py-1 text-slate-600 font-mono">
                    {formatPrice(extendedPrice(part))}
                  </td>
                  <td className="px-2 py-1">
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-medium border ${getCategoryStyle(part.category)}`}>
                      {part.category || 'Option'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function LeastDeltaSection({ leastDeltaAnalysis, isExpanded, onToggle }) {
  if (!leastDeltaAnalysis) return null;

  return (
    <div className="mt-3 p-3 bg-blue-50/80 rounded-xl border border-blue-200 text-xs">
      <div className="flex items-center justify-between mb-1.5">
        <span className="font-bold text-blue-950 flex items-center gap-1">
          <GitFork className="w-3.5 h-3.5 text-blue-600" />
          Least-Delta Cascade Pruning:
        </span>
        <button
          onClick={onToggle}
          className="text-[10px] font-semibold text-blue-700 hover:text-blue-900 flex items-center gap-0.5 cursor-pointer"
        >
          {isExpanded ? 'Hide' : 'Details'}
          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>
      <p className="text-blue-900 text-[11px] leading-relaxed mb-2 font-medium">
        {leastDeltaAnalysis.presalesValuePitch}
      </p>
      {isExpanded && (
        <div className="space-y-2 pt-2 border-t border-blue-200/60 text-[11px]">
          <div className="flex items-center justify-between text-blue-900 bg-white/70 p-2 rounded-lg border border-blue-100">
            <span>Root Troublesome SKU:</span>
            <span className="font-mono font-bold text-rose-700">{leastDeltaAnalysis.troublesomeRootSku}</span>
          </div>
          {leastDeltaAnalysis.alternativeSku && (
            <div className="flex items-center justify-between text-blue-900 bg-white/70 p-2 rounded-lg border border-blue-100">
              <span>Functional Replacement:</span>
              <span className="font-mono font-bold text-emerald-700">{leastDeltaAnalysis.alternativeSku}</span>
            </div>
          )}
          {leastDeltaAnalysis.cascadingSkusEliminated?.length > 0 && (
            <div className="bg-white/70 p-2 rounded-lg border border-blue-100 text-blue-900">
              <span className="font-semibold block mb-1">Cascades Avoided:</span>
              <div className="flex flex-wrap gap-1">
                {leastDeltaAnalysis.cascadingSkusEliminated.map((c, cIdx) => (
                  <span key={cIdx} className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="text-[10px] text-blue-700 font-medium">
            {leastDeltaAnalysis.deltaSummary}
          </div>
        </div>
      )}
    </div>
  );
}

function DecisionTraceSection({ decisionTrace, isExpanded, onToggle }) {
  if (!decisionTrace?.length) return null;

  return (
    <div className="mt-3 p-3 bg-slate-100/90 rounded-xl border border-slate-200 text-xs">
      <div className="flex items-center justify-between mb-1.5">
        <span className="font-bold text-slate-800 flex items-center gap-1">
          <Brain className="w-3.5 h-3.5 text-slate-600" />
          Thinking & Decision Chain:
        </span>
        <button
          onClick={onToggle}
          className="text-[10px] font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-0.5 cursor-pointer"
        >
          <span>{decisionTrace.length} Decision{decisionTrace.length === 1 ? '' : 's'}</span>
          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>
      {isExpanded && (
        <div className="space-y-2 pt-2 border-t border-slate-200/80 text-[11px]">
          {decisionTrace.map((dec, dIdx) => {
            const rejectedList = (dec.alternativesEvaluated || []).filter(a => a.status === 'REJECTED');
            return (
              <div key={dIdx} className="bg-white p-2 rounded-lg border border-slate-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 text-[10px] uppercase">{dec.decisionPoint}</span>
                  <span className="text-[9px] font-mono text-slate-400 font-semibold">{Math.round((dec.confidence || 1) * 100)}% Conf</span>
                </div>
                <p className="text-slate-600 text-[10px]">
                  <strong>Trigger:</strong> {dec.trigger}
                </p>
                {dec.selectedAlternative && (
                  <div className="text-[10px] text-emerald-800 bg-emerald-50/70 p-1 rounded border border-emerald-200/60">
                    <strong>Chosen:</strong> {dec.selectedAlternative.id} — {dec.selectedAlternative.selectionRationale || dec.selectedAlternative.description}
                  </div>
                )}
                {rejectedList.length > 0 && (
                  <div className="text-[10px] text-slate-500 space-y-0.5 pt-0.5">
                    <strong className="text-slate-600 block">Rejected:</strong>
                    {rejectedList.map((alt, aIdx) => (
                      <div key={aIdx} className="flex items-start gap-1">
                        <XCircle className="w-3 h-3 text-rose-500 shrink-0 mt-0.5" />
                        <span><strong>{alt.id}:</strong> {alt.rejectionReason || alt.description}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function RankAvailability({ tier }) {
  const supply = tier.supplyMetrics;
  if (!supply) return null;
  const long = supply.itemsOverAvailabilityTarget || [];
  const pacing = supply.pacingItems || [];
  const pacingSkus = new Set(pacing.map(part => part.sku));
  const listed = long.length ? long : pacing;
  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
      <h4 className="font-semibold text-slate-800">BOM availability</h4>
      <p className="mt-1 text-slate-700">
        {supply.solutionEdtDays != null
          ? `${supply.solutionEdtDays} days estimated from component lead times`
          : supply.maxLeadTimeDays != null
            ? `Incomplete • ${supply.maxLeadTimeDays} days for the slowest known SKU`
            : 'Component lead times unavailable'}
      </p>
      {tier.liveSolutionEdt?.fastShipRange && (
        <p className="mt-1 text-slate-700">Live OCA solution estimate {tier.liveSolutionEdt.fastShipRange}</p>
      )}
      {listed.length > 0 && (
        <ul className="mt-2 space-y-1">
          {listed.map((part, index) => (
            <li key={index} className="text-slate-600" title={part.description}>
              <span className="font-mono font-semibold text-slate-800">{part.sku}</span>
              {' · '}{part.leadTimeDays} days{pacingSkus.has(part.sku) ? ' · Pacing item' : ''}
            </li>
          ))}
        </ul>
      )}
      {supply.unknownLeadTimeSkus?.length > 0 && (
        <details className="mt-2 text-slate-600">
          <summary className="cursor-pointer">
            Lead time missing for {supply.unknownLeadTimeSkus.length} {supply.unknownLeadTimeSkus.length === 1 ? 'SKU' : 'SKUs'}
          </summary>
          <p className="mt-1 break-words font-mono">{supply.unknownLeadTimeSkus.join(', ')}</p>
        </details>
      )}
      {tier.substitutedPacingItems?.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-slate-200 pt-2">
          {tier.substitutedPacingItems.map((swap, index) => (
            <li key={index} className="text-slate-600">
              <span className="font-mono font-semibold text-slate-800">{swap.originalSku} → {swap.replacementSku}</span>
              {' · '}{swap.originalLeadTimeDays} → {swap.replacementLeadTimeDays} days
              {' · '}{swap.matchType === 'UPGRADE' ? 'Upgrade' : 'Equivalent'}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BudgetBreakdownSection({ tier }) {
  if (!tier.budgetBreakdown) return null;
  const baseCost = Number(tier.budgetBreakdown.baseBomCost);
  const fixCost = Number(tier.budgetBreakdown.fixCost) || 0;
  const addonCost = Number(tier.budgetBreakdown.strategyAddonCost) || 0;
  const rawSum = (Number.isFinite(baseCost) ? baseCost : 0) + fixCost + addonCost;
  const hasCapexDivergence = tier.estimatedCostUsd !== null && Number.isFinite(baseCost) && Math.abs(tier.estimatedCostUsd - rawSum) > 1;
  const netDelta = hasCapexDivergence ? (tier.estimatedCostUsd - baseCost) : null;

  return (
    <div className="pt-2 border-t border-slate-200/60 space-y-1.5">
      <div className="grid grid-cols-3 gap-1 text-[10px] text-slate-500 text-center">
        <div>
          <span className="block font-semibold text-slate-700">{formatPrice(tier.budgetBreakdown.baseBomCost)}</span>
          {hasCapexDivergence ? 'Orig. Base' : 'Base BOM'}
        </div>
        <div>
          <span className="block font-semibold text-rose-600">{formatPrice(tier.budgetBreakdown.fixCost)}</span>
          Aspect Fixes
        </div>
        <div>
          {hasCapexDivergence ? (
            <>
              <span className={`block font-semibold ${netDelta < 0 ? 'text-emerald-600' : 'text-blue-600'}`}>
                {netDelta >= 0 ? '+' : '-'}{formatPrice(Math.abs(netDelta))}
              </span>
              Net Substitution
            </>
          ) : (
            <>
              <span className="block font-semibold text-blue-600">{formatPrice(tier.budgetBreakdown.strategyAddonCost)}</span>
              Add-ons
            </>
          )}
        </div>
      </div>
      {tier.pricingComplete === false && (
        <p className="text-[10px] text-amber-700 text-center">
          Partial total excludes {tier.missingPriceCount} unpriced SKU{tier.missingPriceCount === 1 ? '' : 's'}
        </p>
      )}
    </div>
  );
}

function AutomatedFixesList({ swaps = [] }) {
  return (
    <div className="mt-4">
      <h4 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2">Automated Configuration & Rule Fixes:</h4>
      <ul className="space-y-1.5 text-xs text-slate-600">
        {swaps.map((swap, idx) => {
          const isUnavailable = /price unavailable|not reported|unavailable/i.test(String(swap));
          return (
            <li key={idx} className="flex items-start gap-2 bg-white p-2 rounded-lg border border-slate-100">
              {isUnavailable ? (
                <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              ) : (
                <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              )}
              <span className="leading-tight">{swap}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RankCardHeader({ tier }) {
  return (
    <>
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`badge ${tier.badgeClass}`}>
            Rank {tier.rank} Solution
          </span>
          {(tier.leastDeltaAnalysis || tier.isLeastDeltaPath) && (
            <span className="badge badge-blue flex items-center gap-1 text-[10px] font-semibold">
              <GitFork className="w-3 h-3 text-blue-600" /> Least-Delta Pruned
            </span>
          )}
        </div>
        {tier.isOptimal && (
          <span className="badge badge-emerald flex items-center gap-1 font-bold shadow-sm animate-pulse">
            <Award className="w-3.5 h-3.5 text-emerald-600" /> First Ranked Candidate
          </span>
        )}
      </div>

      <h3 className="font-bold text-slate-900 text-base leading-snug">{tier.title}</h3>
      <p className="text-xs text-slate-500 mt-1">{humanizeEnum(tier.subtitle)}</p>

      <div className="mt-4 p-3 bg-slate-50 rounded-xl space-y-2 border border-slate-100">
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="text-slate-500 font-medium">Workload Intent Alignment:</span>
          <span className="font-bold text-slate-800">{tier.intentMatch}</span>
        </div>
        <div className="flex flex-wrap items-baseline justify-between text-xs gap-x-2 gap-y-0.5">
          <span className="text-slate-500 font-medium shrink-0">Estimated CapEx Budget:</span>
          <span className="font-bold font-mono text-emerald-700 text-xs sm:text-sm text-right leading-snug">{tier.capex}</span>
        </div>
        <BudgetBreakdownSection tier={tier} />
      </div>
    </>
  );
}

function CascadingImpactSection({ cascadingImpact }) {
  if (!cascadingImpact) return null;
  return (
    <div className="mt-3 p-3 bg-indigo-50/80 rounded-xl border border-indigo-200 text-xs">
      <div className="flex items-center justify-between mb-1.5">
        <span className="font-bold text-indigo-950 flex items-center gap-1">
          <Zap className="w-3.5 h-3.5 text-indigo-600" />
          Cascading Ripple Analysis:
        </span>
        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-semibold">
          {cascadingImpact.affectedCount || 0} Affected SKU(s)
        </span>
      </div>
      <p className="text-indigo-900 text-[11px] leading-relaxed mb-2">
        {cascadingImpact.summary}
      </p>
      {cascadingImpact.humanRationale && (
        <div className="text-[10px] text-indigo-800 bg-white/70 p-1.5 rounded border border-indigo-100 leading-snug">
          <strong>Presales Guidance:</strong> {cascadingImpact.humanRationale}
        </div>
      )}
    </div>
  );
}

function RagSecondOpinionSection({ ragSecondOpinion }) {
  if (!ragSecondOpinion) return null;
  return (
    <div className="mt-3 p-3 bg-amber-50/60 rounded-xl border border-amber-200 text-xs">
      <div className="flex items-center gap-1.5 font-bold text-amber-900 mb-1">
        <Sparkles className="w-3.5 h-3.5 text-amber-600" />
        NotebookLM RAG Grounding Verification:
      </div>
      <MarkdownText
        text={ragSecondOpinion}
        className="text-amber-900 text-[11px] leading-relaxed max-h-40 overflow-y-auto pr-1"
      />
    </div>
  );
}

function ConditionalSkusSection({ conditionalSkus }) {
  if (!conditionalSkus?.length) return null;
  return (
    <div className="mt-3 p-3 bg-amber-50/80 rounded-xl border border-amber-300 text-xs">
      <div className="flex items-center gap-1.5 font-bold text-amber-900 mb-1">
        <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-600 text-white font-mono font-bold">PORTAL_CONDITIONAL</span>
        <span>Gated Options ({conditionalSkus.length})</span>
      </div>
      <p className="text-[11px] text-amber-800 mb-2 leading-tight">
        Hardware option(s) require portal selector activation or ambient operating constraints:
      </p>
      <div className="space-y-1">
        {conditionalSkus.map((cs, csIdx) => (
          <div key={csIdx} className="bg-white/80 p-1.5 rounded border border-amber-200 text-[11px] flex items-center justify-between font-mono">
            <span className="font-bold text-slate-800">{cs.sku}</span>
            <span className="text-amber-700 font-semibold">{cs.conditionKey || 'ambient'}: {cs.operator || '<='} {cs.thresholdDegC || cs.thresholdValue || '27'}°C</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RankCardActions({
  tier,
  onExportXlsx,
  isExporting,
  exportedFile,
  exportEligibility,
  onOpenVendorVerification,
  onOpenRejectionModal
}) {
  return (
    <div className="mt-6 pt-4 border-t border-slate-100 space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => onExportXlsx(tier)}
          disabled={isExporting || !exportEligibility.eligible}
          className={`btn-secondary text-xs flex items-center justify-center gap-1.5 ${!exportEligibility.eligible ? 'opacity-60 cursor-not-allowed' : ''}`}
          title={exportEligibility.eligible ? 'Download full categorized Excel workbook' : exportEligibility.reason}
        >
          {isExporting ? <Loader className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          {isExporting ? 'Exporting...' : 'Export XLSX'}
        </button>
        <button
          onClick={() => onOpenVendorVerification(tier)}
          className="btn-secondary text-xs flex items-center justify-center gap-1.5 text-indigo-700 border-indigo-200 hover:bg-indigo-50"
          title="Cross-verify against Partner Vendor Quote"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Verify Quote
        </button>
      </div>

      {!exportEligibility.eligible && exportEligibility.reason && (
        <details
          data-testid={`rank-${tier.rank}-export-blocked`}
          className="text-[11px] text-amber-800 bg-amber-50/90 border border-amber-200 rounded-lg px-2.5 py-1.5 leading-snug"
        >
          <summary className="cursor-pointer font-semibold select-none truncate" title={exportEligibility.reason}>
            Export blocked — view blockers
          </summary>
          <p className="mt-1 text-amber-900/90">{exportEligibility.reason}</p>
        </details>
      )}

      <button
        onClick={() => onOpenRejectionModal(tier)}
        className="w-full text-xs text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg px-3 py-2 flex items-center justify-center gap-1.5 font-medium transition-colors"
        title="Record portal rejection or auto-inserted SKU for evidence-backed review"
      >
        <MessageSquare className="w-3.5 h-3.5" />
        Test in Portal / Confirm Difference
      </button>

      {exportedFile && (
        <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-800 space-y-1">
          <div className="flex items-center justify-between">
            <span className="truncate">Saved: <strong>{exportedFile.filename}</strong></span>
            <a
              href={exportedFile.downloadPath}
              download
              className="text-emerald-700 underline font-bold shrink-0 ml-2"
            >
              Download
            </a>
          </div>
          {(exportedFile.candidateSha256 || exportedFile.workbookSha256) && (
            <div className="text-[10px] font-mono text-emerald-700 truncate">
              {exportedFile.candidateSha256 ? `Cand: ${exportedFile.candidateSha256.slice(0, 12)}` : ''}
              {exportedFile.candidateSha256 && exportedFile.workbookSha256 ? ' · ' : ''}
              {exportedFile.workbookSha256 ? `File: ${exportedFile.workbookSha256.slice(0, 12)}` : ''}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function RankCard({
  tier,
  runId,
  isExpanded,
  onToggleExpand,
  onCopyBom,
  isCopied,
  onExportXlsx,
  isExporting,
  exportedFile,
  exportEligibility = { eligible: true, reason: null },
  onOpenVendorVerification,
  onOpenRejectionModal
}) {
  const [isLeastDeltaExpanded, setIsLeastDeltaExpanded] = useState(false);
  const [isDecisionTraceExpanded, setIsDecisionTraceExpanded] = useState(false);

  return (
    <div
      className={`glass-card p-5 flex flex-col justify-between transition-all duration-300 hover:shadow-lg ${
        tier.isOptimal ? 'border-2 border-emerald-500 ring-4 ring-emerald-50/50' : 'border border-slate-200'
      }`}
    >
      <div>
        <RankCardHeader tier={tier} />
        <AutomatedFixesList swaps={tier.swaps} />
        <ClosureStatusStrip tier={tier} compact={true} />
        <RankAvailability tier={tier} />
        <RankSkuPartsSection tier={tier} isExpanded={isExpanded} onToggleExpand={onToggleExpand} onCopyBom={onCopyBom} isCopied={isCopied} />

        <div className="mt-4 pt-3 border-t border-slate-100">
          <p className="text-xs text-slate-500 leading-relaxed italic">
            <span className="font-semibold text-slate-700 not-italic">Engine Rationale: </span>
            {tier.rationale}
          </p>
        </div>

        <CascadingImpactSection cascadingImpact={tier.cascadingImpact} />
        <RagSecondOpinionSection ragSecondOpinion={tier.ragSecondOpinion} />
        <LeastDeltaSection
          leastDeltaAnalysis={tier.leastDeltaAnalysis}
          isExpanded={isLeastDeltaExpanded}
          onToggle={() => setIsLeastDeltaExpanded(!isLeastDeltaExpanded)}
        />
        <ConditionalSkusSection conditionalSkus={tier.portalConditionalSkus} />
        <DecisionTraceSection
          decisionTrace={tier.decisionTrace}
          isExpanded={isDecisionTraceExpanded}
          onToggle={() => setIsDecisionTraceExpanded(!isDecisionTraceExpanded)}
        />
      </div>

      <RankCardActions
        tier={tier}
        onExportXlsx={onExportXlsx}
        isExporting={isExporting}
        exportedFile={exportedFile}
        exportEligibility={exportEligibility}
        onOpenVendorVerification={onOpenVendorVerification}
        onOpenRejectionModal={onOpenRejectionModal}
      />
      {runId && tier.physicalMathClean === true && <CandidateClicPanel key={runId} runId={runId} rank={tier.rank} />}
    </div>
  );
}
