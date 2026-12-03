package com.kids.quizgate

import android.content.Context
import android.content.SharedPreferences

/**
 * 网页那套 KV 的安卓版。
 *
 * key 名必须和网页**一模一样**（kb_tv_cfg_v1 / kb_tv_v2 / kb_state_v1），
 * 不然网页和安卓就是两份数据：家长在手机上改了设置，电视上还是旧的。
 * 这三个 key 是网页 js/tv-core.js 和 js/kb-bridge.js 之间的约定，改一个就得改另一个。
 *
 * 另外单独开一个 prefs 文件放「App 自己的设置」（端口、token），
 * 不跟做题记录混在一起，免得清记录时把端口也清了。
 */
object Prefs {

    /* —— 和网页共享的三个 key —— */
    const val CFG_KEY = "kb_tv_cfg_v1"
    const val TV_KEY = "kb_tv_v2"
    const val OLD_TV_KEY = "kb_tv_v1"
    const val APP_KEY = "kb_state_v1"

    /* —— App 自己的设置 —— */
    const val PREFS_TV = "kb_tv"     // 和网页共享的那三个 key
    const val PREFS_APP = "kb_app"   // 端口、token、开关
    const val P_PORT = "port"
    const val P_TOKEN = "token"
    /**
     * 「家长启用过闸门」——开机自启就靠它。
     *
     * 为什么要单独记：
     *   家长在页面上点过「停止闸门」，意思是「这段时间别管我」。
     *   那电视下次开机也就不该偷偷爬起来弹题。
     */
    const val P_ENABLED = "enabled"
    const val P_SEEN_ONBOARD = "seen_onboard"
    const val P_GATE_MODE = "gate_mode"

    /** 开机以后是不是先出一批题（默认要） */
    const val P_BOOT_QUIZ = "boot_quiz"

    /** 「更多设置」是不是展开着（默认收起，主页才干净） */
    const val P_MORE_OPEN = "more_open"

    /* —— 「开机自启」的诊断记录 ——
       电视上看不到日志，只能把上次开机到底发生了什么显示在首页上。 */
    const val P_SVC_START_AT = "svc_start_at"        // 服务最近一次起来的时间
    const val P_SVC_START_REASON = "svc_start_reason" // 是「开机自动」还是「手动启动」……
    const val P_BOOT_TRY_AT = "boot_try_at"           // 最近一次收到开机广播的时间
    const val P_BOOT_RESULT = "boot_result"           // 那一次的结果（成功 / 为什么没启动）

    /* —— 远程诊断 ——

       「免口令诊断」：开着以后，同一个 Wi-Fi 下**不用口令**也能读诊断信息。
       为什么要有它：这台电视没有 USB 口、也开不了网络 ADB，
       能连上它的唯一办法就是它自己的局域网服务；
       让维护者少一次「把 8 位口令念出来」的来回，比什么都要紧。
       注意：只放宽**只读的诊断接口**，
       改设置（/api/config）、清记录（/api/reset）这些仍然必须对口令。
    */
    const val P_DIAG_OPEN = "diag_open"

    /** 上一次弹层失败的原因（存盘：服务被杀之后也还在） */
    const val P_LAST_ERROR = "last_error"

    /** 上一次弹题发生了什么（尤其是「弹层空弹」这种屏幕上完全看不见的故障） */
    const val P_LAST_GATE_NOTE = "last_gate_note"
    const val P_LAST_GATE_NOTE_AT = "last_gate_note_at"

    /** 上一次崩溃的堆栈（电视上没有 logcat，只能让应用自己记下来） */
    const val P_LAST_CRASH = "last_crash"
    const val P_LAST_CRASH_AT = "last_crash_at"

    /* —— 看门狗心跳 ——
       「闹钟没响」和「闹钟响了但拉不起来」是两回事：
       前者说明 ROM 把我们强杀了（force-stop 会取消所有闹钟），
       那种情况只有家长手动打开 App 才能恢复，必须去加 ROM 的白名单。
       所以把心跳单独记下来，诊断里能一眼分清。 */
    const val P_WATCHDOG_AT = "watchdog_at"        // 最后一次看门狗响的时间
    const val P_WATCHDOG_RESCUE_AT = "watchdog_rescue_at"  // 最后一次把服务救回来的时间
    const val P_WATCHDOG_FAIL = "watchdog_fail"    // 看门狗拉起服务失败的原因

