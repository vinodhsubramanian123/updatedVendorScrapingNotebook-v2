import React from 'react';
import { ShieldCheck, BarChart2, Clock } from 'lucide-react';
import { allocateRoundedPercentages } from '../../../utils/formatters';

const STUB_CHASSIS = new Set(['Alletra_Storage_System', 'GX5000_General_RACK']);
const PHASE_LABELS = [
  ['phase_1', 'P1 Intake'],
  ['phase_2', 'P2 Catalog'],
  ['phase_3', 'P3 Aspects'],
  ['phase_4', 'P4 Graph'],
  ['phase_5', 'P5 Delta'],
  ['phase_6', 'P6 Strategy'],
  ['phase_7', 'P7 RAG'],
  ['phase_8', 'P8 Export'],
  ['phase_9', 'P9 Reflect']
];

function getAccuracyTier(score) {
  if (score === null || score === undefined || !Number.isFinite(Number(score))) {
    return {
      label: 'Unadjudicated',
      badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
      barClass: 'bg-slate-600',
      iconClass: 'text-slate-400'
    };
  }
  if (score >= 85) {
    return {
      label: 'High Precision',
      badgeClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      barClass: 'bg-emerald-400',
      iconClass: 'text-emerald-400'
    };
  }
  if (score >= 60) {
    return {
      label: 'Moderate',
      badgeClass: 'bg-amber-500/10 text-amber-300 border-amber-500/25',
      barClass: 'bg-amber-400',
      iconClass: 'text-amber-400'
    };
  }
  return {
    label: 'Needs Calibration',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    barClass: 'bg-rose-400',
    iconClass: 'text-rose-400'
  };
}

function isAdversarialStale(adversarial = {}) {
  if (!adversarial?.lastRunTimestamp) return false;
  if (STUB_CHASSIS.has(adversarial.lastTargetChassis)) return true;
  const ageMs = Date.now() - Date.parse(adversarial.lastRunTimestamp);
  return Number.isFinite(ageMs) && ageMs > 14 * 24 * 60 * 60 * 1000;
}

function formatMs(ms, inSeconds = false) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—';
  return inSeconds ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
}

