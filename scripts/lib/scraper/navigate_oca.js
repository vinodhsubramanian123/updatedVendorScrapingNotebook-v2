'use strict';
/**
 * scripts/lib/navigate_oca.js — Smart HPE Partner Portal & OCA Auto-Navigator
 *
 * Automates passage through HPE Partner Portal (partner.hpe.com) SSO authentication,
 * WebLogic tools catalog navigation, chassis search, base price extraction, and menu entry
 * using lightweight CDP (port 9222) WebSocket commands — without Playwright/Selenium bloat.
 */

const http = require('http');
const path = require('path');
const { sendCommand, connectWS, waitForDOMPredicate, sleep, getCdpPort, ensureTabUnthrottled, isAuthenticatedExternalOcaPage } = require('./cdp.js');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
require('dotenv').config({ path: path.join(PROJECT_ROOT, '.env') });

function normalizeProductText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/hewlett[\s-]+packard|enterprise|hpe|proliant|compute|configure[\s-]+to[\s-]+order|cto|server/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizePortalSearchQuery(value) {
  const raw = String(value || 'DL380 Gen12').trim();
  const key = raw.replace(/\s+/g, '_');
  try {
    const { getChassisMap } = require('../catalog/catalog_discovery.js');
    const chassisMap = getChassisMap();
    const mapped = chassisMap[raw] || chassisMap[key] || Object.values(chassisMap).find(
      (entry) => String(entry?.model || '').toLowerCase() === raw.replace(/_/g, ' ').toLowerCase()
    );
    if (mapped?.portalSearchQuery) return mapped.portalSearchQuery;
  } catch { /* fallback to normalized string */ }
  return raw.replace(/_/g, ' ').trim();
}

function extractModelGeneration(value) {
  const normalized = normalizeProductText(value);
  if (/\b100\s*gb\s*f32\b/.test(normalized)) return { model: 'sy100gbf32', generation: '' };
  const withSy = normalized.replace(/\bsynergy\b/g, 'sy');
  const alletraMp = withSy.match(/\balletra(?:\s+storage)?(?:\s+mp)?\s+([a-z]?\d{4,5}[a-z]?)(?![-a-z0-9])\b/);
  if (alletraMp) return { model: `alletra${alletraMp[1]}`, generation: '' };
  const model = withSy.match(/\b(?:dl|ml|rl|sy|gx|msl|alletra|sn)\s*\d+[a-z]?\b/)?.[0]?.replace(/\s+/g, '') || '';
  const generation = withSy.match(/\bgen\s*\d+\b/)?.[0]?.replace(/\s+/g, '') || '';
  return { model, generation };
}

// OEM CTOs are valid discoveries, but require an explicit OEM request or SKU.
function isDefaultChassisCandidate(query, candidate) {
  return /\boem\b/i.test(query) || !/\boem\b/i.test(candidate.text || '');
}

function activeConfigurationMatches(query, pageText, options = {}) {
  const expected = extractModelGeneration(query);
  const lines = String(pageText || '').split(/[\r\n]+/).map(line => line.trim()).filter(Boolean);
  const identityLines = lines.filter(line => extractModelGeneration(line).model);
  // OEM Software is a category on ordinary commercial systems. Inspect only
  // the identified base product, never the complete option catalog, for OEM.
  const baseText = identityLines.find(line => /configure.to.order|smart\s+cto|base\s+(?:module|chassis)|scalable\s+base/i.test(line)) || identityLines[0];
  const observed = extractModelGeneration(baseText);
  return Boolean(baseText && observed.model === expected.model &&
    (!expected.generation || observed.generation === expected.generation) && isDefaultChassisCandidate(query, { text: baseText }) &&
    (!options.targetSku || baseText.toUpperCase().includes(String(options.targetSku).toUpperCase())));
}

