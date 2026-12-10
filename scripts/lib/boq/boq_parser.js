'use strict';
/**
 * scripts/lib/boq_parser.js — Shared BOQ Line Parser
 *
 * Extracted from boq_evaluator.js and boq_preprocessor.js to eliminate
 * duplicated SKU extraction logic (Gap G1).
 *
 * Provides a single canonical implementation of:
 * - Multiplier line detection (e.g. "2x HPE DL380 Server Nodes")
 * - SKU extraction via HPE_SKU_EXTRACT_REGEX
 * - Quantity normalization (leading/trailing/explicit qty patterns)
 * - Description cleaning
 * - Item deduplication and consolidation
 */

const { cleanBaseSKU, isValidHpeSKU, HPE_SKU_EXTRACT_REGEX, classifyLifecycleState } = require('../catalog/sku.js');
const { isGlobalItem } = require('./configuration_context');
const {
  detectSectionBanner,
  detectTabularSectionBanner,
  isSummaryOnlyHeader,
  detectHeaderColumnMap: _detectHeaderColumnMapFromColumns
} = require('./boq_header_columns.js');

function detectHeaderColumnMap(line, delimiter) {
  const map = _detectHeaderColumnMapFromColumns(line, delimiter, splitStructuredRow);
  return map ? { ...map, columnCount: splitStructuredRow(line, delimiter).length } : null;
}

/**
 * Canonical non-BOM sheet filter keywords (INV-63).
 * Single source of truth — consumed by boq_evaluator.js and multi_cluster_splitter.js.
 * These keywords identify administrative, diagnostic, or metadata sheets that should
 * NEVER be parsed as hardware BOM data.
 */
const NON_BOM_KEYWORDS = [
  // Documentation / diagnostic sheets
  'audit', 'architecture', 'terms', 'notes', 'readme', 'compliance', 'matrix',
  // System output / generated sheets
  'messages', 'message', 'advice', 'log', 'logs', 'error', 'errors', 'validation',
  // Cover / instruction pages
  'instructions', 'cover', 'overview',
  // Executive / summary sheets (our own generated workbooks include these)
  'summary', 'executive', 'aspect',
  // Changelog / revision tracking
  'changelog', 'revision', 'history'
];

/**
 * Canonical BOM-priority sheet keywords (INV-63).
 * Sheets matching these keywords are prioritized as the primary BOM data source.
 */
const BOM_KEYWORDS = [
  // Standard BOM / quote terminology
  'bom', 'quote', 'boq', 'tender', 'hardware', 'parts',
  // Our own Rank output sheets
  'rank',
  // OCA / vendor configuration exports
  'config', 'configuration',
  // Domain-partitioned tender sheets
  'server', 'compute', 'storage', 'networking',
  // Partner / vendor pricing sheets
  'pricing', 'line item',
  // RFP / spec responses
  'spec', 'specification',
  // Bill of materials (full phrase)
  'bill of material'
];

/**
 * Check if a keyword matches as a whole word within a lowercased string.
 * Prevents substring collisions (e.g. 'spec' matching inside 'aspects').
 * @param {string} lower - Lowercased sheet name
 * @param {string} kw - Keyword to match
 * @returns {boolean}
 */
function matchesKeyword(lower, kw) {
  if (lower === kw) return true;
  // Multi-word keywords use simple includes (e.g. 'bill of material', 'line item')
  if (kw.includes(' ')) return lower.includes(kw);
  // Normalize underscores and hyphens to spaces so word boundaries work correctly
  // (e.g. 'boq_items' becomes 'boq items', allowing \bboq\b to match)
  const normalized = lower.replace(/[_-]/g, ' ');
  const regex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
  return regex.test(normalized);
}

/**
 * Determine if a sheet name represents a non-BOM administrative/documentation sheet.
 * Uses the canonical NON_BOM_KEYWORDS list (INV-63).
 *
 * @param {string} sheetName - The worksheet name
 * @returns {boolean} True if the sheet should be excluded from BOM parsing
 */
function isNonBomSheet(sheetName) {
  if (!sheetName || typeof sheetName !== 'string') return true;
  const lower = sheetName.toLowerCase().trim();
  // If it matches a BOM keyword, it's NOT a non-BOM sheet (BOM takes priority)
  if (BOM_KEYWORDS.some(kw => matchesKeyword(lower, kw))) return false;
  return NON_BOM_KEYWORDS.some(kw => matchesKeyword(lower, kw));
}

/**
 * Determine if a sheet name is a likely BOM/quote data sheet.
 * Uses the canonical BOM_KEYWORDS list (INV-63).
 *
 * @param {string} sheetName - The worksheet name
 * @returns {boolean} True if the sheet is a likely BOM data source
 */
function isBomSheet(sheetName) {
  if (!sheetName || typeof sheetName !== 'string') return false;
  const lower = sheetName.toLowerCase().trim();
  return BOM_KEYWORDS.some(kw => matchesKeyword(lower, kw));
}

