import test from 'node:test';
import assert from 'node:assert/strict';

import {
    createBaselineInfo,
    computeTemperatureRiseResults,
    formatPointId,
    getPointPosition
} from '../js/temperatureRise.js';

const ROWS = 24;
const COLS = 32;

function makeMatrix(valueOrFactory) {
    return Array.from({ length: ROWS }, (_, row) =>
        Array.from({ length: COLS }, (_, col) =>
            typeof valueOrFactory === 'function' ? valueOrFactory(row, col) : valueOrFactory
        )
    );
}

test('最高温升不是最高绝对温度', () => {
    const baseline = makeMatrix((row, col) => (row === 0 && col === 0 ? 80 : 20));
    const current = makeMatrix((row, col) => (row === 0 && col === 0 ? 81 : 20));
    current[1][1] = 25;
    
    const result = computeTemperatureRiseResults(current, createBaselineInfo(baseline), {
        sampleTime: '2026-06-09 10:00:00'
    });
    
    assert.equal(result.currentMaxRise, 5);
    assert.equal(result.currentMaxRisePointId, 'P034');
    assert.deepEqual(result.currentMaxRisePosition, { row: 2, col: 2 });
});

test('点位编号按 24 x 32 行优先生成 P001-P768', () => {
    assert.equal(formatPointId(0, 0), 'P001');
    assert.equal(formatPointId(0, 31), 'P032');
    assert.equal(formatPointId(1, 0), 'P033');
    assert.equal(formatPointId(23, 31), 'P768');
    assert.deepEqual(getPointPosition(23, 31), { row: 24, col: 32 });
});

test('Top 5 温升点按温升降序排序', () => {
    const baseline = makeMatrix(20);
    const current = makeMatrix(20);
    current[23][31] = 29;
    current[0][0] = 27;
    current[0][19] = 25;
    current[0][2] = 23;
    current[1][1] = 22;
    current[5][5] = 21;
    
    const result = computeTemperatureRiseResults(current, createBaselineInfo(baseline));
    
    assert.deepEqual(
        result.currentTopRisePoints.map((point) => `${point.pointId}:${point.temperatureRise}`),
        ['P768:9', 'P001:7', 'P020:5', 'P003:3', 'P034:2']
    );
});

test('未配置阈值时结果为未判定', () => {
    const baseline = makeMatrix(20);
    const current = makeMatrix(20);
    current[0][0] = 22;
    
    const result = computeTemperatureRiseResults(current, createBaselineInfo(baseline));
    
    assert.equal(result.thresholdConfigured, false);
    assert.equal(result.threshold, null);
    assert.equal(result.passFailStatus, '未判定');
});

test('配置阈值后按全程最高温升得到合格或不合格', () => {
    const baseline = makeMatrix(20);
    const current = makeMatrix(20);
    current[0][0] = 24;
    
    const baselineInfo = createBaselineInfo(baseline);
    
    const passing = computeTemperatureRiseResults(current, baselineInfo, {
        threshold: 5,
        sampleTime: '2026-06-09 10:00:00'
    });
    assert.equal(passing.sessionMaxRise, 4);
    assert.equal(passing.passFailStatus, '合格');
    
    const failing = computeTemperatureRiseResults(current, baselineInfo, {
        threshold: 3,
        previousSessionResult: passing,
        sampleTime: '2026-06-09 10:00:01'
    });
    assert.equal(failing.sessionMaxRise, 4);
    assert.equal(failing.passFailStatus, '不合格');
});
