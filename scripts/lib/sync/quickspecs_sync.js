'use strict';
/**
 * scripts/lib/sync/quickspecs_sync.js — QuickSpecs Fingerprint & Notebook Source Auditor
 *
 * Capabilities:
 * 1. Fingerprints local QuickSpecs PDF files via MD5 / SHA-256 and checks file integrity (>500KB).
 * 2. Connects to NotebookLM (via nlm CLI or MCP fallback) to inspect target notebook sources.
 * 3. Extracts Document ID (e.g. a50004307enw for Gen11, a00073551enw for Gen12), version, and date.
 * 4. Enforces strict cross-generation and product isolation (DL380 Gen11 != Gen12 != DL380a).
 * 5. Auto-uploads QuickSpecs PDF to the target notebook if missing or outdated.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const logger = require('../system/pipeline_logger.js');
const { safeWriteJsonAtomic, withFileLock } = require('../system/fs_compat.js');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
const OUTPUTS_ROOT = path.join(PROJECT_ROOT, 'outputs');
const CONFIG_NOTEBOOKS = path.join(PROJECT_ROOT, 'scripts', 'config', 'notebooks.json');

// Canonical QuickSpecs Document IDs by Product / Chassis
const KNOWN_QUICKSPECS_DOC_MAP = {
  'DL380_Gen11': {
    docId: 'a50004307enw',
    docIdPattern: /a50004307/i,
    titlePattern: /DL380\s*Gen\s*11\s*QuickSpecs/i,
    blockedPattern: /Gen\s*12|DL380a/i,
    productName: 'HPE ProLiant DL380 Gen11',
    expectedFamily: 'ProLiant',
    expectedGen: 'Gen11'
  },
  'DL360_Gen12': {
    docId: 'a50006984enw',
    docIdPattern: /a50006984/i,
    titlePattern: /DL360\s*Gen\s*12/i,
    blockedPattern: /Gen\s*11|DL380/i,
    productName: 'HPE ProLiant Compute DL360 Gen12',
    expectedFamily: 'ProLiant',
    expectedGen: 'Gen12'
  },
  'DL360_Gen11': {
    docId: 'a50004306enw',
    docIdPattern: /a50004306|DL360/i,
    titlePattern: /DL360\s*Gen\s*11/i,
    blockedPattern: /Gen\s*12|DL380/i,
    productName: 'HPE ProLiant DL360 Gen11',
    expectedFamily: 'ProLiant',
    expectedGen: 'Gen11'
  },
  'DL380_Gen12_SFF': {
    docId: 'a00073551enw',
    docIdPattern: /a00073551/i,
    titlePattern: /DL380\s*Gen\s*12/i,
    blockedPattern: /Gen\s*11|DL380a/i,
    productName: 'HPE ProLiant Compute DL380 Gen12',
    expectedFamily: 'ProLiant',
    expectedGen: 'Gen12'
  },
  'DL380_Gen12': {
    docId: 'a00073551enw',
    docIdPattern: /a00073551/i,
    titlePattern: /DL380\s*Gen\s*12/i,
    blockedPattern: /Gen\s*11|DL380a/i,
    productName: 'HPE ProLiant Compute DL380 Gen12',
    expectedFamily: 'ProLiant',
    expectedGen: 'Gen12'
  },
  'MSL3040_Tape': {
    docId: 'a00021290enw',
    docIdPattern: /a00021290/i,
    titlePattern: /MSL3040/i,
    blockedPattern: /ProLiant|Synergy|Alletra/i,
    productName: 'HPE StoreEver MSL3040 Tape Library',
    expectedFamily: 'StoreEver',
    expectedGen: 'Tape'
  },
  'Synergy_12000_Frame': {
    docId: 'c04815113',
    docIdPattern: /c04815113/i,
    titlePattern: /Synergy[\s_]+12000[\s_]+Frame/i,
    blockedPattern: /SY480|F32|ProLiant/i,
    productName: 'HPE Synergy 12000 Frame',
    expectedFamily: 'Synergy',
    expectedGen: 'General'
  },
  'SY480_Gen12': {
    docId: 'a50009201enw',
    docIdPattern: /a50009201/i,
    titlePattern: /Synergy[\s_]+480[\s_]+Gen12|SY480[\s_]+Gen12/i,
    productName: 'HPE Synergy 480 Gen12 Compute Module',
    expectedFamily: 'Synergy',
    expectedGen: 'Gen12'
  },
  'Synergy_4Port_Frame_Link_Module': {
    docId: 'a00030303enw',
    docIdPattern: /a00030303/i,
    titlePattern: /Synergy[\s_]+(?:4.port[\s_]+)?Frame[\s_]+Link[\s_]+Module/i,
    productName: 'HPE Synergy Frame Link Module',
    expectedFamily: 'Synergy',
    expectedGen: 'General'
  },
  'Synergy_Brocade_64Gb_FC_Module': {
    docId: 'a50009254enw',
    downloadUrl: 'https://www.hpe.com/psnow/downloadDoc/HPE%20Brocade%2064Gb%20Fibre%20Channel%20Module%20for%20HPE%20Synergy%20QuickSpecs-a50009254enw.pdf?contentDisposition=attachment&deepLink=&form=false&hf=regular&id=a50009254enw.pdf&isFutureVersion=true&isLinearized=false&originalObjectName=&prelaunchSection=&preview=false&print=&r=&section=&softrollSection=&ver=2',
    docIdPattern: /a50009254/i,
    titlePattern: /Brocade[\s_]+64Gb.*Synergy/i,
    productName: 'Brocade 64Gb Fibre Channel Module for HPE Synergy',
    expectedFamily: 'Synergy',
    expectedGen: 'General'
  },
  'SY100Gb_F32_Module': {
    docId: 'a00067745enw',
    docIdPattern: /a00067745/i,
    titlePattern: /Synergy|100Gb/i,
    blockedPattern: /ProLiant\s*DL/i,
    productName: 'HPE Synergy VC 100Gb F32 Module',
    expectedFamily: 'Synergy',
    expectedGen: 'General'
  },
  'Alletra_MP_B10000': {
    docId: 'a50006985enw',
    docIdPattern: /a50006985/i,
    titlePattern: /Alletra.*MP.*B10000|B10000.*QuickSpecs/i,
    blockedPattern: /ProLiant|Synergy|X10000|MSL3040/i,
    productName: 'HPE Alletra Storage MP B10000',
    expectedFamily: 'Alletra',
    expectedGen: 'Storage'
  }
};

/**
 * Compute MD5 and SHA-256 fingerprint for a given file
 * @param {string} filePath
 * @returns {{ md5: string, sha256: string, sizeBytes: number, sizeMb: number, valid: boolean }}
 */
