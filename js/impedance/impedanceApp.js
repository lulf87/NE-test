import { showMessage } from '../utils.js';
import {
    buildImpedanceCsv,
    buildSweepPlan,
    formatFrequency,
    ImpedanceValidationError,
    mhzToHz,
    validateSessionMetadata,
    validateSinglePointConfig
} from './domain.js';
import { ImpedanceChart } from './chart.js';
import { UnconfiguredHardwareAdapter } from './hardwareAdapter.js';
import { MockImpedanceDeviceAdapter } from './mockDeviceAdapter.js';
import { ImpedanceTestController } from './sweepController.js';
import {
    canLeaveImpedanceMode,
    canSwitchImpedanceMethod,
    IMPEDANCE_STATES,
    isActiveImpedanceState
} from './stateMachine.js';

const SOFTWARE_VERSION = '2.1.0';
const MAX_VISIBLE_MEASUREMENTS = 250;
const STATE_LABELS = Object.freeze({
    [IMPEDANCE_STATES.DISCONNECTED]: '未连接',
    [IMPEDANCE_STATES.CONNECTING]: '连接中',
    [IMPEDANCE_STATES.READY]: '就绪',
    [IMPEDANCE_STATES.CONFIGURING]: '设置频点',
    [IMPEDANCE_STATES.SETTLING]: '等待稳定',
    [IMPEDANCE_STATES.MEASURING]: '采集数据',
    [IMPEDANCE_STATES.RUNNING_SINGLE]: '单点实时',
    [IMPEDANCE_STATES.RUNNING_SWEEP]: '自动扫频',
    [IMPEDANCE_STATES.STOPPING]: '停止中',
    [IMPEDANCE_STATES.COMPLETED]: '已完成',
    [IMPEDANCE_STATES.FAULT]: '故障'
});

export function initImpedanceApp(root, options = {}) {
    if (!root) throw new Error('缺少阻抗工作区根节点');
    if (root.__impedanceApp) return root.__impedanceApp;

    const app = new ImpedanceApp(root, options);
    root.__impedanceApp = app;
    return app;
}

class ImpedanceApp {
    constructor(root, options) {
        this.root = root;
        this.simulation = options.simulation === true;
        this.adapter = this.simulation
            ? new MockImpedanceDeviceAdapter({ latencyMs: options.mockLatencyMs ?? 24 })
            : new UnconfiguredHardwareAdapter();
        this.results = [];
        this.validResultCount = 0;
        this.currentPlan = null;
        this.currentConfiguration = {};
        this.currentMetadata = null;
        this.currentMethod = null;
        this.currentDeviceInfo = null;
        this.logs = [];
        this.lastStatus = null;
        this.initialGain = Number(this.element('impedanceGain').value);
        this.chart = new ImpedanceChart(this.element('impedanceChart'));
        this.controller = new ImpedanceTestController({
            adapter: this.adapter,
            onStateChange: (state) => this.handleStateChange(state),
            onMeasurement: (measurement, measurements) => this.handleMeasurement(measurement, measurements)
        });

        this.bindEvents();
        this.configureEnvironmentNotice();
        this.updateMethodPanels();
        this.updateSweepPreview();
        this.renderResults();
        this.renderState(this.controller.getState());
        this.addLog(this.simulation ? '模拟联调环境已启用' : '真实阻抗协议未配置，输出已阻断');
        this.exposeDebugApi();
    }

    element(id) {
        const element = this.root.querySelector(`#${id}`);
        if (!element) throw new Error(`阻抗工作区缺少元素 #${id}`);
        return element;
    }

