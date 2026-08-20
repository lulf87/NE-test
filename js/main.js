// 主应用逻辑

import { initSerial, closeSerial, writeToSerial, isSerialConnected, setDataReceivedCallback } from './serial.js';
import { buildTemperatureRequest, buildParameterFrame, buildDischargeControlFrame, buildSetFrequencyFrame, buildSetCurrentFrame, buildSetMaxCurrentFrame, buildSetTimeFrame, processFrame, CMD } from './protocol.js';
import { showMessage, formatTimestamp, formatFilenameTimestamp, deepClone } from './utils.js';
import HeatmapViewer from './heatmap.js';
import Heatmap3D from './heatmap3d.js';
import { generatePDFReport, exportToCSV, exportTemperatureRiseToCSV } from './report.js';
import { initDebugMode } from './debugMode.js';
import {
    computeTemperatureRiseResults,
    computeTemperatureRiseMatrixResults,
    computeTemperatureRiseMatrix
} from './temperatureRise.js';

// 全局状态
let heatmapViewer = null;
let heatmap3D = null;
let currentView = '3d'; // 当前视图：'2d' 或 '3d'
let firstReadTemp = true;
let isStartElec = false;
let labelError = true;
let oneSaveFileFlag = true;
let currentDate = '';
let currentTestParams = {};
let progressBar = null;
let tempReadingTimer = null; // 测试结束后持续读取温度定时器
let sessionMaxRiseData = null; // 记录6秒内每个点最高温升对应的原始温度数据
let baselineInfo = null;
let latestTemperatureRiseResults = null;
let sessionTemperatureRiseResults = null;
let testStartTime = null;
let elapsedTimer = null;
let thermalOperationActive = false;
let debugController = null;
let isDebugMode = false;
let debugStatusText = '';
let debugSourceLabel = '';
let debugDataType = '';
let debugAlgorithmNote = '';
let directTemperatureRiseDebug = false;
const isDebugQueryMode = new URLSearchParams(window.location.search).get('debug') === '1';
const debugConsoleState = {
    errors: [],
    warnings: [],
    pageErrors: []
};
let debugConsoleHooked = false;

if (isDebugQueryMode) {
    ensureConsoleDiagnostics();
}

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    console.log('应用初始化...');

    // 初始化2D热力图
    try {
        heatmapViewer = new HeatmapViewer('heatmap2d');
        console.log('✅ 2D热力图初始化成功');
    } catch (error) {
        console.error('❌ 2D热力图初始化失败:', error);
    }

    // 初始化3D热力图
    try {
        if (window.THREE) {
            heatmap3D = new Heatmap3D('heatmap3d');
            console.log('✅ 3D热力图初始化成功');
        } else {
            console.error('❌ Three.js未加载，3D功能不可用');
            showMessage('错误', 'Three.js库未加载，请刷新页面重试');
        }
    } catch (error) {
        console.error('❌ 3D热力图初始化失败:', error);
        showMessage('错误', '3D热力图初始化失败: ' + error.message);
    }

    // 默认显示3D视图
    switchView('3d');

    // 绑定事件监听器
    bindEventListeners();

    // 初始化进度条
    progressBar = {
        container: document.getElementById('progressContainer'),
        fill: document.getElementById('progressFill'),
        text: document.getElementById('progressText')
    };

    console.log('应用初始化完成');
});

/**
 * 绑定事件监听器
 */
function bindEventListeners() {
    // 连接按钮
    document.getElementById('connectBtn').addEventListener('click', handleConnect);
    document.getElementById('disconnectBtn').addEventListener('click', handleDisconnect);

    // 测试控制按钮
    document.getElementById('startTestBtn').addEventListener('click', handleStartTest);
    document.getElementById('stopTestBtn').addEventListener('click', handleStopTest);

    // 报告导出按钮
    document.getElementById('exportReportBtn').addEventListener('click', handleExportReport);
    document.getElementById('exportDataBtn').addEventListener('click', handleExportData);
    document.getElementById('bottomExportReportBtn')?.addEventListener('click', handleExportReport);
    document.getElementById('bottomExportDataBtn')?.addEventListener('click', handleExportData);
    document.getElementById('readTempBtn').addEventListener('click', handleReadTemp);

    // 输入验证
    document.getElementById('electric').addEventListener('blur', validateCurrentInput);
    document.getElementById('times').addEventListener('blur', validateTimeInput);

    // 窗口控制按钮
    bindWindowControls();

    // 设置数据接收回调
    setDataReceivedCallback(handleSerialData);

    // 绑定电流详情折叠功能
    bindCurrentDetailCollapse();

    // 绑定视图切换功能
    bindViewToggle();

    // 绑定视图工具栏
    bindViewTools();

    // 绑定调试模式
    bindDebugMode();

    // 阈值为空时默认不判定；输入后重新计算显示状态
    document.getElementById('tempRiseThreshold')?.addEventListener('input', () => {
        if (directTemperatureRiseDebug && heatmap3D?.getTemperatureRiseMatrix()) {
            applyTemperatureRiseMatrixForDebug(heatmap3D.getTemperatureRiseMatrix(), {
                sampleTime: latestTemperatureRiseResults?.sessionMaxRiseTime || formatTimestamp(),
                updateSession: true
            });
        } else if (heatmap3D?.data && baselineInfo) {
            updateTemperatureRiseResults(heatmap3D.data, { sampleTime: formatTimestamp() });
        } else {
            updateResultPanel();
        }
    });

    updateResultPanel();
    updateStatusBar();
    updateHeatmapEmptyState();
}

function bindDebugMode() {
    debugController = initDebugMode({
        isInitialDebug: isDebugQueryMode,
        applyTemperatureSample,
        applyTemperatureRiseMatrixForDebug,
        resetDebugSession,
        applyDebugMeta,
        onDebugModeChange: setDebugMode,
        onDebugStatusChange: setDebugStatus,
        showMessage
    });
    updateDebugDiagnosticsExposure();
}

/**
 * 绑定视图切换功能
 */
function bindViewToggle() {
    const view2DBtn = document.getElementById('view2DBtn');
    const view3DBtn = document.getElementById('view3DBtn');

    if (view2DBtn) {
        view2DBtn.addEventListener('click', () => switchView('2d'));
    }

    if (view3DBtn) {
        view3DBtn.addEventListener('click', () => switchView('3d'));
    }
}

/**
 * 绑定2D/3D视图工具栏
 */
