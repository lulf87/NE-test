class DebugPlayback {
    constructor({ onApplyFrame, onStateChange, onComplete } = {}) {
        this.frames = [];
        this.currentIndex = 0;
        this.speed = 1;
        this.sampleIntervalMs = 500;
        this.timerId = null;
        this.isPlaying = false;
        this.onApplyFrame = onApplyFrame || (() => {});
        this.onStateChange = onStateChange || (() => {});
        this.onComplete = onComplete || (() => {});
    }

    loadFrames(frames, { sampleIntervalMs = 500 } = {}) {
        this.pause();
        this.frames = Array.isArray(frames) ? frames : [];
        this.currentIndex = 0;
        this.sampleIntervalMs = Number.isFinite(sampleIntervalMs) && sampleIntervalMs > 0
            ? sampleIntervalMs
            : 500;
        this.emitState();
    }

    play() {
        if (!this.frames.length || this.isPlaying) return;
        this.isPlaying = true;
        this.emitState();
        this.scheduleNextTick();
    }

    pause() {
        if (this.timerId) {
            clearTimeout(this.timerId);
            this.timerId = null;
        }
        if (this.isPlaying) {
            this.isPlaying = false;
            this.emitState();
        }
    }

    nextFrame() {
        if (!this.frames.length) return null;
        const nextIndex = Math.min(this.currentIndex + 1, this.frames.length - 1);
        return this.applyFrame(nextIndex);
    }

    previousFrame() {
        if (!this.frames.length) return null;
        const nextIndex = Math.max(this.currentIndex - 1, 0);
        return this.applyFrame(nextIndex);
    }

    reset() {
        this.pause();
        if (!this.frames.length) {
            this.currentIndex = 0;
            this.emitState();
            return null;
        }
        return this.applyFrame(0);
    }

    setSpeed(speed) {
        const nextSpeed = Number(speed);
        if (![0.5, 1, 2, 5].includes(nextSpeed)) {
            throw new Error('播放速度必须是 0.5x、1x、2x 或 5x');
        }
        this.speed = nextSpeed;
        if (this.isPlaying) {
            clearTimeout(this.timerId);
            this.scheduleNextTick();
        }
        this.emitState();
    }

    applyFrame(index) {
        if (!this.frames.length) return null;
        const clampedIndex = Math.max(0, Math.min(index, this.frames.length - 1));
        this.currentIndex = clampedIndex;
        const frame = this.frames[this.currentIndex];
        this.onApplyFrame(frame, this.currentIndex);
        this.emitState();
        return frame;
    }

    getPlaybackDelay() {
        return Math.max(50, this.sampleIntervalMs / this.speed);
    }

    scheduleNextTick() {
        if (!this.isPlaying) return;
        this.timerId = setTimeout(() => {
            if (this.currentIndex >= this.frames.length - 1) {
                this.pause();
                this.onComplete();
                return;
            }
            this.nextFrame();
            this.scheduleNextTick();
        }, this.getPlaybackDelay());
    }

    emitState() {
        this.onStateChange({
            isPlaying: this.isPlaying,
            currentIndex: this.currentIndex,
            frameCount: this.frames.length,
            speed: this.speed,
            currentFrame: this.frames[this.currentIndex] || null
        });
    }
}

export default DebugPlayback;
