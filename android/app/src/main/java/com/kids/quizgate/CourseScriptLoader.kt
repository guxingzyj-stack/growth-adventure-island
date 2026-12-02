package com.kids.quizgate

import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.ByteArrayInputStream
import java.util.concurrent.TimeUnit
import android.content.Context
import android.util.AtomicFile
import java.io.File
import java.security.MessageDigest

/** 只获取公开脚本；不发送账户头或 Cookie，不处理登录页或视频资源。 */
internal object CourseScriptLoader {
    private val client = OkHttpClient.Builder().connectTimeout(10, TimeUnit.SECONDS).readTimeout(25, TimeUnit.SECONDS)
        .callTimeout(30, TimeUnit.SECONDS).followRedirects(false).build()
    @Volatile private var cached: ByteArray? = null
    fun trimMemory(){cached=null;client.dispatcher.executorService.execute{runCatching{client.connectionPool.evictAll()}}}
    private const val ADAPTED_SHA="02a2f480ff17e0c77d88f068a1479d246ffd9eeec28559257cb582ec980533ec"
    private fun valid(data:ByteArray)=MessageDigest.getInstance("SHA-256").digest(data).joinToString(""){"%02x".format(it)}==ADAPTED_SHA
    fun intercept(request: WebResourceRequest, legacy: Boolean, ctx:Context): WebResourceResponse? {
        val uri = request.url
        if (!legacy || request.method != "GET" || uri.scheme != "https" || uri.host != "basic.smartedu.cn" ||
            uri.path != LegacyCourseScript.PATH || uri.userInfo != null || uri.port !in listOf(-1, 443) || !uri.query.isNullOrEmpty()) return null
        val data = cached ?: synchronized(this) {
            cached ?: try {
                val disk=AtomicFile(File(ctx.cacheDir,"course-scripts/$ADAPTED_SHA.js").apply{parentFile?.mkdirs()})
                val saved=runCatching{disk.readFully()}.getOrNull()?.takeIf{it.size<=8*1024*1024&&valid(it)}
                if(saved!=null){cached=saved;saved}else {
                    client.newCall(Request.Builder().url("https://basic.smartedu.cn" + LegacyCourseScript.PATH).build()).execute().use { response ->
                    if (response.code != 200 || response.body?.contentLength()?.let { it > 8 * 1024 * 1024 } == true) null
                    else response.body?.bytes()?.let { LegacyCourseScript.adapt(it) }?.takeIf{valid(it)}?.also { data ->
                        cached=data;runCatching {val output=disk.startWrite();try{output.write(data);disk.finishWrite(output)}catch(e:Exception){disk.failWrite(output);throw e}}
                    }
                }
                }
            } catch (_: Exception) { null }
        } ?: return null
        return WebResourceResponse("application/javascript", "UTF-8", 200, "OK", mapOf("Cache-Control" to "no-store"), ByteArrayInputStream(data))
    }
}
