'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const XLSX = require('xlsx-js-style');

const { evalPowerEnvironment } = require('../../scripts/lib/aspects/power_environment.js');
const { evalStorageTriMode } = require('../../scripts/lib/aspects/storage_tri_mode.js');
const { evalPcieRiserSlots } = require('../../scripts/lib/aspects/pcie_riser.js');
const { evaluatePhysicalMath } = require('../../scripts/lib/boq/boq_evaluator.js');
const { validateConflictGraph } = require('../../scripts/lib/conflict/conflict_graph.js');
const { loadActiveKnowledgeRules } = require('../../scripts/lib/catalog/active_knowledge_router.js');
const { extractKnowledgeFromRagAnswer } = require('../../scripts/lib/notebook/knowledge_extractor.js');
const { parseSkuLines } = require('../../scripts/lib/boq/boq_parser.js');
const { HeterogeneousTenderModernizer } = require('../../scripts/lib/boq/heterogeneous_tender_modernizer.js');

function readWorkbookGroups(relPath) {
  const wb = XLSX.readFile(path.resolve(__dirname, '..', '..', relPath));
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  const groups = {};
  for (const row of rows) {
    const cfg = row['Config Name'];
    (groups[cfg] = groups[cfg] || []).push({
      sku: row['Product #'],
      description: row['Product Description'],
      quantity: Number(row.Qty),
      configName: cfg
    });
  }
  return groups;
}

test('1. Abbreviated HPE PSU description (FS Plat Ht Plg LH Pwr Sply Kit) is tallied cleanly', () => {
  const res = evalPowerEnvironment([
    { sku: 'P52534-B21', description: 'HPE ProLiant DL380 Gen11 8SFF NC CTO Server', quantity: 1 },
    { sku: 'P67081-B21', description: 'Intel Xeon-Gold 6542Y 2.9GHz 24-core 250W Processor for HPE', quantity: 2 },
    { sku: 'P38997-B21', description: 'HPE 1600W FS Plat Ht Plg LH Pwr Sply Kit', quantity: 2 }
  ], null, {}, 1);
  assert.equal(res.psuCount, 2);
  assert.equal(res.maxPsuWattage, 1600);
  assert.equal(res.hasPlatinumPsu, true);
  assert.equal(res.hasAcPowerSupply, true);
});

test('2. NS204i-u before MR416i-o Storage Cntlr does not blind hardware RAID detection, and cacheless MR216i-p skips battery unless P48918-B21 is ordered', () => {
  const g11Storage = evalStorageTriMode([
    { sku: 'P48183-B21', description: 'HPE NS204i-u Gen11 NVMe Hot Plug Boot Optimized Storage Device', quantity: 1 },
    { sku: 'P52152-B21', description: 'HPE ProLiant DL380 Gen11 NS204i-u Internal Cable Kit', quantity: 1 },
    { sku: 'P47781-B21', description: 'HPE MR416i-o Gen11 SPDM Storage Cntlr', quantity: 1 },
    { sku: 'P48813-B21', description: 'HPE ProLiant DL380 Gen11 2U 8SFF x1 Tri-Mode U.3 Drive Cage Kit', quantity: 2 }
  ], null, {}, 1);
  assert.equal(g11Storage.hasBootController, true);
  assert.equal(g11Storage.hasStorageController, true);
  assert.equal(g11Storage.hasCachedStorageController, true);
  assert.equal(g11Storage.hasOcpController, true);
  assert.equal(g11Storage.needsStorageControllerForCage, false);

  const bareCacheless = evaluatePhysicalMath([
    { sku: 'P73282-B21', description: 'HPE ProLiant Compute DL380 Gen12 SFF NC Configure-to-order Server', quantity: 1 },
    { sku: 'P75740-B21', description: 'HPE ProLiant Compute DL3XX Gen12 8SFF x1 U.3 Tri-Mode Drive Cage Kit', quantity: 1 },
    { sku: 'P47785-B21', description: 'HPE MR216i-p Gen11 x16 Lanes without Cache PCI SPDM Plug-in Storage Controller', quantity: 1 },
    { sku: 'P76453-B21', description: 'HPE ProLiant Compute DL380 Gen12 8SFF/2SFF UMB PCIe Cable Kit', quantity: 1 }
  ], undefined, 'outputs/ProLiant/Gen12/DL380_Gen12', { deferRag: true, offline: true, skipGraphValidation: true });
  assert.equal(bareCacheless.missingDependencies.some(d => d.sku === 'P01366-B21'), false);

  const withEnableCable = evaluatePhysicalMath([
    { sku: 'P73282-B21', description: 'HPE ProLiant Compute DL380 Gen12 SFF NC Configure-to-order Server', quantity: 1 },
    { sku: 'P75740-B21', description: 'HPE ProLiant Compute DL3XX Gen12 8SFF x1 U.3 Tri-Mode Drive Cage Kit', quantity: 1 },
    { sku: 'P47785-B21', description: 'HPE MR216i-p Gen11 x16 Lanes without Cache PCI SPDM Plug-in Storage Controller', quantity: 1 },
    { sku: 'P76453-B21', description: 'HPE ProLiant Compute DL380 Gen12 8SFF/2SFF UMB PCIe Cable Kit', quantity: 1 },
    { sku: 'P48918-B21', description: 'HPE ProLiant DL360 Gen11 Storage Controller Enablement Cable Kit', quantity: 1 }
  ], undefined, 'outputs/ProLiant/Gen12/DL380_Gen12', { deferRag: true, offline: true, skipGraphValidation: true });
  assert.equal(withEnableCable.missingDependencies.some(d => d.sku === 'P01366-B21'), true);
});

