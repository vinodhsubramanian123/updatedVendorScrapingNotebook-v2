import React from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import CommandOmnibox from '../CommandOmnibox.jsx';
import ErrorBoundary from '../ErrorBoundary.jsx';
import { useRagPoller } from '../../hooks/useRagPoller.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('resets ErrorBoundary automatically when resetKey changes on tab switch', () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  function CrashOnce({ crash }) {
    if (crash) throw new Error('Simulated tab crash');
    return <div>Healthy Catalog Tab</div>;
  }
  const { rerender } = render(
    <ErrorBoundary fallbackTitle="View Rendering Error" resetKey="telemetry">
      <CrashOnce crash={true} />
    </ErrorBoundary>
  );
  expect(screen.getByText('View Rendering Error')).toBeVisible();
  expect(screen.getByText('Simulated tab crash')).toBeVisible();

  rerender(
    <ErrorBoundary fallbackTitle="View Rendering Error" resetKey="catalog">
      <CrashOnce crash={false} />
    </ErrorBoundary>
  );
  expect(screen.queryByText('View Rendering Error')).toBeNull();
  expect(screen.getByText('Healthy Catalog Tab')).toBeVisible();
  errSpy.mockRestore();
});

it('recovers when a NotebookLM status request times out', async () => {
  vi.useFakeTimers();
  const fetchStatus = vi.fn()
    .mockImplementationOnce((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
    }))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'COMPLETED', answer: 'Recovered' }) });
  vi.stubGlobal('fetch', fetchStatus);
  const onResult = vi.fn();
  const { result } = renderHook(() => useRagPoller({ onResult }));
  result.current.startPoll('job', 'search');
  await act(() => vi.advanceTimersByTimeAsync(34000));
  expect(fetchStatus).toHaveBeenCalledTimes(2);
  expect(onResult).toHaveBeenCalledWith('Recovered', expect.any(Object), 'search');
});

it('reports a failed global search and clears the error on the next lookup', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('Disconnected'))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ results: { actions: [{ id: 'catalog', tab: 'catalog', label: 'Catalog Explorer' }] } }) }));
  render(<CommandOmnibox />);
  const input = screen.getByRole('searchbox');
  fireEvent.change(input, { target: { value: 'SKU' } });
  expect(await screen.findByRole('alert')).toHaveTextContent('Disconnected');
  fireEvent.change(input, { target: { value: 'catalog' } });
  expect(await screen.findByRole('button', { name: 'Catalog Explorer' })).toBeVisible();
  expect(screen.queryByRole('alert')).toBeNull();
});
