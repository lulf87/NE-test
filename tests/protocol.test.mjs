import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFrame, CMD, processFrame } from '../js/protocol.js';

test('参数设置成功应答会显式回传成功状态', () => {
    const statuses = [];
    const frame = buildFrame([CMD.PARASET, 0x01], false);

    processFrame(frame, { onParameterSet: (success) => statuses.push(success) });

    assert.deepEqual(statuses, [true]);
});

test('参数设置失败或空应答会显式回传失败状态', () => {
    const statuses = [];
    const callbacks = { onParameterSet: (success) => statuses.push(success) };

    processFrame(buildFrame([CMD.PARASET, 0x00], false), callbacks);
    processFrame(buildFrame([CMD.PARASET], false), callbacks);

    assert.deepEqual(statuses, [false, false]);
});
