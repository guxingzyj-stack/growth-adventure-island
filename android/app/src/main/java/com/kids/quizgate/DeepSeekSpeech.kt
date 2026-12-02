package com.kids.quizgate

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.UUID

/** 官方语音接口。仅内存内封装 WAV；不落盘、不回传家长网页、不跟随重定向。 */
internal object DeepSeekSpeech {
    private fun open(cfg:JSONObject, path:String, contentType:String, opened:(HttpURLConnection)->Unit):HttpURLConnection {
        val secret=cfg.optString("deepseekApiKey")
        require(secret.isNotBlank()) { "请由主管理员配置 DeepSeek 官方 API Key" }
        val c=URL(AIConnection.speechUrl(cfg,path)).openConnection() as HttpURLConnection
        try {
            c.requestMethod="POST";c.connectTimeout=8000;c.readTimeout=30000;c.doOutput=true;c.instanceFollowRedirects=false
            c.setRequestProperty("Authorization","Bearer $secret");c.setRequestProperty("Content-Type",contentType)
            opened(c);return c
        } catch(e:Exception){c.disconnect();throw e}
    }
    private fun checkCode(c:HttpURLConnection) {
        val code=c.responseCode
        require(code==200){when(code){
            400 -> "DeepSeek 语音请求未获接受，请检查内容与音色"
            401 -> "DeepSeek 官方密钥无效，请由主管理员更新"
            402 -> "DeepSeek 账户余额或额度不足"
            403 -> "DeepSeek 语音未授权，请检查服务权限"
            408,504 -> "DeepSeek 语音响应超时，请重试"
            413 -> "录音过长，请说一小段话"
            429 -> "DeepSeek 语音请求受限，请稍后重试并检查额度"
            503 -> "DeepSeek 语音繁忙，请稍后重试"
            else -> "DeepSeek 语音暂不可用（HTTP $code）"
        }}
    }
    fun wave(pcm:ByteArray,rate:Int=16000):ByteArray=ByteBuffer.allocate(44+pcm.size).order(ByteOrder.LITTLE_ENDIAN)
        .put("RIFF".toByteArray()).putInt(36+pcm.size).put("WAVEfmt ".toByteArray()).putInt(16)
        .putShort(1).putShort(1).putInt(rate).putInt(rate*2).putShort(2).putShort(16)
        .put("data".toByteArray()).putInt(pcm.size).put(pcm).array()

    fun recognize(cfg:JSONObject,pcm:ByteArray,opened:(HttpURLConnection)->Unit={},current:()->Boolean={true}):String {
        require(pcm.size in 6400..384000 && pcm.size%2==0){"请说一小段话，最长 12 秒"}
        val wav=wave(pcm)
        return try{recognizeWave(cfg,wav,opened,current)}finally{wav.fill(0)}
    }
    fun recognizeWave(cfg:JSONObject,wav:ByteArray,opened:(HttpURLConnection)->Unit={},current:()->Boolean={true}):String {
        require(wav.size in 44..(6*1024*1024)){"录音格式无效"}
        val boundary="adventure-"+UUID.randomUUID().toString()
        val head=("--$boundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"speech.wav\"\r\nContent-Type: audio/wav\r\n\r\n").toByteArray(Charsets.UTF_8)
        val tail="\r\n--$boundary--\r\n".toByteArray(Charsets.UTF_8)
        val c=open(cfg,"/v1/tools/asr","multipart/form-data; boundary=$boundary",opened)
        try {
            check(current()){"收音已取消"};c.setFixedLengthStreamingMode(head.size+wav.size+tail.size)
            c.outputStream.use{it.write(head);it.write(wav);it.write(tail)};checkCode(c)
            val bytes=c.inputStream.use{AIConnection.limited(it,16384)}
            val text=try{
                val reply=try{JSONObject(String(bytes,Charsets.UTF_8))}catch(_:Exception){throw IllegalArgumentException("DeepSeek 识别返回格式无效")}
                val value=reply.opt("text");require(value is String){"DeepSeek 识别未返回有效文字"};value.trim()
            }finally{bytes.fill(0)}
            check(current()){"收音已取消"};require(text.isNotBlank()){ "这次没有听清，请靠近麦克风再说一次" }
            require(text.length<=160){"这次说得太长，请说一小段话"};return text
        }catch(_:java.net.SocketTimeoutException){throw IllegalStateException("DeepSeek 识别超时，请重试")}
        catch(_:java.io.IOException){throw IllegalStateException("电视无法连接 DeepSeek 识别，请检查网络")}
        finally{c.disconnect()}
    }
    /** PCM 24 kHz / 16 bit / mono，网络块不保证按采样边界分割。 */
    fun stream(cfg:JSONObject,text:String,limit:Int,opened:(HttpURLConnection)->Unit,current:()->Boolean,chunk:(ByteArray)->Unit){
        require(text.isNotBlank()&&text.length<=600){"朗读内容应为 1–600 字"}
        val request=JSONObject().put("text",text).put("voice_id",cfg.optString("deepseekVoice","stella"))
            .put("format","pcm").put("filter_markdown",true).toString().toByteArray(Charsets.UTF_8)
        val c=open(cfg,"/v1/tools/tts","application/json; charset=utf-8",opened)
        val buffer=ByteArray(8192)
        try{
            check(current()){"朗读已取消"};c.setFixedLengthStreamingMode(request.size);c.outputStream.use{it.write(request)};checkCode(c)
            val type=(c.contentType?:"").lowercase()
            require(type.startsWith("audio/")||type.startsWith("application/octet-stream")){"DeepSeek 朗读返回格式无效"}
            val expected=c.contentLength.toLong();require(expected<=limit-44){"朗读声音过长，请缩短讲解"}
            var total=0;val deadline=android.os.SystemClock.elapsedRealtime()+90000
            c.inputStream.use{input->while(true){
                check(current()){"朗读已取消"};require(android.os.SystemClock.elapsedRealtime()<deadline){"DeepSeek 朗读超时，请重试"}
                val n=input.read(buffer);if(n<0)break
                require(total+n<=limit-44){"朗读声音过长，请缩短讲解"};total+=n
                val part=buffer.copyOf(n);try{chunk(part)}finally{part.fill(0)}
            }}
            check(current()){"朗读已取消"}
            require(total>0&&total%2==0&&(expected<0||expected==total.toLong())){"DeepSeek 朗读返回不完整，请重试"}
        }catch(_:java.net.SocketTimeoutException){throw IllegalStateException("DeepSeek 朗读响应超时，请重试")}
        catch(_:java.io.IOException){throw IllegalStateException("电视无法连接 DeepSeek 朗读，请检查网络")}
        finally{buffer.fill(0);request.fill(0);c.disconnect()}
    }
}
