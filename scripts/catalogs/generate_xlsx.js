/**
 * generate_xlsx.js — Generic HPE OCA Catalog Excel Generator (with Color-Coded Diffs)
 * Usage: node scripts/generate_xlsx.js <output_xlsx_path>
 *
 * Derives ALL file paths from the xlsx output path — ZERO hardcoded product names.
 * TSV intermediates are read from:  <xlsx_dir>/intermittent_scraps/<prefix>_Catalog_*.tsv
 * Category drill-down sheets are generated dynamically from SKU data — no hardcoded list.
 * Uses xlsx-js-style for cell styling (Green=Added, Red=Removed, Amber=Price Changed).
 */

'use strict';

const fs   = require('fs');
const XLSX = require('xlsx-js-style');
const path = require('path');
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

/**
 * Sanitize a string for use as an Excel sheet name.
 * - Strips illegal characters: : \ / ? * [ ]
 * - Truncates to 31 characters (Excel limit)
 * - Deduplicates collisions by appending _2, _3, etc.
 * @param {string} name - Raw category name
 * @param {string[]} existingNames - Already-used sheet names for collision detection
 * @returns {string} Safe, unique sheet name
 */
function sanitizeSheetName(name, existingNames) {
  let safe = String(name)
    .replace(/[:\\/?*[\]]/g, '')  // Strip Excel-illegal characters
    .replace(/^'+|'+$/g, '')       // Strip leading/trailing single quotes
    .trim();
  if (safe.length === 0) safe = 'Sheet';
  safe = safe.substring(0, 31);

  // Deduplicate: if collision, append _2, _3, etc.
  let candidate = safe;
  let counter = 2;
  while (existingNames.includes(candidate)) {
    const suffix = `_${counter}`;
    candidate = safe.substring(0, 31 - suffix.length) + suffix;
    counter++;
  }
  return candidate;
}

function toPosixRelative(filePath) {
  const normalized = String(filePath || '').replace(/\\/g, '/');
  const idx = normalized.indexOf('/outputs/');
  if (idx >= 0) return normalized.slice(idx + 1);
  if (normalized.startsWith('outputs/')) return normalized;
  return path.relative(PROJECT_ROOT, path.resolve(filePath)).replace(/\\/g, '/');
}

// ── Argument handling ─────────────────────────────────────────────────────────
const xlsxPath = process.argv[2];
if (!xlsxPath) {
  console.error('Usage: node scripts/generate_xlsx.js <outputs/.../Foo_OCA_Catalog.xlsx>');
  process.exit(1);
}

const targetDir = path.dirname(xlsxPath);
const scrapsDir = path.join(targetDir, 'intermittent_scraps');

// Derive clean prefix: DL380_Gen12_SFF_OCA_Catalog.xlsx → DL380_Gen12_SFF
const xlsxBase   = path.basename(xlsxPath, '.xlsx');         // e.g. DL380_Gen12_SFF_OCA_Catalog
const filePrefix = xlsxBase.replace(/_OCA_Catalog$/, '');    // e.g. DL380_Gen12_SFF

// ── TSV parser — required: exits on missing; optional: returns empty ─────────
function parseTSV(filepath, { required = true } = {}) {
  if (!fs.existsSync(filepath)) {
    if (required) {
      console.error(`ERROR: TSV not found: ${filepath}`);
      process.exit(1);
    }
    console.warn(`⚠️  Optional TSV not found (skipping sheet): ${filepath}`);
    return { headers: [], data: [] };
  }
  const lines   = fs.readFileSync(filepath, 'utf-8').split('\n');
  const headers = lines[0].split('\t');
  const data    = lines.slice(1).filter(l => l.trim()).map(line => {
    const cells = line.split('\t');
    const obj   = {};
    headers.forEach((h, i) => { obj[h] = cells[i] || ''; });
    return obj;
  });
  return { headers, data };
}

// ── Load TSV files ─────────────────────────────────────────────────────────
// Hardware TSVs are required. Services TSV is optional (generated only when
// service entries are present in the scrape).
const skuData      = parseTSV(path.join(scrapsDir, `${filePrefix}_Catalog_SKUs.tsv`));
const rulesData    = parseTSV(path.join(scrapsDir, `${filePrefix}_Catalog_Rules.tsv`));
const summaryData  = parseTSV(path.join(scrapsDir, `${filePrefix}_Catalog_Summary.tsv`));
const servicesData = parseTSV(path.join(scrapsDir, `${filePrefix}_Services_SKUs.tsv`), { required: false });
const unavailableRulesData = parseTSV(path.join(scrapsDir, `${filePrefix}_Unavailable_Rules.tsv`), { required: false });

// ── Build workbook ────────────────────────────────────────────────────────────
const wb = XLSX.utils.book_new();

