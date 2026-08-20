import { normalizeMeasurement, validateSinglePointConfig } from './domain.js';
import {
    canLeaveImpedanceMode,
    createInitialImpedanceState,
    IMPEDANCE_STATES,
    isActiveImpedanceState,
    transitionImpedanceState
} from './stateMachine.js';
import { abortableDelay } from './mockDeviceAdapter.js';

export class ImpedanceTestController {
    constructor({ adapter, onStateChange, onMeasurement } = {}) {
        if (!adapter) throw new Error('必须提供设备适配器');
        this.adapter = adapter;
        this.onStateChange = onStateChange || (() => {});
        this.onMeasurement = onMeasurement || (() => {});
        this.state = createInitialImpedanceState({ simulation: adapter.isSimulation === true });
        this.measurements = [];
        this.abortController = null;
        this.deviceInfo = null;
        this.onStateChange(this.state);
    }

    getState() {
        return this.state;
    }

    getMeasurements() {
        return [...this.measurements];
    }

    getDeviceInfo() {
        return this.deviceInfo ? { ...this.deviceInfo } : null;
    }

    canLeave() {
        return canLeaveImpedanceMode(this.state);
    }

    resetSession() {
        this.apply({ type: 'RESET_SESSION' });
        this.measurements = [];
        this.abortController = null;
    }

    setMethod(method) {
        this.apply({ type: 'SET_METHOD', method });
    }

    async connect() {
        this.apply({ type: 'CONNECT' });
        try {
            this.deviceInfo = await this.adapter.connect();
            this.apply({
                type: 'CONNECTED',
                patch: {
                    message: this.adapter.isSimulation ? '模拟设备已就绪' : '真实设备已就绪'
                }
            });
            return this.deviceInfo;
        } catch (error) {
            this.apply({
                type: 'CONNECT_FAILED',
                error,
                message: error.message || '连接失败'
            });
            throw error;
        }
    }

    async disconnect() {
        if (isActiveImpedanceState(this.state.status)) {
            throw new Error('测试运行中不能断开，请先停止测试');
        }
        if (!this.state.safe) {
            throw new Error('尚未确认设备进入安全状态，请先重试安全停止');
        }
        await this.adapter.disconnect();
        this.deviceInfo = null;
        this.apply({ type: 'DISCONNECT' });
    }

    startSingle(configuration, { refreshIntervalMs = this.adapter.singleRefreshIntervalMs } = {}) {
        const normalized = validateSinglePointConfig(configuration);
        const normalizedRefreshIntervalMs = Number(refreshIntervalMs);
        if (!Number.isFinite(normalizedRefreshIntervalMs) || normalizedRefreshIntervalMs <= 0) {
            throw new Error('设备适配器未配置有效的单点刷新周期');
        }
        this.ensureStartable();
        this.measurements = [];
        this.abortController = new AbortController();
        this.apply({ type: 'START', totalPoints: 1 });
        return this.runSingle(normalized, normalizedRefreshIntervalMs, this.abortController.signal);
    }

    startSweep(plan, { gain }) {
        if (!plan?.frequenciesHz?.length) throw new Error('扫频点列为空');
        const normalizedGain = validateSinglePointConfig({
            frequencyHz: plan.frequenciesHz[0],
            gain
        }).gain;
        this.ensureStartable();
        this.measurements = [];
        this.abortController = new AbortController();
        this.apply({ type: 'START', totalPoints: plan.pointCount });
        return this.runSweep(plan, normalizedGain, this.abortController.signal);
    }

