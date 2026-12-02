'use strict';
/**
 * scripts/lib/preprocessor/cto_normalizer.js — CTO Atomic Multiplier & Quantity Normalizer
 *
 * Normalizes child SKU quantities per 1-Unit CTO Server Chassis.
 * e.g., If 5x DL380 Gen12 CTO Server is ordered, child items with total Qty 10
 * get normalized to 2 per unit. Flags non-integer fractional anomalies.
 */

const { cleanBaseSKU, isServiceSku } = require('../catalog/sku.js');
const { loadAllProductManifests } = require('../rules/product_manifest_loader.js');

const COMPAT_CTO_SKU_PREFIXES = [
  'P76706', 'P56900', 'P52533', 'P73282', 'R0Q21', 'P52534', 'P76449'
];

function _buildDynamicCtoPrefixSet() {
  const prefixes = new Set(COMPAT_CTO_SKU_PREFIXES);
  try {
    for (const manifest of loadAllProductManifests().values()) {
      for (const alias of (manifest.skuAliases || [])) {
        const clean = cleanBaseSKU(alias);
        if (/^[A-Z0-9]{4,8}(?:-B2[1-5]|-[BFHK]2[1-5])?$/i.test(clean)) {
          prefixes.add(clean.replace(/-.*/, ''));
        }
      }
    }
  } catch (_) {}
  return prefixes;
}

const KNOWN_CTO_SKU_PREFIXES = _buildDynamicCtoPrefixSet();

/**
 * Helper to identify if an item is a CTO Base Chassis / Enclosure
 *
 * @param {object} it - SKU item { sku, description, quantity }
 * @returns {boolean}
 */
function isCtoBaseChassis(it) {
  const desc = (it.description || '').toLowerCase();
  const sku = cleanBaseSKU(it.sku);

  if (
    desc.includes('configure-to-order') ||
    desc.includes('cto server') ||
    desc.includes('cto chassis') ||
    desc.includes('base server') ||
    desc.includes('base enclosure')
  ) {
    return true;
  }

  for (const prefix of KNOWN_CTO_SKU_PREFIXES) {
    if (sku.startsWith(prefix)) return true;
  }

  return false;
}

/**
 * Normalizes child SKU quantities per 1-Unit CTO Server Chassis
 *
 * @param {Array<object>} items - Parsed BOQ items
 * @param {object} [options={}] - Optional explicitMultiplier or context
 * @returns {{
 *   items: Array<object>,
 *   baseChassisSku: string|null,
 *   baseChassisQty: number,
 *   isMultipliedOrder: boolean,
 *   hasNonIntegerDivisor: boolean,
 *   ctoAnomalies: Array<object>
 * }}
 */
function _findBaseChassisAndMultiplier(items, options) {
  let baseChassisItem = null;
  let baseChassisQty = 1;

  for (const it of items) {
    if (isCtoBaseChassis(it)) {
      baseChassisItem = it;
      const parsedBase = parseInt(it.quantity, 10);
      if (!isNaN(parsedBase) && parsedBase > 0) {
        baseChassisQty = parsedBase;
      }
      break;
    }
  }

  const explicitMult = parseInt(options.explicitMultiplier || options.multiplier, 10);
  const effectiveMultiplier = baseChassisQty > 1 ? baseChassisQty : (explicitMult > 1 ? explicitMult : 1);
  return { baseChassisItem, baseChassisQty, effectiveMultiplier };
}

function _checkItemsAlreadyMultiplied(items, effectiveMultiplier, baseChassisItem) {
  if (effectiveMultiplier <= 1) return false;
  const nonServiceItems = items.filter(it => !isServiceSku(it.sku) && (!baseChassisItem || it.sku !== baseChassisItem.sku));
  if (nonServiceItems.length === 0) return false;

  return nonServiceItems.every(it => {
    const q = parseInt(it.quantity, 10) || 1;
    return q >= effectiveMultiplier && Number.isInteger(q / effectiveMultiplier);
  });
}

