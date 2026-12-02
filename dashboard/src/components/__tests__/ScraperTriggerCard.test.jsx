import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ScraperTriggerCard from '../ScraperTriggerCard';

describe('ScraperTriggerCard', () => {
  beforeEach(() => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ status: 'READY', pages: [{ title: 'OCA Configurator' }] })
    });
  });

  it('renders control actions header and mode selectors', async () => {
    render(
      <ScraperTriggerCard
        logStream={[]}
        isTaskRunning={false}
        onTriggerScrape={vi.fn()}
        onTriggerRebuild={vi.fn()}
        onTriggerDownloadPdf={vi.fn()}
        onTriggerSyncKnowledge={vi.fn()}
        onTriggerKillTask={vi.fn()}
        onTriggerNavigate={vi.fn()}
      />
    );
    expect(screen.getByText(/Live CDP Scraper & Pipeline Controls/i)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/Ready on (?:OCA )?Portal Page/i)).toBeInTheDocument());
  });

  it('rechecks the browser after a dashboard error and identifies a connected browser needing OCA', async () => {
    let recovered = false;
    global.fetch = vi.fn(async url => {
      if (url === '/api/history/runs') return { ok: true, json: async () => [] };
      return recovered
        ? { ok: true, json: async () => ({ status: 'NAVIGATING' }) }
        : { ok: false, status: 503, json: async () => ({ error: 'Backend unavailable' }) };
    });
    render(<ScraperTriggerCard targetProduct="DL380_Gen12" logStream={[]} />);
    expect(await screen.findByText(/Dashboard status unavailable: Backend unavailable/)).toBeVisible();
    recovered = true;
    fireEvent.click(screen.getByRole('button', { name: 'Recheck browser' }));
    expect(await screen.findByRole('button', { name: 'Auto-Navigate to OCA' })).toBeVisible();
    expect(global.fetch).toHaveBeenCalledWith('/api/cdp-status?refresh=1', expect.anything());
    expect(screen.queryByText(/CDP Offline/i)).toBeNull();
  });

  it('renders task running indicator when task is active', async () => {
    render(
      <ScraperTriggerCard
        logStream={['[SCRAPE] Starting execution']}
        isTaskRunning={true}
        onTriggerScrape={vi.fn()}
        onTriggerRebuild={vi.fn()}
        onTriggerDownloadPdf={vi.fn()}
        onTriggerSyncKnowledge={vi.fn()}
        onTriggerKillTask={vi.fn()}
        onTriggerNavigate={vi.fn()}
      />
    );
    expect(screen.getByText(/Cancel Task/i)).toBeInTheDocument();
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/history/runs'));
  });

  it('allows selecting storage mode before E2E scrape when CDP is offline and clears stale manifest messages', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ status: 'DISCONNECTED', error: 'Port 9222 closed' })
    });
    const onTriggerScrapeE2E = vi.fn();
    const onTriggerOnboard = vi.fn()
      .mockResolvedValueOnce({ manifest: { productId: 'Alletra_MP_B10000' } })
      .mockResolvedValueOnce(null);

    render(
      <ScraperTriggerCard
        targetProduct="Alletra_MP_B10000"
        logStream={[]}
        isTaskRunning={false}
        onTriggerScrape={vi.fn()}
        onTriggerScrapeE2E={onTriggerScrapeE2E}
        onTriggerOnboard={onTriggerOnboard}
        onTriggerRebuild={vi.fn()}
        onTriggerDownloadPdf={vi.fn()}
        onTriggerSyncKnowledge={vi.fn()}
        onTriggerKillTask={vi.fn()}
        onTriggerNavigate={vi.fn()}
      />
    );

    const storageRadio = await screen.findByRole('radio', { name: 'Storage Wizard' });
    expect(storageRadio).not.toBeDisabled();
    fireEvent.click(storageRadio);
    fireEvent.click(screen.getByRole('button', { name: /1-Click E2E Scrape & Onboard/i }));
    expect(onTriggerScrapeE2E).toHaveBeenCalledWith('storage');

    const onboardBtn = screen.getByRole('button', { name: /Generate \/ Refresh Manifest/i });
    fireEvent.click(onboardBtn);
    expect(await screen.findByRole('status')).toHaveTextContent('Manifest ready: Alletra_MP_B10000');

    fireEvent.click(onboardBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/did not complete/i);
  });

  it('shows Open Portal Window on 0-tab background Chrome and self-initiates E2E scrape from Start Scrape', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'NAVIGATING', noOpenTabs: true, openPageCount: 0, port: 9222 })
    });
    const onTriggerScrapeE2E = vi.fn();
    render(
      <ScraperTriggerCard
        targetProduct="DL380_Gen12"
        logStream={[]}
        isTaskRunning={false}
        onTriggerScrape={vi.fn()}
        onTriggerScrapeE2E={onTriggerScrapeE2E}
        onTriggerNavigate={vi.fn()}
      />
    );
    expect(await screen.findByRole('button', { name: /Open Portal Window/i })).toBeVisible();
    const startBtn = screen.getByRole('button', { name: /Start Scrape/i });
    fireEvent.click(startBtn);
    expect(onTriggerScrapeE2E).toHaveBeenCalledWith('solution');
  });
});
