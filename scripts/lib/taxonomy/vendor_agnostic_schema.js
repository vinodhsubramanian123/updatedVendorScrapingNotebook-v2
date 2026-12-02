'use strict';
/**
 * scripts/lib/taxonomy/vendor_agnostic_schema.js
 *
 * Universal Vendor-Agnostic Hardware Entity & Normalization Layer
 *
 * Normalizes hardware components across multi-vendor portfolios
 * (HPE, Dell, Cisco, Lenovo, Supermicro, generic whitebox) into a unified
 * canonical schema. Detects vendor, domain (server, storage, networking,
 * ai_cluster, archive), component role, and physical specifications.
 */

const { cleanBaseSKU } = require('../catalog/sku.js');
const { classifyComponentRole } = require('../catalog/product_meta.js');

const VENDOR_SIGNATURES = [
  { vendor: 'HPE', patterns: [/\bhpe\b/i, /\bproliant\b/i, /\bsynergy\b/i, /\balletra\b/i, /\bnimble\b/i, /\bstoreever\b/i, /\bstoreonce\b/i, /\bcray\b/i, /\bpointnext\b/i, /\bil[o0]\b/i, /\bsmart\s*array\b/i] },
  { vendor: 'Dell', patterns: [/\bdell\b/i, /\bpoweredge\b/i, /\bpowerstore\b/i, /\bpowervault\b/i, /\bpowerscale\b/i, /\bidrac\b/i, /\bperc\b/i, /\bprosupport\b/i, /\bcompellent\b/i, /\boption\s*id\b/i] },
  { vendor: 'Huawei', patterns: [/\bhuawei\b/i, /\bfusionserver\b/i, /\btaishan\b/i, /\bkunlun\b/i, /\boceanstor\b/i, /\bcloudengine\b/i, /\bibmc\b/i, /\bimaster\b/i, /\bfusiondirector\b/i, /\bhi-care\b/i] },
  { vendor: 'Cisco', patterns: [/\bcisco\b/i, /\bucs\b/i, /\bnexus\b/i, /\bcatalyst\b/i, /\bintersight\b/i, /\bsmartnet\b/i, /\bvic\s*\d{4}\b/i] },
  { vendor: 'Lenovo', patterns: [/\blenovo\b/i, /\bthinksystem\b/i, /\bthinkagile\b/i, /\bxclarity\b/i] },
  { vendor: 'Supermicro', patterns: [/\bsupermicro\b/i, /\bsuperblade\b/i, /\bsupertwin\b/i, /\bmotherboard\b/i] }
];

const VENDOR_SKU_PATTERNS = [
  { vendor: 'HPE', regex: /^[A-Z0-9]{6}-B2[1-5]$/i },
  { vendor: 'HPE', regex: /^[A-Z0-9]{6}-(?:[BFHK]2[1-5]|A[AB][0-9])$/i },
  { vendor: 'HPE', regex: /^H[A-Z0-9]{6}$/i }, // Pointnext
  { vendor: 'HPE', regex: /^HU4B[A-Z0-9]+$/i },
  { vendor: 'HPE', regex: /^[A-Z][0-9][A-Z0-9]{3}[A-Z]$/i }, // HPE 6-char hardware SKUs (S3U30C, S2L70C, R2E09A, R0Q21A, Q6Q67A)
  { vendor: 'Cisco', regex: /^UCS-[A-Z0-9-]+$/i },
  { vendor: 'Cisco', regex: /^N9K-[A-Z0-9-]+$/i },
  { vendor: 'Dell', regex: /^\d{3}-[A-Z0-9]{4}$/i }, // 338-CCUR, 400-BDBY
  { vendor: 'Lenovo', regex: /^[0-9]{4}[A-Z0-9]{3}$/i }, // Lenovo 7-char (4 digits + 3 alphanumeric) e.g. 1234ABC
  { vendor: 'Lenovo', regex: /^7[A-Z0-9]{3}[A-Z0-9]{3}$/i }, // Lenovo ThinkSystem machine type e.g. 7D14A00, 7X02CTO
  { vendor: 'Dell', regex: /^G[A-Z0-9]{6}$/i, validator: s => /[A-Z]/.test(s) && /\d/.test(s) }, // Dell 7-char Option-ID (GEYJA1G, GNS29DW)
  { vendor: 'Huawei', regex: /^[0-9]{8}[A-Z0-9]*$/i }
];

