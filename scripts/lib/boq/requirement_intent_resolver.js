'use strict';

/**
 * Requirement-led catalog resolution.
 *
 * Part-number similarity is deliberately a tie-breaker only. A candidate must
 * first agree with the role inferred from the complete customer requirement.
 * Low-confidence candidates are returned for HITL review and are never applied.
 */

const { cleanBaseSKU, buildCatalogSkuIndex, classifyLifecycleState } = require('../catalog/sku.js');
const { classifyComponentRole } = require('../catalog/product_meta.js');
const { extractBudgetConstraint } = require('./requirements/typed_values.js');
const { extractRequirementRecords } = require('./requirements/requirement_records.js');

const ROLE_PATTERNS = [
  ['Base Chassis', /\b(?:server|chassis|cto|configure.to.order|dl\d{3}a?|alletra|synergy)\b/i],
  ['Processor', /\b(?:processors?|cpus?|xeon|epyc|cores?)\b/i],
  ['Memory', /\b(?:memory|ram|dimm|rdimm|ddr[45])\b/i],
  ['GPU / Accelerator', /\b(?:gpu|accelerator|nvidia|l40s|a100|h100|h200|a16|a30|a40)\b/i],
  ['Drive Cage / Drive', /\b(?:drives?|drive\s+cage|ssd|hdd|nvme|sas\s+drive|sata\s+drive)\b/i],
  ['Storage Controller', /\b(?:storage controller|raid|smart array|megaraid|trimode|tri-mode|mr\d|sr\d)\b/i],
  ['Fibre Channel HBA', /\b(?:fibre channel|fiber channel|fc hba|host bus adapter)\b/i],
  ['Network Adapter', /\b(?:network(?:ing)?|ethernet|nic|ocp|infiniband|base-t)\b/i],
  ['PCIe Riser', /\b(?:riser|pcie slots?|expansion slots?)\b/i],
  ['Power Supply', /\b(?:power supply|psu|titanium|platinum|\d{3,4}w)\b/i]
];

const STOP_WORDS = new Set(['hpe', 'for', 'the', 'and', 'with', 'kit', 'option', 'required', 'require', 'need', 'needs', 'want', 'fio', 'factory', 'integrated']);

function withoutPartNumbers(text) {
  return String(text || '').replace(/\b[A-Z0-9]{3,8}-[A-Z0-9]{3,4}\b/gi, ' ');
}

function rolesFromText(text) {
  return ROLE_PATTERNS.filter(([, pattern]) => pattern.test(text || '')).map(([role]) => role);
}

function tokenize(text) {
  return new Set(withoutPartNumbers(text).toLowerCase().match(/[a-z0-9]+(?:\.[0-9]+)?/g)?.filter(t => t.length > 1 && !STOP_WORDS.has(t)) || []);
}

function numericTokens(text) {
  return new Set(withoutPartNumbers(text).toLowerCase().match(/\d+(?:\.\d+)?(?:gb|tb|ghz|w|gbe|gb)?/g) || []);
}

function jaccard(left, right) {
  if (!left.size || !right.size) return 0;
  let intersection = 0;
  for (const value of left) if (right.has(value)) intersection += 1;
  return intersection / (left.size + right.size - intersection);
}

function levenshtein(left, right) {
  const a = String(left || '');
  const b = String(right || '');
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = old;
    }
  }
  return row[b.length];
}

function skuSimilarity(left, right) {
  const a = cleanBaseSKU(left).toUpperCase();
  const b = cleanBaseSKU(right).toUpperCase();
  if (!a || !b) return 0;
  return 1 - (levenshtein(a, b) / Math.max(a.length, b.length));
}

function _parseCandidateListPrice(skuData) {
  const p = skuData?.listPrice ?? skuData?.['Unit Price (USD)'];
  return (p !== null && p !== undefined && p !== '' && Number.isFinite(Number(p))) ? Number(p) : null;
}

function _parseLeadTimeDaysValue(rawLeadDays) {
  return (rawLeadDays !== '' && rawLeadDays !== null && Number.isFinite(Number(rawLeadDays)))
    ? Number(rawLeadDays)
    : null;
}

