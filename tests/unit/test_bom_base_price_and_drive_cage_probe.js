'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  parseBomLifecycleBadge,
  parseBomGridRows,
  applyBomPricesToChassisDiscovery
} = require('../../scripts/lib/scraper/bom_base_price.js');
const { _rankBackplaneCandidates } = require('../../scripts/lib/scraper/drive_cage_selector_probe.js');

test('parseBomLifecycleBadge extracts 90/OB/CS/DS prefixes without corrupting SKU', () => {
  assert.deepEqual(parseBomLifecycleBadge('90R4G55B'), {
    sku: 'R4G55B',
    lifecycleStatus: 'EOL Warning (90-Day)',
    badge: '90'
  });
  assert.deepEqual(parseBomLifecycleBadge('OB Q1H70A#AC3'), {
    sku: 'Q1H70A#AC3',
    lifecycleStatus: 'Obsolete (OB)',
    badge: 'OB'
  });
  assert.deepEqual(parseBomLifecycleBadge('P72174-B21'), {
    sku: 'P72174-B21',
    lifecycleStatus: 'Active',
    badge: ''
  });
});

test('parseBomGridRows extracts exact positive, verified zero, and unpriced rows', () => {
  const rows = [
    ['Hierarchy', 'Qty', '', 'Product #', 'Product Description', 'HPE Recommended', 'Icon Name', 'Config Name', 'Est. Lead Time', 'Start', 'Disc', 'Obs', 'Unit Price (USD)', 'Ext. Price (USD)'],
    ['(1)', '1', '', '90R4G55B', 'HPE SN3600B 16Gb Switch', '', 'Icon #1', 'Switch #1', '4', '09/07/2021', '01/31/2027', '02/28/2027', '13,899.00', '13,899.00'],
    ['(1)', '1', '', 'S3L12A', 'HPE Alletra Storage MP X10000 Base Configuration', '', 'Icon #1', 'X10k', '', '01/01/2025', '', '', '0.00', '0.00'],
    ['(1)', '1', '', 'P80432-B21', 'Unpriced Kit', '', 'Icon #1', 'DL580', '', '', '', '', 'NA', 'NA']
  ];
  const parsed = parseBomGridRows(rows);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].sku, 'R4G55B');
  assert.equal(parsed[0].unitPriceUsd, 13899);
  assert.equal(parsed[0].priceVerified, true);
  assert.equal(parsed[0].leadTimeDays, 4);
  assert.equal(parsed[0].lifecycleStatus, 'EOL Warning (90-Day)');

  assert.equal(parsed[1].sku, 'S3L12A');
  assert.equal(parsed[1].unitPriceUsd, 0);
  assert.equal(parsed[1].priceVerified, true);

  assert.equal(parsed[2].sku, 'P80432-B21');
  assert.equal(parsed[2].unitPriceUsd, null);
  assert.equal(parsed[2].priceVerified, false);
});

test('applyBomPricesToChassisDiscovery updates only priceVerified matching candidates', () => {
  const discovery = {
    selectedSku: 'R4G55B',
    candidates: [
      { sku: 'R4G55B', listPriceUsd: 0, leadTime: '', status: 'Active' },
      { sku: 'R7R97A', listPriceUsd: 0, leadTime: '', status: 'Active' }
    ]
  };
  const updated = applyBomPricesToChassisDiscovery(discovery, [
    {
      sku: 'R4G55B',
      isTopLevel: true,
      unitPriceUsd: 13899,
      priceVerified: true,
      leadTime: '4 days',
      leadTimeDays: 4,
      startDate: '09/07/2021',
      discontinuedDate: '01/31/2027',
      lifecycleStatus: 'EOL Warning (90-Day)'
    }
  ]);
  assert.equal(updated, 1);
  assert.equal(discovery.candidates[0].listPriceUsd, 13899);
  assert.equal(discovery.candidates[0].priceVerified, true);
  assert.equal(discovery.candidates[0].priceSource, 'OCA_BOM_TAB');
  assert.equal(discovery.candidates[0].status, 'EOL Warning (90-Day)');
  assert.equal(discovery.candidates[1].listPriceUsd, 0);
});

test('_rankBackplaneCandidates prioritizes U.3 Tri-Mode SFF cages cleanly', () => {
  const ranked = _rankBackplaneCandidates([
    { sku: 'P55085-B21', description: 'HPE ProLiant DL385 Gen11 4LFF SAS/SATA Mid Tray Backplane Kit' },
    { sku: 'P48895-B21', description: 'HPE ProLiant DL360 Gen11 8SFF x1 U.3 Tri-Mode Backplane Kit' }
  ]);
  assert.equal(ranked[0].sku, 'P48895-B21');
});

test('_restoreBackplane retries past a transient CDP timeout inside the retry loop and succeeds cleanly', async () => {
  const { _restoreBackplane } = require('../../scripts/lib/scraper/drive_cage_selector_probe.js');
  let attemptZeroRead = 0;
  let qtyState = '1';
  const sendCommandMock = async (_ws, method, params) => {
    const expr = params?.expression || '';
    if (expr.includes('loading_div')) return { result: { value: false } };
    if (expr.includes('scrollIntoView')) return { result: { value: true } };
    if (expr.includes('popup-menu-body')) return { result: { value: { status: 'CLICKED_POPUP' } } };
    if (expr.includes('selectedQty_')) {
      attemptZeroRead++;
      if (attemptZeroRead === 2) throw new Error('CDP timeout (90000 ms) waiting for: Runtime.evaluate');
      if (attemptZeroRead >= 4) qtyState = '0';
      return { result: { value: { present: true, qtyText: qtyState, hotPlugCount: 0 } } };
    }
    return { result: { value: true } };
  };
  const restored = await _restoreBackplane({}, sendCommandMock, { id: 'item_tr_P74743-B21_smartChassis' }, 'P74743-B21', async () => {});
  assert.equal(restored.qtyText, '0');
  assert.ok(attemptZeroRead >= 4);
});

test('_expandDriveSectionsOnly ignores ReadOnly/hidden checkboxes and avoids synchronous triple event firing', async () => {
  const { _expandDriveSectionsOnly } = require('../../scripts/lib/scraper/drive_cage_selector_probe.js');
  const expressions = [];
  await _expandDriveSectionsOnly({}, async (_ws, _m, p) => {
    expressions.push(p?.expression || '');
    return { result: { value: false } };
  }, async () => {});
  assert.ok(expressions.length >= 1);
  const expandExpr = expressions[0];
  assert.ok(expandExpr.includes('!el.checked && el.offsetWidth > 0 && el.offsetHeight > 0'));
  assert.ok(expandExpr.includes('readonly'));
  assert.ok(expandExpr.includes('setTimeout'));
  assert.equal(expandExpr.includes('jQuery(driveShowmore)'), false);
  assert.equal(expandExpr.includes("dispatchEvent(new Event('change'"), false);
});

test('_buildSetQtyClickExpr uses deferred setTimeout click rather than blocking Runtime.evaluate', () => {
  const { _buildSetQtyClickExpr } = require('../../scripts/lib/scraper/drive_cage_selector_probe.js');
  const expr = _buildSetQtyClickExpr('item_tr_P74743-B21_smartChassis_smartChassisDriveCage');
  assert.ok(expr.includes('setTimeout'));
  assert.ok(expr.includes('dispatchEvent(new MouseEvent(\'click\''));
});
