export const IMPEDANCE_STATES = Object.freeze({
    DISCONNECTED: 'DISCONNECTED',
    CONNECTING: 'CONNECTING',
    READY: 'READY',
    CONFIGURING: 'CONFIGURING',
    SETTLING: 'SETTLING',
    MEASURING: 'MEASURING',
    RUNNING_SINGLE: 'RUNNING_SINGLE',
    RUNNING_SWEEP: 'RUNNING_SWEEP',
    STOPPING: 'STOPPING',
    COMPLETED: 'COMPLETED',
    FAULT: 'FAULT'
});

const ACTIVE_STATES = new Set([
    IMPEDANCE_STATES.CONFIGURING,
    IMPEDANCE_STATES.SETTLING,
    IMPEDANCE_STATES.MEASURING,
    IMPEDANCE_STATES.RUNNING_SINGLE,
    IMPEDANCE_STATES.RUNNING_SWEEP,
    IMPEDANCE_STATES.STOPPING
]);

export function createInitialImpedanceState({ simulation = false } = {}) {
    return Object.freeze({
        status: IMPEDANCE_STATES.DISCONNECTED,
        method: 'sweep',
        connected: false,
        safe: true,
        simulation,
        message: simulation ? '模拟设备未连接' : '真实硬件协议尚未配置',
        currentPoint: 0,
        totalPoints: 0,
        error: null
    });
}

export function isActiveImpedanceState(status) {
    return ACTIVE_STATES.has(status);
}

export function canSwitchImpedanceMethod(state) {
    return state.safe
        && state.status !== IMPEDANCE_STATES.CONNECTING
        && !isActiveImpedanceState(state.status);
}

export function canLeaveImpedanceMode(state) {
    return state.safe
        && state.status !== IMPEDANCE_STATES.CONNECTING
        && !isActiveImpedanceState(state.status);
}

