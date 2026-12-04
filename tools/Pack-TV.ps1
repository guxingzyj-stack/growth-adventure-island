param([string]$OutDir = '')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$currentDir = Join-Path $root '交付文件\当前版本'
New-Item -ItemType Directory -Force -Path $currentDir | Out-Null
$versionMatch = [regex]::Match([System.IO.File]::ReadAllText((Join-Path $root 'android\app\build.gradle')), 'versionName\s+"([0-9.]+)"')
if (-not $versionMatch.Success) { throw '无法读取程序版本，未打包' }
$releaseVersion = $versionMatch.Groups[1].Value
$apkName = "成长冒险岛-v$releaseVersion.apk"
$zipName = "成长冒险岛-$releaseVersion-电视部署包.zip"
$zipPath = Join-Path $currentDir $zipName
$items = @(
  @{ Source = "android\dist\$apkName"; Name = $apkName },
  @{ Source = 'docs\电视安装说明.html'; Name = '安装说明.html' },
  @{ Source = 'android\dist\版本与校验.txt'; Name = '版本与校验.txt' }
)
foreach ($item in $items) {
  if (-not (Test-Path -LiteralPath (Join-Path $root $item.Source) -PathType Leaf)) { throw "缺少部署文件：$($item.Source)" }
}
$metadata = [IO.File]::ReadAllText((Join-Path $root $items[2].Source))
$apkHash = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $root $items[0].Source)).Hash
$buildCode = [regex]::Match([IO.File]::ReadAllText((Join-Path $root 'android\app\build.gradle')), 'versionCode\s+(\d+)').Groups[1].Value
$tag = "$releaseVersion（$buildCode）"
if (!$metadata.Contains($tag) -or $metadata -notmatch "(?im)^SHA256:\s*$apkHash\s*$") {
  throw 'APK 校验值或版本与当前构建不符，请重新核对安装包。'
}
if (!([IO.File]::ReadAllText((Join-Path $root $items[1].Source))).Contains($tag)) {
  throw '安装说明尚未更新到当前构建。'
}
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
$stream = [System.IO.File]::Open($zipPath, [System.IO.FileMode]::CreateNew)
try {
  $archive = New-Object System.IO.Compression.ZipArchive($stream, [System.IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($item in $items) {
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $root $item.Source), $item.Name, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
  } finally { $archive.Dispose() }
} finally { $stream.Dispose() }
foreach ($item in $items) {
  Copy-Item -LiteralPath (Join-Path $root $item.Source) -Destination (Join-Path $currentDir $item.Name) -Force
}
if ($OutDir) {
  $exportDir = [System.IO.Path]::GetFullPath($OutDir)
  if (-not $exportDir.Equals([System.IO.Path]::GetFullPath($currentDir), [System.StringComparison]::OrdinalIgnoreCase)) {
    New-Item -ItemType Directory -Force -Path $exportDir | Out-Null
    foreach ($name in @($zipName) + @($items | ForEach-Object { $_.Name })) {
      Copy-Item -LiteralPath (Join-Path $currentDir $name) -Destination (Join-Path $exportDir $name) -Force
    }
    Write-Output "额外导出副本：$exportDir"
  }
}
Write-Output "电视部署包已生成：$zipPath"
Write-Output '只包含主应用、安装说明和版本校验；不含创维专用组件或任何设备凭据。'