    bindEvents() {
        this.root.querySelectorAll('[data-impedance-method]').forEach((button) => {
            button.addEventListener('click', () => {
                try {
                    this.controller.setMethod(button.dataset.impedanceMethod);
                    this.updateMethodPanels();
                    this.updateStartAvailability();
                } catch (error) {
                    showMessage('无法切换测试方式', error.message, 'warning');
                }
            });
        });

        ['impedanceSweepStart', 'impedanceSweepEnd', 'impedanceSweepStep'].forEach((id) => {
            this.element(id).addEventListener('input', () => this.updateSweepPreview());
        });
        this.element('impedanceSingleFrequency').addEventListener('input', () => this.updateStartAvailability());
        this.element('impedanceGain').addEventListener('input', () => this.updateStartAvailability());
        this.element('impedanceOperator').addEventListener('input', () => this.updateStartAvailability());
        this.element('impedanceReportCode').addEventListener('input', () => this.updateStartAvailability());

        this.element('impedanceGainMinus').addEventListener('click', () => this.adjustGain(-1));
        this.element('impedanceGainPlus').addEventListener('click', () => this.adjustGain(1));
        this.element('impedanceGainReset').addEventListener('click', () => {
            this.element('impedanceGain').value = String(this.initialGain);
            this.updateStartAvailability();
        });

        this.element('impedanceMockInvalidPoint').addEventListener('change', (event) => {
            if (this.adapter instanceof MockImpedanceDeviceAdapter) {
                this.adapter.setInvalidPointIndex(event.target.checked ? 4 : null);
                this.addLog(event.target.checked ? '将模拟第 4 点采样无效' : '已关闭模拟无效点');
            }
        });

        this.element('impedanceConnectBtn').addEventListener('click', () => this.connect());
        this.element('impedanceDisconnectBtn').addEventListener('click', () => this.disconnect());
        this.element('impedanceStartBtn').addEventListener('click', () => this.start());
        this.element('impedanceStopBtn').addEventListener('click', () => this.stop());
        this.element('impedanceExportBtn').addEventListener('click', () => this.exportCsv());
    }

    configureEnvironmentNotice() {
        this.element('impedanceSimulationBanner').hidden = !this.simulation;
        this.element('impedanceHeaderSimulationBadge').hidden = !this.simulation;
        this.element('impedanceProtocolNotice').hidden = this.simulation;
        this.element('impedanceMockInvalidOption').hidden = !this.simulation;
        this.element('impedanceConnectBtn').querySelector('span:last-child').textContent = this.simulation
            ? '连接模拟设备'
            : '连接真实设备';
    }

    activate() {
        this.renderState(this.controller.getState());
        window.setTimeout(() => window.dispatchEvent(new Event('resize')), 0);
    }

    canLeave() {
        return canLeaveImpedanceMode(this.controller.getState());
    }

    async deactivate() {
        if (!this.canLeave()) {
            return { ok: false, message: '阻抗测试仍在运行或尚未确认安全停止，请先停止测试。' };
        }
        try {
            if (this.controller.getState().connected) await this.controller.disconnect();
            return { ok: true };
        } catch (error) {
            this.addLog(`返回模式选择失败：${error.message}`);
            return { ok: false, message: `设备断开失败：${error.message}` };
        }
    }

    async connect() {
        try {
            const deviceInfo = await this.controller.connect();
            this.addLog(`设备已连接：${deviceInfo.deviceName || 'unknown'}`);
        } catch (error) {
            this.addLog(`连接被阻断：${error.message}`);
            showMessage('阻抗设备连接不可用', error.message, 'warning');
        }
    }

    async disconnect() {
        try {
            await this.controller.disconnect();
            this.addLog('设备已断开');
        } catch (error) {
            showMessage('无法断开设备', error.message, 'warning');
        }
    }

