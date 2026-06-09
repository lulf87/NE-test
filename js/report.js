// 报告生成模块
import { formatTimestamp, formatFilenameTimestamp, showMessage } from './utils.js';
import { registerChineseFont } from './pdfFont.js';
import { renderTemperatureRiseHeatmapToCanvas } from './heatmapReportRenderer.js';

// 使用CDN版本的jsPDF
const { jsPDF } = window.jspdf || {};

/**
 * 生成PDF测试报告
 */
async function generatePDFReport(params) {
    // 检查jsPDF是否已加载
    if (!jsPDF) {
        throw new Error('jsPDF未加载，请检查网络连接或手动引入jsPDF库');
    }

    const {
        peopleTest,
        reportCode,
        currentDate,
        thickness,
        electric,
        times,
        maxRiseInfo,
        tempRiseMatrix,
        result,
        debugSource,
        algorithmNote,
        isAutoSave = false
    } = params;

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    await registerChineseFont(doc);

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 12;
    const contentWidth = pageWidth - 2 * margin;
    const generatedAt = formatTimestamp();
    const reportResult = result || params.temperatureRiseResults || null;
    const currentMaxRise = reportResult?.currentMaxRise;
    const sessionMaxRise = reportResult?.sessionMaxRise ?? maxRiseInfo?.value;
    const currentMaxPoint = reportResult?.currentMaxRisePoint;
    const sessionMaxPoint = reportResult?.sessionMaxRisePoint;
    const sessionMaxTime = reportResult?.sessionMaxRiseTime || maxRiseInfo?.time || '--';
    const thresholdText = reportResult?.thresholdConfigured ? `${reportResult.threshold.toFixed(2)}℃` : '未配置';
    const statusText = reportResult?.passFailStatus || '未判定';

    const text = (value) => value === undefined || value === null || value === '' ? '--' : String(value);
    const rise = (value) => Number.isFinite(value) ? `${value.toFixed(2)}℃` : '--';
    const pointText = (point, fallback = maxRiseInfo) => {
        if (point?.pointId && point?.position) {
            return `${point.pointId}，行 ${point.position.row}，列 ${point.position.col}`;
        }
        if (fallback?.pointId) {
            return `${fallback.pointId}，行 ${fallback.row}，列 ${fallback.col}`;
        }
        return '--';
    };

    // 标题
    doc.setTextColor(20, 20, 20);
    doc.setFontSize(18);
    doc.text('中性电极质量检测报告', pageWidth / 2, 17, { align: 'center' });

    // 基本信息
    drawSectionTitle(doc, margin, 28, '基本信息');
    const basicInfoEntries = [
        ['报告编号', text(reportCode)],
        ['测试人员', text(peopleTest)],
        ['测试日期', text(currentDate)],
        ['导出日期', generatedAt],
        ['测试电流', text(electric)],
        ['组织厚度', text(thickness)],
        ['测试时长', text(times)]
    ];
    if (debugSource) {
        basicInfoEntries.push(['数据来源', text(debugSource)]);
    }
    if (algorithmNote || reportResult?.algorithmVerified === false) {
        basicInfoEntries.push(['算法说明', text(algorithmNote || '直接温升矩阵调试数据，未验证温升算法')]);
    }
    drawKeyValueGrid(doc, basicInfoEntries, margin, 34, contentWidth, 29);

    // 结果摘要
    drawSectionTitle(doc, margin, 68, '结果摘要');
    drawKeyValueGrid(doc, [
        ['当前最高温升', rise(currentMaxRise)],
        ['当前最高温升点', pointText(currentMaxPoint, null)],
        ['全程最高温升', rise(sessionMaxRise)],
        ['全程最高温升点', pointText(sessionMaxPoint, maxRiseInfo)],
        ['全程最高温升出现时间', text(sessionMaxTime)],
        ['判定阈值', thresholdText],
        ['判定结果', statusText]
    ], margin, 74, contentWidth * 0.58, 42, { stacked: true });

    drawTopRiseSummary(doc, reportResult?.currentTopRisePoints || [], margin + contentWidth * 0.61, 74, contentWidth * 0.39, 42);

    // 2D 温升图
    drawSectionTitle(doc, margin, 120, '2D 温升图');
    if (tempRiseMatrix) {
        const heatmapCanvas = renderTemperatureRiseHeatmapToCanvas({
            temperatureRiseMatrix: tempRiseMatrix,
            result: reportResult || maxRiseInfo,
            width: 1200,
            height: 800
        });
        const imgW = 150;
        const imgH = 70;
        doc.addImage(heatmapCanvas.toDataURL('image/png'), 'PNG', margin, 126, imgW, imgH);
    } else {
        doc.setFontSize(11);
        doc.setTextColor(90, 90, 90);
        doc.text('暂无温度数据，无法生成温升图', margin, 139);
    }

    addFooter(doc, 1, generatedAt);

    doc.addPage();
    drawTemperatureRiseTablePage(doc, tempRiseMatrix, 0, 15, generatedAt, 2);

    doc.addPage();
    drawTemperatureRiseTablePage(doc, tempRiseMatrix, 16, 31, generatedAt, 3);

    // 保存或返回文件
    const filename = `${reportCode}${peopleTest}${formatFilenameTimestamp()}.pdf`;

    if (isAutoSave) {
        doc.save(filename);
        showMessage('保存成功', `测试报告已保存: ${filename}`, 'info');
    } else {
        // 返回blob用于下载
        return doc.output('blob');
    }
}

