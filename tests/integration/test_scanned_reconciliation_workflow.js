'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const XLSX = require('xlsx-js-style');
const { executeRoutedQuery } = require('../../scripts/evaluators/route_query.js');
const { executeCompoundWorkflow } = require('../../scripts/lib/boq/compound_execution.js');

const outputs = path.resolve(__dirname, '../../outputs');
const chassis = 'DL380_Gen12';
const query = 'Extract this scanned quote, reconcile it against the original tender, add commercial remarks, and export the workbook.';
const tenderRows = [
  ['Part Number', 'Description', 'Quantity', 'Unit Price (USD)', 'Customer Notes'],
  ['P73282-B21', 'HPE server', 2, 900, 'Production build'],
  ['P74571-B21', 'CPU', 2, 100, 'Keep requested quantity visible']
];

function writeTender(filePath) {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet(tenderRows);
  sheet.A2.s = { fill: { fgColor: { rgb: 'FFBB66' } }, font: { bold: true } };
  sheet.F2 = { t: 'n', f: 'C2*D2', v: 1800 };
  sheet['!ref'] = 'A1:F3';
  XLSX.utils.book_append_sheet(workbook, sheet, 'Tender');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Internal customer instructions']]), 'Readme');
  XLSX.writeFile(workbook, filePath);
}

async function withDashboardRoute(t, run) {
  const app = express();
  app.use(express.json());
  app.use('/api', require('../../dashboard/routes/evaluation.cjs'));
  app.use('/api', require('../../dashboard/routes/agent.cjs'));
  app.use('/artifacts', express.static(outputs));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  return run(`http://127.0.0.1:${server.address().port}`);
}

