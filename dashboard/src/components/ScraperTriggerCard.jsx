import { requestJson } from '../services/api.js';
import Tooltip from './Tooltip';
import React, { useState, useEffect } from 'react';
import TaskStatusBadge from './TaskStatusBadge';
import { Play, RefreshCw, Terminal, Download, Server, Sparkles, Loader, Square, ShieldAlert, CheckCircle, Navigation, KeyRound, X } from 'lucide-react';
import VendorScraperProgress from './VendorScraperProgress';
import ScrapingHistorySection from './ScrapingHistorySection';

function getCdpBannerMessage(cdpState) {
  if (cdpState.status === 'READY') {
    const portalLabel = cdpState.portalName || 'Portal Page';
    return `Ready on ${(cdpState.title || portalLabel).substring(0, 40)}...`;
  }
  if (cdpState.status === 'AUTHENTICATING') return `Waiting for ${cdpState.vendor || 'Vendor'} Partner Login...`;
  if (cdpState.status === 'NAVIGATING') {
    if (cdpState.noOpenTabs) return 'Chrome CDP is running in background with 0 open tabs — click Open Portal Window or Start Scrape.';
    return cdpState.activeTabUrl
      ? `Active tab (${cdpState.activeTabUrl.slice(0, 48)}) is not a vendor configurator — click Start Scrape or Auto-Navigate.`
      : 'Navigate to a vendor configurator page, or click Start Scrape to auto-open.';
  }
  if (cdpState.status === 'DISCONNECTED') return `Chrome CDP disconnected on port ${cdpState.port || 9222}.`;
  if (cdpState.status === 'UNAVAILABLE') return `Dashboard status unavailable: ${cdpState.message}`;
  if (cdpState.status === 'STANDBY') return cdpState.warning || cdpState.message || 'Offline catalog mode';
  return 'Probing...';
}

function CdpHandshakeBanner({ cdpState, onRecheck }) {
  const containerClass = cdpState.status === 'READY'
    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
    : cdpState.status === 'AUTHENTICATING'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-slate-50 text-slate-700 border-slate-200';

  return (
    <div className={`p-3 rounded-lg border mb-5 flex items-center justify-between text-xs font-medium ${containerClass}`}>
      <div className="flex items-center gap-2">
        {cdpState.status === 'READY' ? <CheckCircle className="w-4 h-4 text-emerald-600" />
         : cdpState.status === 'AUTHENTICATING' ? <KeyRound className="w-4 h-4 text-amber-600" />
         : cdpState.status === 'DISCONNECTED' ? <ShieldAlert className="w-4 h-4 text-rose-500" />
         : <Navigation className="w-4 h-4 text-slate-500 animate-pulse" />}
        <span>
          <strong>Browser State:</strong> {getCdpBannerMessage(cdpState)}
        </span>
      </div>
      <button type="button" className="btn-secondary text-xs" onClick={onRecheck}>Recheck browser</button>
      {cdpState.status === 'READY' && !cdpState.isSolutionRoot && (
        <span className="text-[10px] bg-emerald-100 px-2 py-0.5 rounded text-emerald-700">Sub-Menu Detected</span>
      )}
      {cdpState.status === 'READY' && cdpState.isSolutionRoot && (
        <span className="text-[10px] bg-emerald-100 px-2 py-0.5 rounded text-emerald-700 font-bold">Solution Root Detected</span>
      )}
    </div>
  );
}

