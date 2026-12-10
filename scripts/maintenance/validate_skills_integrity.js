'use strict';
/**
 * scripts/maintenance/validate_skills_integrity.js
 *
 * Strict quality gate for .agents/skills/*:
 *  - valid frontmatter (name == directory, description >= 30 chars)
 *  - description carries DO call / DO NOT call triggers (unless allowlisted)
 *  - HALT-<PREFIX><n> block present (unless allowlisted with a reason)
 *  - link to the normative language standard (unless allowlisted)
 *  - relative and file:/// links resolve; every file in references/ is linked from SKILL.md
 *  - every INV-n cited exists in docs/INVARIANTS.md or AGENTS.md
 *  - every vendor SKU token (e.g. P69770-B21) exists in a scraped catalog/services file, or is allowlisted
 *  - banned hedge terms absent from procedural text (comments and fenced code excluded)
 *  - no mojibake / replacement characters
 * Every function stays at cyclomatic complexity <= 30.
 */

const fs = require('fs');
const path = require('path');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const SKILLS_DIR = path.join(PROJECT_ROOT, '.agents', 'skills');
const OUTPUTS_DIR = path.join(PROJECT_ROOT, 'outputs');

// design-taste-frontend is third-party styling guidance: only structure/link/encoding checks apply.
const THIRD_PARTY = new Set(['design-taste-frontend']);
const HALT_ALLOWLIST = new Map([
  ['bom-reconciliation-skill', 'legacy HALT format pending migration'],
  ['continuous-learning-skill', 'legacy HALT format pending migration'],
  ['execution-trace-skill', 'legacy HALT format pending migration'],
  ['jules-autonomous-protocol', 'CI/CD protocol uses stage gates'],
  ['knowledge-sync-skill', 'legacy HALT format pending migration'],
  ['oca-catalog-scraper', 'legacy HALT format pending migration'],
  ['oca-portal-navigator', 'uses HPE_AUTH_* stage codes'],
  ['presales-query-router', 'router verification gates'],
  ['rfp-sizing-synthesizer', 'S1-S10 gate table']
]);

const BANNED = [
  'appropriate', 'as needed', 'when needed', 'etc\\.', 'consider', 'typically', 'usually',
  'generally', 'if possible', 'try to', 'should', 'might'
].map(w => ({ word: w.replace('\\.', '.'), re: new RegExp(`\\b${w}(?![\\w])`, 'i') }));

const SKU_RE = /\b[A-Z0-9]{5,7}-B21\b|\b[A-Z0-9]{5,6}AAE?\b/g;
// Intentional non-existent example SKUs used to illustrate not-found handling.
const SKU_ALLOW = new Set(['P99999-B21', '900000-B21']);
const NPM_RUN_RE = /npm(?:\.cmd)?\s+run\s+([a-zA-Z0-9:_-]+)/g;
const CODE_PATH_RE = /(?:scripts|dashboard|tests|docs|\.agents)\/[A-Za-z0-9_.\-/]+\.(?:json|jsx|cjs|mjs|ts|md|js)(?![A-Za-z0-9_])/g;
const DOC_PATH_RE = /(?:scripts|dashboard|tests|docs|\.agents)\/[A-Za-z0-9_.\-/]+\.(?:json|jsx|cjs|mjs|ts|md|js)(?![A-Za-z0-9_])/g;
const DRIFTED_EXPORTS = [
  'solveBuildableCandidate',
  'mapSourceItemToTargetSku',
  'identifyTroublesomeSKUs',
  'auditDiscontinuedTroublesomeSkus',
  '_scoreActiveReplacementCandidate',
  'verifyKnowledgeReachability',
  'syncProductNotebook',
  'searchLocalRAG'
];
const CHARTER_AND_DOC_FILES = [
  'AGENTS.md',
  'GEMINI.md',
  '.agents/AGENTS.md',
  '.agents/rules/graphify.md',
  '.agents/rules/epistemic_truth_and_deep_reasoning.md',
  '.agents/rules/normative_language.md',
  'dashboard/README.md'
];

