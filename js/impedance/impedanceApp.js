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
import {
    AUTO_SWEEP_ROW_STATES,
    buildAutoSweepRows,
    summarizeAutoSweepRows
} from './resultList.js';
import { ImpedanceTestController } from './sweepController.js';
import {
    canLeaveImpedanceMode,
    canSwitchImpedanceMethod,
    IMPEDANCE_STATES,
    isActiveImpedanceState
} from './stateMachine.js';

const SOFTWARE_VERSION = '2.1.1';
const MAX_VISIBLE_MEASUREMENTS = 250;
const SIMULATION_DEFAULT_GAIN = 2048;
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

const FIELD_ERROR_IDS = Object.freeze({
    impedanceOperator: 'impedanceOperatorError',
    impedanceReportCode: 'impedanceReportCodeError',
    impedanceSingleFrequency: 'impedanceSingleFrequencyError',
    impedanceSweepStart: 'impedanceSweepStartError',
    impedanceSweepEnd: 'impedanceSweepEndError',
    impedanceSweepStep: 'impedanceSweepStepError',
    impedanceGain: 'impedanceGainError'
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
        this.previewPlan = null;
        this.currentPlan = null;
        this.currentConfiguration = {};
        this.currentMetadata = null;
        this.currentMethod = null;
        this.connectedDeviceInfo = null;
        this.currentDeviceInfo = null;
        this.logs = [];
        this.lastStatus = null;
        this.resultsDirty = false;
        this.sessionStartedAt = null;
        this.sessionEndedAt = null;
        this.sessionEndReason = '未开始';
        this.stopRequestedReason = null;
        this.lastExportedAt = null;
        this.touchedFields = new Set();
        const gainInput = this.element('impedanceGain');
        if (this.simulation) gainInput.value = String(SIMULATION_DEFAULT_GAIN);
        this.initialGain = this.simulation ? Number(gainInput.value) : null;
        this.chart = new ImpedanceChart(this.element('impedanceChart'));
        this.controller = new ImpedanceTestController({
            adapter: this.adapter,
            onStateChange: (state) => this.handleStateChange(state),
            onMeasurement: (measurement, measurements) => this.handleMeasurement(measurement, measurements)
        });
        this.beforeUnloadHandler = (event) => {
            if (!this.resultsDirty) return;
            event.preventDefault();
            event.returnValue = '';
        };

        this.bindEvents();
        window.addEventListener('beforeunload', this.beforeUnloadHandler);
        this.configureEnvironmentNotice();
        this.updateMethodPanels();
        this.updateSweepCandidate({ invalidateGeneratedPlan: false, showErrors: false });
        this.renderDeviceInfo(null);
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
                    this.renderResults();
                    this.updateStartAvailability();
                } catch (error) {
                    showMessage('无法切换测试方式', error.message, 'warning');
                }
            });
        });

        ['impedanceSweepStart', 'impedanceSweepEnd', 'impedanceSweepStep'].forEach((id) => {
            const input = this.element(id);
            const validate = () => {
                this.touchedFields.add(id);
                this.updateSweepCandidate({ invalidateGeneratedPlan: true, showErrors: true });
            };
            input.addEventListener('input', validate);
            input.addEventListener('blur', validate);
        });

        this.bindValidatedInput('impedanceSingleFrequency', () => this.validateSingleFrequency(true));
        this.bindValidatedInput('impedanceGain', () => this.validateGain(true));
        this.bindValidatedInput('impedanceOperator', () => this.validateMetadata(true));
        this.bindValidatedInput('impedanceReportCode', () => this.validateMetadata(true));

        this.element('impedanceGainMinus').addEventListener('click', () => this.adjustGain(-1));
        this.element('impedanceGainPlus').addEventListener('click', () => this.adjustGain(1));
        this.element('impedanceGainReset').addEventListener('click', () => {
            if (!this.simulation) return;
            this.element('impedanceGain').value = String(this.initialGain);
            this.touchedFields.add('impedanceGain');
            this.validateGain(true);
            this.updateStartAvailability();
        });

        this.element('impedanceMockInvalidPoint').addEventListener('change', (event) => {
            if (this.adapter instanceof MockImpedanceDeviceAdapter) {
                this.adapter.setInvalidPointIndex(event.target.checked ? 4 : null);
                this.addLog(event.target.checked ? '将模拟第 4 点采样无效' : '已关闭模拟无效点');
            }
        });

        this.element('impedanceGenerateListBtn').addEventListener('click', () => this.generateSweepList());
        this.element('impedanceConnectBtn').addEventListener('click', () => this.connect());
        this.element('impedanceDisconnectBtn').addEventListener('click', () => this.disconnect());
        this.element('impedanceStartBtn').addEventListener('click', () => this.start());
        this.element('impedanceStopBtn').addEventListener('click', () => this.stop());
        this.element('impedanceNewTestBtn').addEventListener('click', () => this.newTest());
        this.element('impedanceExportBtn').addEventListener('click', () => this.exportCsv());
    }

    bindValidatedInput(id, validate) {
        const input = this.element(id);
        const handler = () => {
            this.touchedFields.add(id);
            validate();
            this.updateStartAvailability();
        };
        input.addEventListener('input', handler);
        input.addEventListener('blur', handler);
    }

    configureEnvironmentNotice() {
        this.element('impedanceSimulationBanner').hidden = !this.simulation;
        this.element('impedanceHeaderSimulationBadge').hidden = !this.simulation;
        this.element('impedanceProtocolNotice').hidden = this.simulation;
        this.element('impedanceMockInvalidOption').hidden = !this.simulation;
        this.element('impedanceConnectBtn').querySelector('span:last-child').textContent = this.simulation
            ? '连接模拟设备'
            : '连接真实设备';
        this.element('impedanceGainLabel').textContent = this.simulation
            ? '模拟参数 GAIN / DA'
            : '正式参数 GAIN / DA（协议待定）';
        this.element('impedanceGainHint').textContent = this.simulation
            ? '模拟步进与范围不代表硬件限制。'
            : '正式范围、步进和外环规则待协议确认；当前不可编辑或下发。';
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

        const decision = await this.resolveResultProtection('返回模式选择');
        if (decision === 'cancel') return { ok: false, cancelled: true };

        try {
            if (this.controller.getState().connected) await this.controller.disconnect();
            this.connectedDeviceInfo = null;
            this.renderDeviceInfo(null);
            this.resetSession({ preservePlan: true });
            return { ok: true };
        } catch (error) {
            this.addLog(`返回模式选择失败：${error.message}`);
            return { ok: false, message: `设备断开失败：${error.message}` };
        }
    }

    async connect() {
        try {
            const deviceInfo = await this.controller.connect();
            this.connectedDeviceInfo = { ...deviceInfo };
            this.renderDeviceInfo(this.connectedDeviceInfo);
            this.addLog(`设备已连接：${deviceInfo.deviceName || 'unknown'}`);
        } catch (error) {
            this.connectedDeviceInfo = null;
            this.renderDeviceInfo(null);
            this.addLog(`连接被阻断：${error.message}`);
            showMessage('阻抗设备连接不可用', error.message, 'warning');
        }
    }

    async disconnect() {
        const decision = await this.resolveResultProtection('断开设备');
        if (decision === 'cancel') return;

        try {
            await this.controller.disconnect();
            this.connectedDeviceInfo = null;
            this.renderDeviceInfo(null);
            if (decision === 'discard') this.resetSession({ preservePlan: true });
            this.addLog('设备已断开');
        } catch (error) {
            showMessage('无法断开设备', error.message, 'warning');
        }
    }

    start() {
        try {
            if (this.results.length || this.sessionStartedAt) {
                throw new Error('当前会话尚未清空，请先点击“新建测试”');
            }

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
                if (!this.currentPlan) {
                    throw new ImpedanceValidationError('SWEEP_PLAN_REQUIRED', '请先生成自动扫频测试列表');
                }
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
            this.chart.render([]);
            this.element('impedanceAdvancedSettings').open = false;
            this.element('impedanceAdvancedSettings').closest('.impedance-control-panel')?.scrollTo(0, 0);
            this.sessionStartedAt = new Date();
            this.sessionEndedAt = null;
            this.sessionEndReason = '运行中';
            this.stopRequestedReason = null;
            this.lastExportedAt = null;
            this.setResultsDirty(false);
            this.renderResults();

            const runPromise = method === 'single'
                ? this.controller.startSingle(configuration)
                : this.controller.startSweep(this.currentPlan, { gain: configuration.gain });

            if (method === 'single') {
                this.addLog(`开始单点实时：${formatFrequency(configuration.frequencyHz)}`);
            } else {
                this.addLog(`开始自动扫频：${this.currentPlan.pointCount} 点`);
            }
            this.renderSessionSummary();
            void runPromise.catch((error) => this.reportRunError(error));
        } catch (error) {
            if (!isActiveImpedanceState(this.controller.getState().status)) {
                this.sessionStartedAt = null;
                this.sessionEndedAt = null;
                this.sessionEndReason = '未开始';
            }
            this.validateMetadata(true);
            this.validateSingleFrequency(true);
            this.validateGain(true);
            showMessage('无法开始阻抗测试', error.message, 'warning');
        }
    }

    async stop() {
        try {
            this.stopRequestedReason = '用户停止';
            await this.controller.stop();
            this.addLog('停止完成，设备已回到安全状态');
        } catch (error) {
            this.addLog(`停止失败：${error.message}`);
            showMessage('停止失败', error.message, 'warning');
        }
    }

    async newTest() {
        if (!this.canLeave()) return;
        const decision = await this.resolveResultProtection('新建测试');
        if (decision === 'cancel') return;
        this.resetSession({ preservePlan: true });
        this.addLog('已新建测试；测试人员和参数已保留，报告编号已清空');
    }

    resetSession({ preservePlan = true } = {}) {
        this.controller.resetSession();
        this.results = [];
        this.currentMetadata = null;
        this.currentMethod = null;
        this.currentConfiguration = {};
        this.currentDeviceInfo = null;
        this.sessionStartedAt = null;
        this.sessionEndedAt = null;
        this.sessionEndReason = '未开始';
        this.stopRequestedReason = null;
        this.lastExportedAt = null;
        this.setResultsDirty(false);
        this.element('impedanceReportCode').value = '';
        this.touchedFields.delete('impedanceReportCode');
        this.setFieldError('impedanceReportCode', '');
        if (!preservePlan) this.currentPlan = null;
        this.chart.render([]);
        this.renderResults();
        this.renderState(this.controller.getState());
    }

    reportRunError(error) {
        this.addLog(`测试中止：${error.message}`);
        showMessage('阻抗测试中止', error.message, 'warning');
    }

    adjustGain(delta) {
        if (!this.simulation) return;
        const input = this.element('impedanceGain');
        const current = Number(input.value);
        input.value = String(Math.max(0, (Number.isFinite(current) ? Math.round(current) : 0) + delta));
        this.touchedFields.add('impedanceGain');
        this.validateGain(true);
        this.updateStartAvailability();
    }

    updateMethodPanels() {
        const method = this.controller?.getState().method || 'sweep';
        this.element('impedanceSingleParameters').hidden = method !== 'single';
        this.element('impedanceSweepParameters').hidden = method !== 'sweep';
        this.element('impedanceTablePanel').hidden = method === 'single';
        this.element('impedanceDataGrid').classList.toggle('single-point-mode', method === 'single');
        this.element('impedanceMethodHint').textContent = method === 'single'
            ? '固定频率持续刷新；频率或 GAIN 改变后必须重新判稳'
            : '确认参数后生成冻结点列，再开始自动测试';
        this.root.querySelectorAll('[data-impedance-method]').forEach((button) => {
            button.classList.toggle('active', button.dataset.impedanceMethod === method);
            button.setAttribute('aria-pressed', String(button.dataset.impedanceMethod === method));
        });
    }

    updateSweepCandidate({ invalidateGeneratedPlan = false, showErrors = false } = {}) {
        const preview = this.element('impedanceSweepPreview');
        if (invalidateGeneratedPlan && this.currentPlan) {
            this.currentPlan = null;
            this.results = [];
            this.chart.render([]);
            this.addLog('扫频参数已修改，原测试列表已失效');
        }

        if (showErrors) this.clearSweepFieldErrors();
        try {
            const plan = buildSweepPlan({
                startHz: mhzToHz(this.element('impedanceSweepStart').value, '起始频率'),
                endHz: mhzToHz(this.element('impedanceSweepEnd').value, '终止频率'),
                stepHz: mhzToHz(this.element('impedanceSweepStep').value, '频率步进')
            });
            this.previewPlan = plan;
            preview.classList.remove('invalid');
            preview.hidden = Boolean(this.currentPlan);
            preview.textContent = this.currentPlan
                ? `已生成 ${plan.pointCount} 个测试点；参数改变后列表将失效`
                : `参数有效：${formatFrequency(plan.startHz)} → ${formatFrequency(plan.endHz)}，共 ${plan.pointCount} 点`;
        } catch (error) {
            this.previewPlan = null;
            this.currentPlan = null;
            preview.hidden = false;
            preview.classList.add('invalid');
            preview.textContent = error.message;
            if (showErrors) this.showSweepFieldError(error);
        }

        this.renderResults();
        this.updateStartAvailability();
    }

    generateSweepList() {
        if (!this.previewPlan) {
            showMessage('无法生成测试列表', '请先修正扫频参数', 'warning');
            return;
        }
        if (this.sessionStartedAt || this.results.length) {
            showMessage('无法生成测试列表', '请先新建测试，再调整扫频列表', 'warning');
            return;
        }
        this.currentPlan = this.previewPlan;
        this.renderResults();
        this.element('impedanceSweepPreview').classList.remove('invalid');
        this.element('impedanceSweepPreview').hidden = true;
        this.element('impedanceSweepPreview').textContent = `已生成 ${this.currentPlan.pointCount} 个测试点；待测试字段保持“—”`;
        this.addLog(`已生成自动扫频测试列表：${this.currentPlan.pointCount} 点`);
        this.updateStartAvailability();
    }

    handleStateChange(state) {
        const previousStatus = this.lastStatus;
        if (previousStatus !== state.status) {
            this.addLog(`${STATE_LABELS[state.status] || state.status}：${state.message}`);
            this.lastStatus = state.status;
        }

        if (state.status === IMPEDANCE_STATES.COMPLETED && this.sessionStartedAt && !this.sessionEndedAt) {
            this.sessionEndedAt = new Date();
            this.sessionEndReason = '自动完成';
        } else if (
            state.status === IMPEDANCE_STATES.READY
            && previousStatus === IMPEDANCE_STATES.STOPPING
            && this.sessionStartedAt
            && !this.sessionEndedAt
        ) {
            this.sessionEndedAt = new Date();
            this.sessionEndReason = this.stopRequestedReason || '已停止';
        } else if (state.status === IMPEDANCE_STATES.FAULT && this.sessionStartedAt && !this.sessionEndedAt) {
            this.sessionEndedAt = new Date();
            this.sessionEndReason = '故障中止';
        }

        if (state.status === IMPEDANCE_STATES.DISCONNECTED) {
            this.connectedDeviceInfo = null;
            this.renderDeviceInfo(null);
        }
        this.renderState(state);
    }

    handleMeasurement(measurement, measurements) {
        this.results = [...measurements];
        this.setResultsDirty(true);
        this.renderMetrics(measurement);
        const chartMeasurements = this.currentMethod === 'sweep'
            ? this.results
            : this.results.slice(-MAX_VISIBLE_MEASUREMENTS);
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
        const rows = buildAutoSweepRows(this.currentPlan, this.currentMethod === 'single' ? [] : this.results);
        const summary = summarizeAutoSweepRows(rows);
        const completed = state.method === 'single' ? state.currentPoint || 0 : summary.completed;
        const total = state.method === 'single' ? 0 : (summary.planned || state.totalPoints || 0);
        const progressPercent = state.method === 'single' || total === 0
            ? 0
            : Math.min(100, completed / total * 100);

        this.element('impedanceConnectionLed').classList.toggle('connected', connected);
        this.element('impedanceConnectionStatus').textContent = connected
            ? (this.simulation ? '已连接（模拟）' : '已连接')
            : '未连接';
        this.element('impedanceMethodStatus').textContent = methodName;
        this.element('impedanceStateStatus').textContent = STATE_LABELS[state.status] || state.status;
        this.element('impedanceProgressStatus').textContent = state.method === 'single'
            ? `样本 ${completed}`
            : `${completed} / ${total} 点${total ? `（${Math.round(progressPercent)}%）` : ''}`;
        this.element('impedanceProgressFill').style.width = `${progressPercent}%`;
        this.renderSafetyState(state);
        this.element('impedanceAlarmStatus').textContent = isFault
            ? (state.error?.message || '故障')
            : (!this.simulation && !this.adapter.protocolReady ? '协议待接入' : (active ? state.message : '正常'));
        this.element('impedanceOperationMessage').textContent = state.message;
        this.renderMetricState(state);

        this.element('impedanceConnectBtn').disabled = state.status !== IMPEDANCE_STATES.DISCONNECTED;
        this.element('impedanceDisconnectBtn').disabled = !connected || active || !state.safe;
        this.element('impedanceStopBtn').disabled = (!active && !retryableUnsafeFault) || isStopping;
        this.element('impedanceExportBtn').disabled = this.results.length === 0;
        this.element('impedanceReturnModeBtn').disabled = !canLeaveImpedanceMode(state);
        this.element('impedanceNewTestBtn').disabled = !canLeaveImpedanceMode(state)
            || (!this.sessionStartedAt && this.results.length === 0);

        const lockControls = active || isConnecting || this.sessionStartedAt !== null || this.results.length > 0;
        [
            'impedanceOperator',
            'impedanceReportCode',
            'impedanceSingleFrequency',
            'impedanceSweepStart',
            'impedanceSweepEnd',
            'impedanceSweepStep',
            'impedanceMockInvalidPoint'
        ].forEach((id) => { this.element(id).disabled = lockControls; });
        ['impedanceGain', 'impedanceGainMinus', 'impedanceGainPlus', 'impedanceGainReset'].forEach((id) => {
            this.element(id).disabled = lockControls || !this.simulation;
        });
        this.root.querySelectorAll('[data-impedance-method]').forEach((button) => {
            button.disabled = !canSwitchImpedanceMethod(state) || this.sessionStartedAt !== null || this.results.length > 0;
        });

        this.element('impedanceStartBtn').querySelector('span:last-child').textContent = state.method === 'single'
            ? '开始单点实时'
            : '开始自动扫频';
        this.element('impedanceStopBtn').querySelector('span:last-child').textContent = retryableUnsafeFault
            ? '重试安全停止'
            : '停止测试';
        this.updateMethodPanels();
        this.updateStartAvailability();
        this.renderSessionSummary();
    }

    renderSafetyState(state) {
        const safety = this.element('impedanceSafetyStatus');
        const chip = safety.closest('.status-chip');
        chip?.classList.toggle('unsafe', !state.safe);
        if (state.safe) {
            safety.textContent = '输出已停止 · 安全';
        } else if (state.status === IMPEDANCE_STATES.FAULT) {
            safety.textContent = '安全未确认 · 需重试';
        } else if (state.status === IMPEDANCE_STATES.STOPPING) {
            safety.textContent = '正在停止输出';
        } else {
            safety.textContent = '输出活动 · 可停止';
        }
    }

    updateStartAvailability() {
        if (!this.controller) return;
        const state = this.controller.getState();
        const active = isActiveImpedanceState(state.status);
        const startableState = [IMPEDANCE_STATES.READY, IMPEDANCE_STATES.COMPLETED].includes(state.status);
        const metadataValid = this.validateMetadata(false);
        const gainValid = this.validateGain(false);
        const methodParametersValid = state.method === 'single'
            ? this.validateSingleFrequency(false)
            : Boolean(this.currentPlan);
        const sessionEmpty = !this.sessionStartedAt && this.results.length === 0;

        this.element('impedanceStartBtn').disabled = !state.connected
            || active
            || !startableState
            || !metadataValid
            || !gainValid
            || !methodParametersValid
            || !sessionEmpty
            || !this.adapter.protocolReady;
        this.updateGenerateAvailability();
    }

    updateGenerateAvailability() {
        const button = this.element('impedanceGenerateListBtn');
        const state = this.controller?.getState();
        const locked = !state
            || state.method !== 'sweep'
            || isActiveImpedanceState(state.status)
            || state.status === IMPEDANCE_STATES.CONNECTING
            || this.sessionStartedAt !== null
            || this.results.length > 0;
        button.disabled = locked || !this.previewPlan || Boolean(this.currentPlan);
        button.querySelector('span:last-child').textContent = this.currentPlan
            ? `已生成 ${this.currentPlan.pointCount} 点`
            : '生成测试列表';
    }

    validateMetadata(showErrors) {
        const operator = this.element('impedanceOperator').value.trim();
        const reportCode = this.element('impedanceReportCode').value.trim();
        const operatorError = operator ? '' : '请输入测试人员';
        const reportCodeError = reportCode ? '' : '请输入报告编号';
        if (showErrors || this.touchedFields.has('impedanceOperator')) {
            this.setFieldError('impedanceOperator', operatorError);
        }
        if (showErrors || this.touchedFields.has('impedanceReportCode')) {
            this.setFieldError('impedanceReportCode', reportCodeError);
        }
        return !operatorError && !reportCodeError;
    }

    validateSingleFrequency(showErrors) {
        try {
            validateSinglePointConfig({
                frequencyHz: mhzToHz(this.element('impedanceSingleFrequency').value, '单点频率'),
                gain: 0
            });
            if (showErrors || this.touchedFields.has('impedanceSingleFrequency')) {
                this.setFieldError('impedanceSingleFrequency', '');
            }
            return true;
        } catch (error) {
            if (showErrors || this.touchedFields.has('impedanceSingleFrequency')) {
                this.setFieldError('impedanceSingleFrequency', error.message);
            }
            return false;
        }
    }

    validateGain(showErrors) {
        if (!this.simulation) {
            this.setFieldError('impedanceGain', '');
            return false;
        }
        try {
            validateSinglePointConfig({ frequencyHz: 50_000, gain: this.element('impedanceGain').value });
            if (showErrors || this.touchedFields.has('impedanceGain')) this.setFieldError('impedanceGain', '');
            return true;
        } catch (error) {
            if (showErrors || this.touchedFields.has('impedanceGain')) {
                this.setFieldError('impedanceGain', error.message);
            }
            return false;
        }
    }

    clearSweepFieldErrors() {
        ['impedanceSweepStart', 'impedanceSweepEnd', 'impedanceSweepStep'].forEach((id) => {
            this.setFieldError(id, '');
        });
    }

    showSweepFieldError(error) {
        const fieldName = error?.details?.fieldName || '';
        let inputId = fieldName.includes('起始') ? 'impedanceSweepStart'
            : fieldName.includes('终止') ? 'impedanceSweepEnd'
                : fieldName.includes('步进') ? 'impedanceSweepStep'
                    : null;
        if (!inputId && error?.code === 'START_AFTER_END') inputId = 'impedanceSweepEnd';
        if (!inputId && ['END_UNREACHABLE', 'STEP_NOT_INTEGER', 'STEP_NOT_POSITIVE', 'TOO_MANY_POINTS'].includes(error?.code)) {
            inputId = 'impedanceSweepStep';
        }
        if (inputId) this.setFieldError(inputId, error.message);
    }

    setFieldError(inputId, message) {
        const errorId = FIELD_ERROR_IDS[inputId];
        if (!errorId) return;
        const input = this.element(inputId);
        const messageNode = this.element(errorId);
        const normalized = String(message || '').trim();
        input.classList.toggle('input-invalid', Boolean(normalized));
        input.setAttribute('aria-invalid', String(Boolean(normalized)));
        messageNode.textContent = normalized;
        messageNode.hidden = !normalized;
    }

    renderMetricState(state) {
        if (!state.connected || state.status === IMPEDANCE_STATES.DISCONNECTED) {
            this.clearMetrics('设备未连接；自动扫频历史列表可保留查看');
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
        this.element('impedanceMetricFrequency').textContent = formatMetricFrequency(measurement.actualFrequencyHz);
        this.element('impedanceMetricConfigured').textContent = `设定频率 ${formatMetricFrequency(measurement.configuredFrequencyHz)}`;
        this.element('impedanceMetricVoltage').textContent = formatNumber(measurement.voltageVrms, 4, ' V');
        this.element('impedanceMetricCurrent').textContent = formatNumber(measurement.currentMa, 3, ' mA');
        this.element('impedanceMetricValue').textContent = formatNumber(measurement.impedanceOhm, 3, ' Ω');
        this.element('impedanceMetricValidity').textContent = measurement.valid
            ? validMessage
            : measurement.reason;
    }

    renderResults() {
        const body = this.element('impedanceResultsBody');
        const method = this.controller?.getState().method || 'sweep';
        body.replaceChildren();

        if (method === 'single') {
            this.renderEmptyResultRow(body, '单点实时数据仅显示在曲线与实时读数中');
        } else {
            const measurements = this.currentMethod === 'single' ? [] : this.results;
            const rows = buildAutoSweepRows(this.currentPlan, measurements);
            if (!rows.length) {
                const message = this.previewPlan
                    ? '请点击“生成测试列表”创建全部待测试点位'
                    : '请先修正扫频参数并生成测试列表';
                this.renderEmptyResultRow(body, message);
            } else {
                rows.forEach((resultRow) => this.appendResultRow(body, resultRow));
            }
        }

        const validCount = this.results.filter((measurement) => measurement.valid).length;
        this.element('impedanceChartMeta').textContent = `有效点 ${validCount}`;
        this.renderResultMeta();
        this.element('impedanceExportBtn').disabled = this.results.length === 0;
        this.renderSessionSummary();
    }

    renderEmptyResultRow(body, message) {
        const row = document.createElement('tr');
        row.className = 'empty-table-row';
        const cell = document.createElement('td');
        cell.colSpan = 6;
        cell.textContent = message;
        row.appendChild(cell);
        body.appendChild(row);
    }

    appendResultRow(body, resultRow) {
        const completed = resultRow.state === AUTO_SWEEP_ROW_STATES.COMPLETED;
        const row = document.createElement('tr');
        row.classList.toggle('pending-row', !completed);
        row.classList.toggle('completed-row', completed);
        row.classList.toggle('invalid-row', completed && !resultRow.valid);
        row.classList.toggle('current-row', completed && resultRow.pointIndex === this.results.at(-1)?.pointIndex);

        const detail = [resultRow.faultCode, resultRow.deviceStatus, resultRow.reason]
            .filter(Boolean)
            .join(' · ');
        if (detail) row.title = detail;

        const values = [
            resultRow.pointIndex,
            completed ? formatMHz(resultRow.actualFrequencyHz) : '—',
            completed ? formatNumber(resultRow.currentMa, 3, '') : '—',
            completed ? formatNumber(resultRow.voltageVrms, 3, '') : '—',
            completed ? formatNumber(resultRow.impedanceOhm, 3, '') : '—'
        ];
        values.forEach((value) => {
            const cell = document.createElement('td');
            cell.textContent = String(value);
            row.appendChild(cell);
        });

        const statusCell = document.createElement('td');
        statusCell.className = 'point-status-cell';
        const status = document.createElement('span');
        status.className = `point-status ${completed ? 'completed' : 'pending'}`;
        status.textContent = completed ? '已完成' : '待测试';
        status.title = detail || status.textContent;
        statusCell.appendChild(status);
        row.appendChild(statusCell);
        body.appendChild(row);
    }

    renderResultMeta() {
        if (this.controller?.getState().method === 'single') {
            this.element('impedanceTableMeta').textContent = '自动扫频专用';
            return;
        }
        const summary = summarizeAutoSweepRows(buildAutoSweepRows(
            this.currentPlan,
            this.currentMethod === 'single' ? [] : this.results
        ));
        this.element('impedanceTableMeta').textContent = summary.planned
            ? `${summary.planned} 个点位 · 已完成 ${summary.completed} · 待测试 ${summary.pending}`
            : '0 个点位';
    }

    renderSessionSummary() {
        const rows = buildAutoSweepRows(
            this.currentPlan,
            this.currentMethod === 'single' ? [] : this.results
        );
        const summary = summarizeAutoSweepRows(rows);
        const isSingle = (this.currentMethod || this.controller?.getState().method) === 'single';
        const completed = isSingle ? this.results.length : summary.completed;
        const planned = isSingle ? (this.sessionStartedAt ? 1 : 0) : summary.planned;
        const valid = this.results.filter((measurement) => measurement.valid).length;
        const invalid = this.results.length - valid;

        this.element('impedanceSessionStart').textContent = formatClock(this.sessionStartedAt);
        this.element('impedanceSessionEnd').textContent = formatClock(this.sessionEndedAt);
        this.element('impedanceSessionProgress').textContent = `${planned} / ${completed}`;
        this.element('impedanceSessionValidity').textContent = `${valid} / ${invalid}`;
        this.element('impedanceSessionEndReason').textContent = this.sessionEndReason;
        this.element('impedanceSessionExportStatus').textContent = this.results.length === 0
            ? '无数据'
            : this.resultsDirty ? '未导出' : (this.lastExportedAt ? '已导出' : '已放弃');
    }

    renderDeviceInfo(deviceInfo) {
        this.element('impedanceDeviceName').textContent = deviceInfo?.deviceName || '设备未报告';
        this.element('impedanceFirmwareVersion').textContent = deviceInfo?.firmwareVersion || '设备未报告';
        this.element('impedanceProtocolVersion').textContent = deviceInfo?.protocolVersion || '设备未报告';
    }

    setResultsDirty(dirty) {
        this.resultsDirty = dirty === true;
        this.element('impedanceUnexportedIndicator').hidden = !this.resultsDirty;
        this.element('impedanceProtectionStatus').textContent = this.resultsDirty ? '保护中' : '已启用';
        this.renderSessionSummary();
    }

    async resolveResultProtection(actionLabel) {
        if (!this.resultsDirty || !this.results.length) return 'continue';
        const decision = await showResultProtectionDialog(actionLabel, this.results.length);
        if (decision === 'export') {
            return this.exportCsv() ? 'export' : 'cancel';
        }
        if (decision === 'discard') {
            this.resultsDirty = false;
            this.lastExportedAt = null;
            this.element('impedanceUnexportedIndicator').hidden = true;
            this.renderSessionSummary();
        }
        return decision;
    }

    exportCsv() {
        if (!this.results.length || !this.currentMetadata) {
            showMessage('无法导出', '当前没有可导出的阻抗测试记录', 'warning');
            return false;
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
        this.lastExportedAt = new Date();
        this.setResultsDirty(false);
        this.addLog(`CSV 已导出：${this.results.length} 点`);
        return true;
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
            getRows: () => buildAutoSweepRows(this.currentPlan, this.results).map((row) => ({ ...row })),
            getPlan: () => this.currentPlan ? {
                ...this.currentPlan,
                frequenciesHz: [...this.currentPlan.frequenciesHz]
            } : null,
            getSession: () => ({
                resultsDirty: this.resultsDirty,
                startedAt: this.sessionStartedAt?.toISOString() || null,
                endedAt: this.sessionEndedAt?.toISOString() || null,
                endReason: this.sessionEndReason
            }),
            isSimulation: true
        };
    }
}

