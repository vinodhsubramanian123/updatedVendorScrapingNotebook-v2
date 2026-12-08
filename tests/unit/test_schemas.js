'use strict';
/**
 * tests/test_schemas.js — Verification test suite for Zod runtime data contracts
 */

const assert = require('assert');
const path = require('path');
const fs = require('fs');
const {
  safeParseCatalog,
  safeParseBOQ,
  safeParseEvalResult,
  safeParseKnowledgeDelta,
  BOQItemSchema,
  RankedSolutionSchema: _RankedSolutionSchema
} = require('../../scripts/lib/system/schemas.js');

console.log('🧪 Starting Zod Runtime Schema Validation Tests...\n');

// Test 1: Real Catalog Schema Validation
const catalogPath = path.join(__dirname, '../../outputs/ProLiant/Gen12/DL380_Gen12/DL380_Gen12_Catalog.json');
if (fs.existsSync(catalogPath)) {
  const rawCatalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const parsed = safeParseCatalog(rawCatalog);
  assert.strictEqual(parsed.success, true, `Catalog validation failed: ${JSON.stringify(parsed.errors)}`);
  console.log(`✅ [1/5] DL380 Gen12 Catalog matches CatalogMasterSchema (${parsed.data.entries.length} sections validated).`);
} else {
  console.log('⚠️ [1/5] DL380 Gen12 Catalog not found on disk, skipping live file check.');
}

// Test 2: BOQ Item Coercion & Validation
const sampleBOQ = {
  fileName: 'test_quote.xlsx',
  items: [
    { sku: 'P74573-B21', quantity: '2', unitPriceUsd: '$2,700.00', category: 'Compute Processors' },
    { sku: 'P48820-B21', quantity: 1, unitPriceUsd: 350, isFixInjected: true }
  ]
};
const parsedBoq = safeParseBOQ(sampleBOQ);
assert.strictEqual(parsedBoq.success, true, 'BOQ validation failed');
assert.strictEqual(parsedBoq.data.items[0].quantity, 2, 'Quantity was not coerced to number');
for (const quantity of [0, -1, 1.5, '2.5', '3 units', '', ' ', Infinity, Number.MAX_SAFE_INTEGER + 1, true, []]) {
  assert.strictEqual(BOQItemSchema.safeParse({ sku: 'P64706-B21', quantity }).success, false,
    `Invalid hardware quantity must be rejected: ${String(quantity)}`);
}
assert.strictEqual(parsedBoq.data.items[0].unitPriceUsd, 2700, 'Unit price currency string was not coerced');

// Test honest nullable pricing contracts in BOQItemSchema (INV-158)
const nullItem = BOQItemSchema.parse({ sku: 'P64706-B21', unitPriceUsd: null });
assert.strictEqual(nullItem.unitPriceUsd, null, 'Explicit null price must be preserved as null');

const omittedItem = BOQItemSchema.parse({ sku: 'P64706-B21' });
assert.strictEqual(omittedItem.unitPriceUsd, null, 'Omitted price must default to null');

const naItem = BOQItemSchema.parse({ sku: 'P64706-B21', unitPriceUsd: 'N/A' });
assert.strictEqual(naItem.unitPriceUsd, null, 'N/A price must be parsed as null');

const zeroItem = BOQItemSchema.parse({ sku: 'P64706-B21', unitPriceUsd: 0, isConfirmedZeroPrice: true });
assert.strictEqual(zeroItem.unitPriceUsd, 0, 'Confirmed zero price must be preserved as 0');

const negativeItem = BOQItemSchema.parse({ sku: 'P64706-B21', unitPriceUsd: -50 });
assert.strictEqual(negativeItem.unitPriceUsd, null, 'Negative price must evaluate to null');
for (const unitPriceUsd of ['0x10', '1,2', '1 2']) {
  assert.strictEqual(BOQItemSchema.parse({ sku: 'P64706-B21', unitPriceUsd }).unitPriceUsd, null,
    'Schema and canonical observed-price parser must reject the same malformed currency');
}

console.log('✅ [2/5] BOQItemSchema properly coerces quantity, currency strings, and preserves honest nullable pricing.');

