$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Speech
$speechText = [Console]::In.ReadToEnd()
if (-not $speechText.Trim() -or $speechText.Length -gt 600) { throw 'Invalid speech length' }
$speechSynth = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$speechMemory = [System.IO.MemoryStream]::new()
try {
    $chineseVoice = $speechSynth.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'zh-CN' } | Select-Object -First 1
    if (-not $chineseVoice) { throw 'Chinese voice is unavailable' }
    $speechSynth.SelectVoice($chineseVoice.VoiceInfo.Name)
    $speechSynth.Rate = -1
    $speechSynth.SetOutputToWaveStream($speechMemory)
    $speechSynth.Speak($speechText)
    $speechSynth.SetOutputToNull()
    [Console]::Out.Write([Convert]::ToBase64String($speechMemory.ToArray()))
} finally {
    $speechSynth.Dispose()
    $speechMemory.Dispose()
}
