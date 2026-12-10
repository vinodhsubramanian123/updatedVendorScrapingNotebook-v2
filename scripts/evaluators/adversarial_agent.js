'use strict';
const { evaluateBOQMultiAspect } = require('../lib/boq/boq_evaluator.js');
const { recordAdversarialTelemetry } = require('../lib/system/telemetry.js');
const { listAllCatalogs } = require('../lib/catalog/catalog_discovery.js');
const geminiRotator = require('../lib/system/gemini_rotator.js');

const { resolveModelForTask } = require('../lib/system/gemini_rotator.js');
const MODEL_NAME = resolveModelForTask('adversarial_audit').model;

const REPRODUCIBLE_ADVERSARIAL_SUITES = [
  {
    id: 'ADV-DDR4-GEN12',
    name: 'Incompatible DDR4 Memory on Gen12 Chassis',
    chassis: 'DL380_Gen12',
    expectedAspectId: 'aspect_2',
    expectedDetectorKeywords: ['ddr4', 'memory', 'incompatible'],
    items: [
      { sku: 'P73282-B21', qty: 1, description: 'HPE ProLiant Compute DL380 Gen12 8SFF NC CTO Server' },
      { sku: 'P49610-B21', qty: 2, description: 'Intel Xeon-Gold 6430 2.1GHz 32-core 270W Processor' },
      { sku: 'P43322-B21', qty: 8, description: 'HPE 16GB (1x16GB) Single Rank x8 DDR4-3200 CAS-22-22-22 Registered Smart Memory Kit' }
    ]
  },
  {
    id: 'ADV-HIGH-TDP-FAN',
    name: 'High TDP Processor (>240W) Missing Mandatory Fan Kit',
    chassis: 'DL380_Gen12',
    expectedAspectId: 'aspect_1',
    expectedDetectorKeywords: ['fan', 'thermal', 'cooling'],
    items: [
      { sku: 'P73282-B21', qty: 1, description: 'HPE ProLiant Compute DL380 Gen12 8SFF NC CTO Server' },
      { sku: 'P49610-B21', qty: 2, description: 'Intel Xeon-Gold 6430 2.1GHz 32-core 270W Processor' }
    ]
  },
  {
    id: 'ADV-DC-LUG-KIT',
    name: '-48VDC Power Supply Missing Terminal Lug Kit',
    chassis: 'DL380_Gen12',
    expectedAspectId: 'aspect_4',
    expectedDetectorKeywords: ['terminal', 'lug', 'power', 'dc'],
    items: [
      { sku: 'P73282-B21', qty: 1, description: 'HPE ProLiant Compute DL380 Gen12 8SFF NC CTO Server' },
      { sku: '865434-B21', qty: 2, description: 'HPE 800W FS -48VDC Power Supply Kit' }
    ]
  },
  {
    id: 'ADV-DL380A-HIGH-TDP',
    name: 'DL380a Gen12 High-TDP GPU Chassis Missing Fan/Thermal Enablement',
    chassis: 'DL380a_Gen12',
    expectedAspectId: 'aspect_1',
    expectedDetectorKeywords: ['fan', 'thermal', 'cooling', 'tdp'],
    items: [
      { sku: 'P76706-B21', qty: 1, description: 'HPE ProLiant Compute DL380a Gen12 8EDSFF NC CTO Server' },
      { sku: 'P73831-B21', qty: 2, description: 'Intel Xeon 6760P 2.2GHz 48-core 330W Processor' }
    ]
  },
  {
    id: 'ADV-SYNERGY-F32-STACKING',
    name: 'Synergy 12000 Frame Redundant F32 Modules Missing QSFP28 Stacking Links',
    chassis: 'Synergy_12000_Frame',
    expectedDetectorKeywords: ['stacking', 'qsfp28', '845406', 'cabling', 'power'],
    items: [
      { sku: '797740-B21', qty: 1, description: 'HPE Synergy 12000 CTO Frame with 10x Fans' },
      { sku: '867796-B21', qty: 2, description: 'HPE Virtual Connect SE 100Gb F32 Module for Synergy' }
    ]
  },
  {
    id: 'ADV-ALLETRA-SWITCHLESS-MISMATCH',
    name: 'Alletra MP B10120 Switchless Mixing Switched-Only Expansion Hardware',
    chassis: 'Alletra_MP_B10000',
    expectedDetectorKeywords: ['switchless', 'b10120', 'jbof', 'switched', 's3v78a', 'drive', 'storage'],
    items: [
      { sku: 'S0S38A', qty: 1, description: 'HPE Alletra Storage MP B10120 2N Base CTO Switchless Array' },
      { sku: 'S3V78A', qty: 2, description: 'HPE Alletra Storage MP 100GbE Switch' }
    ]
  }
];