function readSafe(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function loadKnownNpmScripts() {
  const pkg = JSON.parse(readSafe(path.join(PROJECT_ROOT, 'package.json')) || '{}');
  return new Set(Object.keys(pkg.scripts || {}));
}

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const raw = match[1];
  const name = (raw.match(/^name:\s*(.+)$/m) || [])[1] || '';
  const block = raw.match(/^description:\s*[>|]-?\s*\r?\n([\s\S]*?)(?=^\S|$(?![\r\n]))/m);
  const single = raw.match(/^description:\s*(.+)$/m);
  const description = block
    ? block[1].split(/\r?\n/).map(l => l.trim()).filter(Boolean).join(' ')
    : (single ? single[1].trim() : '');
  return { name: name.trim(), description, length: match[0].length };
}

function stripCodeAndComments(body) {
  return body.replace(/```[\s\S]*?```/g, '').replace(/<!--[\s\S]*?-->/g, '');
}

function loadKnownInvariants() {
  const text = readSafe(path.join(PROJECT_ROOT, 'docs', 'INVARIANTS.md')) + readSafe(path.join(PROJECT_ROOT, 'AGENTS.md'));
  const known = new Set();
  for (const m of text.matchAll(/INV-(\d+)/g)) known.add(Number(m[1]));
  return known;
}

function collectCatalogFiles(dir, acc) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'history' && entry.name !== 'node_modules') collectCatalogFiles(full, acc);
    } else if (/_(Catalog|Services|Catalog_SKUs)\.(json|tsv)$/i.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

function listMarkdown(dir) {
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => n.endsWith('.md')).map(n => path.join(dir, n)) : [];
}

function loadKnownSkus() {
  const known = new Set();
  // SKUs documented in the invariant catalog or dated audits are sourced evidence too.
  const docs = [path.join(PROJECT_ROOT, 'docs', 'INVARIANTS.md'), ...listMarkdown(path.join(PROJECT_ROOT, 'docs', 'audits'))];
  for (const file of docs) for (const m of readSafe(file).matchAll(SKU_RE)) known.add(m[0]);
  for (const file of collectCatalogFiles(OUTPUTS_DIR, [])) {
    for (const m of readSafe(file).matchAll(SKU_RE)) known.add(m[0]);
  }
  return known;
}

function checkFrontmatter(dirName, fm, issues) {
  if (!fm) { issues.push('missing YAML frontmatter'); return; }
  if (fm.name !== dirName) issues.push(`frontmatter name "${fm.name}" != directory "${dirName}"`);
  if (fm.description.length < 30) issues.push(`description too short (${fm.description.length})`);
  if (!THIRD_PARTY.has(dirName) && !/DO NOT call/i.test(fm.description)) {
    issues.push('description lacks "DO NOT call for" trigger boundary');
  }
}

function checkStructure(dirName, content, issues) {
  if (THIRD_PARTY.has(dirName)) return;
  if (!/HALT-[A-Z]+\d/.test(content) && !HALT_ALLOWLIST.has(dirName)) issues.push('no HALT-<PREFIX><n> block');
  if (!/normative_language\.md/.test(content) && !HALT_ALLOWLIST.has(dirName)) issues.push('no normative-language link');
}

function resolveLink(skillFile, target) {
  if (target.startsWith('file:///')) {
    const stripped = target.replace(/^file:\/\/\/?/, '');
    return /^[a-zA-Z]:/.test(stripped) ? path.normalize(stripped) : path.join(PROJECT_ROOT, path.normalize(stripped));
  }
  return path.resolve(path.dirname(skillFile), target.split('#')[0].split('?')[0]);
}

