'use strict';
/**
 * scripts/lib/product_meta.js — Universal Product Meta Detection
 *
 * Consolidated parser for detecting product family, generation, and clean model shorthand
 * across ProLiant, Synergy, Alletra, Nimble, StoreOnce, MSA, StoreEver, Cray, etc.
 */

const FAMILY_PATTERNS = [
  { family: 'SAN', pattern: /\bsn\s*\d{4}[a-z]\b|fibre\s+channel\s+switch/i },
  { family: 'ProLiant', pattern: /proliant|\b[DMR]L\s*\d{3}a?\b/i },
  { family: 'Synergy', pattern: /synergy|\bSY\d{3}\b/i },
  { family: 'Alletra', pattern: /alletra/i },
  { family: 'Nimble', pattern: /nimble/i },
  { family: 'StoreOnce', pattern: /storeonce/i },
  { family: 'MSA', pattern: /msa/i },
  { family: 'StoreEver', pattern: /msl|storeever|tape/i },
  { family: 'Cray', pattern: /cray|gx\d/i },
  { family: 'Superdome', pattern: /superdome/i },
  { family: 'Edgeline', pattern: /edgeline/i },
  { family: 'SimpliVity', pattern: /simplivity/i },
  { family: 'Aruba', pattern: /aruba/i },
  { family: 'PowerEdge', pattern: /poweredge|\b(r[6789]\d{2}|c6\d{3})\b/i },
  { family: 'PowerStore', pattern: /powerstore/i },
  { family: 'PowerVault', pattern: /powervault/i },
  { family: 'UCS', pattern: /cisco\s*ucs|\b(c220|c240|b200)\b/i },
  { family: 'Nexus', pattern: /nexus|\bn9k\b/i },
  { family: 'Catalyst', pattern: /catalyst/i },
  { family: 'Networking', pattern: /ethernet\s+switch|network\s+switch|\brouter\b/i },
  { family: 'ThinkSystem', pattern: /thinksystem|\bsr\d{3}\b/i }
];

function detectProductFamily(fullText) {
  for (const { family, pattern } of FAMILY_PATTERNS) {
    if (pattern.test(fullText)) return family;
  }
  return 'General';
}

