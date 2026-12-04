package com.kids.quizgate

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Point
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.DisplayMetrics
import android.util.Log
import android.view.KeyEvent
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebView
import android.widget.FrameLayout
import org.json.JSONObject

/**
 * 常驻服务：看片计时 + 拉起全屏答题遮罩 + 开局域网 HTTP 服务。
 *
 * 分工（很重要，别改反了）：
 *   安卓这边只干「笨活」——计时循环、开关窗口、收发数据。
 *   **所有规则（生效时段、每日额度、弹几题、难度自适应）都在网页那套 js/tv-core.js 里。**
 *   做法是：服务里藏一个看不见的 WebView 加载 brain.html，
 *   它按 tv-core.js 的规则判断「该不该弹了」，该弹时通知原生，原生再开全屏遮罩。
 *
 * 为什么不把规则写成 Kotlin：
 *   写两遍就一定会走样（网页改了、这边没改，表现就是「设置不生效」）。
 *   一份规则、两处调用，是这个项目最值钱的设计。
 *
 * 弹层为什么用悬浮窗而不是开一个 Activity：
 *   开 Activity 会把电视上的视频 App 顶到后台，视频可能直接暂停。
 *   悬浮窗是盖在上面，底下的视频照常播。
 */
class GateService : Service(), WebHost {

    companion object {
        const val ACTION_START = "com.kids.quizgate.action.START"
        const val ACTION_STOP = "com.kids.quizgate.action.STOP"
        const val ACTION_RELOAD = "com.kids.quizgate.action.RELOAD"

        /* 弹层窗口的真实尺寸（诊断用）。
           电视屏幕是 1920×1080，如果这里读到的是 ~1000×910，
           说明悬浮窗窗口没铺满（不是网页 CSS 的问题）。 */
        @Volatile
        var overlayWinW = 0

        @Volatile
        var overlayWinH = 0

        @Volatile
        var overlayScreenW = 0

        @Volatile
        var overlayScreenH = 0

        /**
         * 测试用：立刻弹一次题，不用等计时到点。
         *
         * 走「服务」这条路而不是在启动器页面里直接弹——
         *   悬浮窗只有服务里才有（窗口管理器、遮罩都在那边），
         *   而且这样顺带把服务也拉起来了，不用先手动点「启动闸门」。
         */
        const val ACTION_TEST_GATE = "com.kids.quizgate.action.TEST_GATE"

        /**
         * 开机自启用的动作（BootReceiver 发过来的）。
         *
         * 和普通启动的区别只有一个：**开机后要先出一批题**。
         * 主循环是「开机 → 先做题 → 做完给一段看电视时间 → 时间到再做题」，
         * 开机这一批就是入场券。
         */
        const val ACTION_BOOT = "com.kids.quizgate.action.BOOT"

        /** 开机后等多久出第一道题。电视开机那几秒桌面还在加载，太早弹会失败。 */
        private const val BOOT_QUIZ_DELAY_MS = 3000L

        /** 弹层防呆：多久检查一次「有没有人在作答」 */
        private const val GATE_IDLE_CHECK_MS = 30000L

        /** 无作答时长仅供诊断，未完成题目不自动放行。 */

        /** 「接着弹没做完的题」之后，等多久看看弹出来没有 */
        private const val GATE_OPEN_PROBE_MS = 4000L

        /** 开机出题最多试几次（系统没准备好时会重试） */
        private const val BOOT_QUIZ_MAX_TRIES = 3

        /** 重试之间隔多久 */
        private const val BOOT_QUIZ_RETRY_MS = 20000L

        /** 发出「进屏保」之后等多久看它到底起没起（毫秒） */
        private const val DREAM_PROBE_MS = 3000L

        /** 发出「开全屏页」之后等多久看它是不是真创建了（毫秒） */
        private const val ACTIVITY_PROBE_MS = 1500L
        const val CHANNEL_ID = "kb_gate_channel"

        /**
         * 全屏通知专用渠道。
         *
         * 为什么单独一个渠道：普通那个渠道是 LOW 优先级（别在电视上抢画面），
         * 而全屏通知必须走高优先级渠道，系统才肯在屏幕亮着的时候直接弹出 Activity。
         */
        const val CHANNEL_ID_FS = "kb_gate_fs_channel"
        private const val NOTIF_ID = 1001
        const val FS_NOTIF_ID = 1002
        private const val TAG = "KBGateService"

        /** 网页资源在 assets 里的位置（由 tools/sync-android-assets.mjs 同步过来） */
        const val ASSET_ROOT = "file:///android_asset/www/"

        /** 服务是不是在跑（给启动器页面看状态用） */
        @Volatile
        var running: Boolean = false
            private set

        /**
         * 孩子/家长是不是正在用我们自己的 App。
         *
         * 为什么用静态变量而不是广播：
         *   启动器页面和服务在同一个进程里，一个变量就够了。
         *   用广播反而多两个坑——Android 13 起注册广播必须声明导出标志，
         *   而且外部 App 可以伪造我们的广播来改这个状态。
         */
        @Volatile
        var appInForeground: Boolean = false
        @Volatile var managementVisible: Boolean = false

        /**
         * 上一次弹层为什么没弹起来（空 = 上次是好的）。
         *
         * 为什么要有它：电视上没日志可看，用户只能看到屏幕。
         * 把失败原因摆到启动器页面上，下一次反馈就能一击命中，
         * 不用来回猜「是没权限、还是网页没加载、还是系统不让起」。
         */
        @Volatile
        var lastError: String = ""
        @Volatile var foregroundActive = false

        /**
         * 备用弹层（GateActivity）是不是开着。
         *
         * 用来防止连开两层：网页那边自己也会判断，但原生这边多一道更保险。
         */
        @Volatile
        var activityAlive: Boolean = false

        @Volatile
        var activityVisible: Boolean = false

        fun watchStatusSnapshot(ctx: Context): JSONObject =
            live?.status?.snapshot() ?: WatchStatus.defaultSnapshot(ctx)

        internal fun buildGatePathOrder(
            hasOverlay: Boolean,
            returningToActivity: Boolean,
            preferOverlay: Boolean,
            mode: String,
            last: String
        ): List<String> {
            val order = LinkedHashSet<String>()
            if (returningToActivity) order.add(Prefs.MODE_ACTIVITY)
            if (hasOverlay) {
                if (preferOverlay) order.add(Prefs.MODE_OVERLAY)
                if (mode != Prefs.MODE_DREAM) order.add(mode)
                if (last.isNotEmpty() && last != Prefs.MODE_DREAM) order.add(last)
                order.add(Prefs.MODE_FS)
                order.add(Prefs.MODE_OVERLAY)
                order.add(Prefs.MODE_ACTIVITY)
            } else {
                // 部分电视（如海信 VIDAA）重启后清空悬浮窗开关，此时先走全屏通道避免无谓失败留错。
                if (last.isNotEmpty() && last != Prefs.MODE_DREAM && last != Prefs.MODE_OVERLAY) order.add(last)
                if (mode != Prefs.MODE_DREAM && mode != Prefs.MODE_OVERLAY) order.add(mode)
                order.add(Prefs.MODE_FS)
                order.add(Prefs.MODE_ACTIVITY)
                order.add(Prefs.MODE_OVERLAY)
            }
            return order.toList()
        }

        /**
         * 悬浮窗遮罩是不是开着（诊断报告要看）。
         */
        @Volatile
        var overlayShowing: Boolean = false

        /**
         * 距离上次「有作答进展」过了多少秒（诊断用；-1 = 弹层没开着）。
         *
         * 放在伴生对象里：诊断接口是静态访问的。
         */
        @Volatile
        var gateIdleSec: Long = -1L

        /**
         * 弹层收到过几个按键（诊断用）。
         *
         * 「弹层出来了但遥控器一点反应都没有」有两种完全不同的原因：
         *   · 网页没加载出来（画面是空的/白的）
         *   · 网页加载好了，但**按键根本没进到 WebView**（焦点问题）
         * 这两种在电视上都表现为「弹层有问题」，肉眼很难分。
         * 这个计数是 0 → 一定是焦点问题；不是 0 → 网页在正常接收按键。
         */
        @Volatile
        var overlayKeyCount: Int = 0

        /** 最后一次收到的键是什么、什么时候收到的 */
        @Volatile
        var overlayLastKey: String = ""

        @Volatile
        var overlayLastKeyAt: Long = 0L

        /**
         * 正在跑的服务实例。
         *
         * 为什么要暴露出去：局域网接口要能
         *   · 读到服务内部的状态（弹层开着没、失败原因是什么）
         *   · **单独实测某一条弹层路**（四种方式哪条在这台电视上能通）
         * 这些都只能问活着的实例。服务没跑的时候这里是 null，
         * 诊断报告会照实写「服务没在跑」，不会假装一切正常。
         */
        @Volatile
        var live: GateService? = null
    }

