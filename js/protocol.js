// 协议处理模块

import { calculateCRC, calculateCRC8, decimalToByteArray } from './utils.js';

// 命令定义
const CMD = {
    HEARTBEAT: 0x02,
    ALARM: 0x03,
    PARASET: 0x04,
    ELEC_STATE: 0x06,
    ELEC_DATA: 0x07,
    ELEC_CONTROL: 0x08,
    TEMP_GET: 0x09
};

// 报警类型
const ALARM_TYPE = {
    0x0FA1: '过流',
    0x0FA2: '欠流',
    0x0FA3: '负载过大',
    0x0FA4: '负载过小',
    0x0FA5: '负载变化',
    0x0FA6: '电源输出异常',
    0x0FA7: '温度过高'
};

/**
 * 构建帧
 */
function buildFrame(payload, isGuiSender = true) {
    const frame = [];
    
    // STX
    if (isGuiSender) {
        frame.push(0x5A, 0xA5);
    } else {
        frame.push(0xA5, 0x5A);
    }
    
    // 计算长度（payload + 2字节CRC）
    const len = payload.length + 2;
    if (len > 255) {
        console.warn('⚠️ 帧长度超过255，可能有问题');
    }
    frame.push(len);
    
    // 添加payload
    frame.push(...payload);
    
    // 计算并添加CRC
    const crc = calculateCRC(payload);
    frame.push((crc >> 8) & 0xFF);
    frame.push(crc & 0xFF);
    
    // ETX
    frame.push(0x0D, 0x0A);
    
    const frameArray = new Uint8Array(frame);
    console.log('构建帧:', {
        stx: frameArray[0].toString(16) + ' ' + frameArray[1].toString(16),
        len: frameArray[2],
        cmd: frameArray[3].toString(16),
        payloadLen: payload.length,
        totalLen: frameArray.length
    });
    
    return frameArray;
}

/**
 * 构建温度读取请求
 */
function buildTemperatureRequest(row = 0xFF, col = 0xFF) {
    const payload = [
        CMD.TEMP_GET,
        row,
        col
    ];
    return buildFrame(payload, true);
}

/**
 * 构建参数设置帧
 */
function buildParameterFrame(thickness, current, time, maxCurrent) {
    // 转换厚度值（根据协议：0x01=20mm, 0x02=15mm, 0x03=10mm, 0x04=5mm）
    let thickValue;
    switch (thickness) {
        case 5: thickValue = 0x04; break;
        case 10: thickValue = 0x03; break;
        case 15: thickValue = 0x02; break;
        case 20: thickValue = 0x01; break;
        default: thickValue = 0x04;
    }
    
    // 时间转字节数组（确保是整数）
    const timeValue = parseInt(time, 10);
    if (isNaN(timeValue) || timeValue < 0) {
        console.error('时间值无效:', time);
        return null;
    }
    const timeBytes = decimalToByteArray(timeValue);
    
    // 电流转字节数组（确保是整数，与Qt版本一致）
    const currentValue = Math.round(current);
    if (isNaN(currentValue) || currentValue < 0) {
        console.error('电流值无效:', current);
        return null;
    }
    const currentBytes = decimalToByteArray(currentValue);
    
    // 最大电流转字节数组（确保是整数）
    const maxCurrentValue = Math.round(maxCurrent);
    if (isNaN(maxCurrentValue) || maxCurrentValue < 0) {
        console.error('最大电流值无效:', maxCurrent);
        return null;
    }
    const maxCurrentBytes = decimalToByteArray(maxCurrentValue);
    
    console.log('参数帧数据:', {
        厚度: thickValue.toString(16),
        时间: timeValue,
        时间字节: timeBytes,
        电流: currentValue,
        电流字节: currentBytes,
        最大电流: maxCurrentValue,
        最大电流字节: maxCurrentBytes
    });
    
    // 检查是否有错误
    if (!timeBytes || !currentBytes || !maxCurrentBytes) {
        console.error('参数设置帧构建失败：字节数组无效');
        return null;
    }
    
    const payload = [
        CMD.PARASET,
        0x01,
        thickValue,
        timeBytes[0],
        timeBytes[1],
        currentBytes[0],
        currentBytes[1],
        maxCurrentBytes[0],
        maxCurrentBytes[1]
    ];
    
    return buildFrame(payload, true);
}

