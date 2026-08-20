# Shared Layouts

## Application shell

- File: `index.html`
- Description: single-page application shell containing the platform mode selector, thermal workspace, impedance workspace, shared header pattern, status areas, toolbars, panels, and module script entry points.

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>中性电极质量检测系统</title>
    <link rel="stylesheet" href="styles/main.css">
    <link rel="stylesheet" href="styles/platform.css">
    <link rel="icon" type="image/png" href="assets/icon.png">
    <!-- jsPDF库 -->
    <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
    <!-- Three.js库 - 用于3D热力图 -->
    <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
</head>
<body>
    <section class="mode-selection" id="modeSelection" data-testid="mode-selection" aria-labelledby="modeSelectionTitle">
        <div class="mode-selection-shell">
            <div class="mode-brand">
                <img src="assets/icon.png" alt="" class="mode-brand-icon">
                <div>
                    <span class="mode-eyebrow">NEUTRAL ELECTRODE · TEST PLATFORM</span>
                    <h1 id="modeSelectionTitle">中性电极质量检测系统</h1>
                    <p>请选择本次检测任务。进入后，当前模式会持续显示在工作区顶部。</p>
                </div>
            </div>

            <div class="mode-card-grid">
                <button class="mode-card" type="button" data-platform-mode="thermal" data-testid="select-thermal-mode">
                    <span class="mode-card-index">01</span>
                    <span class="mode-card-icon" aria-hidden="true">△T</span>
                    <span class="mode-card-copy">
                        <strong>中性电极热效应测试</strong>
                        <span>温度采集、2D/3D 温升图、结果判定与报告导出</span>
                    </span>
                    <span class="mode-card-action">进入热效应工作区 →</span>
                </button>

                <button class="mode-card" type="button" data-platform-mode="impedance" data-testid="select-impedance-mode">
                    <span class="mode-card-index">02</span>
                    <span class="mode-card-icon" aria-hidden="true">Z</span>
                    <span class="mode-card-copy">
                        <strong>中性电极阻抗测试</strong>
                        <span>单点实时、自动扫频、Urms / Irms / Z 与逐点导出</span>
                    </span>
                    <span class="mode-card-action">进入阻抗工作区 →</span>
                </button>
            </div>

            <div class="mode-selection-footer">
                <span><i class="mode-status-dot"></i>本地仪器平台</span>
                <span>Chrome / Edge · Web Serial · 115200-8-N-1</span>
                <span>运行中禁止切换测试模式</span>
            </div>
        </div>
    </section>

    <div class="platform-workspace thermal-workspace" id="thermalWorkspace" data-platform-workspace="thermal">
    <!-- 自定义窗口标题栏 -->
    <header class="window-header" id="windowHeader">
        <div class="header-left">
            <img src="assets/icon.png" alt="Logo" class="header-icon">
            <span class="header-title">中性电极质量检测系统</span>
            <span class="platform-mode-badge">热效应测试</span>
            <button class="toolbar-btn compact platform-return-btn" id="thermalReturnModeBtn" type="button">
                返回模式选择
            </button>
        </div>
        <div class="header-controls">
            <button class="control-btn" id="minimizeBtn" title="最小化">−</button>
            <button class="control-btn maximize-btn" id="maximizeBtn" title="最大化/还原">□</button>
            <button class="control-btn close-btn" id="closeBtn" title="关闭">×</button>
        </div>
    </header>

    <!-- 主应用容器 -->
    <div class="main-container">
        <!-- 工具栏 -->
        <div class="toolbar">
            <div class="status-strip">
                <div class="status-chip status-chip-led">
                    <div class="led" id="ledIndicator"></div>
                    <span>设备</span>
                    <strong id="statusDevice" class="led-label">离线</strong>
                </div>
                <div class="status-chip">
                    <span>模式</span>
                    <strong id="statusMode">设备</strong>
                </div>
                <div class="status-chip">
                    <span>测试</span>
                    <strong id="statusTest">待开始</strong>
                </div>
                <div class="status-chip">
                    <span>电流</span>
                    <strong id="statusCurrent">--</strong>
                </div>
                <div class="status-chip">
                    <span>计时</span>
                    <strong id="statusElapsed">00:00</strong>
                </div>
                <div class="status-chip alarm-chip">
                    <span>报警</span>
                    <strong id="statusAlarm">正常</strong>
                </div>
            </div>

            <div class="command-actions">
                <div class="command-group">
                    <button class="toolbar-btn" id="connectBtn">
                        <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M9 3v18h2v-4h2V7h-2V3H9zm8 0v18h2V3h-2z"/>
                        </svg>
                        <span>连接</span>
                    </button>

                    <button class="toolbar-btn" id="disconnectBtn" disabled>
                        <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M9 21h6V3H9v18zm2-16h2v16h-2V5zM3 3h2v18H3V3zm16 0h2v18h-2V3z"/>
                        </svg>
                        <span>断开</span>
                    </button>
                </div>

                <div class="command-group primary-group">
                    <button class="toolbar-btn primary-action" id="startTestBtn" disabled>
                        <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M8 5v14l11-7z"/>
                        </svg>
                        <span>开始测试</span>
                    </button>

                    <button class="toolbar-btn danger-action" id="stopTestBtn" disabled>
                        <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
                            <rect x="6" y="6" width="12" height="12"/>
                        </svg>
                        <span>停止测试</span>
                    </button>

                    <button class="toolbar-btn" id="readTempBtn" disabled>
                        <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M15.5 9c0 .83-.67 1.5-1.5 1.5s-1.5-.67-1.5-1.5S13.17 7.5 14 7.5s1.5.67 1.5 1.5zm-4 3c1.93 1.93 3.88 2.5 5.25 2.5l-.5-.5c-1.55 0-2.5-.5-3.5-1.5L15 12c-1.5 1.5-2.5 2-4.5 2H10V11h1.5c1.63 0 2.5-.88 2.5-2.5C14 7.38 13.12 6 11.5 6H10V4h1.5c1.93 0 4 .62 5.5 2.5C18.38 8 18.5 9 18.5 10.5c0 1.62-.12 2.5-1 3.5-.88 1-2 1.5-3.5 1.5l-.5-.5c1.37 0 3.32-.57 5.25-2.5l.5.5c-1.93 1.93-3.88 2.5-5.25 2.5z"/>
                        </svg>
                        <span>读取温度</span>
                    </button>
                </div>

                <div class="command-group">
                    <button class="toolbar-btn" id="exportReportBtn" data-testid="export-report" disabled>
                        <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M19 12v7H5v-7H3v7c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2v-7h-2zm-6 .67l2.59-2.58L17 11.5l-5 5-5-5 1.41-1.41L11 12.67V3h2z"/>
                        </svg>
                        <span>报告导出</span>
                    </button>

                    <button class="toolbar-btn" id="exportDataBtn" data-testid="export-data" disabled>
                        <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/>
                        </svg>
                        <span>数据导出</span>
                    </button>
                </div>
            </div>
        </div>

        <div class="workspace-grid">
            <aside class="control-panel settings-panel">
                <div class="panel-title">测试设置</div>
                <div class="input-group">
                    <label>测试人员</label>
                    <input type="text" id="peopleTest" placeholder="请输入测试人员姓名">
                </div>
                <div class="input-group">
                    <label>报告编号</label>
                    <input type="text" id="reportCode" placeholder="请输入报告编号" value="QW">
                </div>
                <div class="input-group">
                    <label>厚度</label>
                    <select id="thickness">
                        <option value="5">5mm</option>
                        <option value="10">10mm</option>
                        <option value="15">15mm</option>
                        <option value="20">20mm</option>
                    </select>
                </div>
                <div class="input-group">
                    <label>电流</label>
                    <input type="text" id="electric" list="currentList" placeholder="输入电流值">
                    <datalist id="currentList">
                        <option value="350mA">
                        <option value="500mA">
                        <option value="700mA">
                    </datalist>
                </div>
                <div class="input-group">
                    <label>测试时间</label>
                    <input type="text" id="times" list="timeList" placeholder="输入时间" value="60s">
                    <datalist id="timeList">
                        <option value="60s">
                        <option value="120s">
                        <option value="180s">
                    </datalist>
                </div>
                <span id="maxTempDisplay" class="legacy-result-summary" hidden>--</span>
                <details class="advanced-settings">
                    <summary>高级设置</summary>
                    <div class="input-group">
                        <label>电流偏移量 (mA)</label>
                        <input type="number" id="currentOffset" step="1" value="0"
                               placeholder="如：70"
                               title="设置电流时应用的偏移量。例如：设置1500mA，实测1430mA，输入70后实际会发送1570mA">
                        <small>用于修正设备输出的电流值</small>
                    </div>
                    <div class="input-group">
                        <label>温度偏移量 (℃)</label>
                        <input type="number" id="tempOffset" step="0.1" value="0"
                               placeholder="如：-1.0"
                               title="导出数据时应用的温度偏移量。例如：实际温度20℃，显示21℃，输入-1修正">
                        <small>仅用于导出数据修正</small>
                    </div>
                    <div class="input-group">
                        <label>判定阈值（℃）</label>
                        <input type="number" id="tempRiseThreshold" step="0.1" placeholder="未配置">
                        <small>为空时显示未判定</small>
                    </div>
                    <div class="input-group advanced-setting">
                        <label>
                            <input type="checkbox" id="measurementMode">
                            计量模式
                        </label>
                    </div>
                    <div class="input-group advanced-setting">
                        <label>
                            <input type="checkbox" id="debugModeToggle" data-testid="debug-mode-toggle">
                            调试模式
                        </label>
                    </div>
                </details>
            </aside>

            <main class="main-view-panel">
                <div class="heatmap-container">
                    <div class="main-view-header">
                        <div class="view-title">
                            <span>主视图区</span>
                            <strong>温升热力监测</strong>
                        </div>
                        <div class="view-controls">
                            <button class="view-btn" id="view2DBtn" data-testid="tab-2d">
                                <span class="icon">2D</span>
                                <span>2D视图</span>
                            </button>
                            <button class="view-btn active" id="view3DBtn" data-testid="tab-3d">
                                <span class="icon">3D</span>
                                <span>3D视图</span>
                            </button>
                        </div>
                        <div class="view-toolbar">
                            <button class="tool-btn" id="zoomInBtn" data-testid="view-zoom-in" title="放大">＋</button>
                            <button class="tool-btn" id="zoomOutBtn" data-testid="view-zoom-out" title="缩小">−</button>
                            <button class="tool-btn text-tool" id="fitViewBtn" data-testid="view-fit" title="适应窗口">Fit</button>
                            <button class="tool-btn text-tool" id="resetViewBtn" data-testid="view-reset" title="恢复初始视角">Reset</button>
                        </div>
                    </div>
                    <div class="visual-stage">
                        <div id="heatmap" class="heatmap-canvas">
                            <div id="heatmap2d" class="view-panel" data-testid="heatmap-2d-panel"></div>
                            <div id="heatmap3d" class="view-panel active" data-testid="heatmap-3d-panel"></div>
                            <div id="heatmapEmptyState" class="heatmap-empty-state">
                                <strong>等待温度数据 / 请开始测试</strong>
                                <span>24 x 32 点位布局，色标：温升（℃）</span>
                            </div>
                        </div>
                        <div class="color-scale">
                            <div class="color-scale-label">温升（℃）</div>
                            <div class="color-scale-bar" id="colorScale"></div>
                            <div class="color-scale-values">
                                <span>0</span>
                                <span>6</span>
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            <aside class="result-panel">
                <div class="panel-title">测试结果</div>
                <span id="resultTestStatus" hidden>待开始</span>

                <div class="result-card primary">
                    <div class="card-label">当前最高温升</div>
                    <div class="card-value" id="currentMaxRiseValue" data-testid="result-current-max-rise">-- ℃</div>
                    <div class="card-sub" id="currentMaxRisePoint">暂无温度数据</div>
                </div>

                <div class="result-card">
                    <div class="card-label">全程最高温升</div>
                    <div class="card-value" id="sessionMaxRiseValue" data-testid="result-session-max-rise">-- ℃</div>
                    <div class="card-sub" id="sessionMaxRisePoint">暂无温度数据</div>
                    <div class="card-sub" id="sessionMaxRiseTime">出现时间 --</div>
                </div>

                <div class="result-card">
                    <div class="card-label">判定结果</div>
                    <div class="card-value status-pending" id="passFailStatus" data-testid="result-pass-fail-status">未判定</div>
                    <div class="card-sub" id="thresholdDisplay" data-testid="result-threshold">阈值：未配置</div>
                </div>

                <div class="result-card">
                    <div class="card-label">Top 5 温升点</div>
                    <ol id="topRisePointsList" class="top-rise-list" data-testid="result-top-rise-list">
                        <li class="empty-list-item">暂无温度数据</li>
                    </ol>
                </div>
            </aside>
        </div>

        <section class="debug-panel" id="debugPanel" data-testid="debug-panel" hidden>
            <div class="debug-panel-header">
                <div>
                    <div class="panel-title">调试数据回放</div>
                    <div class="debug-status-line" id="debugValidationStatus">未加载调试数据</div>
                </div>
                <input type="file" id="debugFileInput" data-testid="debug-import-input" accept="application/json,.json" hidden>
                <button class="toolbar-btn compact" id="debugImportBtn">导入调试数据</button>
            </div>
            <div class="debug-actions">
                <button class="toolbar-btn compact debug-sample-btn" data-sample="centerHotspot" data-testid="debug-load-center-hotspot">加载示例：中心热点</button>
                <button class="toolbar-btn compact debug-sample-btn" data-sample="edgeHotspot">加载示例：边缘热点</button>
                <button class="toolbar-btn compact debug-sample-btn" data-sample="dualHotspot">加载示例：双热点</button>
                <button class="toolbar-btn compact debug-sample-btn" data-sample="uniformRise">整体轻微升温</button>
                <button class="toolbar-btn compact debug-sample-btn" data-sample="abnormalPoint">单点异常</button>
                <button class="toolbar-btn compact debug-sample-btn" data-sample="noRise">无明显温升</button>
            </div>
            <div class="debug-playback-bar">
                <button class="tool-btn text-tool" id="debugPrevBtn" data-testid="debug-prev-frame">上一帧</button>
                <button class="tool-btn text-tool" id="debugPlayBtn" data-testid="debug-play">播放</button>
                <button class="tool-btn text-tool" id="debugPauseBtn" data-testid="debug-pause">暂停</button>
                <button class="tool-btn text-tool" id="debugNextBtn" data-testid="debug-next-frame">下一帧</button>
                <button class="tool-btn text-tool" id="debugResetBtn">重置</button>
                <label class="debug-speed-select">
                    播放速度
                    <select id="debugSpeedSelect">
                        <option value="0.5">0.5x</option>
                        <option value="1" selected>1x</option>
                        <option value="2">2x</option>
                        <option value="5">5x</option>
                    </select>
                </label>
            </div>
            <div class="debug-info-grid">
                <div><span>数据类型</span><strong id="debugDataType">--</strong></div>
                <div><span>帧数</span><strong id="debugFrameCount">--</strong></div>
                <div><span>当前帧</span><strong id="debugCurrentFrame">--</strong></div>
                <div><span>当前时间</span><strong id="debugCurrentTime">--</strong></div>
                <div><span>数据来源</span><strong id="debugDataSource">--</strong></div>
                <div><span>校验结果</span><strong id="debugValidationSummary">--</strong></div>
            </div>
        </section>

        <div class="bottom-data-panel">
            <div class="progress-container" id="progressContainer" style="display: none;">
                <div class="progress-bar">
                    <div class="progress-fill" id="progressFill"></div>
                </div>
                <div class="progress-text" id="progressText">0%</div>
            </div>

            <section class="data-card trend-card">
                <div class="data-card-header">实时温升趋势</div>
                <div class="empty-state">暂无趋势数据</div>
            </section>

            <section class="data-card current-card">
                <div class="current-detail-container">
                    <div class="collapse-header" id="currentDetailHeader">
                        <span class="collapse-icon" id="currentDetailIcon">▶</span>
                        <span class="collapse-title">实际电流详情</span>
                    </div>
                    <div class="collapse-content" id="currentDetailContent" style="display: none;">
                        <div class="current-detail-info">
                            <div class="detail-item">
                                <label>设置的电流值：</label>
                                <span id="detailSetCurrent">--</span>
                            </div>
                            <div class="detail-item">
                                <label>电流偏移量：</label>
                                <span id="detailCurrentOffset">--</span>
                            </div>
                            <div class="detail-item highlight">
                                <label>实际发送电流：</label>
                                <span id="detailActualCurrent">--</span>
                            </div>
                            <div class="detail-item">
                                <label>计算最大电流：</label>
                                <span id="detailMaxCurrent">--</span>
                            </div>
                            <div class="detail-item" id="detailRealtimeCurrent" style="display: none;">
                                <label>实时测量电流：</label>
                                <span id="detailRealtimeValue">--</span>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <section class="data-card log-card">
                <div class="data-card-header">测试日志</div>
                <div class="empty-state">暂无测试日志</div>
            </section>

            <section class="data-card table-card">
                <div class="data-card-header">数据表</div>
                <div class="empty-state">暂无温升数据表</div>
            </section>

            <section class="data-card export-card">
                <div class="data-card-header">报告导出 / 数据导出</div>
                <div class="export-actions">
                    <button class="toolbar-btn compact" id="bottomExportReportBtn" disabled>报告导出</button>
                    <button class="toolbar-btn compact" id="bottomExportDataBtn" disabled>数据导出</button>
                </div>
            </section>
        </div>
    </div>
    </div>

    <section class="platform-workspace impedance-workspace" id="impedanceWorkspace" data-platform-workspace="impedance" hidden>
        <header class="window-header impedance-window-header">
            <div class="header-left">
                <img src="assets/icon.png" alt="Logo" class="header-icon">
                <span class="header-title">中性电极质量检测系统</span>
                <span class="platform-mode-badge">阻抗测试</span>
                <span class="simulation-badge" id="impedanceHeaderSimulationBadge" hidden>模拟联调</span>
            </div>
            <button class="toolbar-btn compact platform-return-btn" id="impedanceReturnModeBtn" type="button">
                返回模式选择
            </button>
        </header>

        <div class="impedance-shell">
            <div class="impedance-toolbar">
                <div class="impedance-toolbar-title">
                    <span>IMPEDANCE WORKSPACE</span>
                    <strong>单点实时 / 自动扫频</strong>
                </div>
                <div class="command-actions impedance-command-actions">
                    <div class="command-group">
                        <button class="toolbar-btn" id="impedanceConnectBtn" type="button" data-testid="impedance-connect">
                            <span class="button-symbol">↗</span><span>连接</span>
                        </button>
                        <button class="toolbar-btn" id="impedanceDisconnectBtn" type="button" disabled>
                            <span class="button-symbol">↙</span><span>断开</span>
                        </button>
                    </div>
                    <div class="command-group primary-group">
                        <button class="toolbar-btn primary-action" id="impedanceStartBtn" type="button" data-testid="impedance-start" disabled>
                            <span class="button-symbol">▶</span><span>开始测试</span>
                        </button>
                        <button class="toolbar-btn danger-action" id="impedanceStopBtn" type="button" data-testid="impedance-stop" disabled>
                            <span class="button-symbol">■</span><span>停止测试</span>
                        </button>
                    </div>
                    <div class="command-group">
                        <button class="toolbar-btn" id="impedanceExportBtn" type="button" data-testid="impedance-export" disabled>
                            <span class="button-symbol">⇩</span><span>导出 CSV</span>
                        </button>
                    </div>
                </div>
            </div>

            <div class="impedance-status-strip" aria-label="阻抗测试状态">
                <div class="status-chip status-chip-led">
                    <i class="led" id="impedanceConnectionLed"></i>
                    <span>设备</span><strong id="impedanceConnectionStatus">离线</strong>
                </div>
                <div class="status-chip"><span>测试方式</span><strong id="impedanceMethodStatus">自动扫频</strong></div>
                <div class="status-chip"><span>状态</span><strong id="impedanceStateStatus">未连接</strong></div>
                <div class="status-chip"><span>进度</span><strong id="impedanceProgressStatus">0 / 0</strong></div>
                <div class="status-chip alarm-chip"><span>提示</span><strong id="impedanceAlarmStatus">正常</strong></div>
            </div>

            <div class="impedance-notice simulation-notice" id="impedanceSimulationBanner" data-testid="impedance-simulation-banner" hidden>
                <strong>模拟联调模式</strong>
                当前数值由确定性模拟设备生成，仅用于验证界面、状态机和导出；不是硬件测量或验收结果。
            </div>
            <div class="impedance-notice protocol-notice" id="impedanceProtocolNotice" data-testid="impedance-protocol-notice">
                <strong>真实阻抗协议尚未配置</strong>
                缺少正式命令码、字段缩放、应答关联和安全停止确认；本页面不会发送任何阻抗输出帧。开发联调可使用
                <code>?mode=impedance&amp;impedanceDebug=1</code>。
            </div>

            <main class="impedance-layout">
                <aside class="impedance-control-panel" aria-label="阻抗测试设置">
                    <div class="panel-title">测试设置</div>
                    <div class="input-group">
                        <label for="impedanceOperator">测试人员</label>
                        <input id="impedanceOperator" type="text" placeholder="请输入测试人员姓名" autocomplete="off">
                    </div>
                    <div class="input-group">
                        <label for="impedanceReportCode">报告编号</label>
                        <input id="impedanceReportCode" type="text" placeholder="请输入报告编号" autocomplete="off">
                    </div>

                    <div class="impedance-control-section">
                        <div class="section-kicker">测试方式</div>
                        <div class="method-toggle" role="group" aria-label="选择阻抗测试方式">
                            <button type="button" data-impedance-method="single" data-testid="impedance-method-single">单点实时</button>
                            <button type="button" class="active" data-impedance-method="sweep" data-testid="impedance-method-sweep">自动扫频</button>
                        </div>
                        <small id="impedanceMethodHint">按冻结后的频率点列逐点测试</small>
                    </div>

                    <div class="impedance-control-section" id="impedanceSingleParameters" hidden>
                        <div class="section-kicker">单点参数</div>
                        <div class="input-group">
                            <label for="impedanceSingleFrequency">目标频率（MHz）</label>
                            <input id="impedanceSingleFrequency" type="number" min="0.05" max="5" step="0.01" value="1.000">
                        </div>
                    </div>

                    <div class="impedance-control-section" id="impedanceSweepParameters">
                        <div class="section-kicker">自动扫频参数</div>
                        <div class="frequency-grid">
                            <div class="input-group">
                                <label for="impedanceSweepStart">起始（MHz）</label>
                                <input id="impedanceSweepStart" type="number" min="0.05" max="5" step="0.01" value="0.050">
                            </div>
                            <div class="input-group">
                                <label for="impedanceSweepEnd">终止（MHz）</label>
                                <input id="impedanceSweepEnd" type="number" min="0.05" max="5" step="0.01" value="0.500">
                            </div>
                        </div>
                        <div class="input-group">
                            <label for="impedanceSweepStep">步进（MHz）</label>
                            <input id="impedanceSweepStep" type="number" min="0.000001" max="4.95" step="0.01" value="0.050">
                        </div>
                        <div class="sweep-preview" id="impedanceSweepPreview" data-testid="impedance-sweep-preview">
                            等待点列校验
                        </div>
                        <details class="sweep-point-list-details" id="impedanceSweepPointDetails" hidden>
                            <summary>查看完整冻结点列</summary>
                            <div class="sweep-point-list" id="impedanceSweepPointList" data-testid="impedance-sweep-point-list"></div>
                        </details>
                    </div>

                    <div class="impedance-control-section">
                        <div class="section-kicker">GAIN / DA</div>
                        <div class="gain-control">
                            <button type="button" id="impedanceGainMinus" aria-label="GAIN 减一">−</button>
                            <input id="impedanceGain" type="number" min="0" step="1" value="2048" aria-label="GAIN / DA 数值">
                            <button type="button" id="impedanceGainPlus" aria-label="GAIN 加一">＋</button>
                        </div>
                        <button class="secondary-control-btn" id="impedanceGainReset" type="button">恢复本次初始值</button>
                        <small>真实范围与步长由正式协议定义；模拟模式仅用于交互验证。</small>
                    </div>

                    <details class="advanced-settings impedance-advanced-settings">
                        <summary>高级设置 / 联调</summary>
                        <label class="disabled-option">
                            <input type="checkbox" disabled>
                            外环调节至 200 mArms
                        </label>
                        <small>待确认 DA 步长、稳定时间、误差和最大迭代次数后启用。</small>
                        <label class="mock-option" id="impedanceMockInvalidOption" hidden>
                            <input type="checkbox" id="impedanceMockInvalidPoint">
                            模拟第 4 点采样无效
                        </label>
                    </details>
                </aside>

                <section class="impedance-dashboard">
                    <div class="impedance-metrics" aria-label="实时阻抗读数">
                        <article class="metric-card">
                            <span>ACTUAL FREQUENCY</span>
                            <strong id="impedanceMetricFrequency">--</strong>
                            <small id="impedanceMetricConfigured">设定频率 --</small>
                        </article>
                        <article class="metric-card">
                            <span>URMS</span>
                            <strong id="impedanceMetricVoltage">-- V</strong>
                            <small>负载两端有效值</small>
                        </article>
                        <article class="metric-card">
                            <span>IRMS</span>
                            <strong id="impedanceMetricCurrent">-- mA</strong>
                            <small>输出电流有效值</small>
                        </article>
                        <article class="metric-card metric-card-primary">
                            <span>IMPEDANCE |Z|</span>
                            <strong id="impedanceMetricValue">-- Ω</strong>
                            <small id="impedanceMetricValidity">等待有效稳定数据</small>
                        </article>
                    </div>

                    <div class="impedance-data-grid">
                        <section class="impedance-panel impedance-chart-panel">
                            <div class="impedance-panel-header">
                                <div><span>实时曲线</span><strong>阻抗—频率</strong></div>
                                <span class="panel-meta" id="impedanceChartMeta">有效点 0</span>
                            </div>
                            <div class="impedance-chart-wrap">
                                <svg id="impedanceChart" role="img" aria-label="阻抗随频率变化曲线"></svg>
                            </div>
                        </section>

                        <section class="impedance-panel impedance-table-panel">
                            <div class="impedance-panel-header">
                                <div><span>原始与计算数据</span><strong>逐点结果</strong></div>
                                <span class="panel-meta" id="impedanceTableMeta">共 0 点</span>
                            </div>
                            <div class="impedance-table-wrap">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>#</th>
                                            <th>设定频率</th>
                                            <th>实际频率</th>
                                            <th>Urms（V）</th>
                                            <th>Irms（mA）</th>
                                            <th>|Z|（Ω）</th>
                                            <th class="point-status-column">状态</th>
                                            <th>设备 / 原因</th>
                                        </tr>
                                    </thead>
                                    <tbody id="impedanceResultsBody" data-testid="impedance-results-body">
                                        <tr class="empty-table-row"><td colspan="8">尚无测试数据</td></tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    </div>

                    <footer class="impedance-event-log">
                        <div><span>当前操作</span><strong id="impedanceOperationMessage" aria-live="polite">等待选择设备连接</strong></div>
                        <ol id="impedanceLogList" aria-label="最近操作日志">
                            <li>阻抗工作区已加载</li>
                        </ol>
                    </footer>
                </section>
            </main>
        </div>
    </section>

    <!-- 脚本 -->
    <script type="module" src="js/main.js"></script>
    <script type="module" src="js/platform.js"></script>
</body>
</html>

```

## Platform mode router and workspace lifecycle

- File: `js/platform.js`
- Description: activates exactly one of the mode selector, thermal workspace, or impedance workspace; preserves safe-exit rules and updates page title/focus.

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
