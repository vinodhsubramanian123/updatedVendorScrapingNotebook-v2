'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');

describe('Anti-Hardcoding, Multi-Vendor & Epistemic Truth Contracts', () => {
  test('1. All vendor policies define declarative portalConfig blocks', () => {
    const vendors = ['hpe', 'dell', 'cisco', 'lenovo', 'huawei', 'vendor_x'];
    for (const v of vendors) {
      const policy = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/config/vendors', v, 'policy.json'), 'utf8'));
      assert.ok(policy.portalConfig, `${v}/policy.json must define portalConfig`);
      assert.ok(Array.isArray(policy.portalConfig.configuratorUrlPatterns), `${v} missing configuratorUrlPatterns array`);
      if (v !== 'vendor_x') {
        assert.ok(typeof policy.portalConfig.portalHomeUrl === 'string' && policy.portalConfig.portalHomeUrl.startsWith('http'), `${v} missing portalHomeUrl`);
        assert.ok(policy.portalConfig.configuratorUrlPatterns.length > 0, `${v} missing configuratorUrlPatterns`);
      }
    }
  });

  test('2. classifyCdpPages handles 0-tab Chrome and non-HPE vendor portals generically', () => {
    const { classifyCdpPages } = require('../../scripts/lib/scraper/cdp.js');
    const zeroTab = classifyCdpPages([]);
    assert.equal(zeroTab.status, 'NAVIGATING');
    assert.equal(zeroTab.noOpenTabs, true);
    assert.equal(zeroTab.openPageCount, 0);

    const dell = classifyCdpPages([{ url: 'https://www.dell.com/premier/osc', title: 'Dell Premier Configurator' }]);
    assert.equal(dell.status, 'READY');
    assert.equal(dell.vendor, 'DELL');
  });

  test('3. platform_profiles manifest precedence beats static JS overrides', () => {
    const { getPlatformProfile } = require('../../scripts/lib/rules/platform_profiles.js');
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/config/products/DL380_Gen12.json'), 'utf8'));
    const profile = getPlatformProfile('DL380_Gen12');
    assert.equal(profile.basePcieSlots, manifest.basePcieSlots);
    assert.equal(profile.maxSockets, manifest.maxSockets);
    assert.equal(profile.enablementKits.heatsinkKit.sku, 'P74792-B21');
  });

  test('4. DL380a_Gen12 envelope preserves declarative 4 base PCIe slots and 8 PSU bays', () => {
    const { computeFullPlatformEnvelope } = require('../../scripts/lib/rules/hardware_envelope_solver.js');
    const env = computeFullPlatformEnvelope('DL380a_Gen12');
    assert.equal(env.pcie.baseMechanicalSlots, 4);
    assert.equal(env.power.maxPsusPerNode, 8);
    assert.ok(env.power.validPsuCounts.includes(8));
  });

  test('5. Epistemic pricing: no synthetic $1,850 fallback or fake deal savings', () => {
    const overviewSrc = fs.readFileSync(path.join(ROOT, 'dashboard/src/components/CatalogOverviewCard.jsx'), 'utf8');
    assert.equal(overviewSrc.includes('1850'), false, 'CatalogOverviewCard must not contain hardcoded $1,850 fallback');

    const { analyzeDealValueEngineering } = require('../../scripts/lib/boq/deal_optimizer.js');
    const report = analyzeDealValueEngineering([
      { sku: '4410Y', description: 'Intel Xeon Silver 4410Y Processor', quantity: 2, unitListPrice: null },
      { sku: 'P73300-B21', description: 'HPE 32GB DDR5-5600 RDIMM', quantity: 8, unitListPrice: null }
    ], { aspects: { compute: { cpuCount: 2, maxCpuTdpWatts: 150 } } }, null, null);
    assert.equal(report.potentialSavingsUsd, null);
    assert.equal(report.opportunities[0].estimatedSavingsUsd, null);
  });

  test('6. sku.js accepts -AA5 suffix and candidate_revalidator excludes P75741-B21 from CTO list', () => {
    const { isValidHpeSKU } = require('../../scripts/lib/catalog/sku.js');
    assert.equal(isValidHpeSKU('P12345-AA5'), true);

    const src = fs.readFileSync(path.join(ROOT, 'scripts/lib/conflict/ranks/candidate_revalidator.js'), 'utf8');
    const ctoLine = src.split(/\r?\n/).find(l => l.includes('P73282-B21')) || '';
    assert.equal(ctoLine.includes('P75741-B21'), false, 'Drive cage P75741-B21 must not appear in CTO server SKU list');
  });

  test('7. NLM validator fails closed instead of silently cross-contaminating via defaultNotebookId', () => {
    const { resolveProductNotebookId, getProductNotebookResolution } = require('../../scripts/lib/sync/nlm_solution_source_validator.js');
    assert.equal(resolveProductNotebookId('Unmapped_Future_Platform_XYZ'), null);
    const res = getProductNotebookResolution('Unmapped_Future_Platform_XYZ');
    assert.equal(res.notebookId, null);
    assert.equal(res.isFallback, false);
  });

  test('8. adapter_registry isValidVendorSku accepts multi-vendor SKUs and rejects spec tokens', () => {
    const { isValidVendorSku } = require('../../scripts/lib/adapters/adapter_registry.js');
    assert.equal(isValidVendorSku('P73282-B21', 'HPE'), true);
    assert.equal(isValidVendorSku('338-CCUR', 'DELL'), true);
    assert.equal(isValidVendorSku('UCS-CPU-I6430', 'CISCO'), true);
    assert.equal(isValidVendorSku('7D14A00', 'LENOVO'), true);
    assert.equal(isValidVendorSku('DDR5-6400'), false);
    assert.equal(isValidVendorSku('1x64GB'), false);
  });

  test('9. catalog_rules and platform_profiles match verified scraped cooling and rail SKUs', () => {
    const { getMandatorySkusForChassis } = require('../../scripts/lib/catalog/catalog_rules.js');
    const { getPlatformProfile } = require('../../scripts/lib/rules/platform_profiles.js');

    assert.equal(getMandatorySkusForChassis({ family: 'ProLiant', model: 'DL380 Gen12', gen: 'Gen12' }).HIGH_PERF_HEATSINK.sku, 'P74792-B21');
    assert.equal(getMandatorySkusForChassis({ family: 'ProLiant', model: 'DL380 Gen11', gen: 'Gen11' }).HIGH_PERF_HEATSINK.sku, 'P48818-B21');
    const dl360 = getMandatorySkusForChassis({ family: 'ProLiant', model: 'DL360 Gen11', gen: 'Gen11' });
    assert.equal(dl360.HIGH_PERF_FAN_KIT.sku, 'P48908-B21');
    assert.equal(dl360.HIGH_PERF_HEATSINK.sku, 'P48905-B21');
    const dl145 = getMandatorySkusForChassis({ family: 'ProLiant', model: 'DL145 Gen11', gen: 'Gen11' });
    assert.equal(dl145.HIGH_PERF_FAN_KIT.sku, 'P72581-B21');
    assert.equal(dl145.HIGH_PERF_HEATSINK.sku, 'P72580-B21');

    const p380 = getPlatformProfile('DL380_Gen12');
    assert.equal(p380.enablementKits.fanKit.sku, 'P48820-B21');
    const p380a = getPlatformProfile('DL380a_Gen12');
    assert.equal(p380a.enablementKits.fanKit.sku, 'P79656-B21');
    assert.equal(p380a.enablementKits.railKit.sku, 'P69770-B21');
  });
});
