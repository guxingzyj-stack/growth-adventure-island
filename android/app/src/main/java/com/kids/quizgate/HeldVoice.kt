package com.kids.quizgate

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors

/** 前台按住说话：松开结束收音，识别在后台完成；取消与页面切换丢弃旧结果。 */
object HeldVoice {
    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()
    @Volatile private var generation = 0
    private var id = ""
    private var result = JSONObject().put("state", "idle")
    @Volatile private var recording = false
    @Volatile private var stream: VolcASR.Live? = null
    @Volatile private var batch: java.net.HttpURLConnection? = null
    @Volatile private var releasedAt = 0L
    @Volatile var capturing = false
        private set
    private class Memory : ByteArrayOutputStream() { fun erase() { buf.fill(0); reset() } }
    @Synchronized fun cancel() { generation++; recording = false; stream?.cancel(); batch?.disconnect();batch=null; capturing = false; result = JSONObject().put("state", "cancelled") }
    fun release() { android.util.Log.i("KBHold","release"); releasedAt=android.os.SystemClock.elapsedRealtime(); recording = false }
    @Synchronized fun poll(key: String): String = if(key == id) result.toString() else JSONObject().put("state", "cancelled").toString()
    @Synchronized internal fun diagnostic(): JSONObject = JSONObject().put("state",result.optString("state")).put("error",result.optString("error")).put("capturing",capturing).put("holding",HoldKeyRouter.holding)
    @Synchronized private fun publish(ticket: Int, value: JSONObject) { if(ticket == generation) result = value }
    @Synchronized fun start(ctx: Context, raw: String): String = try {
        require(HoldKeyRouter.holding) { "请按住确认键说完整的一句话，松手发送" }
        require(!capturing && !VoiceInput.manualCapturing) { "请先结束当前收音" }
        val input = JSONObject(raw); val child = input.getString("childId"); val question = input.getString("questionId")
        SpeechClient.validate(ctx, child, question)
        val cfg=AIConnection.speechSettings(ctx)
        if(ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            if(ctx is Activity) main.post { ctx.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 71) }
            throw IllegalStateException("首次使用请允许麦克风，授权后重新按住确认键说话")
        }
        SpeechPlayback.stop(); val ticket = ++generation
        id = UUID.randomUUID().toString(); val key = id; recording = true; capturing = true;releasedAt=0
        LocalAI.warm(ctx.applicationContext)
        result = JSONObject().put("state", "preparing")
        worker.execute {
            val audio = Memory(); val buffer = ShortArray(640); val encoded=ByteArray(1280); var mic: AudioRecord? = null;var recognition:VolcASR.Live?=null
            val manager = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            val focus = AudioManager.OnAudioFocusChangeListener { if(it < 0) cancel() }
            var focusHeld = false
            try {
                require(recording && ticket == generation) { "松手过快，请按住确认键说完整的一句话" }
                require(manager.requestAudioFocus(focus, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) { "麦克风正被其他助手使用，请稍后重试" }
                focusHeld = true
                val fixture = if(BuildConfig.APPLICATION_ID.endsWith(".logintest")) File(ctx.filesDir,"hold-test-pcm.raw").takeIf { it.exists() } else null
                val fake = fixture?.inputStream()?.use { AIConnection.limited(it,384000) }
                fixture?.delete()
                if(fake == null) {
                    if(ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) throw SecurityException("麦克风授权已失效")
                    val min = AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT)
                    mic = AudioRecord(MediaRecorder.AudioSource.MIC,16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,maxOf(4096,min*2))
                    require(mic.state == AudioRecord.STATE_INITIALIZED) { "设备没有开放可用麦克风" }
                    mic.startRecording(); require(mic.recordingState == AudioRecord.RECORDSTATE_RECORDING) { "麦克风被其他助手占用" }
                }
                val live=if(AIConnection.provider(cfg)=="volcengine") VolcASR.Live(cfg) else null;recognition=live
                synchronized(this){if(ticket!=generation){live?.cancel();return@execute};stream=live}
                android.util.Log.i("KBHold","capture_started; fixture="+(fake!=null)+"; recording="+recording)
                publish(ticket,JSONObject().put("state","recording"))
                val until = android.os.SystemClock.elapsedRealtime()+12000; var nextCheck = 0L; var offset=0
                try {
                    while(recording && ticket == generation && android.os.SystemClock.elapsedRealtime()<until && audio.size()<384000) {
                        if(fake != null) { require(fake.isNotEmpty() && fake.size%2==0); val n=minOf(6400,fake.size-offset);val part=fake.copyOfRange(offset,offset+n);try{audio.write(part);live?.write(part)}finally{part.fill(0)};offset=(offset+n)%fake.size;Thread.sleep(200) }
                        else {
                            val n=mic!!.read(buffer,0,minOf(buffer.size,(384000-audio.size())/2),AudioRecord.READ_NON_BLOCKING); require(n>=0) { "收音中断，请重新按住说话" }
                            if(n==0) Thread.sleep(15) else {for(i in 0 until n){encoded[i*2]=(buffer[i].toInt() and 255).toByte();encoded[i*2+1]=(buffer[i].toInt() shr 8).toByte()};audio.write(encoded,0,n*2);live?.write(encoded,n*2);encoded.fill(0)}
                            buffer.fill(0)
                        }
                        if(android.os.SystemClock.elapsedRealtime()>=nextCheck) { SpeechClient.validate(ctx,child,question); nextCheck=android.os.SystemClock.elapsedRealtime()+700 }
                    }
                } finally { fake?.fill(0); try { mic?.stop() } catch(_:Exception) {}; mic?.release(); mic=null; manager.abandonAudioFocus(focus); focusHeld=false }
                if(ticket != generation) return@execute
                android.util.Log.i("KBHold","capture_ended; bytes="+audio.size())
                require(audio.size()>=6400) { "没有听到完整的一句话，请按住确认键说话后再松手" }
                val samples=audio.toByteArray()
                val text=try{
                    var energy=0.0;for(i in samples.indices step 2){val value=((samples[i].toInt() and 255) or (samples[i+1].toInt() shl 8)).toShort().toDouble();energy+=value*value}
                    require(kotlin.math.sqrt(energy/(samples.size/2))>=49.0){"没有听清声音，请靠近麦克风再试"}
                    publish(ticket,JSONObject().put("state","recognizing"))
                    live?.finish()?:SpeechClient.recognizePcm(cfg,samples,{connection->synchronized(this){check(ticket==generation){"收音已取消"};batch=connection}},{ticket==generation})
                }finally{samples.fill(0);audio.erase()}
                SpeechClient.validate(ctx,child,question)
                val elapsed=if(releasedAt>0)android.os.SystemClock.elapsedRealtime()-releasedAt else 0
                android.util.Log.i("KBVoicePerf","asr_after_release_ms="+elapsed)
                synchronized(this) { if(ticket==generation) { capturing=false; result=JSONObject().put("state","done").put("text",text).put("afterReleaseMs",elapsed) } }
            } catch(e:Exception) { synchronized(this) { if(ticket==generation) { capturing=false; result=JSONObject().put("state","error").put("error",e.message?:"没有听清，请重新按住说话") } } }
            finally { buffer.fill(0);encoded.fill(0);audio.erase();recognition?.cancel();try { mic?.stop() } catch(_:Exception) {}; mic?.release(); if(focusHeld) manager.abandonAudioFocus(focus); synchronized(this) { if(ticket==generation) { recording=false; capturing=false;batch=null;if(stream===recognition)stream=null } } }
        }
        JSONObject().put("id",key).toString()
    } catch(e:Exception) { JSONObject().put("error",e.message?:"暂时无法收音").toString() }
}
