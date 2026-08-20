export const IMPEDANCE_LIMITS = Object.freeze({
    minFrequencyHz: 50_000,
    maxFrequencyHz: 5_000_000,
    maxSweepPoints: 5_000
});

export class ImpedanceValidationError extends Error {
    constructor(code, message, details = {}) {
        super(message);
        this.name = 'ImpedanceValidationError';
        this.code = code;
        this.details = details;
    }
}

function requireFiniteNumber(value, fieldName) {
    if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) {
        throw new ImpedanceValidationError(
            'NOT_FINITE',
            `${fieldName}必须是有效数字`,
            { fieldName, value }
        );
    }
    const number = Number(value);
    if (!Number.isFinite(number)) {
        throw new ImpedanceValidationError(
            'NOT_FINITE',
            `${fieldName}必须是有效数字`,
            { fieldName, value }
        );
    }
    return number;
}

export function normalizeFrequencyHz(value, fieldName = '频率') {
    const number = requireFiniteNumber(value, fieldName);
    const rounded = Math.round(number);

    if (Math.abs(number - rounded) > Number.EPSILON) {
        throw new ImpedanceValidationError(
            'FREQUENCY_NOT_INTEGER',
            `${fieldName}换算为 Hz 后必须是整数`,
            { fieldName, value }
        );
    }

    if (rounded < IMPEDANCE_LIMITS.minFrequencyHz || rounded > IMPEDANCE_LIMITS.maxFrequencyHz) {
        throw new ImpedanceValidationError(
            'FREQUENCY_OUT_OF_RANGE',
            `${fieldName}必须位于 50 kHz 至 5 MHz`,
            { fieldName, value: rounded, ...IMPEDANCE_LIMITS }
        );
    }

    return rounded;
}

export function normalizeGain(value) {
    const gain = requireFiniteNumber(value, 'GAIN / DA');
    if (!Number.isInteger(gain) || gain < 0) {
        throw new ImpedanceValidationError(
            'GAIN_INVALID',
            'GAIN / DA 必须是非负整数',
            { value }
        );
    }
    return gain;
}

export function mhzToHz(value, fieldName = '频率') {
    const mhz = requireFiniteNumber(value, fieldName);
    const hertz = mhz * 1_000_000;
    const rounded = Math.round(hertz);
    if (Math.abs(hertz - rounded) > 1e-6) {
        throw new ImpedanceValidationError(
            'FREQUENCY_NOT_INTEGER',
            `${fieldName}换算为 Hz 后必须是整数`,
            { fieldName, value }
        );
    }
    return rounded;
}

export function validateSinglePointConfig({ frequencyHz, gain }) {
    return Object.freeze({
        frequencyHz: normalizeFrequencyHz(frequencyHz, '单点频率'),
        gain: normalizeGain(gain)
    });
}

export function buildSweepPlan({ startHz, endHz, stepHz }) {
    const normalizedStart = normalizeFrequencyHz(startHz, '起始频率');
    const normalizedEnd = normalizeFrequencyHz(endHz, '终止频率');
    const rawStep = requireFiniteNumber(stepHz, '频率步进');
    const normalizedStep = Math.round(rawStep);

    if (Math.abs(rawStep - normalizedStep) > Number.EPSILON) {
        throw new ImpedanceValidationError(
            'STEP_NOT_INTEGER',
            '频率步进必须是整数 Hz',
            { stepHz: rawStep }
        );
    }

    if (normalizedStart > normalizedEnd) {
        throw new ImpedanceValidationError(
            'START_AFTER_END',
            '起始频率不得大于终止频率',
            { startHz: normalizedStart, endHz: normalizedEnd }
        );
    }

    if (normalizedStep <= 0) {
        throw new ImpedanceValidationError(
            'STEP_NOT_POSITIVE',
            '频率步进必须大于 0 Hz',
            { stepHz: normalizedStep }
        );
    }

    const span = normalizedEnd - normalizedStart;
    const remainder = span % normalizedStep;
    if (remainder !== 0) {
        const reachableEndHz = normalizedEnd - remainder;
        throw new ImpedanceValidationError(
            'END_UNREACHABLE',
            `当前步进无法准确到达终止频率；最后可达点为 ${formatFrequency(reachableEndHz)}`,
            {
                startHz: normalizedStart,
                endHz: normalizedEnd,
                stepHz: normalizedStep,
                reachableEndHz,
                remainderHz: remainder
            }
        );
    }

    const pointCount = span / normalizedStep + 1;
    if (pointCount > IMPEDANCE_LIMITS.maxSweepPoints) {
        throw new ImpedanceValidationError(
            'TOO_MANY_POINTS',
            `扫频点数 ${pointCount} 超过界面安全上限 ${IMPEDANCE_LIMITS.maxSweepPoints}`,
            { pointCount, maxSweepPoints: IMPEDANCE_LIMITS.maxSweepPoints }
        );
    }

    const frequenciesHz = Array.from(
        { length: pointCount },
        (_, index) => normalizedStart + index * normalizedStep
    );

    return Object.freeze({
        startHz: normalizedStart,
        endHz: normalizedEnd,
        stepHz: normalizedStep,
        pointCount,
        frequenciesHz: Object.freeze(frequenciesHz)
    });
}