/**
 * 构建放电控制帧
 */
function buildDischargeControlFrame(start = true) {
    const payload = [
        CMD.ELEC_CONTROL,
        start ? 0x01 : 0x00
    ];
    return buildFrame(payload, true);
}

/**
 * 构建频率设置帧 (submode 05)
 */
function buildSetFrequencyFrame(thickness) {
    // 转换厚度值（根据协议：0x01=20mm, 0x02=15mm, 0x03=10mm, 0x04=5mm）
    let thickValue;
    switch (thickness) {
        case 5: thickValue = 0x04; break;
        case 10: thickValue = 0x03; break;
        case 15: thickValue = 0x02; break;
        case 20: thickValue = 0x01; break;
        default: thickValue = 0x04;
    }
    
    const payload = [
        CMD.PARASET,
        0x05,  // submode: 频率设置
        thickValue
    ];
    
    return buildFrame(payload, true);
}

/**
 * 构建电流设置帧 (submode 03)
 */
function buildSetCurrentFrame(current) {
    const currentValue = Math.round(current);
    if (isNaN(currentValue) || currentValue < 0 || currentValue > 65535) {
        console.error('电流值无效:', current);
        return null;
    }
    const currentBytes = decimalToByteArray(currentValue);
    
    const payload = [
        CMD.PARASET,
        0x03,  // submode: 电流设置
        currentBytes[0],
        currentBytes[1]
    ];
    
    return buildFrame(payload, true);
}

/**
 * 构建最大电流设置帧 (submode 04)
 */
function buildSetMaxCurrentFrame(maxCurrent) {
    const maxCurrentValue = Math.round(maxCurrent);
    if (isNaN(maxCurrentValue) || maxCurrentValue < 0 || maxCurrentValue > 65535) {
        console.error('最大电流值无效:', maxCurrent);
        return null;
    }
    const maxCurrentBytes = decimalToByteArray(maxCurrentValue);
    
    const payload = [
        CMD.PARASET,
        0x04,  // submode: 最大电流设置
        maxCurrentBytes[0],
        maxCurrentBytes[1]
    ];
    
    return buildFrame(payload, true);
}

/**
 * 构建时间设置帧 (submode 02)
 */
function buildSetTimeFrame(time) {
    const timeValue = parseInt(time, 10);
    if (isNaN(timeValue) || timeValue < 0 || timeValue > 65535) {
        console.error('时间值无效:', time);
        return null;
    }
    const timeBytes = decimalToByteArray(timeValue);
    
    const payload = [
        CMD.PARASET,
        0x02,  // submode: 时间设置
        timeBytes[0],
        timeBytes[1]
    ];
    
    return buildFrame(payload, true);
}

/**
 * 解析响应帧
 */
function parseResponse(frame) {
    if (!frame || frame.length === 0) {
        console.warn('parseResponse: 帧数据为空');
        return { valid: false };
    }
    
    const data = new Uint8Array(frame);
    
    if (data.length < 6) {
        console.warn('parseResponse: 帧长度不足', data.length);
        return { valid: false };
    }
    
    // 长度大于255的直接返回true（温度数据）
    if (data.length > 255) {
        return { valid: true, cmd: 0x09, payload: [] }; // 温度数据命令
    }
    
    // CRC校验：从CMD开始，到CRC前结束
    const cmdPos = 3;
    const crcPos = data.length - 4;
    
    if (crcPos <= cmdPos) {
        console.warn('parseResponse: 帧结构异常，无法提取CRC数据');
        return { valid: false };
    }
    
    const crcData = data.slice(cmdPos, crcPos);
    const calculatedCRC = calculateCRC(crcData);
    const receivedCRC = (data[data.length - 4] << 8) | data[data.length - 3];
    
    if (calculatedCRC !== receivedCRC) {
        console.warn('CRC校验失败', {
            calculated: calculatedCRC.toString(16),
            received: receivedCRC.toString(16),
            frameLen: data.length
        });
        return { valid: false };
    }
    
    const cmd = data[3];
    const payload = Array.from(data.slice(4, data.length - 4));
    
    return {
        valid: true,
        cmd: cmd,
        payload: payload
    };
}

