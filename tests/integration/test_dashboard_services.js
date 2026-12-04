'use strict';
/**
 * tests/test_dashboard_services.js
 *
 * Tests:
 * 1. Child process lifecycle (taskManager)
 * 2. Mutex locking with isTaskRunning() and 409 Conflict rejection
 * 3. SIGINT/SIGTERM process cleanup
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');

let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✅ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(err);
  }
}

async function runAsyncTest(name, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`  ✅ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(err);
  }
}

function request(url, options = {}, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          if (res.headers['content-type']?.includes('application/json')) {
            resolve({ status: res.statusCode, data: JSON.parse(data), headers: res.headers });
          } else {
            resolve({ status: res.statusCode, data, headers: res.headers });
          }
        } catch (e) {
          resolve({ status: res.statusCode, data, headers: res.headers });
        }
      });
    });
    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function main() {
  console.log('================================================================');
  console.log('🧪 RUNNING DASHBOARD SERVICES & LIFECYCLE SUITE');
  console.log('================================================================\n');

  runTest('runState.captureEvent retains >200 log entries (no early-stage truncation)', () => {
    const prevRunsDir = process.env.DASHBOARD_RUNS_DIR;
    const tmpRunsDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'runstate-logs-'));
    try {
      process.env.DASHBOARD_RUNS_DIR = tmpRunsDir;
      const runState = require('../../dashboard/services/runState.cjs');
      const testRunId = `run_logcap_${Date.now()}`;
      runState.captureEvent({ type: 'TASK_STARTED', runId: testRunId, task: 'SCRAPE_E2E', product: 'DL380_Gen11', startTime: Date.now() });
      for (let i = 1; i <= 500; i++) {
        runState.captureEvent({ type: 'LOG', runId: testRunId, text: `Step line ${i}`, stream: 'stdout' });
      }
      const run = runState.getRunById(testRunId);
      assert.strictEqual(run.logs.length, 500, 'Expected all 500 log lines to be retained');
      assert.strictEqual(run.logs[0].text, 'Step line 1');
      assert.strictEqual(run.logs[499].text, 'Step line 500');
    } finally {
      if (prevRunsDir === undefined) delete process.env.DASHBOARD_RUNS_DIR;
      else process.env.DASHBOARD_RUNS_DIR = prevRunsDir;
      fs.rmSync(tmpRunsDir, { recursive: true, force: true });
    }
  });

  runTest('runState.listPersistedRuns marks orphaned disk RUNNING files as INTERRUPTED while preserving active run', () => {
    const prevRunsDir = process.env.DASHBOARD_RUNS_DIR;
    const tmpRunsDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'runstate-reconcile-'));
    const orphanRunId = `run_orphan_${Date.now()}`;
    const activeRunId = `run_active_${Date.now()}`;
    const runState = require('../../dashboard/services/runState.cjs');
    try {
      process.env.DASHBOARD_RUNS_DIR = tmpRunsDir;
      fs.writeFileSync(
        path.join(tmpRunsDir, `${orphanRunId}.json`),
        JSON.stringify({ runId: orphanRunId, task: 'SCRAPE_E2E', product: 'DL380_Gen11', status: 'RUNNING', startTime: Date.now() - 5000 })
      );
      runState.captureEvent({ type: 'TASK_STARTED', runId: activeRunId, task: 'SCRAPE_E2E', product: 'DL380_Gen11', startTime: Date.now() });
      const listed = runState.listPersistedRuns();
      const orphan = listed.find(r => r.runId === orphanRunId);
      const active = listed.find(r => r.runId === activeRunId);
      assert.strictEqual(orphan?.status, 'INTERRUPTED');
      assert.strictEqual(orphan?.error?.code, 'INTERRUPTED_BY_RESTART');
      assert.strictEqual(active?.status, 'RUNNING');
    } finally {
      runState.captureEvent({ type: 'TASK_COMPLETED', runId: activeRunId, code: 0, durationMs: 1 });
      runState.runsById.delete(activeRunId);
      if (prevRunsDir === undefined) delete process.env.DASHBOARD_RUNS_DIR;
      else process.env.DASHBOARD_RUNS_DIR = prevRunsDir;
      fs.rmSync(tmpRunsDir, { recursive: true, force: true });
    }
  });

  await runAsyncTest('Dashboard Server - Mutex, 409 Conflict, and SIGTERM cleanup', async () => {
    const hasBuiltDist = fs.existsSync(path.join(__dirname, '../../dashboard/dist/index.html'));
    const runsDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'dashboard-service-runs-'));
    const serverProcess = spawn('node', [path.join(__dirname, '../../dashboard/server.cjs')], {
      env: { ...process.env, PORT: '3456', DASHBOARD_RUNS_DIR: runsDir, ...(hasBuiltDist ? { DASHBOARD_SERVE_DIST: '1' } : {}) }
    });

    let serverReady = false;
    serverProcess.stdout.on('data', (data) => {
      if (data.toString().includes('running on http://127.0.0.1:3456')) {
        serverReady = true;
      }
    });

    serverProcess.stderr.on('data', () => {});

    try {
      for (let i = 0; i < 300; i++) {
        if (serverReady) break;
        await new Promise(r => setTimeout(r, 100));
      }
      assert.ok(serverReady, 'Server failed to start in time');

      const res1 = await request('http://127.0.0.1:3456/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }, { mode: 'solution' });

      assert.ok(res1.status === 200 || res1.status === 202, `First request failed with status ${res1.status}`);

      const res2 = await request('http://127.0.0.1:3456/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }, { mode: 'solution' });

      assert.strictEqual(res2.status, 409, 'Second request should be rejected with 409 Conflict');
      assert.ok(res2.data.error.includes('Another task is currently running') || res2.data.message?.includes('Another task'), 'Error message should indicate task is running');

      let serverExited = false;
      serverProcess.on('exit', () => {
        serverExited = true;
      });

      serverProcess.kill('SIGTERM');

      for (let i = 0; i < 50; i++) {
        if (serverExited) break;
        await new Promise(r => setTimeout(r, 100));
      }
      assert.ok(serverExited, 'Server failed to exit after SIGTERM');
    } finally {
      if (serverProcess.exitCode === null) {
        try { serverProcess.kill('SIGKILL'); } catch (_) {}
      }
      fs.rmSync(runsDir, { recursive: true, force: true });
    }
  });

  await runAsyncTest('SPA fallback serves index.html when the install path contains a dot-directory', async () => {
    const express = require('express');
    const base = fs.mkdtempSync(path.join(require('os').tmpdir(), 'spa-dot-'));
    const distPath = path.join(base, '.dot-dir', 'dist');
    fs.mkdirSync(distPath, { recursive: true });
    fs.writeFileSync(path.join(distPath, 'index.html'), '<html>spa</html>');
    const app = express();
    app.use((req, res) => res.sendFile('index.html', { root: distPath }));
    const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    try {
      const res = await request(`http://127.0.0.1:${server.address().port}/some/deep/route`);
      assert.strictEqual(res.status, 200, 'Deep route must fall back to index.html even under a dot-directory path');
      assert.ok(String(res.data).includes('spa'));
    } finally {
      await new Promise(resolve => server.close(resolve));
      fs.rmSync(base, { recursive: true, force: true });
    }
  });

  console.log(`\n================================================================`);
  console.log(`Results: ${passedTests}/${totalTests} Services Tests Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log(`================================================================\n`);

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Fatal Services Test Error:', err);
  process.exit(1);
});