function _matchesFixedSanSwitchCandidate(query, candidate) {
  const exactSku = String(query).trim().toUpperCase() === String(candidate.sku || '').trim().toUpperCase();
  const text = candidate.text || '';
  const fixedSanSwitch = /\bsn\s*\d{4}[a-z]\b/i.test(text) &&
    /\bswitch\b/i.test(text) &&
    !/\b(upgrade|license|transceiver\s+kit|support|service)\b/i.test(text);
  if (exactSku && fixedSanSwitch) {
    return !candidate.isTaa && !candidate.isGta && !/(?:\btaa\b|#gta\b)/i.test(text);
  }
  return null;
}

function _matchesSynergyInterconnectCandidate(expected, observed, candidate) {
  if (expected.model !== 'sy100gbf32') return null;
  const exactIdentity = Boolean(expected.model && observed.model && expected.model === observed.model &&
    (!expected.generation || expected.generation === observed.generation));
  const text = candidate.text || '';
  return exactIdentity && /\b(?:module|interconnect)\b/i.test(text) &&
    !/\b(?:support|service|license|cable|transceiver|kit|taa)\b|#gta\b/i.test(text) &&
    !candidate.isTaa && !candidate.isGta;
}

function _isDisallowedCandidateVariant(candidate) {
  const text = candidate.text || '';
  const sku = candidate.sku || '';
  return candidate.isBto || candidate.isTaa || candidate.isGta ||
    /(?:\btaa\b|#gta\b)/i.test(text) || /#GTA$/i.test(sku);
}

function isExactProductCandidate(query, candidate) {
  const sanMatch = _matchesFixedSanSwitchCandidate(query, candidate);
  if (sanMatch !== null) return sanMatch;

  const expected = extractModelGeneration(query);
  const observed = extractModelGeneration(candidate.text);
  const synMatch = _matchesSynergyInterconnectCandidate(expected, observed, candidate);
  if (synMatch !== null) return synMatch;

  const exactIdentity = Boolean(expected.model && observed.model && expected.model === observed.model &&
    (!expected.generation || expected.generation === observed.generation));

  const isCto = candidate.isCto || /configure[\s-]+to[\s-]+order|\bcto\b|smart\s+cto|base\s+module|scalable\s+base|base\s+chassis/i.test(candidate.text || '');
  const isStorageBase = /\balletra\b/i.test(query)
    && /\balletra\b/i.test(candidate.text || '')
    && !/\b(?:support|service|license|cable|transceiver|drive|ssd|upgrade|kit|expansion|jbof|shelf|bezel|rail|taa)\b/i.test(candidate.text || '');
  
  // Appliance exclusion: do not match Aruba, SimpliVity, or networking central appliances unless requested
  const isArubaQuery = /aruba|networking/i.test(query);
  const isAppliance = /(?:aruba|networking\s+central|hardware\s+appliance|backup\s+gateway)/i.test(candidate.text || '');
  if (!isArubaQuery && isAppliance) return false;

  return exactIdentity && (isCto || isStorageBase) && !_isDisallowedCandidateVariant(candidate);
}

/**
 * List all open page targets in Chrome on port 9222.
 */
function getPageTargets() {
  const cdpPort = getCdpPort();
  return new Promise((resolve, reject) => {
    const req = http.get(`http://localhost:${cdpPort}/json`, (res) => {
      let data = '';
      res.on('data', chunk => (data += chunk));
      res.on('end', () => {
        try {
          const targets = JSON.parse(data);
          resolve(targets.filter(t => t.type === 'page'));
        } catch (err) {
          reject(err);
        }
      });
    });
    
    req.on('error', (err) => {
      reject(new Error(`Chrome remote debugging port ${cdpPort} is not accessible (${err.message}). Ensure Chrome is running with --remote-debugging-port=${cdpPort}.`));
    });
  });
}

function safeNavigationLabel(value) {
  return String(value || '').split(/[?#]/)[0];
}

async function closePageTarget(targetId) {
  const cdpPort = getCdpPort();
  let ws;
  try {
    ws = await connectWS(`ws://localhost:${cdpPort}/devtools/page/${targetId}`);
    await sendCommand(ws, 'Runtime.evaluate', { expression: 'window.onbeforeunload = null;' });
    await sendCommand(ws, 'Page.enable');
    await sendCommand(ws, 'Page.handleJavaScriptDialog', { accept: true });
  } catch (_) {} finally { ws?.close(); }
  return new Promise((resolve) => {
    const req = http.get(`http://localhost:${cdpPort}/json/close/${encodeURIComponent(targetId)}`, res => {
      if (typeof res.resume === 'function') res.resume();
      res.on('end', () => resolve(res.statusCode >= 200 && res.statusCode < 300));
    });
    req.on('error', () => resolve(false));
  });
}

const CHECK_ACTIVE_MENU_TAB_SCRIPT = `(() => {
  const documents = [document];
  try {
    const iframes = document.querySelectorAll('iframe');
    iframes.forEach(f => {
      try {
        if (f.contentDocument && !documents.includes(f.contentDocument)) {
          documents.push(f.contentDocument);
        }
      } catch (_) {}
    });
  } catch (_) {}

  // If active sub-tab was left on Services/BOM, restore Menu tab across documents
  for (const doc of documents) {
    const menuTabAnchor = Array.from(doc.querySelectorAll('a.ui-tabs-anchor, a[href*="extended_overview_menu"]'))
      .find(el => el.getAttribute('href') === '#extended_overview_menu');
    if (menuTabAnchor && menuTabAnchor.getAttribute('aria-selected') !== 'true' && !menuTabAnchor.closest('li')?.classList.contains('ui-tabs-active')) {
      try { menuTabAnchor.click(); } catch (_) {}
    }
  }

  const bodyText = documents.map(d => (d.body?.innerText || '').slice(0, 25000)).join('\\n');
  const menuText = documents.map(d => (d.getElementById('extended_overview_menu')?.textContent || '').slice(0, 25000)).join('\\n');
  const pageText = (bodyText + '\\n' + menuText).slice(0, 35000);
  const isLoggedOut = /you are logged out|logged out successfully|session (?:has )?expired|session (?:is )?invalid|(?:your )?session (?:has )?timed out|session has been terminated|inactivity timeout|please sign in again/i.test(bodyText);

  const visible = el => {
    if (!el) return false;
    const s = window.getComputedStyle(el);
    return el.offsetWidth > 0 && el.offsetHeight > 0 && s.display !== 'none' && s.visibility !== 'hidden';
  };

  if (!isLoggedOut) {
    for (const doc of documents) {
      const keepAliveBtn = Array.from(doc.querySelectorAll('button, a, input[type="button"], input[type="submit"]'))
        .find(el => visible(el) && /resume current session|continue session|stay logged in|extend session/i.test((el.innerText || el.value || '').trim()));
      if (keepAliveBtn) { try { keepAliveBtn.click(); } catch (_) {} }
    }
  }

  // Check for true fatal WebLogic exceptions, strictly excluding benign modals (CLIC advice, notifications)
  let exceptionBox = null;
  for (const doc of documents) {
    const found = Array.from(doc.querySelectorAll('.ui-dialog, .modal, [role="dialog"], .dqe-error, .modal-error, [class*="error-dialog"], [class*="exception-dialog"]'))
      .find(el => visible(el) && /an unexpected error|encountered a problem|exception occurred|internal server error|weblogic bridge message/i.test(el.innerText || ''));
    if (found) { exceptionBox = found; break; }
  }

  const hasMenu = documents.some(doc => Boolean(
    doc.querySelector('#extended_overview_menu, .menu_label, .eo_nav_div, a[href*="extended_overview_menu"]') ||
    doc.querySelectorAll('table').length > 20 ||
    Array.from(doc.querySelectorAll('a, button, div, span')).some(e => ['Menu', 'Components', 'Summary', 'BOM'].includes((e.innerText || '').trim()))
  ));
  const hasSearch = documents.some(doc => Boolean(doc.querySelector('#searchProductInput, #search-config, textarea[name="search-config"]')));
  const isLoading = documents.some(doc =>
    Array.from(doc.querySelectorAll('.loading_div, .maui-loading-div, .toolbar_loading, .dqe-loading'))
      .filter(el => !el.closest('.blockMsg, .blockUI'))
      .some(visible)
  );
  const fatalBodyMatch = bodyText.match(/(?:\\(oca\\)\\s*has encountered a problem|please log a support case for this issue|weblogic bridge message|failure of web server bridge|error 500--internal server error|503 service unavailable|403 forbidden|service temporarily unavailable)/i);
  const isBlankDeadLogin = !hasMenu && !hasSearch && !isLoading && document.readyState === 'complete' &&
    (/ocainternallogin/i.test(location.pathname || '') || /oca\\.ext\\.hpe\\.com/i.test(location.hostname || '')) &&
    bodyText.trim().length === 0;
  const hasException = Boolean(exceptionBox || fatalBodyMatch || isBlankDeadLogin);
  const exceptionDetail = exceptionBox
    ? (exceptionBox.innerText || '').slice(0, 300).replace(/\\s+/g, ' ')
    : (fatalBodyMatch ? bodyText.trim().slice(0, 300).replace(/\\s+/g, ' ') : (isBlankDeadLogin ? 'Blank/dead OCAInternalLogin shell' : ''));

  return { hasMenu, hasSearch, isLoggedOut, hasException, exceptionDetail, pageText };
})()`;

async function _handleMenuTabStaleOrException(ocaTarget, ws, activeState) {
  const isLoggedOut = Boolean(activeState?.isLoggedOut);
  const hasException = Boolean(activeState?.hasException);

  if (isLoggedOut || hasException) {
    const reason = isLoggedOut
      ? 'logged out ("You are logged out successfully!")'
      : `displaying an exception dialog: "${activeState?.exceptionDetail || 'unknown'}"`;
    console.warn(`🚨 [STALE_SESSION] OCA tab [${ocaTarget.id}] is ${reason}. As OCA cannot be reloaded in-place, closing tab immediately and recovering via Partner Portal...`);
    ws.close();
    try { await closePageTarget(ocaTarget.id); } catch (_) {}
    await new Promise(r => setTimeout(r, 1000));
    return { handled: true, isStaleOrLoggedOut: true };
  }
  return null;
}

async function _handleActiveMatchesOrReopen(ocaTarget, ws, query, options, hasMenu, pageText) {
  const activeMatchesRequest = activeConfigurationMatches(query, pageText, options);

  if (hasMenu && activeMatchesRequest && !options.forceDiscovery) {
    console.log(`⚡ [ACTIVE SESSION] Already inside target OCA configuration page! Ready for scraping.`);
    ws.close();
    return {
      handled: true,
      result: {
        targetUrl: ocaTarget.url,
        pageId: ocaTarget.id,
        status: 'READY_AT_MENU_TAB'
      }
    };
  }

  if (hasMenu && (!activeMatchesRequest || options.forceDiscovery)) {
    console.log(`🔄 Reopening OCA search to collect fresh exact-target discovery evidence for "${query}".`);
    ws.close();
    await closePageTarget(ocaTarget.id);
    await new Promise(r => setTimeout(r, 2000));
    return { handled: true, reopen: true };
  }

  return null;
}

/**
 * Checks whether the active OCA tab is already on the target configuration menu.
 * Automatically restores the #extended_overview_menu sub-tab if another sub-tab (Services/BOM/Summary)
 * was left active, preventing false-negative session resets.
 */
async function checkActiveMenuTab(ocaTarget, query, options) {
  const ws = await connectWS(ocaTarget.webSocketDebuggerUrl);
  ws._isOcaTarget = true;
  let checkState;
  try {
    checkState = await sendCommand(ws, 'Runtime.evaluate', {
      expression: CHECK_ACTIVE_MENU_TAB_SCRIPT,
      returnByValue: true
    });
  } catch (err) {
    ws.close();
    throw err;
  }

  const activeState = checkState?.result?.value;
  const staleHandled = await _handleMenuTabStaleOrException(ocaTarget, ws, activeState);
  if (staleHandled) {
    return staleHandled;
  }

  const hasMenu = typeof activeState === 'object' ? Boolean(activeState?.hasMenu) : Boolean(activeState);
  const pageText = typeof activeState === 'object' ? (activeState?.pageText || '') : '';

  const activeHandled = await _handleActiveMatchesOrReopen(ocaTarget, ws, query, options, hasMenu, pageText);
  if (activeHandled) {
    return activeHandled;
  }

  return { handled: false, ws };
}

function _clientEnsureCatalogSearchMode() {
  return String.raw`
    // Ensure "Product Catalog" search mode is selected if OCA landing shows scope menu
    const aiTrigger = document.querySelector('#dqe_ai_mode_trigger');
    if (aiTrigger) {
      aiTrigger.click();
      await new Promise(r => setTimeout(r, 400));
    }
    const prodCatOption = Array.from(document.querySelectorAll('.dqe-menu-item, .item-title')).find(el => (el.innerText || '').includes('Product Catalog'));
    if (prodCatOption) {
      prodCatOption.click();
      await new Promise(r => setTimeout(r, 600));
    }
    // Product Catalog is also an AI data source; selecting it alone does
    // not disable generative search. Exact SKU discovery needs classic mode.
    const aiToggle = document.querySelector('#ai_toggle_switch');
    if (aiToggle?.checked) {
      aiToggle.click();
      await new Promise(r => setTimeout(r, 600));
    }
  `;
}

function _clientWaitForSearchInput() {
  return String.raw`
    (async function() {
      let input = null;
      for (let readinessAttempt = 0; readinessAttempt < 60 && !input; readinessAttempt++) {
        // FIX (INV-257): Only block on loading divs that are genuinely visible and
        // NOT cosmetic spinners inside .blockMsg/.blockUI overlays.  The OCA search
        // page keeps a .maui-loading-div inside .blockMsg even when results are ready,
        // causing an indefinite wait that triggers the Step-1 timeout.
        const isLoading = Array.from(document.querySelectorAll('.loading_div, .maui-loading-div, .toolbar_loading, .dqe-loading'))
          .filter(el => !el.closest('.blockMsg, .blockUI'))
          .some(el => el.getClientRects().length && window.getComputedStyle(el).visibility !== 'hidden' && window.getComputedStyle(el).display !== 'none');
        if (!isLoading) {
          input = document.querySelector('#searchProductInput') ||
                  document.querySelector('#search-config') ||
                  document.querySelector('textarea[name="search-config"]') ||
                  document.querySelector('input[type="search"]') ||
                  document.querySelector('input[placeholder*="Search"]');
        }
        if (!input) await new Promise(r => setTimeout(r, 500));
      }
      return input;
    })()
  `;
}

function _clientRunSearchFunction() {
  return String.raw`
    async function runSearch(q) {
      searchInput.focus();
      searchInput.value = '';
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 150));
      searchInput.value = q;
      searchInput.dispatchEvent(new InputEvent('input', { bubbles: true, data: q, inputType: 'insertText' }));
      searchInput.dispatchEvent(new Event('change', { bubbles: true }));
      
      if (window.jQuery) {
        const kd = window.jQuery.Event('keydown', { key: 'Enter', code: 'Enter', which: 13, keyCode: 13 });
        window.jQuery(searchInput).trigger(kd);
        const kp = window.jQuery.Event('keypress', { key: 'Enter', code: 'Enter', which: 13, keyCode: 13 });
        window.jQuery(searchInput).trigger(kp);
        const ku = window.jQuery.Event('keyup', { key: 'Enter', code: 'Enter', which: 13, keyCode: 13 });
        window.jQuery(searchInput).trigger(ku);
      } else {
        searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', which: 13, keyCode: 13, bubbles: true }));
        searchInput.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', which: 13, keyCode: 13, bubbles: true }));
      }
      const searchBtn = document.querySelector('#searchProductBtn, .dqe-search-btn, button[id*="search" i], .search-icon, [onclick*="searchProduct" i]');
      if (searchBtn && searchBtn.getClientRects().length) {
        try { searchBtn.click(); } catch (_) {}
      }
      await new Promise(r => setTimeout(r, 6000));
    }
  `;
}

const CLIENT_EXTRACT_CANDIDATES_SCRIPT = String.raw`
    function _buildDropdownOptionCandidate(opt, cardSel, cardText, isRealCtoCard, deliveryLabel, isWizardCard) {
      const text = (opt.text || '').replace(/\s+/g, ' ').trim();
      const textSku = text.match(/\b(?=[A-Z0-9-]{5,}(?:#GTA)?\b)(?=[A-Z0-9-]*\d)[A-Z0-9]{5,}(?:-[A-Z0-9]{2,3})?(?:#GTA)?\b/i)?.[0] || '';
      const rawVal = String(opt.value || '').trim();
      const valIsSku = /\d/.test(rawVal) && /^[A-Z0-9]{4,9}(?:-[A-Z0-9]{2,4})?(?:#[A-Z0-9]{2,4})?$/i.test(rawVal);
      const sku = valIsSku ? rawVal : (textSku || rawVal);
      const isOptionCto = isRealCtoCard || isWizardCard || /configure[\s-]+to[\s-]+order|\bcto\b|base\s+module|scalable\s+base|base\s+chassis/i.test(text);
      const availability = /not yet available|unavailable|out of stock/i.test(cardText)
        ? 'Unavailable'
        : (/available|select product/i.test(cardText) ? 'Available in OCA product catalog' : 'Not published by OCA');
      return {
        type: 'dropdown-option',
        cardSelector: cardSel,
        optionValue: opt.value,
        text,
        sku: sku.toUpperCase(),
        listPriceUsd: 0,
        availability,
        leadTime: deliveryLabel,
        deliveryLabel: /faster[^.]*deliver(?:y|ies)/i.test(cardText) ? cardText.match(/[^.]*faster[^.]*deliver(?:y|ies)[^.]*/i)?.[0]?.trim() || '' : '',
        isBto: !isOptionCto,
        isTaa: /(?:\btaa\b)/i.test(text),
        isGta: /#gta\b/i.test(text) || /#GTA$/i.test(sku),
        isCto: isOptionCto,
        isWizard: Boolean(isWizardCard)
      };
    }

    function _extractDropdownCandidates(card, cIdx, productSelect, allowCtolite) {
      const isRealCtoCard = card.classList.contains('cto-card') || /—\s*CTO/i.test(card.innerText || '');
      const isWizardCard = card.dataset?.type === 'wiz' || /—\s*Wizard/i.test(card.innerText || '');
      // FIX (INV-257): Skip options whose value ends with "_CTOLITE" — these come
      // from the Smart CTO card and represent simplified/stripped variants that OCA
      // treats as a different product flow.  The normal CTO card carries the same
      // base part numbers WITHOUT the suffix and they activate the full configurator.
      // FIX (INV-258): allowCtolite=true is passed when ONLY a Smart CTO card is
      // present (no normal CTO card found after all retries).  In this case we include
      // _CTOLITE options as a fallback so the navigator can still select a product and
      // click Customize — OCA requires ANY option to be chosen before the button unlocks.
      const isSmartCtoCard = /smart\s+cto/i.test(card.innerText || '');
      const cardText = (card.innerText || '').replace(/\s+/g, ' ').trim();
      const deliveryLabel = cardText.match(/(?:EDT|estimated delivery|lead time)\s*[:\-]?\s*\d+\s*(?:-|to)\s*\d+\s*days?/i)?.[0] || '';
      const cardSel = '[data-cand-idx="' + cIdx + '"]';
      const options = Array.from(productSelect.options || []).filter(o => {
        if (!o.value || o.value === '-1') return false;
        // Exclude Smart CTO lite variants unless we are in fallback mode (no normal CTO card).
        if (isSmartCtoCard && /_CTOLITE$/i.test(o.value) && !allowCtolite) return false;
        return true;
      });
      return options.map(opt => _buildDropdownOptionCandidate(opt, cardSel, cardText, isRealCtoCard, deliveryLabel, isWizardCard));
    }

    function _extractDirectButtonCandidate(card, cIdx, buttonDirect) {
      const title = (card.querySelector('.card-title, .product-title, h3, h4')?.innerText || card.innerText || '').replace(/\s+/g, ' ').trim();
      if (!buttonDirect || !title) return null;
      const skuMatch = title.match(/\b(?=[A-Z0-9-]{5,}(?:#GTA)?\b)(?=[A-Z0-9-]*\d)[A-Z0-9]{5,}(?:-[A-Z0-9]{2,3})?(?:#GTA)?\b/i);
      const priceMatch = (card.innerText || '').match(/\$\s*([\d,]+(?:\.\d{2})?)/);
      const price = priceMatch ? parseFloat(priceMatch[1].replace(/,/g, '')) : 0;
      const deliveryLabel = (card.innerText || '').match(/(?:EDT|estimated delivery|lead time)\s*[:\-]?\s*\d+\s*(?:-|to)\s*\d+\s*days?/i)?.[0] || '';
      const availability = /not yet available|unavailable|out of stock/i.test(card.innerText || '')
        ? 'Unavailable'
        : (/available|customize|configure/i.test(card.innerText || '') ? 'Available in OCA product catalog' : 'Not published by OCA');
      const isDirectCto = /configure[\s-]+to[\s-]+order|\bcto\b|base\s+module|scalable\s+base|base\s+chassis/i.test(title);
      return {
        type: 'direct-button',
        cardSelector: '[data-cand-idx="' + cIdx + '"]',
        text: title,
        sku: (skuMatch ? skuMatch[0] : '').toUpperCase(),
        listPriceUsd: price,
        availability,
        leadTime: deliveryLabel,
        deliveryLabel: /faster[^.]*deliver(?:y|ies)/i.test(card.innerText || '') ? (card.innerText || '').match(/[^.]*faster[^.]*deliver(?:y|ies)[^.]*/i)?.[0]?.trim() || '' : '',
        isBto: !isDirectCto,
        isTaa: /(?:\btaa\b)/i.test(title),
        isGta: /#gta\b/i.test(title),
        isCto: isDirectCto
      };
    }

    function extractCandidates(allowCtolite) {
      const result = [];
      // FIX (INV-257): Sort order: normal CTO card (data-type="cto", no "Smart CTO"
      // in heading) first, Smart CTO second, everything else last.  This ensures
      // _resolveSelectedCandidate picks candidates from the standard commercial CTO
      // card and not from the Smart CTO card whose select values carry "_CTOLITE"
      // suffixes that OCA does not accept as normal CTO entry points.
      // FIX (INV-258): allowCtolite flag is forwarded to _extractDropdownCandidates so
      // that when NO normal CTO card is on the page at all (e.g. OCA only rendered a
      // Smart CTO card), _CTOLITE options are still included as a fallback — without
      // this the navigator returns zero candidates and times out.
      const ctoCards = Array.from(document.querySelectorAll('.dqe-card, .cto-card, .card-type-catalog, [class*="cto"]'))
        .sort((a, b) => {
          const aIsNormalCto = a.dataset.type === 'cto' && !/smart\s+cto/i.test(a.innerText || '');
          const bIsNormalCto = b.dataset.type === 'cto' && !/smart\s+cto/i.test(b.innerText || '');
          if (aIsNormalCto !== bIsNormalCto) return aIsNormalCto ? -1 : 1;
          const aIsCtoCard = a.classList.contains('cto-card');
          const bIsCtoCard = b.classList.contains('cto-card');
          return (bIsCtoCard ? 1 : 0) - (aIsCtoCard ? 1 : 0);
        });
      // Detect whether any normal CTO card (non-Smart-CTO) exists in the DOM.
      const hasNormalCtoCard = ctoCards.some(c => !/smart\s+cto/i.test(c.innerText || ''));
      for (let cIdx = 0; cIdx < ctoCards.length; cIdx++) {
        const card = ctoCards[cIdx];
        card.setAttribute('data-cand-idx', String(cIdx));
        const productSelect = card.querySelector('select.dqe-products, select[class*="product"], select');
        const button = card.querySelector('.dqe-customize-btn, button, input[type="button"]');
        if (productSelect && button) {
          // Pass allowCtolite=true only when: (a) caller explicitly opts-in, or
          // (b) no normal CTO card is present — Smart CTO is the only option available.
          result.push(..._extractDropdownCandidates(card, cIdx, productSelect, allowCtolite || !hasNormalCtoCard));
          continue;
        }
        const directCand = _extractDirectButtonCandidate(card, cIdx, card.querySelector('.dqe-customize-btn, button, input[type="button"], a.btn'));
        if (directCand) result.push(directCand);
      }
      return result;
    }
  `;

function _clientExtractCandidatesFunction() {
  return CLIENT_EXTRACT_CANDIDATES_SCRIPT;
}

function _clientDiscoveryLoop(queryJson, upperQueryJson) {
  return `
    // FIX (INV-257): If search results are ALREADY on the page (e.g. the user
    // refreshed or a prior run left the query in the box), skip re-searching
    // entirely.  Re-searching when results are present causes a 6 s artificial
    // delay and sometimes a race where the DOM is momentarily wiped, triggering
    // the Step-0/Step-1 timeout that the user reported.
    let candidates = extractCandidates();
    const alreadyHasResults = candidates.length > 0;
    if (!alreadyHasResults || !candidates.some(candidate => candidate.sku === ${upperQueryJson})) {
      await runSearch(${queryJson});
      candidates = extractCandidates();
    }
    for (let attempt = 0; !candidates.length && attempt < 45; attempt++) {
      if (attempt === 10 || attempt === 25) {
        await runSearch(${queryJson});
      } else {
        await new Promise(r => setTimeout(r, 1000));
      }
      candidates = extractCandidates();
    }
    if (!candidates.length && ${queryJson}.includes(' ')) {
      const fallbackQuery = ${queryJson}.split(/\\s+/)[0];
      await runSearch(fallbackQuery);
      for (let fAttempt = 0; !candidates.length && fAttempt < 15; fAttempt++) {
        await new Promise(r => setTimeout(r, 1000));
        candidates = extractCandidates();
      }
    }

    // FIX (INV-258): Smart CTO "Select Product" stuck — when ALL candidates were
    // filtered (only Smart CTO card with _CTOLITE options rendered, no normal CTO
    // card present), re-extract with allowCtolite=true so the navigator can still
    // select a product option and click Customize.  OCA requires ANY option to be
    // chosen before the Customize button unlocks — without this we time out.
    // This is a last-resort fallback; normal CTO is always preferred (sorted first).
    if (!candidates.length) {
      candidates = extractCandidates(true);
      if (candidates.length) {
        // Auto-select the first candidate's product dropdown NOW to wake the XHR
        // and give OCA a chance to unlock the Customize button or reveal a normal
        // CTO card.  After 4 s re-check for a normal CTO card in the DOM.
        const firstSmartCand = candidates[0];
        if (firstSmartCand && firstSmartCand.type === 'dropdown-option' && firstSmartCand.optionValue) {
          const wakeSelect = Array.from(document.querySelectorAll('select.dqe-products, select[class*="product"], select'))
            .find(el => Array.from(el.options || []).some(opt => opt.value === firstSmartCand.optionValue));
          if (wakeSelect && wakeSelect.value !== firstSmartCand.optionValue) {
            wakeSelect.value = firstSmartCand.optionValue;
            if (window.jQuery) window.jQuery(wakeSelect).trigger('change');
            else wakeSelect.dispatchEvent(new Event('change', { bubbles: true }));
            await new Promise(r => setTimeout(r, 4000));
            // Re-try without allowCtolite — OCA may have rendered a normal CTO card.
            const refreshed = extractCandidates();
            if (refreshed.length) candidates = refreshed;
          }
        }
      }
    }

    return {
      success: true,
      action: 'CANDIDATES_COLLECTED',
      candidates
    };
  `;
}

function buildDiscoveryExpression(query, targetSku = '') {
  const queryJson = JSON.stringify(query);
  const upperQueryJson = JSON.stringify(query.toUpperCase());
  return `
    (async function() {
      ${_clientExtractCandidatesFunction()}
      const exactSku = ${JSON.stringify(String(targetSku || '').toUpperCase())};
      if (exactSku) {
        const rendered = extractCandidates();
        if (rendered.some(candidate => candidate.sku === exactSku && document.querySelector(candidate.cardSelector)?.getClientRects().length)) {
          return { success: true, action: 'CANDIDATES_COLLECTED', candidates: rendered };
        }
      }
      ${_clientEnsureCatalogSearchMode()}
      const searchInput = await ${_clientWaitForSearchInput()};
      if (!searchInput) return { success: false, candidates: [], action: 'SEARCH_INPUT_NOT_READY' };
      ${_clientRunSearchFunction()}
      ${_clientDiscoveryLoop(queryJson, upperQueryJson)}
    })()
  `;
}

function _clientFindLiveCardFunction(selected) {
  const directSelectorJson = JSON.stringify(selected.cardSelector || '');
  const optValJson = JSON.stringify(selected.optionValue || '');
  const skuTokenJson = JSON.stringify((selected.sku || '').toUpperCase());
  return String.raw`
      const findLiveCard = () => {
        const directSelector = ${directSelectorJson};
        const direct = directSelector ? document.querySelector(directSelector) : null;
        if (direct && direct.isConnected) return direct;
        const optVal = ${optValJson};
        if (optVal) {
          const liveSel = Array.from(document.querySelectorAll('select.dqe-products, select[class*="product"], select'))
            .find(el => Array.from(el.options || []).some(opt => opt.value === optVal));
          if (liveSel) return liveSel.closest('.cto-card, .dqe-card, .card-type-catalog') || liveSel.parentElement;
        }
        const skuToken = ${skuTokenJson};
        if (skuToken) {
          return Array.from(document.querySelectorAll('.cto-card, .dqe-card, .card-type-catalog'))
            .find(el => (el.innerText || '').toUpperCase().includes(skuToken)) || null;
        }
        return null;
      };`;
}

function _clientSelectDropdownControls(selected) {
  if (selected.type !== 'dropdown-option') return '';
  const optValJson = JSON.stringify(selected.optionValue);
  return String.raw`
      const productSelect = card.querySelector('select.dqe-products, select[class*="product"], select');
      if (productSelect) {
        const preBtn = card.querySelector('.dqe-customize-btn');
        const alreadyReady = productSelect.value === ${optValJson} &&
          preBtn && !preBtn.disabled && !preBtn.classList.contains('dqe-disabled');
        if (!alreadyReady) {
          productSelect.value = ${optValJson};
          if (window.jQuery) {
            window.jQuery(productSelect).trigger('change');
          } else productSelect.dispatchEvent(new Event('change', { bubbles: true }));

          // FIX (INV-257): OCA's change handler fires getServerData() — an async XHR
          // call — before toggling the dqe-disabled class off the Customize button.
          for (let waitDqe = 0; waitDqe < 30; waitDqe++) {
            await new Promise(r => setTimeout(r, 500));
            const liveBtn = card.querySelector('.dqe-customize-btn');
            if (liveBtn && !liveBtn.classList.contains('dqe-disabled')) break;
          }
        }
      }

      // Auto-select enclosure & rack if required by product (e.g. Synergy compute module or chassis).
      // For standalone ProLiant servers these selects stay hidden (dqe-hidden) so this is a no-op.
      const encSelect = card.querySelector('select.dqe-enclosure');
      if (encSelect && !encSelect.classList.contains('dqe-hidden') && encSelect.value === '-1') {
        encSelect.value = 'standalone';
        encSelect.dispatchEvent(new Event('change', { bubbles: true }));
        if (window.jQuery) window.jQuery(encSelect).trigger('change');
      }

      const rackSelect = card.querySelector('select.dqe-rack');
      if (rackSelect && !rackSelect.classList.contains('dqe-hidden') && rackSelect.value === '-1') {
        rackSelect.value = 'standalone';
        rackSelect.dispatchEvent(new Event('change', { bubbles: true }));
        if (window.jQuery) window.jQuery(rackSelect).trigger('change');
      }
      await new Promise(r => setTimeout(r, 500));`;
}

function _clientReacquireDropdownOption(selected) {
  if (selected.type !== 'dropdown-option') return '';
  const optValJson = JSON.stringify(selected.optionValue);
  return String.raw`
      // FIX (INV-257): AJAX can replace the card DOM after selection (OCA re-renders
      // results on certain portal states). Reacquire the live select by option value,
      // re-apply the selected value if it was reset, and wait up to 15 s for the
      // dqe-disabled class to be removed (it is removed by the XHR callback inside
      // OCA's change handler — not synchronously).  If after 15 s the button is still
      // dqe-disabled, re-trigger the jQuery change event one more time (recovery path).
      let reacquireRetriggered = false;
      for (let attempt = 0; attempt < 30; attempt++) {
        const liveSelect = Array.from(document.querySelectorAll('select.dqe-products')).find(el => Array.from(el.options).some(opt => opt.value === ${optValJson}));
        if (liveSelect) {
          card = liveSelect.closest('.cto-card, .dqe-card, .card-type-catalog') || card;
          if (liveSelect.value !== ${optValJson}) {
            liveSelect.value = ${optValJson};
            if (window.jQuery) window.jQuery(liveSelect).trigger('change');
            else liveSelect.dispatchEvent(new Event('change', { bubbles: true }));
            reacquireRetriggered = false;
          }
          const liveButton = card.querySelector('.dqe-customize-btn');
          if (liveButton && !liveButton.disabled && !liveButton.classList.contains('dqe-disabled')) break;
          // If button is still dqe-disabled at attempt 20 and we haven't re-triggered,
          // fire change again — catches slow XHR that did not unlock the button yet.
          if (attempt === 20 && !reacquireRetriggered && liveSelect.value === ${optValJson}) {
            if (window.jQuery) window.jQuery(liveSelect).trigger('change');
            else liveSelect.dispatchEvent(new Event('change', { bubbles: true }));
            reacquireRetriggered = true;
          }
        }
        await new Promise(r => setTimeout(r, 500));
      }`;
}

function buildSelectAndClickExpression(selected) {
  return String.raw`
    (async function() {
      ${_clientFindLiveCardFunction(selected)}

      let card = findLiveCard();
      for (let w = 0; !card && w < 20; w++) {
        await new Promise(r => setTimeout(r, 500));
        card = findLiveCard();
      }
      if (!card) return { success: false, reason: 'CARD_NOT_FOUND' };

      ${_clientSelectDropdownControls(selected)}
      ${_clientReacquireDropdownOption(selected)}

      const button = card.querySelector('.dqe-customize-btn, button, input[type="button"], a.btn');
      if (!button) return { success: false, reason: 'CUSTOMIZE_BUTTON_NOT_FOUND' };
      if (!card.isConnected || button.disabled || button.classList.contains('dqe-disabled')) return { success: false, reason: 'CUSTOMIZE_NOT_READY' };

      button.scrollIntoView({ block: 'center' });
      await new Promise(r => setTimeout(r, 400));
      // Defer click past return so WebLogic navigation cannot tear down CDP context mid-evaluate (INV-266)
      setTimeout(() => { button.click(); }, 50);
      return { success: true, clicked: true };
    })()
  `;
}

/**
 * Searches for chassis query on OCA catalog landing page and navigates into configuration.
 */
/**
 * Run candidate discovery on OCA Product Search page without clicking into configuration.
 * @param {WebSocket} ws
 * @param {string} query
 * @returns {Promise<{ candidates: Array, eligibleCandidates: Array }>}
 */
async function discoverChassisCandidates(ws, query) {
  const navExpr = buildDiscoveryExpression(query);
  const discoveryRes = await sendCommand(ws, 'Runtime.evaluate', {
    expression: navExpr,
    awaitPromise: true,
    returnByValue: true
  }, 120000);
  const discovery = discoveryRes?.result?.value || {};
  const candidates = Array.isArray(discovery.candidates) ? discovery.candidates : [];
  const eligibleCandidates = candidates.filter(candidate => isExactProductCandidate(query, candidate));
  return { candidates, eligibleCandidates };
}

function _candidateSpecialtyPenalty(candidate, query) {
  const q = String(query || '').toLowerCase();
  const text = `${candidate?.text || ''} ${candidate?.sku || ''}`.toLowerCase();
  const specialtyTokens = ['ksa', 'saudi', 'disconnected', 'add-on', 'addon', 'upgrade'];
  return specialtyTokens.some((tok) => text.includes(tok) && !q.includes(tok)) ? 1 : 0;
}

function _candidateSortDelta(a, b, query) {
  const rules = [
    c => _candidateSpecialtyPenalty(c, query),
    c => (/smart\s+cto/i.test(c.text || '') ? 1 : 0),
    c => (c.isWizard || /wizard/i.test(c.sku || '') ? 1 : 0),
    c => ((c.sku || '').endsWith('-B21') ? 0 : 1),
    c => (/proliant/i.test(c.text || '') ? 0 : 1),
    c => (/8sff/i.test(c.text || '') ? 0 : 1)
  ];
  for (const scoreFn of rules) {
    const delta = scoreFn(a) - scoreFn(b);
    if (delta !== 0) return delta;
  }
  return 0;
}

function _sortAndFilterEligibleCandidates(candidates, query) {
  const eligible = candidates.filter(candidate => isExactProductCandidate(query, candidate));
  eligible.sort((a, b) => _candidateSortDelta(a, b, query));
  return eligible;
}

function _resolveSelectedCandidate(eligibleCandidates, candidates, query, options = {}) {
  let selected = null;
  const targetSku = options.targetSku || process.env.OCA_TARGET_SKU;
  if (targetSku) {
    selected = eligibleCandidates.find(c => String(c.sku || '').toUpperCase() === String(targetSku).toUpperCase());
    if (selected) console.log(`🎯 Matched requested target SKU: ${selected.sku} - "${selected.text}"`);
  } else if (options.variantFilter) {
    const vRe = new RegExp(options.variantFilter, 'i');
    selected = eligibleCandidates.find(c => vRe.test(c.text || '') || vRe.test(c.sku || ''));
    if (selected) console.log(`🎯 Matched requested variant filter "${options.variantFilter}": ${selected.sku} - "${selected.text}"`);
  }
  if (!selected && !options.targetSku && !options.variantFilter) {
    selected = eligibleCandidates.find(candidate => isDefaultChassisCandidate(query, candidate));
  }

  if (!selected) {
    const error = new Error(
      `No exact standard CTO base model found for query "${query}".\n` +
      `Discovered candidates (${candidates.length}):\n` +
      candidates.slice(0, 10).map(c => ` - ${c.sku || 'NO_SKU'} | ${c.text} (CTO=${c.isCto}, TAA=${c.isTaa}, GTA=${c.isGta}, BTO=${c.isBto})`).join('\n')
    );
    error.code = 'OCA_PRODUCT_NOT_FOUND';
    throw error;
  }
  return selected;
}

async function _pollForActiveOcaReadiness() {
  const wsWaitStart = Date.now();
  while (Date.now() - wsWaitStart < 45000) {
    await sleep(1000);
    const pages = await getPageTargets();
    const activeTarget = pages.find(t => t.url && t.url.includes('oca.ext.hpe.com'));
    if (activeTarget) {
      try {
        const testWs = await connectWS(activeTarget.webSocketDebuggerUrl);
        const isReadyOrIntermediate = await waitForDOMPredicate(testWs, `Boolean(
          document.querySelector('#extended_overview_menu, .menu_label, .eo_nav_div, table.eo_category_table') ||
          Array.from(document.querySelectorAll('button, a, input[type="button"], input[type="submit"]')).some(el => !el.matches('.dqe-customize-btn') && !el.closest('.cto-card') && /^(customize|configure)$/i.test((el.innerText || el.value || '').trim())) ||
          document.querySelectorAll('table').length > 20
        )`, 10000, 500);
        testWs.close();
        if (isReadyOrIntermediate) break;
      } catch (pollErr) {
        if (/(?:syntaxerror|referenceerror):/i.test(String(pollErr?.message || ''))) throw pollErr;
      }
    }
  }
}

async function _handleIntermediateGatewayPage(selectedSku) {
  const intermediatePages = await getPageTargets();
  const intermediate = intermediatePages.find(t => t.url && t.url.includes('oca.ext.hpe.com'));
  if (!intermediate) return;

  const intermediateWs = await connectWS(intermediate.webSocketDebuggerUrl);
  const clickRes = await sendCommand(intermediateWs, 'Runtime.evaluate', {
    expression: String.raw`(() => {
      const body = (document.body?.innerText || '').toLowerCase();
      const expectedSku = ${JSON.stringify((selectedSku || '').toLowerCase())};
      if (expectedSku && !body.includes(expectedSku)) return false;
      const button = Array.from(document.querySelectorAll('button, a, input[type="button"], input[type="submit"]'))
        .find(el => !el.matches('.dqe-customize-btn') && !el.closest('.cto-card') && el.getClientRects().length && /^(customize|configure)$/i.test((el.innerText || el.value || '').trim()));
      if (!button) return false;
      button.click();
      return true;
    })()`,
    returnByValue: true
  });
  if (clickRes?.result?.value) {
    console.log(`⏳ Clicked intermediate configuration button. Waiting for menu to load...`);
    await waitForDOMPredicate(intermediateWs, `Boolean(
      document.querySelector('#extended_overview_menu, .menu_label, .eo_nav_div, table.eo_category_table') ||
      document.querySelectorAll('table').length > 20
    )`, 12000, 500);
  }
  intermediateWs.close();
}

const CONFIG_WORKSPACE_READY_PREDICATE = `(() => {
  const visible = el => {
    if (!el) return false;
    const s = window.getComputedStyle(el);
    return el.offsetWidth > 0 && el.offsetHeight > 0 && s.display !== 'none' && s.visibility !== 'hidden';
  };

  const documents = [document];
  try {
    const iframes = document.querySelectorAll('iframe');
    iframes.forEach(f => {
      try {
        if (f.contentDocument && !documents.includes(f.contentDocument)) {
          documents.push(f.contentDocument);
        }
      } catch (_) {}
    });
  } catch (_) {}

  const isLoading = documents.some(doc =>
    Array.from(doc.querySelectorAll('.loading_div, .maui-loading-div, .toolbar_loading, [class*="loading-div"]'))
      .filter(el => !el.closest('.blockMsg, .blockUI'))
      .some(visible)
  );
  if (isLoading) return false;

  // Check for fatal WebLogic modal exception dialogs across documents
  let exceptionBox = null;
  for (const doc of documents) {
    const found = Array.from(doc.querySelectorAll('.ui-dialog, .modal, [role="dialog"], div[class*="exception"], div[class*="error-dialog"]'))
      .find(el => visible(el) && /an unexpected error|encountered a problem|exception occurred|internal server error|weblogic bridge message/i.test(el.innerText || ''));
    if (found) { exceptionBox = found; break; }
  }
  if (exceptionBox) {
    window.__lastOcaException = (exceptionBox.innerText || '').slice(0, 500).replace(/\\s+/g, ' ');
  }

  const hasMenuOrComp = documents.some(doc =>
    Array.from(doc.querySelectorAll('a, button, div, span')).some(e => {
      const txt = (e.innerText || '').trim();
      return txt === 'Menu' || txt === 'Components' || txt === 'Summary' || txt === 'BOM' || txt === 'Services';
    })
  );
  const hasTables = documents.some(doc => doc.querySelectorAll('table').length >= 10);
  const hasLegacyMenu = documents.some(doc =>
    Boolean(doc.querySelector('#extended_overview_menu, .menu_label, .eo_nav_div, table.eo_category_table, a[href*="extended_overview_menu"]'))
  );
  const hasConfigStatus = documents.some(doc => (doc.body?.innerText || '').includes('Config Status'));

  return (hasMenuOrComp && hasTables) || hasLegacyMenu || (hasTables && hasConfigStatus);
})()`;

async function _queryOcaLeadTime(summaryWs) {
  const deliveryResult = await sendCommand(summaryWs, 'Runtime.evaluate', {
    expression: String.raw`(() => {
      const text = (document.body?.innerText || '').replace(/\s+/g, ' ');
      return text.match(/(?:EDT|estimated delivery|lead time)\s*[:\-]?\s*\d+\s*(?:-|to)\s*\d+\s*days?/i)?.[0] || '';
    })()`,
    returnByValue: true
  });
  return deliveryResult?.result?.value || '';
}

async function _verifyConfigWorkspaceReady(activeOca) {
  let deliveryEstimate = '';
  if (!activeOca) return { deliveryEstimate };

  const summaryWs = await connectWS(activeOca.webSocketDebuggerUrl);
  await ensureTabUnthrottled(summaryWs);
  deliveryEstimate = await _queryOcaLeadTime(summaryWs);
  const ready = await waitForDOMPredicate(summaryWs, CONFIG_WORKSPACE_READY_PREDICATE, 120000, 1000);

  let capturedException = null;
  try {
    const excRes = await sendCommand(summaryWs, 'Runtime.evaluate', {
      expression: 'window.__lastOcaException || ""',
      returnByValue: true
    });
    capturedException = excRes?.result?.value || null;
  } catch (_) {}

  summaryWs.close();
  if (!ready) {
    if (capturedException) {
      throw new Error(`OCA_CONFIG_EXCEPTION: OCA displayed a configuration exception dialog: "${capturedException}"`);
    }
    throw new Error('OCA_CONFIG_NOT_READY: Product was selected but configuration workspace did not finish loading within timeout; verify server load or recover through Partner Portal.');
  }

  return { deliveryEstimate };
}

async function searchAndConfigureChassis(ws, query, ocaTarget, options = {}) {
  await ensureTabUnthrottled(ws);
  console.log(`🔍 At OCA Product Search page. Entering chassis query: "${query}"...`);
  const navExpr = buildDiscoveryExpression(query, options.targetSku);

  const discoveryRes = await sendCommand(ws, 'Runtime.evaluate', {
    expression: navExpr,
    awaitPromise: true,
    returnByValue: true
  }, 120000);

  const discovery = discoveryRes?.result?.value || {};
  const candidates = Array.isArray(discovery.candidates) ? discovery.candidates : [];
  const eligibleCandidates = _sortAndFilterEligibleCandidates(candidates, query);

  console.log(`Found ${candidates.length} search candidate(s) (${eligibleCandidates.length} matching CTO base(s), including specialized variants).`);

  let selected;
  try {
    selected = _resolveSelectedCandidate(eligibleCandidates, candidates, query, options);
  } catch (err) {
    ws.close();
    throw err;
  }

  console.log(`🎯 Selected ${/\boem\b/i.test(selected.text || '') ? 'OEM' : 'commercial'} CTO base: ${selected.sku} - "${selected.text}" (Price: ${selected.listPriceUsd > 0 ? '$' + selected.listPriceUsd : 'UNVERIFIED'})`);

  await ensureTabUnthrottled(ws);
  const selectAndClickExpr = buildSelectAndClickExpression(selected);
  const selectionResult = await sendCommand(ws, 'Runtime.evaluate', {
    expression: selectAndClickExpr,
    awaitPromise: true,
    returnByValue: true
  }, 120000);
  if (!selectionResult.result?.value?.success) {
    ws.close();
    const error = new Error(`Exact product selection failed: ${selectionResult.result?.value?.reason || 'unknown'}`);
    error.code = 'OCA_SELECTION_FAILED';
    throw error;
  }

  ws.close();
  console.log(`⏳ Waiting for WebLogic configuration workspace to load...`);

  await _pollForActiveOcaReadiness();
  await _handleIntermediateGatewayPage(selected.sku);

  const updatedPages = await getPageTargets();
  const activeOca = updatedPages.find(t => t.url && t.url.includes('oca.ext.hpe.com'));
  const { deliveryEstimate } = await _verifyConfigWorkspaceReady(activeOca);

  eligibleCandidates.forEach(cand => {
    if (!cand.leadTime) cand.leadTime = deliveryEstimate;
  });

  return {
    targetUrl: activeOca ? activeOca.url : ocaTarget.url,
    pageId: activeOca ? activeOca.id : ocaTarget.id,
    baseChassisPriceUsd: Number.isFinite(selected.listPriceUsd) && selected.listPriceUsd > 0 ? selected.listPriceUsd : null,
    selectedCandidate: selected,
    chassisDiscovery: {
      query,
      selectedSku: selected.sku,
      source: 'HPE OCA Product Search via authenticated CDP session',
      capturedAt: new Date().toISOString(),
      deliveryEstimate,
      candidates: eligibleCandidates,
      excludedCandidates: candidates.filter(candidate => !isExactProductCandidate(query, candidate))
    },
    status: 'NAVIGATED_TO_CONFIG_PAGE'
  };
}

async function _submitEmailStep(ws, portalUser) {
  for (let emailAttempt = 0; emailAttempt < 15; emailAttempt++) {
    try {
      const emailState = await sendCommand(ws, 'Runtime.evaluate', {
        expression: `(() => {
          if (Array.from(document.querySelectorAll('input[type="password"]')).some(el => el.getClientRects().length)) return { passwordReady: true };
          const cookieBtn = document.querySelector('#truste-consent-button, #truste-consent-close, .truste_popframe, #truste-consent-required');
          if (cookieBtn) cookieBtn.click();

          const emailInput = document.querySelector('#oktaEmailInput, input[name="email"], input[type="email"]');
          if (!emailInput) return { found: false };

          emailInput.focus();
          emailInput.value = '';
          return { found: true };
        })()`,
        returnByValue: true
      });

      if (emailState?.result?.value?.passwordReady) {
        return true;
      }
      if (emailState?.result?.value?.found) {
        await sendCommand(ws, 'Input.insertText', { text: portalUser });
        await sendCommand(ws, 'Runtime.evaluate', {
          expression: `(() => {
            const emailInput = document.querySelector('#oktaEmailInput, input[name="email"], input[type="email"]');
            if (emailInput) {
              if (emailInput.value !== ${JSON.stringify(portalUser)}) {
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(emailInput, ${JSON.stringify(portalUser)});
              }
              emailInput.dispatchEvent(new Event('input', { bubbles: true }));
              emailInput.dispatchEvent(new Event('change', { bubbles: true }));
            }
          })()`
        });

        const btnResult = await sendCommand(ws, 'Runtime.evaluate', {
          expression: `(() => {
            const btn = document.querySelector('#oktaSignInBtn, button.btn-sign-in');
            if (!btn) return false;
            btn.scrollIntoView({ block: 'center', inline: 'center' });
            btn.focus();
            btn.click();
            return true;
          })()`,
          returnByValue: true
        });

        if (btnResult?.result?.value) {
          console.log('   Submitted email via Sign in button.');
          return true;
        }
      }
    } catch (_) {}
    await sleep(1000);
  }
  return false;
}

async function _handleFoundPasswordState(ws, portalUser, portalPass) {
  if (portalPass) await sendCommand(ws, 'Input.insertText', { text: portalPass });
  const verifiedFields = await sendCommand(ws, 'Runtime.evaluate', {
    expression: buildPasswordFieldVerification(portalUser, portalPass),
    returnByValue: true
  });
  if (!verifiedFields?.result?.value?.passwordReady) return false;

  const submitResult = await sendCommand(ws, 'Runtime.evaluate', {
    expression: `(() => {
      const btn = Array.from(document.querySelectorAll('#onepass-submit-btn, button.submit-btn, #okta-signin-submit')).find(el => el.getClientRects().length);
      if (!btn || btn.disabled) return false;
      btn.scrollIntoView({ block: 'center', inline: 'center' });
      btn.focus();
      btn.click();
      return true;
    })()`,
    returnByValue: true
  });

  if (submitResult?.result?.value) {
    console.log('   Submitted password via onepass-submit-btn.');
    return true;
  }
  return false;
}

async function _reconnectPortalTarget(oldWs) {
  try {
    const freshPages = await getPageTargets();
    const pTarget = freshPages.find(t => !isSeismicTarget(t) && t.url && (t.url.includes('partner.hpe.com') || t.url.includes('login') || t.url.includes('sso')));
    if (pTarget?.webSocketDebuggerUrl) {
      try { oldWs.close(); } catch (_) {}
      return await connectWS(pTarget.webSocketDebuggerUrl);
    }
  } catch (_) {}
  return oldWs;
}

async function _submitPasswordStep(initialWs, portalUser, portalPass) {
  let ws = initialWs;
  for (let passAttempt = 0; passAttempt < 90; passAttempt++) {
    try {
      const passState = await sendCommand(ws, 'Runtime.evaluate', {
        expression: `(() => {
          const passInput = Array.from(document.querySelectorAll('#password-sign-in, input[type="password"], #okta-signin-password, #onepass-password')).find(el => el.getClientRects().length);
          if (!passInput) {
            if (location.pathname.includes('/group/prp') && document.querySelector('#quick-links-807 a, a[href*="eServiceId=187402"]')) return { authenticated: true };
            const emailAgain = document.querySelector('#oktaEmailInput');
            if (emailAgain && emailAgain.getClientRects().length && (!emailAgain.value || ${passAttempt > 0 && passAttempt % 15 === 0})) {
              emailAgain.value = '';
              emailAgain.focus();
              return { needsEmail: true };
            }
            return { found: false };
          }
          passInput.focus();
          if (${JSON.stringify(Boolean(portalPass))}) passInput.value = '';
          return { found: Boolean(${JSON.stringify(Boolean(portalPass))} || passInput.value),
            credentialMissing: !${JSON.stringify(Boolean(portalPass))} && !passInput.value };
        })()`,
        returnByValue: true
      });

      const stateVal = passState?.result?.value;
      if (stateVal?.authenticated) break;
      if (stateVal?.credentialMissing) {
        const error = new Error('HPE_AUTH_CREDENTIALS_REQUIRED: Password form is visible, but neither a configured password nor an autofilled password is available in the connected Chrome profile.');
        error.code = 'HPE_AUTH_CREDENTIALS_REQUIRED';
        throw error;
      }
      if (stateVal?.needsEmail) {
        await sendCommand(ws, 'Input.insertText', { text: portalUser });
        await sendCommand(ws, 'Runtime.evaluate', {
          expression: `(() => {
            const btn = document.querySelector('#oktaSignInBtn, button.btn-sign-in');
            if (btn) {
              btn.scrollIntoView({ block: 'center', inline: 'center' });
              btn.focus();
              btn.click();
            }
          })()`
        });
      } else if (stateVal?.found) {
        const passwordSubmitted = await _handleFoundPasswordState(ws, portalUser, portalPass);
        if (passwordSubmitted) break;
      }
    } catch (err) {
      if (err.code?.startsWith('HPE_AUTH_')) throw err;
      console.warn(`   [AUTH_RETRY] Password stage CDP operation failed; reconnecting to the portal target (${err.code || 'CDP_OPERATION_FAILED'}).`);
      ws = await _reconnectPortalTarget(ws);
    }
    await sleep(1000);
  }
  return ws;
}

/**
 * Automatically signs into HPE Partner Portal using auto-saved credentials in Chrome profile.
 */
async function performAutomatedSignIn(partnerTarget) {
  console.log(`🔐 [AUTO_LOGIN] Initiating automated sign-in on ${safeNavigationLabel(partnerTarget.url)}...`);
  let ws = await connectWS(partnerTarget.webSocketDebuggerUrl);
  await sendCommand(ws, 'Page.bringToFront');

  const portalUser = process.env.HPE_PORTAL_USER || 'hpeconfig@swiftline-uae.com';
  const portalPass = process.env.HPE_PORTAL_PASS || '';

  try {
    await _submitEmailStep(ws, portalUser);
    ws = await _submitPasswordStep(ws, portalUser, portalPass);
  } finally {
    try { ws?.close(); } catch (_) {}
  }

  return waitForAuthenticatedPartnerTarget();
}

function buildPasswordFieldVerification(portalUser, portalPass) {
  return `(() => {
              const passInput = Array.from(document.querySelectorAll('#password-sign-in, input[type="password"], #okta-signin-password, #onepass-password')).find(el => el.getClientRects().length);
              if (passInput) {
                const configuredPassword = ${JSON.stringify(portalPass)};
                if (configuredPassword && passInput.value !== configuredPassword) {
                  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(passInput, configuredPassword);
                }
                passInput.dispatchEvent(new Event('input', { bubbles: true }));
                passInput.dispatchEvent(new Event('change', { bubbles: true }));
              }
              const userInput = document.querySelector('#email-sign-in-with-input');
              if (userInput && userInput.value !== ${JSON.stringify(portalUser)}) {
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(userInput, ${JSON.stringify(portalUser)});
                userInput.dispatchEvent(new Event('input', { bubbles: true }));
                userInput.dispatchEvent(new Event('change', { bubbles: true }));
              }
              return { passwordReady: Boolean(passInput?.value) };
            })()`;
}

async function waitForAuthenticatedPartnerTarget() {
  // 3. Wait for authentication redirect to settle on partner.hpe.com/group/prp or direct OCA tab
  console.log(`⏳ Authenticating account and loading Partner Portal (waiting up to 180s)...`);
  const authStart = Date.now();
  while (Date.now() - authStart < 180000) {
    await sleep(2500);
    const pages = await getPageTargets();
    await pruneSeismicTabs(pages);

    // If an OCA tab is already opened by the user or redirect, prioritize it directly
    const directOcaTarget = pages.find(t => t.url && t.url.includes('oca.ext.hpe.com') && !isSeismicTarget(t));
    if (directOcaTarget) {
      console.log(`🎉 [OCA_DETECTED] One Config Advanced tab detected at: ${safeNavigationLabel(directOcaTarget.url)}`);
      return directOcaTarget;
    }

    const homeTarget = pages.find(t =>
      !isSeismicTarget(t) &&
      t.url &&
      t.url.includes('partner.hpe.com') &&
      !t.url.includes('login') && !t.url.includes('sso') && !t.url.includes('auth') &&
      !(t.title && /sign\s*in|login|log\s*in/i.test(t.title)) &&
      (t.url.includes('/group/prp') || t.url.includes('/home') || t.title.toLowerCase().includes('home - hpe partner portal') || t.title.toLowerCase().includes('partner home'))
    );
    if (homeTarget) {
      console.log(`🎉 [AUTH_SUCCESS] Successfully authenticated into HPE Partner Portal at: ${safeNavigationLabel(homeTarget.url)}`);
      return homeTarget;
    }
    const loginTarget = pages.find(t => /^https:\/\/partner\.hpe\.com\//i.test(t.url || ''));
    if (loginTarget) {
      let probeWs;
      let state;
      try {
        probeWs = await connectWS(loginTarget.webSocketDebuggerUrl);
        const probe = await sendCommand(probeWs, 'Runtime.evaluate', {
          expression: `(() => {
            const text = document.body?.innerText || '';
            const errorText = Array.from(document.querySelectorAll('[role="alert"], .error, .error-msg, .error-message, .okta-form-infobox-error'))
              .filter(el => el.getClientRects().length).map(el => el.innerText || '').join(' ');
            if (/incorrect password|invalid credentials|unable to sign in|authentication failed|user name or password is incorrect|sign.in attempt was unsuccessful/i.test(errorText)) return 'HPE_AUTH_REJECTED';
            if (/verify your identity|enter (?:the )?(?:verification|security) code|multi.factor authentication|complete the captcha/i.test(text)) return 'HPE_AUTH_INTERACTION_REQUIRED';
            return null;
          })()`, returnByValue: true
        });
        state = probe?.result?.value;
      } catch (_) {
        // Redirects can detach the execution context; keep the bounded auth
        // poll alive rather than treating a transport race as rejected login.
      } finally { if (probeWs) probeWs.close(); }
      if (state) {
        const error = new Error(`${state}: Partner Portal requires authentication recovery; no OCA session was established.`);
        error.code = state;
        throw error;
      }
    }
  }

  const error = new Error('HPE_AUTH_TIMEOUT: Authentication did not settle on Partner Portal home within 180 seconds.');
  error.code = 'HPE_AUTH_TIMEOUT';
  throw error;
}

function _isLoginPageTarget(partnerTarget) {
  return partnerTarget.url.includes('/web/prp') ||
    partnerTarget.url.includes('login') || 
    partnerTarget.url.includes('sso') || 
    partnerTarget.url.includes('auth') ||
    Boolean(partnerTarget.title && /sign\s*in|login|log\s*in/i.test(partnerTarget.title)) ||
    (!partnerTarget.url.includes('/group/prp') && !partnerTarget.url.includes('/home'));
}

async function _probeLoginPageDom(partnerTarget) {
  let probeWs;
  try {
    probeWs = await connectWS(partnerTarget.webSocketDebuggerUrl);
    const domCheck = await sendCommand(probeWs, 'Runtime.evaluate', {
      expression: `Boolean(document.querySelector('#oktaEmailInput, #password-sign-in, #oktaSignInBtn, input[type="password"], form[data-se="o-form"]'))`,
      returnByValue: true
    });
    return Boolean(domCheck?.result?.value);
  } catch {
    return false;
  } finally { probeWs?.close(); }
}

async function _findPortalHomeTarget(currentPages, preferredTarget = null) {
  const isPortalHome = target => /^https:\/\/partner\.hpe\.com\/group\/prp\/?(?:[?#]|$)/i.test(target.url || '');
  const homes = currentPages.filter(t =>
    !isSeismicTarget(t) &&
    t.url &&
    t.url.includes('partner.hpe.com') &&
    !t.url.includes('login') &&
    !t.url.includes('sso') &&
    !t.url.includes('auth') &&
    !(t.title && /sign\s*in|login|log\s*in/i.test(t.title)) &&
    (t.url.includes('/group/prp') || t.url.includes('/home') || t.title.toLowerCase().includes('home - hpe partner portal') || t.title.toLowerCase().includes('partner home'))
  ).sort((left, right) => Number(isPortalHome(right)) - Number(isPortalHome(left)));
  for (const target of homes) {
    let ws;
    try {
      ws = await connectWS(target.webSocketDebuggerUrl, 1, 500);
      const probe = await sendCommand(ws, 'Runtime.evaluate', {
        expression: `Array.from(document.querySelectorAll('a[href*="eServiceId=187402"], #quick-links-807 a')).some(a => a.getClientRects().length)`,
        returnByValue: true
      }, 5000);
      if (probe.result?.value) return target;
    } catch { /* The tab may be unresponsive or may have navigated while being checked. */ }
    finally { ws?.close(); }
  }
  return homes.find(t => t.id === preferredTarget?.id) || homes[0];
}

async function _triggerPortalQuickLink(partnerWs) {
  try {
    await waitForDOMPredicate(partnerWs, `Boolean(
      document.querySelector('#quick-links-807 a, a[href*="eServiceId=187402"], [onclick*="187402"]') ||
      Array.from(document.querySelectorAll('a')).some(a =>
        (a.href || '').includes('eServiceId=187402') ||
        (a.innerText || '').toLowerCase().includes('one config advanced')
      )
    )`, 20000, 500);
  } catch { /* ignore */ }

  const launchResult = await sendCommand(partnerWs, 'Runtime.evaluate', {
    expression: `(() => {
      const link = document.querySelector('#quick-links-807 a') || document.querySelector('a[href*="eServiceId=187402"], [onclick*="187402"]') ||
        Array.from(document.querySelectorAll('a')).find(a =>
          (a.href || '').includes('eServiceId=187402') ||
          (a.innerText || '').toLowerCase().includes('one config advanced')
        );
      if (link) {
        link.scrollIntoView({ block: 'center' });
        link.click();
        return { clicked: true, text: (link.innerText || 'One Config Advanced').trim() };
      }
      if (typeof window.updateToolActivity === 'function') {
        window.updateToolActivity('187402');
        return { clicked: true, text: 'updateToolActivity(187402)' };
      }
      return { clicked: false };
    })()`,
    userGesture: true,
    returnByValue: true
  });

  if (launchResult?.result?.value?.clicked) {
    console.log(`🚀 Clicked One Config Advanced link on Tab 1: ${launchResult.result.value.text}`);
    return true;
  }

  console.log(`🔄 Quick link not yet rendered on Tab 1; navigating Tab 1 to Partner Portal home (/group/prp) and clicking One Config Advanced...`);
  await sendCommand(partnerWs, 'Page.navigate', {
    url: 'https://partner.hpe.com/group/prp'
  });
  try {
    await waitForDOMPredicate(partnerWs, `Boolean(
      document.querySelector('#quick-links-807 a, a[href*="eServiceId=187402"]') ||
      Array.from(document.querySelectorAll('a')).some(a =>
        (a.href || '').includes('eServiceId=187402') ||
        (a.innerText || '').toLowerCase().includes('one config advanced')
      )
    )`, 20000, 500);
    await sendCommand(partnerWs, 'Runtime.evaluate', {
      expression: `(() => {
        const link = document.querySelector('#quick-links-807 a') || document.querySelector('a[href*="eServiceId=187402"]') ||
          Array.from(document.querySelectorAll('a')).find(a =>
            (a.href || '').includes('eServiceId=187402') ||
            (a.innerText || '').toLowerCase().includes('one config advanced')
          );
        if (link) { link.scrollIntoView({ block: 'center' }); link.click(); return true; }
        return false;
      })()`,
      userGesture: true,
      returnByValue: true
    });
  } catch { /* ignore */ }
  return false;
}

async function _waitForOcaTabOrLoginRedirect(timeoutMs = 60000, portalTargetId = null) {
  const waitStart = Date.now();
  while (Date.now() - waitStart < timeoutMs) {
    await sleep(1000);
    try {
      const currentTargets = await getPageTargets();
      const freshOca = currentTargets.find(t => !isSeismicTarget(t) && t.url && t.url.includes('oca.ext.hpe.com'));
      if (freshOca) return { ocaTarget: freshOca, redirectedToLogin: false, loginTarget: null };
      const portalTab = portalTargetId ? currentTargets.find(t => t.id === portalTargetId) : null;
      if (portalTab && _isLoginPageTarget(portalTab)) {
        return { ocaTarget: null, redirectedToLogin: true, loginTarget: portalTab };
      }
    } catch { /* ignore */ }
  }
  return { ocaTarget: null, redirectedToLogin: false, loginTarget: null };
}

async function _waitForFreshOcaTab(timeoutMs = 90000) {
  const res = await _waitForOcaTabOrLoginRedirect(timeoutMs, null);
  return res.ocaTarget;
}

/**
 * Handles launching the OCA tool when browser is on Partner Portal tab.
 */
async function handlePartnerPortalLaunch(partnerTarget, query, options) {
  console.log(`🌐 Found active HPE Partner Portal tab at: ${safeNavigationLabel(partnerTarget.url)} (title: "${safeNavigationLabel(partnerTarget.title)}")`);

  let isLoginPage = _isLoginPageTarget(partnerTarget);
  if (!isLoginPage) {
    isLoginPage = await _probeLoginPageDom(partnerTarget);
  }

  let activePortalTarget = partnerTarget;
  if (isLoginPage) {
    try {
      activePortalTarget = await performAutomatedSignIn(partnerTarget);
    } catch (loginErr) {
      console.warn(`⚠️ [AUTO_LOGIN] Automated sign-in notice: ${loginErr.message}`);
      throw loginErr;
    }
  }

  // Ensure we are using the authenticated portal home tab
  const currentPages = await getPageTargets();
  await pruneSeismicTabs(currentPages);
  const homeTarget = await _findPortalHomeTarget(currentPages, activePortalTarget);

  if (activePortalTarget && activePortalTarget.url && activePortalTarget.url.includes('oca.ext.hpe.com')) {
    console.log(`⚡ Direct OCA tab active at: ${safeNavigationLabel(activePortalTarget.url)}. Navigating directly to "${query}"...`);
    return navigateToOCAChassis(query, { ...options, existingTarget: activePortalTarget });
  }

  const targetToUse = homeTarget || activePortalTarget;
  console.log(`💡 Launching One Config Advanced from Partner Portal Quick links / Tools gateway...`);

  try {
    const partnerWs = await connectWS(targetToUse.webSocketDebuggerUrl);
    await sendCommand(partnerWs, 'Page.bringToFront');
    await _triggerPortalQuickLink(partnerWs);
    partnerWs.close();
  } catch (err) {
    console.warn(`⚠️ Warning launching OCA: ${err.message}`);
  }

  console.log(`⏳ Waiting for newly created OCA tab (Tab 2) to initialize with fresh SAML tokens...`);
  // A fresh sign-in can leave the SAML handoff pending after the portal click.
  const waitResult = await _waitForOcaTabOrLoginRedirect(120000, targetToUse?.id);
  if (waitResult.redirectedToLogin && !options._portalReauthAttempted) {
    console.log(`🔐 [STALE_PORTAL_REDIRECT] Partner Portal session expired and redirected to sign-in; authenticating automatically...`);
    return handlePartnerPortalLaunch(waitResult.loginTarget, query, { ...options, _portalReauthAttempted: true });
  }
  const freshOca = waitResult.ocaTarget;

  if (!freshOca) {
    const launchError = new Error('OCA_LAUNCH_PENDING: Partner Portal did not open One Config Advanced; retain the portal tab and inspect the tool launcher before retrying.');
    launchError.code = 'OCA_LAUNCH_PENDING';
    throw launchError;
  }

  // Strip forceFreshSession before recursive navigation to allow menu resolution on the new tab
  const nextOptions = { ...options };
  delete nextOptions.forceFreshSession;
  return navigateToOCAChassis(query, nextOptions);
}

async function openPartnerPortalAnchorTab(errorMessage) {
  const cdpPort = getCdpPort();
  const portalHomeUrl = 'https://partner.hpe.com/group/prp';
  const response = await fetch(`http://localhost:${cdpPort}/json/new?${encodeURIComponent(portalHomeUrl)}`, { method: 'PUT' });
  if (!response.ok) throw new Error(errorMessage || `Unable to open Partner Portal tab: HTTP ${response.status}`);
  if (typeof response.json === 'function') {
    try {
      const createdTab = await response.json();
      if (createdTab && createdTab.webSocketDebuggerUrl && (!createdTab.url || createdTab.url === 'about:blank')) {
        const tabWs = await connectWS(createdTab.webSocketDebuggerUrl);
        await sendCommand(tabWs, 'Page.navigate', { url: portalHomeUrl });
        tabWs.close();
        await sleep(2000);
      }
    } catch (_) {}
  }
}

/**
 * Polls for user to log in or open Partner Portal / OCA in browser window.
 */
async function waitForBrowserSession(query, options) {
  const requestedPort = getCdpPort();
  console.log(`🌐 Checking for Partner Portal session or launching Chrome on port ${requestedPort}...`);
  const { ensureChromeBrowserRunning } = require('./browser_launcher.js');
  const launchRes = await ensureChromeBrowserRunning(requestedPort, 'https://partner.hpe.com/web/prp', { autoSelectFreePort: true });
  const cdpPort = launchRes?.port || getCdpPort();

  let waitAttempts = 0;
  const initialPages = await getPageTargets();
  if (!initialPages.some(t => /(?:partner|oca\.ext)\.hpe\.com/.test(t.url || ''))) {
    // Chrome may already be running after an OCA handoff consumed Tab 1.
    // The launcher intentionally does nothing in that case; create Tab 1 here.
    await openPartnerPortalAnchorTab('Unable to reopen Partner Portal tab');
  }
  while (waitAttempts < 60) {
    await new Promise(r => setTimeout(r, 3000));
    waitAttempts++;
    try {
      const freshPages = await getPageTargets();
      await pruneSeismicTabs(freshPages);
      const ocaOrPartner = freshPages.find(t => !isSeismicTarget(t) && t.url && (t.url.includes('oca.ext.hpe.com') || t.url.includes('partner.hpe.com')));
      if (ocaOrPartner) {
        console.log(`🎉 Session detected! Resuming auto-navigation...`);
        return navigateToOCAChassis(query, options);
      }
    } catch (_) { console.warn('Caught suppressed error in navigate_oca.js:', _); }
  }

  throw new Error(
    `🔒 Timeout waiting for Partner Portal SSO login on CDP port ${cdpPort}.\n` +
    `   Please ensure Chrome is running on port ${cdpPort} and re-run navigation.`
  );
}

function isSeismicTarget(t) {
  const url = (t.url || '').toLowerCase();
  const title = (t.title || '').toLowerCase();
  return url.includes('seismic.com') || title.includes('seismic');
}

async function pruneSeismicTabs(pages) {
  for (const t of pages || []) {
    if (isSeismicTarget(t) && t.id) {
      console.log(`🧹 [SEISMIC_PRUNE] Closing unwanted Seismic sales collateral tab: [${t.id}] ${safeNavigationLabel(t.url)}`);
      try {
        await closePageTarget(t.id);
      } catch (_) {}
    }
  }
}

async function _recoverNavigationInteraction(err, ocaTarget, query, options) {
  if (['OCA_PRODUCT_NOT_FOUND', 'OCA_SELECTION_FAILED'].includes(err.code)) throw err;
  if (/^CDP timeout\b/i.test(err.message)) {
    const timeout = new Error('OCA did not respond in time. The existing workspace is still open for a retry.', { cause: err });
    timeout.code = 'OCA_RESPONSE_TIMEOUT';
    throw timeout;
  }
  console.warn(`⚠️ [RECOVERY] OCA interaction error: ${err.message}. Re-establishing session via Partner Portal...`);
  try { await closePageTarget(ocaTarget.id); } catch (_) {}
  await new Promise(r => setTimeout(r, 2000));
  if (options.skipRecoveryOnStale) return { __staleTabClosed: true };
  return recoverAndLaunchFreshOCA(query, options);
}

function _isClearlyDeadOcaUrl(url) {
  return /\/logout|login_error|session_expired/i.test(String(url || ''));
}

function _partitionOcaTargets(pages = []) {
  const ocaTabs = (Array.isArray(pages) ? pages : [])
    .filter(t => !isSeismicTarget(t) && /oca\.(?:ext\.)?hpe\.com/i.test(t.url || ''));
  const deadUrlTabs = [];
  const healthyCandidates = [];
  const pendingLoginTabs = [];
  for (const tab of ocaTabs) {
    if (_isClearlyDeadOcaUrl(tab.url)) {
      deadUrlTabs.push(tab);
    } else if (isAuthenticatedExternalOcaPage(tab)) {
      healthyCandidates.push(tab);
    } else {
      pendingLoginTabs.push(tab);
    }
  }
  return { deadUrlTabs, healthyCandidates, pendingLoginTabs };
}

function _partnerTargetRank(tab) {
  const url = (tab.url || '').toLowerCase();
  if (_isLoginPageTarget(tab)) return 2;
  if (url.includes('partner.hpe.com') && (url.includes('/group/prp') || url.includes('/home'))) return 0;
  if (url.includes('partner.hpe.com')) return 1;
  return 2;
}

function _selectBestPartnerTarget(pages = []) {
  const candidates = (Array.isArray(pages) ? pages : []).filter(t => {
    if (isSeismicTarget(t)) return false;
    const url = (t.url || '').toLowerCase();
    return url.includes('partner.hpe.com') || ((url.includes('login') || url.includes('sso') || url.includes('auth')) && url.includes('hpe.com'));
  });
  candidates.sort((a, b) => _partnerTargetRank(a) - _partnerTargetRank(b));
  return candidates[0] || null;
}

async function _pruneDuplicatePartnerLoginTabs(pages) {
  const partnerTabs = (pages || []).filter(page => /^https:\/\/partner\.hpe\.com\//i.test(page.url || ''));
  if (partnerTabs.length <= 1) return false;
  const hasNonLoginPartner = partnerTabs.some(t => !/\/web\/prp/i.test(t.url || ''));
  const staleLogins = hasNonLoginPartner
    ? partnerTabs.filter(t => /\/web\/prp/i.test(t.url || ''))
    : partnerTabs.filter(t => /\/web\/prp/i.test(t.url || '')).slice(1);
  let closedAny = false;
  for (const dup of staleLogins) {
    if (!dup.id) continue;
    try {
      await closePageTarget(dup.id);
      closedAny = true;
    } catch (_) {}
  }
  return closedAny;
}

async function _closeTabList(tabs, reason) {
  for (const tab of tabs || []) {
    if (!tab?.id) continue;
    console.warn(`🧹 [${reason}] Closing stale OCA tab [${tab.id}] ${safeNavigationLabel(tab.title || tab.url)}`);
    try { await closePageTarget(tab.id); } catch (_) {}
  }
}

const OCA_HANDOFF_READY_PREDICATE = `(() => {
  if (document.querySelector('#searchProductInput, #search-config, #extended_overview_menu')) return true;
  const text = (document.body?.innerText || '').trim();
  if (/you are logged out|session expired|login failed|encountered a problem|an unexpected error|exception occurred|internal server error|weblogic bridge message/i.test(text)) return true;
  const busy = Array.from(document.querySelectorAll('.loading_div, .maui-loading-div, .toolbar_loading, .dqe-loading'))
    .filter(el => !el.closest('.blockMsg, .blockUI'))
    .some(el => el.offsetWidth > 0 && el.offsetHeight > 0);
  if (!busy && document.readyState === 'complete' && text.length === 0) {
    window.__ocaBlankSince = window.__ocaBlankSince || Date.now();
    if (Date.now() - window.__ocaBlankSince >= 4000) return true;
  } else {
    window.__ocaBlankSince = 0;
  }
  return false;
})()`;

async function _awaitOcaLoginHandoff(ocaTarget, ocaUrlLower) {
  if (!ocaUrlLower.includes('ocainternallogin')) return;
  const handoffWs = await connectWS(ocaTarget.webSocketDebuggerUrl);
  handoffWs._isOcaTarget = true;
  try {
    await waitForDOMPredicate(handoffWs, OCA_HANDOFF_READY_PREDICATE, 90000, 1000);
  } finally {
    handoffWs.close();
  }
}

async function _navigateExistingOcaTarget(ocaTarget, query, options) {
  const ocaUrlLower = (ocaTarget.url || '').toLowerCase();
  if (_isClearlyDeadOcaUrl(ocaUrlLower)) {
    console.warn(`🚨 [STALE_SESSION] OCA tab [${ocaTarget.id}] is at logged-out/error URL: ${safeNavigationLabel(ocaTarget.url)}. As OCA cannot be reloaded in-place, closing tab and recovering via Partner Portal...`);
    try { await closePageTarget(ocaTarget.id); } catch (_) {}
    await new Promise(r => setTimeout(r, 1000));
    return options.skipRecoveryOnStale ? { __staleTabClosed: true } : recoverAndLaunchFreshOCA(query, options);
  }

  console.log(`✅ Found active OCA tab: [${ocaTarget.id}] ${safeNavigationLabel(ocaTarget.title)}`);
  try {
    await _awaitOcaLoginHandoff(ocaTarget, ocaUrlLower);
    const menuCheck = await checkActiveMenuTab(ocaTarget, query, options);
    if (menuCheck.handled) {
      if (menuCheck.isStaleOrLoggedOut) {
        return options.skipRecoveryOnStale ? { __staleTabClosed: true } : recoverAndLaunchFreshOCA(query, options);
      }
      if (menuCheck.reopen) return navigateToOCAChassis(query, options);
      return menuCheck.result;
    }
    return await searchAndConfigureChassis(menuCheck.ws, query, ocaTarget, options);
  } catch (ocaErr) {
    return _recoverNavigationInteraction(ocaErr, ocaTarget, query, options);
  }
}

async function _triageAndNavigateOcaTargets(pages, query, options) {
  const { deadUrlTabs, healthyCandidates, pendingLoginTabs } = _partitionOcaTargets(pages);
  if (deadUrlTabs.length === 0 && healthyCandidates.length === 0 && pendingLoginTabs.length === 0) {
    return null;
  }

  await _closeTabList(deadUrlTabs, 'DEAD_OCA_URL');
  let orderedCandidates;
  if (healthyCandidates.length > 0) {
    await _closeTabList(pendingLoginTabs, 'STALE_OCA_LOGIN');
    orderedCandidates = healthyCandidates;
  } else {
    if (pendingLoginTabs.length > 1) {
      await _closeTabList(pendingLoginTabs.slice(0, -1), 'DUPLICATE_OCA_LOGIN');
    }
    orderedCandidates = pendingLoginTabs.slice(-1);
  }

  for (let i = 0; i < orderedCandidates.length; i++) {
    const hasNext = i < orderedCandidates.length - 1;
    const res = await _navigateExistingOcaTarget(orderedCandidates[i], query, { ...options, skipRecoveryOnStale: hasNext });
    if (!res?.__staleTabClosed) return res;
  }

  return deadUrlTabs.length > 0 ? recoverAndLaunchFreshOCA(query, options) : null;
}

/**
 * Automate navigation from Partner Portal or OCA Search page into target chassis Menu tab.
 * @param {string} chassisQuery E.g. "DL380 Gen12", "Alletra 9000", "Synergy 12000"
 * @param {object} [options] { autoScrape: boolean }
 * @returns {object} { targetUrl, pageId, baseChassisPriceUsd }
 */
async function navigateToOCAChassis(chassisQuery, options = {}) {
  const query = normalizePortalSearchQuery(chassisQuery);
  console.log(`\n===============================================================`);
  console.log(`🧭 SMART HPE OCA PORTAL AUTO-NAVIGATOR`);
  console.log(`   Target Chassis Query: "${query}"`);
  console.log(`===============================================================\n`);

  // 0. Ensure Chrome is running with remote debugging port and persistent profile
  const { ensureChromeBrowserRunning } = require('./browser_launcher.js');
  await ensureChromeBrowserRunning(getCdpPort(), 'https://partner.hpe.com/web/prp', { autoSelectFreePort: true });

  let pages = await getPageTargets();
  await pruneSeismicTabs(pages);
  // OCA may reuse the Partner Portal tab. Keep a portal tab alive before
  // closing OCA; closing Chrome's last tab terminates the CDP browser.
  if (!pages.some(page => /^https:\/\/partner\.hpe\.com\//i.test(page.url || ''))) {
    await openPartnerPortalAnchorTab('Unable to open Partner Portal for session recovery.');
    pages = await getPageTargets();
  }
  if (await _pruneDuplicatePartnerLoginTabs(pages)) {
    pages = await getPageTargets();
  }

  if (!options.forceFreshSession) {
    const ocaResult = await _triageAndNavigateOcaTargets(pages, query, options);
    if (ocaResult) return ocaResult;
  }

  // 2. Check if Partner Portal (partner.hpe.com) is open (strictly excluding Seismic)
  const partnerTarget = _selectBestPartnerTarget(pages);
  if (partnerTarget) {
    return handlePartnerPortalLaunch(partnerTarget, query, options);
  }

  // 3. Fallback: Launch Chrome and wait for session
  return waitForBrowserSession(query, options);
}

async function _closeStaleOcaTabs(pages) {
  await pruneSeismicTabs(pages);
  const partnerTabs = pages.filter(page => /^https:\/\/partner\.hpe\.com\//i.test(page.url || ''));
  if (partnerTabs.length === 0) {
    await openPartnerPortalAnchorTab('Unable to keep Partner Portal alive during recovery.');
  } else {
    await _pruneDuplicatePartnerLoginTabs(pages);
  }
  for (const t of pages) {
    if (t.url && t.url.includes('oca.ext.hpe.com')) {
      console.log(`🧹 Closing stale/broken OCA tab: [${t.id}] ${safeNavigationLabel(t.title || t.url)}`);
      try { await closePageTarget(t.id); } catch (_) {}
    }
  }
  await new Promise(r => setTimeout(r, 2000));
}

async function _resolvePartnerPortalRecoveryTarget(freshPages, query, options) {
  const partnerTarget = await _findPortalHomeTarget(freshPages) || freshPages.find(t =>
    !isSeismicTarget(t) &&
    t.url &&
    t.url.includes('partner.hpe.com') &&
    !t.url.includes('login') &&
    !t.url.includes('sso')
  );
  if (partnerTarget) return { partnerTarget };

  const loginTarget = freshPages.find(t =>
    !isSeismicTarget(t) &&
    t.url &&
    (t.url.includes('partner.hpe.com') || t.url.includes('login') || t.url.includes('sso'))
  );
  if (loginTarget) {
    const signedIn = await performAutomatedSignIn(loginTarget);
    return { partnerTarget: signedIn };
  }
  const { ensureChromeBrowserRunning } = require('./browser_launcher.js');
  await ensureChromeBrowserRunning(getCdpPort(), 'https://partner.hpe.com/web/prp', { autoSelectFreePort: true });
  return { sessionPromise: waitForBrowserSession(query, options) };
}

async function _refreshPartnerPortalHome(partnerTarget) {
  console.log(`🔄 Navigating Tab 1 to Partner Portal main page (/group/prp) to access One Config Advanced Quick Link...`);
  try {
    const ws = await connectWS(partnerTarget.webSocketDebuggerUrl, 1, 1000);
    await sendCommand(ws, 'Page.navigate', { url: 'https://partner.hpe.com/group/prp' }, 15000);
    await waitForDOMPredicate(ws, `Boolean(
      document.querySelector('#quick-links-807 a, a[href*="eServiceId=187402"], .hpe-quicklinks__item a, a.hpe-quicklinks__link') ||
      Array.from(document.querySelectorAll('a')).some(a =>
        (a.href || '').includes('eServiceId=187402') ||
        (a.innerText || '').toLowerCase().includes('one config advanced')
      ) ||
      location.pathname.includes('/web/prp') ||
      document.querySelector('#username, input[type="email"], #onepass-submit-btn') ||
      /sign\\s*in/i.test(document.title || '')
    )`, 15000, 500);
    ws.close();
  } catch (reloadErr) {
    console.warn(`⚠️ Warning navigating Partner Portal main page: ${reloadErr.message}`);
  }
}

/**
 * Stale-Session Self-Healing Recovery Protocol (INV-89).
 * Recovers from WebLogic timeouts, silent hangs, or exceptions by returning to Tab 1 (Partner Portal),
 * refreshing the portal to refresh SAML tokens and Quick links, and clicking One Config Advanced anew.
 * Never attempts in-place OCA page reloads which break WebLogic session state.
 */
async function recoverAndLaunchFreshOCA(chassisQuery = 'DL380 Gen12', options = {}) {
  const recoveryAttempt = (options.recoveryAttempt || 0) + 1;
  if (recoveryAttempt > 2) throw new Error('OCA_RECOVERY_EXHAUSTED: two fresh Partner Portal sessions failed; retain pending vendor validation.');
  options = { ...options, recoveryAttempt };
  const browser = await require('./browser_launcher').ensureChromeBrowserRunning(getCdpPort(), 'https://partner.hpe.com/web/prp', { autoSelectFreePort: true });
  if (!browser.ok) {
    const error = new Error('CDP_UNAVAILABLE: Chrome remote debugging did not become ready.');
    error.code = 'CDP_UNAVAILABLE';
    throw error;
  }
  const query = normalizePortalSearchQuery(chassisQuery);
  console.log(`\n===============================================================`);
  console.log(`🔄 [INV-89] TAB 1 STALE-SESSION SELF-HEALING RECOVERY`);
  console.log(`   Target Chassis Query: "${query}"`);
  console.log(`===============================================================\n`);

  // 1. Close any stale, frozen, or broken OCA tabs
  const pages = await getPageTargets();
  await _closeStaleOcaTabs(pages);

  // 2. Locate Tab 1 (Partner Portal)
  let freshPages = await getPageTargets();
  const { partnerTarget, sessionPromise } = await _resolvePartnerPortalRecoveryTarget(freshPages, query, options);
  if (sessionPromise) {
    return sessionPromise;
  }

  // 3. Ensure Tab 1 is on Partner Portal home (/group/prp) so Quick Links are live
  await _refreshPartnerPortalHome(partnerTarget);

  // 4. Re-acquire fresh Partner Portal target and click One Config Advanced
  freshPages = await getPageTargets();
  const reloadedPartner = freshPages.find(t => t.id === partnerTarget.id) || partnerTarget;

  return handlePartnerPortalLaunch(reloadedPartner, query, { ...options, forceFreshSession: true });
}

const BROWSER_PREFERENCES_EXPRESSION = `(() => {
  const probed = [];
  const verifiedChecked = [];
  const alreadyChecked = [];
  const failedToToggle = [];
  const toolsIcon = document.querySelector('#menu_tools, .gears, [id*="tools" i], [class*="gear" i], [title*="Tools" i], [title*="Settings" i], [title*="Preferences" i]');
  if (!toolsIcon) return { found: false, enabled: false, probed, verifiedChecked, alreadyChecked, failedToToggle, toggledCount: 0, applied: false };
  try { toolsIcon.click(); } catch (_) {}

  const candidates = Array.from(document.querySelectorAll(
    '.tools-dropdown input[type="checkbox"], .menu_tools_dropdown input, [id*="col_chooser"] input, .table-preferences input, .column-picker input'
  ));

  const targetRegex = /lead\\s*time|availability|clic|validation|status|discontinued|obsolete|start\\s*date|end\\s*date|cost|price\\s*delta|ext\\w*\\s*price|price\\s*per|power|weight|dimension|factory\\s*integrated/i;

  for (const input of candidates) {
    const label = input.closest('label')?.innerText || input.parentElement?.innerText || input.getAttribute('name') || input.getAttribute('id') || '';
    if (targetRegex.test(label)) {
      const cleanLabel = label.replace(/[\\r\\n\\t]+/g, ' ').trim();
      probed.push(cleanLabel);
      if (!input.checked) {
        try {
          input.click();
          if (!input.checked) {
            const alt = input.closest('label') || input.parentElement;
            if (alt) alt.click();
          }
          input.dispatchEvent(new Event('change', { bubbles: true }));
          input.dispatchEvent(new Event('input', { bubbles: true }));
          if (input.checked) {
            verifiedChecked.push(cleanLabel);
          } else {
            failedToToggle.push(cleanLabel);
          }
        } catch (_) {
          failedToToggle.push(cleanLabel);
        }
      } else {
        alreadyChecked.push(cleanLabel);
        verifiedChecked.push(cleanLabel);
      }
    }
  }

  let applied = false;
  try {
    const applyBtn = document.querySelector('.tools-dropdown [class*="apply" i], .tools-dropdown button[type="submit"], [id*="tools"] button[title*="Apply" i], .column-picker button.btn-primary');
    if (applyBtn && applyBtn.getClientRects().length > 0) {
      applyBtn.click();
      applied = true;
    }
  } catch (_) {}

  try {
    const closeBtn = document.querySelector('.tools-dropdown .close, [id*="tools"] .close-btn');
    if (closeBtn && closeBtn.getClientRects().length > 0) closeBtn.click();
    else if (!applied) toolsIcon.click();
  } catch (_) {}

  return {
    found: true,
    enabled: verifiedChecked.length > 0,
    probed,
    verifiedChecked,
    alreadyChecked,
    failedToToggle,
    applied,
    toggledCount: verifiedChecked.length
  };
})()`;

function _normalizePreferencesEvaluationResult(val) {
  const list = val?.verifiedChecked || val?.columnsToggled || val?.probed || [];
  return {
    found: Boolean(val?.found),
    enabled: Boolean(val?.enabled || list.length > 0),
    probed: val?.probed || list,
    verifiedChecked: val?.verifiedChecked || list,
    alreadyChecked: val?.alreadyChecked || [],
    failedToToggle: val?.failedToToggle || [],
    applied: Boolean(val?.applied),
    columnsToggled: list,
    toggledCount: val?.toggledCount !== undefined ? val.toggledCount : list.length
  };
}

/**
 * Inspects and enables OCA WebLogic Tools / Gears Menu (#menu_tools / .gears)
 * to uncover hidden attribute columns (e.g. Lead Times, CLIC Status, Technical Specs).
 * Performs two-pass verified toggling to confirm checkbox state and clicks modal Apply buttons.
 * @param {WebSocket} ws CDP WebSocket connection to active OCA tab
 * @returns {Promise<{ found: boolean, enabled: boolean, probed: string[], verifiedChecked: string[], alreadyChecked: string[], failedToToggle: string[], applied: boolean, toggledCount: number, error?: string }>}
 */
async function inspectAndEnableToolsMenu(ws) {
  if (!ws) return { found: false, enabled: false, probed: [], verifiedChecked: [], alreadyChecked: [], failedToToggle: [], applied: false, toggledCount: 0, reason: 'NO_CDP_SESSION' };

  try {
    if (typeof ws.evaluate === 'function') {
      const val = await ws.evaluate(BROWSER_PREFERENCES_EXPRESSION);
      return _normalizePreferencesEvaluationResult(val);
    }

    const res = await sendCommand(ws, 'Runtime.evaluate', {
      expression: BROWSER_PREFERENCES_EXPRESSION,
      returnByValue: true
    }, 15000);
    return _normalizePreferencesEvaluationResult(res?.result?.value);
  } catch (err) {
    return { found: false, enabled: false, probed: [], verifiedChecked: [], alreadyChecked: [], failedToToggle: [], applied: false, toggledCount: 0, error: err.message };
  }
}

// CLI runner support
if (require.main === module) {
  const { safeWriteJsonAtomic } = require('../system/fs_compat');
  const startedAt = new Date().toISOString();
  const receiptPath = path.join(PROJECT_ROOT, 'outputs', 'history', 'oca_sessions', `navigation-${Date.now()}.json`);
  const saveReceipt = fields => {
    safeWriteJsonAtomic(receiptPath, { schemaVersion: 1, startedAt, finishedAt: new Date().toISOString(),
      navigatorSha256: require('crypto').createHash('sha256').update(require('fs').readFileSync(__filename)).digest('hex'),
      query: chassisArg, cdpPort: getCdpPort(), ...fields });
    console.log(`Session receipt: ${path.relative(PROJECT_ROOT, receiptPath)}`);
  };
  const chassisArg = process.argv.slice(2).find((arg, idx, arr) => !arg.startsWith('--') && arr[idx - 1] !== '--handoff-file') || 'DL380 Gen12';
  const handoffFlagIdx = process.argv.indexOf('--handoff-file');
  const handoffFile = handoffFlagIdx !== -1 && process.argv[handoffFlagIdx + 1] ? String(process.argv[handoffFlagIdx + 1]).trim() : null;
  const isRecover = process.argv.includes('--recover') || process.argv.includes('--fresh');
  const runner = isRecover ? recoverAndLaunchFreshOCA(chassisArg) : navigateToOCAChassis(chassisArg);
  runner
    .then(res => {
      if (handoffFile) {
        safeWriteJsonAtomic(handoffFile, {
          schemaVersion: 1,
          capturedAt: new Date().toISOString(),
          query: chassisArg,
          pageId: res.pageId || null,
          targetUrl: safeNavigationLabel(res.targetUrl),
          selectedCandidate: res.selectedCandidate || null,
          chassisDiscovery: res.chassisDiscovery || null
        });
      }
      saveReceipt({ status: res.status, pageId: res.pageId || null, targetUrl: safeNavigationLabel(res.targetUrl),
        selectedBaseSku: res.selectedCandidate?.sku || null,
        vendorAcceptance: 'NOT_EVALUATED', cloudSync: 'NOT_EVALUATED' });
      console.log('🎉 OCA Navigation Complete:', res);
      try { require('./cdp.js').disconnectDebuggerSockets(); } catch (_) {}
      process.exit(0);
    })
    .catch(err => {
      saveReceipt({ status: 'FAILED', code: err.code || 'OCA_NAVIGATION_FAILED', error: safeNavigationLabel(err.message),
        vendorAcceptance: 'NOT_EVALUATED', cloudSync: 'NOT_EVALUATED' });
      console.error('❌ OCA Navigation Error:', err.message);
      try { require('./cdp.js').disconnectDebuggerSockets(); } catch (_) {}
      process.exit(1);
    });
}

module.exports = {
  navigateToOCAChassis,
  recoverAndLaunchFreshOCA,
  searchAndConfigureChassis,
  discoverChassisCandidates,
  _sortAndFilterEligibleCandidates,
  normalizeProductText,
  normalizePortalSearchQuery,
  extractModelGeneration,
  isExactProductCandidate,
  isDefaultChassisCandidate,
  buildPasswordFieldVerification,
  activeConfigurationMatches,
  waitForDOMPredicate,
  inspectAndEnableToolsMenu,
  buildSelectAndClickExpression,
  buildDiscoveryExpression,
  CHECK_ACTIVE_MENU_TAB_SCRIPT,
  _partitionOcaTargets,
  _selectBestPartnerTarget,
  _waitForOcaTabOrLoginRedirect
};