const DOMAIN_SIGNATURES = [
  { domain: 'ai_cluster', patterns: [/\b(h100|h200|b200|l40s|a100|nvlink|nvswitch|sxm5|sxm6|hgx|dl380a|8dw|16sw|gb200)\b/i] },
  { domain: 'storage', patterns: [/\b(alletra|nimble|storeonce|msa|powerstore|powervault|netapp|san\s*storage|fibre\s*channel\s*array|controller\s*node\s*pair|drive\s*enclosure|sas\s*expansion)\b/i] },
  { domain: 'networking', patterns: [/\b(switch|top-of-rack|tor|spine|leaf|nexus|aruba\s*cx|catalyst|infiniband\s*switch|optical\s*transceiver|dac\s*cable|breakout|qsfp|sfp28|sfp56)\b/i] },
  { domain: 'archive', patterns: [/\b(tape|msl|storeever|lto-8|lto-9|tape\s*library|tape\s*drive|cartridge)\b/i] },
  { domain: 'server', patterns: [/\b(server|compute|proliant|poweredge|ucs\s*c|thinksystem|chassis|dl380|dl360|r760|r660|c220|c240)\b/i] }
];

/**
 * Detect hardware vendor from text context, part number, and metadata
 * @param {string} text - Description, category, or header text
 * @param {string} [partNumber=''] - SKU or Part Number
 * @param {object} [metadata={}] - Optional companion metadata
 * @returns {string} Normalized vendor name
 */
function detectVendor(text = '', partNumber = '', metadata = {}) {
  const combined = `${text || ''} ${metadata?.vendor || ''} ${metadata?.chassis || ''}`.trim();

  // 1. Explicit metadata
  if (metadata?.vendor && typeof metadata.vendor === 'string') {
    const vNorm = metadata.vendor.toUpperCase();
    if (['HPE', 'DELL', 'HUAWEI', 'CISCO', 'LENOVO', 'SUPERMICRO'].includes(vNorm)) {
      return vNorm === 'HPE' ? 'HPE' : vNorm.charAt(0) + vNorm.slice(1).toLowerCase();
    }
  }

  // 2. Text signatures
  for (const { vendor, patterns } of VENDOR_SIGNATURES) {
    if (patterns.some(p => p.test(combined))) {
      return vendor;
    }
  }

  // 3. Part number regex signatures
  const cleanPn = cleanBaseSKU(partNumber);
  if (cleanPn) {
    for (const { vendor, regex, validator } of VENDOR_SKU_PATTERNS) {
      if (regex.test(cleanPn) && (!validator || validator(cleanPn))) {
        return vendor;
      }
    }
  }

  return 'Generic';
}

/**
 * Detect hardware solution domain
 * @param {string} text - Description, category, or chassis name
 * @param {string} [category=''] - Category name
 * @param {object} [metadata={}] - Optional metadata
 * @returns {string} 'server' | 'storage' | 'networking' | 'ai_cluster' | 'archive'
 */
function detectHardwareDomain(text = '', category = '', metadata = {}) {
  const combined = `${text || ''} ${category || ''} ${metadata?.domain || ''} ${metadata?.chassis || ''}`.trim();

  for (const { domain, patterns } of DOMAIN_SIGNATURES) {
    if (patterns.some(p => p.test(combined))) {
      return domain;
    }
  }

  return 'server';
}

function _extractCpuSpecs(desc, specs) {
  const isCpu = desc.includes('processor') || desc.includes('xeon') || desc.includes('epyc') || desc.includes('cpu');
  const tdpMatch = desc.match(/\b(\d{2,3})\s*w\b/i);
  if (tdpMatch && isCpu) {
    const val = parseInt(tdpMatch[1], 10);
    if (val <= 500) {
      specs.tdpWatts = val;
    }
  }

  const coreMatch = desc.match(/(\d{1,3})\s*(?:-|–)?\s*c(?:ore(?:s)?)?\b/i);
  if (coreMatch) {
    specs.cores = parseInt(coreMatch[1], 10);
  }
}

