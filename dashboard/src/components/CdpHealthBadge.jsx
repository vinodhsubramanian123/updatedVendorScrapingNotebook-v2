import React, { useState, useEffect } from 'react';
import { requestJson } from '../services/api.js';
import { Radio, Info, X } from 'lucide-react';

const CDP_STATUS_LABELS = {
  READY: 'CDP Active',
  STANDBY: 'CDP Standby',
  AUTHENTICATING: 'CDP Auth',
  NAVIGATING: 'Portal tab needed',
  DISCONNECTED: 'CDP Offline',
  CHECKING: 'Checking CDP'
};

function resolveBadgeLabel(status) {
  if (status.status === 'READY' && status.vendor) return `${status.vendor} Portal Active`;
  if (status.status === 'NAVIGATING' && status.noOpenTabs) return '0 browser tabs';
  return CDP_STATUS_LABELS[status.status] || 'Status unavailable';
}

function resolveTargetDisplay(status) {
  if (status.url) return status.url;
  if (status.activeTabUrl) return `Non-portal tab: ${status.activeTabUrl}`;
  if (status.noOpenTabs) return '0 browser tabs open (Chrome running in background)';
  return 'No active vendor portal tab';
}

export default function CdpHealthBadge() {
  const [status, setStatus] = useState({ status: 'CHECKING' });
  const [showPopover, setShowPopover] = useState(false);
  const [sessionInfo, setSessionInfo] = useState(null);
  const [loadingObs, setLoadingObs] = useState(false);
  const [launchingPortal, setLaunchingPortal] = useState(false);
  const [launchNotice, setLaunchNotice] = useState('');

  const fetchStatus = async (signal, refresh = false) => {
    try {
      const data = await requestJson(refresh ? '/api/cdp-status?refresh=1' : '/api/cdp-status', { signal });
      if (!signal?.aborted) setStatus(data);
    } catch (e) {
      if (e?.name === 'AbortError' || signal?.aborted) return;
      setStatus({ status: 'UNAVAILABLE', message: e.message });
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchStatus(controller.signal);
    const interval = setInterval(() => fetchStatus(controller.signal), 15000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, []);

  const handleOpenObservability = async () => {
    setShowPopover(true);
    setLoadingObs(true);
    setLaunchNotice('');
    try {
      const res = await fetch('/api/session-observability');
      const data = await res.json();
      setSessionInfo(data);
    } catch (e) { console.warn('Caught suppressed error in CdpHealthBadge.jsx:', e);
setSessionInfo({ error: 'Failed to connect to CDP observability endpoint' });
    }
    setLoadingObs(false);
  };

  const handleOpenPortalWindow = async () => {
    setLaunchingPortal(true);
    setLaunchNotice('Opening portal window...');
    try {
      const data = await requestJson('/api/launch-browser', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ensurePortalTab: true })
      });
      setLaunchNotice(data.message || 'Portal window opened');
      await fetchStatus(undefined, true);
    } catch (e) {
      setLaunchNotice(e.message || 'Failed to open portal window');
    } finally {
      setLaunchingPortal(false);
    }
  };

  return (
    <div className="relative">
      <button
        onClick={handleOpenObservability}
        title={status.message || 'Inspect Chrome DevTools Protocol (CDP) session telemetry'}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          status.status === 'READY'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
            : status.status === 'STANDBY'
            ? 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
            : ['NAVIGATING', 'AUTHENTICATING'].includes(status.status)
            ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
            : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
        }`}
      >
        <Radio className={`w-3 h-3 shrink-0 ${status.status === 'READY' ? 'animate-pulse text-emerald-600' : 'text-slate-500'}`} />
        <span>
          {resolveBadgeLabel(status)}
        </span>
      </button>

      {/* Observability Popover Modal */}
      {showPopover && (
        <div className="absolute right-0 top-10 z-50 w-80 bg-white rounded-xl shadow-2xl border border-slate-200 p-4 transition-all">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Info className="w-4 h-4 text-blue-600" />
              <span>CDP Session Telemetry</span>
            </div>
            <button aria-label="Close" onClick={() => setShowPopover(false)} className="text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>

          {loadingObs ? (
            <div className="space-y-2 py-2">
              <div className="h-4 skeleton w-3/4"></div>
              <div className="h-4 skeleton w-1/2"></div>
            </div>
          ) : sessionInfo ? (
            (() => {
              const obs = sessionInfo.data || sessionInfo;
              const totalSkus = obs.totalSkusInPortfolio || (obs.catalogs ? obs.catalogs.reduce((a, c) => a + (c.skuCount || 0), 0) : 0);
              const catalogCount = obs.catalogs ? obs.catalogs.length : 0;
              const deltasCount = obs.deltas ? obs.deltas.length : (obs.knowledgeSync?.totalLearnedRules || 0);
              
              return (
                <div className="text-xs space-y-2.5 text-slate-600">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">CDP Target URL:</span>
                      {status.vendor && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                          {status.vendor}{status.portalName ? ` · ${status.portalName}` : ''}
                        </span>
                      )}
                    </div>
                    <p className="mono text-[10px] break-all bg-slate-50 p-1.5 rounded border border-slate-100 mt-1">
                      {resolveTargetDisplay(status)}
                    </p>
                  </div>
                  {status.status !== 'READY' && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={handleOpenPortalWindow}
                        disabled={launchingPortal}
                        className="w-full btn-primary justify-center text-[11px] py-1.5"
                      >
                        {launchingPortal ? 'Opening Portal Window...' : 'Open Portal Window'}
                      </button>
                      {launchNotice && <p role="status" className="text-[10px] text-slate-600">{launchNotice}</p>}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                    <div className="bg-slate-50 p-2 rounded">
                      <span className="text-slate-400 block text-[9px] uppercase font-bold">Portfolio Intelligence</span>
                      <span className="font-bold text-slate-800">{totalSkus} SKUs</span>
                    </div>
                    <div className="bg-slate-50 p-2 rounded">
                      <span className="text-slate-400 block text-[9px] uppercase font-bold">Scraped Catalogs</span>
                      <span className="font-bold text-emerald-600">{catalogCount} Catalogs</span>
                    </div>
                    <div className="bg-slate-50 p-2 rounded">
                      <span className="text-slate-400 block text-[9px] uppercase font-bold">Learned Rules (Deltas)</span>
                      <span className="font-bold text-purple-600">{deltasCount} Deltas</span>
                    </div>
                    <div className="bg-slate-50 p-2 rounded">
                      <span className="text-slate-400 block text-[9px] uppercase font-bold">CDP Debugger</span>
                      <span className="font-bold text-blue-600">{status.port ? `Port ${status.port}` : 'Unknown'}</span>
                    </div>
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-2 text-[10px]">
                    <span>Page Ready State:</span>
                    <span className={`font-semibold ${obs.cdp?.ok ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {obs.cdp?.ok ? 'CDP Connected' : 'DOM Ready (No CDP)'}
                    </span>
                  </div>
                </div>
              );
            })()
          ) : (
            <p className="text-xs text-slate-500">No telemetry data available.</p>
          )}
        </div>
      )}
    </div>
  );
}