export function calculateImpedanceOhm({ voltageVrms, currentMa, valid = true, stable = true }) {
    const voltage = finiteNumberOrNull(voltageVrms);
    const current = finiteNumberOrNull(currentMa);

    if (
        !valid
        || !stable
        || !Number.isFinite(voltage)
        || voltage < 0
        || !Number.isFinite(current)
        || current <= 0
    ) {
        return null;
    }

    const impedance = 1000 * voltage / current;
    return Number.isFinite(impedance) ? impedance : null;
}

export function normalizeMeasurement(rawMeasurement, context = {}) {
    const configuredFrequencyHz = normalizeFrequencyHz(
        context.configuredFrequencyHz ?? rawMeasurement.configuredFrequencyHz,
        '设定频率'
    );
    const actualFrequencyValue = Number(rawMeasurement.actualFrequencyHz);
    const actualFrequencyHz = Number.isFinite(actualFrequencyValue) && actualFrequencyValue > 0
        ? actualFrequencyValue
        : null;
    const voltageVrms = finiteNumberOrNull(rawMeasurement.voltageVrms);
    const currentMa = finiteNumberOrNull(rawMeasurement.currentMa);
    const rawGain = context.gain ?? rawMeasurement.gain;
    const gain = rawGain === null || rawGain === undefined || rawGain === ''
        ? null
        : Number(rawGain);
    const deviceValid = rawMeasurement.valid === true;
    const stable = rawMeasurement.stable === true;
    const simulation = context.simulation === undefined
        ? rawMeasurement.simulation === true
        : context.simulation === true;
    const validForCalculation = deviceValid && actualFrequencyHz !== null;
    const impedanceOhm = calculateImpedanceOhm({
        voltageVrms,
        currentMa,
        valid: validForCalculation,
        stable
    });

    return Object.freeze({
        pointIndex: Number(context.pointIndex ?? rawMeasurement.pointIndex ?? 0),
        configuredFrequencyHz,
        actualFrequencyHz,
        voltageVrms: Number.isFinite(voltageVrms) ? voltageVrms : null,
        currentMa: Number.isFinite(currentMa) ? currentMa : null,
        impedanceOhm,
        valid: validForCalculation && stable && impedanceOhm !== null,
        stable,
        gain: Number.isFinite(gain) ? gain : null,
        deviceStatus: String(rawMeasurement.deviceStatus || (deviceValid ? 'ACTIVE' : 'INVALID')),
        faultCode: String(rawMeasurement.faultCode || ''),
        reason: impedanceOhm === null
            ? String(rawMeasurement.reason || inferInvalidReason({
                deviceValid,
                stable,
                actualFrequencyHz,
                voltageVrms,
                currentMa
            }))
            : '',
        timestamp: rawMeasurement.timestamp || new Date().toISOString(),
        simulation
    });
}

