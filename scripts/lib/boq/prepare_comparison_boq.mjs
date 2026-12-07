import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import xlsx from 'xlsx-js-style';

const HEADERS = ['Qty', 'Part Number', 'Description', 'Set'];
const HEADER_ROLES = new Map([
  ['#', 'line'], ['item #', 'line'], ['item', 'line'],
  ['part number', 'part'], ['part no', 'part'], ['sku', 'part'],
  ['product description', 'description'], ['description', 'description'],
  ['qty', 'qty'], ['quantity', 'qty'], ['set', 'set'], ['sets', 'set']
]);
const CONFIG_LABEL = /^(?:list|config(?:uration)?)\s*(?:no\.?\s*|#\s*)?\d+(?:\s*:\s*.+)?$/i;
const LOM_TITLE = /^LOM(?:\s+BTS)?$/i;
const SUBTOTAL = /^(?:sub\s*total|total|grand\s*total)$/i;
const present = value => value != null && String(value).trim() !== '';

function readHeader(values, location) {
  const labels = values.map(value => String(value ?? '').trim().toLowerCase());
  const roles = labels.map(label => HEADER_ROLES.get(label));
  if (!roles.includes('description') || !roles.includes('qty')) return null;
  if (!roles.includes('part') && !roles.includes('line')) return null;

  const columns = {};
  for (const [column, label] of labels.entries()) {
    if (!label) continue;
    const role = roles[column];
    if (!role || role in columns) throw new Error(`${location} has an unsupported or repeated header: ${label}`);
    columns[role] = column;
  }
  return columns;
}

function readInteger(value, location) {
  const number = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  if (!Number.isSafeInteger(number) || number < 1) {
    throw new Error(`${location} requires a positive whole number`);
  }
  return number;
}

function readSet(sheet, row, column, cells, location) {
  if (column === undefined) return {};
  const span = (sheet['!merges'] ?? []).find(({ s, e }) =>
    s.c === column && e.c === column && s.r <= row && row <= e.r);
  const anchor = span ? sheet[xlsx.utils.encode_cell(span.s)] : cells[column];
  if (anchor?.f) throw new Error(`${location} contains a formula in Set`);
  const multiplier = present(anchor?.v) ? readInteger(anchor.v, `${location} Set`) : undefined;
  return { multiplier, span };
}

function readItem(sheet, row, cells, columns, location) {
  const values = cells.map(cell => cell?.v);
  const { part, description, qty, set } = columns;
  const expected = new Set(Object.values(columns));
  if (values.some((value, column) => present(value) && !expected.has(column))) {
    throw new Error(`${location} has values outside the LOM headers`);
  }
  if ([part, description, qty].some(column => cells[column]?.f)) {
    throw new Error(`${location} requires literal part number, description and quantity cells`);
  }
  if (!present(values[part]) || typeof values[description] !== 'string' || !present(values[description])) {
    throw new Error(`${location} has an incomplete part line`);
  }
  const partCell = cells[part];
  if (partCell.t !== 's' && partCell.t !== 'n') throw new Error(`${location} has an invalid part number`);
  const partNumber = partCell.t === 'n' ? partCell.w ?? String(partCell.v) : partCell.v;
  const { multiplier, span } = readSet(sheet, row, set, cells, location);
  return {
    qty: readInteger(values[qty], `${location} Qty`),
    partNumber, description: values[description], multiplier, span
  };
}

function formatItem(item, groupMultiplier, quantityBasis, location) {
  const multiplier = item.multiplier ?? (item.span ? 1 : groupMultiplier);
  const qty = quantityBasis === 'total' ? item.qty / multiplier : item.qty;
  if (!Number.isSafeInteger(qty)) {
    throw new Error(`${location} total Qty is not divisible by Set ${multiplier}`);
  }
  if (!Number.isSafeInteger(qty * multiplier)) {
    throw new Error(`${location} total quantity exceeds the integer limit`);
  }
  return [qty, item.partNumber, item.description, multiplier];
}

function readNamedGroup(sheet, row, cells, columns, location) {
  const { part, description, qty, set, line } = columns;
  const name = cells[description]?.v;
  const id = cells[line]?.v;
  if (present(cells[part]?.v) || present(cells[qty]?.v) || !present(id) ||
      typeof name !== 'string' || !present(name)) return null;
  const allowed = new Set([description, set, line]);
  if (cells.some((cell, column) => present(cell?.v) && !allowed.has(column))) {
    throw new Error(`${location} has values outside the configuration banner`);
  }
  const { multiplier = 1, span } = readSet(sheet, row, set, cells, location);
  return {
    id: readInteger(id, `${location} configuration number`),
    name: name.trim(),
    set: multiplier,
    multiplier: span ? 1 : multiplier,
    first: true,
    labelled: false
  };
}

function checkSummaryRow(values, columns, namedGroups, location) {
  const { line, description, qty } = columns;
  const allowed = new Set([line, description, qty]);
  const id = readInteger(values[line], `${location} summary configuration number`);
  const group = namedGroups.get(id);
  if (!group || group.name !== String(values[description] ?? '').trim() ||
      group.set !== readInteger(values[qty], `${location} summary quantity`) ||
      values.some((value, column) => present(value) && !allowed.has(column))) {
    throw new Error(`${location} does not match a detail configuration`);
  }
  namedGroups.delete(id);
}

function readSourceRow(sheet, row, lastColumn, sheetName) {
  const cells = Array.from({ length: lastColumn + 1 }, (_, c) => sheet[xlsx.utils.encode_cell({ r: row, c })]);
  const values = cells.map(cell => cell?.v);
  const populated = values.filter(present);
  const location = `${sheetName} row ${row + 1}`;
  const label = populated.length === 1 ? String(populated[0]).trim() : '';
  return { cells, values, location, label, empty: !populated.length, header: readHeader(values, location) };
}

function isSourceDivider(source, columns) {
  if (source.empty || source.header) return true;
  if (LOM_TITLE.test(source.label) || SUBTOTAL.test(source.label)) return true;
  return !columns && /^Hewlett Packard Enterprise$/i.test(source.label);
}

function startGroup() {
  return { first: true, labelled: false, multiplier: 1 };
}

function readComparisonRows(sheet, sheetName, quantityBasis) {
  if (!sheet['!ref']) throw new Error(`${sheetName} is empty`);
  const { s, e } = xlsx.utils.decode_range(sheet['!ref']);
  const rows = [];
  const namedGroups = new Map();
  let columns;
  let summaryColumns;
  let group = startGroup();

  for (let row = s.r; row <= e.r; row++) {
    const source = readSourceRow(sheet, row, e.c, sheetName);
    const { cells, values, location, header, label } = source;
    if (summaryColumns) {
      if (!isSourceDivider(source, columns) || header) {
        checkSummaryRow(values, summaryColumns, namedGroups, location);
      }
      continue;
    }
    if (header && header.part === undefined) {
      if (!namedGroups.size) throw new Error(`${location} is missing a part-number column`);
      summaryColumns = header;
      continue;
    }
    if (CONFIG_LABEL.test(label)) {
      group = { ...startGroup(), labelled: true };
      continue;
    }
    if (isSourceDivider(source, columns)) {
      columns = header ?? columns;
      if (!group.first) group = startGroup();
      continue;
    }
    if (!columns) throw new Error(`${location} is outside a supported LOM table`);
    const named = readNamedGroup(sheet, row, cells, columns, location);
    if (named) {
      if (namedGroups.has(named.id)) throw new Error(`${location} has a repeated configuration number`);
      namedGroups.set(named.id, named);
      group = named;
      continue;
    }
    appendPartRow(rows, group, readItem(sheet, row, cells, columns, location), row, quantityBasis, location);
  }
  if (summaryColumns && namedGroups.size) throw new Error(`${sheetName} summary omits a detail configuration`);
  if (!rows.length) throw new Error(`${sheetName} contains no supported part rows`);
  return rows;
}

function appendPartRow(rows, group, item, row, quantityBasis, location) {
  if (group.first && group.labelled && !item.span) group.multiplier = item.multiplier ?? 1;
  if (rows.length && (group.first || item.span?.s.r === row)) rows.push(HEADERS.map(() => null));
  if (group.first && group.name) rows.push([null, null, group.name, null]);
  rows.push(formatItem(item, group.multiplier, quantityBasis, location));
  group.first = false;
}

async function loadArtifactTool() {
  const modules = process.env.BOQ_ARTIFACT_NODE_MODULES;
  if (!modules) throw new Error('Set BOQ_ARTIFACT_NODE_MODULES to the bundled Node.js packages path');
  const resolveFromRuntime = createRequire(path.join(modules, '..', 'package.json'));
  return import(pathToFileURL(resolveFromRuntime.resolve('@oai/artifact-tool')).href);
}

function layoutComparisonRows(rows) {
  const matrix = [HEADERS, ...rows.map(row => [...row])];
  const merges = [];
  let start = 1;
  for (let end = 1; end <= matrix.length; end++) {
    if (matrix[end]?.[0] != null || matrix[end]?.[2] != null) continue;
    const group = matrix.slice(start, end);
    const items = group.filter(([qty]) => qty !== null);
    if (items.length > 1 && items.every(row => row[3] === items[0][3])) {
      merges.push({ s: { r: start, c: 3 }, e: { r: end - 1, c: 3 } });
      group[0][3] = items[0][3];
      for (const row of group.slice(1)) row[3] = null;
    }
    start = end + 1;
  }
  return { matrix, merges };
}

export function prepareComparisonLayout(sheet, sheetName, quantityBasis = 'per-set') {
  const rows = readComparisonRows(sheet, sheetName, quantityBasis);
  return {
    ...layoutComparisonRows(rows),
    lineCount: rows.filter(([qty]) => qty !== null).length,
    extendedQuantitySum: rows.reduce((total, [qty, , , set]) => total + qty * set, 0)
  };
}

async function buildWorkbook(sheetName, { matrix, merges }, previewPath) {
  const { Workbook, SpreadsheetFile } = await loadArtifactTool();
  const workbook = Workbook.create();
  const sheet = workbook.worksheets.add(sheetName);
  const last = matrix.length;
  const body = sheet.getRange(`A2:D${last}`);
  const header = sheet.getRange('A1:D1');
  const full = sheet.getRange(`A1:D${last}`);
  full.format.font = { name: 'Calibri', size: 11 };
  full.format.verticalAlignment = 'center';
  header.format.font = { name: 'Calibri', size: 11, bold: true, color: '#FFFFFF' };
  header.format.fill = '#23445E';
  header.format.rowHeightPx = 29;
  sheet.getRange('A:A').format.columnWidthPx = 68;
  sheet.getRange('B:B').format.columnWidthPx = 130;
  sheet.getRange('C:C').format.columnWidthPx = 698;
  sheet.getRange('D:D').format.columnWidthPx = 65;
  sheet.getRange(`A2:A${last}`).setNumberFormat('0');
  sheet.getRange(`B2:C${last}`).setNumberFormat('@');
  sheet.getRange(`C2:C${last}`).format.wrapText = true;
  const sets = sheet.getRange(`D2:D${last}`);
  sets.setNumberFormat('0');
  sets.format.horizontalAlignment = 'center';
  full.values = matrix;
  for (const [index, [qty, , description]] of matrix.entries()) {
    if (qty !== null || !description) continue;
    const banner = sheet.getRange(`A${index + 1}:C${index + 1}`);
    banner.format.fill = '#EAF0F5';
    banner.format.font.bold = true;
  }
  for (const range of merges) sheet.getRange(xlsx.utils.encode_range(range)).merge();
  body.format.autofitRows();
  sheet.freezePanes.freezeRows(1);
  sheet.showGridLines = false;
  workbook.recalculate();
  if (previewPath) {
    const image = await workbook.render({ sheetName, range: `A1:D${last}`, format: 'png' });
    await fs.writeFile(previewPath, new Uint8Array(await image.arrayBuffer()), { flag: 'wx' });
  }
  return SpreadsheetFile.exportXlsx(workbook);
}

async function saveVerified(output, destination, sheetName, { matrix, merges }) {
  await fs.mkdir(path.dirname(destination), { recursive: true });
  const staged = path.join(path.dirname(destination), `.${randomUUID()}.xlsx`);
  try {
    await output.save(staged);
    const workbook = xlsx.readFile(staged);
    assert.deepEqual(workbook.SheetNames, [sheetName]);
    const sheet = workbook.Sheets[sheetName];
    assert.equal(sheet['!ref'], `A1:D${matrix.length}`);
    assert.deepEqual(xlsx.utils.sheet_to_json(sheet, { header: 1, defval: null }), matrix);
    assert.deepEqual(sheet['!merges'] ?? [], merges);
    await fs.link(staged, destination);
  } finally {
    await Promise.all([
      fs.rm(staged, { force: true }),
      fs.rm(`${staged}.inspect.ndjson`, { force: true })
    ]);
  }
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      sheet: { type: 'string' },
      'quantity-basis': { type: 'string', default: 'per-set' },
      preview: { type: 'string' }
    }
  });
  const [inputPath, outputPath] = positionals;
  const quantityBasis = values['quantity-basis'];
  if (positionals.length !== 2 || !positionals.every(file => /\.xlsx$/i.test(file)) ||
      !['per-set', 'total'].includes(quantityBasis)) {
    throw new Error('Usage: prepare_comparison_boq.mjs <input.xlsx> <output.xlsx> [--sheet <name>] [--quantity-basis per-set|total]');
  }
  const source = xlsx.readFile(inputPath);
  const sheetName = values.sheet ?? (source.SheetNames.length === 1 ? source.SheetNames[0] : undefined);
  if (!sheetName || !Object.hasOwn(source.Sheets, sheetName)) {
    throw new Error(`Select a source sheet with --sheet. Available: ${source.SheetNames.join(', ')}`);
  }
  const layout = prepareComparisonLayout(source.Sheets[sheetName], sheetName, quantityBasis);
  const output = await buildWorkbook(sheetName, layout, values.preview);
  await saveVerified(output, path.resolve(outputPath), sheetName, layout);
  console.log(JSON.stringify({
    output: path.resolve(outputPath),
    sheet: sheetName,
    lines: layout.lineCount,
    quantityBasis,
    extendedQuantitySum: layout.extendedQuantitySum
  }));
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
