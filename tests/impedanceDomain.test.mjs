import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildImpedanceCsv,
    buildSweepPlan,
    calculateImpedanceOhm,
    formatFrequency,
    ImpedanceValidationError,
    normalizeMeasurement,
    validateSinglePointConfig
} from '../js/impedance/domain.js';

test('自动扫频生成包含首尾的冻结点列', () => {
    const plan = buildSweepPlan({ startHz: 50_000, endHz: 500_000, stepHz: 50_000 });
    assert.equal(plan.pointCount, 10);
    assert.equal(plan.frequenciesHz[0], 50_000);
    assert.equal(plan.frequenciesHz.at(-1), 500_000);
    assert.ok(Object.isFrozen(plan));
    assert.ok(Object.isFrozen(plan.frequenciesHz));
});

test('终点不能被步进准确到达时拒绝静默改点', () => {
    assert.throws(
        () => buildSweepPlan({ startHz: 50_000, endHz: 520_000, stepHz: 100_000 }),
        (error) => {
            assert.ok(error instanceof ImpedanceValidationError);
            assert.equal(error.code, 'END_UNREACHABLE');
            assert.equal(error.details.reachableEndHz, 450_000);
            return true;
        }
    );
});

test('扫频频率边界和点数受到校验', () => {
    assert.throws(
        () => buildSweepPlan({ startHz: 49_999, endHz: 500_000, stepHz: 50_000 }),
        (error) => error.code === 'FREQUENCY_OUT_OF_RANGE'
    );
    assert.throws(
        () => buildSweepPlan({ startHz: 50_000, endHz: 5_000_000, stepHz: 1 }),
        (error) => error.code === 'TOO_MANY_POINTS'
    );
    assert.throws(
        () => buildSweepPlan({ startHz: 50_000, endHz: 100_000, stepHz: 1.5 }),
        (error) => error.code === 'STEP_NOT_INTEGER'
    );
});

test('仅对稳定有效且电流大于零的数据计算阻抗', () => {
    assert.equal(calculateImpedanceOhm({ voltageVrms: 10, currentMa: 200 }), 50);
    assert.equal(calculateImpedanceOhm({ voltageVrms: 10, currentMa: 0 }), null);
    assert.equal(calculateImpedanceOhm({ voltageVrms: null, currentMa: 200 }), null);
    assert.equal(calculateImpedanceOhm({ voltageVrms: '', currentMa: 200 }), null);
    assert.equal(calculateImpedanceOhm({ voltageVrms: -1, currentMa: 200 }), null);
    assert.equal(calculateImpedanceOhm({ voltageVrms: 10, currentMa: 200, valid: false }), null);
    assert.equal(calculateImpedanceOhm({ voltageVrms: 10, currentMa: 200, stable: false }), null);
});

test('无效测量保留原始值、状态和原因，但不产生阻抗', () => {
    const measurement = normalizeMeasurement({
        actualFrequencyHz: 100_000,
        voltageVrms: 9.8,
        currentMa: 0,
        valid: true,
        stable: true,
        deviceStatus: 'CURRENT_ZERO'
    }, { configuredFrequencyHz: 100_000, pointIndex: 3 });

    assert.equal(measurement.pointIndex, 3);
    assert.equal(measurement.impedanceOhm, null);
    assert.equal(measurement.valid, false);
    assert.match(measurement.reason, /电流为 0/);
});

test('实际频率偏离设定边界时保留回传值，非法实际频率作为无效点', () => {
    const boundaryMeasurement = normalizeMeasurement({
        actualFrequencyHz: 49_995.5,
        voltageVrms: 10,
        currentMa: 200,
        valid: true,
        stable: true
    }, { configuredFrequencyHz: 50_000, pointIndex: 1 });
    assert.equal(boundaryMeasurement.actualFrequencyHz, 49_995.5);
    assert.equal(boundaryMeasurement.valid, true);
    assert.equal(boundaryMeasurement.impedanceOhm, 50);
    assert.equal(boundaryMeasurement.gain, null);

    const gainFromContext = normalizeMeasurement({
        actualFrequencyHz: 50_000,
        voltageVrms: 10,
        currentMa: 200,
        valid: true,
        stable: true
    }, { configuredFrequencyHz: 50_000, pointIndex: 1, gain: 2048 });
    assert.equal(gainFromContext.gain, 2048);

    const invalidFrequency = normalizeMeasurement({
        actualFrequencyHz: 0,
        voltageVrms: 10,
        currentMa: 200,
        valid: true,
        stable: true
    }, { configuredFrequencyHz: 50_000, pointIndex: 2 });
    assert.equal(invalidFrequency.actualFrequencyHz, null);
    assert.equal(invalidFrequency.valid, false);
    assert.equal(invalidFrequency.impedanceOhm, null);
    assert.match(invalidFrequency.reason, /实际频率数据无效/);
    assert.equal(formatFrequency(invalidFrequency.actualFrequencyHz), '--');
});

test('空白 GAIN 不会被当作 0', () => {
    assert.throws(
        () => validateSinglePointConfig({ frequencyHz: 50_000, gain: '' }),
        (error) => error.code === 'NOT_FINITE'
    );
});

test('CSV 标记模拟数据、写入设备版本并安全转义元数据', () => {
    const csv = buildImpedanceCsv({
        metadata: { operator: '=HYPERLINK("https://example.invalid")', reportCode: 'Z,"001"' },
        method: 'sweep',
        configuration: { startHz: 50_000, endHz: 50_000, stepHz: 50_000, gain: 2048 },
        measurements: [normalizeMeasurement({
            actualFrequencyHz: 50_000,
            voltageVrms: 10,
            currentMa: 200,
            valid: true,
            stable: true,
            simulation: true
        }, { configuredFrequencyHz: 50_000, pointIndex: 1 })],
        simulation: true,
        softwareVersion: '2.1.0',
        deviceInfo: {
            deviceName: 'IMP-SIM-01',
            firmwareVersion: 'sim-1.0',
            protocolVersion: 'mock-v1'
        }
    });

    assert.match(csv, /模拟联调（非硬件测量）/);
    assert.match(csv, /设备,设备名称,IMP-SIM-01/);
    assert.match(csv, /设备,固件版本,sim-1\.0/);
    assert.match(csv, /设备,协议版本,mock-v1/);
    assert.match(csv, /"'=HYPERLINK\(""https:\/\/example\.invalid""\)"/);
    assert.match(csv, /"Z,""001"""/);
    assert.match(csv, /50000,50000,10,200,50/);
});
