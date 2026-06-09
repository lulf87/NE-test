@echo off
chcp 65001 >nul
echo ==========================================
echo 中性电极温升测试仪 - 网页版
echo ==========================================
echo.

REM 检查Python是否安装
where python >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo 未检测到 Python
    echo.
    echo 请安装 Python 3 或使用其他方式启动服务器
    echo.
    echo 方法1: 使用 Python
    echo   1. 下载安装 Python 3.x
    echo   2. 重新运行此脚本
    echo.
    echo 方法2: 使用其他 HTTP 服务器
    echo   - IIS
    echo   - nginx
    echo   - Apache
    echo.
    pause
    exit /b 1
)

echo 检测到 Python
echo.
echo 正在启动服务器...
echo 访问地址: http://localhost:8000
echo.
echo 提示:
echo   - 按 Ctrl+C 停止服务器
echo   - 请使用 Chrome 或 Edge 浏览器访问
echo   - 确保串口设备已连接
echo.
echo ==========================================
echo.

REM 启动HTTP服务器
python -m http.server 8000

pause

