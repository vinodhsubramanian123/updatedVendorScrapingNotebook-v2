#!/usr/bin/env node

/**
 * run_test_matrix.js — Isolated Test Matrix & Failure Telemetry Runner
 *
 * Provides isolated subprocess execution per test suite, real-time status reporting,
 * automated failure isolation, failure telemetry ledgering (test_failure_ledger.json),
 * and instant re-testing of failed test cases without re-running the entire suite.
 *
 * Usage:
 *   node scripts/maintenance/run_test_matrix.js [options]
 *
 * Options:
 *   --failed-only, -f     Run only the tests that failed in the previous run
 *   --isolated, -i <file> Run a single isolated test file with verbose output
 *   --pattern, -p <regex> Filter tests by regular expression on relative path
 *   --bail, -b            Halt on the first test failure and isolate it immediately
 *   --verbose, -v         Stream full stdout/stderr for all tests (not just failures)
 *   --timeout, -t <ms>    Per-test execution timeout in ms (default: 60000)
 *   --list, -l            List all discovered test suites without running them
 *   --help, -h            Show this help message
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { safeWriteJsonAtomic } = require('../lib/system/fs_compat');

const ROOT_DIR = path.resolve(__dirname, '../../');
const OUTPUTS_DIR = path.join(ROOT_DIR, 'outputs/history');
const FAILURE_LEDGER_PATH = path.join(OUTPUTS_DIR, 'test_failure_ledger.json');

// Canonical test tiers and their domain descriptions
const TIER_METADATA = {
  unit: {
    id: 'unit',
    name: 'Unit Tests',
    dir: 'tests/unit',
    icon: '📦',
    description: 'Deterministic physical aspect checks, schemas, parsers, rotator, and preprocessors'
  },
  chaos: {
    id: 'chaos',
    name: 'Chaos & Fault Injection',
    dir: 'tests/chaos',
    icon: '⚡',
    description: 'Adversarial fuzzing, race conditions, memory stress, mutexes, and crash recovery'
  },
  integration: {
    id: 'integration',
    name: 'Integration & Portfolio Certification',
    dir: 'tests/integration',
    icon: '🔗',
    description: 'BOM verification, conflict graphs, cross-gen diffs, Excel tallies, and portfolio audits'
  },
  e2e: {
    id: 'e2e',
    name: 'End-to-End & Browser Workflows',
    dir: 'tests/e2e',
    icon: '🌐',
    description: 'Headless browser UI workflows, download validations, and live CLIC pipelines'
  }
};

const DOMAIN_METADATA = {
  aspects: {
    id: 'aspects',
    name: 'Physical Aspect Checks',
    icon: '⚙️',
    description: 'Compute thermal, memory channel, storage tri-mode, networking OCP, PCIe riser, power, support',
    matcher: p => /aspect|thermal|memory_channel|storage_tri_mode|networking_ocp|pcie_riser|power_environment|support|lifecycle|fabric|tape/i.test(p)
  },
  boq: {
    id: 'boq',
    name: 'BOQ & Preprocessor',
    icon: '📋',
    description: 'BOQ parsing, CTO normalization, cluster splitting, evaluation benchmarks, excel matrix, domain sniff',
    matcher: p => /boq|cto|preprocessor|splitter|variation|cluster|excel|bom|unmatched|cross_vendor|fabric|drive_cage|packing/i.test(p)
  },
  scraping: {
    id: 'scraping',
    name: 'Portal & DOM Scraping',
    icon: '🕷️',
    description: 'CDP navigation, dom extract, conditional sku sweep, oca scraping, clic inspection',
    matcher: p => /scrap|cdp|dom|clic|ocr|browser|portal|ambient|conditional/i.test(p)
  },
  sync: {
    id: 'sync',
    name: 'Knowledge Sync & NLM RAG',
    icon: '🔄',
    description: 'NotebookLM sync, Google Sheets, QuickSpecs sync, running knowledge, drift inspection',
    matcher: p => /(?:sync|notebook|knowledge_extractor|\brag\b|google_drive|drive_sync|whole_manifest_cancellation)/i.test(p) && !/storage|drive_cage/i.test(p)
  },
  catalog: {
    id: 'catalog',
    name: 'Catalog & Rules Intelligence',
    icon: '📚',
    description: 'Catalog rules, checksum diff, SKU resolver, registry, product scope, lifecycle, freshness',
    matcher: p => /catalog|sku|registry|diff|product_scope|rules|pricing|freshness/i.test(p)
  },
  conflict: {
    id: 'conflict',
    name: 'Conflict Graph & Strategy',
    icon: '⚖️',
    description: 'Conflict graph, least-delta combinator, workload DNA, strategy matrix',
    matcher: p => /conflict|least_delta|strategy|workload|topology|counterfactual|self_correction|arbitrat|contested|repair|reasoning|down_tiering|rank5/i.test(p)
  },
  guardrail: {
    id: 'guardrail',
    name: 'Agentic Guardrail & Governance',
    icon: '🛡️',
    description: 'Guardrail loop, guardrail transport, rotator, prompts, telemetry, feedback queue',
    matcher: p => /guardrail|rotator|prompt|telemetry|feedback|invariants|evidence|quarantin/i.test(p)
  },
  router: {
    id: 'router',
    name: 'Presales Router & Skill Handlers',
    icon: '🧭',
    description: 'Query classification, skill boundaries, presales dispatch, OCR and tender modernization routing',
    matcher: p => /query_router|route_query|presales_skill|skill_boundaries|presales_skills_chaos|presales_resume|saved_candidate_clic/i.test(p)
  },
  core: {
    id: 'core',
    name: 'Core Architecture & Invariants',
    icon: '🏛️',
    description: 'System invariants, schemas, orchestrator, BOM verifier, evidence truth, and catalog refresh contracts',
    matcher: p => /all_system_invariants|evaluation_orchestrator|schemas|bom_verifier|evidence_workflow|catalog_refresh_contract|decision_trace|core_workflow_contracts|workflow_contract|product_metadata_manager|portal_receipt|post_hardening_boundary_review|unreachable_modules_gate|instruction_enforcement|test_m[0-5]_/i.test(p)
  },
  smoke: {
    id: 'smoke',
    name: 'Fast Smoke Suite',
    icon: '💨',
    description: 'Curated fast regression across core subsystems (~10 seconds)',
    matcher: p => /test_all_system_invariants|test_aspect_compute_thermal|test_boq_preprocessor|test_sync_knowledge|test_schemas|test_conditional_visibility|test_composite_topology|test_knowledge_governance/i.test(p)
  }
};

// Catch-all so no test file is silently unreachable from every `--domain` run.
DOMAIN_METADATA.unclassified = {
  id: 'unclassified',
  name: 'Unclassified (No Other Domain)',
  icon: '🧩',
  description: 'Every test file that no other functional domain matcher claims; keeps domain runs exhaustive',
  matcher: p => !Object.entries(DOMAIN_METADATA).some(([key, d]) => key !== 'unclassified' && d.matcher(p))
};

const ORDERED_TIER_KEYS = ['unit', 'chaos', 'integration', 'e2e'];

/**
 * Maps a test file path to its canonical tier key.
 */
