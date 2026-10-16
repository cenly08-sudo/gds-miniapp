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
echo   耕读社 H5 演示 - 删除 8848 放行规则 (恢复)
echo ===================================================
echo.

netsh advfirewall firewall delete rule name="GDS H5 Demo 8848"

if "%errorlevel%"=="0" (
    echo.
    echo [OK] 已删除放行规则，8848 端口恢复防火墙保护
) else (
    echo.
    echo [提示] 规则可能不存在（本来就没添加），无需处理
)
echo.
pause
