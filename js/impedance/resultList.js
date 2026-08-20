export const AUTO_SWEEP_ROW_STATES = Object.freeze({
    PENDING: 'pending',
    COMPLETED: 'completed'
});

export function buildAutoSweepRows(plan, measurements = []) {
    if (!plan?.frequenciesHz?.length) return Object.freeze([]);

    const measurementsByPoint = new Map();
    measurements.forEach((measurement) => {
        const pointIndex = Number(measurement?.pointIndex);
        if (
            Number.isInteger(pointIndex)
            && pointIndex >= 1
            && pointIndex <= plan.frequenciesHz.length
        ) {
            measurementsByPoint.set(pointIndex, measurement);
        }
    });

    return Object.freeze(plan.frequenciesHz.map((configuredFrequencyHz, offset) => {
        const pointIndex = offset + 1;
        const measurement = measurementsByPoint.get(pointIndex) || null;
        return Object.freeze({
            pointIndex,
            configuredFrequencyHz,
            actualFrequencyHz: measurement?.actualFrequencyHz ?? null,
            currentMa: measurement?.currentMa ?? null,
            voltageVrms: measurement?.voltageVrms ?? null,
            impedanceOhm: measurement?.impedanceOhm ?? null,
            valid: measurement ? measurement.valid === true : null,
            state: measurement
                ? AUTO_SWEEP_ROW_STATES.COMPLETED
                : AUTO_SWEEP_ROW_STATES.PENDING,
            deviceStatus: measurement?.deviceStatus || '',
            faultCode: measurement?.faultCode || '',
            reason: measurement?.reason || '',
            measurement
        });
    }));
}

export function summarizeAutoSweepRows(rows = []) {
    return Object.freeze(rows.reduce((summary, row) => {
        if (row.state === AUTO_SWEEP_ROW_STATES.COMPLETED) {
            summary.completed += 1;
            if (row.valid) summary.valid += 1;
            else summary.invalid += 1;
        } else {
            summary.pending += 1;
        }
        return summary;
    }, {
        planned: rows.length,
        completed: 0,
        pending: 0,
        valid: 0,
        invalid: 0
    }));
}
