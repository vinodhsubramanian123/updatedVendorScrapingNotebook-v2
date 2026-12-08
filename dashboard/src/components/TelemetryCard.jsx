import React, { useState } from 'react';
import { Activity, AlertTriangle, RefreshCw } from 'lucide-react';

import { useTelemetryData } from './telemetry/hooks/useTelemetryData';
import TelemetryHeader from './telemetry/sections/TelemetryHeader';
import KpiMetricsGrid from './telemetry/sections/KpiMetricsGrid';
import NlmHealthTelemetry from './telemetry/sections/NlmHealthTelemetry';
import AccuracyProfilerPanel from './telemetry/sections/AccuracyProfilerPanel';
import ReasoningAnalyticsPanel from './telemetry/sections/ReasoningAnalyticsPanel';
import RagPlayground from './telemetry/sections/RagPlayground';
import EvaluationHistoryLedger from './telemetry/sections/ledgers/EvaluationHistoryLedger';
import NlmConsultationLedger from './telemetry/sections/ledgers/NlmConsultationLedger';
import CleansingAuditLedger from './telemetry/sections/ledgers/CleansingAuditLedger';
import OcrAuditLedger from './telemetry/sections/ledgers/OcrAuditLedger';

import {
  ViolationsModal,
  LearnedRulesModal,
  EvaluationsModal,
  ConfidenceModal,
  DurationModal,
  ExportsModal,
  AccuracyModal,
  AdversarialModal,
  DomainBreakdownModal,
  PipelineProfilerModal
} from './telemetry/modals';

function TelemetryModalsHost({ activeModal, onClose, history, telemetry }) {
  return (
    <>
      <ViolationsModal isOpen={activeModal === 'violations'} onClose={onClose} history={history} />
      <LearnedRulesModal isOpen={activeModal === 'deltas'} onClose={onClose} telemetry={telemetry} />
      <EvaluationsModal isOpen={activeModal === 'evaluations'} onClose={onClose} history={history} telemetry={telemetry} />
      <ConfidenceModal isOpen={activeModal === 'confidence'} onClose={onClose} history={history} telemetry={telemetry} />
      <DurationModal isOpen={activeModal === 'duration'} onClose={onClose} history={history} />
      <ExportsModal isOpen={activeModal === 'exports'} telemetry={telemetry} onClose={onClose} />
      <AccuracyModal isOpen={activeModal === 'accuracy'} onClose={onClose} />
      <AdversarialModal isOpen={activeModal === 'adversarial'} onClose={onClose} />
      <DomainBreakdownModal isOpen={activeModal === 'domain'} onClose={onClose} />
      <PipelineProfilerModal isOpen={activeModal === 'profiler'} onClose={onClose} history={history} />
    </>
  );
}

export default function TelemetryCard({ initialTelemetry, telemetry: propTelemetry } = {}) {
  const {
    telemetry,
    nlmMetrics,
    nlmHealth,
    reasoningAnalytics,
    loading,
    fetchError,
    fetchTelemetry
  } = useTelemetryData(initialTelemetry, propTelemetry);

  // Modal display states
  const [activeModal, setActiveModal] = useState(null);

  if (fetchError && !telemetry) {
    const isNetworkError = fetchError.toLowerCase().includes('failed to fetch') || fetchError.toLowerCase().includes('networkerror');
    return (
      <div className="glass-card p-6 text-center text-rose-600 border-l-4 border-l-rose-500 space-y-3">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
        <p className="text-sm font-bold">Telemetry Bridge Disconnected</p>
        <p className="text-xs text-slate-500">
          {isNetworkError
            ? 'Unable to connect to the backend server bridge. Ensure the dashboard server is running (e.g. npm start).'
            : fetchError}
        </p>
        <button onClick={fetchTelemetry} className="btn-primary text-xs mx-auto inline-flex items-center gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Retry Connecting to Telemetry Bridge
        </button>
      </div>
    );
  }

  if (!telemetry) {
    return (
      <div className="glass-card p-6 text-center text-slate-400">
        <Activity className="w-8 h-8 text-slate-300 mx-auto mb-2 animate-pulse" />
        <p className="text-xs font-semibold text-slate-600">Loading Telemetry & Observability Metrics...</p>
      </div>
    );
  }

  const history = telemetry.history || [];

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        {/* Header & KPI Summary Cards */}
        <TelemetryHeader onRefresh={fetchTelemetry} loading={loading} />

        {/* 6 Interactive KPI Metrics Grid */}
        <KpiMetricsGrid
          telemetry={telemetry}
          history={history}
          onOpenEvaluations={() => setActiveModal('evaluations')}
          onOpenConfidence={() => setActiveModal('confidence')}
          onOpenDeltas={() => setActiveModal('deltas')}
          onOpenViolations={() => setActiveModal('violations')}
          onOpenDuration={() => setActiveModal('duration')}
          onOpenExports={() => setActiveModal('exports')}
        />

        {/* NLM Health & RAG Telemetry Section */}
        <NlmHealthTelemetry nlmHealth={nlmHealth} nlmMetrics={nlmMetrics} />

        {/* Evals Accuracy & 9-Phase Latency Profiler Panel */}
        <AccuracyProfilerPanel
          telemetry={telemetry}
          reasoningAnalytics={reasoningAnalytics}
          onOpenAccuracy={() => setActiveModal('accuracy')}
          onOpenAdversarial={() => setActiveModal('adversarial')}
          onOpenDomain={() => setActiveModal('domain')}
          onOpenProfiler={() => setActiveModal('profiler')}
        />

        {/* Reasoning Analytics & Ground-Truth Calibration */}
        <ReasoningAnalyticsPanel reasoningAnalytics={reasoningAnalytics} />

        {/* Gemini NotebookLM RAG Playground */}
        <RagPlayground />

        {/* 4 Diagnostic Ledgers */}
        <EvaluationHistoryLedger history={history} />
        <NlmConsultationLedger nlmMetrics={nlmMetrics} />
        <CleansingAuditLedger cleansingLogs={telemetry.cleansingAuditLogs || []} />
        <OcrAuditLedger ocrLogs={telemetry.ocrAuditLogs || []} />
      </div>

      <TelemetryModalsHost activeModal={activeModal} onClose={() => setActiveModal(null)} history={history} telemetry={telemetry} />
    </div>
  );
}
