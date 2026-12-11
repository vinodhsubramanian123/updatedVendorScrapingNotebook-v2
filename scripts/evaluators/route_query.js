'use strict';
/**
 * scripts/evaluators/route_query.js — Presales Unified Intent Router & Pipeline Dispatcher
 *
 * Thin modular facade orchestrating intent classification, platform resolution,
 * Presales track dispatch, acceptance gating, reasoning post-analysis, and CLI entry.
 * Domain implementations live in scripts/lib/router/*.
 */

if (require.main === module && process.argv.includes('--json')) {
  process.env.DOTENV_CONFIG_QUIET = 'true';
  process.env.DOTENV_CONFIG_DEBUG = 'false';
}

const fs = require('fs');
const path = require('path');
const { observeRouterEntry, observeActualInvocation, resolveEntryTraceId } = require('../lib/system/execution_trace_runtime.js');
const {
  OCR_IMAGE_EXTENSIONS,
  listAllCatalogs,
  getChassisCatalog,
  _resolveContextPolicy,
  _isOfflineContext,
  _compileCatalogSearch
} = require('../lib/router/platform_catalog_resolver.js');
const {
  classifyQueryIntent,
  _deriveClassificationConfidence
} = require('../lib/router/intent_classifier.js');
let {
  _handleFreeformQa,
  handleOcrQuoteIngestion,
  _handleCatalogIntelligence,
  _handlePresalesClearanceStrategy
} = require('../lib/router/catalog_and_clearance_handlers.js');
let {
  _handleRfpSizing,
  _handleBomReconciliation,
  _handleHeterogeneousTenderModernization,
  _handleCrossVendorTransformation
} = require('../lib/router/rfp_and_reconciliation_handlers.js');
let {
  _handleWorkloadDna,
  _handleValueEngineering,
  _handleLeastDeltaSynthesis,
  _handleAdversarialValidation,
  _handleContinuousLearning,
  _handleKnowledgeSync,
  _handleWorkbookGeneration,
  _handleRemarksReconciliation,
  _handleMultiClusterTender,
  _handleSolutionComparison,
  _handleHardwareEnvelopeAnalytics,
  _handleTurnkeyRackingCabling,
  _handleSelfCorrectionCounterfactual
} = require('../lib/router/specialty_track_handlers.js');

// Retained verbatim slice for tests/unit/test_ingress_cancellation.js (BOQ -> OCR boundary).
function _boqPipelineFailure(error, context) {
  const cancelled = context.signal?.aborted && Object.is(error, context.signal.reason);
  return {
    status: cancelled ? 'CANCELLED' : 'ERROR',
    error: cancelled ? 'BOQ evaluation cancelled' : (error?.message ?? String(error)),
    traceId: error?.traceId || null,
    evidenceLogPath: error?.evidenceLogPath || null
  };
}

function _resolveBoqOfflineMode(context = {}) {
  return _resolveContextPolicy(context, { defaultOffline: false }).offline;
}

function _parseInlineTextBoqItems(queryText) {
  const raw = String(queryText || '').trim();
  if (!raw) return [];
  const { parseAndConsolidateBOQDetailed } = require('../lib/boq/boq_evaluator.js');
  const parsed = parseAndConsolidateBOQDetailed(raw);
  if (Array.isArray(parsed?.items) && parsed.items.length > 0) return parsed.items;
  const { cleanBaseSKU, isValidHpeSKU } = require('../lib/catalog/sku.js');
  const found = [];
  const pairRe = /(?:(\d+)\s*(?:x|units?|qty)?\s*)?\b([A-Z0-9]{3,8}-[A-Z0-9]{3,4}|[A-Z0-9]{5,8}AAE|[HURS][A-Z0-9]{4,11})\b(?:\s*(?:x|qty[:\s]*)\s*(\d+))?/gi;
  let m;
  while ((m = pairRe.exec(raw)) !== null) {
    const sku = cleanBaseSKU(m[2]);
    if (!sku || !isValidHpeSKU(sku)) continue;
    const qty = Math.max(1, parseInt(m[1] || m[3] || '1', 10) || 1);
    found.push({ sku, quantity: qty, qty, description: sku });
  }
  return found;
}

async function _runBoqPipelineSafe(pipelineArgs, context) {
  try {
    const { runEvaluationPipeline } = require('./eval_boq.js');
    return await runEvaluationPipeline(pipelineArgs);
  } catch (pipeErr) {
    return _boqPipelineFailure(pipeErr, context);
  }
}

