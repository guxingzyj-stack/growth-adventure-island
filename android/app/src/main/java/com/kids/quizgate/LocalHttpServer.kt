package com.kids.quizgate

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject

/**
 * 电视上的局域网 HTTP 服务。
 *
 * 手机浏览器打开 http://<电视IP>:<端口>/parent.html?t=<口令> 就是家长端。
 *
 * 接口和桌面版的参考实现 tools/tv-server.mjs **完全一致**：
 *   GET  /api/config    → { profile, gate, adaptive, clock, signal }
 *   POST /api/config    → 同上，写回
 *   GET  /api/progress  → { gateState, daily, progress }
 *   POST /api/progress  → 同上
 *   POST /api/force     → 让电视立刻弹题
 *   POST /api/clock     → { minutes } 虚拟时钟往前拨
 *   POST /api/reset     → 重置今日计时与统计，或重新开始初始设置向导
 *   GET  /api/ping      → { ok, version, ip, port }
 *   GET  /api/diag      → 诊断报告：设备/服务/权限/开机/生效时段（只读）
 *   POST /api/gate-test → { path } 实测某一条弹层路（overlay/fs/activity/dream）
 *   POST /api/service   → { action } 远程启停闸门服务（start/stop/boot/test）
 *
 * 别的接口 → 返回 assets/www 里的静态文件（家长端页面、脚本、题库）。
 *
 * 没用什么第三方库：一个 ServerSocket + 一个线程池就够用了，
 * 也少一个依赖，离线环境更容易装上。
 */
