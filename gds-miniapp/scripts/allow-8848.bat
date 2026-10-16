@echo off
chcp 65001 >nul 2>&1
setlocal

:: ---------- 自提升为管理员 ----------
NET SESSION >nul 2>&1
if %errorLevel% neq 0 (
    echo 当前不是管理员，正在请求提权（请在点开的 UAC 窗口点「是」）...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

echo.
echo ===================================================
echo   耕读社 H5 演示 - 放行 8848 端口 (防火墙)
echo ===================================================
echo.

:: 先删旧规则避免重复，再添加
netsh advfirewall firewall delete rule name="GDS H5 Demo 8848" >nul 2>&1
netsh advfirewall firewall add rule name="GDS H5 Demo 8848" dir=in action=allow protocol=TCP localport=8848 profile=any

if "%errorlevel%"=="0" (
    echo.
    echo [OK] 已添加放行规则，手机可访问 http://192.168.1.5:8848
    echo       演示结束后想恢复，运行同目录下 deny-8848.bat 即可删除规则
) else (
    echo.
    echo [失败] 提权未成功，请手动右键本文件 -> 以管理员身份运行
)
echo.
pause
