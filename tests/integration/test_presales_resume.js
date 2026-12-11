'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const XLSX = require('xlsx-js-style');

const root = path.resolve(__dirname, '../..');
const query = 'Extract this scanned quote, reconcile it against the original tender, add commercial remarks, and export the workbook.';
const harness = `
const fs = require('node:fs');
const express = require('express');
const storage = require('./scripts/lib/system/fs_compat.js');
const commit = storage.safeWriteJsonAtomic;
storage.safeWriteJsonAtomic = (file, data, options) => {
  const result = commit(file, data, options);
  if (process.env.PRESALES_TEST_INTERRUPT === 'after-ocr' &&
      data.completed?.length === 1 && data.completed[0].operation === 'OCR_QUOTE_INGESTION') process.kill(process.pid, 'SIGKILL');
  if (process.env.PRESALES_TEST_INTERRUPT === 'sync' && data.activeStep?.operation === 'KNOWLEDGE_SYNC') process.exit(74);
  return result;
};
const rename = fs.renameSync;
fs.renameSync = (from, to) => {
  rename(from, to);
  if (process.env.PRESALES_TEST_INTERRUPT === 'after-workbook' && /reconciled-tender-[a-f0-9]+\\.xlsx$/.test(to)) {
    fs.writeFileSync(process.env.PRESALES_TEST_EXPORTED, to);
    process.exit(75);
  }
};
const ocr = require('./scripts/lib/ocr/ocr_service.js');
ocr.performGeminiOcr = async () => {
  fs.appendFileSync(process.env.PRESALES_TEST_OCR_CALLS, 'ocr\\n');
  return {
    isOcrProcessed: true, ocrStatus: 'SUCCESS', modelUsed: 'fixture',
    text: 'Line#,SKU,Description,Quantity,Unit Price,Total Price\\n1,P73282-B21,HPE server,2,900.00,1800.00\\n2,P74571-B21,CPU,1,100.00,100.00',
    lineCount: 3, detectedSkus: ['P73282-B21', 'P74571-B21']
  };
};
const routes = require('./dashboard/routes/evaluation.cjs');
const app = express();
app.use(express.json());
app.use('/api', routes);
app.use('/api', require('./dashboard/routes/sse.cjs'));
const server = app.listen(0, '127.0.0.1', () => {
  if (process.env.PRESALES_TEST_RECOVER === '1') void routes.resumeInterruptedPresales();
  process.send({ url: 'http://127.0.0.1:' + server.address().port });
});
process.on('message', (message) => {
  if (message === 'stop') server.close(() => process.exit(0));
});
`;

function fixtures(t) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'presales-resume-'));
  const temp = path.join(root, 'outputs', 'temp');
  fs.mkdirSync(temp, { recursive: true });
  const uploads = fs.mkdtempSync(path.join(temp, 'presales-resume-'));
  t.after(() => {
    fs.rmSync(work, { recursive: true, force: true });
    fs.rmSync(uploads, { recursive: true, force: true });
  });
  const scan = path.join(uploads, 'scan.png');
  fs.writeFileSync(scan, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+rFosAAAAASUVORK5CYII=', 'base64'));
  const tender = path.join(uploads, 'tender.xlsx');
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ['Part Number', 'Description', 'Quantity', 'Unit Price'],
    ['P73282-B21', 'HPE server', 2, 900],
    ['P74571-B21', 'CPU', 2, 100]
  ]), 'Tender');
  XLSX.writeFile(workbook, tender);
  return { work, scan, tender, calls: path.join(work, 'ocr.txt'), exported: path.join(work, 'published.txt') };
}

async function startDashboard(t, setup, { interrupt = '', recover = false } = {}) {
  const child = spawn(process.execPath, ['-e', harness], {
    cwd: root,
    env: {
      ...process.env, NODE_ENV: 'test', OFFLINE_MODE: '0', LOCAL_EVAL_ONLY: '0',
      DASHBOARD_RUNS_DIR: path.join(setup.work, 'runs'),
      DASHBOARD_PRESALES_CHECKPOINT_DIR: path.join(setup.work, 'checkpoints'),
      PRESALES_TEST_INTERRUPT: interrupt, PRESALES_TEST_RECOVER: recover ? '1' : '0',
      PRESALES_TEST_OCR_CALLS: setup.calls, PRESALES_TEST_EXPORTED: setup.exported
    },
    stdio: ['ignore', 'ignore', 'pipe', 'ipc']
  });
  const exited = once(child, 'exit');
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exited;
  });
  let stderr = '';
  child.stderr.on('data', data => { stderr += data; });
  const ready = once(child, 'message').then(([value]) => value);
  const { url } = await Promise.race([ready, exited.then(([code]) => { throw new Error(`Dashboard exited (${code}): ${stderr}`); })]);
  return { url, exited, stop: () => { child.send('stop'); return exited; } };
}