function _buildFlattenedCandidate(skuData, entry) {
  const sku = cleanBaseSKU(skuData['Product #'] || skuData.sku);
  const description = skuData.Description || skuData.description || '';
  if (!sku || !description) return null;
  const declaredRole = skuData['Component Role'] || '';
  const descriptionRole = classifyComponentRole('', description);
  const role = descriptionRole !== 'Option Component' ? descriptionRole : (declaredRole || classifyComponentRole(entry.parentCategory, description));
  return {
    sku,
    description,
    role,
    declaredRole,
    categoryConflict: Boolean(declaredRole && descriptionRole !== 'Option Component' && declaredRole !== descriptionRole),
    parentCategory: entry.parentCategory || '',
    subCategory: entry.subCategory || '',
    lifecycleStatus: skuData['Lifecycle Status'] || skuData.lifecycleStatus || skuData.Status || '',
    vendorSupplyStatus: skuData.vendorSupplyStatus,
    diffStatus: skuData['Diff Status'] || skuData.diffStatus || '',
    listPrice: _parseCandidateListPrice(skuData),
    hpeRecommended: skuData['HPE Recommended'] || skuData.hpeRecommended || '',
    leadTime: skuData['Lead Time'] || skuData.leadTime || '',
    leadTimeDays: _parseLeadTimeDaysValue(skuData.leadTimeDays),
    vendorAttributes: skuData.vendorAttributes || {}
  };
}

function flattenCatalog(catalogData) {
  const candidates = [];
  for (const entry of catalogData?.entries || []) {
    for (const skuData of entry.skus || []) {
      const candidate = _buildFlattenedCandidate(skuData, entry);
      if (candidate) candidates.push(candidate);
    }
  }
  return candidates;
}

function inferExpectedRole(line, requirementRoles, coveredRoles) {
  const direct = rolesFromText(line);
  if (direct.length === 1) return { role: direct[0], certainty: 1, source: 'LINE_REQUIREMENT' };
  if (direct.length > 1) return { role: direct[0], certainty: 0.7, source: 'AMBIGUOUS_LINE_REQUIREMENT', alternatives: direct.slice(1) };
  const missing = requirementRoles.filter(role => !coveredRoles.has(role));
  if (missing.length === 1) return { role: missing[0], certainty: 0.82, source: 'WHOLE_BOQ_MISSING_CATEGORY' };
  return { role: null, certainty: 0, source: 'CATEGORY_UNRESOLVED', alternatives: missing };
}

function _computeLeadTimeDaysAndBoost(candidate, line) {
  let days = candidate.leadTimeDays;
  const lt = String(candidate.leadTime || candidate.vendorAttributes?.leadTime || '').toLowerCase();
  if (days === null && lt && !/unpublished|unknown|n\/a/i.test(lt)) {
    const m = lt.match(/(\d+)/);
    if (m) days = Number(m[1]);
  }
  const wantsFast = /\b(?:short(?:est)?\s*lead\s*time|fast(?:est)?\s*delivery|immediate|quick)\b/i.test(line);
  let boost = 0;
  if (days !== null && Number.isFinite(days)) {
    if (days <= 7) boost = wantsFast ? 0.08 : 0.03;
    else if (days <= 14) boost = wantsFast ? 0.05 : 0.015;
    else if (days >= 45) boost = -0.04;
  } else if (wantsFast && (lt.includes('short') || lt.includes('stock') || lt.includes('standard') || lt.includes('fast'))) {
    boost = 0.05;
  }
  return { days, boost };
}

function scoreCandidate(candidate, line, suspectedSku, roleInference) {
  if (!roleInference.role || candidate.role !== roleInference.role) return null;
  const lc = classifyLifecycleState(candidate.lifecycleStatus, candidate.diffStatus, candidate.sku, candidate.description, candidate.vendorSupplyStatus);
  if (lc.isBlockedForProduction || lc.isConstrainedSupply) return null;

  const words = jaccard(tokenize(line), tokenize(candidate.description));
  const requestedNumbers = numericTokens(line);
  const candidateNumbers = numericTokens(candidate.description);
  const numeric = requestedNumbers.size ? jaccard(requestedNumbers, candidateNumbers) : 0.5;
  const sku = suspectedSku ? skuSimilarity(suspectedSku, candidate.sku) : 0;
  const lifecyclePenalty = lc.isClearanceOrRestricted ? 0.15 : 0;

  let recommendationBoost = 0;
  if (/\b(?:recommended|hpe\s*recommended|hpe-recommended)\b/i.test(line)) {
    if (candidate.hpeRecommended === 'Yes' || candidate.vendorAttributes?.hpeRecommended === 'Yes') {
      recommendationBoost = 0.15;
    }
  }

  let workloadBoost = 0;
  if (/\bread\s*intensive\b|\bri\b/i.test(line) && /\bread\s*intensive\b|\bri\b/i.test(candidate.description)) {
    workloadBoost = 0.1;
  } else if (/\bmixed\s*use\b|\bmu\b/i.test(line) && /\bmixed\s*use\b|\bmu\b/i.test(candidate.description)) {
    workloadBoost = 0.1;
  } else if (/\bwrite\s*intensive\b|\bwi\b/i.test(line) && /\bwrite\s*intensive\b|\bwi\b/i.test(candidate.description)) {
    workloadBoost = 0.1;
  }

  const { days: parsedLeadDays, boost: leadTimeBoost } = _computeLeadTimeDaysAndBoost(candidate, line);

  const score = Math.max(0, Math.min(1,
    (0.42 * roleInference.certainty) + (0.33 * words) + (0.2 * numeric) + (0.05 * sku) + recommendationBoost + workloadBoost + leadTimeBoost - lifecyclePenalty
  ));
  return {
    ...candidate,
    leadTimeDays: parsedLeadDays,
    lifecycleClass: lc.canonicalStatus,
    score: Number(score.toFixed(4)),
    scoreBreakdown: { category: roleInference.certainty, semantic: words, numeric, skuTieBreak: sku, recommendationBoost, workloadBoost, leadTimeBoost, lifecyclePenalty }
  };
}

