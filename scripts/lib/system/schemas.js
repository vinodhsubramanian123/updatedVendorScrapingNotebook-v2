'use strict';
/**
 * scripts/lib/schemas.js — Canonical Zod Schemas & Runtime Data Contracts
 *
 * Implements strict runtime validation and automatic repair/coercion for:
 * 1. Catalog Master Schema ({Model}_Catalog.json)
 * 2. BOQ Input & Parsed Items
 * 3. 7-Aspect Physical Math Results
 * 4. Conflict Graph & 5-Tier Strategy Resolution Matrix
 * 5. Master Knowledge Delta Schema
 */

const { z } = require('zod');
const { parseObservedUnitPrice } = require('../boq/pricing_presence');

// ==========================================
// 1. Centralized Helper Validators
// ==========================================

const HpeSkuRegex = /^[A-Z0-9]{6,7}-B21$/i;
const SkuString = z.string().trim().min(1, 'SKU cannot be empty');
const CoercedNumber = z.union([z.number(), z.string()]).transform((val, ctx) => {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const clean = String(val).replace(/[$,\s]/g, '').trim().toUpperCase();
  if (!clean || clean === 'N/A' || clean === 'NA' || clean === '-' || clean === 'NONE' || clean === 'NULL') {
    return 0;
  }
  const num = Number(clean);
  if (isNaN(num)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Invalid number: ${val}`
    });
    return 0;
  }
  return num;
});

const NullablePriceNumber = z.union([z.number(), z.string(), z.null(), z.undefined()])
  .optional().nullable().transform(parseObservedUnitPrice);

// ==========================================
// 2. Catalog Master Schema
// ==========================================

const CatalogSkuItemSchema = z.object({
  sku: z.string().optional(),
  'Product #': z.string().optional(),
  Description: z.string().default(''),
  description: z.string().optional(),
  'Option Type': z.enum(['Standard', 'CTO', 'BTO', 'FIO', 'Service', 'Optional', '']).default('Standard'),
  'Current Qty': z.union([z.string(), z.number()]).default('1').transform(v => String(v)),
  'Unit Price (USD)': NullablePriceNumber.default(null),
  'Price (USD)': NullablePriceNumber.default(null),
  'Diff Status': z.enum(['UNCHANGED', 'ADDED', 'REMOVED', 'PRICE_CHANGED', 'ATTRIBUTE_CHANGED', 'REINSTATED', 'PRICE_AND_ATTRIBUTE_CHANGED', 'BASELINE']).default('UNCHANGED'),
  'Hierarchy Path': z.string().optional(),
  'Component Role': z.string().optional(),
  'Start Date': z.string().optional(),
  'Discontinued Date': z.string().optional(),
  'Price History Trail': z.string().optional(),
  'Lead Time': z.union([z.string(), z.number()]).optional(),
  leadTime: z.union([z.string(), z.number()]).optional(),
  leadTimeDays: z.number().nullable().optional(),
  'Lead Time Source': z.string().optional(),
  'CLIC Status': z.string().optional(),
  clicStatus: z.string().optional(),
  'Availability': z.string().optional(),
  availability: z.string().optional(),
  allocationStatus: z.enum(['AVAILABLE', 'CONSTRAINED', 'ALLOCATION_HOLD', 'RESTRICTED', 'UNKNOWN']).optional(),
  powerWatts: z.number().nullable().optional(),
  weightKg: z.number().nullable().optional()
}).passthrough().transform(data => {
  const resolvedSku = data.sku || data['Product #'] || '';
  return {
    ...data,
    sku: resolvedSku,
    'Product #': data['Product #'] || resolvedSku
  };
});

const CatalogEntrySchema = z.object({
  parentCategory: z.string().default('Uncategorized'),
  subCategory: z.string().default('General'),
  constraint: z.string().default(''),
  maxQtySemantics: z.enum(['BOUNDED', 'UNBOUNDED', 'REQUIRED', 'OPTIONAL']).nullable().optional(),
  maxQty: z.union([z.number(), z.string(), z.null()]).transform(v => {
    if (v === null || v === undefined || v === '') return null;
    const num = Number(v);
    return Number.isNaN(num) ? null : num;
  }).default(null),
  rules: z.array(z.string()).default([]),
  headers: z.array(z.string()).default([]),
  skus: z.array(CatalogSkuItemSchema).default([])
});

const CatalogMetadataSchema = z.object({
  productFamily: z.string().default('ProLiant'),
  generation: z.string().default('Gen12'),
  model: z.string().default(''),
  chassis: z.string().optional(),
  chassisDir: z.string().default(''),
  scrapedAt: z.string().nullable().optional(),
  scrapeDate: z.string().nullable().optional(),
  totalUniqueSKUs: z.number().default(0),
  categoriesCount: z.number().default(0),
  diffSummary: z.object({
    unchanged: z.number().default(0),
    added: z.number().default(0),
    removed: z.number().default(0),
    priceChanged: z.number().default(0),
    attributeChanged: z.number().default(0),
    reinstated: z.number().default(0)
  }).default({})
}).passthrough();

const CatalogMasterSchema = z.object({
  metadata: CatalogMetadataSchema,
  entries: z.array(CatalogEntrySchema).default([]),
  smartChassisCombinations: z.array(z.any()).optional(),
  solutionManifest: z.any().optional()
}).passthrough();

// ==========================================
// 3. BOQ Item & Input Schemas
// ==========================================

const BOQItemSchema = z.object({
  sku: SkuString,
  description: z.string().default(''),
  quantity: z.union([z.number(), z.string().trim().min(1)])
    .transform(v => Number(v))
    .pipe(z.number().int().positive().max(Number.MAX_SAFE_INTEGER)).default(1),
  unitPriceUsd: NullablePriceNumber.default(null),
  inputUnitPriceUsd: NullablePriceNumber.optional(),
  quotedUnitPriceUsd: NullablePriceNumber.optional(),
  catalogListPriceUsd: NullablePriceNumber.optional(),
  extendedPriceUsd: NullablePriceNumber.optional(),
  category: z.string().default('General'),
  componentRole: z.string().default('Other'),
  isFixInjected: z.boolean().default(false),
  isConfirmedZeroPrice: z.boolean().optional(),
  priceSource: z.string().optional(),
  reasoning: z.string().optional()
}).passthrough();

const BOQInputSchema = z.object({
  rawInput: z.string().optional(),
  fileName: z.string().optional(),
  items: z.array(BOQItemSchema).min(1, 'BOQ must contain at least 1 line item')
});

// ==========================================
// 4. Aspect Math Result Schemas
// ==========================================

const ThermalAspectSchema = z.object({
  status: z.enum(['PASS', 'WARN', 'FAIL']).default('PASS'),
  maxTdpW: z.number().default(0),
  heatsinkType: z.string().default('Standard'),
  fanKitSku: z.string().optional(),
  isHighPerfFanRequired: z.boolean().default(false),
  violations: z.array(z.string()).default([])
}).passthrough();

const PowerAspectSchema = z.object({
  status: z.enum(['PASS', 'WARN', 'FAIL']).default('PASS'),
  requiredWatts: z.number().default(0),
  suppliedWatts: z.number().default(0),
  redundancy: z.string().default('N+1'),
  dcLugKitRequired: z.boolean().default(false),
  dcLugSku: z.string().optional(),
  violations: z.array(z.string()).default([])
}).passthrough();

const MemoryAspectSchema = z.object({
  status: z.enum(['PASS', 'WARN', 'FAIL']).default('PASS'),
  totalDimms: z.number().default(0),
  channelsPerCpu: z.number().default(8),
  symmetry: z.string().default('Balanced'),
  totalMemoryGb: z.number().default(0),
  violations: z.array(z.string()).default([])
}).passthrough();

const PcieAspectSchema = z.object({
  status: z.enum(['PASS', 'WARN', 'FAIL']).default('PASS'),
  lanesRequired: z.number().default(0),
  lanesAvailable: z.number().default(0),
  riserRequired: z.boolean().default(false),
  violations: z.array(z.string()).default([])
}).passthrough();

const StorageAspectSchema = z.object({
  status: z.enum(['PASS', 'WARN', 'FAIL']).default('PASS'),
  controller: z.string().optional(),
  batteryRequired: z.boolean().default(false),
  batterySku: z.string().optional(),
  driveCount: z.number().default(0),
  violations: z.array(z.string()).default([])
}).passthrough();

const NetworkAspectSchema = z.object({
  status: z.enum(['PASS', 'WARN', 'FAIL']).default('PASS'),
  adapter: z.string().optional(),
  ocpOccupied: z.boolean().default(false),
  violations: z.array(z.string()).default([])
}).passthrough();

const SupportAspectSchema = z.object({
  hasSupportService: z.boolean().default(false),
  status: z.enum(['PASS', 'WARN', 'FAIL']).default('PASS'),
  violations: z.array(z.string()).default([])
}).passthrough();

const AspectMathSchema = z.object({
  thermal: ThermalAspectSchema.default({}),
  power: PowerAspectSchema.default({}),
  memory: MemoryAspectSchema.default({}),
  pcie: PcieAspectSchema.default({}),
  storage: StorageAspectSchema.default({}),
  network: NetworkAspectSchema.default({}),
  support: SupportAspectSchema.default({})
});

// ==========================================
// 5. Conflict Graph & 5-Tier Strategy Matrix
// ==========================================

const RankedSolutionSchema = z.object({
  rank: z.number().int().min(1).max(7),
  name: z.string().min(1),
  score: z.number().min(0).max(1).nullable().optional(),
  estimatedCostUsd: NullablePriceNumber.default(null),
  budgetBreakdown: z.object({
    baseBomCost: NullablePriceNumber.default(null),
    fixCost: z.union([CoercedNumber, z.null()]).optional().default(null),
    strategyAddonCost: z.union([CoercedNumber, z.null()]).optional().default(null),
    totalBudgetUsd: NullablePriceNumber.default(null)
  }).default({}),
  skuPartsList: z.array(BOQItemSchema).default([]),
  tradeoffMetrics: z.object({
    intentAlignment: z.string().default('100%'),
    costDeltaUsd: z.string().nullable().default('$0'),
    capacityExpansion: z.string().default('Optimal')
  }).default({}),
  ragSecondOpinion: z.string().default('✅ Verified'),
  reasoning: z.string().default('')
}).passthrough();

const ConflictGraphSchema = z.object({
  unresolvedConflictsCount: z.number().default(0),
  resolvedFixes: z.array(z.object({
    sku: SkuString,
    reasoning: z.string().default('')
  })).default([]),
  rankedSolutions: z.array(RankedSolutionSchema).default([]),
  recommendedSolutions: z.array(RankedSolutionSchema).optional()
}).passthrough();

const BOQEvaluationResultSchema = z.object({
  status: z.enum(['PASS', 'FAIL', 'WARN', 'SUCCESS', 'ACTION_REQUIRED', 'ERROR', 'CANCELLED']).optional(),
  confidenceScore: z.number().min(0).max(1).nullable().optional(),
  boqName: z.string().optional(),
  chassisInfo: z.object({
    family: z.string().optional(),
    gen: z.string().optional(),
    model: z.string().optional(),
    formFactor: z.string().optional(),
    baseSku: z.string().optional(),
    chassisDir: z.string().optional()
  }).passthrough().optional(),
  aspectMath: AspectMathSchema.optional(),
  workloadDna: z.object({
    primaryWorkload: z.string().optional(),
    computeTier: z.string().optional(),
    memoryRatioGBPerCore: z.number().optional(),
    storageIopsTier: z.string().optional()
  }).passthrough().optional(),
  missingDependencies: z.array(z.object({
    key: z.string(),
    sku: SkuString.nullable().optional(),
    quantity: z.number().default(1),
    unitPriceUsd: NullablePriceNumber.optional(),
    reasoning: z.string().default('')
  }).passthrough()).default([]),
  conflictGraph: ConflictGraphSchema.default({})
}).passthrough();

// ==========================================
// 6. Master Knowledge Delta Schema
// ==========================================

const KnowledgeDeltaSchema = z.object({
  deltaId: z.string().default(() => `DELTA-${Date.now()}`),
  chassis: z.string().min(1, 'Chassis identifier is required'),
  affectedSku: SkuString,
  requiredDependencySku: z.union([SkuString, z.null()]).optional(),
  vendor: z.string().optional(),
  pillar: z.enum(['SERVER', 'STORAGE', 'NETWORKING']).optional(),
  family: z.string().optional(),
  generation: z.string().optional(),
  productId: z.string().optional(),
  sharedAccessoryVerified: z.boolean().optional().default(false),
  accessoryClass: z.enum([
    'CABLE', 'ENABLEMENT_KIT', 'RAIL', 'CABLE_MANAGEMENT_ARM',
    'POWER_CORD', 'TRANSCEIVER', 'OTHER_ACCESSORY'
  ]).optional(),
  compatibleProductIds: z.array(z.string().min(1)).optional().default([]),
  compatibilityEvidenceType: z.enum([
    'OFFICIAL_VENDOR_DOC', 'CERTIFIED_OCA_CATALOG', 'VERIFIED_PORTAL_RULE'
  ]).optional(),
  verificationStatus: z.enum(['PENDING', 'VERIFIED', 'REJECTED']).optional(),
  verificationSourceIds: z.array(z.string().min(1)).optional().default([]),
  scope: z.enum(['UNIVERSAL_VENDOR', 'FAMILY_GEN', 'CHASSIS_SPECIFIC']).default('CHASSIS_SPECIFIC'),
  scopeTaxonomy: z.enum([
    'UNIVERSAL_VENDOR', 'FAMILY_GEN', 'CHASSIS_SPECIFIC',
    'UNIVERSAL_VENDOR_RULES', 'FAMILY_GEN_RULES', 'CHASSIS_SPECIFIC_RULES'
  ]).default('CHASSIS_SPECIFIC'),
  errorType: z.string().default('MISSING_MANDATORY_DEPENDENCY'),
  ruleUpdate: z.string().min(1, 'Rule description is required'),
  humanReasoning: z.string().default(''),
  confidence: z.number().min(0).max(1).default(1.0),
  timestamp: z.string().default(() => new Date().toISOString())
}).passthrough().superRefine((delta, ctx) => {
  if (!delta.sharedAccessoryVerified) return;
  const requiredFields = [
    ['accessoryClass', delta.accessoryClass],
    ['compatibilityEvidenceType', delta.compatibilityEvidenceType],
    ['verificationStatus', delta.verificationStatus]
  ];
  for (const [field, value] of requiredFields) {
    if (!value) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: `${field} is required for a verified shared accessory` });
  }
  if (delta.scopeTaxonomy.replace(/_RULES$/, '') !== 'CHASSIS_SPECIFIC') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['scopeTaxonomy'], message: 'Shared accessories require exact-product CHASSIS_SPECIFIC scope' });
  }
  if (delta.verificationStatus !== 'VERIFIED') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['verificationStatus'], message: 'Shared accessory evidence must be VERIFIED' });
  }
  if (delta.compatibleProductIds.length === 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['compatibleProductIds'], message: 'At least one compatible product is required' });
  }
  if (delta.verificationSourceIds.length === 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['verificationSourceIds'], message: 'At least one evidence source is required' });
  }
});

// ==========================================
// 7. Safe Runtime Parsers with Error Recovery
// ==========================================

function safeParseCatalog(data) {
  const result = CatalogMasterSchema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data, errors: null };
  }
  return { success: false, data: null, errors: result.error.format() };
}

function safeParseBOQ(data) {
  const result = BOQInputSchema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data, errors: null };
  }
  return { success: false, data: null, errors: result.error.format() };
}

function safeParseEvalResult(data) {
  const result = BOQEvaluationResultSchema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data, errors: null };
  }
  return { success: false, data: null, errors: result.error.format() };
}

function safeParseKnowledgeDelta(data) {
  const result = KnowledgeDeltaSchema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data, errors: null };
  }
  return { success: false, data: null, errors: result.error.format() };
}

// CP4: additive, unused declarations. No legacy schema/parser changes or coercion.
// These describe future capability handoffs, not existing function signatures.
const WorkflowId = z.string().regex(/^[a-z][a-z0-9_-]*$/);
const WorkflowPath = z.string().regex(/^(?:\.agents|scripts|dashboard|tests)\/[A-Za-z0-9_./-]+$/)
  .refine(value => !value.split('/').includes('..'), 'Use a repository-relative path');
const WorkflowScopeSchema = z.object({
  vendor: z.string().min(1).nullable(),
  domain: z.string().min(1).nullable(),
  product: z.string().min(1).nullable(),
  generation: z.string().min(1).nullable(),
  ownerId: z.string().min(1).nullable().optional(),
  quantityBasis: z.enum(['PER_NODE', 'ORDER_TOTAL', 'PER_OWNER']).nullable().optional()
}).strict();
const CapabilityHandoffSchema = z.object({
  capabilityId: WorkflowId,
  scope: WorkflowScopeSchema,
  artifactRefs: z.array(z.string().min(1)),
  evidenceRefs: z.array(z.string().min(1)),
  unresolvedRequirements: z.array(z.string().min(1))
}).strict();
const WorkflowSchemaRef = z.object({ path: WorkflowPath, exportName: z.string().min(1) }).strict();
const WorkflowEntrypointSchema = z.object({
  path: WorkflowPath,
  exportName: z.string().min(1).nullable(),
  invocation: z.enum(['MODULE', 'CLI', 'SERVICE', 'UI', 'AGENT_PROCEDURE']),
  importPolicy: z.literal('DO_NOT_IMPORT_DURING_INVENTORY')
}).strict();
const WorkflowCapabilitySchema = z.object({
  capabilityId: WorkflowId,
  skillPath: WorkflowPath,
  kind: z.enum(['CUSTOMER', 'OPERATIONAL', 'ENGINEERING', 'SHARED']),
  intents: z.array(z.string().min(1)),
  triggers: z.array(z.string().min(1)).min(1),
  applicability: z.array(z.string().min(1)).min(1),
  vendorScope: z.array(z.string().min(1)).min(1),
  domainScope: z.array(z.string().min(1)).min(1),
  executionMode: z.enum(['LOCAL', 'HYBRID', 'AGENT_ASSISTED', 'CLI', 'SERVICE', 'UI']),
  entrypoints: z.array(WorkflowEntrypointSchema).min(1),
  inputSchema: WorkflowSchemaRef,
  outputSchema: WorkflowSchemaRef,
  schemaApplicability: z.literal('PROPOSED_HANDOFF_NOT_LEGACY_SIGNATURE'),
  requires: z.array(WorkflowId),
  next: z.array(z.object({ capabilityId: WorkflowId, when: z.string().min(1) }).strict()),
  completionEvidence: z.array(z.string().min(1)).min(1),
  coverageLimits: z.array(z.string().min(1)).min(1),
  tests: z.array(WorkflowPath),
  maintainer: z.string().min(1)
}).strict();
const VendorAdapterDescriptorSchema = z.object({
  vendorId: z.string().min(1),
  contractVersion: z.literal(1),
  domains: z.array(z.string().min(1)).min(1),
  capabilities: z.array(z.enum(['IDENTIFIER', 'CLASSIFICATION', 'ROLE_RESOLUTION', 'SUPPORT_POLICY', 'GLOSSARY', 'PORTAL_EXTRACTION', 'PORTAL_ACCEPTANCE'])),
  implementationStatus: z.enum(['CONTRACT_ONLY', 'FIXTURE', 'IMPLEMENTED']),
  evidenceLimits: z.array(z.string().min(1)).min(1)
}).strict();
const InternalEngineeringObservationSchema = z.object({
  ownerCapabilityId: WorkflowId,
  checkpoint: z.string().min(1),
  activation: z.string().min(1),
  entrypoint: WorkflowEntrypointSchema,
  evidenceKind: z.string().min(1),
  reportDirectory: z.string().min(1),
  tests: z.array(WorkflowPath),
  limits: z.array(z.string().min(1))
}).strict();
const SkillWorkflowRegistrySchema = z.object({
  schemaVersion: z.literal(1),
  activation: z.literal('UNUSED'),
  dependencySemantics: z.literal('DECLARED_CONDITIONAL_HANDOFFS_NOT_ACTIVE_DISPATCH'),
  capabilities: z.array(WorkflowCapabilitySchema).min(1),
  internalEngineeringObservations: z.array(InternalEngineeringObservationSchema).optional(),
  vendorAdapterInterface: z.object({
    path: WorkflowPath,
    exportName: z.string().min(1),
    existingComponents: z.array(WorkflowEntrypointSchema).min(1),
    status: z.literal('CONTRACT_ONLY_NO_VENDOR_MIGRATION')
  }).strict()
}).strict();

const ProductCapabilityManifestSchema = z.object({
  schemaVersion: z.string().min(1).default('1.0.0'),
  productId: z.string().min(1),
  vendor: z.string().min(1),
  domain: z.enum(['server', 'storage', 'networking', 'composable', 'archive']),
  family: z.string().min(1),
  generation: z.string().min(1).optional(),
  formFactor: z.string().min(1),
  maxSockets: z.number().int().min(0).optional(),
  ocpSlots: z.number().int().min(0).optional(),
  basePcieSlots: z.number().int().min(0).optional(),
  maxPsuBays: z.number().int().min(0).optional(),
  memoryArchitecture: z.object({
    generation: z.string().min(1),
    channelsPerSocket: z.number().int().min(1),
    dimmsPerChannel: z.number().int().min(1),
    maxDimmsPerSocket: z.number().int().min(1),
    maxDimmsPerChassis: z.number().int().min(1),
    validBalancedCountsPerSocket: z.array(z.number().int().min(1)).optional()
  }).passthrough().optional(),
  riserSlots: z.object({
    primary: z.record(z.string(), z.any()).optional(),
    secondary: z.record(z.string(), z.any()).optional(),
    tertiary: z.record(z.string(), z.any()).optional()
  }).passthrough().optional(),
  storageBays: z.record(z.string(), z.any()).optional(),
  variants: z.record(z.string(), z.any()).optional(),
  defaultSupportPolicy: z.record(z.string(), z.any()).optional(),
  skuAliases: z.array(z.string()).optional()
}).passthrough();

module.exports = {
  // CP4 declarations are opt-in; existing callers continue using prior exports.
  WorkflowScopeSchema,
  CapabilityHandoffSchema,
  WorkflowEntrypointSchema,
  WorkflowCapabilitySchema,
  InternalEngineeringObservationSchema,
  SkillWorkflowRegistrySchema,
  VendorAdapterDescriptorSchema,
  ProductCapabilityManifestSchema,
  // Regex & Primitives
  HpeSkuRegex,
  CoercedNumber,
  NullablePriceNumber,
  
  // Zod Schemas
  CatalogSkuItemSchema,
  CatalogEntrySchema,
  CatalogMetadataSchema,
  CatalogMasterSchema,
  BOQItemSchema,
  BOQInputSchema,
  ThermalAspectSchema,
  PowerAspectSchema,
  MemoryAspectSchema,
  PcieAspectSchema,
  StorageAspectSchema,
  NetworkAspectSchema,
  AspectMathSchema,
  RankedSolutionSchema,
  ConflictGraphSchema,
  BOQEvaluationResultSchema,
  KnowledgeDeltaSchema,

  // Runtime Validation Helpers
  safeParseCatalog,
  safeParseBOQ,
  safeParseEvalResult,
  safeParseKnowledgeDelta
};
