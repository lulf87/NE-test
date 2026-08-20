import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSweepPlan } from '../js/impedance/domain.js';
import { MockImpedanceDeviceAdapter } from '../js/impedance/mockDeviceAdapter.js';
import { ImpedanceTestController } from '../js/impedance/sweepController.js';
import { IMPEDANCE_STATES } from '../js/impedance/stateMachine.js';

test('模拟自动扫频完成后停止输出并保留无效点原因', async () => {
    const adapter = new MockImpedanceDeviceAdapter({ latencyMs: 1, invalidPointIndex: 3 });
    const controller = new ImpedanceTestController({ adapter });
    await controller.connect();
    const plan = buildSweepPlan({ startHz: 50_000, endHz: 250_000, stepHz: 50_000 });

    await controller.startSweep(plan, { gain: 2048 });

    assert.equal(controller.getState().status, IMPEDANCE_STATES.COMPLETED);
    assert.equal(controller.getState().safe, true);
    assert.equal(adapter.outputActive, false);
    assert.equal(controller.getMeasurements().length, 5);
    assert.equal(controller.getMeasurements()[2].valid, false);
    assert.equal(controller.getMeasurements()[2].impedanceOhm, null);
    assert.match(controller.getMeasurements()[2].reason, /模拟采样异常/);
});

test('单点实时停止后不再推进样本并回到安全 READY', async () => {
    const adapter = new MockImpedanceDeviceAdapter({ latencyMs: 1 });
    const controller = new ImpedanceTestController({ adapter });
    await controller.connect();
    controller.setMethod('single');
    const runPromise = controller.startSingle({ frequencyHz: 1_000_000, gain: 2048 }, { refreshIntervalMs: 2 });

    await waitFor(() => controller.getMeasurements().length >= 2);
    await controller.stop();
    await runPromise;
    const stoppedCount = controller.getMeasurements().length;
    await new Promise((resolve) => setTimeout(resolve, 12));

    assert.equal(controller.getState().status, IMPEDANCE_STATES.READY);
    assert.equal(controller.getState().safe, true);
    assert.equal(adapter.outputActive, false);
    assert.equal(controller.getMeasurements().length, stoppedCount);
});

test('适配器未声明单点刷新周期时拒绝沿用模拟默认值', async () => {
    const adapter = new MockImpedanceDeviceAdapter({ latencyMs: 0 });
    adapter.singleRefreshIntervalMs = null;
    const controller = new ImpedanceTestController({ adapter });
    await controller.connect();
    controller.setMethod('single');

    assert.throws(
        () => controller.startSingle({ frequencyHz: 1_000_000, gain: 2048 }),
        /未配置有效的单点刷新周期/
    );
    assert.equal(controller.getState().status, IMPEDANCE_STATES.READY);
});

test('适配器忽略取消信号时，停止后到达的旧采样不会写入结果', async () => {
    const adapter = new NonAbortAwareMeasureAdapter();
    const controller = new ImpedanceTestController({ adapter });
    await controller.connect();
    controller.setMethod('single');

    const runPromise = controller.startSingle(
        { frequencyHz: 1_000_000, gain: 2048 },
        { refreshIntervalMs: 1 }
    );
    await adapter.measureStarted;
    await controller.stop();

    assert.equal(controller.getState().status, IMPEDANCE_STATES.READY);
    assert.equal(controller.getMeasurements().length, 0);

    adapter.releaseMeasure();
    await runPromise;
    assert.equal(controller.getState().status, IMPEDANCE_STATES.READY);
    assert.equal(controller.getMeasurements().length, 0);
});

test('停止后适配器迟到的普通错误不会覆盖安全停止结果', async () => {
    const adapter = new NonAbortAwareMeasureAdapter({ rejectAfterRelease: true });
    const controller = new ImpedanceTestController({ adapter });
    await controller.connect();
    controller.setMethod('single');

    const runPromise = controller.startSingle(
        { frequencyHz: 1_000_000, gain: 2048 },
        { refreshIntervalMs: 1 }
    );
    await adapter.measureStarted;
    await controller.stop();
    adapter.releaseMeasure();
    await runPromise;

    assert.equal(controller.getState().status, IMPEDANCE_STATES.READY);
    assert.equal(controller.getState().safe, true);
    assert.equal(controller.getMeasurements().length, 0);
});

test('最后一点自动停机与人工停止并发时保持 READY，不误入故障', async () => {
    const adapter = new CompletionRaceAdapter();
    const controller = new ImpedanceTestController({ adapter });
    await controller.connect();
    const plan = buildSweepPlan({ startHz: 50_000, endHz: 50_000, stepHz: 50_000 });

    const runPromise = controller.startSweep(plan, { gain: 2048 });
    await adapter.autoStopStarted;
    await controller.stop();
    adapter.releaseAutoStop();
    await runPromise;

    assert.equal(controller.getState().status, IMPEDANCE_STATES.READY);
    assert.equal(controller.getState().safe, true);
    assert.equal(adapter.outputActive, false);
    assert.equal(controller.getMeasurements().length, 1);
});

