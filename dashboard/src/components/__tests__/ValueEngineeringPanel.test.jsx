import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import ValueEngineeringPanel from '../matrix/ValueEngineeringPanel.jsx';

describe('ValueEngineeringPanel', () => {
  afterEach(() => {
    cleanup();
  });

  it('returns null for missing or empty opportunities', () => {
    const { container: c1 } = render(<ValueEngineeringPanel valueEngineering={null} />);
    expect(c1.firstChild).toBeNull();

    const { container: c2 } = render(<ValueEngineeringPanel valueEngineering={{ opportunities: [] }} />);
    expect(c2.firstChild).toBeNull();
  });

  it('renders savings from both supported field formats and supports expand/collapse', () => {
    const data = {
      totalEstimatedSavingsUsd: 4250,
      workloadProfile: 'AI_INFERENCE_CLUSTER',
      workloadTraits: ['High memory density', 'Dual-PSU redundancy'],
      opportunities: [
        {
          id: 'CPU_RIGHT_SIZE',
          component: 'Processor',
          estimatedSavingsUsd: 2500,
          title: 'Right-size Xeon Gold',
          rationale: 'Matches requested core envelope',
          presalesPitch: 'Preserve throughput at lower TDP'
        },
        {
          type: 'PSU_OPTIMIZATION',
          potentialSavingsUsd: 1750,
          headline: 'Optimize PSU Wattage',
          technicalReasoning: '1000W Titanium suffices under peak load',
          presalesPitch: 'Lower power cap allocation'
        }
      ]
    };

    render(<ValueEngineeringPanel valueEngineering={data} />);

    expect(screen.getByText('$4,250 Potential Savings')).toBeInTheDocument();
    expect(screen.getByText('Ai Inference Cluster')).toBeInTheDocument();
    expect(screen.getByText('-$2,500')).toBeInTheDocument();
    expect(screen.getByText('-$1,750')).toBeInTheDocument();
    expect(screen.getByText('Right-size Xeon Gold')).toBeInTheDocument();
    expect(screen.getByText('Optimize PSU Wattage')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Hide Details/i }));
    expect(screen.queryByText('Right-size Xeon Gold')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Show 2 Opportunities/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Show 2 Opportunities/i }));
    expect(screen.getByText('Right-size Xeon Gold')).toBeInTheDocument();
  });

  it('renders duplicate opportunity IDs without key collisions and updates cleanly across rerenders', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const first = {
      potentialSavingsUsd: 600,
      opportunities: [
        { id: 'VE-OPT-LEADTIME-P40508-B21', component: 'Storage', estimatedSavingsUsd: 300, title: 'Node 1 Drive', presalesPitch: 'Swap 1' },
        { id: 'VE-OPT-LEADTIME-P40508-B21', component: 'Storage', estimatedSavingsUsd: 300, title: 'Node 2 Drive', presalesPitch: 'Swap 2' }
      ]
    };
    const next = {
      potentialSavingsUsd: 400,
      opportunities: [
        { id: 'VE-OPT-PSU-RIGHT-SIZING', component: 'Power', estimatedSavingsUsd: 400, title: 'Right-size PSU', presalesPitch: 'Swap PSU' }
      ]
    };

    const { rerender } = render(<ValueEngineeringPanel valueEngineering={first} />);
    expect(screen.getByText('Node 1 Drive')).toBeInTheDocument();
    expect(screen.getByText('Node 2 Drive')).toBeInTheDocument();

    rerender(<ValueEngineeringPanel valueEngineering={next} />);
    expect(screen.queryByText('Node 1 Drive')).not.toBeInTheDocument();
    expect(screen.getByText('Right-size PSU')).toBeInTheDocument();
    expect(errSpy).not.toHaveBeenCalled();
    errSpy.mockRestore();
  });
});
