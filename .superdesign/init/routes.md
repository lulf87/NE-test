# Routes and Workspaces

## Routing model

The application has one document, `index.html`, and no framework router. `js/platform.js` selects a workspace from URL parameters and user actions.

| URL / condition | Visible target | Source | Layout |
| --- | --- | --- | --- |
| `/` | Mode selection | `index.html#modeSelection` | Platform selection shell |
| `/?mode=thermal` | Thermal-effect test | `index.html#thermalWorkspace`, `js/main.js` | Shared window header + thermal main container |
| `/?debug=1` | Thermal debug/replay | Thermal workspace + debug panel | Thermal layout |
| `/?mode=impedance` | Impedance test, protocol unavailable | `index.html#impedanceWorkspace`, `js/impedance/impedanceApp.js` | Shared window header + impedance shell |
| `/?mode=impedance&impedanceDebug=1` | Impedance deterministic simulation | Impedance workspace + mock adapter | Impedance layout with persistent simulation warning |

## Key page summaries

### Mode selection

Two large cards choose thermal-effect or impedance testing. The page uses the same dark industrial instrument palette as both workspaces.

### Thermal-effect workspace

Existing instrument workflow with connection controls, current/time/thickness settings, 2D/3D thermal visualization, result cards, debug replay, PDF, and CSV.

### Impedance workspace

Left parameter rail plus right dashboard. The top command bar contains connect/disconnect, start/stop, and CSV export. A status strip and explicit simulation/protocol notice precede parameter controls, live metrics, SVG impedance curve, point table, and event log.

## Full route/lifecycle source

```javascript
import {
    activateThermalMode,
    canLeaveThermalMode,
    deactivateThermalMode
} from './main.js';
import { initImpedanceApp } from './impedance/impedanceApp.js';
import { showMessage } from './utils.js';

let activeMode = null;
let impedanceApp = null;

document.addEventListener('DOMContentLoaded', () => {
    const modeSelection = document.getElementById('modeSelection');
    const thermalWorkspace = document.getElementById('thermalWorkspace');
    const impedanceWorkspace = document.getElementById('impedanceWorkspace');
    if (!modeSelection || !thermalWorkspace || !impedanceWorkspace) return;

    modeSelection.querySelectorAll('[data-platform-mode]').forEach((button) => {
        button.addEventListener('click', () => enterMode(button.dataset.platformMode));
    });
    document.getElementById('thermalReturnModeBtn')?.addEventListener('click', returnFromThermalMode);
    document.getElementById('impedanceReturnModeBtn')?.addEventListener('click', returnFromImpedanceMode);

    const params = new URLSearchParams(window.location.search);
    const requestedMode = params.get('mode');
    if (requestedMode === 'impedance') {
        enterMode('impedance');
    } else if (requestedMode === 'thermal' || params.get('debug') === '1') {
        enterMode('thermal');
    } else {
        showModeSelection();
    }
});

function enterMode(mode) {
    const modeSelection = document.getElementById('modeSelection');
    const thermalWorkspace = document.getElementById('thermalWorkspace');
    const impedanceWorkspace = document.getElementById('impedanceWorkspace');
    if (!modeSelection || !thermalWorkspace || !impedanceWorkspace) return;

    modeSelection.hidden = true;
    thermalWorkspace.hidden = mode !== 'thermal';
    impedanceWorkspace.hidden = mode !== 'impedance';
    thermalWorkspace.inert = mode !== 'thermal';
    impedanceWorkspace.inert = mode !== 'impedance';
    activeMode = mode;
    document.body.dataset.platformMode = mode;

    if (mode === 'thermal') {
        document.title = '中性电极热效应测试 · 中性电极质量检测系统';
        activateThermalMode();
    } else {
        const params = new URLSearchParams(window.location.search);
        const simulation = params.get('impedanceDebug') === '1';
        impedanceApp = initImpedanceApp(impedanceWorkspace, { simulation });
        impedanceApp.activate();
        document.title = '中性电极阻抗测试 · 中性电极质量检测系统';
    }
}

function showModeSelection() {
    const modeSelection = document.getElementById('modeSelection');
    const thermalWorkspace = document.getElementById('thermalWorkspace');
    const impedanceWorkspace = document.getElementById('impedanceWorkspace');
    if (!modeSelection || !thermalWorkspace || !impedanceWorkspace) return;

    activeMode = null;
    document.body.dataset.platformMode = 'selection';
    thermalWorkspace.hidden = true;
    impedanceWorkspace.hidden = true;
    thermalWorkspace.inert = true;
    impedanceWorkspace.inert = true;
    modeSelection.hidden = false;
    document.title = '中性电极质量检测系统';
    modeSelection.querySelector('[data-platform-mode]')?.focus();
}

async function returnFromThermalMode() {
    if (activeMode !== 'thermal') return;
    if (!canLeaveThermalMode()) {
        showMessage('不能切换模式', '热效应测试仍在运行或正在持续采集温度，请先完成停止流程。', 'warning');
        return;
    }
    const result = await deactivateThermalMode();
    if (!result.ok) {
        showMessage('不能切换模式', result.message, 'warning');
        return;
    }
    showModeSelection();
}

async function returnFromImpedanceMode() {
    if (activeMode !== 'impedance' || !impedanceApp) return;
    const result = await impedanceApp.deactivate();
    if (!result.ok) {
        showMessage('不能切换模式', result.message, 'warning');
        return;
    }
    showModeSelection();
}

```