function bindViewTools() {
    document.getElementById('zoomInBtn')?.addEventListener('click', () => heatmap3D?.zoomIn());
    document.getElementById('zoomOutBtn')?.addEventListener('click', () => heatmap3D?.zoomOut());
    document.getElementById('fitViewBtn')?.addEventListener('click', () => {
        if (heatmap3D) {
            heatmap3D.fitView({ saveAsInitial: false });
            heatmap3D.hasUserAdjustedView = false;
        }
    });
    document.getElementById('resetViewBtn')?.addEventListener('click', () => heatmap3D?.resetView());
}

/**
 * 切换2D/3D视图
 */
function switchView(view) {
    currentView = view;

    const heatmap2d = document.getElementById('heatmap2d');
    const heatmap3d = document.getElementById('heatmap3d');
    const view2DBtn = document.getElementById('view2DBtn');
    const view3DBtn = document.getElementById('view3DBtn');

    if (view === '2d') {
        // 切换到2D视图
        heatmap2d.classList.add('active');
        heatmap3d.classList.remove('active');
        view2DBtn.classList.add('active');
        view3DBtn.classList.remove('active');

        requestAnimationFrame(() => {
            // 确保2D视图有数据（从3D视图同步）
            if (heatmap3D && heatmap3D.data && heatmapViewer) {
                // 使用setTemperatureData来正确设置数据
                heatmapViewer.setTemperatureData(heatmap3D.data, false);
                heatmapViewer.setBaselineInfo(heatmap3D.getBaselineInfo());
            }
            if (heatmapViewer) {
                heatmapViewer.handleResize();
                heatmapViewer.draw();
            }

            const panel = document.querySelector('#heatmap2d');
            const canvas = document.querySelector('#heatmap2d canvas');
            console.log('[2D] panel rect', panel.getBoundingClientRect());
            console.log('[2D] canvas size', canvas?.width, canvas?.height);
        });
    } else {
        // 切换到3D视图
        heatmap2d.classList.remove('active');
        heatmap3d.classList.add('active');
        view2DBtn.classList.remove('active');
        view3DBtn.classList.add('active');

        // 确保3D渲染器尺寸正确
        requestAnimationFrame(() => {
            if (heatmap3D && heatmap3D.handleResize) {
                heatmap3D.handleResize();
                if (!heatmap3D.hasUserAdjustedView) {
                    heatmap3D.fitView({ saveAsInitial: !heatmap3D.hasAutoFitted });
                }
                heatmap3D.needsUpdate = true;
            }
        });
    }

    updateViewToolState();
    updateHeatmapEmptyState();
}

function updateViewToolState() {
    const buttons = ['zoomInBtn', 'zoomOutBtn', 'fitViewBtn', 'resetViewBtn']
        .map((id) => document.getElementById(id))
        .filter(Boolean);
    buttons.forEach((button) => {
        button.disabled = currentView !== '3d';
    });
}

/**
 * 绑定电流详情折叠功能
 */
function bindCurrentDetailCollapse() {
    const header = document.getElementById('currentDetailHeader');
    const content = document.getElementById('currentDetailContent');
    const icon = document.getElementById('currentDetailIcon');

    header.addEventListener('click', () => {
        const isExpanded = content.style.display !== 'none';

        if (isExpanded) {
            content.style.display = 'none';
            header.classList.remove('expanded');
        } else {
            content.style.display = 'block';
            header.classList.add('expanded');
        }
    });
}

/**
 * 绑定窗口控制按钮
 */
function bindWindowControls() {
    // 最小化
    document.getElementById('minimizeBtn').addEventListener('click', () => {
        console.log('最小化');
        // 浏览器环境无法最小化
    });

    // 最大化/还原
    let isMaximized = false;
    document.getElementById('maximizeBtn').addEventListener('click', () => {
        if (!isMaximized) {
            document.body.requestFullscreen();
            isMaximized = true;
        } else {
            document.exitFullscreen();
            isMaximized = false;
        }
    });

    // 关闭
    document.getElementById('closeBtn').addEventListener('click', () => {
        if (confirm('确定要关闭应用吗？')) {
            closeSerial();
            window.close();
        }
    });
}

/**
 * 处理连接
 */
async function handleConnect() {
    console.log('开始连接串口...');
    const success = await initSerial();

    if (success) {
        console.log('✅ 串口连接成功');
        const led = document.getElementById('ledIndicator');
        if (led) {
            led.classList.add('connected');
        }

        // 更新状态标签
        const ledLabel = document.querySelector('.led-label');
        if (ledLabel) {
            ledLabel.textContent = '在线';
        }

        document.getElementById('connectBtn').disabled = true;
        document.getElementById('disconnectBtn').disabled = false;
        document.getElementById('startTestBtn').disabled = false;
        document.getElementById('readTempBtn').disabled = false;

        updateStatusBar({ dataStatus: '待采集', alarmStatus: '正常' });
        showMessage('连接成功', '设备已连接', 'success');
    } else {
        console.error('❌ 串口连接失败');
    }
}

/**
 * 处理断开连接
 */
async function handleDisconnect() {
    if (thermalOperationActive || tempReadingTimer) {
        showMessage('不能断开设备', '热效应测试仍在运行或正在持续采集温度，请先完成停止流程。', 'warning');
        return false;
    }

    await closeSerial();
    if (isSerialConnected()) {
        showMessage('断开失败', '串口尚未安全关闭，请重试或检查设备连接。', 'warning');
        return false;
    }
    thermalOperationActive = false;

    const led = document.getElementById('ledIndicator');
    if (led) {
        led.classList.toggle('connected', isDebugMode);
    }

    // 更新状态标签
    const ledLabel = document.querySelector('.led-label');
    if (ledLabel) {
        ledLabel.textContent = isDebugMode ? '模拟在线' : '离线';
    }

    document.getElementById('connectBtn').disabled = false;
    document.getElementById('disconnectBtn').disabled = true;
    document.getElementById('startTestBtn').disabled = true;
    document.getElementById('stopTestBtn').disabled = true;
    document.getElementById('readTempBtn').disabled = true;
    document.getElementById('exportReportBtn').disabled = true;
    document.getElementById('exportDataBtn').disabled = true;
    document.getElementById('bottomExportReportBtn').disabled = true;
    document.getElementById('bottomExportDataBtn').disabled = true;
    lockTestParameters(false);
    stopElapsedTimer();
    testStartTime = null;
    updateStatusBar({ dataStatus: '未连接', alarmStatus: '正常' });

    // 隐藏进度条
    if (progressBar) {
        progressBar.container.style.display = 'none';
    }
    return true;
}

/**
 * 处理开始测试
 */
