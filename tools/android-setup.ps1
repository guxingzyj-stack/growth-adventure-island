# 一键安装安卓编译工具链（最小版：够跑 gradlew assembleDebug 出 APK）
#
# 装什么、装多大：
#   JDK 17            ~190 MB   （编译要用）
#   Android cmdline-tools ~148 MB（装 SDK 平台和构建工具用）
#   platform-tools    ~10 MB    （adb，真机调试用）
#   platforms;android-34 + build-tools;34.0.0  ~250 MB
#   Gradle 8.7        ~128 MB   （可以只临时用，装完生成 wrapper 后就不需要了）
#   合计约 700 MB～1 GB，不装 Android Studio（那个 3–4 GB）
#
# 用法：
#   powershell -ExecutionPolicy Bypass -File tools\android-setup.ps1
#   powershell -ExecutionPolicy Bypass -File tools\android-setup.ps1 -Root 'D:\androidtool'
#
# ⚠️ 这个文件必须存成 **UTF-8 带 BOM**（PowerShell 5.1 的老毛病）。
#
# 装完之后：
#   . D:\androidtool\env.ps1          （在 PowerShell 里加载环境变量）
#   cd 小学题库\android
#   gradle wrapper --gradle-version 8.7   （生成 gradlew，以后不用再装 Gradle）
#   gradlew assembleDebug              （出 APK）
#   APK 在 android\app\build\outputs\apk\debug\app-debug.apk

param(
  [string]$Root = 'D:\androidtool'
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # 不然下载时 PowerShell 会卡住算进度

$JDK_URL  = 'https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jdk/hotspot/normal/eclipse'
$SDK_URL  = 'https://dl.google.com/android/repository/commandlinetools-win-16111833_latest.zip'
$GRADLE_URL = 'https://services.gradle.org/distributions/gradle-8.7-bin.zip'

$JDK_HOME    = Join-Path $Root 'jdk17'
$SDK_HOME    = Join-Path $Root 'android-sdk'
$GRADLE_HOME = Join-Path $Root 'gradle-8.7'
$DL          = Join-Path $Root 'downloads'

New-Item -ItemType Directory -Force -Path $Root, $DL | Out-Null

function Step($msg) { Write-Output ''; Write-Output "▶ $msg" }

function Download-File($url, $dest) {
  if (Test-Path $dest) {
    $sz = [math]::Round((Get-Item $dest).Length / 1MB, 1)
    Write-Output "  已有 $dest（$sz MB），跳过下载"
    return
  }
  Write-Output "  下载 $url"
  Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing -TimeoutSec 1800
  Write-Output "  完成 $([math]::Round((Get-Item $dest).Length / 1MB, 1)) MB"
}

# ---------------- JDK ----------------
if (-not (Test-Path (Join-Path $JDK_HOME 'bin\java.exe'))) {
  Step '装 JDK 17'
  $zip = Join-Path $DL 'jdk17.zip'
  Download-File $JDK_URL $zip
  $tmp = Join-Path $Root 'jdk-tmp'
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  $inner = Get-ChildItem $tmp -Directory | Select-Object -First 1
  if (Test-Path $JDK_HOME) { Remove-Item $JDK_HOME -Recurse -Force }
  Move-Item $inner.FullName $JDK_HOME
  Remove-Item $tmp -Recurse -Force
} else { Step 'JDK 17 已装，跳过' }

# ---------------- Android SDK 命令行工具 ----------------
$CMDLIB = Join-Path $SDK_HOME 'cmdline-tools\latest\bin'
if (-not (Test-Path (Join-Path $CMDLIB 'sdkmanager.bat'))) {
  Step '装 Android cmdline-tools'
  $zip = Join-Path $DL 'cmdline-tools.zip'
  Download-File $SDK_URL $zip
  $tmp = Join-Path $Root 'cmdt-tmp'
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  $dest = Join-Path $SDK_HOME 'cmdline-tools\latest'
  if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
  New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
  Move-Item (Join-Path $tmp 'cmdline-tools') $dest
  Remove-Item $tmp -Recurse -Force
} else { Step 'cmdline-tools 已装，跳过' }

# ---------------- Gradle ----------------
if (-not (Test-Path (Join-Path $GRADLE_HOME 'bin\gradle.bat'))) {
  Step '装 Gradle 8.7'
  $zip = Join-Path $DL 'gradle-8.7-bin.zip'
  Download-File $GRADLE_URL $zip
  $tmp = Join-Path $Root 'gradle-tmp'
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  if (Test-Path $GRADLE_HOME) { Remove-Item $GRADLE_HOME -Recurse -Force }
  Move-Item (Join-Path $tmp 'gradle-8.7') $GRADLE_HOME
  Remove-Item $tmp -Recurse -Force
} else { Step 'Gradle 8.7 已装，跳过' }

# ---------------- 环境变量 ----------------
$envFile = Join-Path $Root 'env.ps1'
@"
# 加载这个文件就能用 JDK / Android SDK / Gradle
`$env:JAVA_HOME = '$JDK_HOME'
`$env:ANDROID_HOME = '$SDK_HOME'
`$env:ANDROID_SDK_ROOT = '$SDK_HOME'
`$env:PATH = "$JDK_HOME\bin;$SDK_HOME\platform-tools;$GRADLE_HOME\bin;`$env:PATH"
"@ | Set-Content -Path $envFile -Encoding UTF8
Step "环境变量脚本：$envFile"

$env:JAVA_HOME = $JDK_HOME
$env:ANDROID_HOME = $SDK_HOME
$env:ANDROID_SDK_ROOT = $SDK_HOME
$env:PATH = "$JDK_HOME\bin;$SDK_HOME\platform-tools;$GRADLE_HOME\bin;$env:PATH"

# ---------------- 装 SDK 组件 ----------------
Step '装 SDK 组件（platform-tools / android-34 / build-tools 34.0.0）'
# 新版 cmdline-tools 里 sdkmanager 已经废弃，改用 android CLI。
# 注意包名写法也变了：platforms;android-34 → platforms/android-34。
$android = Join-Path $CMDLIB 'android.exe'
if (Test-Path $android) {
  & $android "--sdk=$SDK_HOME" sdk install 'platforms/android-34' 'build-tools/34.0.0' 'platform-tools'
} else {
  # 老版 cmdline-tools 才走 sdkmanager
  $sdkm = Join-Path $CMDLIB 'sdkmanager.bat'
  (1..30 | ForEach-Object { 'y' }) | & $sdkm "--sdk_root=$SDK_HOME" --licenses | Out-Null
  & $sdkm "--sdk_root=$SDK_HOME" 'platform-tools' 'platforms;android-34' 'build-tools;34.0.0'
}

Step '装完了，检查一下'
& (Join-Path $JDK_HOME 'bin\java.exe') -version
if (Test-Path (Join-Path $SDK_HOME 'platforms\android-34')) { Write-Output '  ✓ android-34 已就位' }
if (Test-Path (Join-Path $SDK_HOME 'build-tools\34.0.0')) { Write-Output '  ✓ build-tools 34.0.0 已就位' }
if (Test-Path (Join-Path $SDK_HOME 'platform-tools\adb.exe')) { Write-Output '  ✓ adb 已就位' }

Write-Output ''
Write-Output '下一步：'
Write-Output "  . $envFile"
Write-Output '  cd 小学题库\android'
Write-Output '  gradle wrapper --gradle-version 8.7'
Write-Output '  gradlew assembleDebug'
