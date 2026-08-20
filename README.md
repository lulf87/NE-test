# 中性电极质量检测系统网页版

这是中性电极测试平台的独立 Web 版本。启动后先选择“中性电极热效应测试”或“中性电极阻抗测试”，两种模式共用既有暗色实验室仪器风格，但测试状态和数据相互隔离。运行和分发只需要本目录内容，不依赖外层 Qt/C++ 源码、Qt 构建环境、`debug/`、`release/` 或 `node_modules/`。

阻抗模块当前交付的是可评审的前端、领域逻辑、状态机和确定性模拟联调适配器。正式阻抗通信协议尚未给出命令码、字段缩放、应答关联和安全停止确认，因此正常模式会保持 fail-closed，不请求串口权限，也不会发送阻抗输出帧。

## 运行环境

- 推荐浏览器：Chrome 89+ 或 Microsoft Edge 89+
- 不支持浏览器：Firefox、Safari
- 串口能力：依赖浏览器 Web Serial API
- 本地服务：需要通过 HTTP 服务打开，不能直接双击 `index.html`
- 公网部署：如不是 `localhost`，Web Serial API 通常要求 HTTPS
- 外部资源：页面通过 CDN 加载 `jsPDF` 和 `Three.js`，离线环境需要先改成本地资源
- PDF 中文字体：报告导出使用本地字体 `assets/fonts/NotoSansSC-Regular.ttf`

## 快速启动

### macOS / Linux

```bash
cd NE-test
./start.sh
```

### Windows

双击运行：

```text
start.bat
```

### 手动启动

```bash
cd NE-test
python3 -m http.server 8000
```

启动后访问：

```text
http://localhost:8000
```

热效应调试/数据回放模式可访问：

```text
http://localhost:8000/?debug=1
```

阻抗模拟联调模式可访问：

```text
http://localhost:8000/?mode=impedance&impedanceDebug=1
```

模拟阻抗数据会在页头、提示条、CSV 文件名和 CSV 元数据中持续标记为“模拟联调（非硬件测量）”。

## 首次使用准备

1. 使用 Chrome 或 Edge 打开页面。
2. 连接测试仪串口设备。
3. Mac 用户如使用 CP2102 等 USB 转串口芯片，需要先安装对应驱动。
4. 插入设备后可在终端检查串口是否出现：

```bash
ls /dev/tty.usbserial*
```

更多说明见 `Mac串口驱动安装说明.md` 和 `Mac驱动快速安装.txt`。

## 平台使用流程

1. 打开页面，在首屏选择热效应测试或阻抗测试。
2. 当前模式会持续显示在工作区顶部；测试运行中不能返回模式选择。
3. 返回模式选择前必须先停止活动流程；确认设备处于安全状态后，返回操作会断开对应设备连接。

### 热效应测试

1. 点击 `连接`。
2. 在浏览器弹窗中选择测试仪串口设备。
3. 填写测试人员和报告编号。
4. 设置厚度、电流和测试时间；电流偏移量、温度偏移量、判定阈值和计量模式在高级设置中配置。
5. 点击 `开始测试`。
6. 测试结束后等待系统完成 6 秒持续温度读取。
7. 查看当前最高温升、全程最高温升和温升热力图。
8. 点击 `报告导出` 生成 PDF，或点击 `数据导出` 生成 CSV。

### 阻抗测试

1. 正式协议接入后连接阻抗测试仪；无硬件联调时使用上面的模拟入口。
2. 填写测试人员和报告编号，选择“单点实时”或“自动扫频”。
3. 自动扫频时设置 50 kHz–5 MHz 范围内的起始、终止和步进频率；参数校验通过后点击 `生成测试列表`，确认全部待测试点位，再开始测试。参数变化会使旧列表立即失效。
4. 模拟联调模式可设置模拟 GAIN / DA；正式模式在协议确认前保持空白和禁用。运行中参数、测试方式和返回模式选择都会锁定，停止按钮保持可用。
5. 查看实际频率、Urms、Irms、阻抗模值、阻抗—频率曲线和逐点状态。
6. 自动扫频表固定显示序号、实际频率、实际电流、实际电压、计算阻抗和状态六列；待测试字段显示 `—`，无效点记为“已完成”但不计算阻抗，完整原因保留在行提示、日志和 CSV 中。
7. 单点模式只在实时读数和曲线中显示样本，不写入自动扫频表。完成或主动停止后可导出 CSV；新建测试、断开或返回模式选择时，未导出结果会要求先导出、放弃并继续或取消。

## 调试模式 / 数据回放

调试模式用于在不连接真实设备时验证 2D 温升图、3D 温升图、结果面板、PDF 报告和 CSV 导出。

入口：

- URL 参数：`http://localhost:8000/?debug=1`
- 高级设置中的 `调试模式` 开关

