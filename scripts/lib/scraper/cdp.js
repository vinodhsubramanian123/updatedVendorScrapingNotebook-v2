'use strict';
/**
 * scripts/lib/cdp.js — Shared Chrome DevTools Protocol utilities
 *
 * Imported by all scraping scripts to avoid copy-paste drift and
 * inconsistent timeouts. Every caller gets the same robust
 * sendCommand, getOCATarget, getAnyPageTarget, connectWS, and sleep.
 */

const WebSocket = require('ws');
const http      = require('http');
const fs        = require('fs');
const path      = require('path');
const domExtract = require('./dom_extract.js');

const CDP_PORT = 9222;
const VENDOR_POLICIES_DIR = path.resolve(__dirname, '..', '..', 'config', 'vendors');
let _vendorPortalConfigCache = null;
const _runtimeVendorPortals = [];

function getDefaultCdpTimeout() {
  const parsed = Number(process.env.CDP_COMMAND_TIMEOUT_MS);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 90000;
}

let _nextMsgId = 1;

function getCdpPort() {
  const raw = process.env.OCA_CDP_PORT || process.env.CDP_PORT;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535 ? parsed : CDP_PORT;
}

/**
 * Transport-layer guard (INV-89) preventing direct URL navigation to HPE OCA SAML endpoints
 * or in-place reloads of active WebLogic OCA tabs.
 */
