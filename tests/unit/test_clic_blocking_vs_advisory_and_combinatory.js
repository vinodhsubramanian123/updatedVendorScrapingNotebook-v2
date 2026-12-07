'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const xlsx = require('xlsx-js-style');

const { parseClicAdviceExcel, triageClicAdviceItem } = require('../../scripts/scrapers/parse_clic_modal.js');
const { evaluatePhysicalMath } = require('../../scripts/lib/boq/boq_evaluator.js');
const { validateConflictGraph } = require('../../scripts/lib/conflict/conflict_graph.js');
const { extractKnowledgeFromRagAnswer } = require('../../scripts/lib/notebook/knowledge_extractor.js');
const { parseSkuLines } = require('../../scripts/lib/boq/boq_parser.js');
const { buildRefreshPlan } = require('../../scripts/lib/catalog/catalog_refresh_plan.js');
const { solveExactCapacityMemoryCombinator } = require('../../scripts/lib/conflict/least_delta/memory_combinator_solver.js');
const { identifyTroublesomeSkus, buildLeastDeltaCandidate } = require('../../scripts/lib/conflict/least_delta_combinator.js');

function _buildTestCatalogData() {
  return {
    metadata: { productId: 'DL380_Gen11', model: 'DL380 Gen11' },
    entries: [
      {
        parentCategory: 'Drives',
        subCategory: 'NVMe SSD',
        skus: [
          {
            'Product #': 'P65007-B21',
            sku: 'P65007-B21',
            Description: 'HPE 1.6TB NVMe Gen4 Mainstream Performance Mixed Use SFF BC U.3 Static V2 Multi Vendor SSD',
            'Lifecycle Status': 'Active',
            listPrice: 23985,
            canonicalSpecs: { capacityGb: 1600, interfaceProtocol: 'NVMe' }
          },
          {
            'Product #': 'P50227-B21',
            sku: 'P50227-B21',
            Description: 'HPE 1.6TB NVMe Gen4 High Performance Mixed Use SFF BC U.3 PM1735a SSD',
            'Lifecycle Status': 'Active',
            listPrice: 10937,
            canonicalSpecs: { capacityGb: 1600, interfaceProtocol: 'NVMe' }
          },
          {
            'Product #': 'P99999-B21',
            sku: 'P99999-B21',
            Description: 'HPE 800GB NVMe Gen4 Mixed Use SSD',
            'Lifecycle Status': 'Active',
            listPrice: 30000,
            canonicalSpecs: { capacityGb: 800, interfaceProtocol: 'NVMe' }
          }
        ]
      },
      {
        parentCategory: 'Memory',
        subCategory: 'DDR5 Smart Memory',
        skus: [
          { 'Product #': 'P69974-F21', sku: 'P69974-F21', Description: 'HPE 128GB 2Rx4 PC5-4800B-R Smart FIO Kit', 'Lifecycle Status': 'Active', listPrice: 8874 },
          { 'Product #': 'P43331-F21', sku: 'P43331-F21', Description: 'HPE 64GB 2Rx4 PC5-4800B-R Smart FIO Kit', 'Lifecycle Status': 'Active', listPrice: 2874 },
          { 'Product #': 'P43328-F21', sku: 'P43328-F21', Description: 'HPE 32GB 2Rx8 PC5-4800B-R Smart FIO Kit', 'Lifecycle Status': 'Active', listPrice: 1656 }
        ]
      }
    ]
  };
}

