# CLI operation and evidence

> **ARCHIVED LEGACY REFERENCE (`2026-12-08`)**: Moved from `docs/audits/agy-orchestration/references/cli-operation.md` alongside [`agy-orchestration-legacy.md`](agy-orchestration-legacy.md).

Observed locally on 7 October 2026. Reconfirm changed or unsupported options with the installed CLI.

## Invocation

Observed options: `--model`, `--effort`, `--mode accept-edits|plan`, `--print`, `--output-format json|text|stream-json`, `--print-timeout`, `--conversation`, `--log-file`, `--add-dir`. `--input-format stream-json` requires streaming output. Do not assume undocumented scheduling, token limits, status commands or task APIs exist.

Use an absolute task directory prepared for the assignment. `task.txt` contains the bounded brief, not executable shell text. Example PowerShell invocation after setting `$taskDir` and `$modelId` to verified values:

```powershell
$brief = Get-Content -LiteralPath (Join-Path $taskDir 'task.txt') -Raw
$agyArgs = @(
  '--model', $modelId,
  '--effort', 'high',
  '--mode', 'accept-edits',
  '--output-format', 'json',
  '--print-timeout', '600s',
  '--log-file', (Join-Path $taskDir 'cli.log'),
  '--print', $brief
)
Push-Location -LiteralPath $taskDir
try {
  & agy @agyArgs 1> (Join-Path $taskDir 'response.json') 2> (Join-Path $taskDir 'stderr.log')
  $agyExitCode = $LASTEXITCODE
} finally { Pop-Location }
```

`--dangerously-skip-permissions` was used in the authorized local pilot to prevent unattended tool prompts. Include it only when existing user authorization and environment policy permit the task's operations; it does not expand scope. Otherwise retain normal permissions. Do not infer authorization from this example.

Select execution mode for the task, not as an unverified filesystem boundary. Enforce shared-workspace separation through the assigned directories and inspect actual changes. Run shell argument arrays or variable arguments; do not splice prompt text into executable shell code. Use asynchronous tool sessions for long jobs; record the returned handle. If using `Start-Process`, use a hidden window and capture the exact process identity.

## Timeout and continuation: observed failure mode

The pilot returned process exit0 and JSON `status: SUCCESS` after its ten-minute print limit, while stderr stated **turn in progress; returning partial output**. The response contained progress messages, not a review verdict. The backend conversation could still be running after the observing CLI returned.

Therefore:

- Read stderr and response content as well as the exit code. A print timeout or generic SUCCESS is not task completion, approval or a test pass.
- Retain `conversation_id`. Do not launch a duplicate fresh task because an observation timed out.
- Check the original tool handle, exact child process and relevant current artifacts. An absent CLI process alone does not prove the backend turn ended. If the CLI offers a supported read-only conversation status, use it; do not invent one.
- Continue or steer the **same conversation** when evidence shows what remains. A bounded follow-up is not a restart: reference existing results and prohibit redundant execution. If existing activity is uncertain, reconcile that conversation rather than issuing competing work in another one.
- Preserve partial output separately; never overwrite it with the final response.

Observed continuation shape:

```powershell
# Use the recorded conversation ID and a brief containing only the correction.
& agy --conversation $conversationId --model $modelId --effort high `
  --mode accept-edits --output-format json --print-timeout 300s `
  --log-file (Join-Path $taskDir 'followup-cli.log') --print $followupBrief `
  1> (Join-Path $taskDir 'followup-response.json') `
  2> (Join-Path $taskDir 'followup-stderr.log')
```

A useful observed correction was: “The completed test logs already exist. Do not recopy files, rerun completed tests or read whole history. Verify the declared hashes and missing concerns, write the receipt, list anything incomplete and stop.” It yielded a usable receipt. Do not promise that this phrasing alone guarantees completion.

## Receipt contract

Adapt this minimal structure to the task rather than imposing a new repository-wide schema:

```json
{
  "verdict": "APPROVED_ISOLATED",
  "author": "source author identity",
  "reviewer": "independent reviewer identity",
  "candidate": "absolute candidate path",
  "sources": [{"path": "relative/file.js", "sha256": "exact digest"}],
  "checks": [{"command": "exact command", "cwd": "execution copy", "exitCode": 0,
    "tests": 1, "passed": 1, "failed": 0, "skipped": 0, "logPath": "raw log"}],
  "reusedEvidence": [],
  "findings": [],
  "notRun": [],
  "limitations": []
}
```

Other useful verdicts: `CHANGES_REQUIRED`, `REVIEW_INCOMPLETE`, `AUTHORED_PENDING_REVIEW`. Preserve the project's vocabulary where already defined. A command returning0 without meaningful checks is insufficient. Hash receipt inputs and relevant dependencies when necessary; avoid giant manifests unless the acceptance scope requires them.

Require the project's atomic JSON writer when that is its existing convention. Store the final receipt, reviewer tests and raw logs in the durable task archive before relying on temporary directories. Hash/read back the archived files. Codex checks the actual results before updating checkpoint status.