function assertSafeCdpNavigationGuard(ws, method, params = {}) {
  if (method === 'Page.navigate' && typeof params?.url === 'string') {
    const url = params.url.trim();
    if (/oca\.ext\.hpe\.com|oca\.hpe\.com|OCAInternalLogin|eServiceId=187402/i.test(url)) {
      const err = new Error(
        `[INV-89 HARD GUARD] Direct Page.navigate to "${url}" is strictly forbidden. ` +
        `HPE OCA (OCAInternalLogin) requires a live SAML POST handoff initiated by clicking the ` +
        `One Config Advanced Quick Link (#quick-links-807 a) on Partner Portal Tab 1 (https://partner.hpe.com/group/prp).`
      );
      err.code = 'INV89_FORBIDDEN_DIRECT_OCA_NAVIGATION';
      throw err;
    }
  }

  if (method === 'Page.reload' && ws?._isOcaTarget) {
    const err = new Error(
      `[INV-89 HARD GUARD] In-place Page.reload on an active HPE OCA tab is strictly forbidden because it destroys ` +
      `stateful WebLogic SAML session memory. Close the OCA tab and recover via Partner Portal Tab 1 (/group/prp).`
    );
    err.code = 'INV89_FORBIDDEN_OCA_RELOAD';
    throw err;
  }

  if (method === 'Runtime.evaluate' && typeof params?.expression === 'string') {
    const expr = params.expression;
    if (ws?._isOcaTarget && /\blocation\.reload\s*\(/i.test(expr)) {
      const err = new Error(
        `[INV-89 HARD GUARD] In-place location.reload() on an active HPE OCA tab is strictly forbidden. ` +
        `Close the OCA tab and recover via Partner Portal Tab 1 (/group/prp).`
      );
      err.code = 'INV89_FORBIDDEN_OCA_RELOAD';
      throw err;
    }
  }
}

function isAuthenticatedExternalOcaPage(tab) {
  const url = tab?.url || '';
  const title = tab?.title || '';
  if (!/oca\.(?:ext\.)?hpe\.com/i.test(url)) return false;
  if (/\/logout|login_error|session_expired/i.test(url)) return false;
  return !/OCAInternalLogin/i.test(url) || /External OCA|Hewlett Packard Enterprise/i.test(title);
}

function _loadVendorPortalConfigs() {
  if (_vendorPortalConfigCache) return [..._runtimeVendorPortals, ..._vendorPortalConfigCache];
  const loaded = [];
  try {
    if (fs.existsSync(VENDOR_POLICIES_DIR)) {
      for (const dir of fs.readdirSync(VENDOR_POLICIES_DIR)) {
        const policyPath = path.join(VENDOR_POLICIES_DIR, dir, 'policy.json');
        if (!fs.existsSync(policyPath)) continue;
        const parsed = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
        const pc = parsed?.portalConfig;
        if (!pc || (!pc.configuratorUrlPatterns?.length && !pc.loginUrlPatterns?.length)) continue;
        loaded.push({
          vendor: parsed.vendorId || dir.toUpperCase(),
          portalName: parsed.terminology?.portalName || `${parsed.vendorName || dir} Portal`,
          ...pc
        });
      }
    }
  } catch (_) {}
  _vendorPortalConfigCache = loaded;
  return [..._runtimeVendorPortals, ...loaded];
}

function registerCdpVendorPortal(config) {
  if (!config?.vendor) return;
  _runtimeVendorPortals.unshift(config);
}

function _urlMatchesAny(url, patterns = []) {
  const low = String(url || '').toLowerCase();
  return Array.isArray(patterns) && patterns.some(p => p && low.includes(String(p).toLowerCase()));
}

function _classifyNonHpePortalPages(pages, openPageCount) {
  const configs = _loadVendorPortalConfigs().filter(c => String(c.vendor || '').toUpperCase() !== 'HPE');
  for (const cfg of configs) {
    const readyTab = pages.find(t => _urlMatchesAny(t.url, cfg.configuratorUrlPatterns) && !_urlMatchesAny(t.url, cfg.staleSessionPatterns));
    if (readyTab) {
      return {
        status: 'READY', vendor: cfg.vendor, portalName: cfg.portalName,
        title: readyTab.title, url: readyTab.url,
        isSolutionRoot: _urlMatchesAny(readyTab.url, cfg.solutionRootPatterns), openPageCount
      };
    }
    const loginTab = pages.find(t => _urlMatchesAny(t.url, cfg.loginUrlPatterns));
    if (loginTab) {
      return {
        status: 'AUTHENTICATING', vendor: cfg.vendor, portalName: cfg.portalName,
        title: loginTab.title, url: loginTab.url, openPageCount
      };
    }
  }
  return null;
}

function classifyCdpPages(pages = []) {
  const pageList = Array.isArray(pages) ? pages : [];
  const openPageCount = pageList.length;
  const activeOcaPage = pageList.find(isAuthenticatedExternalOcaPage);
  if (activeOcaPage) {
    const isSolutionRoot = activeOcaPage.url.includes('extended_overview_components') || activeOcaPage.url.includes('alletra_5000_wizard');
    return { status: 'READY', vendor: 'HPE', portalName: 'One Config Advanced (OCA)', title: activeOcaPage.title, url: activeOcaPage.url, isSolutionRoot, openPageCount };
  }
  const staleOcaLogin = pageList.find(t => /OCAInternalLogin|\/logout|login_error|session_expired/i.test(t.url || ''));
  if (staleOcaLogin) {
    return {
      status: 'AUTHENTICATING', vendor: 'HPE', portalName: 'One Config Advanced (OCA)',
      staleSession: true, title: staleOcaLogin.title, url: staleOcaLogin.url, openPageCount,
      message: 'OCA session expired (OCAInternalLogin); recover via Partner Portal Tab 1'
    };
  }
  const loginPage = pageList.find(t => (t.url || '').includes('login.hpe.com') || (t.url || '').includes('partner.hpe.com'));
  if (loginPage) {
    return { status: 'AUTHENTICATING', vendor: 'HPE', portalName: 'HPE Partner Portal', title: loginPage.title, url: loginPage.url, openPageCount };
  }
  const nonHpe = _classifyNonHpePortalPages(pageList, openPageCount);
  if (nonHpe) return nonHpe;
  if (openPageCount === 0) {
    return {
      status: 'NAVIGATING', noOpenTabs: true, openPageCount: 0, url: null, activeTabUrl: null, vendor: null, portalName: null,
      message: 'Chrome CDP is running in background with 0 open tabs — open a vendor portal window'
    };
  }
  return {
    status: 'NAVIGATING', noOpenTabs: false, openPageCount,
    activeTabUrl: pageList[0]?.url || null, activeTabTitle: pageList[0]?.title || null,
    url: null, vendor: null, portalName: null, message: 'No registered vendor portal found in open tabs'
  };
}

function _buildCdpTimeoutContext(ws, method, params, timeoutMs) {
  const targetUrl = ws?._targetMeta?.url || null;
  const targetTitle = ws?._targetMeta?.title || null;
  const expr = typeof params?.expression === 'string' ? params.expression.replace(/\s+/g, ' ').trim().slice(0, 80) : null;
  const details = [targetUrl ? `url=${targetUrl}` : null, expr ? `expr=${expr}` : null].filter(Boolean).join(', ');
  const message = `CDP timeout (${timeoutMs} ms) waiting for: ${method}${details ? ` [${details}]` : ''}`;
  return { message, targetUrl, targetTitle, expressionPreview: expr };
}

function _recordCdpTimeoutEvent(method, timeoutMs, ctx) {
  try {
    require('../system/telemetry.js').recordSelfHealingEvent('CDP_COMMAND_TIMEOUT', {
      method,
      timeoutMs,
      targetUrl: ctx.targetUrl,
      targetTitle: ctx.targetTitle,
      expressionPreview: ctx.expressionPreview
    });
  } catch (_) {}
}

/**
 * Send one CDP command on an open WebSocket and await its response.
 * @param {WebSocket} ws
 * @param {string}    method  e.g. 'Runtime.evaluate'
 * @param {object}    [params]
 * @param {number}    [timeoutMs]
 * @returns {Promise<object>} result field from the CDP response
 */
function sendCommand(ws, method, params = {}, timeoutMs = getDefaultCdpTimeout()) {
  return new Promise((resolve, reject) => {
    try {
      assertSafeCdpNavigationGuard(ws, method, params);
    } catch (guardErr) {
      return reject(guardErr);
    }

    const id = _nextMsgId++;
    let timer = null;

    const cleanup = () => {
      ws.removeListener('message', handler);
      ws.removeListener('close', closeHandler);
      if (timer) clearTimeout(timer);
    };

    const handler = (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch (e) { console.warn('Caught suppressed error in cdp.js:', e);
return; }
      if (msg.id !== id) return;
      cleanup();
      if (msg.error) {
        reject(new Error(`CDP error [${method}]: ${JSON.stringify(msg.error)}`));
      } else if (msg.result?.exceptionDetails) {
        const detail = msg.result.exceptionDetails.exception?.description ||
                       msg.result.exceptionDetails.text ||
                       JSON.stringify(msg.result.exceptionDetails);
        reject(new Error(`CDP page evaluation failed [${method}]: ${detail}`));
      } else {
        resolve(msg.result);
      }
    };

    const closeHandler = () => {
      cleanup();
      reject(new Error(`WebSocket closed unexpectedly while waiting for CDP command: ${method}`));
    };

    ws.on('message', handler);
    ws.on('close', closeHandler);

    timer = setTimeout(() => {
      cleanup();
      const ctx = _buildCdpTimeoutContext(ws, method, params, timeoutMs);
      _recordCdpTimeoutEvent(method, timeoutMs, ctx);
      reject(new Error(ctx.message));
    }, timeoutMs);

    try {
      ws.send(JSON.stringify({ id, method, params }));
    } catch (err) {
      cleanup();
      reject(new Error(`Failed to send CDP command [${method}]: ${err.message}`));
    }
  });
}

function _isStaleOrLoggedOutTab(t) {
  const url = (t.url || '').toLowerCase();
  return url.includes('/logout') || url.includes('login_error') || url.includes('session_expired');
}

function _findOcaPageTarget(nonLocalPages) {
  return nonLocalPages.find(isAuthenticatedExternalOcaPage) || nonLocalPages.find(
    t => !_isStaleOrLoggedOutTab(t) && (
      (t.url && (t.url.includes('oca.ext.hpe.com') || t.url.includes('oca.hpe.com'))) ||
      (t.title && (t.title.includes('External OCA') || t.title.includes('Online Config') || (t.title.includes('OCA') && !t.title.includes('Engine'))))
    )
  );
}

/**
 * Find the active OCA browser tab.
 * Matches on URL (oca.ext.hpe.com) or page title containing 'OCA'.
 * Throws a detailed diagnostic error if no matching tab is open.
 */
function getOCATarget() {
  const cdpPort = getCdpPort();
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${cdpPort}/json`, (res) => {
      let data = '';
      res.on('data', c => (data += c));
      res.on('end', () => {
        try {
          const targets = JSON.parse(data);
          const pages   = targets.filter(t => t.type === 'page');

          // Primary match: active OCA configuration portal tab (must not be local dashboard or Seismic sales redirect)
          const nonLocalPages = pages.filter(t => !t.url?.includes('localhost') && !t.url?.includes('127.0.0.1') && !t.url?.includes('antigravity') && !t.url?.includes('seismic.com'));
          const ocaPage = _findOcaPageTarget(nonLocalPages);
          if (ocaPage) {
            ocaPage._isOcaTarget = true;
            ocaPage._targetMeta = { title: ocaPage.title, url: ocaPage.url };
            return resolve(ocaPage);
          }

          // Secondary diagnostic: check if HPE Partner Portal is open
          const partnerPage = pages.find(t => t.url && t.url.includes('partner.hpe.com') && !t.url.includes('seismic.com'));
          const openTabList = pages.map(t => `   - [${t.id}] ${t.title || 'Untitled'} (${t.url})`).join('\n');

          let errHelp = `No active HPE OCA page (oca.ext.hpe.com) found on CDP port ${cdpPort}.\n`;
          if (partnerPage) {
            errHelp += `💡 Found active HPE Partner Portal session at: ${partnerPage.url}\n` +
                       `   Please click through to the OCA / Configuration Application portal in your browser tab.\n`;
          } else {
            errHelp += `💡 Ensure you are logged into the HPE Partner Portal and have opened OCA in your browser.\n`;
          }
          errHelp += `Currently open browser page tabs (${pages.length}):\n${openTabList || '   (none)'}`;

          reject(new Error(errHelp));
        } catch (e) { reject(e); }
      });
    }).on('error', e =>
      reject(new Error(`Cannot reach CDP on port ${cdpPort}: ${e.message}\nEnsure Chrome / Antigravity browser is running with --remote-debugging-port=${cdpPort}`))
    );
  });
}

/**
 * Find the first non-Antigravity page target.
 * Used by the QuickSpecs PDF downloader to open a helper tab
 * without disturbing the active OCA session.
 */
function getAnyPageTarget() {
  const cdpPort = getCdpPort();
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${cdpPort}/json`, (res) => {
      let data = '';
      res.on('data', c => (data += c));
      res.on('end', () => {
        try {
          const targets = JSON.parse(data);
          const page = targets.find(
            t => t.type === 'page' && !t.url.includes('antigravity')
          );
          if (page) resolve(page);
          else reject(new Error(`No usable Chrome page target found on port ${cdpPort}`));
        } catch (e) { reject(e); }
      });
    }).on('error', e =>
      reject(new Error(`Cannot reach CDP on port ${cdpPort}: ${e.message}`))
    );
  });
}

