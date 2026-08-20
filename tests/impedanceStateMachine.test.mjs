import test from 'node:test';
import assert from 'node:assert/strict';
import {
    canLeaveImpedanceMode,
    canSwitchImpedanceMethod,
    createInitialImpedanceState,
    IMPEDANCE_STATES,
    transitionImpedanceState
} from '../js/impedance/stateMachine.js';

function transition(state, type, extra = {}) {
    return transitionImpedanceState(state, { type, ...extra });
}

test('自动扫频状态按配置、判稳、采集和完成顺序推进', () => {
    let state = createInitialImpedanceState({ simulation: true });
    state = transition(state, 'CONNECT');
    state = transition(state, 'CONNECTED');
    state = transition(state, 'START', { totalPoints: 2 });
    assert.equal(state.status, IMPEDANCE_STATES.CONFIGURING);
    assert.equal(canLeaveImpedanceMode(state), false);

    state = transition(state, 'CONFIGURED');
    state = transition(state, 'STABLE');
    state = transition(state, 'SAMPLE_RECORDED', { currentPoint: 1 });
    assert.equal(state.status, IMPEDANCE_STATES.RUNNING_SWEEP);

    state = transition(state, 'NEXT_POINT');
    state = transition(state, 'CONFIGURED');
    state = transition(state, 'STABLE');
    state = transition(state, 'SAMPLE_RECORDED', { currentPoint: 2 });
    state = transition(state, 'COMPLETE');

    assert.equal(state.status, IMPEDANCE_STATES.COMPLETED);
    assert.equal(state.safe, true);
    assert.equal(canLeaveImpedanceMode(state), true);
});

test('运行中禁止切换测试方式，安全状态允许切换', () => {
    let state = createInitialImpedanceState();
    assert.equal(canSwitchImpedanceMethod(state), true);
    state = transition(state, 'SET_METHOD', { method: 'single' });
    state = transition(state, 'CONNECT');
    state = transition(state, 'CONNECTED');
    state = transition(state, 'START', { totalPoints: 1 });
    assert.equal(canSwitchImpedanceMethod(state), false);
    assert.throws(() => transition(state, 'SET_METHOD', { method: 'sweep' }), /不允许切换/);
});

test('连接过程中禁止切换方式或返回模式选择', () => {
    let state = createInitialImpedanceState({ simulation: true });
    state = transition(state, 'CONNECT');

    assert.equal(state.status, IMPEDANCE_STATES.CONNECTING);
    assert.equal(canSwitchImpedanceMethod(state), false);
    assert.equal(canLeaveImpedanceMode(state), false);
    assert.throws(() => transition(state, 'SET_METHOD', { method: 'single' }), /不允许切换/);
});

test('停止在运行态进入 STOPPING，确认停止后回到 READY', () => {
    let state = createInitialImpedanceState({ simulation: true });
    state = transition(state, 'CONNECT');
    state = transition(state, 'CONNECTED');
    state = transition(state, 'SET_METHOD', { method: 'single' });
    state = transition(state, 'START', { totalPoints: 1 });
    state = transition(state, 'CONFIGURED');
    state = transition(state, 'STABLE');
    state = transition(state, 'SAMPLE_RECORDED', { currentPoint: 1 });
    state = transition(state, 'STOP');
    assert.equal(state.status, IMPEDANCE_STATES.STOPPING);
    assert.equal(state.safe, false);
    state = transition(state, 'STOPPED');
    assert.equal(state.status, IMPEDANCE_STATES.READY);
    assert.equal(state.safe, true);
});

