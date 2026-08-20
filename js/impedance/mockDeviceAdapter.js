import { IMPEDANCE_LIMITS } from './domain.js';

function createAbortError() {
    return new DOMException('操作已取消', 'AbortError');
}

export function abortableDelay(milliseconds, signal) {
    if (signal?.aborted) return Promise.reject(createAbortError());

    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            signal?.removeEventListener('abort', onAbort);
            resolve();
        }, milliseconds);

        function onAbort() {
            clearTimeout(timer);
            reject(createAbortError());
        }

        signal?.addEventListener('abort', onAbort, { once: true });
    });
}

export class MockImpedanceDeviceAdapter {
    constructor({ latencyMs = 24, invalidPointIndex = null, singleRefreshIntervalMs = 180 } = {}) {
        this.isSimulation = true;
        this.protocolReady = true;
        this.latencyMs = latencyMs;
        this.singleRefreshIntervalMs = singleRefreshIntervalMs;
        this.invalidPointIndex = invalidPointIndex;
        this.connected = false;
        this.outputActive = false;
        this.currentConfiguration = null;
        this.sampleCounter = 0;
    }

    setInvalidPointIndex(index) {
        this.invalidPointIndex = Number.isInteger(index) && index > 0 ? index : null;
    }

    async connect({ signal } = {}) {
        await abortableDelay(this.latencyMs * 2, signal);
        this.connected = true;
        return {
            deviceName: 'IMP-SIM-01',
            firmwareVersion: 'sim-1.0',
            protocolVersion: 'mock-v1'
        };
    }

    async disconnect() {
        this.outputActive = false;
        this.connected = false;
        this.currentConfiguration = null;
    }

    async configurePoint({ frequencyHz, gain, signal }) {
        this.ensureConnected();
        await abortableDelay(this.latencyMs, signal);
        this.currentConfiguration = { frequencyHz, gain };
        this.outputActive = true;
    }

    async waitForStable({ signal }) {
        this.ensureConnected();
        await abortableDelay(this.latencyMs * 2, signal);
    }

    async measure({ pointIndex, signal }) {
        this.ensureConnected();
        if (!this.outputActive || !this.currentConfiguration) {
            throw new Error('模拟输出尚未配置');
        }

        await abortableDelay(this.latencyMs, signal);
        this.sampleCounter += 1;

        const configuredFrequencyHz = this.currentConfiguration.frequencyHz;
        const gain = this.currentConfiguration.gain;
        const offsetPattern = [-1, 0, 1][this.sampleCounter % 3];
        const actualFrequencyHz = Math.min(
            IMPEDANCE_LIMITS.maxFrequencyHz,
            Math.max(
                IMPEDANCE_LIMITS.minFrequencyHz,
                Math.round(configuredFrequencyHz * (1 + offsetPattern * 0.00002))
            )
        );
        const logTerm = Math.log10(configuredFrequencyHz / 50_000 + 1);
        const ripple = 2.8 * Math.sin(configuredFrequencyHz / 420_000);
        const impedanceOhm = 38 + 12 * logTerm + ripple;
        const currentMa = Math.max(20, 200 + (gain - 2048) * 0.015);
        const voltageVrms = impedanceOhm * currentMa / 1000;
        const invalid = pointIndex === this.invalidPointIndex;

        return {
            pointIndex,
            configuredFrequencyHz,
            actualFrequencyHz,
            voltageVrms,
            currentMa,
            gain,
            stable: !invalid,
            valid: !invalid,
            deviceStatus: invalid ? 'SAMPLING_INVALID' : 'ACTIVE',
            faultCode: invalid ? 'SIM_SAMPLE_INVALID' : '',
            reason: invalid ? '模拟采样异常：用于验证无效点处理' : '',
            timestamp: new Date().toISOString(),
            simulation: true
        };
    }

    async stopOutput() {
        if (this.connected) await abortableDelay(this.latencyMs);
        this.outputActive = false;
    }

    ensureConnected() {
        if (!this.connected) throw new Error('模拟设备未连接');
    }
}
