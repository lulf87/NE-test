# Extractable Components

## Current extraction status

No standalone reusable layout component is currently extractable as a Superdesign `DraftComponent`. The application is vanilla HTML: headers, toolbars, status chips, metric cards, panels, and tables are static fragments inside one `index.html` document rather than exported component modules.

The repeated patterns below are basic CSS primitives and should remain inline in the first design draft, matching the Superdesign rule to skip basic Button/Input/Card extraction:

- `.toolbar-btn` and command groups
- `.status-chip`
- `.input-group`
- `.metric-card`
- `.impedance-panel`
- `.point-status`

A future code refactor could extract these patterns, but componentization is not required for the M1 interface goal and should not be introduced merely for canvas reuse.
