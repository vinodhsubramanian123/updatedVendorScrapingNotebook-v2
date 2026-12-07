'use strict';

const test = require('node:test');
const { afterEach } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx-js-style');

const { parseSkuLines } = require('../../scripts/lib/boq/boq_parser.js');
const { generateProfessionalBOQ } = require('../../scripts/lib/boq/generate_boq_xlsx.js');

const LOM_HEADERS = ['Item #', 'Part Number', 'Product Description', 'Qty', 'Set'];

test('VendorSolution comparison keeps Set merged within each configuration and defaults to one', async () => {
  const { prepareComparisonLayout } = await import('../../scripts/lib/boq/prepare_comparison_boq.mjs');
  const sheet = XLSX.utils.aoa_to_sheet([
    ['List No.1'], LOM_HEADERS, [1, '00017', 'Compute', 1, 4], [2, 'CPU-01', 'Processor', 2],
    ['List No.2'], LOM_HEADERS, [1, '00017', 'Compute', 1, 4], [2, 'SSD-01', 'Drive', 3],
    ['List No.3'], LOM_HEADERS.slice(0, 4), [1, 'NIC-01', 'Adapter', 7], [2, 'NIC-02', 'Cable', 1]
  ]);
  sheet['!merges'] = [XLSX.utils.decode_range('E3:E4')];
  const { matrix, merges, lineCount, extendedQuantitySum } = prepareComparisonLayout(sheet, 'LOM');

  assert.deepStrictEqual(matrix, [
    ['Qty', 'Part Number', 'Description', 'Set'],
    [1, '00017', 'Compute', 4],
    [2, 'CPU-01', 'Processor', null],
    [null, null, null, null],
    [1, '00017', 'Compute', 4],
    [3, 'SSD-01', 'Drive', null],
    [null, null, null, null],
    [7, 'NIC-01', 'Adapter', 1],
    [1, 'NIC-02', 'Cable', null]
  ]);
  assert.deepStrictEqual(merges.map(XLSX.utils.encode_range), ['D2:D3', 'D5:D6', 'D8:D9']);
  assert.strictEqual(lineCount, 6);
  assert.strictEqual(extendedQuantitySum, 36);
});

test('VendorSolution comparison keeps explicit overrides and preserves known extended quantities', async () => {
  const { prepareComparisonLayout } = await import('../../scripts/lib/boq/prepare_comparison_boq.mjs');
  const sheet = XLSX.utils.aoa_to_sheet([
    ['List No.1'], LOM_HEADERS, [1, 'BASE-01', 'Base', 4, 4],
    [2, 'PART-01', 'Override', 2, 1], [3, 'PART-02', 'Component', 8],
    ['List No.2'], LOM_HEADERS, [1, 'SPARE-01', 'Loose spare', 3]
  ]);
  const layout = prepareComparisonLayout(sheet, 'LOM', 'total');
  assert.deepStrictEqual(layout.merges, []);
  assert.deepStrictEqual(layout.matrix.slice(1).map(([qty, , , set]) => [qty, set]), [
    [1, 4], [2, 1], [2, 4], [null, null], [3, 1]
  ]);
  assert.strictEqual(layout.extendedQuantitySum, 17);

  sheet.D5.v = 7;
  assert.throws(() => prepareComparisonLayout(sheet, 'LOM', 'total'), /not divisible by Set 4/);
});