function _extractFrequencySpecs(desc, specs) {
  const ghzMatch = desc.match(/(\d+\.\d+)\s*ghz\b/i);
  if (ghzMatch) {
    specs.speedGhz = parseFloat(ghzMatch[1]);
  }
  const mhzMatch = desc.match(/(\d{4})\s*mhz\b/i) || desc.match(/(\d{4})\s*mt\/s\b/i);
  if (mhzMatch) {
    specs.speedMhz = parseInt(mhzMatch[1], 10);
  }
}

function _extractMemoryAndDriveSpecs(desc, specs) {
  const memGbMatch = desc.match(/(\d{1,4})\s*gb\b/i);
  if (memGbMatch && (desc.includes('memory') || desc.includes('dimm') || desc.includes('rdimm') || desc.includes('ddr'))) {
    specs.capacityGb = parseInt(memGbMatch[1], 10);
  }

  const driveTbMatch = desc.match(/(\d+(?:\.\d+)?)\s*tb\b/i);
  if (driveTbMatch && (desc.includes('ssd') || desc.includes('hdd') || desc.includes('nvme') || desc.includes('drive'))) {
    specs.driveCapacityTb = parseFloat(driveTbMatch[1]);
  }
}

function _extractPowerSpecs(desc, specs) {
  const psuWattMatch = desc.match(/(\d{3,4})\s*w\b/i);
  if (psuWattMatch && (desc.includes('power supply') || desc.includes('flex slot') || desc.includes('psu'))) {
    specs.wattage = parseInt(psuWattMatch[1], 10);
    if (desc.includes('titanium')) specs.efficiency = 'Titanium';
    else if (desc.includes('platinum')) specs.efficiency = 'Platinum';
    else if (desc.includes('gold')) specs.efficiency = 'Gold';
    else if (desc.includes('-48vdc') || desc.includes('dc power')) specs.efficiency = '-48VDC';
  }
}

function _extractNetworkAndFormFactorSpecs(desc, specs) {
  const netSpeedMatch = desc.match(/(\d{1,3})\s*gb(?:e)?\b/i);
  if (netSpeedMatch && (desc.includes('ethernet') || desc.includes('adapter') || desc.includes('transceiver') || desc.includes('fibre channel') || desc.includes('fc'))) {
    specs.portSpeedGb = parseInt(netSpeedMatch[1], 10);
  }

  if (desc.includes('edsff')) specs.formFactor = 'EDSFF';
  else if (desc.includes('sff')) specs.formFactor = 'SFF';
  else if (desc.includes('lff')) specs.formFactor = 'LFF';
}

/**
 * Extract physical hardware specifications from item text/description
 * @param {object} item - Raw or intermediate item
 * @returns {object} Extracted physical specifications
 */
function extractComponentSpecifications(item = {}) {
  const desc = String(item.description || '').toLowerCase();
  const specs = {};
  _extractCpuSpecs(desc, specs);
  _extractFrequencySpecs(desc, specs);
  _extractMemoryAndDriveSpecs(desc, specs);
  _extractPowerSpecs(desc, specs);
  _extractNetworkAndFormFactorSpecs(desc, specs);
  return specs;
}

/**
 * Detect solution domain across an entire set of BOM items independently of row order
 * @param {Array<object>} items
 * @param {object} [context={}]
 * @returns {string} 'server' | 'storage' | 'networking' | 'ai_cluster' | 'archive'
 */
function detectSolutionDomain(items = [], context = {}) {
  if (context.domain && typeof context.domain === 'string') return context.domain;
  if (!Array.isArray(items) || items.length === 0) return 'server';

  const domains = new Set();
  for (const item of items) {
    const text = `${item.description || item.desc || ''} ${item.category || ''}`;
    const match = DOMAIN_SIGNATURES.find(signature => signature.patterns.some(pattern => pattern.test(text)));
    if (match) domains.add(match.domain);
  }
  // Server components in an array do not make the array a server. Prefer
  // solution identity from the chassis context, then explicit chassis rows.
  if (context.chassis) return detectHardwareDomain(context.chassis, '', context);
  const chassis = items.filter(item => classifyComponentRole(item.category || '', item.description || '') === 'Base Chassis');
  const chassisDomains = new Set(chassis.map(item => detectHardwareDomain(item.description, item.category)));
  if (chassisDomains.size === 1) return [...chassisDomains][0];
  if (chassisDomains.size > 1) return 'mixed';
  if (domains.has('ai_cluster') && domains.has('server') && domains.size === 2) return 'ai_cluster';
  return domains.size === 1 ? [...domains][0] : domains.size > 1 ? 'mixed' : 'unknown';
}