function checkLinks(skillFile, body, issues) {
  for (const m of body.matchAll(/\[([^\]]*)\]\(([^)]+)\)/g)) {
    const target = m[2].trim();
    if (/^(https?:|#|mailto:)/.test(target) || !target.split('#')[0]) continue;
    if (!fs.existsSync(resolveLink(skillFile, target))) issues.push(`broken link: ${target}`);
  }
}

function checkReferencesLinked(skillFile, body, issues) {
  const refDir = path.join(path.dirname(skillFile), 'references');
  if (!fs.existsSync(refDir)) return;
  for (const f of fs.readdirSync(refDir)) {
    if (!body.includes(`references/${f}`)) issues.push(`orphan reference not linked from SKILL.md: ${f}`);
  }
}

function checkInvariants(body, known, issues) {
  const seen = new Set();
  for (const m of body.matchAll(/INV-(\d+)/g)) {
    const n = Number(m[1]);
    if (!known.has(n) && !seen.has(n)) { seen.add(n); issues.push(`cites INV-${n}, absent from docs/INVARIANTS.md and AGENTS.md`); }
  }
}

function checkSkus(body, knownSkus, issues) {
  const seen = new Set();
  for (const m of body.matchAll(SKU_RE)) {
    const sku = m[0];
    if (SKU_ALLOW.has(sku) || seen.has(sku)) continue;
    seen.add(sku);
    if (!knownSkus.has(sku)) issues.push(`SKU ${sku} not found in any scraped catalog/services file`);
  }
}

function checkGenerationSkuDrift(body, issues) {
  const lines = stripCodeAndComments(body).split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/\bP48818-B21\b/.test(line) && /\bfor Gen12\b/i.test(line) && !/\bGen11\b/i.test(line)) {
      issues.push(`line ${i + 1}: P48818-B21 is a Gen11 heatsink, not Gen12 (use P74792-B21)`);
    }
    if (/\bP76453-B21\b/.test(line) && /\brisers?\b/i.test(line) && !/\bstorage|umb|cable kit\b/i.test(line)) {
      issues.push(`line ${i + 1}: P76453-B21 is an 8SFF/2SFF UMB storage cable kit, not a riser kit`);
    }
  }
}

function checkEncoding(content, issues) {
  if (/\uFFFD/.test(content) || /[\u00C2\u00C3\u00E2][\u0080-\u00BF\u201A-\u203A]/.test(content)) {
    issues.push('mojibake / replacement characters present');
  }
}

function checkBanned(body, warnings) {
  const lines = stripCodeAndComments(body).split(/\r?\n/);
  lines.forEach(line => {
    for (const { word, re } of BANNED) {
      if (re.test(line)) warnings.push(`banned term "${word}": ${line.trim().slice(0, 90)}`);
    }
  });
}

function checkNpmScripts(body, knownNpmScripts, issues) {
  const seen = new Set();
  for (const m of body.matchAll(NPM_RUN_RE)) {
    const scriptName = m[1];
    if (seen.has(scriptName) || scriptName.includes('example')) continue;
    seen.add(scriptName);
    if (!knownNpmScripts.has(scriptName)) {
      issues.push(`unknown npm script "npm run ${scriptName}" absent from package.json`);
    }
  }
}

function checkCodePathRefs(body, issues, rootDir = PROJECT_ROOT) {
  const seen = new Set();
  for (const m of body.matchAll(CODE_PATH_RE)) {
    const relPath = m[0];
    if (seen.has(relPath) || /[*<{]|example/i.test(relPath)) continue;
    seen.add(relPath);
    if (!fs.existsSync(path.join(rootDir, relPath))) {
      issues.push(`missing referenced file path: ${relPath}`);
    }
  }
}

function checkDriftedExports(body, issues) {
  for (const symbol of DRIFTED_EXPORTS) {
    if (new RegExp(`\\b${symbol}\\b`).test(body)) {
      issues.push(`cites removed/renamed export "${symbol}"`);
    }
  }
}

function _scanDocsForStraySkillFiles(dir, acc = [], rootDir = PROJECT_ROOT) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) _scanDocsForStraySkillFiles(full, acc, rootDir);
    else if (entry.name === 'SKILL.md') acc.push(path.relative(rootDir, full).replace(/\\/g, '/'));
  }
  return acc;
}