async function _handleBoqEvaluation(queryText, context) {
  const chassisInfo = getChassisCatalog(queryText, context);
  const policy = _resolveContextPolicy(context, { defaultOffline: false });
  if (context.filePath && OCR_IMAGE_EXTENSIONS.includes(path.extname(context.filePath).toLowerCase()) && policy.offline) {
    return {
      intent: 'BOQ_EVALUATION', status: 'OFFLINE_INPUT_REQUIRED',
      error: 'Local-only execution is active. Image and scanned PDF OCR require cloud processing. Please provide pasted text or upload CSV/XLSX.',
      remediationAction: 'Provide pasted text or upload CSV/XLSX.', isOcrProcessed: false, effectivePolicy: policy
    };
  }
  const commonArgs = {
    chassisDir: context.chassisDir || (chassisInfo?.catalogDir || undefined),
    targetSheetName: context.targetSheet || undefined,
    userPrompt: queryText,
    tenderText: context.tenderText || queryText,
    signal: context.signal, traceId: context.traceId, JSON_MODE: true, OFFLINE_MODE: policy.offline, effectivePolicy: policy
  };
  if (context.filePath && fs.existsSync(context.filePath)) return _runBoqPipelineSafe({ ...commonArgs, inputFile: context.filePath }, context);
  if (context.items && Array.isArray(context.items) && context.items.length > 0) return _runBoqPipelineSafe({ ...commonArgs, inputItems: context.items }, context);
  const inlineItems = _parseInlineTextBoqItems(queryText);
  if (inlineItems.length > 0) return _runBoqPipelineSafe({ ...commonArgs, inputItems: inlineItems }, context);
  return { message: 'BOQ evaluation requested. Please upload or specify a BOQ file path or item list.', suggestedAction: 'UPLOAD_BOQ_SPREADSHEET' };
}

async function _continueOcrDownstreamIfRequested(queryText, context, parsedItems) {
  if (context?.continueDownstream !== true || !context?.downstreamIntent) return null;
  return _dispatchIntentHandler(
    { intent: context.downstreamIntent },
    queryText,
    { ...context, items: parsedItems, filePath: undefined }
  );
}

async function _handleOcrQuoteIngestion(queryText, context) {
  return handleOcrQuoteIngestion(queryText, context, _continueOcrDownstreamIfRequested);
}

function _buildIntentDispatchTable(queryText, context, chassisInfo) {
  return {
    SOLUTION_COMPARISON: () => _handleSolutionComparison(queryText, context),
    CROSS_VENDOR_TRANSFORMATION: () => _handleCrossVendorTransformation(queryText, context),
    HETEROGENEOUS_TENDER_MODERNIZATION: () => _handleHeterogeneousTenderModernization(queryText, context),
    FREEFORM_QA: () => _handleFreeformQa(queryText, context),
    BOQ_EVALUATION: () => _handleBoqEvaluation(queryText, context),
    OCR_QUOTE_INGESTION: () => _handleOcrQuoteIngestion(queryText, context),
    CATALOG_INTELLIGENCE: () => _handleCatalogIntelligence(queryText, context),
    RFP_SIZING_TO_BOM: () => _handleRfpSizing(queryText, context, chassisInfo || undefined, require('./eval_boq.js').runEvaluationPipeline),
    BOM_RECONCILIATION: () => _handleBomReconciliation(queryText, context),
    WORKLOAD_DNA: () => _handleWorkloadDna(queryText, context),
    VALUE_ENGINEERING: () => _handleValueEngineering(queryText, context),
    LEAST_DELTA_SYNTHESIS: () => _handleLeastDeltaSynthesis(queryText, context),
    WORKBOOK_GENERATION: () => _handleWorkbookGeneration(queryText, context, _handleBoqEvaluation),
    REMARKS_RECONCILIATION: () => _handleRemarksReconciliation(queryText, context),
    MULTI_CLUSTER_TENDER: () => _handleMultiClusterTender(queryText, context),
    ADVERSARIAL_VALIDATION: () => _handleAdversarialValidation(queryText, context, require('./adversarial_agent.js')),
    CONTINUOUS_LEARNING: () => _handleContinuousLearning(queryText, context),
    KNOWLEDGE_SYNC: () => _handleKnowledgeSync(queryText, context),
    PRESALES_CLEARANCE_STRATEGY: () => _handlePresalesClearanceStrategy(queryText, context),
    HARDWARE_ENVELOPE_ANALYTICS: () => _handleHardwareEnvelopeAnalytics(queryText, context),
    TURNKEY_RACKING_CABLING: () => _handleTurnkeyRackingCabling(queryText, context),
    SELF_CORRECTION_COUNTERFACTUAL: () => _handleSelfCorrectionCounterfactual(queryText, context)
  };
}

async function _dispatchIntentHandler(classification, queryText, context, chassisInfo) {
  const table = _buildIntentDispatchTable(queryText, context, chassisInfo);
  const runner = table[classification.intent];
  if (runner) {
    return observeActualInvocation(runner.name || classification.intent, __filename, runner);
  }
  return {
    intent: classification.intent,
    skillTarget: classification.skillTarget,
    instructions: `Engage ${classification.skillTarget} to process: ${classification.rationale}`,
    promptContext: queryText
  };
}

