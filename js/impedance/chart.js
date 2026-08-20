const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_POINT_MARKERS = 500;

export class ImpedanceChart {
    constructor(svgElement) {
        if (!svgElement) throw new Error('缺少阻抗曲线 SVG 容器');
        this.svg = svgElement;
        this.width = 800;
        this.height = 360;
        this.margin = { top: 30, right: 34, bottom: 58, left: 76 };
        this.svg.setAttribute('viewBox', `0 0 ${this.width} ${this.height}`);
        this.render([]);
    }

    render(measurements) {
        this.svg.replaceChildren();
        const validSegments = buildValidSegments(measurements);
        const validPoints = validSegments.flat();
        const markerMeasurements = selectChartMarkerMeasurements(measurements, MAX_POINT_MARKERS);
        const sourcePoints = measurements.filter((item) => Number.isFinite(item.actualFrequencyHz));
        const frequencies = sourcePoints.map((item) => item.actualFrequencyHz);
        const impedances = validPoints.map((item) => item.impedanceOhm);

        const xMin = frequencies.length ? Math.min(...frequencies) : 50_000;
        const xMaxRaw = frequencies.length ? Math.max(...frequencies) : 5_000_000;
        const xMax = xMaxRaw === xMin ? xMin + Math.max(1, xMin * 0.02) : xMaxRaw;
        const yMinRaw = impedances.length ? Math.min(...impedances) : 0;
        const yMaxRaw = impedances.length ? Math.max(...impedances) : 100;
        const yPadding = Math.max(5, (yMaxRaw - yMinRaw) * 0.18);
        const yMin = Math.max(0, yMinRaw - yPadding);
        const yMax = yMaxRaw === yMinRaw ? yMaxRaw + 10 : yMaxRaw + yPadding;

        this.drawGrid(xMin, xMax, yMin, yMax);

        if (!validPoints.length) {
            const empty = createSvg('text', {
                x: this.width / 2,
                y: this.height / 2,
                'text-anchor': 'middle',
                class: 'impedance-chart-empty'
            });
            empty.textContent = '等待有效阻抗数据';
            this.svg.appendChild(empty);
            return;
        }

        validSegments.forEach((segment) => {
            if (segment.length < 2) return;
            const points = segment.map((measurement) => ({
                x: this.scaleX(measurement.actualFrequencyHz, xMin, xMax),
                y: this.scaleY(measurement.impedanceOhm, yMin, yMax)
            }));
            const path = createSvg('polyline', {
                points: points.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '),
                class: 'impedance-chart-line',
                fill: 'none'
            });
            this.svg.appendChild(path);
        });

        markerMeasurements.forEach((measurement) => {
            const x = this.scaleX(measurement.actualFrequencyHz, xMin, xMax);
            const y = this.scaleY(measurement.impedanceOhm, yMin, yMax);
            const point = createSvg('circle', {
                cx: x,
                cy: y,
                r: 4.5,
                class: 'impedance-chart-point',
                'data-frequency-hz': measurement.actualFrequencyHz,
                'data-impedance-ohm': measurement.impedanceOhm
            });
            const title = createSvg('title');
            title.textContent = `${formatMHz(measurement.actualFrequencyHz)} · ${measurement.impedanceOhm.toFixed(3)} Ω`;
            point.appendChild(title);
            this.svg.appendChild(point);
        });
    }

    drawGrid(xMin, xMax, yMin, yMax) {
        const plotLeft = this.margin.left;
        const plotRight = this.width - this.margin.right;
        const plotTop = this.margin.top;
        const plotBottom = this.height - this.margin.bottom;

        for (let index = 0; index <= 5; index += 1) {
            const ratio = index / 5;
            const x = plotLeft + ratio * (plotRight - plotLeft);
            const frequency = xMin + ratio * (xMax - xMin);
            this.svg.appendChild(createSvg('line', {
                x1: x, y1: plotTop, x2: x, y2: plotBottom, class: 'impedance-chart-grid'
            }));
            const label = createSvg('text', {
                x, y: plotBottom + 27, 'text-anchor': 'middle', class: 'impedance-chart-label'
            });
            label.textContent = formatMHz(frequency);
            this.svg.appendChild(label);
        }

        for (let index = 0; index <= 4; index += 1) {
            const ratio = index / 4;
            const y = plotBottom - ratio * (plotBottom - plotTop);
            const impedance = yMin + ratio * (yMax - yMin);
            this.svg.appendChild(createSvg('line', {
                x1: plotLeft, y1: y, x2: plotRight, y2: y, class: 'impedance-chart-grid'
            }));
            const label = createSvg('text', {
                x: plotLeft - 12, y: y + 4, 'text-anchor': 'end', class: 'impedance-chart-label'
            });
            label.textContent = impedance.toFixed(1);
            this.svg.appendChild(label);
        }

        const xTitle = createSvg('text', {
            x: (plotLeft + plotRight) / 2,
            y: this.height - 12,
            'text-anchor': 'middle',
            class: 'impedance-chart-axis-title'
        });
        xTitle.textContent = '频率（MHz）';
        this.svg.appendChild(xTitle);

        const yTitle = createSvg('text', {
            x: 18,
            y: (plotTop + plotBottom) / 2,
            transform: `rotate(-90 18 ${(plotTop + plotBottom) / 2})`,
            'text-anchor': 'middle',
            class: 'impedance-chart-axis-title'
        });
        yTitle.textContent = '阻抗模值（Ω）';
        this.svg.appendChild(yTitle);
    }

    scaleX(value, min, max) {
        const width = this.width - this.margin.left - this.margin.right;
        return this.margin.left + (value - min) / (max - min) * width;
    }

    scaleY(value, min, max) {
        const height = this.height - this.margin.top - this.margin.bottom;
        return this.height - this.margin.bottom - (value - min) / (max - min) * height;
    }
}

export function selectChartMarkerMeasurements(measurements, maxMarkers = MAX_POINT_MARKERS) {
    const validPoints = buildValidSegments(measurements).flat();
    const normalizedLimit = Math.max(2, Math.floor(Number(maxMarkers) || 0));
    if (validPoints.length <= normalizedLimit) return validPoints;

    return Array.from({ length: normalizedLimit }, (_, index) => {
        const sourceIndex = Math.round(index * (validPoints.length - 1) / (normalizedLimit - 1));
        return validPoints[sourceIndex];
    });
}

function buildValidSegments(measurements) {
    const segments = [];
    let currentSegment = [];

    measurements.forEach((measurement) => {
        const valid = measurement.valid
            && Number.isFinite(measurement.actualFrequencyHz)
            && Number.isFinite(measurement.impedanceOhm);
        if (valid) {
            currentSegment.push(measurement);
            return;
        }
        if (currentSegment.length) segments.push(currentSegment);
        currentSegment = [];
    });
    if (currentSegment.length) segments.push(currentSegment);
    return segments;
}

function createSvg(tagName, attributes = {}) {
    const element = document.createElementNS(SVG_NS, tagName);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
    return element;
}

function formatMHz(frequencyHz) {
    return `${(frequencyHz / 1_000_000).toFixed(3)}`;
}