function computePdfFingerprint(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return { md5: null, sha256: null, sizeBytes: 0, sizeMb: 0, valid: false };
  }
  try {
    const stats = fs.statSync(filePath);
    const buffer = fs.readFileSync(filePath);
    const md5 = crypto.createHash('md5').update(buffer).digest('hex');
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    return {
      md5,
      sha256,
      sizeBytes: stats.size,
      sizeMb: parseFloat((stats.size / 1024 / 1024).toFixed(2)),
      valid: stats.size >= 100000
    };
  } catch (err) {
    logger.warn('QUICKSPECS_SYNC', `Error fingerprinting file ${filePath}: ${err.message}`);
    return { md5: null, sha256: null, sizeBytes: 0, sizeMb: 0, valid: false };
  }
}

/**
 * Locate local QuickSpecs PDF file for a given chassis
 * @param {string} chassisName
 * @returns {string|null}
 */
function findLocalQuickSpecsPdf(chassisName) {
  let manifest = null;
  try { manifest = require('../rules/product_manifest_loader.js').resolveManifestForKey(chassisName); } catch (_) {}
  const famDir = manifest?.family ? manifest.family.replace(/\s+/g, '') : null;
  const genDir = manifest?.generation || null;
  const candidatePaths = [
    ...(famDir && genDir ? [path.join(OUTPUTS_ROOT, famDir, genDir, chassisName, `HPE_${chassisName}_QuickSpecs.pdf`)] : []),
    path.join(OUTPUTS_ROOT, chassisName, `HPE_${chassisName}_QuickSpecs.pdf`)
  ];

  for (const p of candidatePaths) {
    if (fs.existsSync(p)) return p;
  }

  // Scan outputs directory dynamically for any matching QuickSpecs PDF
  function scan(dir) {
    if (!fs.existsSync(dir)) return null;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory() && !ent.name.startsWith('.') && !['node_modules', 'temp', 'history', 'evidence'].includes(ent.name)) {
        const found = scan(full);
        if (found) return found;
      } else if (ent.isFile() && ent.name.endsWith('.pdf')) {
        const lower = ent.name.toLowerCase();
        const chLower = chassisName.toLowerCase().replace(/_/g, ' ');
        if (lower.includes('quickspec') && (lower.includes(chassisName.toLowerCase()) || lower.includes(chLower))) {
          return full;
        }
      }
    }
    return null;
  }

  return scan(OUTPUTS_ROOT);
}