调试模式不会调用 `requestPort()`，不会向串口发送命令。真实串口连接、断开、开始测试流程仍保留，关闭调试模式后按原流程使用。

支持 JSON 数据格式：

- `temperatureSequence`：`baselineTemperature` + `frames[].temperature`
- `baselineAndCurrent`：`baselineTemperature` + `currentTemperature`
- `temperatureRiseMatrix`：直接导入温升矩阵。该路径不伪造绝对温度，界面和报告会提示“直接温升矩阵调试数据，未验证温升算法”。

调试面板内置示例：

- 中心热点
- 边缘热点
- 双热点
- 整体轻微升温
- 单点异常高温升
- 无明显温升

导入数据会校验 24 x 32 矩阵尺寸和所有点是否为有限数字。绝对温度超出 0℃ - 100℃、温升超出 -10℃ - 30℃ 时会给出警告；校验失败时不会更新当前图像和结果。

## 测试流程

系统的测试流程如下：

1. 下发测试参数：厚度、电流、时间和最大电流。
2. 参数设置成功后读取一次 24 x 32 共 768 个测温点的初始温度。
3. 用初始温度计算平均值和每个点的偏置。
4. 发送放电开始命令。
5. 测试过程中显示实时电流和进度。
6. 设备结束输出后，系统在 6 秒内每 100 ms 读取一次温度。
7. 对每个测温点保留 6 秒内出现过的最高温升。
8. 使用温升矩阵更新热力图并生成报告。

## 功能说明

- 平台模式：启动时选择热效应测试或阻抗测试，安全停止后才能返回和切换
- 串口通信：基于 Web Serial API，默认参数为 `115200-8-N-1`
- 协议处理：支持帧解析、CRC16 校验和温度点 CRC8 校验
- 温度显示：支持 2D 和 3D 热力图
- 测试控制：支持连接、断开、开始测试、停止测试、手动读取温度
- 电流校准：支持电流偏移量，实际发送电流等于设置电流加偏移量
- 数据导出：支持 PDF 报告和 CSV 温度数据
- 调试回放：支持 JSON 导入、内置示例、播放/暂停/上一帧/下一帧/速度控制
- 报警处理：支持过流、欠流、负载异常、电源输出异常、温度过高等提示
- 结果判定：阈值未配置时显示“未判定 / 未配置”，不会默认判定合格或不合格
- 阻抗测试：支持单点实时、显式生成自动扫频列表、六列逐点状态、Urms / Irms / |Z|、SVG 曲线和 CSV
- 阻抗安全边界：正式协议未配置时阻断真实连接；模拟模式不会调用 Web Serial

## 目录结构

```text
NE-test/
├── index.html                  # 页面入口
├── package.json                # npm 脚本和依赖声明
├── start.sh                    # macOS / Linux 启动脚本
├── start.bat                   # Windows 启动脚本
├── styles/
│   ├── main.css                # 热效应页面样式
│   └── platform.css            # 模式选择与阻抗工作区样式
├── js/
│   ├── main.js                 # 主流程和界面事件
│   ├── platform.js             # 平台模式选择与安全返回
│   ├── serial.js               # Web Serial 串口通信
│   ├── protocol.js             # 协议组帧和解析
│   ├── heatmap.js              # 2D 热力图
│   ├── heatmap3d.js            # 3D 热力图
│   ├── debugMode.js            # 调试模式 UI 和导入回放接入
│   ├── debugDataParser.js      # 调试 JSON 解析和校验
│   ├── debugDataGenerator.js   # 内置示例数据生成
│   ├── debugPlayback.js        # 调试回放控制
│   ├── pdfFont.js              # jsPDF 中文字体注册
│   ├── heatmapReportRenderer.js # 离屏 2D 温升图渲染
│   ├── report.js               # PDF 和 CSV 导出
│   ├── utils.js                # CRC、时间、提示框等工具函数
│   └── impedance/              # 阻抗领域、状态机、编排、适配器和 SVG 曲线
├── tests/                      # Node 单元测试与 Playwright 端到端测试
├── docs/                       # 脱敏需求、架构计划和公开源调研
├── assets/
│   ├── icon.png                # 页面图标
│   └── fonts/
│       ├── NotoSansSC-Regular.ttf # PDF 中文字体
│       └── OFL.txt             # 字体许可证
└── *.md / *.txt                # 使用、调试和功能说明文档
```

## 开发与验证

安装开发依赖后运行：

```bash
npm ci
npm test
npm run test:e2e
```

也可分别执行 `npm run test:e2e:thermal` 和 `npm run test:e2e:impedance`。当前验证包含 54 项单元测试和 8 项 Chromium E2E；阻抗场景覆盖列表生成与失效、无效点、CSV 标记、单点主动停止、未导出保护、正式模式 fail-closed、模式锁定和四档响应式布局。它不代表真实硬件联调或计量验收。