    start() {
        try {
            const metadata = validateSessionMetadata({
                operator: this.element('impedanceOperator').value,
                reportCode: this.element('impedanceReportCode').value
            });
            const gainInput = this.element('impedanceGain').value;
            const method = this.controller.getState().method;
            let configuration;

            if (method === 'single') {
                configuration = validateSinglePointConfig({
                    frequencyHz: mhzToHz(this.element('impedanceSingleFrequency').value, '单点频率'),
                    gain: gainInput
                });
            } else {
                this.updateSweepPreview();
                if (!this.currentPlan) throw new ImpedanceValidationError('SWEEP_PLAN_INVALID', '请先修正扫频参数');
                const normalized = validateSinglePointConfig({
                    frequencyHz: this.currentPlan.startHz,
                    gain: gainInput
                });
                configuration = { ...this.currentPlan, gain: normalized.gain };
            }

            this.currentMetadata = metadata;
            this.currentMethod = method;
            this.currentConfiguration = configuration;
            this.currentDeviceInfo = this.controller.getDeviceInfo();
            this.results = [];
            this.validResultCount = 0;
            this.chart.render([]);
            this.renderResults();

            const runPromise = method === 'single'
                ? this.controller.startSingle(configuration)
                : this.controller.startSweep(this.currentPlan, { gain: configuration.gain });

            if (method === 'single') {
                this.addLog(`开始单点实时：${formatFrequency(configuration.frequencyHz)}`);
            } else {
                this.addLog(`开始自动扫频：${this.currentPlan.pointCount} 点`);
            }
            void runPromise.catch((error) => this.reportRunError(error));
        } catch (error) {
            showMessage('无法开始阻抗测试', error.message, 'warning');
        }
    }

    async stop() {
        try {
            await this.controller.stop();
            this.addLog('停止完成，设备已回到安全状态');
        } catch (error) {
            this.addLog(`停止失败：${error.message}`);
            showMessage('停止失败', error.message, 'warning');
        }
    }

    reportRunError(error) {
        this.addLog(`测试中止：${error.message}`);
        showMessage('阻抗测试中止', error.message, 'warning');
    }

    adjustGain(delta) {
        const input = this.element('impedanceGain');
        const current = Number(input.value);
        input.value = String(Math.max(0, (Number.isFinite(current) ? Math.round(current) : 0) + delta));
        this.updateStartAvailability();
    }

    updateMethodPanels() {
        const method = this.controller?.getState().method || 'sweep';
        this.element('impedanceSingleParameters').hidden = method !== 'single';
        this.element('impedanceSweepParameters').hidden = method !== 'sweep';
        this.element('impedanceMethodHint').textContent = method === 'single'
            ? '固定频率持续刷新；频率或 GAIN 改变后必须重新判稳'
            : '开始前冻结并预览实际频率点列';
        this.root.querySelectorAll('[data-impedance-method]').forEach((button) => {
            button.classList.toggle('active', button.dataset.impedanceMethod === method);
            button.setAttribute('aria-pressed', String(button.dataset.impedanceMethod === method));
        });
    }

    updateSweepPreview() {
        const preview = this.element('impedanceSweepPreview');
        const pointDetails = this.element('impedanceSweepPointDetails');
        const pointList = this.element('impedanceSweepPointList');
        try {
            const plan = buildSweepPlan({
                startHz: mhzToHz(this.element('impedanceSweepStart').value, '起始频率'),
                endHz: mhzToHz(this.element('impedanceSweepEnd').value, '终止频率'),
                stepHz: mhzToHz(this.element('impedanceSweepStep').value, '频率步进')
            });
            this.currentPlan = plan;
            preview.classList.remove('invalid');
            const previewPoints = plan.frequenciesHz.slice(0, 6).map(formatFrequency).join(' · ');
            const suffix = plan.pointCount > 6 ? ` · … · ${formatFrequency(plan.endHz)}` : '';
            preview.textContent = `${plan.pointCount} 点｜${previewPoints}${suffix}`;
            pointList.textContent = plan.frequenciesHz.map(formatFrequency).join(' · ');
            pointDetails.hidden = false;
        } catch (error) {
            this.currentPlan = null;
            preview.classList.add('invalid');
            preview.textContent = error.message;
            pointList.textContent = '';
            pointDetails.open = false;
            pointDetails.hidden = true;
        }
        this.updateStartAvailability();
    }

    handleStateChange(state) {
        if (this.lastStatus !== state.status) {
            this.addLog(`${STATE_LABELS[state.status] || state.status}：${state.message}`);
            this.lastStatus = state.status;
        }
        this.renderState(state);
    }

