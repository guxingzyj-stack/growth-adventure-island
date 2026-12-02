package com.kids.quizgate

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.BitmapFactory
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.AudioManager
import android.os.Bundle
import android.os.Handler
import android.util.Base64
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.ImageView
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.Arrays

/** 必须显式点击开始；前台最长12秒收音，切走即取消，不写录音文件。 */
class VoiceInputActivity : Activity() {
    private lateinit var title: TextView; private lateinit var note: TextView; private lateinit var start: Button; private lateinit var end: Button
    private val main = Handler(android.os.Looper.getMainLooper())
    private var key = ""; @Volatile private var phase = "idle"
    @Volatile private var running = false
    @Volatile private var cancelled = false
    @Volatile private var recorder: AudioRecord? = null
    private var audioManager: AudioManager? = null
    private var permissionRequest = false
    private val audioFocus = AudioManager.OnAudioFocusChangeListener { change -> if(change < 0 && phase == "recording") runOnUiThread { cancelInput(); finish() } }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); applyFullscreen(); key = intent.getStringExtra("voiceId") ?: ""
        try { VoiceInput.context(key) } catch(e: Exception) { finish(); return }
        VoiceInput.attach(this)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setPadding(48, 24, 48, 24); setBackgroundColor(Color.rgb(255, 249, 235)) }
        val mascot = ImageView(this).apply {
            contentDescription = "星芽精灵"; scaleType = ImageView.ScaleType.FIT_CENTER
            assets.open("www/assets/adventure/guide-spirit-xingya-v1.png").use {
                setImageBitmap(BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = 4 }))
            }
        }
        val mascotSize = NativeUI.dp(this, if(resources.configuration.screenHeightDp < 500) 56 else 80)
        root.addView(mascot, LinearLayout.LayoutParams(mascotSize, mascotSize))
        title = TextView(this).apply { text = "和星芽说话"; textSize = 29f; gravity = Gravity.CENTER; setTextColor(Color.rgb(23, 51, 72)) }; root.addView(title)
        note = TextView(this).apply { text = "按确认开始，最多说12秒。\n录音直接发给语音服务识别，电视不保存。\n识别后先核对，再发送给精灵。"; textSize = 20f; gravity = Gravity.CENTER; setPadding(0, 20, 0, 20) }; root.addView(note)
        start = NativeUI.button(this, "开始说话").apply { textSize = 22f }; root.addView(start)
        end = NativeUI.button(this, "说完了").apply { textSize = 22f; isEnabled = false }; root.addView(end)
        val cancel = NativeUI.button(this, "取消，返回题目").apply { textSize = 22f }; root.addView(cancel)
        setContentView(root); start.requestFocus()
        start.setOnClickListener {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { permissionRequest = true; requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 7) }
            else begin()
        }
        end.setOnClickListener { running = false }
        cancel.setOnClickListener { cancelInput(); finish() }
    }
    override fun onRequestPermissionsResult(request: Int, permissions: Array<out String>, grants: IntArray) {
        super.onRequestPermissionsResult(request, permissions, grants)
        permissionRequest = false
        if (request == 7 && grants.firstOrNull() == PackageManager.PERMISSION_GRANTED) begin()
        else note.text = "没有麦克风授权，仍可返回精灵使用文字追问。"
    }
    private fun begin() {
        if (phase != "idle") return
        try { val (child, q) = VoiceInput.context(key); SpeechClient.validate(this, child, q) }
        catch(e: Exception) { note.text = e.message; return }
        val manager = getSystemService(AUDIO_SERVICE) as AudioManager
        if(manager.requestAudioFocus(audioFocus, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
            note.text = "请先关闭其他语音助手，再开始说话。"; return
        }
        audioManager = manager
        phase = "recording"; running = true; start.isEnabled = false; end.isEnabled = true; end.requestFocus()
        title.text = "正在听，请说话…"; note.text = "说完按确认；切换到其他应用会取消收音。"
        VoiceInput.update(key, JSONObject().put("state", "recording"))
        Thread({
            val audio = ByteArrayOutputStream(384000); val buffer = ShortArray(640)
            var pcm = ByteArray(0)
            try {
                val (child, q) = VoiceInput.context(key)
                val min = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
                    throw SecurityException("麦克风授权已失效，可返回使用文字追问")
                val mic = AudioRecord(MediaRecorder.AudioSource.MIC, 16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(4096, min * 2))
                android.util.Log.i("KBVoice", "recorder_created")
                recorder = mic; require(mic.state == AudioRecord.STATE_INITIALIZED) { "设备没有开放可用麦克风" }
                mic.startRecording(); require(mic.recordingState == AudioRecord.RECORDSTATE_RECORDING) { "麦克风被其他语音助手占用，请关闭后重试" }
                android.util.Log.i("KBVoice", "recorder_started")
                val deadline = System.currentTimeMillis() + 12000; var nextCheck = 0L
                while (running && !cancelled && System.currentTimeMillis() < deadline && audio.size() < 384000) {
                    val n = mic.read(buffer, 0, buffer.size, AudioRecord.READ_NON_BLOCKING)
                    require(n >= 0) { "收音中断，请重新说话" }
                    if (n == 0) Thread.sleep(15)
                    else for (i in 0 until n) { audio.write(buffer[i].toInt() and 255); audio.write((buffer[i].toInt() shr 8) and 255) }
                    Arrays.fill(buffer, 0.toShort())
                    if (System.currentTimeMillis() >= nextCheck) {
                        VoiceInput.context(key); SpeechClient.validate(this, child, q); nextCheck = System.currentTimeMillis() + 700
                        val left = maxOf(0, (deadline - System.currentTimeMillis() + 999) / 1000)
                        main.post { if (phase == "recording") title.text = "正在听，还剩${left}秒" }
                    }
                }
                val routed = mic.routedDevice
                android.util.Log.i("KBVoice", "stopping_recorder; samples=" + audio.size() / 2)
                val inputDevice = JSONObject().put("type", routed?.type ?: 0).put("name", routed?.productName?.toString() ?: "未识别")
                try { mic.stop() } catch(_: Exception) {} finally { mic.release(); recorder = null }
                android.util.Log.i("KBVoice", "recorder_released")
                if (cancelled) return@Thread
                require(audio.size() >= 6400) { "没有听到完整的一句话，请重试" }
                pcm = audio.toByteArray(); audio.reset(); phase = "recognizing"
                VoiceInput.update(key, JSONObject().put("state", "recognizing"))
                main.post { title.text = "精灵正在听懂这句话…"; end.isEnabled = false }
                val reply = SpeechClient.request(this, "/api/speech/recognize", JSONObject().put("childId", child).put("questionId", q).put("inputDevice", inputDevice).put("pcm", Base64.encodeToString(pcm, Base64.NO_WRAP)))
                if (!cancelled) { VoiceInput.update(key, JSONObject().put("state", "done").put("text", reply.getString("text"))); phase = "done"; main.post { finish() } }
            } catch(e: Exception) {
                if (!cancelled) { phase = "error"; VoiceInput.update(key, JSONObject().put("state", "error").put("error", e.message ?: "没有听清，请使用文字追问")); main.post { title.text = "这次没有听清"; note.text = e.message ?: "请返回精灵，使用文字追问。"; end.isEnabled = false; start.text = "返回后重新说"; start.isEnabled = true; start.setOnClickListener { finish() }; start.requestFocus() } }
            } finally {
                running = false; Arrays.fill(buffer, 0.toShort()); Arrays.fill(pcm, 0.toByte()); audio.reset()
                try { recorder?.stop() } catch(_: Exception) {}; recorder?.release(); recorder = null
            }
        }, "sprite-voice-input").start()
    }
    private fun cancelInput() { cancelled = true; running = false; VoiceInput.cancel(); try { recorder?.stop() } catch(_: Exception) {} }
    internal fun finishFromCancellation() { cancelled = true; running = false; try { recorder?.stop() } catch(_: Exception) {}; if(!isFinishing) finish() }
    override fun onResume() { super.onResume(); GateService.appInForeground = true; GateService.live?.setOurAppForeground(true) }
    override fun onWindowFocusChanged(hasFocus: Boolean) { super.onWindowFocusChanged(hasFocus); if(hasFocus && phase == "idle") start.requestFocus() }
    private fun releaseAudioFocus() { audioManager?.abandonAudioFocus(audioFocus); audioManager = null }
    override fun onPause() { if (phase == "recording" || phase == "recognizing" || phase == "idle" && !permissionRequest) cancelInput(); releaseAudioFocus(); GateService.appInForeground = false; GateService.live?.setOurAppForeground(false); super.onPause() }
    @Deprecated("Legacy TV back") override fun onBackPressed() { cancelInput(); finish() }
    override fun onDestroy() { VoiceInput.detach(this); if (phase != "done" && phase != "error") cancelInput(); releaseAudioFocus(); main.removeCallbacksAndMessages(null); super.onDestroy() }
}
