import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import ResolutionMatrix from '../ResolutionMatrix';

describe('ResolutionMatrix', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const mockEvalResults = {
    conflictGraph: {
      rankedSolutions: [
        {
          rank: 1,
          name: 'Intent-Preserving',
          workloadDnaMatch: 'HPC/AI Match',
          score: 0.95,
          estimatedCostUsd: 15000,
          tradeoffMetrics: { intentAlignment: '95%' },
          reasoning: 'Best performance for AI workloads.',
          skuPartsList: [
            { sku: 'P49057-B21', quantity: 1, category: 'Processor', unitPriceUsd: 3000, description: 'Intel Xeon 8580' }
          ]
        },
        {
          rank: 5,
          name: 'Budget Minimized',
          workloadDnaMatch: 'Cost Optimized',
          score: 0.70,
          estimatedCostUsd: 10000,
          tradeoffMetrics: { intentAlignment: '70%' },
          reasoning: 'Cheapest available.',
          skuPartsList: [
            { sku: 'P52560-B21', quantity: 1, category: 'Processor', unitPriceUsd: 2000, description: 'Intel Xeon 6430' }
          ]
        }
      ],
      resolvedFixes: []
    },
    chassis: 'DL380_Gen12_SFF',
    confidence: { score: 0.92, deductions: [], isHitlTriggered: false }
  };

  it('renders tiers correctly', () => {
    render(<ResolutionMatrix evalResults={mockEvalResults} selectedChassis="DL380_Gen12_SFF" />);
    
    // Should see Rank 1 and Rank 5 titles
    expect(screen.getByText('Intent-Preserving')).toBeInTheDocument();
    expect(screen.getByText('Budget Minimized')).toBeInTheDocument();
    
    // Check pricing formatting
    expect(screen.getByText('$15,000')).toBeInTheDocument();
    expect(screen.getByText('$10,000')).toBeInTheDocument();
  });

  it('resumes delivery for the same saved rank after live CLIC succeeds', async () => {
    const url = '/api/runs/run_saved_clic/clic/1';
    const fetchMock = vi.fn(async (endpoint, options) => {
      if (endpoint === url && options.method === 'POST') return { ok: true, json: async () => ({
        portalValidationStatus: 'CLIC_ACCEPTED', ucid: '5158914524-01', capturedAt: '2026-12-11T08:30:00Z'
      }) };
      if (endpoint === url) return { ok: true, json: async () => ({
        portalValidationStatus: 'PORTAL_VALIDATION_PENDING', configurationName: 'Presales-396a0192'
      }) };
      return { ok: true, json: async () => ({ downloadPath: '/artifacts/temp/exports/verified.xlsx' }) };
    });
    vi.stubGlobal('fetch', fetchMock);
    const [candidate, sibling] = mockEvalResults.conflictGraph.rankedSolutions;
    render(<ResolutionMatrix evalResults={{ ...mockEvalResults, runId: 'run_saved_clic',
      conflictGraph: { rankedSolutions: [{ ...candidate, physicalMathClean: true }, sibling] }
    }} />);

    expect(screen.queryByRole('button', { name: 'Resume delivery' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Live HPE CLIC'));
    expect(await screen.findByRole('link', { name: 'Download OCA import workbook' })).toHaveAttribute('href', `${url}/import-workbook`);
    fireEvent.change(screen.getByLabelText('Saved OCA UCID'), { target: { value: '5158914524-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run CLIC validation' }));
    const resume = await screen.findByRole('button', { name: 'Resume delivery' });
    await waitFor(() => expect(resume).toBeEnabled());
    fireEvent.click(resume);
    expect(await screen.findByRole('link', { name: 'Download verified BOQ' })).toHaveAttribute('href', '/artifacts/temp/exports/verified.xlsx');
    expect(JSON.parse(fetchMock.mock.calls.at(-1)[1].body)).toEqual({ runId: 'run_saved_clic', rankTier: 1, requireLiveClic: true });
  }, 10000);

  it('allows expanding SKU parts list for a tier', () => {
    render(<ResolutionMatrix evalResults={mockEvalResults} selectedChassis="DL380_Gen12_SFF" />);
    
    // Initially, parts are not expanded
    expect(screen.queryByText('P49057-B21')).not.toBeInTheDocument();
    
    // Find Expand buttons
    const expandButtons = screen.getAllByText('Expand');
    fireEvent.click(expandButtons[0]);
    
    // Now parts should be visible
    expect(screen.getByText('P49057-B21')).toBeInTheDocument();
  });

  it('fails closed with no synthesized candidates if evalResults is null', () => {
    render(<ResolutionMatrix evalResults={null} selectedChassis="DL380_Gen12_SFF" />);
    expect(screen.getByText(/Multi-Tier Strategic Resolution Matrix/i)).toBeInTheDocument();
    expect(screen.getByText(/Load or evaluate a BOQ to compare candidates/i)).toBeInTheDocument();
    expect(screen.queryByText(/No candidate passed the buildability/i)).not.toBeInTheDocument();
  });

  it('distinguishes a restoring evaluation from a completed run with no candidates', () => {
    const { rerender } = render(<ResolutionMatrix evalResults={null} restoringEvaluation />);
    expect(screen.getByText(/Restoring previous evaluation/i)).toBeInTheDocument();
    expect(screen.queryByText(/No candidate passed the buildability/i)).not.toBeInTheDocument();

    rerender(<ResolutionMatrix evalResults={{ runId: 'completed-run', chassis: 'DL360_Gen12' }} />);
    expect(screen.getByText(/completed-run/i)).toBeInTheDocument();
    expect(screen.getByText(/No candidate passed the buildability/i)).toBeInTheDocument();
  });

  it('shows the next pacing SKU, incomplete lead times, and changed SKUs on the candidate', () => {
    const result = {
      conflictGraph: {
        rankedSolutions: [{
          ...mockEvalResults.conflictGraph.rankedSolutions[0],
          name: 'Closest Faster-Availability Match',
          supplyMetrics: {
            solutionEdtDays: null,
            maxLeadTimeDays: 28,
            pacingItems: [{ sku: 'P11000-B21', leadTimeDays: 28 }],
            unknownLeadTimeSkus: ['P11500-B21']
          },
          substitutedPacingItems: [{
            originalSku: 'P49057-B21',
            replacementSku: 'P11000-B21',
            originalLeadTimeDays: 44,
            replacementLeadTimeDays: 28,
            matchType: 'EQUIVALENT'
          }]
        }]
      }
    };
    render(<ResolutionMatrix evalResults={result} />);
    expect(screen.getByText(/28 days for the slowest known SKU/)).toBeInTheDocument();
    expect(screen.getByText('P11000-B21')).toBeInTheDocument();
    expect(screen.getByText('P49057-B21 → P11000-B21')).toBeInTheDocument();
    expect(screen.getByText('Lead time missing for 1 SKU')).toBeInTheDocument();
  });

  it('blocks customer export with explicit reason when authorization is absent or blocked, and enables export when authorized', () => {
    const blockedEval = {
      ...mockEvalResults,
      runId: 'run_blocked_ui',
      customerDisposition: 'VALIDATION_REQUIRED',
      portalValidationStatus: 'PORTAL_VALIDATION_PENDING',
      acceptanceGate: { isValid: false, blockersCount: 1, blockers: [{ id: 'B13', detail: 'Grounding unverified in OFFLINE_MODE' }] }
    };
    const { rerender } = render(<ResolutionMatrix evalResults={blockedEval} selectedChassis="DL380_Gen12_SFF" />);
    const exportBtnsBlocked = screen.getAllByRole('button', { name: /Export XLSX/i });
    expect(exportBtnsBlocked[0]).toBeDisabled();
    expect(screen.getByTestId('delivery-auth-banner')).toHaveTextContent(/Delivery blocked/i);
    expect(screen.getByTestId('rank-1-export-blocked')).toHaveTextContent(/Grounding unverified/i);
    expect(screen.getByText(/Vendor acceptance:/i)).toBeInTheDocument();
    expect(screen.getByText(/Delivery Authorization:/i)).toBeInTheDocument();

    const authorizedEval = {
      ...mockEvalResults,
      runId: 'run_auth_ui',
      parentRunId: 'query_parent_1234',
      serverCount: 4,
      clusterSizing: {
        totalServers: 4,
        totalRackUnits: 8,
        standard42uRacksRequired: 1,
        totalFacilityPowerKw: 6.4,
        needsHighLine220v: true,
        railKitCoverage: { isCompliant: true }
      },
      conflictGraph: {
        ...mockEvalResults.conflictGraph,
        rankedSolutions: [
          {
            ...mockEvalResults.conflictGraph.rankedSolutions[0],
            skuPartsList: [
              { sku: 'P49057-B21', quantity: 2, configurationMultiplier: 4, totalQuantity: 8, category: 'Processor', unitPriceUsd: 3000, description: 'Intel Xeon 8580' },
              { sku: 'R0R41A', quantity: 1, quantityScope: 'global', category: 'Accessory', unitPriceUsd: 500, description: 'Spare Cable Kit' }
            ]
          },
          mockEvalResults.conflictGraph.rankedSolutions[1]
        ]
      },
      portalValidationStatus: 'PORTAL_VALIDATION_PENDING',
      manifestFingerprint: 'f'.repeat(64),
      acceptanceGate: { isValid: true, blockersCount: 0 },
      deliveryAuthorization: {
        token: `DELIV-AUTH-${'a'.repeat(64)}`,
        signature: 'a'.repeat(64),
        manifestFingerprint: 'f'.repeat(64)
      }
    };
    rerender(<ResolutionMatrix evalResults={authorizedEval} selectedChassis="DL380_Gen12_SFF" />);
    const exportBtnsAuth = screen.getAllByRole('button', { name: /Export XLSX/i });
    expect(exportBtnsAuth[0]).not.toBeDisabled();
    expect(screen.getByTestId('delivery-auth-banner')).toHaveTextContent(/DELIVERY_AUTHORIZED/i);
    const clusterBanner = screen.getByTestId('cluster-sizing-banner');
    expect(clusterBanner).toHaveTextContent('8 RU');
    expect(clusterBanner).toHaveTextContent('1 standard 42U racks');
    expect(clusterBanner).toHaveTextContent('6.4 kW');
    expect(clusterBanner).toHaveTextContent(/High-Line 200-240V Mandated/i);
    expect(clusterBanner).toHaveTextContent(/100% Covered/i);
    expect(clusterBanner).toHaveTextContent(/query_parent_1234/i);
  });

  it('triggers XLSX download metadata and renders conditional SKU gates and nested expansions', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        filename: 'DL380_Gen12_Rank1.xlsx',
        downloadPath: '/artifacts/exports/DL380_Gen12_Rank1.xlsx',
        candidateSha256: 'abc1234567890000',
        workbookSha256: 'def1234567890000'
      })
    }));

    const evalWithConditional = {
      ...mockEvalResults,
      runId: 'run_download_ui',
      manifestFingerprint: 'f'.repeat(64),
      acceptanceGate: { isValid: true, blockersCount: 0 },
      deliveryAuthorization: {
        token: `DELIV-AUTH-${'a'.repeat(64)}`,
        signature: 'a'.repeat(64),
        manifestFingerprint: 'f'.repeat(64)
      },
      conflictGraph: {
        ...mockEvalResults.conflictGraph,
        rankedSolutions: [
          {
            ...mockEvalResults.conflictGraph.rankedSolutions[0],
            portalConditionalSkus: [{ sku: 'P67088-B21', conditionKey: 'ambient', operator: '<=', thresholdDegC: 27 }],
            leastDeltaAnalysis: {
              troublesomeRootSku: 'P40000-B21',
              alternativeSku: 'P40001-B21',
              presalesValuePitch: 'Pruned expander cascade',
              cascadingSkusEliminated: ['P40002-B21'],
              deltaSummary: 'Saved 2 cages'
            },
            decisionTrace: [
              {
                decisionPoint: 'CONTROLLER_SWAP',
                trigger: '16 drives exceed 8 ports',
                confidence: 0.95,
                selectedAlternative: { id: 'P40001-B21', selectionRationale: 'Direct 16-port attach' },
                alternativesEvaluated: [{ id: 'P40000-B21', status: 'REJECTED', rejectionReason: 'Needs SAS expander' }]
              }
            ]
          }
        ]
      }
    };

    render(<ResolutionMatrix evalResults={evalWithConditional} selectedChassis="DL380_Gen12_SFF" />);
    expect(screen.getByText('PORTAL_CONDITIONAL')).toBeInTheDocument();
    expect(screen.getByText('P67088-B21')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Details$/i }));
    expect(screen.getByText('P40000-B21')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /1 Decision/i }));
    expect(screen.getByText('CONTROLLER_SWAP')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Export XLSX/i }));
    await waitFor(() => expect(screen.getByText('DL380_Gen12_Rank1.xlsx')).toBeInTheDocument());
    const downloadLink = screen.getByRole('link', { name: /Download/i });
    expect(downloadLink).toHaveAttribute('href', '/artifacts/exports/DL380_Gen12_Rank1.xlsx');
    expect(downloadLink).toHaveAttribute('download');
  });
});