function _buildClicAdviceSampleWorkbook(filePath) {
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet([
    ['Overall Status', 'Unbuildable'],
    ['Unbuildables', 1],
    ['Errors', 1],
    ['Warnings', 2]
  ]), 'Information');
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet([
    ['Item', 'Subitem', 'Severity', 'Rule Number', 'Product Number', 'Advice Text'],
    ['0400', '0100', 'Unbuildable', 81390427, 'P55181-B21', 'When ordering P55181-B21 with 4 quantity of processor:\nP43331-F21\tFIO\tHPE 64GB 2Rx4 PC5-4800B-R Smart FIO Kit\nP69974-F21\tFIO\tHPE 128GB 2Rx4 PC5-4800B-R Smart FIO Kit\nNOTE: Total memory selection must be in quantities\n0 / 4 / 8 / 16 / 24 / 32 / 48 / 64 per 4 processor.'],
    ['0100', '0100', 'P+', 81322276, 'P52533-B21', 'requires at least 1 COM SKU to be quoted as well.\nThe Base SKU (R7A11AAE) can ONLY be replaced with:\n- 5-Year Enhanced - Replace with R7A12AAE\n- One View Advanced FIO SKU - Replace with E5Y43A\nFor customers who have a VALID HPE OneView AKA contract:\n- E5Y36A HPE OV 3yr\n- E5Y44A HPE OV for DL 3y'],
    ['0200', '0100', 'P+', 81322276, 'P52533-B21', 'requires at least 1 COM SKU to be quoted as well.\nThe Base SKU (R7A11AAE) can ONLY be replaced with:\n- R7A12AAE'],
    ['0105', '0100', 'Error', 91001705, 'P65007-B21', 'We have identified an error in this configuration: it includes P65007-B21.\nHPE is actively driving demand toward SKU (P50227-B21). This Surplus SSD offers immediate availability and significant pricing advantages.'],
    ['0100', '0100', 'Warning', 81212030, 'P52533-B21', 'It is recommended to select an Operating System.'],
    ['0100', '0100', 'Warning', 81394154, 'P52533-B21', 'This Multi-Vendor NVMe SKU is NOT Certified with vSAN ESA.']
  ]), 'Advice_Text');
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet([['Item#', 'Qty', 'Product #'], ['0100', 1, 'P52533-B21']]), 'BOM');
  xlsx.writeFile(wb, filePath);
}

test('1. Official CLIC Advice_Text schema parsing and blocking vs advisory triage', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clic-triage-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const xlsxPath = path.join(dir, 'clic_sample.xlsx');
  _buildClicAdviceSampleWorkbook(xlsxPath);

  const catalogData = _buildTestCatalogData();
  const parsed = parseClicAdviceExcel(xlsxPath, dir, { persistFeedback: false, catalogData });

  assert.equal(parsed.unbuildableErrors.length, 1);
  assert.equal(parsed.unbuildableErrors[0].ruleNum, '81390427');
  assert.equal(parsed.unbuildableErrors[0].productNum, 'P55181-B21');
  assert.equal(parsed.unbuildableErrors[0].deltaId, null);
  const memPath = parsed.unbuildableErrors[0].resolutionPaths.find(p => p.pathId === 'COMBINATORY_EXACT_CAPACITY');
  assert.deepEqual(memPath.allowedQuantities, [0, 4, 8, 16, 24, 32, 48, 64]);
  assert.ok(memPath.candidateSkus.includes('P43331-F21'));

  assert.equal(parsed.processControlBlockers.length, 2);
  assert.equal(parsed.processControlBlockers[0].triage.licensePaths.defaultBaseSku, 'R7A11AAE');
  assert.ok(parsed.processControlBlockers[0].triage.licensePaths.akaContractReplacements.includes('E5Y36A'));

  assert.equal(parsed.nonUnbuildableErrors.length, 1);
  assert.equal(parsed.nonUnbuildableErrors[0].triage.actionDisposition, 'AUTO_REMEDIATE_BENEFICIAL_ERROR');
  assert.equal(parsed.nonUnbuildableErrors[0].triage.requiresBomMutation, true);
  assert.equal(parsed.nonUnbuildableErrors[0].triage.parity.unitSavingsUsd, 13048);

  const nonBeneficial = triageClicAdviceItem({
    severity: 'Error',
    ruleNum: '91009999',
    productNum: 'P50227-B21',
    adviceText: 'HPE is actively driving demand toward SKU (P99999-B21).'
  }, catalogData);
  assert.equal(nonBeneficial.actionDisposition, 'TWEAKABLE_CUSTOMER_CONFIRMATION');
  assert.equal(nonBeneficial.requiresBomMutation, false);

  assert.equal(parsed.warnings.length, 2);
  for (const w of parsed.warnings) {
    assert.equal(w.triage.actionDisposition, 'ADVISORY_REMARK_ONLY');
    assert.equal(w.triage.requiresBomMutation, false);
    assert.equal(w.triage.preserveCustomerAsk, true);
  }
});