/**
 * 解析温度数据
 * 与Qt版本的processData函数保持一致
 */
function processTemperatureData(data) {
    if (!data || data.length < 3) {
        console.warn('温度数据长度不足');
        return 0.0;
    }
    
    // CRC8校验（与Qt版本的myCRC8一致）
    const crc = calculateCRC8(data.slice(0, 2));
    if (crc !== data[2]) {
        console.warn('温度数据CRC8校验失败', {
            计算CRC: crc.toString(16),
            接收CRC: data[2].toString(16),
            数据: Array.from(data).map(b => b.toString(16).padStart(2, '0')).join(' ')
        });
        return 0.0;
    }
    
    // 计算温度值（与Qt版本完全一致）
    // Qt: int16_t itemp = (static_cast<uint16_t>(data[1]) << 8) | data[0];
    // 注意：data[1]是高字节(MSB)，data[0]是低字节(LSB) - 小端序
    // 先转换为无符号16位整数，再转换为有符号16位整数
    const itempUint16 = (data[1] << 8) | data[0];
    
    // 转换为有符号16位整数（与Qt的int16_t一致）
    // 如果值>=32768，则转换为负数
    let signedItemp;
    if (itempUint16 >= 32768) {
        signedItemp = itempUint16 - 65536;
    } else {
        signedItemp = itempUint16;
    }
    
    // Qt: return static_cast<float>(itemp) / 256.0f + 25.0f;
    const temperature = signedItemp / 256.0 + 25.0;
    
    // 调试：如果温度异常，记录详细信息
    if (temperature > 100 || temperature < -20) {
        console.debug('异常温度值', {
            原始字节: `0x${data[0].toString(16).padStart(2,'0')} 0x${data[1].toString(16).padStart(2,'0')}`,
            无符号值: itempUint16,
            有符号值: signedItemp,
            计算温度: temperature.toFixed(2)
        });
    }
    
    // 验证温度值是否在合理范围内
    if (temperature < -50 || temperature > 300) {
        console.warn('温度值异常', {
            itempUint16: itempUint16,
            signedItemp: signedItemp,
            temperature: temperature,
            原始数据: Array.from(data).map(b => b.toString(16).padStart(2, '0')).join(' ')
        });
        return 0.0; // 返回0表示无效数据
    }
    
    return temperature;
}

/**
 * 处理接收到的数据帧
 */
function processFrame(frame, callbacks = {}) {
    const result = parseResponse(frame);
    
    if (!result.valid) {
        return;
    }
    
    const cmd = result.cmd;
    const payload = result.payload;
    
    // 安全检查
    if (cmd === undefined || cmd === null) {
        console.error('命令未定义，无法处理帧');
        console.error('解析结果:', result);
        return;
    }
    
    console.log(`处理命令: 0x${cmd.toString(16).padStart(2, '0').toUpperCase()}`);
    
    switch (cmd) {
        case CMD.HEARTBEAT:
            // 心跳应答
            if (callbacks.onHeartbeat) {
                callbacks.onHeartbeat();
            }
            break;
            
        case CMD.ALARM:
            // 报警帧
            handleAlarm(payload, callbacks);
            break;
            
        case CMD.PARASET:
            // 参数配置完成应答
            if (callbacks.onParameterSet) {
                callbacks.onParameterSet(Boolean(payload && payload.length > 0 && payload[0] === 0x01));
            }
            break;
            
        case CMD.ELEC_STATE:
            // 放电状态
            if (payload && payload.length > 0) {
                handleElecState(payload, callbacks);
            }
            break;
            
        case CMD.ELEC_DATA:
            // 放电实时数据
            if (payload && payload.length >= 4) {
                handleElecData(payload, callbacks);
            }
            break;
            
        case CMD.ELEC_CONTROL:
            // 放电控制应答
            if (callbacks.onDischargeControl) {
                const success = payload && payload.length > 0 ? (payload[0] === 0x01) : false;
                callbacks.onDischargeControl(success);
            }
            break;
            
        case CMD.TEMP_GET:
            // 温度数据
            handleTemperatureData(frame, callbacks);
            break;
            
        default:
            console.warn(`未知命令: 0x${cmd.toString(16).padStart(2, '0').toUpperCase()}`);
    }
}