function extractRequirementIntent(rawLines, options = {}) {
  const lines = (rawLines || []).map(line => String(line || '').trim()).filter(Boolean);
  const coverLines = (options.coverNoteRecords || []).map(c => String(c?.text || '').trim()).filter(Boolean);
  const text = [...coverLines, ...lines].join('\n');
  const requestedRoles = Array.from(new Set(rolesFromText(text)));
  const budgetConstraint = extractBudgetConstraint(text);
  return {
    requestedRoles,
    budgetUsd: budgetConstraint ? budgetConstraint.budgetUsd : null,
    hasBaseProductSignal: rolesFromText(text).includes('Base Chassis'),
    rawLineCount: lines.length
  };
}

function _collectCoveredRolesAndUnknownItems(items, skuIndex) {
  const coveredRoles = new Set();
  const unknownItems = [];
  for (const item of items) {
    const catalogItem = skuIndex.get(cleanBaseSKU(item.sku));
    if (!catalogItem) {
      unknownItems.push(item);
      continue;
    }
    const desc = catalogItem.skuData?.Description || catalogItem.skuData?.description || item.description || '';
    coveredRoles.add(catalogItem.skuData?.['Component Role'] || classifyComponentRole('', desc));
  }
  return { coveredRoles, unknownItems };
}

function _resolveTargetService(target, vendorQualifiedServices, suspectedSku) {
  const qualified = vendorQualifiedServices.some(
    row => row.sku === target.sourceItem.sku && Number(row.quantity) === Number(target.sourceItem.quantity)
  );
  return {
    input: target.line,
    suspectedSku,
    expectedRole: 'Support / Service',
    candidates: [],
    confidence: qualified ? 1 : 0,
    status: qualified ? 'AUTO_RESOLVED' : 'SERVICE_QUALIFICATION_PENDING',
    evidenceSource: qualified ? 'EXACT_PRODUCT_LIVE_SERVICE_RECEIPT' : null,
    appliedSku: null,
    sourceItem: target.sourceItem
  };
}

function _findAvailabilityTradeoff(ranked) {
  const best = ranked[0];
  if (!best || !Number.isFinite(best.leadTimeDays) || best.leadTimeDays < 21) return null;
  const better = ranked.slice(1).find(alt =>
    Number.isFinite(alt.leadTimeDays) &&
    alt.leadTimeDays <= best.leadTimeDays - 14 &&
    alt.score >= best.score - 0.08
  );
  if (!better) return null;
  return {
    recommendedSku: best.sku,
    recommendedLeadTimeDays: best.leadTimeDays,
    fasterAlternativeSku: better.sku,
    fasterAlternativeDescription: better.description,
    fasterAlternativeLeadTimeDays: better.leadTimeDays,
    daysSaved: best.leadTimeDays - better.leadTimeDays,
    scoreDelta: Number((best.score - better.score).toFixed(4)),
    rationale: `Close match ${better.sku} delivers in ${better.leadTimeDays}d vs ${best.leadTimeDays}d for ${best.sku} (saves ${best.leadTimeDays - better.leadTimeDays} days).`
  };
}

function _resolveTargetHardware(target, candidates, suspectedSku, intent, coveredRoles, productConfirmed) {
  const roleInference = inferExpectedRole(target.line, intent.requestedRoles, coveredRoles);
  const ranked = candidates
    .map(candidate => scoreCandidate(candidate, target.line, suspectedSku, roleInference))
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const best = ranked[0] || null;
  const margin = best ? best.score - (ranked[1]?.score || 0) : 0;
  const isActiveBest = best?.lifecycleClass === 'ACTIVE' || !best?.lifecycleClass;
  const autoApply = Boolean(productConfirmed && best && isActiveBest && best.score >= 0.9 && margin >= 0.08 && roleInference.certainty >= 0.9);
  const availabilityAlternative = _findAvailabilityTradeoff(ranked);
  return {
    input: target.line,
    suspectedSku: suspectedSku || null,
    expectedRole: roleInference.role,
    categoryInference: roleInference,
    candidates: ranked,
    availabilityAlternative,
    confidence: best?.score || 0,
    margin: Number(margin.toFixed(4)),
    status: autoApply ? 'AUTO_RESOLVED' : 'NEEDS_HUMAN_CLARIFICATION',
    appliedSku: autoApply ? best.sku : null,
    sourceItem: target.sourceItem || null
  };
}