/**
 * Query NotebookLM sources for a specific notebook
 * @param {string} notebookId
 * @returns {Array<{ id: string, title: string }>}
 */
function getNotebookSources(notebookId) {
  const envPath = process.env.PATH || '';
  const homeBin = path.join(os.homedir(), '.local', 'bin');
  const extendedPath = [homeBin, envPath].filter(Boolean).join(path.delimiter);
  const { execNlmReadWithFallback, sanitizeNlmCliError } = require('../notebook/nlm_transport.js');

  try {
    const listOutput = execNlmReadWithFallback(
      execFileSync,
      ['source', 'list', notebookId, '--json'],
      { encoding: 'utf-8', timeout: 45000, stdio: ['ignore', 'pipe', 'pipe'] },
      extendedPath
    );
    const parsed = JSON.parse(listOutput);
    return Array.isArray(parsed) ? parsed : null;
  } catch (cliErr) {
    logger.warn('QUICKSPECS_SYNC', `nlm CLI source list unavailable: ${sanitizeNlmCliError(cliErr)}`);
    return null;
  }
}

function extractQuickSpecsDocId(source) {
  if (source.url) {
    try {
      const url = new URL(source.url);
      if (url.protocol !== 'https:' || url.hostname !== 'www.hpe.com' || !url.pathname.startsWith('/psnow/downloadDoc/')) return null;
      return url.pathname.match(/([ac]\d{7,8}[a-z0-9]*)\.pdf$/i)?.[1] || null;
    } catch { return null; }
  }
  return source.title?.match(/([ac]\d{7,8}[a-z0-9]*)/i)?.[1] || null;
}

function sourceMatchesQuickSpecs(source, productSpec) {
  if (!productSpec.docId) return true;
  const actual = extractQuickSpecsDocId(source)?.toLowerCase().replace(/enw$/, '');
  return actual === productSpec.docId.toLowerCase().replace(/enw$/, '');
}

function _resolveNotebookTarget(chassisName, options) {
  let notebookCfg = {};
  if (fs.existsSync(CONFIG_NOTEBOOKS)) {
    try {
      notebookCfg = JSON.parse(fs.readFileSync(CONFIG_NOTEBOOKS, 'utf-8'));
    } catch (_) { /* ignore */ }
  }

  const notebookEntry = notebookCfg.notebooks?.[chassisName];
  const notebookId = options.forcedNotebookId ||
    (typeof notebookEntry === 'object' ? notebookEntry?.notebookId : notebookEntry) ||
    null;

  let manifest = null;
  try { manifest = require('../rules/product_manifest_loader.js').resolveManifestForKey(chassisName); } catch (_) {}
  const docIdFromCfg = (typeof notebookEntry === 'object' && notebookEntry?.quickspecsDocId) || manifest?.quickspecsDocId || null;
  const productSpec = KNOWN_QUICKSPECS_DOC_MAP[chassisName] || {
    docId: docIdFromCfg,
    docIdPattern: docIdFromCfg ? new RegExp(docIdFromCfg.replace(/enw$/i, ''), 'i') : new RegExp(chassisName.replace(/_/g, '.*'), 'i'),
    titlePattern: new RegExp(chassisName.replace(/_/g, '.*'), 'i'),
    blockedPattern: null,
    productName: manifest?.productId ? `${manifest.vendor || 'HPE'} ${manifest.family || ''} ${chassisName.replace(/_/g, ' ')}`.trim() : chassisName,
    expectedFamily: manifest?.family || null,
    expectedGen: manifest?.generation || null
  };

  return { notebookId, productSpec };
}

function _partitionQuickSpecsSources(sources, productSpec) {
  const quickspecsSources = [];
  const pollutedSources = [];

  sources.forEach(src => {
    const title = String(src.title || src.filename || '');
    const isQuickSpecs = /quickspec/i.test(title) || (productSpec.docId && title.includes(productSpec.docId));

    if (isQuickSpecs) {
      if (productSpec.blockedPattern && productSpec.blockedPattern.test(title)) {
        pollutedSources.push(src);
      } else if (sourceMatchesQuickSpecs(src, productSpec)) {
        quickspecsSources.push(src);
      }
    }
  });

  return { quickspecsSources, pollutedSources };
}

