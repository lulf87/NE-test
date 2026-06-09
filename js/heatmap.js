// 热力图可视化模块
import { deepClone } from './utils.js';
import {
    createBaselineInfo,
    computeTemperatureRiseMatrix,
    collectRisePoints,
    formatPointId
} from './temperatureRise.js';

class HeatmapViewer {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        if (!this.container) {
            console.error(`Container ${containerId} not found`);
            return;
        }
        this.canvas = null;
        this.ctx = null;
        this.gridWidth = 32;
        this.gridHeight = 24;
        this.cellWidth = 0;
        this.cellHeight = 0;
        this.data = null;
        this.offset = null;
        this.firstAverage = null;
        this.baselineInfo = null;
        this.directTemperatureRiseMatrix = null;
        this.resizeObserver = null;
        this.pendingResize = false;
        
        this.init();
    }
    
    /**
     * 初始化画布
     */
    init() {
        this.canvas = document.createElement('canvas');
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';
        this.container.appendChild(this.canvas);
        
        this.ctx = this.canvas.getContext('2d');
        
        // 响应窗口大小变化
        window.addEventListener('resize', () => this.requestResizeAndDraw());
        if (window.ResizeObserver) {
            this.resizeObserver = new ResizeObserver(() => this.requestResizeAndDraw());
            this.resizeObserver.observe(this.container);
        }
        this.requestResizeAndDraw();
        
        // 初始化空数据
        this.reset();
    }
    
    /**
     * 在下一帧重新计算尺寸并绘制。
     * 用于处理 #heatmap2d 初始 display:none 时 canvas 量到 0x0 的情况。
     */
    requestResizeAndDraw() {
        requestAnimationFrame(() => {
            this.handleResize();
            this.draw();
        });
    }
    
    /**
     * 处理窗口大小变化
     */
    handleResize(allowRetry = true) {
        const rect = this.container.getBoundingClientRect();
        const width = Math.floor(rect.width);
        const height = Math.floor(rect.height);
        
        if (width <= 0 || height <= 0) {
            this.pendingResize = true;
            const isActivePanel = this.container.classList.contains('active');
            if (isActivePanel) {
                console.warn('[2D] resize skipped: panel size is 0', rect);
            }
            if (allowRetry && isActivePanel) {
                requestAnimationFrame(() => {
                    this.handleResize(false);
                    this.draw();
                });
            }
            return false;
        }
        
        this.pendingResize = false;
        this.canvas.width = width;
        this.canvas.height = height;
        
        this.cellWidth = this.canvas.width / this.gridWidth;
        this.cellHeight = this.canvas.height / this.gridHeight;
        
        return true;
    }
    
    /**
     * 设置温度数据
     */
    setTemperatureData(temperatureMatrix, firstRead = false) {
        this.directTemperatureRiseMatrix = null;
        this.data = temperatureMatrix;

        if (firstRead) {
            this.setBaselineInfo(createBaselineInfo(temperatureMatrix));
        }

        this.draw();
    }

    setTemperatureRiseData(temperatureRiseMatrix) {
        this.directTemperatureRiseMatrix = temperatureRiseMatrix;
        this.data = null;
        this.offset = null;
        this.firstAverage = null;
        this.baselineInfo = null;
        this.draw();
    }
    
    setBaselineInfo(baselineInfo) {
        this.baselineInfo = baselineInfo;
        this.offset = baselineInfo?.offset || null;
        this.firstAverage = baselineInfo?.firstAverage ?? null;
    }
    
    getBaselineInfo() {
        return this.baselineInfo;
    }
    
    /**
     * 绘制热力图
     */
    draw() {
        if (!this.canvas || !this.ctx) return;
        if (this.canvas.width <= 0 || this.canvas.height <= 0) {
            this.pendingResize = true;
            return;
        }
        
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        if (!this.data && !this.directTemperatureRiseMatrix) {
            this.drawPlaceholder();
            return;
        }
        
        // 计算温升数据
        const tempDiff = this.calculateTemperatureRise();
        
        // 绘制网格
        for (let row = 0; row < this.gridHeight; row++) {
            for (let col = 0; col < this.gridWidth; col++) {
                // 翻转坐标（与C++版本一致）
                const displayRow = this.gridHeight - 1 - row;
                const displayCol = this.gridWidth - 1 - col;
                
                const x = displayCol * this.cellWidth;
                const y = displayRow * this.cellHeight;
                
                // 获取温度差值
                const diff = tempDiff[row][col];
                
                // 计算颜色
                const color = this.temperatureToColor(diff);
                
                // 绘制单元格
                ctx.fillStyle = color;
                ctx.fillRect(x, y, this.cellWidth, this.cellHeight);
                
                // 绘制网格线
                ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
                ctx.lineWidth = 1;
                ctx.strokeRect(x, y, this.cellWidth, this.cellHeight);
            }
        }
        
        this.drawMaxRiseMarker(tempDiff);
    }
    
    /**
     * 无数据时绘制测试区域、点位布局和提示，避免纯黑空白。
     */
    drawPlaceholder() {
        const ctx = this.ctx;
        const width = this.canvas.width;
        const height = this.canvas.height;
        const padding = Math.max(18, Math.min(width, height) * 0.08);
        const gridX = padding;
        const gridY = padding;
        const gridW = width - padding * 2;
        const gridH = height - padding * 2;
        const cellW = gridW / this.gridWidth;
        const cellH = gridH / this.gridHeight;
        
        ctx.save();
        ctx.fillStyle = '#181818';
        ctx.fillRect(0, 0, width, height);
        
        ctx.strokeStyle = 'rgba(74, 144, 226, 0.85)';
        ctx.lineWidth = 2;
        ctx.strokeRect(gridX, gridY, gridW, gridH);
        
        ctx.strokeStyle = 'rgba(238, 238, 238, 0.12)';
        ctx.lineWidth = 1;
        for (let col = 0; col <= this.gridWidth; col++) {
            const x = gridX + col * cellW;
            ctx.beginPath();
            ctx.moveTo(x, gridY);
            ctx.lineTo(x, gridY + gridH);
            ctx.stroke();
        }
        for (let row = 0; row <= this.gridHeight; row++) {
            const y = gridY + row * cellH;
            ctx.beginPath();
            ctx.moveTo(gridX, y);
            ctx.lineTo(gridX + gridW, y);
            ctx.stroke();
        }
        
        ctx.fillStyle = 'rgba(238, 238, 238, 0.86)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '600 18px "Microsoft YaHei", Arial, sans-serif';
        ctx.fillText('等待温度数据 / 请开始测试或读取温度', width / 2, height / 2 - 12);
        ctx.font = '13px "Microsoft YaHei", Arial, sans-serif';
        ctx.fillStyle = 'rgba(204, 204, 204, 0.88)';
        ctx.fillText('24 x 32 点位布局，色标：温升（℃）', width / 2, height / 2 + 18);
        ctx.restore();
    }
    
    /**
     * 标记当前帧最高温升点。
     */
    drawMaxRiseMarker(tempDiff) {
        const maxPoint = this.getMaxRisePoint(tempDiff);
        if (!maxPoint || maxPoint.value <= 0) return;
        
        const displayRow = this.gridHeight - 1 - maxPoint.row;
        const displayCol = this.gridWidth - 1 - maxPoint.col;
        const centerX = displayCol * this.cellWidth + this.cellWidth / 2;
        const centerY = displayRow * this.cellHeight + this.cellHeight / 2;
        const radius = Math.max(6, Math.min(this.cellWidth, this.cellHeight) * 0.65);
        const label = `${this.formatPointId(maxPoint.row, maxPoint.col)} ΔT ${maxPoint.value.toFixed(1)}℃`;
        
        const ctx = this.ctx;
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.stroke();
        
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(centerX - radius - 3, centerY);
        ctx.lineTo(centerX + radius + 3, centerY);
        ctx.moveTo(centerX, centerY - radius - 3);
        ctx.lineTo(centerX, centerY + radius + 3);
        ctx.stroke();
        
        ctx.font = '600 12px "Microsoft YaHei", Arial, sans-serif';
        const textWidth = ctx.measureText(label).width;
        const boxW = textWidth + 12;
        const boxH = 22;
        const boxX = Math.min(Math.max(centerX + 10, 6), this.canvas.width - boxW - 6);
        const boxY = Math.min(Math.max(centerY - boxH - 8, 6), this.canvas.height - boxH - 6);
        ctx.fillStyle = 'rgba(20, 20, 20, 0.88)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1;
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeRect(boxX, boxY, boxW, boxH);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, boxX + boxW / 2, boxY + boxH / 2 + 1);
        ctx.restore();
    }
    
    /**
     * 计算温升数据
     */
    calculateTemperatureRise() {
        if (this.directTemperatureRiseMatrix) {
            return this.directTemperatureRiseMatrix.map((line) => line.map((value) => Math.max(0, value)));
        }

        if (!this.data || !this.baselineInfo) {
            return this.createEmptyMatrix();
        }
        
        const temperatureRise = computeTemperatureRiseMatrix(this.data, this.baselineInfo);
        return temperatureRise.map((line) => line.map((value) => Math.max(0, value)));
    }
    
    calculateTemperatureDiff() {
        return this.calculateTemperatureRise();
    }
    
    /**
     * 计算指定数据矩阵某个点的温升
     */
    calculateTemperatureDiffForPoint(tempMatrix, row, col) {
        if (!tempMatrix || !this.baselineInfo) {
            return 0;
        }
        
        const temperatureRise = computeTemperatureRiseMatrix(tempMatrix, this.baselineInfo);
        return Math.max(0, temperatureRise[row][col]);
    }
    
    /**
     * 温度转颜色
     */
    temperatureToColor(temp) {
        // 限制温度范围在0-6°C
        const clampedTemp = Math.max(0, Math.min(6, temp));
        const normalized = clampedTemp / 6;
        
        // 定义颜色映射点（与C++版本一致）
        const colorStops = [
            { pos: 0.0, color: [0, 0, 255] },      // 蓝色
            { pos: 0.2, color: [0, 255, 0] },      // 绿色
            { pos: 0.4, color: [255, 255, 0] },    // 黄色
            { pos: 0.6, color: [255, 165, 0] },    // 橙色
            { pos: 0.8, color: [255, 0, 0] },      // 红色
            { pos: 1.0, color: [255, 255, 255] }   // 白色
        ];
        
        // 插值计算颜色
        for (let i = 0; i < colorStops.length - 1; i++) {
            const current = colorStops[i];
            const next = colorStops[i + 1];
            
            if (normalized >= current.pos && normalized <= next.pos) {
                const t = (normalized - current.pos) / (next.pos - current.pos);
                const r = Math.round(current.color[0] + t * (next.color[0] - current.color[0]));
                const g = Math.round(current.color[1] + t * (next.color[1] - current.color[1]));
                const b = Math.round(current.color[2] + t * (next.color[2] - current.color[2]));
                return `rgb(${r}, ${g}, ${b})`;
            }
        }
        
        return 'rgb(255, 255, 255)';
    }
    
    /**
     * 获取最高温升和位置
     */
    getMaxRisePoint(tempDiff = this.calculateTemperatureDiff()) {
        
        const point = collectRisePoints(tempDiff)
            .sort((a, b) => b.temperatureRise - a.temperatureRise || a.pointIndex - b.pointIndex)[0];
        
        return point ? {
            value: point.temperatureRise,
            row: point.rowIndex,
            col: point.colIndex,
            pointId: point.pointId
        } : null;
    }
    
    /**
     * 获取最高温升和位置
     */
    getMaxRise() {
        const maxPoint = this.getMaxRisePoint();
        
        return {
            value: maxPoint?.value ?? 0,
            row: (maxPoint?.row ?? 0) + 1,
            col: (maxPoint?.col ?? 0) + 1,
            pointId: maxPoint?.pointId ?? 'P001'
        };
    }
    
    /**
     * 兼容旧调用：返回当前帧最高温升。
     */
    getMaxTemperature() {
        return this.getMaxRise();
    }
    
    /**
     * 获取温升矩阵
     */
    getTemperatureDiffMatrix() {
        return this.calculateTemperatureRise();
    }
    
    getTemperatureRiseMatrix() {
        return this.calculateTemperatureRise();
    }
    
    /**
     * 获取原始温度矩阵
     */
    getRawTemperatureMatrix() {
        return this.data ? deepClone(this.data) : null;
    }
    
    /**
     * 重置热力图
     */
    reset() {
        this.data = null;
        this.offset = null;
        this.firstAverage = null;
        this.baselineInfo = null;
        this.directTemperatureRiseMatrix = null;
        
        if (this.ctx && this.canvas.width > 0 && this.canvas.height > 0) {
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            this.drawPlaceholder();
        } else {
            this.requestResizeAndDraw();
        }
    }
    
    /**
     * 创建空矩阵
     */
    createEmptyMatrix() {
        const matrix = [];
        for (let i = 0; i < this.gridHeight; i++) {
            matrix[i] = [];
            for (let j = 0; j < this.gridWidth; j++) {
                matrix[i][j] = 0.0;
            }
        }
        return matrix;
    }
    
    /**
     * 检查是否已初始化
     */
    isInitialized() {
        const matrix = this.directTemperatureRiseMatrix || this.data;
        if (!matrix) return false;
        for (let i = 0; i < this.gridHeight; i++) {
            for (let j = 0; j < this.gridWidth; j++) {
                if (matrix[i][j] !== 0.0) {
                    return true;
                }
            }
        }
        return false;
    }
    
    formatPointId(row, col) {
        return formatPointId(row, col);
    }
}

// 导出
export default HeatmapViewer;