// ── Column widths for lossless SKU schema (base, vendor attributes, diff) ────
// GAP FIX #2: Added Subcategory Min Qty column between Constraint Text and Subcategory Max Qty
const SKU_COL_WIDTHS = [
  { wch: 25 }, // Main Category
  { wch: 35 }, // Sub-Category
  { wch: 70 }, // Hierarchy Path
  { wch: 22 }, // Component Role
  { wch: 15 }, // Constraint Text
  { wch: 15 }, // Subcategory Min Qty
  { wch: 15 }, // Subcategory Max Qty
  { wch: 60 }, // Table Rule/Note
  { wch: 16 }, // Product #
  { wch: 14 }, // Option Type
  { wch: 70 }, // Description
  { wch: 12 }, // Current Qty
  { wch: 16 }, // Unit Price (USD)
  { wch: 16 }, // Cost (USD)
  { wch: 16 }, // Price Delta (USD)
  { wch: 18 }, // Extended Price (USD)
  { wch: 15 }, // Price per GB (USD)
  { wch: 14 }, // HPE Recommended
  { wch: 24 }, // Availability
  { wch: 18 }, // Lead Time
  { wch: 16 }, // Lead Time Days
  { wch: 30 }, // Speed Tier
  { wch: 24 }, // Lead Time Source
  { wch: 18 }, // CLIC Status
  { wch: 20 }, // Lifecycle Status
  { wch: 12 }, // Start Date
  { wch: 16 }, // Discontinued Date
  { wch: 60 }, // Vendor Attributes (JSON)
  { wch: 16 }, // Diff Status
  { wch: 22 }, // Previous List Price (USD)
  { wch: 18 }, // Price Change (USD)
  { wch: 16 }, // Price Change (%)
  { wch: 42 }, // Attribute Deltas
  { wch: 55 }, // Price History Trail
];

// ── Cell Styling Helper for Diff Status ──────────────────────────────────────
function applyDiffStyles(ws, data) {
  if (!ws['!ref']) return;
  const range = XLSX.utils.decode_range(ws['!ref']);

  for (let r = 1; r <= range.e.r; r++) {
    const rowObj = data[r - 1];
    if (!rowObj) continue;

    const status = rowObj['Diff Status'] || 'UNCHANGED';
    let style = null;

    if (status === 'ADDED') {
      style = {
        font: { name: 'Calibri', sz: 11, color: { rgb: 'FF137333' }, bold: true },
        fill: { fgColor: { rgb: 'FFE6F4EA' } }
      };
    } else if (status === 'REMOVED') {
      style = {
        font: { name: 'Calibri', sz: 11, color: { rgb: 'FFC5221F' }, strike: true },
        fill: { fgColor: { rgb: 'FFFDE7E7' } }
      };
    } else if (status === 'REINSTATED') {
      style = {
        font: { name: 'Calibri', sz: 11, color: { rgb: 'FF7B4F00' }, bold: true },
        fill: { fgColor: { rgb: 'FFFFF8E1' } }   // Gold/amber
      };
    } else if (status === 'PRICE_CHANGED') {
      style = {
        font: { name: 'Calibri', sz: 11, color: { rgb: 'FFB06000' }, bold: true },
        fill: { fgColor: { rgb: 'FFFFF3E0' } }
      };
    } else if (status === 'ATTRIBUTE_CHANGED') {
      style = {
        font: { name: 'Calibri', sz: 11, color: { rgb: 'FF1A73E8' }, bold: true },
        fill: { fgColor: { rgb: 'FFE8F0FE' } }   // Blue
      };
    } else if (status === 'PRICE_AND_ATTRIBUTE_CHANGED') {
      style = {
        font: { name: 'Calibri', sz: 11, color: { rgb: 'FF6B0080' }, bold: true },
        fill: { fgColor: { rgb: 'FFF3E5F5' } }   // Purple
      };
    }

    if (style) {
      for (let c = range.s.c; c <= range.e.c; c++) {
        const cellRef = XLSX.utils.encode_cell({ r, c });
        if (ws[cellRef]) {
          ws[cellRef].s = { ...style };
        }
      }
    }
  }
}

function _applyColumnWrap(ws, targetHeaders = ['Attribute Deltas']) {
  if (!ws || !ws['!ref']) return;
  const range = XLSX.utils.decode_range(ws['!ref']);
  const wrapCols = [];
  for (let c = range.s.c; c <= range.e.c; c++) {
    const headerCell = ws[XLSX.utils.encode_cell({ r: 0, c })];
    if (headerCell && targetHeaders.includes(String(headerCell.v || ''))) {
      wrapCols.push(c);
    }
  }
  if (wrapCols.length === 0) return;

  for (let r = 1; r <= range.e.r; r++) {
    for (const c of wrapCols) {
      const cellRef = XLSX.utils.encode_cell({ r, c });
      const cell = ws[cellRef];
      if (!cell) continue;
      const baseStyle = cell.s ? { ...cell.s } : { font: { name: 'Calibri', sz: 11 } };
      baseStyle.alignment = { ...baseStyle.alignment, wrapText: true, vertical: 'top' };
      cell.s = baseStyle;
    }
  }
}

