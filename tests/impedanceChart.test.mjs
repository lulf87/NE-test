import test from 'node:test';
import assert from 'node:assert/strict';
import { selectChartMarkerMeasurements } from '../js/impedance/chart.js';

test('长扫频曲线均匀抽样圆点标记并保留首尾', () => {
    const measurements = Array.from({ length: 1_000 }, (_, index) => ({
        pointIndex: index + 1,
        actualFrequencyHz: 50_000 + index * 1_000,
        impedanceOhm: 40 + index / 100,
        valid: true
    }));

    const markers = selectChartMarkerMeasurements(measurements, 50);

    assert.equal(markers.length, 50);
    assert.equal(markers[0].pointIndex, 1);
    assert.equal(markers.at(-1).pointIndex, 1_000);
    assert.ok(markers.every((point, index) => index === 0 || point.pointIndex > markers[index - 1].pointIndex));
});

test('曲线圆点标记不会采入无效点', () => {
    const measurements = Array.from({ length: 20 }, (_, index) => ({
        pointIndex: index + 1,
        actualFrequencyHz: 50_000 + index * 10_000,
        impedanceOhm: index === 9 ? null : 50 + index,
        valid: index !== 9
    }));

    const markers = selectChartMarkerMeasurements(measurements, 8);

    assert.equal(markers.length, 8);
    assert.ok(markers.every((point) => point.valid && Number.isFinite(point.impedanceOhm)));
});