test('未确认安全的故障态允许重试停止，安全故障态拒绝多余停止', () => {
    let state = createInitialImpedanceState({ simulation: true });
    state = transition(state, 'CONNECT');
    state = transition(state, 'CONNECTED');
    state = transition(state, 'START', { totalPoints: 1 });
    state = transition(state, 'FAIL', { safe: false, error: new Error('停止失败') });
    assert.equal(state.status, IMPEDANCE_STATES.FAULT);
    assert.equal(state.safe, false);
    assert.throws(() => transition(state, 'DISCONNECT'), /不能断开连接/);

    state = transition(state, 'STOP');
    assert.equal(state.status, IMPEDANCE_STATES.STOPPING);
    state = transition(state, 'STOPPED');
    assert.equal(state.status, IMPEDANCE_STATES.READY);
    assert.equal(state.safe, true);

    state = transition(state, 'START', { totalPoints: 1 });
    state = transition(state, 'FAIL', { safe: true, error: new Error('采样失败') });
    assert.throws(() => transition(state, 'STOP'), /不允许发起停止/);
});

test('切换方式、开始下一轮和断开连接都会清除旧实时点状态', () => {
    const oldMeasurement = { pointIndex: 7, configuredFrequencyHz: 500_000, valid: true };
    let state = createInitialImpedanceState({ simulation: true });
    state = transition(state, 'CONNECT');
    state = transition(state, 'CONNECTED');
    state = transition(state, 'START', { totalPoints: 1 });
    state = transition(state, 'CONFIGURED');
    state = transition(state, 'STABLE');
    state = transition(state, 'SAMPLE_RECORDED', {
        currentPoint: 1,
        patch: { lastMeasurement: oldMeasurement, currentFrequencyHz: 500_000 }
    });
    state = transition(state, 'COMPLETE');

    state = transition(state, 'SET_METHOD', { method: 'single' });
    assert.equal(state.currentPoint, 0);
    assert.equal(state.totalPoints, 0);
    assert.equal(state.currentFrequencyHz, null);
    assert.equal(state.lastMeasurement, null);

    state = transition(state, 'START', { totalPoints: 1 });
    assert.equal(state.lastMeasurement, null);
    state = transition(state, 'STOP');
    state = transition(state, 'STOPPED');
    state = transition(state, 'DISCONNECT');
    assert.equal(state.status, IMPEDANCE_STATES.DISCONNECTED);
    assert.equal(state.currentPoint, 0);
    assert.equal(state.totalPoints, 0);
    assert.equal(state.lastMeasurement, null);
});

test('新建测试在安全态清空会话状态并保留连接与测试方式', () => {
    let state = createInitialImpedanceState({ simulation: true });
    state = transition(state, 'SET_METHOD', { method: 'single' });
    state = transition(state, 'CONNECT');
    state = transition(state, 'CONNECTED');
    state = transition(state, 'START', { totalPoints: 1 });
    state = transition(state, 'CONFIGURED');
    state = transition(state, 'STABLE');
    state = transition(state, 'SAMPLE_RECORDED', {
        currentPoint: 1,
        patch: { lastMeasurement: { pointIndex: 1 }, currentFrequencyHz: 1_000_000 }
    });
    state = transition(state, 'STOP');
    state = transition(state, 'STOPPED');
    state = transition(state, 'RESET_SESSION');

    assert.equal(state.status, IMPEDANCE_STATES.READY);
    assert.equal(state.connected, true);
    assert.equal(state.method, 'single');
    assert.equal(state.currentPoint, 0);
    assert.equal(state.totalPoints, 0);
    assert.equal(state.lastMeasurement, null);
    assert.equal(state.safe, true);
});

test('运行中或安全未确认时拒绝新建测试', () => {
    let running = createInitialImpedanceState({ simulation: true });
    running = transition(running, 'CONNECT');
    running = transition(running, 'CONNECTED');
    running = transition(running, 'START', { totalPoints: 1 });
    assert.throws(() => transition(running, 'RESET_SESSION'), /不能新建测试/);

    const unsafeFault = transition(running, 'FAIL', { safe: false, error: new Error('停止失败') });
    assert.throws(() => transition(unsafeFault, 'RESET_SESSION'), /不能新建测试/);
});