function _normalizeMultipliedBatchChild(it, totalQ, effectiveMultiplier, isService, collector) {
  const atomicQtyRaw = totalQ / effectiveMultiplier;
  const isInteger = Number.isInteger(atomicQtyRaw);

  if (!isInteger && !isService) {
    collector.hasNonIntegerDivisor = true;
    collector.ctoAnomalies.push({
      type: 'CONFIGURATION_OWNERSHIP_AMBIGUOUS',
      sku: it.sku,
      description: it.description,
      totalQty: totalQ,
      baseChassisQty: effectiveMultiplier,
      perUnitQty: parseFloat(atomicQtyRaw.toFixed(2)),
      message: `SKU ${it.sku} total quantity (${totalQ}) is not an even multiple of base chassis quantity (${effectiveMultiplier}). Calculated per-unit quantity: ${atomicQtyRaw.toFixed(2)}.`
    });
  }

  return {
    ...it,
    atomicQuantity: isInteger ? atomicQtyRaw : (isService ? totalQ : parseFloat(atomicQtyRaw.toFixed(2))),
    totalQuantity: totalQ,
    perNodeQuantity: isInteger ? atomicQtyRaw : totalQ,
    isMultipliedByCto: true,
    isIntegerDivisor: isInteger || isService,
    quantityBasis: isInteger ? 'base' : 'total',
    configurationMultiplier: effectiveMultiplier
  };
}

function detectAndNormalizeAtomicCto(items, options = {}) {
  const { baseChassisItem, baseChassisQty, effectiveMultiplier } = _findBaseChassisAndMultiplier(items, options);
  const areItemsAlreadyMultiplied = _checkItemsAlreadyMultiplied(items, effectiveMultiplier, baseChassisItem);

  const collector = { ctoAnomalies: [], hasNonIntegerDivisor: false };

  const normalizedItems = items.map(it => {
    if (baseChassisItem && it.sku === baseChassisItem.sku) {
      return {
        ...it,
        atomicQuantity: 1,
        totalQuantity: baseChassisQty > 1 ? baseChassisQty : effectiveMultiplier,
        isBaseChassis: true,
        isIntegerDivisor: true,
        perNodeQuantity: 1,
        quantityBasis: 'base',
        configurationMultiplier: effectiveMultiplier
      };
    }

    const totalQ = parseInt(it.quantity, 10) || 1;
    const isService = isServiceSku(it.sku) || (it.description || '').toLowerCase().includes('service');

    if (effectiveMultiplier > 1) {
      if (areItemsAlreadyMultiplied || baseChassisQty > 1) {
        return _normalizeMultipliedBatchChild(it, totalQ, effectiveMultiplier, isService, collector);
      }
      return {
        ...it,
        atomicQuantity: totalQ,
        totalQuantity: totalQ * effectiveMultiplier,
        perNodeQuantity: totalQ,
        isMultipliedByCto: true,
        isIntegerDivisor: true,
        quantityBasis: 'base',
        configurationMultiplier: effectiveMultiplier
      };
    }

    return {
      ...it,
      atomicQuantity: totalQ,
      totalQuantity: totalQ,
      perNodeQuantity: totalQ,
      isMultipliedByCto: false,
      isIntegerDivisor: true,
      quantityBasis: 'base',
      configurationMultiplier: 1
    };
  });

  const finalItems = collector.hasNonIntegerDivisor ? items : normalizedItems;

  return {
    items: finalItems,
    configurationContext: {
      items: finalItems,
      multiplier: effectiveMultiplier,
      configurationId: 'configuration-1'
    },
    baseChassisSku: baseChassisItem ? baseChassisItem.sku : null,
    baseChassisQty: effectiveMultiplier,
    isMultipliedOrder: effectiveMultiplier > 1,
    hasNonIntegerDivisor: collector.hasNonIntegerDivisor,
    ctoAnomalies: collector.ctoAnomalies
  };
}

module.exports = {
  isCtoBaseChassis,
  detectAndNormalizeAtomicCto,
  KNOWN_CTO_SKU_PREFIXES
};
