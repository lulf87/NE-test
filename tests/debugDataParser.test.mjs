import test from 'node:test';
import assert from 'node:assert/strict';

import {
    parseDebugData,
    validateTemperatureMatrix
} from '../js/debugDataParser.js';

const ROWS = 24;
const COLS = 32;

function makeMatrix(valueOrFactory) {
    return Array.from({ length: ROWS }, (_, row) =>
        Array.from({ length: COLS }, (_, col) =>
            typeof valueOrFactory === 'function' ? valueOrFactory(row, col) : valueOrFactory
        )
    );
}

test('解析基准温度和多帧绝对温度序列', () => {
    const baseline = makeMatrix(32);
    const frame = makeMatrix((row, col) => 32 + (row === 10 && col === 12 ? 5 : 0));
    const parsed = parseDebugData({
        version: 1,
        type: 'temperatureSequence',
        meta: {
            peopleTest: '调试人员',
            reportCode: 'DEBUG-001',
            threshold: null
        },
        baselineTemperature: baseline,
        frames: [
            { timeMs: 0, temperature: baseline },
            { timeMs: 500, temperature: frame }
        ]
    });

    assert.equal(parsed.type, 'temperatureSequence');
    assert.equal(parsed.meta.peopleTest, '调试人员');
    assert.equal(parsed.frames.length, 2);
    assert.equal(parsed.baselineTemperature[0][0], 32);
    assert.equal(parsed.warnings.length, 0);
});

test('绝对温度序列缺少基准时使用第一帧作为基准并给出警告', () => {
    const frame0 = makeMatrix(31.8);
    const frame1 = makeMatrix(33.1);
    const parsed = parseDebugData({
        version: 1,
        type: 'temperatureSequence',
        frames: [
            { timeMs: 0, temperature: frame0 },
            { timeMs: 500, temperature: frame1 }
        ]
    });

    assert.equal(parsed.baselineSource, 'firstFrame');
    assert.equal(parsed.baselineTemperature, frame0);
    assert.match(parsed.warnings.join('\n'), /第一帧作为基准/);
});

test('解析单帧温升矩阵并保留直接温升提示', () => {
    const riseMatrix = makeMatrix((row, col) => (row === 23 && col === 31 ? 8.5 : 1.2));
    const parsed = parseDebugData({
        version: 1,
        type: 'temperatureRiseMatrix',
        meta: { reportCode: 'DEBUG-002' },
        temperatureRiseMatrix: riseMatrix
    });

    assert.equal(parsed.type, 'temperatureRiseMatrix');
    assert.equal(parsed.temperatureRiseMatrix[23][31], 8.5);
    assert.equal(parsed.algorithmVerified, false);
});

test('解析基准温度和当前温度', () => {
    const baseline = makeMatrix(30);
    const current = makeMatrix((row, col) => 30 + (row === 0 && col === 0 ? 2.2 : 0.4));
    const parsed = parseDebugData({
        version: 1,
        type: 'baselineAndCurrent',
        meta: { reportCode: 'DEBUG-003' },
        baselineTemperature: baseline,
        currentTemperature: current
    });

    assert.equal(parsed.type, 'baselineAndCurrent');
    assert.equal(parsed.frames.length, 1);
    assert.equal(parsed.frames[0].temperature[0][0], 32.2);
});

test('矩阵尺寸错误时返回明确行列错误', () => {
    const badRows = makeMatrix(32).slice(0, 23);
    assert.throws(
        () => validateTemperatureMatrix(badRows, { label: 'baselineTemperature' }),
        /baselineTemperature 必须是 24 行/
    );

    const badCols = makeMatrix(32);
    badCols[4] = badCols[4].slice(0, 31);
    assert.throws(
        () => validateTemperatureMatrix(badCols, { label: 'currentTemperature' }),
        /currentTemperature 第 5 行只有 31 列，应为 32 列/
    );
});

test('矩阵包含字符串、NaN 或 Infinity 时拒绝导入', () => {
    const stringMatrix = makeMatrix(32);
    stringMatrix[0][0] = '32';
    assert.throws(
        () => validateTemperatureMatrix(stringMatrix, { label: 'temperature' }),
        /temperature P001 必须是有限数字/
    );

    const nanMatrix = makeMatrix(32);
    nanMatrix[0][1] = Number.NaN;
    assert.throws(
        () => validateTemperatureMatrix(nanMatrix, { label: 'temperature' }),
        /temperature P002 必须是有限数字/
    );

    const infinityMatrix = makeMatrix(32);
    infinityMatrix[0][2] = Infinity;
    assert.throws(
        () => validateTemperatureMatrix(infinityMatrix, { label: 'temperature' }),
        /temperature P003 必须是有限数字/
    );
});

test('超出建议范围时给 warning 但允许导入', () => {
    const absolute = makeMatrix(32);
    absolute[0][0] = 120;
    const absoluteWarnings = validateTemperatureMatrix(absolute, {
        label: 'temperature',
        valueKind: 'absoluteTemperature'
    });
    assert.match(absoluteWarnings.join('\n'), /建议范围 0℃ - 100℃/);

    const rise = makeMatrix(1);
    rise[1][1] = 35;
    const riseWarnings = validateTemperatureMatrix(rise, {
        label: 'temperatureRiseMatrix',
        valueKind: 'temperatureRise'
    });
    assert.match(riseWarnings.join('\n'), /建议范围 -10℃ - 30℃/);
});

test('温度序列 frames 不能为空', () => {
    assert.throws(
        () => parseDebugData({
            version: 1,
            type: 'temperatureSequence',
            frames: []
        }),
        /frames 不能为空/
    );
});