// CP7b report-only proposal. Disabled until independently verified CP0/CP6r parity.
async function executeRoutedQuery(queryText = '', context = {}, checkpoint) {
  return observeRouterEntry(__filename, queryText, () => _executeRoutedQueryWithShadow(queryText, context, checkpoint));
}

async function _executeRoutedQueryWithShadow(queryText = '', context = {}, checkpoint) {
  const execute = (query, input) => _executeLegacyRoutedQuery(query, input, checkpoint);
  if (process.env.PRESALES_QUERY_SHADOW !== '1') return execute(queryText, context);
  let observe;
  try { observe = require('../lib/boq/presales_query_shadow.js').executeWithQueryShadow; }
  catch { return execute(queryText, context); }
  if (typeof observe !== 'function') return execute(queryText, context);
  return observe(queryText, context, execute);
}

function _resolvePlatformSelectionMemory(queryText, initialPlatform, context) {
  const platformSelectionMemory = { retrievedIds: [], usedIds: [], status: 'NOT_APPLICABLE' };
  let updatedContext = context;
  if (initialPlatform.isAmbiguous && initialPlatform.candidates?.length > 1) {
    try {
      const { retrievePlatformSelection } = require('../lib/boq/user_platform_selection_store.js');
      const memory = retrievePlatformSelection(queryText, initialPlatform.candidates, listAllCatalogs(), context);
      platformSelectionMemory.retrievedIds = memory.retrievedIds;
      platformSelectionMemory.status = memory.reason;
      if (memory.selected) {
        const selectedContext = { ...context, chassisName: memory.selected.selectedPlatform };
        const resolved = getChassisCatalog(queryText, selectedContext);
        if (!resolved.isAmbiguous && resolved.chassisKey === memory.selected.selectedPlatform) {
          updatedContext = selectedContext;
          platformSelectionMemory.usedIds = [memory.selected.id];
        }
      }
    } catch (error) {
      platformSelectionMemory.status = 'PREFERENCE_READ_FAILED';
      platformSelectionMemory.error = error.message;
    }
  }
  return { platformSelectionMemory, updatedContext };
}

function _resolveCrossVendorTargetContext(queryText, context, classification) {
  if (classification.intent !== 'CROSS_VENDOR_TRANSFORMATION' || context.chassisName || context.targetHpeChassis) {
    return context;
  }
  try {
    const { resolveCatalogQueryScope } = require('../lib/catalog/catalog_query_engine.js');
    const scoped = resolveCatalogQueryScope(queryText, listAllCatalogs());
    if (scoped?.products?.length === 1) {
      return { ...context, chassisName: scoped.products[0], targetHpeChassis: scoped.products[0], preferNamedProduct: true };
    }
  } catch (_) {}
  return { ...context, preferNamedProduct: true };
}

function _resolveRoutedPlatform(queryText, context, classification) {
  const isCatalogMultiQuery = classification.intent === 'CATALOG_INTELLIGENCE' ||
    classification.intent === 'SOLUTION_COMPARISON' ||
    classification.intent === 'HARDWARE_ENVELOPE_ANALYTICS';
  const crossVendorCtx = _resolveCrossVendorTargetContext(queryText, context, classification);
  const platformContext = classification.intent === 'RFP_SIZING_TO_BOM' ? { ...crossVendorCtx, preferNamedProduct: true } : crossVendorCtx;
  const initial = isCatalogMultiQuery ? {} : getChassisCatalog(queryText, platformContext);
  const { platformSelectionMemory, updatedContext } = _resolvePlatformSelectionMemory(queryText, initial, platformContext);
  let chassisInfoForConf = null;
  try {
    if (!isCatalogMultiQuery) {
      chassisInfoForConf = updatedContext === platformContext ? initial : getChassisCatalog(queryText, updatedContext);
    }
  } catch { chassisInfoForConf = null; }
  const unresolvedAmbiguity = ['AMBIGUOUS_QUERY', 'AMBIGUOUS_PRODUCT', 'GENERATION_MISMATCH'].includes(chassisInfoForConf?.chassisKey) ||
    classification.intent === 'AMBIGUOUS_QUERY';
  return { platformSelectionMemory, updatedContext, chassisInfoForConf, unresolvedAmbiguity };
}

function _buildAmbiguityResponse(queryText, classification, chassisInfoForConf, traceId) {
  const ambiguityDetails = {
    error: chassisInfoForConf?.error,
    candidates: chassisInfoForConf?.candidates || [],
    chassisKey: chassisInfoForConf?.chassisKey
  };
  const question = require('../lib/boq/platform_disambiguation_prompt.js').formatDisambiguationPrompt({
    query: queryText,
    classification,
    hitlRequired: true,
    ambiguityDetails
  }, queryText);
  const reasonText = chassisInfoForConf?.error || 'Ambiguous platform target requiring human clarification';
  return {
    status: 'ACTION_REQUIRED',
    code: 'PLATFORM_CLARIFICATION_REQUIRED',
    reason: reasonText,
    message: reasonText,
    nextAction: 'PRESENT_DISAMBIGUATION_CHOICE_TO_USER',
    question,
    traceId
  };
}