function handleStartTest() {
    // 验证连接
    if (!isSerialConnected()) {
        showMessage('错误', '未连接设备，请先连接');
        return;
    }

    // 验证测试人员
    const peopleTest = document.getElementById('peopleTest').value.trim();
    if (!peopleTest) {
        showMessage('错误', '请输入测试人员姓名');
        return;
    }

    // 验证报告编号
    const reportCode = document.getElementById('reportCode').value.trim();
    if (!reportCode) {
        showMessage('错误', '请输入报告编号');
        return;
    }

    // 重置状态
    firstReadTemp = true;  // 重置首次读取标志
    isStartElec = true;
    thermalOperationActive = true;
    oneSaveFileFlag = true;
    labelError = true;
    currentDate = formatTimestamp();

    // 清除之前的最高温升数据
    sessionMaxRiseData = null;
    baselineInfo = null;
    latestTemperatureRiseResults = null;
    sessionTemperatureRiseResults = null;
    updateResultPanel();
    if (tempReadingTimer) {
        clearInterval(tempReadingTimer);
        tempReadingTimer = null;
    }

    // 3D热力图已在初始化时准备好，无需重置

    // 保存参数
    currentTestParams = {
        peopleTest: peopleTest,
        reportCode: reportCode,
        thickness: parseInt(document.getElementById('thickness').value),
        electric: document.getElementById('electric').value,
        times: document.getElementById('times').value
    };

    lockTestParameters(true);
    startElapsedTimer();
    updateStatusBar({ dataStatus: '等待参数设置', alarmStatus: '正常' });

    // 开始参数设置流程
    startParameterSetting().catch(error => {
        console.error('参数设置失败:', error);
        showMessage('错误', '参数设置失败: ' + error.message);
        abortTestStart();
    });
}

/**
 * 开始参数设置
 */
async function startParameterSetting() {
    const thickness = parseInt(document.getElementById('thickness').value);
    const electricInput = document.getElementById('electric').value;
    const times = parseInt(document.getElementById('times').value);

    // 解析电流值（去掉单位）- 使用与Qt相同的正则表达式
    const electricMatch = electricInput.match(/([+-]?\d*\.?\d+)/);
    let electric = electricMatch ? parseFloat(electricMatch[1]) : 0;

    // 验证电流值范围
    if (electric <= 0 || electric > 5000) {
        showMessage('错误', `电流值超出范围: ${electric}mA (有效范围: 1-5000mA)`);
        abortTestStart();
        return;
    }

    // 获取电流偏移量
    const currentOffsetInput = document.getElementById('currentOffset');
    const currentOffset = parseFloat(currentOffsetInput.value) || 0;

    // 应用电流偏移量：用户设置值 + 偏移量 = 实际发送给设备的电流
    const adjustedElectric = Math.round(electric + currentOffset);

    // 验证调整后的电流值
    if (adjustedElectric <= 0) {
        showMessage('错误', `调整后的电流值无效: ${adjustedElectric}mA (电流 + 偏移量必须 > 0)`);
        abortTestStart();
        return;
    }

    // 计算最大电流（基于修正后的电流值）- 与Qt版本一致: value * (1 + 0.2) + 50
    const maxCurrent = Math.round(adjustedElectric * 1.2 + 50);

    console.log('参数设置详情:', {
        原始输入: electricInput,
        解析的电流值: electric,
        电流偏移量: currentOffset,
        实际发送电流: adjustedElectric,
        最大电流限制: maxCurrent
    });

    // 更新电流详细信息显示（在折叠区域中）
    updateCurrentDetailInfo(electric, currentOffset, adjustedElectric, maxCurrent);

    console.log(`电流设置: ${electric}mA + 偏移量${currentOffset}mA = ${adjustedElectric}mA`);
    console.log(`最大电流: ${maxCurrent}mA`);

    // 构建并发送参数设置帧（使用修正后的电流值）- 使用Qt版本协议
    const frame = buildParameterFrame(thickness, adjustedElectric, times, maxCurrent);

    if (!frame) {
        console.error('构建参数设置帧失败');
        showMessage('错误', '无法构建参数设置帧，请检查输入值');
        abortTestStart();
        return;
    }

    const sent = await writeToSerial(frame);

    if (sent) {
        console.log('✅ 参数设置命令已发送，等待设备应答...');
        console.log('发送的帧数据:', {
            厚度mm: thickness,
            厚度值: thickness === 5 ? '0x04' : thickness === 10 ? '0x03' : thickness === 15 ? '0x02' : thickness === 20 ? '0x01' : '0x04',
            电流: adjustedElectric,
            最大电流: maxCurrent,
            时间: times
        });
    } else {
        console.error('发送参数设置命令失败');
        showMessage('发送失败', '无法发送参数设置命令，请检查串口连接');
        abortTestStart();
    }
}

function abortTestStart() {
    isStartElec = false;
    thermalOperationActive = false;
    lockTestParameters(false);
    stopElapsedTimer();
    updateStatusBar({ dataStatus: '参数设置失败', alarmStatus: '正常' });
    updateResultPanel();
}

/**
 * 更新电流详细信息
 */
function updateCurrentDetailInfo(setCurrent, offset, actualCurrent, maxCurrent) {
    document.getElementById('detailSetCurrent').textContent = `${setCurrent} mA`;
    document.getElementById('detailCurrentOffset').textContent = `${offset > 0 ? '+' : ''}${offset} mA`;
    document.getElementById('detailActualCurrent').textContent = `${actualCurrent} mA`;
    document.getElementById('detailMaxCurrent').textContent = `${maxCurrent} mA`;
}

/**
 * 更新实时电流显示
 */
function updateRealtimeCurrent(current) {
    const realtimeItem = document.getElementById('detailRealtimeCurrent');
    const realtimeValue = document.getElementById('detailRealtimeValue');

    if (current !== undefined && current !== null) {
        realtimeItem.style.display = 'flex';
        realtimeValue.textContent = `${current} mA`;
    } else {
        realtimeItem.style.display = 'none';
    }
}

function getConfiguredThreshold() {
    const input = document.getElementById('tempRiseThreshold');
    const rawValue = input?.value.trim() || '';
    if (!rawValue) return undefined;

    const threshold = Number(rawValue);
    return Number.isFinite(threshold) ? threshold : undefined;
}

function getTemperatureOffsetForExport() {
    const input = document.getElementById('tempOffset');
    return Number(input?.value) || 0;
}

