import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileCode, ShieldCheck, RefreshCw, FileText, CheckCircle2, AlertCircle, Eye, X, BookOpen, AlertTriangle, Download } from 'lucide-react';
import ExportHistoryCard from './ExportHistoryCard';

function AuditCertificateResultCard({ auditResult }) {
  if (!auditResult) return null;
  const isPassed = Boolean(auditResult.passed);

  return (
    <div className={`glass-card p-6 border-l-4 ${isPassed ? 'border-l-emerald-500' : 'border-l-rose-500'}`}>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
          {isPassed ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-rose-600" />}
          Data Quality Audit Certificate Result
        </h3>
        <span className={`badge ${isPassed ? 'badge-emerald' : 'badge-amber'}`}>
          {isPassed ? '100% AUDIT PASS' : 'AUDIT ISSUES DETECTED'}
        </span>
      </div>

      {auditResult.checks ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          {Object.entries(auditResult.checks).map(([checkName, checkVal]) => (
            <div key={checkName} className="p-2.5 bg-slate-50 rounded-lg border border-slate-100">
              <span className="text-slate-400 font-semibold block text-[10px] uppercase truncate">{checkName}</span>
              <span className={`font-bold ${checkVal?.passed ? 'text-emerald-600' : 'text-rose-600'}`}>
                {checkVal?.passed ? 'PASS' : 'FAIL'}
              </span>
              {checkVal?.detail && <p className="text-[10px] text-slate-500 mt-0.5 truncate">{checkVal.detail}</p>}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-slate-600">
          {auditResult.error || JSON.stringify(auditResult)}
        </p>
      )}
    </div>
  );
}

function ArtifactFilesGrid({ currentCatalog, onViewArtifact, onTriggerDownloadPdf, onNavigateTab, isTaskRunning }) {
  if (!currentCatalog) {
    return (
      <div className="glass-card p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4 border-dashed border-slate-300/90 bg-slate-50/70">
        <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600 border border-purple-100 shrink-0">
          <FileCode className="w-5 h-5" />
        </div>
        <div>
          <h4 className="font-semibold text-sm text-slate-900">Select a product to inspect artifacts</h4>
          <p className="text-xs text-slate-600 mt-0.5">
            Choose a catalog above to inspect its Master Catalog JSON, multi-sheet Excel workbook, official QuickSpecs PDF, intermediate TSVs, and 7-check audit certificate.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {currentCatalog?.jsonPath && (
        <div className="glass-card p-4 space-y-2">
          <h4 className="font-semibold text-xs text-slate-900 flex items-center gap-1.5">
            <FileCode className="w-4 h-4 text-blue-600" /> Master Catalog JSON
          </h4>
          <p className="text-[11px] text-slate-500">Structured companion JSON schema</p>
          <button
            onClick={() => onViewArtifact(currentCatalog.jsonPath)}
            className="w-full btn-secondary justify-center text-xs"
          >
            <Eye className="w-3.5 h-3.5 text-blue-600" /> View JSON
          </button>
        </div>
      )}

      {currentCatalog?.xlsxPath && (
        <div className="glass-card p-4 space-y-2">
          <h4 className="font-semibold text-xs text-slate-900 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-emerald-600" /> Multi-Sheet Excel Workbook
          </h4>
          <p className="text-[11px] text-slate-500">Classified Excel workbook artifact</p>
          <a
            href={currentCatalog.xlsxPath}
            download
            className="w-full btn-secondary justify-center text-xs"
          >
            Download .xlsx
          </a>
        </div>
      )}

      {currentCatalog?.pdfPath ? (
        <div className="glass-card p-4 space-y-2">
          <h4 className="font-semibold text-xs text-slate-900 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-amber-600" /> Technical QuickSpecs / Datasheet PDF
          </h4>
          <p className="text-[11px] text-slate-500">Official technical QuickSpecs document</p>
          <a
            href={currentCatalog.pdfPath}
            target="_blank"
            rel="noreferrer"
            className="w-full btn-secondary justify-center text-xs"
          >
            Open PDF
          </a>
        </div>
      ) : (
        <div className="glass-card p-4 space-y-2">
          <h4 className="font-semibold text-xs text-slate-700 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-500" /> QuickSpecs PDF
          </h4>
          <p className="text-[11px] text-slate-500">PDF not cached locally in outputs yet</p>
          <div className="flex items-center gap-2 pt-1">
            {onTriggerDownloadPdf && (
              <button
                type="button"
                disabled={isTaskRunning}
                onClick={onTriggerDownloadPdf}
                className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5"
                title="Download official QuickSpecs PDF for this product via downloader"
              >
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
            )}
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('pipeline')}
                className="btn-secondary text-xs py-1.5 px-2.5"
                title="View download progress and logs in Pipeline Ops"
              >
                Pipeline Ops
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function RegistryDialog({ isOpen, content, onClose }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modal = (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Master Portfolio Registry"
        className="bg-white rounded-2xl p-6 max-w-3xl w-full max-h-[80vh] flex flex-col shadow-2xl border border-slate-200"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-600" /> Master Portfolio Registry (SCRAPED_CATALOGS.md)
          </h3>
          <button aria-label="Close" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <pre className="terminal-view text-[11px] flex-1 overflow-y-auto p-4">
          {content}
        </pre>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}

function ArtifactPreviewCard({ filePath, content, onClose }) {
  if (!filePath) return null;
  return (
    <div className="glass-card p-4 space-y-2">
      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
        <span className="mono text-xs font-semibold text-slate-800">{filePath}</span>
        <button onClick={onClose} className="text-xs text-slate-400 hover:text-slate-600">Close</button>
      </div>
      <pre className="terminal-view text-[11px] max-h-80 overflow-y-auto">
        {content}
      </pre>
    </div>
  );
}

function IntermediateTsvCard({ folderPath, tsvSkusPath, tsvRulesPath, onViewArtifact }) {
  if (!folderPath) return null;
  return (
    <div className="glass-card p-4 space-y-3">
      <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">Intermediate Scraping TSV Files:</h4>
      <div className="flex gap-3">
        {tsvSkusPath && (
          <button onClick={() => onViewArtifact(tsvSkusPath)} className="btn-secondary text-xs">
            <Eye className="w-3.5 h-3.5 text-purple-600" /> View SKUs TSV
          </button>
        )}
        {tsvRulesPath && (
          <button onClick={() => onViewArtifact(tsvRulesPath)} className="btn-secondary text-xs">
            <Eye className="w-3.5 h-3.5 text-purple-600" /> View Rules TSV
          </button>
        )}
      </div>
    </div>
  );
}

function InspectorHeaderCard({ verifyAllStatus, isAuditing, hasXlsxPath, onViewRegistry, onVerifyAll, onRunAudit }) {
  return (
    <div className="glass-card p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <FileCode className="w-5 h-5 text-purple-600" />
          Pipeline Artifact & Data Quality Inspector
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Full transparency into raw JSON extractions, TSVs, catalog diffs, and 7-check audit certificates.
        </p>
        {verifyAllStatus && (
          <p className={`text-xs font-semibold mt-1 flex items-center gap-1.5 ${verifyAllStatus.startsWith('ERROR') ? 'text-rose-600' : 'text-purple-600'}`}>
            <ShieldCheck className="w-3.5 h-3.5" />
            {verifyAllStatus === 'STARTED' ? 'Portfolio verification suite launched! Watch the Pipeline Ops SSE Terminal for live logs.' : verifyAllStatus}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={onViewRegistry} className="btn-secondary text-xs">
          <BookOpen className="w-3.5 h-3.5 text-blue-600" />
          View Master Registry
        </button>
        <button
          onClick={onVerifyAll}
          disabled={verifyAllStatus === 'LAUNCHING'}
          className="btn-secondary text-xs"
          title="Run 81-Assertion Verification Suite across all product lines"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
          {verifyAllStatus === 'LAUNCHING' ? 'Starting Suite...' : 'Run Portfolio Verification Suite'}
        </button>
        <button
          onClick={onRunAudit}
          disabled={isAuditing || !hasXlsxPath}
          className="btn-primary text-xs disabled:opacity-50"
        >
          {isAuditing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
          Run 7-Check Audit
        </button>
      </div>
    </div>
  );
}

function useCatalogAudit(xlsxPath) {
  const [auditState, setAuditState] = useState(null);
  const request = useRef(null);

  useEffect(() => {
    setAuditState(null);
    return () => request.current?.abort();
  }, [xlsxPath]);

  const runAudit = async () => {
    if (!xlsxPath) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setAuditState({ xlsxPath, running: true, result: null });

    let result;
    try {
      const res = await fetch('/api/audit-catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ xlsxPath }),
        signal: controller.signal
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Audit execution failed');
      result = data;
    } catch (err) {
      result = { passed: false, error: err.message || 'Audit execution failed' };
    }
    if (!controller.signal.aborted) {
      setAuditState({ xlsxPath, running: false, result });
    }
  };

  return { auditState: auditState?.xlsxPath === xlsxPath ? auditState : null, runAudit };
}

function usePortfolioVerification() {
  const [verifyAllStatus, setVerifyAllStatus] = useState(null);

  useEffect(() => {
    if (verifyAllStatus !== 'STARTED') return undefined;
    const timer = setTimeout(() => setVerifyAllStatus(null), 4000);
    return () => clearTimeout(timer);
  }, [verifyAllStatus]);

  const runVerifyAll = async () => {
    setVerifyAllStatus('LAUNCHING');
    try {
      const res = await fetch('/api/verify-all', { method: 'POST' });
      if (res.ok) {
        setVerifyAllStatus('STARTED');
        return;
      }
      const data = await res.json();
      setVerifyAllStatus(`ERROR: ${data.error || 'Failed to start verification'}`);
    } catch (err) {
      setVerifyAllStatus(`ERROR: ${err.message}`);
    }
  };

  return { verifyAllStatus, runVerifyAll };
}

function useTextPreview(errorMessage, catalogPath) {
  const [preview, setPreview] = useState(null);
  const request = useRef(null);

  useEffect(() => {
    setPreview(null);
    return () => request.current?.abort();
  }, [catalogPath]);

  const open = async (filePath) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setPreview({ filePath, content: 'Loading…' });
    let content;
    try {
      const response = await fetch(filePath, { signal: controller.signal });
      content = response.ok ? await response.text() : errorMessage;
    } catch {
      content = errorMessage;
    }
    if (!controller.signal.aborted) setPreview({ filePath, content });
  };

  const close = useCallback(() => {
    request.current?.abort();
    setPreview(null);
  }, []);

  return { preview, open, close };
}

export default function ArtifactInspector({ currentCatalog, onTriggerDownloadPdf, onNavigateTab, isTaskRunning }) {
  const { auditState, runAudit } = useCatalogAudit(currentCatalog?.xlsxPath);
  const { verifyAllStatus, runVerifyAll } = usePortfolioVerification();
  const artifact = useTextPreview('Error loading artifact content.', currentCatalog?.jsonPath);
  const registry = useTextPreview('Could not load SCRAPED_CATALOGS.md');

  const folderPath = currentCatalog?.jsonPath
    ? currentCatalog.jsonPath.substring(0, currentCatalog.jsonPath.lastIndexOf('/'))
    : null;
  const prefix = currentCatalog?.id || 'Catalog';

  return (
    <div className="space-y-6">
      <InspectorHeaderCard
        verifyAllStatus={verifyAllStatus}
        isAuditing={auditState?.running}
        hasXlsxPath={Boolean(currentCatalog?.xlsxPath)}
        onViewRegistry={() => registry.open('/artifacts/SCRAPED_CATALOGS.md')}
        onVerifyAll={runVerifyAll}
        onRunAudit={runAudit}
      />

      <AuditCertificateResultCard auditResult={auditState?.result} />

      <ArtifactFilesGrid
        currentCatalog={currentCatalog}
        onViewArtifact={artifact.open}
        onTriggerDownloadPdf={onTriggerDownloadPdf}
        onNavigateTab={onNavigateTab}
        isTaskRunning={isTaskRunning}
      />

      <IntermediateTsvCard
        folderPath={folderPath}
        tsvSkusPath={folderPath ? `${folderPath}/intermittent_scraps/${prefix}_Catalog_SKUs.tsv` : null}
        tsvRulesPath={folderPath ? `${folderPath}/intermittent_scraps/${prefix}_Catalog_Rules.tsv` : null}
        onViewArtifact={artifact.open}
      />

      <RegistryDialog
        isOpen={Boolean(registry.preview)}
        content={registry.preview?.content}
        onClose={registry.close}
      />

      <ArtifactPreviewCard
        filePath={artifact.preview?.filePath}
        content={artifact.preview?.content}
        onClose={artifact.close}
      />

      <ExportHistoryCard />
    </div>
  );
}
