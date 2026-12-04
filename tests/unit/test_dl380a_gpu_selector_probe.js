'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { probeDl380aGpuSkus } = require('../../scripts/lib/scraper/gpu_selector_probe.js');

function harness({ rejectCapture = false, rejectRestore = false } = {}) {
  const mutations = [];
  const readQty = async () => ({ present: true, qtyText: '0' });
  const setQty = async (_ws, _send, row, quantity) => {
    mutations.push([row.split('_')[2], quantity]);
    if (rejectRestore && quantity === 0) throw new Error('Restore rejected');
    return { present: true, qtyText: String(quantity) };
  };
  const send = async () => {
    if (rejectCapture) throw new Error('No portal response');
    return { result: { value: [
      ['S3U30C', 'NVIDIA H200 NVL Accelerator', '0', '44,000.00'],
      ['OB S2D86C', 'Obsolete accelerator', '0', '50.00']
    ] } };
  };
  return { mutations, run: () => probeDl380aGpuSkus({}, send, { readQty, setQty }) };
}

const orderedMutations = [['P75008-B21', 1], ['P74685-B21', 1], ['P74685-B21', 0], ['P75008-B21', 0]];

test('captures active accelerator rows and records the restored selector combination', async () => {
  const probe = harness();
  const result = await probe.run();
  assert.deepEqual(result.conditionalSkus.map(row => row.sku), ['S3U30C']);
  assert.equal(result.conditionalSkus[0].portalVerificationRequired, true);
  assert.deepEqual(result.observedSelector, { selector: 'gpuModeSelector', value: 'P75008-B21+P74685-B21', restored: true });
  assert.deepEqual(probe.mutations, orderedMutations);
});

test('restores both selector quantities even when capture fails', async () => {
  const probe = harness({ rejectCapture: true });
  await assert.rejects(probe.run(), /No portal response/);
  assert.deepEqual(probe.mutations, orderedMutations);
});

test('blocks publication if restoration fails while still attempting both resets', async () => {
  const probe = harness({ rejectRestore: true });
  await assert.rejects(probe.run(), /GPU_SELECTOR_RESTORE_FAILED/);
  assert.deepEqual(probe.mutations, orderedMutations);
});
