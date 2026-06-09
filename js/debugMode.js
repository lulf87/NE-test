import { parseDebugData } from './debugDataParser.js';
import { createDebugSample, SAMPLE_LABELS } from './debugDataGenerator.js';
import DebugPlayback from './debugPlayback.js';

function initDebugMode({
    isInitialDebug = false,
    applyTemperatureSample,
    applyTemperatureRiseMatrixForDebug,
    resetDebugSession,
    applyDebugMeta,
    onDebugModeChange,
    onDebugStatusChange,
    showMessage
} = {}) {
    const elements = getDebugElements();
    if (!elements.toggle || !elements.panel) {
        return null;
    }

    const state = {
        enabled: false,
        currentDataset: null,
        directTemperatureRiseMatrix: null,
        sourceLabel: '--'
    };

    const playback = new DebugPlayback({
        onApplyFrame: (frame, index) => {
            if (!state.currentDataset) return;
            applyTemperatureSample(frame.temperature, {
                source: 'debug',
                sampleTime: formatFrameTime(frame),
                updateSession: true
            });
            updateDebugInfo(elements, state, playback, frame, index);
        },
        onStateChange: () => {
            updatePlaybackButtons(elements, playback);
        },
        onComplete: () => {
            onDebugStatusChange?.('调试完成');
        }
    });

    elements.toggle.addEventListener('change', () => {
        setDebugMode(elements.toggle.checked);
    });
    elements.importBtn?.addEventListener('click', () => {
        setDebugMode(true);
        elements.fileInput?.click();
    });
    elements.fileInput?.addEventListener('change', async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = parseDebugData(text);
            loadParsedDataset(parsed, `调试导入：${file.name}`);
            showMessage?.('导入成功', '调试数据已加载', 'success');
        } catch (error) {
            setValidationText(elements, `导入失败：${error.message}`);
            showMessage?.('导入失败', error.message, 'error');
        } finally {
            event.target.value = '';
        }
    });
    elements.sampleButtons.forEach((button) => {
        button.addEventListener('click', () => {
            const sampleType = button.dataset.sample;
            try {
                setDebugMode(true);
                const parsed = parseDebugData(createDebugSample(sampleType));
                loadParsedDataset(parsed, `内置示例：${SAMPLE_LABELS[sampleType] || sampleType}`, {
                    startAtEnd: true
                });
                showMessage?.('加载成功', `${SAMPLE_LABELS[sampleType] || sampleType} 已加载`, 'success');
            } catch (error) {
                setValidationText(elements, `加载失败：${error.message}`);
                showMessage?.('加载失败', error.message, 'error');
            }
        });
    });
    elements.playBtn?.addEventListener('click', () => {
        playback.play();
        onDebugStatusChange?.('调试播放中');
    });
    elements.pauseBtn?.addEventListener('click', () => {
        playback.pause();
        onDebugStatusChange?.('调试暂停');
    });
    elements.prevBtn?.addEventListener('click', () => {
        playback.previousFrame();
        onDebugStatusChange?.('调试单步');
    });
    elements.nextBtn?.addEventListener('click', () => {
        playback.nextFrame();
        onDebugStatusChange?.('调试单步');
    });
    elements.resetBtn?.addEventListener('click', () => {
        if (state.directTemperatureRiseMatrix) {
            resetDebugSession?.();
            applyDirectTemperatureRiseMatrix(state.currentDataset, state.sourceLabel);
        } else {
            resetDebugSession?.();
            if (state.currentDataset?.baselineTemperature) {
                applyTemperatureSample(state.currentDataset.baselineTemperature, {
                    source: 'debug',
                    isBaseline: true,
                    sampleTime: '基准',
                    updateSession: false
                });
            }
            playback.reset();
        }
        onDebugStatusChange?.('调试已重置');
    });
    elements.speedSelect?.addEventListener('change', () => {
        playback.setSpeed(Number(elements.speedSelect.value));
    });

    function setDebugMode(enabled) {
        state.enabled = Boolean(enabled);
        elements.toggle.checked = state.enabled;
        elements.panel.hidden = !state.enabled;
        onDebugModeChange?.(state.enabled);
        updatePlaybackButtons(elements, playback);
        if (state.enabled) {
            onDebugStatusChange?.(state.currentDataset ? '调试数据已加载' : '调试待加载');
        }
    }

    function loadParsedDataset(parsed, sourceLabel, { startAtEnd = false } = {}) {
        setDebugMode(true);
        playback.pause();
        resetDebugSession?.();
        state.currentDataset = parsed;
        state.sourceLabel = sourceLabel;
        state.directTemperatureRiseMatrix = parsed.temperatureRiseMatrix || null;

        const algorithmNote = parsed.algorithmVerified === false
            ? '直接温升矩阵调试数据，未验证温升算法'
            : '';
        applyDebugMeta?.(parsed.meta, {
            sourceLabel,
            dataType: parsed.type,
            algorithmNote
        });

        if (parsed.type === 'temperatureRiseMatrix') {
            applyDirectTemperatureRiseMatrix(parsed, sourceLabel);
            updateDebugInfo(elements, state, playback, null, 0);
            return;
        }

        applyTemperatureSample(parsed.baselineTemperature, {
            source: 'debug',
            isBaseline: true,
            sampleTime: '基准',
            updateSession: false
        });
        playback.loadFrames(parsed.frames, {
            sampleIntervalMs: Number(parsed.meta.sampleIntervalMs) || 500
        });
        const startIndex = startAtEnd ? parsed.frames.length - 1 : 0;
        playback.applyFrame(startIndex);
        updateDebugInfo(elements, state, playback, parsed.frames[startIndex], startIndex);
        onDebugStatusChange?.('调试数据已加载');
    }

    function applyDirectTemperatureRiseMatrix(parsed, sourceLabel) {
        applyTemperatureRiseMatrixForDebug(parsed.temperatureRiseMatrix, {
            source: 'debug',
            sampleTime: parsed.meta.date || '直接温升矩阵',
            updateSession: true,
            sourceLabel
        });
        setValidationText(elements, formatValidationSummary(parsed.warnings, parsed.algorithmVerified));
        onDebugStatusChange?.('调试数据已加载');
    }

    if (isInitialDebug) {
        setDebugMode(true);
    } else {
        updateDebugInfo(elements, state, playback, null, 0);
        updatePlaybackButtons(elements, playback);
    }

    return {
        setDebugMode,
        loadParsedDataset,
        playback
    };
}