// ── Enable Freeze Header Row, Header Colors & AutoFilter for clean UX ──────────
function enableSheetUsability(ws, headerFg = 'FF0072C6') {
  if (!ws || !ws['!ref']) return;
  ws['!autofilter'] = { ref: ws['!ref'] };
  ws['!views']      = [{ state: 'frozen', xSplit: 0, ySplit: 1, activeCell: 'A2' }];

  // Style header row — use 8-char ARGB FFFFFFFF to ensure 100% opacity in Excel
  const range = XLSX.utils.decode_range(ws['!ref']);
  const headerStyle = {
    font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFFFF' } },
    fill: { fgColor: { rgb: headerFg } },
    alignment: { vertical: 'center' }
  };
  for (let c = range.s.c; c <= range.e.c; c++) {
    const cellRef = XLSX.utils.encode_cell({ r: 0, c });
    if (ws[cellRef]) {
      ws[cellRef].s = headerStyle;
    }
  }
}

// ── Convert String Numbers to Native Excel Types (Numeric Math & Sorting) ─────
const EXCEL_MAX_CELL_LEN = 32700;

function capExcelCellText(value, maxLen = EXCEL_MAX_CELL_LEN) {
  const str = String(value ?? '');
  if (str.length <= maxLen) return str;
  const suffix = ' ... [TRUNCATED - see JSON]';
  return `${str.slice(0, maxLen - suffix.length)}${suffix}`;
}

function _parseExcelNumericCell(k, sVal) {
  if ((k.includes('Price') || k.includes('Cost')) && k !== 'Price History Trail' && !k.includes('(%)')) {
    if (sVal === 'N/A' || sVal === '-' || sVal.startsWith('[REMOVED') || sVal.includes('(')) {
      return capExcelCellText(sVal);
    }
    const cleanNum = sVal.replace(/[$,\s]/g, '');
    const num = /^[+-]?\d+(?:\.\d+)?$/.test(cleanNum) ? parseFloat(cleanNum) : NaN;
    return isNaN(num) ? capExcelCellText(sVal) : num;
  }
  if (k.includes('Qty') || k.includes('Count') || k.includes('Unique SKUs') || k.includes('Total SKUs') || k === 'Days Active' || k === 'Lead Time') {
    if (sVal === 'Unlimited' || sVal === 'Required' || sVal === 'N/A' || sVal === '-' || sVal === 'Standard') {
      return capExcelCellText(sVal);
    }
    const cleanInt = sVal.replace(/[^0-9-]/g, '');
    const num = parseInt(cleanInt, 10);
    return isNaN(num) ? capExcelCellText(sVal) : num;
  }
  return capExcelCellText(sVal);
}

function normalizeRowsForExcel(rows) {
  return rows.map(r => {
    const out = {};
    for (const [k, v] of Object.entries(r)) {
      if (v === null || v === undefined || v === '') {
        out[k] = '';
        continue;
      }
      out[k] = _parseExcelNumericCell(k, String(v).trim());
    }
    return out;
  });
}

function formatNumericCells(ws) {
  if (!ws || !ws['!ref']) return;
  const range = XLSX.utils.decode_range(ws['!ref']);
  const headers = [];
  for (let c = range.s.c; c <= range.e.c; c++) {
    const cellRef = XLSX.utils.encode_cell({ r: 0, c });
    headers[c] = ws[cellRef] ? ws[cellRef].v : '';
  }
  for (let r = 1; r <= range.e.r; r++) {
    for (let c = range.s.c; c <= range.e.c; c++) {
      const h = headers[c] || '';
      const cellRef = XLSX.utils.encode_cell({ r, c });
      const cell = ws[cellRef];
      if (cell && typeof cell.v === 'number') {
        if ((h.includes('Price') || h.includes('Cost')) && h !== 'Price History Trail' && !h.includes('(%)')) {
          cell.z = '$#,##0.00';
        } else if (h.includes('Qty') || h.includes('Count') || h.includes('SKUs') || h === 'Days Active') {
          cell.z = '#,##0';
        }
      }
    }
  }
}

function createStyledSheet(data, colWidths = null, diffData = null, headerFg = 'FF0072C6') {
  const normalized = normalizeRowsForExcel(data);
  const ws = XLSX.utils.json_to_sheet(normalized);
  if (colWidths) ws['!cols'] = colWidths;
  if (diffData) applyDiffStyles(ws, diffData);
  else applyDiffStyles(ws, data);
  _applyColumnWrap(ws, ['Attribute Deltas', 'Price History Trail']);
  formatNumericCells(ws);
  enableSheetUsability(ws, headerFg);
  return ws;
}

// Sheet 1: Category Summary
const summaryWS = createStyledSheet(summaryData.data, [
  { wch: 30 }, { wch: 45 }, { wch: 15 },
  { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 },
]);
XLSX.utils.book_append_sheet(wb, summaryWS, 'Category Summary');

