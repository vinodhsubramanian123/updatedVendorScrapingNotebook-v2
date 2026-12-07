'use strict';
/**
 * scripts/lib/boq/boq_header_columns.js — Header Column Mapping & Section Banner Detection
 */

const { cleanBaseSKU, isValidHpeSKU, HPE_SKU_EXTRACT_REGEX } = require('../catalog/sku.js');

const SECTION_BANNER_RE = /^(?:list(?:\s*no\.?|\s*#)?|server\s*(?:group|list|type)|cluster(?:\s*#)?|lot(?:\s*no\.?|\s*#)?|config(?:uration)?\s*#?)\s*(\d+)(?:\b|[,:;\t\s-]*)(.*)$/i;

function detectSectionBanner(line) {
  const trimmed = String(line || '').replace(/^["'\s,;\t|]+|["'\s,;\t|]+$/g, '').trim();
  if (!trimmed || trimmed.length > 120) return null;
  const lineSkus = (trimmed.match(new RegExp(HPE_SKU_EXTRACT_REGEX.source, 'gi')) || [])
    .map(cleanBaseSKU)
    .filter(s => s && isValidHpeSKU(s));
  if (lineSkus.length > 0) return null;

  const explicitConfigMatch = trimmed.match(/^CONFIGURATION\s*#?(\d+):\s*(\d+)\s*x\s*(.+)$/i);
  if (explicitConfigMatch) {
    return {
      configIndex: parseInt(explicitConfigMatch[1], 10),
      multiplier: parseInt(explicitConfigMatch[2], 10) || 1,
      name: explicitConfigMatch[3].trim(),
      hasExplicitMultiplier: true
    };
  }

  const m = trimmed.match(SECTION_BANNER_RE);
  if (!m) return null;
  if (/\b(?:subtotal|total|price)\b/i.test(trimmed)) return null;
  const configIndex = parseInt(m[1], 10);
  if (!Number.isSafeInteger(configIndex) || configIndex <= 0) return null;
  const suffix = String(m[2] || '').replace(/^[,:;\t\s-]+/, '').trim();
  return {
    configIndex,
    multiplier: null,
    name: suffix || trimmed,
    hasExplicitMultiplier: false
  };
}

function _parsePositiveCellInt(cell) {
  const s = String(cell || '').trim();
  return /^\d+$/.test(s) ? parseInt(s, 10) : null;
}

function detectTabularSectionBanner(parts, activeColumnMap) {
  if (!activeColumnMap || activeColumnMap.sku === -1) return null;
  const cleanSku = cleanBaseSKU(String(parts[activeColumnMap.sku] || '').trim());
  if (cleanSku && isValidHpeSKU(cleanSku)) return null;

  const descCell = activeColumnMap.desc !== -1 ? String(parts[activeColumnMap.desc] || '').trim() : '';
  if (!descCell || /^(?:subtotal|total|grand total)$/i.test(descCell)) return null;

  const lineIdx = activeColumnMap.lineNum !== -1 ? _parsePositiveCellInt(parts[activeColumnMap.lineNum]) : null;
  const setMult = activeColumnMap.setMultiplier !== -1 ? _parsePositiveCellInt(parts[activeColumnMap.setMultiplier]) : null;
  if (!(lineIdx > 0) && !(setMult > 0)) return null;

  return {
    configIndex: lineIdx || 1,
    multiplier: setMult || 1,
    name: descCell,
    hasExplicitMultiplier: Boolean(setMult && setMult > 0),
    fromTabularSetBanner: true,
    isSpareSection: /\b(?:spare|ad-?hoc|loose)\b/i.test(descCell)
  };
}

function isSummaryOnlyHeader(parts) {
  const cols = (parts || []).map(c => String(c || '').toLowerCase().trim()).filter(Boolean);
  if (cols.length < 2) return false;
  const hasSku = cols.some(_matchesSkuHeaderCandidate);
  if (hasSku) return false;
  const hasItem = cols.some(_isLineNumHeader);
  const hasDesc = cols.some(_isDescHeader);
  const hasQty = cols.some(_isQtyHeader);
  return hasItem && hasDesc && hasQty;
}

function _matchesSkuHeaderCandidate(c) {
  return c.includes('product') || c.includes('part') || c.includes('sku') || c.includes('item #') || c.includes('pos') || c.includes('option id') || c === 'pid' || c.includes('pid');
}

function _matchesDescOrQtyCandidate(c) {
  return c.includes('description') || c.includes('qty') || c.includes('quantity') || c.includes('price') || c.includes('units') || c.includes('option name');
}

function _isSkuHeader(col) {
  return col.includes('product number') || col.includes('part number') || col.includes('product #') || col.includes('part #') || col.includes('sku') || col === 'pn' || col === 'p/n' || col === 'material' || col === 'pid' || col.includes('pid') || col.includes('product id');
}

function _isDescHeader(col) {
  return col.includes('description') || col.includes('product name') || col.includes('item description') || col === 'bezeichnung' || col === 'text' || col.includes('option name');
}

function _isQtyHeader(col) {
  if (col === 'quantity scope' || col === 'quantity basis') return false;
  return col === 'qty' || col === 'quantity' || col === 'menge' || col === 'count' || col === 'units' || col.includes('quantity') || col.includes('qty');
}

function _isLineNumHeader(col) {
  return /^(?:#|no\.?|s\.?\s*no\.?|sr\.?\s*no\.?|sl\.?\s*no\.?|item(?:\s*(?:#|no\.?))?|line(?:\s*(?:#|no\.?))?|pos\.?)$/i.test(col);
}

function _isSetMultiplierHeader(col) {
  return /^(?:sets?|no\.?\s*of\s*sets|server\s*(?:qty|count|multiplier)|node\s*(?:qty|count)|cluster\s*multiplier|units\s*\/\s*sets)$/i.test(col);
}

function _isExtendedOrTotalPriceHeader(col) {
  return col.includes('extended') || col.includes('total price') || col.includes('ext price') || col.includes('ext. price') || col.includes('ext list');
}

function _isPriceHeader(col) {
  if (_isExtendedOrTotalPriceHeader(col)) return false;
  return col.includes('unit price') || col.includes('einzelpreis') || col.includes('net price') || col.includes('list price') || col === 'price' || col === 'preis' || col.includes('option list price');
}

function _isConfirmedZeroHeader(col) {
  return col.includes('confirmed zero') || col === 'is_confirmed_zero' || col === 'price provenance' || col.includes('provenance');
}

const OWNERSHIP_COLUMNS = {
  'configuration id': 'configurationId',
  'parent id': 'parentId',
  'sub-parent id': 'subParentId',
  'quantity scope': 'quantityScope',
  'quantity basis': 'quantityBasis'
};

function _assignVendorOrIdentityRole(col, idx, map) {
  if (_isLineNumHeader(col)) map.lineNum = idx;
  if (_isSetMultiplierHeader(col)) map.setMultiplier = idx;
  if (_isSkuHeader(col)) {
    map.sku = idx;
  } else if (map.sku === -1 && (col === 'product' || col === 'part')) {
    map.sku = idx;
  }
  if (col.includes('option id')) {
    map.optionId = idx;
    map.vendor = 'Dell';
    if (map.sku === -1) map.sku = idx;
  }
  if (col.includes('cisco') || col.includes('smartnet') || col.includes('pid') || col === 'product id') {
    map.vendor = 'Cisco';
  }
}

function _assignColumnRole(col, idx, map) {
  _assignVendorOrIdentityRole(col, idx, map);
  if (_isDescHeader(col)) map.desc = idx;
  if (_isQtyHeader(col)) map.qty = idx;
  if (_isPriceHeader(col)) map.price = idx;
  if (_isConfirmedZeroHeader(col)) map.confirmedZero = idx;
  if (col.includes('lead time') || col.includes('estimated delivery') || col.includes('edt')) map.leadTime = idx;
  if (col.includes('clic status') || col.includes('validation status')) map.clicStatus = idx;
  if (col === 'lifecycle status' || col === 'lifecycle') map.lifecycleStatus = idx;
  if (col === 'config name' || col === 'configuration name') map.configName = idx;
  if (OWNERSHIP_COLUMNS[col]) map[OWNERSHIP_COLUMNS[col]] = idx;
  if (/^(?:purpose|allocation|notes|status\s*\/\s*notes)$/.test(col)) map.purpose = idx;
}

/**
 * Detects whether a delimited line is a table header row and generates a column map.
 */
function detectHeaderColumnMap(line, delimiter, splitRowFn) {
  const headerCandidates = splitRowFn(line, delimiter).map(c => c.toLowerCase());
  const hasSkuHeader = headerCandidates.some(_matchesSkuHeaderCandidate);
  const hasDescOrQtyHeader = headerCandidates.some(_matchesDescOrQtyCandidate);
  if (!hasSkuHeader || !hasDescOrQtyHeader) return null;

  const map = { sku: -1, desc: -1, qty: -1, price: -1, optionId: -1, lineNum: -1, setMultiplier: -1 };
  headerCandidates.forEach((col, idx) => _assignColumnRole(col, idx, map));
  return (map.sku !== -1 || map.desc !== -1 || map.qty !== -1) ? map : null;
}

module.exports = {
  detectSectionBanner,
  detectTabularSectionBanner,
  isSummaryOnlyHeader,
  detectHeaderColumnMap,
  _assignColumnRole
};
