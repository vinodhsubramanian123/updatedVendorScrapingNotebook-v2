'use strict';

const cdp = require('./cdp.js');
const { clicError, verifyExactPortalReadback } = require('../boq/saved_clic_candidate.js');
const { parsePortalClicSummary } = require('../boq/portal_receipt.js');

// Serialized into OCA. Read visible controls and tables only, without relying on
// hidden stale widgets from other WebLogic panels.
function samplePortal(selectorTypes) {
  const visible = element => element?.getClientRects().length && !['hidden', 'collapse'].includes(getComputedStyle(element).visibility);
  const text = document.body?.innerText || '';
  const header = text.slice(0, 1600);
  const dialogs = [...document.querySelectorAll('[role=dialog], .clic-error-modal, .ui-dialog, .modal-dialog, #clic_results')].filter(visible);
  const dialog = dialogs.find(el => /Overall Status\s*:/i.test(el.innerText || ''));
  const tables = [...document.querySelectorAll('table')].filter(visible).map(table => ({
    rows: [...table.rows].filter(visible).map(row => [...row.cells].map(cell => (cell.innerText || '').trim()))
  })).filter(table => table.rows[0]?.includes('Hierarchy') && table.rows[0].includes('Product #'));
  const controls = [...document.querySelectorAll('input, select')].filter(visible);
  const selectors = {};
  for (const [key, type] of Object.entries(selectorTypes)) {
    const matches = controls.filter(control => [control.id, control.name, control.getAttribute('aria-label'),
      ...[...(control.labels || [])].map(label => label.innerText.trim())].includes(key));
    if (matches.length !== 1) continue;
    const [control] = matches;
    if (type === 'boolean' && control.type === 'checkbox') selectors[key] = control.checked;
    else if (type === 'number' && control.value.trim()) selectors[key] = Number(control.value);
    else if (type === 'string') selectors[key] = control.value;
  }
  const summary = dialog?.innerText || '';
  return {
    url: location.href, text: header, tables, selectors, partial: /partial BOM/i.test(text),
    workspace: visible(document.querySelector('#save_href')) && /^Config Status\b/im.test(header),
    ucid: header.match(/^UCID\s*:?\s*(\d{6,20}(?:-\d{1,6})?)(?=\s|$)/im)?.[1] || null,
    check: summary ? {
      text: summary,
      ucid: summary.match(/^UCID\s*:\s*(\d{6,20}(?:-\d{1,6})?)\b/im)?.[1] || null,
      checkDate: summary.match(/Check Date\s*:\s*([^\r\n]+)/i)?.[1]?.trim() || null
    } : null
  };
}

