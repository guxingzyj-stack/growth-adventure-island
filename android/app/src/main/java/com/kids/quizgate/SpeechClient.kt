package com.kids.quizgate

import android.content.Context
import android.util.Base64
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.UUID

/** 电视直连所选语音服务。音频仅在内存中处理。 */
object SpeechClient {
    private class Memory : ByteArrayOutputStream() { fun erase() { buf.fill(0); reset() } }
    fun validate(ctx: Context, child: String, question: String) {
        Tutor.context(ctx, child, question)
        require(Kv.readCfg(Prefs.tv(ctx), child).getJSONObject("gate").optBoolean("tutorVoiceEnabled", false)) { "家长尚未开启语音问答" }
        require(AIConnection.speechReady(ctx)) { "语音服务待配置，请先使用文字讲解" }
    }
    fun request(ctx: Context, route: String, body: JSONObject, maxReply: Int = 16384): JSONObject {
        val child = body.getString("childId"); val question = body.getString("questionId")
        validate(ctx, child, question)
        val cfg = AIConnection.speechSettings(ctx)
        val reply = when (route) {
            "/api/speech/synthesize" -> {
                val bytes = synthesize(cfg, body.getString("text"), minOf(6 * 1024 * 1024, maxReply * 3 / 4))
                try { JSONObject().put("wav", Base64.encodeToString(bytes, Base64.NO_WRAP)) } finally { bytes.fill(0) }
            }
            "/api/speech/recognize" -> JSONObject().put("text", recognize(cfg, body.getString("pcm")))
            else -> throw IllegalArgumentException("语音请求无效")
        }
        validate(ctx, child, question)
        return reply.put("engine", "television-"+AIConnection.provider(cfg)).put("audioSaved", false)
    }
    /** 主管理员主动验证：合成固定短句后回送识别，不启动麦克风或播放。 */
    fun test(ctx: Context): JSONObject {
        val cfg = AIConnection.speechSettings(ctx)
        val provider=AIConnection.provider(cfg)
        val ttsKey=AIConnection.verifiedKey(provider,"tts");val asrKey=AIConnection.verifiedKey(provider,"asr")
        Prefs.app(ctx).edit().remove(ttsKey).remove(asrKey).apply()
        val bytes = synthesize(cfg, "你好，我是星芽学习精灵。", 1024044)
        Prefs.app(ctx).edit().putBoolean(ttsKey, true).apply()
        val text = try {
            if(provider=="deepseek") DeepSeekSpeech.recognizeWave(cfg,bytes) else {
                val pcm=bytes.copyOfRange(44,bytes.size)
                try{recognize(cfg,Base64.encodeToString(pcm,Base64.NO_WRAP))}finally{pcm.fill(0)}
            }
        } finally { bytes.fill(0) }
        Prefs.app(ctx).edit().putBoolean(asrKey, true).apply()
        return JSONObject().put("message", (if(provider=="deepseek") "DeepSeek" else "豆包")+"朗读与识别接口已验证；请在电视上继续验证实际声音和麦克风。")
            .put("results", org.json.JSONArray()).put("ttsVerified", true).put("asrVerified", true).put("recognizedText", text)
    }
    private fun open(cfg: JSONObject, path: String, resource: String, body: JSONObject, opened:(HttpURLConnection)->Unit={}): HttpURLConnection {
        val secret = cfg.optString("volcSpeechKey")
        require(secret.isNotBlank()) { "请由主管理员配置豆包语音新版控制台 API Key" }
        val connection = URL(AIConnection.speechUrl(cfg, path)).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"; connection.connectTimeout = 8000; connection.readTimeout = 45000
            connection.instanceFollowRedirects = false; connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            connection.setRequestProperty("X-Api-Key", secret)
            connection.setRequestProperty("X-Api-Resource-Id", resource)
            connection.setRequestProperty("X-Api-Request-Id", UUID.randomUUID().toString())
            opened(connection)
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            require(code == 200) { when(code) {
                401 -> "豆包语音密钥无效，请使用语音新版控制台的 API Key"
                402 -> "豆包语音额度或余额不足，请检查控制台"
                403 -> "语音合成2.0未授权，请检查同一项目的服务开通和试用额度"
                429 -> "豆包语音请求过于频繁或额度受限，请稍后重试并检查控制台"
                else -> "豆包语音暂不可用（HTTP $code）"
            } }
            return connection
        } catch(_: java.net.SocketTimeoutException) { connection.disconnect(); throw IllegalStateException("豆包语音响应超时，请重试") }
        catch(_: java.io.IOException) { connection.disconnect(); throw IllegalStateException("电视无法连接豆包语音，请检查网络") }
        catch(e: Exception) { connection.disconnect(); throw e }
    }
    private fun serviceError(code: Int): String = when(code) {
        20000003 -> "这次没有听清，请靠近麦克风再说一次"
        45000001 -> "豆包语音参数或音色未获支持，请检查连接设置"
        45000002, 45000151 -> "豆包语音未收到有效声音，请重新收音"
        else -> "豆包语音返回错误（$code），请检查服务开通、额度和音色权限"
    }
    private fun synthesize(cfg: JSONObject, text: String, limit: Int): ByteArray {
        val output=Memory()
        return try{streamSynthesis(cfg,text,limit,{},{true}){output.write(it)};val pcm=output.toByteArray();try{DeepSeekSpeech.wave(pcm,if(AIConnection.provider(cfg)=="deepseek")24000 else 16000)}finally{pcm.fill(0)}}finally{output.erase()}
    }
    internal fun stream(ctx:Context,input:JSONObject,current:()->Boolean,opened:(HttpURLConnection)->Unit,format:(Int)->Unit,chunk:(ByteArray)->Unit){
        val child=input.getString("childId");val question=input.getString("questionId");validate(ctx,child,question)
        val cfg=AIConnection.speechSettings(ctx)
        format(if(AIConnection.provider(cfg)=="deepseek")24000 else 16000)
        var nextCheck=0L
        streamSynthesis(cfg,input.getString("text"),6*1024*1024,opened,current){
            check(current()){"朗读已取消"}
            if(android.os.SystemClock.elapsedRealtime()>=nextCheck){validate(ctx,child,question);nextCheck=android.os.SystemClock.elapsedRealtime()+700}
            chunk(it)
        }
        validate(ctx,child,question)
    }
    internal fun streamSynthesis(cfg:JSONObject,text:String,limit:Int,opened:(HttpURLConnection)->Unit={},current:()->Boolean={true},chunk:(ByteArray)->Unit){
        if(AIConnection.provider(cfg)=="deepseek"){DeepSeekSpeech.stream(cfg,text,limit,opened,current,chunk);return}
        require(text.isNotBlank() && text.length <= 600) { "朗读内容应为 1–600 字" }
        val request = JSONObject().put("user", JSONObject().put("uid", "adventure-tv"))
            .put("req_params", JSONObject().put("text", text).put("speaker", cfg.optString("volcVoice", "zh_female_xiaohe_uranus_bigtts"))
                // 使用连续PCM流，播放路径无需等待整段合成或转换WAV/Base64。
                .put("audio_params", JSONObject().put("format", "pcm").put("sample_rate", 16000).put("speech_rate", -10)))
        val connection = open(cfg, "/api/v3/tts/unidirectional", "seed-tts-2.0", request,opened)
        try {
            var completed = false; var total = 0;var pcmBytes=0
            val deadline = android.os.SystemClock.elapsedRealtime() + 90000
            connection.inputStream.bufferedReader(Charsets.UTF_8).use { reader ->
                while (!completed) {
                    val line = StringBuilder(); var eof = false
                    while (true) {
                        check(current()){"朗读已取消"}
                        require(android.os.SystemClock.elapsedRealtime() < deadline) { "豆包朗读准备超时，请重试" }
                        val n = reader.read(); if(n < 0) { eof = true; break }; if(n == 10) break
                        require(++total <= 10 * 1024 * 1024 && line.length < 2 * 1024 * 1024) { "语音服务返回内容过大" }
                        line.append(n.toChar())
                    }
                    if(line.isBlank()) { require(!eof) { "豆包朗读返回不完整，请重试" }; continue }
                    val item = try { JSONObject(line.toString()) } catch(_: Exception) { throw IllegalArgumentException("豆包朗读返回格式无效") }
                    val code = item.optInt("code", -1)
                    require(code == 0 || code == 20000000) { serviceError(code) }
                    val data = if(item.isNull("data")) "" else item.optString("data")
                    if(data.isNotEmpty()) {
                        val bytes = Base64.decode(data, Base64.DEFAULT)
                        try { require(pcmBytes + bytes.size <= limit - 44) { "朗读声音过长，请缩短讲解" };pcmBytes+=bytes.size;chunk(bytes) } finally { bytes.fill(0) }
                    }
                    completed = code == 20000000
                    require(completed || !eof) { "豆包朗读返回不完整，请重试" }
                }
            }
            require(pcmBytes>0&&pcmBytes%2==0){"豆包语音未返回有效声音"}
        } catch(_: java.net.SocketTimeoutException) { throw IllegalStateException("豆包朗读响应超时，请重试") }
        catch(_: java.io.IOException) { throw IllegalStateException("电视无法连接豆包语音，请检查网络") }
        finally { connection.disconnect() }
    }
    private fun recognize(cfg: JSONObject, encoded: String): String {
        require(encoded.length <= 512000 && Regex("[A-Za-z0-9+/]*={0,2}").matches(encoded)) { "录音格式无效" }
        val pcm = Base64.decode(encoded, Base64.DEFAULT)
        try {
            require(pcm.size in 6400..384000 && pcm.size % 2 == 0) { "请说一小段话，最长 12 秒" }
            var sum = 0.0
            val samples = ByteBuffer.wrap(pcm).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
            while(samples.hasRemaining()) { val n = samples.get().toDouble(); sum += n * n }
            require(kotlin.math.sqrt(sum / (pcm.size / 2)) >= 49.0) { "没有听清声音，请靠近麦克风再试" }
            return recognizePcm(cfg, pcm)
        } finally { pcm.fill(0) }
    }
    internal fun recognizePcm(cfg:JSONObject,pcm:ByteArray,opened:(HttpURLConnection)->Unit={},current:()->Boolean={true}):String =
        if(AIConnection.provider(cfg)=="deepseek") DeepSeekSpeech.recognize(cfg,pcm,opened,current) else VolcASR.recognize(cfg,pcm)
}
