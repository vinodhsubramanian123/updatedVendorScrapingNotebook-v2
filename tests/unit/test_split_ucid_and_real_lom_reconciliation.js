'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const XLSX = require('xlsx-js-style');

const { cleanBaseSKU, isValidHpeSKU } = require('../../scripts/lib/catalog/sku.js');
const { parseAndConsolidateBOQDetailed } = require('../../scripts/lib/boq/boq_evaluator.js');
const { evaluateItemPricing } = require('../../scripts/lib/boq/pricing_presence.js');
const { extractRawItemsFromWorkbook } = require('../../scripts/lib/boq/multi_cluster_splitter.js');
const { evaluateAlletraMp } = require('../../scripts/lib/boq/alletra_mp_evaluator.js');
const { validateCompositeSolutionContainment } = require('../../scripts/lib/boq/composite_solution_validator.js');
const { verifySplitVendorBOMs } = require('../../scripts/lib/boq/vendor_bom_verifier.js');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inv293-split-ucid-'));
after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function writeWorkbook(filename, sheets) {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  }
  const full = path.join(tmpDir, filename);
  XLSX.writeFile(wb, full);
  return full;
}

describe('INV-293: Multi-section LOM parsing, Split-UCID reconciliation, CLIC advice & Alletra/Composite parity', () => {
  it('1) cleanBaseSKU strips 0D1 on 6-char SKUs and isValidHpeSKU rejects chassis-gen slugs', () => {
    assert.equal(cleanBaseSKU('BD505A      0D1'), 'BD505A');
    assert.equal(cleanBaseSKU('S0B84A      0D1'), 'S0B84A');
    assert.equal(isValidHpeSKU('dl380-g12'), false);
    assert.equal(isValidHpeSKU('DL380-G11'), false);
    assert.equal(isValidHpeSKU('H52PMAS'), true);
  });

  it('2) Multi-section LOM propagates section-banner Set multipliers and separates CTO vs Spare ownership', () => {
    const lomFile = writeWorkbook('multi_section_lom.xlsx', {
      LOM: [
        ['Hewlett Packard Enterprise'],
        [],
        ['Quantity', 'SKU', 'Description'],
        [1, 'P52534-B21', 'HPE ProLiant DL380 Gen11 8SFF NC CTO Server'],
        [3, 'P48918-B21', 'HPE ProLiant DL360 Gen11 Storage Controller Enablement Cable Kit'],
        [24, 'P07818-B21', 'HPE DDR4 DIMM Blank Kit'],
        [6, 'P48820-B21', 'HPE ProLiant DL380/DL560 Gen11 2U High Performance Fan Kit'],
        [],
        ['LOM BTS'],
        ['Item', 'Part number', 'Description', 'QTY', 'set'],
        [1, '', 'HPE Compute DL380 Gen12', '', 3],
        [1, 'P73282-B21', 'HPE ProLiant Compute DL380 Gen12 SFF NC CTO Server', 1],
        [9, 'P48918-B21', 'HPE ProLiant DL360 Gen11 Storage Controller Enablement Cable Kit', 1],
        [10, 'P69728-B21', 'HPE 64GB Dual Rank x4 DDR5-6400 Smart Memory Kit', 16],
        [14, 'P40430-B21', 'HPE 300GB SAS 12G 10K SFF HDD', 2],
        ['Total'],
        [2, '', 'Spare Parts (Servers)', '', 3],
        [1, 'P69728-B21', 'HPE 64GB Dual Rank x4 DDR5-6400 Smart Memory Kit', 4],
        [5, 'P40430-B21', 'HPE 300GB SAS 12G 10K SFF HDD', 1],
        ['Total'],
        [3, '', 'HPE Alletra MP 10120 Storage', '', 2],
        [1, 'S0B84A', 'HPE Alletra Storage MP B10100 Base Configuration', 1],
        [2, 'R7C75A', 'HPE Alletra Storage MP 10000 2U Chassis', 1],
        [3, 'S0S38A', 'HPE Alletra Storage MP B10120 Controller Node', 2],
        [10, 'R9H66A', 'HPE Alletra Storage MP 1.92TB NVMe SFF Self-encrypting SSD', 24],
        ['Total'],
        [4, '', 'Spare Parts (Alletra)', '', 2],
        [1, 'S0S38A', 'HPE Alletra Storage MP B10120 Controller Node', 1],
        [5, 'R9H66A', 'HPE Alletra Storage MP 1.92TB NVMe SFF Self-encrypting SSD', 4],
        ['Total'],
        [6, '', 'HPE Switch B-series SN6700B', '', 2],
        [1, 'R6B05A', 'HPE SN6700B 64Gb 56/24 24-port 32Gb Short Wave SFP28 Integrated Fibre Channel Switch', 1],
        [2, 'R6B09A', 'HPE SN6700B 8-port POD Upgrade License with 32Gb SFP28 Short Wave Transceiver Kit', 1],
        ['Total'],
        ['LOM'],
        ['Item', 'Description', '', 'Qty'],
        [1, 'HPE Compute DL380 Gen12', '', 3],
        [6, 'HPE Switch B-series SN6700B', '', 2]
      ]
    });

    const parsed = parseAndConsolidateBOQDetailed('', lomFile);
    const sumSku = sku => parsed.items.filter(i => i.sku === sku).reduce((s, i) => s + i.quantity, 0);
    assert.equal(sumSku('P73282-B21'), 3);
    assert.equal(sumSku('P48918-B21'), 6);
    assert.equal(sumSku('P69728-B21'), 60);
    assert.equal(sumSku('P40430-B21'), 9);
    assert.equal(sumSku('S0S38A'), 6);
    assert.equal(sumSku('R9H66A'), 56);
    assert.equal(sumSku('R6B05A'), 2);
    assert.equal(sumSku('R6B09A'), 2);

    const p69Rows = parsed.items.filter(i => i.sku === 'P69728-B21');
    assert.equal(p69Rows.find(r => r.quantityScope !== 'spare')?.quantity, 48);
    assert.equal(p69Rows.find(r => r.quantityScope === 'spare')?.quantity, 12);

    const splitterItems = extractRawItemsFromWorkbook(lomFile);
    assert.equal(splitterItems.filter(i => i.sku === 'S0S38A').reduce((s, i) => s + i.quantity, 0), 6);
  });

  it('3) Blank CLIC Status with UCID stays PORTAL VALIDATION PENDING and confirmed-$0 headers stay distinct from null prices', () => {
    const mainFile = writeWorkbook('main_pending.xlsx', {
      BOM: [
        ['Config Name: main_test'],
        ['UCID: 5158914841-01  ( Solution Level )'],
        ['Qty', 'Product #', 'Product Description', 'CLIC Status', 'Config Name', 'Unit Price (USD)'],
        [3, 'BD505A', 'HPE iLO Advanced 1-server License', '', 'DL380 Gen12 #1', 469],
        [3, 'BD505A      0D1', 'Factory Integrated', '', 'Icon #2 - dl380-g12', 0],
        [1, 'HU4B2A3', 'HPE 3Y Tech Care Basic Service', '', 'DL380 Gen12 #1', 0],
        [1, 'S6C37A', 'HPE Alletra Storage MP Disconnected Solution Add-on Tracking', '', 'Disconnected #1', 'Price Not Available']
      ]
    });

    const parsed = parseAndConsolidateBOQDetailed('', mainFile);
    assert.equal(parsed.clicStatusSummary.ucid, '5158914841-01');
    assert.equal(parsed.clicStatusSummary.portalValidatedFromBom, false);
    assert.equal(parsed.clicStatusSummary.status, 'PORTAL VALIDATION PENDING');
    assert.equal(parsed.items.some(i => /dl380-g12/i.test(i.sku)), false);

    const bd505 = parsed.items.find(i => i.sku === 'BD505A');
    assert.equal(bd505.quantity, 3);
    assert.equal(bd505.unitPriceUsd, 469);

    const hu4 = parsed.items.find(i => i.sku === 'HU4B2A3');
    assert.equal(evaluateItemPricing(hu4).isPriced, true);
    assert.equal(evaluateItemPricing(hu4).isConfirmedZero, true);

    const s6c = parsed.items.find(i => i.sku === 'S6C37A');
    assert.equal(evaluateItemPricing(s6c).isPriced, false);
  });

  it('4) Alletra MP evaluator normalizes 2x B10120 arrays, excludes 11-char support SKUs, enforces 0 external JBOFs, and checks StoreMore', () => {
    const twoB10120 = [
      { sku: 'S0B84A', description: 'HPE Alletra Storage MP B10100 Base Configuration', quantity: 2, configName: 'Array #1' },
      { sku: 'R7C75A', description: 'HPE Alletra Storage MP 10000 2U Chassis', quantity: 2, configName: 'Array #1' },
      { sku: 'S0S38A', description: 'HPE Alletra Storage MP B10120 Controller Node', quantity: 4, configName: 'Array #1' },
      { sku: 'R9H66A', description: 'HPE Alletra Storage MP 1.92TB NVMe SFF Self-encrypting SSD', quantity: 48, configName: 'Array #1' },
      { sku: 'S2S64A', description: 'HPE Alletra Storage MP 32Gb 4-port Fibre Channel OCP Host Bus Adapter', quantity: 4, configName: 'Array #1' },
      { sku: 'S3N85A', description: 'HPE 32Gb SFP28 Short Wave 1-pack LP Pull Tab Optical Transceiver', quantity: 8, configName: 'Array #1' },
      { sku: 'R7C76A', description: 'HPE Alletra Storage MP C14 1600W AC Power Supply', quantity: 4, configName: 'Array #1' },
      { sku: 'HU4A6A3008R', description: 'HPE Alletra Stg MP 1.92TB NVMe SSD Supp', quantity: 48, configName: 'Array #1' },
      { sku: 'HU4A6A3008L', description: 'HPE Alletra Storage MP 2U Chassis Supp', quantity: 2, configName: 'Array #1' },
      { sku: 'S3V78A', description: 'HPE Switch Pair Installation Kit without Tray', quantity: 2, configName: 'Icon #1 - Onlyadhoc' },
      { sku: 'H52PMAS', description: 'HPE AlletraStgMPB10000 NRD SVC', quantity: 15, configName: 'Icon #1 - Onlyadhoc' }
    ];
    const cleanRes = evaluateAlletraMp(twoB10120, null, 'outputs/Alletra/Storage/Alletra_MP_B10000');
    assert.equal(cleanRes.isMathClean, true, cleanRes.errors.join('; '));
    assert.ok(cleanRes.warnings.some(w => w.includes('SWITCHED_ONLY_KIT_IN_ADHOC')));
    assert.ok(cleanRes.warnings.some(w => w.includes('STOREMORE_TRACKING_IN_ADHOC')));

    const b10120WithJbof = [
      ...twoB10120.slice(0, 7),
      { sku: 'S1J10A', description: 'HPE Alletra Storage MP 10001 NVMe Configure-to-order Expansion Shelf', quantity: 1 }
    ];
    const jbofFail = evaluateAlletraMp(b10120WithJbof, null, 'outputs/Alletra/Storage/Alletra_MP_B10000');
    assert.equal(jbofFail.isMathClean, false);
    assert.ok(jbofFail.errors.some(e => e.includes('0-0 external JBOF')));
  });

  it('5) Composite validator supports SN6700B+POD, 1p/4p FC HBAs, S3N85A FC optics, and emits cable/SFP28 advisories', () => {
    const res = validateCompositeSolutionContainment([
      { sku: 'P52534-B21', description: 'HPE ProLiant DL380 Gen11 8SFF NC CTO Server', quantity: 1, watts: 900 },
      { sku: 'R2J62A', description: 'HPE SN1610E 32Gb 1-port Fibre Channel Host Bus Adapter', quantity: 2 },
      { sku: 'P26262-B21', description: 'Broadcom BCM57414 Ethernet 10/25Gb 2-port SFP28 Adapter for HPE', quantity: 3 },
      { sku: 'R7C75A', description: 'HPE Alletra Storage MP 10000 2U Chassis', quantity: 2, watts: 850 },
      { sku: 'S0B84A', description: 'HPE Alletra Storage MP B10100 Base Configuration', quantity: 2 },
      { sku: 'S2S64A', description: 'HPE Alletra Storage MP 32Gb 4-port Fibre Channel OCP Host Bus Adapter', quantity: 4 },
      { sku: 'S3N85A', description: 'HPE 32Gb SFP28 Short Wave 1-pack LP Pull Tab Optical Transceiver', quantity: 8 },
      { sku: 'R6B05A', description: 'HPE SN6700B 64Gb 56/24 24-port 32Gb Short Wave SFP28 Integrated Fibre Channel Switch', quantity: 2, watts: 250 },
      { sku: 'R6B09A', description: 'HPE SN6700B 8-port POD Upgrade License with 32Gb SFP28 Short Wave Transceiver Kit', quantity: 2 },
      { sku: 'QK735A', description: 'HPE Premier Flex LC/LC Multi-mode OM4 2 Fiber 15m Cable', quantity: 64 }
    ]);
    assert.equal(res.status, 'PASS');
    assert.equal(res.totalRackUnits, 8);
    assert.equal(res.checks.find(c => c.id === 'SAN_FABRIC_PORT_BUDGET').supplyPorts, 64);
    assert.equal(res.checks.find(c => c.id === 'SAN_FABRIC_PORT_BUDGET').demandPorts, 18);
    assert.ok(res.advisories.some(a => a.id === 'FC_PATCH_CABLE_OVERPROVISIONED'));
    assert.ok(res.advisories.some(a => a.id === 'MISSING_ETHERNET_SFP28_OPTICS'));
  });

  it('6) verifySplitVendorBOMs catches 0D1 spare mounting, UOM kit anomalies, misplaced DRR, DMR inconsistency, and surviving CLIC 91001655', () => {
    const custFile = writeWorkbook('cust_lom.xlsx', {
      LOM: [
        ['Quantity', 'SKU', 'Description'],
        [1, 'P52534-B21', 'HPE ProLiant DL380 Gen11 8SFF NC CTO Server'],
        [24, 'P07818-B21', 'HPE DDR4 DIMM Blank Kit'],
        [6, 'P48820-B21', 'HPE ProLiant DL380/DL560 Gen11 2U High Performance Fan Kit'],
        ['Item', 'Part number', 'Description', 'QTY', 'set'],
        [1, '', 'HPE Compute DL380 Gen12', '', 3],
        [1, 'P73282-B21', 'HPE ProLiant Compute DL380 Gen12 CTO Server', 1],
        [2, 'P40430-B21', 'HPE 300GB SAS 12G 10K SFF HDD', 2],
        [3, 'P69728-B21', 'HPE 64GB Dual Rank x4 DDR5-6400 Smart Memory Kit', 16],
        [2, '', 'Spare Parts (Servers)', '', 3],
        [1, 'P69728-B21', 'HPE 64GB Dual Rank x4 DDR5-6400 Smart Memory Kit', 4],
        [2, 'P40430-B21', 'HPE 300GB SAS 12G 10K SFF HDD', 1]
      ]
    });
    const mainFile = writeWorkbook('vend_main.xlsx', {
      BOM: [
        ['UCID: 5158914841-01'],
        ['Qty', 'Product #', 'Product Description', 'CLIC Status', 'Config Name', 'Unit Price (USD)'],
        [1, 'P52534-B21', 'HPE ProLiant DL380 Gen11 8SFF NC CTO Server', '', 'DL380 Gen11 #1', 5070],
        [1, 'P07818-B21', 'HPE DDR4 DIMM Blank Kit', '', 'DL380 Gen11 #1', 129],
        [23, 'P07818-B21', 'HPE DDR4 DIMM Blank Kit', '', 'AdHoc - DL380 Gen11 #1', 129],
        [1, 'P48820-B21', 'HPE ProLiant DL380/DL560 Gen11 2U High Performance Fan Kit', '', 'DL380 Gen11 #1', 972],
        [5, 'P48820-B21', 'HPE ProLiant DL380/DL560 Gen11 2U High Performance Fan Kit', '', 'AdHoc - DL380 Gen11 #1', 972],
        [3, 'P73282-B21', 'HPE ProLiant Compute DL380 Gen12 CTO Server', '', 'DL380 Gen12 #1', 5584],
        [9, 'P40430-B21', 'HPE 300GB SAS 12G 10K SFF HDD', '', 'DL380 Gen12 #1', 870],
        [9, 'P40430-B21 0D1', 'Factory Integrated', '', 'DL380 Gen12 #1', 0],
        [48, 'P69728-F21', 'HPE 64GB Dual Rank x4 DDR5-6400 Smart FIO Memory Kit', '', 'DL380 Gen12 #1', 28532],
        [12, 'P69728-B21', 'HPE 64GB Dual Rank x4 DDR5-6400 Smart Memory Kit', '', 'AdHoc - DL380 Gen12 #1', 28532],
        [1, 'HU4B2A3', 'HPE 3Y Tech Care Basic Service', '', 'DL380 Gen12 #1', 0],
        [1, 'HU4B3A3', 'HPE 3Y Tech Care Basic with DMR Service', '', 'SN6700B #1', 0],
        [1, 'S6C37A', 'HPE Alletra Storage MP Disconnected Add-on Tracking', '', 'Disconnected #1', 'Price Not Available']
      ]
    });
    const adhocFile = writeWorkbook('vend_adhoc.xlsx', {
      BOM: [
        ['UCID: 5158914832-01'],
        ['Qty', 'Product #', 'Product Description', 'CLIC Status', 'Config Name', 'Unit Price (USD)'],
        [15, 'H52PMAS', 'HPE AlletraStgMPB10000 NRD SVC', '', 'Icon #1 - Onlyadhoc', 0]
      ]
    });
    const adviceFile = writeWorkbook('clic_advice.xlsx', {
      Information: [['Overall Status', 'Unbuildable'], ['UCID', '5158914841-01']],
      Advice_Text: [
        ['Item', 'Subitem', 'Severity', 'Rule Number', 'Product Number', 'Advice Text'],
        ['0400', '0100', 'Error', '91001655', 'P69728-B21', 'Standalone P69728-B21 unavailable due to global memory supply constraints.']
      ]
    });

    const report = verifySplitVendorBOMs([mainFile, adhocFile], custFile, { clicAdviceFile: adviceFile });
    assert.equal(report.clicStatusSummary.status, 'PORTAL VALIDATION PENDING');
    assert.equal(report.pricingIntegrity.pricingComplete, false);
    assert.deepEqual(report.pricingIntegrity.unpricedSkus, ['S6C37A']);
    const findingTypes = new Set(report.placementOwnershipAudit.findings.map(f => f.type));
    assert.ok(findingTypes.has('SPARE_MOUNTED_AS_CTO_0D1'));
    assert.ok(findingTypes.has('UOM_KIT_PACK_ANOMALY'));
    assert.ok(findingTypes.has('MISPLACED_TRACKING_SKUS'));
    assert.ok(findingTypes.has('SUPPORT_TIER_INCONSISTENCY'));
    assert.equal(report.clicAdviceCrossCheck.survivingFindings.length, 1);
    assert.equal(report.clicAdviceCrossCheck.survivingFindings[0].ruleNumber, '91001655');
    assert.equal(report.clicAdviceCrossCheck.survivingFindings[0].affectedQty, 12);
    assert.equal(report.clicAdviceCrossCheck.survivingFindings[0].affectedValueUsd, 342384);
  });
});
const { auditPlacementOwnership, crossCheckClicAdviceAgainstBom } = require('../../scripts/lib/boq/reconciliation_auditors.js');