function getTestTier(testFile) {
  const norm = testFile.replace(/\\/g, '/');
  if (norm.startsWith('tests/unit/')) return 'unit';
  if (norm.startsWith('tests/chaos/')) return 'chaos';
  if (norm.startsWith('tests/integration/') || norm.includes('verify_all.js')) return 'integration';
  if (norm.startsWith('tests/e2e/')) return 'e2e';
  return 'other';
}

const BOOLEAN_ARG_FLAGS = {
  '--failed-only': 'failedOnly',
  '-f': 'failedOnly',
  '--allow-empty': 'allowEmpty',
  '--bail': 'bail',
  '-b': 'bail',
  '--verbose': 'verbose',
  '-v': 'verbose',
  '--list': 'listOnly',
  '-l': 'listOnly',
  '--help': 'help',
  '-h': 'help'
};

/**
 * Parses CLI arguments into structured configuration.
 */
function parseArgs(args) {
  const config = {
    failedOnly: false,
    isolatedFile: null,
    pattern: null,
    tier: null,
    domain: null,
    bail: false,
    verbose: false,
    timeoutMs: 120000,
    listOnly: false,
    allowEmpty: false,
    help: false
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (BOOLEAN_ARG_FLAGS[arg]) {
      config[BOOLEAN_ARG_FLAGS[arg]] = true;
    } else if (arg === '--isolated' || arg === '-i') {
      config.isolatedFile = args[++i];
    } else if (arg === '--pattern' || arg === '-p') {
      config.pattern = args[++i];
    } else if (arg === '--tier' || arg === '-T') {
      config.tier = (args[++i] || '').toLowerCase();
    } else if (arg === '--domain' || arg === '-D') {
      config.domain = (args[++i] || '').toLowerCase();
    } else if (arg === '--timeout' || arg === '-t') {
      config.timeoutMs = parseInt(args[++i], 10) || 60000;
    } else if (!arg.startsWith('-') && !config.isolatedFile) {
      config.isolatedFile = arg;
    }
  }

  return config;
}