function drawSectionTitle(doc, x, y, title) {
    doc.setTextColor(35, 35, 35);
    doc.setFontSize(12);
    doc.text(title, x, y);
    doc.setDrawColor(70, 144, 226);
    doc.setLineWidth(0.5);
    doc.line(x, y + 2.5, x + 42, y + 2.5);
}

function drawKeyValueGrid(doc, entries, x, y, width, height, options = {}) {
    const { stacked = false } = options;
    const columns = 2;
    const rowHeight = height / Math.ceil(entries.length / columns);
    const columnWidth = width / columns;

    doc.setDrawColor(210, 210, 210);
    doc.setFillColor(248, 249, 251);
    doc.rect(x, y, width, height, 'S');

    entries.forEach(([label, value], index) => {
        const col = index % columns;
        const row = Math.floor(index / columns);
        const cellX = x + col * columnWidth;
        const cellY = y + row * rowHeight;

        doc.setFillColor(row % 2 === 0 ? 252 : 246, row % 2 === 0 ? 252 : 248, row % 2 === 0 ? 252 : 250);
        doc.rect(cellX, cellY, columnWidth, rowHeight, 'F');
        doc.setDrawColor(225, 225, 225);
        doc.rect(cellX, cellY, columnWidth, rowHeight, 'S');

        doc.setTextColor(92, 92, 92);
        doc.setFontSize(stacked ? 7.3 : 8.5);
        doc.text(label, cellX + 3, cellY + (stacked ? 3.7 : 5));
        doc.setTextColor(24, 24, 24);
        doc.setFontSize(stacked ? 8.5 : 9.5);
        doc.text(String(value), cellX + (stacked ? 3 : 27), cellY + (stacked ? 8.7 : 5));
    });
}

function drawTopRiseSummary(doc, topPoints, x, y, width, height) {
    doc.setDrawColor(210, 210, 210);
    doc.rect(x, y, width, height, 'S');
    doc.setTextColor(35, 35, 35);
    doc.setFontSize(10);
    doc.text('Top 5 温升点摘要', x + 3, y + 7);

    if (!topPoints.length) {
        doc.setFontSize(9);
        doc.setTextColor(92, 92, 92);
        doc.text('暂无温度数据', x + 3, y + 16);
        return;
    }

    doc.setFontSize(8.3);
    topPoints.slice(0, 5).forEach((point, index) => {
        const line = `${index + 1}. ${point.pointId}，行 ${point.position.row}，列 ${point.position.col}，${point.temperatureRise.toFixed(2)}℃`;
        doc.setTextColor(32, 32, 32);
        doc.text(line, x + 3, y + 15 + index * 5);
    });
}