async function request(url, endpoint, body) {
  const options = body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  };
  const response = await fetch(`${url}/api/${endpoint}`, options);
  return { status: response.status, body: await response.json() };
}

function initialQuery(setup, runId, withTender) {
  return {
    runId, query,
    context: {
      filePath: setup.scan, secondaryFilePath: withTender ? setup.tender : undefined,
      chassisName: 'DL380_Gen12', skipTelemetry: true
    }
  };
}

function checkCompleted(t, outcome, expectedReused = 1) {
  assert.equal(outcome.compoundWorkflow?.status, 'COMPLETED', JSON.stringify(outcome.result));
  assert.equal(outcome.compoundWorkflow.steps.filter(step => step.reused).length, expectedReused);
  const artifact = outcome.compoundWorkflow.steps.at(-1).result;
  assert.equal(artifact.portalValidationStatus, 'PORTAL VALIDATION PENDING');
  assert.ok(fs.existsSync(artifact.exportPath));
  t.after(() => fs.rmSync(artifact.exportPath, { force: true }));
}

async function waitForRun(url, id, ready) {
  let outcome;
  for (let attempt = 0; attempt < 80; attempt++) {
    const { body } = await request(url, `run/${id}`);
    if (ready(body)) return body;
    outcome = body.presalesResume;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.fail(`Startup did not reach the expected recovery state. Last state: ${JSON.stringify(outcome)}`);
}

function waitForCompletedRun(url, id) {
  return waitForRun(url, id, body => body.presalesResume?.status === 'COMPLETED' && body.queryResult?.data);
}

test('automatically resumes a presales run from verified OCR in a fresh backend process', { timeout: 30000 }, async t => {
  const setup = fixtures(t);
  const runId = `resume_after_process_exit_${randomUUID().slice(0, 8)}`;
  const interrupted = await startDashboard(t, setup, { interrupt: 'after-ocr' });
  await assert.rejects(request(interrupted.url, 'query/route', initialQuery(setup, runId, true)));
  assert.ok((await interrupted.exited).includes('SIGKILL') || (await interrupted.exited)[0] === 1);
  const restarted = await startDashboard(t, setup, { recover: true });
  const run = await waitForCompletedRun(restarted.url, runId);
  assert.equal(run.runId, runId);
  checkCompleted(t, run.queryResult.data);
  assert.equal(fs.readFileSync(setup.calls, 'utf8'), 'ocr\n');
  assert.equal((await request(restarted.url, `query/resume/${runId}`, {})).status, 409);
});

test('a restart after workbook publication reuses the verified artifact and all preceding steps', { timeout: 30000 }, async t => {
  const setup = fixtures(t);
  const runId = `resume_after_workbook_${randomUUID().slice(0, 8)}`;
  const interrupted = await startDashboard(t, setup, { interrupt: 'after-workbook' });
  await assert.rejects(request(interrupted.url, 'query/route', initialQuery(setup, runId, true)));
  assert.equal((await interrupted.exited)[0], 75);
  const existing = fs.readFileSync(setup.exported, 'utf8');
  const before = fs.statSync(existing).mtimeMs;
  t.after(() => fs.rmSync(existing, { force: true }));
  const restarted = await startDashboard(t, setup, { recover: true });
  const run = await waitForCompletedRun(restarted.url, runId);
  checkCompleted(t, run.queryResult.data, 3);
  assert.equal(run.queryResult.data.compoundWorkflow.steps.at(-1).result.exportPath, existing);
  assert.equal(fs.statSync(existing).mtimeMs, before);
  assert.equal(fs.readFileSync(setup.calls, 'utf8'), 'ocr\n');
});

test('startup durably waits for a missing file and resumes with the original bytes', { timeout: 30000 }, async t => {
  const setup = fixtures(t);
  const runId = `resume_after_reattachment_${randomUUID().slice(0, 8)}`;
  const interrupted = await startDashboard(t, setup, { interrupt: 'after-ocr' });
  await assert.rejects(request(interrupted.url, 'query/route', initialQuery(setup, runId, true)));
  await interrupted.exited;
  const reattached = path.join(path.dirname(setup.scan), 'reattached.png');
  fs.renameSync(setup.scan, reattached);

  const restarted = await startDashboard(t, setup, { recover: true });
  const waiting = await waitForRun(restarted.url, runId, body => body.presalesResume?.status === 'WAITING_FOR_CLARIFICATION');
  assert.equal(waiting.presalesResume.code, 'PRESALES_ATTACHMENT_MISSING');
  assert.match(waiting.presalesResume.message, /Reattach the original scan\.png/);
  assert.equal(waiting.presalesResume.completedCount, 1);
  await restarted.stop();

  const reopened = await startDashboard(t, setup, { recover: true });
  const durable = await request(reopened.url, `run/${runId}`);
  assert.deepEqual(durable.body.presalesResume, waiting.presalesResume);
  const resumed = await request(reopened.url, `query/resume/${runId}`, { context: { filePath: reattached } });
  assert.equal(resumed.status, 200);
  checkCompleted(t, resumed.body);
  assert.equal(resumed.body.presalesResume.message, null);
  assert.equal(fs.readFileSync(setup.calls, 'utf8'), 'ocr\n');
});

test('clarification attaches the missing tender and keeps completed OCR under the same run ID', { timeout: 30000 }, async t => {
  const setup = fixtures(t);
  const runId = `resume_after_clarification_${randomUUID().slice(0, 8)}`;
  const first = await startDashboard(t, setup);
  const blocked = await request(first.url, 'query/route', initialQuery(setup, runId, false));
  assert.equal(blocked.body.compoundWorkflow.status, 'BLOCKED');
  assert.equal(blocked.body.presalesResume.completedCount, 1);
  await first.stop();
  const restarted = await startDashboard(t, setup, { recover: true });
  const before = await request(restarted.url, `run/${runId}`);
  assert.equal(before.body.presalesResume.status, 'WAITING_FOR_CLARIFICATION');
  const scan = fs.readFileSync(setup.scan);
  fs.appendFileSync(setup.scan, 'changed');
  const invalid = await request(restarted.url, `query/resume/${runId}`, { context: { secondaryFilePath: setup.tender } });
  assert.equal(invalid.status, 409);
  assert.equal(invalid.body.code, 'PRESALES_ATTACHMENT_CHANGED');
  fs.writeFileSync(setup.scan, scan);
  const resumed = await request(restarted.url, `query/resume/${runId}`, {
    clarification: 'The attached workbook is the original customer tender.',
    context: { secondaryFilePath: setup.tender }
  });
  assert.equal(resumed.status, 200);
  assert.equal(resumed.body.runId, runId);
  checkCompleted(t, resumed.body);
  assert.equal(fs.readFileSync(setup.calls, 'utf8'), 'ocr\n');
});

test('an interrupted catalog sync is held for review after a restart', { timeout: 30000 }, async t => {
  const setup = fixtures(t);
  const runId = `interrupted_catalog_sync_${randomUUID().slice(0, 8)}`;
  const interrupted = await startDashboard(t, setup, { interrupt: 'sync' });
  await assert.rejects(request(interrupted.url, 'query/route', {
    runId, query: 'Sync catalog', context: { chassisName: 'DL380_Gen12', offline: true, skipTelemetry: true }
  }));
  assert.equal((await interrupted.exited)[0], 74);
  const restarted = await startDashboard(t, setup, { recover: true });
  const run = await request(restarted.url, `run/${runId}`);
  assert.equal(run.body.status, 'INTERRUPTED');
  assert.equal(run.body.presalesResume.code, 'INTERRUPTED_STEP_NEEDS_REVIEW');
  assert.equal(run.body.presalesResume.resumable, false);
  assert.equal((await request(restarted.url, `query/resume/${runId}`, {})).status, 409);
});
