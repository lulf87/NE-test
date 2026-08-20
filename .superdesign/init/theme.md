# Theme and Design Tokens

## Part 1 — Compact token summary

### Product visual direction

Dark industrial laboratory test bench. Dense but ordered instrumentation, mint-green primary actions and live values, amber caution states, red stop/fault states, hard-edged 6–8 px controls, subtle panel elevation, and monospaced numeric/log content. Thermal and impedance workspaces share the same variables and control grammar.

### Colors

| Token | Current value | Usage |
| --- | --- | --- |
| `--bg-primary` | `#101211` | workspace background |
| `--bg-secondary` | `#171a18` | toolbar and panel background |
| `--bg-tertiary` | `#202521` | controls and elevated surfaces |
| `--panel-raised` | `#1d221f` | cards and status chips |
| `--panel-pressed` | `#121513` | form wells and grouped commands |
| `--accent-color` | `#5cc8a7` | primary action, focus and active state |
| `--accent-strong` | `#76e0bd` | live measurement emphasis |
| `--info-color` | `#6aa6ff` | informational state |
| `--text-primary` | `#f2f5f2` | primary text |
| `--text-secondary` | `#aeb8b0` | labels and descriptions |
| `--text-muted` | `#7c877f` | metadata and secondary labels |
| `--border-color` | `#323a35` | panel and control borders |
| `--success-color` | `#60d184` | connected/valid status |
| `--danger-color` | `#ff6666` | stop and fault status |
| `--warning-color` | `#f4b35e` | alarms, pending protocol, invalid points |

### Typography

- UI family: `Segoe UI`, `Microsoft YaHei`, Arial, sans-serif.
- Numeric/log family: `SFMono-Regular`, Consolas, monospace.
- Common UI sizes: 10–14 px; live metric values: 20–28 px; mode selection title: responsive 34–48 px.
- Labels use 600–800 weight and uppercase/kicker letter spacing where hierarchy benefits.

### Spacing, radius and elevation

- Primary spacing rhythm: 6, 8, 10, 12, 14, 16, 20, 24 px.
- Controls and status chips: 6 px radius.
- Panels and command groups: 8 px radius.
- Main panel shadow: `0 16px 40px rgba(0, 0, 0, 0.24)`.
- Focus ring: mint border plus `0 0 0 3px rgba(92, 200, 167, 0.12)`.

### Layout and breakpoints

- Desktop impedance layout: 300 px parameter rail + flexible dashboard.
- Dashboard: four metric cards, then chart/table split, then event log.
- Breakpoints: 1220 px (hide toolbar title, stack data panels), 900 px (single-column scrolling workspace), 620 px (single-column command/status/metric groups).
- Stop action must remain visible and operable at every supported width.

## Part 2 — Raw source dumps

### `styles/main.css`

