import React, { useId, useState } from 'react';
import { postJson, requestJson } from '../../services/api.js';

export default function CandidateClicPanel({ runId, rank, title = 'Live HPE CLIC' }) {
  const inputId = useId();
  const endpoint = `/api/runs/${encodeURIComponent(runId)}/clic/${rank}`;
  const [status, setStatus] = useState(null);
  const [ucid, setUcid] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [download, setDownload] = useState(null);
  const accepted = status?.portalValidationStatus === 'CLIC_ACCEPTED';

  async function perform(action) {
    setBusy(true);
    setError(null);
    try { await action(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function open(event) {
    if (!event.currentTarget.open || busy) return;
    void perform(async () => {
      const saved = await requestJson(endpoint);
      setStatus(saved);
      setUcid(saved.ucid || '');
    });
  }

  function validate(event) {
    event.preventDefault();
    setDownload(null);
    setStatus(previous => ({ ...previous, portalValidationStatus: 'PORTAL_VALIDATION_PENDING', message: null }));
    void perform(async () => {
      const verified = await postJson(endpoint, { ucid: ucid.trim() }, { timeoutMs: 240000 });
      setStatus(previous => ({ ...previous, ...verified }));
    });
  }

  function resume() {
    setDownload(null);
    void perform(async () => {
      try {
        const exported = await postJson('/api/export-boq-xlsx', { runId, rankTier: rank, requireLiveClic: true });
        setDownload(exported.downloadPath);
      } catch (err) {
        if (err.status === 409) setStatus(previous => ({ ...previous, portalValidationStatus: 'PORTAL_VALIDATION_PENDING' }));
        throw err;
      }
    });
  }

  return (
    <details className="mt-3 border-t border-slate-200 pt-3 text-sm" onToggle={open}>
      <summary className="cursor-pointer font-semibold text-slate-800">{title}</summary>
      {status && <div className="mt-3 space-y-3">
        {accepted && <p className="text-emerald-700">CLIC accepted UCID {status.ucid} at {new Date(status.capturedAt).toLocaleString()}.</p>}
        {status.offline && <p className="text-slate-600">This run uses local-only evaluation. Live validation is unavailable.</p>}
        {!status.offline && <form className="space-y-2" onSubmit={validate}>
          <p>Import the saved BOM into OCA using configuration name <strong>{status.configurationName}</strong>. Save it and leave that UCID open in the authenticated OCA tab.</p>
          <a className="block font-medium text-blue-700 underline" href={`${endpoint}/import-workbook`}>Download OCA import workbook</a>
          <label className="block font-medium" htmlFor={inputId}>Saved OCA UCID</label>
          <input id={inputId} className="w-full rounded border border-slate-300 px-2 py-1" value={ucid} required disabled={busy} onChange={event => setUcid(event.target.value)} />
          <button className="rounded bg-slate-100 px-3 py-1.5 font-medium disabled:opacity-50" type="submit" disabled={busy || !ucid.trim()}>Run CLIC validation</button>
        </form>}
        {accepted && <button className="rounded bg-blue-700 px-3 py-1.5 font-medium text-white disabled:opacity-50" type="button" disabled={busy || ucid.trim() !== status.ucid} onClick={resume}>Resume delivery</button>}
        {download && <a className="block font-medium text-blue-700 underline" href={download}>Download verified BOQ</a>}
      </div>}
      {busy && <p className="mt-2 text-slate-600" role="status">Working…</p>}
      {(error || status?.message) && <p className="mt-2 text-rose-700" role="alert">{error || status.message}</p>}
    </details>
  );
}