function getDebugElements() {
    return {
        toggle: document.getElementById('debugModeToggle'),
        panel: document.getElementById('debugPanel'),
        importBtn: document.getElementById('debugImportBtn'),
        fileInput: document.getElementById('debugFileInput'),
        sampleButtons: Array.from(document.querySelectorAll('.debug-sample-btn')),
        playBtn: document.getElementById('debugPlayBtn'),
        pauseBtn: document.getElementById('debugPauseBtn'),
        prevBtn: document.getElementById('debugPrevBtn'),
        nextBtn: document.getElementById('debugNextBtn'),
        resetBtn: document.getElementById('debugResetBtn'),
        speedSelect: document.getElementById('debugSpeedSelect'),
        dataType: document.getElementById('debugDataType'),
        frameCount: document.getElementById('debugFrameCount'),
        currentFrame: document.getElementById('debugCurrentFrame'),
        currentTime: document.getElementById('debugCurrentTime'),
        dataSource: document.getElementById('debugDataSource'),
        validationSummary: document.getElementById('debugValidationSummary'),
        validationStatus: document.getElementById('debugValidationStatus')
    };
}

function updateDebugInfo(elements, state, playback, frame, index) {
    const dataset = state.currentDataset;
    setText(elements.dataType, dataset?.type || '--');
    setText(elements.frameCount, dataset?.type === 'temperatureRiseMatrix'
        ? '单帧'
        : (playback.frames.length ? String(playback.frames.length) : '--'));
    setText(elements.currentFrame, dataset?.type === 'temperatureRiseMatrix'
        ? '1 / 1'
        : (playback.frames.length ? `${index + 1} / ${playback.frames.length}` : '--'));
    setText(elements.currentTime, dataset?.type === 'temperatureRiseMatrix'
        ? (dataset.meta.date || '直接温升矩阵')
        : (frame ? formatFrameTime(frame) : '--'));
    setText(elements.dataSource, state.sourceLabel || '--');
    setValidationText(elements, dataset
        ? formatValidationSummary(dataset.warnings, dataset.algorithmVerified)
        : '--');
}

function updatePlaybackButtons(elements, playback) {
    const hasFrames = playback.frames.length > 0;
    const isPlaying = playback.isPlaying;
    [elements.playBtn, elements.pauseBtn, elements.prevBtn, elements.nextBtn, elements.resetBtn]
        .filter(Boolean)
        .forEach((button) => {
            button.disabled = !hasFrames && button !== elements.resetBtn;
        });
    if (elements.playBtn) elements.playBtn.disabled = !hasFrames || isPlaying;
    if (elements.pauseBtn) elements.pauseBtn.disabled = !hasFrames || !isPlaying;
}

function setValidationText(elements, text) {
    setText(elements.validationSummary, text);
    setText(elements.validationStatus, text);
}

function formatValidationSummary(warnings = [], algorithmVerified = true) {
    const parts = [];
    parts.push(warnings.length ? `通过，${warnings.length} 条警告` : '通过');
    if (algorithmVerified === false) {
        parts.push('直接温升矩阵，未验证温升算法');
    }
    if (warnings.length) {
        parts.push(warnings.slice(0, 2).join('；'));
    }
    return parts.join('；');
}

function formatFrameTime(frame) {
    return Number.isFinite(frame?.timeMs) ? `${frame.timeMs} ms` : '--';
}

function setText(element, text) {
    if (element) element.textContent = text;
}

export {
    initDebugMode
};
