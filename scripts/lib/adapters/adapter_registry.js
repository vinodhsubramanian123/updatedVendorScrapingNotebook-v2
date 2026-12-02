'use strict';
/**
 * scripts/lib/adapters/adapter_registry.js
 *
 * Contract-validated Vendor Adapter Registry supporting HPE, Dell, Huawei, Cisco,
 * Lenovo, and dynamically registered third-party vendor adapters.
 */

const { validateVendorAdapter } = require('../contracts/vendor_adapter_contract.js');
const { createHpeAdapter } = require('./hpe_adapter.js');
const { createDellAdapter } = require('./dell_adapter.js');
const { createHuaweiAdapter } = require('./huawei_adapter.js');
const { createCiscoAdapter } = require('./cisco_adapter.js');
const { createLenovoAdapter } = require('./lenovo_adapter.js');

const _registry = new Map();

function registerVendorAdapter(vendorId, factory) {
  const key = String(vendorId || '').trim().toUpperCase();
  if (!key) throw new Error('registerVendorAdapter requires a non-empty vendorId.');
  if (typeof factory !== 'function') throw new Error(`registerVendorAdapter(${key}) requires a factory function.`);
  const probe = factory();
  const validation = validateVendorAdapter(probe);
  if (!validation.valid) {
    throw new Error(`Vendor adapter '${key}' failed contract validation: ${validation.errors.join('; ')}`);
  }
  _registry.set(key, {
    vendorId: key,
    factory,
    descriptor: probe.descriptor
  });
  return probe.descriptor;
}

registerVendorAdapter('HPE', createHpeAdapter);
registerVendorAdapter('DELL', createDellAdapter);
registerVendorAdapter('HUAWEI', createHuaweiAdapter);
registerVendorAdapter('CISCO', createCiscoAdapter);
registerVendorAdapter('LENOVO', createLenovoAdapter);

function getVendorAdapter(vendorId = 'HPE') {
  const key = String(vendorId || 'HPE').trim().toUpperCase();
  const entry = _registry.get(key);
  if (!entry) return null;
  return entry.factory();
}

function listVendorAdapters() {
  return Array.from(_registry.values()).map(item => ({
    vendorId: item.vendorId,
    descriptor: item.descriptor
  }));
}

const NON_SKU_NOISE_RE = /^(?:DDR[345]|CAS|CAT|SFP|QSFP|RJ45|PCIE|USB)-|^\d+x\d+/i;

const MULTI_VENDOR_SKU_PATTERNS = Object.freeze({
  DELL: [/^\d{3}-[A-Z0-9]{4}$/i, /^[A-Z0-9]{3,5}-[A-Z0-9]{3,5}$/i],
  CISCO: [/^(?:UCS|N9K|C9\d{3}|WS-C|CAB-)[A-Z0-9-]+$/i],
  LENOVO: [/^[0-9]{4}[A-Z0-9]{3}$/i, /^7[A-Z0-9]{6}$/i],
  HUAWEI: [/^[0-9]{8}[A-Z0-9]*$/i, /^(?:RH|CE|CH|S\d{4})-[A-Z0-9-]+$/i]
});

function isValidVendorSku(rawSku, vendorId = null) {
  const token = String(rawSku || '').trim().toUpperCase();
  if (!token || token.length < 4 || !/\d/.test(token) || NON_SKU_NOISE_RE.test(token)) return false;

  const { cleanBaseSKU, isValidHpeSKU } = require('../catalog/sku.js');
  const normVendor = vendorId ? String(vendorId).trim().toUpperCase() : null;
  if (normVendor === 'HPE') return isValidHpeSKU(cleanBaseSKU(token));

  if (normVendor && MULTI_VENDOR_SKU_PATTERNS[normVendor]) {
    return MULTI_VENDOR_SKU_PATTERNS[normVendor].some(re => re.test(token));
  }
  if (normVendor) {
    const adapter = getVendorAdapter(normVendor);
    return Boolean(adapter && typeof adapter.normalizeIdentifier === 'function' && adapter.normalizeIdentifier(token));
  }

  if (isValidHpeSKU(cleanBaseSKU(token))) return true;
  return Object.values(MULTI_VENDOR_SKU_PATTERNS).some(patterns => patterns.some(re => re.test(token)));
}

module.exports = {
  registerVendorAdapter,
  getVendorAdapter,
  listVendorAdapters,
  isValidVendorSku
};
