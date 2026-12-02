'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('vm');
const { JSDOM } = require('jsdom');
const { selectAmbientRow } = require('../../scripts/lib/scraper/ambient_row_probe');
test('reopens the hardware menu to verify the selection after OCA switches tabs', async () => {
  const selected = { id: 'a27', sku: 'P79555-B21', selected: true };
  let menu = false;
  const restoreMenu = test.mock.fn(async () => { menu = true; });
  const send = async (_ws, _method, { expression }) => ({
    result: { value: expression.includes('const el =')
      ? { success: true }
      : { ambient: menu ? [selected] : [], loading: false } }
  });
  const readback = await selectAmbientRow(null, send, selected, { restoreMenu, pause: async () => {} });
  assert.equal(restoreMenu.mock.callCount(), 1);
  assert.deepEqual(readback.ambient, [selected]);
});

test('restores the same ambient SKU after OCA replaces the row and changes its ID', async () => {
  const dom = new JSDOM('<table><tr id="ambient-new" class="item_tr" data-elementid="temperatureSection_ambientTemperature"><td class="item_desc">27C Maximum</td><td class="item_qty"><div class="item_qty_div">0</div></td><td><span class="_pid">P79555-B21</span></td></tr></table>');
  const document = dom.window.document;
  const row = document.getElementById('ambient-new');
  const control = row.querySelector('.item_qty_div');
  control.scrollIntoView = () => {};
  control.addEventListener('click', () => {
    row.classList.add('selected_item');
    row.id = 'ambient-after-click';
  });
  const send = async (_, method, args) => ({ result: { value: vm.runInNewContext(args.expression, { document }) } });
  try {
    const selected = await selectAmbientRow(null, send, { id: 'ambient-old', sku: 'P79555-B21' }, { pause: async () => {}, timeoutMs: 1000 });
    assert.equal(selected.ambient[0].id, 'ambient-after-click');
    assert.equal(selected.ambient[0].selected, true);
  } finally {
    dom.window.close();
  }
});

test('ambient row selection clicks the inner portal control and verifies selected state', async () => {
  const dom = new JSDOM('<table><tr id="ambient27" class="item_tr" data-elementid="temperatureSection_ambientTemperature"><td class="item_desc">27C Maximum</td><td class="item_qty"><div class="item_qty_div">0</div></td><td><span class="_pid">P79555-B21</span></td></tr></table>');
  const document = dom.window.document;
  const row = document.getElementById('ambient27');
  row.querySelector('.item_qty_div').scrollIntoView = () => {};
  row.querySelector('.item_qty_div').addEventListener('click', () => row.classList.add('selected_item'));
  const send = async (_, method, args) => ({ result: { value: vm.runInNewContext(args.expression, { document }) } });
  const selected = await selectAmbientRow(null, send, { id: 'ambient27' }, { pause: async () => {} });
  assert.equal(selected.ambient[0].selected, true);
  row.classList.add('unavailable');
  assert.equal(await selectAmbientRow(null, send, { id: 'ambient27' }), null);
  dom.window.close();
});
