$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$outDir = Join-Path $repoRoot '.local\mic-probe'
New-Item -ItemType Directory -Path $outDir -Force | Out-Null
$classes = Join-Path $outDir 'classes'
$dexDir = Join-Path $outDir 'dex'
New-Item -ItemType Directory -Path $classes,$dexDir -Force | Out-Null
$javaBin = 'D:\androidtool\jdk17\bin'
$buildTools = 'D:\androidtool\android-sdk\build-tools\34.0.0'
$androidJar = 'D:\androidtool\android-sdk\platforms\android-34\android.jar'
& (Join-Path $javaBin 'javac.exe') -encoding UTF-8 -source 8 -target 8 -classpath $androidJar -d $classes (Join-Path $PSScriptRoot 'ProbeActivity.java')
if($LASTEXITCODE -ne 0){throw 'Java compile failed'}
& (Join-Path $javaBin 'jar.exe') cf (Join-Path $outDir 'classes.jar') -C $classes .
if($LASTEXITCODE -ne 0){throw 'JAR creation failed'}
$env:JAVA_HOME = 'D:\androidtool\jdk17'
& (Join-Path $buildTools 'd8.bat') --min-api 24 --lib $androidJar --output $dexDir (Join-Path $outDir 'classes.jar')
if($LASTEXITCODE -ne 0){throw 'DEX creation failed'}
& (Join-Path $buildTools 'aapt.exe') package -f -M (Join-Path $PSScriptRoot 'AndroidManifest.xml') -I $androidJar -F (Join-Path $dexDir 'unsigned.apk')
if($LASTEXITCODE -ne 0){throw 'APK resource packaging failed'}
Push-Location $dexDir
try { & (Join-Path $buildTools 'aapt.exe') add unsigned.apk classes.dex; if($LASTEXITCODE -ne 0){throw 'DEX packaging failed'} } finally { Pop-Location }
& (Join-Path $buildTools 'zipalign.exe') -f 4 (Join-Path $dexDir 'unsigned.apk') (Join-Path $outDir 'aligned.apk')
if($LASTEXITCODE -ne 0){throw 'APK alignment failed'}
$keyFile = Join-Path $outDir 'probe-only.jks'
if(-not(Test-Path -LiteralPath $keyFile)){
  & (Join-Path $javaBin 'keytool.exe') -genkeypair -keystore $keyFile -alias probe -storepass probe-only -keypass probe-only -keyalg RSA -keysize 2048 -validity 30 -dname 'CN=Local microphone diagnostic'
  if($LASTEXITCODE -ne 0){throw 'Probe test key creation failed'}
}
& (Join-Path $buildTools 'apksigner.bat') sign --ks $keyFile --ks-key-alias probe --ks-pass pass:probe-only --key-pass pass:probe-only --out (Join-Path $outDir 'probe.apk') (Join-Path $outDir 'aligned.apk')
if($LASTEXITCODE -ne 0){throw 'Probe signing failed'}
& (Join-Path $buildTools 'apksigner.bat') verify (Join-Path $outDir 'probe.apk')
if($LASTEXITCODE -ne 0){throw 'Probe signature invalid'}
Write-Output 'Independent microphone probe APK built.'
