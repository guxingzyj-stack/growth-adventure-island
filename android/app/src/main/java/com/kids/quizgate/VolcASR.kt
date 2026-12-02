package com.kids.quizgate

import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import okio.ByteString.Companion.toByteString
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream

/** 豆包流式识别2.0的一句话模式；短录音分成200ms包发送，仅采用最终识别结果。 */
internal object VolcASR {
    private val senders = Executors.newCachedThreadPool()
    private val client = OkHttpClient.Builder().connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS).writeTimeout(8, TimeUnit.SECONDS)
        .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false).build()
    private fun error(code: Int): String = when(code) {
        401 -> "豆包语音密钥无效，请检查语音新版控制台 API Key"
        402 -> "流式语音识别2.0额度或余额不足，请检查控制台"
        403 -> "流式语音识别2.0未授权，请确认同一项目已开通并领取适用试用额度"
        429 -> "流式语音识别2.0请求或额度受限，请稍后重试"
        20000003, 45000002 -> "这次没有听清，请靠近麦克风再说一次"
        else -> "流式语音识别2.0暂不可用（$code），请检查服务权限、额度和网络"
    }
    private fun frame(type: Int, last: Boolean, json: Boolean, payload: ByteArray): ByteArray {
        val zipped = ByteArrayOutputStream().also { out -> GZIPOutputStream(out).use { it.write(payload) } }.toByteArray()
        return try { ByteBuffer.allocate(8 + zipped.size).order(ByteOrder.BIG_ENDIAN)
            .put(0x11).put(((type shl 4) or if(last) 2 else 0).toByte()).put(if(json) 0x11 else 0x01).put(0)
            .putInt(zipped.size).put(zipped).array() } finally { zipped.fill(0) }
    }
    private data class Result(val last: Boolean, val text: String)
    private fun decode(bytes: ByteArray): Result {
        require(bytes.size in 8..1024 * 1024) { "流式识别返回大小无效" }
        val header = bytes[0].toInt() and 15; val offset = header * 4
        require(bytes[0].toInt() ushr 4 == 1 && offset in 4..bytes.size - 4) { "流式识别返回协议无效" }
        val kind = (bytes[1].toInt() and 255) ushr 4; val flags = bytes[1].toInt() and 15
        require(flags in 0..3) { "流式识别返回标志无效" }
        val buf = ByteBuffer.wrap(bytes).order(ByteOrder.BIG_ENDIAN).apply { position(offset) }
        if(kind == 15) { require(buf.remaining() >= 8); throw IllegalStateException(error(buf.int)) }
        require(kind == 9 && (bytes[2].toInt() and 255) ushr 4 == 1) { "流式识别返回类型无效" }
        var sequence = 0
        if(flags and 1 != 0) { require(buf.remaining() >= 8); sequence = buf.int }
        val size = buf.int; require(size >= 0 && size == buf.remaining()) { "流式识别返回不完整，请重试" }
        val packed = ByteArray(size).also { buf.get(it) }
        val plain = try { when(bytes[2].toInt() and 15) {
            0 -> packed.copyOf()
            1 -> GZIPInputStream(ByteArrayInputStream(packed)).use { AIConnection.limited(it, 256 * 1024) }
            else -> throw IllegalArgumentException("流式识别压缩格式无效")
        } } finally { packed.fill(0) }
        try {
            val reply = JSONObject(String(plain, Charsets.UTF_8))
            if(reply.has("code")) require(reply.optInt("code") in listOf(0, 20000000)) { error(reply.optInt("code")) }
            val result = reply.optJSONObject("result") ?: reply.optJSONArray("result")?.optJSONObject(0)
            return Result(flags and 2 != 0 || sequence < 0, result?.optString("text")?.trim().orEmpty())
        } finally { plain.fill(0) }
    }
    /** 录音与网络并行；仅保留末尾200ms用于结束包，松手后不再重传整段录音。 */
    class Live(cfg: JSONObject) {
        private data class Audio(val bytes: ByteArray, val last: Boolean)
        private val packets = LinkedBlockingQueue<Audio>(64)
        private val opened = CompletableFuture<Boolean>()
        private val result = CompletableFuture<String>()
        private val cancelled = AtomicBoolean(false)
        private var tail = ByteArray(0)
        private var total = 0
        private var finished = false
        private val socket: WebSocket
        init {
            val key=cfg.optString("volcSpeechKey"); require(key.isNotBlank()) { "请先配置豆包语音新版 API Key" }
            val origin=if(BuildConfig.APPLICATION_ID.endsWith(".logintest")&&cfg.has("testOrigin")) cfg.getString("testOrigin").replaceFirst("http://","ws://") else "wss://openspeech.bytedance.com"
            val request=Request.Builder().url(origin+"/api/v3/sauc/bigmodel_nostream")
                .header("X-Api-Key",key).header("X-Api-Resource-Id","volc.seedasr.sauc.duration")
                .header("X-Api-Request-Id",UUID.randomUUID().toString()).header("X-Api-Connect-Id",UUID.randomUUID().toString()).build()
            socket=client.newWebSocket(request,object:WebSocketListener(){
                override fun onOpen(webSocket:WebSocket,response:Response){opened.complete(true)}
                override fun onMessage(webSocket:WebSocket,bytes:ByteString){
                    val data=bytes.toByteArray()
                    try { val reply=decode(data); if(reply.last){require(reply.text.isNotBlank()&&reply.text.length<=160){"这次没有听清，请说短一点再试"};result.complete(reply.text)} }
                    catch(e:Exception){result.completeExceptionally(if(e is org.json.JSONException) IllegalStateException("流式识别返回格式无效") else e);webSocket.cancel()}
                    finally{data.fill(0)}
                }
                override fun onMessage(webSocket:WebSocket,text:String){result.completeExceptionally(IllegalStateException("流式识别返回格式无效"));webSocket.cancel()}
                override fun onFailure(webSocket:WebSocket,t:Throwable,response:Response?){val e=IllegalStateException(if(response!=null)error(response.code) else "电视无法连接流式语音识别2.0，请检查网络");opened.completeExceptionally(e);result.completeExceptionally(e);response?.body?.close()}
                override fun onClosed(webSocket:WebSocket,code:Int,reason:String){result.completeExceptionally(IllegalStateException("流式识别连接提前结束，请重试"))}
                override fun onClosing(webSocket:WebSocket,code:Int,reason:String){webSocket.close(1000,null);result.completeExceptionally(IllegalStateException("流式识别返回不完整，请重试"))}
            })
            senders.execute {
                try {
                    opened.get(12,TimeUnit.SECONDS)
                    check(!cancelled.get())
                    val params=JSONObject().put("user",JSONObject().put("uid","adventure-tv"))
                        .put("audio",JSONObject().put("format","pcm").put("codec","raw").put("rate",16000).put("bits",16).put("channel",1).put("language","zh-CN"))
                        .put("request",JSONObject().put("model_name","bigmodel").put("enable_itn",true).put("enable_punc",true))
                    val first=frame(1,false,true,params.toString().toByteArray(Charsets.UTF_8))
                    try{check(socket.send(first.toByteString())){"流式识别连接已结束"}}finally{first.fill(0)}
                    var next=0L
                    while(!cancelled.get()) {
                        val audio=packets.poll(200,TimeUnit.MILLISECONDS)?:continue
                        try {
                            // 音频正常采集时队列自然按200ms到达；握手积压时仍遵守发包间隔。
                            val wait=next-android.os.SystemClock.elapsedRealtime();if(wait>0)Thread.sleep(wait)
                            if(cancelled.get())break
                            val bytes=frame(2,audio.last,false,audio.bytes)
                            try{check(socket.send(bytes.toByteString())){"流式识别连接已结束"}}finally{bytes.fill(0)}
                            next=android.os.SystemClock.elapsedRealtime()+200
                            if(audio.last)break
                        }finally{audio.bytes.fill(0)}
                    }
                }catch(e:Exception){result.completeExceptionally(e);socket.cancel()}
                finally{clearPackets()}
            }
        }
        @Synchronized fun write(bytes:ByteArray,count:Int=bytes.size){
            check(!cancelled.get()&&!finished){"本次收音已结束"};require(count in 1..6400&&count%2==0)
            total+=count;require(total<=384000){"请说一小段话，最长12秒"}
            val joined=ByteArray(tail.size+count);System.arraycopy(tail,0,joined,0,tail.size);System.arraycopy(bytes,0,joined,tail.size,count);tail.fill(0)
            if(joined.size>6400){val first=joined.copyOfRange(0,6400);tail=joined.copyOfRange(6400,joined.size);joined.fill(0);if(!packets.offer(Audio(first,false))){first.fill(0);throw IllegalStateException("语音连接较慢，请重试")}}
            else tail=joined
            if(result.isCompletedExceptionally)awaitResult()
        }
        fun finish():String {
            synchronized(this){check(!cancelled.get()&&!finished){"本次收音已结束"};require(total>=6400){"没有听到完整的一句话"};finished=true;val last=tail;tail=ByteArray(0);if(!packets.offer(Audio(last,true))){last.fill(0);throw IllegalStateException("语音连接较慢，请重试")}}
            return try{awaitResult()}finally{cancel()}
        }
        private fun awaitResult():String = try{result.get(30,TimeUnit.SECONDS)}
            catch(e:java.util.concurrent.ExecutionException){throw IllegalStateException(e.cause?.message?:"流式识别暂不可用")}
            catch(_:java.util.concurrent.TimeoutException){throw IllegalStateException("流式语音识别2.0响应超时，请重试")}
        private fun clearPackets(){while(true){val packet=packets.poll()?:break;packet.bytes.fill(0)}}
        @Synchronized fun cancel(){if(cancelled.compareAndSet(false,true)){tail.fill(0);tail=ByteArray(0);clearPackets();val e=IllegalStateException("已取消收音");opened.completeExceptionally(e);result.completeExceptionally(e);socket.cancel()}}
    }
    fun recognize(cfg: JSONObject, pcm: ByteArray): String {
        val key = cfg.optString("volcSpeechKey")
        require(key.isNotBlank()) { "请先配置豆包语音新版 API Key" }
        require(pcm.size in 6400..384000 && pcm.size % 2 == 0) { "请说一小段话，最长12秒" }
        val origin = if(BuildConfig.APPLICATION_ID.endsWith(".logintest") && cfg.has("testOrigin"))
            cfg.getString("testOrigin").replaceFirst("http://", "ws://") else "wss://openspeech.bytedance.com"
        val request = Request.Builder().url(origin + "/api/v3/sauc/bigmodel_nostream")
            .header("X-Api-Key", key).header("X-Api-Resource-Id", "volc.seedasr.sauc.duration")
            .header("X-Api-Request-Id", UUID.randomUUID().toString()).header("X-Api-Connect-Id", UUID.randomUUID().toString()).build()
        val opened = CompletableFuture<Boolean>(); val completed = CompletableFuture<String>()
        val socket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) { opened.complete(true) }
            override fun onMessage(webSocket: WebSocket, bytes: ByteString) {
                val data = bytes.toByteArray()
                try {
                    val result = decode(data)
                    if(result.last) {
                        require(result.text.isNotBlank() && result.text.length <= 160) { "这次没有听清，请说短一点再试" }
                        completed.complete(result.text)
                    }
                } catch(e: Exception) {
                    completed.completeExceptionally(if(e is org.json.JSONException) IllegalStateException("流式识别返回格式无效") else e)
                    webSocket.cancel()
                }
                finally { data.fill(0) }
            }
            override fun onMessage(webSocket: WebSocket, text: String) { completed.completeExceptionally(IllegalStateException("流式识别返回格式无效")); webSocket.cancel() }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                val failure = IllegalStateException(if(response != null) error(response.code) else "电视无法连接流式语音识别2.0，请检查网络")
                opened.completeExceptionally(failure); completed.completeExceptionally(failure); response?.body?.close()
            }
            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) { completed.completeExceptionally(IllegalStateException("流式识别连接提前结束，请重试")) }
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null); completed.completeExceptionally(IllegalStateException("流式识别返回不完整，请重试")) }
        })
        try {
            opened.get(12, TimeUnit.SECONDS)
            val params = JSONObject().put("user", JSONObject().put("uid", "adventure-tv"))
                .put("audio", JSONObject().put("format", "pcm").put("codec", "raw").put("rate", 16000).put("bits", 16).put("channel", 1).put("language", "zh-CN"))
                .put("request", JSONObject().put("model_name", "bigmodel").put("enable_itn", true).put("enable_punc", true))
            val first = frame(1, false, true, params.toString().toByteArray(Charsets.UTF_8))
            try { check(socket.send(first.toByteString())) { "流式识别连接已结束" } } finally { first.fill(0) }
            var offset = 0
            while(offset < pcm.size && !completed.isDone) {
                val end = minOf(offset + 6400, pcm.size); val chunk = pcm.copyOfRange(offset, end)
                val packet = try { frame(2, end == pcm.size, false, chunk) } finally { chunk.fill(0) }
                try { check(socket.send(packet.toByteString())) { "流式识别连接已结束" } } finally { packet.fill(0) }
                offset = end
                if(offset < pcm.size) Thread.sleep(200)
            }
            return completed.get(30, TimeUnit.SECONDS)
        } catch(e: java.util.concurrent.ExecutionException) { throw IllegalStateException(e.cause?.message ?: "流式识别暂不可用") }
        catch(_: java.util.concurrent.TimeoutException) { throw IllegalStateException("流式语音识别2.0响应超时，请重试") }
        finally { socket.cancel() }
    }
}
