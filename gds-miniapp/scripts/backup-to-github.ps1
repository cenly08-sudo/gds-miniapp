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
$projectRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
Set-Location $projectRoot

# 关键：用 WorkBuddy 自带 PortableGit
$gitExe = 'C:\Users\Lenovo\.workbuddy\binaries\PortableGit\versions\1.2.0\mingw64\bin\git.exe'
if (-not (Test-Path $gitExe)) { throw "找不到 git.exe: $gitExe" }

Write-Host "==> 备份目录: $projectRoot" -ForegroundColor Cyan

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
$logPath = Join-Path $projectRoot '.workbuddy\push-backup.log'
$null = New-Item -ItemType Directory -Path (Split-Path $logPath) -Force
$output = & $gitExe push origin main 2>&1
$output | ForEach-Object { Write-Host "  $_" }
$output | Out-File -FilePath $logPath -Append -Encoding utf8
Add-Content -Path $logPath -Value ("--- {0} ---" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))

if ($LASTEXITCODE -ne 0) {
    Write-Host "==> ❌ 推送失败，详见 $logPath" -ForegroundColor Red
    exit 1
}

# 5) 最终状态
$statusShort = & $gitExe status -sb | Select-Object -First 1
Write-Host ""
Write-Host "==> ✅ 备份完成" -ForegroundColor Green
Write-Host "    $statusShort"