function applyTemperatureSample(temperatureMatrix, options = {}) {
    const {
        isBaseline = false,
        sampleTime = formatTimestamp(),
        updateSession = true
    } = options;

    if (!temperatureMatrix || !heatmap3D) {
        updateResultPanel();
        return null;
    }

    directTemperatureRiseDebug = false;

    if (isBaseline || !baselineInfo) {
        heatmap3D.setTemperatureData(temperatureMatrix, true);
        baselineInfo = heatmap3D.getBaselineInfo();
        if (heatmapViewer) {
            heatmapViewer.setBaselineInfo(baselineInfo);
            heatmapViewer.setTemperatureData(temperatureMatrix, false);
        }
        updateHeatmapEmptyState();
        if (isBaseline && !updateSession) {
            enableDataActions();
            return null;
        }
    }

    heatmap3D.setBaselineInfo(baselineInfo);
    heatmap3D.setTemperatureData(temperatureMatrix, false);
    sync2DHeatmap(temperatureMatrix);
    const result = updateTemperatureRiseResults(temperatureMatrix, {
        sampleTime,
        updateSession
    });
    enableDataActions();
    updateStatusBar();
    return result;
}

function applyTemperatureRiseMatrixForDebug(temperatureRiseMatrix, options = {}) {
    const {
        sampleTime = formatTimestamp(),
        updateSession = true
    } = options;

    if (!temperatureRiseMatrix || !heatmap3D) {
        updateResultPanel();
        return null;
    }

    directTemperatureRiseDebug = true;
    baselineInfo = null;
    heatmap3D.setTemperatureRiseData(temperatureRiseMatrix);
    heatmapViewer?.setTemperatureRiseData(temperatureRiseMatrix);

    latestTemperatureRiseResults = computeTemperatureRiseMatrixResults(temperatureRiseMatrix, {
        previousSessionResult: updateSession ? sessionTemperatureRiseResults : null,
        sampleTime,
        threshold: getConfiguredThreshold(),
        temperatureOffset: getTemperatureOffsetForExport(),
        applyTemperatureOffsetToResult: false
    });
    if (updateSession) {
        sessionTemperatureRiseResults = latestTemperatureRiseResults;
    }

    updateResultPanel();
    enableDataActions();
    updateHeatmapEmptyState();
    updateStatusBar();
    return latestTemperatureRiseResults;
}

function updateTemperatureRiseResults(temperatureMatrix, {
    sampleTime = formatTimestamp(),
    updateSession = true
} = {}) {
    if (!temperatureMatrix || !baselineInfo) {
        updateResultPanel();
        return null;
    }

    latestTemperatureRiseResults = computeTemperatureRiseResults(temperatureMatrix, baselineInfo, {
        previousSessionResult: updateSession ? sessionTemperatureRiseResults : null,
        sampleTime,
        threshold: getConfiguredThreshold(),
        temperatureOffset: getTemperatureOffsetForExport(),
        applyTemperatureOffsetToResult: false
    });
    if (updateSession) {
        sessionTemperatureRiseResults = latestTemperatureRiseResults;
    }

    updateResultPanel();
    return latestTemperatureRiseResults;
}

function enableDataActions() {
    document.getElementById('exportReportBtn').disabled = false;
    document.getElementById('exportDataBtn').disabled = false;
    document.getElementById('bottomExportReportBtn').disabled = false;
    document.getElementById('bottomExportDataBtn').disabled = false;
}

function resetDebugSession() {
    baselineInfo = null;
    latestTemperatureRiseResults = null;
    sessionTemperatureRiseResults = null;
    sessionMaxRiseData = null;
    directTemperatureRiseDebug = false;
    heatmapViewer?.reset();
    updateResultPanel();
    updateHeatmapEmptyState();
}

function applyDebugMeta(meta = {}, { sourceLabel = '调试模式', dataType = '', algorithmNote = '' } = {}) {
    debugSourceLabel = sourceLabel;
    debugDataType = dataType;
    debugAlgorithmNote = algorithmNote;
    currentDate = meta.date || formatTimestamp();

    currentTestParams = {
        peopleTest: meta.peopleTest || '调试人员',
        reportCode: meta.reportCode || 'DEBUG',
        thickness: parseThickness(meta.thickness),
        electric: meta.electric || '',
        times: meta.times || ''
    };

    setInputValue('peopleTest', currentTestParams.peopleTest);
    setInputValue('reportCode', currentTestParams.reportCode);
    setInputValue('electric', currentTestParams.electric);
    setInputValue('times', currentTestParams.times);
    setInputValue('thickness', String(currentTestParams.thickness));
    setInputValue('tempRiseThreshold', Number.isFinite(meta.threshold) ? String(meta.threshold) : '');
}

function updateResultPanel() {
    const result = latestTemperatureRiseResults;

    setText('resultTestStatus', getCurrentTestStatusText());
    setText('currentMaxRiseValue', formatRise(result?.currentMaxRise));
    setText('currentMaxRisePoint', formatRisePoint(result?.currentMaxRisePoint, '暂无温度数据'));
    setText('sessionMaxRiseValue', formatRise(result?.sessionMaxRise));
    setText('sessionMaxRisePoint', formatRisePoint(result?.sessionMaxRisePoint, '暂无温度数据'));
    setText('sessionMaxRiseTime', result?.sessionMaxRiseTime ? `出现时间 ${result.sessionMaxRiseTime}` : '出现时间 --');
    setText('passFailStatus', result?.passFailStatus || '未判定');
    setText('thresholdDisplay', result?.thresholdConfigured ? `阈值：${result.threshold.toFixed(2)}℃` : '阈值：未配置');
    setText('maxTempDisplay', result
        ? `最高温升：${result.sessionMaxRise.toFixed(2)}℃（${formatRisePoint(result.sessionMaxRisePoint)}）`
        : '--');

    const passFailEl = document.getElementById('passFailStatus');
    if (passFailEl) {
        passFailEl.classList.remove('status-pass', 'status-fail', 'status-pending');
        passFailEl.classList.add(result?.passFailStatus === '合格'
            ? 'status-pass'
            : result?.passFailStatus === '不合格'
                ? 'status-fail'
                : 'status-pending');
    }

    const list = document.getElementById('topRisePointsList');
    if (list) {
        list.innerHTML = '';
        const points = result?.currentTopRisePoints || [];
        if (points.length === 0) {
            const item = document.createElement('li');
            item.className = 'empty-list-item';
            item.textContent = '暂无温度数据';
            list.appendChild(item);
        } else {
            points.forEach((point) => {
                const item = document.createElement('li');
                item.innerHTML = `
                    <span>${point.pointId}，行 ${point.position.row}，列 ${point.position.col}</span>
                    <strong>${point.temperatureRise.toFixed(2)}℃</strong>
                `;
                list.appendChild(item);
            });
        }
    }
}

