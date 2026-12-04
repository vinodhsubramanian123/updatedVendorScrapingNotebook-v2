'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const WebSocket = require('ws');
const { navigateToOCAChassis } = require('../../scripts/lib/scraper/navigate_oca.js');
const cdp = require('../../scripts/lib/scraper/cdp.js');

// Save original methods
const originalHttpGet = http.get;
const originalSetTimeout = global.setTimeout;
const originalFetch = global.fetch;

let mockTargets = [];
let activeConnections = [];

function setupMocks() {
  global.fetch = async function(url, options = {}) {
    const urlStr = String(url);
    if (urlStr.includes('9222/json')) {
      if (urlStr.includes('/json/new?')) {
        const targetUrl = decodeURIComponent(urlStr.split('/json/new?')[1] || '');
        const newTarget = {
          type: 'page',
          id: `tab-${Date.now()}`,
          url: targetUrl,
          title: 'Partner Home',
          webSocketDebuggerUrl: 'ws://localhost:18999'
        };
        return { ok: true, status: 200, json: async () => newTarget, text: async () => JSON.stringify(newTarget) };
      }
      return { ok: true, status: 200, json: async () => mockTargets, text: async () => JSON.stringify(mockTargets) };
    }
    if (typeof originalFetch === 'function') {
      return originalFetch(url, options);
    }
    return { ok: true, status: 200 };
  };

  global.setTimeout = (fn, ms) => {
    if (ms === 3000 || ms === 6000 || ms === 5000) {
      return originalSetTimeout(fn, 1);
    }
    return originalSetTimeout(fn, ms);
  };

  http.get = function(url, cb) {
    if (typeof url === 'string' && url.includes('9222/json')) {
      const res = new (require('events').EventEmitter)();
      res.statusCode = 200;
      res.resume = function() {};
      const req = new (require('events').EventEmitter)();
      req.setTimeout = function() { return req; };
      req.destroy = function() {};

      originalSetTimeout(() => {
        if (url.includes('/json/close/')) {
          const parts = url.split('/json/close/');
          const targetId = decodeURIComponent(parts[1] || '');
          if (targetId) {
            mockTargets = mockTargets.filter(t => t.id !== targetId);
          }
        }
        if (cb) cb(res);
        res.emit('data', JSON.stringify(mockTargets));
        res.emit('end');
      }, 1);
      return req;
    }
    return originalHttpGet(url, cb);
  };
}

function restoreMocks() {
  http.get = originalHttpGet;
  global.setTimeout = originalSetTimeout;
  global.fetch = originalFetch;
}

function getMockEvaluateValue(expr, query = 'DL380 Gen12') {
  if (expr.includes('isLoggedOut')) {
    const isStalePresent = mockTargets.some(t => t.id === 'stale-logged-out-oca');
    return {
      hasMenu: !isStalePresent,
      isLoggedOut: isStalePresent,
      hasException: false,
      pageText: isStalePresent ? 'You are logged out successfully!' : `HPE ProLiant ${query}`
    };
  }
  if (expr.includes('candidates') || expr.includes('dqe_ai_mode_trigger') || expr.includes('selectNavTreeOption')) {
    return {
      candidates: [
        {
          sku: 'P73282-B21',
          text: `HPE ProLiant Compute ${query} SFF NC Configure-to-order Server`,
          isCto: true,
          isBto: false,
          isTaa: false,
          isGta: false,
          type: 'card',
          cardSelector: '.card',
          listPriceUsd: 1200
        }
      ]
    };
  }
  if (expr.includes('isConfigPage') || expr.includes('summary_property_summary_name')) {
    return { isConfigPage: true };
  }
  if (expr.includes('oktaEmailInput') || expr.includes('password-sign-in')) {
    return false;
  }
  if (expr.toLowerCase().includes('one config advanced') || expr.includes('187402') || expr.includes('ocaLink')) {
    return { clicked: true, text: 'One Config Advanced', launched: true };
  }
  return true;
}

