const GRID_ROWS = 24;
const GRID_COLS = 32;
const POINT_COUNT = GRID_ROWS * GRID_COLS;

const DEFAULT_OPTIONS = {
    temperatureOffset: 0,
    applyTemperatureOffsetToResult: false
};

function createBaselineInfo(firstTemperatureMatrix) {
    validateMatrix(firstTemperatureMatrix, 'firstTemperatureMatrix');
    
    let sum = 0;
    for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
            sum += firstTemperatureMatrix[row][col];
        }
    }
    
    const firstAverage = sum / POINT_COUNT;
    const offset = firstTemperatureMatrix.map((line) => line.map((value) => firstAverage - value));
    
    return {
        firstAverage,
        offset,
        firstTemperature: cloneMatrix(firstTemperatureMatrix)
    };
}

function computeTemperatureRiseResults(matrix, baselineInfo, options = {}) {
    validateMatrix(matrix, 'matrix');
    validateBaselineInfo(baselineInfo);
    
    const resolvedOptions = { ...DEFAULT_OPTIONS, ...options };
    const temperatureRiseMatrix = computeTemperatureRiseMatrix(matrix, baselineInfo, resolvedOptions);
    const currentTopRisePoints = collectRisePoints(temperatureRiseMatrix)
        .sort((a, b) => b.temperatureRise - a.temperatureRise || a.pointIndex - b.pointIndex)
        .slice(0, 5);
    const currentMaxRisePoint = currentTopRisePoints[0] || null;
    const currentMaxRise = currentMaxRisePoint ? currentMaxRisePoint.temperatureRise : null;
    
    const previous = resolvedOptions.previousSessionResult || null;
    const hasPreviousSessionMax = Number.isFinite(previous?.sessionMaxRise);
    const usePreviousSessionMax = hasPreviousSessionMax && previous.sessionMaxRise > currentMaxRise;
    const sessionMaxRisePoint = usePreviousSessionMax ? previous.sessionMaxRisePoint : currentMaxRisePoint;
    const sessionMaxRise = usePreviousSessionMax ? previous.sessionMaxRise : currentMaxRise;
    const sessionMaxRiseTime = usePreviousSessionMax
        ? previous.sessionMaxRiseTime
        : (resolvedOptions.sampleTime ?? null);
    
    const thresholdConfigured = Number.isFinite(resolvedOptions.threshold);
    const threshold = thresholdConfigured ? resolvedOptions.threshold : null;
    const passFailStatus = thresholdConfigured
        ? (sessionMaxRise <= threshold ? '合格' : '不合格')
        : '未判定';
    
    return {
        currentMaxRise,
        currentMaxRisePoint,
        currentMaxRisePointId: currentMaxRisePoint?.pointId ?? null,
        currentMaxRisePosition: currentMaxRisePoint?.position ?? null,
        currentTopRisePoints,
        
        sessionMaxRise,
        sessionMaxRisePoint,
        sessionMaxRisePointId: sessionMaxRisePoint?.pointId ?? null,
        sessionMaxRisePosition: sessionMaxRisePoint?.position ?? null,
        sessionMaxRiseTime,
        
        passFailStatus,
        threshold,
        thresholdConfigured,
        temperatureRiseMatrix
    };
}

