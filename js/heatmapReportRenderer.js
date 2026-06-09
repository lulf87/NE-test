import { collectRisePoints } from './temperatureRise.js';

const GRID_ROWS = 24;
const GRID_COLS = 32;
const MAX_RISE_FOR_COLOR = 6;

function temperatureRiseToColor(value) {
    const normalized = Math.max(0, Math.min(1, value / MAX_RISE_FOR_COLOR));
    const colorStops = [
        { pos: 0.0, color: [0, 0, 255] },
        { pos: 0.2, color: [0, 255, 0] },
        { pos: 0.4, color: [255, 255, 0] },
        { pos: 0.6, color: [255, 165, 0] },
        { pos: 0.8, color: [255, 0, 0] },
        { pos: 1.0, color: [255, 255, 255] }
    ];

    for (let i = 0; i < colorStops.length - 1; i++) {
        const current = colorStops[i];
        const next = colorStops[i + 1];
        if (normalized >= current.pos && normalized <= next.pos) {
            const t = (normalized - current.pos) / (next.pos - current.pos);
            const r = Math.round(current.color[0] + t * (next.color[0] - current.color[0]));
            const g = Math.round(current.color[1] + t * (next.color[1] - current.color[1]));
            const b = Math.round(current.color[2] + t * (next.color[2] - current.color[2]));
            return `rgb(${r}, ${g}, ${b})`;
        }
    }

    return 'rgb(255, 255, 255)';
}

function resolveMaxPoint(temperatureRiseMatrix, result) {
    if (result?.sessionMaxRisePoint) {
        return {
            value: result.sessionMaxRise,
            rowIndex: result.sessionMaxRisePoint.rowIndex ?? result.sessionMaxRisePosition.row - 1,
            colIndex: result.sessionMaxRisePoint.colIndex ?? result.sessionMaxRisePosition.col - 1,
            pointId: result.sessionMaxRisePointId
        };
    }

    if (result?.pointId && Number.isFinite(result.row) && Number.isFinite(result.col)) {
        return {
            value: result.value,
            rowIndex: result.row - 1,
            colIndex: result.col - 1,
            pointId: result.pointId
        };
    }

    const point = collectRisePoints(temperatureRiseMatrix)
        .sort((a, b) => b.temperatureRise - a.temperatureRise || a.pointIndex - b.pointIndex)[0];

    return point ? {
        value: point.temperatureRise,
        rowIndex: point.rowIndex,
        colIndex: point.colIndex,
        pointId: point.pointId
    } : null;
}

function drawLegend(ctx, x, y, width, height) {
    const gradient = ctx.createLinearGradient(0, y + height, 0, y);
    gradient.addColorStop(0.0, '#0000ff');
    gradient.addColorStop(0.2, '#00ff00');
    gradient.addColorStop(0.4, '#ffff00');
    gradient.addColorStop(0.6, '#ffa500');
    gradient.addColorStop(0.8, '#ff0000');
    gradient.addColorStop(1.0, '#ffffff');

    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, width, height);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 22px "Microsoft YaHei", Arial, sans-serif';
    ctx.fillText('温升（℃）', x + width / 2, y - 24);

    ctx.font = '20px "Microsoft YaHei", Arial, sans-serif';
    ctx.fillText('6', x + width / 2, y - 52);
    ctx.fillText('0', x + width / 2, y + height + 24);
}