test('首次安全停止失败后可由用户重试并恢复 READY', async () => {
    const adapter = new RecoverableStopFailureAdapter();
    const controller = new ImpedanceTestController({ adapter });
    await controller.connect();
    controller.setMethod('single');

    await assert.rejects(
        controller.startSingle({ frequencyHz: 1_000_000, gain: 2048 }),
        /模拟采集故障/
    );
    assert.equal(controller.getState().status, IMPEDANCE_STATES.FAULT);
    assert.equal(controller.getState().safe, false);
    await assert.rejects(controller.disconnect(), /重试安全停止/);

    await controller.stop();
    assert.equal(controller.getState().status, IMPEDANCE_STATES.READY);
    assert.equal(controller.getState().safe, true);
    assert.equal(adapter.stopCallCount, 2);
});

test('适配器意外抛出 AbortError 也会执行安全停止并进入故障态', async () => {
    const adapter = new UnexpectedAbortErrorAdapter();
    const controller = new ImpedanceTestController({ adapter });
    await controller.connect();
    const plan = buildSweepPlan({ startHz: 50_000, endHz: 50_000, stepHz: 50_000 });

    await assert.rejects(
        controller.startSweep(plan, { gain: 2048 }),
        (error) => error.name === 'AbortError' && /unexpected adapter abort/.test(error.message)
    );

    assert.equal(controller.getState().status, IMPEDANCE_STATES.FAULT);
    assert.equal(controller.getState().safe, true);
    assert.equal(adapter.stopCallCount, 1);
});

test('模拟数据标记由控制器边界强制，不依赖设备原始字段', async () => {
    const adapter = new MissingSimulationMarkerAdapter();
    const controller = new ImpedanceTestController({ adapter });
    await controller.connect();
    const plan = buildSweepPlan({ startHz: 50_000, endHz: 50_000, stepHz: 50_000 });

    await controller.startSweep(plan, { gain: 2048 });

    assert.equal(controller.getMeasurements()[0].simulation, true);
});

test('新建测试清空控制器结果但保留设备连接和测试方式', async () => {
    const adapter = new MockImpedanceDeviceAdapter({ latencyMs: 0 });
    const controller = new ImpedanceTestController({ adapter });
    await controller.connect();
    const plan = buildSweepPlan({ startHz: 50_000, endHz: 50_000, stepHz: 50_000 });
    await controller.startSweep(plan, { gain: 2048 });

    controller.resetSession();

    assert.equal(controller.getMeasurements().length, 0);
    assert.equal(controller.getState().status, IMPEDANCE_STATES.READY);
    assert.equal(controller.getState().connected, true);
    assert.equal(controller.getState().method, 'sweep');
    assert.equal(controller.getState().currentPoint, 0);
});

class NonAbortAwareMeasureAdapter extends MockImpedanceDeviceAdapter {
    constructor({ rejectAfterRelease = false } = {}) {
        super({ latencyMs: 0 });
        this.rejectAfterRelease = rejectAfterRelease;
        this.measureStarted = new Promise((resolve) => { this.markMeasureStarted = resolve; });
        this.measureGate = new Promise((resolve) => { this.releaseMeasure = resolve; });
    }

    async measure({ pointIndex }) {
        this.ensureConnected();
        this.markMeasureStarted();
        await this.measureGate;
        if (this.rejectAfterRelease) throw new Error('停止后迟到的适配器错误');
        return {
            pointIndex,
            configuredFrequencyHz: this.currentConfiguration.frequencyHz,
            actualFrequencyHz: this.currentConfiguration.frequencyHz,
            voltageVrms: 10,
            currentMa: 200,
            gain: this.currentConfiguration.gain,
            stable: true,
            valid: true,
            deviceStatus: 'ACTIVE',
            simulation: true
        };
    }
}

class CompletionRaceAdapter extends MockImpedanceDeviceAdapter {
    constructor() {
        super({ latencyMs: 0 });
        this.stopCallCount = 0;
        this.autoStopStarted = new Promise((resolve) => { this.markAutoStopStarted = resolve; });
        this.autoStopGate = new Promise((resolve) => { this.releaseAutoStop = resolve; });
    }

    async stopOutput() {
        this.stopCallCount += 1;
        if (this.stopCallCount === 1) {
            this.markAutoStopStarted();
            await this.autoStopGate;
        }
        await super.stopOutput();
    }
}

class RecoverableStopFailureAdapter extends MockImpedanceDeviceAdapter {
    constructor() {
        super({ latencyMs: 0 });
        this.stopCallCount = 0;
    }

    async configurePoint() {
        throw new Error('模拟采集故障');
    }

    async stopOutput() {
        this.stopCallCount += 1;
        if (this.stopCallCount === 1) throw new Error('模拟首次停止失败');
        await super.stopOutput();
    }
}

class UnexpectedAbortErrorAdapter extends MockImpedanceDeviceAdapter {
    constructor() {
        super({ latencyMs: 0 });
        this.stopCallCount = 0;
    }

    async configurePoint() {
        const error = new Error('unexpected adapter abort');
        error.name = 'AbortError';
        throw error;
    }

    async stopOutput() {
        this.stopCallCount += 1;
        await super.stopOutput();
    }
}

class MissingSimulationMarkerAdapter extends MockImpedanceDeviceAdapter {
    constructor() {
        super({ latencyMs: 0 });
    }

    async measure(options) {
        const measurement = await super.measure(options);
        return { ...measurement, simulation: false };
    }
}

async function waitFor(predicate, timeoutMs = 500) {
    const started = Date.now();
    while (!predicate()) {
        if (Date.now() - started > timeoutMs) throw new Error('等待条件超时');
        await new Promise((resolve) => setTimeout(resolve, 2));
    }
}
