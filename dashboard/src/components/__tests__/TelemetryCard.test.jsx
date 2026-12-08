import React from 'react';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import TelemetryCard from '../TelemetryCard';

global.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }));

describe('TelemetryCard', () => {
  it('aborts in-flight telemetry when the view closes', () => {
    let signal;
    global.fetch.mockImplementationOnce((_url, options) => {
      signal = options.signal;
      return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    });
    const view = render(<TelemetryCard />);
    expect(signal?.aborted).toBe(false);
    view.unmount();
    expect(signal?.aborted).toBe(true);
  });

  it('renders correctly with telemetry data and honest Unadjudicated accuracy', async () => {
    const mockTelemetry = {
      evaluationsCount: 42,
      avgConfidenceScore: 0.95,
      highConfidenceRunRate: 88.5,
      evalAccuracyScore: null,
      rulesViolationsCount: 2,
      knowledgeDeltasCount: 5,
      averageDurationMs: 1200,
      reasoningAnalytics: {
        si10QualityGate: { passedCases: 68, totalCases: 68, heldOutPassRate: 1, falseAcceptanceCount: 0, ageDays: 0, releaseGatePassed: true },
        calibration: { sampleCount: 0, minSamplesRequired: 10, calibrationStatus: 'INSUFFICIENT_TIER3_SAMPLES', agreementRate: null, brierScore: null, disagreementCount: 0 },
        agenticAndGuardrailRoi: { totalAgentRuns: 2, agentTierBreakdown: { DETERMINISTIC: 2 }, guardrailEffectiveToolRuns: 1, guardrailSampledRuns: 2, avgGuardrailConfidenceLift: 0.1, providerFallbackCount: 0 },
        learningFunnel: { readyForPromotion: 1, pendingProposals: 2, promotedInstructions: 3, quarantinedDeltasPending: 0, quarantinedDeltasPromoted: 4 },
        routedQueryAnalytics: { phaseCoveragePct: 100 },
        decisionTraceSummary: { topDecisionPoints: [{ decisionPoint: 'LEAST_DELTA_CASCADE_PRUNING', count: 5 }] },
        canonicalPhaseLatencies: [{ key: 'phase_1', p50Ms: 15, latestMs: 15 }],
        faultLedgers: { openScrapeFaults: 0, openTestFailures: 0 }
      }
    };

    render(<TelemetryCard telemetry={mockTelemetry} />);
    await waitFor(() => {
      expect(screen.getByText(/System Telemetry/)).toBeInTheDocument();
      expect(screen.getByText('Total Evaluations')).toBeInTheDocument();
      expect(screen.getByText('42')).toBeInTheDocument();
      expect(screen.getByText('Adjudicated Accuracy')).toBeInTheDocument();
      expect(screen.getByText('Unadjudicated')).toBeInTheDocument();
      expect(screen.getByText(/BOQ Clean: 88\.5%/)).toBeInTheDocument();
      expect(screen.getByText('SI-10 Benchmark Gate')).toBeInTheDocument();
      expect(screen.getByText('68/68')).toBeInTheDocument();
    });
  });

  it('shows recorded causes and next actions in all six KPI dialogs', () => {
    render(<TelemetryCard telemetry={{
      evaluationsCount: 1,
      avgConfidenceScore: 0.62,
      history: [{ id: 'run-a', confidenceScore: 0.62, rootCauseAttribution: 'INPUT_AMBIGUITY', criticalViolationsCount: 1, stageBreakdown: { stage3RAGConsultationMs: 640 } }],
      pendingRuleObservations: [{ errorType: 'DEPENDENCY', chassis: 'DL380_Gen12', governanceStatus: 'QUARANTINED' }],
      exportHistory: [{ filename: 'verified.xlsx', rank: 2 }]
    }} />);
    const expected = {
      'Total Evaluations': 'Unresolved customer requirements',
      'Avg Confidence': 'Unresolved customer requirements',
      'Learned Rules': 'DL380_Gen12',
      'Failed Evals': 'Unresolved customer requirements',
      'Avg Duration': '640 ms',
      'Workflow Exports': 'verified.xlsx'
    };
    for (const [label, reason] of Object.entries(expected)) {
      fireEvent.click(screen.getByText(label));
      const dialog = within(screen.getByRole('dialog'));
      expect(dialog.getByText('Root cause and recommended action')).toBeInTheDocument();
      expect(dialog.getAllByText(new RegExp(reason, 'i')).length).toBeGreaterThan(0);
      fireEvent.click(dialog.getByRole('button', { name: 'Close modal' }));
    }
  });

  it('renders correctly when telemetry data is missing', async () => {
    render(<TelemetryCard telemetry={null} />);
    await waitFor(() => {
      expect(screen.getByText(/Loading Telemetry/)).toBeInTheDocument();
    });
  });
});