// Test 3: Evaluation Result & 5-Tier Strategy Validation
const sampleEval = {
  status: 'PASS',
  confidenceScore: 0.98,
  chassisInfo: {
    family: 'ProLiant',
    gen: 'Gen12',
    model: 'DL380 Gen12 8SFF'
  },
  conflictGraph: {
    rankedSolutions: [
      {
        rank: 1,
        name: 'Rank 1: Intent Preserved',
        score: 0.98,
        estimatedCostUsd: 24500,
        skuPartsList: [
          { sku: 'P73282-B21', quantity: 1, unitPriceUsd: 5584 }
        ]
      }
    ]
  }
};
const parsedEval = safeParseEvalResult(sampleEval);
assert.strictEqual(parsedEval.success, true, `Evaluation result validation failed: ${JSON.stringify(parsedEval.errors)}`);
assert.strictEqual(parsedEval.data.aspectMath, undefined, 'Omitted aspectMath must NOT be fabricated as default PASS');
const modernEval = safeParseEvalResult({ status: 'ACTION_REQUIRED', aspectChecks: [{ id: 1, status: 'FAIL' }] });
assert.strictEqual(modernEval.success, true);
assert.strictEqual(modernEval.data.aspectMath, undefined);
assert.strictEqual(modernEval.data.confidenceScore, undefined);
const nullableRankedEval = safeParseEvalResult({
  status: 'ACTION_REQUIRED',
  conflictGraph: {
    rankedSolutions: [{
      rank: 1,
      name: 'Rank 1: Unpriced Complete BOM',
      score: null,
      estimatedCostUsd: null,
      budgetBreakdown: { baseBomCost: null, fixCost: null, strategyAddonCost: null, totalBudgetUsd: null }
    }]
  }
});
assert.strictEqual(nullableRankedEval.success, true, `Nullable rankedSolutions must validate: ${JSON.stringify(nullableRankedEval.errors)}`);
assert.strictEqual(nullableRankedEval.data.conflictGraph.rankedSolutions[0].estimatedCostUsd, null);
assert.strictEqual(nullableRankedEval.data.conflictGraph.rankedSolutions[0].budgetBreakdown.totalBudgetUsd, null);
console.log('✅ [3/5] BOQEvaluationResultSchema validates multi-tier matrix without fabricating PASS defaults.');

// Test 4: Knowledge Delta Validation
const sampleDelta = {
  chassis: 'DL380_Gen12_SFF',
  affectedSku: 'P55415-B21',
  requiredDependencySku: 'P01366-B21',
  scope: 'UNIVERSAL_VENDOR',
  scopeTaxonomy: 'UNIVERSAL_VENDOR',
  ruleUpdate: 'MR416i-o Tri-Mode controller requires P01366-B21 battery kit.'
};
const parsedDelta = safeParseKnowledgeDelta(sampleDelta);
assert.strictEqual(parsedDelta.success, true, `Knowledge delta validation failed: ${JSON.stringify(parsedDelta.errors)}`);
assert.strictEqual(parsedDelta.data.scope, 'UNIVERSAL_VENDOR', 'Explicit scope should be preserved');
assert.strictEqual(parsedDelta.data.scopeTaxonomy, 'UNIVERSAL_VENDOR', 'Explicit scopeTaxonomy should be preserved');
const invalidSharedAccessory = safeParseKnowledgeDelta({
  ...sampleDelta,
  scope: 'CHASSIS_SPECIFIC',
  scopeTaxonomy: 'CHASSIS_SPECIFIC',
  sharedAccessoryVerified: true,
  accessoryClass: 'RAIL',
  compatibleProductIds: ['DL380a_Gen12'],
  compatibilityEvidenceType: 'CERTIFIED_OCA_CATALOG',
  verificationStatus: 'VERIFIED',
  verificationSourceIds: []
});
assert.strictEqual(invalidSharedAccessory.success, false, 'Shared accessory claims without evidence IDs must fail schema validation');
console.log('✅ [4/5] KnowledgeDeltaSchema validates learning records with canonical taxonomy enums.');

// Test 5: Rejection of Malformed Inputs
const malformedBoq = {
  items: [
    { sku: '', quantity: -5 } // Empty SKU should fail
  ]
};
const badBoqRes = safeParseBOQ(malformedBoq);
assert.strictEqual(badBoqRes.success, false, 'Malformed BOQ should have failed');
console.log('✅ [5/6] Safe parsers properly reject malformed inputs without throwing uncaught exceptions.');

// Test 6: 7-Aspect Math Schema Validation
const sampleAspectEval = safeParseEvalResult({
  status: 'PASS',
  confidenceScore: 1.0,
  aspectMath: {
    thermal: { status: 'PASS' },
    power: { status: 'PASS' },
    memory: { status: 'PASS' },
    pcie: { status: 'PASS' },
    storage: { status: 'PASS' },
    network: { status: 'PASS' },
    support: { hasSupportService: true, status: 'PASS' }
  }
});
assert.strictEqual(sampleAspectEval.success, true, '7-Aspect Math validation failed');
assert.strictEqual(sampleAspectEval.data.aspectMath.support.hasSupportService, true, 'Support aspect parsed correctly');
console.log('✅ [6/6] AspectMathSchema validates all 7 canonical physical & service aspect contracts.\n');

console.log('🎉 ALL 6 ZOD SCHEMA VALIDATION TESTS PASSED PERFECTLY!\n');
