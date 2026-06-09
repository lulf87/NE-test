import { GRID_ROWS, GRID_COLS, formatPointId } from './temperatureRise.js';

const SUPPORTED_TYPES = new Set([
    'temperatureSequence',
    'temperatureRiseMatrix',
    'baselineAndCurrent'
]);

function parseDebugData(input) {
    const data = parseJsonInput(input);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('调试数据必须是 JSON 对象');
    }

    if (data.version !== 1) {
        throw new Error('调试数据 version 必须为 1');
    }

    if (!SUPPORTED_TYPES.has(data.type)) {
        throw new Error(`不支持的调试数据类型：${data.type || '未指定'}`);
    }

    if (data.type === 'temperatureSequence') {
        return parseTemperatureSequence(data);
    }

    if (data.type === 'temperatureRiseMatrix') {
        return parseTemperatureRiseMatrix(data);
    }

    return parseBaselineAndCurrent(data);
}

function parseJsonInput(input) {
    if (typeof input === 'string') {
        try {
            return JSON.parse(input);
        } catch (error) {
            throw new Error(`JSON 解析失败：${error.message}`);
        }
    }
    return input;
}

function parseTemperatureSequence(data) {
    const warnings = [];
    if (!Array.isArray(data.frames) || data.frames.length === 0) {
        throw new Error('temperatureSequence 的 frames 不能为空');
    }

    const frames = data.frames.map((frame, index) => {
        if (!frame || typeof frame !== 'object') {
            throw new Error(`frames[${index}] 必须是对象`);
        }
        warnings.push(...validateTemperatureMatrix(frame.temperature, {
            label: `frames[${index}].temperature`,
            valueKind: 'absoluteTemperature'
        }));
        return {
            timeMs: Number.isFinite(frame.timeMs) ? frame.timeMs : index,
            temperature: frame.temperature
        };
    });

    let baselineTemperature = data.baselineTemperature;
    let baselineSource = 'baselineTemperature';
    if (baselineTemperature) {
        warnings.push(...validateTemperatureMatrix(baselineTemperature, {
            label: 'baselineTemperature',
            valueKind: 'absoluteTemperature'
        }));
    } else {
        baselineTemperature = frames[0].temperature;
        baselineSource = 'firstFrame';
        warnings.push('缺少 baselineTemperature，已将第一帧作为基准');
    }

    return {
        version: 1,
        type: data.type,
        meta: normalizeMeta(data.meta),
        baselineTemperature,
        baselineSource,
        frames,
        warnings,
        algorithmVerified: true
    };
}

function parseTemperatureRiseMatrix(data) {
    const warnings = validateTemperatureMatrix(data.temperatureRiseMatrix, {
        label: 'temperatureRiseMatrix',
        valueKind: 'temperatureRise'
    });

    return {
        version: 1,
        type: data.type,
        meta: normalizeMeta(data.meta),
        temperatureRiseMatrix: data.temperatureRiseMatrix,
        frames: [],
        warnings,
        algorithmVerified: false
    };
}

function parseBaselineAndCurrent(data) {
    const warnings = [
        ...validateTemperatureMatrix(data.baselineTemperature, {
            label: 'baselineTemperature',
            valueKind: 'absoluteTemperature'
        }),
        ...validateTemperatureMatrix(data.currentTemperature, {
            label: 'currentTemperature',
            valueKind: 'absoluteTemperature'
        })
    ];

    return {
        version: 1,
        type: data.type,
        meta: normalizeMeta(data.meta),
        baselineTemperature: data.baselineTemperature,
        baselineSource: 'baselineTemperature',
        frames: [{
            timeMs: 0,
            temperature: data.currentTemperature
        }],
        warnings,
        algorithmVerified: true
    };
}

function normalizeMeta(meta = {}) {
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
        return {};
    }
    return { ...meta };
}

function validateTemperatureMatrix(matrix, {
    label = 'matrix',
    valueKind = 'absoluteTemperature'
} = {}) {
    if (!Array.isArray(matrix)) {
        throw new Error(`${label} 必须是 ${GRID_ROWS} x ${GRID_COLS} 矩阵`);
    }
    if (matrix.length !== GRID_ROWS) {
        throw new Error(`${label} 必须是 ${GRID_ROWS} 行，当前为 ${matrix.length} 行`);
    }

    const warnings = [];
    for (let row = 0; row < GRID_ROWS; row++) {
        const line = matrix[row];
        if (!Array.isArray(line)) {
            throw new Error(`${label} 第 ${row + 1} 行必须是数组`);
        }
        if (line.length !== GRID_COLS) {
            throw new Error(`${label} 第 ${row + 1} 行只有 ${line.length} 列，应为 ${GRID_COLS} 列`);
        }
        for (let col = 0; col < GRID_COLS; col++) {
            const value = line[col];
            if (typeof value !== 'number' || !Number.isFinite(value)) {
                throw new Error(`${label} ${formatPointId(row, col)} 必须是有限数字`);
            }
            const warning = getRangeWarning(value, valueKind, label, row, col);
            if (warning) warnings.push(warning);
        }
    }

    return warnings;
}

function getRangeWarning(value, valueKind, label, row, col) {
    if (valueKind === 'temperatureRise') {
        if (value < -10 || value > 30) {
            return `${label} ${formatPointId(row, col)}=${value}℃ 超出温升建议范围 -10℃ - 30℃`;
        }
        return null;
    }

    if (value < 0 || value > 100) {
        return `${label} ${formatPointId(row, col)}=${value}℃ 超出绝对温度建议范围 0℃ - 100℃`;
    }
    return null;
}

export {
    parseDebugData,
    validateTemperatureMatrix
};
