# Active Learnings Digest

> Auto-updated summary of certified repository rules, active product deltas, and pending reflection queue items (`INV-279`). Run `npm run learn:promote -- --dry-run` to inspect promotable learnings.

- **Portfolio Baseline**: `17` active live-scraped HPE product lines (`CLOUD_VERIFIED`) + `2` quarantined legacy stubs (`Alletra_Storage_System`, `GX5000_General_RACK`).
- **Latest Certified Forensic Rule (`INV-293`, `2026-12-07`)**: Multi-section LOM `set` multipliers propagate per-section (`fromTabularSetBanner`), blank `CLIC Status` + `UCID:` exports stay `PORTAL VALIDATION PENDING`, split-UCID `--vendor` + `--clic-advice` reconciliation (`reconciliation_auditors.js`) catches `SPARE_MOUNTED_AS_CTO_0D1`, surviving `91001655` standalone DDR5 holds, `UOM_KIT_PACK_ANOMALY`, misplaced Ad-Hoc `H52PMAS`/`PLAS`/`PQAS`, and Switchless `B10120` (`0` external JBOFs) vs `S3V78A`/`S4Q37A` exclusions.
- **Two-Lane Reflection**: Non-test CLI and Dashboard evaluations emit `PostRunReflectionReceipt` proposals to `outputs/history/learning/instruction_improvement_queue.json` without trusting unverified customer claims (`INV-24`).
- **Promotion Rule**: Only items with `>= 3` independent authoritative observations (`INV-225`) or verified portal/human receipts promote into `Catalog_Rules.json` and `master_knowledge_registry.json`, gated by `validate_skills_integrity.js` and `evaluate_solution_intelligence_quality.js`.

## Reflection Queue Status
- **Pending Proposals**: 0 (0 ready for promotion)
- **Pending Observability / Telemetry Gaps**: 0
- **Promoted Instructions / Rules**: 0
- **Last Updated**: 2026-12-07T07:20:00.000Z
