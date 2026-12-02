# Active Learnings Digest

> Auto-updated summary of certified repository rules, active product deltas, and pending reflection queue items (`INV-279`). Run `npm run learn:promote -- --dry-run` to inspect promotable learnings.

- **Portfolio Baseline**: `17` active live-scraped HPE product lines (`CLOUD_VERIFIED`) + `2` quarantined legacy stubs (`Alletra_Storage_System`, `GX5000_General_RACK`).
- **Two-Lane Reflection**: Non-test CLI and Dashboard evaluations emit `PostRunReflectionReceipt` proposals to `outputs/history/learning/instruction_improvement_queue.json` without trusting unverified customer claims (`INV-24`).
- **Promotion Rule**: Only items with `>= 3` independent authoritative observations (`INV-225`) or verified portal/human receipts promote into `Catalog_Rules.json` and `master_knowledge_registry.json`, gated by `validate_skills_integrity.js` and `evaluate_solution_intelligence_quality.js`.

## Reflection Queue Status
- **Pending Proposals**: 1 (0 ready for promotion)
- **Pending Observability / Telemetry Gaps**: 1
- **Promoted Instructions / Rules**: 0
- **Last Updated**: 2026-12-02T16:21:24.463Z

## Pending Reflection Proposals (Top 10)
- `LEARN-D2E0645645` [DL380_Gen12] (1 obs): Continuous learning hook errored during post-analysis: Missing dependency has no reason or SKU