test('2. DL380 Gen11 CTO server eliminates false-positive riser, NS204, and OCP2 conflicts', t => {
  const items = [
    { sku: 'P52534-B21', description: 'HPE ProLiant DL380 Gen11 8SFF NC Configure-to-order Server', quantity: 1 },
    { sku: 'P67080-B21', description: 'Intel Xeon-Gold 6526Y 2.8GHz 16-core 195W Processor for HPE', quantity: 2 },
    { sku: 'P64707-F21', description: 'HPE 64GB 2Rx4 PC5-5600B-R Smart FIO Kit', quantity: 8 },
    { sku: 'P26262-B21', description: 'Broadcom BCM57414 Ethernet 10/25Gb 2-port SFP28 Adapter', quantity: 2 },
    { sku: 'P47777-B21', description: 'HPE MR416i-p Gen11 x16 Lanes 8GB Cache PCI SPDM Plug-in Storage Controller', quantity: 1 },
    { sku: 'P01366-B21', description: 'HPE 96W Smart Storage Lithium-ion Battery with 145mm Cable Kit', quantity: 1 },
    { sku: 'P48918-B21', description: 'HPE ProLiant Storage Controller Enablement Cable Kit', quantity: 1 },
    { sku: 'P51911-B21', description: 'HPE ProLiant DL360 Gen11 CPU1 to OCP2 x8 Enablement Kit', quantity: 1 },
    { sku: 'P51181-B21', description: 'Broadcom BCM5719 Ethernet 1Gb 4-port BASE-T OCP3 Adapter for HPE', quantity: 1 },
    { sku: 'P48183-B21', description: 'HPE NS204i-u Gen11 NVMe Hot Plug Boot Optimized Storage Device', quantity: 1 },
    { sku: 'P52152-B21', description: 'HPE ProLiant DL380 Gen11 NS204i-u Internal Cable Kit', quantity: 1 },
    { sku: 'P44712-B21', description: 'HPE 1800W-2200W Flex Slot Titanium Hot Plug Power Supply Kit', quantity: 2 },
    { sku: 'P48820-B21', description: 'HPE ProLiant DL380/DL560 Gen11 2U High Performance Fan Kit', quantity: 1 },
    { sku: 'P48905-B21', description: 'HPE ProLiant DL3XX/560 Gen11 High Performance Heat Sink Kit', quantity: 2 },
    { sku: 'HU4B2A3', description: 'HPE 3 Year Tech Care Basic Service', quantity: 1 }
  ];

  const evalRes = evaluatePhysicalMath(items, { metadata: { productId: 'DL380_Gen11', chassis: 'DL380 Gen11' }, entries: [] }, 'outputs/ProLiant/Gen11/DL380_Gen11', { deferRag: true });
  assert.equal(evalRes.evalSummary.pcie.activeSlotsAvailable, 3);
  assert.equal(evalRes.evalSummary.pcie.isExceedingActiveSlots, false);
  assert.equal(evalRes.evalSummary.pcie.needsPrimaryCableKit, false);
  assert.equal(evalRes.missingDependencies.some(d => d.sku === 'P54442-B21'), false);
  assert.equal(evalRes.errors.some(e => e.includes('81355854') || e.includes('81016755')), false);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mutex-81355854-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
  const deltaRule = [{
    deltaId: 'DELTA_CLIC_81355854_DL380_GEN11',
    chassis: 'DL380_Gen11',
    errorType: 'MUTUAL_EXCLUSION',
    ruleType: 'MUTUAL_EXCLUSION',
    affectedSku: 'P51911-B21',
    requiredDependencySku: null,
    mutuallyExclusiveWithSku: 'P48830-B21',
    ruleUpdate: 'P51911-B21 and P48830-B21 are mutually exclusive.',
    status: 'APPLIED_TO_PRECHECKS_AND_RAG'
  }];
  fs.mkdirSync(path.join(tmpDir, 'history'), { recursive: true });
  fs.writeFileSync(path.join(tmpDir, 'history', 'catalog_deltas.json'), JSON.stringify(deltaRule));

  const chassisInfo = { id: 'P52534-B21', chassis: 'DL380 Gen11', model: 'DL380 Gen11 8SFF', gen: 'Gen11', chassisDir: tmpDir };
  const singleKitGraph = validateConflictGraph(items, [], chassisInfo);
  assert.equal(singleKitGraph.conflicts.some(c => c.type === 'MUTUAL_EXCLUSION'), false);

  const bothKits = [...items, { sku: 'P48830-B21', description: 'HPE DL3XX Gen11 CPU2 to OCP2 Enablement Kit', quantity: 1 }];
  const dualKitGraph = validateConflictGraph(bothKits, [], chassisInfo);
  assert.equal(dualKitGraph.conflicts.some(c => c.type === 'MUTUAL_EXCLUSION'), true);
});