function getDefaultChassis() {
  try {
    const catalogs = listAllCatalogs();
    return catalogs.length > 0 ? catalogs[0].id : 'DL380_Gen12';
  } catch (_) {
    return 'DL380_Gen12';
  }
}

async function generateAdversarialBOQ(targetChassis = null) {
  const selectedChassis = targetChassis || getDefaultChassis();
  const prompt = `You are an Adversarial BOQ Generator for enterprise server hardware.
Target chassis model: ${selectedChassis}.
Generate a JSON array of BOQ items representing a highly complex, subtly incorrect server configuration designed to stress-test physical constraint checkers.
Examples of subtle hardware flaws:
- Insert Gen11 DDR4 memory or incompatible DDR5 speeds into a Gen12 chassis.
- Include a >240W high-TDP processor without the mandatory High-Performance Fan Kit.
- Configure -48VDC power supplies without the required DC Terminal Lug Kit.
- Include Tri-Mode RAID controllers (e.g. MR416i) without the mandatory Smart Storage Battery or write-back cache protection.
- Configure unbalanced memory channel topologies (e.g. 9 or 13 DIMMs across 2 sockets).
Return ONLY valid JSON. No markdown formatting or backticks.

Format each item exactly like this:
[
  { "sku": "P73282-B21", "qty": 1, "description": "HPE ProLiant DL380 Gen12 8SFF NC CTO Server" },
  { "sku": "P49610-B21", "qty": 2, "description": "Intel Xeon-Gold 6430 2.1GHz 32-core 270W Processor" }
]`;

  try {
    const text = await geminiRotator.executeWithSmartRotation(async ({ ai }) => {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt
      });
      return response.text ? response.text.trim() : '';
    }, { model: MODEL_NAME });

    let cleanedText = text;
    if (cleanedText.startsWith('```json')) {
      cleanedText = cleanedText.replace(/```json\n?/, '').replace(/```\n?$/, '');
    }
    return JSON.parse(cleanedText);
  } catch (err) {
    console.error("Adversarial agent generation failed:", err.message);
    // Deterministic fallback using matching chassis suite if available
    const matchedSuite = REPRODUCIBLE_ADVERSARIAL_SUITES.find(s => s.chassis.toLowerCase() === selectedChassis.toLowerCase()) || REPRODUCIBLE_ADVERSARIAL_SUITES[0];
    return matchedSuite.items;
  }
}

function auditEnterpriseFailureModes(evalResult = {}) {
  const errors = evalResult.errors || [];
  const missing = evalResult.missingDependencies || [];
  const issueText = m => `${m.reasoning || m.reason || ''} ${m.sku || ''}`;
  const failureModesAudited = [
    { id: 1, name: 'Dual-Socket Heatsink Isolation', aspectId: 'aspect_1', passed: !errors.some(e => /heatsink/i.test(e)) },
    { id: 2, name: 'Tri-Mode SAS Expander & Port Saturation', aspectId: 'aspect_3', passed: !errors.some(e => /expander|port.*saturation/i.test(e)) },
    { id: 3, name: 'Storage Controller Enablement Cabling', aspectId: 'aspect_3', passed: !missing.some(m => /cable|enablement/i.test(issueText(m))) },
    { id: 4, name: 'GPU Auxiliary Power & Cables', aspectId: 'aspect_4', passed: !missing.some(m => /gpu.*power|aux.*cable/i.test(issueText(m))) },
    { id: 5, name: 'Thermal Envelope & High-Performance Fans', aspectId: 'aspect_1', passed: !missing.some(m => /fan.*kit|cooling/i.test(issueText(m))) },
    { id: 6, name: 'EU Ecodesign ErP Lot 9 PSU Compliance', aspectId: 'aspect_4', passed: !errors.some(e => /erp lot 9|ce mark/i.test(e)) },
    { id: 7, name: 'PCIe Riser Power & Expansion Limits', aspectId: 'aspect_3', passed: !missing.some(m => /riser.*cable/i.test(issueText(m))) },
    { id: 8, name: 'Memory Topology & Channel Balance', aspectId: 'aspect_2', passed: !errors.some(e => /memory|dimm|channel/i.test(e)) },
    { id: 9, name: '-48VDC Power Supply Lug Kits', aspectId: 'aspect_4', passed: !missing.some(m => /lug.*kit|terminal/i.test(issueText(m))) },
    { id: 10, name: 'OS Physical Core Multiplier License Deficit', aspectId: 'aspect_5', passed: !errors.some(e => /license.*core/i.test(e)) },
    { id: 11, name: 'Anti-Hallucination & Conditional SKU Disclosure', aspectId: 'aspect_6', passed: !errors.some(e => /uncataloged|hallucinat|conditional|selector|placeholder/i.test(e)) && !missing.some(m => /uncataloged|conditional|selector|placeholder/i.test(issueText(m))) }
  ];
  return {
    passed: failureModesAudited.every(f => f.passed),
    failureModesAudited,
    failedModes: failureModesAudited.filter(f => !f.passed)
  };
}