    handleMeasurement(measurement, measurements) {
        this.results = measurements;
        if (measurement.valid) this.validResultCount += 1;
        this.renderMetrics(measurement);
        const chartMeasurements = this.currentMethod === 'sweep'
            ? measurements
            : measurements.slice(-MAX_VISIBLE_MEASUREMENTS);
        this.chart.render(chartMeasurements);
        this.renderResults();
        const validity = measurement.valid ? `${measurement.impedanceOhm.toFixed(3)} Ω` : measurement.reason;
        this.addLog(`点 ${measurement.pointIndex} · ${formatFrequency(measurement.actualFrequencyHz)} · ${validity}`);
    }

    renderState(state) {
        if (!state) return;
        const active = isActiveImpedanceState(state.status);
        const connected = state.connected;
        const isFault = state.status === IMPEDANCE_STATES.FAULT;
        const isConnecting = state.status === IMPEDANCE_STATES.CONNECTING;
        const isStopping = state.status === IMPEDANCE_STATES.STOPPING;
        const retryableUnsafeFault = isFault && !state.safe;
        const methodName = state.method === 'single' ? '单点实时' : '自动扫频';

        this.element('impedanceConnectionLed').classList.toggle('connected', connected);
        this.element('impedanceConnectionStatus').textContent = connected
            ? (this.simulation ? '模拟在线' : '在线')
            : '离线';
        this.element('impedanceMethodStatus').textContent = methodName;
        this.element('impedanceStateStatus').textContent = STATE_LABELS[state.status] || state.status;
        this.element('impedanceProgressStatus').textContent = state.method === 'single'
            ? `样本 ${state.currentPoint || 0}`
            : `${state.currentPoint || 0} / ${state.totalPoints || 0}`;
        this.element('impedanceAlarmStatus').textContent = isFault
            ? (state.error?.message || '故障')
            : (!this.simulation && !this.adapter.protocolReady ? '协议待接入' : '正常');
        this.element('impedanceOperationMessage').textContent = state.message;
        this.renderMetricState(state);

        this.element('impedanceConnectBtn').disabled = state.status !== IMPEDANCE_STATES.DISCONNECTED;
        this.element('impedanceDisconnectBtn').disabled = !connected || active || !state.safe;
        this.element('impedanceStopBtn').disabled = (!active && !retryableUnsafeFault) || isStopping;
        this.element('impedanceExportBtn').disabled = this.results.length === 0;
        this.element('impedanceReturnModeBtn').disabled = !canLeaveImpedanceMode(state);

        const lockControls = active || isConnecting;
        [
            'impedanceOperator',
            'impedanceReportCode',
            'impedanceSingleFrequency',
            'impedanceSweepStart',
            'impedanceSweepEnd',
            'impedanceSweepStep',
            'impedanceGain',
            'impedanceGainMinus',
            'impedanceGainPlus',
            'impedanceGainReset',
            'impedanceMockInvalidPoint'
        ].forEach((id) => { this.element(id).disabled = lockControls; });
        this.root.querySelectorAll('[data-impedance-method]').forEach((button) => {
            button.disabled = !canSwitchImpedanceMethod(state);
        });

        this.element('impedanceStartBtn').querySelector('span:last-child').textContent = state.method === 'single'
            ? '开始单点实时'
            : '开始自动扫频';
        this.element('impedanceStopBtn').querySelector('span:last-child').textContent = retryableUnsafeFault
            ? '重试安全停止'
            : '停止测试';
        this.updateStartAvailability();
        this.updateMethodPanels();
    }

