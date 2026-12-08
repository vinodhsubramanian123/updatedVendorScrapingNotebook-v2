import React from 'react';
import { CheckCircle2, Cpu, GitBranch, Layers, ShieldCheck, Sparkles } from 'lucide-react';

function AnalyticsMetricCard({ title, badge, badgeClass, icon: Icon, iconClass, children }) {
  return (
    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
          <Icon className={`w-4 h-4 shrink-0 ${iconClass}`} /> {title}
        </span>
        {badge && (
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${badgeClass}`}>
            {badge}
          </span>
        )}
      </div>
      <div className="text-xs text-slate-700 space-y-1">{children}</div>
    </div>
  );
}

function Si10Card({ si10 }) {
  const passText = si10 ? `${si10.passedCases}/${si10.totalCases}` : '—';
  const badge = si10?.releaseGatePassed ? 'Gate Passed' : (si10 ? 'Gate Blocked' : 'Unmeasured');
  const badgeClass = si10?.releaseGatePassed
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <AnalyticsMetricCard title="SI-10 Benchmark Gate" badge={badge} badgeClass={badgeClass} icon={ShieldCheck} iconClass="text-emerald-600">
      <div className="flex justify-between"><span>Cases Passed</span><span className="font-mono font-bold">{passText}</span></div>
      <div className="flex justify-between"><span>Held-Out Pass Rate</span><span className="font-mono font-bold">{si10?.heldOutPassRate != null ? `${Math.round(si10.heldOutPassRate * 100)}%` : '—'}</span></div>
      <div className="flex justify-between"><span>False Acceptances</span><span className="font-mono font-bold">{si10?.falseAcceptanceCount ?? '—'}</span></div>
      <div className="flex justify-between"><span>Receipt Age</span><span className="font-mono">{si10?.ageDays != null ? `${si10.ageDays}d` : '—'}</span></div>
    </AnalyticsMetricCard>
  );
}

function CalibrationCard({ calibration }) {
  const status = calibration?.calibrationStatus || 'INSUFFICIENT_TIER3_SAMPLES';
  const isCalibrated = status === 'CALIBRATED';
  return (
    <AnalyticsMetricCard
      title="Tier-1 vs Tier-3 Calibration"
      badge={isCalibrated ? 'Calibrated' : 'Needs Tier-3'}
      badgeClass={isCalibrated ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}
      icon={Layers}
      iconClass="text-blue-600"
    >
      <div className="flex justify-between"><span>Tier-3 Samples</span><span className="font-mono font-bold">{calibration?.sampleCount ?? 0} / {calibration?.minSamplesRequired ?? 10}</span></div>
      <div className="flex justify-between"><span>Agreement Rate</span><span className="font-mono font-bold">{calibration?.agreementRate != null ? `${Math.round(calibration.agreementRate * 100)}%` : '—'}</span></div>
      <div className="flex justify-between"><span>Brier Score</span><span className="font-mono font-bold">{calibration?.brierScore ?? '—'}</span></div>
      <div className="flex justify-between"><span>Disagreements</span><span className="font-mono">{calibration?.disagreementCount ?? 0}</span></div>
    </AnalyticsMetricCard>
  );
}

function AgenticRoiCard({ roi }) {
  const tiers = Object.entries(roi?.agentTierBreakdown || {});
  return (
    <AnalyticsMetricCard
      title="Agentic & Guardrail ROI"
      badge={`${roi?.totalAgentRuns ?? 0} Runs`}
      badgeClass="bg-indigo-50 text-indigo-700 border-indigo-200"
      icon={Cpu}
      iconClass="text-indigo-600"
    >
      <div className="flex justify-between"><span>Tier Mix</span><span className="font-mono truncate max-w-[160px]">{tiers.length ? tiers.map(([k, v]) => `${k}:${v}`).join(' ') : 'None'}</span></div>
      <div className="flex justify-between"><span>Guardrail Tool Runs</span><span className="font-mono font-bold">{roi?.guardrailEffectiveToolRuns ?? 0} / {roi?.guardrailSampledRuns ?? 0}</span></div>
      <div className="flex justify-between"><span>Avg Guardrail Lift</span><span className="font-mono font-bold">{roi?.avgGuardrailConfidenceLift ?? '—'}</span></div>
      <div className="flex justify-between"><span>Provider Fallbacks</span><span className="font-mono">{roi?.providerFallbackCount ?? 0}</span></div>
    </AnalyticsMetricCard>
  );
}

function LearningAndRoutingCard({ funnel, routed, traces }) {
  const topDp = traces?.topDecisionPoints?.[0]?.decisionPoint || 'None';
  return (
    <AnalyticsMetricCard
      title="Learning Funnel & Routed Tiers"
      badge={`${funnel?.readyForPromotion ?? 0} Ready`}
      badgeClass="bg-purple-50 text-purple-700 border-purple-200"
      icon={Sparkles}
      iconClass="text-purple-600"
    >
      <div className="flex justify-between"><span>Queue (Pending / Promoted)</span><span className="font-mono font-bold">{funnel?.pendingProposals ?? 0} / {funnel?.promotedInstructions ?? 0}</span></div>
      <div className="flex justify-between"><span>Quarantine (Pending / Active)</span><span className="font-mono font-bold">{funnel?.quarantinedDeltasPending ?? 0} / {funnel?.quarantinedDeltasPromoted ?? 0}</span></div>
      <div className="flex justify-between"><span>Routed Phase Coverage</span><span className="font-mono font-bold">{routed?.phaseCoveragePct != null ? `${routed.phaseCoveragePct}%` : '—'}</span></div>
      <div className="flex justify-between items-center gap-2">
        <span className="flex items-center gap-1"><GitBranch className="w-3 h-3 text-slate-400" /> Top Trace</span>
        <span className="font-mono text-[10px] truncate max-w-[140px]" title={topDp}>{topDp}</span>
      </div>
    </AnalyticsMetricCard>
  );
}

export default function ReasoningAnalyticsPanel({ reasoningAnalytics }) {
  if (!reasoningAnalytics) return null;
  return (
    <div className="mb-6 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Reasoning Analytics & Ground-Truth Calibration
        </h3>
        <span className="text-[10px] font-mono text-slate-500">
          Open Faults: {reasoningAnalytics.faultLedgers?.openScrapeFaults ?? 0} scrape · {reasoningAnalytics.faultLedgers?.openTestFailures ?? 0} test
        </span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <Si10Card si10={reasoningAnalytics.si10QualityGate} />
        <CalibrationCard calibration={reasoningAnalytics.calibration} />
        <AgenticRoiCard roi={reasoningAnalytics.agenticAndGuardrailRoi} />
        <LearningAndRoutingCard
          funnel={reasoningAnalytics.learningFunnel}
          routed={reasoningAnalytics.routedQueryAnalytics}
          traces={reasoningAnalytics.decisionTraceSummary}
        />
      </div>
    </div>
  );
}