test('CDP Navigator Resilience Test Suite', async (t) => {
  setupMocks();
  let wss = null;

  t.after(() => {
    if (wss) {
      activeConnections.forEach(ws => {
        try { ws.close(); } catch (_) {}
      });
      try { wss.close(); } catch (_) {}
    }
    restoreMocks();
  });

  wss = new WebSocket.Server({ port: 18999 });

  await t.test('A slow OCA tab stays open alongside a QuickSpecs tab', async () => {
    activeConnections = [];
    wss.removeAllListeners('connection');
    wss.on('connection', ws => {
      activeConnections.push(ws);
      // Keep the socket open while Runtime.evaluate times out.
    });
    mockTargets = [
      { type: 'page', id: 'quickspecs', url: 'https://www.hpe.com/psnow/doc/a50006984enw', title: 'QuickSpecs' },
      { type: 'page', id: 'working-oca', url: 'https://oca.ext.hpe.com/oca/config', title: 'External OCA', webSocketDebuggerUrl: 'ws://localhost:18999' },
      { type: 'page', id: 'portal', url: 'https://partner.hpe.com/group/prp', title: 'Partner Portal' }
    ];
    const previous = global.setTimeout;
    global.setTimeout = (fn, ms) => previous(fn, ms >= 45000 ? 10 : ms);
    try {
      await assert.rejects(navigateToOCAChassis('DL360 Gen12'), { code: 'OCA_RESPONSE_TIMEOUT' });
      assert.deepEqual(mockTargets.map(tab => tab.id), ['quickspecs', 'working-oca', 'portal']);
    } finally {
      global.setTimeout = previous;
      for (const ws of activeConnections) ws.close();
    }
  });

  await t.test('Test 1: Testing >10s timeout recovery (Login polling)', async () => {
    activeConnections = [];
    wss.removeAllListeners('connection');
    wss.on('connection', ws => {
      activeConnections.push(ws);
      ws.on('message', msg => {
        const req = JSON.parse(msg);
        if (req.method === 'Runtime.evaluate') {
          ws.send(JSON.stringify({
            id: req.id,
            result: { result: { value: getMockEvaluateValue(req.params?.expression || '', 'DL380') } }
          }));
        } else {
          ws.send(JSON.stringify({ id: req.id, result: {} }));
        }
      });
      ws.on('close', () => {
        activeConnections = activeConnections.filter(c => c !== ws);
      });
    });

    mockTargets = [
      {
        type: 'page',
        id: 'new-tab-page',
        url: 'chrome://newtab/',
        title: 'New Tab',
        webSocketDebuggerUrl: 'ws://localhost:18999'
      }
    ];

    let pollCount = 0;
    const pollingSetTimeout = global.setTimeout;
    global.setTimeout = (fn, ms) => {
      if (ms === 3000) {
        pollCount++;
        if (pollCount === 5) {
          mockTargets = [
            {
              type: 'page',
              id: 'partner-page',
              url: 'https://partner.hpe.com/home',
              title: 'Partner Home',
              webSocketDebuggerUrl: 'ws://localhost:18999'
            },
            {
              type: 'page',
              id: 'oca-page',
              url: 'https://oca.ext.hpe.com',
              title: 'OCA Menu',
              webSocketDebuggerUrl: 'ws://localhost:18999'
            }
          ];
        }
      }
      return pollingSetTimeout(fn, ms);
    };

    const res = await navigateToOCAChassis('DL380', {});
    assert.strictEqual(res.status, 'READY_AT_MENU_TAB');
    assert.ok(pollCount >= 5, 'Should have polled at least 5 times');
    global.setTimeout = pollingSetTimeout;
  });

  await t.test('Test 2: Testing Partner Portal navigation to OCA tool launch', async () => {
    mockTargets = [
      {
        type: 'page',
        id: 'partner-home-page',
        url: 'https://partner.hpe.com/home',
        title: 'Partner Home',
        webSocketDebuggerUrl: 'ws://localhost:18999'
      }
    ];

    let launchCalled = false;
    wss.removeAllListeners('connection');

    wss.on('connection', ws => {
      activeConnections.push(ws);
      ws.on('message', msg => {
        const req = JSON.parse(msg);
        if (req.method === 'Runtime.evaluate') {
          const expr = req.params?.expression || '';
          if (expr.includes('oktaEmailInput') || expr.includes('password-sign-in')) {
            ws.send(JSON.stringify({ id: req.id, result: { result: { value: false } } }));
          } else if (expr.toLowerCase().includes('one config advanced') || expr.includes('187402') || expr.includes('ocaLink')) {
            launchCalled = true;
            mockTargets.unshift({
              type: 'page',
              id: 'new-oca-page',
              url: 'https://oca.ext.hpe.com',
              title: 'OCA Menu',
              webSocketDebuggerUrl: 'ws://localhost:18999'
            });
            ws.send(JSON.stringify({ id: req.id, result: { result: { value: { clicked: true, text: 'One Config Advanced', launched: true } } } }));
          } else {
            ws.send(JSON.stringify({
              id: req.id,
              result: { result: { value: getMockEvaluateValue(expr, 'Alletra 9000') } }
            }));
          }
        } else {
          ws.send(JSON.stringify({ id: req.id, result: {} }));
        }
      });
      ws.on('close', () => {
        activeConnections = activeConnections.filter(c => c !== ws);
      });
    });

    const res2 = await navigateToOCAChassis('Alletra 9000', {});
    assert.strictEqual(res2.status, 'READY_AT_MENU_TAB');
    assert.strictEqual(launchCalled, true, 'Launch evaluate command should have been called on Partner Portal');
  });

  await t.test('Test 3: Graceful WebSocket reconnect when CDP port drops temporarily', async () => {
    let flackyWss = null;
    let successfulConnection = false;
    try {
      let mockServerStarted = false;
      originalSetTimeout(() => {
        mockServerStarted = true;
        flackyWss = new WebSocket.Server({ port: 9225 });
        flackyWss.on('connection', () => {
          successfulConnection = true;
        });
      }, 50);

      const flackyWs = await cdp.connectWS('ws://localhost:9225', 5, 20);
      assert.strictEqual(successfulConnection, true, 'Should have reconnected successfully');
      assert.strictEqual(mockServerStarted, true, 'Server should have started after initial failures');
      flackyWs.close();
    } finally {
      if (flackyWss) {
        try { flackyWss.close(); } catch (_) {}
      }
    }
  });

  await t.test('Test 4: Testing automatic closure of logged-out OCAInternalLogin tab and recovery', async () => {
    let freshTabSpawned = false;

    mockTargets = [
      {
        type: 'page',
        id: 'stale-logged-out-oca',
        url: 'https://oca.ext.hpe.com/oca/OCAInternalLogin',
        title: 'External OCA | Hewlett Packard Enterprise',
        webSocketDebuggerUrl: 'ws://localhost:18999'
      },
      {
        type: 'page',
        id: 'partner-home-page',
        url: 'https://partner.hpe.com/home',
        title: 'Partner Home',
        webSocketDebuggerUrl: 'ws://localhost:18999'
      }
    ];

    wss.removeAllListeners('connection');
    wss.on('connection', ws => {
      activeConnections.push(ws);
      ws.on('message', msg => {
        const req = JSON.parse(msg);
        if (req.method === 'Page.reload') {
          ws.send(JSON.stringify({ id: req.id, result: {} }));
        } else if (req.method === 'Runtime.evaluate') {
          const expr = req.params?.expression || '';
          if (expr.includes('isLoggedOut')) {
            const isStalePresent = mockTargets.some(t => t.id === 'stale-logged-out-oca');
            ws.send(JSON.stringify({
              id: req.id,
              result: {
                result: {
                  value: {
                    hasMenu: !isStalePresent,
                    isLoggedOut: isStalePresent,
                    hasException: false,
                    pageText: isStalePresent ? 'You are logged out successfully!' : 'HPE ProLiant DL380 Gen12'
                  }
                }
              }
            }));
          } else if (expr.includes('oktaEmailInput') || expr.includes('password-sign-in')) {
            ws.send(JSON.stringify({ id: req.id, result: { result: { value: false } } }));
          } else if (expr.toLowerCase().includes('one config advanced') || expr.includes('187402') || expr.includes('ocaLink')) {
            freshTabSpawned = true;
            mockTargets.unshift({
              type: 'page',
              id: 'fresh-recovered-oca',
              url: 'https://oca.ext.hpe.com/dqe',
              title: 'OCA Menu',
              webSocketDebuggerUrl: 'ws://localhost:18999'
            });
            ws.send(JSON.stringify({ id: req.id, result: { result: { value: { clicked: true, text: 'One Config Advanced', launched: true } } } }));
          } else {
            ws.send(JSON.stringify({
              id: req.id,
              result: { result: { value: getMockEvaluateValue(expr, 'DL380 Gen12') } }
            }));
          }
        } else {
          ws.send(JSON.stringify({ id: req.id, result: {} }));
        }
      });
      ws.on('close', () => {
        activeConnections = activeConnections.filter(c => c !== ws);
      });
    });

    const res4 = await navigateToOCAChassis('DL380 Gen12', {});
    assert.strictEqual(res4.status, 'READY_AT_MENU_TAB');
    assert.strictEqual(mockTargets.some(t => t.id === 'stale-logged-out-oca'), false, 'Logged out tab should have been closed via CDP /json/close');
    assert.strictEqual(freshTabSpawned, true, 'Fresh session should have been triggered from Tab 1 Quick Links');
  });

  await t.test('Test 5: INV-89 Hard Guard blocks direct Page.navigate to OCAInternalLogin and in-place Page.reload on OCA tabs', async () => {
    const fakeOcaWs = { _isOcaTarget: true };
    await assert.rejects(
      cdp.sendCommand(fakeOcaWs, 'Page.navigate', { url: 'https://oca.ext.hpe.com/oca/OCAInternalLogin' }),
      /INV-89 HARD GUARD.*Direct Page\.navigate.*strictly forbidden/
    );
    await assert.rejects(
      cdp.sendCommand(fakeOcaWs, 'Page.navigate', { url: 'https://partner.hpe.com/group/prp/tools-catalog?eServiceId=187402' }),
      /INV-89 HARD GUARD.*Direct Page\.navigate.*strictly forbidden/
    );
    await assert.rejects(
      cdp.sendCommand(fakeOcaWs, 'Page.reload', {}),
      /INV-89 HARD GUARD.*In-place Page\.reload.*strictly forbidden/
    );
    await assert.rejects(
      cdp.sendCommand(fakeOcaWs, 'Runtime.evaluate', { expression: 'window.location.reload()' }),
      /INV-89 HARD GUARD.*In-place location\.reload\(\).*strictly forbidden/
    );
  });

  await t.test('Test 6: Multi-pillar preflight product/notebook verification and vendor session policies', async () => {
    const { verifyTargetProductAndNotebookConfig } = require('../../scripts/lib/scraper/scraping_preflight_gate.js');
    const { getVendorPortalPolicy } = require('../../scripts/lib/scraper/vendor_portal_router.js');

    const serverCheck = verifyTargetProductAndNotebookConfig('DL380a Gen12');
    assert.strictEqual(serverCheck.productId, 'DL380a_Gen12');
    assert.ok(serverCheck.requiredSheetsCount > 0);
    assert.ok(serverCheck.notebookId.length > 10);

    const storageCheck = verifyTargetProductAndNotebookConfig('Alletra_Storage_System');
    assert.strictEqual(storageCheck.productId, 'Alletra_Storage_System');
    assert.ok(storageCheck.notebookId.length > 10);

    const sanCheck = verifyTargetProductAndNotebookConfig('SN3600B_FC');
    assert.strictEqual(sanCheck.productId, 'SN3600B_FC');
    assert.ok(sanCheck.notebookId.length > 10);

    const hpePolicy = getVendorPortalPolicy('HPE');
    assert.strictEqual(hpePolicy.allowInPlaceReload, false);
    assert.strictEqual(hpePolicy.anchorTabUrl, 'https://partner.hpe.com/group/prp');
    assert.ok(hpePolicy.forbiddenDirectNavigatePatterns.includes('OCAInternalLogin'));
  });

  await t.test('Test 7: Distinguishing benign modals and transient loading overlays from fatal WebLogic exceptions across document trees', async () => {
    // Pure function simulation of the evaluate logic in checkActiveMenuTab and _verifyConfigWorkspaceReady
    function evaluateDocumentTreeState(mockDoc) {
      const documents = [mockDoc];
      if (Array.isArray(mockDoc.iframes)) {
        mockDoc.iframes.forEach(f => {
          if (f.contentDocument && !documents.includes(f.contentDocument)) {
            documents.push(f.contentDocument);
          }
        });
      }

      const visible = el => Boolean(el && el.visible !== false);

      const isLoading = documents.some(doc =>
        (doc.elements || []).some(el =>
          visible(el) && ['loading_div', 'maui-loading-div', 'toolbar_loading', 'dqe-loading'].some(cls => (el.className || '').includes(cls))
        )
      );

      let exceptionBox = null;
      for (const doc of documents) {
        const found = (doc.elements || []).find(el =>
          visible(el) &&
          ['ui-dialog', 'modal', 'modal-error', 'dqe-error', 'exception-dialog'].some(cls => (el.className || '').includes(cls)) &&
          /an unexpected error|encountered a problem|exception occurred|internal server error|weblogic bridge message/i.test(el.innerText || '')
        );
        if (found) { exceptionBox = found; break; }
      }

      const hasException = Boolean(exceptionBox);
      const hasMenu = documents.some(doc =>
        (doc.elements || []).some(el =>
          el.id === 'extended_overview_menu' ||
          (el.className || '').includes('menu_label') ||
          ['Menu', 'Components', 'Summary', 'BOM'].includes((el.innerText || '').trim())
        )
      );

      return { isLoading, hasException, hasMenu };
    }

    // Case A: Benign advisory modal (CLIC advice) + transient loading spinner inside an iframe
    const benignTree = {
      elements: [
        { id: 'extended_overview_menu', className: 'menu_label', innerText: 'Menu', visible: true }
      ],
      iframes: [
        {
          contentDocument: {
            elements: [
              { className: 'loading_div', visible: true, innerText: 'Loading choices...' },
              { className: 'ui-dialog clic-advice-modal', visible: true, innerText: 'CLIC Advice: Slot 3 requires high performance fan kit.' }
            ]
          }
        }
      ]
    };

    const benignState = evaluateDocumentTreeState(benignTree);
    assert.strictEqual(benignState.isLoading, true, 'Transient loading spinner must be detected as isLoading');
    assert.strictEqual(benignState.hasException, false, 'Benign CLIC advice must NOT be classified as fatal exception');
    assert.strictEqual(benignState.hasMenu, true, 'Menu presence must be detected across document tree');

    // Case B: Fatal WebLogic bridge exception inside an iframe
    const fatalTree = {
      elements: [],
      iframes: [
        {
          contentDocument: {
            elements: [
              {
                className: 'ui-dialog modal-error exception-dialog',
                visible: true,
                innerText: 'WebLogic Bridge Message: The connection was dropped due to an unexpected error.'
              }
            ]
          }
        }
      ]
    };

    const fatalState = evaluateDocumentTreeState(fatalTree);
    assert.strictEqual(fatalState.hasException, true, 'WebLogic bridge error must be accurately detected as fatal exception');
  });

  await t.test('Test 8: waitForDOMPredicate fails loudly on SyntaxError instead of silently polling or returning false', async () => {
    wss.removeAllListeners('connection');
    let evalCalls = 0;
    wss.on('connection', ws => {
      activeConnections.push(ws);
      ws.on('message', msg => {
        const req = JSON.parse(msg);
        if (req.method === 'Runtime.evaluate') {
          evalCalls++;
          ws.send(JSON.stringify({
            id: req.id,
            result: {
              exceptionDetails: {
                text: 'Uncaught',
                exception: { description: 'SyntaxError: missing ) after argument list' }
              }
            }
          }));
        } else {
          ws.send(JSON.stringify({ id: req.id, result: {} }));
        }
      });
      ws.on('close', () => {
        activeConnections = activeConnections.filter(c => c !== ws);
      });
    });

    const ws = await cdp.connectWS('ws://localhost:18999');
    try {
      await assert.rejects(
        () => cdp.waitForDOMPredicate(ws, 'bad(expr', 2000, 50),
        /SyntaxError: missing \) after argument list/
      );
      assert.strictEqual(evalCalls, 1, 'SyntaxError must abort on first attempt without polling to timeout');
    } finally {
      ws.close();
    }
  });

  await t.test('Test 9: buildSelectAndClickExpression skips redundant XHR relock when ready and defers Customize click', () => {
    const { buildSelectAndClickExpression } = require('../../scripts/lib/scraper/navigate_oca.js');
    const expr = buildSelectAndClickExpression({
      type: 'dropdown-option',
      optionValue: 'arcusSolwizard',
      sku: 'B10000',
      cardSelector: '[data-cand-idx="1"]'
    });
    assert.match(expr, /alreadyReady/, 'Must check alreadyReady before firing redundant change event');
    assert.match(expr, /setTimeout\(\(\)\s*=>\s*\{\s*button\.click\(\);\s*\},\s*50\)/, 'Must defer Customize click past return to avoid CDP teardown timeout');
  });

  await t.test('Test 10: getDefaultCdpTimeout defaults to 90000ms and respects CDP_COMMAND_TIMEOUT_MS', () => {
    const prev = process.env.CDP_COMMAND_TIMEOUT_MS;
    try {
      delete process.env.CDP_COMMAND_TIMEOUT_MS;
      assert.strictEqual(cdp.getDefaultCdpTimeout(), 90000);
      process.env.CDP_COMMAND_TIMEOUT_MS = '120000';
      assert.strictEqual(cdp.getDefaultCdpTimeout(), 120000);
      process.env.CDP_COMMAND_TIMEOUT_MS = 'invalid';
      assert.strictEqual(cdp.getDefaultCdpTimeout(), 90000);
    } finally {
      if (prev === undefined) delete process.env.CDP_COMMAND_TIMEOUT_MS;
      else process.env.CDP_COMMAND_TIMEOUT_MS = prev;
    }
  });

  await t.test('Test 11: parseClicInspectionResult ignores session-keepalive dialogs and detects Unbuildable config status', () => {
    const keepaliveOnly = cdp.parseClicInspectionResult({
      clicked: false,
      configStatus: 'UNBUILDABLE',
      modalVisible: false,
      modalText: 'Your session is going to expire in seconds! Resume Current Session'
    });
    assert.strictEqual(keepaliveOnly.hasErrors, true);
    assert.strictEqual(keepaliveOnly.modalVisible, false);
    assert.strictEqual(keepaliveOnly.errorText, '');
    assert.match(keepaliveOnly.rootCause, /Unbuildable/i);

    const buildableClean = cdp.parseClicInspectionResult({
      clicked: true,
      clickedLabel: 'CLIC Check',
      configStatus: 'BUILDABLE',
      modalVisible: false,
      modalText: ''
    });
    assert.strictEqual(buildableClean.hasErrors, false);

    const realError = cdp.parseClicInspectionResult({
      clicked: true,
      clickedLabel: 'View/Resolve issues',
      configStatus: 'UNBUILDABLE',
      modalVisible: true,
      modalText: 'Error: Missing mandatory riser kit P76453-B21 for slot 4.'
    });
    assert.strictEqual(realError.hasErrors, true);
    assert.strictEqual(realError.modalVisible, true);
    assert.deepStrictEqual(realError.recommendedSkus, ['P76453-B21']);

    const stale = cdp.classifyCdpPages([{ type: 'page', title: 'OneConfig Advanced', url: 'https://oca.ext.hpe.com/oca/OCAInternalLogin' }]);
    assert.strictEqual(stale.status, 'AUTHENTICATING');
    assert.strictEqual(stale.staleSession, true);

    const authed = cdp.classifyCdpPages([{ type: 'page', title: 'External OCA | Hewlett Packard Enterprise', url: 'https://oca.ext.hpe.com/oca/OCAInternalLogin' }]);
    assert.strictEqual(authed.status, 'READY');
    assert.strictEqual(authed.vendor, 'HPE');

    const zeroTabs = cdp.classifyCdpPages([]);
    assert.strictEqual(zeroTabs.status, 'NAVIGATING');
    assert.strictEqual(zeroTabs.noOpenTabs, true);
    assert.strictEqual(zeroTabs.openPageCount, 0);

    const dellReady = cdp.classifyCdpPages([{ type: 'page', title: 'Dell Premier OSC', url: 'https://premier.dell.com/configurator' }]);
    assert.strictEqual(dellReady.status, 'READY');
    assert.strictEqual(dellReady.vendor, 'DELL');
    assert.strictEqual(dellReady.url, 'https://premier.dell.com/configurator');

    const ciscoReady = cdp.classifyCdpPages([{ type: 'page', title: 'Cisco CCW', url: 'https://apps.cisco.com/Commerce/estimate' }]);
    assert.strictEqual(ciscoReady.status, 'READY');
    assert.strictEqual(ciscoReady.vendor, 'CISCO');

    const nonPortal = cdp.classifyCdpPages([{ type: 'page', title: 'Example', url: 'https://example.com/' }]);
    assert.strictEqual(nonPortal.status, 'NAVIGATING');
    assert.strictEqual(nonPortal.noOpenTabs, false);
    assert.strictEqual(nonPortal.activeTabUrl, 'https://example.com/');
  });

  await t.test('Test 12: ensureTabUnthrottled enables focus emulation and buildChromeLaunchArgs disables occlusion throttling', async () => {
    const { buildChromeLaunchArgs } = require('../../scripts/lib/scraper/browser_launcher.js');
    const launchArgs = buildChromeLaunchArgs(9222, 'https://partner.hpe.com/web/prp', false);
    assert.ok(launchArgs.includes('--disable-background-timer-throttling'));
    assert.ok(launchArgs.includes('--disable-backgrounding-occluded-windows'));
    assert.ok(launchArgs.includes('--disable-renderer-backgrounding'));
    assert.ok(launchArgs.some(a => a.includes('CalculateNativeWinOcclusion')));

    const mockServer = http.createServer();
    await new Promise(r => mockServer.listen(0, '127.0.0.1', r));
    const port = mockServer.address().port;
    const { WebSocketServer } = require('ws');
    const wss = new WebSocketServer({ server: mockServer });
    const seenMethods = [];
    wss.on('connection', (serverWs) => {
      serverWs.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        seenMethods.push(msg.method);
        serverWs.send(JSON.stringify({ id: msg.id, result: {} }));
      });
    });
    const clientWs = await cdp.connectWS(`ws://127.0.0.1:${port}`, 1, 500);
    try {
      const ok = await cdp.ensureTabUnthrottled(clientWs);
      assert.strictEqual(ok, true);
      assert.ok(seenMethods.includes('Page.bringToFront'));
      assert.ok(seenMethods.includes('Emulation.setFocusEmulationEnabled'));
    } finally {
      clientWs.close();
      wss.close();
      mockServer.close();
    }
  });

  await t.test('Test 13: CHECK_ACTIVE_MENU_TAB_SCRIPT detects fatal OCA body errors and blank OCAInternalLogin shells', () => {
    const { CHECK_ACTIVE_MENU_TAB_SCRIPT } = require('../../scripts/lib/scraper/navigate_oca.js');
    assert.match(CHECK_ACTIVE_MENU_TAB_SCRIPT, /has encountered a problem/i);
    assert.match(CHECK_ACTIVE_MENU_TAB_SCRIPT, /isBlankDeadLogin/);
    assert.match(CHECK_ACTIVE_MENU_TAB_SCRIPT, /ocainternallogin/i);
  });

  await t.test('Test 14: _partitionOcaTargets and _selectBestPartnerTarget prioritize active sessions over stale login tabs', () => {
    const { _partitionOcaTargets, _selectBestPartnerTarget } = require('../../scripts/lib/scraper/navigate_oca.js');
    const partitioned = _partitionOcaTargets([
      { id: 'dead-logout', url: 'https://oca.ext.hpe.com/oca/logout', title: 'Logged Out' },
      { id: 'dead-expired', url: 'https://oca.ext.hpe.com/oca/session_expired', title: 'Expired' },
      { id: 'pending-login', url: 'https://oca.ext.hpe.com/oca/OCAInternalLogin', title: 'OneConfig Advanced' },
      { id: 'healthy-oca', url: 'https://oca.ext.hpe.com/dqe', title: 'External OCA | Hewlett Packard Enterprise' }
    ]);
    assert.deepStrictEqual(partitioned.deadUrlTabs.map(x => x.id), ['dead-logout', 'dead-expired']);
    assert.deepStrictEqual(partitioned.pendingLoginTabs.map(x => x.id), ['pending-login']);
    assert.deepStrictEqual(partitioned.healthyCandidates.map(x => x.id), ['healthy-oca']);

    const bestPartner = _selectBestPartnerTarget([
      { id: 'login-prp', url: 'https://partner.hpe.com/web/prp', title: 'Sign in - HPE Partner Portal' },
      { id: 'home-prp', url: 'https://partner.hpe.com/group/prp', title: 'Home - HPE Partner Portal' }
    ]);
    assert.strictEqual(bestPartner?.id, 'home-prp');
  });

  await t.test('Test 15: navigateToOCAChassis prunes stale login OCA tab while keeping and reusing active healthy OCA session', async () => {
    let portalRelaunchCalled = false;
    mockTargets = [
      {
        type: 'page',
        id: 'stale-login-oca',
        url: 'https://oca.ext.hpe.com/oca/OCAInternalLogin',
        title: 'OneConfig Advanced',
        webSocketDebuggerUrl: 'ws://localhost:18999'
      },
      {
        type: 'page',
        id: 'active-oca',
        url: 'https://oca.ext.hpe.com/dqe',
        title: 'External OCA | Hewlett Packard Enterprise',
        webSocketDebuggerUrl: 'ws://localhost:18999'
      },
      {
        type: 'page',
        id: 'partner-home',
        url: 'https://partner.hpe.com/group/prp',
        title: 'Home - HPE Partner Portal',
        webSocketDebuggerUrl: 'ws://localhost:18999'
      }
    ];

    wss.removeAllListeners('connection');
    wss.on('connection', ws => {
      activeConnections.push(ws);
      ws.on('message', msg => {
        const req = JSON.parse(msg);
        if (req.method === 'Runtime.evaluate') {
          const expr = req.params?.expression || '';
          if (expr.includes('isLoggedOut')) {
            ws.send(JSON.stringify({
              id: req.id,
              result: {
                result: {
                  value: {
                    hasMenu: true,
                    hasSearch: false,
                    isLoggedOut: false,
                    hasException: false,
                    pageText: 'HPE ProLiant DL380 Gen11 Configure-to-order Server'
                  }
                }
              }
            }));
          } else if (expr.toLowerCase().includes('one config advanced') || expr.includes('187402')) {
            portalRelaunchCalled = true;
            ws.send(JSON.stringify({ id: req.id, result: { result: { value: { clicked: true } } } }));
          } else {
            ws.send(JSON.stringify({ id: req.id, result: { result: { value: getMockEvaluateValue(expr, 'DL380 Gen11') } } }));
          }
        } else {
          ws.send(JSON.stringify({ id: req.id, result: {} }));
        }
      });
      ws.on('close', () => {
        activeConnections = activeConnections.filter(c => c !== ws);
      });
    });

    const res = await navigateToOCAChassis('DL380 Gen11', {});
    assert.strictEqual(res.status, 'READY_AT_MENU_TAB');
    assert.strictEqual(res.pageId, 'active-oca');
    assert.strictEqual(mockTargets.some(x => x.id === 'stale-login-oca'), false, 'Stale OCAInternalLogin tab must be closed');
    assert.strictEqual(mockTargets.some(x => x.id === 'active-oca'), true, 'Healthy active OCA tab must stay open');
    assert.strictEqual(portalRelaunchCalled, false, 'Partner Portal relaunch must not run when healthy OCA session is active');
  });

  await t.test('Test 16: _waitForOcaTabOrLoginRedirect immediately catches Partner Portal redirect to sign-in', async () => {
    const { _waitForOcaTabOrLoginRedirect } = require('../../scripts/lib/scraper/navigate_oca.js');
    mockTargets = [
      {
        type: 'page',
        id: 'portal-tab-1',
        url: 'https://partner.hpe.com/web/prp',
        title: 'Sign in - HPE Partner Portal'
      }
    ];
    const previousTimeout = global.setTimeout;
    global.setTimeout = (fn, ms) => previousTimeout(fn, ms === 1000 ? 1 : ms);
    try {
      const waitRes = await _waitForOcaTabOrLoginRedirect(5000, 'portal-tab-1');
      assert.strictEqual(waitRes.ocaTarget, null);
      assert.strictEqual(waitRes.redirectedToLogin, true);
      assert.strictEqual(waitRes.loginTarget?.id, 'portal-tab-1');
    } finally {
      global.setTimeout = previousTimeout;
    }
  });
});


