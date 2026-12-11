'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const express = require('express');
const XLSX = require('xlsx-js-style');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'saved-clic-'));
process.env.NODE_ENV = 'test';
process.env.DASHBOARD_RUNS_DIR = path.join(temp, 'runs');
process.env.DASHBOARD_CLIC_EVIDENCE_DIR = path.join(temp, 'clic');
process.env.DELIVERY_AUTH_SECRET ||= 'test-delivery-auth-key-saved-clic-18f6167606';

const outputs = path.resolve(__dirname, '../../outputs');
const runState = require('../../dashboard/services/runState.cjs');
const evaluationRouter = require('../../dashboard/routes/evaluation.cjs');
const cdp = require('../../scripts/lib/scraper/cdp.js');
const { deliveryFingerprint } = require('../../scripts/lib/boq/solution_evidence.js');
const { issueDeliveryAuthorization } = require('../../scripts/lib/contracts/workflow_contract.js');
const { captureCandidateClic } = require('../../scripts/lib/scraper/live_candidate_clic.js');
const { buildSavedClicCandidate } = require('../../scripts/lib/boq/saved_clic_candidate.js');

const ucid = '5158914524-01';
const portalUrl = 'https://oca.ext.hpe.com/oca/OCAInternalLogin';
const base = { sku: 'P73282-B21', quantity: 1, category: 'Chassis Base', description: 'DL380 Gen12 CTO Server', unitPriceUsd: 4500 };
const processor = { sku: 'P52560-B21', quantity: 2, category: 'Processor', description: 'Intel Xeon Gold', unitPriceUsd: 3200 };

function evaluation({ offline = false } = {}) {
  const saved = {
    chassis: 'DL380_Gen12', baseSku: base.sku, isMathClean: true, clusterSizing: { serverCount: 2 },
    acceptanceGate: { isValid: true }, portalValidationStatus: 'PORTAL_VALIDATION_PENDING', effectivePolicy: { offline }, items: [base],
    selectors: { 'Boot Mode': 'UEFI' },
    conflictGraph: { rankedSolutions: [
      { rank: 1, physicalMathClean: true, skuPartsList: [base, processor] },
      { rank: 2, physicalMathClean: true, skuPartsList: [base] }
    ], resolvedFixes: [{ sku: 'UNAPPROVED-FIX', quantity: 1 }] }
  };
  saved.deliveryAuthorization = issueDeliveryAuthorization({ manifestFingerprint: deliveryFingerprint(saved), chassisKey: saved.chassis,
    acceptanceDecision: { isApproved: true, profile: 'BOQ_EVALUATION' } });
  return saved;
}

function saveRun(runId, saved) {
  const task = 'PRESALES_QUERY';
  runState.captureEvent({ type: 'TASK_STARTED', task, runId, product: saved.chassis });
  runState.captureEvent({ type: 'ROUTED_RESULT', runId, data: { result: { evalResults: saved } } });
  runState.captureEvent({ type: 'TASK_COMPLETED', task, runId, code: 0 });
}

function portalBom(candidate, mutate) {
  const rows = candidate.rows.map(row => ['(1)', String(row.quantity), row.portalSku, row.description, '', candidate.configurationName, '100.00', (row.quantity * 100).toFixed(2)]);
  mutate?.(rows);
  const total = rows.reduce((sum, row) => sum + Number(row[7]), 0);
  const header = ['Hierarchy', 'Qty', 'Product #', 'Product Description', 'CLIC Status', 'Config Name', 'Unit Price (USD)', 'Ext. Price (USD)'];
  return { url: portalUrl, workspace: true, ucid, selectors: { ...candidate.selectors }, capturedAt: new Date().toISOString(),
    text: `Config Status\nOK\nUCID\n${ucid}\nSolution List Price\n⇄\nUSD ${total}.00`, tables: [{ rows: [header, ...rows] }] };
}

function portalCheck({ warnings = 0, stale = false, checkUcid = ucid } = {}) {
  const checkDate = new Date(Date.now() - (stale ? 120000 : 0)).toUTCString();
  return { ucid: checkUcid, checkDate, capturedAt: new Date().toISOString(),
    text: `Overall Status:\nOK\nUnbuildables\n0\nErrors:\n0\nWarnings:\n${warnings}\nProcess control\n0\nUCID:\n${checkUcid}\nCheck Date :\n${checkDate}\nDone\nDownload Advice\nResubmit CLIC Check` };
}

