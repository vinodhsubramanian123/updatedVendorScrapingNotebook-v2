> **ARCHIVED REFERENCE (`2026-12-08`)**: Active dashboard UI/UX craft and `:disabled` control standards are consolidated into [`.agents/skills/enterprise-dashboard-ux-skill/SKILL.md`](../.agents/skills/enterprise-dashboard-ux-skill/SKILL.md) (see §4 Contrast, Interactive States & Native Controls). Retained below for historical Jules session continuity.

## 2026-08-27 - [Disabled Button States]
**Learning:** Found that custom buttons (`btn-primary` and `btn-secondary`) had no specific styling for their `disabled` state, causing them to appear active despite being unclickable. This degrades UX and accessibility, especially in forms or loading operations where visual feedback is crucial.
**Action:** Always verify that custom buttons have an explicit `:disabled` pseudo-class (e.g., `opacity: 0.5; cursor: not-allowed;`) to ensure users instantly recognize when an action is unavailable.