it('keeps unknown and unmatched advice unevaluated and isolates prerequisites by configuration and UCID', () => {
  const rule = { ruleNumber: '81322276', severity: 'Error', sku: 'P52534-B21', adviceText: 'Requires subscription' };
  const rows = [
    { ucid: 'A', configName: 'Server 1', sku: rule.sku, quantity: 1 },
    { ucid: 'B', configName: 'Server 1', sku: 'R7A11AAE' },
    { ucid: 'A', configName: 'Server 2', sku: 'R7A11AAE' }
  ];
  const check = (ucid, rules) => crossCheckClicAdviceAgainstBom({ ucid, rules }, rows);
  assert.equal(check('C', [rule]).unevaluatedRules.length, 1);
  assert.equal(check('A', [{ ...rule, configName: 'Missing' }]).resolvedCount, 0);
  const result = check('A', [rule, { ...rule, ruleNumber: '99999999' }]);
  assert.equal(result.survivingFindings.length, 1);
  assert.equal(result.unevaluatedRules.length, 1);
  assert.equal(result.resolvedCount, 0);
  rows.push({ ucid: 'A', configName: 'Server 1', sku: 'R7A11AAE' });
  assert.equal(check('A', [rule]).resolvedCount, 1);
});

it('checks identical SKUs per owner and accepts explicit UCID-specific container aliases', () => {
  const sku = 'R9H66A';
  const ask = ['Array A', 'Array B'].map(configName => ({ configName, sku, quantity: 2 }));
  const quote = ['A', 'B'].map(ucid => ({ ucid, configName: 'Chassis 1', sku, quantity: 2 }));
  const context = { ownerAliases: { A: { 'Chassis 1': 'Array A' }, B: { 'Chassis 1': 'Array B' } } };
  assert.equal(auditPlacementOwnership(ask, quote, context).passed, true);
  quote[0].quantity = 4;
  quote[1].quantity = 0;
  assert.equal(auditPlacementOwnership(ask, quote, context).findings[0].owner, 'Array B');
  const cable = { sku: 'P48918-B21', quantity: 1 };
  assert.equal(auditPlacementOwnership([{ ...cable, configName: 'Gen11' }],
    [{ ...cable, configName: 'Gen12' }]).passed, false);
});

it('reports the pricing rationale with actual requested and quoted placement while preserving findings', () => {
  const sku = 'P40430-B21';
  const ask = [{ sku, quantity: 6, configName: 'Server' }, { sku, quantity: 3, configName: 'Spares' }];
  const quoted = [{ sku, quantity: 9, configName: 'Server', ucid: 'A' }];
  const context = { deviations: [{ sku, customerConfigs: ['Server', 'Spares'],
    vendorLocations: [{ ucid: 'A', configName: 'Server' }],
    reason: 'Loose drives had no price', remainingAction: 'Confirm three drives ship loose' }] };
  const audit = auditPlacementOwnership(ask, quoted, context);
  assert.equal(audit.passed, false);
  assert.deepEqual(audit.deviations[0].requested, { installed: 6, loose: 3 });
  assert.deepEqual(audit.deviations[0].quoted, { installed: 9, loose: 0 });
});