test('VendorSolution comparison keeps named configurations and checks the repeated summary', async () => {
  const { prepareComparisonLayout } = await import('../../scripts/lib/boq/prepare_comparison_boq.mjs');
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Hewlett Packard Enterprise'], ['Quantity', 'SKU', 'Description'],
    [1, 'BASE-01', 'Compute'], [2, 'PART-01', 'Processor'],
    [], ['LOM BTS'], LOM_HEADERS,
    [1, null, 'Primary storage', null, 3],
    [1, 'BASE-02', 'Appliance', 1], [2, 'PART-02', 'Drive', 4], ['Total'],
    [2, null, 'Spare parts', null, 2],
    [1, 'PART-02', 'Spare drive', 1], ['Total'],
    [], ['LOM'], ['Item', 'Description', null, 'Qty'],
    [1, 'Primary storage', null, 3], [2, 'Spare parts', null, 2], [null, 'Total']
  ]);
  sheet['!merges'] = ['A1:C1', 'E8:E11', 'E12:E14'].map(XLSX.utils.decode_range);
  const { matrix, merges, lineCount, extendedQuantitySum } = prepareComparisonLayout(sheet, 'LOM');
  assert.deepStrictEqual(merges.map(XLSX.utils.encode_range), ['D2:D3', 'D5:D7']);
  assert.deepStrictEqual(matrix[4], [null, null, 'Primary storage', 3]);
  assert.deepStrictEqual(matrix[8], [null, null, 'Spare parts', null]);
  assert.deepStrictEqual(matrix[9], [1, 'PART-02', 'Spare drive', 2]);
  assert.strictEqual(lineCount, 5);
  assert.strictEqual(extendedQuantitySum, 20);

  sheet.D18.v = 4;
  assert.throws(() => prepareComparisonLayout(sheet, 'LOM'), /does not match a detail configuration/);
});