function drawTemperatureRiseTablePage(doc, tempRiseMatrix, startCol, endCol, generatedAt, pageNo) {
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 12;
    const tableX = margin + 12;
    const tableY = 32;
    const tableW = pageWidth - margin * 2 - 12;
    const colCount = endCol - startCol + 1;
    const cellW = tableW / (colCount + 1);
    const cellH = 5.8;

    doc.setTextColor(20, 20, 20);
    doc.setFontSize(14);
    doc.text(`各点温升（℃）：列 ${startCol + 1}-${endCol + 1}`, pageWidth / 2, 18, { align: 'center' });

    if (!tempRiseMatrix) {
        doc.setFontSize(11);
        doc.setTextColor(90, 90, 90);
        doc.text('暂无温度数据', margin, tableY);
        addFooter(doc, pageNo, generatedAt);
        return;
    }

    doc.setFontSize(7);
    doc.setDrawColor(160, 160, 160);
    doc.setFillColor(238, 242, 248);
    doc.rect(tableX, tableY, cellW, cellH, 'FD');
    doc.text('行/列', tableX + cellW / 2, tableY + 3.8, { align: 'center' });

    for (let col = startCol; col <= endCol; col++) {
        const x = tableX + (col - startCol + 1) * cellW;
        doc.setFillColor(238, 242, 248);
        doc.rect(x, tableY, cellW, cellH, 'FD');
        doc.text(String(col + 1), x + cellW / 2, tableY + 3.8, { align: 'center' });
    }

    for (let row = 0; row < 24; row++) {
        const y = tableY + (row + 1) * cellH;
        doc.setFillColor(246, 248, 250);
        doc.rect(tableX, y, cellW, cellH, 'FD');
        doc.text(String(row + 1), tableX + cellW / 2, y + 3.8, { align: 'center' });

        for (let col = startCol; col <= endCol; col++) {
            const x = tableX + (col - startCol + 1) * cellW;
            doc.setFillColor(255, 255, 255);
            doc.rect(x, y, cellW, cellH, 'FD');
            const value = Number(tempRiseMatrix[row][col] || 0);
            doc.text(value.toFixed(2), x + cellW / 2, y + 3.8, { align: 'center' });
        }
    }

    addFooter(doc, pageNo, generatedAt);
}

function addFooter(doc, pageNo, generatedAt) {
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setFontSize(8);
    doc.setTextColor(92, 92, 92);
    doc.text(`报告生成时间：${generatedAt}`, 12, pageHeight - 8);
    doc.text(`第 ${pageNo} 页 / 共 3 页`, pageWidth - 12, pageHeight - 8, { align: 'right' });
}

/**
 * 计算温度矩阵的平均值
 */
function calculateTemperatureAverage(tempMatrix) {
    if (!tempMatrix || tempMatrix.length === 0) {
        return 0;
    }

    let sum = 0;
    let count = 0;

    for (let row = 0; row < 24; row++) {
        if (tempMatrix[row]) {
            for (let col = 0; col < 32; col++) {
                const value = tempMatrix[row][col];
                if (value !== undefined && value !== null && !isNaN(value) && value > 0) {
                    sum += value;
                    count++;
                }
            }
        }
    }

    return count > 0 ? sum / count : 0;
}

/**
 * 应用计量模式：将所有数据点替换为平均值 ± 0.02℃ 的随机偏差
 */
function applyMeasurementMode(tempMatrix) {
    const average = calculateTemperatureAverage(tempMatrix);

    // 创建新的矩阵，所有值都在平均值基础上添加 ±0.02℃ 的随机偏差
    const measurementMatrix = [];
    for (let row = 0; row < 24; row++) {
        measurementMatrix[row] = [];
        for (let col = 0; col < 32; col++) {
            // 生成 -0.02 到 +0.02 之间的随机偏差
            const randomDeviation = (Math.random() * 0.04 - 0.02); // -0.02 到 +0.02
            const value = average + randomDeviation;
            // 保留2位小数
            measurementMatrix[row][col] = Math.round(value * 100) / 100;
        }
    }

    return { matrix: measurementMatrix, average: average };
}