// Sheet 2: All SKUs
const skuWS = createStyledSheet(skuData.data, SKU_COL_WIDTHS);
XLSX.utils.book_append_sheet(wb, skuWS, 'All SKUs');

// Sheet 2b: Chassis Variants — Dedicated sheet showing all CTO base chassis options with pricing.
const chassisVariantRows = skuData.data.filter(r => r['Main Category'] === 'Chassis');
if (chassisVariantRows.length > 0) {
  const FORM_FACTOR_MAP = {
    '8SFF': 'Small Form Factor (8-Bay)', '24SFF': 'Small Form Factor (24-Bay)',
    '12LFF': 'Large Form Factor (12-Bay)', '8LFF': 'Large Form Factor (8-Bay)',
    '16EDSFF': 'eDesign SFF (16-Bay)', 'High Power': 'High Power / Telco',
    'Telco': 'High Power / Telco'
  };
  const variantSheetRows = chassisVariantRows.map(r => {
    const desc = r['Description'] || '';
    let formFactor = 'Unknown';
    for (const [key, label] of Object.entries(FORM_FACTOR_MAP)) {
      if (desc.includes(key)) { formFactor = label; break; }
    }
    return {
      'Product #':           r['Product #'],
      'Form Factor':         formFactor,
      'Description':         r['Description'],
      'Option Type':         r['Option Type'],
      'HPE Recommended':     r['HPE Recommended'] === 'Yes' ? 'Yes' : (r['HPE Recommended'] === 'No' ? 'No' : (r['HPE Recommended'] || 'No')),
      'List Price (USD)':    r['Unit Price (USD)'],
      'Constraint':          r['Constraint Text'] || 'max 1 — Mandatory Base Chassis',
      'Start Date':          r['Start Date'],
      'Discontinued Date':   r['Discontinued Date'] || 'Unknown',
      'Diff Status':         r['Diff Status'],
      'Price History Trail': r['Price History Trail'],
      'Note': 'Select ONE chassis variant as the mandatory CTO base. All component rules, drive bay limits, and power constraints depend on this selection.'
    };
  });
  const variantWS = createStyledSheet(variantSheetRows, [
    { wch: 18 }, { wch: 30 }, { wch: 75 }, { wch: 14 }, { wch: 16 },
    { wch: 18 }, { wch: 40 }, { wch: 14 }, { wch: 18 },
    { wch: 16 }, { wch: 100 }, { wch: 80 }
  ], variantSheetRows, 'FF01A781'); // HPE Emerald
  XLSX.utils.book_append_sheet(wb, variantWS, 'Chassis Variants');
  console.log(`  ✅ Sheet 'Chassis Variants' — ${variantSheetRows.length} CTO base options with pricing.`);

  // Sheet 2c: Chassis Options Matrix — Side-by-side architectural capabilities across chassis variants
  const optionsMatrixRows = chassisVariantRows.map(r => {
    const desc = r['Description'] || '';
    // Capabilities require vendor evidence scoped to this exact base SKU.
    const formFactor = desc.match(/\b\d*\s*(?:EDSFF|SFF|LFF)\b/i)?.[0] || 'Unknown';
    const driveType = 'UNVERIFIED — variant-specific evidence required';
    const defaultBays = 'UNVERIFIED — title is not a bay inventory';
    const maxExpandability = 'UNVERIFIED — variant-specific evidence required';
    const powerEnvelope = 'UNVERIFIED — variant-specific evidence required';

    return {
      'Base SKU':              r['Product #'],
      'Form Factor':           formFactor,
      'Option Type':           r['Option Type'] || 'CTO',
      'HPE Recommended':       r['HPE Recommended'] === 'Yes' ? 'Yes' : (r['HPE Recommended'] === 'No' ? 'No' : (r['HPE Recommended'] || 'No')),
      'List Price (USD)':      r['Unit Price (USD)'],
      'Drive Media Supported': driveType,
      'Base Drive Bays':       defaultBays,
      'Max Expandability':     maxExpandability,
      'Power Envelope':        powerEnvelope,
      'Lifecycle Status':      r['Lifecycle Status'] || 'Unknown',
      'Start Date':            r['Start Date'] || '',
      'Discontinued Date':     r['Discontinued Date'] || 'Unknown',
      'Architectural Rules':   'NOT VERIFIED: do not transfer compatibility or rules between base SKUs without scoped vendor evidence.'
    };
  });

  const matrixWS = createStyledSheet(optionsMatrixRows, [
    { wch: 18 }, { wch: 22 }, { wch: 14 }, { wch: 16 }, { wch: 18 },
    { wch: 35 }, { wch: 22 }, { wch: 55 }, { wch: 40 }, { wch: 18 },
    { wch: 14 }, { wch: 18 }, { wch: 80 }
  ], optionsMatrixRows, 'FF004B87'); // HPE Deep Ocean Blue
  XLSX.utils.book_append_sheet(wb, matrixWS, 'Chassis Options Matrix');
  console.log(`  ✅ Sheet 'Chassis Options Matrix' — ${optionsMatrixRows.length} variant capability rows.`);
}