class LocalHttpServer(
    private val ctx: Context,
    private val port: Int,
    private val token: String
) {

    companion object {
        private const val TAG = "KBHttpServer"
        private const val VERSION = "tv6-diag"
        private const val MAX_BODY = 4 * 1024 * 1024
    }

    private var serverSocket: ServerSocket? = null
    private val pool = ThreadPoolExecutor(
        4, 16, 60L, TimeUnit.SECONDS,
        ArrayBlockingQueue(64),
        ThreadPoolExecutor.AbortPolicy()
    )
    private var acceptThread: Thread? = null
    @Volatile
    private var running = false

    /** 端口真的在监听吗（外面判断「诊断通道通不通」用） */
    fun isRunning(): Boolean = running

    /** 现在监听在哪个端口 */
    fun port(): Int = port

    fun start() {
        if (running) return
        serverSocket = ServerSocket(port, 16, InetAddress.getByName("0.0.0.0"))
        running = true
        acceptThread = Thread({ acceptLoop() }, "kb-http-accept").apply {
            isDaemon = true
            start()
        }
    }

    private fun acceptLoop() {
        while (running) {
            var sock: Socket? = null
            try {
                sock = serverSocket?.accept()
            } catch (e: Exception) {
                if (running) Log.w(TAG, "accept 出错", e)
            }
            val s = sock ?: continue
            try {
                pool.execute { handle(s) }
            } catch (_: RejectedExecutionException) {
                try { s.close() } catch (_: Exception) { }
            }
        }
    }

    fun stop() {
        running = false
        try { serverSocket?.close() } catch (e: Exception) { /* 忽略 */ }
        serverSocket = null
        acceptThread?.interrupt()
        acceptThread = null
        pool.shutdownNow()
    }

    /* ---------------- 请求处理 ---------------- */
    private fun handle(socket: Socket) {
        try {
            socket.soTimeout = 15000
            val input = socket.getInputStream()
            val requestLine = readLine(input) ?: return
            val parts = requestLine.split(" ")
            if (parts.size < 2) return
            val method = parts[0].uppercase()
            var path = parts[1]

            /* 读头部 */
            val headers = HashMap<String, String>()
            while (true) {
                val line = readLine(input) ?: break
                if (line.isEmpty()) break
                val i = line.indexOf(':')
                if (i > 0) headers[line.substring(0, i).trim().lowercase()] = line.substring(i + 1).trim()
            }

            /* 拆出路径和查询串 */
            var query = ""
            val qi = path.indexOf('?')
            if (qi >= 0) {
                query = path.substring(qi + 1)
                path = path.substring(0, qi)
            }
            path = URLDecoder.decode(path, "UTF-8")

            val out = BufferedOutputStream(socket.getOutputStream())
            if (method == "OPTIONS") {
                sendBytes(out, 204, "text/plain; charset=utf-8", ByteArray(0))
                return
            }
            if (path.startsWith("/api/family-backup/")) {
                val session = headers["x-kb-parent"]
                if (!ParentGuard.owner(session)) {
                    sendJson(out, if (ParentGuard.authorized(session)) 403 else 401,
                        JSONObject().put("error", "请使用主管理员账号登录后管理家庭备份"))
                    return
                }
                try {
                    val result = when {
                        path == "/api/family-backup/export" && method == "GET" -> FamilyBackup.export(ctx)
                        path in setOf("/api/family-backup/preview", "/api/family-backup/restore") && method == "POST" -> {
                            val bytes = headers["content-length"]?.toIntOrNull() ?: 0
                            require(bytes in 1..FamilyBackup.MAX_BYTES) { "请选择 12 MB 以内的家庭备份文件" }
                            socket.soTimeout = 60000
                            val content = ByteArray(bytes)
                            java.io.DataInputStream(input).readFully(content)
                            if (!ParentGuard.owner(session)) {
                                sendJson(out, 401, JSONObject().put("error", "请重新登录主管理员账号"))
                                return
                            }
                            val file = JSONObject(String(content, Charsets.UTF_8))
                            if (path.endsWith("/preview")) FamilyBackup.preview(ctx, file, session!!)
                            else FamilyBackup.restore(ctx, file, session!!, queryParam(query, "ticket").orEmpty())
                        }
                        else -> { sendJson(out, 405, JSONObject().put("error", "家庭备份请求方式有误")); return }
                    }
                    sendJson(out, 200, result)
                } catch (e: ParentSettings.Conflict) {
                    sendJson(out, 409, JSONObject().put("error", e.message))
                } catch (e: Exception) {
                    sendJson(out, 400, JSONObject().put("error", e.message ?: "无法处理家庭备份"))
                }
                return
            }
            if (path == "/api/update/upload") {
                handleUpdateUpload(socket, out, method, headers, input)
                out.flush()
                return
            }

            /* 读正文 */
            val len = headers["content-length"]?.toIntOrNull() ?: 0
            val body = if (len > 0 && len <= MAX_BODY) readFully(input, len) else ByteArray(0)

            if (path.startsWith("/api/")) {
                handleApi(out, method, path, query, headers, body)
            } else {
                serveStatic(out, path)
            }
            out.flush()
        } catch (e: Throwable) {
            /* 正常情况下错误都在 handleApi 里被接住了（会回 500 + 错误信息）。
             * 走到这里的，说明连「回一句错误」都失败了——那只能记日志。 */
            Log.w(TAG, "处理请求出错", e)
        } finally {
            try { socket.close() } catch (e: Exception) { /* 忽略 */ }
        }
    }

    private fun handleUpdateUpload(
        socket: Socket,
        out: OutputStream,
        method: String,
        headers: Map<String, String>,
        input: InputStream
    ) {
        if (method != "POST") {
            sendJson(out, 405, JSONObject().put("ok", false).put("error", "上传安装包需要 POST"))
            return
        }
        val parentSession = headers["x-kb-parent"]
        if (!ParentGuard.owner(parentSession)) {
            val loggedIn = ParentGuard.authorized(parentSession)
            sendJson(out, if (loggedIn) 403 else 401, JSONObject().put("ok", false)
                .put("error", "请使用主管理员账号登录后上传安装包").put("parentAuthRequired", !loggedIn))
            return
        }
        val len = headers["content-length"]?.toLongOrNull() ?: -1L
        if (len <= 0L || len > 64L * 1024 * 1024) {
            sendJson(out, 400, JSONObject().put("ok", false).put("error", "安装包大小无效或超过 64 MB"))
            return
        }
        socket.soTimeout = 60000
        val expectedSha = headers["x-kb-sha256"] ?: ""
        val res = AppUpdater.receiveUpload(ctx, input, len, expectedSha)
        sendJson(out, if (res.optBoolean("ok", true)) 200 else 400, res)
    }

    /**
     * 接口总入口。
     *
     * ⚠️ 为什么要包一层：
     *   任何异常都要变成一个**能看见的 500 回答**，绝不能把连接掐断——
     *   掐断了就是「连接被意外关闭」，外面连错在哪都不知道，
     *   而这个通道恰恰是唯一能查问题的地方。
     *   真机上就栽过这一下：诊断接口里一个 API 在这台 ROM 上抛异常，
     *   服务端把线一掐，整份报告拿不到（连同整条诊断思路一起断了）。
     */
    private fun handleApi(
        out: OutputStream,
        method: String,
        path: String,
        query: String,
        headers: Map<String, String>,
        body: ByteArray
    ) {
        try {
            handleApiInner(out, method, path, query, headers, body)
        } catch (e: Throwable) {
            Log.w(TAG, "接口出错：$path", e)
            try {
                sendJson(out, 500, JSONObject().apply {
                    put("ok", false)
                    put("error", e.javaClass.simpleName + ": " + (e.message ?: ""))
                    put("where", e.stackTrace.take(4).joinToString(" | ") { it.toString() })
                })
            } catch (e2: Exception) {
                Log.w(TAG, "连错误信息都发不出去", e2)
            }
        }
    }

    private fun handleApiInner(
        out: OutputStream,
        method: String,
        path: String,
        query: String,
        headers: Map<String, String>,
        body: ByteArray
    ) {
        /* 校验口令：没口令谁都能改；口令在头里或查询串里都行
         *
         * ⚠️ 例外（v3.5 新增）：
         *   · /api/ping      —— 只回版本和地址，不回任何设置，敞开
         *   · /api/diag      —— 只读的诊断报告
         *   · /api/gate-test —— 实测某一条弹层路（会开窗，所以算“有副作用”，
         *                       但只影响我们自己弹的题，不改家长的设置）
         *   · /api/service   —— 启停闸门服务
         *   这几个在「免口令诊断」开着的时候不用口令。
         *
         *   为什么要有这个例外：这台电视没有 USB 口、也开不了网络 ADB，
         *   局域网服务是**唯一**能连上它的通道；
         *   要是连「读一下诊断」都要先从电视屏幕上念一遍 8 位口令，
         *   每排查一次就要来回折腾一次。
         *
         *   ⚠️ 但改设置（/api/config）、清记录（/api/reset）、虚拟时钟（/api/clock）
         *      这些**永远**要口令——免口令诊断不应该变成「谁都能改你家孩子的设置」。
         */
        val parentSession = headers["x-kb-parent"]
        val parentAuthorized = ParentGuard.authorized(parentSession)
        val hasToken = token.isNotEmpty() && (headers["x-kb-token"] == token || queryParam(query, "t") == token)
        // 收藏的普通链接只需家长密码；首次创建密码仍需电视二维码提供的初始化凭据。
        val openAlways = path == "/api/ping" || (path == "/api/parent-auth" && method == "GET") ||
            (path == "/api/parent-auth/unlock" && method == "POST")
        val openWhenDiag = path == "/api/diag" || path == "/api/gate-test" || path == "/api/service"
        val diagOpen = Prefs.diagOpen(ctx)
        if (token.isNotEmpty()) {
            val allowed = hasToken || parentAuthorized || openAlways || (openWhenDiag && diagOpen)
            if (!allowed) {
                if (!parentSession.isNullOrEmpty()) {
                    sendJson(out, 401, JSONObject().put("error", "家长管理已过期，请重新输入管理密码").put("parentAuthRequired", true)); return
                }
                sendJson(out, 403, JSONObject().apply {
                    put("ok", false)
                    put("error", "口令不对")
                    put("hint", if (openWhenDiag) "在电视上的「更多设置 → 连接与诊断」里打开「免口令诊断」" else "")
                })
                return
            }
        }

        val sp = Prefs.tv(ctx)
        val json = try {
            if (body.isEmpty()) JSONObject() else JSONObject(String(body, Charsets.UTF_8))
        } catch (e: Exception) {
            sendJson(out, 400, JSONObject().apply {
                put("ok", false)
                put("error", "JSON 解析失败")
            })
            return
        }

        val readOnly = method == "GET" && (path in setOf("/api/settings", "/api/config", "/api/progress", "/api/learning", "/api/status",
            "/api/bank", "/api/bank/published", "/api/bank/drafts", "/api/bank/history", "/api/ai-worker", "/api/diag", "/api/ping",
            "/api/device-health", "/api/app-log", "/api/screen.jpg", "/api/rewards", "/api/tasks", "/api/update/status", "/api/home-mode") || path.startsWith("/api/ai/"))
        // 智能草稿由电视内部保存；所有外部写入继续验证家长身份。
        val protectedWrite = !readOnly && !path.startsWith("/api/parent-auth")
        if (protectedWrite && !parentAuthorized) {
            sendJson(out, 401, JSONObject().put("error", "请先完成家长验证，未保存的内容保留").put("parentAuthRequired", true)); return
        }
        val familyRoute = path == "/api/family" || path == "/api/parents" || path == "/api/rewards" || path == "/api/tasks" || path == "/api/study" || path.startsWith("/api/courses/")
        if (familyRoute && !parentAuthorized) { sendJson(out, 401, JSONObject().put("error", "请先登录家长账号")); return }
        val selfAccountWrite = path == "/api/parents" && json.optString("action") == "renameSelf"
        if (ParentGuard.readOnly(parentSession) && method != "GET" && !path.startsWith("/api/parent-auth") && !selfAccountWrite) {
            sendJson(out, 403, JSONObject().put("error", "当前家长账号仅可查看，不能修改家庭规则或题库")); return
        }
        if (ParentGuard.readOnly(parentSession) && method == "GET" && !readOnly && !familyRoute && !path.startsWith("/api/parent-auth")) {
            sendJson(out, 403, JSONObject().put("error", "当前家长账号仅可查看")); return
        }
        val dailyWrite = path in setOf("/api/rewards", "/api/tasks", "/api/settings", "/api/family", "/api/parents", "/api/bank/drafts", "/api/bank/publish", "/api/bank/rollback", "/api/ai/jobs", "/api/ai/test", "/api/service", "/api/force", "/api/setup-trial") || path.startsWith("/api/parent-auth")
        if (protectedWrite && !dailyWrite && path!="/api/study" && !path.startsWith("/api/courses/") && !ParentGuard.owner(parentSession)) { sendJson(out, 403, JSONObject().put("error", "此设备维护操作需要主管理员账号")); return }
        val requestedChild = queryParam(query, "child")
        if (path.startsWith("/api/ai/")) {
            if (!parentAuthorized) { sendJson(out, 401, JSONObject().put("error", "请先使用家长账号登录")); return }
            try {
                val result = when {
                    method == "GET" && path in setOf("/api/ai/status", "/api/ai/config") -> AIConnection.status(ctx)
                    method == "POST" && path == "/api/ai/config" -> AIConnection.update(ctx, json).also { FamilyStore.audit(ctx, ParentGuard.actor(parentSession), "修改电视智能服务连接") }
                    method == "GET" && path == "/api/ai/jobs" -> JSONObject().put("jobs", LocalAI.list(ctx))
                    method == "POST" && path == "/api/ai/jobs" -> { require(json.optString("type") in listOf("audit", "generate")); LocalAI.submit(ctx, json) }
                    method == "POST" && path == "/api/ai/test" -> LocalAI.submit(ctx, JSONObject().put("type", "test"))
                    method == "POST" && path == "/api/ai/speech-test" -> LocalAI.submit(ctx, JSONObject().put("type", "speech-test"))
                    method == "POST" && path == "/api/ai/hold-key-probe" && BuildConfig.APPLICATION_ID.endsWith(".logintest") -> QuizRemote.testHold(json.getString("action"),json.optInt("keyCode",23),json.optBoolean("system"))
                    method == "GET" && path == "/api/ai/hold-state" && BuildConfig.APPLICATION_ID.endsWith(".logintest") -> HeldVoice.diagnostic().put("playback",SpeechPlayback.diagnostic())
                    method == "POST" && path == "/api/ai/hold-playback-stop" && BuildConfig.APPLICATION_ID.endsWith(".logintest") -> {SpeechPlayback.stop();JSONObject().put("stopped",true)}
                    method == "POST" && path == "/api/ai/probe" && BuildConfig.APPLICATION_ID.endsWith(".logintest") -> {
                        // 仅隔离包用合成样本检查直连语音协议；正式包没有此入口。
                        val reply = SpeechClient.request(ctx, "/api/speech/recognize", json)
                        JSONObject().put("text", reply.optString("text")).put("engine", reply.optString("engine"))
                    }
                    method == "GET" && path.startsWith("/api/ai/jobs/") -> {
                        val jobs = LocalAI.list(ctx); val id = path.substringAfterLast('/')
                        (0 until jobs.length()).map { jobs.getJSONObject(it) }.firstOrNull { it.optString("id") == id } ?: throw IllegalArgumentException("任务不存在")
                    }
                    method == "GET" && path == "/api/ai/plan" -> {
                        val result = java.util.concurrent.CompletableFuture<JSONObject>()
                        LocalAI.invoke(ctx, "plan", JSONObject().put("childId", requestedChild ?: FamilyStore.activeId(sp))) { result.complete(it) }
                        result.get(12, java.util.concurrent.TimeUnit.SECONDS).also { require(!it.has("error")) { it.optString("error") } }
                    }
                    else -> throw IllegalArgumentException("智能接口或请求方式无效")
                }
                sendJson(out, if(method == "POST" && path in setOf("/api/ai/jobs", "/api/ai/test", "/api/ai/speech-test")) 202 else 200, result)
            } catch(e: Exception) { sendJson(out, 400, JSONObject().put("error", e.message ?: "电视智能操作失败")) }
            return
        }
        when (path) {
            "/api/courses/source"->{
                sendJson(out,410,JSONObject().put("error","电视只播放具体课时视频，其他平台资料请在手机查看"));return
            }
            "/api/courses/plans", "/api/courses/lessons", "/api/courses/practice", "/api/courses/records" -> {
                try {
                    val id=requestedChild ?: FamilyStore.activeId(sp);FamilyStore.child(sp,id)
                    val response=when(path){
                        "/api/courses/plans"->{
                            var snapshot=ParentSettings.snapshot(ctx,id)
                            if(method=="POST"){
                                val cfg=JSONObject(snapshot.getJSONObject("config").toString());val learning=cfg.getJSONObject("gate").getJSONObject("learning");val books=OfficialCourseLibrary.bookIds(cfg).toMutableList();val bookId=json.getString("bookId");OfficialCatalog.book(ctx,bookId)
                                when(json.getString("action")){
                                    "add"->{require(json.optBoolean("confirmed")){"请确认教材与孩子的实际学习范围相符"};require(OfficialCourseLibrary.fits(OfficialCatalog.book(ctx,bookId),cfg.getJSONObject("profile"))){"教材与孩子年级、册次不符"};if(bookId !in books)books.add(bookId);learning.put("enabled",true).put("confirmed",true)}
                                    "remove"->{books.remove(bookId);if(books.isEmpty()&&learning.getJSONArray("courseIds").length()==0)learning.put("enabled",false)}
                                    else->throw IllegalArgumentException("教材操作无效")
                                }
                                learning.put("bookIds",JSONArray(books));snapshot=ParentSettings.update(ctx,JSONObject().put("expectedRevision",json.getString("expectedRevision")).put("config",cfg),id)
                                FamilyStore.audit(ctx,ParentGuard.actor(parentSession),"更新开放教材",id)
                            }else require(method=="GET")
                            snapshot.put("books",OfficialCourseLibrary.allowedBooks(ctx,id))
                        }
                        "/api/courses/lessons"->{
                            require(method=="GET");val bookId=queryParam(query,"bookId") ?: throw IllegalArgumentException("请选择教材")
                            val loaded=OfficialCourseLibrary.load(ctx,bookId,queryParam(query,"refresh")=="1");val profile=Kv.readCfg(sp,id).getJSONObject("profile");val bank=BankStore.catalog(ctx)
                            val courses=(0 until loaded.length()).map{n->(PrimaryCourses.find(ctx,loaded.getJSONObject(n).getString("id"),profile.getInt("grade")) ?: JSONObject(loaded.getJSONObject(n).toString())).also{c->if(c.getInt("grade")==0)c.put("grade",profile.getInt("grade"));c.put("availableQuestions",CoursePracticeStore.pool(ctx,c,bank,profile).size)}}
                            JSONObject().put("courses",JSONArray(courses)).put("book",OfficialCatalog.book(ctx,bookId)).put("fits",OfficialCourseLibrary.fits(OfficialCatalog.book(ctx,bookId),profile))
                        }
                        "/api/courses/practice"->{
                            val courseId=queryParam(query,"courseId") ?: throw IllegalArgumentException("请选择课时");val profile=Kv.readCfg(sp,id).getJSONObject("profile");val course=PrimaryCourses.find(ctx,courseId,profile.getInt("grade")) ?: OfficialCourseLibrary.course(ctx,courseId)
                            require(OfficialCourseLibrary.fits(OfficialCatalog.book(ctx,course.getString("bookId")),profile)){"请先切换到与教材年级、册次相符的孩子"};course.put("grade",profile.getInt("grade"))
                            val state=if(method=="GET")CoursePracticeStore.snapshot(ctx,course) else {require(method=="POST");require(!FamilyStore.child(sp,id).optBoolean("archived"));CoursePracticeStore.action(ctx,course,profile,json).also{FamilyStore.audit(ctx,ParentGuard.actor(parentSession),"管理本课练习",id)}}
                            val bank=BankStore.catalog(ctx);val disabled=bank.getJSONArray("disabled");val candidates=(0 until bank.getJSONArray("questions").length()).map{bank.getJSONArray("questions").getJSONObject(it)}.filter{q->q.getInt("grade")==profile.getInt("grade")&&q.getString("subject")==course.getString("subject")&&(course.getInt("semester")==0||q.getInt("semester")==course.getInt("semester"))&&(0 until disabled.length()).none{disabled.getString(it)==q.getString("id")}}
                            state.put("candidates",JSONArray(candidates)).put("availableQuestions",CoursePracticeStore.pool(ctx,course,bank,profile).size)
                        }
                        else->{require(method=="GET");val tv=Kv.readTv(sp,id);JSONObject().put("history",tv.optJSONArray("courseHistory") ?: JSONArray()).put("task",tv.getJSONObject("gateState").optJSONObject("pending") ?: JSONObject.NULL)}
                    }
                    sendJson(out,200,response)
                }catch(e:ParentSettings.Conflict){sendJson(out,409,JSONObject().put("error",e.message))}
                catch(e:Exception){sendJson(out,400,JSONObject().put("error",e.message ?: "课程管理暂不可用"))}
                return
            }
            "/api/courses/open" -> {
                if(method != "POST") { sendJson(out, 405, JSONObject().put("error", "请使用课程选择按钮")); return }
                try {
                    require(!FamilyStore.ids(sp).any { FamilyStore.hasWork(sp, it) }) { "孩子还有未完成任务，请先完成后再浏览其他课程" }
                    val book=OfficialCatalog.book(ctx,json.getString("bookId"))
                    LearningVideoActivity.openCatalog(ctx,book.getString("id"))
                    sendJson(out,200,JSONObject().put("opened",true).put("title",book.getString("title")))
                } catch(e: Exception) { sendJson(out,400,JSONObject().put("error",e.message ?: "选课失败")) }
                return
            }
            "/api/tasks" -> {
                try {
                    val id = requestedChild ?: FamilyStore.activeId(sp)
                    val result = when(method) {
                        "GET" -> LearningTasks.snapshot(ctx, id)
                        "POST" -> {
                            if(json.optString("action") == "cancel") {
                                val canceled = LearningTasks.cancel(ctx, id, json.getString("taskId"))
                                FamilyStore.audit(ctx, ParentGuard.actor(parentSession), "取消本次学习任务", id)
                                GateService.live?.onWebNotify("close", "{}")
                                sendJson(out, 200, canceled); return
                            }
                            require(json.optString("action") in listOf("prepare", "choose", "retry")) { "请在电视上完成学习与作答" }
                            if(json.optString("action") == "prepare") require(!FamilyStore.hasWork(sp, id)) { "请先完成已有任务" }
                            if(json.optString("action") == "prepare" && json.has("mode") && json.has("courseId")) {
                                val available = LearningTasks.options(ctx, id); val settings = available.getJSONObject("settings"); val modes = settings.getJSONArray("modes")
                                require(settings.getBoolean("enabled") && (0 until modes.length()).any { modes.getString(it) == json.optString("mode") }) { "此模式未开放" }
                                val selected = LearningTasks.allowedCourse(ctx,id,json.optString("courseId"))
                                require(json.optString("mode") == "learn" || selected.getInt("availableQuestions") >= settings.getInt("questions")) { "课程配套题不足，请先调整" }
                            }
                            val input = JSONObject(json.toString()).put("childId", id)
                            var reply = LearningTasks.action(ctx, input)
                            if(input.optString("action") == "prepare" && input.has("mode") && input.has("courseId")) {
                                reply = LearningTasks.action(ctx, JSONObject(input.toString()).put("action", "choose").put("taskId", reply.getJSONObject("task").getJSONObject("flow").getString("id")))
                            }
                            FamilyStore.audit(ctx, ParentGuard.actor(parentSession), "安排学习任务", id)
                            GateActivity.refreshCurrent()
                            GateService.live?.onWebNotify("trigger", "{}")
                            reply
                        }
                        else -> throw IllegalArgumentException("不支持的方法")
                    }
                    sendJson(out, 200, result)
                } catch(e: Exception) { sendJson(out, 400, JSONObject().put("error", e.message ?: "任务操作失败")) }
            }
            "/api/rewards" -> {
                try {
                    val result = when (method) {
                        "GET" -> RewardStore.snapshot(sp)
                        "POST" -> RewardStore.update(ctx, json, ParentGuard.actor(parentSession) ?: throw IllegalArgumentException("请登录家长账号"))
                        else -> { sendJson(out, 405, JSONObject().put("error", "不支持的方法")); return }
                    }; sendJson(out, 200, result)
                } catch(e: ParentSettings.Conflict) { sendJson(out, 409, JSONObject().put("error", e.message)) }
                catch(e: Exception) { sendJson(out, 400, JSONObject().put("error", e.message ?: "奖励操作失败")) }
            }
            "/api/family", "/api/parents" -> {
                try {
                    val actionActor = ParentGuard.actor(parentSession)
                    val result = if (path == "/api/family") {
                        if (method == "POST") FamilyStore.update(ctx, json, ParentGuard.owner(parentSession)) else FamilyStore.snapshot(ctx)
                    } else {
                        if (method == "POST") ParentGuard.update(ctx, parentSession, json) else ParentGuard.members(ctx, parentSession)
                    }
                    if (method == "POST") FamilyStore.audit(ctx, actionActor, mapOf("add" to if(path == "/api/family") "添加孩子" else "添加家长", "remove" to "移除家长", "edit" to "修改家长账号设置", "rename" to "修改孩子名字", "archive" to "归档孩子", "restore" to "恢复孩子档案", "viewing" to "更换观看组合", "renameSelf" to "修改自己的账号")[json.optString("action")] ?: "家庭管理", json.optString("childId"))
                    sendJson(out, 200, result)
                } catch (e: ParentSettings.Conflict) { sendJson(out, 409, JSONObject().put("error", e.message)) }
                catch (e: Exception) { sendJson(out, 400, JSONObject().put("error", e.message ?: "家庭操作失败")) }
            }
            "/api/parent-auth" -> {
                if (method == "GET") sendJson(out, 200, ParentGuard.state(ctx, parentSession)
                    .put("setupAllowed", hasToken && !ParentGuard.configured(ctx)))
                else sendJson(out, 405, JSONObject().put("error", "不支持的方法"))
            }
            "/api/parent-auth/setup", "/api/parent-auth/unlock", "/api/parent-auth/lock", "/api/parent-auth/change" -> {
                if (method != "POST") { sendJson(out, 405, JSONObject().put("error", "不支持的方法")); return }
                try {
                    val result = JSONObject().put("ok", true)
                    when (path) {
                        "/api/parent-auth/setup" -> { ParentGuard.set(ctx, json.optString("pin"), json.optString("confirmation"), name = json.optString("username", "家长")); result.put("session", ParentGuard.issue()) }
                        "/api/parent-auth/unlock" -> result.put("session", ParentGuard.unlock(ctx, json.optString("pin"), json.optString("username", "家长")))
                        "/api/parent-auth/change" -> {
                            require(ParentGuard.authorized(parentSession)) { "请先完成家长验证" }
                            result.put("session", ParentGuard.change(ctx, parentSession, json.optString("pin"), json.optString("confirmation")))
                        }
                        else -> ParentGuard.lock(parentSession)
                    }
                    result.put("actor", ParentGuard.actor(result.optString("session")) ?: JSONObject.NULL)
                    if (path == "/api/parent-auth/change") FamilyStore.audit(ctx, ParentGuard.actor(result.optString("session")), "修改自己的密码")
                    sendJson(out, 200, result)
                } catch (e: Exception) { sendJson(out, 400, JSONObject().put("error", e.message ?: "验证失败")) }
            }
            "/api/device-health" -> sendJson(out, 200, DeviceHealth.snapshot(ctx))
            "/api/setup-trial" -> {
                if (method != "POST") { sendJson(out, 405, JSONObject().put("error", "请用 POST 发起验机")); return }
                val id = json.optString("requestId")
                if (!id.matches(Regex("[A-Za-z0-9-]{8,80}"))) { sendJson(out, 400, JSONObject().put("error", "验机请求标识无效")); return }
                val receipt = SetupTrial.run(ctx, id)
                sendJson(out, if (receipt.optBoolean("rendered")) 200 else 409, receipt)
            }
            "/api/update/status" -> {
                if (method == "GET") sendJson(out, 200, AppUpdater.status(ctx))
                else sendJson(out, 405, JSONObject().put("error", "仅支持 GET"))
            }
            "/api/update/check" -> {
                if (method != "POST") { sendJson(out, 405, JSONObject().put("error", "需要 POST")); return }
                val url = json.optString("url", "")
                val autoInstall = json.optBoolean("autoInstall", true)
                val res = AppUpdater.checkAndDownload(ctx, url, autoInstall)
                sendJson(out, if (res.optBoolean("ok", true)) 200 else 400, res)
            }
            "/api/update/install" -> {
                if (method != "POST") { sendJson(out, 405, JSONObject().put("error", "需要 POST")); return }
                val res = AppUpdater.installReadyApk(ctx)
                sendJson(out, if (res.optBoolean("ok", false)) 200 else 400, res)
            }
            "/api/home-mode" -> {
                if (method == "GET") {
                    sendJson(out, 200, HomeLauncherMode.snapshot(ctx).put("ok", true))
                } else if (method == "POST") {
                    if (json.has("enabled")) {
                        HomeLauncherMode.setEnabled(ctx, json.optBoolean("enabled", false))
                    }
                    if (json.optBoolean("openChooser", false)) {
                        HomeLauncherMode.openHomeChooser(ctx)
                    }
                    sendJson(out, 200, HomeLauncherMode.snapshot(ctx).put("ok", true))
                } else {
                    sendJson(out, 405, JSONObject().put("error", "不支持的方法"))
                }
            }
            "/api/ai-worker" -> sendJson(out, 410, JSONObject().put("error", "已改为电视直接联网，请更新家长页面后配置智能连接"))
            "/api/bank", "/api/bank/published", "/api/bank/drafts", "/api/bank/publish", "/api/bank/history", "/api/bank/rollback" -> {
                try {
                    val result = when {
                        method == "GET" && path == "/api/bank" -> BankStore.catalog(ctx)
                        method == "GET" && path == "/api/bank/published" -> BankStore.published(ctx)
                        method == "GET" && path == "/api/bank/drafts" -> JSONObject().put("drafts", BankStore.drafts(ctx))
                        method == "GET" && path == "/api/bank/history" -> JSONObject().put("history", BankStore.history(ctx))
                        method == "POST" && path == "/api/bank/drafts" -> if (json.optString("operation") == "delete")
                            BankStore.deleteDraft(ctx, json.getString("draftId")) else BankStore.saveDraft(ctx, json)
                        method == "POST" && path == "/api/bank/publish" -> BankStore.publish(ctx, json)
                        method == "POST" && path == "/api/bank/rollback" -> BankStore.rollback(ctx, json)
                        else -> { sendJson(out, 405, JSONObject().put("error", "不支持的方法")); return }
                    }
                    sendJson(out, 200, result)
                } catch (e: BankStore.Conflict) {
                    sendJson(out, 409, JSONObject().put("error", e.message))
                } catch (e: Exception) {
                    sendJson(out, 400, JSONObject().put("error", e.message ?: "题库操作失败"))
                }
            }
            "/api/settings" -> {
                try {
                    if (method == "GET") sendJson(out, 200, ParentSettings.snapshot(ctx, requestedChild))
                    else if (method == "POST") {
                        val result = ParentSettings.update(ctx, json, requestedChild)
                        FamilyStore.audit(ctx, ParentGuard.actor(parentSession), "修改学习规则", result.getString("childId")); sendJson(out, 200, result)
                    }
                    else sendJson(out, 405, JSONObject().put("error", "不支持的方法"))
                } catch (e: ParentSettings.Conflict) {
                    sendJson(out, 409, JSONObject().put("error", e.message))
                } catch (e: Exception) {
                    sendJson(out, 400, JSONObject().put("error", e.message ?: "设置格式无效"))
                }
            }
            "/api/study" -> {
                try{val id=requestedChild ?: FamilyStore.activeId(Prefs.tv(ctx));FamilyStore.child(Prefs.tv(ctx),id)
                    val data=if(method=="GET")AdaptiveStudy.summary(ctx,id)else if(method=="POST"&&json.optString("action")=="enable"){val result=AdaptiveStudy.enable(ctx,id,json);FamilyStore.audit(ctx,ParentGuard.actor(parentSession),"开启孩子自动诊断与学练计划");result}else if(method=="POST"&&json.optString("action")=="prepare")AdaptiveStudy.retryPreparation(ctx,id)else throw IllegalArgumentException("此接口只支持查看、开启计划和重试准备")
                    val rotation=synchronized(BankStore){synchronized(Kv){PracticeRotation.summary(ctx,id).put("coverage",AdaptiveStudy.rotationCoverage(ctx,id))}}
                    sendJson(out,200,data.put("rotation",rotation))
                }catch(e:Exception){sendJson(out,400,JSONObject().put("error",e.message ?: "学习计划暂不可用"))}
            }
            "/api/learning" -> {
                if (method == "GET") sendJson(out, 200, ParentSettings.learning(ctx, requestedChild))
                else sendJson(out, 405, JSONObject().put("error", "学习记录只读"))
            }
            "/api/status" -> {
                if (method == "GET") sendJson(out, 200, ParentSettings.status(ctx))
                else sendJson(out, 405, JSONObject().put("error", "状态只读"))
            }
            "/api/ping" -> sendJson(out, 200, JSONObject().apply {
                put("familyBackup", 1)
                put("ok", true)
                put("version", VERSION)
                put("versionName", BuildConfig.VERSION_NAME)
                put("versionCode", BuildConfig.VERSION_CODE)
                put("ip", lanIp())
                put("port", port)
                put("time", System.currentTimeMillis())
                put("diagOpen", Prefs.diagOpen(ctx))
                put("serviceRunning", GateService.running)
            })

            /* ---- 诊断报告：一次性把这台电视的底细说清楚 ---- */
            "/api/diag" -> sendJson(out, 200, Diag.snapshot(ctx))

            "/api/app-log" -> {
                // logd 按本应用 UID 限制可读范围；不申请系统日志权限，不接受外部命令。
                val process = ProcessBuilder("logcat", "-d", "-v", "threadtime", "-t", "200")
                    .redirectErrorStream(true).start()
                val read = java.util.concurrent.FutureTask<String> {
                    process.inputStream.bufferedReader().use { it.readText().takeLast(24000) }
                }
                Thread(read, "kb-log-reader").apply { isDaemon = true; start() }
                try {
                    sendJson(out, 200, JSONObject().put("ok", true)
                        .put("log", read.get(3, java.util.concurrent.TimeUnit.SECONDS)))
                } finally { process.destroy() }
            }

            /* ---- 实测某一条弹层路 ----
               为什么需要它：四条路（悬浮窗/全屏通知/全屏页/屏保）哪条能通，
               只能真弹一次才知道。以前只能靠家长在电视上一个个试，
               试出来的结果也没人记录。现在这边可以直接指定路，拿到真话。 */
            "/api/gate-test" -> {
                val path = json.optString("path", "")
                if (path.isEmpty()) {
                    sendJson(out, 400, JSONObject().apply {
                        put("ok", false)
                        put("error", "要指定 path：overlay / fs / activity / dream")
                    })
                    return
                }
                val svc = GateService.live
                if (svc == null) {
                    sendJson(out, 409, JSONObject().apply {
                        put("ok", false)
                        put("error", "闸门服务没在跑，先用 /api/service 起一下再测")
                    })
                    return
                }
                /* ⚠️ 屏保这一条要特别对待：
                 *   真机上触发 ACTION_DREAM 之后，**整个 App 进程没了**
                 *   （HTTP 服务跟着一起断，端口再也不通）。
                 *   所以默认不让人试，必须显式说「我知道风险」才放行。 */
                if (path == Prefs.MODE_DREAM && !json.optBoolean("force", false)) {
                    sendJson(out, 400, JSONObject().apply {
                        put("ok", false)
                        put("error", "屏保这条会触发 ACTION_DREAM：真机上它把 App 进程搞死过")
                        put("hint", "要试就带上 force=true（做好重启这个 App 的准备）")
                    })
                    return
                }
                val res = svc.testGatePath(path)
                sendJson(out, 200, res)
            }

            /* ---- 远程改 App 自己的开关（不是家长端那套网页配置） ----
               为什么要单独开一个：
                 弹层方式、开机先做题、看片 App 这些存在 App 自己的 prefs 里，
                 家长端页面改不到。现场调试时只能守着电视点，
               *   有这个接口就不用在电视上等了。 */
            "/api/prefs" -> {
                if (method != "POST") {
                    sendJson(out, 405, JSONObject().apply {
                        put("ok", false)
                        put("error", "这个接口要用 POST")
                    })
                    return
                }
                val changed = JSONArray()
                if (json.has("gateMode")) {
                    val m = json.optString("gateMode", "")
                    if (m == Prefs.MODE_OVERLAY || m == Prefs.MODE_FS ||
                        m == Prefs.MODE_ACTIVITY || m == Prefs.MODE_DREAM
                    ) {
                        Prefs.setGateMode(ctx, m)
                        changed.put("gateMode=$m")
                    } else {
                        sendJson(out, 400, JSONObject().apply {
                            put("ok", false)
                            put("error", "gateMode 只能是 overlay / fs / activity / dream")
                        })
                        return
                    }
                }
                if (json.has("bootQuiz")) {
                    val on = json.optBoolean("bootQuiz", true)
                    Prefs.setBootQuiz(ctx, on)
                    changed.put("bootQuiz=$on")
                }
                if (json.has("enabled")) {
                    val on = json.optBoolean("enabled", true)
                    Prefs.app(ctx).edit().putBoolean(Prefs.P_ENABLED, on).apply()
                    changed.put("enabled=$on")
                }
                if (json.has("watchApp")) {
                    val pkg = json.optString("watchApp", "")
                    WatchApp.setPkg(ctx, pkg)
                    changed.put("watchApp=$pkg")
                }
                if (json.has("lastGatePath")) {
                    Prefs.setLastGatePath(ctx, json.optString("lastGatePath", ""))
                    changed.put("lastGatePath")
                }
                sendJson(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("changed", changed)
                    put("gateMode", Prefs.gateMode(ctx))
                    put("bootQuiz", Prefs.bootQuiz(ctx))
                    put("lastGatePath", Prefs.lastGatePath(ctx))
                })
            }

            /* ---- 电视上能启动的应用清单 ----
               用来远程确定「孩子看片用哪个 App」：
               家长在电视上一个个翻太慢，这边一次列全。 */
            "/api/apps" -> {
                val arr = JSONArray()
                for ((pkg, label) in WatchApp.list(ctx)) {
                    arr.put(JSONObject().put("pkg", pkg).put("label", label))
                }
                sendJson(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("current", WatchApp.pkg(ctx))
                    put("apps", arr)
                })
            }

            /* ---- 全部已装包（包括不在桌面里的系统内置功能）----
               用来确认这台电视到底有没有「电视卫士」这类家长控制功能：
               它常常是系统内置的，不出现在桌面启动器里。
               这个接口信息量比 /api/apps 大得多，所以**必须带口令**。 */
            "/api/packages" -> {
                val arr = JSONArray()
                for ((pkg, label) in WatchApp.listAllPackages(ctx)) {
                    arr.put(JSONObject().put("pkg", pkg).put("label", label))
                }
                sendJson(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("count", arr.length())
                    put("packages", arr)
                })
            }

            /* ---- 某个包里的内部页面（Activity）----
               用来定位「后台管理 / 自启动 / 省电优化 / 家长控制」到底在哪个设置页里。
               系统设置 App 里的这些页面通常没有导出、没有图标，
               只能靠列出它的 Activity 名字和标题来找到入口。
               带口令（这个接口会暴露系统内部结构）。 */
            "/api/pkg-activities" -> {
                val pkg = queryParam(query, "pkg") ?: ""
                val pm = ctx.packageManager
                val arr = JSONArray()
                var scanned = 0
                if (pkg.isEmpty() || pkg == "all") {
                    /* 全量扫描：把每个已装包里的页面翻一遍，只把
                       「看起来像家长控制 / 后台管理 / 省电清理」的挑出来。
                       电视系统里的这些页面通常既没有图标也不导出，
                       只能靠名字去找。 */
                    val kw = listOf(
                        "parent", "child", "kid", "guardian", "watch", "guard", "security",
                        "safe", "control", "manage", "clean", "optim", "battery", "power",
                        "autostart", "startup", "background", "appmgr", "apps",
                        "后台", "家长", "儿童", "少儿", "孩子", "安全", "省电", "清理",
                        "优化", "自启", "管理", "控制", "卫士", "权限", "保活", "限制"
                    )
                    for ((p, _) in WatchApp.listAllPackages(ctx)) {
                        val pi = try {
                            pm.getPackageInfo(p, PackageManager.GET_ACTIVITIES)
                        } catch (e: Exception) {
                            null
                        } ?: continue
                        scanned++
                        pi.activities?.forEach { a ->
                            val label = try { a.loadLabel(pm).toString() } catch (e: Exception) { "" }
                            val hay = (label + " " + a.name).lowercase()
                            if (kw.any { hay.contains(it) }) {
                                arr.put(JSONObject()
                                    .put("pkg", p)
                                    .put("label", label)
                                    .put("class", a.name)
                                    /* exported = 别的应用能不能直接拉起它。
                                       系统里的家长控制页大多是 exported=false，
                                       只能用户在电视上手动点进去。 */
                                    .put("exported", a.exported))
                            }
                        }
                    }
                } else {
                    val pi = try {
                        pm.getPackageInfo(pkg, PackageManager.GET_ACTIVITIES)
                    } catch (e: Exception) {
                        null
                    }
                    if (pi == null) {
                        sendJson(out, 404, JSONObject().apply {
                            put("ok", false)
                            put("error", "读不到这个包：$pkg")
                        })
                        return
                    }
                    scanned = 1
                    pi.activities?.forEach { a ->
                        val label = try { a.loadLabel(pm).toString() } catch (e: Exception) { "" }
                        arr.put(JSONObject()
                            .put("pkg", pkg)
                            .put("label", label)
                            .put("class", a.name)
                            .put("exported", a.exported))
                    }
                }
                sendJson(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("pkg", pkg)
                    put("scanned", scanned)
                    put("activities", arr)
                })
            }

            /* ---- 试启动某个页面 ----
               用来验一件事：系统里的家长控制页，我们能不能自己拉起来。
               能拉起来 = 可以在开机时直接把家长拉到设置页；
               拉不起来 = 只能用户在电视上手动点进去。
               带口令（能往电视上弹东西，不能让它随便被调用）。 */
            "/api/try-launch" -> {
                val pkg = queryParam(query, "pkg") ?: ""
                val cls = queryParam(query, "class") ?: ""
                if (pkg.isEmpty()) {
                    sendJson(out, 400, JSONObject().apply {
                        put("ok", false)
                        put("error", "要写 pkg")
                    })
                    return
                }
                val i = if (cls.isEmpty()) {
                    try {
                        ctx.packageManager.getLaunchIntentForPackage(pkg)
                    } catch (e: Exception) {
                        null
                    }
                } else {
                    Intent().setClassName(pkg, cls)
                }
                if (i == null) {
                    sendJson(out, 404, JSONObject().apply {
                        put("ok", false)
                        put("error", "起不来：$pkg")
                    })
                    return
                }
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                try {
                    ctx.startActivity(i)
                    sendJson(out, 200, JSONObject().apply {
                        put("ok", true)
                        put("pkg", pkg)
                        put("class", cls)
                        put("msg", "已经拉起来了")
                    })
                } catch (e: Exception) {
                    sendJson(out, 200, JSONObject().apply {
                        put("ok", false)
                        put("pkg", pkg)
                        put("class", cls)
                        put("error", e.toString())
                    })
                }
            }

            /* ---- 当前屏幕画面 ----
               电视把屏幕截成 JPEG 吐出来。
               为什么要有这个：这台电视没有 USB、没有 ADB，
               「电视上现在是什么画面」只能靠家长口头描述，又慢又容易描述错。
               有了它，电脑直接拿一张图看，不用再问。
               ⚠️ 画面里可能有家长手机上的东西，所以**必须带口令**。 */
            "/api/quiz-key" -> {
                if (method != "POST") {
                    sendJson(out, 405, JSONObject().put("ok", false).put("error", "需要 POST"))
                    return
                }
                sendJson(out, 200, QuizRemote.send(json.optString("key", "")))
            }

            "/api/screen.jpg" -> {
                val b = ScreenShot.latest()
                if (b == null) {
                    sendJson(out, 404, JSONObject().apply {
                        put("ok", false)
                        put("error", "还没开截屏：电视上点一下「让电脑看看电视屏幕」，同意系统的授权框")
                    })
                    return
                }
                sendBytes(out, 200, "image/jpeg", b)
            }

            /* ---- 远程启停闸门服务 ---- */
            "/api/service" -> {
                val action = json.optString("action", "")
                val svcIntent = Intent(ctx, GateService::class.java)
                when (action) {
                    "start" -> svcIntent.action = GateService.ACTION_START
                    "boot" -> svcIntent.action = GateService.ACTION_BOOT
                    "test" -> svcIntent.action = GateService.ACTION_TEST_GATE
                    "stop" -> {
                        WatchdogReceiver.cancel(ctx)
                        Prefs.app(ctx).edit().putBoolean(Prefs.P_ENABLED, false).apply()
                        ctx.stopService(Intent(ctx, GateService::class.java))
                        sendJson(out, 200, JSONObject().apply {
                            put("ok", true)
                            put("action", "stop")
                        })
                        return
                    }
                    else -> {
                        sendJson(out, 400, JSONObject().apply {
                            put("ok", false)
                            put("error", "action 要是 start / stop / boot / test")
                        })
                        return
                    }
                }
                svcIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                var err = ""
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        ctx.startForegroundService(svcIntent)
                    } else {
                        ctx.startService(svcIntent)
                    }
                } catch (e: Exception) {
                    err = e.message ?: e.javaClass.simpleName
                }
                sendJson(out, 200, JSONObject().apply {
                    put("ok", err.isEmpty())
                    put("action", action)
                    if (err.isNotEmpty()) {
                        put("error", err)
                        put("hint", "Android 8 以后后台不许自己拉起服务，得先在电视上打开这个 App")
                    }
                })
            }

            /* ---- 远程把弹层关掉 ----
               为什么需要：悬浮窗是系统级窗口，层级比任何普通 App 都高——
               它一旦弹着，**盖在谁上面就看不见谁**。
               调试时经常需要「先关掉弹层，再去看底下那一屏」。
               （这正是截屏时看不到系统设置页的原因。） */
            "/api/gate-close" -> {
                val svc = GateService.live
                if (svc == null) {
                    sendJson(out, 409, JSONObject().apply {
                        put("ok", false)
                        put("error", "闸门服务没在跑")
                    })
                    return
                }
                svc.closeGateNow()
                sendJson(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("msg", "弹层已关掉")
                })
            }

            /* ---- 远程发起屏幕截取授权 ----
               系统那个「开始录制」的授权框必须家长自己点同意，
               但**弹框这一步可以远程发起**——省得家长在电视上找按钮。
               （v5.7 的实测：让人在电视上翻菜单找按钮，十次有三次找不到。） */
            "/api/screen-ask" -> {
                if (!ParentGuard.configured(ctx)) { sendJson(out, 409, JSONObject().put("error", "请先设置家长管理密码，并从家长入口开启协助")); return }
                ParentGuard.allowNative()
                val svc = GateService.live
                if (svc == null) {
                    sendJson(out, 409, JSONObject().apply {
                        put("ok", false)
                        put("error", "闸门服务没在跑，先用 /api/service 起一下")
                    })
                    return
                }
                svc.askScreenShot()
                sendJson(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("msg", "授权框已经弹到电视上了，点「开始录制」就行")
                })
            }

            "/api/config" -> {
                if (method == "POST") {
                    if (!json.has("profile")) {
                        sendJson(out, 400, JSONObject().apply {
                            put("ok", false)
                            put("error", "配置不完整")
                        })
                        return
                    }
                    /* 只认这五个字段，别的（孩子档案之外的杂项）不写进去 */
                    val cur = Kv.readCfg(sp)
                    val merged = JSONObject().apply {
                        put("profile", json.opt("profile"))
                        put("gate", json.opt("gate") ?: cur.opt("gate"))
                        put("adaptive", json.opt("adaptive") ?: cur.opt("adaptive"))
                        put("clock", json.opt("clock") ?: cur.opt("clock"))
                        put("signal", json.opt("signal") ?: cur.opt("signal"))
                    }
                    Kv.writeCfg(sp, merged)
                    sendJson(out, 200, JSONObject().apply { put("ok", true) })
                } else {
                    sendJson(out, 200, Kv.readCfg(sp))
                }
            }

            "/api/progress" -> {
                if (method == "POST") {
                    val cur = Kv.readTv(sp)
                    Kv.writeTv(sp, Kv.mergeTv(cur, json))
                    sendJson(out, 200, JSONObject().apply { put("ok", true) })
                } else {
                    sendJson(out, 200, Kv.readTv(sp))
                }
            }

            "/api/force" -> {
                val childId = requestedChild ?: FamilyStore.activeId(sp)
                val child = try { FamilyStore.child(sp, childId) } catch (e: Exception) { sendJson(out, 400, JSONObject().put("error", e.message)); return }
                if (child.optBoolean("archived") || !child.optBoolean("enabled", true)) { sendJson(out, 409, JSONObject().put("error", "已停用或归档的孩子不能出题")); return }
                val cfg = Kv.readCfg(sp, childId)
                val signal = cfg.optJSONObject("signal") ?: Kv.defaultSignal()
                signal.put("forceAt", System.currentTimeMillis())
                cfg.put("signal", signal)
                Kv.writeCfg(sp, cfg, childId)
                sendJson(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("forceAt", signal.optLong("forceAt"))
                })
            }

            "/api/clock" -> {
                val minutes = if (json.has("minutes")) json.optDouble("minutes", 30.0) else 30.0
                val cfg = Kv.readCfg(sp)
                val clock = cfg.optJSONObject("clock") ?: Kv.defaultClock()
                clock.put("offsetMs", clock.optLong("offsetMs") + Math.round(minutes) * 60000L)
                cfg.put("clock", clock)
                Kv.writeCfg(sp, cfg)
                sendJson(out, 200, JSONObject().apply {
                    put("ok", true)
                    put("clock", clock)
                })
            }

            "/api/reset" -> {
                if (method != "POST") { sendJson(out, 405, JSONObject().put("error", "不支持的方法")); return }
                val childId = requestedChild ?: FamilyStore.activeId(sp)
                if (childId !in FamilyStore.ids(sp)) { sendJson(out, 404, JSONObject().put("error", "找不到孩子档案")); return }
                synchronized(Kv) {
                    val cfg = Kv.readCfg(sp, childId)
                    if (json.optBoolean("resetSetup", false)) {
                        cfg.getJSONObject("gate").remove("setupVersion")
                        Kv.writeCfg(sp, cfg, childId)
                        SetupTrial.clearReceipt(ctx)
                    } else {
                        val now = System.currentTimeMillis() + cfg.getJSONObject("clock").optLong("offsetMs")
                        val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(now)
                        Kv.writeTv(sp, Kv.resetToday(Kv.readTv(sp, childId), today, now), childId)
                    }
                }
                sendJson(out, 200, JSONObject().apply { put("ok", true) })
            }

            else -> sendJson(out, 404, JSONObject().apply {
                put("ok", false)
                put("error", "没有这个接口：$path")
            })
        }
    }

    /* ---------------- 静态文件 ---------------- */
    private fun serveStatic(out: OutputStream, path: String) {
        var rel = path.trimStart('/')
        if (rel.isEmpty()) rel = "parent.html"
        /* 防目录穿越 */
        if (rel.contains("..")) {
            sendText(out, 403, "forbidden")
            return
        }
        try {
            val bytes = ctx.assets.open("www/$rel").use { it.readBytes() }
            val mime = mimeOf(rel)
            sendBytes(out, 200, mime, bytes)
        } catch (e: Exception) {
            sendText(out, 404, "404 找不到：$rel")
        }
    }

    private fun mimeOf(path: String): String = when (path.substringAfterLast('.', "").lowercase()) {
        "html", "htm" -> "text/html; charset=utf-8"
        "js", "mjs" -> "text/javascript; charset=utf-8"
        "css" -> "text/css; charset=utf-8"
        "json" -> "application/json; charset=utf-8"
        "webp" -> "image/webp"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        "svg" -> "image/svg+xml"
        "ico" -> "image/x-icon"
        "txt" -> "text/plain; charset=utf-8"
        else -> "application/octet-stream"
    }

    /* ---------------- 收发的零碎 ---------------- */
    private fun readLine(input: InputStream): String? {
        val buf = ByteArrayOutputStream()
        while (true) {
            val c = input.read()
            if (c == -1) return if (buf.size() == 0) null else buf.toString("UTF-8")
            if (c == '\n'.code) break
            if (c != '\r'.code) buf.write(c)
            if (buf.size() > 8192) return null
        }
        return buf.toString("UTF-8")
    }

    private fun readFully(input: InputStream, len: Int): ByteArray {
        val b = ByteArray(len)
        var read = 0
        while (read < len) {
            val n = input.read(b, read, len - read)
            if (n <= 0) break
            read += n
        }
        return b
    }

    private fun queryParam(query: String, key: String): String? {
        for (kv in query.split("&")) {
            if (kv.isEmpty()) continue
            val i = kv.indexOf('=')
            val k = if (i > 0) kv.substring(0, i) else kv
            if (k == key) return if (i > 0) URLDecoder.decode(kv.substring(i + 1), "UTF-8") else ""
        }
        return null
    }

    private fun sendJson(out: OutputStream, code: Int, obj: JSONObject) {
        sendBytes(out, code, "application/json; charset=utf-8", obj.toString().toByteArray(Charsets.UTF_8))
    }

    private fun sendText(out: OutputStream, code: Int, text: String) {
        sendBytes(out, code, "text/plain; charset=utf-8", text.toByteArray(Charsets.UTF_8))
    }

    private fun sendBytes(out: OutputStream, code: Int, mime: String, body: ByteArray) {
        val head = StringBuilder()
        head.append("HTTP/1.1 ").append(code).append(' ').append(reasonOf(code)).append("\r\n")
        head.append("Content-Type: ").append(mime).append("\r\n")
        head.append("Content-Length: ").append(body.size).append("\r\n")
        head.append("Cache-Control: no-store\r\n")
        /* 家长端在手机浏览器里打开，和电视是不同源，浏览器会拦 → 放开 */
        head.append("Access-Control-Allow-Origin: *\r\n")
        head.append("Access-Control-Allow-Headers: Content-Type, X-KB-Token, X-KB-Parent\r\n")
        head.append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n")
        head.append("Connection: close\r\n\r\n")
        out.write(head.toString().toByteArray(Charsets.UTF_8))
        if (code != 204) out.write(body)   /* 204 不能带正文 */
        out.flush()
    }

    private fun reasonOf(code: Int): String = when (code) {
        200 -> "OK"
        204 -> "No Content"
        400 -> "Bad Request"
        401 -> "Unauthorized"
        403 -> "Forbidden"
        404 -> "Not Found"
        else -> "OK"
    }

    /** 本机的局域网 IP（给手机看的那个地址） */
    fun lanIp(): String {
        return try {
            val nif = java.net.NetworkInterface.getNetworkInterfaces()
            while (nif.hasMoreElements()) {
                val n = nif.nextElement()
                if (n.isLoopback || !n.isUp) continue
                for (a in n.inetAddresses) {
                    if (a is java.net.Inet4Address && !a.isLoopbackAddress) {
                        return a.hostAddress ?: "127.0.0.1"
                    }
                }
            }
            "127.0.0.1"
        } catch (e: Exception) {
            "127.0.0.1"
        }
    }
}
