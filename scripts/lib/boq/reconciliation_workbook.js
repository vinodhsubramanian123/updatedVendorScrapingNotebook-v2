'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const XLSX = require('xlsx-js-style');
const { appendCommercialRemarks, resolveTenderColumns } = require('./commercial_remarks.js');
const { cleanBaseSKU, isValidHpeSKU } = require('../catalog/sku.js');
const { normalizeSku } = require('./portal_receipt.js');

function readTender(filePath) {
  const content = fs.readFileSync(filePath);
  return {
    content,
    workbook: XLSX.read(content, { type: 'buffer', raw: true, cellStyles: true }),
    sha256: crypto.createHash('sha256').update(content).digest('hex')
  };
}

function findTenderTable(workbook, targetSheet) {
  const candidates = [];
  const sheetNames = targetSheet ? [targetSheet] : workbook.SheetNames;
  for (const name of sheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet?.['!ref']) continue;
    const range = XLSX.utils.decode_range(sheet['!ref']);
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, range: { s: { r: range.s.r, c: 0 }, e: range.e }, defval: '' });
    rows.forEach((row, headerIndex) => {
      try {
        candidates.push({ name, rows, headerIndex, rowOffset: range.s.r, columns: resolveTenderColumns(row) });
      } catch { /* A title, data row or footer does not declare an unambiguous BOQ header. */ }
    });
  }
  if (candidates.length !== 1) throw new Error('Select a customer tender sheet containing one unambiguous part-number and quantity table.');
  return candidates[0];
}

function indexAudit(discrepancies) {
  const bySku = new Map();
  for (const [dimension, records] of Object.entries(discrepancies)) {
    for (const record of records) {
      const sku = normalizeSku(record.sku);
      if (!bySku.has(sku)) bySku.set(sku, []);
      bySku.get(sku).push({ dimension, ...record });
    }
  }
  return bySku;
}

function buildRowRemark(sku, records, rowCount, requestedQty) {
  const unresolved = { action: 'NOT_EVALUATED', proposedSku: sku };
  const scopes = new Set(records.map(record => record.scopeIdentity));
  if (rowCount !== 1 || scopes.size !== 1) {
    return { ...unresolved, reason: 'The audit cannot assign one quoted quantity to this tender row. See Reconciliation Audit.' };
  }
  const delta = records.find(record => record.dimension === 'quantityDeltas');
  const match = records.find(record => record.dimension === 'exactMatches');
  const removed = records.find(record => record.dimension === 'removedByVendor');
  if (delta?.proposedQty === requestedQty) {
    const reason = `Tender quantity ${requestedQty}, quoted quantity ${delta.vendorQty}. See Reconciliation Audit.`;
    return { action: delta.vendorQty < requestedQty ? 'REDUCED' : 'BUFFERED', proposedSku: sku, configuredQty: delta.vendorQty, reason };
  }
  if (removed?.quantity === requestedQty) {
    return { action: 'REMOVED', proposedSku: sku, configuredQty: 0, reason: 'This tender line is absent from the quoted scope.' };
  }
  if (match?.proposedQty === requestedQty && match.descriptionMatch && records.length === 1) {
    return { action: 'MATCHED', proposedSku: sku, configuredQty: match.vendorQty, exactMatch: true };
  }
  return { ...unresolved, reason: 'Full row parity is unverified. See Reconciliation Audit for scope, quantities and pricing.' };
}