/**
 * Discovers test files grouped deterministically by tier.
 */
function discoverTests(rootDir, tierFilter = null) {
  const tierMap = {
    unit: [],
    chaos: [],
    integration: [],
    e2e: []
  };

  function scanDir(dir, tierKey) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scanDir(fullPath, tierKey);
      } else if (entry.isFile() && (entry.name.startsWith('test_') || entry.name.endsWith('.test.js') || entry.name.endsWith('.spec.js')) && entry.name.endsWith('.js')) {
        tierMap[tierKey].push(path.relative(rootDir, fullPath).replace(/\\/g, '/'));
      }
    }
  }

  for (const key of ORDERED_TIER_KEYS) {
    scanDir(path.join(rootDir, TIER_METADATA[key].dir), key);
  }

  // Also include verify_all.js in integration tier if exists
  const verifyAllPath = 'tests/integration/verify_all.js';
  if (fs.existsSync(path.join(rootDir, verifyAllPath)) && !tierMap.integration.includes(verifyAllPath)) {
    tierMap.integration.push(verifyAllPath);
  }

  // Sort within each tier alphabetically for deterministic ordering
  for (const key of ORDERED_TIER_KEYS) {
    tierMap[key].sort();
  }

  // Resolve tier filtering
  if (tierFilter) {
    const f = tierFilter.toLowerCase();
    if (f === 'fast' || f === 'quick') {
      return [...tierMap.unit, ...tierMap.chaos, ...tierMap.integration];
    }
    if (f === 'unit' || f === 'u') return tierMap.unit;
    if (f === 'chaos' || f === 'c') return tierMap.chaos;
    if (f === 'integration' || f === 'i') return tierMap.integration;
    if (f === 'e2e' || f === 'e') return tierMap.e2e;
  }

  return [
    ...tierMap.unit,
    ...tierMap.chaos,
    ...tierMap.integration,
    ...tierMap.e2e
  ];
}

/**
 * Reads the previous failure ledger.
 */
function loadFailureLedger() {
  if (fs.existsSync(FAILURE_LEDGER_PATH)) {
    try {
      const raw = fs.readFileSync(FAILURE_LEDGER_PATH, 'utf-8');
      return JSON.parse(raw);
    } catch {
      return { lastRun: null, failures: [] };
    }
  }
  return { lastRun: null, failures: [] };
}

/**
 * Saves failures into the failure ledger.
 */
function saveFailureLedger(failures, totalRun, totalPassed, totalDurationMs) {
  const payload = {
    lastRun: new Date().toISOString(),
    totalRun,
    totalPassed,
    totalFailed: failures.length,
    totalDurationMs,
    failures: failures.map(f => ({
      testFile: f.testFile,
      durationMs: f.durationMs,
      exitCode: f.exitCode,
      errorSummary: f.errorSummary,
      rerunCommand: `node ${f.testFile}`,
      isolatedTestCommand: `npm run test:isolated -- ${f.testFile}`,
      timestamp: f.timestamp
    }))
  };

  safeWriteJsonAtomic(FAILURE_LEDGER_PATH, payload);
}

/**
 * Determines whether a test file uses the built-in Node test runner (--test).
 */
function shouldUseNodeTestRunner(filePath, rootDir) {
  const fullPath = path.join(rootDir, filePath);
  try {
    const content = fs.readFileSync(fullPath, 'utf-8');
    return content.includes("from 'node:test'") ||
           content.includes("from \"node:test\"") ||
           content.includes("require('node:test')") ||
           content.includes("require(\"node:test\")") ||
           content.includes("require('test')");
  } catch {
    return false;
  }
}

