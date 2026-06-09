// 报告生成模块
import { formatTimestamp, formatFilenameTimestamp, formatNumber, showMessage } from './utils.js';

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
        heatmapData,
        isAutoSave = false
    } = params;
    
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const contentWidth = pageWidth - 2 * margin;
    
    let yOffset = margin;
    
    // 标题
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text('测试记录', pageWidth / 2, yOffset, { align: 'center' });
    yOffset += 30;
    
    // 基本信息
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    
    doc.text(`测试人员: ${peopleTest}`, margin, yOffset);
    yOffset += 10;
    
    doc.text(`报告编号: ${reportCode}`, margin, yOffset);
    yOffset += 10;
    
    doc.text(`测试日期: ${currentDate}`, margin, yOffset);
    yOffset += 20;
    
    // 添加热力图图片（使用3D视图的canvas）
    let canvasElement = heatmapData;
    
    if (canvasElement) {
        try {
            const imgData = await canvasToImageData(canvasElement);
            
            // 计算图片尺寸
            const imgWidth = contentWidth;
            const imgHeight = (imgData.height / imgData.width) * imgWidth;
            
            // 检查是否需要分页
            if (yOffset + imgHeight > pageHeight - margin) {
                doc.addPage();
                yOffset = margin;
            }
            
            doc.addImage(imgData, 'PNG', margin, yOffset, imgWidth, imgHeight);
            yOffset += imgHeight + 10;
        } catch (error) {
            console.error('添加图片失败:', error);
        }
    }
    
    yOffset += 10;
    
    // 参数信息
    doc.setFontSize(10);
    doc.text(`厚度: ${thickness}`, margin, yOffset);
    doc.text(`电流: ${electric}`, margin + 50, yOffset);
    doc.text(`时间: ${times}`, margin + 100, yOffset);
    
    if (maxRiseInfo) {
        const pointText = maxRiseInfo.pointId ? `${maxRiseInfo.pointId} ` : '';
        const timeText = maxRiseInfo.time ? ` 时间${maxRiseInfo.time}` : '';
        doc.text(`最高温升: ${maxRiseInfo.value.toFixed(2)}°C (${pointText}行${maxRiseInfo.row} 列${maxRiseInfo.col}${timeText})`, margin + 150, yOffset);
    }
    
    yOffset += 20;
    
    // 温度数据表格
    doc.setFontSize(6);
    
    const cellWidth = contentWidth / 32;
    const cellHeight = 15;
    const tableStartX = margin + 30; // 留出空间给Y轴标签
    const tableStartY = yOffset;
    
    // 绘制表格
    if (params.tempRiseMatrix) {
        const tempRiseMatrix = params.tempRiseMatrix;
        
        for (let row = 0; row < 24; row++) {
            for (let col = 0; col < 32; col++) {
                // 翻转列坐标（与C++版本一致）
                const displayCol = 32 - 1 - col;
                
                const x = tableStartX + displayCol * cellWidth;
                const y = tableStartY + row * cellHeight;
                
                // 绘制单元格
                doc.rect(x, y, cellWidth, cellHeight);
                
                // 绘制数值
                const value = tempRiseMatrix[row][col];
                doc.text(value.toFixed(2).toString(), x + cellWidth / 2, y + cellHeight / 2 + 2, {
                    align: 'center',
                    verticalAlign: 'middle'
                });
            }
        }
        
        // 绘制Y轴标签
        for (let row = 0; row < 24; row++) {
            const y = tableStartY + row * cellHeight + cellHeight / 2;
            doc.text((24 - row).toString(), margin + 10, y, {
                align: 'center',
                verticalAlign: 'middle'
            });
        }
        
        // 绘制X轴标签
        for (let col = 0; col < 32; col++) {
            const x = tableStartX + col * cellWidth + cellWidth / 2;
            doc.text((col + 1).toString(), x, tableStartY + 24 * cellHeight + 10, {
                align: 'center',
                verticalAlign: 'middle'
            });
        }
    }
    
    yOffset = tableStartY + 24 * cellHeight + 20;
    
    // 页脚
    if (yOffset + 20 > pageHeight - margin) {
        doc.addPage();
        yOffset = margin;
    }
    
    doc.setFontSize(10);
    doc.text(`报告生成时间: ${formatTimestamp()}`, pageWidth - margin, pageHeight - margin, { align: 'right' });
    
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

/**
 * 将Canvas转为图片数据
 */
function canvasToImageData(canvas) {
    return new Promise((resolve, reject) => {
        try {
            canvas.toBlob((blob) => {
                if (blob) {
                    const reader = new FileReader();
                    reader.onload = () => {
                        resolve(reader.result);
                    };
                    reader.onerror = reject;
                    reader.readAsDataURL(blob);
                } else {
                    reject(new Error('无法创建图片'));
                }
            }, 'image/png');
        } catch (error) {
            reject(error);
        }
    });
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

export {
    generatePDFReport,
    exportToCSV,
    calculateTemperatureAverage,
    applyMeasurementMode
};
