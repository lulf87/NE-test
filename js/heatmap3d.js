// 3D热力图模块
// 使用全局Three.js库

const THREE = window.THREE;

class Heatmap3D {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        if (!this.container) {
            console.error(`3D容器 ${containerId} 未找到`);
            return;
        }
        
        if (!THREE) {
            console.error('Three.js库未加载，请检查CDN链接');
            return;
        }
        
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.mesh = null;
        this.gridWidth = 32;
        this.gridHeight = 24;
        this.data = null;
        this.offset = null;
        this.firstAverage = null;
        this.isRotating = false;
        this.lastMouseX = 0;
        this.lastMouseY = 0;
        this.rotationX = 0.5; // 初始旋转角度
        this.rotationY = 0.8;
        this.radius = 50; // 相机距离原点的半径
        this.needsUpdate = false; // 标记是否需要更新渲染
        this.animationFrameId = null; // 动画帧ID，用于取消
        this.lastRotationX = 0.5; // 上次的旋转角度
        this.lastRotationY = 0.8; // 上次的旋转角度
        this.lastRadius = 50; // 上次的半径
        this.renderSubdivision = 4; // 网格细分倍数（每个原始网格点细分为4×4个子网格）
        
        this.init();
    }
    
    /**
     * 初始化3D场景
     */
    init() {
        // 创建场景
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x212121);
        
        // 创建相机
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
        // 设置初始相机位置
        this.updateCamera();
        
        // 创建渲染器
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.container.appendChild(this.renderer.domElement);
        
        // 添加光源
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);
        
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(50, 50, 50);
        this.scene.add(directionalLight);
        
        // 添加网格辅助线（可选，保持背景网格）
        // 创建32×24的网格，匹配实际热力图尺寸
        const gridHelper = this.createCustomGrid(32, 24);
        this.scene.add(gridHelper);
        
        // 不添加坐标轴（根据用户要求）
        
        // 绑定交互事件
        this.bindEvents();
        
        // 响应窗口大小变化
        window.addEventListener('resize', () => {
            this.handleResize();
            this.needsUpdate = true; // 窗口大小变化时需要重新渲染
        });
        
        // 开始渲染循环
        this.needsUpdate = true; // 初始时标记需要渲染
        this.animate();
    }
    
    /**
     * 绑定交互事件
     */
    bindEvents() {
        const canvas = this.renderer.domElement;
        
        // 节流函数，限制更新频率
        let throttleTimer = null;
        const throttle = (callback, delay) => {
            return (...args) => {
                if (!throttleTimer) {
                    callback.apply(this, args);
                    throttleTimer = setTimeout(() => {
                        throttleTimer = null;
                    }, delay);
                }
            };
        };
        
        // 鼠标按下
        canvas.addEventListener('mousedown', (e) => {
            // 只有左键按下时才启用旋转
            if (e.button === 0) {
                this.isRotating = true;
                this.lastMouseX = e.clientX;
                this.lastMouseY = e.clientY;
                this.needsUpdate = true; // 标记需要更新
                e.preventDefault(); // 防止默认行为
            }
        });
        
        // 鼠标移动（使用节流优化性能）
        const handleMouseMove = throttle((e) => {
            if (this.isRotating) {
                const deltaX = e.clientX - this.lastMouseX;
                const deltaY = e.clientY - this.lastMouseY;
                
                // 更新旋转角度
                const newRotationY = this.rotationY + deltaX * 0.01;
                const newRotationX = this.rotationX + deltaY * 0.01;
                
                // 限制X轴旋转角度
                const clampedRotationX = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, newRotationX));
                
                // 只在角度实际改变时更新
                if (Math.abs(newRotationY - this.rotationY) > 0.001 || 
                    Math.abs(clampedRotationX - this.rotationX) > 0.001) {
                    this.rotationY = newRotationY;
                    this.rotationX = clampedRotationX;
                    this.needsUpdate = true; // 标记需要更新
                }
                
                this.lastMouseX = e.clientX;
                this.lastMouseY = e.clientY;
            }
        }, 16); // 约60fps的更新频率
        
        canvas.addEventListener('mousemove', handleMouseMove);
        
        // 鼠标释放
        canvas.addEventListener('mouseup', () => {
            this.isRotating = false;
        });
        
        // 鼠标离开
        canvas.addEventListener('mouseleave', () => {
            this.isRotating = false;
        });
        
        // 触摸事件（优化版）
        const handleTouchMove = throttle((e) => {
            if (this.isRotating && e.touches.length === 1) {
                const deltaX = e.touches[0].clientX - this.lastMouseX;
                const deltaY = e.touches[0].clientY - this.lastMouseY;
                
                // 更新旋转角度
                const newRotationY = this.rotationY + deltaX * 0.01;
                const newRotationX = this.rotationX + deltaY * 0.01;
                
                // 限制X轴旋转角度
                const clampedRotationX = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, newRotationX));
                
                // 只在角度实际改变时更新
                if (Math.abs(newRotationY - this.rotationY) > 0.001 || 
                    Math.abs(clampedRotationX - this.rotationX) > 0.001) {
                    this.rotationY = newRotationY;
                    this.rotationX = clampedRotationX;
                    this.needsUpdate = true; // 标记需要更新
                }
                
                this.lastMouseX = e.touches[0].clientX;
                this.lastMouseY = e.touches[0].clientY;
            }
        }, 16); // 约60fps的更新频率
        
        canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            if (e.touches.length === 1) {
                this.isRotating = true;
                this.lastMouseX = e.touches[0].clientX;
                this.lastMouseY = e.touches[0].clientY;
                this.needsUpdate = true; // 标记需要更新
            }
        });
        
        canvas.addEventListener('touchmove', handleTouchMove);
        
        canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.isRotating = false;
        });
        
        // 滚轮缩放（支持鼠标滚轮和Mac触控板双指缩放手势）
        canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            e.stopPropagation(); // 阻止事件冒泡，避免干扰其他交互
            
            // 计算缩放距离（支持不同的deltaMode：0=像素，1=行，2=页）
            let delta;
            if (e.deltaMode === 0) {
                // 像素模式（通常用于触控板）
                delta = e.deltaY;
            } else if (e.deltaMode === 1) {
                // 行模式（鼠标滚轮）
                delta = e.deltaY * 10;
            } else {
                // 页模式
                delta = e.deltaY * 100;
            }
            
            // 缩放速度：向上滚动（deltaY < 0）缩小，向下滚动（deltaY > 0）放大
            const zoomSpeed = 0.01; // 调整缩放速度
            const scaleFactor = 1 + delta * zoomSpeed; // 使用乘法因子，更平滑
            
            // 计算新的半径
            const newRadius = this.radius * scaleFactor;
            
            // 限制缩放范围（10到500）
            if (newRadius >= 10 && newRadius <= 500) {
                // 更新radius
                this.radius = newRadius;
                // 通过updateCamera更新相机位置，保持旋转角度不变
                this.updateCamera();
                this.needsUpdate = true; // 标记需要更新
            }
        }, { passive: false }); // 使用passive: false确保preventDefault生效
    }
    
    /**
     * 处理窗口大小变化
     */
    handleResize() {
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        
        this.renderer.setSize(width, height);
    }
    
    /**
     * 设置温度数据（首次读取时计算基准，后续计算温差并更新3D网格）
     */
    setTemperatureData(temperatureMatrix, firstRead = false) {
        if (!temperatureMatrix) return;
        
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
            
            // 首次读取不创建3D网格（初始温度）
            return;
        }
        
        // 计算温差并更新3D网格
        const tempDiffMatrix = this.calculateTemperatureDiff();
        this.update3DMesh(tempDiffMatrix);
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
     * 创建空矩阵
     */
    createEmptyMatrix() {
        const matrix = [];
        for (let i = 0; i < this.gridHeight; i++) {
            matrix[i] = [];
            for (let j = 0; j < this.gridWidth; j++) {
                matrix[i][j] = 0;
            }
        }
        return matrix;
    }
    
    /**
     * 创建自定义网格线（匹配热力图尺寸）
     */
    createCustomGrid(width, height) {
        const group = new THREE.Group();
        
        // 创建网格线的材质
        const material = new THREE.LineBasicMaterial({
            color: 0x222222,
            transparent: true,
            opacity: 0.3
        });
        
        // 绘制竖直线（沿X方向）
        for (let i = 0; i <= width; i++) {
            const x = (i / width) * 32 - 16;
            const geometry = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(x, -12, 0),
                new THREE.Vector3(x, 12, 0)
            ]);
            group.add(new THREE.Line(geometry, material));
        }
        
        // 绘制横线（沿Y方向）
        for (let i = 0; i <= height; i++) {
            const y = (i / height) * 24 - 12;
            const geometry = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(-16, y, 0),
                new THREE.Vector3(16, y, 0)
            ]);
            group.add(new THREE.Line(geometry, material));
        }
        
        return group;
    }
    
    /**
     * 双线性插值函数
     */
    bilinearInterpolation(data, row, col, maxRow, maxCol) {
        // 确保索引在有效范围内
        const r1 = Math.max(0, Math.min(Math.floor(row), maxRow - 1));
        const c1 = Math.max(0, Math.min(Math.floor(col), maxCol - 1));
        const r2 = Math.min(r1 + 1, maxRow - 1);
        const c2 = Math.min(c1 + 1, maxCol - 1);
        
        // 获取四个角点的值
        const v11 = data[r1][c1] || 0;
        const v12 = data[r1][c2] || 0;
        const v21 = data[r2][c1] || 0;
        const v22 = data[r2][c2] || 0;
        
        // 计算插值权重
        const dr = row - r1;
        const dc = col - c1;
        
        // 双线性插值
        const v1 = v11 * (1 - dc) + v12 * dc;
        const v2 = v21 * (1 - dc) + v22 * dc;
        const result = v1 * (1 - dr) + v2 * dr;
        
        return result;
    }
    
    /**
     * 更新3D网格（内部方法，高分辨率版本）
     */
    update3DMesh(tempDiffMatrix) {
        // 移除旧的网格
        if (this.mesh) {
            this.scene.remove(this.mesh);
            this.mesh.geometry.dispose();
            this.mesh.material.dispose();
        }
        
        // 计算高分辨率网格的尺寸
        const renderWidth = (this.gridWidth - 1) * this.renderSubdivision + 1;
        const renderHeight = (this.gridHeight - 1) * this.renderSubdivision + 1;
        
        // 使用BufferGeometry手动创建更高分辨率的网格
        const geometry = new THREE.BufferGeometry();
        const vertices = [];
        const colors = [];
        const indices = [];
        
        const maxTemp = 6.0; // 最大温差
        const heightScale = 3.0; // 高度缩放因子
        
        // 计算网格间隔
        const xRenderStep = 32.0 / (renderWidth - 1);
        const yRenderStep = 24.0 / (renderHeight - 1);
        
        // 生成顶点和颜色
        for (let renderRow = 0; renderRow < renderHeight; renderRow++) {
            for (let renderCol = 0; renderCol < renderWidth; renderCol++) {
                // 计算在原始数据坐标系中的位置
                const origRow = renderRow / this.renderSubdivision;
                const origCol = renderCol / this.renderSubdivision;
                
                // 计算世界坐标位置
                const x = renderCol * xRenderStep - 16.0;
                const y = -(renderRow * yRenderStep - 12.0);
                
                // 使用双线性插值获取温度值
                const temp = this.bilinearInterpolation(
                    tempDiffMatrix,
                    origRow,
                    origCol,
                    this.gridHeight,
                    this.gridWidth
                );
                
                // 计算Z坐标（高度）
                const z = temp * heightScale;
                vertices.push(x, y, z);
                
                // 计算颜色
                const normalized = Math.max(0, Math.min(1, temp / maxTemp));
                const color = this.temperatureToColor(normalized);
                colors.push(color.r, color.g, color.b);
            }
        }
        
        // 生成索引（三角形）
        for (let row = 0; row < renderHeight - 1; row++) {
            for (let col = 0; col < renderWidth - 1; col++) {
                const topLeft = row * renderWidth + col;
                const topRight = topLeft + 1;
                const bottomLeft = (row + 1) * renderWidth + col;
                const bottomRight = bottomLeft + 1;
                
                // 两个三角形组成一个四边形
                // 第一个三角形
                indices.push(topLeft, bottomLeft, topRight);
                // 第二个三角形
                indices.push(topRight, bottomLeft, bottomRight);
            }
        }
        
        // 设置几何体属性
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        
        // 创建材质（根据温度值着色）
        const material = new THREE.MeshPhongMaterial({
            vertexColors: true,
            side: THREE.DoubleSide,
            flatShading: false
        });
        
        // 创建网格
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.rotation.x = -Math.PI / 2;
        this.mesh.position.set(0, 0, 0);
        this.scene.add(this.mesh);
        
        // 标记需要更新渲染
        this.needsUpdate = true;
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
        return this.data ? this.deepClone(this.data) : null;
    }
    
    /**
     * 深拷贝
     */
    deepClone(obj) {
        return JSON.parse(JSON.stringify(obj));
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
     * 温度值转颜色（返回THREE.Color对象）
     */
    temperatureToColor(normalized) {
        const colorStops = [
            { pos: 0.0, color: [0, 0, 255] },      // 蓝色
            { pos: 0.2, color: [0, 255, 0] },      // 绿色
            { pos: 0.4, color: [255, 255, 0] },    // 黄色
            { pos: 0.6, color: [255, 165, 0] },    // 橙色
            { pos: 0.8, color: [255, 0, 0] },      // 红色
            { pos: 1.0, color: [255, 255, 255] }   // 白色
        ];
        
        for (let i = 0; i < colorStops.length - 1; i++) {
            const current = colorStops[i];
            const next = colorStops[i + 1];
            
            if (normalized >= current.pos && normalized <= next.pos) {
                const t = (normalized - current.pos) / (next.pos - current.pos);
                const r = (current.color[0] + t * (next.color[0] - current.color[0])) / 255;
                const g = (current.color[1] + t * (next.color[1] - current.color[1])) / 255;
                const b = (current.color[2] + t * (next.color[2] - current.color[2])) / 255;
                return new THREE.Color(r, g, b);
            }
        }
        
        return new THREE.Color(1, 1, 1); // 白色
    }
    
    /**
     * 更新相机位置（根据旋转）
     */
    updateCamera() {
        // 只在角度或半径实际改变时更新相机位置
        const rotationChanged = Math.abs(this.rotationX - this.lastRotationX) > 0.0001 || 
                                Math.abs(this.rotationY - this.lastRotationY) > 0.0001;
        const radiusChanged = Math.abs(this.radius - this.lastRadius) > 0.01; // 降低阈值，确保缩放时能触发更新
        
        if (rotationChanged || radiusChanged || this.needsUpdate) {
            const x = this.radius * Math.cos(this.rotationX) * Math.sin(this.rotationY);
            const y = this.radius * Math.sin(this.rotationX);
            const z = this.radius * Math.cos(this.rotationX) * Math.cos(this.rotationY);
            
            this.camera.position.set(x, y + 15, z);
            this.camera.lookAt(0, 0, 0);
            
            // 更新记录的值
            this.lastRotationX = this.rotationX;
            this.lastRotationY = this.rotationY;
            this.lastRadius = this.radius;
            this.needsUpdate = false;
            
            return true; // 返回true表示相机已更新
        }
        
        return false; // 返回false表示相机未更新
    }
    
    /**
     * 动画循环（优化版：只在需要时更新）
     */
    animate() {
        this.animationFrameId = requestAnimationFrame(() => this.animate());
        
        // 检查是否需要更新
        let shouldRender = false;
        
        // 如果正在旋转，始终渲染以保持流畅
        if (this.isRotating) {
            shouldRender = true;
        }
        
        // 更新相机（只在需要时）
        const cameraUpdated = this.updateCamera();
        
        // 如果相机已更新或需要更新，则渲染
        if (cameraUpdated || this.needsUpdate) {
            shouldRender = true;
        }
        
        // 只在需要时渲染
        if (shouldRender) {
            this.renderer.render(this.scene, this.camera);
        }
    }
    
    /**
     * 显示3D视图
     */
    show() {
        this.container.style.display = 'block';
        this.handleResize();
        this.needsUpdate = true; // 确保显示时触发渲染
    }
    
    /**
     * 隐藏3D视图
     */
    hide() {
        this.container.style.display = 'none';
    }
    
    /**
     * 重置视角
     */
    resetView() {
        this.rotationX = 0.5; // 重置初始视角
        this.rotationY = 0.8;
        this.radius = 50;
        this.needsUpdate = true; // 标记需要更新
        this.updateCamera(); // 立即更新相机
    }
}

export default Heatmap3D;