function getCurrentTestStatusText() {
    if (isDebugMode) return debugStatusText || (latestTemperatureRiseResults ? '调试完成' : '调试待加载');
    if (!labelError) return '异常';
    if (thermalOperationActive || tempReadingTimer || isStartElec) return '测试中';
    if (latestTemperatureRiseResults) return '已完成';
    return '待开始';
}

function updateStatusBar({ dataStatus, alarmStatus } = {}) {
    setText('statusMode', isDebugMode ? '调试' : '设备');
    setText('statusDevice', isDebugMode ? '模拟在线' : (isSerialConnected() ? '在线' : '离线'));
    setText('statusTest', getCurrentTestStatusText());
    setText('statusCurrent', document.getElementById('detailRealtimeValue')?.textContent || '--');
    setText('statusElapsed', formatElapsedTime());
    if (dataStatus) setText('statusData', dataStatus);
    if (alarmStatus) setText('statusAlarm', alarmStatus);
}

function startElapsedTimer() {
    stopElapsedTimer();
    testStartTime = Date.now();
    elapsedTimer = setInterval(() => updateStatusBar(), 500);
    updateStatusBar({ dataStatus: '等待温度数据', alarmStatus: '正常' });
}

function stopElapsedTimer() {
    if (elapsedTimer) {
        clearInterval(elapsedTimer);
        elapsedTimer = null;
    }
}

function formatElapsedTime() {
    if (!testStartTime) return '00:00';
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - testStartTime) / 1000));
    const minutes = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
    const seconds = String(elapsedSeconds % 60).padStart(2, '0');
    return `${minutes}:${seconds}`;
}

function lockTestParameters(locked) {
    [
        'peopleTest',
        'reportCode',
        'thickness',
        'electric',
        'times',
        'currentOffset',
        'tempOffset',
        'tempRiseThreshold',
        'measurementMode',
        'debugModeToggle'
    ].forEach((id) => {
        const element = document.getElementById(id);
        if (element) element.disabled = locked;
    });
}

function formatRise(value) {
    return Number.isFinite(value) ? `${value.toFixed(2)}℃` : '-- ℃';
}

function formatRisePoint(point, fallback = '--') {
    if (!point) return fallback;
    return `${point.pointId}，行 ${point.position.row}，列 ${point.position.col}`;
}

function setText(id, text) {
    const element = document.getElementById(id);
    if (element) element.textContent = text;
}

function setInputValue(id, value) {
    const element = document.getElementById(id);
    if (element) element.value = value;
}

function parseThickness(thickness) {
    const value = parseInt(String(thickness || '5').replace(/[^\d]/g, ''), 10);
    return [5, 10, 15, 20].includes(value) ? value : 5;
}

function setDebugMode(enabled) {
    isDebugMode = Boolean(enabled);
    if (isDebugMode) {
        ensureConsoleDiagnostics();
    }
    document.body.classList.toggle('debug-mode', isDebugMode);
    const led = document.getElementById('ledIndicator');
    if (led) {
        led.classList.toggle('connected', isDebugMode || isSerialConnected());
    }
    if (!isDebugMode) {
        debugStatusText = '';
    }
    updateStatusBar();
    updateDebugDiagnosticsExposure();
}

function setDebugStatus(statusText) {
    debugStatusText = statusText;
    updateStatusBar();
}

function ensureConsoleDiagnostics() {
    if (debugConsoleHooked) return;
    debugConsoleHooked = true;

    const originalError = console.error.bind(console);
    const originalWarn = console.warn.bind(console);

    console.error = (...args) => {
        debugConsoleState.errors.push(args.map(formatConsoleArgument).join(' '));
        originalError(...args);
    };

    console.warn = (...args) => {
        debugConsoleState.warnings.push(args.map(formatConsoleArgument).join(' '));
        originalWarn(...args);
    };

    window.addEventListener('error', (event) => {
        debugConsoleState.pageErrors.push(event.message || 'window error');
    });
    window.addEventListener('unhandledrejection', (event) => {
        debugConsoleState.pageErrors.push(formatConsoleArgument(event.reason || 'unhandled rejection'));
    });
}

function updateDebugDiagnosticsExposure() {
    if (isDebugQueryMode || isDebugMode) {
        window.__NE_DEBUG__ = {
            getMode: () => ({
                enabled: isDebugMode,
                queryDebug: isDebugQueryMode,
                modeText: isDebugMode ? '调试' : '设备',
                dataType: debugDataType,
                sourceLabel: debugSourceLabel
            }),
            get2DState,
            get3DState,
            getResultState,
            getConsoleState: () => ({
                errors: [...debugConsoleState.errors],
                warnings: [...debugConsoleState.warnings],
                pageErrors: [...debugConsoleState.pageErrors],
                errorCount: debugConsoleState.errors.length,
                warningCount: debugConsoleState.warnings.length,
                pageErrorCount: debugConsoleState.pageErrors.length
            })
        };
        return;
    }

    if (window.__NE_DEBUG__) {
        delete window.__NE_DEBUG__;
    }
}

function get2DState() {
    const panel = document.getElementById('heatmap2d');
    const canvas = panel?.querySelector('canvas');
    const rect = panel?.getBoundingClientRect();
    const style = panel ? window.getComputedStyle(panel) : null;

    return {
        panelWidth: Math.round(rect?.width || 0),
        panelHeight: Math.round(rect?.height || 0),
        canvasWidth: canvas?.width || 0,
        canvasHeight: canvas?.height || 0,
        hasData: Boolean(heatmapViewer?.isInitialized?.()),
        active: currentView === '2d' && Boolean(panel?.classList.contains('active')),
        visible: Boolean(rect && rect.width > 0 && rect.height > 0 && style?.display !== 'none' && style?.visibility !== 'hidden')
    };
}

function get3DState() {
    const panel = document.getElementById('heatmap3d');
    const canvas = heatmap3D?.renderer?.domElement || panel?.querySelector('canvas');
    const rect = panel?.getBoundingClientRect();
    const style = panel ? window.getComputedStyle(panel) : null;

    return {
        panelWidth: Math.round(rect?.width || 0),
        panelHeight: Math.round(rect?.height || 0),
        canvasWidth: canvas?.width || 0,
        canvasHeight: canvas?.height || 0,
        active: currentView === '3d' && Boolean(panel?.classList.contains('active')),
        visible: Boolean(rect && rect.width > 0 && rect.height > 0 && style?.display !== 'none' && style?.visibility !== 'hidden'),
        radius: roundDiagnosticNumber(heatmap3D?.radius),
        rotationX: roundDiagnosticNumber(heatmap3D?.rotationX),
        rotationY: roundDiagnosticNumber(heatmap3D?.rotationY),
        target: heatmap3D?.target ? {
            x: roundDiagnosticNumber(heatmap3D.target.x),
            y: roundDiagnosticNumber(heatmap3D.target.y),
            z: roundDiagnosticNumber(heatmap3D.target.z)
        } : null,
        hasAutoFitted: Boolean(heatmap3D?.hasAutoFitted),
        hasMesh: Boolean(heatmap3D?.mesh),
        hasData: Boolean(heatmap3D?.mesh || heatmap3D?.data || heatmap3D?.directTemperatureRiseMatrix)
    };
}

