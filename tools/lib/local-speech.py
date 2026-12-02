"""仅在电脑内存中识别 16kHz 单声道 PCM；不写录音，不下载模型。"""
import base64
import json
import os
import sys

os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
import numpy as np
from faster_whisper import WhisperModel

sys.stdin.reconfigure(encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")
model = None


def simplified(text):
    if os.name != "nt":
        return text
    try:
        import ctypes
        mapper = ctypes.WinDLL("kernel32", use_last_error=True).LCMapStringEx
        mapper.argtypes = [ctypes.c_wchar_p, ctypes.c_uint, ctypes.c_wchar_p, ctypes.c_int,
                           ctypes.c_wchar_p, ctypes.c_int, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_longlong]
        output = ctypes.create_unicode_buffer(len(text) * 2 + 2)
        if mapper("zh-CN", 0x02000000, text, -1, output, len(output), None, None, 0):
            return output.value
    except Exception:
        pass
    return text


def recognize(value):
    global model
    raw = base64.b64decode(value.get("pcm", ""), validate=True)
    if not 6400 <= len(raw) <= 16000 * 2 * 12 or len(raw) % 2:
        raise ValueError("请说一小段话，最长12秒")
    audio = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    if float(np.sqrt(np.mean(audio * audio))) < 0.0015:
        raise ValueError("没有听清声音，请靠近可用的麦克风重试")
    if model is None:
        model = WhisperModel(os.environ.get("KB_WHISPER_MODEL", "small"), device="cpu",
                             compute_type="int8", cpu_threads=4, num_workers=1, local_files_only=True)
    segments, _ = model.transcribe(audio, language="zh", beam_size=5, temperature=0,
                                  vad_filter=True, condition_on_previous_text=False,
                                  initial_prompt="这是一段简体中文的学习提问，可能提到题目、讲解、提示、思路、精灵、单位。",
                                  vad_parameters={"min_silence_duration_ms": 350})
    text = "".join(s.text for s in segments if s.no_speech_prob < 0.6 and s.avg_logprob > -1.2).strip()
    audio.fill(0)
    if not text:
        raise ValueError("没有听清这句话，请再说一次，或使用文字追问")
    return {"text": simplified(text)[:160], "engine": "faster-whisper-local", "audioSaved": False}


for line in sys.stdin:
    value = {}
    try:
        value = json.loads(line)
        result = recognize(value)
        packet = {"id": value.get("id"), **result}
    except Exception as error:
        # 不输出录音、转写全文或内部路径。
        message = str(error) if isinstance(error, ValueError) else "本机语音识别暂不可用，请检查离线模型及运行环境"
        packet = {"id": locals().get("value", {}).get("id"), "error": message[:160]}
    print(json.dumps(packet, ensure_ascii=False), flush=True)
    value.pop("pcm", None)
    line = ""