export function renderTemperatureRiseHeatmapToCanvas({
    temperatureRiseMatrix,
    result,
    width = 1200,
    height = 800,
    showGrid = true,
    showLegend = true,
    showMaxPoint = true
}) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#181818';
    ctx.fillRect(0, 0, width, height);

    const margin = 58;
    const legendWidth = showLegend ? 56 : 0;
    const legendGap = showLegend ? 56 : 0;
    const titleHeight = 44;
    const plotX = margin;
    const plotY = margin + titleHeight;
    const plotW = width - margin * 2 - legendWidth - legendGap;
    const plotH = height - margin * 2 - titleHeight;
    const cellW = plotW / GRID_COLS;
    const cellH = plotH / GRID_ROWS;

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px "Microsoft YaHei", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('2D 温升图', plotX, margin + 8);

    if (!temperatureRiseMatrix) {
        ctx.strokeStyle = 'rgba(74, 144, 226, 0.85)';
        ctx.lineWidth = 3;
        ctx.strokeRect(plotX, plotY, plotW, plotH);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '600 30px "Microsoft YaHei", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('暂无温度数据，无法生成温升图', plotX + plotW / 2, plotY + plotH / 2);
        return canvas;
    }

    for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
            const value = Math.max(0, temperatureRiseMatrix[row][col] || 0);
            const x = plotX + col * cellW;
            const y = plotY + row * cellH;
            ctx.fillStyle = temperatureRiseToColor(value);
            ctx.fillRect(x, y, cellW, cellH);
        }
    }

    if (showGrid) {
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
        ctx.lineWidth = 1;
        for (let col = 0; col <= GRID_COLS; col++) {
            const x = plotX + col * cellW;
            ctx.beginPath();
            ctx.moveTo(x, plotY);
            ctx.lineTo(x, plotY + plotH);
            ctx.stroke();
        }
        for (let row = 0; row <= GRID_ROWS; row++) {
            const y = plotY + row * cellH;
            ctx.beginPath();
            ctx.moveTo(plotX, y);
            ctx.lineTo(plotX + plotW, y);
            ctx.stroke();
        }
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.lineWidth = 3;
    ctx.strokeRect(plotX, plotY, plotW, plotH);

    if (showMaxPoint) {
        const maxPoint = resolveMaxPoint(temperatureRiseMatrix, result);
        if (maxPoint && maxPoint.value > 0) {
            const centerX = plotX + maxPoint.colIndex * cellW + cellW / 2;
            const centerY = plotY + maxPoint.rowIndex * cellH + cellH / 2;
            const markerRadius = Math.max(10, Math.min(cellW, cellH) * 0.58);
            const label = `${maxPoint.pointId} ΔT ${maxPoint.value.toFixed(1)}℃`;

            ctx.strokeStyle = '#ffffff';
            ctx.fillStyle = 'rgba(255,255,255,0.95)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(centerX, centerY, markerRadius, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = '#111111';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(centerX - markerRadius - 8, centerY);
            ctx.lineTo(centerX + markerRadius + 8, centerY);
            ctx.moveTo(centerX, centerY - markerRadius - 8);
            ctx.lineTo(centerX, centerY + markerRadius + 8);
            ctx.stroke();

            ctx.font = '700 24px "Microsoft YaHei", Arial, sans-serif';
            const textWidth = ctx.measureText(label).width;
            const boxW = textWidth + 26;
            const boxH = 42;
            const boxX = Math.min(Math.max(centerX + 18, plotX + 8), plotX + plotW - boxW - 8);
            const boxY = Math.min(Math.max(centerY - boxH - 12, plotY + 8), plotY + plotH - boxH - 8);

            ctx.fillStyle = 'rgba(20,20,20,0.9)';
            ctx.fillRect(boxX, boxY, boxW, boxH);
            ctx.strokeStyle = 'rgba(255,255,255,0.72)';
            ctx.lineWidth = 2;
            ctx.strokeRect(boxX, boxY, boxW, boxH);
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, boxX + boxW / 2, boxY + boxH / 2 + 2);
        }
    }

    if (showLegend) {
        drawLegend(ctx, plotX + plotW + legendGap, plotY + 88, legendWidth, plotH - 176);
    }

    return canvas;
}

export function getTemperatureRiseHeatmapDataUrl(options) {
    return renderTemperatureRiseHeatmapToCanvas(options).toDataURL('image/png');
}