function getResultState() {
    const result = latestTemperatureRiseResults;
    return {
        currentMaxRise: toDiagnosticNumber(result?.currentMaxRise),
        currentMaxRisePointId: result?.currentMaxRisePointId || null,
        sessionMaxRise: toDiagnosticNumber(result?.sessionMaxRise),
        sessionMaxRisePointId: result?.sessionMaxRisePointId || null,
        sessionMaxRiseTime: result?.sessionMaxRiseTime || null,
        topRisePointsCount: result?.currentTopRisePoints?.length || 0,
        passFailStatus: result?.passFailStatus || '未判定',
        threshold: toDiagnosticNumber(result?.threshold),
        thresholdConfigured: Boolean(result?.thresholdConfigured)
    };
}

function toDiagnosticNumber(value) {
    return Number.isFinite(value) ? Number(value.toFixed(3)) : null;
}

function roundDiagnosticNumber(value) {
    return Number.isFinite(value) ? Number(value.toFixed(3)) : null;
}

function formatConsoleArgument(value) {
    if (value instanceof Error) {
        return value.stack || value.message;
    }
    if (typeof value === 'string') {
        return value;
    }
    try {
        return JSON.stringify(value);
    } catch (error) {
        return String(value);
    }
}

function sync2DHeatmap(temperatureMatrix) {
    if (!heatmapViewer || !temperatureMatrix) return;

    if (baselineInfo) {
        heatmapViewer.setBaselineInfo(baselineInfo);
    }
    heatmapViewer.setTemperatureData(temperatureMatrix, false);
    if (currentView === '2d') {
        heatmapViewer.requestResizeAndDraw();
    }
    updateHeatmapEmptyState();
}

function updateHeatmapEmptyState() {
    const emptyState = document.getElementById('heatmapEmptyState');
    if (!emptyState) return;

    const shouldShow = currentView === '3d' && !heatmap3D?.mesh;
    emptyState.style.display = shouldShow ? 'flex' : 'none';

    const title = emptyState.querySelector('strong');
    if (title) {
        title.textContent = baselineInfo ? '基准已建立，等待温升数据' : '等待温度数据 / 请开始测试';
    }
}

/**
 * 处理停止测试
 */
async function handleStopTest() {
    const frame = buildDischargeControlFrame(false);
    const sent = await writeToSerial(frame);

    if (sent) {
        console.log('发送停止测试命令成功');
        updateStatusBar({ dataStatus: '停止中', alarmStatus: '正常' });
    } else {
        console.error('发送停止测试命令失败');
        showMessage('发送失败', '无法发送停止命令，请检查串口连接');
    }
}

/**
 * 处理读取温度（独立操作，不开始测试）
 */
async function handleReadTemp() {
    if (!isSerialConnected()) {
        showMessage('错误', '未连接设备，请先连接串口');
        return;
    }

    // 标记这是独立的读取温度操作，不是测试流程的一部分
    isStartElec = false;
    // 保持firstReadTemp的状态，不影响测试流程的判断

    const frame = buildTemperatureRequest(0xFF, 0xFF);
    const sent = await writeToSerial(frame);

    if (sent) {
        console.log('发送温度读取命令成功（独立读取操作）');
        updateStatusBar({ dataStatus: '读取温度', alarmStatus: '正常' });

        // 如果启用计量模式，在收到数据后显示平均值
        const measurementModeEnabled = document.getElementById('measurementMode')?.checked || false;
        if (measurementModeEnabled) {
            console.log('计量模式已启用，数据导出时将使用平均值');
        }
    } else {
        console.error('发送温度读取命令失败');
        showMessage('发送失败', '无法发送温度读取命令，请检查串口连接');
    }
}

/**
 * 处理串口数据接收
 */
function handleSerialData(frame) {
    processFrame(frame, {
        onHeartbeat: handleHeartbeat,
        onAlarm: handleAlarm,
        onParameterSet: handleParameterSet,
        onElecState: handleElecState,
        onElecData: handleElecData,
        onDischargeControl: handleDischargeControl,
        onTemperatureData: handleTemperatureData
    });
}

/**
 * 处理心跳
 */
function handleHeartbeat() {
    console.log('收到心跳应答');
    // 可以在这里发送心跳回复
}

/**
 * 处理报警
 */
function handleAlarm(value, msg) {
    console.error('报警:', msg);

    if (labelError) {
        labelError = false;

        // 停止测试
        handleStopTest();

        // 隐藏进度条
        progressBar.container.style.display = 'none';

        // 显示报警信息
        updateStatusBar({ dataStatus: '已停止', alarmStatus: msg });
        lockTestParameters(false);
        stopElapsedTimer();
        showMessage('报警', `设备错误类型：${msg}`, 'warning');
    }
}

/**
 * 处理参数设置完成
 */
async function handleParameterSet(success) {
    if (!success) {
        console.error('参数设置应答失败');
        showMessage('参数设置失败', '设备拒绝或未确认测试参数，请检查设置后重试。', 'warning');
        abortTestStart();
        return;
    }

    console.log('参数设置完成');
    updateStatusBar({ dataStatus: '读取基准温度', alarmStatus: '正常' });

    // 首次读取温度（在测试流程中）
    firstReadTemp = true;

    console.log('发送温度读取命令（参数设置后的首次读取）');
    const frame = buildTemperatureRequest(0xFF, 0xFF);
    const sent = await writeToSerial(frame);

    if (sent) {
        console.log('✅ 温度读取命令已发送');
    } else {
        console.error('❌ 温度读取命令发送失败');
        showMessage('错误', '无法读取温度，请检查串口连接');
        abortTestStart();
    }
}

/**
 * 处理放电状态
 */