/**
 * Open a WebSocket connection to the given CDP debugger URL.
 * Resolves with the open WebSocket instance.
 */
const openDebuggerSockets = new Set();

// A standalone scrape owns its debugger transports. Leave Chrome and its tabs open.
function disconnectDebuggerSockets() {
  try {
    for (const ws of openDebuggerSockets) {
      try {
        ws.terminate();
      } catch (_) {}
    }
  } finally {
    openDebuggerSockets.clear();
  }
}

async function connectWS(debuggerUrl, retries = 3, backoffMs = 1500) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await new Promise((resolve, reject) => {
        const ws = new WebSocket(debuggerUrl);
        const connectTimer = setTimeout(() => {
          try { ws.terminate(); } catch (_) { try { ws.close(); } catch (__) {} }
          reject(new Error(`WebSocket connection timeout (20000ms) to ${debuggerUrl}`));
        }, 20000);

        ws.once('open', () => {
          clearTimeout(connectTimer);
          openDebuggerSockets.add(ws);
          ws.once('close', () => openDebuggerSockets.delete(ws));
          resolve(ws);
        });
        ws.once('error', (err) => {
          clearTimeout(connectTimer);
          reject(err);
        });
      });
    } catch (err) {
      if (attempt === retries) throw err;
      await sleep(backoffMs * attempt);
    }
  }
}