function parseProductMeta(rawText, pageTitle = '') {
  const heading = String(rawText || '').trim().replace(/_/g, ' ');
  const ownedModule = heading.match(/^(?:HPE )?(Synergy 4[- ]?port Frame Link Module|(?:Synergy )?Brocade 64Gb (?:FC Module|Fibre Channel Module for (?:HPE )?Synergy))(?:\s*(?:#\d+|\[[A-Z0-9-]+\]))?$/i);
  if (ownedModule) {
    const cleanName = /Brocade/i.test(ownedModule[1])
      ? 'Synergy_Brocade_64Gb_FC_Module' : 'Synergy_4Port_Frame_Link_Module';
    return { family: 'Synergy', gen: 'General', cleanName };
  }
  if (/^(?:[A-Z0-9-]+\s+-\s+)?(?:HPE\s+)?Synergy[\s_]*12000(?:\s+(?:Configure-to-order|CTO))?(?:[\s_]+Frame(?:\s+Chassis)?)?(?:\s*(?:#\d+|\[[A-Z0-9-]+\]))?\s*$/i.test(String(rawText || '').trim())) {
    return { family: 'Synergy', gen: 'General', cleanName: 'Synergy_12000_Frame' };
  }
  return parseModelAndGeneration(rawText, pageTitle);
}

function _detectAlletraMpProduct(fullText) {
  const mpMatch = fullText.match(/\balletra(?:\s+storage)?(?:\s+mp)?\s+([a-z]\d{4,5}[a-z]?)(?![-a-z0-9])/i)
    || (/\balletra\b/i.test(fullText) ? fullText.match(/\b([bx]\d{4,5}[a-z]?)(?![-a-z0-9])/i) : null);
  return mpMatch ? { family: 'Alletra', gen: 'Storage', cleanName: `Alletra_MP_${mpMatch[1].toUpperCase()}` } : null;
}

function _normalizeExtractedModelName(rawModel) {
  let model = rawModel.trim();
  if (/^SN\s*\d{4}[a-z]$/i.test(model)) model = model.replace(/\s+/g, '').toUpperCase();
  else if (/^DL\s*(\d{3})\s*(a?)$/i.test(model)) {
    const m = model.match(/^DL\s*(\d{3})\s*(a?)$/i);
    model = `DL${m[1]}${m[2] ? m[2].toLowerCase() : ''}`;
  } else if (/^(?:ML|RL|SY)\s*(\d{3})$/i.test(model)) {
    const m = model.match(/^([A-Z]{2})\s*(\d{3})$/i);
    model = `${m[1].toUpperCase()}${m[2]}`;
  } else {
    model = model.replace(/\s+/g, '_');
  }
  if (/100Gb|Virtual_Connect|F32/i.test(model)) model = 'SY100Gb_F32';
  if (/^Synergy_(\d{3})$/i.test(model)) model = model.replace(/^Synergy_/i, 'SY');
  return model;
}

function parseModelAndGeneration(rawText, pageTitle) {
  const fullText = `${rawText || ''} ${pageTitle || ''}`.replace(/_/g, ' ');
  if (/\b(?:SY100Gb|100Gb)\s+F32\b/i.test(fullText)) {
    return { family: 'Synergy', gen: 'General', cleanName: 'SY100Gb_F32_Module' };
  }
  const alletraMp = _detectAlletraMpProduct(fullText);
  if (alletraMp) return alletraMp;

  const genMatch = fullText.match(/Gen\d+(?:Plus)?/i);
  const shortGenMatch = !genMatch ? fullText.match(/\b(?:DL|ML|RL|SY)\s*\d+[a-z]?\s+G(\d+)\b/i) : null;
  let gen = genMatch ? genMatch[0] : (shortGenMatch ? `Gen${shortGenMatch[1]}` : 'General');
  if (gen === 'General' && /tape|msl|storeever/i.test(fullText)) gen = 'Tape';
  if (gen === 'General' && /alletra|nimble|storeonce|msa|simplivity/i.test(fullText)) gen = 'Storage';
  if (gen === 'General' && /\bsn\s*\d{4}[a-z]\b|fibre\s+channel\s+switch/i.test(fullText)) gen = 'FC';

  const family = detectProductFamily(fullText);
  const modelMatch = fullText.match(/\b(SN\s*\d{4}[a-z]|DL\s*\d{3}\s*a?|ML\s*\d{3}|RL\s*\d{3}|SY\s*\d{3}|Synergy\s*\d+|GX\s*\d{4}|MicroServer|MSL\s*\d{4}|Alletra\s*\d{4}|Nimble\s*[A-Z0-9]+|StoreOnce\s*\d{4}|MSA\s*\d{4}|2060|2062|1060|2050|5010|5030|5050|6000|9000|Virtual\s*Connect|VC\s*\d+Gb|100Gb\s*F32)\b/i);
  const formFactorMatch = fullText.match(/\b(SFF|LFF|EDSFF|NHP)\b/i) || fullText.match(/\b(Module|Frame|Rack|Enclosure|Storage|CTO)\b/i);

  let cleanName = '';
  if (modelMatch) {
    const model = _normalizeExtractedModelName(modelMatch[0]);
    const isRackOrBlade = /^(?:DL|ML|RL|SY)\d/i.test(model);
    const ff = !isRackOrBlade && !['SAN', 'StoreEver'].includes(family) && formFactorMatch ? formFactorMatch[0].toUpperCase() : '';
    cleanName = `${model}${gen && gen !== 'General' ? '_' + gen : ''}${ff ? '_' + ff : ''}`;
  } else {
    cleanName = rawText
      .replace(/Collapse All|Expand All|Expand Subsections|Undo Selection|Remove Defaults|View HPE Recommended only/gi, '')
      .replace(/\b[A-Z0-9]{3,8}-[A-Z0-9]{3,4}\b/gi, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
  }

  cleanName = cleanName
    .replace(/^HPE_/i, '')
    .replace(/_[A-Z0-9]{5,8}-[A-Z0-9]{3,4}$/i, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_');

  return { family, gen, cleanName };
}

// Declarative fallback component mapping table with hierarchical weight priority
// Highest weights: Chassis, Specific Accessories (Battery, Transceiver, Cable Kit), Processor, Memory -> GPUs, Storage & Controllers -> Adapters & Fabric -> Infrastructure & Support
const DEFAULT_ROLE_MAPPINGS = [
  { role: 'Base Chassis', keywords: ['chassis cto', 'cto server', 'base chassis', 'configure-to-order server', 'configure-to-order compute module', 'configure-to-order chassis', 'base system', 'compute module', 'frame cto', 'cto chassis', 'cto rack'] },
  { role: 'Storage Battery', keywords: ['smart storage battery', 'battery', 'lithium-ion battery', 'bbu', 'supercapacitor', 'energy storage'] },
  { role: 'Transceiver', keywords: ['transceiver', 'optical transceiver', 'sfp28 sr', 'sfp28 lr', 'qsfp28 sr', 'qsfp28 lr', 'sfp56', 'qsfp56', 'qsfp-dd', 'direct attach copper', 'dac cable', 'active optical cable', 'aoc cable'] },
  { role: 'Cable Kit', keywords: ['cable', 'cable kit', 'power cable', 'power cord', 'jumper cord', 'lug kit', 'box 1/2 cable', 'enablement kit', 'fiber optic', 'om3', 'om4', 'lc to lc', 'serial cable', 'side-by-side cable', 'nvlink bridge', 'nvlink', 'riser cable', 'gpu aux cable', 'internal cable kit', 'controller cable'] },
  { role: 'Processor', keywords: ['processor', 'xeon', 'epyc'] },
  { role: 'Memory', keywords: ['memory', 'rdimm', 'ddr5', 'ddr4', 'dimm blank', 'mrdimm', 'lrdimm'] },
  { role: 'GPU / Accelerator', keywords: ['gpu', 'accelerator', 'nvidia', 'tesla', 'quadro', 'radeon', 'rtx', 'h100', 'h200', 'b200', 'l40s', 'mi300', 'instinct', 'gaudi'] },
  { role: 'Storage Controller', keywords: ['storage controller', 'controller', 'raid', 'mr416i', 'mr932i', 'sr932i', 'smart array', 'vroc', 'megaraid', 'smartraid', 'tri-mode controller'] },
  { role: 'Boot Device', keywords: ['boot device', 'ns204i-u', 'ns204i-p', 'boot optimized', 'boss-s', 'm.2 boot'] },
  { role: 'Drive Cage / Drive', keywords: ['drive', 'cage', 'hdd', 'ssd', 'nvme', 'media bay', 'drive blank', 'no drive', 'drive enclosure', 'edsff'] },
  { role: 'Fibre Channel HBA', keywords: ['fibre channel', 'host bus adapter', 'hba', 'qlogic', 'emulex'] },
  { role: 'Network Adapter', keywords: ['network', 'ethernet', 'ocp', 'adapter', 'bcm57', 'e810', 'mellanox', 'broadcom'] },
  { role: 'PCIe Riser', keywords: ['riser', 'riser kit', 'primary riser', 'secondary riser', 'tertiary riser', 'retimer', 'paddle card', 'pcie rear', 'rear fio kit'] },
  { role: 'Cooling / Thermal', keywords: ['cold plate', 'liquid cooling', 'direct liquid cooling', 'dlc module', 'fan kit', 'fan', 'cooling', 'heatsink', 'heat sink'] },
  { role: 'Security & Platform Trust', keywords: ['tpm', 'trusted platform module', 'intrusion detection', 'chassis intrusion', 'security bezel', 'bezel lock', 'key manager'] },
  { role: 'Power Supply', keywords: ['flex slot', '-48vdc', 'hot plug power supply', 'titanium power', 'platinum power', 'power supply', 'ps kit'] },
  { role: 'Operating System / License', keywords: ['software', 'operating system', 'windows server', 'red hat', 'suse', 'license', 'oneview', 'e-ltu', 'e-rtu', 'vmware', 'ilo', 'certificate', 'password fio', 'ras os control', 'flexible ltu', 'ml dev env', 'virtual workstation', 'cloudera'] },
  { role: 'Service & Support', keywords: ['support', 'service', 'tech care', 'warranty', 'pointnext', 'installation', 'startup', 'deployment', 'prosupport', 'smartnet', 'hi-care', 'foundation care', 'education', 'learning credits'] },
  { role: 'Chassis Infrastructure', keywords: ['infrastructure', 'bezel', 'rail', 'management arm', 'cma', 'insight display', 'blank kit', 'localization', 'ambient temperature', 'tracking', 'supply chain', 'ce mark', 'energy star', 'fio trigger', 'security kit'] }
];

const INFRASTRUCTURE_KEYWORDS = ['rail', 'cable management', 'cma', 'insight display', 'bezel kit', 'blank kit'];
const INFRASTRUCTURE_EXCLUSION_KEYWORDS = ['processor', 'memory', 'power', 'controller', 'adapter'];
const BASE_CHASSIS_KEYWORDS = ['cto server', 'base chassis', 'configure-to-order server', 'configure-to-order compute module', 'configure-to-order chassis', 'compute module', 'cto rack', 'cto chassis'];

function isChassisInfrastructure(desc) {
  if (INFRASTRUCTURE_KEYWORDS.some(k => desc.includes(k))) return true;
  if (desc.includes('infrastructure') && !INFRASTRUCTURE_EXCLUSION_KEYWORDS.some(k => desc.includes(k))) return true;
  return false;
}

function isBaseChassis(desc) {
  if (/\b(?:kit|cable|cooling|baffle|heatsink|heat sink)\b/i.test(desc)) return false;
  if (BASE_CHASSIS_KEYWORDS.some(k => desc.includes(k))) return true;
  if (desc.includes('base') && desc.includes('chassis')) return true;
  if (desc.includes('server') && desc.includes('cto')) return true;
  return false;
}

function _isSoftwareOrServiceText(text) {
  return /\b(?:e-[lr]tu|license|subscription|saas|education|learning\s*credits|virtual\s*workstation|ml\s*dev\s*env|integrat(?:ion)?\s*svc|tech\s*care|foundation\s*care|pointnext|prosupport|smartnet|hi-care)\b|\bsvc\b|\bsoftware\b|\b(?:ml|ai|gpu)\b[^.\n]*\bsw\b|\bsub\b(?=\s+(?:e-[lr]tu|\d+\s*y))/i.test(String(text || ''));
}

function _classifyPrimaryInfrastructureRole(desc) {
  if (/\b(?:service|support|svc|tech\s*care|foundation\s*care|pointnext|prosupport|smartnet|hi-care|education|learning\s*credits)\b/i.test(desc)
    && !/\b(?:raid\s*setting|fio\s*setting|bracket|bezel|rail|cable|heatsink|fan)\b/i.test(desc)) {
    return 'Service & Support';
  }
  if (/\b(?:e-[lr]tu|saas|software|license|subscription|virtual\s*workstation|ml\s*dev\s*env)\b/i.test(desc)
    && !/\b(?:cable|kit|bracket|riser|transceiver|heatsink|raid\s*setting|enablement\s*kit)\b/i.test(desc)) {
    return 'Operating System / License';
  }
  if (/\b(?:lto[-\s]?[3-9]|ultrium)\b/i.test(desc) && !/\b(?:software|license|ltu|support|service|cable|cord)\b/i.test(desc)) {
    if (/\b(?:cartridge|worm|cleaning|bar\s*code|media|pack)\b/i.test(desc)) return 'Storage Media';
    if (/\b(?:drive|upgrade\s*kit)\b/i.test(desc)) return 'Tape Drive';
  }
  if (/virtual\s*connect|\binterconnect\b|\bvc\s*\d+\s*gb\s*f32\b/i.test(desc) && !/\b(cable|transceiver|adapter|kit)\b/i.test(desc)) return 'Fabric Interconnect';
  if (/\bswitch\b/i.test(desc) && !/fibre channel|\b(fc|kit|upgrade|license|cable|transceiver|adapter|rail|tray)\b/i.test(desc)) return 'Network Switch';
  if (/synergy.*\b(frame|enclosure)\b/i.test(desc) && !/\b(kit|blank|rail|cable)\b/i.test(desc)) return 'Composable Enclosure';
  if (/\b(?:fibre channel|fc)\s+switch\b/i.test(desc) && !/\b(support|service|upgrade|license|kit)\b/i.test(desc)) return 'SAN Switch';
  if (/\bupgrade\s+license\s+with\s+transceiver\s+kit\b/i.test(desc)) return 'Port Upgrade Bundle';
  if (isChassisInfrastructure(desc)) return 'Chassis Infrastructure';
  if (isBaseChassis(desc)) return 'Base Chassis';
  return null;
}

function _classifyAccessoryOrInterconnectRole(desc) {
  if (desc.includes('smart storage battery') || (desc.includes('battery') && (desc.includes('storage') || desc.includes('controller') || desc.includes('bbu') || desc.includes('capacitor')))) {
    return 'Storage Battery';
  }
  if (/\bdirect\s*attach\b/i.test(desc) && /\b(?:cage|sff|lff|edsff|bay|storage|fio\s*bundle|backplane)\b/i.test(desc)) {
    if (/\bcage\b/i.test(desc) && !/\bcable\s*kit\b/i.test(desc)) return 'Drive Cage / Drive';
    if (/\bcable\b/i.test(desc)) return 'Cable Kit';
  }
  if (desc.includes('transceiver') || desc.includes('optical transceiver') || desc.includes('dac cable') || desc.includes('direct attach copper') || desc.includes('active optical cable')) {
    return 'Transceiver';
  }
  if (/\b(?:cable\s*kit|internal\s*cable|power\s*cable|power\s*cord|jumper\s*cord|lug\s*kit|splitter\s*cable|y-cable|aux\s*cable|riser\s*cable|sas\s*cable|sata\s*cable|gpu\s*aux)\b/i.test(desc) ||
      (desc.includes('cable') && (desc.includes('controller') || desc.includes('riser') || desc.includes('gpu') || desc.includes('storage')))) {
    return 'Cable Kit';
  }
  return null;
}

function _isExcludedRoleForComponent(role, desc) {
  if (role === 'Base Chassis') return true;
  if (role === 'GPU / Accelerator' && (desc.includes('cable') || desc.includes('cord') || _isSoftwareOrServiceText(desc))) return true;
  if (role === 'Network Adapter' && (desc.includes('enablement') || desc.includes('cable') || desc.includes('cord') || desc.includes('transceiver'))) return true;
  if (role === 'Storage Controller' && (desc.includes('cable') || desc.includes('cord') || desc.includes('battery'))) return true;
  if (role === 'PCIe Riser' && (desc.includes('cable') || desc.includes('cord'))) return true;
  return false;
}

function _isServiceSku(desc) {
  return /^h[a-z0-9]{6}/i.test(desc) || /^hu4b/i.test(desc) || /^803-[a-z0-9]+/i.test(desc) || /^con-snt/i.test(desc) || desc.includes('prosupport') || desc.includes('smartnet') || desc.includes('pointnext');
}

function _resolveProfileMappings(profile) {
  const profileMappings = profile && profile.component_mapping ? profile.component_mapping : null;
  if (!profileMappings || Object.keys(profileMappings).length === 0) {
    return DEFAULT_ROLE_MAPPINGS;
  }
  const knownRoles = new Set(DEFAULT_ROLE_MAPPINGS.map(({ role }) => role));
  const mappings = DEFAULT_ROLE_MAPPINGS.map(({ role, keywords }) => ({
    role,
    keywords: Array.from(new Set([...keywords, ...(profileMappings[role] || [])]))
  }));
  for (const [role, keywords] of Object.entries(profileMappings)) {
    if (!knownRoles.has(role)) mappings.push({ role, keywords });
  }
  return mappings;
}

/**
 * Dynamically classify component role from category name and item description.
 * Utilizes configuration profile for overrides, falls back to default logic.
 * @param {string} categoryName 
 * @param {string} itemDescription 
 * @param {object} profile Optional profile object loaded from profile_loader.js
 * @returns {string} Dynamic component role
 */
function classifyComponentRole(categoryName = '', itemDescription = '', profile = null) {
  const cat = String(categoryName).toLowerCase();
  const desc = String(itemDescription).toLowerCase();

  const primaryRole = _classifyPrimaryInfrastructureRole(desc);
  if (primaryRole) return primaryRole;

  const accessoryRole = _classifyAccessoryOrInterconnectRole(desc);
  if (accessoryRole) return accessoryRole;

  const mappings = _resolveProfileMappings(profile);
  for (const { role, keywords } of mappings) {
    if (_isExcludedRoleForComponent(role, desc)) continue;
    if (keywords.some(k => cat.includes(k) || desc.includes(k))) {
      return role;
    }
  }

  if (_isServiceSku(desc)) {
    return 'Service & Support';
  }

  return 'Option Component';
}

// Declarative Subcategory Synthesis Rules (SonarQube CC-reduction)
const SUBCATEGORY_SYNTHESIS_RULES = [
  // 1. Processors
  { name: 'Energy Star Configuration Presets', match: t => t.includes('energy star') },
  { name: 'Intel Xeon 6th Gen Scalable Processors', match: t => t.includes('xeon 6') || t.includes('6710e') || t.includes('6730p') || t.includes('6780e') || t.includes('6700') || t.includes('processor for hpe') },
  { name: 'Intel Xeon Scalable Processors', match: t => !t.includes('power supply') && !t.includes('flex slot') && !t.includes('psu') && !t.includes('transceiver') && (t.includes('xeon') || ((t.includes('platinum') || t.includes('gold') || t.includes('silver') || t.includes('bronze')) && (t.includes('processor') || t.includes('cpu') || t.includes('scalable')))) },
  { name: 'AMD EPYC Scalable Processors', match: t => t.includes('epyc') || t.includes('9004') || t.includes('9005') || t.includes('9754') },

  // 2. Thermal & Cooling
  { name: 'Standard & Performance Heat Sinks', match: t => t.includes('heat sink') || t.includes('heatsink') },
  { name: 'High Performance & Standard Fan Kits', match: t => t.includes('fan kit') || t.includes('fan') },

  // 3. Memory
  { name: 'DDR5 Registered Smart Memory', match: t => t.includes('ddr5') || t.includes('smart memory') || t.includes('rdimm') || t.includes('cas-52') },
  { name: 'DDR4 Registered Smart Memory', match: t => t.includes('ddr4') },
  { name: 'Memory Blank Kits', match: t => t.includes('dimm blank') || t.includes('memory blank') },

  // 4. Storage Controllers & Batteries
  { name: 'Tri-Mode MegaRAID Storage Controllers', match: t => t.includes('mr416') || t.includes('mr216') || t.includes('mr408') || t.includes('megaraid') },
  { name: 'Tri-Mode SmartRAID Storage Controllers', match: t => t.includes('sr932') || t.includes('sr416') || t.includes('smartraid') },
  { name: 'Smart Array SAS Controllers', match: t => t.includes('smart array') || t.includes('e208') || t.includes('p408') || t.includes('p816') },
  { name: 'Intel VROC RAID Enablement', match: t => t.includes('vroc') && !/\b(?:e-[lr]tu|license|subscription|sub)\b/i.test(t) },
  { name: 'Smart Storage Batteries', match: t => t.includes('smart storage battery') || t.includes('battery') },

  // 5. PCIe Risers & Retimers
  { name: 'Primary PCIe Risers', match: t => t.includes('primary riser') || t.includes('pri riser') },
  { name: 'Secondary PCIe Risers', match: t => t.includes('secondary riser') || t.includes('sec riser') },
  {
    name: 'Tertiary PCIe Risers',
    match: t => (t.includes('tertiary riser') || t.includes('tert riser') || (t.includes('tertiary') && t.includes('riser')))
      && !t.includes('drive cage') && !t.includes('sff') && !t.includes('lff') && !t.includes('direct attach') && !t.includes('media bay')
  },
  { name: 'PCIe Riser Kits', match: t => t.includes('riser') },

  // 5b. Graphics & GPU Accelerators
  { name: 'GPU Accelerators', match: t => !_isSoftwareOrServiceText(t) && /\b(?:accelerator|gpu|nvidia|rtx|h100|h200|b100|b200|gb200|l40s?|a100|mi\d{3}[a-z]?|instinct|gaudi)\b/i.test(t) },

  // 6. Cables & Enablement
  { name: 'Storage Controller Cable Kits', match: t => t.includes('box 1/2') || t.includes('box 1') || t.includes('box 2') || t.includes('cage cable') || t.includes('controller cable') || (t.includes('direct attach') && !t.includes('copper') && !t.includes('sfp') && !t.includes('qsfp') && (t.includes('cable') || !/\b(?:cage|media\s*bay|fio\s*bundle|bundle\s*kit|\d*(?:sff|lff|edsff))\b/i.test(t))) },
  { name: 'Drive Blank & FIO Enablement Kits', match: t => t.includes('no drive') || t.includes('drive blank') },

  // 7. Drive Enclosures & Storage Media
  { name: 'LTO Tape Drives', match: t => /\b(?:lto[-\s]?[3-9]|ultrium)\b/i.test(t) && /\bdrive\b/i.test(t) && !/\bcartridge\b/i.test(t) },
  { name: 'LTO Tape Media & Cartridges', match: t => /\b(?:lto[-\s]?[3-9]|ultrium)\b/i.test(t) && /\b(?:cartridge|worm|cleaning|bar\s*code|media)\b/i.test(t) },
  { name: 'SFF Drive Cages & Enablement', match: t => t.includes('sff') && (t.includes('cage') || t.includes('bay') || t.includes('enclosure') || t.includes('drive') || (t.includes('direct attach') && !t.includes('copper') && !t.includes('cable'))) },
  { name: 'LFF Drive Cages & Enablement', match: t => t.includes('lff') && (t.includes('cage') || t.includes('bay') || t.includes('enclosure') || t.includes('drive') || (t.includes('direct attach') && !t.includes('copper') && !t.includes('cable'))) },
  { name: 'EDSFF Drive Cages & Enablement', match: t => t.includes('edsff') && (t.includes('cage') || t.includes('bay') || t.includes('enclosure') || t.includes('drive') || (t.includes('direct attach') && !t.includes('copper') && !t.includes('cable'))) },
  { name: 'Solid State Drives (NVMe/SAS/SATA)', match: t => t.includes('ssd') || t.includes('nvme') || t.includes('read intensive') || t.includes('mixed use') || t.includes('write intensive') },
  { name: 'Hard Disk Drives (SAS/SATA)', match: t => t.includes('hdd') || t.includes('hard drive') || /\b(?:10k|7\.2k|15k)\b/.test(t) },

  // 8. Networking & Fabrics
  { name: 'OCP3 Networking Adapters', match: t => t.includes('ocp3') || t.includes('ocp') },
  { name: 'PCIe Networking Adapters', match: t => t.includes('adapter') || t.includes('bcm57') || t.includes('intel e810') || t.includes('mellanox') || t.includes('broadcom') || t.includes('base-t') || t.includes('ethernet') },
  { name: 'Optical Transceivers & DAC Cables', match: t => t.includes('transceiver') || t.includes('sfp28') || t.includes('qsfp28') || t.includes('sfp56') || /\bdac\b/.test(t) },
  { name: 'Fibre Channel Host Bus Adapters', match: t => t.includes('fibre channel') || t.includes('hba') || t.includes('qlogic') || t.includes('emulex') },

  // 9. Power & Infrastructure
  { name: '-48VDC Power Supplies & Cable Kits', match: t => t.includes('-48vdc') || t.includes('dc power') || t.includes('lug kit') },
  { name: 'Flex Slot Power Supplies', match: t => t.includes('titanium') || t.includes('platinum') || t.includes('flex slot') || t.includes('power supply') || t.includes('ps kit') },
  { name: 'Power Cords & Jumper Cables', match: t => t.includes('power cord') || t.includes('jumper cord') || t.includes('iec') },
  { name: 'Chassis Infrastructure & Rail Kits', match: t => t.includes('bezel') || t.includes('rail') || t.includes('cma') || t.includes('cable management') },

  // 10. Software & Licenses
  { name: 'Server Management & Operating System Licenses', match: t => /\b(?:ilo|oneview|ops management|e-ltu|e-rtu|license|subscription|windows server|red hat|suse|ml dev env|virtual workstation|cloudera)\b/i.test(t) || (/\bvroc\b/i.test(t) && /\b(?:e-[lr]tu|license|sub)\b/i.test(t)) }
];

/**
 * Synthesize a clean, descriptive subcategory name from category name, table descriptions, and rules.
 * Used when portal scraping yields unclassified (Sub-table) or generic fallback names.
 * @param {string} parentCategory E.g. 'Processor', 'Memory', 'Power Supplies'
 * @param {Array<string>|string} itemDescriptions Array of descriptions or concatenated string
 * @param {Array<string>} [tableRules] Optional table-level rules
 * @returns {string} Synthesized subcategory name
 */
function synthesizeSubcategoryName(parentCategory = '', itemDescriptions = [], tableRules = []) {
  const descsText = Array.isArray(itemDescriptions) ? itemDescriptions.join(' ') : String(itemDescriptions || '');
  const rulesText = Array.isArray(tableRules) ? tableRules.join(' ') : String(tableRules || '');
  const text = `${descsText} ${rulesText}`.toLowerCase();

  if (/network|interconnect/i.test(parentCategory) && /transceiver|qsfp|sfp\+|sfp28|direct attach copper|optical cable/.test(text)
      && !/pcie|ocp3|ethernet adapter|edsff|sff|lff|drive\s*cage|box\s*\d|storage|internal\s*cable|controller|bundle\s*kit/i.test(text)) {
    return 'Optical Transceivers & DAC Cables';
  }

  for (const rule of SUBCATEGORY_SYNTHESIS_RULES) {
    if (rule.match(text)) {
      return rule.name;
    }
  }

  const cat = String(parentCategory || '').trim();
  return cat && cat !== 'Unknown' ? `${cat} Options` : 'System Options';
}

module.exports = {
  parseProductMeta,
  classifyComponentRole,
  synthesizeSubcategoryName,
  isBaseChassis,
  DEFAULT_ROLE_MAPPINGS,
  SUBCATEGORY_SYNTHESIS_RULES
};