function showResultProtectionDialog(actionLabel, resultCount) {
    return new Promise((resolve) => {
        const modal = document.createElement('div');
        modal.className = 'modal impedance-protection-modal show';
        modal.dataset.testid = 'impedance-result-protection';

        const content = document.createElement('div');
        content.className = 'modal-content impedance-protection-content';
        content.setAttribute('role', 'dialog');
        content.setAttribute('aria-modal', 'true');
        content.setAttribute('aria-labelledby', 'impedanceProtectionDialogTitle');

        const title = document.createElement('div');
        title.className = 'modal-title';
        title.id = 'impedanceProtectionDialogTitle';
        title.textContent = '存在未导出的测试结果';

        const message = document.createElement('div');
        message.className = 'modal-message';
        message.textContent = `当前有 ${resultCount} 条结果尚未导出。继续“${actionLabel}”前，请选择处理方式。`;

        const buttons = document.createElement('div');
        buttons.className = 'modal-buttons';
        const choices = [
            { action: 'export', text: '先导出', className: 'btn btn-primary' },
            { action: 'discard', text: '放弃并继续', className: 'btn impedance-discard-btn' },
            { action: 'cancel', text: '取消', className: 'btn btn-secondary' }
        ];

        let settled = false;
        const finish = (decision) => {
            if (settled) return;
            settled = true;
            document.removeEventListener('keydown', onKeyDown);
            modal.remove();
            resolve(decision);
        };
        const onKeyDown = (event) => {
            if (event.key === 'Escape') finish('cancel');
        };

        choices.forEach((choice) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = choice.className;
            button.dataset.protectionAction = choice.action;
            button.textContent = choice.text;
            button.addEventListener('click', () => finish(choice.action));
            buttons.appendChild(button);
        });
        modal.addEventListener('click', (event) => {
            if (event.target === modal) finish('cancel');
        });
        document.addEventListener('keydown', onKeyDown);

        content.append(title, message, buttons);
        modal.appendChild(content);
        document.body.appendChild(modal);
        buttons.querySelector('[data-protection-action="export"]')?.focus();
    });
}

function formatNumber(value, digits, suffix) {
    return Number.isFinite(value) ? `${value.toFixed(digits)}${suffix}` : `--${suffix}`;
}

function formatMHz(frequencyHz) {
    return Number.isFinite(frequencyHz) ? (frequencyHz / 1_000_000).toFixed(3) : '--';
}

function formatMetricFrequency(frequencyHz) {
    const value = formatMHz(frequencyHz);
    return value === '--' ? value : `${value} MHz`;
}

function formatClock(value) {
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) return '--';
    return value.toLocaleTimeString('zh-CN', { hour12: false });
}

function sanitizeFilenameSegment(value) {
    const sanitized = String(value || '')
        .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, '_')
        .replace(/[.\s]+$/g, '')
        .slice(0, 80);
    return sanitized || 'impedance';
}