/**
 * Automatically handle JS alert/confirm dialogs, permission requests, and DOM modal popups (WebLogic / legacy UI).
 */
async function ensureTabUnthrottled(ws) {
  if (!ws || ws.readyState !== 1) return false;
  try { await sendCommand(ws, 'Page.bringToFront', {}, 8000); } catch (_) {}
  try {
    await sendCommand(ws, 'Emulation.setFocusEmulationEnabled', { enabled: true }, 8000);
    return true;
  } catch (_) {
    return false;
  }
}

async function setupDialogAutoHandler(ws) {
  if (ws._dialogHandlerAttached) return;
  ws._dialogHandlerAttached = true;

  try {
    await ensureTabUnthrottled(ws);
    await sendCommand(ws, 'Page.enable');
    // Enable download behavior with clean naming to prevent GUID/numbered file naming and blocks
    try {
      const os = require('os');
      const path = require('path');
      const dlDir = path.join(os.homedir(), 'Downloads');
      try {
        await sendCommand(ws, 'Browser.setDownloadBehavior', {
          behavior: 'allow',
          downloadPath: dlDir,
          eventsEnabled: true
        });
      } catch {
        await sendCommand(ws, 'Page.setDownloadBehavior', {
          behavior: 'allow',
          downloadPath: dlDir
        });
      }
    } catch (_) { console.warn('Caught suppressed error in cdp.js download setup:', _); }

    ws.on('message', async (data) => {
      try {
        const msg = JSON.parse(data);
        if (msg.method === 'Page.javascriptDialogOpening') {
          console.log(`  ⚡ JS Dialog Intercepted: "${msg.params.message}" (${msg.params.type}) — Auto Accepting...`);
          await sendCommand(ws, 'Page.handleJavaScriptDialog', { accept: true });
        } else if (msg.method === 'Page.fileChooserOpened') {
          console.log('  ⚡ File Chooser Intercepted — Auto Bypassing...');
          await sendCommand(ws, 'Page.handleFileChooser', { action: 'cancel' });
        }
      } catch (err) {
        // Safe debug output
      }
    });
  } catch (err) {
    console.warn('  ⚠️ setupDialogAutoHandler advisory:', err.message);
  }
}

/**
 * Handle DOM session extension prompts, cookie banners, and modal proceed/confirm/allow buttons.
 */
async function dismissDOMModals(ws) {
  try {
    await sendCommand(ws, 'Runtime.evaluate', {
      expression: `(() => {
        // Handle session keep-alive or timeout prompts
        const sessionBtns = Array.from(document.querySelectorAll('button, a, input[type="button"], input[type="submit"]'))
          .filter(el => {
            const t = (el.innerText || el.value || '').trim().toLowerCase();
            return t.includes('continue session') || t.includes('stay logged in') || t.includes('extend session') || t.includes('resume current session') || t.includes('resume session');
          });
        sessionBtns.forEach(btn => btn.click());

        // Handle permission & notification popups / cookie consent banners (Allow, Accept All, Proceed, OK)
        const consentBtns = Array.from(document.querySelectorAll('#onetrust-accept-btn-handler, .cookie-accept, .cc-accept, .btn-allow, button[id*="allow"], button[class*="allow"], button[id*="accept"]'))
          .filter(el => el.offsetWidth > 0 && el.offsetHeight > 0);
        consentBtns.forEach(btn => btn.click());

        // Handle modal confirmation dialogs (Proceed / Continue / Confirm / OK / Allow) — ignoring Cancel / Delete
        const confirmBtns = Array.from(document.querySelectorAll('.modal-dialog button, .ui-dialog button, .dialog-button, .popup-button, .modal-footer button, #btnContinue, .btn-confirm'))
          .filter(el => {
            const t = (el.innerText || el.value || '').trim().toLowerCase();
            return (t === 'proceed' || t === 'continue' || t === 'ok' || t === 'yes' || t === 'confirm' || t === 'accept' || t === 'allow')
              && !t.includes('cancel') && !t.includes('delete') && !t.includes('remove');
          });
        confirmBtns.forEach(btn => btn.click());
      })()`
    });
  } catch (err) {
    // Non-fatal modal dismiss warning
  }
}