function AdjudicatedAccuracyCard({ telemetry, onOpenAccuracy }) {
  const rawAcc = telemetry.adjudicatedAccuracyRate ?? telemetry.evalAccuracyScore;
  const numericAccuracy = rawAcc != null && Number.isFinite(Number(rawAcc)) ? Number(rawAcc) : null;
  const accuracyScore = numericAccuracy !== null ? `${numericAccuracy}%` : '—';
  const accuracyTier = getAccuracyTier(numericAccuracy);
  const cleanRate = telemetry.highConfidenceRunRate != null && Number.isFinite(Number(telemetry.highConfidenceRunRate))
    ? `${telemetry.highConfidenceRunRate}%`
    : '—';

  return (
    <div
      className="p-5 rounded-2xl bg-slate-950 text-white shadow-sm space-y-4 flex flex-col justify-between cursor-pointer hover:ring-2 hover:ring-emerald-400/50 hover:scale-[1.01] transition-all duration-200"
      onClick={onOpenAccuracy}
      title="Click to inspect Adjudicated Accuracy methodology and Tier-3 calibration"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap">
            <ShieldCheck className={`w-4 h-4 ${accuracyTier.iconClass}`} /> Adjudicated Accuracy
          </span>
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap shrink-0 ${accuracyTier.badgeClass}`}>
            {accuracyTier.label}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-4xl font-bold text-white">{accuracyScore}</span>
          <span className="text-[11px] text-slate-400 font-mono">BOQ Clean: {cleanRate}</span>
        </div>
      </div>
      <div>
        <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden mb-2">
          <div
            className={`${accuracyTier.barClass} h-full rounded-full transition-all duration-500`}
            style={{ width: `${numericAccuracy !== null ? Math.min(100, Math.max(0, numericAccuracy)) : 0}%` }}
          />
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed flex items-center justify-between gap-2">
          <span>Verified against Tier-3 CLIC &amp; SI-10 ground truth.</span>
          <span className="text-emerald-400 font-bold text-[10px] whitespace-nowrap shrink-0">Inspect &rarr;</span>
        </p>
      </div>
    </div>
  );
}

function AdversarialCatchCard({ telemetry, onOpenAdversarial }) {
  const rawCatchRate = telemetry.adversarial?.catchRate;
  const numericCatchRate = rawCatchRate != null && Number.isFinite(Number(rawCatchRate)) ? Number(rawCatchRate) : null;
  const adversarialCatch = numericCatchRate !== null ? `${numericCatchRate}%` : '—';
  const stale = isAdversarialStale(telemetry.adversarial);

  return (
    <div
      className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-slate-900 shadow-sm space-y-4 flex flex-col justify-between cursor-pointer hover:border-slate-400 hover:shadow-md hover:scale-[1.01] transition-all duration-200"
      onClick={onOpenAdversarial}
      title="Click to inspect Continuous Adversarial Red-Team Stress Tests"
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap">
            <ShieldCheck className="w-4 h-4 text-slate-400" /> Adversarial Catch
          </span>
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap shrink-0 ${stale ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-slate-200 text-slate-600 border-slate-300'}`}>
            {stale ? 'Stale' : 'Red-Team'}
          </span>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-4xl font-bold">{adversarialCatch}</span>
        </div>
      </div>
      <div>
        <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden mb-2">
          <div
            className="bg-slate-800 h-full rounded-full transition-all duration-500"
            style={{ width: `${numericCatchRate !== null ? Math.min(100, Math.max(0, numericCatchRate)) : 0}%` }}
          />
        </div>
        <p className="text-[11px] text-slate-500 leading-relaxed flex items-center justify-between gap-2">
          <span>{telemetry.adversarial?.lastTargetChassis || 'Continuous adversarial benchmarks.'}</span>
          <span className="text-blue-600 font-bold text-[10px] whitespace-nowrap shrink-0">Inspect &rarr;</span>
        </p>
      </div>
    </div>
  );
}