export function transitionImpedanceState(state, event) {
    const type = event?.type;
    const patch = event?.patch || {};
    let nextStatus = state.status;
    let basePatch = {};

    switch (type) {
        case 'CONNECT':
            assertStatus(state, [IMPEDANCE_STATES.DISCONNECTED]);
            nextStatus = IMPEDANCE_STATES.CONNECTING;
            basePatch = { safe: true, error: null, message: '正在连接设备…' };
            break;
        case 'CONNECTED':
            assertStatus(state, [IMPEDANCE_STATES.CONNECTING]);
            nextStatus = IMPEDANCE_STATES.READY;
            basePatch = { connected: true, safe: true, error: null, message: '设备已就绪' };
            break;
        case 'CONNECT_FAILED':
            assertStatus(state, [IMPEDANCE_STATES.CONNECTING]);
            nextStatus = IMPEDANCE_STATES.DISCONNECTED;
            basePatch = { connected: false, safe: true, error: event.error || null, message: event.message || '连接失败' };
            break;
        case 'DISCONNECT':
            if (!state.safe) throw new Error('尚未确认设备进入安全状态，不能断开连接');
            assertStatus(state, [
                IMPEDANCE_STATES.READY,
                IMPEDANCE_STATES.COMPLETED,
                IMPEDANCE_STATES.FAULT,
                IMPEDANCE_STATES.DISCONNECTED
            ]);
            nextStatus = IMPEDANCE_STATES.DISCONNECTED;
            basePatch = {
                connected: false,
                safe: true,
                error: null,
                message: '设备已断开',
                currentPoint: 0,
                totalPoints: 0,
                currentFrequencyHz: null,
                lastMeasurement: null
            };
            break;
        case 'RESET_SESSION':
            if (!state.safe || state.status === IMPEDANCE_STATES.CONNECTING || isActiveImpedanceState(state.status)) {
                throw new Error(`状态 ${state.status} 尚未安全结束，不能新建测试`);
            }
            nextStatus = state.connected ? IMPEDANCE_STATES.READY : IMPEDANCE_STATES.DISCONNECTED;
            basePatch = {
                safe: true,
                error: null,
                message: state.connected ? '新测试已就绪' : '新测试待连接设备',
                currentPoint: 0,
                totalPoints: 0,
                currentFrequencyHz: null,
                lastMeasurement: null
            };
            break;
        case 'SET_METHOD':
            if (!canSwitchImpedanceMethod(state)) {
                throw new Error(`状态 ${state.status} 不允许切换测试方式`);
            }
            if (!['single', 'sweep'].includes(event.method)) {
                throw new Error(`未知测试方式: ${event.method}`);
            }
            basePatch = {
                method: event.method,
                message: event.method === 'single' ? '单点实时待开始' : '自动扫频待开始',
                currentPoint: 0,
                totalPoints: 0,
                currentFrequencyHz: null,
                lastMeasurement: null
            };
            break;
        case 'START':
            assertStatus(state, [IMPEDANCE_STATES.READY, IMPEDANCE_STATES.COMPLETED]);
            nextStatus = IMPEDANCE_STATES.CONFIGURING;
            basePatch = {
                safe: false,
                error: null,
                currentPoint: 0,
                totalPoints: event.totalPoints || 1,
                currentFrequencyHz: null,
                lastMeasurement: null,
                message: '正在配置测试点'
            };
            break;
        case 'NEXT_POINT':
            assertStatus(state, [IMPEDANCE_STATES.RUNNING_SINGLE, IMPEDANCE_STATES.RUNNING_SWEEP]);
            nextStatus = IMPEDANCE_STATES.CONFIGURING;
            basePatch = {
                message: '正在配置测试点',
                currentFrequencyHz: null
            };
            break;
        case 'CONFIGURED':
            assertStatus(state, [IMPEDANCE_STATES.CONFIGURING]);
            nextStatus = IMPEDANCE_STATES.SETTLING;
            basePatch = { message: '等待频率与采样稳定' };
            break;
        case 'STABLE':
            assertStatus(state, [IMPEDANCE_STATES.SETTLING]);
            nextStatus = IMPEDANCE_STATES.MEASURING;
            basePatch = { message: '正在读取当前点' };
            break;
        case 'SAMPLE_RECORDED':
            assertStatus(state, [IMPEDANCE_STATES.MEASURING]);
            nextStatus = state.method === 'single'
                ? IMPEDANCE_STATES.RUNNING_SINGLE
                : IMPEDANCE_STATES.RUNNING_SWEEP;
            basePatch = {
                currentPoint: event.currentPoint,
                message: state.method === 'single' ? '单点实时采集中' : '自动扫频运行中'
            };
            break;
        case 'STOP':
            if (
                (!isActiveImpedanceState(state.status)
                    && !(state.status === IMPEDANCE_STATES.FAULT && !state.safe))
                || state.status === IMPEDANCE_STATES.STOPPING
            ) {
                throw new Error(`状态 ${state.status} 不允许发起停止`);
            }
            nextStatus = IMPEDANCE_STATES.STOPPING;
            basePatch = { safe: false, message: '正在停止输出…' };
            break;
        case 'STOPPED':
            assertStatus(state, [IMPEDANCE_STATES.STOPPING]);
            nextStatus = state.connected ? IMPEDANCE_STATES.READY : IMPEDANCE_STATES.DISCONNECTED;
            basePatch = { safe: true, message: '测试已停止', error: null };
            break;
        case 'COMPLETE':
            assertStatus(state, [IMPEDANCE_STATES.RUNNING_SWEEP]);
            nextStatus = IMPEDANCE_STATES.COMPLETED;
            basePatch = { safe: true, message: '自动扫频已完成', currentPoint: state.totalPoints };
            break;
        case 'FAIL':
            if (!isActiveImpedanceState(state.status) && state.status !== IMPEDANCE_STATES.CONNECTING) {
                throw new Error(`状态 ${state.status} 不允许进入故障`);
            }
            nextStatus = IMPEDANCE_STATES.FAULT;
            basePatch = {
                safe: event.safe === true,
                error: event.error || null,
                message: event.message || '测试发生故障'
            };
            break;
        default:
            throw new Error(`未知状态事件: ${type}`);
    }

    return Object.freeze({ ...state, ...basePatch, ...patch, status: nextStatus });
}

function assertStatus(state, allowedStatuses) {
    if (!allowedStatuses.includes(state.status)) {
        throw new Error(`状态 ${state.status} 不允许该事件；允许状态: ${allowedStatuses.join(', ')}`);
    }
}
