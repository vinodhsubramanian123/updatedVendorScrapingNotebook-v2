import React from 'react';
import { act, render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import ArtifactInspector from '../ArtifactInspector.jsx';

const sampleCatalog = {
  id: 'DL380_Gen12',
  jsonPath: '/artifacts/ProLiant/Gen12/DL380_Gen12/DL380_Gen12_Catalog.json',
  xlsxPath: '/artifacts/ProLiant/Gen12/DL380_Gen12/DL380_Gen12_Catalog.xlsx',
  pdfPath: null
};

function stubRoutedFetch(routes) {
  const fetchMock = vi.fn(async (url, opts) => {
    const target = String(url);
    if (target.includes('/api/exports')) {
      return { ok: true, json: async () => ({ exports: [] }) };
    }
    return routes(target, opts);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('ArtifactInspector', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shows empty selection prompt when currentCatalog is null', async () => {
    stubRoutedFetch(async () => ({ ok: true, json: async () => ({}) }));
    render(<ArtifactInspector currentCatalog={null} />);
    expect(screen.getByText(/Select a product to inspect artifacts/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Run 7-Check Audit/i })).toBeDisabled();
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
  });

  it('handles 7-check audit loading, success, and failure states', async () => {
    let resolveAudit;
    let callCount = 0;
    stubRoutedFetch((url) => {
      if (url === '/api/audit-catalog') {
        callCount += 1;
        if (callCount === 1) {
          return new Promise(resolve => { resolveAudit = resolve; });
        }
        return Promise.reject(new Error('Audit server offline'));
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    render(<ArtifactInspector currentCatalog={sampleCatalog} />);
    const auditBtn = screen.getByRole('button', { name: /Run 7-Check Audit/i });
    fireEvent.click(auditBtn);
    expect(auditBtn).toBeDisabled();

    resolveAudit({
      ok: true,
      json: async () => ({ passed: true, checks: { schema: { passed: true, detail: 'Valid' } } })
    });
    expect(await screen.findByText('100% AUDIT PASS')).toBeInTheDocument();
    expect(auditBtn).not.toBeDisabled();

    fireEvent.click(auditBtn);
    expect(await screen.findByText('AUDIT ISSUES DETECTED')).toBeInTheDocument();
    expect(screen.getByText(/Audit server offline/i)).toBeInTheDocument();
  });

  it('handles portfolio verification launching, started, and error states', async () => {
    let resolveVerify;
    let callCount = 0;
    stubRoutedFetch((url) => {
      if (url === '/api/verify-all') {
        callCount += 1;
        if (callCount === 1) {
          return new Promise(resolve => { resolveVerify = resolve; });
        }
        return Promise.resolve({ ok: false, json: async () => ({ error: 'Busy runner' }) });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    render(<ArtifactInspector currentCatalog={sampleCatalog} />);
    const verifyBtn = screen.getByRole('button', { name: /Run Portfolio Verification Suite/i });
    fireEvent.click(verifyBtn);
    expect(screen.getByRole('button', { name: /Starting Suite/i })).toBeDisabled();

    resolveVerify({ ok: true });
    expect(await screen.findByText(/Portfolio verification suite launched/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Run Portfolio Verification Suite/i }));
    expect(await screen.findByText(/ERROR: Busy runner/i)).toBeInTheDocument();
  });

  it('opens registry dialog, loads content or fallback error, and dismisses via Escape and backdrop', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let regCalls = 0;
    stubRoutedFetch((url) => {
      if (url === '/artifacts/SCRAPED_CATALOGS.md') {
        regCalls += 1;
        if (regCalls === 1) {
          return Promise.resolve({ ok: true, text: async () => '# Master Catalogs\n- DL380_Gen12' });
        }
        return Promise.reject(new Error('Network down'));
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    render(<ArtifactInspector currentCatalog={sampleCatalog} />);

    fireEvent.click(screen.getByRole('button', { name: /View Master Registry/i }));
    const dialog = await screen.findByRole('dialog', { name: /Master Portfolio Registry/i });
    expect(dialog).toBeInTheDocument();
    expect(await screen.findByText(/# Master Catalogs/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /View Master Registry/i }));
    await screen.findByText(/Could not load SCRAPED_CATALOGS.md/i);
    const backdrop = screen.getByRole('dialog').parentElement;
    fireEvent.click(backdrop);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    warnSpy.mockRestore();
  });

  it('navigates artifact previews, error fallback, Pipeline Ops tab, and PDF download', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onNavigateTab = vi.fn();
    const onTriggerDownloadPdf = vi.fn();
    stubRoutedFetch((url) => {
      if (url === sampleCatalog.jsonPath) {
        return Promise.resolve({ ok: true, text: async () => '{"items":[]}' });
      }
      if (url.endsWith('_Catalog_SKUs.tsv')) {
        return Promise.resolve({ ok: false, status: 404, text: async () => 'Not Found' });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    render(
      <ArtifactInspector
        currentCatalog={sampleCatalog}
        onNavigateTab={onNavigateTab}
        onTriggerDownloadPdf={onTriggerDownloadPdf}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /View JSON/i }));
    expect(await screen.findByText('{"items":[]}')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));
    expect(screen.queryByText('{"items":[]}')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /View SKUs TSV/i }));
    expect(await screen.findByText(/Error loading artifact content/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Download PDF/i }));
    expect(onTriggerDownloadPdf).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Pipeline Ops/i }));
    expect(onNavigateTab).toHaveBeenCalledWith('pipeline');
    warnSpy.mockRestore();
  });

  it('ignores late artifact and registry responses after switching previews or closing', async () => {
    const pending = new Map();
    stubRoutedFetch(url => new Promise(resolve => pending.set(url, resolve)));
    render(<ArtifactInspector currentCatalog={sampleCatalog} />);

    fireEvent.click(screen.getByRole('button', { name: /View JSON/i }));
    fireEvent.click(screen.getByRole('button', { name: /View SKUs TSV/i }));
    const tsvPath = [...pending.keys()].find(url => url.endsWith('_Catalog_SKUs.tsv'));
    await act(() => pending.get(tsvPath)({ ok: true, text: async () => 'Latest TSV content' }));
    await act(() => pending.get(sampleCatalog.jsonPath)({ ok: true, text: async () => 'Stale JSON content' }));
    expect(screen.getByText('Latest TSV content')).toBeInTheDocument();
    expect(screen.queryByText('Stale JSON content')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /View JSON/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));
    await act(() => pending.get(sampleCatalog.jsonPath)({ ok: true, text: async () => 'Closed JSON content' }));
    expect(screen.queryByText('Closed JSON content')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /View Master Registry/i }));
    fireEvent.keyDown(window, { key: 'Escape' });
    await act(() => pending.get('/artifacts/SCRAPED_CATALOGS.md')({ ok: true, text: async () => 'Closed registry content' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ignores an audit response after the selected catalog changes', async () => {
    let resolveAudit;
    stubRoutedFetch(() => new Promise(resolve => { resolveAudit = resolve; }));
    const { rerender } = render(<ArtifactInspector currentCatalog={sampleCatalog} />);
    fireEvent.click(screen.getByRole('button', { name: /Run 7-Check Audit/i }));

    rerender(<ArtifactInspector currentCatalog={{ ...sampleCatalog, xlsxPath: '/artifacts/other.xlsx' }} />);
    expect(screen.getByRole('button', { name: /Run 7-Check Audit/i })).not.toBeDisabled();
    await act(() => resolveAudit({ ok: true, json: async () => ({ passed: true }) }));
    expect(screen.queryByText('100% AUDIT PASS')).not.toBeInTheDocument();
  });
});