test('CLI teardown disconnects owned debugger transports while the browser remains available', async () => {
  const { once } = require('node:events');
  const server = new WebSocket.Server({ port: 0, host: '127.0.0.1' });
  await once(server, 'listening');
  try {
    const endpoint = `ws://127.0.0.1:${server.address().port}`;
    const peers = await Promise.all([cdp.connectWS(endpoint), cdp.connectWS(endpoint)]);
    const closed = peers.map(ws => once(ws, 'close'));
    cdp.disconnectDebuggerSockets();
    await Promise.all(closed);
    const next = await cdp.connectWS(endpoint);
    const finished = once(next, 'close');
    next.close();
    await finished;
  } finally {
    for (const ws of server.clients) ws.terminate();
    await new Promise(resolve => server.close(resolve));
  }
});

test('reuses a visible exact SKU in rendered OCA search results', async () => {
  const { runInNewContext } = require('node:vm');
  const { buildDiscoveryExpression } = require('../../scripts/lib/scraper/navigate_oca.js');
  const card = {
    innerText: 'P51174-B21 HPE Synergy 12000 Configure-to-order Frame',
    getClientRects: () => [1],
    setAttribute() {},
    querySelector: selector => /select[.[]/.test(selector) ? null : {}
  };
  const document = {
    querySelector: () => card,
    querySelectorAll: selector => {
      assert.match(selector, /dqe-card/);
      return [card];
    }
  };
  const result = await runInNewContext(buildDiscoveryExpression('Synergy 12000', 'P51174-B21'), { document });
  assert.equal(result.action, 'CANDIDATES_COLLECTED');
  assert.equal(result.candidates[0].sku, 'P51174-B21');
});