test('3. DIMM Blank Kit (P07818-B21) skips DDR4/DDR5 mixing check and enforces 1/server cap alongside CLIC Rule 81354647', () => {
  const overCap = evaluatePhysicalMath([
    { sku: 'P52534-B21', description: 'HPE ProLiant DL380 Gen11 8SFF NC CTO Server', quantity: 1 },
    { sku: 'P64707-F21', description: 'HPE 64GB Dual Rank x4 DDR5-5600 Smart FIO Kit', quantity: 8 },
    { sku: 'P07818-B21', description: 'HPE DDR4 DIMM Blank Kit', quantity: 24 },
    { sku: 'P48918-B21', description: 'HPE ProLiant DL360 Gen11 Storage Controller Enablement Cable Kit', quantity: 3 },
    { sku: 'P01366-B21', description: 'HPE 96W Smart Storage Lithium-ion Battery with 145mm Cable Kit', quantity: 1 },
    { sku: 'P38997-B21', description: 'HPE 1600W FS Plat Ht Plg LH Pwr Sply Kit', quantity: 2 }
  ], undefined, 'outputs/ProLiant/Gen11/DL380_Gen11', { deferRag: true, offline: true });
  assert.equal(overCap.errors.some(e => e.includes('81354647')), true);
  assert.equal(overCap.errors.some(e => e.includes('P07818-B21')), true);
  assert.equal((overCap.conflictGraph?.conflicts || []).some(c => /ddr4 and ddr5/i.test(c.message)), false);
});

test('4. Concatenated NCConfigure-to-OrderServer + P48802-B21 x8/x16/x8 secondary riser give 6 active slots and 7 cards inject P76451-B21 (81392345)', () => {
  const pcie = evalPcieRiserSlots([
    { sku: 'P73282-B21', description: 'HPE ProLiantCompute DL380Gen12 SFF NCConfigure-to-OrderServer', quantity: 3 },
    { sku: 'P48802-B21', description: 'HPE ProLiant DL380 Gen11 2U x8/x16/x8 Secondary Riser Kit', quantity: 3 },
    { sku: 'P47785-B21', description: 'HPE MR216i-p Gen11 x16 Lanes without Cache PCI SPDM Plug-in Storage Controller', quantity: 3 },
    { sku: 'P26253-B21', description: 'Broadcom BCM57416 Ethernet 10Gb 2-port BASE-T Adapter for HPE', quantity: 6 },
    { sku: 'P26264-B21', description: 'Broadcom BCM57504 Ethernet 10/25Gb 4-port SFP28 Adapter for HPE', quantity: 6 },
    { sku: 'R2E08A', description: 'HPE SN1610Q 32Gb 1-port Fibre Channel Host Bus Adapter', quantity: 6 }
  ], null, {}, 3);
  assert.equal(pcie.needsPrimaryRiser, false);
  assert.equal(pcie.needsSecondaryCableKit, false);
  assert.equal(pcie.activeSlotsAvailable, 6);
  assert.equal(pcie.needsTertiaryRiser, true);

  const g12Eval = evaluatePhysicalMath([
    { sku: 'P73282-B21', description: 'HPE ProLiantCompute DL380Gen12 SFF NCConfigure-to-OrderServer', quantity: 3 },
    { sku: 'P48802-B21', description: 'HPE ProLiant DL380 Gen11 2U x8/x16/x8 Secondary Riser Kit', quantity: 3 },
    { sku: 'P47785-B21', description: 'HPE MR216i-p Gen11 x16 Lanes without Cache PCI SPDM Plug-in Storage Controller', quantity: 3 },
    { sku: 'P26253-B21', description: 'Broadcom BCM57416 Ethernet 10Gb 2-port BASE-T Adapter for HPE', quantity: 6 },
    { sku: 'P26264-B21', description: 'Broadcom BCM57504 Ethernet 10/25Gb 4-port SFP28 Adapter for HPE', quantity: 6 },
    { sku: 'R2E08A', description: 'HPE SN1610Q 32Gb 1-port Fibre Channel Host Bus Adapter', quantity: 6 }
  ], undefined, 'outputs/ProLiant/Gen12/DL380_Gen12', { deferRag: true, offline: true, skipGraphValidation: true });
  assert.equal(g12Eval.missingDependencies.some(d => d.sku === 'P76451-B21'), true);
});

