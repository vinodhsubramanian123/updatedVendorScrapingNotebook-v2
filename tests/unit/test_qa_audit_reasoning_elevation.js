'use strict';
/**
 * tests/unit/test_qa_audit_reasoning_elevation.js
 *
 * Adversarial QA & Reasoning Intelligence regression suite covering P0/P1 findings
 * remediated across Waves 1–4:
 * - Epistemic calibration & negation/evidence adjudication
 * - Catalog rule IR & repair transactions
 * - Physical aspect accuracy, dual-fabric optical partitioning, & Pareto nullability
 * - Router negation guards, inline BOQ execution, N+2 scaling, GPU VRAM exclusion
 * - Requirement conjunct preservation, split-SLA rejection, & multi-role bucketing
 * - Cross-vendor safety, local RAG query precision, learning governance, copilot & adversarial scrutiny
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { computeCalibratedProbability } = require('../../scripts/lib/system/confidence_calibrator.js');
const { extractRagClaimsWithNegationGuard } = require('../../scripts/lib/boq/pipeline/eval_boq_rag_stage.js');
const { computeGroundedAgreementScore } = require('../../scripts/lib/notebook/agreement_scorer.js');
const { adjudicateSolutionClaims } = require('../../scripts/lib/boq/evidence/source_adjudicator.js');
const { evaluateAllCatalogRules } = require('../../scripts/lib/conflict/catalog_rule_evaluator.js');
const { generateCounterfactualRepairProofs } = require('../../scripts/lib/system/counterfactual_repair.js');
const { evalMemoryChannel } = require('../../scripts/lib/aspects/memory_channel.js');
const { evalPowerEnvironment } = require('../../scripts/lib/aspects/power_environment.js');
const { validateCompositeSolutionContainment } = require('../../scripts/lib/boq/composite_solution_validator.js');
const { computeParetoFrontier } = require('../../scripts/lib/conflict/sizing/pareto_ranker.js');
const { projectCustomerDecision } = require('../../scripts/lib/boq/decision_projection.js');
const { classifyQueryIntent } = require('../../scripts/lib/router/intent_classifier.js');
const { extractWorkloadDemand, evaluateWorkloadSizingPilot, evaluateWorkloadSizingWithProfiles } = require('../../scripts/lib/conflict/sizing/workload_demand.js');
const { extractWorkloadDna, validateNumaMemoryTopology } = require('../../scripts/lib/conflict/workload_dna.js');
const { parseTypedClauseValue } = require('../../scripts/lib/boq/requirements/typed_values.js');
const { extractRequirementRecords } = require('../../scripts/lib/boq/requirements/requirement_records.js');
const { evaluateCandidateRequirementCoverage } = require('../../scripts/lib/boq/requirements/coverage.js');
const { mapSourceBomToTargetCatalog } = require('../../scripts/lib/boq/attribute_equivalence_mapper.js');
const { queryLocalKnowledgeBase } = require('../../scripts/lib/rag/local_rag_search.js');
const { promoteLearnedInstructions } = require('../../scripts/lib/feedback/instruction_promoter.js');
const { loadActiveKnowledgeRules } = require('../../scripts/lib/catalog/active_knowledge_router.js');
const { evaluateCopilotEscalation } = require('../../scripts/lib/rag/presales_copilot_agent.js');
const { scrutinizeCandidateBOM } = require('../../scripts/evaluators/adversarial_agent.js');

describe('QA Audit & Reasoning Elevation Regressions (Waves 1–4)', () => {
  it('Wave 1: sparse bin calibration does not inflate 0.10 to 1.00; negation guard avoids false positives', () => {
    const history = [
      { predictedScore: 0.92, observedVendorAccepted: true },
      { predictedScore: 0.94, observedVendorAccepted: true },
      { predictedScore: 0.91, observedVendorAccepted: true },
      { predictedScore: 0.96, observedVendorAccepted: true }
    ];
    const cal = computeCalibratedProbability(0.10, history, { minSamples: 4 });
    assert.equal(cal.binSparse, true);
    assert.ok(cal.calibratedProbability <= 0.25, `Expected uninflated low probability for empty bin, got ${cal.calibratedProbability}`);

    const claims = extractRagClaimsWithNegationGuard('No doubt this configuration is fully supported on DL380 Gen12 with 2x PSUs.');
    assert.equal(claims.flagsViolation, false);
    const agScore = computeGroundedAgreementScore({
      ragAnswer: 'No doubt this configuration is fully supported.',
      citations: [{ sourceId: 'QS-DL380-G12', title: 'QuickSpecs', passageText: 'Supports dual PSUs.' }],
      localErrors: [],
      isCloudGrounded: true
    });
    assert.ok(agScore !== null && agScore >= 0.8);

    const adj = adjudicateSolutionClaims(
      [{ claimId: 'C1', materiality: 'CRITICAL', assertion: 'Supports 4x H100 GPUs' }],
      [{ evidenceId: 'E1', claimId: 'C2', polarity: 'NEUTRAL', sourceType: 'QUICKSPECS', product: 'DL380_Gen12', generation: 'Gen12', passageText: 'Neutral note.' }],
      { product: 'DL380_Gen12', generation: 'Gen12' }
    );
    assert.notEqual(adj.overallStatus, 'SUPPORTED');
  });

  it('Wave 2: AMBIENT_GATE eq conditional rule emits portal conditional gate; memoryRepair stays even & powerRepair sets fromSku', () => {
    const evalOut = evaluateAllCatalogRules(
      [{ sku: 'S3U30C', description: 'Test GPU', quantity: 1 }],
      { parsedRules: [{ level: 'CHASSIS', ruleType: 'CONDITIONAL_VISIBILITY', conditionType: 'AMBIENT_GATE', conditionOperator: 'eq', thresholdValue: 20, affectedSkus: ['S3U30C'], rule: 'Visible at 20C ambient' }] },
      { chassis: 'DL380_Gen12' },
      { ambientTempC: 25 }
    );
    assert.equal(evalOut.violations.length, 0);
    assert.equal(evalOut.conditionalGates.length, 1);

    const proofs = generateCounterfactualRepairProofs({
      chassis: 'DL380_Gen12',
      evalSummary: {
        memory: { cpuCount: 2, channelWidth: 8, memoryCount: 9, isInvalidChannelConfiguration: true, isBalancedChannel: false, memoryItems: [{ sku: 'P64707-B21' }] },
        power: { hasZeroPsus: false, psuCount: 1, hasPsuWattageDeficit: true, estimatedNodeWattage: 900, requiredWattageWithHeadroom: 1100, existingPsuSku: 'P38995-B21' }
      }
    }, {
      catalogData: {
        metadata: { model: 'DL380_Gen12', chassis: 'DL380_Gen12' },
        entries: [
          { parentCategory: 'Memory', skus: [{ sku: 'P64707-B21', description: 'HPE 64GB 2Rx4 DDR5-5600 Smart Memory' }] },
          { parentCategory: 'Power Supplies', skus: [{ sku: 'P38997-B21', description: 'HPE 1600W Flex Slot Platinum Hot Plug Power Supply', wattage: 1600 }] }
        ]
      }
    });
    const memProof = proofs.find(p => p.issueType === 'MEMORY_UNBALANCED_CHANNELS');
    const pwrProof = proofs.find(p => p.issueType === 'POWER_WATTAGE_DEFICIT');
    assert.ok(memProof && memProof.requiredHardwareDeltas?.[0]?.quantity >= 3);
    assert.equal((9 + memProof.requiredHardwareDeltas[0].quantity) % 2, 0);
    assert.equal(pwrProof.fromSku, 'P38995-B21');
    assert.equal(pwrProof.requiredHardwareDeltas?.[0]?.quantity, 2);
  });

  it('Wave 3: memory detects mixed DIMM capacities; composite partitions ETH vs FC; Pareto & projection never promote disqualified options', () => {
    const mem = evalMemoryChannel([
      { sku: 'P49610-B21', description: 'Intel Xeon-Gold 6430 32-core 270W Processor', quantity: 2 },
      { sku: 'P43328-B21', description: 'HPE 32GB 2Rx8 DDR5-5600 Smart Memory Kit', quantity: 8 },
      { sku: 'P64707-B21', description: 'HPE 64GB 2Rx4 DDR5-5600 Smart Memory Kit', quantity: 8 }
    ]);
    assert.equal(mem.hasMixedDimmCapacities, true);

    const pwr = evalPowerEnvironment([
      { sku: 'P00001-B21', description: 'HPE Power Supply Blank Kit', quantity: 1 },
      { sku: 'P00002-B21', description: 'HPE 800W Flex Slot Platinum Hot Plug Power Supply', quantity: 2 }
    ]);
    assert.equal(pwr.psuCount, 2);

    const comp = validateCompositeSolutionContainment([
      { sku: 'NIC-1', description: 'HPE 25Gb 2-port SFP28 Ethernet Adapter', quantity: 1 },
      { sku: 'TRN-1', description: 'HPE 32Gb SFP28 Short Wave Fibre Channel Transceiver', quantity: 2 }
    ]);
    assert.equal(comp.status, 'FAIL');

    const frontier = computeParetoFrontier([
      { name: 'IncompleteCost', qualifiedForRecommendation: true, physicalMathClean: true, costUsd: null, pricingComplete: false, leadTimeDays: 5 },
      { name: 'DisqualifiedCheap', qualifiedForRecommendation: false, physicalMathClean: false, costUsd: 100, pricingComplete: true, leadTimeDays: 1 }
    ]);
    assert.equal(frontier.evaluatedCandidateSet.eligibleCandidateCount, 1);

    const proj = projectCustomerDecision({
      chassis: 'DL380_Gen12',
      conflictGraph: {
        rankedSolutions: [{ rank: 1, name: 'Disqualified', qualifiedForRecommendation: false, physicalMathClean: false, skuPartsList: [{ sku: 'P73282-B21', qty: 1 }] }]
      }
    });
    assert.equal(proj.outcome.selectedRank, null);
    assert.equal(proj.outcome.isBuildable, false);
  });

  it('Wave 4.1 & 4.2: router negation guard, N+2 scaling, GPU VRAM exclusion, split-SLA rejection & role-scoped RAM', () => {
    const cls = classifyQueryIntent('Evaluate HPE BOQ P73282-B21 and P64707-B21 lead time; do not convert from Dell');
    assert.equal(cls.intent, 'BOQ_EVALUATION');

    const demand = extractWorkloadDemand('VMware VCF 4 nodes with 256 GB RAM per node, 32 cores per node, N+2');
    assert.equal(demand.resilienceMode, 'N+2');
    assert.equal(demand.workingSetGb, 1024);
    assert.equal(demand.requiredCores, 128);
    const n2Eval = evaluateWorkloadSizingPilot(demand, { totalNodes: 5, perNodeMemoryGb: 512, perNodeCores: 64 });
    assert.equal(n2Eval.checks.resilience.survivingNodes, 3);
    assert.equal(n2Eval.isQualified, true);

    const profiled = evaluateWorkloadSizingWithProfiles({ workloadFamily: 'VMWARE_VCF', workingSetGb: 512, requiredCores: 64 }, { totalNodes: 4, perNodeMemoryGb: 256, perNodeCores: 32 });
    assert.equal(profiled.demandRecord.provenance.authoritativeSizingBasis, 'ESTIMATE');

    const dna = extractWorkloadDna([
      { sku: 'GPU-1', description: 'NVIDIA H100 NVL 94GB HBM3 GPU Memory Accelerator', quantity: 2 },
      { sku: 'MEM-1', description: 'HPE 64GB DDR5-5600 Smart Memory Kit', quantity: 8 }
    ]);
    assert.equal(dna.totalMemoryGb, 512);
    const topo12 = validateNumaMemoryTopology([], { cpuSockets: 2, dimmCount: 16, channelWidth: 12, totalMemoryGb: 1024 });
    assert.equal(topo12.isValid, true);

    const partialComma = parseTypedClauseValue('64GB RAM, must fit inside existing proprietary rack chassis');
    assert.equal(partialComma.interpreted, false);

    const reqSplitSla = extractRequirementRecords('5-year Tech Care Critical; >= 2 nodes cluster HA; Web tier 128GB RAM; DB tier 512GB RAM');
    assert.equal(reqSplitSla.ambiguities.length, 0, 'Separate Web and DB RAM tiers must not collide');
    const badCandCov = evaluateCandidateRequirementCoverage({
      rank: 1,
      nodeCount: 1,
      items: [
        { sku: 'P73282-B21', description: 'HPE DL380 Gen12 CTO Server', qty: 1 },
        { sku: 'P38995-B21', description: 'HPE 800W PSU', qty: 2 },
        { sku: 'H-BASIC-5Y', description: 'HPE 5Y Tech Care Basic Service', qty: 1 },
        { sku: 'H-CRIT-3Y', description: 'HPE 3Y Tech Care Critical Service', qty: 1 }
      ]
    }, reqSplitSla);
    assert.equal(badCandCov.summary.blocksPositiveRecommendation, true);
  });

  it('Wave 4.3: cross-vendor WI->RI rejection, local RAG bay guard, promoter gating & copilot tool failure honesty', async () => {
    const xMap = mapSourceBomToTargetCatalog([
      { sku: 'DELL-UNK-999', description: 'Mystery Proprietary Dell Widget', quantity: 1 },
      { sku: 'DELL-WI-800', description: 'Dell 800GB NVMe Write Intensive WI SFF SSD', quantity: 2 }
    ], {
      entries: [
        { parentCategory: 'Accessories', skus: [{ sku: 'BZ-1', Description: 'HPE 2U Bezel Kit' }] },
        { parentCategory: 'Drives', skus: [{ sku: 'SSD-RI', Description: 'HPE 800GB NVMe Read Intensive RI SFF SSD' }] }
      ]
    }, { sourceVendor: 'DELL', runBuildabilityClosure: false });
    assert.equal(xMap.mappings[0].matchStatus, 'UNRESOLVED');
    assert.equal(xMap.mappings[1].matchStatus, 'UNRESOLVED');
    assert.equal(xMap.recommendedBom.length, 0);

    const bayRag = queryLocalKnowledgeBase('Configure chassis with at least 8 bays', 'DL380_Gen12', { outputsDir: path.join(__dirname, '..', '..', 'outputs') });
    assert.ok(!/Processors with 8\+ Cores/i.test(bayRag.answer), 'Must not mistake 8 bays for 8 CPU cores');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-promo-'));
    try {
      const queuePath = path.join(tmpDir, 'queue.json');
      const regPath = path.join(tmpDir, 'registry.json');
      const digestPath = path.join(tmpDir, 'digest.md');
      const rulesPath = path.join(tmpDir, 'DL380_Gen12_Catalog_Rules.json');
      fs.writeFileSync(rulesPath, JSON.stringify([]));
      fs.writeFileSync(queuePath, JSON.stringify({
        entries: [
          { proposalId: 'OBS-1', status: 'PENDING', category: 'OBSERVABILITY_GAP', chassis: 'DL380_Gen12', authoritativeObservationCount: 5, ruleUpdate: 'Log latency' },
          { proposalId: 'DEP-1', status: 'PENDING', category: 'MANDATORY_DEPENDENCY', chassis: 'DL380_Gen12', affectedSku: 'P73282-B21', targetSku: 'P48820-B21', authoritativeObservationCount: 4, ruleUpdate: 'Require high perf fans' }
        ]
      }));
      await promoteLearnedInstructions({ apply: true, queuePath, masterRegistryPath: regPath, digestPath, catalogRulesMap: { DL380_Gen12: rulesPath } });
      const rulesAfter = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
      assert.equal(rulesAfter.some(r => r.ruleId === 'DEP-1'), true);
      assert.equal(rulesAfter.some(r => r.ruleId === 'OBS-1'), false);

      const reg = JSON.parse(fs.readFileSync(regPath, 'utf8'));
      assert.equal(reg.chassisSpecificRules.some(r => r.ruleId === 'OBS-1'), false);
      assert.equal(reg.totalLearnedRules, reg.deltas.length);

      const loaded = loadActiveKnowledgeRules('DL380_Gen12', path.join(__dirname, '..', '..', 'outputs', 'ProLiant', 'Gen12', 'DL380_Gen12'), { rawDeltas: reg.deltas });
      assert.ok(loaded.mandatoryDependencies.some(r => r.ruleId === 'DEP-1'));
      assert.equal(loaded.physicalRules.some(r => r.ruleId === 'OBS-1'), false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    const failCopilot = evaluateCopilotEscalation({
      deterministicResult: { classification: { confidence: 0.9 }, result: { status: 'SUCCESS' } },
      answer: 'Tool invocation failed to retrieve specs; manual verification required on chassis limits.',
      toolCallsUsed: [{ name: 'query_hardware_envelope', ok: false, error: 'Catalog missing' }]
    });
    assert.equal(failCopilot.needsDeepEscalation, true);

    const scrutiny = scrutinizeCandidateBOM([
      { sku: 'FAKE-UNCAT-1', description: 'Uncataloged Phantom Kit', qty: 1 }
    ], { chassis: 'DL380_Gen12' });
    assert.ok(Array.isArray(scrutiny.failureModesAudited));
    assert.equal(scrutiny.failureModesAudited.length, 11);
  });
});