function LiveScrapeActionButtons({ targetRequired, targetProduct, canScrape, cdpStatus, isTaskRunning, scrapeMode, onStartScrape, onTriggerScrapeE2E, onTriggerNavigate }) {
  return (
    <div className="space-y-1.5">
      <button
        onClick={onStartScrape}
        disabled={isTaskRunning || targetRequired}
        className={`w-full inline-flex items-center justify-center gap-2 text-xs ${canScrape ? 'btn-primary' : 'bg-slate-200 text-slate-600 hover:bg-slate-300 font-semibold py-2 px-4 rounded-lg cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed'}`}
        title={canScrape ? `Start Scraping ${targetProduct || ''}` : 'Click for connection instructions'}
      >
        {isTaskRunning ? <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" /> : <Play className="w-3.5 h-3.5 shrink-0" />}
        <span>{targetRequired ? 'Choose or enter a product' : canScrape ? 'Start Scrape' : (onTriggerScrapeE2E ? 'Start Scrape (Auto-Launch & Navigate)' : 'Waiting for OCA readiness')}</span>
      </button>

      {onTriggerScrapeE2E && (
        <button
          type="button"
          onClick={() => onTriggerScrapeE2E(scrapeMode)}
          disabled={isTaskRunning || targetRequired}
          className="w-full justify-center text-xs btn-secondary disabled:opacity-50"
          title="Navigate OCA -> Scrape -> 7-Check Staging Audit -> Onboard Manifest"
        >
          <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
          <span>1-Click E2E Scrape &amp; Onboard</span>
        </button>
      )}

      {['NAVIGATING', 'AUTHENTICATING'].includes(cdpStatus) && (
        <button onClick={onTriggerNavigate} disabled={isTaskRunning || targetRequired} className="w-full justify-center text-xs btn-secondary">
          <Navigation className="w-3.5 h-3.5 text-blue-600" /> Auto-Navigate to OCA
        </button>
      )}
    </div>
  );
}

function LiveScrapeControlCard({ targetRequired, targetProduct, canScrape, cdpState, scrapeMode, setScrapeMode, isTaskRunning, onTriggerScrape, onTriggerScrapeE2E, onTriggerNavigate, onRecheck }) {
  const [launchFeedback, setLaunchFeedback] = useState('');
  const handleLaunchBrowser = async () => {
    setLaunchFeedback('Opening vendor portal browser window...');
    try {
      const res = await fetch('/api/launch-browser', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: targetProduct || undefined, ensurePortalTab: true })
      });
      const data = await res.json();
      setLaunchFeedback(res.ok ? (data.message || 'Browser portal window ready') : (data.error || 'Launch failed'));
      if (res.ok) onRecheck?.();
    } catch (e) {
      setLaunchFeedback(`Failed to launch browser: ${e.message}`);
    }
  };

  const handleStartScrapeClick = () => {
    if (!canScrape) {
      if (onTriggerScrapeE2E && !targetRequired) {
        setLaunchFeedback('No active portal tab detected — starting autonomous launch, navigation & scrape...');
        onTriggerScrapeE2E(scrapeMode);
        return;
      }
      setLaunchFeedback(getCdpBannerMessage(cdpState));
      return;
    }
    onTriggerScrape(scrapeMode);
  };

  const needsWindowLaunch = cdpState.status === 'DISCONNECTED' || cdpState.noOpenTabs === true || (cdpState.status === 'STANDBY' && cdpState.error);

  return (
    <div className={`rounded-xl p-4 border transition-all ${canScrape ? 'bg-blue-50/50 border-blue-200/80 shadow-sm ring-1 ring-blue-50' : 'bg-slate-50/80 border-slate-200/80'}`}>
      <h4 className="font-bold text-slate-800 text-xs mb-1 flex items-center gap-1.5">
        <Server className={`w-4 h-4 ${canScrape ? 'text-blue-600' : 'text-slate-400'}`} /> Live Scrape Portal
      </h4>
      <p className="text-[11px] text-slate-500 mb-3">Target active vendor configurator session or auto-launch end-to-end.</p>

      <div className="flex items-center gap-2 mb-3">
        {['solution', 'storage'].map((modeVal) => (
          <label key={modeVal} className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 cursor-pointer">
            <input type="radio" name="scrapeMode" value={modeVal} checked={scrapeMode === modeVal} onChange={() => setScrapeMode(modeVal)} disabled={isTaskRunning} />
            {modeVal === 'solution' ? 'Server E2E' : 'Storage Wizard'}
          </label>
        ))}
      </div>

      {needsWindowLaunch && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg mb-2">
          <strong className="block text-rose-900 text-[11px] font-bold mb-1.5">
            {cdpState.noOpenTabs ? `Background Chrome alive on port ${cdpState.port || 9222} (0 tabs open)` : `Chrome CDP unavailable on port ${cdpState.port || 9222}`}
          </strong>
          <button type="button" onClick={handleLaunchBrowser} className="w-full justify-center text-xs btn-primary bg-rose-600 hover:bg-rose-500 py-1.5 mb-1.5">
            <Server className="w-3.5 h-3.5 inline mr-1" /> {cdpState.noOpenTabs ? 'Open Portal Window' : 'Launch Scraper Browser'}
          </button>
          <div className="text-[10px] text-rose-700 leading-tight">Opens the vendor portal window using your persistent SSO profile.</div>
        </div>
      )}

      {['NAVIGATING', 'AUTHENTICATING'].includes(cdpState.status) && !cdpState.noOpenTabs && (
        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-800 mb-2 leading-relaxed">
          <strong className="block text-amber-900 font-bold mb-0.5">Browser is not on an active configurator tab.</strong>
          Complete SSO login or click Start Scrape / Auto-Navigate below to proceed autonomously.
        </div>
      )}

      {launchFeedback && <p role="status" className="text-[11px] text-slate-700 bg-slate-100 rounded-lg px-2 py-1 mb-2">{launchFeedback}</p>}

      <LiveScrapeActionButtons
        targetRequired={targetRequired} targetProduct={targetProduct} canScrape={canScrape} cdpStatus={cdpState.status}
        isTaskRunning={isTaskRunning} scrapeMode={scrapeMode} onStartScrape={handleStartScrapeClick}
        onTriggerScrapeE2E={onTriggerScrapeE2E} onTriggerNavigate={onTriggerNavigate}
      />
    </div>
  );
}