/**
 * Parse an array of text lines, extracting and consolidating valid HPE SKU items.
 * Handles chassis/node multipliers, structured CSV/TSV columns, option suffixes (0D1/B19), and quantity detection.
 *
 * @param {string[]} lines Array of raw text lines from BOQ input
 * @returns {{ items: Array<object>, multiplier: number }} Consolidated items and detected multiplier
 */
function splitStructuredRow(line, delimiter, activeColumnMap = null) {
  if (!delimiter) return [line];
  if (delimiter !== ',') return line.split(delimiter).map(p => p.trim().replace(/^["']|["']$/g, ''));
  
  const rawParts = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      inQuotes = !inQuotes;
    } else if (c === ',' && !inQuotes) {
      rawParts.push(current.trim().replace(/^["']|["']$/g, ''));
      current = '';
    } else {
      current += c;
    }
  }
  rawParts.push(current.trim().replace(/^["']|["']$/g, ''));
  if (activeColumnMap && rawParts.length <= activeColumnMap.columnCount) return rawParts;

  // Merge unquoted thousand-separated numbers (e.g. "$5" and "584.00" -> "$5,584.00" or "5" and "584.00" -> "5,584.00")
  // Must have a currency symbol ($) or decimal cents (.xx) so we never merge two adjacent integer columns (e.g. qty 2 and qty 120)
  const merged = [];
  for (let i = 0; i < rawParts.length; i++) {
    const curr = rawParts[i];
    const next = rawParts[i + 1];
    const isCurrencyPrefix = curr && /^\$\d{1,3}$/.test(curr) && next && /^\d{3}(?:\.\d{2})?$/.test(next);
    const isDecimalCents = curr && /^\d{1,3}$/.test(curr) && next && /^\d{3}\.\d{2}$/.test(next);
    const column = merged.length;
    const isCount = activeColumnMap && [activeColumnMap.qty, activeColumnMap.lineNum, activeColumnMap.setMultiplier].includes(column);
    if (!isCount && (isCurrencyPrefix || isDecimalCents)) {
      merged.push(`${curr},${next}`);
      i++;
    } else {
      merged.push(curr);
    }
  }
  return merged;
}

/**
 * Checks if a line is quote metadata, page header/footer, or disclaimer.
 */
function isMetadataOrDisclaimerLine(lowerLine) {
  return (
    lowerLine.startsWith('quote #') ||
    lowerLine.startsWith('proposal #') ||
    lowerLine.startsWith('page ') ||
    lowerLine.startsWith('created by') ||
    lowerLine.startsWith('date:') ||
    lowerLine.startsWith('customer:') ||
    lowerLine.startsWith('currency:') ||
    lowerLine.startsWith('terms & conditions') ||
    lowerLine.startsWith('terms and conditions') ||
    lowerLine.startsWith('subtotal') ||
    lowerLine.startsWith('grand total') ||
    lowerLine.startsWith('total estimate') ||
    /^config(?:\s*#\d+|\s+subtotal|\s*subtotal)/i.test(lowerLine) ||
    /subtotal\s*:\s*\$?\d+/i.test(lowerLine)
  );
}

function isValidCandidateSku(rawStr, activeColumnMap = null) {
  if (!rawStr) return false;
  const clean = cleanBaseSKU(String(rawStr).replace(/^(H[A-Z0-9]+)\s+[A-Z0-9]{3,}$/i, '$1')).trim();
  if (!clean || !/\d/.test(clean) || /^\d+$/.test(clean)) return false;

  if (isValidHpeSKU(clean)) return true;

  const isDellContext = Boolean(activeColumnMap && (
    (activeColumnMap.optionId !== undefined && activeColumnMap.optionId !== -1) ||
    activeColumnMap.vendor === 'Dell'
  ));
  if (/^\d{3}-[A-Z0-9]{4}$/i.test(clean)) return true;
  if (isDellContext && /^[A-Z0-9]{7}$/i.test(clean) && /[A-Z]/.test(clean) && /\d/.test(clean)) {
    return true;
  }

  const isCiscoContext = Boolean(activeColumnMap && (
    activeColumnMap.vendor === 'Cisco' ||
    /^UCS/i.test(clean) ||
    /^N9K/i.test(clean)
  ));
  if (isCiscoContext && /^(?:UCS|N9K|C9\d{3}|UCSC|CON-)[A-Z0-9-]+$/i.test(clean)) return true;

  return false;
}

function _resolveSkuColumn(parts, activeColumnMap, lookupSku) {
  let skuIndex = activeColumnMap && activeColumnMap.sku !== -1 ? activeColumnMap.sku : -1;
  if (skuIndex === -1 || !parts[skuIndex] || !isValidCandidateSku(lookupSku(parts[skuIndex]), activeColumnMap)) {
    for (let i = 0; i < parts.length; i++) {
      const clean = lookupSku(parts[i]);
      if (clean && isValidCandidateSku(clean, activeColumnMap)) {
        skuIndex = i;
        break;
      }
    }
  }
  return skuIndex;
}

function _resolveQuantityColumn(parts, qtyIndex, skuIndex, descIndex, priceIndex, activeColumnMap = null) {
  if (qtyIndex !== -1 && parts[qtyIndex]) {
    const parsedQ = parseInt(parts[qtyIndex].replace(/[^\d]/g, ''), 10);
    if (!isNaN(parsedQ) && parsedQ > 0) return parsedQ;
  }
  const skip = new Set([skuIndex, descIndex, priceIndex, activeColumnMap?.lineNum ?? -1, activeColumnMap?.setMultiplier ?? -1]);
  for (let i = 0; i < parts.length; i++) {
    if (skip.has(i)) continue;
    const p = parts[i];
    if (/^\d+$/.test(p)) {
      const q = parseInt(p, 10);
      if (q > 0 && q < 100000) return q;
    }
  }
  return 1;
}

function _resolveDescriptionColumn(parts, descIndex, skuIndex) {
  if (descIndex !== -1 && parts[descIndex]) {
    return parts[descIndex];
  }
  let longest = '';
  for (let i = 0; i < parts.length; i++) {
    if (i === skuIndex) continue;
    const p = parts[i];
    if (p.length > longest.length && !/^\$?[\d,.]+%?$/.test(p)) longest = p;
  }
  return longest;
}

function _scanUnmappedPriceCell(parts, excludedIndices, hasHeaderMap) {
  const strictCurrencyRe = /(?:\$\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.\d{2})?|[0-9]+(?:\.\d{2})?)\b|\b([0-9]{1,3}(?:,[0-9]{3})*(?:\.\d{2})?)\s*usd\b)/i;
  const legacyDecimalRe = /\$?\s*([0-9]{1,3}(?:,[0-9]{3})*\.\d{2}|[0-9]+\.\d{2})\b/;
  for (let i = 0; i < parts.length; i++) {
    if (excludedIndices.has(i)) continue;
    const cell = String(parts[i] || '');
    const m = hasHeaderMap ? cell.match(strictCurrencyRe) : (cell.match(strictCurrencyRe) || cell.match(legacyDecimalRe));
    if (m) {
      const num = parseFloat(String(m[1] || m[2] || '').replace(/,/g, ''));
      if (!isNaN(num) && num > 0) return num;
    }
  }
  return null;
}

function _resolveUnitPriceColumn(parts, priceIndex, skuIndex, descIndex, qtyIndex, cleanSku, isConfirmedZero, activeColumnMap = null) {
  const { parseObservedUnitPrice, CONFIRMED_ZERO_PARENT_CONTRACTS } = require('./pricing_presence.js');
  let unitPriceUsd = null;
  let isConfirmedZeroPrice = isConfirmedZero;

  if (priceIndex !== -1) {
    const rawVal = parts[priceIndex];
    if (rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== '') {
      unitPriceUsd = parseObservedUnitPrice(rawVal);
      if (unitPriceUsd === 0 && (isConfirmedZeroPrice || CONFIRMED_ZERO_PARENT_CONTRACTS.has(cleanSku))) {
        isConfirmedZeroPrice = true;
      }
    }
  } else {
    const excluded = new Set([skuIndex, descIndex, qtyIndex, activeColumnMap?.lineNum ?? -1, activeColumnMap?.setMultiplier ?? -1]);
    unitPriceUsd = _scanUnmappedPriceCell(parts, excluded, Boolean(activeColumnMap));
  }

  if (unitPriceUsd === 0 && CONFIRMED_ZERO_PARENT_CONTRACTS.has(cleanSku)) {
    isConfirmedZeroPrice = true;
  }

  return { unitPriceUsd, isConfirmedZeroPrice };
}

/**
 * Extracts SKU, quantity, description, and price from a structured delimited row.
 */
function _resolveConfirmedZero(parts, activeColumnMap) {
  if (!activeColumnMap || activeColumnMap.confirmedZero === undefined || activeColumnMap.confirmedZero === -1) {
    return false;
  }
  const rawCz = String(parts[activeColumnMap.confirmedZero] || '').trim().toLowerCase();
  return rawCz === 'true' || rawCz === 'yes' || rawCz === 'confirmed_zero' || rawCz === '1';
}

function _resolveOptionId(parts, activeColumnMap, cleanSku) {
  if (activeColumnMap?.optionId !== undefined && activeColumnMap.optionId !== -1) {
    const raw = String(parts[activeColumnMap.optionId] || '').trim();
    if (raw) return raw;
  }
  if (/^[A-Z0-9]{7}$/i.test(cleanSku) && /[A-Z]/.test(cleanSku) && /\d/.test(cleanSku)) {
    return cleanSku;
  }
  return null;
}

function _extractOwnershipEntries(parts, activeColumnMap) {
  const ownershipKeys = ['configurationId', 'parentId', 'subParentId', 'quantityScope', 'quantityBasis'];
  const entries = [];
  for (const key of ownershipKeys) {
    if (activeColumnMap?.[key] !== undefined) {
      entries.push([key, parts[activeColumnMap[key]]]);
    }
  }
  return Object.fromEntries(entries);
}

function _optionalColumnIndex(activeColumnMap, key) {
  return activeColumnMap?.[key] !== undefined ? activeColumnMap[key] : -1;
}

function _optionalTrimmedCell(parts, activeColumnMap, key) {
  const idx = activeColumnMap?.[key];
  return idx !== undefined && idx !== -1 ? String(parts[idx] || '').trim() : null;
}

function _isFioModifierCompanionRow(rawSkuPart, rawDescPart, unitPriceUsd, isConfirmedZeroPrice) {
  return Boolean(
    (/\b(?:0D1|B19|0D2)\b/i.test(rawSkuPart) || rawDescPart.trim().toLowerCase() === 'factory integrated') &&
    (!unitPriceUsd || unitPriceUsd === 0) &&
    !isConfirmedZeroPrice
  );
}

function _parseOptionalSetMultiplier(parts, activeColumnMap) {
  const setMultIdx = _optionalColumnIndex(activeColumnMap, 'setMultiplier');
  if (setMultIdx === -1) return null;
  const rawSetMult = parseInt(String(parts[setMultIdx] || '').replace(/[^\d]/g, ''), 10);
  return Number.isSafeInteger(rawSetMult) && rawSetMult > 0 ? rawSetMult : null;
}

/**
 * Extracts SKU, quantity, description, and price from a structured delimited row.
 */
function extractStructuredSkuRow(parts, activeColumnMap) {
  const lookupSku = value => cleanBaseSKU(String(value || '').replace(/^(H[A-Z0-9]+)\s+[A-Z0-9]{3,}$/i, '$1'));
  const skuIndex = _resolveSkuColumn(parts, activeColumnMap, lookupSku);
  if (skuIndex === -1) return null;

  const rawSkuPart = parts[skuIndex];
  const cleanSku = lookupSku(rawSkuPart);
  if (!cleanSku || !isValidCandidateSku(cleanSku, activeColumnMap)) return null;

  const descIndex = _optionalColumnIndex(activeColumnMap, 'desc');
  const qtyIndex = _optionalColumnIndex(activeColumnMap, 'qty');
  const priceIndex = _optionalColumnIndex(activeColumnMap, 'price');

  const lineQty = _resolveQuantityColumn(parts, qtyIndex, skuIndex, descIndex, priceIndex, activeColumnMap);
  const rawDescPart = _resolveDescriptionColumn(parts, descIndex, skuIndex);

  const priceResult = _resolveUnitPriceColumn(parts, priceIndex, skuIndex, descIndex, qtyIndex, cleanSku, _resolveConfirmedZero(parts, activeColumnMap), activeColumnMap);
  const { unitPriceUsd, isConfirmedZeroPrice } = priceResult;
  const setMultiplier = _parseOptionalSetMultiplier(parts, activeColumnMap);

  const isFioLine = rawSkuPart.includes('0D1') || rawSkuPart.includes('B19') || rawDescPart.toLowerCase().includes('factory integrated');
  const optionId = _resolveOptionId(parts, activeColumnMap, cleanSku);
  const rawLeadTime = _optionalTrimmedCell(parts, activeColumnMap, 'leadTime');
  const rawClicStatus = _optionalTrimmedCell(parts, activeColumnMap, 'clicStatus');

  const lifecycle = classifyLifecycleState(parts[activeColumnMap?.lifecycleStatus] || rawClicStatus, undefined, rawSkuPart, rawDescPart);
  const isFioModifierCompanion = _isFioModifierCompanionRow(rawSkuPart, rawDescPart, unitPriceUsd, isConfirmedZeroPrice);

  const rawConfigName = _optionalTrimmedCell(parts, activeColumnMap, 'configName');
  return {
    ..._extractOwnershipEntries(parts, activeColumnMap),
    ...(rawConfigName ? { configName: rawConfigName } : {}),
    sku: /^H[A-Z0-9]+\s+[A-Z0-9]{3,}$/i.test(rawSkuPart.trim()) ? rawSkuPart.trim() : cleanSku,
    optionId: optionId || null,
    description: rawDescPart && !rawDescPart.toLowerCase().includes('factory integrated') ? rawDescPart : cleanSku,
    purpose: activeColumnMap?.purpose !== undefined ? parts[activeColumnMap.purpose] : '',
    quantity: lineQty,
    unitPriceUsd,
    leadTime: rawLeadTime || null,
    clicStatus: rawClicStatus || null,
    ...(lifecycle.isNonActive ? { lifecycleStatus: lifecycle.canonicalStatus } : {}),
    isConfirmedZeroPrice,
    isFactoryIntegrated: isFioLine,
    isFioModifierCompanion,
    ...(setMultiplier ? { setMultiplier } : {})
  };
}

/**
 * Fallback free-form text line extractor.
 */
function extractFreeFormSkuRows(line) {
  const normalizedLine = line.replace(/[/|;+,]|--/g, ' ');
  const rawMatches = normalizedLine.match(new RegExp(HPE_SKU_EXTRACT_REGEX.source, 'gi')) || [];
  const validMatches = rawMatches.map(m => cleanBaseSKU(m)).filter(s => s && isValidHpeSKU(s));
  if (validMatches.length === 0) return [];

  const results = [];
  for (const cleanSku of validMatches) {
    let lineQty = 1;
    const explicitQty = normalizedLine.match(/\b(?:qty|quantity|count)[:=\s]*(\d+)\b/i);
    if (explicitQty) {
      lineQty = parseInt(explicitQty[1], 10) || 1;
    } else {
      const leadingQty = normalizedLine.match(/^(\d+)[\s,\t]+/);
      const trailingQty = normalizedLine.match(/[\s,\t]+(\d+)\s*$/);
      if (leadingQty && validMatches.length === 1) {
        lineQty = parseInt(leadingQty[1], 10) || 1;
      } else if (trailingQty && validMatches.length === 1) {
        lineQty = parseInt(trailingQty[1], 10) || 1;
      }
    }

    const isFioLine = line.includes('0D1') || line.includes('B19') || line.toLowerCase().includes('factory integrated');

    let cleanDesc = normalizedLine
      .replace(new RegExp(cleanSku.replace('-', '[-]'), 'gi'), '')
      .replace(/\b\d+\s*x\b/gi, '')
      .replace(/\b(?:qty|quantity|count)[:=\s]*\d+\b/gi, '')
      .replace(/^\d+[\s,\t]+/, '')
      .replace(/[\s,\t]+\d+$/, '')
      .replace(/\b0D1\b|\bB19\b|\bB21\b/gi, '')
      .replace(/["$`]/g, '')
      .trim();

    if (cleanDesc.length < 3 || cleanDesc.toLowerCase() === cleanSku.toLowerCase()) {
      cleanDesc = cleanSku;
    }

    const prefix = normalizedLine.toUpperCase().split(cleanSku, 1)[0].trim();
    const badge = /^(?:OB|OS|CS|DS|90|EOL)$/.test(prefix) ? prefix : '';
    const lifecycle = classifyLifecycleState(badge, undefined, '', validMatches.length === 1 ? cleanDesc : '');
    results.push({
      sku: cleanSku,
      description: cleanDesc,
      ...(lifecycle.isNonActive ? { lifecycleStatus: lifecycle.canonicalStatus } : {}),
      quantity: lineQty,
      unitPriceUsd: null,
      isConfirmedZeroPrice: false,
      isFactoryIntegrated: isFioLine
    });
  }

  return results;
}

const REQUIREMENT_SIGNAL_PATTERN = /\b(?:processor|cpu|xeon|epyc|memory|ram|dimm|rdimm|gpu|accelerator|nvidia|drive|ssd|hdd|nvme|storage|controller|raid|network|ethernet|nic|ocp|fibre\s+channel|hba|riser|pcie|power\s+supply|psu|budget|server|chassis|dl\d{3}a?|alletra|synergy|aruba)\b/i;

function extractSuspectedPartTokens(line) {
  return (String(line || '').toUpperCase().match(/\b[A-Z][A-Z0-9]{3,8}(?:-[A-Z0-9]{2,4})?\b/g) || [])
    .map(cleanBaseSKU)
    .filter(token => /\d/.test(token) && !isValidHpeSKU(token));
}

/**
 * Main SKU parser: Iterates lines and aggregates extracted items.
 */
function _isPriceKnown(price, isConfirmedZero) {
  return typeof price === 'number' && Number.isFinite(price) && (price > 0 || (price === 0 && isConfirmedZero));
}

function _applyModifierCompanionMerge(existing, item, totalQty) {
  if (item.isFioModifierCompanion) {
    existing.isFactoryIntegrated = true;
    return true;
  }
  if (!existing.isFioModifierCompanion) return false;
  const isKnown = _isPriceKnown(item.unitPriceUsd, item.isConfirmedZeroPrice);
  const finalUnitPrice = isKnown ? item.unitPriceUsd : null;
  existing.isFioModifierCompanion = false;
  existing.isFactoryIntegrated = true;
  existing.description = item.description;
  existing.quantity = totalQty;
  existing.unitPriceUsd = finalUnitPrice;
  existing.isConfirmedZeroPrice = item.isConfirmedZeroPrice || false;
  existing.extendedPriceUsd = finalUnitPrice !== null ? finalUnitPrice * totalQty : null;
  existing.leadTime = existing.leadTime || item.leadTime || null;
  existing.clicStatus = existing.clicStatus || item.clicStatus || null;
  existing.priceObservations = [item.unitPriceUsd];
  return true;
}

function _updateExistingItemPricing(existing, item, totalQty) {
  if (_applyModifierCompanionMerge(existing, item, totalQty)) return;

  if (item.isFactoryIntegrated) {
    existing.isFactoryIntegrated = true;
  } else {
    existing.quantity += totalQty;
  }

  existing.priceObservations = existing.priceObservations || [existing.unitPriceUsd];
  existing.priceObservations.push(item.unitPriceUsd);

  const p1 = existing.unitPriceUsd;
  const p2 = item.unitPriceUsd;

  const p1Known = _isPriceKnown(p1, existing.isConfirmedZeroPrice);
  const p2Known = _isPriceKnown(p2, item.isConfirmedZeroPrice);

  if (!p1Known || !p2Known) {
    if (p1Known !== p2Known) {
      existing.priceConflict = 'MIXED_PRICING_EVIDENCE';
      existing.unitPriceUsd = null;
      existing.extendedPriceUsd = null;
    }
  } else if (p1 !== p2) {
    existing.priceConflict = 'CONFLICTING_OBSERVED_PRICES';
    existing.unitPriceUsd = null;
    existing.extendedPriceUsd = null;
  } else {
    existing.unitPriceUsd = p1;
    existing.extendedPriceUsd = existing.unitPriceUsd * existing.quantity;
  }
}

function _mergeParsedItemIntoMap(item, itemMap, currentMultiplier, currentCluster) {
  const isPerSetRow = Boolean(currentCluster?.fromTabularSetBanner);
  if (!isPerSetRow && isGlobalItem(item, currentMultiplier)) item.quantityScope = 'global';
  if (!item.configName && currentCluster?.name) item.configName = currentCluster.name;
  if (currentCluster?.isSpareSection && (!item.quantityScope || item.quantityScope === 'configuration')) {
    item.quantityScope = 'spare';
    item.isSpareAllocation = true;
  }
  const totalQty = item.quantity * (item.quantityScope === 'global' ? 1 : currentMultiplier);
  const configurationId = item.configurationId || (currentCluster ? `configuration-${currentCluster.configIndex}` : undefined);
  const itemKey = JSON.stringify([
    configurationId, item.configName, item.parentId, item.subParentId, item.quantityScope,
    item.optionId ? `${item.sku}#${item.optionId}` : item.sku
  ]);
  if (currentCluster) {
    currentCluster.items.push({ ...item });
  }
  if (itemMap.has(itemKey)) {
    const existing = itemMap.get(itemKey);
    if (item.lifecycleStatus && !classifyLifecycleState(existing.lifecycleStatus).isBlockedForProduction) {
      existing.lifecycleStatus = item.lifecycleStatus;
    }
    _updateExistingItemPricing(existing, item, totalQty);
  } else {
    const isKnown = _isPriceKnown(item.unitPriceUsd, item.isConfirmedZeroPrice);
    const finalUnitPrice = isKnown ? item.unitPriceUsd : null;
    itemMap.set(itemKey, {
      ...item,
      sku: item.sku,
      configurationId,
      quantityBasis: item.quantityBasis || 'total',
      description: item.description,
      quantity: totalQty,
      unitPriceUsd: finalUnitPrice,
      isConfirmedZeroPrice: item.isConfirmedZeroPrice || false,
      extendedPriceUsd: finalUnitPrice !== null ? finalUnitPrice * totalQty : null,
      isFactoryIntegrated: item.isFactoryIntegrated,
      priceObservations: [item.unitPriceUsd]
    });
  }
}

function _detectLineMultiplier(line) {
  const multMatch = line.match(/^(\d+)\s*x\b/i) || line.match(/\b(\d+)\s*x\s*(?:node|server|chassis|system|unit|quote)\b/i) || line.match(/^(?:multiplier|qty|quantity)[:=\s]*(\d+)\b/i);
  const lineSku = (line.match(HPE_SKU_EXTRACT_REGEX) || [])[1];
  if (multMatch && (!lineSku || !isValidHpeSKU(lineSku))) {
    return parseInt(multMatch[1], 10) || 1;
  }
  return null;
}

function _extractLineRows(line, delimiter, activeColumnMap) {
  if (delimiter && activeColumnMap) {
    const parts = splitStructuredRow(line, delimiter, activeColumnMap);
    if (parts.length >= 2) {
      const row = extractStructuredSkuRow(parts, activeColumnMap);
      if (row) return [row];
    }
    if (activeColumnMap.sku !== -1) return [];
  }
  if (delimiter) {
    const parts = splitStructuredRow(line, delimiter, activeColumnMap);
    const allLineSkus = (line.match(new RegExp(HPE_SKU_EXTRACT_REGEX.source, 'gi')) || [])
      .map(m => cleanBaseSKU(m)).filter(s => s && isValidHpeSKU(s));
    if (parts.length >= 2 && allLineSkus.length <= 1) {
      const row = extractStructuredSkuRow(parts, activeColumnMap);
      if (row) return [row];
    }
  }
  return extractFreeFormSkuRows(line);
}

function _captureUnmatchedTokens(line, unmatchedSkus) {
  const rawSkuTokens = (String(line).toUpperCase().match(/\b[A-Z][A-Z0-9]{3,8}(?:-[A-Z0-9]{2,4})?\b/g) || []);
  for (const rawSkuToken of rawSkuTokens) {
    const cleaned = cleanBaseSKU(rawSkuToken);
    if (cleaned && /\d/.test(cleaned) && !isValidHpeSKU(cleaned)) {
      unmatchedSkus.push({
        rawLine: line,
        rawSku: rawSkuToken,
        reason: 'NO_CATALOG_MATCH',
        confidence: 0.0
      });
      break;
    }
  }
}

function _recordClicRowStatus(clicTotals, sku, rawStatus) {
  const statusStr = String(rawStatus || '').trim();
  if (!statusStr) return;
  const lower = statusStr.toLowerCase();
  if (lower.includes('unbuildable')) {
    clicTotals.unbuildableCount += 1;
    clicTotals.unbuildableSkus.push({ sku, status: statusStr });
  } else if (lower.includes('process control')) {
    clicTotals.processControlCount += 1;
    clicTotals.processControlSkus.push({ sku, status: statusStr });
  } else if (lower.includes('error') || lower.includes('fail')) {
    clicTotals.errorCount += 1;
    clicTotals.errorSkus.push({ sku, status: statusStr });
  } else if (lower.includes('warn') || lower.includes('advisory')) {
    clicTotals.warningCount += 1;
    clicTotals.warningSkus.push({ sku, status: statusStr });
  } else if (lower === 'ok' || lower.includes('valid') || lower.includes('pass') || lower.includes('clean')) {
    clicTotals.okCount += 1;
  }
}

function _buildClicStatusSummary(hasClicStatusColumn, ucid, clicTotals) {
  const hasFailures = clicTotals.unbuildableCount > 0 || clicTotals.errorCount > 0 || clicTotals.processControlCount > 0;
  const hasValidatedEvidence = Boolean(
    hasClicStatusColumn &&
    !hasFailures &&
    (clicTotals.warningCount > 0 || clicTotals.okCount > 0)
  );
  let status = 'PORTAL VALIDATION PENDING';
  if (hasClicStatusColumn && hasFailures) {
    status = 'PORTAL_VALIDATION_FAILED';
  } else if (hasValidatedEvidence) {
    status = clicTotals.warningCount > 0 ? 'PORTAL_VALIDATED_WITH_WARNINGS' : 'PORTAL_VALIDATED';
  }
  return {
    hasClicStatusColumn: Boolean(hasClicStatusColumn),
    ucid: ucid || null,
    unbuildableCount: clicTotals.unbuildableCount,
    errorCount: clicTotals.errorCount,
    processControlCount: clicTotals.processControlCount,
    warningCount: clicTotals.warningCount,
    okCount: clicTotals.okCount,
    warningSkus: clicTotals.warningSkus,
    errorSkus: clicTotals.errorSkus,
    unbuildableSkus: clicTotals.unbuildableSkus,
    processControlSkus: clicTotals.processControlSkus,
    portalValidatedFromBom: hasValidatedEvidence,
    status
  };
}

function _createParseSkuState() {
  return {
    itemMap: new Map(),
    currentMultiplier: 1,
    activeColumnMap: null,
    ocrError: null,
    ocrNotice: null,
    ucid: null,
    hasClicStatusColumn: false,
    clicTotals: {
      warningCount: 0, errorCount: 0, unbuildableCount: 0, processControlCount: 0, okCount: 0,
      warningSkus: [], errorSkus: [], unbuildableSkus: [], processControlSkus: []
    },
    clusters: [],
    currentCluster: null,
    unresolvedRequirements: [],
    unmatchedSkus: []
  };
}

function _detectLineDelimiter(line) {
  if (line.includes('\t')) return '\t';
  if (line.includes(',')) return ',';
  if (line.includes('|')) return '|';
  if (line.includes(';')) return ';';
  return null;
}

function _applyExtractedLineItems(extractedRows, state) {
  for (const item of extractedRows) {
    if (item.setMultiplier && Number.isSafeInteger(item.setMultiplier) && item.setMultiplier > 0) {
      state.currentMultiplier = item.setMultiplier;
      if (state.currentCluster) state.currentCluster.multiplier = state.currentMultiplier;
    }
    _recordClicRowStatus(state.clicTotals, item.sku, item.clicStatus);
    _mergeParsedItemIntoMap(item, state.itemMap, state.currentMultiplier, state.currentCluster);
  }
}

function _flushCurrentCluster(state, nextCluster = null, nextMult = 1) {
  if (state.currentCluster && state.currentCluster.items.length > 0) {
    state.clusters.push(state.currentCluster);
  }
  state.currentCluster = nextCluster;
  state.currentMultiplier = nextMult;
}

function _handleBannerOrHeaderLine(line, delimiter, parts, state) {
  const clusterBanner = detectSectionBanner(line);
  if (clusterBanner) {
    state.inSummarySection = false;
    const nextMult = clusterBanner.hasExplicitMultiplier ? clusterBanner.multiplier : 1;
    _flushCurrentCluster(state, { configIndex: clusterBanner.configIndex, multiplier: nextMult, name: clusterBanner.name, items: [] }, nextMult);
    return true;
  }
  if (parts && isSummaryOnlyHeader(parts)) {
    _flushCurrentCluster(state, null, 1);
    state.activeColumnMap = null;
    state.inSummarySection = true;
    return true;
  }
  const headerMap = delimiter ? detectHeaderColumnMap(line, delimiter) : null;
  if (headerMap) {
    state.inSummarySection = false;
    if (state.currentCluster && state.currentCluster.items.length > 0) _flushCurrentCluster(state, null, 1);
    state.activeColumnMap = headerMap;
    if (headerMap.clicStatus !== undefined && headerMap.clicStatus !== -1) state.hasClicStatusColumn = true;
    return true;
  }
  if (state.inSummarySection) return true;
  const tabBanner = parts && state.activeColumnMap ? detectTabularSectionBanner(parts, state.activeColumnMap) : null;
  if (tabBanner) {
    const nextMult = tabBanner.hasExplicitMultiplier ? tabBanner.multiplier : 1;
    _flushCurrentCluster(state, { ...tabBanner, multiplier: nextMult, items: [] }, nextMult);
    return true;
  }
  return false;
}

function _processParsedLine(line, state) {
  if (!state.ucid) {
    const ucidMatch = line.match(/\bUCID:\s*([A-Z0-9-]+)/i);
    if (ucidMatch) state.ucid = ucidMatch[1].trim();
  }
  if (line.startsWith('[OCR_ERROR]')) { state.ocrError = line.replace('[OCR_ERROR]', '').trim(); return; }
  if (line.startsWith('[OCR_NOTICE]')) { state.ocrNotice = line.replace('[OCR_NOTICE]', '').trim(); return; }
  if (isMetadataOrDisclaimerLine(line.toLowerCase())) return;

  const delimiter = _detectLineDelimiter(line);
  const parts = delimiter ? splitStructuredRow(line, delimiter, state.activeColumnMap) : null;
  if (_handleBannerOrHeaderLine(line, delimiter, parts, state)) return;

  const detectedMult = _detectLineMultiplier(line);
  if (detectedMult !== null) {
    state.currentMultiplier = detectedMult;
    if (state.currentCluster) state.currentCluster.multiplier = state.currentMultiplier;
    return;
  }

  const extractedRows = _extractLineRows(line, delimiter, state.activeColumnMap);
  if (extractedRows.length === 0) {
    if (REQUIREMENT_SIGNAL_PATTERN.test(line)) {
      state.unresolvedRequirements.push({ line, suspectedPartTokens: extractSuspectedPartTokens(line), reason: 'NO_VALID_CATALOG_PART_PARSED' });
    }
    _captureUnmatchedTokens(line, state.unmatchedSkus);
    return;
  }
  _applyExtractedLineItems(extractedRows, state);
}

function parseSkuLines(lines) {
  const state = _createParseSkuState();
  for (const rawLine of lines) {
    const line = String(rawLine || '').trim();
    if (line) _processParsedLine(line, state);
  }
  if (state.currentCluster && state.currentCluster.items.length > 0) {
    state.clusters.push(state.currentCluster);
  }
  return {
    items: Array.from(state.itemMap.values()),
    multiplier: state.currentMultiplier,
    clusters: state.clusters,
    ocrError: state.ocrError,
    ocrNotice: state.ocrNotice,
    unresolvedRequirements: state.unresolvedRequirements,
    unmatchedSkus: state.unmatchedSkus,
    clicStatusSummary: _buildClicStatusSummary(state.hasClicStatusColumn, state.ucid, state.clicTotals)
  };
}

module.exports = {
  parseSkuLines,
  extractSuspectedPartTokens,
  isValidCandidateSku,
  detectHeaderColumnMap,
  isNonBomSheet,
  isBomSheet,
  NON_BOM_KEYWORDS,
  BOM_KEYWORDS
};