function annotateReconciledTender(reconciliation, targetSheet) {
  const { customerFile, auditReport, customerFileSha256 } = reconciliation;
  const { workbook, sha256 } = readTender(customerFile);
  if (sha256 !== customerFileSha256) throw new Error('The customer tender changed after reconciliation. Reconcile the current revision before annotating.');
  const table = findTenderTable(workbook, targetSheet);
  const { rows, columns, headerIndex } = table;
  const lines = rows.flatMap((row, index) => {
    const sku = normalizeSku(row[columns.pn]);
    return index > headerIndex && isValidHpeSKU(cleanBaseSKU(sku)) ? [{ index, sku, quantity: Number(row[columns.qty]) }] : [];
  });
  if (!lines.length) throw new Error('The selected tender table has no recognized SKU rows to annotate.');
  const counts = new Map();
  for (const line of lines) counts.set(line.sku, (counts.get(line.sku) || 0) + 1);
  const bySku = indexAudit(auditReport.discrepancies);
  const remarksByRow = Object.fromEntries(lines.map(({ index, sku, quantity }) => [
    index, buildRowRemark(sku, bySku.get(sku) || [], counts.get(sku), quantity)
  ]));
  const annotated = appendCommercialRemarks(rows, remarksByRow, headerIndex);
  const cells = [headerIndex, ...lines.map(line => line.index)].map(index => ({
    row: table.rowOffset + index, column: annotated.columns.remarks, value: annotated.rows[index][annotated.columns.remarks]
  }));
  return { status: 'FORMATTED', sheetName: table.name, cells, rowsCount: lines.length };
}

function appendAuditSheet(workbook, auditReport) {
  const rows = [
    ['Portal validation', auditReport.portalValidationStatus],
    ['Scope', 'Tender and quoted rows. The workbook records reconciliation evidence.'],
    ['Audit finding', 'SKU', 'Tender quantity', 'Quoted quantity', 'Tender unit USD', 'Quoted unit USD', 'Evidence']
  ];
  for (const [dimension, findings] of Object.entries(auditReport.discrepancies)) {
    for (const item of findings) {
      const tenderQty = item.proposedQty ?? (dimension === 'removedByVendor' ? item.quantity : null);
      const quoteQty = item.vendorQty ?? (dimension === 'addedByVendor' ? item.quantity : null);
      rows.push([dimension, item.sku, tenderQty, quoteQty, item.proposedPriceUsd, item.vendorPriceUsd, item.reason]);
    }
  }
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(workbook, sheet, 'Reconciliation Audit', true);
  return workbook.SheetNames.at(-1);
}

function writeReconciledTenderWorkbook(reconciliation, annotation, artifactKey) {
  const { workbook, sha256, content } = readTender(reconciliation.customerFile);
  if (sha256 !== reconciliation.customerFileSha256) throw new Error('The customer tender changed after annotation. Reconcile the current revision before export.');
  const sheet = workbook.Sheets[annotation.sheetName];
  for (const cell of annotation.cells) {
    XLSX.utils.sheet_add_aoa(sheet, [[cell.value]], { origin: { r: cell.row, c: cell.column } });
  }
  const auditSheet = appendAuditSheet(workbook, reconciliation.auditReport);
  const contents = path.extname(reconciliation.customerFile).toLowerCase() === '.xlsx'
    ? require('./reconciliation_ooxml.js').updateOriginalXlsx(content, workbook, annotation, auditSheet)
    : XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx', cellStyles: true });
  const directory = path.resolve(__dirname, '../../../outputs/temp/reconciliation');
  const fileName = `reconciled-tender-${artifactKey || crypto.randomUUID()}.xlsx`;
  const exportPath = path.join(directory, fileName);
  const temporaryPath = `${exportPath}.${crypto.randomUUID()}.tmp`;
  fs.mkdirSync(directory, { recursive: true });
  try {
    if (!artifactKey || !fs.existsSync(exportPath)) {
      fs.writeFileSync(temporaryPath, contents, { flag: 'wx' });
      fs.renameSync(temporaryPath, exportPath);
    } else if (!fs.readFileSync(exportPath).equals(contents)) {
      throw new Error('The existing workbook differs from the saved run inputs. Review the artifact before retrying export.');
    }
  } finally {
    fs.rmSync(temporaryPath, { force: true });
  }
  return {
    status: 'RECONCILIATION_WORKBOOK_GENERATED', exportPath, fileName,
    artifactUrl: `/artifacts/temp/reconciliation/${fileName}`,
    portalValidationStatus: reconciliation.auditReport.portalValidationStatus
  };
}

module.exports = { annotateReconciledTender, writeReconciledTenderWorkbook };
