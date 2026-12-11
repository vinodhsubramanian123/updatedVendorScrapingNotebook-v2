'use strict';

const crypto = require('node:crypto');
const { resolveManifestForKey } = require('../rules/product_manifest_loader.js');
const { isBaseChassis } = require('../catalog/product_meta.js');
const { outputQuantities } = require('./configuration_context.js');
const { deliveryFingerprint } = require('./solution_evidence.js');
const { normalizeSku, parsePortalBom, serializeManifest } = require('./portal_receipt.js');

function clicError(code, message, status = 409, details) {
  return Object.assign(new Error(message), { code, status, details });
}

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function exactBaseSku(evaluation, candidate, profile, rows) {
  const explicit = normalizeSku(candidate.baseSku || evaluation.baseSku || evaluation.baseChassis?.sku);
  const aliases = new Set((profile.skuAliases || []).map(normalizeSku));
  const candidates = rows.filter(row => aliases.has(row.sku) || isBaseChassis(row.description) || /^chassis base$/i.test(row.category));
  const found = explicit ? candidates.filter(row => row.sku === explicit) : candidates;
  if (new Set(found.map(row => row.sku)).size !== 1 || candidates.some(row => row.sku !== found[0]?.sku)) {
    throw clicError('CLIC_BASE_SKU_UNRESOLVED', 'The saved rank must identify exactly one HPE base chassis SKU.');
  }
  return found[0].sku;
}

function candidateSelectors(evaluation, candidate, localId, owner) {
  const selectors = {
    ...evaluation.selectors, ...evaluation.selectorsByConfiguration?.[localId],
    ...evaluation.selectorsByConfiguration?.[owner], ...candidate.selectors
  };
  for (const [key, value] of Object.entries(selectors)) {
    if (!key.trim() || !(['string', 'boolean'].includes(typeof value) || Number.isFinite(value))) {
      throw clicError('CLIC_SELECTOR_UNVERIFIED', 'The saved candidate contains a selector that cannot be read back exactly.');
    }
  }
  return selectors;
}

function assertSingleOwner(evaluation, candidate, items) {
  const owners = new Set([candidate.configurationName, evaluation.candidateReference?.configurationName,
    ...items.map(row => row.configurationName || row.configName)].filter(Boolean));
  const ids = new Set([candidate.configurationId, ...items.map(row => row.configurationId)].filter(Boolean));
  if (owners.size > 1 || ids.size > 1 || evaluation.clusters?.length > 1 ||
      items.some(row => row.ownerId || row.parentId || row.subParentId || (row.quantityScope === 'global' && !row.configurationName && !row.configName))) {
    throw clicError('CLIC_MULTIPLE_OWNERS_UNSUPPORTED', 'Live validation currently supports one owning configuration. This candidate requires a scoped multi-owner readback.');
  }
  return { owner: [...owners][0], localId: [...ids][0] };
}

function buildSavedClicCandidate({ runId, rank, evaluation, candidate }) {
  const profile = resolveManifestForKey(evaluation.chassis || evaluation.conflictGraph?.chassisInfo?.id);
  if (profile?.vendor !== 'HPE') throw clicError('CLIC_PRODUCT_UNSUPPORTED', 'Select a saved evaluation for a registered HPE product.');
  if (candidate.physicalMathClean !== true) {
    throw clicError('CLIC_CANDIDATE_NOT_BUILDABLE', 'The saved rank must pass its local physical checks before final CLIC validation.');
  }
  const items = candidate.skuPartsList || candidate.skuList;
  if (!Array.isArray(items) || !items.length) throw clicError('CANDIDATE_EMPTY', 'The saved rank has no candidate BOM items.');
  const { owner, localId } = assertSingleOwner(evaluation, candidate, items);
  const serverCount = candidate.clusterSizing?.serverCount ?? candidate.serverCount ??
    evaluation.clusterSizing?.serverCount ?? evaluation.serverCount ?? evaluation.multiplier ?? 1;
  const rows = items.map(item => {
    serializeManifest([item]);
    const portalSku = String(item.sku || item['Product #']).trim();
    return { sku: normalizeSku(portalSku), portalSku, quantity: outputQuantities(item, serverCount).totalQty,
      description: item.description || '', category: item.category || '' };
  });
  const baseSku = exactBaseSku(evaluation, candidate, profile, rows);
  const evaluationSha256 = deliveryFingerprint(evaluation);
  const manifestSha256 = sha256(serializeManifest(rows));
  const configurationName = owner || `Presales-${sha256(JSON.stringify([runId, rank, evaluationSha256])).slice(0, 12)}`;
  const selectors = candidateSelectors(evaluation, candidate, localId, configurationName);
  const savedUcid = /^\d{6,20}(?:-\d{1,6})?$/.test(localId) ? String(localId) : null;
  return { runId, rank, chassis: profile.productId, baseSku, configurationName, savedUcid, selectors, rows, serverCount, evaluationSha256, manifestSha256 };
}

function parseUcid(value) {
  const ucid = typeof value === 'string' ? value.trim() : '';
  if (!/^\d{6,20}(?:-\d{1,6})?$/.test(ucid)) throw clicError('CLIC_UCID_REQUIRED', 'Enter the saved numeric OCA UCID shown in the target configuration.', 400);
  return ucid;
}

function verifyExactPortalReadback(candidate, ucid, capture) {
  if (capture?.ucid !== ucid || (candidate.savedUcid && candidate.savedUcid !== ucid)) {
    throw clicError('CLIC_UCID_MISMATCH', 'Open the requested saved UCID in OCA before continuing.');
  }
  if (capture.partial || /partial BOM/i.test(capture.text || '')) throw clicError('CLIC_READBACK_INCOMPLETE', 'Open the complete BOM view in OCA.');
  const native = parsePortalBom(capture);
  const expected = serializeManifest(candidate.rows);
  const foldFactoryCompanions = Boolean(native && serializeManifest(native.rows) !== expected);
  const parsed = foldFactoryCompanions ? parsePortalBom(capture, { foldFactoryCompanions }) : native;
  if (!parsed) throw clicError('CLIC_READBACK_INCOMPLETE', 'OCA did not show a complete, price-reconciled BOM with one owner.');
  const got = serializeManifest(parsed.rows);
  if (got !== expected || parsed.rows.some(row => row.configurationName !== candidate.configurationName)) {
    throw clicError('ERR_MANIFEST_READBACK_MISMATCH', 'OCA part numbers, extended quantities or the configuration owner differ from the saved rank.', 409,
      { expected: sha256(serializeManifest(candidate.rows)), observed: sha256(got), expectedOwner: candidate.configurationName, observedOwner: parsed.rows[0].configurationName });
  }
  const seen = capture.selectors || {};
  const expectedKeys = Object.keys(candidate.selectors);
  if (Object.keys(seen).length !== expectedKeys.length || expectedKeys.some(key => seen[key] !== candidate.selectors[key])) {
    throw clicError('CLIC_SELECTOR_READBACK_MISMATCH', 'OCA did not show every saved selector with the expected value.');
  }
  return { chassis: candidate.chassis, baseSku: candidate.baseSku, configurationName: candidate.configurationName,
    configurationId: ucid, selectors: seen, nativeRowsSha256: parsed.nativeRowsSha256, foldFactoryCompanions };
}

module.exports = { buildSavedClicCandidate, verifyExactPortalReadback, parseUcid, clicError };