阻抗模块后续按“界面优先、协议后接入”的清单推进，详见 [`docs/development/impedance-ui-todo.md`](docs/development/impedance-ui-todo.md)。清单区分了当前已完成项、可直接开发项、产品待确认项、正式协议阻塞项和实机验收项。

## 热效应协议概要

### 帧格式

```text
[STX(2)] [LEN(1)] [CMD(1)] [DATA] [CRC16(2)] [ETX(2)]
```

- GUI 发送帧头：`5A A5`
- 设备返回帧头：`A5 5A`
- 帧尾：`0D 0A`
- CRC16：对命令和数据载荷计算

### 命令类型

| 命令 | 名称 | 说明 |
| --- | --- | --- |
| `0x02` | 心跳 | 设备状态检测 |
| `0x03` | 报警 | 错误报警通知 |
| `0x04` | 参数设置 | 下发厚度、电流、时间等参数 |
| `0x06` | 放电状态 | 设备输出状态 |
| `0x07` | 放电数据 | 实时电流和剩余时间 |
| `0x08` | 放电控制 | 开始或停止放电 |
| `0x09` | 温度读取 | 读取测温点数据 |

### 温度点格式

```text
[Row(1)] [Col(1)] [Low(1)] [High(1)] [CRC8(1)]
```

温度计算：

```text
temperature = int16(High << 8 | Low) / 256.0 + 25.0
```

## 常见问题

### 无法连接串口

检查事项：

- 是否使用 Chrome 或 Edge
- 是否通过 `http://localhost:8000` 或 HTTPS 访问
- 串口是否被 Qt 版、串口助手或其他程序占用
- USB 转串口驱动是否安装正确
- 设备是否已重新插拔或重启

### 页面能打开但按钮无反应

打开浏览器开发者工具 Console，查看是否有脚本加载错误。也可以参考 `快速诊断.txt` 和 `调试指南.md`。

### 报告无法导出

检查事项：

- 浏览器是否允许下载文件
- 测试是否已经完成
- `jsPDF` 是否从 CDN 加载成功
- `assets/fonts/NotoSansSC-Regular.ttf` 是否存在
- 当前是否处于离线环境

### 3D 热力图不显示

检查事项：

- `Three.js` 是否从 CDN 加载成功
- 浏览器是否支持 WebGL
- 是否已收到有效温度数据

## 文档导航

- 当前阻抗交付：[软件需求基线](docs/requirements/impedance-test-requirements.md)、[首个集成 PR 架构](docs/architecture/impedance-pr-plan.md)、[界面设计基线](.superdesign/design-system.md)、[界面开发清单](docs/development/impedance-ui-todo.md)、[公开源调研](docs/research/open-source-survey.md)、[验证记录](docs/testing/impedance-verification.md)和[变更记录](CHANGELOG.md)。
- 热效应操作：[功能说明](功能说明.md)、[3D 热力图](3D热力图使用说明.md)、[6 秒持续温度读取](6秒温度读取功能说明.md)和[电流偏移](电流偏移功能说明.md)。
- 安装与排查：[串口调试指南](调试指南.md)、[Mac 串口驱动](Mac串口驱动安装说明.md)、[jsPDF 说明](jsPDF使用说明.md)、[350 mA 过流调试](350mA测试调试.md)和[资源目录](assets/README.md)。
- 历史设计记录：[Qt 到 Web 转换说明](转换说明.md)、[测试流程分析](测试流程分析.md)、[测试流程确认](测试流程确认.md)和[原热效应项目完成清单](项目完成清单.md)。这些文件记录设计背景，不替代当前验证记录。

## 交付说明

独立交付时保留整个 `NE-test/` 目录即可。可以不带以下内容：

- 外层 Qt/C++ 源码
- `debug/`
- `release/`
- `Makefile*`
- `Hot_images.pro*`
- `node_modules/`

## 已知限制

- Web Serial API 不支持 Firefox 和 Safari。
- 非 `localhost` 部署时通常需要 HTTPS。
- 当前 PDF 和 3D 库来自 CDN，完全离线部署需要本地化依赖。
- PDF 中文字体已本地化；如替换字体，请保留 `assets/fonts/NotoSansSC-Regular.ttf` 路径或同步修改 `js/pdfFont.js`。
- 硬件通信效果需要连接真实设备验证。
- 正式阻抗通信协议尚未接入；在命令码、单位缩放、状态码和安全停止确认明确前，真实阻抗测试保持禁用。
- 可选的 200 mArms 上位机外环调节尚未启用，仍需确认 DA 步长、稳定等待、允许误差和最大迭代次数。
