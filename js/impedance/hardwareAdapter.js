export class ProtocolUnavailableError extends Error {
    constructor() {
        super('真实阻抗协议尚未配置：缺少命令码、字段缩放、应答关联、状态码和安全停止确认');
        this.name = 'ProtocolUnavailableError';
        this.code = 'IMPEDANCE_PROTOCOL_UNAVAILABLE';
    }
}

export class UnconfiguredHardwareAdapter {
    constructor() {
        this.isSimulation = false;
        this.protocolReady = false;
        this.singleRefreshIntervalMs = null;
        this.connected = false;
    }

    async connect() {
        throw new ProtocolUnavailableError();
    }

    async disconnect() {
        this.connected = false;
    }

    async configurePoint() {
        throw new ProtocolUnavailableError();
    }

    async waitForStable() {
        throw new ProtocolUnavailableError();
    }

    async measure() {
        throw new ProtocolUnavailableError();
    }

    async stopOutput() {
        throw new ProtocolUnavailableError();
    }

    getMissingProtocolFields() {
        return [
            '阻抗命令码/子命令码',
            '频率、GAIN/DA、Urms、Irms 的字节序和缩放',
            '命令应答、点序号与超时关联',
            '数据有效标志、设备状态与故障码',
            '安全停止和安全状态确认语义'
        ];
    }
}