const LONG_RUNNING_TEST_PATTERNS = [
  'tests/e2e/',
  'verify_all',
  'test_boq_eval_benchmarks',
  'test_cross_vendor_and_candidate_scrutiny',
  'test_product_notebook_resolution',
  'test_clic_cross_product_validation',
  'test_run_recovery_and_sizing_context',
  'test_skill_workflow_isolation',
  'test_multi_grouped_continuation',
  'test_concurrent_fuzz_memory',
  'test_ui_opportunity_boq'
];

function getEffectiveTimeoutMs(testFile, timeoutMs) {
  return LONG_RUNNING_TEST_PATTERNS.some(p => testFile.includes(p))
    ? Math.max(timeoutMs, 420000)
    : timeoutMs;
}

function extractFailureSummary(stderr, stdout) {
  const allOutput = stderr + '\n' + stdout;
  const lines = allOutput.split('\n');
  const errorLines = lines.filter(l =>
    l.includes('AssertionError') ||
    l.includes('Error:') ||
    l.includes('❌') ||
    l.includes('FAIL') ||
    l.includes('stack') ||
    l.includes('at ')
  );
  return (errorLines.length > 0 ? errorLines.slice(0, 15).join('\n') : lines.slice(-20).join('\n')).trim();
}

function evaluateTestOutcome(code, timedOut, isNodeTest, stdout, stderr, timeoutMs) {
  let pass = code === 0 && !timedOut;
  let isSkipped = false;
  let isSilentPass = false;

  // Invariant check: Detect silent passes & non-certifying skips (INV-129 / R-09)
  if (pass && isNodeTest && (/# tests 0\b|ℹ tests 0\b/.test(stdout) || (/(?:# pass 0\b|ℹ pass 0\b)/.test(stdout) && !/(?:[1-9]\d*)\s+pass/i.test(stdout)))) {
    pass = false;
    isSilentPass = true;
  } else if (pass && /(?:0\/0 assertions passed|0 assertions passed|0 of 0 assertions passed)\b/i.test(stdout)) {
    pass = false;
    isSilentPass = true;
  } else if (code === 0 && !timedOut && /\[TEST_STATUS:\s*SKIPPED\]/i.test(stdout)) {
    isSkipped = true;
    pass = false; // A skipped suite does not count as a certified pass
  }

  let errorSummary = '';
  if (!pass) {
    if (isSkipped) {
      errorSummary = 'Test execution was skipped due to offline or missing live environment (ALLOW_E2E_SKIP).';
    } else if (timedOut) {
      errorSummary = `Execution timed out after ${timeoutMs}ms`;
    } else if (isSilentPass) {
      errorSummary = 'Silent Pass Detected: Test runner reported 0 tests executed or 0 assertions passed.';
    } else {
      errorSummary = extractFailureSummary(stderr, stdout);
    }
  }

  return { pass, isSkipped, errorSummary };
}

/**
 * Executes a single test in an isolated child process.
 */
function runSingleTest(testFile, rootDir, timeoutMs, verbose) {
  return new Promise((resolve) => {
    const isNodeTest = shouldUseNodeTestRunner(testFile, rootDir);
    const args = isNodeTest ? ['--expose-gc', '--test', testFile] : ['--expose-gc', testFile];
    const startTime = Date.now();

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const effectiveTimeoutMs = getEffectiveTimeoutMs(testFile, timeoutMs);

    const child = spawn(process.execPath, args, {
      cwd: rootDir,
      env: { ...process.env, NODE_ENV: 'test', FORCE_COLOR: '1' }
    });

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, effectiveTimeoutMs);

    child.stdout.on('data', (data) => {
      const chunk = data.toString();
      stdout += chunk;
      if (verbose) process.stdout.write(chunk);
    });

    child.stderr.on('data', (data) => {
      const chunk = data.toString();
      stderr += chunk;
      if (verbose) process.stderr.write(chunk);
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      const durationMs = Date.now() - startTime;
      const { pass, isSkipped, errorSummary } = evaluateTestOutcome(code, timedOut, isNodeTest, stdout, stderr, timeoutMs);

      resolve({
        testFile,
        pass,
        isSkipped,
        exitCode: timedOut ? 124 : code,
        durationMs,
        stdout,
        stderr,
        errorSummary,
        timestamp: new Date().toISOString()
      });
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      const durationMs = Date.now() - startTime;
      resolve({
        testFile,
        pass: false,
        exitCode: 1,
        durationMs,
        stdout,
        stderr: err.message,
        errorSummary: err.message,
        timestamp: new Date().toISOString()
      });
    });
  });
}

