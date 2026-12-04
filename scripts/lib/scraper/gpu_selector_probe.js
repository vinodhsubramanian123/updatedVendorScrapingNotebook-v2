'use strict';

const { _setSelectorRowQty, _ensureMenuAndRowVisible } = require('./drive_cage_selector_probe.js');
const { cleanBaseSKU, isValidHpeSKU } = require('../catalog/sku.js');
const { sleep } = require('./cdp.js');

const MODE = 'item_tr_P75008-B21_GPUModeSection_GPUModuleChoice';
const RISER = 'item_tr_P74685-B21_riserCardsSection_riserCards';
const TRIGGER = 'P75008-B21+P74685-B21';

const READ_ACCELERATORS = `(() => [...document.querySelectorAll('tr.item_tr[id*="graphicsOptionsSection_graphicsChoice"]')]
  .filter(row => row.getClientRects().length && !row.closest('table.UavailableTable'))
  .map(row => [...row.cells].map(cell => cell.innerText.trim())))()`;

function parseAcceleratorRows(rows) {
  const entries = new Map();
  for (const cells of rows) {
    const [rawSku, description, , listPrice, , leadTime, startDate, discontinuedDate, obsoleteDate] = cells;
    const badge = String(rawSku || '').match(/^(OB|CS|90|DS|PVT)\s+/i)?.[1]?.toUpperCase() || '';
    const sku = cleanBaseSKU(String(rawSku || '').replace(/^(OB|CS|90|DS|PVT)\s+/i, ''));
    if (!isValidHpeSKU(sku) || !description || badge === 'OB') continue;
    entries.set(sku, {
      sku, rawSku, badge, description, listPrice, leadTime, startDate, discontinuedDate, obsoleteDate,
      parentCategory: 'Graphics & GPU',
      subCategory: 'GPU Accelerators (GPU Mode + Captive Riser Selector)',
      conditionType: 'SELECTOR_STATE_CONDITIONAL',
      conditionKey: 'gpuModeSelector',
      operator: 'requires_selection',
      selectorTriggerSku: TRIGGER,
      ruleContext: 'Revealed with GPU Mode P75008-B21 and captive riser P74685-B21 at quantity 1.',
      visibilityReason: 'REVEALED_BY_PORTAL_SELECTOR',
      visibleAtDefaultC: false,
      observedInPortal: true,
      portalVerificationRequired: true
    });
  }
  return [...entries.values()];
}

async function probeDl380aGpuSkus(ws, sendCommand, { setQty = _setSelectorRowQty, readQty = _ensureMenuAndRowVisible } = {}) {
  for (const row of [MODE, RISER]) {
    const state = await readQty(ws, sendCommand, row, sleep);
    if (!state?.present || state.qtyText !== '0') throw new Error('DL380a GPU selector probe requires both visible selectors at quantity zero.');
  }

  async function setAndVerify(row, quantity) {
    const state = await setQty(ws, sendCommand, row, quantity, sleep, readQty);
    if (!state?.present || state.qtyText !== String(quantity)) throw new Error(`GPU selector quantity ${quantity} was not verified for ${row}`);
  }

  let conditionalSkus;
  let captureError;
  const restoreErrors = [];
  const touched = [];
  try {
    for (const row of [MODE, RISER]) {
      touched.unshift(row);
      await setAndVerify(row, 1);
    }
    const result = await sendCommand(ws, 'Runtime.evaluate', { expression: READ_ACCELERATORS, returnByValue: true }, 15000);
    conditionalSkus = parseAcceleratorRows(result?.result?.value ?? []);
  } catch (error) {
    captureError = error;
  } finally {
    for (const row of touched) {
      try { await setAndVerify(row, 0); } catch (error) { restoreErrors.push(error.message); }
    }
  }

  if (restoreErrors.length) throw new Error(`GPU_SELECTOR_RESTORE_FAILED: ${restoreErrors.join(', ')}`, { cause: captureError });
  if (captureError) throw captureError;
  for (const row of [MODE, RISER]) {
    const restored = await readQty(ws, sendCommand, row, sleep);
    if (!restored?.present || restored.qtyText !== '0') throw new Error(`GPU_SELECTOR_RESTORE_FAILED: final readback for ${row}`);
  }
  if (!conditionalSkus.length) throw new Error('DL380a GPU selectors exposed no active accelerator rows.');
  return { conditionalSkus, observedSelector: { selector: 'gpuModeSelector', value: TRIGGER, restored: true } };
}

module.exports = { probeDl380aGpuSkus, parseAcceleratorRows };