function _buildDispatchErrorResponse(dispatchErr, context, classification, traceId) {
  const cancelled = context.signal?.aborted && Object.is(dispatchErr, context.signal.reason);
  return {
    status: cancelled || dispatchErr.name === 'AbortError' ? 'CANCELLED' : 'FAILED',
    error: {
      code: dispatchErr.code || 'HANDLER_EXECUTION_FAILED',
      message: dispatchErr.message,
      stack: process.env.NODE_ENV === 'test' ? undefined : dispatchErr.stack
    },
    message: `Intent handler failed: ${dispatchErr.message}`,
    classification,
    customerDisposition: 'DELIVERY_BLOCKED_UNBUILDABLE',
    traceId
  };
}

function _buildGateEvalContext(responseData, context, chassisInfoForConf) {
  const promptText = context.userPrompt || responseData.query || '';
  return {
    ...context,
    userPrompt: promptText,
    tenderText: context.tenderText || promptText || responseData.tenderText || '',
    catalogData: context.catalogData || responseData.catalogData || responseData.chassisInfo?.catalogData || chassisInfoForConf?.catalogData,
    catalogDir: context.catalogDir || responseData.catalogDir || responseData.chassisInfo?.catalogDir || chassisInfoForConf?.catalogDir
  };
}

function _attachAcceptanceGate(responseData, classification, context, chassisInfoForConf) {
  if (!responseData || typeof responseData !== 'object') return;
  try {
    const { verifyPrePresentationAcceptance } = require('../lib/boq/bom_verifier.js');
    const evalContext = _buildGateEvalContext(responseData, context, chassisInfoForConf);
    const acceptance = responseData.acceptanceGate || verifyPrePresentationAcceptance(responseData, classification.intent, evalContext);
    responseData.acceptanceGate = {
      status: acceptance.status,
      isValid: acceptance.isValid,
      blockersCount: acceptance.blockersCount,
      warningsCount: acceptance.warningsCount,
      blockers: acceptance.blockers,
      warnings: acceptance.warnings
    };
    const DELIVERABLE_BLOCKABLE_INTENTS = new Set([
      'BOQ_EVALUATION', 'RFP_SIZING_TO_BOM', 'BOM_RECONCILIATION',
      'CROSS_VENDOR_TRANSFORMATION', 'HETEROGENEOUS_TENDER_MODERNIZATION',
      'LEAST_DELTA_SYNTHESIS', 'PRESALES_CLEARANCE_STRATEGY', 'MULTI_CLUSTER_TENDER'
    ]);
    if (acceptance.isValid === false && DELIVERABLE_BLOCKABLE_INTENTS.has(classification.intent)) {
      responseData.deliveryBlocked = true;
      if (!responseData.customerDisposition || responseData.customerDisposition === 'PRESENTATION_READY') {
        responseData.customerDisposition = 'DELIVERY_BLOCKED_ACCEPTANCE_FAILED';
      }
    }
  } catch (error) {
    responseData.acceptanceGate = {
      status: 'ERROR', isValid: false, blockersCount: 1, warningsCount: 0,
      blockers: [{ id: 'ACCEPTANCE_ERROR', detail: error.message }]
    };
  }
}

function _prepareRoutedWorkflow(queryText, context, savedOperations) {
  const { planPresalesQuery } = require('../lib/boq/presales_query_planner.js');
  const { buildCompoundExecutionPlan } = require('../lib/boq/compound_execution.js');
  const quotePath = context.filePath || context.file || context.vendorFilePath;
  const planContext = quotePath ? { ...context, filePath: quotePath } : context;
  const plan = planPresalesQuery(queryText, planContext);
  const usesScannedInput = ['IMAGE_REQUIRING_INSPECTION', 'PDF_REQUIRING_INSPECTION'].includes(plan.inputModality.kind);
  const handlesOwnCompetitorOcr = plan.objective === 'CROSS_VENDOR_TRANSFORMATION';
  const keepOcrStep = (usesScannedInput || plan.inputModality.requestedOcr) && !handlesOwnCompetitorOcr;
  let executablePlan = keepOcrStep ? plan : {
    ...plan,
    inputModality: { ...plan.inputModality, inspectionRequired: false },
    orderedOperations: plan.orderedOperations.filter(step => step.operation !== 'OCR_QUOTE_INGESTION')
  };
  if (savedOperations?.length) {
    executablePlan = { ...executablePlan, orderedOperations: savedOperations };
  }
  plan.compoundExecutionPlan = buildCompoundExecutionPlan(executablePlan, planContext);
  return plan;
}