function ViolationBreakdownCard({ history, onOpenDomain }) {
  const totals = { THERMAL: 0, ELECTRICAL: 0, STORAGE_CACHE_BATTERY: 0, MEMORY_CHANNEL: 0, POWER_REDUNDANCY: 0, ACCESSORY_CABLE: 0 };
  (history || []).forEach(h => {
    if (!h?.domainMap) return;
    for (const k of Object.keys(totals)) totals[k] += (h.domainMap[k] || 0);
  });
  const rawCounts = Object.values(totals);
  const grandTotal = rawCounts.reduce((a, b) => a + b, 0);
  const pcts = grandTotal > 0 ? allocateRoundedPercentages(rawCounts) : null;
  const domainItems = [
    { domain: 'Thermal TDP Fans', color: 'bg-rose-500', pct: pcts ? `${pcts[0]}%` : '—' },
    { domain: 'Telco -48VDC Lug Kits', color: 'bg-amber-500', pct: pcts ? `${pcts[1]}%` : '—' },
    { domain: 'Storage Cache Battery', color: 'bg-blue-500', pct: pcts ? `${pcts[2]}%` : '—' },
    { domain: 'Memory Channel Symmetry', color: 'bg-purple-500', pct: pcts ? `${pcts[3]}%` : '—' },
    { domain: 'PSU Redundancy', color: 'bg-emerald-500', pct: pcts ? `${pcts[4]}%` : '—' },
    { domain: 'Cables & Accessories', color: 'bg-cyan-500', pct: pcts ? `${pcts[5]}%` : '—' }
  ];

  return (
    <div
      className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 cursor-pointer hover:border-blue-400 hover:shadow-md transition-all duration-200"
      onClick={onOpenDomain}
      title="Click to inspect all physical rule domain definitions"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
          <BarChart2 className="w-4 h-4 text-blue-600 shrink-0" /> Violation Domain Breakdown
        </span>
        <span className="text-[10px] text-blue-600 font-bold whitespace-nowrap shrink-0">View Rules &rarr;</span>
      </div>
      <div className="space-y-1 text-xs">
        {domainItems.map((item) => (
          <div key={item.domain} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${item.color}`}></span>
              <span className="font-medium text-slate-700 text-[11px]">{item.domain}</span>
            </div>
            <span className="font-mono text-[11px] font-bold text-slate-800">{item.pct}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PhaseLatencyProfilerCard({ telemetry, reasoningAnalytics, onOpenProfiler }) {
  const latest = telemetry.history?.[0];
  const canonical = reasoningAnalytics?.canonicalPhaseLatencies;
  const hasCanonical = Array.isArray(canonical) && canonical.some(p => p.observedCount > 0 || p.latestMs !== null);
  const measured = latest?.stageTimingsMeasured !== false ? latest?.stageBreakdown : null;

  return (
    <div
      className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 cursor-pointer hover:border-indigo-400 hover:shadow-md transition-all duration-200"
      onClick={onOpenProfiler}
      title="Click to inspect canonical 9-Phase execution latency distribution"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-indigo-600 shrink-0" /> 9-Phase Latency Profiler
        </span>
        <span className="text-[10px] text-indigo-600 font-bold whitespace-nowrap shrink-0">Profile &rarr;</span>
      </div>
      {hasCanonical ? (
        <div className="grid grid-cols-3 gap-x-2 gap-y-1 text-[10px]">
          {PHASE_LABELS.map(([key, label]) => {
            const p = canonical.find(item => item.key === key);
            const val = p?.p50Ms ?? p?.latestMs ?? null;
            return (
              <div key={key} className="flex items-center justify-between bg-white px-1.5 py-0.5 rounded border border-slate-200/70">
                <span className="text-slate-600 truncate">{label}</span>
                <span className="font-mono font-bold text-slate-800">{formatMs(val)}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-1 text-[11px]">
          <div className="flex justify-between text-slate-600"><span>Stage 1: Parsing</span><span className="font-mono font-bold text-slate-800">{formatMs(measured?.stage1ParsingMs)}</span></div>
          <div className="flex justify-between text-slate-600"><span>Stage 2: Aspect Math</span><span className="font-mono font-bold text-slate-800">{formatMs(measured?.stage2AspectMathMs)}</span></div>
          <div className="flex justify-between text-slate-600"><span>Stage 3: NotebookLM</span><span className="font-mono font-bold text-slate-800">{formatMs(measured?.stage3RAGConsultationMs, true)}</span></div>
          <div className="flex justify-between text-slate-600"><span>Stage 4: Guardrail</span><span className="font-mono font-bold text-slate-800">{formatMs(measured?.stage4GeminiVerificationMs, true)}</span></div>
          <div className="flex justify-between text-slate-600"><span>Stage 5: Matrix</span><span className="font-mono font-bold text-slate-800">{formatMs(measured?.stage5ResolutionMatrixMs)}</span></div>
        </div>
      )}
    </div>
  );
}

export default function AccuracyProfilerPanel({
  telemetry = {},
  reasoningAnalytics = null,
  onOpenAccuracy,
  onOpenAdversarial,
  onOpenDomain,
  onOpenProfiler
}) {
  return (
    <div className="mb-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
      <AdjudicatedAccuracyCard telemetry={telemetry} onOpenAccuracy={onOpenAccuracy} />
      <AdversarialCatchCard telemetry={telemetry} onOpenAdversarial={onOpenAdversarial} />
      <ViolationBreakdownCard history={telemetry.history || []} onOpenDomain={onOpenDomain} />
      <PhaseLatencyProfilerCard telemetry={telemetry} reasoningAnalytics={reasoningAnalytics} onOpenProfiler={onOpenProfiler} />
    </div>
  );
}