/**
 * Normalize an inbound item into the CanonicalHardwareItem schema
 * Preserves sku identity, pricing metadata, quantity scope, and configuration ownership
 * @param {object} rawItem - Inbound raw item
 * @param {object} [context={}] - Evaluation or parsing context
 * @returns {object} CanonicalHardwareItem
 */
function _extractRawIdentity(rawItem) {
  const rawSku = String(rawItem.sku || rawItem.partNumber || rawItem.itemNumber || '').trim();
  const cleanSku = cleanBaseSKU(rawSku);
  const description = String(rawItem.description || rawItem.desc || rawItem.name || '').trim();
  const category = String(rawItem.category || rawItem.parentCategory || '').trim();
  const subcategory = String(rawItem.subcategory || '').trim();
  const effectiveSku = cleanSku || rawSku;
  return { rawSku, cleanSku, description, category, subcategory, effectiveSku };
}

function _extractNormalizedQuantity(rawItem) {
  let qtyVal = 1;
  if (rawItem.quantity != null) {
    qtyVal = Number(rawItem.quantity);
  } else if (rawItem.qty != null) {
    qtyVal = Number(rawItem.qty);
  }
  if (!Number.isInteger(qtyVal) || qtyVal < 1) {
    throw new Error('Hardware quantity must be a positive integer');
  }
  return qtyVal;
}

function _extractNormalizedPricing(rawItem, quantity) {
  let currency = 'USD';
  if (rawItem.currency) {
    currency = String(rawItem.currency).toUpperCase();
  } else if (rawItem.pricing?.currency) {
    currency = String(rawItem.pricing.currency).toUpperCase();
  }

  const rawPrice = rawItem.unitPriceUsd != null ? rawItem.unitPriceUsd
    : (rawItem.priceUsd != null ? rawItem.priceUsd
    : (rawItem.pricing?.unitPriceUsd != null ? rawItem.pricing.unitPriceUsd
    : (rawItem.price != null ? rawItem.price : rawItem.listPrice)));

  const parsedPrice = require('./sku_resolver.js').extractCatalogItemPrice({ listPrice: rawPrice });
  const validPrice = (currency === 'USD' && parsedPrice.hasPrice) ? parsedPrice.price : null;
  const isResolved = validPrice !== null;
  const extendedPriceUsd = isResolved ? validPrice * quantity : null;

  return {
    validPrice,
    isResolved,
    pricing: {
      unitPriceUsd: validPrice,
      extendedPriceUsd,
      currency,
      originalUnitPrice: parsedPrice.price,
      isResolved
    }
  };
}

function normalizeHardwareItem(rawItem = {}, context = {}) {
  const { rawSku, cleanSku, description, category, subcategory, effectiveSku } = _extractRawIdentity(rawItem);
  const quantity = _extractNormalizedQuantity(rawItem);
  const vendor = detectVendor(description, cleanSku, context);
  const domain = detectHardwareDomain(description, category, context);
  const componentRole = classifyComponentRole(category, description);
  const specifications = extractComponentSpecifications({ ...rawItem, description });
  const { validPrice, isResolved, pricing } = _extractNormalizedPricing(rawItem, quantity);

  const sourceFile = context.filePath || rawItem.provenance?.sourceFile || null;
  const configId = rawItem.configId || rawItem.clusterId || null;

  return {
    ...rawItem,
    sku: effectiveSku,
    cleanSku: effectiveSku,
    partNumber: effectiveSku,
    rawPartNumber: rawSku,
    description,
    quantity,
    category: category || 'Hardware Options',
    subcategory: subcategory || componentRole,
    componentRole,
    vendor,
    domain,
    specifications,
    unitPriceUsd: validPrice,
    priceUsd: validPrice,
    pricing,
    quantityScope: rawItem.quantityScope,
    quantityBasis: rawItem.quantityBasis,
    configId,
    clusterMultiplier: rawItem.clusterMultiplier || 1,
    requirementTag: rawItem.requirementTag || null,
    isResolved,
    provenance: {
      ...rawItem.provenance,
      sourceFile,
      lineNumber: rawItem.lineNumber || null,
      rawItem
    }
  };
}