```css
/* 全局样式 */
* {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
}

:root {
    --bg-primary: #212121;
    --bg-secondary: #141414;
    --bg-tertiary: #2e2e2e;
    --accent-color: #4a90e2;
    --text-primary: #eeeeee;
    --text-secondary: #cccccc;
    --border-color: #444444;
    --success-color: #4caf50;
    --danger-color: #f44336;
    --warning-color: #ff9800;
}

body {
    font-family: 'Segoe UI', 'Microsoft YaHei', Arial, sans-serif;
    background: var(--bg-primary);
    color: var(--text-primary);
    overflow: hidden;
    height: 100vh;
    display: flex;
    flex-direction: column;
    user-select: none;
}

/* 自定义窗口标题栏 */
.window-header {
    height: 40px;
    background: var(--bg-secondary);
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0 10px;
    border-bottom: 1px solid var(--border-color);
    -webkit-app-region: drag;
    flex-shrink: 0;
}

.header-left {
    display: flex;
    align-items: center;
    gap: 10px;
}

.header-icon {
    width: 24px;
    height: 24px;
}

.header-title {
    font-size: 14px;
    font-weight: 500;
}

.header-controls {
    display: flex;
    gap: 5px;
    -webkit-app-region: no-drag;
}

.control-btn {
    width: 32px;
    height: 32px;
    background: transparent;
    border: none;
    color: var(--text-primary);
    cursor: pointer;
    font-size: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background 0.2s;
    border-radius: 4px;
}

.control-btn:hover {
    background: var(--bg-tertiary);
}

.close-btn:hover {
    background: var(--danger-color);
}

/* 主容器 */
.main-container {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}

/* 工具栏 */
.toolbar {
    background: var(--bg-secondary);
    padding: 10px;
    display: flex;
    gap: 10px;
    border-bottom: 2px solid var(--border-color);
    flex-shrink: 0;
    align-items: center;
    flex-wrap: wrap;
}

/* 连接状态指示灯 */
.connection-indicator {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border-color);
    border-radius: 6px;
}

.led {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #f44336;
    box-shadow: 0 0 8px rgba(244, 67, 54, 0.6);
    animation: pulse 2s infinite;
    flex-shrink: 0;
}

.led.connected {
    background: #4caf50;
    box-shadow: 0 0 8px rgba(76, 175, 80, 0.6);
    animation: none;
}

.led-label {
    font-size: 13px;
    font-weight: 500;
    color: var(--text-primary);
    user-select: none;
}

@keyframes pulse {
    0%, 100% {
        opacity: 1;
    }
    50% {
        opacity: 0.5;
    }
}

.toolbar-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 16px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border-color);
    border-radius: 6px;
    color: var(--text-primary);
    cursor: pointer;
    transition: all 0.2s;
    font-size: 14px;
}

.toolbar-btn:hover:not(:disabled) {
    background: var(--accent-color);
    border-color: var(--accent-color);
    transform: translateY(-2px);
}

.toolbar-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.toolbar-btn .icon {
    width: 18px;
    height: 18px;
}

.toolbar-btn.compact {
    justify-content: center;
    padding: 8px 10px;
    width: 100%;
}

.status-strip {
    display: grid;
    grid-template-columns: repeat(6, minmax(86px, 1fr));
    gap: 8px;
    flex: 1 1 520px;
    min-width: 360px;
}

.status-chip {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 6px 8px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border-color);
    border-radius: 4px;
    min-width: 0;
}

.status-chip span {
    color: var(--text-secondary);
    font-size: 11px;
    line-height: 1.2;
}

.status-chip strong {
    color: var(--text-primary);
    font-size: 13px;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.alarm-chip strong {
    color: var(--warning-color);
}

.workspace-grid {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 260px minmax(420px, 1fr) 300px;
    gap: 12px;
    padding: 12px;
    overflow: hidden;
    background: var(--bg-primary);
}

.settings-panel,
.main-view-panel,
.result-panel,
.data-card {
    background: var(--bg-secondary);
    border: 1px solid var(--border-color);
    border-radius: 6px;
}

.settings-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px;
    overflow-y: auto;
    min-height: 0;
}

.panel-title {
    font-size: 14px;
    font-weight: 700;
    color: var(--text-primary);
    padding-bottom: 8px;
    border-bottom: 1px solid var(--border-color);
}

.main-view-panel {
    min-width: 0;
    min-height: 0;
    display: flex;
}

.main-view-panel .heatmap-container {
    padding: 14px;
    gap: 12px;
    width: 100%;
    min-width: 0;
    min-height: 0;
}

.main-view-header {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-shrink: 0;
}

.main-view-header .view-controls {
    flex: 1;
    padding: 0;
}

.view-toolbar {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
}

.tool-btn {
    width: 36px;
    height: 36px;
    border: 1px solid var(--border-color);
    border-radius: 4px;
    background: var(--bg-tertiary);
    color: var(--text-primary);
    cursor: pointer;
    font-size: 18px;
    font-weight: 700;
}

.tool-btn.text-tool {
    width: 58px;
    font-size: 12px;
}

.tool-btn:hover:not(:disabled) {
    border-color: var(--accent-color);
    background: #363636;
}

.tool-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.visual-stage {
    display: flex;
    gap: 12px;
    flex: 1;
    min-height: 340px;
    min-width: 0;
}

.result-panel {
    padding: 14px;
    overflow-y: auto;
    min-height: 0;
}

.result-row {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    font-size: 13px;
}

.result-row.stacked {
    flex-direction: column;
    gap: 6px;
}

.result-row span {
    color: var(--text-secondary);
}

.result-row strong {
    color: var(--text-primary);
    text-align: right;
    line-height: 1.35;
    overflow-wrap: anywhere;
}

.result-row.stacked strong {
    text-align: left;
}

.status-pass {
    color: var(--success-color) !important;
}

.status-fail {
    color: var(--danger-color) !important;
}

.status-pending {
    color: var(--warning-color) !important;
}

.top-rise-block {
    padding-top: 14px;
}

.sub-title,
.data-card-header {
    color: var(--text-primary);
    font-size: 13px;
    font-weight: 700;
    margin-bottom: 10px;
}

.top-rise-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    list-style-position: inside;
    color: var(--text-secondary);
    font-size: 12px;
}

.top-rise-list li {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 8px;
    background: var(--bg-tertiary);
    border-radius: 4px;
}

.top-rise-list strong {
    color: var(--accent-color);
    white-space: nowrap;
}

.empty-list-item {
    color: var(--text-secondary);
}

.bottom-data-panel {
    display: grid;
    grid-template-columns: minmax(180px, 1fr) minmax(260px, 1.2fr) minmax(180px, 1fr) minmax(180px, 1fr) 180px;
    gap: 12px;
    padding: 0 12px 12px;
    flex-shrink: 0;
    max-height: 220px;
    overflow: hidden;
}

.bottom-data-panel .progress-container {
    grid-column: 1 / -1;
    margin: 0;
    padding: 10px;
    border: 1px solid var(--border-color);
    border-radius: 6px;
}

.data-card {
    min-height: 110px;
    padding: 12px;
    overflow: auto;
}

.current-card {
    padding: 0;
}

.empty-state {
    height: calc(100% - 26px);
    min-height: 58px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px dashed var(--border-color);
    border-radius: 4px;
    color: var(--text-secondary);
    font-size: 12px;
}

.export-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.control-panel.settings-panel {
    display: flex;
    grid-template-columns: none;
    flex-shrink: 1;
    border-bottom: 1px solid var(--border-color);
}

.input-group select,
.input-group input {
    width: 100%;
}

.input-group select {
    padding: 8px 12px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border-color);
    border-radius: 4px;
    color: var(--text-primary);
    font-size: 14px;
}

.input-group select:focus {
    outline: none;
    border-color: var(--accent-color);
}

.advanced-setting label {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    color: var(--text-secondary);
}

.advanced-setting input[type="checkbox"] {
    width: 16px;
    height: 16px;
    accent-color: var(--accent-color);
}

.bottom-data-panel .current-detail-container {
    margin: 0;
    border: none;
    border-radius: 6px;
}

.bottom-data-panel .collapse-content {
    max-height: 150px;
    overflow: auto;
}

/* 工业测试界面收敛 */
.status-strip {
    grid-template-columns: repeat(6, minmax(72px, 1fr));
    flex: 1 1 520px;
}

.status-chip {
    min-height: 44px;
}

.status-chip-led {
    display: grid;
    grid-template-columns: 14px 1fr;
    column-gap: 8px;
    align-items: center;
}

.status-chip-led .led {
    grid-row: 1 / span 2;
    width: 12px;
    height: 12px;
}

.status-chip-led span,
.status-chip-led strong {
    min-width: 0;
}

.settings-panel {
    gap: 11px;
}

.advanced-settings {
    border: 1px solid var(--border-color);
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.03);
}

.advanced-settings summary {
    padding: 9px 10px;
    color: var(--text-primary);
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    list-style-position: inside;
}

.advanced-settings .input-group {
    padding: 0 10px 10px;
}

.legacy-result-summary {
    display: none;
}

.result-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.result-card {
    padding: 14px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border-color);
    border-radius: 6px;
}

.result-card.primary {
    border-color: rgba(74, 144, 226, 0.9);
    background: rgba(74, 144, 226, 0.13);
}

.card-label {
    color: var(--text-secondary);
    font-size: 12px;
    margin-bottom: 8px;
}

.card-value {
    color: var(--text-primary);
    font-size: 24px;
    font-weight: 700;
    line-height: 1.2;
}

.card-sub {
    margin-top: 7px;
    color: var(--text-secondary);
    font-size: 12px;
    line-height: 1.35;
    overflow-wrap: anywhere;
}

.result-card .top-rise-list {
    margin-top: 8px;
}

.result-card .top-rise-list li {
    padding: 7px 8px;
}

.bottom-data-panel {
    max-height: 154px;
    grid-template-columns: minmax(160px, 1fr) minmax(220px, 1.3fr) minmax(160px, 1fr) minmax(160px, 1fr) 170px;
}

.data-card {
    min-height: 84px;
}

.empty-state {
    min-height: 38px;
}

.debug-panel {
    margin: 0 12px 12px;
    padding: 12px;
    background: var(--bg-secondary);
    border: 1px solid rgba(74, 144, 226, 0.55);
    border-radius: 6px;
    display: grid;
    grid-template-columns: 270px minmax(320px, 1fr) 430px;
    gap: 12px;
    align-items: stretch;
    flex-shrink: 0;
}

.debug-panel[hidden] {
    display: none;
}

.debug-panel-header {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.debug-status-line {
    margin-top: 7px;
    color: var(--text-secondary);
    font-size: 12px;
    line-height: 1.35;
}

.debug-actions {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
}

.debug-playback-bar {
    display: grid;
    grid-template-columns: repeat(5, 68px) minmax(120px, 1fr);
    gap: 8px;
    align-items: center;
}

.debug-playback-bar .tool-btn {
    width: 68px;
    font-size: 12px;
}

.debug-speed-select {
    display: flex;
    flex-direction: column;
    gap: 5px;
    color: var(--text-secondary);
    font-size: 12px;
}

.debug-speed-select select {
    padding: 7px 10px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border-color);
    border-radius: 4px;
    color: var(--text-primary);
}

.debug-info-grid {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 8px;
}

.debug-info-grid div {
    min-width: 0;
    padding: 8px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border-color);
    border-radius: 4px;
}

.debug-info-grid span {
    display: block;
    color: var(--text-secondary);
    font-size: 11px;
    margin-bottom: 5px;
}

.debug-info-grid strong {
    display: block;
    color: var(--text-primary);
    font-size: 12px;
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

body.debug-mode .status-chip-led .led {
    background: var(--accent-color);
    box-shadow: 0 0 10px rgba(74, 144, 226, 0.8);
    animation: none;
}

body.debug-mode .bottom-data-panel {
    display: none;
}

/* 控制面板 */
.control-panel {
    background: var(--bg-secondary);
    padding: 15px;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 15px;
    border-bottom: 2px solid var(--border-color);
    flex-shrink: 0;
}

.status-indicator {
    display: flex;
    align-items: center;
    gap: 10px;
}

.led {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: #f44336;
    box-shadow: 0 0 10px #f44336;
    animation: pulse 2s infinite;
    flex-shrink: 0;
}

.led.connected {
    background: var(--success-color);
    box-shadow: 0 0 10px var(--success-color);
}

.serial-select {
    flex: 1;
    padding: 6px 10px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border-color);
    border-radius: 4px;
    color: var(--text-primary);
    font-size: 14px;
    cursor: pointer;
}

.serial-select:focus {
    outline: none;
    border-color: var(--accent-color);
}

.input-group {
    display: flex;
    flex-direction: column;
    gap: 5px;
}

.input-group label {
    font-size: 12px;
    color: var(--text-secondary);
}

.input-group input,
.select-input {
    padding: 8px 12px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border-color);
    border-radius: 4px;
    color: var(--text-primary);
    font-size: 14px;
}

.input-group input:focus,
.select-input:focus {
    outline: none;
    border-color: var(--accent-color);
}

/* 温度偏移量输入框特殊样式 */
#tempOffset {
    border: 2px solid var(--accent-color);
    background: var(--bg-tertiary);
    font-weight: 500;
}

#tempOffset:focus {
    border-color: var(--warning-color);
    box-shadow: 0 0 8px rgba(255, 152, 0, 0.3);
}

/* 电流偏移量输入框特殊样式 */
#currentOffset {
    border: 2px solid var(--accent-color);
    background: var(--bg-tertiary);
    font-weight: 500;
}

#currentOffset:focus {
    border-color: var(--warning-color);
    box-shadow: 0 0 8px rgba(255, 152, 0, 0.3);
}

.input-group small {
    display: block;
    margin-top: 4px;
    color: var(--text-secondary);
    font-size: 11px;
    line-height: 1.3;
}

.info-display {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    background: var(--bg-tertiary);
    border-radius: 4px;
    font-size: 14px;
}

.info-display label {
    color: var(--text-secondary);
    font-size: 12px;
}

.info-display span {
    font-weight: bold;
    color: var(--accent-color);
}

/* 计量功能区域 */
.measurement-section {
    background: var(--bg-secondary);
    border: 1px solid var(--border-color);
    border-radius: 8px;
    margin: 15px;
    padding: 0;
    flex-shrink: 0;
}

.section-header {
    background: var(--bg-tertiary);
    padding: 12px 15px;
    border-bottom: 1px solid var(--border-color);
    border-radius: 8px 8px 0 0;
}

.section-header h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
}

.section-content {
    padding: 15px;
}

.section-content .input-group {
    margin-bottom: 10px;
}

.section-content .input-group label {
    display: flex;
    align-items: center;
    cursor: pointer;
    user-select: none;
}

.section-content .input-group input[type="checkbox"] {
    width: 18px;
    height: 18px;
    cursor: pointer;
    accent-color: var(--accent-color);
}

.section-content .info-display {
    margin-top: 10px;
    padding: 8px;
    background: var(--bg-tertiary);
    border-radius: 4px;
    border: 1px solid var(--border-color);
}

.section-content .info-display label {
    color: var(--text-secondary);
    font-size: 12px;
}

.section-content .info-display span {
    color: var(--accent-color);
    font-weight: 600;
    font-size: 14px;
}

/* 实际电流详情折叠容器 */
.current-detail-container {
    background: var(--bg-secondary);
    border: 1px solid var(--border-color);
    border-radius: 6px;
    margin: 10px 15px;
    overflow: hidden;
    flex-shrink: 0;
}

.collapse-header {
    display: flex;
    align-items: center;
    padding: 10px 15px;
    cursor: pointer;
    user-select: none;
    transition: background 0.2s;
}

.collapse-header:hover {
    background: var(--bg-tertiary);
}

.collapse-icon {
    display: inline-block;
    width: 16px;
    margin-right: 8px;
    transition: transform 0.2s;
    color: var(--accent-color);
    font-size: 12px;
}

.collapse-header.expanded .collapse-icon {
    transform: rotate(90deg);
}

.collapse-title {
    font-size: 13px;
    font-weight: 500;
    color: var(--text-primary);
}

.collapse-content {
    padding: 12px 15px;
    border-top: 1px solid var(--border-color);
    background: var(--bg-primary);
}

.current-detail-info {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.detail-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 6px 10px;
    background: var(--bg-tertiary);
    border-radius: 4px;
    font-size: 13px;
}

.detail-item label {
    color: var(--text-secondary);
    font-size: 12px;
}

.detail-item span {
    color: var(--text-primary);
    font-weight: 500;
}

.detail-item.highlight {
    background: rgba(74, 144, 226, 0.15);
    border: 1px solid var(--accent-color);
}

.detail-item.highlight label,
.detail-item.highlight span {
    color: var(--accent-color);
    font-weight: 600;
}

/* 进度条 */
.progress-container {
    padding: 15px;
    display: flex;
    align-items: center;
    gap: 15px;
    background: var(--bg-secondary);
    border-bottom: 1px solid var(--border-color);
    flex-shrink: 0;
}

.progress-bar {
    flex: 1;
    height: 15px;
    background: var(--bg-tertiary);
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid var(--border-color);
}

.progress-fill {
    height: 100%;
    background: linear-gradient(90deg, #4caf50, #8bc34a);
    width: 0%;
    transition: width 0.3s ease;
    border-radius: 7px;
}

.progress-text {
    min-width: 50px;
    text-align: center;
    font-size: 14px;
    font-weight: bold;
    color: var(--accent-color);
}

/* 热力图容器 */
.heatmap-container {
    flex: 1;
    display: flex;
    padding: 20px;
    gap: 20px;
    overflow: hidden;
    background: var(--bg-primary);
    flex-direction: column;
}

/* 视图切换控件 */
.view-controls {
    display: flex;
    gap: 10px;
    padding: 0 5px 10px 5px;
    flex-shrink: 0;
}

.view-btn {
    flex: 1;
    padding: 10px 20px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border-color);
    border-radius: 6px;
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    transition: all 0.2s ease;
}

.view-btn:hover {
    background: var(--bg-secondary);
    border-color: var(--accent-color);
    color: var(--text-primary);
}

.view-btn.active {
    background: var(--accent-color);
    border-color: var(--accent-color);
    color: white;
}

.view-btn .icon {
    font-weight: bold;
    font-size: 16px;
}

.heatmap-canvas {
    flex: 1;
    background: var(--bg-secondary);
    border-radius: 8px;
    position: relative;
    overflow: hidden;
}

#heatmap2d,
#heatmap3d {
    width: 100%;
    height: 100%;
    position: absolute;
    inset: 0;
}

.view-panel {
    display: none;
}

.view-panel.active {
    display: block;
}

#heatmap2d canvas {
    display: block;
    width: 100%;
    height: 100%;
}

#heatmap3d canvas {
    border-radius: 8px;
}

.heatmap-empty-state {
    position: absolute;
    inset: 0;
    z-index: 5;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    color: var(--text-primary);
    background:
        linear-gradient(rgba(255, 255, 255, 0.04) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.04) 1px, transparent 1px),
        rgba(24, 24, 24, 0.76);
    background-size: 28px 28px;
    pointer-events: none;
    text-align: center;
}

.heatmap-empty-state strong {
    font-size: 18px;
}

.heatmap-empty-state span {
    color: var(--text-secondary);
    font-size: 13px;
}

/* 视图切换提示 */
.view-hint {
    position: absolute;
    top: 20px;
    right: 20px;
    background: rgba(20, 20, 20, 0.9);
    border: 2px solid var(--accent-color);
    border-radius: 8px;
    padding: 15px 20px;
    z-index: 100;
    display: flex;
    flex-direction: column;
    gap: 10px;
    align-items: center;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
}

.hint-text {
    color: var(--text-primary);
    font-size: 14px;
    font-weight: 500;
    text-align: center;
}

.view-toggle-btn {
    padding: 8px 16px;
    background: var(--accent-color);
    color: white;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 13px;
    font-weight: 500;
    transition: all 0.2s;
}

.view-toggle-btn:hover {
    background: #357abd;
    transform: translateY(-2px);
    box-shadow: 0 4px 8px rgba(74, 144, 226, 0.3);
}

.view-toggle-btn:active {
    transform: translateY(0);
}

/* 颜色条 */
.color-scale {
    width: 60px;
    display: flex;
    flex-direction: column;
    align-items: center;
    background: var(--bg-secondary);
    border-radius: 8px;
    padding: 15px 10px;
    flex-shrink: 0;
}

.color-scale-label {
    font-size: 12px;
    color: var(--text-secondary);
    margin-bottom: 10px;
}

.color-scale-bar {
    flex: 1;
    width: 40px;
    border-radius: 4px;
    background: linear-gradient(180deg,
        #0000FF 0%,
        #00FF00 20%,
        #FFFF00 40%,
        #FFA500 60%,
        #FF0000 80%,
        #FFFFFF 100%);
    border: 1px solid var(--border-color);
}

.color-scale-values {
    display: flex;
    justify-content: space-between;
    width: 100%;
    margin-top: 10px;
    font-size: 11px;
    color: var(--text-secondary);
}

/* 动画 */
@keyframes pulse {
    0%, 100% {
        opacity: 1;
    }
    50% {
        opacity: 0.5;
    }
}

/* 弹窗样式 */
.modal {
    display: none;
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.7);
    z-index: 1000;
    align-items: center;
    justify-content: center;
}

.modal.show {
    display: flex;
}

.modal-content {
    background: var(--bg-secondary);
    border-radius: 8px;
    padding: 30px;
    max-width: 500px;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
}

.modal-title {
    font-size: 20px;
    margin-bottom: 20px;
    color: var(--text-primary);
}

.modal-message {
    margin-bottom: 20px;
    color: var(--text-secondary);
}

.modal-buttons {
    display: flex;
    gap: 10px;
    justify-content: flex-end;
}

.btn {
    padding: 10px 20px;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
    transition: all 0.2s;
}

.btn-primary {
    background: var(--accent-color);
    color: white;
}

.btn-primary:hover {
    background: #357abd;
}

.btn-secondary {
    background: var(--bg-tertiary);
    color: var(--text-primary);
}

.btn-secondary:hover {
    background: #3d3d3d;
}

/* 加载动画 */
.loading {
    display: inline-block;
    width: 20px;
    height: 20px;
    border: 3px solid var(--bg-tertiary);
    border-top: 3px solid var(--accent-color);
    border-radius: 50%;
    animation: spin 1s linear infinite;
}

@keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
}

/* 响应式设计 */
@media (max-width: 1200px) {
    .control-panel {
        grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    }
}

@media (max-width: 768px) {
    .toolbar {
        flex-wrap: wrap;
    }

    .toolbar-btn span {
        display: none;
    }

    .control-panel {
        grid-template-columns: 1fr;
    }
}

/* 滚动条样式 */
::-webkit-scrollbar {
    width: 8px;
    height: 8px;
}

::-webkit-scrollbar-track {
    background: var(--bg-secondary);
}

::-webkit-scrollbar-thumb {
    background: var(--bg-tertiary);
    border-radius: 4px;
}

::-webkit-scrollbar-thumb:hover {
    background: var(--border-color);
}

/* 工业测试台重设计覆盖层 */
:root {
    --bg-primary: #101211;
    --bg-secondary: #171a18;
    --bg-tertiary: #202521;
    --panel-raised: #1d221f;
    --panel-pressed: #121513;
    --accent-color: #5cc8a7;
    --accent-strong: #76e0bd;
    --info-color: #6aa6ff;
    --text-primary: #f2f5f2;
    --text-secondary: #aeb8b0;
    --text-muted: #7c877f;
    --border-color: #323a35;
    --success-color: #60d184;
    --danger-color: #ff6666;
    --warning-color: #f4b35e;
    --shadow-panel: 0 16px 40px rgba(0, 0, 0, 0.24);
}

body {
    background: #0f1110;
    color: var(--text-primary);
}

.window-header {
    height: 42px;
    padding: 0 14px;
    background: #0c0e0d;
    border-bottom: 1px solid #252b27;
}

.header-title {
    font-weight: 700;
}

.toolbar {
    align-items: stretch;
    gap: 12px;
    padding: 12px 14px;
    background: var(--bg-secondary);
    border-bottom: 1px solid var(--border-color);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
}

.status-strip {
    grid-template-columns: repeat(6, minmax(82px, 1fr));
    gap: 8px;
    flex: 1 1 620px;
    min-width: 600px;
}

.status-chip {
    min-height: 54px;
    padding: 9px 10px;
    background: var(--panel-raised);
    border: 1px solid var(--border-color);
    border-radius: 6px;
    justify-content: center;
}

.status-chip span {
    color: var(--text-muted);
    font-size: 11px;
}

.status-chip strong {
    color: var(--text-primary);
    font-size: 14px;
    font-weight: 700;
}

.status-chip-led {
    grid-template-columns: 16px 1fr;
}

.status-chip-led .led {
    width: 12px;
    height: 12px;
    box-shadow: 0 0 12px rgba(255, 102, 102, 0.6);
}

.led.connected,
body.debug-mode .status-chip-led .led {
    background: var(--success-color);
    box-shadow: 0 0 12px rgba(96, 209, 132, 0.55);
}

.alarm-chip {
    border-color: rgba(244, 179, 94, 0.45);
}

.alarm-chip strong {
    color: var(--warning-color);
}

.command-actions {
    display: flex;
    align-items: stretch;
    gap: 8px;
    flex: 0 0 auto;
}

.command-group {
    display: flex;
    align-items: stretch;
    gap: 6px;
    padding: 6px;
    background: var(--panel-pressed);
    border: 1px solid var(--border-color);
    border-radius: 8px;
}

.command-group.primary-group {
    border-color: rgba(92, 200, 167, 0.36);
}

.toolbar-btn {
    min-height: 42px;
    padding: 0 12px;
    justify-content: center;
    background: var(--bg-tertiary);
    border: 1px solid #3a443e;
    border-radius: 6px;
    color: var(--text-primary);
    font-weight: 700;
    white-space: nowrap;
    transform: none;
}

.toolbar-btn .icon {
    width: 17px;
    height: 17px;
}

.toolbar-btn:hover:not(:disabled) {
    background: #293029;
    border-color: var(--accent-color);
    color: #ffffff;
    transform: none;
}

.toolbar-btn.primary-action:not(:disabled) {
    background: var(--accent-color);
    border-color: var(--accent-color);
    color: #07110d;
}

.toolbar-btn.danger-action:not(:disabled) {
    background: rgba(255, 102, 102, 0.15);
    border-color: rgba(255, 102, 102, 0.64);
    color: #ffdede;
}

.toolbar-btn:disabled {
    opacity: 0.42;
}

.main-container {
    background: var(--bg-primary);
}

.workspace-grid {
    grid-template-columns: 300px minmax(620px, 1fr) 340px;
    gap: 14px;
    padding: 14px;
    background: var(--bg-primary);
}

.settings-panel,
.main-view-panel,
.result-panel,
.data-card,
.debug-panel {
    background: var(--bg-secondary);
    border: 1px solid var(--border-color);
    border-radius: 8px;
    box-shadow: var(--shadow-panel);
}

.settings-panel {
    padding: 16px;
    gap: 13px;
}

.panel-title,
.data-card-header {
    display: flex;
    align-items: center;
    min-height: 24px;
    padding-bottom: 9px;
    border-bottom: 1px solid var(--border-color);
    color: var(--text-primary);
    font-size: 13px;
    font-weight: 800;
}

.input-group {
    gap: 6px;
}

.input-group label {
    color: var(--text-secondary);
    font-size: 12px;
    font-weight: 700;
}

.input-group input,
.input-group select,
.select-input {
    min-height: 38px;
    padding: 8px 10px;
    background: var(--panel-pressed);
    border: 1px solid var(--border-color);
    border-radius: 6px;
    color: var(--text-primary);
}

.input-group input:focus,
.input-group select:focus,
.select-input:focus {
    border-color: var(--accent-color);
    box-shadow: 0 0 0 3px rgba(92, 200, 167, 0.12);
}

#tempOffset,
#currentOffset {
    border: 1px solid rgba(244, 179, 94, 0.58);
}

#tempOffset:focus,
#currentOffset:focus {
    border-color: var(--warning-color);
    box-shadow: 0 0 0 3px rgba(244, 179, 94, 0.12);
}

.advanced-settings {
    background: var(--panel-pressed);
    border: 1px solid var(--border-color);
    border-radius: 8px;
}

.advanced-settings summary {
    padding: 11px 12px;
    color: var(--text-primary);
}

.advanced-settings .input-group {
    padding: 0 12px 12px;
}

.main-view-panel {
    overflow: hidden;
}

.main-view-panel .heatmap-container {
    padding: 16px;
    gap: 14px;
    background: transparent;
}

.main-view-header {
    display: grid;
    grid-template-columns: minmax(180px, auto) minmax(220px, 1fr) auto;
    align-items: center;
    gap: 12px;
}

.view-title {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
}

.view-title span {
    color: var(--text-muted);
    font-size: 11px;
    line-height: 1.2;
}

.view-title strong {
    color: var(--text-primary);
    font-size: 17px;
    line-height: 1.25;
}

.main-view-header .view-controls {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
}

.view-btn {
    min-height: 40px;
    padding: 8px 12px;
    background: var(--panel-pressed);
    border: 1px solid var(--border-color);
    border-radius: 6px;
    color: var(--text-secondary);
}

.view-btn:hover {
    background: var(--bg-tertiary);
    border-color: var(--accent-color);
}

.view-btn.active {
    background: rgba(92, 200, 167, 0.18);
    border-color: var(--accent-color);
    color: var(--accent-strong);
}

.view-toolbar {
    gap: 6px;
}

.tool-btn {
    width: 38px;
    height: 38px;
    background: var(--panel-pressed);
    border: 1px solid var(--border-color);
    border-radius: 6px;
    color: var(--text-primary);
}

.tool-btn.text-tool {
    width: 62px;
}

.tool-btn:hover:not(:disabled) {
    background: var(--bg-tertiary);
    border-color: var(--accent-color);
}

.visual-stage {
    min-height: 420px;
    gap: 12px;
}

.heatmap-canvas {
    background: #111411;
    border: 1px solid #2b332d;
    border-radius: 8px;
}

#heatmap3d canvas {
    border-radius: 8px;
}

.heatmap-empty-state {
    background:
        linear-gradient(rgba(92, 200, 167, 0.07) 1px, transparent 1px),
        linear-gradient(90deg, rgba(92, 200, 167, 0.07) 1px, transparent 1px),
        rgba(13, 16, 14, 0.86);
    background-size: 30px 30px;
}

.color-scale {
    width: 54px;
    padding: 12px 8px;
    background: var(--panel-pressed);
    border: 1px solid var(--border-color);
    border-radius: 8px;
}

.color-scale-bar {
    width: 28px;
}

.result-panel {
    padding: 16px;
    gap: 12px;
}

.result-card {
    padding: 14px;
    background: var(--panel-raised);
    border: 1px solid var(--border-color);
    border-radius: 8px;
}

.result-card.primary {
    background: rgba(92, 200, 167, 0.13);
    border-color: rgba(92, 200, 167, 0.74);
}

.card-label {
    color: var(--text-secondary);
    font-weight: 700;
}

.card-value {
    color: var(--text-primary);
    font-size: 28px;
    font-weight: 900;
}

.result-card.primary .card-value {
    color: var(--accent-strong);
}

.card-sub {
    color: var(--text-secondary);
}

.top-rise-list li {
    background: var(--panel-pressed);
    border: 1px solid rgba(255, 255, 255, 0.04);
    border-radius: 6px;
}

.top-rise-list strong {
    color: var(--warning-color);
}

.bottom-data-panel {
    grid-template-columns: minmax(190px, 1fr) minmax(260px, 1.2fr) minmax(190px, 1fr) minmax(190px, 1fr) 180px;
    gap: 12px;
    padding: 0 14px 14px;
    max-height: 144px;
}

.data-card {
    min-height: 88px;
    padding: 12px;
}

.empty-state {
    min-height: 40px;
    border-color: #3b453f;
    color: var(--text-muted);
}

.current-detail-container,
.bottom-data-panel .current-detail-container {
    background: var(--panel-pressed);
    border: 1px solid var(--border-color);
    border-radius: 6px;
}

.collapse-header {
    padding: 11px 12px;
}

.detail-item {
    background: var(--panel-raised);
    border-radius: 6px;
}

.detail-item.highlight {
    background: rgba(92, 200, 167, 0.12);
    border-color: rgba(92, 200, 167, 0.52);
}

.debug-panel {
    grid-template-columns: 260px minmax(320px, 1fr) 420px;
    margin: 0 14px 14px;
    padding: 12px;
    border-color: rgba(92, 200, 167, 0.42);
}

.debug-info-grid div,
.debug-actions .toolbar-btn,
.debug-speed-select select {
    background: var(--panel-pressed);
}

@media (max-width: 1320px) {
    .toolbar {
        align-items: flex-start;
    }

    .status-strip {
        min-width: 100%;
    }

    .command-actions {
        width: 100%;
        justify-content: space-between;
    }

    .workspace-grid {
        grid-template-columns: 280px minmax(560px, 1fr) 320px;
    }
}

@media (max-width: 980px) {
    body {
        overflow: auto;
        height: auto;
        min-height: 100vh;
    }

    .main-container {
        overflow: visible;
    }

    .workspace-grid {
        grid-template-columns: 1fr;
        overflow: visible;
    }

    .bottom-data-panel,
    .debug-panel,
    .command-actions {
        grid-template-columns: 1fr;
        display: grid;
    }

    .main-view-header {
        grid-template-columns: 1fr;
    }
}

```

