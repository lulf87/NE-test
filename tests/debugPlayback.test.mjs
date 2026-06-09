import test from 'node:test';
import assert from 'node:assert/strict';

import DebugPlayback from '../js/debugPlayback.js';

function makeFrame(timeMs) {
    return { timeMs, temperature: [[timeMs]] };
}

test('调试回放支持应用、下一帧、上一帧和重置', () => {
    const applied = [];
    const playback = new DebugPlayback({
        onApplyFrame: (frame, index) => applied.push({ index, timeMs: frame.timeMs }),
        onStateChange: () => {}
    });

    playback.loadFrames([makeFrame(0), makeFrame(500), makeFrame(1000)], {
        sampleIntervalMs: 500
    });

    playback.applyFrame(1);
    playback.nextFrame();
    playback.nextFrame();
    playback.previousFrame();
    playback.reset();

    assert.deepEqual(applied, [
        { index: 1, timeMs: 500 },
        { index: 2, timeMs: 1000 },
        { index: 2, timeMs: 1000 },
        { index: 1, timeMs: 500 },
        { index: 0, timeMs: 0 }
    ]);
    assert.equal(playback.currentIndex, 0);
});

test('调试回放速度会影响播放间隔', () => {
    const playback = new DebugPlayback({
        onApplyFrame: () => {},
        onStateChange: () => {}
    });

    playback.loadFrames([makeFrame(0), makeFrame(500)], {
        sampleIntervalMs: 500
    });
    playback.setSpeed(2);

    assert.equal(playback.speed, 2);
    assert.equal(playback.getPlaybackDelay(), 250);
});