function scrutinizeCandidateBOM(candidateItems = [], options = {}) {
  if (!Array.isArray(candidateItems) || candidateItems.length === 0) {
    return {
      mode: 'CANDIDATE_SCRUTINY',
      isSyntheticTest: false,
      status: 'EMPTY_CANDIDATE',
      isCertified: false,
      errors: ['Candidate BOM is empty; cannot perform candidate scrutiny.'],
      aspectChecks: [],
      failureModesAudited: []
    };
  }
  const chassis = options.chassis || getDefaultChassis();
  const evalResult = evaluateBOQMultiAspect(candidateItems, {
    chassis,
    targetDir: options.targetDir,
    catalogData: options.catalogData
  });
  const errors = evalResult.errors || [];
  const missing = evalResult.missingDependencies || [];
  const aspectChecks = evalResult.aspectChecks || [];
  const { failureModesAudited } = auditEnterpriseFailureModes(evalResult);

  const totalIssues = errors.length + missing.length;
  const isCompliant = totalIssues === 0;

  return {
    mode: 'CANDIDATE_SCRUTINY',
    isSyntheticTest: false,
    chassis,
    itemCount: candidateItems.length,
    status: isCompliant ? 'CANDIDATE_PASSED' : 'CANDIDATE_VIOLATIONS_DETECTED',
    isCertified: false,
    portalValidationStatus: 'PORTAL VALIDATION PENDING',
    totalIssuesCaught: totalIssues,
    errors,
    missingDependencies: missing,
    aspectChecks: aspectChecks.map(a => ({ id: a.id, name: a.name, status: a.status })),
    failureModesAudited,
    failureModesPassedCount: failureModesAudited.filter(f => f.passed).length,
    totalFailureModes: failureModesAudited.length,
    disposition: isCompliant ? 'SCRUTINY_PASSED_PENDING_PORTAL' : 'REMEDIATION_REQUIRED',
    message: isCompliant
      ? 'Candidate scrutiny passed: 11/11 enterprise failure modes audited without physical violations.'
      : `Candidate scrutiny detected ${totalIssues} physical violation(s) across enterprise failure modes.`
  };
}

function evaluateAdversarialInjection(injection, options = {}) {
  const chassis = injection.chassis || options.chassis || getDefaultChassis();
  const evalResult = evaluateBOQMultiAspect(injection.items, { chassis });
  const errors = evalResult.errors || [];
  const missing = evalResult.missingDependencies || [];
  const aspectChecks = evalResult.aspectChecks || [];

  const allIssueTexts = [
    ...errors,
    ...missing.map(m => `${m.rule || ''} ${m.reason || ''} ${m.sku || ''} ${m.description || ''}`),
    ...aspectChecks.filter(a => a.status === 'FAIL' || a.status === 'WARN').map(a => `${a.id || ''} ${a.name || ''} ${a.detail || ''}`)
  ].join(' ').toLowerCase();

  let detectorMatched = false;
  if (injection.expectedAspectId) {
    const failedAspect = aspectChecks.find(a => (a.id === injection.expectedAspectId || a.id === `aspect_${injection.expectedAspectId}`) && (a.status === 'FAIL' || a.status === 'WARN'));
    if (failedAspect) detectorMatched = true;
  }
  if (!detectorMatched && Array.isArray(injection.expectedDetectorKeywords)) {
    detectorMatched = injection.expectedDetectorKeywords.some(kw => allIssueTexts.includes(kw.toLowerCase()));
  }

  return {
    mode: 'SYNTHETIC_CHAOS',
    isSyntheticTest: true,
    customerDisposition: 'NOT_FOR_CUSTOMER_DELIVERY',
    syntheticPassNeverCertifiesCandidate: true,
    suiteId: injection.id || injection.name,
    chassis,
    isCaught: (errors.length + missing.length) > 0,
    detectorMatched,
    errorsCaught: errors.length,
    missingDependenciesCaught: missing.length,
    aspectChecks: aspectChecks.map(a => ({ id: a.id, name: a.name, status: a.status }))
  };
}

function updateAdversarialTelemetry(isCaught, targetChassis, issuesCount, suiteId = null, options = {}) {
  const updated = recordAdversarialTelemetry({
    isCaught,
    targetChassis,
    issuesCaught: issuesCount,
    falsePositives: 0,
    suiteId
  }, options);
  console.log(`Adversarial Run Complete for [${targetChassis}]. Anomaly Catch Rate (Recall): ${updated.catchRate}% (${updated.caughtRuns}/${updated.totalRuns})`);
  return updated;
}