// Sheet 3: Rules & Constraints
const rulesWS = createStyledSheet(rulesData.data, [
  { wch: 30 }, { wch: 45 }, { wch: 15 }, { wch: 20 }, { wch: 100 }
]);
XLSX.utils.book_append_sheet(wb, rulesWS, 'Rules & Constraints');

// Sheet 3b: Unavailable Rules & Gates
if (unavailableRulesData.data.length > 0) {
  const unavailWS = createStyledSheet(unavailableRulesData.data, [
    { wch: 15 }, // Rule ID
    { wch: 25 }, // Rule Type
    { wch: 30 }, // Section
    { wch: 90 }, // Constraint / Reason
    { wch: 20 }, // Affected SKU Count
    { wch: 60 }  // Affected SKUs
  ]);
  XLSX.utils.book_append_sheet(wb, unavailWS, 'Unavailable Rules & Gates');
  console.log(`  ✅ Sheet 'Unavailable Rules & Gates' — ${unavailableRulesData.data.length} explicit portal gating rules.`);
}

// Sheet 4a: Hardware Accessories, Software & Licenses, and Support Services (Routing by Category)
const isSoftwareRow = (r) => {
  const cat = (r['Main Category'] || '').toLowerCase();
  const sub = (r['Sub-Category'] || '').toLowerCase();
  const desc = (r['Description'] || '').toLowerCase();
  return cat.includes('software') || cat.includes('license') || sub.includes('software') || sub.includes('license') || desc.includes('oneview') || desc.includes('ilo ') || desc.includes('e-ltu');
};

const isSupportRow = (r) => {
  const cat = (r['Main Category'] || '').toLowerCase();
  const sub = (r['Sub-Category'] || '').toLowerCase();
  const desc = (r['Description'] || '').toLowerCase();
  return (
    cat.includes('support') ||
    cat.includes('service') ||
    cat.includes('pointnext') ||
    cat.includes('tech care') ||
    sub.includes('pointnext') ||
    sub.includes('tech care') ||
    desc.includes('tech care')
  ) && !isSoftwareRow(r);
};

const swLicenses = [
  ...skuData.data.filter(isSoftwareRow),
  ...servicesData.data.filter(isSoftwareRow)
];

const supportServices = [
  ...servicesData.data.filter(isSupportRow),
  ...skuData.data.filter(isSupportRow)
];
const hwAccessories   = servicesData.data.filter(r => !isSoftwareRow(r) && !isSupportRow(r));

if (hwAccessories.length > 0) {
  const hwWS = createStyledSheet(hwAccessories, SKU_COL_WIDTHS);
  XLSX.utils.book_append_sheet(wb, hwWS, 'Hardware Accessories');
  console.log(`  ✅ Sheet 'Hardware Accessories' — ${hwAccessories.length} accessory SKUs.`);
}

if (swLicenses.length > 0) {
  const swWS = createStyledSheet(swLicenses, SKU_COL_WIDTHS);
  XLSX.utils.book_append_sheet(wb, swWS, 'Software & Licenses');
  console.log(`  ✅ Sheet 'Software & Licenses' — ${swLicenses.length} consolidated software/license SKUs.`);
}

if (supportServices.length > 0) {
  const spWS = createStyledSheet(supportServices, SKU_COL_WIDTHS);
  XLSX.utils.book_append_sheet(wb, spWS, 'Support Services');
  console.log(`  ✅ Sheet 'Support Services' — ${supportServices.length} service/support SKUs.`);
}

// Sheet 4: Catalog Diff (Combined Hardware + Services Diffs)
const allCombinedData = [...skuData.data, ...servicesData.data];
const diffRows = allCombinedData.filter(r =>
  r['Diff Status'] === 'ADDED' || r['Diff Status'] === 'REMOVED' || r['Diff Status'] === 'PRICE_CHANGED' ||
  r['Diff Status'] === 'ATTRIBUTE_CHANGED' || r['Diff Status'] === 'PRICE_AND_ATTRIBUTE_CHANGED' || r['Diff Status'] === 'REINSTATED'
);

if (diffRows.length > 0) {
  const diffWS = createStyledSheet(diffRows, SKU_COL_WIDTHS);
  XLSX.utils.book_append_sheet(wb, diffWS, 'Catalog Diffs');
  console.log(`  ✅ Sheet 'Catalog Diffs' — ${diffRows.length} modified SKUs across hardware and services.`);
}

// Sheet 5: Price History Timeline (Complete timeline covering hardware + services)
const timelineRows = allCombinedData.map(r => ({
  'Main Category': r['Main Category'],
  'Sub-Category': r['Sub-Category'],
  'Product #': r['Product #'],
  'Description': r['Description'],
  'Current Price (USD)': r['Unit Price (USD)'],
  'Diff Status': r['Diff Status'],
  'Attribute Deltas': r['Attribute Deltas'] || 'None',
  'Price History Trail': r['Price History Trail']
}));