test('BOQ Parser & Excel Generator Robustness Tests', async (t) => {
  // 1. Tests for boq_parser.js
  
  await t.test('boq_parser.js - parses valid standard buffers (TSV/CSV)', () => {
    const lines = [
      'Qty\tSKU\tDescription\tPrice',
      '2\tP12345-B21\tHPE ProLiant DL380 Gen11\t$5,000.00',
      '10\t865414-B21\tHPE 800W Flex Slot Platinum Hot Plug Low Halogen Power Supply Kit\t$250.00'
    ];
    const result = parseSkuLines(lines);
    assert.strictEqual(result.items.length, 2);
    assert.strictEqual(result.items[0].sku, 'P12345-B21');
    assert.strictEqual(result.items[0].quantity, 2);
    assert.strictEqual(result.items[0].unitPriceUsd, 5000);
    assert.strictEqual(result.items[1].sku, '865414-B21');
    assert.strictEqual(result.items[1].quantity, 10);
    assert.strictEqual(result.items[1].unitPriceUsd, 250);
  });

  await t.test('boq_parser.js - ambiguous column headers', () => {
    const lines = [
      'Count,Part #,Product Name,Unit Price',
      '3,P12345-B21,Server A,$1000',
      '1,865414-B21,Power Supply B,$100'
    ];
    const result = parseSkuLines(lines);
    assert.strictEqual(result.items.length, 2);
    assert.strictEqual(result.items[0].sku, 'P12345-B21');
    assert.strictEqual(result.items[0].quantity, 3);
    assert.strictEqual(result.items[0].unitPriceUsd, 1000);
  });

  await t.test('boq_parser.js - malformed/corrupted data (empty files, whitespace, negative quantities)', () => {
    const lines = [
      '',
      '   ',
      'invalid line no sku',
      '1x P12345-B21 (bad description) $500', 
      'Qty\tSKU\tDesc\tPrice',
      ' -1 \t P55555-B21 \t Desc \t -50 ',
      ' 1 \t 865414-B21 \t Desc \t $1,000.50 '
    ];
    const result = parseSkuLines(lines);
    assert.ok(result.items.length >= 2, 'Should not crash on malformed data');
    const hasP1 = result.items.find(i => i.sku === 'P12345-B21');
    assert.ok(hasP1, 'Should parse freeform fallback');
  });

  await t.test('boq_parser.js - multi-sheet workbooks with mixed summary and hardware tabs', () => {
    const wb = XLSX.utils.book_new();
    const wsSummary = XLSX.utils.aoa_to_sheet([['Summary'], ['Ignore this sheet']]);
    const wsHardware = XLSX.utils.aoa_to_sheet([
      ['SKU Number', 'Qty', 'Description'],
      ['P12345-B21', 5, 'Compute Node']
    ]);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');
    XLSX.utils.book_append_sheet(wb, wsHardware, 'Hardware');
    
    const allLines = [];
    wb.SheetNames.forEach(sheetName => {
      const csv = XLSX.utils.sheet_to_csv(wb.Sheets[sheetName]);
      allLines.push(...csv.split('\n'));
    });
    
    const result = parseSkuLines(allLines);
    assert.strictEqual(result.items.length, 1);
    assert.strictEqual(result.items[0].sku, 'P12345-B21');
    assert.strictEqual(result.items[0].quantity, 5);
  });

  // 2. Tests for generate_boq_xlsx.js

  const TEMP_XLSX = path.join(__dirname, 'test_temp_boq.xlsx');

  afterEach(() => {
    if (fs.existsSync(TEMP_XLSX)) fs.unlinkSync(TEMP_XLSX);
  });

  await t.test('generate_boq_xlsx.js - single item list & 500+ item list & empty list', () => {
    // Empty item list must fail closed rather than generating a blank deliverable
    const evalEmpty = {
      budgetOptimization: { currentBomCostUsd: 0 },
      conflictGraph: { rankedSolutions: [{ rank: 1, skuList: [] }] }
    };
    assert.throws(() => generateProfessionalBOQ(evalEmpty, TEMP_XLSX, null, 1, { diagnostic: true }), /zero candidate items/i);
    
    // Single item list
    const evalSingle = {
      budgetOptimization: { currentBomCostUsd: 1000 },
      conflictGraph: {
        rankedSolutions: [{
          rank: 1, 
          skuList: [{ sku: 'P12345-B21', quantity: 2, unitPriceUsd: 500, category: 'Standard' }]
        }]
      }
    };
    generateProfessionalBOQ(evalSingle, TEMP_XLSX, null, 1, { diagnostic: true });
    let wb = XLSX.readFile(TEMP_XLSX, { cellFormula: true, cellStyles: true, cellNF: true });
    
    let wsBaseBom = wb.Sheets['Base BOM'];
    let valA2 = wsBaseBom['A2'] ? wsBaseBom['A2'].v : null;
    assert.strictEqual(valA2, 'P12345-B21');
    let formulaF2 = wsBaseBom['F2'] ? wsBaseBom['F2'].f : null;
    assert.strictEqual(formulaF2, 'B2*E2');

    // 500+ items list
    const hugeList = [];
    for(let i=0; i<550; i++) {
      hugeList.push({ sku: 'P999' + i + '-B21', quantity: 1, unitPriceUsd: 10, category: 'Standard' });
    }
    const evalHuge = {
      budgetOptimization: { currentBomCostUsd: 5500 },
      conflictGraph: { rankedSolutions: [{ rank: 1, skuList: hugeList }] }
    };
    generateProfessionalBOQ(evalHuge, TEMP_XLSX, null, 1, { diagnostic: true });
    wb = XLSX.readFile(TEMP_XLSX, { cellFormula: true, cellStyles: true, cellNF: true });
    wsBaseBom = wb.Sheets['Base BOM'];
    let valA551 = wsBaseBom['A551'] ? wsBaseBom['A551'].v : null;
    assert.strictEqual(valA551, 'P999549-B21');
  });

  await t.test('generate_boq_xlsx.js - Verify all required sheets are present and styled', () => {
    const evalData = {
      budgetOptimization: { currentBomCostUsd: 100 },
      conflictGraph: { rankedSolutions: [{ rank: 1, skuList: [{ sku: 'P12345-B21', quantity: 1, unitPriceUsd: 100, category: 'Standard' }] }] }
    };
    generateProfessionalBOQ(evalData, TEMP_XLSX, null, 1, { diagnostic: true });
    const wb = XLSX.readFile(TEMP_XLSX, { cellFormula: true, cellStyles: true, cellNF: true });
    
    const expectedSheets = [
      "Summary", 
      "Base BOM", 
      "Missing Dependencies", 
      "Strategy Add-ons"
    ];
    
    expectedSheets.forEach(sheetName => {
      assert.ok(wb.SheetNames.includes(sheetName), 'Missing sheet: ' + sheetName);
      const ws = wb.Sheets[sheetName];
      if (ws['A1'] && ws['A1'].s) {
        assert.ok(ws['A1'].s, 'Sheet ' + sheetName + ' A1 should have styles applied');
      }
    });
  });
});