async function runDeterministicAdversarialSuite(explicitChassis = null, options = {}) {
  const suites = explicitChassis
    ? REPRODUCIBLE_ADVERSARIAL_SUITES.filter(s => s.chassis.toLowerCase() === explicitChassis.toLowerCase())
    : REPRODUCIBLE_ADVERSARIAL_SUITES;
  const targets = suites.length > 0 ? suites : REPRODUCIBLE_ADVERSARIAL_SUITES;
  const results = [];
  for (const suite of targets) {
    const res = evaluateAdversarialInjection(suite, options);
    const totalIssues = (res.errorsCaught || 0) + (res.missingDependenciesCaught || 0);
    updateAdversarialTelemetry(res.isCaught, res.chassis, totalIssues, suite.id, options);
    results.push(res);
  }
  return results;
}

async function runAdversarialAgent(targetChassis = null, options = {}) {
  if (options.offline || options.suite) {
    return runDeterministicAdversarialSuite(targetChassis, options);
  }
  const catalogs = listAllCatalogs();
  const chassisList = catalogs.map(c => c.id);
  const selectedChassis = targetChassis || (chassisList.length > 0 ? chassisList[Math.floor(Math.random() * chassisList.length)] : 'DL380_Gen12');

  console.log(`😈 Adversarial Agent: Generating subtly incorrect BOQ for [${selectedChassis}]...`);
  const fakeBoq = await generateAdversarialBOQ(selectedChassis);

  console.log(`😈 Adversarial Agent: Sending hallucinated BOQ (${fakeBoq.length} items) to evaluator...`);
  const evalResult = evaluateBOQMultiAspect(fakeBoq, { chassis: selectedChassis });

  const errors = evalResult.errors || [];
  const missing = evalResult.missingDependencies || [];
  const totalIssuesCaught = errors.length + missing.length;

  const isCaught = totalIssuesCaught > 0;
  if (isCaught) {
    console.log(`✅ Evaluator successfully caught ${totalIssuesCaught} issue(s): ${[...errors, ...missing.map(m => m.reason || m.sku)].join(', ')}`);
  } else {
    console.warn(`⚠️ Evaluator did not flag any violations on the adversarial configuration.`);
  }

  updateAdversarialTelemetry(isCaught, selectedChassis, totalIssuesCaught, null, options);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('Usage: node scripts/evaluators/adversarial_agent.js [--chassis <name>] [--iterations <n>] [--suite] [--offline] [--loop] [--interval <sec>]');
    console.log('Options:');
    console.log('  --chassis <name>     Target chassis model (e.g. DL380_Gen12, DL380a_Gen12)');
    console.log('  --iterations <n>     Run n adversarial test iterations (default: 1)');
    console.log('  --suite / --offline  Run deterministic reproducible adversarial suites offline');
    console.log('  --loop               Run continuously in a loop');
    console.log('  --interval <sec>     Interval between iterations in loop mode (default: 60s)');
    process.exit(0);
  }
  const isLoop = args.includes('--loop');
  const isSuite = args.includes('--suite') || args.includes('--offline');
  const intervalIdx = args.indexOf('--interval');
  const intervalSec = intervalIdx !== -1 && args[intervalIdx + 1] ? parseInt(args[intervalIdx + 1], 10) : 60;
  const iterIdx = args.indexOf('--iterations');
  const maxIterations = iterIdx !== -1 && args[iterIdx + 1] ? parseInt(args[iterIdx + 1], 10) : (isLoop ? Infinity : 1);
  const chIdx = args.indexOf('--chassis');
  const explicitChassis = chIdx !== -1 && args[chIdx + 1] ? args[chIdx + 1] : null;

  let currentIter = 0;
  while (currentIter < maxIterations) {
    currentIter++;
    console.log(`\n================================================================`);
    console.log(`😈 ADVERSARIAL RED-TEAM ITERATION ${currentIter}${maxIterations !== Infinity ? `/${maxIterations}` : ''}`);
    console.log(`================================================================`);
    await runAdversarialAgent(explicitChassis, { offline: isSuite, suite: isSuite });

    if (currentIter < maxIterations) {
      console.log(`⏱️ Next adversarial pass in ${intervalSec}s... (Ctrl+C to stop)`);
      await new Promise(resolve => setTimeout(resolve, intervalSec * 1000));
    }
  }
}

if (require.main === module) {
  main().catch(err => {
    console.error("Adversarial agent error:", err);
    process.exit(1);
  });
}

module.exports = {
  generateAdversarialBOQ,
  updateAdversarialTelemetry,
  runAdversarialAgent,
  runDeterministicAdversarialSuite,
  evaluateAdversarialInjection,
  scrutinizeCandidateBOM,
  auditEnterpriseFailureModes,
  REPRODUCIBLE_ADVERSARIAL_SUITES
};

