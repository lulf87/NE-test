// 3D热力图模块
// 使用全局Three.js库
import {
    createBaselineInfo,
    computeTemperatureRiseMatrix,
    collectRisePoints
} from './temperatureRise.js';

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
        this.baselineInfo = null;
        this.directTemperatureRiseMatrix = null;
        this.isRotating = false;
        this.isPanning = false;
        this.lastMouseX = 0;
        this.lastMouseY = 0;
        this.rotationX = 0.5; // 初始旋转角度
        this.rotationY = 0.8;
        this.radius = 50; // 相机距离原点的半径
        this.minDistance = 12;
        this.maxDistance = 180;
        this.target = new THREE.Vector3(0, 0, 0);
        this.initialView = {
            rotationX: 0.5,
            rotationY: 0.8,
            radius: 50,
            target: new THREE.Vector3(0, 0, 0)
        };
        this.needsUpdate = false; // 标记是否需要更新渲染
        this.animationFrameId = null; // 动画帧ID，用于取消
        this.lastRotationX = 0.5; // 上次的旋转角度
        this.lastRotationY = 0.8; // 上次的旋转角度
        this.lastRadius = 50; // 上次的半径
        this.lastTarget = this.target.clone();
        this.renderSubdivision = 4; // 网格细分倍数（每个原始网格点细分为4×4个子网格）
        this.maxRiseMarker = null;
        this.resizeObserver = null;
        this.hasUserAdjustedView = false;
        this.hasAutoFitted = false;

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
        const width = Math.max(1, this.container.clientWidth);
        const height = Math.max(1, this.container.clientHeight);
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
        if (window.ResizeObserver) {
            this.resizeObserver = new ResizeObserver(() => {
                this.handleResize();
                this.needsUpdate = true;
            });
            this.resizeObserver.observe(this.container);
        }

        // 开始渲染循环
        this.needsUpdate = true; // 初始时标记需要渲染
        this.animate();
    }

    /**
     * 绑定交互事件
     */
    bindEvents() {
        const canvas = this.renderer.domElement;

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

        canvas.addEventListener('contextmenu', (e) => e.preventDefault());

        canvas.addEventListener('mousedown', (e) => {
            this.lastMouseX = e.clientX;
            this.lastMouseY = e.clientY;

            if (e.button === 0) {
                this.isRotating = true;
                this.isPanning = false;
            } else if (e.button === 1 || e.button === 2) {
                this.isPanning = true;
                this.isRotating = false;
            }

            this.needsUpdate = true;
            e.preventDefault();
        });

        const handleMouseMove = throttle((e) => {
            const deltaX = e.clientX - this.lastMouseX;
            const deltaY = e.clientY - this.lastMouseY;

            if (this.isRotating) {
                this.rotateBy(deltaX, deltaY);
            } else if (this.isPanning) {
                this.panBy(deltaX, deltaY);
            }

            this.lastMouseX = e.clientX;
            this.lastMouseY = e.clientY;
        }, 16);

        canvas.addEventListener('mousemove', handleMouseMove);

        canvas.addEventListener('mouseup', () => {
            this.isRotating = false;
            this.isPanning = false;
        });

        canvas.addEventListener('mouseleave', () => {
            this.isRotating = false;
            this.isPanning = false;
        });

        const handleTouchMove = throttle((e) => {
            if (this.isRotating && e.touches.length === 1) {
                const deltaX = e.touches[0].clientX - this.lastMouseX;
                const deltaY = e.touches[0].clientY - this.lastMouseY;
                this.rotateBy(deltaX, deltaY);
                this.lastMouseX = e.touches[0].clientX;
                this.lastMouseY = e.touches[0].clientY;
            }
        }, 16);

        canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            if (e.touches.length === 1) {
                this.isRotating = true;
                this.lastMouseX = e.touches[0].clientX;
                this.lastMouseY = e.touches[0].clientY;
                this.needsUpdate = true;
            }
        });

        canvas.addEventListener('touchmove', handleTouchMove);

        canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.isRotating = false;
            this.isPanning = false;
        });

        canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            e.stopPropagation();

            let delta;
            if (e.deltaMode === 0) {
                delta = e.deltaY;
            } else if (e.deltaMode === 1) {
                delta = e.deltaY * 10;
            } else {
                delta = e.deltaY * 100;
            }

            this.zoomBy(1 + delta * 0.005);
        }, { passive: false });
    }

    rotateBy(deltaX, deltaY) {
        const newRotationY = this.rotationY + deltaX * 0.01;
        const newRotationX = this.rotationX + deltaY * 0.01;
        const clampedRotationX = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, newRotationX));

        if (Math.abs(newRotationY - this.rotationY) > 0.001 ||
            Math.abs(clampedRotationX - this.rotationX) > 0.001) {
            this.rotationY = newRotationY;
            this.rotationX = clampedRotationX;
            this.needsUpdate = true;
            this.hasUserAdjustedView = true;
        }
    }

    panBy(deltaX, deltaY) {
        if (!this.camera) return;

        const canvas = this.renderer.domElement;
        const panScale = this.radius / Math.max(canvas.clientHeight || 1, 1);
        const direction = new THREE.Vector3();
        this.camera.getWorldDirection(direction);
        const right = new THREE.Vector3().crossVectors(direction, this.camera.up).normalize();
        const up = this.camera.up.clone().normalize();
        const move = right.multiplyScalar(-deltaX * panScale).add(up.multiplyScalar(deltaY * panScale));

        this.target.add(move);
        this.needsUpdate = true;
        this.hasUserAdjustedView = true;
    }

    zoomBy(scaleFactor, markUserAdjusted = true) {
        const nextRadius = Math.max(this.minDistance, Math.min(this.maxDistance, this.radius * scaleFactor));
        if (Math.abs(nextRadius - this.radius) > 0.01) {
            this.radius = nextRadius;
            this.needsUpdate = true;
            if (markUserAdjusted) {
                this.hasUserAdjustedView = true;
            }
        }
    }

    zoomIn() {
        this.zoomBy(0.82);
    }

    zoomOut() {
        this.zoomBy(1.22);
    }

    /**
     * 处理窗口大小变化
     */
    handleResize() {
        const width = Math.floor(this.container.clientWidth);
        const height = Math.floor(this.container.clientHeight);
        if (width <= 0 || height <= 0) {
            return;
        }

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();

        this.renderer.setSize(width, height);
    }

    /**
     * 设置温度数据（首次读取时计算基准，后续计算温升并更新3D网格）
     */
    setTemperatureData(temperatureMatrix, firstRead = false) {
        if (!temperatureMatrix) return;

        this.directTemperatureRiseMatrix = null;
        this.data = temperatureMatrix;

        if (firstRead) {
            this.setBaselineInfo(createBaselineInfo(temperatureMatrix));
            // 首次读取不创建3D网格（初始温度）
            return;
        }

        // 计算温升并更新3D网格
        const temperatureRiseMatrix = this.calculateTemperatureRise();
        this.update3DMesh(temperatureRiseMatrix);
    }

    setTemperatureRiseData(temperatureRiseMatrix) {
        if (!temperatureRiseMatrix) return;

        this.directTemperatureRiseMatrix = temperatureRiseMatrix;
        this.data = null;
        this.offset = null;
        this.firstAverage = null;
        this.baselineInfo = null;
        const displayMatrix = this.calculateTemperatureRise();
        this.update3DMesh(displayMatrix);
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
            this.removeMaxRiseMarker();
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

        const maxRise = 6.0; // 温升色标上限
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
                const normalized = Math.max(0, Math.min(1, temp / maxRise));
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
        this.updateMaxRiseMarker(tempDiffMatrix);

        if (!this.hasAutoFitted || !this.hasUserAdjustedView) {
            this.fitView({ saveAsInitial: !this.hasAutoFitted });
            this.hasAutoFitted = true;
        }

        // 标记需要更新渲染
        this.needsUpdate = true;
    }

    updateMaxRiseMarker(temperatureRiseMatrix) {
        this.removeMaxRiseMarker();

        const point = this.getMaxRisePoint(temperatureRiseMatrix);
        if (!point || point.value <= 0 || !this.mesh) return;

        const x = point.col * (32.0 / (this.gridWidth - 1)) - 16.0;
        const y = -(point.row * (24.0 / (this.gridHeight - 1)) - 12.0);
        const z = point.value * 3.0 + 0.35;

        const marker = new THREE.Group();
        marker.position.set(x, y, z);

        const sphere = new THREE.Mesh(
            new THREE.SphereGeometry(0.45, 18, 18),
            new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        marker.add(sphere);

        const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.62, 0.82, 32),
            new THREE.MeshBasicMaterial({
                color: 0x111111,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.85
            })
        );
        marker.add(ring);

        const label = this.createTextSprite(`${point.pointId} ΔT ${point.value.toFixed(1)}℃`);
        label.position.set(2.9, 0, 1.2);
        marker.add(label);

        this.maxRiseMarker = marker;
        this.mesh.add(marker);
    }

    removeMaxRiseMarker() {
        if (!this.maxRiseMarker) return;

        if (this.maxRiseMarker.parent) {
            this.maxRiseMarker.parent.remove(this.maxRiseMarker);
        }
        this.maxRiseMarker.traverse((child) => {
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
                if (child.material.map) child.material.map.dispose();
                child.material.dispose();
            }
        });
        this.maxRiseMarker = null;
    }

    createTextSprite(text) {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = 'rgba(20, 20, 20, 0.88)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 24px "Microsoft YaHei", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

        const texture = new THREE.CanvasTexture(canvas);
        const material = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false
        });
        const sprite = new THREE.Sprite(material);
        sprite.scale.set(8, 2, 1);
        return sprite;
    }

    getMaxRisePoint(temperatureRiseMatrix = this.calculateTemperatureRise()) {
        const point = collectRisePoints(temperatureRiseMatrix)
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
        const point = this.getMaxRisePoint();
        return {
            value: point?.value ?? 0,
            row: (point?.row ?? 0) + 1,
            col: (point?.col ?? 0) + 1,
            pointId: point?.pointId ?? 'P001'
        };
    }

    getMaxTemperature() {
        return this.getMaxRise();
    }

    /**
     * 获取温升矩阵
     */
    getTemperatureRiseMatrix() {
        if (this.directTemperatureRiseMatrix) {
            return this.deepClone(this.directTemperatureRiseMatrix);
        }
        return this.calculateTemperatureRise();
    }

    getTemperatureDiffMatrix() {
        return this.getTemperatureRiseMatrix();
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
        const radiusChanged = Math.abs(this.radius - this.lastRadius) > 0.01;
        const targetChanged = this.target.distanceToSquared(this.lastTarget) > 0.0001;

        if (rotationChanged || radiusChanged || targetChanged || this.needsUpdate) {
            const x = this.radius * Math.cos(this.rotationX) * Math.sin(this.rotationY);
            const y = this.radius * Math.sin(this.rotationX);
            const z = this.radius * Math.cos(this.rotationX) * Math.cos(this.rotationY);

            this.camera.position.set(this.target.x + x, this.target.y + y + 15, this.target.z + z);
            this.camera.lookAt(this.target);

            // 更新记录的值
            this.lastRotationX = this.rotationX;
            this.lastRotationY = this.rotationY;
            this.lastRadius = this.radius;
            this.lastTarget.copy(this.target);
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

        // 如果正在交互，始终渲染以保持流畅
        if (this.isRotating || this.isPanning) {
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
        this.rotationX = this.initialView.rotationX;
        this.rotationY = this.initialView.rotationY;
        this.radius = this.initialView.radius;
        this.target.copy(this.initialView.target);
        this.hasUserAdjustedView = false;
        this.needsUpdate = true;
        this.updateCamera();
    }

    fitView(options = {}) {
        const { saveAsInitial = false } = options;
        const box = new THREE.Box3();
        if (this.mesh?.geometry) {
            this.mesh.geometry.computeBoundingBox();
            box.copy(this.mesh.geometry.boundingBox).applyMatrix4(this.mesh.matrixWorld);
        } else {
            box.set(new THREE.Vector3(-16, -12, 0), new THREE.Vector3(16, 12, 8));
        }

        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxSize = Math.max(size.x, size.y, size.z, 1);
        const fov = this.camera.fov * Math.PI / 180;
        const fitDistance = maxSize / (2 * Math.tan(fov / 2));
        this.target.copy(center);
        this.radius = Math.max(this.minDistance, Math.min(this.maxDistance, fitDistance * 1.15));
        this.needsUpdate = true;
        this.updateCamera();

        if (saveAsInitial) {
            this.initialView = {
                rotationX: this.rotationX,
                rotationY: this.rotationY,
                radius: this.radius,
                target: this.target.clone()
            };
        }
    }
}

export default Heatmap3D;
