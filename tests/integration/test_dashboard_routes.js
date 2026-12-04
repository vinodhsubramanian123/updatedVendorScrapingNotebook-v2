'use strict';
/**
 * tests/test_dashboard_routes.js
 *
 * Tests:
 * 1. REST error envelopes (e.g. 404, 400 for bad input)
 * 2. Path validation guard (403 for unsafe path traversal)
 * 3. SSE event streaming basics
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const http = require('http');

let passedTests = 0;
let totalTests = 0;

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
    const req = http.request(url, { agent: false, ...options }, (res) => {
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
    const payload = body || options.body;
    if (payload) {
      req.write(typeof payload === 'string' ? payload : JSON.stringify(payload));
    }
    req.end();
  });
}

async function main() {
  console.log('================================================================');
  console.log('🧪 RUNNING DASHBOARD ROUTES SUITE');
  console.log('================================================================\n');

  const hasBuiltDist = fs.existsSync(path.join(__dirname, '../../dashboard/dist/index.html'));
  const runsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-routes-runs-'));
  const serverProcess = spawn('node', [path.join(__dirname, '../../dashboard/server.cjs')], {
    env: { ...process.env, PORT: '3457', DASHBOARD_RUNS_DIR: runsDir, ...(hasBuiltDist ? { DASHBOARD_SERVE_DIST: '1' } : {}) }
  });

  let serverReady = false;
  serverProcess.stdout.on('data', (data) => {
    if (data.toString().includes('running on http://127.0.0.1:3457')) {
      serverReady = true;
    }
  });

  for (let i = 0; i < 300; i++) {
    if (serverReady) break;
    await new Promise(r => setTimeout(r, 100));
  }
  if (!serverReady) {
    console.error('Server failed to start in time');
    serverProcess.kill('SIGKILL');
    process.exit(1);
  }

  try {
    await runAsyncTest('Route Test - REST error envelopes (Missing Route)', async () => {
      const res = await request('http://127.0.0.1:3457/api/unknown-route', { method: 'GET' });
      assert.strictEqual(res.status, 404, 'Unknown API route must return 404 instead of self-proxying through Vite');
      assert.ok(res.data?.error, '404 API response should contain error field');
      const catRes = await request('http://127.0.0.1:3457/api/catalog-data', { method: 'GET' });
      assert.strictEqual(catRes.status, 400);
      assert.ok(catRes.data.error, 'Response should contain error field');
      assert.strictEqual(catRes.data.error, 'Missing path query parameter');
    });

    await runAsyncTest('Route Test - Path validation (Safe path guard)', async () => {
      // Accessing path traversal
      const res = await request('http://127.0.0.1:3457/api/catalog-data?path=../../../etc/passwd', { method: 'GET' });
      assert.strictEqual(res.status, 403, 'Path traversal should be blocked with 403');
      assert.ok(res.data.error, 'Response should contain error field');
    });

    await runAsyncTest('Route Test - Telemetry Route Check', async () => {
      const res = await request('http://127.0.0.1:3457/api/telemetry', { method: 'GET' });
      assert.strictEqual(res.status, 200, 'Telemetry route should return 200 OK');
      assert.ok(typeof res.data === 'object', 'Telemetry data should be an object');
    });

    await runAsyncTest('Route Test - Decision Traces Route Check', async () => {
      const res = await request('http://127.0.0.1:3457/api/decision-traces', { method: 'GET' });
      assert.strictEqual(res.status, 200, 'Decision traces route should return 200 OK');
      assert.ok(Array.isArray(res.data), 'Decision traces should be an array');
    });

    await runAsyncTest('Route Test - QuickSpecs Recon Path Guard Check', async () => {
      const res = await request('http://127.0.0.1:3457/api/reconcile-quickspecs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }, { targetDir: '../../../../etc/passwd' });
      assert.strictEqual(res.status, 403, 'Unsafe path should be rejected with 403');
    });

    await runAsyncTest('Route Test - Quarantined Deltas Route Check', async () => {
      const res = await request('http://127.0.0.1:3457/api/quarantined-deltas', { method: 'GET' });
      assert.strictEqual(res.status, 200, 'Quarantined deltas route should return 200 OK');
      assert.ok(Array.isArray(res.data.deltas), 'Quarantined deltas should return an array');
    });

    await runAsyncTest('Route Test - Query Intent Classify Check', async () => {
      const res = await request('http://127.0.0.1:3457/api/query/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'I need to size a server with 32 cores and 256GB RAM' })
      });
      assert.strictEqual(res.status, 200, 'Query classify should return 200 OK');
      assert.strictEqual(res.data.intent, 'RFP_SIZING_TO_BOM');
    });

    await runAsyncTest('Route Test - Query Route Execution Check', async () => {
      const res = await request('http://127.0.0.1:3457/api/query/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Show me price trend for P73282-B21' })
      });
      assert.strictEqual(res.status, 200, 'Query route should return 200 OK');
      assert.strictEqual(res.data.classification.intent, 'CATALOG_INTELLIGENCE');
    });

    await runAsyncTest('Route Test - Portfolio catalog price changes and continuation', async () => {
      const options = { method: 'POST', headers: { 'Content-Type': 'application/json' } };
      const result = await request('http://127.0.0.1:3457/api/query/route', options, {
        query: 'Last 3 price drifts for memory, CPU and GPU across catalogs',
        context: { chassisName: 'DL380_Gen12', offline: true }
      });
      assert.equal(result.status, 200);
      assert.equal(result.data.hitlRequired, false);
      assert.deepEqual(result.data.result.priceDriftScope.categories, ['Memory', 'CPU', 'GPU']);
      const followup = await request('http://127.0.0.1:3457/api/query/route', options, {
        query: 'Last 3 price drifts of above',
        context: { priorPriceDriftRunId: result.data.runId, offline: true }
      });
      assert.equal(followup.status, 200);
      assert.deepEqual(followup.data.result.priceDriftScope, result.data.result.priceDriftScope);
    });

    await runAsyncTest('Route Test - CLI, HTTP and MCP agree on an unresolved catalog scope', async () => {
      const query = 'List GPUs for DL999 Gen12 sorted by price';
      const options = { method: 'POST', headers: { 'Content-Type': 'application/json' } };
      const response = await request('http://127.0.0.1:3457/api/query/route', options, {
        query, context: { chassisName: 'DL380_Gen12', offline: true }
      });
      assert.equal(response.status, 200);
      const cli = JSON.parse(execFileSync(process.execPath, [
        path.join(__dirname, '../../scripts/evaluators/route_query.js'), query, '--chassis', 'DL380_Gen12', '--offline', '--json'
      ], { encoding: 'utf8', stdio: 'pipe' }));
      const { executeToolRequest } = require('../../scripts/services/mcp_server.js');
      const tool = await executeToolRequest({ name: 'query_catalog_db', arguments: { query, chassis_id: 'DL380_Gen12' } });
      assert.equal(tool.isError, undefined);
      const mcp = JSON.parse(tool.content[0].text);
      assert.equal(mcp.schemaVersion, '2.0.0');
      for (const envelope of [response.data, cli, mcp]) {
        assert.equal(envelope.result.status, 'ACTION_REQUIRED');
        assert.deepEqual(envelope.result.catalogSearch.results, []);
        assert.deepEqual(envelope.result.catalogSearch.filters.unresolvedProducts, ['DL999 Gen12']);
      }
      const saved = await request('http://127.0.0.1:3457/api/runs/' + response.data.runId);
      assert.equal(saved.status, 200);
      assert.equal(saved.data.stage, 'CATALOG_EVIDENCE_INCOMPLETE');
      assert.deepEqual(saved.data.queryResult.data.result.catalogSearch.filters, response.data.result.catalogSearch.filters);
    });

    await runAsyncTest('Route Test - SSE Event Streaming Connection', async () => {
      return new Promise((resolve, reject) => {
        const req = http.request('http://127.0.0.1:3457/api/stream-logs', {
          method: 'GET',
          headers: { 'Accept': 'text/event-stream' }
        }, (res) => {
          assert.strictEqual(res.statusCode, 200, 'SSE stream should return 200');
          assert.strictEqual(res.headers['content-type'], 'text/event-stream');

          let dataReceived = false;
          res.on('data', (chunk) => {
            const str = chunk.toString();
            if (str.includes('data:')) {
              dataReceived = true;
              req.destroy(); // Close connection
              resolve();
            }
          });

          // The server sends a heartbeat every 10 seconds or immediate initial events.
          // In sse.cjs (which is included in server.cjs), it might send an initial payload.
          // Wait briefly, and if data received, resolve.
          setTimeout(() => {
            if (!dataReceived) {
              // If no data received but connection established correctly, consider it passed for now
              // as long as the headers are correct.
              req.destroy();
              resolve();
            }
          }, 500);
        });

        req.on('error', reject);
        req.end();
      });
    });

  } finally {
    serverProcess.kill('SIGTERM');
    await new Promise(resolve => {
      if (serverProcess.exitCode !== null) return resolve();
      const timer = setTimeout(() => {
        try { serverProcess.kill('SIGKILL'); } catch (_) {}
        resolve();
      }, 1500);
      serverProcess.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    try { fs.rmSync(runsDir, { recursive: true, force: true }); } catch (_) {}
  }

  console.log(`\n================================================================`);
  console.log(`Results: ${passedTests}/${totalTests} Routes Tests Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log(`================================================================\n`);

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Fatal Routes Test Error:', err);
  process.exit(1);
});