const timelineWS = createStyledSheet(timelineRows, [
  { wch: 25 }, { wch: 35 }, { wch: 16 }, { wch: 70 },
  { wch: 18 }, { wch: 16 }, { wch: 42 }, { wch: 100 }
], allCombinedData);
XLSX.utils.book_append_sheet(wb, timelineWS, 'Price History Timeline');

// Dynamic Category Drill-Down Sheets
const REQUIRED_CATEGORIES = [
  'Processor', 'Memory', 'Smart Chassis', 'Storage Devices',
  'Networking', 'Power Supplies', 'Graphics Options',
  'HPE Pointnext & Tech Care (3Y-5Y)', 'Support & Services',
  'Supported Operating System', 'Server Management Software'
];

const allCategoriesInData = [...new Set(
  skuData.data.map(r => r['Main Category']).filter(Boolean)
)];

const orderedCategories = [
  ...REQUIRED_CATEGORIES,
  ...allCategoriesInData.filter(c => !REQUIRED_CATEGORIES.includes(c))
];

const usedSheetNames = wb.SheetNames.slice();

for (const cat of orderedCategories) {
  const catLower = cat.toLowerCase();
  if (
    catLower.includes('software') ||
    catLower.includes('license') ||
    catLower.includes('support') ||
    catLower.includes('pointnext') ||
    catLower.includes('tech care') ||
    catLower === 'services'
  ) continue; // Already consolidated into 'Software & Licenses' or 'Support Services'
  const catSKUs = skuData.data.filter(r => r['Main Category'] === cat);
  if (catSKUs.length === 0) continue;
  const ws = createStyledSheet(catSKUs, SKU_COL_WIDTHS);
  const sheetName = sanitizeSheetName(cat, usedSheetNames);
  usedSheetNames.push(sheetName);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
}

const { isServiceSku } = require('../lib/catalog/sku.js');

// Discontinued SKUs Sheet
const discontinuedJsonPath = path.join(targetDir, 'history', 'discontinued_skus.json');
let discontinuedRows = [];
if (fs.existsSync(discontinuedJsonPath)) {
  try {
    const discObj = JSON.parse(fs.readFileSync(discontinuedJsonPath, 'utf-8'));
    discontinuedRows = Object.values(discObj).map(d => {
      // If category is unknown, resolve from allCombinedData or infer from description/SKU
      let mainCat = d.mainCategory || '';
      let subCat = d.subCategory || '';
      if (!mainCat || mainCat === 'Unknown' || mainCat === 'Deprecation Archive') {
        const found = allCombinedData.find(r => r['Product #'] === d.productNumber);
        if (found && found['Main Category'] && found['Main Category'] !== 'Unknown') {
          mainCat = found['Main Category'];
          subCat = found['Sub-Category'];
        } else {
          const desc = (d.description || '').toLowerCase();
          const pn = (d.productNumber || '').toUpperCase();
          if (desc.includes('windows server') || desc.includes('operating system') || desc.includes('license') || desc.includes('e-ltu') || desc.includes('datacenter') || desc.includes('standard reseller')) {
            mainCat = 'Software & Licenses';
            subCat = 'Operating System Licenses';
          } else if (isServiceSku(pn) || desc.includes('service') || desc.includes('support') || desc.includes('care') || desc.includes('proliant server option') || desc.includes('pointnext')) {
            mainCat = 'Service & Support';
            subCat = 'Support Services';
          } else {
            mainCat = 'General Hardware';
            subCat = 'Discontinued Options';
          }
        }
      }
      if (!mainCat || mainCat === 'Unknown') mainCat = 'General Hardware';
      if (!subCat || subCat === '(Sub-table)') subCat = 'Discontinued Options';
      return {
        'Product #':        d.productNumber    || '',
        'Description':      d.description      || '',
        'Main Category':    mainCat || 'General Hardware',
        'Sub-Category':     subCat  || 'Discontinued Options',
        'Status':           d.status           || 'DISCONTINUED',
        'First Seen Date':  d.firstSeenDate    || '',
        'Discontinued Date':d.discontinuedDate || '',
        'Reinstated Date':  d.reinstatedDate   || '',
        'Days Active':      String(d.daysActive || ''),
        'Last Known Price': d.lastKnownPrice   || '',
        'Full Price Trail': d.fullPriceTrail   || '',
        'Tracking State':   d.trackingState    || 'LIFECYCLE_RETAINED',
        'Retention Class':  d.retentionClass   || 'COMPACT_LIFECYCLE_TOMBSTONE',
        'Business Relevant':d.businessRelevant === true ? 'Yes' : 'No',
        'Reason':           d.reason           || '[DISCONTINUED] Deprecated from latest HPE OCA portal'
      };
    });
  } catch (e) { console.warn('Could not read discontinued_skus.json:', e.message); }
}