    async stop() {
        const retryingUnsafeFault = this.state.status === IMPEDANCE_STATES.FAULT && !this.state.safe;
        if (!isActiveImpedanceState(this.state.status) && !retryingUnsafeFault) return;
        if (this.state.status !== IMPEDANCE_STATES.STOPPING) this.apply({ type: 'STOP' });
        this.abortController?.abort();

        let safe = false;
        try {
            await this.adapter.stopOutput();
            safe = true;
        } catch (error) {
            this.apply({
                type: 'FAIL',
                error,
                safe: false,
                message: `停止输出失败：${error.message}`
            });
            throw error;
        } finally {
            this.abortController = null;
        }

        if (safe && this.state.status === IMPEDANCE_STATES.STOPPING) {
            this.apply({ type: 'STOPPED' });
        }
    }

    async runSingle(configuration, refreshIntervalMs, signal) {
        let pointIndex = 0;
        try {
            while (!signal.aborted) {
                throwIfAborted(signal);
                pointIndex += 1;
                if (pointIndex > 1) this.apply({ type: 'NEXT_POINT' });
                await this.acquirePoint({
                    frequencyHz: configuration.frequencyHz,
                    gain: configuration.gain,
                    pointIndex,
                    signal
                });
                await abortableDelay(refreshIntervalMs, signal);
            }
        } catch (error) {
            await this.handleRunError(error, signal);
        }
    }

    async runSweep(plan, gain, signal) {
        try {
            for (let index = 0; index < plan.frequenciesHz.length; index += 1) {
                throwIfAborted(signal);
                if (index > 0) this.apply({ type: 'NEXT_POINT' });
                await this.acquirePoint({
                    frequencyHz: plan.frequenciesHz[index],
                    gain,
                    pointIndex: index + 1,
                    signal
                });
            }

            throwIfAborted(signal);
            await this.adapter.stopOutput();
            throwIfAborted(signal);
            this.apply({ type: 'COMPLETE' });
            this.abortController = null;
        } catch (error) {
            await this.handleRunError(error, signal);
        }
    }

    async acquirePoint({ frequencyHz, gain, pointIndex, signal }) {
        await this.adapter.configurePoint({ frequencyHz, gain, signal });
        throwIfAborted(signal);
        this.apply({
            type: 'CONFIGURED',
            patch: { currentFrequencyHz: frequencyHz, currentPoint: pointIndex }
        });

        await this.adapter.waitForStable({ frequencyHz, gain, signal });
        throwIfAborted(signal);
        this.apply({ type: 'STABLE' });

        const rawMeasurement = await this.adapter.measure({ frequencyHz, gain, pointIndex, signal });
        throwIfAborted(signal);
        const measurement = normalizeMeasurement(rawMeasurement, {
            configuredFrequencyHz: frequencyHz,
            pointIndex,
            gain,
            simulation: this.adapter.isSimulation === true
        });
        this.measurements.push(measurement);
        this.onMeasurement(measurement, this.measurements);
        this.apply({
            type: 'SAMPLE_RECORDED',
            currentPoint: pointIndex,
            patch: { lastMeasurement: measurement }
        });
        return measurement;
    }

    async handleRunError(error, signal) {
        if (signal?.aborted) return;

        let safe = false;
        try {
            await this.adapter.stopOutput();
            safe = true;
        } catch (stopError) {
            error.stopError = stopError;
        }

        if (isActiveImpedanceState(this.state.status)) {
            this.apply({
                type: 'FAIL',
                error,
                safe,
                message: `测试中止：${error.message}`
            });
        }
        this.abortController = null;
        throw error;
    }

    ensureStartable() {
        if (!this.state.connected) throw new Error('设备未连接');
        if (![IMPEDANCE_STATES.READY, IMPEDANCE_STATES.COMPLETED].includes(this.state.status)) {
            throw new Error(`当前状态 ${this.state.status} 不能开始测试`);
        }
    }

    apply(event) {
        this.state = transitionImpedanceState(this.state, event);
        this.onStateChange(this.state);
        return this.state;
    }
}

function throwIfAborted(signal) {
    if (!signal?.aborted) return;
    if (signal.reason instanceof Error) throw signal.reason;
    throw new DOMException('操作已取消', 'AbortError');
}