function handleElecState(state) {
    console.log('放电状态:', state);

    if (state === 0x01) {
        console.log('未放电');
    } else if (state === 0x02 && isStartElec) {
        console.log('正在放电');
        isStartElec = false;
    } else if (state === 0x03 && !labelError) {
        console.log('设备已断电，报警流程确认进入安全状态');
        if (tempReadingTimer) {
            clearInterval(tempReadingTimer);
            tempReadingTimer = null;
        }
        isStartElec = false;
        thermalOperationActive = false;
        progressBar.container.style.display = 'none';
        document.getElementById('stopTestBtn').disabled = true;
        lockTestParameters(false);
        stopElapsedTimer();
        updateStatusBar({ dataStatus: '已安全停止' });
        updateResultPanel();
    } else if (state === 0x03 && labelError) {
        console.log('设备已断电，开始6秒持续读取温度');

        // 清空最高温升数据
        sessionMaxRiseData = null;
        updateStatusBar({ dataStatus: '持续采集温度', alarmStatus: '正常' });

        // 开始6秒持续读取温度
        startContinuousTempReading();

        // 隐藏进度条
        progressBar.container.style.display = 'none';

        // 禁用停止按钮
        document.getElementById('stopTestBtn').disabled = true;
    }
}

/**
 * 开始6秒持续读取温度
 */
function startContinuousTempReading() {
    let readCount = 0;
    const totalReads = 60; // 6秒，每秒10次，共60次

    // 立即读取第一次
    readTemperatureOnce();
    readCount++;

    // 设置定时器，每100ms读取一次
    tempReadingTimer = setInterval(async () => {
        if (readCount < totalReads) {
            await readTemperatureOnce();
            readCount++;
        } else {
            // 6秒到了，停止读取并完成测试
            clearInterval(tempReadingTimer);
            tempReadingTimer = null;
            finishTest();
        }
    }, 100);

    console.log(`开始6秒持续读取温度（共${totalReads}次）`);
}

/**
 * 读取一次温度
 */
async function readTemperatureOnce() {
    const frame = buildTemperatureRequest(0xFF, 0xFF);
    await writeToSerial(frame);
}

/**
 * 完成测试（6秒读取结束后）
 */
function finishTest() {
    console.log('6秒持续读取完成，测试结束');
    thermalOperationActive = false;

    // 显示全程最高温升对应的数据
    if (sessionMaxRiseData) {
        heatmap3D.setTemperatureData(sessionMaxRiseData, false);
        sync2DHeatmap(sessionMaxRiseData);
        updateResultPanel();
    }


    // 隐藏实时电流显示
    updateRealtimeCurrent(null);
    lockTestParameters(false);
    stopElapsedTimer();
    updateStatusBar({ dataStatus: '测试完成', alarmStatus: '正常' });

    // 启用数据导出按钮
    enableDataActions();

    // 自动保存报告
    if (oneSaveFileFlag) {
        oneSaveFileFlag = false;
        handleExportReport(true);
    }
}

/**
 * 处理放电数据
 */
function handleElecData(current, time) {
    // 更新实时电流详情（折叠区域中）
    updateRealtimeCurrent(current);
    updateStatusBar({ dataStatus: '放电中', alarmStatus: '正常' });

    // 更新进度条
    updateProgressBar(time);
}

/**
 * 更新进度条
 */
function updateProgressBar(remainingTime) {
    // 检查进度条是否已初始化
    if (!progressBar || !progressBar.container || !progressBar.fill || !progressBar.text) {
        console.warn('进度条未初始化，跳过更新');
        return;
    }

    // 显示进度条
    progressBar.container.style.display = 'flex';

    // 计算进度
    const timesInput = document.getElementById('times').value;
    const timesMatch = timesInput.match(/(\d+)/);
    const maxTime = timesMatch ? parseInt(timesMatch[1]) : 60;

    const usedTime = maxTime - remainingTime;
    const progress = (usedTime / maxTime) * 100;

    progressBar.fill.style.width = `${progress}%`;
    progressBar.text.textContent = `${progress.toFixed(0)}%`;
}

/**
 * 处理放电控制应答
 */
function handleDischargeControl(success) {
    if (success) {
        console.log('放电控制命令已确认');
        document.getElementById('stopTestBtn').disabled = false;
        document.getElementById('exportReportBtn').disabled = true;
        document.getElementById('bottomExportReportBtn').disabled = true;
        updateStatusBar({ dataStatus: '控制命令已确认', alarmStatus: '正常' });
    } else {
        console.log('放电控制命令失败，设备输出状态未确认');
        document.getElementById('stopTestBtn').disabled = false;
        updateStatusBar({ dataStatus: '安全状态未确认', alarmStatus: '放电控制失败' });
        showMessage('安全状态未确认', '设备未确认放电控制命令；请重试停止，必要时断电检查。', 'warning');
    }
}

export function activateThermalMode() {
    setDataReceivedCallback(handleSerialData);
    updateStatusBar();
    window.setTimeout(() => window.dispatchEvent(new Event('resize')), 0);
}

export function canLeaveThermalMode() {
    return !thermalOperationActive && !tempReadingTimer;
}

export async function deactivateThermalMode() {
    if (!canLeaveThermalMode()) {
        return {
            ok: false,
            message: '热效应测试仍在运行或正在持续采集温度，请先完成停止流程。'
        };
    }

    if (isSerialConnected()) {
        const disconnected = await handleDisconnect();
        if (!disconnected) {
            return {
                ok: false,
                message: '串口尚未安全关闭，不能返回模式选择。'
            };
        }
    }
    debugController?.playback?.pause?.();
    setDataReceivedCallback(null);
    return { ok: true };
}

export function getThermalModeState() {
    return {
        active: thermalOperationActive || Boolean(tempReadingTimer),
        connected: isSerialConnected(),
        safeToLeave: canLeaveThermalMode()
    };
}

/**
 * 处理温度数据
 */
