'use strict';
/**
 * scripts/maintenance/nlm_interactive_auth.js
 *
 * Automated NotebookLM Interactive Chrome & OpenClaw CDP Authentication Engine (INV-227).
 *
 * Solves:
 * 1. Windows Chrome child-process handoff bug in builtin `nlm login` launcher.
 * 2. Stale `SingletonLock` / `lockfile` traps in profile directories.
 * 3. Google "Browser or app may not be secure" bot detection during OAuth login.
 * 4. Zero-prompt credential refresh via `--provider openclaw --cdp-url http://127.0.0.1:18801`.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { spawn, execFileSync } = require('child_process');

const NLM_CDP_PORT = 18801;
const NLM_URL = 'https://notebooklm.google.com/';
const LOCK_NAMES = ['lockfile', 'SingletonLock', 'SingletonCookie', 'SingletonSocket'];
const LEGACY_MIGRATION_MARKER = '.nlm_legacy_migrated.json';
const LEGACY_SESSION_REL_PATHS = [
  'Local State',
  path.join('Default', 'Preferences'),
  path.join('Default', 'Secure Preferences'),
  path.join('Default', 'Account Web Data'),
  path.join('Default', 'Account Web Data-journal'),
  path.join('Default', 'Login Data'),
  path.join('Default', 'Login Data-journal'),
  path.join('Default', 'Login Data For Account'),
  path.join('Default', 'Login Data For Account-journal'),
  path.join('Default', 'Web Data'),
  path.join('Default', 'Web Data-journal'),
  path.join('Default', 'trusted_vault.pb'),
  path.join('Default', 'Network', 'Cookies'),
  path.join('Default', 'Network', 'Cookies-journal'),
  path.join('Default', 'Network', 'Device Bound Sessions'),
  path.join('Default', 'Network', 'Device Bound Sessions-journal'),
  path.join('Default', 'Network', 'Network Persistent State'),
  path.join('Default', 'Network', 'TransportSecurity'),
  path.join('Default', 'Network', 'Trust Tokens'),
  path.join('Default', 'Network', 'Trust Tokens-journal')
];

function getNlmProfileDir(profile = 'default') {
  if (process.env.NLM_PROFILE_DIR) {
    return process.env.NLM_PROFILE_DIR;
  }
  return path.join(os.homedir(), '.notebooklm-mcp-cli', 'chrome-profiles', profile);
}

function getLegacyNlmProfileDir() {
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(localAppData, 'NlmInteractiveChrome');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'NlmInteractiveChrome');
  }
  return path.join(os.homedir(), '.config', 'NlmInteractiveChrome');
}

function syncLegacyInteractiveProfile(targetProfileDir = getNlmProfileDir()) {
  if (typeof fs.copyFileSync !== 'function' || typeof fs.writeFileSync !== 'function') {
    return { migrated: false, reason: 'fs_readonly_mock' };
  }
  try {
    const legacyDir = getLegacyNlmProfileDir();
    if (!legacyDir || path.resolve(legacyDir) === path.resolve(targetProfileDir)) {
      return { migrated: false, reason: 'same_dir' };
    }
    const markerPath = path.join(targetProfileDir, LEGACY_MIGRATION_MARKER);
    if (fs.existsSync(markerPath)) {
      return { migrated: false, reason: 'already_migrated' };
    }
    const legacyCookies = path.join(legacyDir, 'Default', 'Network', 'Cookies');
    const legacyLocalState = path.join(legacyDir, 'Local State');
    if (!fs.existsSync(legacyCookies) || !fs.existsSync(legacyLocalState)) {
      return { migrated: false, reason: 'no_legacy_session' };
    }
    let copiedCount = 0;
    for (const relPath of LEGACY_SESSION_REL_PATHS) {
      const src = path.join(legacyDir, relPath);
      const dst = path.join(targetProfileDir, relPath);
      if (!fs.existsSync(src)) continue;
      const dstDir = path.dirname(dst);
      if (!fs.existsSync(dstDir) && typeof fs.mkdirSync === 'function') {
        fs.mkdirSync(dstDir, { recursive: true });
      }
      fs.copyFileSync(src, dst);
      copiedCount++;
    }
    fs.writeFileSync(
      markerPath,
      JSON.stringify({ migratedFrom: legacyDir, migratedAt: new Date().toISOString(), copiedCount }, null, 2),
      'utf8'
    );
    return { migrated: true, copiedCount };
  } catch (err) {
    return { migrated: false, error: err.message };
  }
}

function resolveListeningPid(port = NLM_CDP_PORT) {
  if (process.platform !== 'win32' || typeof execFileSync !== 'function') return null;
  try {
    const out = execFileSync('netstat.exe', ['-ano', '-p', 'tcp'], {
      encoding: 'utf-8',
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true
    });
    const re = new RegExp(`127\\.0\\.0\\.1:${Number(port)}\\s+\\S+\\s+LISTENING\\s+(\\d+)`, 'i');
    const match = out.match(re);
    const pid = match ? parseInt(match[1], 10) : null;
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch (_) {
    return null;
  }
}

function registerPortMapEntry(port = NLM_CDP_PORT, profile = 'default', explicitPid = null) {
  if (typeof fs.writeFileSync !== 'function' || typeof fs.readFileSync !== 'function') return false;
  try {
    const pid = explicitPid || resolveListeningPid(port);
    if (!pid) return false;
    const mapPath = path.join(os.homedir(), '.notebooklm-mcp-cli', 'chrome-port-map.json');
    const mapDir = path.dirname(mapPath);
    if (!fs.existsSync(mapDir) && typeof fs.mkdirSync === 'function') {
      fs.mkdirSync(mapDir, { recursive: true });
    }
    let current = {};
    if (fs.existsSync(mapPath)) {
      try {
        current = JSON.parse(fs.readFileSync(mapPath, 'utf8')) || {};
      } catch (_) {
        current = {};
      }
    }
    current[String(port)] = { profile, pid };
    fs.writeFileSync(mapPath, JSON.stringify(current), 'utf8');
    return true;
  } catch (_) {
    return false;
  }
}

function getExtendedPath() {
  const envPath = process.env.PATH || '';
  const homeBin = path.join(os.homedir(), '.local', 'bin');
  return [homeBin, envPath].filter(Boolean).join(path.delimiter);
}

function isCdpAlive(port = NLM_CDP_PORT) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    try {
      const req = http.get(`http://127.0.0.1:${port}/json/version`, (res) => {
        res.resume();
        done(res.statusCode === 200);
      });
      req.on('error', () => done(false));
      req.setTimeout(1200, () => {
        req.destroy();
        done(false);
      });
    } catch (_) {
      done(false);
    }
  });
}

function findChromeExecutable() {
  const home = os.homedir();
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const progFiles = process.env.PROGRAMFILES || 'C:\\Program Files';
  const progFilesX86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';

  const candidates = [
    path.join(progFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(progFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    path.join(home, 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'),
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    'google-chrome-stable',
    'google-chrome',
    'chromium',
    'chromium-browser',
    path.join(progFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(progFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
  ];

  for (const bin of candidates) {
    if (bin.includes('/') || bin.includes('\\')) {
      if (fs.existsSync(bin)) return bin;
    }
  }
  return process.platform === 'win32' ? 'chrome.exe' : 'google-chrome';
}

function removeLocksInDir(targetDir) {
  if (!fs.existsSync(targetDir)) return;
  for (const lock of LOCK_NAMES) {
    try {
      const p = path.join(targetDir, lock);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch (_) {}
  }
}

function cleanStaleProfileLocks(profileDir = getNlmProfileDir()) {
  removeLocksInDir(profileDir);
  const legacyDir = getLegacyNlmProfileDir();
  if (legacyDir) removeLocksInDir(legacyDir);
}

function spawnChromeDetached(chromeBin, chromeArgs) {
  if (process.platform === 'win32') {
    const quotedArgs = chromeArgs.map(a => a.includes(' ') ? `"${a}"` : a).join(' ');
    const fullCmd = `"${chromeBin}" ${quotedArgs}`;
    const wmiScript = `$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = '${fullCmd.replace(/'/g, "''")}' }; if ($r.ReturnValue -ne 0) { exit [int]$r.ReturnValue }`;
    const encodedScript = require('buffer').Buffer.from(wmiScript, 'utf16le').toString('base64');
    return spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodedScript], {
      stdio: 'ignore',
      windowsHide: true
    });
  }
  return spawn(chromeBin, chromeArgs, {
    detached: true,
    stdio: 'ignore',
    windowsHide: false
  });
}

function _isTransientNlmError(err) {
  const combined = `${err?.message || ''}\n${err?.stderr || ''}\n${err?.stdout || ''}`;
  return /ETIMEDOUT|timed out|network_error|Could not verify NotebookLM credentials|ECONNRESET|EAI_AGAIN|ENOTFOUND/i.test(combined);
}

function _readHttpJson(url, timeoutMs = 1500) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (!settled) { settled = true; resolve(val); }
    };
    try {
      const req = http.get(url, (res) => {
        let body = '';
        if (typeof res.on !== 'function') return done(null);
        res.on('data', chunk => { body += chunk; });
        res.on('end', () => {
          try { done(JSON.parse(body)); } catch (_) { done(null); }
        });
      });
      if (req && typeof req.on === 'function') req.on('error', () => done(null));
      if (req && typeof req.setTimeout === 'function') req.setTimeout(timeoutMs, () => { req.destroy?.(); done(null); });
    } catch (_) {
      done(null);
    }
  });
}

function _sendCdpCmd(ws, id, method, params = {}, timeoutMs = 2500) {
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      ws.removeListener('message', onMsg);
      reject(new Error(`CDP ${method} timeout`));
    }, timeoutMs);
    const onMsg = (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.id !== id) return;
        clearTimeout(timer);
        done = true;
        ws.removeListener('message', onMsg);
        resolve(msg.result);
      } catch (_) {}
    };
    ws.on('message', onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function _ensurePageTabActiveUrl(wsUrl, targetUrl = NLM_URL) {
  let WebSocket;
  try { WebSocket = require('ws'); } catch (_) { return false; }
  const ws = await new Promise((resolve, reject) => {
    const sock = new WebSocket(wsUrl);
    const timer = setTimeout(() => reject(new Error('WS connect timeout')), 2500);
    sock.once('open', () => { clearTimeout(timer); resolve(sock); });
    sock.once('error', (e) => { clearTimeout(timer); reject(e); });
  });
  let msgId = 1;
  try {
    const hrefRes = await _sendCdpCmd(ws, msgId++, 'Runtime.evaluate', { expression: 'location.href', returnByValue: true });
    const currentHref = String(hrefRes?.result?.value || '');
    if (currentHref && currentHref !== 'about:blank' && /notebook(?:lm)?\.google\.com|accounts\.google\.com/i.test(currentHref)) {
      return true;
    }
    await _sendCdpCmd(ws, msgId++, 'Page.enable', {});
    await _sendCdpCmd(ws, msgId++, 'Page.bringToFront', {});
    await _sendCdpCmd(ws, msgId++, 'Page.navigate', { url: targetUrl });
    for (let i = 0; i < 10; i++) {
      await new Promise(r => setTimeout(r, 400));
      const check = await _sendCdpCmd(ws, msgId++, 'Runtime.evaluate', { expression: 'location.href', returnByValue: true });
      const href = String(check?.result?.value || '');
      if (href && href !== 'about:blank') return true;
    }
    return false;
  } finally {
    try { ws.close(); } catch (_) {}
  }
}

async function _ensureNotebookLmPageNavigated(port = NLM_CDP_PORT) {
  try {
    const targets = await _readHttpJson(`http://127.0.0.1:${port}/json/list`, 1500);
    if (!Array.isArray(targets)) return false;
    const pages = targets.filter(t => t && t.type === 'page' && t.webSocketDebuggerUrl);
    const target = pages.find(t => /notebook(?:lm)?\.google\.com/i.test(t.url || '')) || pages[0];
    if (!target) return false;
    return await _ensurePageTabActiveUrl(target.webSocketDebuggerUrl, NLM_URL);
  } catch (_) {
    return false;
  }
}

async function ensureNlmChromeRunning(options = {}) {
  const port = options.port || NLM_CDP_PORT;
  const profile = options.profile || 'default';
  if (await isCdpAlive(port)) {
    registerPortMapEntry(port, profile);
    if (options.verifyPageNavigation !== false) await _ensureNotebookLmPageNavigated(port);
    return { ok: true, alreadyRunning: true, port };
  }

  const profileDir = options.profileDir || getNlmProfileDir(profile);
  // An unavailable CDP port does not prove that the profile is unused.
  // Let Chrome enforce profile ownership instead of deleting live locks.
  if (!fs.existsSync(profileDir) && typeof fs.mkdirSync === 'function') {
    fs.mkdirSync(profileDir, { recursive: true });
  }
  syncLegacyInteractiveProfile(profileDir);

  const chromeBin = findChromeExecutable();
  const chromeArgs = [
    `--user-data-dir=${profileDir}`,
    `--remote-debugging-port=${port}`,
    '--remote-allow-origins=*',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-features=CalculateNativeWinOcclusion',
    '--new-window',
    NLM_URL
  ];

  try {
    const proc = spawnChromeDetached(chromeBin, chromeArgs);
    let launchError = null;
    let exitCode = null;
    proc.once('error', (err) => { launchError = err; });
    proc.once('exit', (code) => { exitCode = code; });
    proc.unref();

    const start = Date.now();
    const timeoutMs = options.timeoutMs || 45000;
    while (Date.now() - start < timeoutMs) {
      await new Promise(r => setTimeout(r, 600));
      if (launchError) return { ok: false, error: launchError.message, port };
      if (exitCode !== null && exitCode !== 0) {
        return { ok: false, error: `Chrome process exited with code ${exitCode}`, port };
      }
      if (await isCdpAlive(port)) {
        registerPortMapEntry(port, profile);
        if (options.verifyPageNavigation !== false) await _ensureNotebookLmPageNavigated(port);
        return { ok: true, launched: true, port };
      }
    }
    return { ok: false, error: `Timed out waiting for Chrome CDP on port ${port} after ${timeoutMs}ms`, port };
  } catch (err) {
    return { ok: false, error: err.message, port };
  }
}

function parseCheckOutput(stdout) {
  const isValid = stdout.includes('Authentication valid');
  const notebooksMatch = stdout.match(/Notebooks found:\s*(\d+)/);
  const accountMatch = stdout.match(/Account:\s*([^\r\n]+)/);

  return {
    valid: isValid,
    status: isValid ? 'VALID' : 'INVALID',
    account: accountMatch ? accountMatch[1].trim() : 'unknown',
    notebooksFound: notebooksMatch ? parseInt(notebooksMatch[1], 10) : null,
    rawOutput: stdout.trim()
  };
}

function verifyNlmCheck(extendedPath, profile = 'default') {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const checkStdout = execFileSync('nlm', ['login', '--profile', profile, '--check'], {
        encoding: 'utf-8',
        timeout: 65000,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, PATH: extendedPath }
      });
      return parseCheckOutput(checkStdout);
    } catch (err) {
      if (attempt === 0 && _isTransientNlmError(err)) continue;
      const detail = String(err.stderr || err.stdout || err.message || '').trim();
      return { valid: false, status: 'CHECK_FAILED', error: detail };
    }
  }
  return { valid: false, status: 'CHECK_FAILED', error: 'Exceeded NLM check attempts' };
}

function _execOpenClawLogin(profile, port, extendedPath, includeStorageFlag) {
  const loginArgs = [
    'login',
    '--profile', profile,
    '--provider', 'openclaw',
    '--cdp-url', `http://127.0.0.1:${port}`,
    ...(includeStorageFlag ? ['--storage', 'file'] : []),
    '--force'
  ];
  return execFileSync('nlm', loginArgs, {
    encoding: 'utf-8',
    timeout: 120000,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PATH: extendedPath }
  });
}

async function loginViaOpenClaw(options = {}) {
  const port = options.port || NLM_CDP_PORT;
  const profile = options.profile || 'default';
  const extendedPath = getExtendedPath();

  const chromeRes = await ensureNlmChromeRunning({ port, profile });
  if (!chromeRes.ok) {
    return {
      ok: false,
      status: 'CHROME_LAUNCH_FAILED',
      error: chromeRes.error || `Failed to start interactive Chrome browser on port ${port}`
    };
  }
  registerPortMapEntry(port, profile);

  try {
    try {
      _execOpenClawLogin(profile, port, extendedPath, true);
    } catch (firstErr) {
      const msg = `${firstErr.stderr || ''}\n${firstErr.stdout || ''}\n${firstErr.message || ''}`;
      if (/--storage only applies to new profiles/i.test(msg)) {
        _execOpenClawLogin(profile, port, extendedPath, false);
      } else {
        throw firstErr;
      }
    }
  } catch (err) {
    const detail = String(err.stderr || err.stdout || err.message || '').trim();
    return {
      ok: false,
      status: 'LOGIN_EXTRACTION_FAILED',
      error: detail,
      hint: 'Ensure you are signed into Google NotebookLM in the Chrome window on port 18801.'
    };
  }

  const checkRes = verifyNlmCheck(extendedPath, profile);
  return {
    ok: checkRes.valid,
    ...checkRes
  };
}

async function healNlmAuth(options = {}) {
  const force = options.force === true;
  const profile = options.profile || 'default';
  const port = options.port || NLM_CDP_PORT;
  const extendedPath = getExtendedPath();

  if (await isCdpAlive(port)) {
    registerPortMapEntry(port, profile);
  }

  if (!force) {
    const checkRes = verifyNlmCheck(extendedPath, profile);
    if (checkRes.valid) {
      return {
        ok: true,
        ...checkRes,
        status: 'ALREADY_VALID'
      };
    }
  }

  return await loginViaOpenClaw(options);
}

async function main() {
  const asJson = process.argv.includes('--json');
  const openOnly = process.argv.includes('--open-only');
  const force = process.argv.includes('--force');
  const profileIdx = process.argv.indexOf('--profile');
  const profile = profileIdx !== -1 && process.argv[profileIdx + 1] ? process.argv[profileIdx + 1] : 'default';

  if (openOnly) {
    const res = await ensureNlmChromeRunning({ profile });
    if (asJson) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(res.ok ? `✓ Chrome running on port ${res.port}` : `✗ Failed: ${res.error}`);
    }
    process.exit(res.ok ? 0 : 1);
  }

  const result = await healNlmAuth({ force, profile });

  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  }

  if (result.ok) {
    console.log('\x1b[32m✓ NotebookLM Authentication is VALID and HEALTHY\x1b[0m');
    console.log(`  Account:   ${result.account}`);
    console.log(`  Notebooks: ${result.notebooksFound !== null ? result.notebooksFound : 'available'}`);
    console.log(`  Status:    ${result.status}`);
    console.log('  Mode:      OpenClaw External CDP (Port 18801)');
    process.exit(0);
  } else {
    console.error('\x1b[31m✗ NotebookLM Authentication could not be completed\x1b[0m');
    if (result.error) console.error(`  Error: ${result.error}`);
    if (result.hint) console.error(`  Hint:  ${result.hint}`);
    console.error('\nTo sign in manually:');
    console.error('  1. Look at the Google Chrome window opened to https://notebooklm.google.com/');
    console.error('  2. Complete your Google Sign-In with your credentials');
    console.error('  3. Run: npm run auth:nlm:heal\n');
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Fatal error in nlm_interactive_auth:', err);
    process.exit(1);
  });
}

module.exports = {
  NLM_CDP_PORT,
  getNlmProfileDir,
  getLegacyNlmProfileDir,
  syncLegacyInteractiveProfile,
  registerPortMapEntry,
  isCdpAlive,
  findChromeExecutable,
  cleanStaleProfileLocks,
  ensureNlmChromeRunning,
  loginViaOpenClaw,
  healNlmAuth,
  verifyNlmCheck,
  _ensureNotebookLmPageNavigated,
  _isTransientNlmError
};
