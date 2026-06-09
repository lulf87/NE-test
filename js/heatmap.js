// 热力图可视化模块
import { deepClone } from './utils.js';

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
        window.addEventListener('resize', () => this.handleResize());
        this.handleResize();
        
        // 初始化空数据
        this.reset();
    }
    
    /**
     * 处理窗口大小变化
     */
    handleResize() {
        const rect = this.container.getBoundingClientRect();
        this.canvas.width = rect.width;
        this.canvas.height = rect.height;
        
        this.cellWidth = this.canvas.width / this.gridWidth;
        this.cellHeight = this.canvas.height / this.gridHeight;
        
        if (this.data) {
            this.draw();
        }
    }
    
    /**
     * 设置温度数据
     */
    setTemperatureData(temperatureMatrix, firstRead = false) {
        this.data = temperatureMatrix;
        
        if (firstRead) {
            // 计算平均温度作为参考
            let sum = 0;
            let count = 0;
            
            for (let i = 0; i < this.gridHeight; i++) {
                for (let j = 0; j < this.gridWidth; j++) {
                    sum += temperatureMatrix[i][j];
                    count++;
                }
            }
            
            const average = sum / count;
            
            // 计算偏置值
            this.offset = [];
            for (let i = 0; i < this.gridHeight; i++) {
                this.offset[i] = [];
                for (let j = 0; j < this.gridWidth; j++) {
                    this.offset[i][j] = average - temperatureMatrix[i][j];
                }
            }
            
            this.firstAverage = average;
        }
        
        this.draw();
    }
    
    /**
     * 绘制热力图
     */
    draw() {
        if (!this.data) return;
        
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // 计算温差数据
        const tempDiff = this.calculateTemperatureDiff();
        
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
    }
    
    /**
     * 计算温差数据
     */
    calculateTemperatureDiff() {
        if (!this.data || !this.offset || !this.firstAverage) {
            return this.createEmptyMatrix();
        }
        
        const tempDiff = [];
        
        for (let i = 0; i < this.gridHeight; i++) {
            tempDiff[i] = [];
            for (let j = 0; j < this.gridWidth; j++) {
                // 应用偏置
                const adjustedTemp = this.data[i][j] + this.offset[i][j];
                
                // 计算温差（仅显示大于0的温差）
                const diff = adjustedTemp - this.firstAverage;
                tempDiff[i][j] = diff > 0 ? diff : 0;
            }
        }
        
        return tempDiff;
    }
    
    /**
     * 计算指定数据矩阵某个点的温差
     */
    calculateTemperatureDiffForPoint(tempMatrix, row, col) {
        if (!tempMatrix || !this.offset || !this.firstAverage) {
            return 0;
        }
        
        // 应用偏置
        const adjustedTemp = tempMatrix[row][col] + this.offset[row][col];
        
        // 计算温差（仅返回大于0的温差）
        const diff = adjustedTemp - this.firstAverage;
        return diff > 0 ? diff : 0;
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
     * 获取最大温差和位置
     */
    getMaxTemperature() {
        const tempDiff = this.calculateTemperatureDiff();
        
        let maxVal = -Infinity;
        let maxRow = -1;
        let maxCol = -1;
        
        for (let i = 0; i < this.gridHeight; i++) {
            for (let j = 0; j < this.gridWidth; j++) {
                if (tempDiff[i][j] > maxVal) {
                    maxVal = tempDiff[i][j];
                    maxRow = i;
                    maxCol = j;
                }
            }
        }
        
        // 翻转坐标（因为显示时翻转了）
        const displayRow = this.gridHeight - maxRow;
        const displayCol = this.gridWidth - maxCol;
        
        return {
            value: maxVal,
            row: displayRow,
            col: displayCol
        };
    }
    
    /**
     * 获取温差矩阵
     */
    getTemperatureDiffMatrix() {
        return this.calculateTemperatureDiff();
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
        
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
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
        if (!this.data) return false;
        for (let i = 0; i < this.gridHeight; i++) {
            for (let j = 0; j < this.gridWidth; j++) {
                if (this.data[i][j] !== 0.0) {
                    return true;
                }
            }
        }
        return false;
    }
}

// 导出
export default HeatmapViewer;