    /**
     * 上一次**真的弹出来过**的是哪条路。
     *
     * 为什么记这个：
     *   四条路不是每次都要重新试的。
     *   真机实测（nubia Z80）结论是：悬浮窗没权限、全屏通知被系统忽略、
     *   **只有「后台开全屏页」能通**。
     *   如果每次都按固定顺序从头试，每次都要先白等一轮（还要发一条没人看的通知）。
     *   记住上次通的那条，下次直接走它——省时间，也少折腾系统。
     */
    const val P_LAST_GATE_PATH = "last_gate_path"

    const val DEFAULT_PORT = 8788

    /* 弹层有几种做法，见 GateActivity / QuizDreamService 的说明 */
    const val MODE_OVERLAY = "overlay"    /* 悬浮窗：盖上去，底下视频照常播（默认） */
    const val MODE_FS = "fs"              /* 全屏通知：不要权限，由系统弹，电视上最稳 */
    const val MODE_ACTIVITY = "activity"  /* 全屏页：直接开 Activity，弹题时视频会暂停 */
    const val MODE_DREAM = "dream"        /* 系统屏保：电视要能选应用才行 */

    fun tv(ctx: Context): SharedPreferences =
        ctx.getSharedPreferences(PREFS_TV, Context.MODE_PRIVATE)

    fun app(ctx: Context): SharedPreferences =
        ctx.getSharedPreferences(PREFS_APP, Context.MODE_PRIVATE)

    /** 端口：家长可以在 App 里改 */
    fun port(ctx: Context): Int = app(ctx).getInt(P_PORT, DEFAULT_PORT)

    /**
     * 访问口令：第一次启动时随机生成，之后一直用。
     * 用于首次初始化和已配对电脑维护；手机日常使用家长密码与短时会话登录。
     */
    fun token(ctx: Context): String {
        val sp = app(ctx)
        val old = sp.getString(P_TOKEN, null)
        if (!old.isNullOrEmpty()) return old
        val t = randomToken()
        sp.edit().putString(P_TOKEN, t).apply()
        return t
    }

    fun setToken(ctx: Context, t: String) {
        app(ctx).edit().putString(P_TOKEN, t).apply()
    }

    /**
     * 弹层用哪种方式：悬浮窗，还是备用全屏页。
     *
     * 默认悬浮窗。真机上要是发现「点了没反应」，多半是这台电视不给悬浮窗权限，
     * 那就切到备用全屏页——代价是弹题时会把视频 App 顶到后台。
     */
    fun gateMode(ctx: Context): String =
        app(ctx).getString(P_GATE_MODE, MODE_OVERLAY) ?: MODE_OVERLAY

    fun setGateMode(ctx: Context, mode: String) {
        app(ctx).edit().putString(P_GATE_MODE, mode).apply()
    }

    /**
     * 开机以后先出一批题吗？
     *
     * 主循环是「开机 → 先做题 → 做完给一段看电视时间 → 时间到再做题」，
     * 所以默认是要的。家长不想（孩子起床就看片）可以关掉。
     */
    fun bootQuiz(ctx: Context): Boolean =
        app(ctx).getBoolean(P_BOOT_QUIZ, true)

    fun setBootQuiz(ctx: Context, on: Boolean) {
        app(ctx).edit().putBoolean(P_BOOT_QUIZ, on).apply()
    }

    /** 免口令诊断：开了以后，同一 Wi-Fi 下不用口令也能读诊断信息（测试版默认开启） */
    fun diagOpen(ctx: Context): Boolean =
        app(ctx).getBoolean(P_DIAG_OPEN, BuildConfig.DEBUG)

    fun setDiagOpen(ctx: Context, on: Boolean) {
        app(ctx).edit().putBoolean(P_DIAG_OPEN, on).apply()
    }

    /** 上次真弹出来过的那条路（空 = 还没试过） */
    fun lastGatePath(ctx: Context): String =
        app(ctx).getString(P_LAST_GATE_PATH, "") ?: ""

    fun setLastGatePath(ctx: Context, path: String) {
        app(ctx).edit().putString(P_LAST_GATE_PATH, path).apply()
    }

    private fun randomToken(): String {
        val chars = "abcdefghijkmnpqrstuvwxyz23456789"   // 去掉容易看错的 l/o/0/1
        val sb = StringBuilder()
        val rnd = java.util.Random()
        repeat(8) { sb.append(chars[rnd.nextInt(chars.length)]) }
        return sb.toString()
    }
}