function _workflowStepContext(step, context) {
  const { previousResults } = context;
  const ocr = previousResults.OCR_QUOTE_INGESTION;
  const common = { ...context, continueDownstream: false };
  if (step.operation === 'OCR_QUOTE_INGESTION') {
    return { ...common, filePath: context.filePath || context.file || context.vendorFilePath, executeOcr: context.executeOcr !== false };
  }
  if (step.operation === 'BOM_RECONCILIATION' && ocr) {
    return { ...common, vendorItems: ocr.items, customerFilePath: context.customerFilePath || context.secondaryFilePath };
  }
  if (ocr && step.operation === 'BOQ_EVALUATION') return { ...common, filePath: undefined, items: ocr.items };
  return common;
}

async function _runPlannedStep(step, context, queryText, chassisInfo, checkpoint) {
  const prior = context.previousResults;
  const reconciliation = prior.BOM_RECONCILIATION;
  if (step.operation === 'REMARKS_RECONCILIATION' && reconciliation?.customerFileSha256) {
    return require('../lib/boq/reconciliation_workbook.js').annotateReconciledTender(reconciliation, context.targetSheet);
  }
  if (step.operation === 'WORKBOOK_GENERATION' && reconciliation?.customerFileSha256 && prior.REMARKS_RECONCILIATION?.cells) {
    return require('../lib/boq/reconciliation_workbook.js').writeReconciledTenderWorkbook(reconciliation, prior.REMARKS_RECONCILIATION, checkpoint?.artifactKey(step));
  }
  if (step.operation === 'WORKBOOK_GENERATION' && prior.VALUE_ENGINEERING && !prior.VALUE_ENGINEERING.validatedCandidate?.items?.length) {
    return { status: 'VALIDATION_REQUIRED', code: 'OPTIMIZED_CANDIDATE_REQUIRED', message: 'Review and validate an optimized candidate before exporting it.' };
  }
  const classification = { intent: step.operation, skillTarget: 'presales-query-router' };
  const stepContext = _workflowStepContext(step, context);
  const result = await _dispatchIntentHandler(classification, queryText, stepContext, chassisInfo);
  if (step.operation === 'BOM_RECONCILIATION' && result.status === 'RECONCILIATION_COMPLETE') {
    _attachAcceptanceGate(result, classification, stepContext, chassisInfo);
    if (result.acceptanceGate?.isValid !== true) return { ...result, status: 'VALIDATION_REQUIRED', deliveryBlocked: true };
  }
  return result;
}

async function _dispatchRoutedPlan(classification, queryText, context, chassisInfo, plan, checkpoint) {
  const { steps, excludedOperations } = plan;
  const excluded = excludedOperations.includes(classification.intent);
  if (excluded && classification.intent === 'KNOWLEDGE_SYNC' && steps.length <= 1) {
    return { responseData: await _dispatchIntentHandler(classification, queryText, { ...context, knowledgeSyncReadOnly: true }, chassisInfo) };
  }
  if ((steps.length < 2 || context.executeCompoundSteps === false) && !excluded && !checkpoint?.operations()?.length) {
    await checkpoint?.startStep({ stepId: classification.intent, operation: classification.intent });
    return { responseData: await _dispatchIntentHandler(classification, queryText, context, chassisInfo) };
  }
  if (!steps.length || (excluded && context.executeCompoundSteps === false)) {
    return { responseData: { status: 'ACTION_REQUIRED', code: 'OPERATION_EXCLUDED', message: 'The requested action is excluded.' } };
  }
  const { executeCompoundWorkflow } = require('../lib/boq/compound_execution.js');
  checkpoint?.prepare(plan, chassisInfo);
  const workflow = await executeCompoundWorkflow(plan, context, {
    checkpoint,
    executeStep: (step, stepContext) => _runPlannedStep(step, stepContext, queryText, chassisInfo, checkpoint)
  });
  return { responseData: _projectWorkflowResponse(workflow, classification.intent), workflow };
}

function _projectWorkflowResponse(workflow, primaryIntent) {
  const primary = workflow.stepResults[primaryIntent] || Object.values(workflow.stepResults).at(-1);
  if (workflow.status === 'COMPLETED') return primary;
  const halted = workflow.blockedStep || workflow.plan.steps.find(step => step.stepId === workflow.failedStep);
  const haltResult = workflow.stepResults[halted?.operation];
  const offlineBlocked = workflow.blockerCode === 'OFFLINE_OCR_BLOCKED';
  return {
    ...primary, ...haltResult,
    status: offlineBlocked ? 'OFFLINE_INPUT_REQUIRED' : workflow.status === 'BLOCKED' ? haltResult?.status || 'ACTION_REQUIRED' : workflow.status,
    code: workflow.blockerCode || workflow.originalError?.code || haltResult?.code,
    message: haltResult?.message || workflow.originalError?.message || workflow.blockerCode || primary?.message,
    ...(offlineBlocked ? {
      error: 'Local-only execution is active. Image and scanned PDF OCR require cloud processing.',
      remediationAction: 'Provide pasted text or upload CSV/XLSX.',
      isOcrProcessed: false
    } : {})
  };
}

