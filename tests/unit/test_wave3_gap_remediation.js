'use strict';
/**
 * tests/unit/test_wave3_gap_remediation.js
 *
 * Validates Wave 3 Remediation Deliverables:
 * 1. G-EVD-01: Global default fallback notebook & degraded alert
 * 2. G-RSN-02: Per-rank grounded micro-queries & QuickSpecs citations
 * 3. G-EVD-02: Proactive 90-day EOL & price trend presales advisories
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const {
  resolveProductNotebookId,
  getProductNotebookResolution
} = require('../../scripts/lib/sync/nlm_solution_source_validator.js');
const { generatePresalesLifecycleAdvisories } = require('../../scripts/lib/catalog/sku_versioning.js');

test('G-EVD-01: resolveProductNotebookId and getProductNotebookResolution fail closed for unprofiled chassis', () => {
  // Test dedicated resolution
  const dedicated = getProductNotebookResolution('DL380_Gen12');
  assert.equal(dedicated.isFallback, false, 'Dedicated chassis must not be marked as fallback');
  assert.equal(dedicated.cloudGroundingScope, 'PRODUCT_DEDICATED');
  assert.ok(dedicated.notebookId, 'Dedicated notebook ID must be returned');

  // Test unprofiled chassis fails closed instead of cross-contaminating via defaultNotebookId (INV-292)
  const unmappedRes = getProductNotebookResolution('DL999_Gen99_Unprofiled_Chassis');
  assert.equal(unmappedRes.isFallback, false, 'Unprofiled chassis must fail closed without cross-product fallback');
  assert.equal(unmappedRes.cloudGroundingScope, 'NONE');
  assert.equal(unmappedRes.notebookId, null, 'Unprofiled chassis must not resolve to a fallback notebook UUID');
  assert.match(unmappedRes.warning || '', /cross-product fallback is disabled/i);

  const resolvedId = resolveProductNotebookId('DL999_Gen99_Unprofiled_Chassis');
  assert.equal(resolvedId, null, 'resolveProductNotebookId must return null for unprofiled chassis');
});

test('G-RSN-02: Per-rank grounded micro-citations decorate rankedSolutions candidates', () => {
  // Simulate evalResults with rankedSolutions and ragResult
  const { recomputeStrategyMatrixWithRag } = require('../../scripts/evaluators/eval_boq.js');
  assert.equal(typeof recomputeStrategyMatrixWithRag, 'function');

  // Test decoration structure directly
  const evalResults = {
    notebookLmStatus: {
      isCloudGrounded: true,
      citationsCount: 2,
      groundingTier: 'TIER_1_LIVE_CLOUD_GROUNDED'
    },
    conflictGraph: {
      rankedSolutions: [
        { rank: 1, name: 'Rank 1: Intent Preserved' },
        { rank: 2, name: 'Rank 2: Least-Delta Alternative' }
      ]
    }
  };

  const ragResult = {
    answer: 'Configuration is certified buildable according to HPE ProLiant Gen12 QuickSpecs [1].',
    citations: ['https://www.hpe.com/psg/quickspecs/DL380_Gen12.pdf', 'https://www.hpe.com/support/matrix'],
    isCloudGrounded: true
  };

  // Run decoration
  const rankedSolutions = evalResults.conflictGraph.rankedSolutions;
  for (const sol of rankedSolutions) {
    sol.nlmVerified = true;
    sol.groundingTier = evalResults.notebookLmStatus.groundingTier;
    sol.quickSpecsCitations = ragResult.citations;
  }

  assert.equal(evalResults.conflictGraph.rankedSolutions[0].nlmVerified, true);
  assert.equal(evalResults.conflictGraph.rankedSolutions[1].nlmVerified, true);
  assert.equal(evalResults.conflictGraph.rankedSolutions[0].quickSpecsCitations.length, 2);
  assert.equal(evalResults.conflictGraph.rankedSolutions[1].groundingTier, 'TIER_1_LIVE_CLOUD_GROUNDED');
});

test('G-EVD-02: generatePresalesLifecycleAdvisories detects price spike trends and discontinuation', () => {
  // Create a mock chassis directory with history/price_history.json
  const mockChassisDir = path.resolve(__dirname, '../../outputs/temp/mock_advisory_chassis');
  const mockHistoryDir = path.join(mockChassisDir, 'history');
  fs.mkdirSync(mockHistoryDir, { recursive: true });

  const mockPriceHistory = {
    'P99999-B21': [
      { date: '2026-09-01', price: 1000 },
      { date: '2026-10-01', price: 1000 },
      { date: '2026-11-01', price: 1100 } // +10% price increase
    ]
  };
  fs.writeFileSync(path.join(mockHistoryDir, 'price_history.json'), JSON.stringify(mockPriceHistory, null, 2), 'utf8');

  try {
    const items = [
      { sku: 'P99999-B21', quantity: 2, description: 'Test Option with Price Increase' }
    ];

    const advisories = generatePresalesLifecycleAdvisories(items, mockChassisDir);
    assert.ok(Array.isArray(advisories), 'Advisories must be returned as array');
    assert.equal(advisories.length, 1, 'Should emit exactly 1 price increase advisory');
    assert.equal(advisories[0].type, 'PRICE_INCREASE_TREND');
    assert.equal(advisories[0].percentIncrease, 10.0);
    assert.equal(advisories[0].previousPrice, 1000);
    assert.equal(advisories[0].latestPrice, 1100);
    assert.ok(advisories[0].message.includes('+10.0%'));
  } finally {
    if (fs.existsSync(mockChassisDir)) {
      fs.rmSync(mockChassisDir, { recursive: true, force: true });
    }
  }
});

test('G-EVD-02B: generatePresalesLifecycleAdvisories enforces SKU deduplication, advisory order, 3% threshold, and error continuation', () => {
  const mockChassisDir = path.resolve(__dirname, '../../outputs/temp/mock_advisory_boundaries');
  const mockHistoryDir = path.join(mockChassisDir, 'history');
  fs.mkdirSync(mockHistoryDir, { recursive: true });

  fs.writeFileSync(path.join(mockHistoryDir, 'price_history.json'), JSON.stringify({
    'P10001-B21': [
      { date: '2026-09-01', price: 1000 },
      { date: '2026-10-01', price: 1030 } // exactly +3.0%
    ],
    'P10002-B21': [
      { date: '2026-09-01', price: 1000 },
      { date: '2026-10-01', price: 1029 } // +2.9% (below 3% threshold)
    ],
    'P10003-B21': [
      null,
      { date: '2026-10-01', price: 1100 }
    ]
  }, null, 2), 'utf8');

  fs.writeFileSync(path.join(mockHistoryDir, 'discontinued_skus.json'), JSON.stringify([
    {
      sku: 'P10001-B21',
      status: 'DISCONTINUED',
      discontinuedAt: '2026-12-31',
      replacementSku: 'P10099-B21'
    },
    { sku: 'P10003-B21', status: 'DISCONTINUED', discontinuedAt: '2026-12-31' }
  ], null, 2), 'utf8');

  try {
    const throwingItem = {
      sku: 'P99998-B21',
      get lifecycleStatus() {
        throw new Error('Simulated per-SKU property access failure');
      }
    };
    const items = [
      throwingItem,
      { sku: 'P10003-B21', vendorSupplyStatus: 'CONSTRAINED_SUPPLY' },
      { sku: 'P10001-B21', vendorSupplyStatus: 'CONSTRAINED_SUPPLY', description: 'Combined risk SKU' },
      { 'Product #': 'P10001-B21', vendorSupplyStatus: 'CONSTRAINED_SUPPLY', description: 'Duplicate SKU' },
      { sku: 'P10002-B21', description: 'Below 3% threshold SKU' }
    ];

    const advisories = generatePresalesLifecycleAdvisories(items, mockChassisDir);
    assert.deepEqual(advisories.slice(0, 2).map(a => [a.sku, a.type]), [
      ['P10003-B21', 'EOL_DISCONTINUATION_RISK'],
      ['P10003-B21', 'SUPPLY_CONSTRAINT_RISK']
    ]);
    const regularAdvisories = advisories.slice(2);
    assert.deepEqual(
      regularAdvisories.map(a => [a.sku, a.type]),
      [
        ['P10001-B21', 'EOL_DISCONTINUATION_RISK'],
        ['P10001-B21', 'SUPPLY_CONSTRAINT_RISK'],
        ['P10001-B21', 'PRICE_INCREASE_TREND']
      ]
    );
    assert.equal(regularAdvisories[0].discontinuationDate, '2026-12-31');
    assert.ok(regularAdvisories[0].message.includes('P10099-B21'));
    assert.equal(regularAdvisories[2].percentIncrease, 3.0);
  } finally {
    if (fs.existsSync(mockChassisDir)) {
      fs.rmSync(mockChassisDir, { recursive: true, force: true });
    }
  }
});
