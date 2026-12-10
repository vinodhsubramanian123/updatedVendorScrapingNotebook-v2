'use strict';

const path = require('node:path');
const XLSX = require('xlsx-js-style');

const workbookPath = 'xl/workbook.xml';
const relationshipsPath = 'xl/_rels/workbook.xml.rels';
const typesPath = '[Content_Types].xml';
const sheetRelationshipType = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet';

function readPart(archive, name) {
  const entry = XLSX.CFB.find(archive, `/${name}`);
  if (!entry?.content) throw new Error(`Workbook package is missing ${name}.`);
  return Buffer.from(entry.content).toString('utf8');
}

function replacePart(archive, name, xml) {
  const entry = XLSX.CFB.find(archive, `/${name}`);
  entry.content = Buffer.from(xml, 'utf8');
  entry.size = entry.content.length;
}

function appendElement(xml, tag, element) {
  const closing = new RegExp(`</([\\w.-]+:)?${tag}\\s*>`);
  if (!closing.test(xml)) throw new Error(`Cannot find workbook XML element ${tag}.`);
  return xml.replace(closing, (end, prefix = '') => element(prefix) + end);
}

function attribute(element, name) {
  return new RegExp(`\\s${name}=["']([^"']*)["']`).exec(element)?.[1];
}

function resolveOriginalSheet(relationships, sheetId) {
  const tags = relationships.match(/<(?:[\w.-]+:)?Relationship\s[^>]*>/g) || [];
  const relationship = tags.find(tag => attribute(tag, 'Id') === sheetId);
  const target = relationship && attribute(relationship, 'Target');
  if (!target || attribute(relationship, 'TargetMode') === 'External') throw new Error('Cannot locate the original tender worksheet.');
  const part = target.startsWith('/') ? target.slice(1) : path.posix.join('xl', target);
  if (!part.startsWith('xl/') || !part.endsWith('.xml')) throw new Error('Unsupported tender worksheet location.');
  return part;
}

function xmlText(text) {
  return String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function appendRemarkCells(xml, annotation, worksheetRange) {
  const byRow = new Map(annotation.cells.map(cell => [cell.row + 1, cell]));
  const updated = xml.replace(/<([\w.-]+:)?row(?=\s)[^>]*(?:\/>|>[\s\S]*?<\/\1row\s*>)/g, (row, prefix = '') => {
    const startTag = row.slice(0, row.indexOf('>') + 1);
    const rowNumber = Number(attribute(startTag, 'r'));
    const cell = byRow.get(rowNumber);
    if (!cell) return row;
    byRow.delete(rowNumber);
    const ref = XLSX.utils.encode_cell({ r: cell.row, c: cell.column });
    const value = `<${prefix}c r="${ref}" t="inlineStr"><${prefix}is><${prefix}t xml:space="preserve">${xmlText(cell.value)}</${prefix}t></${prefix}is></${prefix}c>`;
    const extendedTag = startTag.replace(/spans="(\d+):\d+"/, (_match, first) => `spans="${first}:${cell.column + 1}"`);
    if (startTag.endsWith('/>')) return `${extendedTag.slice(0, -2)}>${value}</${prefix}row>`;
    return extendedTag + appendElement(row.slice(startTag.length), 'row', () => value);
  });
  if (byRow.size) throw new Error('Could not locate every annotated tender row in the original workbook.');
  return updated.replace(/(<(?:[\w.-]+:)?dimension\b[^>]*\bref=["'])[^"']+/, (_match, start) => start + worksheetRange);
}

function addAuditPart(archive, workbook, auditSheetName, relationships) {
  let number = workbook.Workbook.Sheets.length + 1;
  const ids = new Set(workbook.Workbook.Sheets.map(sheet => String(sheet.sheetId)));
  while (ids.has(String(number)) || XLSX.CFB.find(archive, `/xl/worksheets/reconciliation-audit-${number}.xml`)) number++;
  let relationId = `rIdReconciliationAudit${number}`;
  while (relationships.includes(`"${relationId}"`) || relationships.includes(`'${relationId}'`)) relationId += '_';
  const target = `worksheets/reconciliation-audit-${number}.xml`;

  const separate = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(separate, workbook.Sheets[auditSheetName], auditSheetName);
  const generated = XLSX.CFB.read(XLSX.write(separate, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer' });
  const auditXml = readPart(generated, 'xl/worksheets/sheet1.xml').replace(/(<c\s[^>]*?)\s+s="\d+"/g, '$1');
  XLSX.CFB.utils.cfb_add(archive, `xl/${target}`, Buffer.from(auditXml, 'utf8'));
  replacePart(archive, workbookPath, appendElement(readPart(archive, workbookPath), 'sheets', prefix =>
    `<${prefix}sheet name="${xmlText(auditSheetName)}" sheetId="${number}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="${relationId}"/>`));
  replacePart(archive, relationshipsPath, appendElement(relationships, 'Relationships', prefix =>
    `<${prefix}Relationship Id="${relationId}" Type="${sheetRelationshipType}" Target="${target}"/>`));
  replacePart(archive, typesPath, appendElement(readPart(archive, typesPath), 'Types', prefix =>
    `<${prefix}Override PartName="/xl/${target}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`));
}

function updateOriginalXlsx(content, workbook, annotation, auditSheetName) {
  const archive = XLSX.CFB.read(content, { type: 'buffer' });
  const relationships = readPart(archive, relationshipsPath);
  const sheet = workbook.Workbook.Sheets.find(item => item.name === annotation.sheetName);
  const tenderPart = resolveOriginalSheet(relationships, sheet?.id);
  replacePart(archive, tenderPart, appendRemarkCells(readPart(archive, tenderPart), annotation, workbook.Sheets[annotation.sheetName]['!ref']));
  addAuditPart(archive, workbook, auditSheetName, relationships);
  return XLSX.CFB.write(archive, { fileType: 'zip', type: 'buffer', compression: true });
}

module.exports = { updateOriginalXlsx };