    private val handler = Handler(Looper.getMainLooper())
    private var status: WatchStatus? = null
    private var brainReady = false
    private var lastBrainPaused: Boolean? = null
    private var screenReceiver: android.content.BroadcastReceiver? = null
    private var pulseCount = 0
    private var capturePrepared = false
    private var backgroundGuard: BoxBackground.Guard? = null

    private var nextBrainTickAt=0L
    private var brainTickStartedAt=0L
    private var brainTickInFlight=false
    private var brainTickTicket=0L
    private var brainConfigDirty=false
    data class WatchClock(val at: Long, val remaining: Int?, val reason: String, val child: String) {
        fun remainingNow(): Int? = remaining?.let { (it - ((android.os.SystemClock.uptimeMillis() - at) / 1000L).toInt()).coerceAtLeast(0) }
    }
    @Volatile var watchClock: WatchClock? = null
        private set
    private val ruleChanges=android.content.SharedPreferences.OnSharedPreferenceChangeListener { _,key ->
        if(key==FamilyStore.KEY||key==RewardStore.KEY||key==Prefs.CFG_KEY||key?.endsWith("_"+Prefs.CFG_KEY)==true)notifyConfigChanged()
    }
    /** At most one timer evaluation; elapsed time remains owned by the shared JS rules. */
    private fun requestBrainTick(force:Boolean=false){
        val page=brain ?: return
        if(!brainReady)return
        val now=android.os.SystemClock.uptimeMillis()
        if(brainTickInFlight)return
        if(!force&&(appInForeground||!screenOn||gateOpen||now<nextBrainTickAt))return
        brainTickInFlight=true;brainTickStartedAt=now;brainConfigDirty=false
        val ticket=++brainTickTicket
        try{page.evaluateJavascript("window.KBBrain && window.KBBrain.tickSnapshot()") { value ->
            if(brain!==page||ticket!=brainTickTicket)return@evaluateJavascript
            brainTickInFlight=false
            val snapshot = value?.let { runCatching { JSONObject(it) }.getOrNull() }
            val delay = snapshot?.optLong("delayMs", 1000L)?.coerceIn(1000L, 5000L) ?: 1000L
            nextBrainTickAt=if(brainConfigDirty)0L else brainTickStartedAt+delay
            if (!brainConfigDirty) {
                watchClock = snapshot?.let { WatchClock(brainTickStartedAt, it.optInt("remainingSeconds", -1).takeIf { sec -> sec >= 0 },
                    it.optString("clockReason", "unknown"), it.optString("countingChild")) }
            }
            if(brainConfigDirty)handler.post{requestBrainTick(true)}
        }}catch(e:Exception){brainTickInFlight=false;nextBrainTickAt=now+1000L;Log.w(TAG,"计时驱动失败",e)}
    }
    private val pulse=object:Runnable{
        override fun run(){
            if(!running)return
            try{
                applyPause();requestBrainTick(brainConfigDirty)
                val clock = watchClock
                val remaining = clock?.remainingNow()
                val text = when {
                    appInForeground || !screenOn || gateOpen -> "观看计时已暂停"
                    !brainReady || clock == null -> "正在读取观看计时"
                    remaining == null -> "观看计时已暂停"
                    else -> {
                        "练习倒计时 " + String.format(java.util.Locale.ROOT, "%02d:%02d", remaining / 60, remaining % 60)
                    }
                }
                status?.update(text, appInForeground || gateOpen || activityVisible || LearningVideoActivity.visible, screenOn)
                if(++pulseCount%5==0)Prefs.app(this@GateService).edit().putLong("service_heartbeat_at",System.currentTimeMillis()).apply()
            }catch(e:Exception){Log.w(TAG,"计时驱动失败",e)}
            handler.postDelayed(this,1000)
        }
    }

    /** 和网页共享的那份存储 */
    override val prefs by lazy { Prefs.tv(this) }

    /** 隐藏的「脑子」：负责计时和判断 */
    private var brain: WebView? = null

    /** 全屏遮罩（弹层） */
    private var overlayRoot: FrameLayout? = null
    private var overlay: WebView? = null
    private var wm: WindowManager? = null

    /** 局域网 HTTP 服务：由 HttpHost 统一托管（进程级，不跟着服务生死） */

    /** 屏幕是亮的吗 */
    @Volatile
    private var screenOn = true

    /**
     * 弹层是不是正开着。
     *
     * 为什么要单独记一个：
     *   悬浮窗模式下，我们的 App 并没有在前台（底下是别的 App），
     *   但孩子正在答题——这会儿**不该继续算看片时长**。
     *   所以暂停条件是三个：我们在前台 / 屏幕灭了 / 正在答题。
     */
    @Volatile
    private var gateOpen = false

    /**
     * 开机那一批题还没弹出去。
     *
     * 为什么要有这么一个「待发」状态：
     *   很多电视开机时是待机状态（屏幕黑的），或者桌面还在加载。
     *   这时候弹题多半失败（后台不能弹界面 / 页面还没准备好）。
     *   所以开机那一刻先记下「欠着一批题」，
     *   等屏幕真的亮了再弹——孩子看到的第一个东西就是题目，这才是对的顺序。
     */
    @Volatile
    private var bootQuizPending = false

    /** 开机出题已经试了几次（最多三次，见 fireBootQuiz） */
    @Volatile
    private var bootQuizTries = 0

    /** 上次安排「开机出题」的时间（一分钟内不重复安排） */
    @Volatile
    private var lastBootQuizAt = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        /* 先装崩溃自取器：电视上没有 logcat，崩了只有这儿能留下证据 */
        CrashCatcher.install(this)
        wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        screenOn = (getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isInteractive
        createChannel()
        startForegroundCompat()
        /* 计时基准要先对齐，再让「脑子」起来——顺序反了会把关机那段时间算成看电视 */
        syncTickBase()
        ensureBrain()
        live = this
        startHttp()
        registerReceivers()
        running = true
        prefs.registerOnSharedPreferenceChangeListener(ruleChanges)
        status = WatchStatus(this)
        handler.post(pulse)
        noteStarted("服务启动")
        backgroundGuard = BoxBackground.Guard(this).also { it.start() }
        // 这台低内存创维在压力下会回收悬浮窗进程；答题期间使用前台 Activity。
        val appPrefs = Prefs.app(this)
        if (!appPrefs.getBoolean("low_memory_gate_migrated", false)) {
            val info = android.app.ActivityManager.MemoryInfo()
            (getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).getMemoryInfo(info)
            if (info.totalMem <= 1536L * 1024 * 1024 && BoxBackground.snapshot(this).optBoolean("supported")) {
                Prefs.setGateMode(this, Prefs.MODE_ACTIVITY)
                Prefs.setLastGatePath(this, Prefs.MODE_ACTIVITY)
            }
            appPrefs.edit().putBoolean("low_memory_gate_migrated", true).apply()
        }
        /* 挂上看门狗：以后进程被 ROM 杀了，闹钟会把它拉回来
           （这台创维 A4101 跳个系统设置页就能把我们杀掉）。 */
        WatchdogReceiver.schedule(this)
        Log.i(TAG, "服务已创建")
        /* 存档里要是有一批没做完的题，接着弹出来。
           （这台 ROM 天天杀进程，弹层开着被杀的话 pending 就留下了，
             而网页那边「有 pending 就不再出题」的规则会让闸门从此哑火。） */
        resumePendingTask()
    }

