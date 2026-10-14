# 耕读社工程 → GitHub 一键备份
#
# 用法（在工程根目录 gds-miniapp/ 下）：
#   powershell -ExecutionPolicy Bypass -File scripts/backup-to-github.ps1
#
# 行为：
#   1. 检查 dist/build/mp-weixin 产物（如缺失则警告，但不强阻）
#   2. 暂存并提交所有未推送修改（自动带时间戳 commit message）
#   3. 推送 origin/main
#   4. 输出最终 ahead/behind 状态
#
# 关键：用 WorkBuddy PortableGit 避开 Hermes git 的 credential-helper-selector 假死坑。

$ErrorActionPreference = 'Stop'
# 工作区根（gds-miniapp 的 git 仓库 = 上级目录）
# 用 $MyInvocation 兼容 inline -Command 与 -File 两种调用模式
$scriptPath = $MyInvocation.MyCommand.Path
if (-not $scriptPath) { $scriptPath = $PSCommandPath }
if (-not $scriptPath) {
    # inline -Command 模式：脚本被拷贝到临时位置运行，$PSCommandPath 不可靠
    # 退而求其次：用当前进程的 cwd 推断
    $scriptPath = (Get-Location).Path + '\gds-miniapp\scripts\backup-to-github.ps1'
    Write-Warning "无法定位脚本路径，回退到推断位置: $scriptPath"
}
$scriptDir = Split-Path -Parent $scriptPath
$projectRoot = Resolve-Path (Join-Path $scriptDir '..\..')
Set-Location $projectRoot

# 关键：用 WorkBuddy 自带 PortableGit
$gitExe = 'C:\Users\Lenovo\.workbuddy\binaries\PortableGit\versions\1.2.0\mingw64\bin\git.exe'
if (-not (Test-Path $gitExe)) { throw "找不到 git.exe: $gitExe" }

Write-Host "==> 备份仓库根: $projectRoot" -ForegroundColor Cyan

# 调试日志：兼容 inline 模式看不到 stdout 的情况
$diagPath = Join-Path $projectRoot 'gds-miniapp/.workbuddy/backup-run.log'
$diagDir = Split-Path -Parent $diagPath
if (-not (Test-Path $diagDir)) { New-Item -ItemType Directory -Path $diagDir -Force | Out-Null }
"[$([DateTime]::Now.ToString('HH:mm:ss'))] scriptPath=$scriptPath" | Out-File -FilePath $diagPath -Append
"[$([DateTime]::Now.ToString('HH:mm:ss'))] projectRoot=$projectRoot" | Out-File -FilePath $diagPath -Append

# 1) 检查产物（警告，不阻断）
$distPath = Join-Path $projectRoot 'dist\build\mp-weixin'
if (Test-Path $distPath) {
    $size = (Get-ChildItem -Path $distPath -Recurse -File -ErrorAction SilentlyContinue |
             Measure-Object -Property Length -Sum).Sum / 1KB
    Write-Host ("==> 构建产物存在: dist\build\mp-weixin (总计 {0:N0} KB)" -f $size) -ForegroundColor Green
} else {
    Write-Warning "dist\build\mp-weixin 不存在，建议先跑 npm run build:mp-weixin"
}

# 2) 状态检查
$status = & $gitExe status --porcelain
if (-not $status) {
    $ahead = (& $gitExe rev-list --count origin/main..HEAD)
    if ($ahead -eq 0) {
        Write-Host "==> 无新修改，本地已与 origin/main 同步" -ForegroundColor Green
        exit 0
    } else {
        Write-Host "==> 工作区干净，但本地领先 origin/main $ahead 个 commit（之前未推送）" -ForegroundColor Yellow
    }
} else {
    Write-Host "==> 待提交修改:" -ForegroundColor Yellow
    Write-Host $status
}

# 3) 暂存 + 提交
& $gitExe add -A
$ts = Get-Date -Format 'yyyy-MM-dd HH:mm'
$msg = "backup: 自动备份 @ $ts"
Write-Host "==> 提交: $msg" -ForegroundColor Cyan
& $gitExe commit -m $msg 2>&1 | ForEach-Object { Write-Host "  $_" }

# 4) 推送
Write-Host "==> 推送到 origin/main ..." -ForegroundColor Cyan
$logPath = Join-Path $projectRoot 'gds-miniapp/.workbuddy/push-backup.log'
$logDir = Split-Path -Parent $logPath
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
$pushOutput = & $gitExe push origin main 2>&1
$pushOutput | ForEach-Object { Write-Host "  $_" }
$logLine = "[$([DateTime]::Now.ToString('yyyy-MM-dd HH:mm:ss'))] exit=$LASTEXITCODE"
$pushOutput | Out-File -FilePath $logPath -Append -Encoding utf8
Add-Content -Path $logPath -Value $logLine

if ($LASTEXITCODE -ne 0) {
    Write-Host "==> ❌ 推送失败，详见 $logPath" -ForegroundColor Red
    exit 1
}

# 5) 最终状态
$statusShort = & $gitExe status -sb | Select-Object -First 1
Write-Host ""
Write-Host "==> ✅ 备份完成" -ForegroundColor Green
Write-Host "    $statusShort"