function inferInvalidReason({ deviceValid, stable, actualFrequencyHz, voltageVrms, currentMa }) {
    if (!deviceValid) return '设备标记数据无效';
    if (!stable) return '数据尚未稳定';
    if (!Number.isFinite(actualFrequencyHz) || actualFrequencyHz <= 0) return '实际频率数据无效';
    if (!Number.isFinite(voltageVrms)) return '电压数据无效';
    if (voltageVrms < 0) return '电压有效值不能为负';
    if (!Number.isFinite(currentMa)) return '电流数据无效';
    if (currentMa === 0) return '电流为 0，不能计算阻抗';
    if (currentMa < 0) return '电流有效值不能为负';
    return '电压或电流数据无效';
}

export function validateSessionMetadata({ operator, reportCode }) {
    const normalizedOperator = String(operator || '').trim();
    const normalizedReportCode = String(reportCode || '').trim();

    if (!normalizedOperator) {
        throw new ImpedanceValidationError('OPERATOR_REQUIRED', '请输入测试人员');
    }
    if (!normalizedReportCode) {
        throw new ImpedanceValidationError('REPORT_CODE_REQUIRED', '请输入报告编号');
    }

    return Object.freeze({ operator: normalizedOperator, reportCode: normalizedReportCode });
}

export function formatFrequency(frequencyHz) {
    if (frequencyHz === null || frequencyHz === undefined || frequencyHz === '') return '--';
    const frequency = Number(frequencyHz);
    if (!Number.isFinite(frequency)) return '--';
    if (Math.abs(frequency) >= 1_000_000) return `${(frequency / 1_000_000).toFixed(3)} MHz`;
    return `${(frequency / 1_000).toFixed(1)} kHz`;
}

export function buildImpedanceCsv({
    metadata,
    method,
    configuration,
    measurements,
    simulation,
    softwareVersion,
    deviceInfo = {}
}) {
    const rows = [
        ['记录类型', '字段', '值'],
        ['会话', '测试人员', metadata.operator],
        ['会话', '报告编号', metadata.reportCode],
        ['会话', '测试方式', method === 'single' ? '单点实时' : '自动扫频'],
        ['会话', '数据来源', simulation ? '模拟联调（非硬件测量）' : '真实设备'],
        ['会话', '软件版本', softwareVersion || 'unknown'],
        ['设备', '设备名称', deviceInfo.deviceName || 'unknown'],
        ['设备', '固件版本', deviceInfo.firmwareVersion || 'unknown'],
        ['设备', '协议版本', deviceInfo.protocolVersion || 'unknown'],
        ['会话', '导出时间', new Date().toISOString()],
        ['参数', 'GAIN / DA', configuration.gain ?? ''],
        ['参数', '单点频率_Hz', configuration.frequencyHz ?? ''],
        ['参数', '起始频率_Hz', configuration.startHz ?? ''],
        ['参数', '终止频率_Hz', configuration.endHz ?? ''],
        ['参数', '步进频率_Hz', configuration.stepHz ?? ''],
        [],
        [
            '点序号',
            '设定频率_Hz',
            '实际频率_Hz',
            'Urms_V',
            'Irms_mA',
            '阻抗_Ohm',
            'GAIN_DA',
            '稳定',
            '有效',
            '设备状态',
            '故障码',
            '无效原因',
            '时间戳',
            '模拟数据'
        ]
    ];

    measurements.forEach((measurement, index) => {
        rows.push([
            measurement.pointIndex || index + 1,
            measurement.configuredFrequencyHz,
            measurement.actualFrequencyHz,
            numericCell(measurement.voltageVrms, 6),
            numericCell(measurement.currentMa, 6),
            numericCell(measurement.impedanceOhm, 6),
            measurement.gain ?? '',
            measurement.stable ? '是' : '否',
            measurement.valid ? '是' : '否',
            measurement.deviceStatus,
            measurement.faultCode,
            measurement.reason,
            measurement.timestamp,
            measurement.simulation ? '是' : '否'
        ]);
    });

    return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

function numericCell(value, digits) {
    return Number.isFinite(value) ? Number(value.toFixed(digits)) : '';
}

function finiteNumberOrNull(value) {
    if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) {
        return null;
    }
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function escapeCsvCell(value) {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^\s*[=+\-@]/.test(text)) {
        text = `'${text}`;
    }
    if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
}
