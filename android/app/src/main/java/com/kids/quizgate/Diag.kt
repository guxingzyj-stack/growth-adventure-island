package com.kids.quizgate

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * 诊断报告。
 *
 * 这台电视没有 USB 口、也开不了网络 ADB，**拿不到 logcat**。
 * 所以「开机没反应」「弹层弹不出来」这类问题，只能让 App 自己交代。
 * 这个对象把该交代的事情一次性说清楚：
 *
 *   device  这台机器是什么系统、什么 ROM（决定哪条弹层路能走）
 *   app     装的是哪个版本
 *   service 闸门服务现在在不在跑、上次为什么没弹出来
 *   prefs   家长开关的状态（闸门开没开、开机先做题开没开、弹层方式选了啥）
 *   boot    上次开机到底发生了什么（广播到了吗、服务起来了吗）
 *   perms   权限的真实状态（系统认的授予状态，不靠猜）
 *   config  家长在手机上设的那些参数（时段、间隔、难度）
 *   active  **当前是不是在生效时段里**——不在的话，到点根本不会弹题
 *
 * ⚠️ active 这一项是踩过坑才加的：
 *   生效时段默认是 19:00–21:30，白天在电视上试「到点弹题」，
 *   看到的就是「什么都不会发生」——不是坏了，是规则本来就不让它触发。
 *   以前这个信息藏在网页的配置里，电视上看不出来，排查时白白绕大圈。
 */
object Diag {

    fun snapshot(ctx: Context): JSONObject {
        val out = JSONObject()
        out.put("ok", true)
        out.put("generatedAt", fmt(System.currentTimeMillis()))
        /* 每一段都单独包起来：
         *   诊断报告的价值全在「**一次就能看到全部**」。
         *   之前写成一段一崩就整份报告拿不到（真机上就是这样——
         *   某个 API 在这台 ROM 上抛异常，连带整个连接被掐断）。
         *   现在任何一段出问题都只影响那一段，
         *   报告照样出得来，而且出错的那段会写清楚「这里为什么没有数据」。 */
        out.put("device", safe("device") { device(ctx) })
        out.put("app", safe("app") { appInfo(ctx) })
        out.put("service", safe("service") { serviceState(ctx) })
        out.put("prefs", safe("prefs") { prefsState(ctx) })
        out.put("boot", safe("boot") { bootState(ctx) })
        out.put("perms", safe("perms") { permsState(ctx) })
        out.put("config", safe("config") { configState(ctx) })
        out.put("tv", safe("tv") { tvState(ctx) })
        out.put("active", safe("active") { activeState(ctx) })
        out.put("crash", safe("crash") { crashState(ctx) })
        out.put("watchdog", safe("watchdog") { watchdogState(ctx) })
        out.put("backgroundPolicy", safe("backgroundPolicy") { BoxBackground.snapshot(ctx) })
        out.put("homeMode", safe("homeMode") { HomeLauncherMode.snapshot(ctx) })
        out.put("updater", safe("updater") { AppUpdater.status(ctx) })
        out.put("ai", safe("ai") { aiState(ctx) })
        return out
    }

    private fun aiState(ctx: Context): JSONObject {
        val status = AIConnection.status(ctx)
        return JSONObject()
            .put("modelProvider", status.optString("modelProvider"))
            .put("configured", status.optBoolean("configured"))
            .put("speechConfigured", status.optBoolean("speechConfigured"))
            .put("voiceReady", status.optBoolean("voiceReady"))
            .put("verified", status.optBoolean("verified"))
            .put("ttsVerified", status.optBoolean("ttsVerified"))
            .put("asrVerified", status.optBoolean("asrVerified"))
            .put("tutorEnabled", Tutor.enabled(ctx))
            .put("voiceEnabled", VoiceInput.enabled(ctx))
            .put("softwareWebView", useSoftwareWebView)
    }

