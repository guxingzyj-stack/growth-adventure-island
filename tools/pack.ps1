# 打包成 zip：PowerShell 5.1 + .NET ZipArchive
#
# 为什么单独写一个脚本：
#   上次打包出过事故——所有文件被拍平在根目录，解压后 index.html 找不到 js/app.js，
#   而且每个题库分片重复了 4 份。这个脚本保证：
#     · 压缩包里保留「小学知识题库/」这一层目录结构
#     · 每个文件只出现一次
#     · 排除清单固定写在这里，不会漏
#
# 用法（在任意目录执行都行）：
#   powershell -ExecutionPolicy Bypass -File tools\pack.ps1
#   powershell -ExecutionPolicy Bypass -File tools\pack.ps1 -OutDir 'D:\某个目录'
#
# ⚠️ 这个文件必须存成 **UTF-8 带 BOM**。
#    PowerShell 5.1 读没有 BOM 的 .ps1 会按 ANSI 解码，中文变成乱码 → 语法报错。
#    （用记事本「另存为 → UTF-8」或 VSCode 选「UTF-8 with BOM」都行。）

param(
  [string]$OutDir = ''
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot          # 小学题库/
$canonicalDir = Join-Path $root '交付文件\源码备份'
New-Item -ItemType Directory -Force -Path $canonicalDir | Out-Null
$zipPath = Join-Path $canonicalDir '小学知识题库.zip'
$exportZipPath = if ($OutDir) { [System.IO.Path]::GetFullPath((Join-Path $OutDir '小学知识题库.zip')) } else { $null }

# 不进包的东西：临时状态、体检报告、反馈投递口、同步备份、构建产物
$excludeDirs = @(
  '交付文件',
  'docs\reports',
  'inbox',
  'android\app\src\main\assets\.www-bak',
  'android\.gradle',
  'android\build',
  'android\app\build',
  'android\settings-bridge\build',
  'node_modules',
  '.local',
  '.git'
)
$excludeFiles = @('.tv-server-state.json', 'tools\.kb-token', 'android\dist\看片做题闸门-debug.apk')

function Test-Excluded([string]$rel) {
  if ($rel -match '(^|\\)\.env($|\.)') { return $true }
  foreach ($d in $excludeDirs) {
    if ($rel -eq $d -or $rel.StartsWith($d + '\')) { return $true }
  }
  foreach ($f in $excludeFiles) {
    if ($rel -eq $f) { return $true }
  }
  return $false
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

if (Test-Path $zipPath) { Remove-Item $zipPath -Force }

$files = Get-ChildItem -Recurse -File -Force $root | Where-Object {
  $rel = $_.FullName.Substring($root.Length + 1)
  -not (Test-Excluded $rel) -and ($null -eq $exportZipPath -or -not $_.FullName.Equals($exportZipPath, [System.StringComparison]::OrdinalIgnoreCase))
}

$fs = [System.IO.File]::Open($zipPath, [System.IO.FileMode]::Create)
try {
  $zip = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($f in $files) {
      $rel = $f.FullName.Substring($root.Length + 1) -replace '\\', '/'
      $name = '小学知识题库/' + $rel
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $name, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
  } finally { $zip.Dispose() }
} finally { $fs.Dispose() }

# 打包完自己检查一遍：目录结构对不对、有没有拍平、有没有重复
$z = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
try {
  $names = $z.Entries | ForEach-Object { $_.FullName }
  $bad = $names | Where-Object { $_ -notlike '小学知识题库/*' }
  $dup = $names | Group-Object | Where-Object { $_.Count -gt 1 }
  $size = [math]::Round((Get-Item $zipPath).Length / 1MB, 2)
  Write-Output ''
  Write-Output "打包完成：$zipPath"
  Write-Output "  条目数 $($names.Count)    大小 $size MB"
  if ($bad) {
    Write-Output "  ✗ 有 $((($bad | Measure-Object).Count)) 个条目不在「小学知识题库/」目录下"
    $bad | Select-Object -First 5 | ForEach-Object { Write-Output "    $_" }
    exit 1
  }
  if ($dup) {
    Write-Output "  ✗ 有重复条目"
    $dup | Select-Object -First 5 | ForEach-Object { Write-Output "    $($_.Name) x$($_.Count)" }
    exit 1
  }
  Write-Output "  ✓ 目录结构正确（保留「小学知识题库/」这层）"
  Write-Output "  ✓ 没有重复条目"
} finally { $z.Dispose() }

$gradle = [IO.File]::ReadAllText((Join-Path $root 'android\app\build.gradle'))
$version = [regex]::Match($gradle, 'versionName\s+"([0-9.]+)"').Groups[1].Value
if (!$version) { throw '源码备份缺少版本号' }
$versionedZip = Join-Path $canonicalDir "成长冒险岛-$version-源码.zip"
Copy-Item -LiteralPath $zipPath -Destination $versionedZip -Force
Write-Output "版本源码备份：$versionedZip"

if ($exportZipPath -and -not $exportZipPath.Equals([System.IO.Path]::GetFullPath($zipPath), [System.StringComparison]::OrdinalIgnoreCase)) {
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $exportZipPath) | Out-Null
  Copy-Item -LiteralPath $zipPath -Destination $exportZipPath -Force
  Write-Output "额外导出副本：$exportZipPath"
}