function _checkDocDriftMarkers(relFile, text, issues, rootDir = PROJECT_ROOT) {
  const docPaths = text.match(DOC_PATH_RE) || [];
  for (const relPath of new Set(docPaths)) {
    if (/[*<{]|example/i.test(relPath)) continue;
    if (!fs.existsSync(path.join(rootDir, relPath))) {
      issues.push(`${relFile}: missing referenced path "${relPath}"`);
    }
  }
  if (/graphify-out\/wiki\/index\.md/i.test(text)) issues.push(`${relFile}: cites nonexistent graphify-out/wiki/index.md`);
  if (/\bP55415-B21\b/.test(text)) issues.push(`${relFile}: contains phantom SKU P55415-B21`);
  if (/CC\s*(?:<=|\\le)\s*135\b/.test(text)) issues.push(`${relFile}: contains stale CC <= 135 ceiling`);
  if (/kill\s+-9[\s\S]{0,80}9222/i.test(text) || /9222[\s\S]{0,80}kill\s+-9/i.test(text)) {
    issues.push(`${relFile}: contains unsafe kill -9 targeting port 9222`);
  }
}

function validateCharterAndDocIntegrity(repoRoot = PROJECT_ROOT) {
  const issues = [];
  for (const relFile of CHARTER_AND_DOC_FILES) {
    const fullPath = path.join(repoRoot, relFile);
    if (!fs.existsSync(fullPath)) {
      issues.push(`missing required charter/doc file: ${relFile}`);
      continue;
    }
    _checkDocDriftMarkers(relFile, readSafe(fullPath), issues, repoRoot);
  }
  for (const stray of _scanDocsForStraySkillFiles(path.join(repoRoot, 'docs'), [], repoRoot)) {
    issues.push(`stray SKILL.md outside .agents/skills/: ${stray}`);
  }
  return { ok: issues.length === 0, issues };
}

function validateSkill(dirName, ctx) {
  const skillFile = path.join(SKILLS_DIR, dirName, 'SKILL.md');
  const issues = [];
  const warnings = [];
  const content = readSafe(skillFile);
  if (!content) return { dirName, issues: ['missing SKILL.md'], warnings };
  const fm = parseFrontmatter(content);
  checkFrontmatter(dirName, fm, issues);
  checkStructure(dirName, content, issues);
  checkEncoding(content, issues);
  const body = fm ? content.slice(fm.length) : content;
  checkLinks(skillFile, body, issues);
  checkReferencesLinked(skillFile, body, issues);
  if (!THIRD_PARTY.has(dirName)) {
    checkInvariants(body, ctx.invariants, issues);
    checkSkus(body, ctx.skus, issues);
    checkGenerationSkuDrift(body, issues);
    checkNpmScripts(body, ctx.npmScripts, issues);
    checkCodePathRefs(body, issues);
    checkDriftedExports(body, issues);
    checkBanned(body, warnings);
  }
  const refDir = path.join(SKILLS_DIR, dirName, 'references');
  if (!THIRD_PARTY.has(dirName) && fs.existsSync(refDir)) {
    for (const refName of fs.readdirSync(refDir).filter(f => /\.md$/i.test(f))) {
      const refBody = readSafe(path.join(refDir, refName));
      checkEncoding(refBody, issues);
      checkInvariants(refBody, ctx.invariants, issues);
      checkSkus(refBody, ctx.skus, issues);
      checkGenerationSkuDrift(refBody, issues);
      checkNpmScripts(refBody, ctx.npmScripts, issues);
      checkCodePathRefs(refBody, issues);
      checkDriftedExports(refBody, issues);
    }
  }
  return { dirName, issues, warnings };
}

function runValidation({ strictWarnings = true, quiet = false } = {}) {
  const ctx = {
    invariants: loadKnownInvariants(),
    skus: loadKnownSkus(),
    npmScripts: loadKnownNpmScripts()
  };
  const dirs = fs.readdirSync(SKILLS_DIR).filter(d => fs.statSync(path.join(SKILLS_DIR, d)).isDirectory());
  const results = dirs.map(d => validateSkill(d, ctx));
  const failed = results.filter(r => r.issues.length || (strictWarnings && r.warnings.length));
  const docParity = validateCharterAndDocIntegrity(PROJECT_ROOT);
  if (!quiet) {
    for (const r of results) {
      const bad = r.issues.length || (strictWarnings && r.warnings.length);
      console.log(`${bad ? 'FAIL' : 'PASS'}  ${r.dirName}`);
      [...r.issues, ...(strictWarnings ? r.warnings : [])].forEach(m => console.log(`      - ${m}`));
    }
    if (!docParity.ok) docParity.issues.forEach(m => console.log(`FAIL  [doc-parity] ${m}`));
    else console.log('PASS  [charter-and-doc-parity]');
    console.log(`\nSkills: ${results.length} | Passed: ${results.length - failed.length} | Failed: ${failed.length} | Doc Issues: ${docParity.issues.length} | known INV: ${ctx.invariants.size} | known SKUs: ${ctx.skus.size}`);
  }
  return { ok: failed.length === 0 && docParity.ok, total: results.length, failed: failed.length, docParity, results };
}

if (require.main === module) {
  const { ok } = runValidation();
  process.exit(ok ? 0 : 1);
}

module.exports = { runValidation, validateSkill, validateCharterAndDocIntegrity, parseFrontmatter };