/**
 * Identify target vendor, product family, and hardware domain from input text and file metadata
 * @param {string} inputText
 * @param {object} [options={}]
 * @returns {object} { vendor, productFamily, domain, confidence, isHpe }
 */
function detectInputVendorAndProduct(inputText = '', options = {}) {
  const text = String(inputText || '').toLowerCase();
  const filePath = String(options.filePath || options.file || '').toLowerCase();
  const combined = `${filePath} ${text}`;

  // Dell detection
  if (/\b(?:dell|powerstore|poweredge|powervault|powerscale|idrac|perc|prosupport)\b/i.test(combined) ||
      /\boption\s*id\b/i.test(combined) ||
      /powerstore_\d{4}t/i.test(combined)) {
    let productFamily = 'Dell Hardware';
    let domain = 'server';
    let confidence = 0.90;

    if (/powerstore/i.test(combined)) {
      productFamily = 'PowerStore';
      domain = 'storage';
      confidence = 0.98;
    } else if (/poweredge/i.test(combined)) {
      productFamily = 'PowerEdge';
      domain = 'server';
      confidence = 0.98;
    } else if (/powervault/i.test(combined)) {
      productFamily = 'PowerVault';
      domain = 'storage';
      confidence = 0.95;
    }
    return { vendor: 'Dell', productFamily, domain, confidence, isHpe: false };
  }

  // Cisco detection
  if (/\b(?:cisco|ucs|nexus|catalyst|intersight|smartnet|vic\s*\d{4})\b/i.test(combined)) {
    let productFamily = 'UCS';
    let domain = 'server';
    let confidence = 0.95;

    if (/nexus|catalyst/i.test(combined)) {
      productFamily = 'Nexus / Catalyst';
      domain = 'networking';
      confidence = 0.98;
    }
    return { vendor: 'Cisco', productFamily, domain, confidence, isHpe: false };
  }

  // Lenovo detection
  if (/\b(?:lenovo|thinksystem|thinkagile|xclarity)\b/i.test(combined)) {
    return { vendor: 'Lenovo', productFamily: 'ThinkSystem', domain: 'server', confidence: 0.95, isHpe: false };
  }

  // HPE detection
  if (/\b(?:hpe|proliant|synergy|alletra|storeever|storeonce|cray|pointnext|ilo|smart\s*array|dl380|dl360|dl145|dl580|sy480|sn3600b|msl3040|gx5000)\b/i.test(combined)) {
    let productFamily = 'ProLiant';
    let domain = 'server';
    const confidence = 0.98;

    if (/alletra|storeonce/i.test(combined)) {
      productFamily = 'Alletra';
      domain = 'storage';
    } else if (/synergy|sy480|f32/i.test(combined)) {
      productFamily = 'Synergy';
      domain = 'composite';
    } else if (/storeever|msl/i.test(combined)) {
      productFamily = 'StoreEver';
      domain = 'archive';
    } else if (/sn3600b/i.test(combined)) {
      productFamily = 'SAN Switch';
      domain = 'networking';
    } else if (/gx5000|cray/i.test(combined)) {
      productFamily = 'Cray';
      domain = 'server';
    }
    return { vendor: 'HPE', productFamily, domain, confidence, isHpe: true };
  }

  return { vendor: 'HPE', productFamily: 'ProLiant', domain: 'server', confidence: 0.60, isHpe: true };
}

module.exports = {
  detectVendor,
  detectHardwareDomain,
  detectSolutionDomain,
  detectInputVendorAndProduct,
  extractComponentSpecifications,
  normalizeHardwareItem,
  VENDOR_SIGNATURES,
  DOMAIN_SIGNATURES
};
