# Shared UI Components

## Repository UI model

This is a vanilla HTML/CSS/ES-module application. It does not use React, Vue, Svelte, a component library, or a component directory. Most controls are static semantic HTML in `index.html` and reusable appearance is provided by CSS classes in `styles/main.css` and `styles/platform.css`.

The one shared UI primitive implemented as JavaScript is the modal/message helper in `js/utils.js`, used by both thermal and impedance workspaces. The full source file is included because the helper shares the same module with formatting and CRC utilities.

## Message dialog and shared utilities

- File: `js/utils.js`
- UI primitive: `showMessage(title, message, type)`
- Description: shared modal dialog with information, success, warning, and error variants.

```javascript
// 工具函数

/**
 * CRC16 Modbus校验计算
 */
function calculateCRC(data) {
    const CRC_TABLE = [
        0x0000, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401,
        0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400
    ];

    let crc = 0xFFFF;
    for (let byte of data) {
        const ch = byte & 0xFF;
        crc = CRC_TABLE[(ch ^ crc) & 0x0F] ^ (crc >> 4);
        crc = CRC_TABLE[((ch >> 4) ^ crc) & 0x0F] ^ (crc >> 4);
    }
    return crc;
}

/**
 * CRC8校验计算（用于温度数据）
 */
function calculateCRC8(data) {
    let result = 0x00;
    const length = data.length;

    for (let i = 0; i < length; i++) {
        let byte = data[i];
        for (let j = 0; j < 8; j++) {
            if ((result ^ byte) & 0x01) {
                result ^= 0x18;
                result >>= 1;
                result |= 0x80;
            } else {
                result >>= 1;
            }
            byte >>= 1;
        }
    }
    return result;
}

/**
 * 十进制转字节数组（高字节在前）
 */
function decimalToByteArray(value) {
    if (value < 0 || value > 65535) {
        throw new Error('数值超出范围 (0-65535)');
    }
    const MSB = (value >> 8) & 0xFF;
    const LSB = value & 0xFF;
    return [MSB, LSB];
}

/**
 * 显示消息框
 */
function showMessage(title, message, type = 'info') {
    const modal = createModal(title, message);
    document.body.appendChild(modal);
    modal.classList.add('show');

    // 3秒后自动关闭（警告信息除外）
    if (type !== 'warning') {
        setTimeout(() => {
            modal.classList.remove('show');
            setTimeout(() => modal.remove(), 300);
        }, 3000);
    }
}

/**
 * 创建模态框
 */
function createModal(title, message, buttons = []) {
    const modal = document.createElement('div');
    modal.className = 'modal';

    const content = document.createElement('div');
    content.className = 'modal-content';

    const titleEl = document.createElement('div');
    titleEl.className = 'modal-title';
    titleEl.textContent = title;

    const messageEl = document.createElement('div');
    messageEl.className = 'modal-message';
    messageEl.textContent = message;

    content.appendChild(titleEl);
    content.appendChild(messageEl);

    if (buttons.length > 0) {
        const buttonsContainer = document.createElement('div');
        buttonsContainer.className = 'modal-buttons';
        buttons.forEach(btn => {
            const button = document.createElement('button');
            button.className = btn.class || 'btn btn-primary';
            button.textContent = btn.text;
            button.onclick = () => {
                modal.classList.remove('show');
                setTimeout(() => modal.remove(), 300);
                if (btn.onclick) btn.onclick();
            };
            buttonsContainer.appendChild(button);
        });
        content.appendChild(buttonsContainer);
    }

    modal.appendChild(content);

    // 点击背景关闭
    modal.onclick = (e) => {
        if (e.target === modal) {
            modal.classList.remove('show');
            setTimeout(() => modal.remove(), 300);
        }
    };

    return modal;
}

/**
 * 格式化时间戳
 */
function formatTimestamp(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    const milliseconds = String(date.getMilliseconds()).padStart(3, '0');

    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}:${milliseconds}`;
}

/**
 * 生成文件名时间戳
 */
function formatFilenameTimestamp(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    const milliseconds = String(date.getMilliseconds()).padStart(3, '0');

    return `${year}-${month}-${day}-${hours}-${minutes}-${seconds}-${milliseconds}`;
}

/**
 * 验证输入值是否在范围内
 */
function validateInput(value, min, max, name) {
    const num = parseFloat(value);
    if (isNaN(num) || num < min || num > max) {
        showMessage('输入错误', `${name} 必须在 ${min} 到 ${max} 之间`);
        return false;
    }
    return num;
}

/**
 * 深度克隆对象
 */
function deepClone(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    if (obj instanceof Date) return new Date(obj.getTime());
    if (obj instanceof Array) return obj.map(item => deepClone(item));
    if (typeof obj === 'object') {
        const clonedObj = {};
        for (const key in obj) {
            if (obj.hasOwnProperty(key)) {
                clonedObj[key] = deepClone(obj[key]);
            }
        }
        return clonedObj;
    }
}

/**
 * 格式化数值保留小数位
 */
function formatNumber(num, decimals = 2) {
    return parseFloat(num.toFixed(decimals));
}

/**
 * ArrayBuffer 转十六进制字符串
 */
function arrayBufferToHex(buffer) {
    if (!buffer) {
        console.warn('arrayBufferToHex: buffer为空');
        return '';
    }

    try {
        let uint8Array;
        if (buffer instanceof ArrayBuffer) {
            uint8Array = new Uint8Array(buffer);
        } else if (buffer instanceof Uint8Array) {
            uint8Array = buffer;
        } else {
            console.warn('arrayBufferToHex: 不支持的类型', typeof buffer);
            return '';
        }

        return Array.from(uint8Array)
            .map(b => {
                if (b === undefined || b === null) {
                    return '??';
                }
                return b.toString(16).padStart(2, '0').toUpperCase();
            })
            .join(' ');
    } catch (error) {
        console.error('arrayBufferToHex错误:', error, 'buffer:', buffer);
        return '';
    }
}

/**
 * 十六进制字符串转 ArrayBuffer
 */
function hexToArrayBuffer(hex) {
    const bytes = hex.trim().split(/\s+/);
    const buffer = new ArrayBuffer(bytes.length);
    const view = new Uint8Array(buffer);
    bytes.forEach((byte, i) => {
        view[i] = parseInt(byte, 16);
    });
    return buffer;
}

/**
 * 防抖函数
 */
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

/**
 * 节流函数
 */
function throttle(func, limit) {
    let inThrottle;
    return function(...args) {
        if (!inThrottle) {
            func.apply(this, args);
            inThrottle = true;
            setTimeout(() => inThrottle = false, limit);
        }
    };
}

export {
    calculateCRC,
    calculateCRC8,
    decimalToByteArray,
    showMessage,
    createModal,
    formatTimestamp,
    formatFilenameTimestamp,
    validateInput,
    deepClone,
    formatNumber,
    arrayBufferToHex,
    hexToArrayBuffer,
    debounce,
    throttle
};


```
