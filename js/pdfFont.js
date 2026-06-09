const FONT_FILE = 'NotoSansSC-Regular.ttf';
const FONT_NAME = 'NotoSansSC';
const FONT_URL = './assets/fonts/NotoSansSC-Regular.ttf';

let cachedFontBase64 = null;

function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    let binary = '';

    for (let i = 0; i < bytes.length; i += chunkSize) {
        const chunk = bytes.subarray(i, i + chunkSize);
        binary += String.fromCharCode(...chunk);
    }

    return btoa(binary);
}

async function loadChineseFontBase64() {
    if (cachedFontBase64) return cachedFontBase64;

    const response = await fetch(FONT_URL);
    if (!response.ok) {
        throw new Error('中文字体文件不存在，请放置 assets/fonts/NotoSansSC-Regular.ttf');
    }

    const buffer = await response.arrayBuffer();
    cachedFontBase64 = arrayBufferToBase64(buffer);
    return cachedFontBase64;
}

export async function registerChineseFont(doc) {
    const base64 = await loadChineseFontBase64();

    doc.addFileToVFS(FONT_FILE, base64);
    doc.addFont(FONT_FILE, FONT_NAME, 'normal');
    doc.setFont(FONT_NAME, 'normal');

    return FONT_NAME;
}

export { FONT_FILE, FONT_NAME, FONT_URL };