test('3. Contrastive conditional guard blocks spurious heatsink dependency while allowing direct rules', () => {
  const contrastiveRag = '* While processors >150W typically require the standard high-performance heatsink (P48818-B21), configurations with an internal midplane drive cage strictly require the low-profile High-Performance Heatsink (P48905-B21) to clear the underside of the mid-tray.';
  const contrastiveDeltas = extractKnowledgeFromRagAnswer(contrastiveRag, 'outputs/ProLiant/Gen11/DL380_Gen11');
  assert.equal(contrastiveDeltas.some(d => d.affectedSku === 'P48818-B21' && d.requiredDependencySku === 'P48905-B21'), false);

  const directRag = '- Selecting Smart Storage Battery (P01366-B21) strictly requires P48918-B21 cable kit.';
  const directDeltas = extractKnowledgeFromRagAnswer(directRag, 'outputs/ProLiant/Gen11/DL380_Gen11');
  assert.equal(directDeltas.some(d => d.affectedSku === 'P01366-B21' && d.requiredDependencySku === 'P48918-B21'), true);
});

test('4. Multi-section Set/# parsing, nullable pricing integrity, and option-row refresh scoping', t => {
  const lines = [
    'List No.1',
    '#\tPart Number\tProduct Description\tQty\tSet',
    '1\tP52533-B21\tHPE ProLiant DL380 Gen11 12LFF NC Configure-to-order Server\t1\t6',
    '2\tP64707-F21\tHPE 64GB DDR5-5600 Smart FIO Kit\t4\t',
    '3\tP51911-B21\tHPE ProLiant DL360 Gen11 CPU1 to OCP2 x8 Enablement Kit\t1\t',
    'List No.2',
    '#\tPart Number\tProduct Description\tQty\tSet',
    '1\tP52534-B21\tHPE ProLiant DL380 Gen11 8SFF NC Configure-to-order Server\t1\t5',
    '2\tP64707-F21\tHPE 64GB DDR5-5600 Smart FIO Kit\t8\t'
  ];
  const parsed = parseSkuLines(lines);
  assert.equal(parsed.clusters.length, 2);
  assert.equal(parsed.clusters[0].multiplier, 6);
  assert.equal(parsed.clusters[1].multiplier, 5);

  const list1Server = parsed.items.find(i => i.configurationId === 'configuration-1' && i.sku === 'P52533-B21');
  const list2Dimms = parsed.items.find(i => i.configurationId === 'configuration-2' && i.sku === 'P64707-F21');
  assert.equal(list1Server.quantity, 6);
  assert.equal(list2Dimms.quantity, 40);
  for (const item of parsed.items) {
    assert.equal(item.unitPriceUsd, null, `Expected nullable unitPriceUsd for ${item.sku}, got ${item.unitPriceUsd}`);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'refresh-scope-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet([
    ['#', 'Part Number', 'Product Description', 'Qty', 'Set'],
    [1, 'P52533-B21', 'HPE ProLiant DL380 Gen11 12LFF NC Configure-to-order Server', 1, 6],
    [2, 'P51911-B21', 'HPE ProLiant DL360 Gen11 CPU1 to OCP2 x8 Enablement Kit', 1, '']
  ]), 'LOM');
  const wbPath = path.join(tmpDir, 'lom_scope.xlsx');
  xlsx.writeFile(wb, wbPath);

  const plan = buildRefreshPlan({
    filePath: wbPath,
    metadata: () => ({ exists: true, needsResync: false, notebook: { syncState: 'VERIFIED', catalogMatches: true } })
  });
  assert.deepEqual(plan.tasks.map(x => x.product), ['DL380_Gen11']);
  assert.equal(plan.unresolved.some(u => u.sku === 'P51911-B21'), false);
});