function computeTemperatureRiseMatrixResults(temperatureRiseMatrix, options = {}) {
    validateMatrix(temperatureRiseMatrix, 'temperatureRiseMatrix');

    const resolvedOptions = { ...DEFAULT_OPTIONS, ...options };
    const currentTopRisePoints = collectRisePoints(temperatureRiseMatrix)
        .sort((a, b) => b.temperatureRise - a.temperatureRise || a.pointIndex - b.pointIndex)
        .slice(0, 5);
    const currentMaxRisePoint = currentTopRisePoints[0] || null;
    const currentMaxRise = currentMaxRisePoint ? currentMaxRisePoint.temperatureRise : null;

    const previous = resolvedOptions.previousSessionResult || null;
    const hasPreviousSessionMax = Number.isFinite(previous?.sessionMaxRise);
    const usePreviousSessionMax = hasPreviousSessionMax && previous.sessionMaxRise > currentMaxRise;
    const sessionMaxRisePoint = usePreviousSessionMax ? previous.sessionMaxRisePoint : currentMaxRisePoint;
    const sessionMaxRise = usePreviousSessionMax ? previous.sessionMaxRise : currentMaxRise;
    const sessionMaxRiseTime = usePreviousSessionMax
        ? previous.sessionMaxRiseTime
        : (resolvedOptions.sampleTime ?? null);

    const thresholdConfigured = Number.isFinite(resolvedOptions.threshold);
    const threshold = thresholdConfigured ? resolvedOptions.threshold : null;
    const passFailStatus = thresholdConfigured
        ? (sessionMaxRise <= threshold ? '合格' : '不合格')
        : '未判定';

    return {
        currentMaxRise,
        currentMaxRisePoint,
        currentMaxRisePointId: currentMaxRisePoint?.pointId ?? null,
        currentMaxRisePosition: currentMaxRisePoint?.position ?? null,
        currentTopRisePoints,

        sessionMaxRise,
        sessionMaxRisePoint,
        sessionMaxRisePointId: sessionMaxRisePoint?.pointId ?? null,
        sessionMaxRisePosition: sessionMaxRisePoint?.position ?? null,
        sessionMaxRiseTime,

        passFailStatus,
        threshold,
        thresholdConfigured,
        temperatureRiseMatrix: cloneMatrix(temperatureRiseMatrix),
        algorithmVerified: false
    };
}

function computeTemperatureRiseMatrix(matrix, baselineInfo, options = {}) {
    const resolvedOptions = { ...DEFAULT_OPTIONS, ...options };
    const resultOffset = resolvedOptions.applyTemperatureOffsetToResult
        ? Number(resolvedOptions.temperatureOffset) || 0
        : 0;
    
    return matrix.map((line, row) => line.map((value, col) => {
        // 温升基准算法：
        // firstAverage = 首次有效温度矩阵的 768 点平均温度
        // offset[row][col] = firstAverage - firstTemperature[row][col]
        // adjustedCurrent = currentTemperature[row][col] + offset[row][col]
        // temperatureRise = adjustedCurrent - firstAverage
        // 该算法等价于 temperatureRise = currentTemperature[row][col] - firstTemperature[row][col]。
        const adjustedCurrent = value + resultOffset + baselineInfo.offset[row][col];
        return adjustedCurrent - baselineInfo.firstAverage;
    }));
}

function collectRisePoints(temperatureRiseMatrix) {
    const points = [];
    for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
            const temperatureRise = temperatureRiseMatrix[row][col];
            const pointIndex = getPointIndex(row, col);
            points.push({
                pointIndex,
                pointId: formatPointId(row, col),
                rowIndex: row,
                colIndex: col,
                position: getPointPosition(row, col),
                temperatureRise
            });
        }
    }
    return points;
}

function getPointIndex(row, col) {
    return row * GRID_COLS + col + 1;
}

function formatPointId(row, col) {
    return `P${String(getPointIndex(row, col)).padStart(3, '0')}`;
}

function getPointPosition(row, col) {
    return {
        row: row + 1,
        col: col + 1
    };
}

function cloneMatrix(matrix) {
    return matrix.map((line) => line.slice());
}

function validateMatrix(matrix, name) {
    if (!Array.isArray(matrix) || matrix.length !== GRID_ROWS) {
        throw new Error(`${name} 必须是 ${GRID_ROWS} x ${GRID_COLS} 温度矩阵`);
    }
    
    for (let row = 0; row < GRID_ROWS; row++) {
        if (!Array.isArray(matrix[row]) || matrix[row].length !== GRID_COLS) {
            throw new Error(`${name} 第 ${row + 1} 行必须包含 ${GRID_COLS} 个温度点`);
        }
        for (let col = 0; col < GRID_COLS; col++) {
            if (!Number.isFinite(matrix[row][col])) {
                throw new Error(`${name} 的 ${formatPointId(row, col)} 不是有效数值`);
            }
        }
    }
}

function validateBaselineInfo(baselineInfo) {
    if (!baselineInfo || !Number.isFinite(baselineInfo.firstAverage)) {
        throw new Error('baselineInfo.firstAverage 未配置');
    }
    validateMatrix(baselineInfo.offset, 'baselineInfo.offset');
}

export {
    DEFAULT_OPTIONS,
    GRID_ROWS,
    GRID_COLS,
    POINT_COUNT,
    createBaselineInfo,
    computeTemperatureRiseResults,
    computeTemperatureRiseMatrixResults,
    computeTemperatureRiseMatrix,
    collectRisePoints,
    getPointIndex,
    formatPointId,
    getPointPosition
};