async function _executeClassifiedOrAbortDispatch(classification, queryText, context, chassisInfoForConf, unresolvedAmbiguity, traceId, plan, checkpoint) {
  if (context.signal?.aborted) {
    const abortErr = context.signal.reason instanceof Error
      ? context.signal.reason
      : new Error(String(context.signal.reason || 'Workflow cancelled'));
    abortErr.name = 'AbortError';
    return { confidence: 0.40, classificationBasis: 'AMBIGUOUS_QUERY', responseData: _buildDispatchErrorResponse(abortErr, context, classification, traceId) };
  }
  if (unresolvedAmbiguity) {
    return { confidence: 0.40, classificationBasis: 'AMBIGUOUS_QUERY', responseData: _buildAmbiguityResponse(queryText, classification, chassisInfoForConf, traceId) };
  }
  const scored = _deriveClassificationConfidence(queryText, context, classification, chassisInfoForConf);
  try {
    const { responseData, workflow } = await _dispatchRoutedPlan(classification, queryText, context, chassisInfoForConf, plan, checkpoint);
    if (context.signal?.aborted && responseData && typeof responseData === 'object') {
      responseData.status = 'CANCELLED';
      responseData.cancellationRequested = true;
    }
    return { ...scored, responseData, workflow };
  } catch (dispatchErr) {
    return { ...scored, responseData: _buildDispatchErrorResponse(dispatchErr, context, classification, traceId) };
  }
}

function _performReasoningSafe(queryText, context, classification, responseData, traceId, executionTimeMs) {
  try {
    const { performReasoningPostAnalysis } = require('../lib/system/reasoning_post_analyzer.js');
    return performReasoningPostAnalysis({
      queryText,
      context: { ...context, persistLedger: Boolean(context.persistLedger) },
      classification,
      responseData,
      traceId,
      executionTimeMs
    });
  } catch {
    if (responseData && typeof responseData === 'object' && !responseData.traceStatus) {
      responseData.traceStatus = responseData.evidenceLogPath ? 'PERSISTED_EVIDENCE_LEDGER' : 'CORRELATION_ONLY_NO_PERSISTED_LEDGER';
    }
    return null;
  }
}

function _routedEnvelopeScope(classification, context, responseData, chassisInfoForConf, unresolvedAmbiguity, dispatched) {
  const resolvedFilePlatform = (classification.intent === 'BOQ_EVALUATION' && context.filePath &&
    responseData?.chassis && !['UNKNOWN', 'UNKNOWN_PRODUCT'].includes(responseData.chassis))
    ? responseData.chassis
    : null;
  const resolvedCatalog = classification.intent === 'CATALOG_INTELLIGENCE'
    ? responseData?.chassis
    : (classification.intent === 'SOLUTION_COMPARISON' && Array.isArray(responseData?.comparedPlatforms) && responseData.comparedPlatforms.length > 0
      ? responseData.comparedPlatforms.join(',')
      : null);
  const confidence = resolvedCatalog === context.chassisName && resolvedCatalog ? 1 : dispatched.confidence;
  const resolvedPlatform = resolvedCatalog || (chassisInfoForConf && !chassisInfoForConf.isAmbiguous ? chassisInfoForConf.chassisKey : null) || resolvedFilePlatform;
  const isAmbiguous = resolvedFilePlatform ? false : (Boolean(chassisInfoForConf?.isAmbiguous) || unresolvedAmbiguity);
  return { resolvedPlatform, confidence, isAmbiguous };
}

function _emitRouteMilestone(context, percent, stage, action) {
  try {
    context?.onProgress?.({ percent, stage, action });
    context?.onLog?.(action);
  } catch (_) {}
}

const DELIVERABLE_SI_INTENTS = new Set([
  'BOQ_EVALUATION', 'RFP_SIZING_TO_BOM', 'BOM_RECONCILIATION',
  'CROSS_VENDOR_TRANSFORMATION', 'LEAST_DELTA_SYNTHESIS', 'HETEROGENEOUS_TENDER_MODERNIZATION'
]);

function _buildRoutedPhaseDurations(timings, responseData) {
  const existing = responseData?.evidenceLedger?.phases;
  if (existing && typeof existing === 'object') {
    return require('../lib/contracts/workflow_contract.js').mapStageTimingsToCanonicalPhases(responseData.stageBreakdown || {}, existing);
  }
  const map = { phase_1: timings.phase1Ms, phase_2: timings.phase2Ms, phase_3: timings.phase3Ms, phase_4: null, phase_5: null, phase_6: null, phase_7: null, phase_8: timings.phase8Ms, phase_9: timings.phase9Ms };
  return map;
}

