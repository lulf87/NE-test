const ROWS = 24;
const COLS = 32;

const DEBUG_SAMPLE_TYPES = [
    'centerHotspot',
    'edgeHotspot',
    'dualHotspot',
    'uniformRise',
    'abnormalPoint',
    'noRise'
];

const SAMPLE_LABELS = {
    centerHotspot: '中心热点',
    edgeHotspot: '边缘热点',
    dualHotspot: '双热点',
    uniformRise: '整体轻微升温',
    abnormalPoint: '单点异常高温升',
    noRise: '无明显温升'
};

function createDebugSample(type = 'centerHotspot') {
    if (!DEBUG_SAMPLE_TYPES.includes(type)) {
        throw new Error(`未知内置示例：${type}`);
    }

    const baselineTemperature = createBaselineTemperature(type);
    const frames = Array.from({ length: 12 }, (_, frameIndex) => {
        const progress = frameIndex / 11;
        return {
            timeMs: frameIndex * 500,
            temperature: addRisePattern(baselineTemperature, type, progress, frameIndex)
        };
    });

    return {
        version: 1,
        type: 'temperatureSequence',
        meta: {
            peopleTest: '调试人员',
            reportCode: `DEBUG-${type}`,
            date: formatSampleDate(),
            electric: '350mA',
            thickness: '5mm',
            times: '60s',
            threshold: null,
            sampleIntervalMs: 500,
            sampleName: SAMPLE_LABELS[type]
        },
        baselineTemperature,
        frames
    };
}

function createBaselineTemperature(seedText) {
    const seed = hashString(seedText);
    return Array.from({ length: ROWS }, (_, row) =>
        Array.from({ length: COLS }, (_, col) => {
            const shape = Math.sin(row * 0.37 + seed) * 0.08 + Math.cos(col * 0.29 + seed) * 0.07;
            const noise = pseudoNoise(row, col, seed) * 0.08;
            return round2(32 + shape + noise);
        })
    );
}

function addRisePattern(baseline, type, progress, frameIndex) {
    return baseline.map((line, row) => line.map((value, col) =>
        round2(value + getRiseValue(type, row, col, progress, frameIndex))
    ));
}

function getRiseValue(type, row, col, progress, frameIndex) {
    const ramp = easeOut(progress);

    switch (type) {
        case 'centerHotspot':
            return gaussian(row, col, 11.5, 15.5, 4.8, 6.8 * ramp) + 0.25 * ramp;
        case 'edgeHotspot':
            return gaussian(row, col, 3.2, 29.2, 3.6, 6.2 * ramp) + 0.18 * ramp;
        case 'dualHotspot':
            return gaussian(row, col, 8, 10, 3.2, 4.6 * ramp) +
                gaussian(row, col, 17, 23, 3.8, 5.5 * ramp);
        case 'uniformRise':
            return 1.8 * ramp + gaussian(row, col, 13, 17, 7.5, 0.8 * ramp);
        case 'abnormalPoint':
            return (row === 5 && col === 27 ? 12.5 * pulse(progress) : 0) +
                gaussian(row, col, 13, 16, 5.2, 3.5 * ramp);
        case 'noRise':
            return 0.18 * Math.sin(frameIndex * 0.5 + row * 0.08 + col * 0.04);
        default:
            return 0;
    }
}

function gaussian(row, col, centerRow, centerCol, sigma, amplitude) {
    const d2 = (row - centerRow) ** 2 + (col - centerCol) ** 2;
    return amplitude * Math.exp(-d2 / (2 * sigma ** 2));
}

function easeOut(t) {
    return 1 - (1 - t) ** 2;
}

function pulse(t) {
    if (t <= 0.72) return t / 0.72;
    return Math.max(0.45, 1 - (t - 0.72) * 1.35);
}

function pseudoNoise(row, col, seed) {
    const value = Math.sin((row + 1) * 12.9898 + (col + 1) * 78.233 + seed * 37.719) * 43758.5453;
    return value - Math.floor(value) - 0.5;
}

function hashString(text) {
    return Array.from(text).reduce((hash, char) => hash + char.charCodeAt(0), 0);
}

function round2(value) {
    return Math.round(value * 100) / 100;
}

function formatSampleDate() {
    return '2026-06-09 15:50:22';
}

export {
    DEBUG_SAMPLE_TYPES,
    SAMPLE_LABELS,
    createDebugSample
};