function resolveTargetSuites(config) {
  if (config.isolatedFile) {
    const relPath = path.isAbsolute(config.isolatedFile)
      ? path.relative(ROOT_DIR, config.isolatedFile)
      : config.isolatedFile;
    if (!fs.existsSync(path.join(ROOT_DIR, relPath))) {
      console.error(`❌ Specified test file does not exist: ${relPath}`);
      process.exit(1);
    }
    config.verbose = true; // Always verbose in isolated mode
    console.log(`🎯 Running in ISOLATED TEST MODE: ${relPath}\n`);
    return [relPath];
  }
  if (config.failedOnly) {
    const ledger = loadFailureLedger();
    const failedFiles = (ledger.failures || []).map(f => f.testFile);
    if (failedFiles.length === 0) {
      console.log(`✨ No previous failures found in ledger (${FAILURE_LEDGER_PATH}). Everything is clean!`);
      process.exit(0);
    }
    const targetTests = failedFiles.filter(f => fs.existsSync(path.join(ROOT_DIR, f)));
    console.log(`🔄 Running in FAILED-ONLY ISOLATION MODE: ${targetTests.length} suite(s) to re-test\n`);
    return targetTests;
  }
  let targetTests = discoverTests(ROOT_DIR, config.tier);
  if (config.domain) {
    const d = DOMAIN_METADATA[config.domain];
    if (!d) {
      console.error(`❌ Unknown test domain "${config.domain}". Valid domains: ${Object.keys(DOMAIN_METADATA).join(', ')}`);
      process.exit(1);
    }
    targetTests = targetTests.filter(t => d.matcher(t));
    console.log(`🎯 Filtered by domain "${d.icon} ${d.name}": ${targetTests.length} suite(s) found\n`);
  } else if (config.pattern) {
    const reg = new RegExp(config.pattern, 'i');
    targetTests = targetTests.filter(t => reg.test(t));
    console.log(`🔍 Filtered by pattern "${config.pattern}": ${targetTests.length} suite(s) found\n`);
  } else if (config.tier) {
    console.log(`🎯 Filtered by tier "${config.tier.toUpperCase()}": ${targetTests.length} suite(s) found\n`);
  } else {
    console.log(`📁 Discovered ${targetTests.length} test suite(s) across unit, chaos, integration, and e2e tiers\n`);
  }
  return targetTests;
}

function printFailureDiagnostics(testFile, tier, result) {
  console.log(`\n  ┌──────────────────────────────────────────────────────────┐`);
  console.log(`  │ ⚠️  FAILURE ISOLATION & DIAGNOSTIC TRACE                 │`);
  console.log(`  ├──────────────────────────────────────────────────────────┤`);
  console.log(`  │ Test File: ${testFile}`);
  console.log(`  │ Tier:      ${tier.toUpperCase()}`);
  console.log(`  │ Exit Code: ${result.exitCode}`);
  console.log(`  │ Duration:  ${result.durationMs}ms`);
  console.log(`  │ Re-run:    node ${testFile}`);
  console.log(`  │ Isolated:  npm run test:isolated -- ${testFile}`);
  console.log(`  └──────────────────────────────────────────────────────────┘`);
  if (result.errorSummary) {
    console.log(`\n  📋 Error Diagnostics:\n`);
    const indented = result.errorSummary.split('\n').map(l => `    ${l}`).join('\n');
    console.log(indented);
    console.log(`\n----------------------------------------------------------------\n`);
  }
}

