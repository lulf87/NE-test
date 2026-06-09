#!/bin/bash

# 中性电极温升测试仪 - 网页版启动脚本

echo "=========================================="
echo "中性电极温升测试仪 - 网页版"
echo "=========================================="
echo ""

# 检查Python是否安装
if command -v python3 &> /dev/null; then
    echo "✅ 检测到 Python3"
    echo ""
    echo "正在启动服务器..."
    echo "访问地址: http://localhost:8000"
    echo ""
    echo "提示:"
    echo "  - 按 Ctrl+C 停止服务器"
    echo "  - 请使用 Chrome 或 Edge 浏览器访问"
    echo "  - 确保串口设备已连接"
    echo ""
    echo "=========================================="
    echo ""
    
    # 启动HTTP服务器
    python3 -m http.server 8000
else
    echo "❌ 未检测到 Python3"
    echo ""
    echo "请安装 Python 3 或使用其他方式启动服务器"
    echo ""
    echo "方法1: 使用 npm"
    echo "  cd web-standalone"
    echo "  npm install"
    echo "  npm start"
    echo ""
    echo "方法2: 使用其他HTTP服务器"
    echo "  - nginx"
    echo "  - Apache"
    echo "  - IIS"
    echo ""
    exit 1
fi