/**
 * Expand all sections and "Show More" checkboxes on active page.
 * Recursively reveals all hidden categories, additional processor/memory choices,
 * and column/date options (Show PLC dates, Show Obsolete Date, Show extra columns).
 */
async function expandSections(ws) {
  await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const visible = el => !!el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
      const expandAll = Array.from(document.querySelectorAll('a, button, span')).find(el => visible(el) && (el.innerText || '').trim() === 'Expand All');
      if (expandAll) {
        expandAll.click();
      } else {
        const accordionSelectors = [
          '.accordion_header.collapsed',
          '.section_header.collapsed',
          '.ui-accordion-header:not(.ui-state-active)',
          '.expander.collapsed',
          '.choice_header1.collapsed'
        ];
        document.querySelectorAll(accordionSelectors.join(', ')).forEach(el => {
          if (visible(el)) el.click();
        });
      }

      for (const id of ['show_extra_columns', 'show_dates', 'show_obsolete_date', 'show_price', 'show_cost']) {
        const el = document.getElementById(id);
        if (el && visible(el) && !el.classList.contains('active') && !el.checked) el.click();
      }

      const rec = document.querySelector('#view_recommended_only, [id*="recommended_only"]');
      if (rec && visible(rec) && rec.checked) rec.click();

      // INV-20: Trigger showmore inputs inside #extended_overview_menu (or visible on page) with both native events and jQuery change dispatch
      const menuRoot = document.getElementById('extended_overview_menu') || document;
      const inMenuOrVisible = el => {
        const label = el.id ? document.querySelector('label[for="' + el.id + '"]') : null;
        return (menuRoot !== document && menuRoot.contains(el)) || visible(el) || Boolean(label && visible(label));
      };
      const showmoreInputs = Array.from(document.querySelectorAll('input[type="checkbox"][id*="showmore"], input[id*="showmore"], [id*="show_more"]'));
      for (const el of showmoreInputs) {
        if (!el.checked && inMenuOrVisible(el)) {
          el.click();
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }

      if (typeof jQuery !== 'undefined') {
        try {
          jQuery('input[type="checkbox"][id*="showmore"]:not(:checked), input[id*="showmore"]:not(:checked)').filter(function () {
            return inMenuOrVisible(this);
          }).prop('checked', true).trigger('change');
        } catch (_) {}
      }
      // Expansion must not select hardware modes, service levels, or controls
      // in hidden tabs. Those invoke stale server widgets and mutate the BOM.
    })()`, returnByValue: true
  });
  await sleep(1500);
}


/**
 * Assert DOM expansion using adaptive scroll height thresholds.
 * Avoids false retries on compact storage UI wizards.
 */
async function assertExpansionThreshold(ws, initialHeight = 5000) {
  const res = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const scrollHeight = document.body.scrollHeight || 0;
      const targetThreshold = Math.min(15000, ${initialHeight} + 3000);
      return {
        scrollHeight,
        targetThreshold,
        isExpanded: scrollHeight >= targetThreshold || scrollHeight >= ${initialHeight} * 1.3
      };
    })()`,
    returnByValue: true
  });
  return (res && res.result) ? res.result.value : { isExpanded: true, scrollHeight: 15000 };
}

const SESSION_KEEPALIVE_RE = /your session is going to expire|resume current session/i;

function parseClicInspectionResult(raw = {}) {
  const rawModalText = String(raw.modalText || '').trim();
  const cleanModalText = SESSION_KEEPALIVE_RE.test(rawModalText) ? '' : rawModalText;
  const configStatus = raw.configStatus || 'UNKNOWN';
  const modalHasErrors = Boolean(
    cleanModalText && /\b(error|incompatible|unbuildable|required|missing|conflict|violation)\b/i.test(cleanModalText)
  );
  const hasErrors = Boolean(modalHasErrors || configStatus === 'UNBUILDABLE');
  const recommendedSkus = Array.from(new Set(cleanModalText.match(/\b([A-Z0-9]{3,8}-[A-Z0-9]{3,4}|[A-Z0-9]{6})\b/g) || []));
  const rootCause = cleanModalText
    ? cleanModalText.substring(0, 300)
    : (configStatus === 'UNBUILDABLE' ? 'OCA Config Status reported Unbuildable' : '');

  return {
    clicked: Boolean(raw.clicked),
    clickedLabel: raw.clickedLabel || null,
    configStatus,
    modalVisible: Boolean(raw.modalVisible && cleanModalText),
    hasErrors,
    errorText: cleanModalText,
    rootCause,
    recommendedSkus,
    durationMs: raw.durationMs ?? null
  };
}

/**
 * Trigger HPE OCA CLIC Check (Configuration Language & Inspection Engine Check)
 * and extract inspection error messages, root causes, and recommended direct SKU fixes.
 * @param {WebSocket} ws 
 * @param {'root' | 'component'} level 
 * @returns {Promise<object>} CLIC inspection results
 */