    /**
     * 用户把我们的应用从「最近任务」里划掉了。
     *
     * Android 会先回调这里，再决定要不要停掉服务。
     * 我们在这里重新启动自己——划掉应用不等于「不要闸门管我」
     * （家长主动停闸门是首页上那个按钮，走的是 ACTION_STOP）。
     *
     * 不这么做的话，孩子在电视上玩两下、顺手划掉我们的应用，
     * 闸门就静悄悄失效了，家长完全看不出来。
     */
    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        if (!Prefs.app(this).getBoolean(Prefs.P_ENABLED, false)) return
        try {
            val i = Intent(this, GateService::class.java).setAction(ACTION_START)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(i)
            } else {
                startService(i)
            }
            Log.i(TAG, "应用被划掉，已把自己重新拉起来")
        } catch (e: Exception) {
            Log.w(TAG, "划掉后重启失败", e)
        }
    }

    /**
     * 记一笔「闸门现在开着，而且是怎么起来的」。
     *
     * 为什么服务自己要记：
     *   之前这个标志只在「启动闸门」那个按钮里置 true。
     *   结果是：家长只点了「立刻弹一次题（测试用）」去试效果，
     *   服务确实在跑、弹层也确实能弹——但标志还是 false，
     *   电视开机时 BroadcastReceiver 看到 false 就直接不起来了。
     *   （这个坑真实踩过：真机一切正常，开机没反应。）
     *
     * 现在改成：**只要服务在跑，就说明闸门是开着的**，
     * 记在这里。只有家长主动点「停止闸门」才会把它置回 false。
     */
    private fun noteStarted(reason: String) {
        try {
            Prefs.app(this).edit()
                .putBoolean(Prefs.P_ENABLED, true)
                .putLong(Prefs.P_SVC_START_AT, System.currentTimeMillis())
                .putString(Prefs.P_SVC_START_REASON, reason)
                .apply()
        } catch (e: Exception) { /* 忽略 */ }
    }

    /** 服务这次是因为什么起来的（电视上看不到日志，只能显示在首页上） */
    private fun reasonOf(i: Intent?): String = when (i?.action) {
        ACTION_BOOT -> "开机自动"
        ACTION_TEST_GATE -> "测试按钮"
        ACTION_RELOAD -> "重载资源"
        null -> "系统拉起"
        else -> "手动启动"
    }

    /**
     * 把计时的基准点对齐到「现在」。
     *
     * 为什么必须做这一步：
     *   「脑子」每秒记一次时间，记的是「上一次记到现在过了几秒」。
     *   关机到开机之间那几个小时，下一次 tick 一减就是几个小时，
     *   一下子就把「看电视时长」攒满了 → **一开机就弹题**（而且是误弹）。
     *   那不是「开机先做题」，那是把关机时间也算成了看电视。
     *
     * 怎么修：服务起来时把 lastTickAt 改成当前时间。
     *   已经攒下的 accumulatedSec 不动（那是真看过的），只是不再往里加关机时长。
     *
     * ⚠️ 必须在「脑子」加载之前做：
     *   脑子把状态读进内存后，每次 tick 都会把整份状态写回去，
     *   晚一步改就会被它覆盖掉。
     */
    private fun syncTickBase() {
        FamilyStore.alignClocks(prefs)
        try {
            val tv = Kv.readTv(prefs)
            val gs = tv.optJSONObject("gateState") ?: org.json.JSONObject()
            gs.put("lastTickAt", System.currentTimeMillis())
            tv.put("gateState", gs)
            Kv.writeTv(prefs, tv)
        } catch (e: Exception) {
            Log.w(TAG, "对齐计时基准失败", e)
        }
    }

    /* ---------------- 广播 ---------------- */
    /**
     * 只剩一个广播：屏幕开关。
     * 息屏了就不该算「看电视」——电视关着，孩子并没有在看。
     *
     * 这两个是**系统保护广播**，外部 App 发不了，所以不用加导出标志。
     * （前面那个「我们的 App 在不在前台」已经改成静态变量了，不用广播。）
     */
    private fun registerReceivers() {
        val screen = object : android.content.BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) {
                val action = intent?.action ?: return
                if (action == android.content.Intent.ACTION_SCREEN_ON) setScreenOn(true)
                if (action == android.content.Intent.ACTION_SCREEN_OFF) { SpeechPlayback.stop(); VoiceInput.cancel(); setScreenOn(false) }
            }
        }
        screenReceiver = screen
        val filter = android.content.IntentFilter().apply {
            addAction(android.content.Intent.ACTION_SCREEN_ON)
            addAction(android.content.Intent.ACTION_SCREEN_OFF)
        }
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(screen, filter, android.content.Context.RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(screen, filter)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                /* 家长主动停了 → 连看门狗也撤掉，
                   不然闹钟会把服务又拉回来，违背「我不要它管我」的意思。 */
                WatchdogReceiver.cancel(this)
                Prefs.app(this).edit().putBoolean(Prefs.P_ENABLED, false).apply()
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_RELOAD -> {
                /* 网页资源更新了（App 重新同步过），把脑子重新加载一遍 */
                restartBrain()
                return START_STICKY
            }
            ACTION_TEST_GATE -> {
                /* 测试用：不等计时到点，立刻弹一次题 */
                noteStarted("测试按钮")
                handler.post { showGate() }
                return START_STICKY
            }
            ACTION_BOOT -> {
                /* 开机自启：服务起来了，接着把「开机先出题」安排上 */
                noteStarted("开机自动")
                startForegroundCompat()
                scheduleBootQuiz()
                return START_STICKY
            }
        }
        /* 没有 action 的（系统把被杀的服务拉回来）：也记一笔，说明是系统拉起的 */
        noteStarted(reasonOf(intent))
        startForegroundCompat()
        ensureBrain()
        startHttp()
        return START_STICKY
    }

    override fun onDestroy() {
        SetupTrial.cancel("电视守护已停止。")
        running = false
        prefs.unregisterOnSharedPreferenceChangeListener(ruleChanges)
        live = null
        brainReady = false
        foregroundActive = false
        handler.removeCallbacksAndMessages(null)
        screenReceiver?.let { try { unregisterReceiver(it) } catch (_: Exception) { } }
        screenReceiver = null
        backgroundGuard?.close()
        backgroundGuard = null
        status?.close()
        status = null
        if (!Prefs.app(this).getBoolean(Prefs.P_ENABLED, false)) {
            GateActivity.dismissAutomatic()
            QuizDreamService.dismiss()
        }
        closeGate()
        releasePlaybackFocus()
        /* ⚠️ 这里**不要**停局域网服务：
             这个服务是「唯一能连上这台电视的通道」，
             而它最需要存在的时候，恰恰是闸门服务没跑起来的时候。
             （以前这里一停，端口就关，外面连都连不上，故障反而没法查。）
             端口跟着进程走，进程死了自然就没了。 */
        val oldBrain = brain
        brain = null
        oldBrain?.let { w ->
            runCatching {
                w.stopLoading()
                w.removeJavascriptInterface("KBAndroid")
                w.loadUrl("about:blank")
                w.removeAllViews()
                w.destroy()
            }
        }
        Log.i(TAG, "服务已停止")
        super.onDestroy()
    }

    /* ---------------- 通知 ---------------- */
    private fun createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(CHANNEL_ID) == null) {
            val ch = NotificationChannel(
                CHANNEL_ID,
                getString(R.string.notif_channel),
                NotificationManager.IMPORTANCE_LOW      /* 低优先级：别在电视上弹出通知抢画面 */
            )
            ch.setShowBadge(false)
            nm.createNotificationChannel(ch)
        }
        if (nm.getNotificationChannel(CHANNEL_ID_FS) == null) {
            val fs = NotificationChannel(
                CHANNEL_ID_FS,
                getString(R.string.notif_fs_channel),
                NotificationManager.IMPORTANCE_HIGH     /* 全屏通知必须高优先级，系统才肯直接弹 Activity */
            )
            fs.setShowBadge(false)
            fs.setSound(null, null)                  /* 别出声 */
            fs.enableVibration(false)
            fs.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            nm.createNotificationChannel(fs)
        }
    }

    private fun startForegroundCompat() {
        val pi = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val n: Notification = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
                .setContentTitle(getString(R.string.notif_title))
                .setContentText(getString(R.string.notif_text))
                .setSmallIcon(R.drawable.ic_stat_gate)
                .setContentIntent(pi)
                .setOngoing(true)
                .build()
        } else {
            /* Android 7 没有通知渠道，用老写法 */
            @Suppress("DEPRECATION")
            Notification.Builder(this)
                .setContentTitle(getString(R.string.notif_title))
                .setContentText(getString(R.string.notif_text))
                .setSmallIcon(R.drawable.ic_stat_gate)
                .setContentIntent(pi)
                .setOngoing(true)
                .build()
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val types = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE or
                    (if (capturePrepared) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION else 0)
                startForeground(NOTIF_ID, n, types)
            } else {
                startForeground(NOTIF_ID, n)
            }
            foregroundActive = true
        } catch (e: Exception) {
            foregroundActive = false
            lastError = "前台服务未启动：${e.message}"
            Log.w(TAG, "前台服务启动失败", e)
        }
    }

    fun prepareScreenCapture() { capturePrepared = true; startForegroundCompat() }

    /* ---------------- 「脑子」 ---------------- */
    /* 开 JS 是必须的：整个规则引擎就是网页里的 JS。
       加载的页面全是 App 自己的 assets（file:///android_asset/www/），
       没有任何外部来源，所以 lint 那个 XSS 提示在这里不成立。 */
    @Suppress("SetJavaScriptEnabled")
    private fun ensureBrain() {
        if(LearningVideoActivity.hasOpenPages())return
        if (brain != null) return
        val w = makeAppWebView(this) { msg ->
            Log.e(TAG, "脑子网页加载失败：$msg")
        }
        w.setBackgroundColor(Color.WHITE)
        brain = w
        brainReady = false
        brainTickInFlight=false;nextBrainTickAt=0L;watchClock=null
        lastBrainPaused = null
        w.loadUrl(ASSET_ROOT + "brain.html")
        Log.i(TAG, "脑子已启动")
    }

    private fun restartBrain() {
        brain?.destroy()
        brain = null
        ensureBrain()
    }

    /** 课程期间看片计时本来就暂停；只保留原生守护和连接，不保留额外网页。 */
    fun refreshCourseMemory(){
        if(LearningVideoActivity.hasOpenPages()){
            brainReady=false;lastBrainPaused=null
            val old=brain;brain=null
            runCatching{old?.stopLoading();old?.removeJavascriptInterface("KBAndroid");old?.destroy()}
        }else if(running){syncTickBase();ensureBrain()}
    }

    override fun onTrimMemory(level:Int){
        super.onTrimMemory(level)
        if(level>=android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW){
            CourseScriptLoader.trimMemory();OfficialCourseLibrary.trimMemory();BankStore.trimMemory();OfficialCatalog.trimMemory()
            if(LearningVideoActivity.hasOpenPages()){GateActivity.releaseForCourse();refreshCourseMemory()}
        }
    }

    fun onRendererLost(view: WebView) {
        if (brain === view) {
            brainReady = false
            lastBrainPaused = null
            brain = null
            view.destroy()
            handler.postDelayed({ if (running) ensureBrain() }, 1000)
        } else if (overlay === view) {
            closeGate()
            handler.postDelayed({ if (running) resumePendingTask() }, 1000)
        } else {
            (view.parent as? ViewGroup)?.removeView(view)
            view.destroy()
        }
    }

    /**
     * 孩子进了我们自己的 App（家长在设置页面）→ 暂停计时。
     * 「孩子在看别的 App」→ 恢复计时。
     */
    fun setOurAppForeground(foreground: Boolean) {
        if (!foreground) backgroundGuard?.ensure()
        appInForeground = foreground
        applyPause()
    }

    fun setScreenOn(on: Boolean) {
        if (!on) {
            LearningTasks.pauseReading()
            releasePlaybackFocus()
        }
        screenOn = on
        applyPause()
        /* 开机时电视可能在待机，屏幕一亮就该把第一道题补上 */
        if (on) {
            fireBootQuiz()
            ensurePendingActivityVisible()
        }
    }

    /**
     * 安排「开机先出题」。
     *
     * 为什么不是开机立刻弹：
     *   服务从用户已解锁的开机入口启动，留三秒给题库初始化；
     *   没弹出来由现有重试处理，不再固定多等十二秒。
     *   要是这期间电视还在待机，就等屏幕亮了再弹。
     */
    private fun scheduleBootQuiz() {
        if (!Prefs.bootQuiz(this)) {
            Log.i(TAG, "开机出题：家长关掉了，跳过")
            return
        }
        /* 兜底闹钟会在 20 秒后再发一次 ACTION_BOOT，
           一分钟之内不重复安排，免得同一批题弹两遍。 */
        val now = System.currentTimeMillis()
        if (now - lastBootQuizAt < 60000L) {
            Log.i(TAG, "开机出题：一分钟内已经安排过了，不重复")
            return
        }
        lastBootQuizAt = now
        FamilyStore.bootReady(prefs)
        bootQuizPending = true
        handler.postDelayed({
            if (!running) return@postDelayed
            if (screenOn) fireBootQuiz()
            /* 屏幕还没亮：留着 bootQuizPending，等 SCREEN_ON 那一刻再弹 */
        }, BOOT_QUIZ_DELAY_MS)
        Log.i(TAG, "开机：已安排第一道题")
    }

    /** 真正把开机那一批题弹出来（只弹一次） */
    private fun fireBootQuiz() {
        if (!bootQuizPending) return
        if (managementVisible || ParentGuard.nativeAllowed()) {
            handler.postDelayed({ if (running) fireBootQuiz() }, 1000); return
        }
        Log.i(TAG, "开机出题（第 ${bootQuizTries + 1} 次）")
        showGate()
        if (gateOpen) {
            bootQuizPending = false
            bootQuizTries = 0
            return
        }
        /* 没弹出来：开机那会儿系统还没准备好，过一会儿再试。
           最多试三次，不然就一直弹个没完。 */
        bootQuizTries++
        if (bootQuizTries >= BOOT_QUIZ_MAX_TRIES) {
            Log.e(TAG, "开机出题试了 $bootQuizTries 次都没弹出来：$lastError")
            bootQuizPending = false
            return
        }
        handler.postDelayed({ if (running) fireBootQuiz() }, BOOT_QUIZ_RETRY_MS)
    }

    private fun applyPause() {
        val paused = appInForeground || !screenOn || gateOpen
        if (!brainReady || lastBrainPaused == paused) return
        lastBrainPaused = paused
        nextBrainTickAt=0L;watchClock=null
        if (brainTickInFlight) brainConfigDirty = true
        val js = if (paused) {
            "window.KBBrain && window.KBBrain.pause();"
        } else {
            "window.KBBrain && window.KBBrain.resume();"
        }
        val apply = Runnable {
            try {
                brain?.evaluateJavascript(js, null)
            } catch (e: Exception) {
                lastBrainPaused = null
                Log.w(TAG, "暂停/恢复失败", e)
            }
        }
        if (Looper.myLooper() == Looper.getMainLooper()) apply.run() else handler.post(apply)
    }

    /* ---------------- 全屏遮罩 ---------------- */
    /**
     * 弹题：开一个盖满屏幕的悬浮窗，里面是 gate.html。
     * ?build=1 的意思是「这批题还没建，现场建一批」。
     */
    @Suppress("SetJavaScriptEnabled")
    private fun showGateOverlay() {
        if (overlayRoot != null) return     // 已经弹着了，别叠两层
        val manager = wm ?: return
        try {
            val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            } else {
                @Suppress("DEPRECATION")
                WindowManager.LayoutParams.TYPE_PHONE
            }
            /* ⚠️ 这里**不能**用 MATCH_PARENT。
             *
             * 真机截屏查出来的：这台 ROM 的 MATCH_PARENT 给的不是整块屏幕——
             * 实测弹层窗口只有 ~1080×910（物理屏幕是 1920×1080），
             * 于是答题卡片只占屏幕左上角，右半屏全空，
             * 孩子看着像「题没做完」或者「屏幕坏了」。
             *
             * 所以改成**显式用屏幕的真实物理尺寸**，
             * 再补上 LAYOUT_IN_SCREEN / LAYOUT_NO_LIMITS，逼它铺满。
             * 诊断里的 overlayWinW/H 就是为了盯住这个值：
             * 装上后读一次就知道到底是窗口小，还是网页里的 CSS 没铺开。 */
            val real = Point()
            manager.defaultDisplay.getRealSize(real)
            val lp = WindowManager.LayoutParams(
                if (real.x > 0) real.x else WindowManager.LayoutParams.MATCH_PARENT,
                if (real.y > 0) real.y else WindowManager.LayoutParams.MATCH_PARENT,
                type,
                /* 注意：故意不加 FLAG_NOT_TOUCH_MODAL —— 加上就意味着
                   弹层外面的触摸会漏给底下的视频，那孩子就能点着视频了。
                   也不加 FLAG_SHOW_WHEN_LOCKED：息屏时「脑子」本来就暂停计时，
                   没必要把弹层盖到锁屏上（那个 flag 在新版安卓上已废弃）。 */
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                    WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
                    WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                PixelFormat.TRANSLUCENT
            )

            val root = FrameLayout(this)
            root.setBackgroundColor(Color.parseColor("#F3EFE8"))

            val w = makeAppWebView(this) { msg ->
                Log.e(TAG, "弹层网页加载失败：$msg")
                try {
                    root.removeAllViews()
                    root.addView(errorView(this, msg))
                } catch (e: Exception) { /* 忽略 */ }
            }
            /* 挡住返回键：不然孩子一按返回就把弹层关了（或者切到别的 App） */
            w.setOnKeyListener { _, keyCode, event ->
                if (VoiceInput.handleKey(this, w, keyCode, event)) return@setOnKeyListener true
                if (ChildNavigation.back(w,keyCode,event)) return@setOnKeyListener true
                /* 其它按键：记一笔，然后放行给网页。
                 *
                 * ⚠️ 这个计数器是给诊断用的：
                 *   悬浮窗里的 WebView 如果没拿到焦点，
                 *   遥控器的方向键/回车就**根本进不来**——
                 *   现象是「弹层出来了，但怎么按都没反应」，
                 *   在电视上和「页面没加载出来」长得几乎一样，极难分辨。
                 *   有这个计数就能一眼分清：计数是 0 = 按键没进来（焦点问题）。 */
                overlayKeyCount++
                overlayLastKey = KeyEvent.keyCodeToString(keyCode) ?: ""
                overlayLastKeyAt = System.currentTimeMillis()
                false
            }
            root.addView(
                w,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )

            manager.addView(root, lp)
            overlayRoot = root
            overlay = w
            QuizRemote.attach(w)
            overlayShowing = true
            /* 记下弹层窗口的**真实尺寸**（诊断用）。
             *
             * 为什么记这个：截屏一看，1920×1080 的屏幕上，
             * 答题卡片只占了左边约 1000 像素，右半屏是空的。
             * 「MATCH_PARENT」明明写了，可实际不是整屏——
             * 那到底是窗口小、还是网页里的 CSS 没铺开？
             * 这两个原因在画面上长得一模一样，光看截图分不出来，
             * 只有把窗口的真实宽高读出来才能定位。
             * （窗口刚加上去时还没测量，过半秒再取尺寸。） */
            handler.postDelayed({
                try {
                    overlayWinW = root.width
                    overlayWinH = root.height
                    val dm = wm?.defaultDisplay
                    val m = DisplayMetrics()
                    @Suppress("DEPRECATION")
                    dm?.getRealMetrics(m)
                    overlayScreenW = m.widthPixels
                    overlayScreenH = m.heightPixels
                    Log.i(TAG, "弹层窗口 ${root.width}x${root.height}，屏幕 ${m.widthPixels}x${m.heightPixels}")
                } catch (e: Exception) { /* 忽略 */ }
            }, 700)
            /* ⚠️ 必须显式要焦点：
             *   悬浮窗是系统级的独立窗口，默认不一定会把输入焦点给底下的 WebView。
             *   没有焦点，网页里的方向键/回车处理就等于没写——
             *   孩子看到的是「一整屏题目，但按遥控器一点反应都没有」。
             */
            root.isFocusableInTouchMode = true
            root.requestFocus()
            w.isFocusable = true
            w.isFocusableInTouchMode = true
            w.requestFocus()
            w.loadUrl(ASSET_ROOT + "gate.html?build=1")
            Log.i(TAG, "已弹出答题遮罩")
        } catch (e: Exception) {
            /* 最常见的是没给悬浮窗权限（SecurityException）。
               这时只能靠「备用全屏页」那条路，首页可以切。 */
            Log.e(TAG, "弹层失败（多半是悬浮窗权限没开）", e)
            overlayRoot = null
            overlay = null
            overlayShowing = false
        }
    }

    /**
     * 弹题。两种做法，家长在启动器页面切：
     *   悬浮窗（默认）—— 盖在别的 App 上面，底下的视频照常播
     *   备用全屏页     —— 电视不给悬浮窗权限时用；会打断视频
     */
    /**
     * 全屏通知拉起答题页。
     *
     * 这是**条件最少**的一条路：
     *   · 不需要任何权限
     *   · Activity 由**系统**发起，所以不受 Android 10 起
     *     「后台不能启动 Activity」的限制（我们是从后台服务里弹的）
     *   机制和闹钟 App 在锁屏上弹界面一样：高优先级 + fullScreenIntent 的通知。
     */
    private fun showGateViaNotification(): Boolean {
        return try {
            val i = Intent(this, GateActivity::class.java)
            val pi = PendingIntent.getActivity(
                this, FS_NOTIF_ID, i,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val n: Notification = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Notification.Builder(this, CHANNEL_ID_FS)
                    .setContentTitle(getString(R.string.notif_fs_title))
                    .setContentText(getString(R.string.notif_fs_text))
                    .setSmallIcon(R.drawable.ic_stat_gate)
                    .setFullScreenIntent(pi, true)
                    .setAutoCancel(true)
                    .setCategory(Notification.CATEGORY_ALARM)
                    .build()
            } else {
                @Suppress("DEPRECATION")
                Notification.Builder(this)
                    .setContentTitle(getString(R.string.notif_fs_title))
                    .setContentText(getString(R.string.notif_fs_text))
                    .setSmallIcon(R.drawable.ic_stat_gate)
                    .setFullScreenIntent(pi, true)
                    .setAutoCancel(true)
                    .build()
            }
            nm.notify(FS_NOTIF_ID, n)
            Log.i(TAG, "已发全屏通知，等系统拉起答题页")
            true
        } catch (e: Exception) {
            Log.e(TAG, "发全屏通知失败", e)
            false
        }
    }

    /** 答题页关掉了，把那条全屏通知收掉 */
    fun cancelFsNotification() {
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.cancel(FS_NOTIF_ID)
        } catch (e: Exception) { /* 忽略 */ }
    }

    /**
     * 弹题。四条路挨个试，谁先成谁上。
     *
     * 顺序（条件最少、最稳 → 体验最好）：
     *   1. 全屏通知 —— 不要任何权限，由系统发起，最可能在国产电视上通
     *   2. 悬浮窗   —— 体验最好（底下视频照常播），但要权限，很多电视不给
     *   3. 全屏页   —— 直接开页面，弹题时视频会暂停一下
     *   4. 屏保     —— 电视要能选应用才行
     *
     * ⚠️ 为什么改过：
     *   之前是「按家长选的模式，只试那一条路」。
     *   结果只要模式不是「悬浮窗」，**全屏通知那条就永远不会被试**——
     *   而它恰恰是最可能在这台电视上通的一条。
     *   （真机上就踩到过：模式被切到「系统屏保」，结果一条能用的路都没试上。）
     *
     * 现在改成：**家长选的排第一，其余按上面的顺序兜底**。
     *   家长仍然能指定首选，但再也不会「一条都不通」就放弃了。
     */
    private val playbackFocusListener = android.media.AudioManager.OnAudioFocusChangeListener { }
    private var playbackFocus: android.media.AudioManager? = null

    @Suppress("DEPRECATION")
    private fun pausePlaybackForGate() {
        if (appInForeground || !screenOn || playbackFocus != null) return
        val audio = getSystemService(android.media.AudioManager::class.java) ?: return
        if (!audio.isMusicActive) return
        val granted = runCatching {
            audio.requestAudioFocus(playbackFocusListener, android.media.AudioManager.STREAM_MUSIC,
                android.media.AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        }.getOrDefault(android.media.AudioManager.AUDIOFOCUS_REQUEST_FAILED)
        if (granted == android.media.AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
            playbackFocus = audio
        }
    }

    @Suppress("DEPRECATION")
    private fun releasePlaybackFocus() {
        val audio = playbackFocus ?: return
        playbackFocus = null
        runCatching { audio.abandonAudioFocus(playbackFocusListener) }
            .onFailure { Log.w(TAG, "释放临时播放焦点失败", it) }
    }

    private fun showGate(recovering: Boolean = false) {
        SetupTrial.cancel("学习任务已到点，请完成后再验机。")
        if (LearningVideoActivity.visible || overlayRoot != null || gateProbing) return
        val returningToActivity = recovering && activityAlive && !GateActivity.isResumed()
        if (gateOpen && !returningToActivity) return
        lastError = ""
        failNotes.clear()

        /* 顺序：**上次真通的那条排第一**，然后是家长选的，再按兜底顺序。
         *
         * ⚠️ 兜底链里**没有屏保**（真机实测的原因，见下面 order 的注释）。
         */
        val hasOverlay = Settings.canDrawOverlays(this)
        val preferOverlay = !bootQuizPending && screenOn && !appInForeground && hasOverlay
        val last = Prefs.lastGatePath(this)
        val mode = Prefs.gateMode(this)
        val order = buildGatePathOrder(hasOverlay, returningToActivity, preferOverlay, mode, last)

        /* ⚠️ 为什么兜底链里没有「系统屏保」：
         *   真机实测（创维 A4101，Android 9）：触发 ACTION_DREAM 之后，
         *   **我们的 App 进程直接没了**（HTTP 服务跟着一起断，端口再也不通）。
         *   也就是说这一条路不只是「弹不出来」，是「会把整个 App 弄死」。
         *   一个能把 App 弄死的路径，绝不能放在自动兜底链里——
         *   它排在前面就等于「闸门一触发就自杀」。
         *   屏保这条路现在只保留**手动**测试（/api/gate-test dream），
         *   家长想要它的话，得自己在电视上先试通了再说。 */
        pausePlaybackForGate()
        tryGatePaths(order, 0)
    }

    /** 每条路失败的原因，攒起来最后一起说（不然只剩一句「都不行」） */
    private val failNotes = ArrayList<String>()

    /** 正在等某条路的探测结果（等的时候别再弹第二层） */
    @Volatile
    private var gateProbing = false

    /**
     * 记一条失败原因。
     *
     * 为什么存盘：服务被杀之后内存里的就没了，
     * 电视上看不到日志，下次就又变成「什么都不知道」。
     */
    private fun noteFail(why: String) {
        failNotes.add(why)
        lastError = why
        try {
            Prefs.app(this).edit().putString(Prefs.P_LAST_ERROR, why).apply()
        } catch (e: Exception) { /* 忽略 */ }
    }

    /** 依次尝试各条弹层路；index = 当前试到第几条 */
    private fun tryGatePaths(order: List<String>, index: Int) {
        if (index >= order.size) {
            val detail = if (failNotes.isEmpty()) {
                "这台电视可能不让后台弹界面"
            } else {
                failNotes.joinToString("；")
            }
            noteFail("$detail（四种方式都没弹出来）")
            Log.e(TAG, "弹层起不来：$lastError")
            releasePlaybackFocus()
            gateOpen = false
            applyPause()
            return
        }
        when (order[index]) {
            Prefs.MODE_OVERLAY -> {
                if (Settings.canDrawOverlays(this)) {
                    showGateOverlay()
                    val opened = overlayRoot
                    if (opened != null) {
                        gateOpen = true
                        gateProbing = true
                        applyPause()
                        handler.postDelayed({
                            if (overlayRoot !== opened) return@postDelayed
                            gateProbing = false
                            if (!running || !screenOn || ParentGuard.nativeAllowed() || LearningVideoActivity.visible) {
                                closeGate()
                                return@postDelayed
                            }
                            if (opened.hasWindowFocus()) {
                                noteWorked(Prefs.MODE_OVERLAY)
                                return@postDelayed
                            }
                            noteFail("悬浮答题窗未取得遥控焦点，改用备用答题页")
                            closeGate()
                            pausePlaybackForGate()
                            tryGatePaths(order, index + 1)
                        }, 1800)
                        return
                    }
                }
                noteFail("悬浮窗弹不出来（这电视可能不给悬浮窗权限）")
                tryGatePaths(order, index + 1)
            }
            Prefs.MODE_FS -> {
                if (showGateViaNotification()) {
                    gateOpen = true
                    applyPause()
                    /* 有些 ROM 会直接忽略全屏通知：通知发了，屏幕上什么都不出。
                       等一会儿看答题页有没有真的起来；没起来就接着试下一条路。 */
                    gateProbing = true
                    handler.postDelayed({
                        gateProbing = false
                        if (!GateActivity.isResumed() && overlayRoot == null && gateOpen) {
                            Log.w(TAG, "全屏通知没弹出来，换下一条路")
                            cancelFsNotification()
                            gateOpen = false
                            applyPause()
                            noteFail("全屏通知发了但没弹出来（这电视可能直接忽略全屏通知）")
                            tryGatePaths(order, index + 1)
                        } else if (GateActivity.isResumed()) {
                            /* 答题页真的被系统拉起来了 → 这条路在这台电视上是通的，记下来 */
                            noteWorked(Prefs.MODE_FS)
                        }
                    }, 1800)
                    return
                }
                noteFail("全屏通知也发不出去")
                tryGatePaths(order, index + 1)
            }
            Prefs.MODE_ACTIVITY -> {
                if (showGateActivity()) {
                    /* 发出 intent 不等于起来了，等一下看它是不是真的创建了 */
                    gateProbing = true
                    handler.postDelayed({
                        gateProbing = false
                        if (GateActivity.isResumed()) {
                            gateOpen = true
                            applyPause()
                            noteWorked(Prefs.MODE_ACTIVITY)
                        } else {
                            gateOpen = false
                            applyPause()
                            noteFail("后台开不了界面（系统不让后台弹界面）")
                            tryGatePaths(order, index + 1)
                        }
                    }, ACTIVITY_PROBE_MS)
                    return
                }
                noteFail("后台不能启动界面")
                tryGatePaths(order, index + 1)
            }
            Prefs.MODE_DREAM -> {
                /* 屏保只保留手动测试：自动兜底链里不放它（它会把 App 进程弄死）。
                   这里留着，是为了「家长手动切到屏保模式」时还有一条路可走。 */
                if (!sendDreamIntent()) {
                    noteFail("屏保起不来（这台电视不认屏保应用）")
                    tryGatePaths(order, index + 1)
                    return
                }
                gateProbing = true
                handler.postDelayed({
                    gateProbing = false
                    if (QuizDreamService.running || activityAlive) {
                        gateOpen = true
                        applyPause()
                        noteWorked(Prefs.MODE_DREAM)
                    } else {
                        Log.w(TAG, "屏保没起来，换下一条路")
                        gateOpen = false
                        applyPause()
                        noteFail("屏保没起来（这台电视的屏幕保护程序里可能没选我们）")
                        tryGatePaths(order, index + 1)
                    }
                }, DREAM_PROBE_MS)
                return
            }
            else -> tryGatePaths(order, index + 1)
        }
    }

    /**
     * 记下「这条路真的通了」。
     *
     * 下次弹题就优先走它——不用每次都从头试一遍。
     * （真机上省下来的不只是时间：全屏通知那条每试一次就要发一条没人看的通知。）
     */
    private fun noteWorked(path: String) {
        // Activity 异步创建成功时即确认开机任务已展示，避免完成后被开机重试再弹一批。
        bootQuizPending = false
        bootQuizTries = 0
        try {
            Prefs.setLastGatePath(this, path)
            Log.i(TAG, "这条路通了：$path")
        } catch (e: Exception) { /* 忽略 */ }
        /* 弹层开起来了 → 开始盯着「有没有人在做」 */
        startGateIdleWatch()
    }

    /* 无作答时长只用于诊断，家长可通过带口令的入口处理异常。 */
    private var gateIdleSig = ""
    private var gateIdleAt = 0L

    private fun startGateIdleWatch() {
        gateIdleSig = gateProgressSig()
        gateIdleAt = System.currentTimeMillis()
        gateIdleSec = 0L
        handler.removeCallbacks(gateIdleRunnable)
        handler.postDelayed(gateIdleRunnable, GATE_IDLE_CHECK_MS)
    }

    private val gateIdleRunnable = object : Runnable {
        override fun run() {
            if (!gateOpen) return
            val sig = gateProgressSig()
            if (sig != gateIdleSig) {
                /* 有进展：重新计时 */
                gateIdleSig = sig
                gateIdleAt = System.currentTimeMillis()
            }
            gateIdleSec = (System.currentTimeMillis() - gateIdleAt) / 1000L
            handler.postDelayed(this, GATE_IDLE_CHECK_MS)
        }
    }

    /** 这批题的进度签名：做到第几题、答了几道、一共几道 */    private fun gateProgressSig(): String {
        try {
            val tv = Kv.readTv(Prefs.tv(this))
            val gs = tv.optJSONObject("gateState") ?: return ""
            val p = gs.optJSONObject("pending")
            if (p == null) return "no-task"
            val answers = p.optJSONObject("answers")
            val ids = p.optJSONArray("questionIds")
            return "${p.optInt("idx")}/${answers?.length() ?: 0}/${ids?.length() ?: 0}"
        } catch (e: Exception) {
            return ""
        }
    }

    /**
     * 放弃这批没做完的题（把存档里的 pending 清掉）。
     *
     * ⚠️ 为什么必须清：
     *   网页那边的规则是「只要还有没做完的题，就不计观看时长、也不再出题」，
     *   目的是防止孩子跳过没做完的批次。
     *   但如果这批题是被**放弃**的（没人作答 / 进程被杀），
     *   留着它就等于闸门从此永久停摆：计时再也不涨、题也再也不出，
     *   而屏幕上不会有任何提示——这正是最难查的那种故障。
     *
     * 所以：放弃 = 清掉 pending，让闸门下一轮照常工作。
     */
    private fun abandonPendingTask(reason: String) {
        try {
            val sp = Prefs.tv(this)
            val tv = Kv.readTv(sp)
            val gs = tv.optJSONObject("gateState") ?: return
            val p = gs.opt("pending")
            if (p == null || p === org.json.JSONObject.NULL) return
            gs.put("pending", org.json.JSONObject.NULL)
            Kv.writeTv(sp, tv)
            Log.i(TAG, "放弃没做完的题：$reason")
            noteGateNote("这批题没做完（$reason），已作废，下次到点会重新出题")
        } catch (e: Exception) {
            Log.w(TAG, "清掉没做完的题失败", e)
        }
    }

    /**
     * 服务起来之后，如果发现存档里有一批**没做完**的题，就把它接着弹出来。
     *
     * 为什么（真机踩出来的）：
     *   这台 ROM 天天把我们的进程杀掉。弹层开着的时候被杀，
     *   存档里的 pending 就留了下来。
     *   而网页那边的规则是「有 pending 就不计观看时长、也不再出题」——
     *   于是这批题永远不会再出现在屏幕上，闸门也就永远不再弹题。
     *   孩子白捡一批题，闸门从此哑火。
     *
     *   所以服务一起来就检查一下：有没做完的题？那就接着弹，
     *   规则是「整批全部做完才放行」，不能因为中途被打断就作废。
     */
    private val pendingRecoveryCheck = object : Runnable {
        override fun run() {
            if (!running || !screenOn || appInForeground || overlayRoot != null) return
            if (gateProbing) {
                handler.postDelayed(this, GATE_OPEN_PROBE_MS)
                return
            }
            if (!activityVisible && overlayRoot == null) {
                noteGateNote("答题窗口未能恢复，保留未完成题目，稍后重试")
                resumePendingTask(5000L)
            }
        }
    }

    private val pendingRecovery = Runnable {
        if (!running || !screenOn || appInForeground || managementVisible || LearningVideoActivity.visible ||
            overlayRoot != null || gateProbing || (gateOpen && !activityAlive) ||
            !Prefs.app(this).getBoolean(Prefs.P_ENABLED, false)) return@Runnable
        if (ParentGuard.nativeAllowed()) {
            resumePendingTask(2000L)
            return@Runnable
        }
        try {
            val pending = Kv.readTv(Prefs.tv(this)).optJSONObject("gateState")?.optJSONObject("pending")
                ?: return@Runnable
            if ((pending.optJSONArray("questionIds")?.length() ?: 0) == 0 && pending.optJSONObject("flow") == null)
                return@Runnable
            Log.i(TAG, "有一批没做完的题，接着弹出来")
            showGate(recovering = true)
            handler.removeCallbacks(pendingRecoveryCheck)
            handler.postDelayed(pendingRecoveryCheck, GATE_OPEN_PROBE_MS)
        } catch (e: Exception) {
            Log.w(TAG, "检查没做完的题失败", e)
        }
    }

    private fun resumePendingTask(delay: Long = 3000L) {
        handler.removeCallbacks(pendingRecovery)
        handler.postDelayed(pendingRecovery, delay)
    }

    /** 发「进入屏保」的指令（不管系统认不认） */
    private fun sendDreamIntent(): Boolean {
        return try {
            val i = Intent("android.intent.action.DREAM").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(i)
            true
        } catch (e: Exception) {
            Log.w(TAG, "触发屏保失败", e)
            false
        }
    }

    /**
     * 屏保路：让系统进入屏保，我们的 Dream 服务就显示答题页。
     *
     * ⚠️ 这里**只负责发指令**，不负责判断成功。
     *   以前这个函数发完 intent 就 return true，调用方以为「屏保成了」，
     *   于是后面的兜底路（全屏通知/悬浮窗/全屏页）一条都不试——
     *   而真机上恰恰是「模式=系统屏保」时整条链断在第一环。
     *   现在发指令和判断分开：指令由 sendDreamIntent() 发，
     *   判断由 tryGatePaths() 里的探测（等 DREAM_PROBE_MS 看屏保起没起）来做。
     */
    private fun showGateDream(): Boolean = sendDreamIntent()

    /** 备用模式：开一个全屏 Activity */
    private fun showGateActivity(): Boolean {
        if (GateActivity.isResumed()) return true
        return try {
            val i = Intent(this, GateActivity::class.java).addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS
            )
            startActivity(i)
            /* ⚠️ 这里**不能**急着设 activityAlive = true：
             *   startActivity 不抛异常 ≠ Activity 真的起来了。
             *   真机踩过：后台启动 Activity 被系统拦了，intent 发出去了，
             *   但 Activity 根本没创建——我们却以为成功了，
             *   结果测试报「成功」，屏幕上什么都没有。
             *   现在 activityAlive 只由 GateActivity.onCreate 设置（它真起来了才设），
             *   判定就准了。 */
            Log.i(TAG, "已发出备用全屏页，等它真起来")
            true
        } catch (e: Exception) {
            Log.e(TAG, "备用全屏页失败", e)
            false
        }
    }

    /**
     * 远程关掉弹层（维护者接口）。
     *
     * 为什么要有：悬浮窗是**系统级窗口，层级比任何普通 App 都高**——
     * 它一旦弹着，**盖在谁上面就看不见谁**。
     * 调试时经常需要「先关掉弹层，再去看底下那一屏」
     * （想看系统设置页的时候，就卡在这儿）。
     */
    fun closeGateNow() {
        handler.post {
            abandonPendingTask("远程关掉弹层")
            closeGate()
        }
    }
    fun learningWindowVisible(): Boolean = screenOn && overlayShowing && overlayRoot?.isShown == true
    fun hideLearningOverlay() { if(overlayRoot != null) closeGate() }

    /** 全屏页退出后解除服务的答题暂停；未完成时恢复原任务。 */
    fun onQuizActivityDestroyed() {
        if (overlayRoot != null) return
        releasePlaybackFocus()
        if (!running) return
        gateOpen = false
        handler.removeCallbacks(gateIdleRunnable)
        applyPause()
        resumePendingTask()
    }

    /** Home 等系统键不能让未完成题目悄悄留在后台。 */
    fun ensurePendingActivityVisible() = resumePendingTask(1000L)

    /**
     * 远程发起屏幕截取授权：把系统那个授权框直接弹到电视上。
     *
     * 框还是要家长自己点「同意」——这是系统的规定，谁也绕不过。
     * 但至少**不用他在电视上翻菜单找按钮**了。
     * （实测让人自己找，十次有三次找不到。）
     */
    fun askScreenShot() {
        try {
            val i = Intent(this, MainActivity::class.java)
                .addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
                .putExtra(MainActivity.EXTRA_ASK_SCREEN, true)
            startActivity(i)
        } catch (e: Exception) {
            Log.w(TAG, "拉起截取授权框失败", e)
        }
    }

    /** 关掉遮罩：孩子做完题就调 */
    private fun closeGate() {
        gateProbing = false
        LearningTasks.pauseReading()
        SpeechPlayback.stop(); VoiceInput.cancel()
        /* 弹层一关，计时就该恢复（刚才答题那段时间不算看片） */
        gateOpen = false
        handler.removeCallbacks(gateIdleRunnable)
        applyPause()

        if (overlayRoot == null && Prefs.gateMode(this) == Prefs.MODE_ACTIVITY && activityAlive) {
            try {
                val i = Intent(this, GateActivity::class.java).addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                ).putExtra(GateActivity.EXTRA_CLOSE, true)
                startActivity(i)
            } catch (e: Exception) {
                Log.w(TAG, "关备用全屏页失败", e)
            }
            return
        }
        val root = overlayRoot ?: run {
            releasePlaybackFocus()
            return
        }
        var web = overlay
        QuizRemote.detach(web)
        overlayRoot = null
        overlay = null
        overlayShowing = false
        try {
            wm?.removeView(root)
        } catch (e: Exception) {
            Log.w(TAG, "关遮罩失败", e)
        } finally {
            releasePlaybackFocus()
        }
        try {
            root.removeAllViews()
        } catch (e: Exception) { /* 忽略 */ }
        /* ⚠️ 必须 destroy，不能只 removeAllViews：
         *   removeAllViews 只是把 View 从容器上摘下来，WebView 本身还活着，
         *   底层的 WebViewCore 进程和那份网页的 JS 堆都还占着内存。
         *   弹一次题一次，不销毁的话内存只涨不落——
         *   这台电视内存很小，几轮之后就被系统当成「内存不够」杀掉。
         */
        try {
            web?.stopLoading()
            web?.destroy()
        } catch (e: Exception) {
            Log.w(TAG, "销毁弹层网页失败", e)
        }
        web = null
    }

    /* ---------------- 单路实测（给局域网接口用） ---------------- */

    /**
     * 只试**一条**弹层路，把真话说出来。
     *
     * 为什么要有这个：
     *   四条路（悬浮窗 / 全屏通知 / 全屏页 / 屏保）哪条在这台电视上能通，
     *   只能真弹一次才知道。以前只能靠家长在电视上一个个试，
     *   而且试出来的结果没人记，下一次又从头猜。
     *   现在这边能指定路、拿到结果：
     *   · overlay  —— 有没有悬浮窗权限、窗口加上去没有
     *   · fs       —— 全屏通知发出去没有、**系统到底弹没弹**（有的 ROM 直接忽略）
     *   · activity —— 后台能不能开 Activity
     *   · dream    —— 屏保起没起（要等 3 秒才知道）
     *
     * 测完会把弹出来的东西收掉（免得电视上留着两层题目）。
     */
    fun testGatePath(path: String): JSONObject {
        val out = JSONObject()
        out.put("path", path)
        val latch = java.util.concurrent.CountDownLatch(1)

        handler.post {
            when (path) {
                Prefs.MODE_OVERLAY -> {
                    if (!Settings.canDrawOverlays(this)) {
                        out.put("ok", false)
                        out.put("note", "这台电视没给悬浮窗权限")
                    } else {
                        showGateOverlay()
                        val ok = overlayRoot != null
                        out.put("ok", ok)
                        out.put("note", if (ok) "悬浮窗窗口已经加上去了" else "悬浮窗加窗口时被系统拒绝了")
                    }
                    latch.countDown()
                }

                Prefs.MODE_FS -> {
                    val sent = showGateViaNotification()
                    val notifOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        checkSelfPermission("android.permission.POST_NOTIFICATIONS") ==
                            PackageManager.PERMISSION_GRANTED
                    } else {
                        true
                    }
                    /* 有的 ROM 收了通知也不弹屏，所以要等 2 秒看答题页有没有真的起来 */
                    handler.postDelayed({
                        val up = activityAlive
                        out.put("ok", sent && up)
                        out.put(
                            "note", when {
                                !sent -> "全屏通知发不出去"
                                !up && !notifOk -> "通知权限没开，所以系统根本不会弹（先把通知权限打开）"
                                !up -> "通知发出去了，但屏幕上没弹出来（这电视直接忽略全屏通知）"
                                else -> "全屏通知弹出来了"
                            }
                        )
                        latch.countDown()
                    }, 2200)
                }

                Prefs.MODE_ACTIVITY -> {
                    val sent = showGateActivity()
                    /* ⚠️ 发出 intent ≠ Activity 起来了：
                     *   真机上 startActivity 不抛异常、Activity 却根本没创建
                     *   （系统不让后台弹界面），之前就误判成「成功」。
                     *   现在等一会儿，看 activityAlive 是不是真的被置上了
                     *   （只有 GateActivity.onCreate 才会置它）。 */
                    handler.postDelayed({
                        val up = GateService.activityAlive
                        out.put("ok", sent && up)
                        out.put(
                            "note", when {
                                !sent -> "连开界面的指令都发不出去"
                                !up -> "指令发出去了，但界面没真起来（系统不让后台弹界面）"
                                else -> "后台开全屏页成功"
                            }
                        )
                        latch.countDown()
                    }, ACTIVITY_PROBE_MS + 300L)
                }

                Prefs.MODE_DREAM -> {
                    val sent = sendDreamIntent()
                    handler.postDelayed({
                        val up = QuizDreamService.running
                        out.put("ok", sent && up)
                        out.put(
                            "note", when {
                                !sent -> "连屏保指令都发不出去"
                                !up -> "屏保指令发了，但屏保没起来（电视的屏幕保护程序里多半没选我们）"
                                else -> "屏保起来了"
                            }
                        )
                        latch.countDown()
                    }, DREAM_PROBE_MS + 300L)
                }

                else -> {
                    out.put("ok", false)
                    out.put("note", "不认识的弹层方式：$path")
                    latch.countDown()
                }
            }
        }

        try {
            latch.await(8, java.util.concurrent.TimeUnit.SECONDS)
        } catch (e: Exception) { /* 忽略 */ }

        /* 测完收场，别在电视上留两层题 */
        handler.post {
            try {
                cancelFsNotification()
                if (activityAlive) {
                    /* 不管当前选的是哪种弹层方式，只要答题页开着就把它关掉 */
                    val i = Intent(this, GateActivity::class.java).addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                    ).putExtra(GateActivity.EXTRA_CLOSE, true)
                    startActivity(i)
                }
                if (overlayRoot != null) closeGate()
            } catch (e: Exception) { /* 忽略 */ }
        }

        out.put("finishedAt", System.currentTimeMillis())
        return out
    }

    /**
     * 网页那边的通知（跑在 JS 线程上，要动界面得回主线程）。
     *
     * ⚠️ finish / empty 不能立刻关窗：
     *   网页在「这一批做完了」之后会自己停 1.5 秒才调 closeGate，
     *   就是为了让那句话被看清。要是这边收到 finish 就马上关，
     *   孩子看到的还是一片空白（这个坑真机上踩过，浏览器里看不出来）。
     */
    override fun onWebNotify(type: String, payloadJson: String) {
        when (type) {
            "brain-ready" -> handler.post { brainReady = true; lastBrainPaused = null; applyPause() }
            "trigger" -> handler.post { showGate() }
            "finish" -> handler.post {
                val completedOverlay = overlayRoot ?: return@post
                handler.postDelayed({
                    if (overlayRoot !== completedOverlay || !running) return@postDelayed
                    noteGateNote("做完放行")
                    if (playbackFocus != null && screenOn) {
                        android.widget.Toast.makeText(this, R.string.gate_resume_tip, android.widget.Toast.LENGTH_SHORT).show()
                    }
                    closeGate()
                }, 250)
            }
            "empty" -> handler.postDelayed({
                /* 「弹层打开了又立刻消失」是最难查的一种故障。
                   把它记下来（存盘，服务被杀也不丢），诊断里能直接看到。 */
                noteGateNote("弹层空弹：没有题可出（" + payloadJson + "）")
            }, 1400)
            "close" -> handler.post { closeGate() }
            "key" -> {
                /* 网页里数到的按键次数。
                 * 为什么在网页里数：WebView 是 ViewGroup，
                 * 它「先派给有焦点的子 View」——网页内容自己就把按键吃掉了，
                 * 挂在 WebView 上的 OnKeyListener 根本不会被调用
                 * （真机实测：孩子答了题，安卓那边计数还是 0）。
                 * 网页的 keydown 才是按键真正到达的地方。 */
                try {
                    val o = org.json.JSONObject(payloadJson)
                    overlayKeyCount = o.optInt("count", overlayKeyCount)
                    overlayLastKey = o.optString("key", "")
                    overlayLastKeyAt = System.currentTimeMillis()
                } catch (e: Exception) { /* 忽略 */ }
            }
            "log" -> Log.i(TAG, "网页日志：$payloadJson")
        }
    }

    /**
     * 记一笔「上次弹题发生了什么」。
     *
     * 为什么单独记一条：
     *   「弹层空弹」（打开了又立刻消失）在屏幕上是**完全看不见**的——
     *   没有报错、没有崩溃、服务还活着。
     *   不留痕的话，排查时根本不知道发生过这件事。
     */
    private fun noteGateNote(text: String) {
        try {
            Prefs.app(this).edit()
                .putString(Prefs.P_LAST_GATE_NOTE, text)
                .putLong(Prefs.P_LAST_GATE_NOTE_AT, System.currentTimeMillis())
                .apply()
        } catch (e: Exception) { /* 忽略 */ }
    }

    /* ---------------- 局域网 HTTP 服务 ---------------- */
    private fun startHttp() {
        /* 交给 HttpHost 统一管：进程里只开一个，闸门服务停了它也还活着 */
        HttpHost.ensure(this)
    }

    /** Rule changes wake the timer immediately, including while the child UI is paused. */
    fun notifyConfigChanged(){
        handler.post{brainConfigDirty=true;nextBrainTickAt=0L;watchClock=null;requestBrainTick(true)}
    }
}