    /**
     * 上一次崩溃的记录。
     *
     * 为什么单独一段：
     *   电视上没有 logcat，应用一崩就什么都不剩。
     *   但「崩了」和「被系统杀了」是两回事：
     *   · 有崩溃记录 → 死在某一行，堆栈就在这儿
     *   · 没有记录、进程却没了 → 是被 ROM 杀的（后台管控 / 内存不足）
     *   这一条能把这两件事一次分清，不用再猜。
     */
    private fun crashState(ctx: Context): JSONObject {
        val sp = Prefs.app(ctx)
        val o = JSONObject()
        val at = sp.getLong(Prefs.P_LAST_CRASH_AT, 0L)
        val text = sp.getString(Prefs.P_LAST_CRASH, "") ?: ""
        o.put("at", fmt(at))
        o.put("hasCrash", at > 0L)
        o.put("stack", text)
        return o
    }

    /**
     * 看门狗的状态。
     *
     * 为什么单独一段（真机踩出来的）：
     *   「服务没了」有两种完全不同的原因，处置办法也完全不同：
     *
     *   A. 闹钟响过，但拉起服务失败（watchdogFail 有内容）
     *      → 拉起被系统拒了，通常是后台启动限制。
     *
     *   B. 闹钟压根没响（watchdogAt 停在很久以前，而电视上 App 刚被打开过）
     *      → **ROM 把我们强杀了（force-stop）**。
     *      force-stop 会连所有闹钟一起取消，系统不会再回调我们的 receiver，
     *      只有家长手动点开 App 才能恢复。
     *      这种情况在代码里怎么都救不回来，必须去电视的
     *      「自启动管理 / 后台运行 / 允许后台弹窗」里把 App 放出来。
     *
     *   所以这段报告要能一眼分清 A 和 B。
     */
    private fun watchdogState(ctx: Context): JSONObject {
        val sp = Prefs.app(ctx)
        val o = JSONObject()
        val at = sp.getLong(Prefs.P_WATCHDOG_AT, 0L)
        o.put("watchdogAt", fmt(at))
        o.put("watchdogAlive", at > 0L && System.currentTimeMillis() - at <= 180000L)
        o.put("watchdogAgoSec", if (at > 0L) (System.currentTimeMillis() - at) / 1000 else -1L)
        o.put("watchdogRescueAt", fmt(sp.getLong(Prefs.P_WATCHDOG_RESCUE_AT, 0L)))
        o.put("watchdogFail", sp.getString(Prefs.P_WATCHDOG_FAIL, "") ?: "")
        /* 服务在不在，和心跳对一下，就能判断是「被杀」还是「闹钟死了」 */
        o.put("serviceRunning", GateService.running)
        return o
    }

    /**
     * 跑一段诊断，出错就把错误写进结果里，而不是把整份报告带崩。
     *
     * ⚠️ 这里 catch 的是 **Throwable**（不是 Exception）：
     *   有些设备上缺 API 会抛 NoSuchMethodError 这种 Error，
     *   Exception 抓不住，一抓不住整份报告就没了。
     */
    private fun safe(name: String, block: () -> Any): JSONObject {
        return try {
            val v = block()
            if (v is JSONObject) v else JSONObject().put("value", v)
        } catch (e: Throwable) {
            JSONObject().apply {
                put("error", e.javaClass.simpleName + ": " + (e.message ?: ""))
            }
        }
    }

    /* ---------------- 设备 ---------------- */
    private fun device(ctx: Context): JSONObject {
        val o = JSONObject()
        o.put("manufacturer", Build.MANUFACTURER)
        o.put("brand", Build.BRAND)
        o.put("model", Build.MODEL)
        o.put("device", Build.DEVICE)
        o.put("android", Build.VERSION.RELEASE)
        o.put("sdk", Build.VERSION.SDK_INT)
        o.put("build", Build.ID)
        o.put("fingerprint", Build.FINGERPRINT)
        o.put("abi", Build.SUPPORTED_ABIS.joinToString(","))
        return o
    }