function _resolveTargets(targets, candidates, vendorQualifiedServices, intent, coveredRoles, productConfirmed) {
  return targets.map(target => {
    const suspectedSku = target.suspectedPartTokens?.[0] || target.sourceItem?.sku || '';
    if (target.sourceItem && /\b(service|support|svc|inst(?:all(?:ation)?)?)\b/i.test(target.sourceItem.description || '')) {
      return _resolveTargetService(target, vendorQualifiedServices, suspectedSku);
    }
    return _resolveTargetHardware(target, candidates, suspectedSku, intent, coveredRoles, productConfirmed);
  });
}

function _applyResolvedReplacements(items, resolutions, coveredRoles) {
  const replacements = new Map(resolutions.filter(r => r.appliedSku && r.sourceItem).map(r => [cleanBaseSKU(r.sourceItem.sku), r]));
  for (const resolution of resolutions) {
    if (resolution.status === 'AUTO_RESOLVED' && resolution.expectedRole) coveredRoles.add(resolution.expectedRole);
  }
  return items.map(item => {
    const resolution = replacements.get(cleanBaseSKU(item.sku));
    if (!resolution) return item;
    return {
      ...item,
      sku: resolution.appliedSku,
      description: resolution.candidates[0].description,
      correctedFromSku: item.sku,
      correctionConfidence: resolution.confidence
    };
  });
}

function _buildConstructionPlan(missingRoles, candidates, completeRequirement) {
  return missingRoles.map(role => {
    const inference = { role, certainty: 1, source: 'WHOLE_BOQ_REQUESTED_CATEGORY' };
    const ranked = candidates
      .map(candidate => scoreCandidate(candidate, completeRequirement, '', inference))
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    return {
      role,
      status: ranked.length === 1 && ranked[0].score >= 0.9 ? 'UNIQUE_CANDIDATE_REQUIRES_FINAL_VALIDATION' : 'OPTIONS_REQUIRE_HUMAN_SELECTION',
      candidates: ranked
    };
  });
}

function resolveRequirementIntent({ items = [], unresolvedRequirements = [], rawLines = [], coverNoteRecords = [], filePath = null, catalogData = null, productConfirmed = false, vendorQualifiedServices = [] } = {}) {
  const intent = extractRequirementIntent(rawLines, { coverNoteRecords });
  const requirementAccounting = extractRequirementRecords({
    rawLines,
    coverNoteRecords,
    unresolvedRequirements,
    items,
    file: filePath || null
  });
  const candidates = flattenCatalog(catalogData);
  const skuIndex = buildCatalogSkuIndex(catalogData);
  const { coveredRoles, unknownItems } = _collectCoveredRolesAndUnknownItems(items, skuIndex);

  const targets = [
    ...unknownItems.map(item => ({ line: `${item.sku} ${item.description || ''}`.trim(), suspectedPartTokens: [item.sku], sourceItem: item })),
    ...unresolvedRequirements
  ];
  const resolutions = _resolveTargets(targets, candidates, vendorQualifiedServices, intent, coveredRoles, productConfirmed);
  const resolvedItems = _applyResolvedReplacements(items, resolutions, coveredRoles);

  const missingRoles = intent.requestedRoles.filter(role => !coveredRoles.has(role));
  const completeRequirement = rawLines.join(' ');
  const constructionPlan = _buildConstructionPlan(missingRoles, candidates, completeRequirement);
  const requiresHumanClarification = !productConfirmed || resolutions.some(r => r.status !== 'AUTO_RESOLVED') || (items.length === 0 && missingRoles.length > 0);
  return {
    intent,
    requirementAccounting,
    supportPolicy: require('./support_policy').resolveSupportPolicy(items),
    resolvedItems,
    resolutions,
    categoryCoverage: { coveredRoles: Array.from(coveredRoles), missingRoles },
    constructionPlan,
    constructionMode: items.length === 0 || missingRoles.length > 0,
    productConfirmed,
    requiresHumanClarification,
    learningEligible: productConfirmed && !requiresHumanClarification
  };
}

module.exports = {
  extractRequirementIntent,
  flattenCatalog,
  resolveRequirementIntent,
  rolesFromText,
  skuSimilarity
};