test('5. Exact-capacity 4P memory combinator saves CapEx while preserving buildable 2P configs', () => {
  const catalogData = _buildTestCatalogData();
  const base4P = [
    { sku: 'P55181-B21', description: 'HPE ProLiant DL560 Gen11 Configure-to-order Server', quantity: 1 },
    { sku: 'P54769-B21', description: 'Intel Xeon-Platinum 8468H 2.1GHz 48-core 330W Processor', quantity: 4 },
    { sku: 'P69974-F21', description: 'HPE 128GB 2Rx4 PC5-4800B-R Smart FIO Kit', quantity: 12 }
  ];
  const unbuildableMem = {
    cpuCount: 4,
    memoryCount: 12,
    totalMemoryGb: 1536,
    channelsPerCpu: 8,
    channelWidth: 8,
    isInvalidChannelConfiguration: true,
    memoryItems: [base4P[2]]
  };

  const combo = solveExactCapacityMemoryCombinator({
    items: base4P,
    memory: unbuildableMem,
    compute: { cpuCount: 4 },
    catalogData,
    chassisInfo: { model: 'DL560 Gen11' },
    serverCount: 1
  });
  assert.ok(combo && combo.exactCapacityCombo);
  assert.equal(combo.exactCapacityCombo.targetSku, 'P43331-F21');
  assert.equal(combo.exactCapacityCombo.perNodeQty, 24);
  assert.equal(combo.exactCapacityCombo.totalCapacityGbPerNode, 1536);
  assert.equal(combo.exactCapacityCombo.estimatedNodeSavingsUsd, 37512);
  assert.equal(combo.sameSkuStepUp.perNodeQty, 16);

  const trouble = identifyTroublesomeSkus(base4P, { aspects: { memory: unbuildableMem, compute: { cpuCount: 4 } } }, catalogData, { model: 'DL560 Gen11' });
  const candidate = buildLeastDeltaCandidate(base4P, [], trouble, {}, catalogData, { model: 'DL560 Gen11' }, sku => (sku === 'P43331-F21' ? 2874 : 8874));
  const memPart = candidate.parts.find(p => p.sku === 'P43331-F21');
  assert.equal(memPart.quantity, 24);
  assert.equal(candidate.strategyName, 'LEAST_DELTA_EXACT_CAPACITY_COMBINATOR');

  const valid2P = solveExactCapacityMemoryCombinator({
    items: base4P,
    memory: { ...unbuildableMem, cpuCount: 2, memoryCount: 4, isInvalidChannelConfiguration: false },
    compute: { cpuCount: 2 },
    catalogData,
    serverCount: 1
  });
  assert.equal(valid2P, null);
});