test('5. SUPPLY_CONSTRAINT_SUBSTITUTION routes as substitution, otherwise-requires guard blocks false dep, and Ad-Hoc #1 blocks standalone P01366-B21', () => {
  const cg = validateConflictGraph([
    { sku: 'P73282-B21', description: 'HPE ProLiant Compute DL380 Gen12 SFF NC Configure-to-order Server', quantity: 1 },
    { sku: 'P73831-B21', description: 'Intel Xeon 6747P 2.7GHz 48-core 330W Processor for HPE', quantity: 2 }
  ], [], 'outputs/ProLiant/Gen12/DL380_Gen12', 'DL380_Gen12', { skipSynthesis: true });
  assert.equal(cg.conflicts.some(c => c.message.includes('P73831-B21 requires mandatory P73829-B21')), false);
  assert.equal(cg.learnedSubstitutions.some(s => s.affectedSku === 'P73831-B21' && s.requiredSku === 'P73829-B21'), true);

  const g12Rules = loadActiveKnowledgeRules('DL380_Gen12', path.resolve('outputs/ProLiant/Gen12/DL380_Gen12'));
  assert.equal(g12Rules.mandatoryDependencies.some(r => r.requiredDependencySku === '873763-B21'), false);

  const deltas = extractKnowledgeFromRagAnswer(
    'P75740-B21 clears the factory unbuildable block (which otherwise requires 873763-B21).',
    'outputs/ProLiant/Gen12/DL380_Gen12'
  );
  assert.equal(deltas.some(d => d.affectedSku === 'P75740-B21' && d.requiredDependencySku === '873763-B21'), false);

  const spareAudit = HeterogeneousTenderModernizer.prototype.auditStandaloneSparesForOcaUpload([
    { sku: 'P01366-B21', description: 'HPE 96W Smart Storage Lithium-ion Battery with 145mm Cable Kit', quantity: 1 },
    { sku: 'P44712-B21', description: 'HPE 1800W-2200W Flex Slot Titanium Hot Plug Power Supply Kit', quantity: 3 }
  ]);
  assert.equal(spareAudit.removedClicErrors.some(e => e.sku === 'P01366-B21' && e.suggestedReplacement === 'P68039-B21'), true);
  assert.equal(spareAudit.cleanAdHocItems.some(e => e.sku === 'P44712-B21'), true);

  const parsed = parseSkuLines(['Product #\tProduct Description\tQty\tConfig Name', 'P44712-B21\tPSU\t3\tAd-Hoc #1']);
  assert.equal(parsed.items[0].configName, 'Ad-Hoc #1');
});

test('6. Generated LOM-B-K-Server buildable OCA workbooks validate with 0 errors and 0 graph conflicts', () => {
  const computeSan = readWorkbookGroups('outputs/temp/lom_bk_server/LOM-B-K-Server_OCA_Compute_SAN_Buildable.xlsx');
  const spares = readWorkbookGroups('outputs/temp/lom_bk_server/LOM-B-K-Server_OCA_Spares_AdHoc_Buildable.xlsx');

  const g11Pm = evaluatePhysicalMath(computeSan['DL380 Gen11 #1'], undefined, 'outputs/ProLiant/Gen11/DL380_Gen11', { deferRag: true, offline: true });
  const g11Cg = validateConflictGraph(computeSan['DL380 Gen11 #1'], g11Pm.missingDependencies, 'outputs/ProLiant/Gen11/DL380_Gen11', '', { skipSynthesis: true });
  assert.equal(g11Pm.errors.length, 0);
  assert.equal(g11Pm.missingDependencies.length, 0);
  assert.equal(g11Cg.conflicts.length, 0);

  const g12Pm = evaluatePhysicalMath(computeSan['DL380 Gen12 #1'], undefined, 'outputs/ProLiant/Gen12/DL380_Gen12', { deferRag: true, offline: true });
  const g12Cg = validateConflictGraph(computeSan['DL380 Gen12 #1'], g12Pm.missingDependencies, 'outputs/ProLiant/Gen12/DL380_Gen12', '', { skipSynthesis: true });
  assert.equal(g12Pm.errors.length, 0);
  assert.equal(g12Pm.missingDependencies.length, 0);
  assert.equal(g12Cg.conflicts.length, 0);

  const sparesPm = evaluatePhysicalMath(spares['Ad-Hoc #1'], undefined, '', { deferRag: true, offline: true });
  assert.equal(sparesPm.isStandaloneAdHoc, true);
  assert.equal(sparesPm.errors.length, 0);
  assert.equal(sparesPm.isMathClean, true);
});