function _attachRoutedSolutionIntelligence(envelope, classification, responseData) {
  if (!DELIVERABLE_SI_INTENTS.has(classification.intent) || !responseData || typeof responseData !== 'object') return;
  if (responseData.solutionIntelligence) {
    envelope.solutionIntelligence = responseData.solutionIntelligence;
    return;
  }
  try {
    const { buildSolutionIntelligenceEnvelope } = require('../lib/boq/decision_projection.js');
    envelope.solutionIntelligence = buildSolutionIntelligenceEnvelope(responseData);
  } catch { /* non-blocking if partial response cannot project */ }
}

async function _executeLegacyRoutedQuery(queryText = '', context = {}, checkpoint) {
  const t0 = Date.now();
  const resolvedPolicy = _resolveContextPolicy(context, { defaultOffline: false });
  context = {
    ...context,
    effectivePolicy: resolvedPolicy,
    offline: resolvedPolicy.offline,
    offlineMode: resolvedPolicy.offline,
    ...(resolvedPolicy.offline ? { enableCloudValidation: false } : {})
  };
  const routingQuery = checkpoint?.originalQuery() ?? queryText;
  context.catalogSearchRequest = context.filePath || context.file ? null : _compileCatalogSearch(routingQuery, context);
  const classification = classifyQueryIntent(routingQuery, context, context.catalogSearchRequest);
  const phase1Ms = Math.max(0, Date.now() - t0);
  _emitRouteMilestone(context, 15, 'INTENT_CLASSIFIED', `Intent: ${classification.intent} (conf ${classification.confidence ?? 'n/a'})`);
  const startTime = Date.now();
  const { platformSelectionMemory, updatedContext, chassisInfoForConf, unresolvedAmbiguity } =
    _resolveRoutedPlatform(queryText, context, classification);
  const phase2Ms = Math.max(0, Date.now() - startTime);
  context = updatedContext;
  let traceId = context.traceId || resolveEntryTraceId(() => `TRC-${Date.now()}-${require('crypto').randomBytes(3).toString('hex').toUpperCase()}`);
  context.traceId = traceId;
  _emitRouteMilestone(context, 35, 'PLATFORM_RESOLVED', `Platform: ${chassisInfoForConf?.product || chassisInfoForConf?.chassisDir || 'GLOBAL'}`);

  const tDispatch = Date.now();
  const queryPlan = _prepareRoutedWorkflow(queryText, context, checkpoint?.operations());
  const dispatched = await _executeClassifiedOrAbortDispatch(classification, queryText, context, chassisInfoForConf, unresolvedAmbiguity, traceId, queryPlan.compoundExecutionPlan, checkpoint);
  const phase3Ms = Math.max(0, Date.now() - tDispatch);
  const responseData = dispatched.responseData;
  traceId = responseData?.traceId || traceId;
  if (responseData && typeof responseData === 'object' && !responseData.traceId) responseData.traceId = traceId;
  _emitRouteMilestone(context, 65, 'HANDLER_EXECUTED', `Handler complete for ${classification.intent}`);

  const tGate = Date.now();
  _attachAcceptanceGate(responseData, classification, context, chassisInfoForConf);
  const phase8Ms = Math.max(0, Date.now() - tGate);
  _emitRouteMilestone(context, 85, 'ACCEPTANCE_GATED', 'Acceptance gate & reasoning ledger attached');
  const tReason = Date.now();
  const executionTimeMs = Date.now() - t0;
  const reasoningAnalysis = _performReasoningSafe(queryText, context, classification, responseData, traceId, executionTimeMs);
  const phase9Ms = Math.max(0, Date.now() - tReason);

  const effectivePolicy = responseData?.effectivePolicy || resolvedPolicy;
  context.effectivePolicy = effectivePolicy;
  const { resolvedPlatform, confidence, isAmbiguous } = _routedEnvelopeScope(
    classification, context, responseData, chassisInfoForConf, unresolvedAmbiguity, dispatched
  );
  const envelope = {
    query: queryText,
    classification,
    effectivePolicy,
    result: responseData,
    reasoningAnalysis,
    traceId,
    executionTimeMs,
    phaseDurationsMs: _buildRoutedPhaseDurations({ phase1Ms, phase2Ms, phase3Ms, phase8Ms, phase9Ms }, responseData),
    classificationConfidence: confidence,
    hitlRequired: isAmbiguous || confidence < 0.75 || responseData?.requiresHumanClarification === true,
    platformSelectionMemory,
    resolvedPlatform,
    ambiguityDetails: isAmbiguous ? {
      error: chassisInfoForConf?.error,
      candidates: chassisInfoForConf?.candidates || chassisInfoForConf?.availableCatalogs || [],
      chassisKey: chassisInfoForConf?.chassisKey
    } : null,
    classificationBasis: dispatched.classificationBasis
  };

  _attachRoutedSolutionIntelligence(envelope, classification, responseData);
  Object.defineProperty(envelope, 'queryPlan', { value: queryPlan, enumerable: Boolean(context.includeQueryPlan), configurable: true });
  _attachCompoundOutcome(envelope, dispatched.workflow);
  _recordRoutedTelemetrySafe(envelope, context);
  return envelope;
}