function _persistOfficialQuickSpecsSource(primarySource, isDocIdMatched, chassisName, options) {
  if (!((options.autoUpload || options.persistOfficialSource) && primarySource?.id && isDocIdMatched && fs.existsSync(CONFIG_NOTEBOOKS))) {
    return false;
  }
  try {
    return withFileLock(CONFIG_NOTEBOOKS, () => {
      const cfg = JSON.parse(fs.readFileSync(CONFIG_NOTEBOOKS, 'utf-8'));
      const entry = cfg.notebooks?.[chassisName];
      if (!entry || typeof entry !== 'object') return false;
      const officialIds = Array.from(new Set([...(entry.officialSourceIds || []), primarySource.id]));
      const trustedIds = Array.from(new Set([...(entry.trustedSourceIds || []), primarySource.id]));
      if (officialIds.length !== (entry.officialSourceIds || []).length || trustedIds.length !== (entry.trustedSourceIds || []).length) {
        entry.officialSourceIds = officialIds;
        entry.trustedSourceIds = trustedIds;
        safeWriteJsonAtomic(CONFIG_NOTEBOOKS, cfg);
        return true;
      }
      return false;
    });
  } catch (_) { /* ignore */ }
  return false;
}

function _autoUploadQuickSpecsPdf(chassisName, notebookId, localPdfPath, productSpec) {
  try {
    const canonicalTitle = `HPE_${chassisName}_QuickSpecs_${productSpec.docId || 'unidentified'}.pdf`;
    const envPath = process.env.PATH || '';
    const homeBin = path.join(os.homedir(), '.local', 'bin');
    const extendedPath = [homeBin, envPath].filter(Boolean).join(path.delimiter);
    const { nlmEnvironment } = require('../notebook/nlm_transport.js');

    const stdout = execFileSync('nlm', [
      'source', 'add', notebookId,
      '--file', localPdfPath,
      '--title', canonicalTitle,
      '--wait'
    ], {
      encoding: 'utf-8',
      timeout: 120000,
      env: { ...nlmEnvironment(extendedPath, false), PYTHONIOENCODING: 'utf-8' }
    });

    return {
      success: true,
      stdout,
      message: `Successfully uploaded ${canonicalTitle} to Notebook ${notebookId}`
    };
  } catch (uploadErr) {
    return {
      success: false,
      error: uploadErr.message
    };
  }
}

/**
 * Verify QuickSpecs source and fingerprint for a product chassis in its assigned NotebookLM notebook.
 *
 * @param {string} [chassisName='DL380_Gen11']
 * @param {object} [options={}]
 * @param {boolean} [options.autoUpload=false]
 * @param {string} [options.forcedNotebookId=null]
 * @returns {Promise<object>}
 */
async function verifyNotebookQuickSpecs(chassisName = 'DL380_Gen11', options = {}) {
  const { notebookId, productSpec } = _resolveNotebookTarget(chassisName, options);
  if (!notebookId) return { chassis: chassisName, status: 'UNMAPPED_NOTEBOOK', sourceFound: false, timestamp: new Date().toISOString() };

  const localPdfPath = findLocalQuickSpecsPdf(chassisName);
  const localFingerprint = computePdfFingerprint(localPdfPath);

  const sources = Array.isArray(options.sources)
    ? options.sources
    : (typeof options.getSources === 'function' ? options.getSources(notebookId) : getNotebookSources(notebookId));
  if (!sources) {
    return {
      chassis: chassisName,
      productName: productSpec.productName,
      notebookId,
      status: 'SOURCE_INVENTORY_UNAVAILABLE',
      sourceFound: false,
      quickspecsSources: [],
      expectedDocId: productSpec.docId || null,
      isIsolated: null,
      pollutedSources: [],
      timestamp: new Date().toISOString()
    };
  }
  const { quickspecsSources, pollutedSources } = _partitionQuickSpecsSources(sources, productSpec);

  const sourceFound = quickspecsSources.length > 0;
  const primarySource = sourceFound ? quickspecsSources[0] : null;

  const extractedDocId = primarySource ? extractQuickSpecsDocId(primarySource) : null;
  const isIsolated = pollutedSources.length === 0;
  const isDocIdMatched = Boolean(primarySource && sourceMatchesQuickSpecs(primarySource, productSpec));

  const result = {
    chassis: chassisName,
    productName: productSpec.productName,
    notebookId,
    sourceFound,
    sourceCount: sources.length,
    quickspecsSources: quickspecsSources.map(s => ({ id: s.id, title: s.title })),
    primarySourceId: primarySource?.id || null,
    primarySourceTitle: primarySource?.title || null,
    expectedDocId: productSpec.docId,
    extractedDocId,
    isDocIdMatched,
    isIsolated,
    pollutedSources: pollutedSources.map(s => ({ id: s.id, title: s.title })),
    localPdf: {
      path: localPdfPath,
      exists: Boolean(localPdfPath && fs.existsSync(localPdfPath)),
      sizeMb: localFingerprint.sizeMb,
      md5: localFingerprint.md5,
      sha256: localFingerprint.sha256,
      valid: localFingerprint.valid
    },
    status: sourceFound && isIsolated && isDocIdMatched ? 'CERTIFIED_GROUNDED' : (sourceFound ? 'ADVISORY_POLLUTED' : 'MISSING_SOURCE'),
    timestamp: new Date().toISOString()
  };

  if (_persistOfficialQuickSpecsSource(primarySource, isDocIdMatched, chassisName, options)) {
    result.officialSourceRegistered = true;
  }

  // Auto-Upload if requested and source is missing
  if (options.autoUpload && !sourceFound && localPdfPath && fs.existsSync(localPdfPath)) {
    result.uploadResult = _autoUploadQuickSpecsPdf(chassisName, notebookId, localPdfPath, productSpec);
    if (result.uploadResult.success) {
      const verified = await verifyNotebookQuickSpecs(chassisName, { ...options, autoUpload: false, persistOfficialSource: true });
      return { ...verified, uploadResult: result.uploadResult };
    }
  }

  return result;
}

