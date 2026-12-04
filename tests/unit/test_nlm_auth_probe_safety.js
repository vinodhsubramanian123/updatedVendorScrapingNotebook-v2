'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { EventEmitter } = require('events');

function loadMaintenance(name, overrides) {
  const filename = path.resolve(__dirname, '../../scripts/maintenance', name);
  const sandbox = {
    require: (id) => Object.hasOwn(overrides, id) ? overrides[id] : require(id),
    module: { exports: {} }, __dirname: path.dirname(filename),
    process, console, setTimeout
  };
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), sandbox, { filename });
  return sandbox.module.exports;
}

test('health check is read-only and checks the same default profile used by healing', () => {
  const calls = [];
  const api = loadMaintenance('check_nlm_auth.js', {
    fs: { existsSync: () => false, unlinkSync: () => assert.fail('Must not remove locks') },
    child_process: { execFileSync: (file, args) => {
      calls.push({ file, args: Array.from(args) });
      assert.equal(file, 'nlm', 'Must not invoke process cleanup');
      return 'Authentication valid\nAccount: example@example.com';
    } }
  });
  assert.equal(api.checkAuthHealth().valid, true);
  assert.deepEqual(calls, [{ file: 'nlm', args: ['login', '--profile', 'default', '--check'] }]);
});

test('invalid successful CLI output still triggers requested healing with adequate timeout', () => {
  let calls = 0;
  const api = loadMaintenance('check_nlm_auth.js', {
    fs: { existsSync: () => false },
    child_process: { execFileSync: (file, args, options) => {
      calls++;
      if (calls === 1) return 'Authentication expired';
      assert.equal(file, process.execPath);
      assert.ok(options.timeout >= 115000);
      return JSON.stringify({ ok: true, valid: true });
    } }
  });
  assert.equal(api.checkAuthHealth({ autoHeal: true }).status, 'HEALED');
  assert.equal(calls, 2);
});

test('asynchronous browser spawn errors return a failure without deleting profile locks', async () => {
  const api = loadMaintenance('nlm_interactive_auth.js', {
    fs: { existsSync: () => true, unlinkSync: () => assert.fail('Must preserve locks') },
    http: { get: () => {
      const req = new EventEmitter();
      req.setTimeout = () => {};
      process.nextTick(() => req.emit('error', new Error('ECONNREFUSED')));
      return req;
    } },
    child_process: { spawn: () => {
      const child = new EventEmitter();
      child.unref = () => {};
      process.nextTick(() => child.emit('error', new Error('spawn ENOENT')));
      return child;
    } }
  });
  const result = await api.ensureNlmChromeRunning({ timeoutMs: 2000 });
  assert.equal(result.ok, false);
  assert.match(result.error, /ENOENT/);
});

test('custom profile option is respected during check and heal', () => {
  const calls = [];
  const api = loadMaintenance('check_nlm_auth.js', {
    fs: { existsSync: () => false },
    child_process: { execFileSync: (file, args) => {
      calls.push({ file, args: Array.from(args) });
      if (calls.length === 1) return 'Authentication expired';
      return JSON.stringify({ ok: true, valid: true, account: 'custom@example.com' });
    } }
  });
  const res = api.checkAuthHealth({ profile: 'work', autoHeal: true });
  assert.equal(res.status, 'HEALED');
  assert.deepEqual(calls[0].args, ['login', '--profile', 'work', '--check']);
  assert.ok(calls[1].args.includes('--profile') && calls[1].args.includes('work'));
});

test('invalid check without autoHeal returns remediationCommand', () => {
  const api = loadMaintenance('check_nlm_auth.js', {
    fs: { existsSync: () => false },
    child_process: { execFileSync: () => 'Authentication expired' }
  });
  const res = api.checkAuthHealth({ autoHeal: false });
  assert.equal(res.valid, false);
  assert.equal(res.status, 'INVALID');
  assert.equal(res.remediationCommand, 'npm run auth:nlm:heal');
});

test('transient ETIMEDOUT on nlm login --check retries once and succeeds without spawning heal', () => {
  const calls = [];
  const api = loadMaintenance('check_nlm_auth.js', {
    fs: { existsSync: () => false },
    child_process: { execFileSync: (file, args, options) => {
      calls.push({ file, args: Array.from(args), timeout: options?.timeout });
      if (calls.length === 1) throw new Error('spawnSync nlm ETIMEDOUT');
      return 'Authentication valid\nNotebooks found: 50\nAccount: example@example.com';
    } }
  });
  const res = api.checkAuthHealth({ autoHeal: true });
  assert.equal(res.valid, true);
  assert.equal(res.status, 'VALID');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].file, 'nlm');
  assert.equal(calls[1].file, 'nlm');
  assert.ok(calls[0].timeout >= 75000);
});

test('failed autoHeal preserves JSON healStatus and healError diagnostics instead of swallowing', () => {
  let calls = 0;
  const api = loadMaintenance('check_nlm_auth.js', {
    fs: { existsSync: () => false },
    child_process: { execFileSync: () => {
      calls++;
      if (calls === 1) return 'Authentication expired';
      const err = new Error('Command failed with exit code 1');
      err.stdout = JSON.stringify({
        ok: false,
        status: 'CHROME_LAUNCH_FAILED',
        error: 'Timed out waiting for Chrome CDP on port 18801'
      });
      throw err;
    } }
  });
  const res = api.checkAuthHealth({ autoHeal: true });
  assert.equal(res.valid, false);
  assert.equal(res.healStatus, 'CHROME_LAUNCH_FAILED');
  assert.match(res.healError, /18801/);
});

test('_ensureNotebookLmPageNavigated unsticks phantom about:blank CDP tabs to NotebookLM URL', async () => {
  const http = require('http');
  const { WebSocketServer } = require('ws');
  const sentMethods = [];
  let hrefReads = 0;
  let wss;
  const server = http.createServer((req, res) => {
    if (req.url === '/json/list') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify([{
        id: 'tab-blank',
        type: 'page',
        url: 'https://notebooklm.google.com/',
        webSocketDebuggerUrl: `ws://127.0.0.1:${server.address().port}/devtools/page/tab-blank`
      }]));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  wss = new WebSocketServer({ server });
  wss.on('connection', (sock) => {
    sock.on('message', (raw) => {
      const cmd = JSON.parse(raw.toString());
      sentMethods.push(cmd.method);
      if (cmd.method === 'Runtime.evaluate') {
        hrefReads++;
        const href = hrefReads === 1 ? 'about:blank' : 'https://notebooklm.google.com/';
        sock.send(JSON.stringify({ id: cmd.id, result: { result: { value: href } } }));
      } else {
        sock.send(JSON.stringify({ id: cmd.id, result: {} }));
      }
    });
  });

  const nlmInteractive = require('../../scripts/maintenance/nlm_interactive_auth.js');
  try {
    const ok = await nlmInteractive._ensureNotebookLmPageNavigated(port);
    assert.equal(ok, true);
    assert.ok(sentMethods.includes('Page.bringToFront'));
    assert.ok(sentMethods.includes('Page.navigate'));
  } finally {
    wss.close();
    server.close();
  }
});
