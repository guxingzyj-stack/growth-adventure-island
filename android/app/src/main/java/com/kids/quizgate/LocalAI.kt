package com.kids.quizgate

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.AtomicFile
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.RenderProcessGoneDetail
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors

/** 按需启动的电视智能任务宿主；与守护计时的 WebView 分开，开机不加载。 */
@SuppressLint("StaticFieldLeak", "SetJavaScriptEnabled")
object LocalAI {
    private val main = Handler(Looper.getMainLooper())
    private val network = Executors.newFixedThreadPool(2)
    private var view: WebView? = null
    private var ready = false
    private data class Work(val command: String, val input: JSONObject, val done: (JSONObject) -> Unit, var sent: Boolean = false)
    private val pending = linkedMapOf<String, Work>() // 只在主线程访问
    private var jobs: JSONArray? = null
    @Volatile private var executing = false
    @Volatile private var interactive = 0
    fun busy() = executing || interactive > 0
    /** 只在主动说话时预热本地工作页，不请求模型，不占开机流程。 */
    fun warm(ctx:Context){main.post{try{ensure(ctx.applicationContext)}catch(_:Exception){};main.postDelayed({if(pending.isEmpty()){view?.destroy();view=null;ready=false}},600000)}}

    fun invoke(ctx: Context, command: String, input: JSONObject, callback: (JSONObject) -> Unit) {
        main.post {
            val id = UUID.randomUUID().toString()
            pending[id] = Work(command, input, callback)
            interactive++
            try { ensure(ctx.applicationContext); dispatch() }
            catch (_: Exception) { finish(id, JSONObject().put("error", "电视智能组件暂时无法启动")) }
            main.postDelayed({ finish(id, JSONObject().put("error", "智能任务响应超时，已保留完成的草稿")) }, if (command == "bank") 1800000 else 55000)
        }
    }
    private fun finish(id: String, result: JSONObject) {
        val work = pending.remove(id) ?: return
        interactive--
        work.done(result)
        // 会话仅在内存中短时保留；闲置后释放，不占开机流程或常驻模型内存。
        main.postDelayed({ if (pending.isEmpty()) { view?.destroy(); view = null; ready = false } }, 600000)
    }
    private fun dispatch() {
        if (!ready) return
        for ((id, work) in pending) if (!work.sent) {
            work.sent = true
            view?.evaluateJavascript("window.KBStandalone.run(" + JSONObject.quote(id) + "," + JSONObject.quote(work.command) + "," + work.input.toString() + ")", null)
        }
    }
    private fun ensure(ctx: Context) {
        if (view != null) return
        val worker = WebView(ctx)
        worker.settings.javaScriptEnabled = true
        worker.settings.allowFileAccess = false
        worker.settings.allowContentAccess = false
        worker.settings.blockNetworkLoads = true
        worker.addJavascriptInterface(object {
            @JavascriptInterface fun ready() { main.post { ready = true; dispatch() } }
            @JavascriptInterface fun startupError() { main.post {
                for (id in pending.keys.toList()) finish(id, JSONObject().put("error", "电视网页组件与智能功能不兼容，请更新网页组件"))
            } }
            @JavascriptInterface fun complete(id: String, result: String) {
                main.post { finish(id, try { JSONObject(result) } catch (_: Exception) { JSONObject().put("error", "智能结果格式无效") }) }
            }
            @JavascriptInterface fun request(owner: String, id: String, route: String, body: String) {
                main.post {
                    val work = pending[owner] ?: return@post
                    network.execute {
                        val reply = try {
                            val input = JSONObject(body)
                            val data = when (route) {
                                "model" -> {
                                    if (work.command == "tutor") Tutor.context(ctx, work.input.getString("childId"), work.input.getString("questionId"))
                                    AIConnection.model(ctx, input.getString("system"), input.getJSONObject("input"), if(work.command == "tutor") 450 else 6000, if(work.command == "tutor") 35000 else 120000)
                                }
                                "progress" -> { updateJob(ctx, owner = work.input.optString("id"), message = input.optString("message"), results = input.optJSONArray("results") ?: JSONArray()); JSONObject() }
                                else -> box(ctx, route, input, work.command == "bank")
                            }
                            JSONObject().put("data", data)
                        } catch (e: Exception) { JSONObject().put("error", e.message ?: "电视智能任务暂不可用") }
                        main.post { if (pending.containsKey(owner)) view?.evaluateJavascript("window.KBStandalone.receive(" + JSONObject.quote(id) + "," + reply.toString() + ")", null) }
                    }
                }
            }
        }, "KBAINative")
        worker.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean = true
            override fun shouldInterceptRequest(v: WebView, request: WebResourceRequest): WebResourceResponse {
                val path = request.url.path ?: ""
                val names = setOf("standalone-ai.html", "js/bank-domain.js", "js/parent-domain.js", "js/ai-tasks-core.js", "js/supplement-plan-core.js", "js/tutor-core.js", "js/standalone-ai.js")
                val name = path.removePrefix("/android_asset/www/")
                if (request.url.scheme == "file" && path.startsWith("/android_asset/www/") && name in names) {
                    return WebResourceResponse(if(name.endsWith(".html")) "text/html" else "text/javascript", "utf-8", ctx.assets.open("www/$name"))
                }
                return WebResourceResponse("text/plain", "utf-8", java.io.ByteArrayInputStream(ByteArray(0)))
            }
            override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                view = null; ready = false; v.destroy()
                for (id in pending.keys.toList()) finish(id, JSONObject().put("error", "智能组件被系统回收，请重试；已完成草稿保留"))
                return true
            }
        }
        view = worker; ready = false
        worker.loadUrl("file:///android_asset/www/standalone-ai.html")
    }
    private fun box(ctx: Context, route: String, input: JSONObject, allowDraft: Boolean): JSONObject {
        val path = route.substringBefore('?')
        val child = route.substringAfter("?child=", "").ifEmpty { null }
        return when (path) {
            "/api/bank" -> BankStore.catalog(ctx)
            "/api/bank/drafts" -> if (input.length() == 0) JSONObject().put("drafts", BankStore.drafts(ctx)) else {
                require(allowDraft && input.optString("source") == "deepseek" && input.optString("action") == "upsert")
                // 共用审核核心的旧字段在原生边界转换；新草稿准确记录实际服务来源。
                input.put("source", "ai").put("aiProvider", AIConnection.status(ctx).optString("modelProvider")).put("aiAudit", input.optJSONObject("deepseekAudit"))
                input.remove("deepseekAudit")
                BankStore.saveDraft(ctx, input)
            }
            "/api/settings" -> ParentSettings.snapshot(ctx, child)
            "/api/learning" -> ParentSettings.learning(ctx, child)
            else -> throw IllegalArgumentException("智能组件请求无效")
        }
    }
    @Synchronized private fun loadJobs(ctx: Context): JSONArray {
        jobs?.let { return it }
        val file = AtomicFile(File(ctx.filesDir, "ai-jobs.json"))
        val list = try { JSONArray(String(file.readFully(), Charsets.UTF_8)) } catch (_: java.io.FileNotFoundException) { JSONArray() }
        for (i in 0 until list.length()) {
            val job = list.getJSONObject(i)
            if (job.optString("status") in listOf("running", "queued")) job.put("status", "failed").put("error", "电视智能组件重启，本次任务未自动重试；已有草稿保留").put("finishedAt", System.currentTimeMillis())
        }
        jobs = list; saveJobs(ctx); return list
    }
    private fun saveJobs(ctx: Context) {
        val file = AtomicFile(File(ctx.filesDir, "ai-jobs.json")); val stream = file.startWrite()
        try { stream.write(jobs.toString().toByteArray(Charsets.UTF_8)); file.finishWrite(stream) }
        catch (e: Exception) { file.failWrite(stream); throw e }
    }
    @Synchronized private fun updateJob(ctx: Context, owner: String, message: String, results: JSONArray) {
        val list = loadJobs(ctx)
        for(i in 0 until list.length()) if(list.getJSONObject(i).optString("id") == owner && list.getJSONObject(i).optString("status") == "running") list.getJSONObject(i).put("message", message.take(800)).put("results", results)
        saveJobs(ctx)
    }
    @Synchronized fun list(ctx: Context): JSONArray = JSONArray(loadJobs(ctx).toString()).let { data -> JSONArray((data.length()-1 downTo maxOf(0, data.length()-30)).map { data.get(it) }) }
    @Synchronized fun submit(ctx: Context, input: JSONObject): JSONObject {
        val type = input.optString("type")
        require(type in listOf("audit", "generate", "test", "speech-test")) { "未知任务类型" }
        require(if(type == "speech-test") AIConnection.speechReady(ctx) else AIConnection.status(ctx).optBoolean("configured")) { "请先在此页配置所选智能服务连接" }
        if (type == "audit") { val ids = input.getJSONArray("questionIds"); require(ids.length() in 1..10) { "每次审核 1–10 题" } }
        if (type == "generate") require(input.optInt("count") in 1..6) { "每次补充 1–6 题" }
        input.optString("childId").takeIf { it.isNotBlank() }?.let { ParentSettings.snapshot(ctx, it) }
        require(input.optString("curriculum").length <= 1000 && input.optString("reference").length <= 12000 && input.optString("kp").length <= 120) { "参考内容过长" }
        val list = loadJobs(ctx)
        require((0 until list.length()).count { list.getJSONObject(it).optString("status") in listOf("queued", "running") } < 5) { "待处理任务已达 5 个，请等候完成" }
        val job = JSONObject().put("id", UUID.randomUUID().toString()).put("type", type).put("input", JSONObject(input.toString()))
            .put("modelProvider", AIConnection.status(ctx).optString("modelProvider"))
            .put("status", "queued").put("createdAt", System.currentTimeMillis()).put("message", "等待电视处理").put("results", JSONArray())
        list.put(job)
        if(list.length() > 30) list.remove(0)
        saveJobs(ctx); main.post { next(ctx.applicationContext) }
        return JSONObject(job.toString())
    }
    @Synchronized private fun next(ctx: Context) {
        if (executing) return
        val list = loadJobs(ctx)
        val job = (0 until list.length()).map { list.getJSONObject(it) }.firstOrNull { it.optString("status") == "queued" } ?: return
        executing = true
        val connection=AIConnection.status(ctx)
        job.put("status", "running").put("startedAt", System.currentTimeMillis()).put("model", connection.optString("model")).put("modelProvider", connection.optString("modelProvider")); saveJobs(ctx)
        if(job.optString("type") == "test") AIConnection.markTextVerified(ctx, false)
        val complete: (JSONObject) -> Unit = { reply ->
            synchronized(this) {
                if (reply.has("error")) job.put("error", reply.optString("error")).put("status", "failed") else {
                    for (key in reply.keys()) job.put(key, reply.get(key))
                    job.put("status", if(reply.optBoolean("partial")) "failed" else "succeeded")
                    if(job.optString("type") == "test") AIConnection.markTextVerified(ctx)
                }
                job.put("finishedAt", System.currentTimeMillis()); saveJobs(ctx); executing = false
            }
            next(ctx)
        }
        when (job.optString("type")) {
            "speech-test" -> network.execute {
                val reply = try { SpeechClient.test(ctx) } catch(e: Exception) { JSONObject().put("error", e.message ?: "语音接口验证失败") }
                main.post { complete(reply) }
            }
            "test" -> network.execute {
                val reply = try {
                    val res = AIConnection.model(ctx, "输出JSON {\"ok\":true}。", JSONObject().put("task", "connectivity"), 450, 35000)
                    require(res.getJSONObject("value").optBoolean("ok")) { "模型返回未通过验证" }
                    JSONObject().put("message", "电视已直接连接文字模型，无需电脑")
                        .put("model", res.optString("model"))
                        .put("results", JSONArray())
                } catch (e: Exception) {
                    JSONObject().put("error", e.message ?: "文字连接验证失败")
                }
                main.post { complete(reply) }
            }
            else -> invoke(ctx, "bank", JSONObject(job.toString()), complete)
        }
    }
}
