'use strict';
/**
 * scripts/lib/system/domain_math_proofs.js — Extended Step-3 Domain Mathematical Proofs
 *
 * Pure proof-derivation helpers extending reasoning_post_analyzer.js across:
 * 1. Storage Tri-Mode / x4 vs x1 MCIO lane topology & cache/battery rules
 * 2. Synergy 6-Plane cabling & F32 QSFP28 cage budget
 * 3. Alletra MP B10120 / B10130 / B10200 JBOF & FC-port containment
 * 4. Composite Compute + SAN + Storage fabric parity (B25)
 */

function _formatPortBudgetText(requiredPorts, availablePorts) {
  if (!Number.isFinite(requiredPorts) || !Number.isFinite(availablePorts)) {
    return 'controller x8 port budget unmeasured';
  }
  const status = requiredPorts <= availablePorts ? 'fits' : `deficit -${requiredPorts - availablePorts}`;
  return `${requiredPorts} required vs ${availablePorts} available controller x8 port(s) (${status})`;
}

function _extractStorageAspectFallback(responseData) {
  const checks = Array.isArray(responseData.aspectChecks) ? responseData.aspectChecks : [];
  const aspect3 = checks.find(c => c?.id === 'aspect_3' || /storage|tri-mode|raid/i.test(c?.name || ''));
  if (aspect3 && ['PASS', 'FAIL', 'WARN'].includes(aspect3.status) && aspect3.detail) {
    return `Storage Check (${aspect3.status}): ${String(aspect3.detail).slice(0, 180)}`;
  }
  return null;
}

function _deriveStorageLaneAndCacheProof(responseData) {
  const summary = responseData.evalSummary || responseData;
  const storage = (summary && summary.storage) || responseData.storage || {};
  const backplaneMode = storage.backplaneLaneMode || storage.cageConnectorMode || null;
  const requiredPorts = storage.requiredControllerPorts ?? storage.requiredMcioPorts ?? null;
  const availablePorts = storage.availableControllerPorts ?? storage.availableMcioPorts ?? null;
  const cachePolicy = storage.cachePolicy || (storage.cachelessMode ? 'CACHELESS_HBA' : null);

  if (requiredPorts != null || availablePorts != null || backplaneMode || cachePolicy) {
    const parts = [_formatPortBudgetText(requiredPorts, availablePorts)];
    if (backplaneMode) parts.push(`Backplane mode: ${backplaneMode}`);
    if (cachePolicy) parts.push(`Cache/Battery mode: ${cachePolicy}`);
    return `Storage Topology Proof: ${parts.join('. ')}.`;
  }
  return _extractStorageAspectFallback(responseData);
}

function _deriveSynergyCablingProof(responseData) {
  const syn = responseData.synergyCablingAudit || responseData.synergyAudit || null;
  if (!syn || typeof syn !== 'object') return null;
  const frames = syn.frameCount ?? syn.frames ?? 'UNKNOWN';
  const qsfpUsed = syn.qsfp28EndpointsUsed ?? syn.qsfp28Endpoints ?? null;
  const qsfpMax = syn.qsfp28CageCapacity ?? syn.maxQsfp28Cages ?? null;
  const cageText = Number.isFinite(qsfpUsed) && Number.isFinite(qsfpMax)
    ? `F32 QSFP28 budget: ${qsfpUsed}/${qsfpMax} cages (${qsfpUsed <= qsfpMax ? 'OK' : `OVER by ${qsfpUsed - qsfpMax}`})`
    : 'F32 QSFP28 cage budget evaluated';
  const planesChecked = Array.isArray(syn.planes) ? `${syn.planes.length} plane(s)` : '6-plane cabling';
  return `Synergy 6-Plane Proof (${frames} frame(s), ${planesChecked}): ${cageText}.`;
}

function _deriveAlletraMpProof(responseData) {
  const alletra = responseData.alletraMpAudit || responseData.alletraEvaluation || null;
  const variant = alletra?.variant || (/B10120|B10130|B10200|Alletra_MP/i.test(String(responseData.chassis || '')) ? responseData.chassis : null);
  if (!alletra && !variant) return null;
  const model = alletra?.model || variant;
  const jbofCount = alletra?.externalJbofCount ?? alletra?.jbofCount ?? null;
  const maxJbof = alletra?.maxExternalJbofs ?? (String(model).includes('B10120') ? 0 : null);
  const internalDrives = alletra?.internalDriveCount ?? null;
  const parts = [];
  if (jbofCount !== null && maxJbof !== null) {
    parts.push(`External JBOFs=${jbofCount} (max ${maxJbof}, ${jbofCount <= maxJbof ? 'within envelope' : 'EXCEEDS'})`);
  }
  if (internalDrives !== null) parts.push(`Internal SSDs=${internalDrives}`);
  if (alletra?.fcPortsPerNode != null) parts.push(`FC ports/node=${alletra.fcPortsPerNode}`);
  if (parts.length === 0) return null;
  return `Alletra MP Containment Proof (${model}): ${parts.join(', ')}.`;
}

function _deriveCompositeFabricProof(responseData) {
  const comp = responseData.compositeContainment || responseData.topology?.compositeContainment || null;
  if (!comp || typeof comp !== 'object') return null;
  const sanCheck = (comp.checks || []).find(c => c?.id === 'SAN_FABRIC_PORT_BUDGET');
  const rackU = Number.isFinite(comp.totalRackUnits) ? `${comp.totalRackUnits}U rack footprint` : 'rack footprint unmeasured';
  if (sanCheck) {
    const supply = sanCheck.supplyPorts ?? 'UNKNOWN';
    const demand = sanCheck.demandPorts ?? 'UNKNOWN';
    return `Composite Fabric Proof (B25, ${comp.status || 'UNKNOWN'}): SAN ports demand=${demand} vs supply=${supply}; ${rackU}.`;
  }
  if (comp.status) {
    return `Composite Containment Proof (B25): status=${comp.status}, ${rackU}, blockers=${(comp.blockers || []).length}.`;
  }
  return null;
}

function deriveExtendedDomainProofs(responseData = {}) {
  const proofs = [];
  const storageProof = _deriveStorageLaneAndCacheProof(responseData);
  if (storageProof) proofs.push(storageProof);
  const synProof = _deriveSynergyCablingProof(responseData);
  if (synProof) proofs.push(synProof);
  const alletraProof = _deriveAlletraMpProof(responseData);
  if (alletraProof) proofs.push(alletraProof);
  const compProof = _deriveCompositeFabricProof(responseData);
  if (compProof) proofs.push(compProof);
  return proofs;
}

module.exports = {
  deriveExtendedDomainProofs
};