async function triggerClicCheck(ws, level = 'root') {
  const started = Date.now();
  await setupDialogAutoHandler(ws);
  await dismissDOMModals(ws);
  const clickRes = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const visible = el => Boolean(el && el.offsetWidth > 0 && el.offsetHeight > 0);
      const isExpandBtn = el => /expand all|collapse all/i.test(el.innerText || el.title || '');
      const selectors = [
        '#clic-button', '#clic_check', '.btn-clic', '#nav_clic', '[id*="clic_check"]', '[id*="clic-button"]',
        'button[title*="CLIC" i]', 'button[aria-label*="CLIC" i]', 'a[title*="CLIC" i]'
      ];
      let target = selectors.map(s => document.querySelector(s)).find(el => visible(el) && !isExpandBtn(el));
      if (!target) {
        target = Array.from(document.querySelectorAll('a, button')).find(el => {
          const text = (el.innerText || el.title || '').trim();
          return visible(el) && !isExpandBtn(el) && /^(?:view\\/resolve issues|clic(?: check)?|unbuildable)$/i.test(text);
        });
      }
      if (!target) return { clicked: false, clickedLabel: null, level: ${JSON.stringify(level)} };
      const clickedLabel = (target.innerText || target.title || target.id || '').trim() || null;
      target.click();
      return { clicked: true, clickedLabel, level: ${JSON.stringify(level)} };
    })()`,
    returnByValue: true
  });

  const { clicked, clickedLabel } = clickRes?.result?.value || {};
  if (clicked) {
    await waitForDOMPredicate(ws, `(() => {
      const busy = Array.from(document.querySelectorAll('.loading_div, .maui-loading-div, .toolbar_loading, .dqe-loading'))
        .some(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none');
      const modals = Array.from(document.querySelectorAll('.clic-error-modal, .ui-dialog, .modal-dialog, #clic_results'));
      const hasVisibleModal = modals.some(m => m.offsetWidth > 0 && m.offsetHeight > 0 && !/your session is going to expire|resume current session/i.test(m.innerText || ''));
      return !busy || hasVisibleModal;
    })()`, 25000, 500);
    await sleep(500);
    await dismissDOMModals(ws);
  }

  const domRes = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const headerText = (document.body?.innerText || '').slice(0, 1200);
      const configStatus = /Config Status\\s+Unbuildable/i.test(headerText)
        ? 'UNBUILDABLE'
        : (/Config Status\\s+Buildable/i.test(headerText) ? 'BUILDABLE' : 'UNKNOWN');
      const modals = Array.from(document.querySelectorAll('.clic-error-modal, .ui-dialog, .modal-dialog, #clic_results'))
        .filter(m => m.offsetWidth > 0 && m.offsetHeight > 0 && !/your session is going to expire|resume current session/i.test(m.innerText || ''));
      const modal = modals[0] || null;
      return { configStatus, modalVisible: Boolean(modal), modalText: modal ? (modal.innerText || '').trim() : '' };
    })()`,
    returnByValue: true
  });

  return parseClicInspectionResult({
    ...domRes?.result?.value,
    clicked,
    clickedLabel,
    durationMs: Date.now() - started
  });
}

/** Async sleep helper */
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * Dynamic DOM predicate poller over CDP WebSocket.
 * Replaces fixed blind sleeps by repeatedly evaluating a JavaScript expression
 * in the browser context until it returns truthy, or timeout expires.
 * @param {WebSocket} ws Connected CDP WebSocket
 * @param {string} expression JS expression that evaluates to truthy when condition is met
 * @param {number} [maxTimeoutMs=15000] Maximum duration to poll
 * @param {number} [intervalMs=500] Interval between checks
 * @returns {Promise<any>} Resolves with the truthy result value, or false on timeout
 */
async function waitForDOMPredicate(ws, expression, maxTimeoutMs = 30000, intervalMs = 500) {
  const start = Date.now();
  while (Date.now() - start < maxTimeoutMs) {
    try {
      const evalRes = await sendCommand(ws, 'Runtime.evaluate', {
        expression,
        returnByValue: true
      }, Math.min(Math.max(intervalMs * 4, 8000), 15000));
      const val = evalRes?.result?.value;
      if (val) return val;
    } catch (err) {
      // GAP-12 FIX: Distinguish fatal session/target errors from transient evaluation failures.
      // Fatal errors must rethrow immediately; polling them for maxTimeoutMs wastes time and
      // masks the real root cause (closed tab, dropped WebSocket, etc.).
      const msg = String(err?.message || '').toLowerCase();
      const isFatal = msg.includes('target closed') ||
                      msg.includes('session not found') ||
                      msg.includes('websocket is not open') ||
                      msg.includes('websocket closed') ||
                      msg.includes('connection refused') ||
                      msg.includes('epipe') ||
                      msg.includes('econnreset') ||
                      msg.includes('syntaxerror:') ||
                      msg.includes('referenceerror:');
      if (isFatal) throw err; // rethrow immediately — no point polling a dead session or broken JS expression
      // Transient eval errors (e.g. page still loading) — continue polling
    }

    await sleep(intervalMs);
  }
  return false;
}