    updateStartAvailability() {
        if (!this.controller) return;
        const state = this.controller.getState();
        const active = isActiveImpedanceState(state.status);
        const startableState = [IMPEDANCE_STATES.READY, IMPEDANCE_STATES.COMPLETED].includes(state.status);
        let parametersValid = false;
        try {
            validateSessionMetadata({
                operator: this.element('impedanceOperator').value,
                reportCode: this.element('impedanceReportCode').value
            });
            if (state.method === 'single') {
                validateSinglePointConfig({
                    frequencyHz: mhzToHz(this.element('impedanceSingleFrequency').value, '单点频率'),
                    gain: this.element('impedanceGain').value
                });
                parametersValid = true;
            } else {
                parametersValid = Boolean(this.currentPlan);
                validateSinglePointConfig({
                    frequencyHz: this.currentPlan?.startHz ?? 50_000,
                    gain: this.element('impedanceGain').value
                });
            }
        } catch (error) {
            parametersValid = false;
        }

        this.element('impedanceStartBtn').disabled = !state.connected
            || active
            || !startableState
            || !parametersValid
            || !this.adapter.protocolReady;
    }

    renderMetricState(state) {
        if (!state.connected || state.status === IMPEDANCE_STATES.DISCONNECTED) {
            this.clearMetrics('设备离线；历史结果保留在下方');
            return;
        }

        if (state.status === IMPEDANCE_STATES.FAULT) {
            this.clearMetrics('故障状态；当前数据无效');
            return;
        }

        if ([
            IMPEDANCE_STATES.CONFIGURING,
            IMPEDANCE_STATES.SETTLING,
            IMPEDANCE_STATES.MEASURING
        ].includes(state.status)) {
            this.clearMetrics(state.message);
            return;
        }

        if (!state.lastMeasurement) {
            this.clearMetrics('等待有效稳定数据');
            return;
        }

        const validMessage = state.status === IMPEDANCE_STATES.COMPLETED
            ? '最后有效点 · 测试已完成'
            : state.status === IMPEDANCE_STATES.READY
                ? '最后有效点 · 当前输出已停止'
                : state.status === IMPEDANCE_STATES.STOPPING
                    ? '最后有效点 · 正在停止输出'
                    : '同频点 · 已稳定 · 数据有效';
        this.renderMetrics(state.lastMeasurement, validMessage);
    }

    clearMetrics(message) {
        this.element('impedanceMetricFrequency').textContent = '--';
        this.element('impedanceMetricConfigured').textContent = '设定频率 --';
        this.element('impedanceMetricVoltage').textContent = '-- V';
        this.element('impedanceMetricCurrent').textContent = '-- mA';
        this.element('impedanceMetricValue').textContent = '-- Ω';
        this.element('impedanceMetricValidity').textContent = message;
    }

    renderMetrics(measurement, validMessage = '同频点 · 已稳定 · 数据有效') {
        this.element('impedanceMetricFrequency').textContent = formatFrequency(measurement.actualFrequencyHz);
        this.element('impedanceMetricConfigured').textContent = `设定频率 ${formatFrequency(measurement.configuredFrequencyHz)}`;
        this.element('impedanceMetricVoltage').textContent = formatNumber(measurement.voltageVrms, 4, ' V');
        this.element('impedanceMetricCurrent').textContent = formatNumber(measurement.currentMa, 3, ' mA');
        this.element('impedanceMetricValue').textContent = formatNumber(measurement.impedanceOhm, 3, ' Ω');
        this.element('impedanceMetricValidity').textContent = measurement.valid
            ? validMessage
            : measurement.reason;
    }

