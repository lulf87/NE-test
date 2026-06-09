// 串口通信模块
import { showMessage, arrayBufferToHex } from './utils.js';

let port = null;
let reader = null;
let writer = null;
let isConnected = false;
let readBuffer = new Uint8Array(0);
let onDataReceived = null;

/**
 * 初始化串口通信
 */
async function initSerial() {
    try {
        console.log('请求串口权限...');
        // 请求串口权限
        port = await navigator.serial.requestPort();
        console.log('串口选择成功:', port);
        
        console.log('打开串口，配置: 115200-8-N-1');
        await port.open({ 
            baudRate: 115200,
            dataBits: 8,
            stopBits: 1,
            parity: 'none',
            bufferSize: 65536
        });
        console.log('✅ 串口已打开');
        
        isConnected = true;
        
        // 获取读取器和写入器
        console.log('初始化读取器和写入器...');
        reader = port.readable.getReader();
        writer = port.writable.getWriter();
        console.log('✅ 读取器和写入器初始化成功');
        
        // 开始读取数据
        console.log('启动数据读取循环...');
        startReading();
        
        return true;
    } catch (error) {
        console.error('❌ 串口初始化失败:', error);
        console.error('错误详情:', {
            name: error.name,
            message: error.message,
            stack: error.stack
        });
        showMessage('连接失败', `无法打开串口: ${error.message}`);
        isConnected = false;
        return false;
    }
}

/**
 * 关闭串口
 */
async function closeSerial() {
    try {
        if (reader) {
            await reader.cancel();
            await reader.release();
            reader = null;
        }
        
        if (writer) {
            await writer.release();
            writer = null;
        }
        
        if (port) {
            await port.close();
            port = null;
        }
        
        isConnected = false;
        readBuffer = new Uint8Array(0);
        
        console.log('串口已关闭');
    } catch (error) {
        console.error('关闭串口失败:', error);
    }
}

/**
 * 开始读取串口数据
 */
async function startReading() {
    const decoder = new TextDecoder();
    
    try {
        while (port && port.readable) {
            const { value, done } = await reader.read();
            
            if (done) {
                console.log('读取完成');
                break;
            }
            
            if (value && value.length > 0) {
                // 记录收到原始数据
                console.log(`收到原始数据: ${value.length} 字节`);
                
                // 合并到缓冲区
                const newBuffer = new Uint8Array(readBuffer.length + value.length);
                newBuffer.set(readBuffer);
                newBuffer.set(value, readBuffer.length);
                readBuffer = newBuffer;
                
                // 处理缓冲区中的数据
                processReadBuffer();
            }
        }
    } catch (error) {
        if (!error.message.includes('cancelled')) {
            console.error('读取数据失败:', error);
        }
    }
}

/**
 * 处理读取缓冲区
 */
function processReadBuffer() {
    // 查找帧头 0xA5 0x5A
    const STX = new Uint8Array([0xA5, 0x5A]);
    let headPos = findSequence(readBuffer, STX);
    
    while (headPos !== -1) {
        // 移除帧头前的无效数据
        if (headPos > 0) {
            readBuffer = readBuffer.slice(headPos);
        }
        
        // 检查是否有足够数据获取长度
        if (readBuffer.length < 4) {
            break;
        }
        
        // 获取长度和命令
        const len = readBuffer[2];
        const cmd = readBuffer[3];
        
        // 计算数据长度
        let dataLength = len;
        if (cmd === 0x09) { // 温度读取命令
            switch (len) {
                case 0x01: // 读取全部
                    dataLength = 32 * 24 * 5;
                    break;
                case 0x02: // 读取一行
                    dataLength = 32 * 5;
                    break;
                case 0x03: // 读取一列
                    dataLength = 24 * 5;
                    break;
                case 0x04: // 读取单个点
                    dataLength = 5;
                    break;
            }
            dataLength = dataLength + 3;
        }
        
        // 检查是否有完整帧
        if (readBuffer.length < 3 + dataLength + 2) {
            break;
        }
        
        // 检查帧尾
        const frameEndPos = 3 + dataLength;
        const etx = new Uint8Array([0x0D, 0x0A]);
        const receivedEtx = readBuffer.slice(frameEndPos, frameEndPos + 2);
        
        if (!arraysEqual(receivedEtx, etx)) {
            // 无效帧，移除帧头继续处理
            readBuffer = readBuffer.slice(2);
            headPos = findSequence(readBuffer, STX);
            continue;
        }
        
        // 提取完整帧
        const frame = readBuffer.slice(0, frameEndPos + 2);
        
        // 安全地记录帧数据
        try {
            const hexStr = arrayBufferToHex(frame.buffer || frame);
            console.log('接收完整帧:', hexStr);
        } catch (err) {
            console.log('接收完整帧 (长度):', frame.length);
        }
        
        // 回调处理数据
        if (onDataReceived) {
            try {
                onDataReceived(frame);
            } catch (err) {
                console.error('处理数据帧时出错:', err);
            }
        }
        
        // 移除已处理的数据
        readBuffer = readBuffer.slice(frameEndPos + 2);
        
        // 继续查找下一个帧
        headPos = findSequence(readBuffer, STX);
    }
}

/**
 * 查找字节序列位置
 */
function findSequence(buffer, sequence) {
    for (let i = 0; i <= buffer.length - sequence.length; i++) {
        let found = true;
        for (let j = 0; j < sequence.length; j++) {
            if (buffer[i + j] !== sequence[j]) {
                found = false;
                break;
            }
        }
        if (found) return i;
    }
    return -1;
}

/**
 * 比较两个数组是否相等
 */
function arraysEqual(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

/**
 * 写入数据到串口
 */
async function writeToSerial(data) {
    console.log('writeToSerial调用:', {
        hasWriter: !!writer,
        isConnected: isConnected,
        portOpen: port ? port.readable : false,
        dataType: data.constructor.name
    });
    
    if (!writer) {
        console.error('串口写入器未初始化');
        showMessage('发送失败', '串口写入器未初始化，请重新连接');
        return false;
    }
    
    if (!isConnected) {
        console.error('串口未连接');
        showMessage('发送失败', '串口未连接，请先连接设备');
        return false;
    }
    
    try {
        let dataToWrite;
        if (data instanceof Uint8Array) {
            dataToWrite = data;
        } else if (data instanceof ArrayBuffer) {
            dataToWrite = new Uint8Array(data);
        } else if (Array.isArray(data)) {
            dataToWrite = new Uint8Array(data);
        } else {
            console.error('不支持的数据类型:', typeof data, data);
            showMessage('发送失败', '数据格式错误');
            return false;
        }
        
        console.log('准备发送数据，长度:', dataToWrite.length);
        console.log('发送数据(Hex):', arrayBufferToHex(dataToWrite.buffer));
        
        await writer.write(dataToWrite);
        
        console.log('✅ 数据发送成功，长度:', dataToWrite.length);
        
        return true;
    } catch (error) {
        console.error('❌ 发送数据失败:', error);
        console.error('错误详情:', {
            name: error.name,
            message: error.message,
            stack: error.stack
        });
        showMessage('发送失败', `无法发送数据到串口: ${error.message}`);
        return false;
    }
}

/**
 * 检查串口是否已连接
 */
function isSerialConnected() {
    return isConnected && port !== null;
}

/**
 * 设置数据接收回调
 */
function setDataReceivedCallback(callback) {
    onDataReceived = callback;
}

export {
    initSerial,
    closeSerial,
    writeToSerial,
    isSerialConnected,
    setDataReceivedCallback
};