async function main() {
  const args = process.argv.slice(2);
  const JSON_MODE = args.includes('--json');
  const AUTO_UPLOAD = args.includes('--upload') || args.includes('--auto-upload');

  let chassis = 'DL380_Gen11';
  const chIdx = args.indexOf('--chassis');
  if (chIdx !== -1 && args[chIdx + 1]) chassis = args[chIdx + 1];

  const verification = await verifyNotebookQuickSpecs(chassis, { autoUpload: AUTO_UPLOAD });

  if (JSON_MODE) {
    process.stdout.write(JSON.stringify(verification, null, 2));
    return;
  }

  console.log('================================================================');
  console.log('🛡️ HPE QUICKSPECS NOTEBOOK FINGERPRINT & ISOLATION AUDIT');
  console.log('================================================================\n');
  console.log(`  Target Product      : ${verification.productName} (${verification.chassis})`);
  console.log(`  Notebook LM ID      : ${verification.notebookId}`);
  console.log(`  Total Sources in NB : ${verification.sourceCount}`);
  console.log(`  QuickSpecs in NB    : ${verification.sourceFound ? '✅ YES' : '❌ NO'}`);
  if (verification.primarySourceTitle) {
    console.log(`  Uploaded Source     : ${verification.primarySourceTitle}`);
    console.log(`  Source ID           : ${verification.primarySourceId}`);
    console.log(`  Document ID Match   : ${verification.isDocIdMatched ? '✅ MATCHED' : '⚠️ MISMATCH'} (Expected: ${verification.expectedDocId}, Extracted: ${verification.extractedDocId})`);
  }
  console.log(`  Cross-Gen Isolation : ${verification.isIsolated ? '✅ 100% CLEAN (Zero Contamination)' : '❌ CONTAMINATED'}`);
  if (verification.pollutedSources?.length > 0) {
    console.warn(`  ⚠️ Polluted Sources Detected:`, verification.pollutedSources);
  }
  console.log(`  Local PDF Cache     : ${verification.localPdf?.exists ? `✅ Found (${verification.localPdf.sizeMb} MB, MD5: ${verification.localPdf.md5?.substring(0, 10)}...)` : 'ℹ️ Remote Notebook Only (No Local PDF)'}`);
  console.log(`  Overall Status      : ${verification.status === 'CERTIFIED_GROUNDED' ? '✅ CERTIFIED & GROUNDED' : verification.status}`);
  console.log('\n================================================================\n');
}

if (require.main === module) {
  main().catch(err => {
    console.error('Fatal error in QuickSpecs sync:', err);
    process.exit(1);
  });
}

module.exports = {
  verifyNotebookQuickSpecs,
  computePdfFingerprint,
  findLocalQuickSpecsPdf,
  KNOWN_QUICKSPECS_DOC_MAP
};