    /* ---------------- 应用 ---------------- */
    private fun appInfo(ctx: Context): JSONObject {
        val o = JSONObject()
        try {
            val pi = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
            o.put("package", ctx.packageName)
            o.put("versionName", pi.versionName ?: "")
            o.put("versionCode", try {
                @Suppress("DEPRECATION")
                pi.versionCode
            } catch (e: Exception) {
                0
            })
            o.put("installedAt", fmt(pi.firstInstallTime))
            o.put("updatedAt", fmt(pi.lastUpdateTime))
        } catch (e: Exception) {
            o.put("error", e.message ?: "读不到应用信息")
        }
        return o
    }

    /* ---------------- 服务 ---------------- */
    private fun serviceState(ctx: Context): JSONObject {
        val o = JSONObject()
        o.put("running", GateService.running)
        o.put("pid", android.os.Process.myPid())
        o.put("foregroundActive", GateService.foregroundActive)
        o.put("heartbeatAt", Prefs.app(ctx).getLong("service_heartbeat_at", 0L))
        val info = android.app.ActivityManager.RunningAppProcessInfo()
        android.app.ActivityManager.getMyMemoryState(info)
        o.put("processImportance", info.importance)
        val runtime = Runtime.getRuntime()
        o.put("heapUsedMb", (runtime.totalMemory() - runtime.freeMemory()) / 1048576)
        o.put("heapMaxMb", runtime.maxMemory() / 1048576)
        o.put("nativeHeapMb", android.os.Debug.getNativeHeapAllocatedSize() / 1048576)
        val renderer = Prefs.app(ctx).getString("last_renderer_exit", "") ?: ""
        if (renderer.isNotEmpty()) o.put("lastRendererExit", JSONObject(renderer))
        o.put("lastError", lastError(ctx))
        o.put("activityAlive", GateService.activityAlive)
        o.put("activityVisible", GateService.activityVisible)
        o.put("overlayShowing", GateService.overlayShowing)
        o.put("watchStatus", GateService.watchStatusSnapshot(ctx))
        /* 距离上次作答进展过了多久（弹层防呆：太久没人答就放行） */
        o.put("gateIdleSec", GateService.gateIdleSec)
        /* 弹层收到过几个按键：遥控器到底进没进到弹层里 */
        o.put("overlayKeyCount", GateService.overlayKeyCount)
        o.put("overlayLastKey", GateService.overlayLastKey)
        o.put("overlayLastKeyAt", fmt(GateService.overlayLastKeyAt))
        o.put("dreamRunning", QuizDreamService.running)
        o.put("a11yRunning", WatchAccessibilityService.running)
        /* 屏幕截取：开着没有（开了电脑那边就能直接看到电视画面） */
        o.put("screenShot", ScreenShot.active)
        o.put("screenFrameAt", ScreenShot.frameAt)
        o.put("screenShotError", ScreenShot.lastError)
        /* 弹层窗口的真实尺寸：查「弹层到底盖没盖满整块屏」。
           电视是 1920×1080，如果这里只有 ~1000×910，就是窗口没铺满。 */
        o.put("overlayWinW", GateService.overlayWinW)
        o.put("overlayWinH", GateService.overlayWinH)
        o.put("overlayScreenW", GateService.overlayScreenW)
        o.put("overlayScreenH", GateService.overlayScreenH)
        o.put("appInForeground", GateService.appInForeground)
        o.put("httpPort", HttpHost.port())
        o.put("httpRunning", HttpHost.isRunning())
        /* 上次弹题的留痕：「弹层空弹」这种故障在屏幕上看不见，只能靠它 */
        val noteAt = Prefs.app(ctx).getLong(Prefs.P_LAST_GATE_NOTE_AT, 0L)
        o.put("lastGateNoteAt", fmt(noteAt))
        o.put("lastGateNote", Prefs.app(ctx).getString(Prefs.P_LAST_GATE_NOTE, "") ?: "")
        return o
    }

    /**
     * 上一次弹层失败的原因。
     *
     * 优先取内存里的（最新），没有再读存盘的那份——
     * 服务被杀之后内存里的就没了，但存盘里的还在。
     */
    private fun lastError(ctx: Context): String {
        val mem = GateService.lastError
        if (!mem.isNullOrEmpty()) return mem
        return Prefs.app(ctx).getString(Prefs.P_LAST_ERROR, "") ?: ""
    }