async function postQuery(url, context, endpoint = 'query/route') {
  const response = await fetch(`${url}/api/${endpoint}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, context, mode: 'SMART_AUTO' })
  });
  return { status: response.status, body: await response.json() };
}

test('dashboard routes a scanned quote through OCR, reconciliation, remarks and downloadable XLSX', async t => {
  const temp = path.join(outputs, 'temp');
  fs.mkdirSync(temp, { recursive: true });
  const directory = fs.mkdtempSync(path.join(temp, 'scanned-reconciliation-test-'));
  t.after(() => {
    for (const file of fs.readdirSync(directory)) fs.unlinkSync(path.join(directory, file));
    fs.rmdirSync(directory);
  });
  const scan = path.join(directory, 'vendor-quote.png');
  fs.writeFileSync(scan, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+rFosAAAAASUVORK5CYII=', 'base64'));
  const tender = path.join(directory, 'original-tender.xlsx');
  writeTender(tender);
  const baseline = fs.readFileSync(tender);
  const ocr = require('../../scripts/lib/ocr/ocr_service.js');
  const extract = t.mock.method(ocr, 'performGeminiOcr', async filePath => {
    assert.equal(filePath, scan);
    return {
      isOcrProcessed: true, ocrStatus: 'SUCCESS', modelUsed: 'fixture',
      text: 'Line#,SKU,Description,Quantity,Unit Price,Total Price\n1,P73282-B21,HPE server,2,900.00,1800.00\n2,P74571-B21,CPU,1,100.00,100.00\n3,P69727-F21,Memory,1,30.00,30.00',
      lineCount: 4, detectedSkus: ['P73282-B21', 'P74571-B21', 'P69727-F21']
    };
  });
  await withDashboardRoute(t, async url => {
    const context = { filePath: scan, secondaryFilePath: tender, chassisName: chassis, skipTelemetry: true };
    const { status, body } = await postQuery(url, { ...context, offline: false });
    assert.equal(status, 200, JSON.stringify(body));
    const workflow = body.compoundWorkflow;
    assert.equal(workflow?.status, 'COMPLETED', JSON.stringify(body));
    assert.deepEqual(workflow.steps.map(step => [step.operation, step.status]), [
      ['OCR_QUOTE_INGESTION', 'COMPLETED'], ['BOM_RECONCILIATION', 'COMPLETED'],
      ['REMARKS_RECONCILIATION', 'COMPLETED'], ['WORKBOOK_GENERATION', 'COMPLETED']
    ]);
    const [,, , { result: artifact }] = workflow.steps;
    t.after(() => fs.rmSync(artifact.exportPath, { force: true }));
    assert.equal(artifact.portalValidationStatus, 'PORTAL VALIDATION PENDING');
    assert.equal(body.result.auditReport.netCapexDelta, -70);
    assert.equal(extract.mock.callCount(), 1);
    const response = await fetch(`${url}${artifact.artifactUrl}`);
    assert.equal(response.status, 200);
    const workbook = XLSX.read(Buffer.from(await response.arrayBuffer()), { type: 'buffer', cellStyles: true });
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Tender, { header: 1 });
    assert.deepEqual(rows.map(row => row.slice(0, 5)), tenderRows);
    assert.match(rows[1][6], /MATCHED/);
    assert.match(rows[2][6], /QTY REDUCED.*Configured Qty: 1/);
    assert.equal(workbook.Sheets.Tender.F2.f, 'C2*D2');
    assert.equal(workbook.Sheets.Tender.A2.s.fgColor.rgb, 'FFBB66');
    assert.equal(workbook.Sheets.Readme.A1.v, 'Internal customer instructions');
    assert.match(JSON.stringify(workbook.Sheets['Reconciliation Audit']), /P69727-F21/);
    assert.deepEqual(fs.readFileSync(tender), baseline);

    const blocked = await postQuery(url, { ...context, offline: true });
    assert.equal(blocked.status, 422);
    assert.equal(blocked.body.compoundWorkflow.status, 'BLOCKED');
    assert.ok(blocked.body.compoundWorkflow.steps.slice(1).every(step => step.status === 'NOT_REACHED'));
    assert.equal(extract.mock.callCount(), 1);

    const agent = await postQuery(url, { ...context, offline: false }, 'agent/query');
    assert.equal(agent.status, 200);
    assert.equal(agent.body.compoundWorkflow.status, 'COMPLETED');
    assert.deepEqual(agent.body.tierTrail, ['DETERMINISTIC']);
    t.after(() => fs.rmSync(agent.body.compoundWorkflow.steps.at(-1).result.exportPath, { force: true }));
    assert.equal(extract.mock.callCount(), 2);
  });
});

test('read-only knowledge requests and exclusions cannot dispatch sync', async t => {
  const sync = require('../../scripts/lib/sync/post_flow_sync.js');
  const inspect = require('../../scripts/lib/sync/knowledge_sync.js');
  const write = t.mock.method(sync, 'triggerPostFlowSyncAsync', async () => ({ success: true, syncStatus: 'LOCAL_PAYLOAD_READY' }));
  const read = t.mock.method(inspect, 'inspectKnowledgeDrift', () => ({ status: 'DRIFT_DETECTED' }));
  const context = { chassisName: chassis, skipTelemetry: true, offline: true };
  for (const prompt of ['Inspect knowledge sync status', 'Show sync status', 'Sync the status for DL380 Gen12', 'What changed in the catalog? Do not sync catalog.']) {
    assert.equal((await executeRoutedQuery(prompt, context)).result.status, 'INSPECTED', prompt);
  }
  assert.equal(read.mock.callCount(), 4);
  assert.equal(write.mock.callCount(), 0);
  assert.equal((await executeRoutedQuery('Sync catalog and show status', context)).result.status, 'LOCAL_PAYLOAD_READY');
  assert.equal(write.mock.callCount(), 1);
  assert.equal(write.mock.calls[0].arguments[2].autoUploadNLM, false);
});

test('an action-required result stops the workflow before export', async () => {
  const steps = [
    { stepId: 'evaluate', operation: 'BOQ_EVALUATION' },
    { stepId: 'export', operation: 'WORKBOOK_GENERATION' }
  ];
  const execution = await executeCompoundWorkflow({ planId: 'blocked-export', steps }, {}, {
    handlers: {
      BOQ_EVALUATION: async () => ({ status: 'ACTION_REQUIRED' }),
      WORKBOOK_GENERATION: async () => assert.fail('Export must wait for a validated result')
    }
  });
  assert.equal(execution.status, 'BLOCKED');
  assert.equal(execution.blockedStep.stepId, 'evaluate');
  assert.equal(execution.invocationLedger.export, undefined);
});