function clickPortalControl(label, inCheck, ucid) {
  const visible = element => element.getClientRects().length && !['hidden', 'collapse'].includes(getComputedStyle(element).visibility);
  const header = (document.body?.innerText || '').slice(0, 1600);
  const shown = header.match(/^UCID\s*:?\s*([^\s]+)/im)?.[1];
  if (shown !== ucid) return 'UCID_MISMATCH';
  let scope = document;
  if (label === 'clic check' && !inCheck) {
    // The authenticated BOM toolbar uses a span and can coexist with the
    // floating CLIC control, which operates outside the full BOM panel.
    const control = document.querySelector('#extended_overview_bom #bom_clic');
    if (control && visible(control) && control.getAttribute('aria-disabled') !== 'true' && control.innerText.trim().toLowerCase() === label) {
      control.click();
      return true;
    }
  }
  if (inCheck) {
    scope = [...document.querySelectorAll('[role=dialog], .clic-error-modal, .ui-dialog, .modal-dialog, #clic_results')]
      .find(el => visible(el) && /Overall Status\s*:/i.test(el.innerText || ''));
  }
  if (!scope) return false;
  const matches = [...scope.querySelectorAll('a, button, [role=button], input[type=button], input[type=submit]')]
    .filter(el => visible(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true' &&
      [el.innerText, el.title, el.getAttribute('aria-label'), el.value].some(n => n?.trim().toLowerCase() === label));
  if (matches.length !== 1) return false;
  matches[0].click();
  return true;
}

function isOcaUrl(value) {
  try {
    const { protocol, hostname } = new URL(value);
    return protocol === 'https:' && ['oca.ext.hpe.com', 'oca.hpe.com'].includes(hostname) &&
      !/\/logout|login_error|session_expired/i.test(value);
  } catch { return false; }
}

async function runPortalScript(ws, script, args) {
  const expression = `(${script.toString()})(...${JSON.stringify(args)})`;
  const response = await cdp.sendCommand(ws, 'Runtime.evaluate', { expression, returnByValue: true }, 8000);
  if (response.exceptionDetails || !response.result) throw clicError('CLIC_PORTAL_READ_FAILED', 'Could not read the live OCA configuration.');
  return response.result.value;
}

async function readLivePage(ws, selectorTypes, signal) {
  signal?.throwIfAborted();
  const page = await runPortalScript(ws, samplePortal, [selectorTypes]);
  if (!page?.workspace || !isOcaUrl(page.url)) throw clicError('ERR_CLIC_SESSION_DISCONNECTED', 'Open the saved configuration in authenticated HPE OCA.');
  return { ...page, capturedAt: new Date().toISOString() };
}

async function click(ws, label, inCheck, ucid) {
  const clicked = await runPortalScript(ws, clickPortalControl, [label, inCheck, ucid]);
  if (clicked === 'UCID_MISMATCH') throw clicError('CLIC_UCID_MISMATCH', 'The OCA tab switched away from the requested UCID.');
  if (clicked !== true) {
    throw clicError('CLIC_CONTROL_UNAVAILABLE', `OCA did not show a unique ${label} control for the current configuration.`);
  }
}

async function waitForPage(read, match, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  do {
    const page = await read();
    if (match(page)) return page;
    await cdp.sleep(350);
  } while (Date.now() < deadline);
  return null;
}

function portalCheckTime(check) {
  return /\b(?:GMT|UTC)\b/i.test(check?.checkDate || '')
    ? Date.parse(check.checkDate.replace(/[\u00a0\u202f]/g, ' ')) : NaN;
}

function requireUcid(page, ucid) {
  if (page.ucid !== ucid || (page.check && page.check.ucid !== ucid)) {
    throw clicError('CLIC_UCID_MISMATCH', 'OCA is showing a different or unsaved configuration. Open the requested saved UCID.');
  }
  return page;
}

async function captureFreshCheck(ws, current, read, ucid) {
  const earliest = Math.floor(Date.now() / 1000) * 1000;
  const previousCheck = portalCheckTime(current.check);
  if (!current.check) await click(ws, 'clic check', false, ucid);
  const observed = current.check ? current : await waitForPage(read, page => Boolean(page.check), 45000);
  if (!observed) throw clicError('CLIC_CHECK_UNCONFIRMED', 'OCA did not show the CLIC results dialog.');
  requireUcid(observed, ucid);
  const isFresh = page => {
    if (!page.check) return false;
    requireUcid(page, ucid);
    const checkedAt = portalCheckTime(page.check);
    return checkedAt >= earliest && checkedAt <= Date.now() + 60000 && checkedAt !== previousCheck;
  };
  if (isFresh(observed)) return observed;
  const cachedTimestamp = observed.check.checkDate;
  await click(ws, 'resubmit clic check', true, ucid);
  const fresh = await waitForPage(read, page => page.check?.checkDate !== cachedTimestamp && isFresh(page), 90000);
  if (!fresh) throw clicError('CLIC_CHECK_UNCONFIRMED', 'OCA did not return a new timestamped CLIC check for this UCID.');
  return fresh;
}

async function captureCandidateClic(candidate, ucid, { signal } = {}) {
  let target;
  try { target = await cdp.getOCATarget(); }
  catch { throw clicError('ERR_CLIC_SESSION_DISCONNECTED', 'Connect the dashboard to authenticated HPE OCA and open the saved configuration.'); }
  if (!isOcaUrl(target.url)) throw clicError('ERR_CLIC_SESSION_DISCONNECTED', 'An authenticated HPE OCA tab is required.');
  const ws = await cdp.connectWS(target.webSocketDebuggerUrl);
  const abort = () => ws.close();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const types = Object.fromEntries(Object.entries(candidate.selectors).map(([key, value]) => [key, typeof value]));
    const read = () => readLivePage(ws, types, signal);
    let before = requireUcid(await read(), ucid);
    if (!before.tables.some(table => table.rows.length > 1)) {
      await click(ws, 'bom', false, ucid);
      before = await waitForPage(read, page => page.tables.some(table => table.rows.length > 1), 15000);
    }
    if (!before) throw clicError('CLIC_READBACK_INCOMPLETE', 'Open the complete BOM view in OCA.');
    verifyExactPortalReadback(candidate, ucid, before);
    const checked = await captureFreshCheck(ws, before, read, ucid);
    const summary = parsePortalClicSummary(checked.check.text);
    if (!summary) throw clicError('CLIC_CHECK_UNCONFIRMED', 'OCA did not show all CLIC counts.');
    if (/Config Status\s*Unbuildable/i.test(checked.text)) {
      throw clicError('ERR_CLIC_VALIDATION_REJECTED', 'OCA reported an unbuildable configuration.', 409, summary);
    }
    await click(ws, 'done', true, ucid);
    const after = await waitForPage(read, page => !page.check && page.tables.some(table => table.rows.length > 1), 15000);
    if (!after) throw clicError('CLIC_READBACK_INCOMPLETE', 'Could not verify the BOM again after CLIC.');
    return { before, after, check: { ...checked.check, capturedAt: checked.capturedAt } };
  } finally {
    signal?.removeEventListener('abort', abort);
    ws.close();
  }
}

module.exports = { captureCandidateClic };
