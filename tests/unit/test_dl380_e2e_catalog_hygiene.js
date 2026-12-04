'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { extractRowDescription, parseSingleTableRow } = require('../../scripts/lib/catalog/builder/table_sku_parser.js');
const { synthesizeSubcategoryName } = require('../../scripts/lib/catalog/product_meta.js');
const { buildTrailString, processCatalogDiff } = require('../../scripts/lib/catalog/diff_catalog.js');
const { formatEntryTableRuleNote } = require('../../scripts/lib/catalog/catalog_formatter.js');

const ROOT = path.resolve(__dirname, '..', '..');

describe('DL380 Gen12 E2E Catalog Hygiene & Bloat Fixes', () => {
  it('1) extractRowDescription strips 4+-space OCA warning footnotes and preserves inline note', () => {
    const obj = {
      Description: 'HPE ProLiant Compute DL380 Gen12 16SFF x2 1P Direct Attach FIO Bundle Kit                       Nvme option not available with 8sff smart chassis choice.'
    };
    const cleaned = extractRowDescription([], obj, 'P77955-B21');
    assert.equal(cleaned, 'HPE ProLiant Compute DL380 Gen12 16SFF x2 1P Direct Attach FIO Bundle Kit');
    assert.equal(obj.Description, cleaned);
    assert.match(obj['Table Rule/Note'], /Nvme option not available/);

    const parsed = parseSingleTableRow(
      ['P77955-B21', '1.00', 'HPE ProLiant Compute DL380 Gen12 16SFF x2 1P Direct Attach FIO Bundle Kit                       Define connection for 8SFF x4 Cage only needed if cage is selected.'],
      ['Product #', 'Unit Price (USD)', 'Description'],
      0,
      {}
    );
    assert.equal(parsed.obj.Description, 'HPE ProLiant Compute DL380 Gen12 16SFF x2 1P Direct Attach FIO Bundle Kit');
    assert.equal(parsed.obj.vendorAttributes['Table Rule/Note'], undefined);
  });

  it('2) product_meta keeps SFF/LFF Direct Attach and Rear/Tertiary Drive Cages out of Tertiary PCIe Risers', () => {
    const daBundle = synthesizeSubcategoryName('PCIe Riser Options', 'HPE ProLiant Compute DL380 Gen12 16SFF x2 1P Direct Attach FIO Bundle Kit', 'Drive Enclosures / Drives');
    assert.equal(daBundle, 'SFF Drive Cages & Enablement');

    const rearCage = synthesizeSubcategoryName('Drive Cages', 'HPE ProLiant Compute DL380 Gen12 2LFF Rear/Tertiary Drive Cage Kit', 'Drive Enclosures / Drives');
    assert.equal(rearCage, 'LFF Drive Cages & Enablement');

    const realRiser = synthesizeSubcategoryName('PCIe Riser Options', 'HPE ProLiant Compute DL380 Gen12 Tertiary x16 PCIe Riser Kit', 'PCIe Risers');
    assert.equal(realRiser, 'Tertiary PCIe Risers');
  });

  it('3) diff_catalog excludes sibling conditional rules and caps Price History Trail / Attribute Deltas below Excel 32,767 limit', () => {
    const siblingRules = Array.from({ length: 40 }, (_, i) => `P770${String(i).padStart(2, '0')}-B21 conditional visibility: portal selector activation required (Long sibling condition #${i} for validation); PORTAL_CONDITIONAL`);
    const entryNote = formatEntryTableRuleNote({ rules: ['P73282-B21 conditional visibility: self rule', ...siblingRules] }, { 'Product #': 'P73282-B21' });
    assert.ok(entryNote.includes('P73282-B21 conditional visibility'));
    assert.ok(entryNote.includes('(+40 sibling conditional visibility rules in Rules & Constraints)'));
    assert.ok(!entryNote.includes('P77001-B21 conditional visibility'));

    const hugeTrail = Array.from({ length: 60 }, (_, idx) => ({
      date: `2026-01-${String((idx % 28) + 1).padStart(2, '0')}`,
      price: 5584 + idx,
      status: idx === 0 ? 'BASELINE' : 'PRICE_AND_ATTRIBUTE_CHANGED',
      attributeDeltas: [`Rule/Note: "${'X'.repeat(500)}" -> "${'Y'.repeat(500)}"`]
    }));
    const trailStr = buildTrailString(hugeTrail);
    assert.ok(trailStr.length <= 6000, `Expected trailStr <= 6000 chars, got ${trailStr.length}`);
    assert.ok(trailStr.includes('2026-01-01: $5584.00'));

    // Also verify processCatalogDiff integration on massive attribute delta
    const tmpOut = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'dl380-diff-'));
    try {
      const histDir = path.join(tmpOut, 'history');
      fs.mkdirSync(histDir, { recursive: true });
      fs.writeFileSync(path.join(histDir, 'catalog_2026-11-20.json'), JSON.stringify({
        metadata: { chassis: 'DL380_Gen12', scrapeDate: '2026-11-20' },
        entries: [{
          parentCategory: 'Chassis',
          subCategory: 'Variants',
          rules: siblingRules,
          skus: [{ 'Product #': 'P83347-B21', Description: 'Test Base', 'Unit Price (USD)': '1000.00', vendorAttributes: { blob: 'A'.repeat(4000) } }]
        }]
      }));
      const curr = {
        metadata: { chassis: 'DL380_Gen12', scrapeDate: '2026-12-02' },
        entries: [{
          parentCategory: 'Chassis',
          subCategory: 'Variants',
          rules: [...siblingRules, 'P83347-B21 conditional visibility: own gate'],
          skus: [{ 'Product #': 'P83347-B21', Description: 'Test Base', 'Unit Price (USD)': '1000.00', vendorAttributes: { blob: 'B'.repeat(4000) } }]
        }]
      };
      processCatalogDiff(curr, tmpOut);
      const sku = curr.entries[0].skus[0];
      assert.ok(String(sku['Attribute Deltas']).length <= 3500);
      assert.ok(String(sku['Price History Trail']).length <= 6000);
    } finally {
      fs.rmSync(tmpOut, { recursive: true, force: true });
    }
  });

  it('4) generate_xlsx enables ZIP compression and consolidates Support Services without Support Services_2', () => {
    const src = fs.readFileSync(path.join(ROOT, 'scripts', 'catalogs', 'generate_xlsx.js'), 'utf8');
    assert.match(src, /XLSX\.writeFile\(\s*wb\s*,\s*xlsxPath\s*,\s*\{\s*compression:\s*true\s*\}\s*\)/);
    assert.match(src, /const supportServices = \[\s*\.\.\.servicesData\.data\.filter\(isSupportRow\),\s*\.\.\.skuData\.data\.filter\(isSupportRow\)\s*\];/);
    assert.match(src, /catLower\.includes\('support'\)/);
  });

  it('5) sync_payload_builder embeds Product Capability Manifest hardware limits into Gemini Notebook markdown', () => {
    const { generateNotebookSyncPayload } = require('../../scripts/lib/sync/sync_payload_builder.js');
    const out = generateNotebookSyncPayload('DL380_Gen12', false, { persist: false });
    assert.ok(out.markdownText.includes('Product Capability Manifest & Physical Envelope (DL380_Gen12)'));
    assert.ok(out.markdownText.includes('HU4B2A30C4V'));
    assert.ok(out.markdownText.includes('DDR5'));
  });
});