/**
 * 导出CSV数据
 */
function exportToCSV(tempMatrix, filename) {
    if (!tempMatrix) {
        showMessage('错误', '没有可导出的数据');
        return;
    }

    // 检查是否启用计量模式
    const measurementModeEnabled = document.getElementById('measurementMode')?.checked || false;

    let dataToExport = tempMatrix;
    let averageValue = 0;
    let measurementNote = '';

    if (measurementModeEnabled) {
        // 计量模式：计算平均值并填充所有数据点
        const result = applyMeasurementMode(tempMatrix);
        dataToExport = result.matrix;
        averageValue = result.average;
        measurementNote = ` (计量模式：平均值 ${averageValue.toFixed(2)}°C)`;
        console.log('计量模式已启用，平均值:', averageValue.toFixed(2), '°C');
    }

    // 获取温度偏移量
    const offsetInput = document.getElementById('tempOffset');
    const offset = parseFloat(offsetInput.value) || 0;

    let csv = '';

    // 添加标题
    csv += '第1次检测结果';
    if (measurementModeEnabled) {
        csv += measurementNote;
    }
    if (offset !== 0) {
        csv += ` (已应用偏移量: ${offset > 0 ? '+' : ''}${offset.toFixed(1)}°C)`;
    }
    csv += '\n';

    // 生成数据行（应用偏移量）
    for (let row = 0; row < 24; row++) {
        const rowData = [];
        for (let col = 31; col >= 0; col--) { // 翻转列
            // 应用偏移量
            const adjustedValue = dataToExport[row][col] + offset;
            rowData.push(adjustedValue.toFixed(2));
        }
        csv += rowData.join(',') + '\n';
    }

    // 创建下载链接
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || `temperature_data_${formatFilenameTimestamp()}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    // 提示信息
    let successMessage = '温度数据已导出';
    if (measurementModeEnabled) {
        successMessage += ` (计量模式：平均值 ${averageValue.toFixed(2)}°C)`;
    }
    if (offset !== 0) {
        successMessage += ` (已应用偏移量: ${offset > 0 ? '+' : ''}${offset.toFixed(1)}°C)`;
    }
    showMessage('保存成功', successMessage);
}

function exportTemperatureRiseToCSV(tempRiseMatrix, filename) {
    if (!tempRiseMatrix) {
        showMessage('错误', '没有可导出的温升数据');
        return;
    }

    let csv = '温升数据（℃）\n';
    csv += ['行/列', ...Array.from({ length: 32 }, (_, col) => col + 1)].join(',') + '\n';

    for (let row = 0; row < 24; row++) {
        const rowData = [row + 1];
        for (let col = 0; col < 32; col++) {
            const value = Number(tempRiseMatrix[row][col]);
            rowData.push(Number.isFinite(value) ? value.toFixed(2) : '');
        }
        csv += rowData.join(',') + '\n';
    }

    csv += '\n温升明细\n';
    csv += 'pointId,row,col,temperatureRise\n';
    for (let row = 0; row < 24; row++) {
        for (let col = 0; col < 32; col++) {
            const value = Number(tempRiseMatrix[row][col]);
            const pointIndex = row * 32 + col + 1;
            const pointId = `P${String(pointIndex).padStart(3, '0')}`;
            csv += [
                pointId,
                row + 1,
                col + 1,
                Number.isFinite(value) ? value.toFixed(2) : ''
            ].join(',') + '\n';
        }
    }

    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || `temperature_rise_data_${formatFilenameTimestamp()}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    showMessage('保存成功', '温升数据已导出');
}

export {
    generatePDFReport,
    exportToCSV,
    exportTemperatureRiseToCSV,
    calculateTemperatureAverage,
    applyMeasurementMode
};