/**
 * 处理报警
 */
function handleAlarm(payload, callbacks) {
    const high = payload[0];
    const low = payload[1];
    const value = (high << 8) | low;
    
    const alarmMsg = ALARM_TYPE[value] || '未知错误';
    console.error(`报警: ${alarmMsg}`);
    
    if (callbacks.onAlarm) {
        callbacks.onAlarm(value, alarmMsg);
    }
}

/**
 * 处理放电状态
 */
function handleElecState(payload, callbacks) {
    const state = payload[0];
    console.log(`放电状态: ${state}`);
    
    if (callbacks.onElecState) {
        callbacks.onElecState(state);
    }
}

/**
 * 处理放电数据
 */
function handleElecData(payload, callbacks) {
    const current = (payload[0] << 8) | payload[1];
    const time = (payload[2] << 8) | payload[3];
    
    if (callbacks.onElecData) {
        callbacks.onElecData(current, time);
    }
}

/**
 * 处理温度数据
 */
function handleTemperatureData(frame, callbacks) {
    if (!frame || frame.length < 10) {
        console.error('温度数据帧长度不足');
        return;
    }
    
    const data = new Uint8Array(frame);
    
    // 从第4字节开始是温度数据
    const tempDataStart = 4;
    const tempDataEnd = data.length - 4; // 减去CRC和ETX
    
    if (tempDataEnd <= tempDataStart) {
        console.error('温度数据区域无效');
        return;
    }
    
    const tempData = data.slice(tempDataStart, tempDataEnd);
    
    // 解析温度数据：每5字节一组
    const temperatureMatrix = [];
    for (let i = 0; i < 24; i++) {
        temperatureMatrix[i] = [];
        for (let j = 0; j < 32; j++) {
            temperatureMatrix[i][j] = 0.0;
        }
    }
    
    for (let i = 0; i < tempData.length; i += 5) {
        if (i + 4 >= tempData.length) {
            break; // 数据不足
        }
        
        const row = tempData[i];
        const col = tempData[i + 1];
        
        // 验证行列索引的有效性（与Qt版本一致）
        if (row === undefined || col === undefined || row >= 24 || col >= 32) {
            console.warn('温度数据行列索引无效', { row, col, offset: i });
            continue; // 跳过无效数据
        }
        
        // 提取3字节温度数据：[低字节, 高字节, CRC8]
        const valueData = new Uint8Array([
            tempData[i + 2],  // 低字节 (LSB)
            tempData[i + 3],  // 高字节 (MSB)
            tempData[i + 4]   // CRC8
        ]);
        
        if (valueData.length === 3) {
            const temperature = processTemperatureData(valueData);
            
            // 只存储有效温度值（> 0表示CRC校验通过且温度在合理范围）
            if (temperature > 0) {
                temperatureMatrix[row][col] = temperature;
            } else {
                // CRC校验失败或温度异常，保持为0.0
                // 注意：0.0会被热力图忽略或显示为最低值
            }
        }
    }
    
    // 统计解析结果
    let validCount = 0;
    let invalidCount = 0;
    let highTempCount = 0;
    for (let i = 0; i < 24; i++) {
        for (let j = 0; j < 32; j++) {
            if (temperatureMatrix[i][j] > 0) {
                validCount++;
                if (temperatureMatrix[i][j] > 100) {
                    highTempCount++;
                }
            } else {
                invalidCount++;
            }
        }
    }
    console.log(`温度数据解析统计: 有效${validCount}个, 无效${invalidCount}个, 异常高温(>100°C)${highTempCount}个`);
    
    console.log('温度数据解析完成');
    
    if (callbacks.onTemperatureData) {
        callbacks.onTemperatureData(temperatureMatrix);
    }
}

export {
    buildFrame,
    buildTemperatureRequest,
    buildParameterFrame,
    buildDischargeControlFrame,
    buildSetFrequencyFrame,
    buildSetCurrentFrame,
    buildSetMaxCurrentFrame,
    buildSetTimeFrame,
    processFrame,
    CMD
};
