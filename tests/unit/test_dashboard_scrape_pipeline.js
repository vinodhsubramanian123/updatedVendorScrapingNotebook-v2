'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parsePipelineArgs,
  buildNavigateArgs,
  buildScrapeArgs
} = require('../../scripts/lib/scraper/dashboard_scrape_pipeline.js');

test('parsePipelineArgs parses chassis, mode, recover, sync-knowledge, and skip-navigate flags', () => {
  const opts = parsePipelineArgs([
    '--chassis', 'Alletra MP B10000',
    '--mode', 'storage',
    '--recover',
    '--sync-knowledge',
    '--skip-navigate'
  ]);
  assert.deepEqual(opts, {
    mode: 'storage',
    recover: true,
    syncKnowledge: true,
    skipNavigate: true,
    chassis: 'Alletra MP B10000'
  });
});

test('buildNavigateArgs and buildScrapeArgs avoid duplicate --recover when navigation already ran', () => {
  const withNav = { chassis: 'DL380_Gen12', recover: true, skipNavigate: false };
  assert.deepEqual(buildNavigateArgs(withNav), ['DL380_Gen12', '--recover']);
  assert.deepEqual(buildScrapeArgs(withNav), ['--chassis', 'DL380_Gen12']);

  const skipNav = { chassis: 'DL380_Gen12', recover: true, skipNavigate: true };
  assert.deepEqual(buildScrapeArgs(skipNav), ['--chassis', 'DL380_Gen12', '--recover']);

  const withVendor = parsePipelineArgs(['--chassis', 'PowerEdge R760', '--vendor', 'Dell']);
  assert.equal(withVendor.vendor, 'Dell');
  assert.equal(withVendor.chassis, 'PowerEdge R760');
});

test('buildNavigateArgs and buildScrapeArgs pass discovery handoff file only when Stage 2 runs', () => {
  const withHandoff = { chassis: 'DL380_Gen12', recover: false, skipNavigate: false, handoffFile: 'outputs/history/oca_sessions/h1.json' };
  assert.deepEqual(buildNavigateArgs(withHandoff), ['DL380_Gen12', '--handoff-file', 'outputs/history/oca_sessions/h1.json']);
  assert.deepEqual(buildScrapeArgs(withHandoff), ['--chassis', 'DL380_Gen12', '--discovery-file', 'outputs/history/oca_sessions/h1.json']);

  const skipWithHandoff = { chassis: 'DL380_Gen12', recover: true, skipNavigate: true, handoffFile: 'outputs/history/oca_sessions/h1.json' };
  assert.deepEqual(buildScrapeArgs(skipWithHandoff), ['--chassis', 'DL380_Gen12', '--recover']);
});