async function handleTemperatureData(temperatureMatrix) {
    console.log('收到温度数据');

    // 如果启用计量模式，显示提示
    const measurementModeEnabled = document.getElementById('measurementMode')?.checked || false;
    if (measurementModeEnabled) {
        const { calculateTemperatureAverage } = await import('./report.js');
        const average = calculateTemperatureAverage(temperatureMatrix);

        if (average > 0) {
            console.log(`计量模式：温度平均值 = ${average.toFixed(2)}°C`);
        }
    }

    // 检查是否是"开始测试"流程中的首次读取（通过isStartElec标志判断）
    if (firstReadTemp && isStartElec) {
        // 这是"开始测试"流程中的首次读取，设置初始温度并开始放电
        applyTemperatureSample(temperatureMatrix, {
            source: 'serial',
            isBaseline: true,
            sampleTime: formatTimestamp(),
            updateSession: true
        });
        updateStatusBar({ dataStatus: '基准已建立', alarmStatus: '正常' });
        firstReadTemp = false;

        // 发送放电命令
        const frame = buildDischargeControlFrame(true);
        const sent = await writeToSerial(frame);
        if (sent) {
            console.log('发送放电命令成功');
        } else {
            console.error('发送放电命令失败');
            document.getElementById('stopTestBtn').disabled = false;
            showMessage('安全状态未确认', '放电命令发送失败，不能确认设备未输出；请先断电并检查设备。', 'warning');
        }
    } else if (!isStartElec) {
        // 这是独立的"读取温度"操作，不开始测试
        applyTemperatureSample(temperatureMatrix, {
            source: 'serial',
            sampleTime: formatTimestamp(),
            updateSession: true
        });

        updateStatusBar({ dataStatus: '读取完成', alarmStatus: '正常' });

        console.log('读取温度完成（独立操作，不开始测试）');
    } else {
        // 后续读取（在6秒持续读取过程中）
        if (tempReadingTimer) {
            // 6秒持续读取过程中，对比并保存最高温升数据
            updateSessionMaxRiseData(temperatureMatrix);
        } else {
            // 正常的后续读取（非测试流程）
            applyTemperatureSample(temperatureMatrix, {
                source: 'serial',
                sampleTime: formatTimestamp(),
                updateSession: true
            });
            updateStatusBar({ dataStatus: '温度已更新', alarmStatus: '正常' });
        }
    }
}

/**
 * 更新6秒内每个点的最高温升数据
 */
function updateSessionMaxRiseData(temperatureMatrix) {
    if (!baselineInfo) return;

    applyTemperatureSample(temperatureMatrix, {
        source: 'serial',
        sampleTime: formatTimestamp(),
        updateSession: true
    });
    updateStatusBar({ dataStatus: '持续采集温度', alarmStatus: '正常' });

    const currentRise = computeTemperatureRiseMatrix(temperatureMatrix, baselineInfo);

    if (!sessionMaxRiseData) {
        sessionMaxRiseData = deepClone(temperatureMatrix);
        return;
    }

    const savedRise = computeTemperatureRiseMatrix(sessionMaxRiseData, baselineInfo);
    for (let row = 0; row < 24; row++) {
        for (let col = 0; col < 32; col++) {
            if (currentRise[row][col] > savedRise[row][col]) {
                sessionMaxRiseData[row][col] = temperatureMatrix[row][col];
            }
        }
    }
}

/**
 * 处理导出报告
 */
async function handleExportReport(isAutoSave = false) {
    if (!heatmap3D) {
        showMessage('错误', '没有可导出的数据');
        return;
    }

    const resultForReport = sessionTemperatureRiseResults || latestTemperatureRiseResults;
    const maxRiseInfo = resultForReport ? {
        value: resultForReport.sessionMaxRise,
        pointId: resultForReport.sessionMaxRisePointId,
        row: resultForReport.sessionMaxRisePosition?.row,
        col: resultForReport.sessionMaxRisePosition?.col,
        time: resultForReport.sessionMaxRiseTime
    } : heatmap3D.getMaxRise();

    const params = {
        peopleTest: currentTestParams.peopleTest || '',
        reportCode: currentTestParams.reportCode || '',
        currentDate: currentDate,
        thickness: `${currentTestParams.thickness || 0}mm`,
        electric: currentTestParams.electric || '',
        times: currentTestParams.times || '',
        maxRiseInfo,
        tempRiseMatrix: heatmap3D.getTemperatureRiseMatrix(),
        result: resultForReport,
        temperatureRiseResults: resultForReport,
        debugSource: isDebugMode ? debugSourceLabel : '',
        algorithmNote: directTemperatureRiseDebug ? debugAlgorithmNote : '',
        isAutoSave: isAutoSave
    };

    try {
        const blob = await generatePDFReport(params);

        if (!isAutoSave && blob) {
            // 手动导出，创建下载链接
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${params.reportCode}${params.peopleTest}${formatFilenameTimestamp(new Date())}.pdf`;
            link.click();
            URL.revokeObjectURL(url);

            showMessage('保存成功', '测试报告已导出', 'success');
        }

        enableDataActions();
    } catch (error) {
        console.error('导出报告失败:', error);
        showMessage('错误', '导出报告失败');
    }
}

/**
 * 处理导出数据
 */
function handleExportData() {
    if (isDebugMode) {
        const tempRiseMatrix = heatmap3D.getTemperatureRiseMatrix();
        if (!tempRiseMatrix) {
            showMessage('错误', '没有可导出的温升数据');
            return;
        }
        exportTemperatureRiseToCSV(tempRiseMatrix);
        return;
    }

    if (directTemperatureRiseDebug) {
        const tempRiseMatrix = heatmap3D.getTemperatureRiseMatrix();
        if (!tempRiseMatrix) {
            showMessage('错误', '没有可导出的温升数据');
            return;
        }
        exportTemperatureRiseToCSV(tempRiseMatrix);
        return;
    }

    const tempMatrix = heatmap3D.getRawTemperatureMatrix();
    if (!tempMatrix) {
        const tempRiseMatrix = heatmap3D.getTemperatureRiseMatrix();
        if (tempRiseMatrix) {
            exportTemperatureRiseToCSV(tempRiseMatrix);
            return;
        }
        showMessage('错误', '没有可导出的数据');
        return;
    }

    exportToCSV(tempMatrix);
}

/**
 * 验证电流输入
 */
function validateCurrentInput(event) {
    const input = event.target;
    const text = input.value.trim();

    if (text) {
        const match = text.match(/(\d+(?:\.\d+)?)\s*([a-zA-Z]*)/);
        if (match) {
            const number = parseFloat(match[1]);
            const unit = match[2] || 'mA';

            if ((number === 350 || number === 500 || (number >= 0 && number <= 1500)) && unit === 'mA') {
                input.value = `${number}${unit}`;
            } else {
                showMessage('输入错误', '输入范围内的数字！');
                input.value = '';
            }
        } else {
            showMessage('输入错误', '输入合法的数字！');
            input.value = '';
        }
    }
}

/**
 * 验证时间输入
 */
function validateTimeInput(event) {
    const input = event.target;
    const text = input.value.trim();

    if (text) {
        const match = text.match(/(\d+(?:\.\d+)?)\s*([a-zA-Z]*)/);
        if (match) {
            const number = parseFloat(match[1]);
            const unit = match[2] || 's';

            if (number >= 1 && number <= 999 && unit === 's') {
                input.value = `${number}${unit}`;
            } else {
                showMessage('输入错误', '输入范围内的数字！');
                input.value = '';
            }
        } else {
            showMessage('输入错误', '输入合法的数字！');
            input.value = '';
        }
    }
}

// 导出
export default {};