### `styles/platform.css`

```css
.platform-workspace {
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex: 1;
    flex-direction: column;
}

.platform-workspace > .main-container {
    min-height: 0;
}

.platform-mode-badge,
.simulation-badge {
    display: inline-flex;
    align-items: center;
    min-height: 22px;
    padding: 2px 9px;
    border: 1px solid rgba(92, 200, 167, 0.45);
    border-radius: 999px;
    background: rgba(92, 200, 167, 0.09);
    color: var(--accent-strong);
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.08em;
}

.simulation-badge {
    border-color: rgba(244, 179, 94, 0.55);
    background: rgba(244, 179, 94, 0.12);
    color: var(--warning-color);
}

.toolbar-btn.compact.platform-return-btn {
    width: auto;
    flex: 0 0 auto;
    min-height: 28px;
    padding: 5px 10px;
    border-color: rgba(118, 224, 189, 0.34);
    background: rgba(92, 200, 167, 0.08);
    -webkit-app-region: no-drag;
}

.mode-selection {
    position: fixed;
    inset: 0;
    z-index: 10000;
    display: grid;
    place-items: center;
    overflow: auto;
    padding: 42px;
    background:
        linear-gradient(rgba(255, 255, 255, 0.022) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.022) 1px, transparent 1px),
        radial-gradient(circle at 18% 12%, rgba(92, 200, 167, 0.12), transparent 32%),
        radial-gradient(circle at 88% 88%, rgba(106, 166, 255, 0.08), transparent 31%),
        #0d100e;
    background-size: 34px 34px, 34px 34px, auto, auto, auto;
    user-select: none;
}

.mode-selection-shell {
    width: min(1120px, 100%);
    padding: 42px;
    border: 1px solid #2f3832;
    border-radius: 18px;
    background: rgba(20, 24, 21, 0.96);
    box-shadow: 0 36px 100px rgba(0, 0, 0, 0.48);
}

.mode-brand {
    display: flex;
    align-items: center;
    gap: 22px;
    padding-bottom: 30px;
    border-bottom: 1px solid #303833;
}

.mode-brand-icon {
    width: 64px;
    height: 64px;
    padding: 10px;
    border: 1px solid rgba(92, 200, 167, 0.38);
    border-radius: 14px;
    background: #111713;
    object-fit: contain;
}

.mode-eyebrow {
    display: block;
    margin-bottom: 6px;
    color: var(--accent-color);
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.2em;
}

.mode-brand h1 {
    margin: 0;
    color: #f4f8f5;
    font-size: clamp(25px, 3vw, 38px);
    line-height: 1.2;
}

.mode-brand p {
    margin: 8px 0 0;
    color: var(--text-secondary);
    font-size: 14px;
}

.mode-card-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 22px;
    padding: 32px 0;
}

.mode-card {
    position: relative;
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 16px 18px;
    min-height: 250px;
    padding: 26px;
    overflow: hidden;
    border: 1px solid #374039;
    border-radius: 14px;
    background: linear-gradient(145deg, #1b211d, #141815);
    color: var(--text-primary);
    text-align: left;
    cursor: pointer;
    transition: transform 160ms ease, border-color 160ms ease, box-shadow 160ms ease;
}

.mode-card::after {
    content: '';
    position: absolute;
    right: -64px;
    bottom: -64px;
    width: 170px;
    height: 170px;
    border: 1px solid rgba(92, 200, 167, 0.12);
    border-radius: 50%;
    box-shadow: 0 0 0 24px rgba(92, 200, 167, 0.025), 0 0 0 50px rgba(92, 200, 167, 0.018);
}

.mode-card:hover,
.mode-card:focus-visible {
    transform: translateY(-3px);
    border-color: var(--accent-color);
    box-shadow: 0 20px 46px rgba(0, 0, 0, 0.3), 0 0 0 3px rgba(92, 200, 167, 0.08);
}

.mode-card:focus-visible {
    outline: 2px solid var(--accent-color);
    outline-offset: 3px;
}

.mode-card-index {
    grid-column: 1 / -1;
    color: var(--text-muted);
    font-family: 'SFMono-Regular', Consolas, monospace;
    font-size: 12px;
    letter-spacing: 0.15em;
}

.mode-card-icon {
    display: grid;
    place-items: center;
    width: 64px;
    height: 64px;
    border: 1px solid rgba(92, 200, 167, 0.42);
    border-radius: 12px;
    background: rgba(92, 200, 167, 0.08);
    color: var(--accent-strong);
    font: 800 22px/1 'SFMono-Regular', Consolas, monospace;
}

.mode-card-copy {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.mode-card-copy strong {
    font-size: 20px;
}

.mode-card-copy span {
    color: var(--text-secondary);
    font-size: 13px;
    line-height: 1.7;
}

.mode-card-action {
    grid-column: 1 / -1;
    align-self: end;
    color: var(--accent-color);
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.04em;
}

.mode-selection-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding-top: 20px;
    border-top: 1px solid #303833;
    color: var(--text-muted);
    font-size: 11px;
    letter-spacing: 0.04em;
}

.mode-selection-footer span {
    display: inline-flex;
    align-items: center;
    gap: 8px;
}

.mode-status-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--success-color);
    box-shadow: 0 0 10px rgba(96, 209, 132, 0.55);
}

.impedance-workspace {
    background: #0f1110;
    overflow: hidden;
}

.impedance-window-header {
    justify-content: space-between;
}

.impedance-shell {
    display: flex;
    flex: 1;
    min-height: 0;
    flex-direction: column;
    overflow: hidden;
}

.impedance-toolbar {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--border-color);
    background: var(--bg-secondary);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
}

.impedance-toolbar-title {
    display: flex;
    min-width: 190px;
    flex-direction: column;
    gap: 2px;
}

.impedance-toolbar-title span,
.section-kicker,
.metric-card > span,
.impedance-panel-header span,
.impedance-event-log span {
    color: var(--text-muted);
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
}

.impedance-toolbar-title strong {
    font-size: 14px;
}

.impedance-command-actions {
    flex: 0 1 auto;
}

.button-symbol {
    width: 16px;
    color: currentColor;
    font-family: 'SFMono-Regular', Consolas, monospace;
    text-align: center;
}

.impedance-status-strip {
    display: grid;
    grid-template-columns: 1.05fr 1fr 1.25fr 0.8fr 1.6fr;
    flex: 0 0 auto;
    gap: 8px;
    padding: 9px 14px;
    border-bottom: 1px solid #252c27;
    background: #121512;
}

.impedance-status-strip .status-chip {
    min-width: 0;
    padding: 7px 10px;
}

.impedance-status-strip .status-chip strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.impedance-notice {
    flex: 0 0 auto;
    padding: 8px 14px;
    border-bottom: 1px solid;
    font-size: 12px;
    line-height: 1.5;
}

.impedance-notice strong {
    margin-right: 8px;
}

.simulation-notice {
    border-color: rgba(244, 179, 94, 0.28);
    background: rgba(244, 179, 94, 0.09);
    color: #f4c886;
}

.protocol-notice {
    border-color: rgba(106, 166, 255, 0.24);
    background: rgba(106, 166, 255, 0.07);
    color: #a8c8fb;
}

.protocol-notice code {
    padding: 2px 5px;
    border: 1px solid rgba(106, 166, 255, 0.25);
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.2);
    color: #dbe9ff;
    user-select: text;
}

.impedance-layout {
    display: grid;
    grid-template-columns: 294px minmax(0, 1fr);
    flex: 1;
    gap: 12px;
    min-height: 0;
    padding: 12px 14px 14px;
    overflow: hidden;
}

.impedance-control-panel,
.impedance-panel,
.metric-card,
.impedance-event-log {
    border: 1px solid var(--border-color);
    border-radius: 8px;
    background: linear-gradient(180deg, var(--panel-raised), #191d1a);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.16);
}

.impedance-control-panel {
    min-height: 0;
    padding: 14px;
    overflow: auto;
}

.impedance-control-panel .panel-title {
    margin-bottom: 12px;
}

.impedance-control-panel .input-group {
    gap: 5px;
    margin-bottom: 10px;
}

.impedance-control-panel .input-group label {
    font-size: 11px;
}

.impedance-control-panel input {
    width: 100%;
    min-width: 0;
    padding: 8px 9px;
    border: 1px solid var(--border-color);
    border-radius: 5px;
    outline: 2px solid transparent;
    outline-offset: 1px;
    background: var(--panel-pressed);
    color: var(--text-primary);
    font: 600 12px/1.25 'SFMono-Regular', Consolas, monospace;
}

.impedance-control-panel input:focus-visible {
    border-color: var(--accent-color);
    outline-color: rgba(118, 224, 189, 0.82);
    box-shadow: 0 0 0 3px rgba(92, 200, 167, 0.09);
}

.impedance-control-panel input:disabled {
    opacity: 0.52;
    cursor: not-allowed;
}

.impedance-control-section {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--border-color);
}

.section-kicker {
    margin-bottom: 9px;
    color: var(--accent-color);
}

.method-toggle {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    padding: 3px;
    border: 1px solid var(--border-color);
    border-radius: 6px;
    background: #111411;
}

.method-toggle button {
    min-height: 32px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
    font-size: 11px;
    font-weight: 800;
}

.method-toggle button.active {
    background: rgba(92, 200, 167, 0.12);
    color: var(--accent-strong);
    box-shadow: inset 0 0 0 1px rgba(92, 200, 167, 0.25);
}

.method-toggle button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
}

.impedance-control-panel small {
    display: block;
    margin-top: 6px;
    color: var(--text-muted);
    font-size: 10px;
    line-height: 1.5;
}

.frequency-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}

.sweep-preview {
    min-height: 52px;
    padding: 8px 9px;
    border: 1px solid rgba(92, 200, 167, 0.2);
    border-radius: 5px;
    background: rgba(92, 200, 167, 0.05);
    color: var(--text-secondary);
    font: 10px/1.55 'SFMono-Regular', Consolas, monospace;
}

.sweep-preview.invalid {
    border-color: rgba(255, 102, 102, 0.32);
    background: rgba(255, 102, 102, 0.07);
    color: #ffabab;
}

.sweep-point-list-details {
    margin-top: 7px;
    border: 1px solid var(--border-color);
    border-radius: 5px;
    background: #121612;
}

.sweep-point-list-details summary {
    padding: 7px 9px;
    color: var(--text-secondary);
    cursor: pointer;
    font-size: 10px;
    font-weight: 800;
}

.sweep-point-list-details summary:focus-visible {
    outline: 2px solid var(--accent-color);
    outline-offset: 2px;
}

.sweep-point-list {
    max-height: 140px;
    padding: 8px 9px;
    overflow: auto;
    border-top: 1px solid var(--border-color);
    color: var(--text-muted);
    font: 10px/1.65 'SFMono-Regular', Consolas, monospace;
    overflow-wrap: anywhere;
    user-select: text;
}

.gain-control {
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr) 36px;
    gap: 6px;
}

.gain-control button,
.secondary-control-btn {
    border: 1px solid var(--border-color);
    border-radius: 5px;
    background: var(--bg-tertiary);
    color: var(--text-primary);
    cursor: pointer;
    font-weight: 800;
}

.gain-control button:hover:not(:disabled),
.secondary-control-btn:hover:not(:disabled) {
    border-color: var(--accent-color);
    color: var(--accent-strong);
}

.impedance-workspace .toolbar-btn:focus-visible,
.method-toggle button:focus-visible,
.gain-control button:focus-visible,
.secondary-control-btn:focus-visible,
.impedance-advanced-settings summary:focus-visible {
    outline: 2px solid var(--accent-color);
    outline-offset: 2px;
}

.secondary-control-btn {
    width: 100%;
    margin-top: 7px;
    padding: 7px 9px;
    font-size: 10px;
}

.gain-control button:disabled,
.secondary-control-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.impedance-advanced-settings {
    margin-top: 12px;
    padding: 10px;
    border: 1px solid var(--border-color);
    border-radius: 6px;
    background: #151915;
}

.impedance-advanced-settings summary {
    color: var(--text-secondary);
    cursor: pointer;
    font-size: 11px;
    font-weight: 800;
}

.disabled-option,
.mock-option {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 12px;
    color: var(--text-secondary);
    font-size: 11px;
}

.disabled-option {
    opacity: 0.55;
}

.disabled-option input,
.mock-option input {
    width: auto;
}

.impedance-dashboard {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    gap: 12px;
    min-width: 0;
    min-height: 0;
}

.impedance-metrics {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
}

.metric-card {
    min-width: 0;
    padding: 13px 15px;
}

.metric-card > span {
    display: block;
    margin-bottom: 6px;
}

.metric-card strong {
    display: block;
    overflow: hidden;
    color: #f7faf8;
    font: 800 clamp(18px, 2vw, 27px)/1.15 'SFMono-Regular', Consolas, monospace;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.metric-card small {
    display: block;
    margin-top: 6px;
    overflow: hidden;
    color: var(--text-muted);
    font-size: 10px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.metric-card-primary {
    border-color: rgba(92, 200, 167, 0.44);
    background: linear-gradient(180deg, rgba(40, 71, 58, 0.86), rgba(24, 34, 29, 0.96));
}

.metric-card-primary strong {
    color: var(--accent-strong);
}

.impedance-data-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(470px, 0.95fr);
    gap: 12px;
    min-height: 0;
}

.impedance-panel {
    display: flex;
    min-width: 0;
    min-height: 0;
    flex-direction: column;
    overflow: hidden;
}

.impedance-panel-header {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 11px 13px;
    border-bottom: 1px solid var(--border-color);
}

.impedance-panel-header div {
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.impedance-panel-header strong {
    font-size: 13px;
}

.impedance-panel-header .panel-meta {
    color: var(--accent-color);
    font-family: 'SFMono-Regular', Consolas, monospace;
    letter-spacing: 0;
    text-transform: none;
}

.impedance-chart-wrap,
.impedance-table-wrap {
    flex: 1;
    min-height: 0;
}

.impedance-chart-wrap {
    padding: 4px 8px 6px;
}

#impedanceChart {
    width: 100%;
    height: 100%;
    min-height: 260px;
}

.impedance-chart-grid {
    stroke: #364039;
    stroke-width: 1;
}

.impedance-chart-label,
.impedance-chart-axis-title,
.impedance-chart-empty {
    fill: #839087;
    font: 11px 'SFMono-Regular', Consolas, monospace;
}

.impedance-chart-axis-title {
    fill: #aeb8b0;
    font-weight: 700;
}

.impedance-chart-empty {
    fill: #7c877f;
    font-size: 14px;
}

.impedance-chart-line {
    stroke: var(--accent-strong);
    stroke-width: 3;
    stroke-linejoin: round;
    stroke-linecap: round;
    filter: drop-shadow(0 0 5px rgba(92, 200, 167, 0.28));
}

.impedance-chart-point {
    fill: #0f1110;
    stroke: var(--accent-strong);
    stroke-width: 2.5;
}

.impedance-table-wrap {
    overflow: auto;
}

.impedance-table-wrap table {
    width: 100%;
    border-collapse: collapse;
    font: 10px/1.35 'SFMono-Regular', Consolas, monospace;
}

.impedance-table-wrap th {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 9px 8px;
    border-bottom: 1px solid #465148;
    background: #202521;
    color: var(--text-secondary);
    text-align: right;
    white-space: nowrap;
}

.impedance-table-wrap th:first-child,
.impedance-table-wrap td:first-child,
.impedance-table-wrap .point-status-column,
.impedance-table-wrap .point-status-cell {
    text-align: center;
}

.impedance-table-wrap td {
    padding: 8px;
    border-bottom: 1px solid #2d342f;
    color: #d9dfda;
    text-align: right;
    white-space: nowrap;
}

.impedance-table-wrap tr.current-row td {
    background: rgba(92, 200, 167, 0.07);
}

.impedance-table-wrap tr.invalid-row td {
    background: rgba(244, 179, 94, 0.055);
    color: #f0c27e;
}

.impedance-table-wrap .point-detail-cell {
    max-width: 220px;
    overflow: hidden;
    text-align: left;
    text-overflow: ellipsis;
}

.impedance-table-wrap .empty-table-row td {
    height: 140px;
    color: var(--text-muted);
    text-align: center;
}

.point-status {
    display: inline-flex;
    padding: 2px 6px;
    border: 1px solid rgba(96, 209, 132, 0.3);
    border-radius: 999px;
    color: var(--success-color);
    font-size: 9px;
}

.point-status.invalid {
    border-color: rgba(244, 179, 94, 0.4);
    color: var(--warning-color);
}

.impedance-event-log {
    display: grid;
    grid-template-columns: minmax(230px, 0.7fr) minmax(0, 1.3fr);
    gap: 14px;
    padding: 9px 12px;
}

.impedance-event-log > div {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 3px;
}

.impedance-event-log strong {
    overflow: hidden;
    color: var(--accent-strong);
    font-size: 11px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.impedance-event-log ol {
    display: flex;
    align-items: center;
    gap: 18px;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    color: var(--text-muted);
    font: 10px/1.4 'SFMono-Regular', Consolas, monospace;
    list-style: none;
}

.impedance-event-log li {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

@media (max-width: 1220px) {
    .impedance-toolbar-title {
        display: none;
    }

    .impedance-layout {
        grid-template-columns: 276px minmax(0, 1fr);
    }

    .impedance-metrics {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .impedance-data-grid {
        grid-template-columns: 1fr;
        grid-template-rows: minmax(280px, 1fr) minmax(220px, 0.8fr);
        overflow: auto;
    }
}

@media (max-width: 900px) {
    body {
        overflow: auto;
    }

    .mode-selection {
        position: absolute;
        padding: 20px;
    }

    .mode-selection-shell {
        padding: 24px;
    }

    .mode-card-grid {
        grid-template-columns: 1fr;
    }

    .mode-selection-footer {
        align-items: flex-start;
        flex-direction: column;
    }

    .impedance-workspace,
    .impedance-shell {
        height: auto;
        min-height: 100vh;
        overflow: visible;
    }

    .impedance-toolbar,
    .impedance-status-strip {
        align-items: stretch;
        flex-direction: column;
    }

    .impedance-status-strip {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .impedance-layout {
        grid-template-columns: 1fr;
        overflow: visible;
    }

    .impedance-control-panel {
        overflow: visible;
    }

    .impedance-dashboard {
        grid-template-rows: auto auto auto;
    }

    .impedance-data-grid {
        grid-template-rows: auto auto;
        overflow: visible;
    }

    .impedance-panel {
        min-height: 320px;
    }

    .impedance-event-log {
        grid-template-columns: 1fr;
    }
}

@media (max-width: 620px) {
    .mode-brand {
        align-items: flex-start;
        flex-direction: column;
    }

    .mode-card {
        grid-template-columns: 1fr;
    }

    .mode-card-copy,
    .mode-card-action,
    .mode-card-index {
        grid-column: 1;
    }

    .impedance-command-actions,
    .impedance-command-actions .command-group {
        width: 100%;
    }

    .impedance-command-actions {
        flex-wrap: wrap;
    }

    .impedance-metrics,
    .impedance-status-strip {
        grid-template-columns: 1fr;
    }
}

[hidden] {
    display: none;
}

```