if (discontinuedRows.length > 0) {
  const discWS = createStyledSheet(discontinuedRows, [
    { wch: 16 }, { wch: 70 }, { wch: 28 }, { wch: 28 },
    { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 16 },
    { wch: 12 }, { wch: 18 }, { wch: 100 }, { wch: 50 }
  ]);
  const discRange = XLSX.utils.decode_range(discWS['!ref']);
  for (let r = 1; r <= discRange.e.r; r++) {
    const row = discontinuedRows[r - 1];
    if (!row) continue;
    const isDiscontinued = row['Status'] === 'DISCONTINUED' || row['Status'] === 'REMOVED';
    const isReinstated   = row['Status'] === 'REINSTATED';
    const rowStyle = isDiscontinued
      ? { font: { name: 'Calibri', sz: 11, color: { rgb: 'FFC5221F' }, strike: true }, fill: { fgColor: { rgb: 'FFFDE7E7' } } }
      : isReinstated
      ? { font: { name: 'Calibri', sz: 11, color: { rgb: 'FF7B4F00' }, bold: true }, fill: { fgColor: { rgb: 'FFFFF8E1' } } }
      : null;
    if (rowStyle) {
      for (let c = discRange.s.c; c <= discRange.e.c; c++) {
        const ref = XLSX.utils.encode_cell({ r, c });
        if (discWS[ref]) discWS[ref].s = rowStyle;
      }
    }
  }
  XLSX.utils.book_append_sheet(wb, discWS, 'Discontinued SKUs');
  console.log(`  ✅ Sheet 'Discontinued SKUs' — ${discontinuedRows.length} entries (${discontinuedRows.filter(r => r['Status'] === 'DISCONTINUED' || r['Status'] === 'REMOVED').length} discontinued, ${discontinuedRows.filter(r => r['Status'] === 'REINSTATED').length} reinstated).`);
}

// ── Sheet: Supply Chain & Lead Times ─────────────────────────────────────────
const supplyChainRows = allCombinedData
  .filter(r => (r['Lead Time'] && r['Lead Time'] !== 'Unpublished') || r['Availability'] || r['Vendor Attributes (JSON)'])
  .map(r => {
    const rawLt = (r['Lead Time'] && r['Lead Time'] !== 'Unpublished') ? r['Lead Time'] : '';
    let ltDays = null;
    const range = String(rawLt).match(/(\d+)\s*(?:-|to)\s*(\d+)/);
    if (range) {
      ltDays = (Number(range[1]) + Number(range[2])) / 2;
    } else {
      const single = String(rawLt).match(/(\d+)/);
      if (single) ltDays = Number(single[1]);
    }

    let speedTier = 'Unpublished';
    if (ltDays !== null) {
      if (ltDays <= 7) speedTier = 'Fast-Ship Certified (<=7d)';
      else if (ltDays <= 30) speedTier = 'Standard Delivery (8-30d)';
      else if (ltDays <= 45) speedTier = 'Extended Schedule (31-45d)';
      else speedTier = 'Constrained / Long Lead Time (>45d)';
    } else if (/unavailable|out of stock|allocation hold/i.test(r['Availability'] || '')) {
      speedTier = 'Constrained / Allocation Hold';
    }

    return {
      'Product #': r['Product #'] || '',
      'Description': r['Description'] || '',
      'Main Category': r['Main Category'] || 'General Hardware',
      'Sub-Category': r['Sub-Category'] || '',
      'Availability': r['Availability'] || 'Available',
      'Lead Time': rawLt || 'Unpublished',
      'Lead Time Days': ltDays !== null ? ltDays : '',
      'Speed Tier': speedTier,
      'List Price (USD)': r['Unit Price (USD)'] || r['Price'] || '',
      'Cost (USD)': r['Cost (USD)'] || '',
      'HPE Recommended': r['HPE Recommended'] || 'No'
    };
  });

if (supplyChainRows.length > 0) {
  supplyChainRows.sort((a, b) => {
    const aDays = typeof a['Lead Time Days'] === 'number' ? a['Lead Time Days'] : 999;
    const bDays = typeof b['Lead Time Days'] === 'number' ? b['Lead Time Days'] : 999;
    return aDays - bDays;
  });
  const scWS = createStyledSheet(supplyChainRows, [
    { wch: 16 }, { wch: 70 }, { wch: 25 }, { wch: 25 },
    { wch: 20 }, { wch: 16 }, { wch: 16 }, { wch: 30 },
    { wch: 16 }, { wch: 16 }, { wch: 16 }
  ]);
  XLSX.utils.book_append_sheet(wb, scWS, 'Supply Chain & Lead Times');
  console.log(`  ✅ Sheet 'Supply Chain & Lead Times' — ${supplyChainRows.length} entries.`);
}

// Sheet: Metadata — all values derived dynamically
const catalogJsonPath = path.join(targetDir, `${filePrefix}_Catalog.json`);
let catalogMeta = {};
if (fs.existsSync(catalogJsonPath)) {
  try {
    catalogMeta = JSON.parse(fs.readFileSync(catalogJsonPath, 'utf-8')).metadata || {};
  } catch (e) {
    throw new Error(`DataCorruptionError: Failed to parse catalog metadata at ${catalogJsonPath}: ${e.message}`);
  }
}

