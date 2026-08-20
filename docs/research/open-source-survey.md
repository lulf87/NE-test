# 阻抗测试上位机公开源调研

调研日期：2026-08-20
用途：首个阻抗测试集成 PR 的架构与复用决策

## 调研结论

现有项目已经具备 Web Serial、二进制帧缓冲、CRC、导出和浏览器端自动化测试基础。公开项目中没有同时满足“现有协议兼容、浏览器原生、许可宽松、体量合适”的可直接集成方案。最稳妥的路线是保留现有技术栈，借鉴成熟工具的职责拆分和安全流程，不引入新的运行时依赖，也不复制 GPL 项目的实现代码。

## 候选项目

| 项目 | 相关性 | 许可证/状态 | 采用决定 |
| --- | --- | --- | --- |
| [cho45/NanoVNA-Web-Client](https://github.com/cho45/NanoVNA-Web-Client) | 浏览器 WebSerial/WebUSB、扫频、实时曲线、连接层与计算层拆分 | GPL-2.0；活跃 | 只参考架构概念。协议和测量对象不同，且 GPL 不适合直接并入当前项目。 |
| [NanoVNA-Saver/nanovna-saver](https://github.com/NanoVNA-Saver/nanovna-saver) | 成熟的扫频配置、分段执行、停止/重试、实际频点与结果展示 | GPL-3.0；活跃 | 只参考显式 sweep 配置、执行器和结果模型的职责划分，不复制代码。 |
| [GoogleChromeLabs/serial-terminal](https://github.com/GoogleChromeLabs/serial-terminal) | Web Serial 官方示例；连接、读取循环、取消 reader、释放锁和关闭端口 | Apache-2.0；活跃 | 采用其资源生命周期原则，修正/验证本项目串口释放逻辑；无需引入依赖。 |
| [google/web-serial-polyfill](https://github.com/google/web-serial-polyfill) | 用 WebUSB 模拟 Web Serial | Apache-2.0；已归档 | 不采用。目标已限定 Chrome/Edge 原生 Web Serial，引入 polyfill 会扩大设备与测试面。 |
| [rjollos/e4990a](https://github.com/rjollos/e4990a) | 商用阻抗分析仪的配置校验、触发、完成确认、实际频点读取和保存 | BSD-3-Clause；维护较少 | 参考“设置与实际数据分离”和“确认采集完成后再读取”的流程；Python/VISA 代码不适合复用。 |
| [Adafruit_WebSerial_Plotter](https://github.com/adafruit/Adafruit_WebSerial_Plotter) | 浏览器串口实时绘图 | 仓库未明确标出许可证；更新较少 | 不复用代码。许可证不清晰，且通用文本流不匹配本项目二进制帧。 |

## 落地原则

1. 将设备传输、协议映射、测试编排、领域计算和 DOM 渲染分开。
2. 命令必须串行化；一次测试只能有一个活动执行器。
3. UI 同时显示设定频率与设备回传的实际频率，不把配置值冒充测量值。
4. 自动扫频采用预先冻结的点列；运行中不能修改点列。
5. 停止使用可取消信号贯穿等待、采集和模拟延时，避免“点完成后又推进一次”的竞态。
6. 先确认数据属于当前点、稳定且有效，再计算阻抗和更新曲线。
7. 连接/断开严格按 reader cancel、releaseLock、writer releaseLock、port close 的生命周期清理。
8. 在正式协议到位前，用接口一致的模拟适配器验证状态机；正常模式缺少协议时 fail closed。

## 依赖决定

- 不引入 Vue、React、XState、Chart.js、Web Serial polyfill 或 NanoVNA 代码。
- 曲线使用本地 SVG 渲染，满足当前单条阻抗模值曲线，不增加 CDN 或供应链依赖。
- 状态机使用小型纯函数 reducer 和可取消执行器，配套 Node 单元测试。
- CSV 复用浏览器 Blob 下载模式，但单独定义阻抗字段和转义规则。

## 许可证与出处

本 PR 不包含上述候选仓库的源代码副本。调研只用于确定职责边界、测试场景和资源生命周期。若后续确需复制 Apache-2.0/BSD-3-Clause 代码，必须单独记录文件级出处、版权声明和许可证义务后再提交。