function classifyScraperLogLine(log) {
  const text = log.text || '';
  const isPass = log.level === 'pass' || log.level === 'success' || /\b(PASS|SUCCESS)\b/.test(text) || text.includes('✅');
  const isErr = log.level === 'error' || log.stream === 'stderr' || /\b(FAIL|ERROR|FAILED)\b/.test(text) || text.includes('❌');
  const isInfo = log.level === 'info' || /\b(NAV|STEP|BUILD|AUDIT)\b/.test(text) || text.includes('⚡') || text.includes('⏳');
  const className = isPass ? 'pass' : isErr ? 'error' : isInfo ? 'info' : '';
  return { text, isPass, isErr, isInfo, className };
}

function filterScraperLogs(logStream, searchQuery, logFilter) {
  const queryLower = searchQuery ? searchQuery.toLowerCase() : '';
  return logStream
    .map(classifyScraperLogLine)
    .filter(item => {
      if (queryLower && !item.text.toLowerCase().includes(queryLower)) return false;
      if (logFilter === 'ERROR') return item.isErr;
      if (logFilter === 'PASS') return item.isPass;
      if (logFilter === 'INFO') return item.isInfo;
      return true;
    });
}

function ScraperSseTerminalCard({ logStream, searchQuery, setSearchQuery, logFilter, setLogFilter }) {
  const filteredLines = filterScraperLogs(logStream, searchQuery, logFilter);

  const handleExportLogs = () => {
    const blob = new Blob([logStream.map(l => `[${l.timestamp}] ${l.text}`).join('\n')], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pipeline_logs_${Date.now()}.txt`;
    a.click();
  };

  return (
    <div className="glass-card p-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-slate-100 pb-3 mb-3 gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Terminal className="w-4 h-4 text-slate-600" /> Real-Time Terminal Output Stream (SSE)
          </h3>
          <span className="mono text-[11px] text-slate-400">Streamed via /api/stream-logs</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <input
              type="text"
              placeholder="Search logs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="px-2 pr-6 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 w-32"
            />
            {searchQuery && (
              <button
                aria-label="Close"
                onClick={() => setSearchQuery('')}
                className="absolute right-1.5 top-1.5 text-slate-400 hover:text-slate-600 p-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <select
            value={logFilter}
            onChange={(e) => setLogFilter(e.target.value)}
            className="px-2 py-1 border border-slate-200 rounded text-xs bg-white text-slate-700 focus:outline-none"
          >
            <option value="ALL">All Logs</option>
            <option value="ERROR">Errors/Fails</option>
            <option value="INFO">Info</option>
            <option value="PASS">Pass/Success</option>
          </select>
          <button
            onClick={handleExportLogs}
            className="btn-secondary text-[10px] px-2 py-1 h-auto min-h-0"
          >
            <Download className="w-3 h-3" /> Export
          </button>
        </div>
      </div>

      <div className="terminal-view">
        {logStream.length === 0 ? (
          <p className="text-slate-500 italic">Terminal ready. Trigger an action above to view live logs...</p>
        ) : (
          filteredLines.map((item, i) => (
            <div key={i} className={`terminal-line ${item.className}`}>
              {item.text}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function RebuildManifestCard({ isTaskRunning, targetRequired, onTriggerRebuild, onTriggerOnboard, manifestMsg, onManifestClick }) {
  return (
    <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-200/80 space-y-2">
      <div>
        <h4 className="font-bold text-slate-800 text-xs mb-1 flex items-center gap-1.5">
          <RefreshCw className="w-4 h-4 text-blue-600" /> Rebuild &amp; Manifests
        </h4>
        <p className="text-[11px] text-slate-500 mb-3">Re-parse raw JSON catalogs or generate/refresh capability manifest JSON.</p>
      </div>

      <button
        onClick={onTriggerRebuild}
        disabled={isTaskRunning}
        className="w-full btn-secondary justify-center text-xs disabled:opacity-50"
      >
        {isTaskRunning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-blue-600" />}
        Rebuild All
      </button>

      {onTriggerOnboard && (
        <button
          type="button"
          disabled={isTaskRunning || targetRequired}
          onClick={onManifestClick}
          className="w-full btn-secondary justify-center text-xs disabled:opacity-50"
        >
          <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
          Generate / Refresh Manifest
        </button>
      )}
      {manifestMsg && (
        <p role={manifestMsg.type === 'error' ? 'alert' : 'status'} className={`text-[10px] font-medium ${manifestMsg.type === 'error' ? 'text-rose-700' : 'text-emerald-700'}`}>
          {manifestMsg.text}
        </p>
      )}
    </div>
  );
}

export default function ScraperTriggerCard({
  targetRequired = false,
  targetProduct = '',
  recoverSession: _recoverSession = false,
  logStream,
  isTaskRunning,
  runActivity,
  onTriggerScrape,
  onTriggerScrapeE2E,
  onTriggerOnboard,
  onTriggerRebuild,
  onTriggerDownloadPdf,
  onTriggerSyncKnowledge,
  onTriggerKillTask,
  onTriggerNavigate,
  onReopenRun
}) {
  const [scrapeMode, setScrapeMode] = useState('solution');
  const [cdpState, setCdpState] = useState({ status: 'CHECKING', message: 'Probing browser...' });
  const [probeAttempt, setProbeAttempt] = useState(0);
  const [logFilter, setLogFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [manifestMsg, setManifestMsg] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    const checkCDP = async (refresh) => {
      try {
        const data = await requestJson(refresh ? '/api/cdp-status?refresh=1' : '/api/cdp-status', { signal: controller.signal });
        if (!controller.signal.aborted) setCdpState(data);
      } catch (err) {
        if (!controller.signal.aborted) setCdpState({ status: 'UNAVAILABLE', message: err.message });
      }
      if (!controller.signal.aborted && !isTaskRunning) timer = setTimeout(() => checkCDP(false), 3000);
    };
    checkCDP(probeAttempt > 0);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [isTaskRunning, probeAttempt]);

  const canScrape = cdpState.status === 'READY';
  const handleManifestClick = async () => {
    setManifestMsg(null);
    const res = await onTriggerOnboard();
    if (res?.manifest?.productId) {
      setManifestMsg({ type: 'success', text: `Manifest ready: ${res.manifest.productId}` });
    } else {
      setManifestMsg({ type: 'error', text: 'Manifest generation did not complete. Check scraped catalog or error banner.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-card p-6">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-100 pb-4 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Terminal className="w-5 h-5 text-blue-600 stroke-[2.25px]" />
              Live CDP Scraper & Pipeline Controls
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Execute live browser scrapes, rebuild catalogs offline, or fetch QuickSpecs PDFs over port 9222.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isTaskRunning && (
              <Tooltip content="Cancel running task">
                <button
                  onClick={() => onTriggerKillTask?.(runActivity?.runId)}
                  className="flex items-center gap-1 text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-lg hover:bg-rose-100 transition-all"
                >
                  <Square className="w-3 h-3 text-rose-600 fill-rose-600" /> Cancel Task
                </button>
              </Tooltip>
            )}
            <TaskStatusBadge
              status={isTaskRunning ? 'Running' : 'Pending'}
              size="md"
            />
          </div>
        </div>

        {!isTaskRunning && <CdpHandshakeBanner cdpState={cdpState} onRecheck={() => { setCdpState({ status: 'CHECKING' }); setProbeAttempt(n => n + 1); }} />}

        {(!runActivity || runActivity.task?.startsWith('SCRAPE')) && (
          <VendorScraperProgress
            logStream={runActivity ? logStream : []}
            isTaskRunning={runActivity?.status === 'RUNNING'}
            runStatus={runActivity?.status}
            className="mb-6"
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <LiveScrapeControlCard
            targetRequired={targetRequired}
            targetProduct={targetProduct}
            canScrape={canScrape && !targetRequired}
            cdpState={cdpState}
            scrapeMode={scrapeMode}
            setScrapeMode={setScrapeMode}
            isTaskRunning={isTaskRunning}
            onTriggerScrape={onTriggerScrape}
            onTriggerScrapeE2E={onTriggerScrapeE2E}
            onTriggerNavigate={onTriggerNavigate}
            onRecheck={() => setProbeAttempt(n => n + 1)}
          />

          <RebuildManifestCard
            isTaskRunning={isTaskRunning}
            targetRequired={targetRequired}
            onTriggerRebuild={onTriggerRebuild}
            onTriggerOnboard={onTriggerOnboard}
            manifestMsg={manifestMsg}
            onManifestClick={handleManifestClick}
          />

          <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-200/80">
            <h4 className="font-bold text-slate-800 text-xs mb-1 flex items-center gap-1.5">
              <Download className="w-4 h-4 text-amber-600" /> Download QuickSpecs PDF
            </h4>
            <p className="text-[11px] text-slate-500 mb-4">Fetch official QuickSpecs PDF documentation for active chassis.</p>

            <button
              onClick={onTriggerDownloadPdf}
              disabled={isTaskRunning || targetRequired}
              className="w-full btn-secondary justify-center text-xs disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-amber-600" />
              Fetch PDF
            </button>
          </div>

          <div className="bg-slate-50/80 rounded-xl p-4 border border-blue-200/80 col-span-full md:col-span-1">
            <h4 className="font-bold text-slate-800 text-xs mb-1 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-blue-600" /> Sync Knowledge to NotebookLM
            </h4>
            <p className="text-[11px] text-slate-500 mb-4">Push certified catalog updates and promoted, evidence-backed KnowledgeDeltas to Gemini Notebooks. Quarantined observations are excluded.</p>

            <button
              onClick={onTriggerSyncKnowledge}
              disabled={isTaskRunning}
              className="w-full btn-primary justify-center text-xs disabled:opacity-50"
            >
              {isTaskRunning
                ? <><Loader className="w-3.5 h-3.5 animate-spin" /> Running...</>
                : <><Sparkles className="w-3.5 h-3.5" /> Sync Knowledge</>
              }
            </button>
          </div>
        </div>
      </div>

      <ScraperSseTerminalCard
        logStream={logStream}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        logFilter={logFilter}
        setLogFilter={setLogFilter}
      />

      <ScrapingHistorySection
        onTriggerScrape={onTriggerScrape}
        onTriggerRebuild={onTriggerRebuild}
        onReopenRun={onReopenRun}
        isTaskRunning={isTaskRunning}
      />
    </div>
  );
}