    /* ---------------- 配置 ---------------- */
    /**
     * 配置这段要额外报两样东西：
     *   subjectsRaw   —— 存档里**原样**的科目名
     *   configRepaired —— 刚才有没有被自愈机制修过
     *
     * 为什么必须报出来：
     *   这次真机故障就是配置里的科目名变成了 "??"（写配置时编码不对）。
     *   后果是「到点弹层打开又立刻消失」，而服务、看门狗、崩溃记录
     *   **全都显示正常**——只看状态根本发现不了是配置坏了。
     *   所以这里把「原值」和「有没有被修过」都摆出来，
     *   一眼就能看出「这个应用的配置曾经坏过、现在是修好的还是还坏着」。
     */
    private fun configState(ctx: Context): JSONObject {
        val sp = Prefs.tv(ctx)
        val o = Kv.readCfg(sp)
        val raw = Kv.readObj(sp, Prefs.CFG_KEY)
        val rawSubs = raw?.optJSONObject("profile")?.optJSONArray("subjects")
        val rawList = ArrayList<String>()
        if (rawSubs != null) {
            for (i in 0 until rawSubs.length()) rawList.add(rawSubs.optString(i, ""))
        }
        /* ⚠️ subjects 在 profile 里面，不在顶层。
           （这里曾经写成 o.optJSONArray("subjects")，取到 null，
            于是 canonList 永远是空的，「有没有被修过」就永远报 true——
            一条自己都不准的诊断比没有更糟。） */
        val canonSubs = o.optJSONObject("profile")?.optJSONArray("subjects")
        val canonList = ArrayList<String>()
        if (canonSubs != null) {
            for (i in 0 until canonSubs.length()) canonList.add(canonSubs.optString(i, ""))
        }
        o.put("subjectsRaw", JSONArray(rawList))
        o.put("configRepaired", rawList.isNotEmpty() && rawList != canonList)
        return o
    }

    /* ---------------- 开关 ---------------- */
    private fun prefsState(ctx: Context): JSONObject {
        val sp = Prefs.app(ctx)
        val o = JSONObject()
        o.put("enabled", sp.getBoolean(Prefs.P_ENABLED, false))
        o.put("bootQuiz", Prefs.bootQuiz(ctx))
        o.put("gateMode", Prefs.gateMode(ctx))
        o.put("lastGatePath", Prefs.lastGatePath(ctx))
        o.put("port", Prefs.port(ctx))
        o.put("diagOpen", Prefs.diagOpen(ctx))
        o.put("watchApp", WatchApp.pkg(ctx))
        o.put("watchAppLabel", WatchApp.label(ctx))
        return o
    }

    /* ---------------- 开机 ---------------- */
    private fun bootState(ctx: Context): JSONObject {
        val sp = Prefs.app(ctx)
        val o = JSONObject()
        o.put("svcStartAt", fmt(sp.getLong(Prefs.P_SVC_START_AT, 0L)))
        o.put("svcStartReason", sp.getString(Prefs.P_SVC_START_REASON, "") ?: "")
        o.put("bootTryAt", fmt(sp.getLong(Prefs.P_BOOT_TRY_AT, 0L)))
        o.put("bootResult", sp.getString(Prefs.P_BOOT_RESULT, "") ?: "")
        return o
    }

    /* ---------------- 权限 ---------------- */
    /**
     * 这个应用是不是在「电池优化 / 省电」的白名单里。
     *
     * 不在名单里 = 系统随时可以把它清掉（force-stop），
     * 连看门狗的闹钟都会被一起取消。
     * 这台电视上实测过好几次「闸门自己停了」，最可能就是这一条没开。
     */
    private fun batteryIgnored(ctx: Context): Boolean {
        return try {
            /* minSdk 是 24（Android 7.0），本来就高于 M（23），不用再判断 */
            val pm = ctx.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
            pm.isIgnoringBatteryOptimizations(ctx.packageName)
        } catch (e: Throwable) {
            false
        }
    }