    renderResults() {
        const body = this.element('impedanceResultsBody');
        body.replaceChildren();

        if (!this.results.length) {
            const row = document.createElement('tr');
            row.className = 'empty-table-row';
            const cell = document.createElement('td');
            cell.colSpan = 8;
            cell.textContent = '尚无测试数据';
            row.appendChild(cell);
            body.appendChild(row);
        } else {
            this.results.slice(-MAX_VISIBLE_MEASUREMENTS).forEach((measurement, index, visibleResults) => {
                const row = document.createElement('tr');
                row.classList.toggle('invalid-row', !measurement.valid);
                row.classList.toggle('current-row', index === visibleResults.length - 1);
                const values = [
                    measurement.pointIndex,
                    formatFrequency(measurement.configuredFrequencyHz),
                    formatFrequency(measurement.actualFrequencyHz),
                    formatNumber(measurement.voltageVrms, 4, ''),
                    formatNumber(measurement.currentMa, 3, ''),
                    formatNumber(measurement.impedanceOhm, 3, '')
                ];
                values.forEach((value) => {
                    const cell = document.createElement('td');
                    cell.textContent = String(value);
                    row.appendChild(cell);
                });
                const statusCell = document.createElement('td');
                statusCell.className = 'point-status-cell';
                const status = document.createElement('span');
                status.className = `point-status${measurement.valid ? '' : ' invalid'}`;
                status.textContent = measurement.valid ? '有效' : '无效';
                status.title = measurement.valid ? measurement.deviceStatus : measurement.reason;
                statusCell.appendChild(status);
                row.appendChild(statusCell);
                const detailCell = document.createElement('td');
                detailCell.className = 'point-detail-cell';
                const detail = measurement.valid
                    ? measurement.deviceStatus
                    : [measurement.faultCode, measurement.reason].filter(Boolean).join(' · ');
                detailCell.textContent = detail || '--';
                detailCell.title = detail || '--';
                row.appendChild(detailCell);
                body.appendChild(row);
            });
        }

        this.element('impedanceChartMeta').textContent = `有效点 ${this.validResultCount}`;
        const visibleCount = Math.min(this.results.length, MAX_VISIBLE_MEASUREMENTS);
        this.element('impedanceTableMeta').textContent = this.results.length > MAX_VISIBLE_MEASUREMENTS
            ? `共 ${this.results.length} 点 · 显示最近 ${visibleCount} 点`
            : `共 ${this.results.length} 点`;
        this.element('impedanceExportBtn').disabled = this.results.length === 0;
    }

    exportCsv() {
        if (!this.results.length || !this.currentMetadata) {
            showMessage('无法导出', '当前没有可导出的阻抗测试记录', 'warning');
            return;
        }
        const csv = buildImpedanceCsv({
            metadata: this.currentMetadata,
            method: this.currentMethod,
            configuration: this.currentConfiguration,
            measurements: this.results,
            simulation: this.simulation,
            softwareVersion: SOFTWARE_VERSION,
            deviceInfo: this.currentDeviceInfo
        });
        const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const safeCode = sanitizeFilenameSegment(this.currentMetadata.reportCode);
        link.href = url;
        link.download = `${safeCode}-impedance-${this.simulation ? 'SIM-' : ''}${Date.now()}.csv`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
        this.addLog(`CSV 已导出：${this.results.length} 点`);
    }

    addLog(message) {
        const normalized = String(message || '').trim();
        if (!normalized) return;
        const time = new Date().toLocaleTimeString('zh-CN', { hour12: false });
        this.logs.unshift(`${time} ${normalized}`);
        this.logs = this.logs.slice(0, 4);
        const list = this.root.querySelector('#impedanceLogList');
        if (!list) return;
        list.replaceChildren(...this.logs.map((entry) => {
            const item = document.createElement('li');
            item.textContent = entry;
            item.title = entry;
            return item;
        }));
    }

    exposeDebugApi() {
        if (!this.simulation) return;
        window.__NE_IMPEDANCE_DEBUG__ = {
            getState: () => ({ ...this.controller.getState() }),
            getResults: () => this.results.map((result) => ({ ...result })),
            getPlan: () => this.currentPlan ? {
                ...this.currentPlan,
                frequenciesHz: [...this.currentPlan.frequenciesHz]
            } : null,
            isSimulation: true
        };
    }
}

function formatNumber(value, digits, suffix) {
    return Number.isFinite(value) ? `${value.toFixed(digits)}${suffix}` : `--${suffix}`;
}

function sanitizeFilenameSegment(value) {
    const sanitized = String(value || '')
        .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, '_')
        .replace(/[.\s]+$/g, '')
        .slice(0, 80);
    return sanitized || 'impedance';
}
