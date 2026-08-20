import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSweepPlan, normalizeMeasurement } from '../js/impedance/domain.js';
import {
    AUTO_SWEEP_ROW_STATES,
    buildAutoSweepRows,
    summarizeAutoSweepRows
} from '../js/impedance/resultList.js';

const plan = buildSweepPlan({ startHz: 50_000, endHz: 200_000, stepHz: 50_000 });

test('生成列表后预创建全部待测试行且不伪造实际频率', () => {
    const rows = buildAutoSweepRows(plan, []);

    assert.equal(rows.length, 4);
    assert.deepEqual(rows.map((row) => row.pointIndex), [1, 2, 3, 4]);
    assert.ok(rows.every((row) => row.state === AUTO_SWEEP_ROW_STATES.PENDING));
    assert.ok(rows.every((row) => row.actualFrequencyHz === null));
    assert.ok(rows.every((row) => row.currentMa === null));
    assert.ok(rows.every((row) => row.voltageVrms === null));
    assert.ok(rows.every((row) => row.impedanceOhm === null));
    assert.ok(Object.isFrozen(rows));
    assert.ok(Object.isFrozen(rows[0]));
});

test('采样结果只替换对应点且未完成点保持待测试', () => {
    const measurement = normalizeMeasurement({
        actualFrequencyHz: 100_125,
        voltageVrms: 9.75,
        currentMa: 200,
        valid: true,
        stable: true
    }, { configuredFrequencyHz: 100_000, pointIndex: 2, gain: 2048 });
    const rows = buildAutoSweepRows(plan, [measurement]);

    assert.equal(rows[0].state, AUTO_SWEEP_ROW_STATES.PENDING);
    assert.equal(rows[1].state, AUTO_SWEEP_ROW_STATES.COMPLETED);
    assert.equal(rows[1].actualFrequencyHz, 100_125);
    assert.equal(rows[1].impedanceOhm, 48.75);
    assert.equal(rows[2].state, AUTO_SWEEP_ROW_STATES.PENDING);
});

test('无效点仍计为已完成并保留诊断原因', () => {
    const invalidMeasurement = normalizeMeasurement({
        actualFrequencyHz: 150_000,
        voltageVrms: 9.5,
        currentMa: 0,
        valid: true,
        stable: true,
        faultCode: 'CURRENT_ZERO',
        reason: '模拟电流为零'
    }, { configuredFrequencyHz: 150_000, pointIndex: 3 });
    const rows = buildAutoSweepRows(plan, [invalidMeasurement]);
    const summary = summarizeAutoSweepRows(rows);

    assert.equal(rows[2].state, AUTO_SWEEP_ROW_STATES.COMPLETED);
    assert.equal(rows[2].valid, false);
    assert.equal(rows[2].impedanceOhm, null);
    assert.equal(rows[2].faultCode, 'CURRENT_ZERO');
    assert.equal(rows[2].reason, '模拟电流为零');
    assert.deepEqual(summary, {
        planned: 4,
        completed: 1,
        pending: 3,
        valid: 0,
        invalid: 1
    });
});

test('列表忽略计划外点并以同序号的最新采样为准', () => {
    const first = { pointIndex: 1, actualFrequencyHz: 50_000, valid: true, impedanceOhm: 40 };
    const latest = { pointIndex: 1, actualFrequencyHz: 50_100, valid: true, impedanceOhm: 41 };
    const outOfRange = { pointIndex: 99, actualFrequencyHz: 9_900_000, valid: true, impedanceOhm: 99 };
    const rows = buildAutoSweepRows(plan, [first, outOfRange, latest]);

    assert.equal(rows.length, 4);
    assert.equal(rows[0].actualFrequencyHz, 50_100);
    assert.equal(rows[0].impedanceOhm, 41);
    assert.equal(summarizeAutoSweepRows(rows).completed, 1);
});
