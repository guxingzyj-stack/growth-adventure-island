# Gradle's Windows test worker fails to resolve this project's Chinese path.
# Compile with Gradle, then run the same JUnit classes directly with Java.
$ErrorActionPreference='Stop'
$repoRoot=Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $repoRoot
try {
  if (-not $env:JAVA_HOME) { $env:JAVA_HOME='D:\androidtool\jdk17' }
  if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME='D:\androidtool\android-sdk' }
  & .\android\gradlew.bat -p android :app:compileDebugUnitTestKotlin --console=plain
  if ($LASTEXITCODE -ne 0) { throw '测试编译失败' }
  $gradleRoot=Join-Path $env:USERPROFILE '.gradle\caches\modules-2\files-2.1'
  $studyJars=@(rg --files $gradleRoot | Where-Object { $_ -match '(junit-4.13.2|hamcrest-core-1.3|json-20240303|kotlin-stdlib-1.9.24)\.jar$' })
  if ($studyJars.Count -ne 4) { throw '未找到完整的单元测试依赖' }
  $studyCp=(@((Resolve-Path android/app/build/tmp/kotlin-classes/debugUnitTest).Path,(Resolve-Path android/app/build/tmp/kotlin-classes/debug).Path,(Resolve-Path android/app/build/intermediates/javac/debug/compileDebugJavaWithJavac/classes).Path)+$studyJars) -join ';'
  & (Join-Path $env:JAVA_HOME 'bin\java.exe') '-Dfile.encoding=UTF-8' -cp $studyCp org.junit.runner.JUnitCore com.kids.quizgate.StudyModelTest
  if ($LASTEXITCODE -ne 0) { throw '自动计划单元测试失败' }
} finally { Pop-Location }