async function testServer(t) {
  const app = express();
  app.use(express.json());
  app.use('/api', evaluationRouter);
  app.use('/artifacts', express.static(outputs));
  const server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const fetchApi = (url, options) => fetch(`http://127.0.0.1:${server.address().port}${url}`, options);
  const post = async (url, body) => {
    const res = await fetchApi(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  return { fetchApi, post };
}

function cleanupExport(t, result) {
  if (!result.downloadPath) return;
  t.after(() => {
    fs.rmSync(path.join(outputs, result.downloadPath.replace(/^\/artifacts\//, '')), { force: true });
    const stamp = result.filename.match(/_(\d+)\.xlsx$/)?.[1];
    if (stamp) fs.rmSync(path.join(outputs, 'history/exports', `${stamp}-${result.rank}.json`), { force: true });
  });
}

test('saved presales rank binds native CLIC and resumes only the exact workbook', async t => {
  const runId = 'query_clic_exact';
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() - 2 * 3600000 });
  const stored = evaluation();
  t.mock.timers.reset();
  saveRun(runId, stored);
  const { fetchApi, post } = await testServer(t);
  const endpoint = `/api/runs/${runId}/clic/1`;
  const exportRequest = { runId, rankTier: 1, requireLiveClic: true };
  const exportBOQ = (changes = {}) => post('/api/export-boq-xlsx', { ...exportRequest, ...changes });
  const initial = await (await fetchApi(endpoint)).json();
  assert.equal(initial.portalValidationStatus, 'PORTAL_VALIDATION_PENDING');
  assert.equal((await exportBOQ()).data.code, 'CLIC_VALIDATION_PENDING');
  const uploadResponse = await fetchApi(`${endpoint}/import-workbook`);
  assert.equal(uploadResponse.status, 200);
  const importBook = XLSX.read(Buffer.from(await uploadResponse.arrayBuffer()));
  assert.deepEqual(XLSX.utils.sheet_to_json(importBook.Sheets['OCA Import BOM'], { header: 1 }), [
    ['Product #', 'Product Description', 'Qty', 'Config Name'],
    [base.sku, base.description, 2, initial.configurationName], [processor.sku, processor.description, 4, initial.configurationName]
  ]);

  t.mock.method(require('../../scripts/lib/scraper/live_candidate_clic.js'), 'captureCandidateClic', async candidate => ({
    before: portalBom(candidate), check: portalCheck(), after: portalBom(candidate)
  }));
  const validated = await post(endpoint, { ucid });
  assert.equal(validated.status, 200, JSON.stringify(validated.data));
  assert.equal(validated.data.portalValidationStatus, 'CLIC_ACCEPTED');
  assert.equal(validated.data.manifestSha256, initial.manifestSha256);
  assert.equal((await exportBOQ({ rankTier: 2 })).data.code, 'CLIC_VALIDATION_PENDING');
  assert.equal((await exportBOQ({ deliveryAuthorization: { token: 'untrusted' } })).status, 403);

  // The evidence is read from disk on each call, including after module reload.
  delete require.cache[require.resolve('../../dashboard/services/candidateClic.cjs')];
  const persisted = await (await fetchApi(endpoint)).json();
  assert.equal(persisted.portalValidationStatus, 'CLIC_ACCEPTED');
  const authentic = stored.deliveryAuthorization;
  saveRun(runId, { ...stored, deliveryAuthorization: { ...authentic, signature: 'a'.repeat(64), token: `DELIV-AUTH-${'a'.repeat(64)}` } });
  assert.equal((await exportBOQ()).data.code, 'DELIVERY_NOT_AUTHORIZED');
  saveRun(runId, stored);
  const exported = await exportBOQ();
  cleanupExport(t, exported.data);
  assert.equal(exported.status, 200, JSON.stringify(exported.data));
  assert.equal(exported.data.evidenceState.clicManifestSha256, initial.manifestSha256);
  assert.equal(exported.data.evidenceState.ucid, ucid);
  assert.equal(exported.data.solutionIntelligence.evidenceStates.liveVendorAcceptance, 'CLIC_ACCEPTED');
  const book = XLSX.read(Buffer.from(await (await fetchApi(exported.data.downloadPath)).arrayBuffer()));
  const summary = XLSX.utils.sheet_to_json(book.Sheets.Summary, { header: 1 });
  assert.match(summary.find(row => row[0] === 'Validation')[1], /^CLIC ACCEPTED/);
  assert.equal(summary.find(row => row[0] === 'Verified OCA UCID')[1], ucid);
  const skuRows = XLSX.utils.sheet_to_json(book.Sheets['Base BOM'], { header: 1 }).slice(1, -1);
  assert.deepEqual(skuRows.map(row => row.slice(0, 2)), [[base.sku, 2], [processor.sku, 4]]);
  assert.doesNotMatch(JSON.stringify(book.Sheets['Missing Dependencies']), /UNAPPROVED-FIX/);
  const evidenceSheet = XLSX.utils.sheet_to_json(book.Sheets['Decision & Evidence'], { header: 1 });
  assert.equal(evidenceSheet.find(row => row[0] === 'Live Vendor Acceptance')[1], 'CLIC_ACCEPTED');

  saveRun(runId, { ...stored, selectors: { 'Boot Mode': 'Legacy' } });
  assert.equal((await exportBOQ()).data.code, 'CLIC_CANDIDATE_CHANGED');
  saveRun(runId, stored);

  const dir = path.join(temp, 'clic', runId, '1');
  const record = JSON.parse(fs.readFileSync(path.join(dir, 'status.json'), 'utf8'));
  const bomPath = path.join(dir, record.attemptId, 'evidence', 'clic_corrected_bom.json');
  fs.appendFileSync(bomPath, '\n');
  assert.equal((await exportBOQ({ requireLiveClic: false })).data.code, 'CLIC_RECEIPT_INVALID');
});

test('candidate owner, quantities, selector values, check status, UCID and local-only policy fail closed', async t => {
  const runId = 'query_clic_mismatch';
  saveRun(runId, evaluation());
  saveRun('query_clic_offline', evaluation({ offline: true }));
  const { post } = await testServer(t);
  const endpoint = `/api/runs/${runId}/clic/1`;
  const mock = t.mock.method(require('../../scripts/lib/scraper/live_candidate_clic.js'), 'captureCandidateClic', async () => {});
  assert.equal((await post('/api/runs/query_clic_offline/clic/1', { ucid })).data.code, 'CLIC_OFFLINE_BLOCKED');
  assert.equal(mock.mock.callCount(), 0);
  const cases = [
    ['ERR_MANIFEST_READBACK_MISMATCH', { after: candidate => portalBom(candidate, rows => { rows[1][1] = '8'; rows[1][7] = '800.00'; }) }],
    ['ERR_MANIFEST_READBACK_MISMATCH', { before: candidate => portalBom(candidate, rows => { for (const row of rows) row[5] = 'Wrong owner'; }) }],
    ['CLIC_SELECTOR_READBACK_MISMATCH', { after: candidate => ({ ...portalBom(candidate), selectors: { 'Boot Mode': 'Legacy' } }) }],
    ['ERR_CLIC_VALIDATION_REJECTED', { check: () => portalCheck({ warnings: 1 }) }],
    ['CLIC_CHECK_UNCONFIRMED', { check: () => portalCheck({ stale: true }) }],
    ['CLIC_CHECK_UNCONFIRMED', { check: () => portalCheck({ checkUcid: '5158914525-01' }) }]
  ];
  for (const [code, overrides] of cases) {
    mock.mock.mockImplementation(async candidate => ({
      before: (overrides.before || portalBom)(candidate), check: (overrides.check || portalCheck)(),
      after: (overrides.after || portalBom)(candidate)
    }));
    const result = await post(endpoint, { ucid });
    assert.equal(result.status, 409);
    assert.equal(result.data.code, code);
    const delivery = await post('/api/export-boq-xlsx', { runId, rankTier: 1 });
    assert.equal(delivery.data.code, code);
  }
});

test('live adapter checks before triggering CLIC and reads the BOM again afterwards', async t => {
  const saved = evaluation();
  const candidate = buildSavedClicCandidate({ runId: 'query_clic_dom', rank: 1, evaluation: saved, candidate: saved.conflictGraph.rankedSolutions[0] });
  const clicks = [];
  let phase = 'before';
  t.mock.method(cdp, 'getOCATarget', async () => ({ url: portalUrl, webSocketDebuggerUrl: 'ws://fixture' }));
  const socket = { close: t.mock.fn() };
  t.mock.method(cdp, 'connectWS', async () => socket);
  t.mock.method(cdp, 'sendCommand', async (_ws, command, { expression }) => {
    assert.equal(command, 'Runtime.evaluate');
    if (expression.includes('function samplePortal')) {
      const bom = portalBom(candidate);
      return { result: { value: { ...bom, check: phase === 'checking' ? portalCheck() : null } } };
    }
    assert.match(expression, /function clickPortalControl/);
    const label = JSON.parse(expression.split(')(...')[1].slice(0, -1))[0];
    clicks.push(label);
    phase = label === 'done' ? 'after' : 'checking';
    return { result: { value: true } };
  });
  const result = await captureCandidateClic(candidate, ucid);
  assert.deepEqual(clicks, ['clic check', 'done']);
  assert.ok(result.before.capturedAt <= result.check.capturedAt && result.check.capturedAt <= result.after.capturedAt);
  assert.equal(socket.close.mock.callCount(), 1);
  await assert.rejects(captureCandidateClic(candidate, '5158914526-01'), { code: 'CLIC_UCID_MISMATCH' });
  assert.equal(clicks.length, 2);
});

after(() => fs.rmSync(temp, { recursive: true, force: true }));
