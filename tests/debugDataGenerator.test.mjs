import test from 'node:test';
import assert from 'node:assert/strict';

import {
    DEBUG_SAMPLE_TYPES,
    createDebugSample
} from '../js/debugDataGenerator.js';
import {
    createBaselineInfo,
    computeTemperatureRiseResults
} from '../js/temperatureRise.js';

test('内置示例包含要求的六种类型', () => {
    assert.deepEqual(DEBUG_SAMPLE_TYPES, [
        'centerHotspot',
        'edgeHotspot',
        'dualHotspot',
        'uniformRise',
        'abnormalPoint',
        'noRise'
    ]);
});

test('中心热点示例生成基准温度和多帧绝对温度', () => {
    const sample = createDebugSample('centerHotspot');

    assert.equal(sample.type, 'temperatureSequence');
    assert.equal(sample.baselineTemperature.length, 24);
    assert.equal(sample.baselineTemperature[0].length, 32);
    assert.ok(sample.frames.length >= 6);
    assert.equal(sample.frames[0].temperature.length, 24);
    assert.equal(sample.frames[0].temperature[0].length, 32);
});

test('内置示例能验证温升算法和全程最高温升', () => {
    const sample = createDebugSample('abnormalPoint');
    const baselineInfo = createBaselineInfo(sample.baselineTemperature);
    let sessionResult = null;

    for (const frame of sample.frames) {
        sessionResult = computeTemperatureRiseResults(frame.temperature, baselineInfo, {
            previousSessionResult: sessionResult,
            sampleTime: frame.timeMs
        });
    }

    assert.ok(sessionResult.sessionMaxRise > 10);
    assert.ok(sessionResult.sessionMaxRisePointId.startsWith('P'));
});