    private fun permsState(ctx: Context): JSONObject {
        val o = JSONObject()
        o.put("overlay", Settings.canDrawOverlays(ctx))
        /* 电池优化白名单：不在名单里，应用退到后台就会被清掉。
           这是这台电视上「闸门莫名其妙停了」最可能的原因，
           所以单独报出来，家长在电视上就能一眼看到。 */
        o.put("batteryIgnored", batteryIgnored(ctx))
        val notif = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ctx.checkSelfPermission("android.permission.POST_NOTIFICATIONS") ==
                PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        o.put("notification", notif)
        val granted = JSONArray()
        val requested = JSONArray()
        try {
            val pi = ctx.packageManager.getPackageInfo(
                ctx.packageName,
                PackageManager.GET_PERMISSIONS
            )
            val req = pi.requestedPermissions ?: emptyArray()
            for (p in req) {
                requested.put(p)
                if (ctx.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) granted.put(p)
            }
        } catch (e: Exception) { /* 读不到就空着 */ }
        o.put("granted", granted)
        o.put("requested", requested)
        return o
    }

    /* ---------------- 做题记录（只取摘要） ---------------- */
    private fun tvState(ctx: Context): JSONObject {
        val tv = Kv.readTv(Prefs.tv(ctx))
        val o = JSONObject()
        val gs = tv.optJSONObject("gateState")
        o.put("gateState", gs ?: JSONObject())
        val daily = tv.optJSONObject("daily") ?: JSONObject()
        /* ⚠️ 这里**不能**用 JSONArray(daily.keys())：
         *   创维 A4101（Android 9）上的 org.json 实现不吃 Collection 构造器，
         *   直接抛 "Not a primitive array"（真机踩过：整个 tv 段都没了）。
         *   自己一个个 put，稳。 */
        val keys = JSONArray()
        for (k in daily.keys()) keys.put(k)
        o.put("dailyKeys", keys)
        o.put("progressCount", (tv.optJSONObject("progress") ?: JSONObject()).length())
        return o
    }

    /* ---------------- 生效时段 ---------------- */
    /**
     * 现在是不是在生效时段里。
     *
     * 规则和 js/tv-core.js 的 inActiveWindow() 一模一样：
     *   起 = 止 → 不限制；起 < 止 → 闭区间；起 > 止 → 跨零点。
     */
    private fun activeState(ctx: Context): JSONObject {
        val cfg = Kv.readCfg(Prefs.tv(ctx))
        val g = cfg.optJSONObject("gate") ?: JSONObject()
        val from = g.optString("activeFrom", "19:00")
        val to = g.optString("activeTo", "21:30")
        val cal = Calendar.getInstance()
        val nowSec = cal.get(Calendar.HOUR_OF_DAY) * 3600 + cal.get(Calendar.MINUTE) * 60
        val f = parseHM(from)
        val t = parseHM(to)
        val inWindow = if (f == t) {
            true
        } else if (f < t) {
            nowSec >= f && nowSec < t
        } else {
            nowSec >= f || nowSec < t
        }
        val o = JSONObject()
        o.put("from", from)
        o.put("to", to)
        o.put("now", String.format(
            Locale.US, "%02d:%02d", cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE)
        ))
        o.put("inWindow", inWindow)
        o.put("note", if (inWindow) {
            "现在在生效时段里，到点会弹题"
        } else {
            "现在不在生效时段里，到点不会弹题（把时段调宽一点再试）"
        })
        return o
    }

    private fun parseHM(s: String): Int {
        val p = s.split(":")
        val h = (p.getOrNull(0) ?: "0").toIntOrNull() ?: 0
        val m = (p.getOrNull(1) ?: "0").toIntOrNull() ?: 0
        return h * 3600 + m * 60
    }

    private fun fmt(ts: Long): String {
        if (ts <= 0L) return ""
        return SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date(ts))
    }
}