function printHelpAndExit() {
  console.log(`
================================================================
🧪 ISOLATED TEST MATRIX & FAILURE TELEMETRY RUNNER
================================================================

Usage:
  node scripts/maintenance/run_test_matrix.js [options]

Options:
  --tier, -T <name>       Filter by tier: unit, chaos, integration, e2e, fast (or quick)
  --domain, -D <name>     Filter by functional domain:
                            • aspects   — Compute thermal, memory channel, storage, networking OCP, risers, power, support
                            • boq       — BOQ parsing, CTO normalization, cluster splitting, variation clustering, excel
                            • scraping  — CDP navigation, DOM extraction, ambient/conditional sweep, CLIC inspection
                            • sync      — Knowledge sync, NotebookLM RAG, QuickSpecs sync, running knowledge
                            • catalog   — Catalog rules, checksum diff, SKU resolver, registry, product scope, freshness
                            • conflict  — Conflict graph, least-delta combinator, workload DNA, strategy matrix
                            • guardrail — Agentic guardrail loop, prompts, rotator, telemetry, feedback queue
                            • smoke     — Fast curated regression suite (~10s)
  --failed-only, -f       Run only test suites that failed in the previous run
  --isolated, -i <file>   Run a single test file in isolation with full verbosity
  --pattern, -p <regex>   Filter tests by regular expression match
  --bail, -b              Stop at the first failure and isolate it immediately
  --verbose, -v           Stream full test output for all test suites
  --timeout, -t <ms>      Timeout per test in milliseconds (default: 60000)
  --list, -l              List all discovered test suites
  --help, -h              Show this help message

NPM Script Equivalents:
  npm test                Run fast deterministic test tiers (unit + chaos + integration)
  npm run test:fast       Run fast deterministic test tiers (unit + chaos + integration)
  npm run test:smoke      Run curated fast regression suite across core subsystems (~10s)
  npm run test:domain <d> Run tests for a specific domain (e.g. aspects, boq, scraping, sync, catalog)
  npm run test:unit       Run ONLY pure unit tests (aspect math, schemas, parser)
  npm run test:chaos      Run ONLY chaos & fault injection tests
  npm run test:integration Run ONLY integration & portfolio certification tests
  npm run test:e2e        Run ONLY end-to-end browser & live CLIC tests
  npm run test:all        Run the entire 4-tier verified test matrix
  npm run test:failed     Re-test ONLY previously failing tests
  npm run test:isolated -- tests/unit/test_example.js
`);
  process.exit(0);
}

/**
 * Main execution coordinator.
 */