const diffCounts = {
  added: allCombinedData.filter(r => r['Diff Status'] === 'ADDED').length,
  removed: allCombinedData.filter(r => r['Diff Status'] === 'REMOVED').length,
  reinstated: allCombinedData.filter(r => r['Diff Status'] === 'REINSTATED').length,
  priceChanged: allCombinedData.filter(r => r['Diff Status'] === 'PRICE_CHANGED').length,
  attributeChanged: allCombinedData.filter(r => r['Diff Status'] === 'ATTRIBUTE_CHANGED').length,
  priceAndAttributeChanged: allCombinedData.filter(r => r['Diff Status'] === 'PRICE_AND_ATTRIBUTE_CHANGED').length,
  unchanged: allCombinedData.filter(r => r['Diff Status'] === 'UNCHANGED' || r['Diff Status'] === 'BASELINE' || !r['Diff Status']).length,
};

const servicesJsonPath = path.join(targetDir, `${filePrefix}_Services.json`);

const metaData = [
  { Field: 'Chassis',                Value: catalogMeta.chassis       || filePrefix.replace(/_/g, ' ') },
  { Field: 'Scrape Date',            Value: catalogMeta.scrapeDate    || new Date().toISOString() },
  { Field: 'Source',                 Value: 'OCA (Online Configuration Application)' },
  { Field: 'Total Sub-Categories',   Value: String(summaryData.data.length) },
  { Field: 'Total Hardware SKUs',        Value: String(catalogMeta.totalUniqueSKUs !== undefined ? catalogMeta.totalUniqueSKUs : skuData.data.length) },
  { Field: 'Total Service/Software SKUs', Value: String(servicesData.data.length) },
  { Field: 'Total Combined SKUs',        Value: String(allCombinedData.length) },
  { Field: 'Chassis Variant Options',    Value: String(skuData.data.filter(r => r['Main Category'] === 'Chassis').length) },
  { Field: 'Total Rules',                Value: String(rulesData.data.length) },
  { Field: 'Unavailable DOM Rules',      Value: String(unavailableRulesData.data.length) },
  { Field: 'Total Tables',               Value: String(catalogMeta.totalTables || '') },
  { Field: 'Diff Added SKUs',            Value: String(diffCounts.added) },
  { Field: 'Diff Removed SKUs',          Value: String(diffCounts.removed) },
  { Field: 'Diff Price Changed',         Value: String(diffCounts.priceChanged) },
  { Field: 'Diff Attr Changed',          Value: String(diffCounts.attributeChanged) },
  { Field: 'Diff Price+Attr Changed',    Value: String(diffCounts.priceAndAttributeChanged) },
  { Field: 'Diff Reinstated SKUs',       Value: String(diffCounts.reinstated) },
  { Field: 'Diff Unchanged SKUs',        Value: String(diffCounts.unchanged) },
  { Field: 'Discontinued (All-Time)',    Value: String(discontinuedRows.filter(r => r['Status'] === 'DISCONTINUED' || r['Status'] === 'REMOVED').length) },
  { Field: 'Reinstated (All-Time)',      Value: String(discontinuedRows.filter(r => r['Status'] === 'REINSTATED').length) },
  { Field: 'Services JSON',              Value: fs.existsSync(servicesJsonPath) ? toPosixRelative(servicesJsonPath) : '(Not yet generated)' },
  { Field: 'Output Folder',              Value: toPosixRelative(targetDir) },
];
const metaWS = createStyledSheet(metaData, [{ wch: 30 }, { wch: 80 }]);
XLSX.utils.book_append_sheet(wb, metaWS, 'Metadata');

// ── Write file ────────────────────────────────────────────────────────────────
XLSX.writeFile(wb, xlsxPath, { compression: true });
try {
  const { reconcileRebuiltCaptureReceipt } = require('../lib/catalog/catalog_capture_receipt.js');
  reconcileRebuiltCaptureReceipt(targetDir, filePrefix);
} catch { /* ignore if receipt not present */ }

console.log('\n✅ Excel workbook saved: ' + xlsxPath);
console.log(`   Hardware SKUs: ${skuData.data.length} | Service SKUs: ${servicesData.data.length} | Rules: ${rulesData.data.length}`);
console.log('\nSheets:');
wb.SheetNames.forEach((name, i) => {
  const ws    = wb.Sheets[name];
  const range = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : { e: { r: 0 } };
  console.log(`  ${i + 1}. ${name} (${range.e.r} data rows)`);
});

// ── Cleanup intermediate TSV scraps ───────────────────────────────────────────
try {
  if (fs.existsSync(scrapsDir)) {
    // We purposefully do not delete the intermediate TSV files so they remain available for inspection or standalone re-runs.
  }
} catch (err) {
  console.warn(`\n⚠️  Could not clean up intermediate scraps: ${err.message}`);
}