function _inferRuleType(item, ruleText) {
  let inferredType = item.ruleType || item.type || 'UNCLASSIFIED_OBSERVATION';
  if (inferredType === 'UNCLASSIFIED_OBSERVATION') {
    if (/\b(requires?|must be selected|prerequisite|mandatory)\b/i.test(ruleText)) {
      return 'REQUIRED_DEPENDENCY';
    }
    if (/\b(conflicts?|mutually exclusive|cannot be mixed|incompatible|not supported with)\b/i.test(ruleText)) {
      return 'MUTUAL_EXCLUSION';
    }
  }
  return inferredType;
}

function _extractAffectedSkus(item, ruleText) {
  const affectedSkus = [];
  if (Array.isArray(item.affectedSkus)) affectedSkus.push(...item.affectedSkus);
  if (item.sku || item.partNumber || item.itemId) affectedSkus.push(item.sku || item.partNumber || item.itemId);
  const foundSkus = ruleText.match(/\b[A-Z0-9]{5,}-[A-Z0-9]{2,3}\b/g) || [];
  for (const s of foundSkus) {
    if (!affectedSkus.includes(s)) affectedSkus.push(s);
  }
  return affectedSkus;
}

function _extractSingleRuleItem(item, sourceUrl) {
  if (!item || typeof item !== 'object') return null;
  const ruleText = String(item.description || item.message || item.rule || item.text || '').trim();
  if (!ruleText || ruleText.length < 5) return null;

  const affectedSkus = _extractAffectedSkus(item, ruleText);
  const ruleType = _inferRuleType(item, ruleText);

  return {
    level: item.level || 'CHASSIS',
    ruleType,
    affectedSkus,
    constraint: item.constraint || ruleText,
    rule: ruleText,
    source: 'BACKEND_NETWORK_SNIFFER',
    sourceUrl: sourceUrl ? sourceUrl.split(/[?#]/)[0] : 'REST_API'
  };
}

function _extractItemDependencies(it) {
  const pn = it.partNumber || it.sku;
  if (!pn) return [];
  const rules = [];
  if (Array.isArray(it.exclusiveItems) && it.exclusiveItems.length > 0) {
    rules.push({
      level: 'CHASSIS',
      ruleType: 'MUTUAL_EXCLUSION',
      affectedSkus: [pn, ...it.exclusiveItems],
      constraint: `${pn} is mutually exclusive with ${it.exclusiveItems.join(', ')}`,
      rule: `${pn} conflicts with ${it.exclusiveItems.join(', ')}`,
      source: 'BACKEND_NETWORK_SNIFFER'
    });
  }
  if (Array.isArray(it.requiredItems) && it.requiredItems.length > 0) {
    rules.push({
      level: 'CHASSIS',
      ruleType: 'REQUIRED_DEPENDENCY',
      affectedSkus: [pn, ...it.requiredItems],
      constraint: `${pn} requires ${it.requiredItems.join(', ')}`,
      rule: `${pn} requires ${it.requiredItems.join(', ')}`,
      source: 'BACKEND_NETWORK_SNIFFER'
    });
  }
  return rules;
}

/**
 * Extract rules from captured WebLogic/CLIC network JSON payloads
 */
function extractRulesFromNetworkPayload(data, capturedRules, sourceUrl) {
  if (!data || typeof data !== 'object') return;

  const ruleArrays = [
    data.rules, data.ruleList, data.adviceList, data.messages, data.conflicts, data.validations
  ].filter(Array.isArray);

  for (const arr of ruleArrays) {
    for (const item of arr) {
      const rule = _extractSingleRuleItem(item, sourceUrl);
      if (rule) capturedRules.push(rule);
    }
  }

  if (Array.isArray(data.items)) {
    for (const it of data.items) {
      const depRules = _extractItemDependencies(it);
      for (const r of depRules) capturedRules.push(r);
    }
  }
}

function _isSnifferRuleEndpoint(url, mimeType) {
  const isRuleEndpoint = url.includes('/configurator/') ||
                         url.includes('/clic/') ||
                         url.includes('/rules/') ||
                         url.includes('/advice/') ||
                         url.includes('/solution/') ||
                         url.includes('/item/');
  const isJson = mimeType.includes('application/json') || mimeType.includes('text/x-json') || mimeType.includes('text/json');
  return isRuleEndpoint || isJson;
}

function _handleSnifferResponseReceived(msg, allowedHosts, responses) {
  const { requestId, response } = msg.params || {};
  const parsedUrl = new URL(response?.url || 'about:blank');
  if (!allowedHosts.has(parsedUrl.hostname)) return;
  const url = parsedUrl.pathname.toLowerCase();
  const mimeType = (response?.mimeType || '').toLowerCase();
  if (_isSnifferRuleEndpoint(url, mimeType)) {
    responses.set(requestId, response);
  }
}

function _handleSnifferNetworkMessage(msg, allowedHosts, responses, captureBody, pending, failures) {
  if (msg.method === 'Network.responseReceived') {
    _handleSnifferResponseReceived(msg, allowedHosts, responses);
  } else if (msg.method === 'Network.loadingFinished' && responses.has(msg.params?.requestId)) {
    const requestId = msg.params.requestId;
    const response = responses.get(requestId);
    responses.delete(requestId);
    const task = captureBody(requestId, response);
    pending.add(task);
    task.finally(() => pending.delete(task));
  } else if (msg.method === 'Network.loadingFailed' && responses.has(msg.params?.requestId)) {
    failures.push({ requestId: msg.params.requestId, reason: 'NETWORK_LOADING_FAILED' });
    responses.delete(msg.params.requestId);
  }
}

/**
 * Enables CDP Network tracking to sniff and capture backend REST/AJAX JSON payloads (configurator advice, rules, constraint matrices).
 * @param {WebSocket} ws
 * @param {object} [options]
 * @returns {Promise<{ getCapturedPayloads: Function, getCapturedRules: Function, detach: Function }>}
 */
async function setupNetworkSniffer(ws, options = {}) {
  try {
    await sendCommand(ws, 'Network.enable');
  } catch (e) {
    console.warn(`[WARN] [CDP_NETWORK] Could not enable Network domain: ${e.message}`);
    return {
      getCapturedPayloads: () => [],
      getCapturedRules: () => [],
      detach: async () => {}
    };
  }

  const capturedResponses = [];
  const capturedRules = [];
  const responses = new Map();
  const pending = new Set();
  const failures = [];
  const allowedHosts = new Set(options.allowedHosts || ['oca.ext.hpe.com']);
  const captureBody = async (requestId, response) => {
    try {
      const bodyRes = await sendCommand(ws, 'Network.getResponseBody', { requestId }, 8000);
      if (!bodyRes?.body) throw new Error('EMPTY_RESPONSE_BODY');
      const body = bodyRes.base64Encoded ? Buffer.from(bodyRes.body, 'base64').toString('utf8') : bodyRes.body;
      const bodyBytes = Buffer.byteLength(body);
      if (bodyBytes > 8 * 1024 * 1024) {
        // GAP-13 FIX: Emit a warning so operators know a large rule payload was dropped.
        // Previously this was silently added to the failures array with no console output.
        console.warn(`  ⚠️  [CDP_NETWORK_SNIFFER] Response too large (${(bodyBytes / 1024 / 1024).toFixed(1)} MB) — rule payload from ${response.url.split(/[?#]/)[0]} discarded. Consider streaming if this endpoint contains critical constraint data.`);
        throw new Error('RESPONSE_TOO_LARGE');
      }
      const parsed = JSON.parse(body);
      const url = response.url.split(/[?#]/)[0];
      capturedResponses.push({ url, status: response.status, timestamp: new Date().toISOString() });
      extractRulesFromNetworkPayload(parsed, capturedRules, url);
    } catch (error) {
      failures.push({ requestId, reason: error instanceof SyntaxError ? 'NON_JSON_RESPONSE' : error.message });
    }
  };

  const messageHandler = async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      _handleSnifferNetworkMessage(msg, allowedHosts, responses, captureBody, pending, failures);
    } catch (_) {}
  };

  ws.on('message', messageHandler);

  const detach = async () => {
    ws.removeListener('message', messageHandler);
    await Promise.allSettled(pending);
    try {
      await sendCommand(ws, 'Network.disable');
    } catch (_) {}
  };

  return {
    getCapturedPayloads: () => [...capturedResponses],
    getCapturedRules: () => [...capturedRules],
    flush: () => Promise.allSettled(pending),
    getCoverage: () => ({ capturedResponses: capturedResponses.length, pendingResponses: responses.size + pending.size, failures: [...failures], scope: 'OBSERVED_REQUESTS_ONLY' }),
    detach
  };
}

module.exports = {
  assertSafeCdpNavigationGuard,
  isAuthenticatedExternalOcaPage,
  classifyCdpPages,
  registerCdpVendorPortal,
  parseClicInspectionResult,
  sendCommand,
  getOCATarget,
  getAnyPageTarget,
  connectWS,
  disconnectDebuggerSockets,
  ensureTabUnthrottled,
  setupDialogAutoHandler,
  setupNetworkSniffer,
  dismissDOMModals,
  expandSections,
  assertExpansionThreshold,
  triggerClicCheck,
  sleep,
  waitForDOMPredicate,
  CDP_PORT,
  getCdpPort,
  getDefaultCdpTimeout,
  deriveTextFromTables: domExtract.deriveTextFromTables,
  extractHiddenElements: domExtract.extractHiddenElements,
  probeConditionalSkuVisibility: domExtract.probeConditionalSkuVisibility,
  extractUnavailableDomRules: (ws) => domExtract.extractUnavailableDomRules(ws, sendCommand),
  parseUnavailableDomRules: domExtract.parseUnavailableDomRules,
  extractChunkedText: (ws, chunkSize) => domExtract.extractChunkedText(ws, sendCommand, chunkSize),
  extractTablesAsRows: (ws, scopeSelector) => domExtract.extractTablesAsRows(ws, sendCommand, scopeSelector),
  extractSectionHeaders: (ws) => domExtract.extractSectionHeaders(ws, sendCommand)
};