async function main() {
  const args = process.argv.slice(2);
  const config = parseArgs(args);

  if (config.help) {
    printHelpAndExit();
  }

  console.log(`\n================================================================`);
  console.log(`🧪 ISOLATED TEST MATRIX & TIERED TELEMETRY HARNESS`);
  console.log(`================================================================\n`);

  const targetTests = resolveTargetSuites(config);

  if (config.listOnly) {
    console.log('📋 Discovered Test Suites:');
    targetTests.forEach((t, i) => console.log(`  [${(i + 1).toString().padStart(2)}] [${getTestTier(t).toUpperCase()}] ${t}`));
    process.exit(0);
  }

  if (targetTests.length === 0) {
    if (config.allowEmpty) {
      console.log('⚠️ No matching test suites found (--allow-empty specified). Exiting cleanly.');
      process.exit(0);
    }
    console.error('❌ Error: Selection matched 0 test suites. Empty test runs are forbidden to prevent false-green automation.');
    console.error('   If an empty run was intentional, pass --allow-empty.');
    process.exit(1);
  }

  const results = [];
  const failures = [];
  const overallStart = Date.now();

  const tierStats = {
    unit: { total: 0, passed: 0, failed: 0, skipped: 0, durationMs: 0 },
    chaos: { total: 0, passed: 0, failed: 0, skipped: 0, durationMs: 0 },
    integration: { total: 0, passed: 0, failed: 0, skipped: 0, durationMs: 0 },
    e2e: { total: 0, passed: 0, failed: 0, skipped: 0, durationMs: 0 },
    other: { total: 0, passed: 0, failed: 0, skipped: 0, durationMs: 0 }
  };

  let currentTier = null;

  for (let i = 0; i < targetTests.length; i++) {
    const testFile = targetTests[i];
    const tier = getTestTier(testFile);
    const meta = TIER_METADATA[tier];

    if (tier !== currentTier && meta) {
      currentTier = tier;
      const countInTier = targetTests.filter(t => getTestTier(t) === tier).length;
      console.log(`\n================================================================`);
      console.log(`${meta.icon} TIER: ${meta.name.toUpperCase()} (${meta.dir}) — [${countInTier} Suites]`);
      console.log(`   ${meta.description}`);
      console.log(`----------------------------------------------------------------`);
      console.log(`  #   STATUS   DURATION   TEST SUITE`);
      console.log(`----------------------------------------------------------------`);
    } else if (tier !== currentTier && !meta) {
      currentTier = tier;
      console.log(`\n----------------------------------------------------------------`);
      console.log(`  #   STATUS   DURATION   TEST SUITE`);
      console.log(`----------------------------------------------------------------`);
    }

    const indexStr = (i + 1).toString().padStart(3);
    process.stdout.write(`[${indexStr}]  RUNNING   ...        ${testFile}\r`);

    const result = await runSingleTest(testFile, ROOT_DIR, config.timeoutMs, config.verbose);
    results.push(result);

    tierStats[tier].total++;
    tierStats[tier].durationMs += result.durationMs;

    const durStr = `${(result.durationMs / 1000).toFixed(2)}s`.padStart(7);

    if (result.isSkipped) {
      tierStats[tier].skipped++;
      console.log(`[${indexStr}]  ⚠️ SKIP   ${durStr}   ${testFile}`);
    } else if (result.pass) {
      tierStats[tier].passed++;
      console.log(`[${indexStr}]  ✅ PASS   ${durStr}   ${testFile}`);
    } else {
      tierStats[tier].failed++;
      failures.push(result);
      console.log(`[${indexStr}]  ❌ FAIL   ${durStr}   ${testFile}`);

      if (!config.verbose) {
        printFailureDiagnostics(testFile, tier, result);
      }

      if (config.bail) {
        console.log(`\n🛑 --bail specified: Aborting matrix execution on first failure.`);
        break;
      }
    }
  }

  const totalDurationMs = Date.now() - overallStart;
  const passedCount = results.filter(r => r.pass).length;
  const skippedCount = results.filter(r => r.isSkipped).length;
  const failedCount = failures.length;

  console.log(`\n================================================================`);
  console.log(`📊 TEST MATRIX TIERED EXECUTION SUMMARY`);
  console.log(`================================================================`);

  for (const key of ORDERED_TIER_KEYS) {
    const st = tierStats[key];
    if (st.total > 0) {
      const meta = TIER_METADATA[key];
      const rate = ((st.passed / st.total) * 100).toFixed(1);
      const timeStr = `${(st.durationMs / 1000).toFixed(2)}s`.padStart(7);
      const icon = st.failed === 0 ? (st.skipped > 0 ? '⚠️' : '✅') : '❌';
      const skipTag = st.skipped > 0 ? ` (${st.skipped} skipped)` : '';
      console.log(`  ${meta.icon} ${meta.name.padEnd(38)}: ${st.passed}/${st.total} PASSED (${rate}%)${skipTag} ${icon}  ⏱️ ${timeStr}`);
    }
  }

  console.log(`----------------------------------------------------------------`);
  console.log(`  Total Suites:   ${results.length}`);
  console.log(`  Passed:         ${passedCount} ✅`);
  if (skippedCount > 0) {
    console.log(`  Skipped:        ${skippedCount} ⚠️ (non-certifying)`);
  }
  console.log(`  Failed:         ${failedCount} ${failedCount > 0 ? '❌' : ''}`);
  console.log(`  Pass Rate:      ${((passedCount / results.length) * 100).toFixed(1)}%`);
  console.log(`  Total Time:     ${(totalDurationMs / 1000).toFixed(2)}s`);

  const sortedByTime = [...results].sort((a, b) => b.durationMs - a.durationMs).slice(0, 5);
  console.log(`\n⏱️  Slowest Test Suites:`);
  sortedByTime.forEach(s => {
    console.log(`  • ${(s.durationMs / 1000).toFixed(2)}s — [${getTestTier(s.testFile).toUpperCase()}] ${s.testFile}`);
  });

  saveFailureLedger(failures, results.length, passedCount, totalDurationMs);

  if (failedCount > 0) {
    console.log(`\n💾 Saved ${failedCount} failure record(s) to:`);
    console.log(`   ${FAILURE_LEDGER_PATH}`);
    console.log(`\n💡 To re-test ONLY the failing suite(s) after fixing:`);
    console.log(`   npm run test:failed`);
    console.log(`================================================================\n`);
    process.exit(1);
  } else {
    if (skippedCount > 0) {
      console.log(`\n⚠️ Matrix completed with ${skippedCount} skipped suite(s). Skipped suites do not provide live certification.`);
    }
    console.log(`\n✨ All test suites passed! Failure ledger is clear.`);
    console.log(`================================================================\n`);
    process.exit(0);
  }
}

if (require.main === module) {
  main().catch(err => {
    console.error('Fatal Test Matrix Error:', err);
    process.exit(1);
  });
}

module.exports = {
  discoverTests,
  parseArgs,
  runSingleTest,
  loadFailureLedger,
  saveFailureLedger
};