function _attachCompoundOutcome(envelope, workflow) {
  if (!workflow) return;
  envelope.compoundWorkflow = {
    planId: workflow.planId, status: workflow.status, blockerCode: workflow.blockerCode,
    steps: workflow.plan.steps.map(({ stepId, operation }) => ({
      stepId, operation, status: workflow.invocationLedger[stepId]?.status || 'NOT_REACHED',
      ...(workflow.invocationLedger[stepId]?.reused ? { reused: true } : {}),
      result: workflow.stepResults[operation]
    }))
  };
  envelope.compoundDeliverables = envelope.compoundWorkflow.steps
    .filter(step => step.operation !== envelope.classification.intent && step.status !== 'NOT_REACHED')
    .map(({ operation, status, result }) => ({ operation, status: result?.status || status, result }));
}

function _recordRoutedTelemetrySafe(envelope, context) {
  try {
    if (context.skipTelemetry === true) return;
    const { recordRoutedQueryTelemetry } = require('../lib/system/telemetry.js');
    recordRoutedQueryTelemetry(envelope, { persist: context.persistTelemetry !== false, telemetryFile: context.telemetryFile });
  } catch { /* telemetry recording must never abort routed presales responses */ }
}

function _parseCliRouteArgs(args) {
  let queryText = '';
  const context = {};
  let jsonOutput = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--file' && args[i + 1]) context.filePath = path.resolve(args[++i]);
    else if (args[i] === '--secondary-file' && args[i + 1]) context.secondaryFilePath = path.resolve(args[++i]);
    else if (args[i] === '--vendor' && args[i + 1]) context.vendorFilePath = path.resolve(args[++i]);
    else if (args[i] === '--customer' && args[i + 1]) context.customerFilePath = path.resolve(args[++i]);
    else if (args[i] === '--chassis' && args[i + 1]) context.chassisName = args[++i];
    else if ((args[i] === '--nodes' || args[i] === '--multiplier') && args[i + 1]) {
      context.nodeMultiplier = parseInt(args[++i], 10);
      context.nodes = context.nodeMultiplier;
    } else if ((args[i] === '--platform' || args[i] === '--target-platform') && args[i + 1]) {
      context.targetPlatform = args[++i];
    } else if (args[i] === '--json') jsonOutput = true;
    else if (args[i] === '--offline') { context.offline = true; context.offlineMode = true; }
    else if (args[i] === '--no-quarantine') context.skipQuarantine = true;
    else if (!args[i].startsWith('--')) queryText = queryText ? `${queryText} ${args[i]}` : args[i];
  }
  return { queryText, context, jsonOutput };
}

if (require.main === module) {
  const { queryText, context, jsonOutput } = _parseCliRouteArgs(process.argv.slice(2));
  if (!queryText && !context.filePath && !context.vendorFilePath) {
    console.log('Usage: node scripts/evaluators/route_query.js "<query_text>" [--file <path>] [--secondary-file <path>] [--vendor <path>] [--customer <path>] [--chassis <name>] [--platform <name>] [--nodes <n>] [--offline] [--json]');
    process.exit(0);
  }
  executeRoutedQuery(queryText, context)
    .then(res => {
      if (jsonOutput) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log('\n===============================================================');
        console.log(`🎯 PRESALES QUERY ROUTER: [${res.classification.intent}] (Confidence: ${(res.classification.confidence * 100).toFixed(1)}%)`);
        console.log(`📌 Target Skill: ${res.classification.skillTarget}`);
        console.log(`💡 Rationale: ${res.classification.rationale}`);
        console.log(`⏱️ Execution Time: ${res.executionTimeMs}ms`);
        console.log('---------------------------------------------------------------');
        console.log('RESULT SUMMARY:');
        console.dir(res.result, { depth: 3, colors: true });
        if (res.compoundWorkflow) console.dir(res.compoundWorkflow, { depth: 2, colors: true });
        console.log('===============================================================\n');
      }
      if (res.compoundWorkflow && res.compoundWorkflow.status !== 'COMPLETED') process.exitCode = 1;
    })
    .catch(err => {
      console.error(`Execution error: ${err.message}`);
      process.exit(1);
    });
}

module.exports = {
  classifyQueryIntent,
  executeRoutedQuery,
  getChassisCatalog,
  _isOfflineContext
};
