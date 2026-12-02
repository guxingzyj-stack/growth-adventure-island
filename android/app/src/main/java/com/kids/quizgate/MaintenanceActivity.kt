package com.kids.quizgate

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast

/**
 * 启动器页面：家长在电视上打开的第一个界面。
 *
 * 干四件事：
 *   1. 看服务有没有在跑，一键开 / 一键停
 *   2. 引导开两个必需权限：通知（前台服务要）+ 悬浮窗（弹层要）
 *   3. 把手机要访问的地址显示出来（大号字 + 一键复制），方便家长在手机上打开
 *   4. 可选：开无障碍（用来更准地判断「什么算看电视」）
 *
 * 这个页面的文字是给大人看的，可以出现技术词；
 * 孩子看到的是 gate.html，那边不许出现任何技术词。
 */
class MaintenanceActivity : android.app.Activity() {

    companion object {
        /* ⚠️ 这里不能写成 private companion object：
           GateService 要用 EXTRA_ASK_SCREEN 来远程发起截取授权，
           private 会让跨类访问不到（编译期就报错）。 */
        /* 创维「设置」App —— 电视自带的儿童锁就藏在这里面。
           真机查过：这几个页面全部 exported=true，所以可以直接拉起来。 */
        const val CHILD_LOCK_PKG = "com.xiaopaitech.settings"
        const val CHILD_LOCK_SETTING = "setting"
        const val CHILD_LOCK_APPS = "apps"
        const val CHILD_LOCK_TIME = "time"

        /* 屏幕截取的授权回调码 */
        const val REQ_SCREEN_SHOT = 7331

        /* 远程发起截取授权时带的标记（由 /api/screen-ask 触发） */
        const val EXTRA_ASK_SCREEN = "ask_screen_shot"
    }

    private lateinit var statusText: TextView
    private lateinit var addrText: TextView
    private lateinit var permText: TextView
    private lateinit var portInput: EditText
    private lateinit var btnToggle: Button
    private lateinit var btnOverlay: Button
    private lateinit var btnNotif: Button
    private lateinit var btnA11y: Button
    private lateinit var btnPreview: Button
    private lateinit var btnTest: Button
    private lateinit var btnMode: Button
    private lateinit var modeDesc: TextView
    private lateinit var btnDirect: Button
    private lateinit var btnDream: Button
    private lateinit var btnStartTv: Button
    private lateinit var btnWatchApp: Button
    private lateinit var btnBootQuiz: Button
    private lateinit var btnBootTest: Button
    private lateinit var btnAutoStart: Button
    private lateinit var btnBattery: Button
    private lateinit var btnAppDetails: Button
    private lateinit var btnChildLock: Button
    private lateinit var btnChildLockApps: Button
    private lateinit var btnChildLockTime: Button
    private lateinit var btnScreenShot: Button
    private lateinit var versionText: TextView
    private lateinit var btnMore: Button
    private lateinit var moreBox: android.view.View
    private lateinit var bootStatus: TextView
    private lateinit var bootWarn: TextView
    private lateinit var watchAppText: TextView
    private lateinit var diagAddrText: TextView
    private lateinit var diagTokenText: TextView
    private lateinit var btnCopyToken: Button
    private lateinit var btnCopyDiag: Button
    private lateinit var btnDiagOpen: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (!ParentGuard.nativeOwner()) { finish(); return }
        /* 整个初始化包在 try 里：
           宁可显示一句人话，也不要白屏闪退（用户看不到堆栈，只会以为「装坏了」）。 */
        try {
            setContentView(R.layout.activity_maintenance)

            /* 崩溃自取器：电视上没有 logcat，崩了只有这儿能留下证据 */
            CrashCatcher.install(this)

            /* 局域网通道：只要打开这个页面，就把端口开上。
               放在最前面，是故意的——
               这台电视没有 USB 口、也开不了网络 ADB，
               局域网服务是外面唯一能连进来的门。
               而最需要连进来的时候，恰恰是闸门服务没起来的时候；
               所以这个门不能跟着闸门服务一起关，
               也不能因为下面哪一步初始化失败就跟着开不了。
               （宁可界面显示「启动页面出错了」，也要保证门是开的。） */
            HttpHost.ensure(this)

            /* 不用泛型版 findViewById：那个是 Android 8 才有的，这里要兼容到 7.0 */
            statusText = findViewById(R.id.statusText) as TextView
            addrText = findViewById(R.id.addrText) as TextView
            permText = findViewById(R.id.permText) as TextView
            portInput = findViewById(R.id.portInput) as EditText
            btnToggle = findViewById(R.id.btnToggle) as Button
            btnOverlay = findViewById(R.id.btnOverlay) as Button
            btnNotif = findViewById(R.id.btnNotif) as Button
            btnA11y = findViewById(R.id.btnA11y) as Button
            btnPreview = findViewById(R.id.btnPreview) as Button
            btnTest = findViewById(R.id.btnTest) as Button
            btnMode = findViewById(R.id.btnMode) as Button
            modeDesc = findViewById(R.id.modeDesc) as TextView
            btnDirect = findViewById(R.id.btnDirect) as Button
            btnDream = findViewById(R.id.btnDream) as Button
            btnStartTv = findViewById(R.id.btnStartTv) as Button
            btnWatchApp = findViewById(R.id.btnWatchApp) as Button
            btnBootQuiz = findViewById(R.id.btnBootQuiz) as Button
            btnBootTest = findViewById(R.id.btnBootTest) as Button
            btnAutoStart = findViewById(R.id.btnAutoStart) as Button
            btnBattery = findViewById(R.id.btnBattery) as Button
            btnAppDetails = findViewById(R.id.btnAppDetails) as Button
            btnChildLock = findViewById(R.id.btnChildLock) as Button
            btnChildLockApps = findViewById(R.id.btnChildLockApps) as Button
            btnChildLockTime = findViewById(R.id.btnChildLockTime) as Button
            btnScreenShot = findViewById(R.id.btnScreenShot) as Button
            versionText = findViewById(R.id.versionText) as TextView
            /* 版本号必须摆在界面上。
               这项目装了好几版，每次都得靠「你现在是哪个版本」来对齐，
               猜错一次就白折腾一轮——直接印在标题旁边，家长一眼看到，
               排查时也不用再问。 */
            try {
                val pi = packageManager.getPackageInfo(packageName, 0)
                /* versionCode 在 API 28 上已废弃，换 longVersionCode */
                val vc = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    pi.longVersionCode
                } else {
                    pi.versionCode.toLong()
                }
                versionText.text = getString(R.string.app_version, pi.versionName, vc)
            } catch (e: Exception) {
                versionText.text = ""
            }
            btnMore = findViewById(R.id.btnMore) as Button
            moreBox = findViewById(R.id.moreBox)
            bootStatus = findViewById(R.id.bootStatus) as TextView
            bootWarn = findViewById(R.id.bootWarn) as TextView
            watchAppText = findViewById(R.id.watchAppText) as TextView
            diagAddrText = findViewById(R.id.diagAddrText) as TextView
            diagTokenText = findViewById(R.id.diagTokenText) as TextView
            btnCopyToken = findViewById(R.id.btnCopyToken) as Button
            btnCopyDiag = findViewById(R.id.btnCopyDiag) as Button
            btnDiagOpen = findViewById(R.id.btnDiagOpen) as Button

            portInput.setText(Prefs.port(this).toString())

            btnToggle.setOnClickListener {
                if (GateService.running) {
                    stopService(Intent(this, GateService::class.java))
                    /* 家长主动停了 → 电视下次开机也别偷偷爬起来 */
                    Prefs.app(this).edit().putBoolean(Prefs.P_ENABLED, false).apply()
                } else {
                    /* 没开悬浮窗就启动：还是让它跑起来，但提醒一句，
                       不然用户会以为程序坏了——其实卡在第 1 步。 */
                    if (!hasOverlayPermission()) toast(getString(R.string.toast_need_overlay))
                    startService()
                }
                refresh()
            }
            btnOverlay.setOnClickListener { openOverlaySettings() }
            btnNotif.setOnClickListener { requestNotification() }
            btnA11y.setOnClickListener { WatchAccessibilityService.openSettings(this) }
            btnPreview.setOnClickListener { copyAddress() }
            btnTest.setOnClickListener { testGate() }
            btnMode.setOnClickListener { toggleGateMode() }
            btnDream.setOnClickListener { openDreamSettings() }
            btnDirect.setOnClickListener { openGateDirectly() }
            btnStartTv.setOnClickListener { startWatching() }
            btnWatchApp.setOnClickListener { pickWatchApp() }
            btnBootQuiz.setOnClickListener { toggleBootQuiz() }
            btnBootTest.setOnClickListener { testBootStart() }
            btnAutoStart.setOnClickListener { openAutoStartSettings() }
            btnBattery.setOnClickListener { openBatteryOptimization() }
            btnAppDetails.setOnClickListener { openAppDetails() }
            btnChildLock.setOnClickListener { openChildLock(CHILD_LOCK_SETTING) }
            btnChildLockApps.setOnClickListener { openChildLock(CHILD_LOCK_APPS) }
            btnChildLockTime.setOnClickListener { openChildLock(CHILD_LOCK_TIME) }
            btnScreenShot.setOnClickListener { requestScreenShot() }
            btnMore.setOnClickListener { toggleMore() }
            btnCopyToken.setOnClickListener { copyToken() }
            btnCopyDiag.setOnClickListener { copyDiagReport() }
            btnDiagOpen.setOnClickListener { toggleDiagOpen() }
            if (intent.getBooleanExtra(EXTRA_ASK_SCREEN, false)) window.decorView.post { requestScreenShot() }
        } catch (e: Exception) {
            android.util.Log.e("KBMain", "启动页初始化失败", e)
            val tv = TextView(this)
            tv.text = getString(R.string.main_broken, e.message ?: "")
            tv.setPadding(40, 40, 40, 40)
            tv.textSize = 18f
            setContentView(tv)
        }
    }

    override fun onResume() {
        super.onResume()
        if (!ParentGuard.nativeOwner()) { finish(); return }
        GateService.managementVisible = true
        /* 孩子/家长正在用这个页面 → 不该算「看电视」 */
        GateService.appInForeground = true
        GateService.live?.setOurAppForeground(true)
        reviveGateService()
        try {
            refresh()
        } catch (e: Exception) {
            android.util.Log.w("KBMain", "刷新界面失败", e)
        }
        focusFirstButton()
    }

    /**
     * 进了这个 App，就把闸门服务拉起来。
     *
     * **为什么必须有这一步**（真机踩出来的）：
     *   这台创维 ROM 会把我们的后台进程杀掉。被杀之后：
     *   · 闸门服务跟着死 → **看片计时就停在那一刻**，到点也不会弹题
     *   · 看门狗的闹钟也可能被 ROM 一起取消 → 自己也起不来
     *   而家长（或孩子）重新打开这个 App，是**唯一确定可行的恢复动作**。
     *
     * 以前只有首页那个「启动闸门」按钮会起服务，
     * 于是出现很别扭的情况：家长明明看到 App 开着、界面也正常，
     * 却不知道闸门早就不工作了——必须知道要点那个按钮。
     * 现在「打开 App」本身就等于「把闸门拉回来」，符合直觉。
     *
     * 只在「家长启用过闸门」时才自动拉起：
     * 家长主动点过「停止闸门」的话，不该被我们硬拉起来。
     */
    private fun reviveGateService() {
        try {
            if (GateService.running) return
            if (!Prefs.app(this).getBoolean(Prefs.P_ENABLED, false)) return
            /* ⚠️ 刚开机的话，按「开机」处理（会安排开机先出题）。
             *
             * 为什么要有这个判断：
             *   电视的「自启动」有两种做法：
             *     ① 发 BOOT_COMPLETED 广播 → BootReceiver 接到 → 安排开机出题
             *     ② **直接拉起应用**（很多国产 ROM 是这样，特别是「自启动管理」打开后）
             *   第②种情况下广播那条路根本不会走，
             *   而主循环是「开机 → 先出题 → 做完给一段看电视时间」——
             *   没人安排这一批题，开机那一下就白给了。
             *
             * 怎么判断「刚开机」：
             *   elapsedRealtime 是**开机到现在**的毫秒数。
             *   应用被 ROM 自动拉起时，这个数很小（开机后几分钟内）；
             *   家长自己什么时候打开应用，就跟开机时间没关系了。
             *   所以用「开机后 3 分钟内启动」当作「这是开机」的判据。 */
            val justBooted = android.os.SystemClock.elapsedRealtime() < 3 * 60 * 1000L
            val action = if (justBooted) GateService.ACTION_BOOT else GateService.ACTION_START
            val i = Intent(this, GateService::class.java).setAction(action)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(i)
            } else {
                startService(i)
            }
            android.util.Log.i(
                "KBMain",
                if (justBooted) "闸门服务不在，刚开机，按开机流程拉起来"
                else "闸门服务不在，已经重新拉起来"
            )
        } catch (e: Exception) {
            android.util.Log.w("KBMain", "自动拉起闸门服务失败", e)
        }
    }

    override fun onPause() {
        super.onPause()
        /* 备用弹层开着的时候不算「我们退到后台」——
           弹层页自己会管这个状态，这里别把它踩掉。 */
        GateService.managementVisible = false
        GateService.appInForeground = false
        GateService.live?.setOurAppForeground(false)
        GateService.live?.ensurePendingActivityVisible()
    }

    /* ---------------- 遥控器 ----------------
     *
     * 为什么要自己接管方向键：
     *   Android 默认的焦点搜索在电视上经常不灵——
     *   Activity 一启动就在「触摸模式」，根布局又是 ScrollView，
     *   焦点被容器吃掉，方向键变成滚页面，遥控器怎么按都选不中按钮。
     *   （这是真机上第一次装机就撞上的问题。）
     *
     * 所以这里不指望系统：
     *   · 回到前台主动把焦点放到第一个可用按钮上
     *   · 上下方向键自己在按钮之间走，绕开 ScrollView 的滚动逻辑
     *   · 确定键兜底：焦点没落在按钮上时，触发主按钮
     */
    private fun focusables(): List<android.view.View> =
        /* 顺序必须和屏幕上的排布一致（孩子入口 → 第 1 步 → 第 2 步 → 第 3 步 → 更多设置 → 里面的东西），
           遥控器上下键就是按这个列表走的，顺序乱了会跳。
           「更多设置」里的东西默认是收起的——收起的那些要被过滤掉，
           不然遥控器会跳到看不见的按钮上（按了没反应，最烦人）。 */
        listOf(
            /* 行 0：维护者入口（截屏 + 电视的儿童锁）——
               排在最前面，因为它们现在就在页面最上面一行，
               遥控器往下走第一格就该是它们。 */
            btnScreenShot, btnChildLock, btnChildLockApps, btnChildLockTime,
            btnStartTv, btnWatchApp,
            btnOverlay,
            btnToggle,
            btnTest,
            btnMore,
            btnMode, btnDream,
            btnBootQuiz, btnBootTest, btnAutoStart,
            btnDirect,
            btnPreview,
            btnDiagOpen, btnCopyToken, btnCopyDiag,
            btnNotif, btnA11y, btnBattery, btnAppDetails, portInput
        )
            .filter { it.isEnabled && visible(it) }

    /** 这个控件现在真的看得见吗（父容器收起了也算看不见） */
    private fun visible(v: android.view.View): Boolean {
        var p: android.view.View? = v
        while (p != null) {
            if (p.visibility != android.view.View.VISIBLE) return false
            p = p.parent as? android.view.View
        }
        return true
    }

    /**
     * 展开 / 收起「更多设置」。
     *
     * 为什么要折叠：
     *   这一页原本把权限、弹层方式、开机自启诊断、端口、地址全摊在屏幕上，
     *   一屏滚三屏都看不完，家长根本不知道先按哪个。
     *   现在主页只留「孩子用的按钮 + 三步」，其余全收起来。
     */
    private fun toggleMore() {
        val open = moreBox.visibility != android.view.View.VISIBLE
        moreBox.visibility = if (open) android.view.View.VISIBLE else android.view.View.GONE
        Prefs.app(this).edit().putBoolean(Prefs.P_MORE_OPEN, open).apply()
        refresh()
    }

    private fun focusFirstButton() {
        val first = focusables().firstOrNull() ?: return
        /* 窗口还没拿到焦点时 requestFocus 会失败，等一下再要 */
        first.post {
            if (!first.hasFocus()) first.requestFocus()
        }
    }

    override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean {
        if (event.action == android.view.KeyEvent.ACTION_DOWN) {
            val kc = event.keyCode
            if (kc == android.view.KeyEvent.KEYCODE_DPAD_DOWN || kc == android.view.KeyEvent.KEYCODE_DPAD_RIGHT) {
                if (moveFocus(1)) return true
            } else if (kc == android.view.KeyEvent.KEYCODE_DPAD_UP || kc == android.view.KeyEvent.KEYCODE_DPAD_LEFT) {
                if (moveFocus(-1)) return true
            } else if (kc == android.view.KeyEvent.KEYCODE_DPAD_CENTER ||
                kc == android.view.KeyEvent.KEYCODE_ENTER ||
                kc == android.view.KeyEvent.KEYCODE_NUMPAD_ENTER ||
                kc == android.view.KeyEvent.KEYCODE_BUTTON_A   /* 有些电视遥控器发的是手柄 A 键 */
            ) {
                /* 焦点没落在按钮上时，**不要替用户做决定**。
                 *
                 * ⚠️ 这里以前是 `btnToggle.performClick()`——
                 *   btnToggle 是「启动/停止闸门」那个按钮，
                 *   焦点一没落在按钮上、按一下确定键就会**把闸门开关按一下**。
                 *   闸门正在工作的时候按错一下，闸门就停了，
                 *   而且还会把「家长启用过」这个标记清掉（下次开机也不再自启）——
                 *   这是个静悄悄、后果很大、用户完全不知情的坑。
                 *
                 * 现在改成：把焦点给第一个按钮，让人自己决定按哪个。
                 * （遥控器按确定键「没反应」很容易被当成坏了，
                 *   所以焦点框还是要给出来，只是绝不替用户点闸门开关。） */
                val f = currentFocus
                if (f !is android.widget.Button && f !is android.widget.EditText) {
                    focusFirstButton()
                    return true
                }
            }
        }
        return super.dispatchKeyEvent(event)
    }

    /** 在按钮之间移动焦点。返回 false 表示没动（让系统自己处理）。 */
    private fun moveFocus(delta: Int): Boolean {
        val list = focusables()
        if (list.isEmpty()) return false
        val cur = currentFocus
        val idx = list.indexOf(cur)
        val next = if (idx < 0) {
            if (delta > 0) 0 else list.size - 1
        } else {
            ((idx + delta) % list.size + list.size) % list.size
        }
        val target = list[next]
        if (target === cur) return false
        target.requestFocus()
        return target.hasFocus()
    }

    /* ---------------- 服务控制 ---------------- */
    private fun startService() {
        try {
            val i = Intent(this, GateService::class.java).setAction(GateService.ACTION_START)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(i)
            } else {
                startService(i)
            }
            /* 记一笔「家长启用过」：下次电视开机时我们才知道该不该自己起来 */
            Prefs.app(this).edit().putBoolean(Prefs.P_ENABLED, true).apply()
            /* 端口改了要重启服务才生效 */
            savePort()
            toast(getString(R.string.toast_started))
        } catch (e: Exception) {
            toast(getString(R.string.toast_start_failed, e.message ?: "未知错误"))
        }
    }

    /**
     * 开关「开机先做题」。
     *
     * 主循环：开机 → 先出一批题 → 做完给一段看电视时间 → 时间到再弹题。
     * 家长不想让孩子起床就看电视，就把这个关掉（关掉之后开机直接开始计时）。
     */
    private fun toggleBootQuiz() {
        val next = !Prefs.bootQuiz(this)
        Prefs.setBootQuiz(this, next)
        refresh()
        toast(getString(if (next) R.string.toast_boot_quiz_on else R.string.toast_boot_quiz_off))
    }

    /**
     * 「试一次开机自启」——走的是**和电视开机完全一样的那条路**。
     *
     * 为什么要有这个按钮：
     *   「开机没反应」有好几种原因，在电视上分不出来：
     *     ① 开机广播根本没送到我们这儿（ROM 拦了 / 要在系统设置里允许自启动）
     *     ② 广播到了，但闸门是关着的（家长停过）
     *     ③ 服务起来了，但弹层弹不出来（权限问题）
     *   按一下这个按钮：如果闸门起来了 → 说明我们的逻辑没问题，是①那一类；
     *   如果起不来 → 首页那一行会写清楚原因。
     *   这样一次就能定位，不用反复重启电视试。
     */
    private fun testBootStart() {
        try {
            val i = Intent(this, GateService::class.java).setAction(GateService.ACTION_BOOT)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(i)
            } else {
                startService(i)
            }
            toast(getString(R.string.toast_boot_test_sent))
        } catch (e: Exception) {
            toast(getString(R.string.toast_boot_test_fail, e.message ?: "未知错误"))
        }
    }

    /**
     * 打开系统的「自启动 / 后台运行」设置页。
     *
     * 国产 ROM（华为、小米、OPPO、vivo 这些）都会拦后台自启，
     * 必须由用户在系统里给这个应用打开「自启动」开关，
     * 否则它连 BOOT_COMPLETED 都收不到——代码写得再对也没用。
     *
     * 各家 ROM 的入口页面路径不一样，所以挨个试，第一个能打开的就用它；
     * 都不行就退回系统设置首页，让用户自己找。
     */
    private fun openAutoStartSettings() {
        val pkg = "package:$packageName"
        val candidates = listOf(
            Intent().setClassName("com.skyworth.tv.settings", "com.skyworth.tv.settings.ui.AutoStartActivity"),
            Intent().setClassName("com.skyworth.tv.settings", "com.skyworth.tv.settings.ui.AutoStartManageActivity"),
            Intent().setClassName("com.skyworth.tv.launcher", "com.skyworth.tv.launcher.autostart.AutoStartActivity"),
            Intent().setClassName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"),
            Intent().setClassName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
            Intent().setClassName("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"),
            Intent().setClassName("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"),
            Intent().setClassName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
            Intent().setClassName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
            Intent().setClassName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"),
            Intent().setClassName("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity"),
            /* 国产 ROM 的大部分把「自启动」开关放在应用详情页里，
               所以详情页是最靠谱的兜底 */
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(pkg)),
            Intent(Settings.ACTION_SETTINGS)
        )
        toast(getString(R.string.toast_autostart_jump))
        for (i in candidates) {
            try {
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                startActivity(i)
                return
            } catch (e: Exception) { /* 这个入口这台机器没有，换下一个 */ }
        }
        toast(getString(R.string.toast_autostart_manual))
    }

    /**
     * 「电池优化」白名单——**这台电视上最要紧的一个开关**。
     *
     * 为什么（真机踩出来的）：
     *   国产 ROM 的后台清理，多数就是「省电优化」在管：
     *   应用进了这个名单，系统就不动它；不在名单的，后台待一会儿就被清掉。
     *
     *   我们这个应用被清掉过很多次：跳系统设置页就没了、到点弹题弹到一半没了、
     *   连看门狗的闹钟都被一起取消（**强杀 = force-stop，会取消所有闹钟**），
     *   所以「闹钟把自己拉回来」这条自救的路在强杀面前是走不通的。
     *
     * 怎么用：
     *   优先跳系统那个「要家长点一下同意」的直接弹窗；
     *   这台 ROM 没有这个弹窗的话，就跳省电优化列表页，
     *   再不行就跳应用详情页（很多 ROM 把开关都放在那儿）。
     */
    private fun openBatteryOptimization() {
        val pkg = "package:$packageName"
        val candidates = listOf(
            /* 直接弹「允许 XX 保持后台运行吗？」的系统对话框
               （minSdk 24 本来就高于 M，不用再判断版本） */
            Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse(pkg)),
            /* 省电优化（电池优化）列表页 */
            Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
            /* 应用详情页：不少 ROM 把「允许后台运行」放在这儿 */
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(pkg))
        )
        toast(getString(R.string.toast_battery_jump))
        for (i in candidates) {
            try {
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                startActivity(i)
                return
            } catch (e: Exception) { /* 这台机器没有这个入口，换下一个 */ }
        }
        toast(getString(R.string.toast_battery_manual))
    }

    /** 应用详情页：自启动、后台运行、权限，一般都在这一页里 */
    private fun openAppDetails() {
        try {
            val i = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(i)
        } catch (e: Exception) {
            toast(getString(R.string.toast_battery_manual))
        }
    }

    /**
     * 跳到**电视自带的儿童锁**设置页。
     *
     * 为什么这个按钮重要（真机摸出来的）：
     *   创维这套儿童锁是**系统里的硬边界**——它能锁指定 App、
     *   限单次观看时长（15/30/60/120 分钟）、到点要家长密码。
     *   它跑在系统里，**我们这个应用被 ROM 杀掉它照样在管**。
     *
     *   这台 ROM 的脾气是：只要别的 App 抢到前台，我们就直接被 force-stop，
     *   靠自己的代码当防火墙是行不通的。所以分工只能是：
     *     外层（绝对绕不过去）→ 系统儿童锁
     *     内层（出题、判分、答错补题）→ 我们这个应用
     *   家长总得有个地方去配外层——那就放在这里，不用在电视上翻菜单。
     *
     * 三个入口分别对应系统里的三个页面：
     *   总开关+密码 / 选哪些 App 要锁 / 单次时长上限
     */
    private fun openChildLock(which: String) {
        val cls = when (which) {
            CHILD_LOCK_APPS -> "com.xiaopaitech.settings.childlock.LockOrNoticeActivity"
            CHILD_LOCK_TIME -> "com.xiaopaitech.settings.childlock.ChildLockTimeActivity"
            else -> "com.xiaopaitech.settings.childlock.ChildLockSettingActivity"
        }
        /* 第一个是具体页面；打不开就退到「设置」App 主界面，
           家长自己也能在里面找到「儿童锁」。 */
        val candidates = listOf(
            Intent().setClassName(CHILD_LOCK_PKG, cls),
            Intent().setClassName(CHILD_LOCK_PKG, "com.xiaopaitech.settings.activity.MainActivity")
        )
        toast(getString(R.string.toast_child_lock_jump))
        for (i in candidates) {
            try {
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                startActivity(i)
                return
            } catch (e: Exception) { /* 这台机器没有这个页面，换下一个 */ }
        }
        toast(getString(R.string.toast_child_lock_manual))
    }

    /**
     * 第 3 步的测试按钮：立刻弹一次题，不用等 25 分钟。
     *
     * ⚠️ 这里**不能**因为没有悬浮窗权限就拦下来：
     *   v1.9 犯过这个错——没权限就 return，用户点了只看到一句「先开权限」，
     *   结果备用全屏页那条路一次都没试过。
     *   弹层怎么弹、哪条路能通，是要靠试出来的，不是靠权限拦出来的。
     *   所以这里只负责「触发」，能不能弹出来交给服务那边，
     *   失败原因会记在首页上（「上次结果」那一行）。
     */
    private fun testGate() {
        try {
            val i = Intent(this, GateService::class.java).setAction(GateService.ACTION_TEST_GATE)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(i)
            } else {
                startService(i)
            }
            toast(getString(R.string.toast_test_gate))
        } catch (e: Exception) {
            toast(getString(R.string.toast_test_gate_failed))
        }
    }

    /**
     * 直接从启动器页面打开答题页。
     *
     * 用途：这是**前台**启动 Activity，一定不受「后台不能启动 Activity」的限制，
     * 所以它能回答一个关键问题——这台电视上「全屏盖住别的 App」到底行不行。
     * 行的话，正式版就用全屏通知来触发；不行，就得再想别的办法。
     */
    private fun openGateDirectly() {
        try {
            startActivity(Intent(this, GateActivity::class.java))
        } catch (e: Exception) {
            toast(getString(R.string.toast_test_gate_failed))
        }
    }

    private fun savePort() {
        val p = portInput.text.toString().trim().toIntOrNull()
        /* 注意别写成 `p in 1024..65535`：p 是 Int?，那个写法编译不过 */
        if (p != null && p >= 1024 && p <= 65535) {
            Prefs.app(this).edit().putInt(Prefs.P_PORT, p).apply()
        }
    }

    /* ---------------- 权限 ---------------- */
    private fun hasOverlayPermission(): Boolean = Settings.canDrawOverlays(this)

    /**
     * 这个应用是不是在「电池优化 / 省电」白名单里。
     *
     * 不在名单里 = 系统随时把它清掉（force-stop），
     * 连看门狗的闹钟都会一起取消，闸门就此无声无息地停摆。
     */
    private fun batteryIgnored(): Boolean {
        return try {
            /* minSdk 是 24（Android 7.0），本来就高于 M（23），不用再判断 */
            val pm = getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
            pm.isIgnoringBatteryOptimizations(packageName)
        } catch (e: Exception) {
            true
        }
    }

    private fun openOverlaySettings() {
        /* 悬浮窗权限的设置页，不同电视给的入口不一样，一个一个试：
         *   ① 「显示在其他应用上层」那一页（最理想）
         *   ② 同上但不带包名（有些 ROM 的页面一次列所有 App，带包名反而打不开）
         *   ③ 本应用的详情页（有的电视把权限入口放在这页里）
         *   ④ 系统设置首页，让用户自己找
         * 都不通就明确告诉用户去哪儿点，别让按钮「按了没反应」。
         *
         * ⚠️ 先说一句「App 可能自己退出」：
         *   不少电视在跳系统设置页的时候会把我们的进程杀掉（后台管控），
         *   现象是「一按就退出」。那不是闪退，回桌面点图标再打开就行，权限也不会丢。
         *   不提前说清楚，用户只会觉得这个应用一碰就崩。
         *
         * ⚠️ 实测过的情况：有的 ROM 会把我们带到一个叫「应用权限」的列表页
         *   （里面是所有 App 的一行一个），那里根本没有悬浮窗的开关——
         *   悬浮窗属于「特殊权限」，不在普通权限列表里，得在应用详情或特殊权限里找。 */
        val pkg = "package:$packageName"
        val candidates = listOf(
            Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse(pkg)),
            Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION),
            Intent("android.settings.MANAGE_OVERLAY_PERMISSION"),
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(pkg)),
            Intent(Settings.ACTION_SETTINGS)
        )
        toast(getString(R.string.toast_jump_settings))
        for (i in candidates) {
            try {
                startActivity(i)
                return
            } catch (e: Exception) { /* 这个入口这台机器没有，换下一个 */ }
        }
        toast(getString(R.string.toast_overlay_manual))
    }

    /**
     * 系统到底给了我们哪些权限。
     *
     * 为什么要在首页摆出来：
     *   电视上很难分清「没给权限」和「给了但 ROM 不让用」。
     *   把系统自己认的授予状态列出来，家长一眼就知道问题在哪一步，
     *   不用反复试。
     */
    private fun permissionSelfCheck(): String {
        return try {
            val flags = PackageManager.GET_PERMISSIONS
            val pi = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                packageManager.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(flags.toLong()))
            } else {
                @Suppress("DEPRECATION")
                packageManager.getPackageInfo(packageName, flags)
            }
            val req = pi.requestedPermissions ?: emptyArray()
            var granted = 0
            for (p in req) {
                if (packageManager.checkPermission(p, packageName) == PackageManager.PERMISSION_GRANTED) granted++
            }
            getString(
                R.string.perm_selfcheck,
                granted, req.size,
                if (hasOverlayPermission()) getString(R.string.perm_overlay_ok_short) else getString(R.string.perm_overlay_no_short)
            )
        } catch (e: Exception) {
            ""
        }
    }

    /**
     * 选「弹层方式」。
     *
     * ⚠️ 这里**不能**再做成「按一下就往后循环切换」：
     *   真机上就是这么出的事——家长在电视上找别的按钮，
     *   焦点正好落在这一格，按了确定，弹层方式就被悄悄改掉了，
     *   而屏幕上只有一行「弹层：全屏通知」，没人会去怀疑它。
     *   （那天排查「界面写着全屏通知、诊断却是 overlay」，就是这个原因。）
     *
     *   现在改成弹一个列表让人**明确选**，选错了当场能看出来。
     */
    private fun toggleGateMode() {
        val modes = listOf(
            Prefs.MODE_OVERLAY to getString(R.string.mode_overlay),
            Prefs.MODE_FS to getString(R.string.mode_fs),
            Prefs.MODE_ACTIVITY to getString(R.string.mode_activity),
            Prefs.MODE_DREAM to getString(R.string.mode_dream)
        )
        val cur = Prefs.gateMode(this)
        val checked = modes.indexOfFirst { it.first == cur }
        android.app.AlertDialog.Builder(this)
            .setTitle(R.string.mode_pick_title)
            .setSingleChoiceItems(modes.map { it.second }.toTypedArray(), checked) { d, which ->
                d.dismiss()
                val next = modes[which].first
                Prefs.setGateMode(this, next)
                refresh()
                toast(
                    getString(
                        when (next) {
                            Prefs.MODE_FS -> R.string.toast_mode_fs
                            Prefs.MODE_ACTIVITY -> R.string.toast_mode_activity
                            Prefs.MODE_DREAM -> R.string.toast_mode_dream
                            else -> R.string.toast_mode_overlay
                        }
                    )
                )
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /**
     * 选「看片 App」——孩子平时看动画片的那个应用。
     *
     * 为什么要这个：电视自己的「少儿模式 / 少儿守护」能在到点时强制把孩子踢出视频，
     * 那是系统级能力，我们抢不过也不该抢。所以我们换到另一个位置站：
     *   电视负责「到点强制停」，我们负责「出题 + 放行」。
     * 放行要知道往哪儿放——就是这里选的那个 App。
     */
    private fun pickWatchApp() {
        val apps = WatchApp.list(this)
        if (apps.isEmpty()) {
            toast(getString(R.string.toast_no_apps))
            return
        }
        val ctx = this
        val labels = apps.map { it.second }.toTypedArray()
        val cur = WatchApp.pkg(this)
        val checked = apps.indexOfFirst { it.first == cur }
        android.app.AlertDialog.Builder(this)
            .setTitle(R.string.pick_watch_app_title)
            .setSingleChoiceItems(labels, checked) { d, which ->
                WatchApp.setPkg(ctx, apps[which].first)
                d.dismiss()
                refresh()
                toast(getString(R.string.toast_watch_app_picked, apps[which].second))
            }
            .setNegativeButton(R.string.btn_cancel, null)
            .show()
    }

    /** 回到盒子桌面；有未完成或待弹的练习时，先完成练习。 */
    private fun startWatching() {
        if (!GateService.running) startService()
        try {
            startActivity(
                Intent(this, GateActivity::class.java).putExtra(GateActivity.EXTRA_PLAY, true)
            )
        } catch (e: Exception) {
            toast(getString(R.string.toast_test_gate_failed))
        }
    }

    /** 打开电视的「屏幕保护程序」设置，让家长把我们选成屏保 */
    private fun openDreamSettings() {
        try {
            startActivity(Intent(Settings.ACTION_DREAM_SETTINGS))
            toast(getString(R.string.toast_dream_settings))
        } catch (e: Exception) {
            toast(getString(R.string.toast_dream_settings_fail))
        }
    }

    private fun requestNotification() {
        /* 这台电视上要把该开的开关都打开，最省事的办法是**进应用详情页**：
         *   国产 ROM 把「全屏通知」「后台弹出界面」「显示在其他应用上层」
         *   这些全都放在详情页的权限列表里（名字各家不一样，但都在那一页）。
         *
         * 为什么要特别提「全屏通知」：
         *   它是唯一一条**由系统发起**的弹层路（不受「后台不能启动界面」的限制），
         *   也是这台电视上最有希望的一条。实测被系统忽略了，
         *   而诊断显示这个权限**没有授予**——很可能就是原因。 */
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            try {
                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
            } catch (e: Exception) { /* 拿不到就算了，下面还有详情页 */ }
        }
        try {
            startActivity(
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
            )
            toast(getString(R.string.toast_perm_details))
        } catch (e: Exception) {
            toast(getString(R.string.toast_perm_manual))
        }
    }

    /* ---------------- 地址 ---------------- */
    private fun address(): String {
        val port = Prefs.port(this)
        val token = Prefs.token(this)
        val ip = localIp()
        return "http://$ip:$port/parent.html?t=$token"
    }

    private fun copyAddress() {
        val addr = address()
        try {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("家长端地址", addr))
            toast(getString(R.string.toast_copied))
        } catch (e: Exception) {
            toast(getString(R.string.toast_copy_failed))
        }
    }

    /* ---------------- 连接与诊断 ---------------- */

    /** 诊断接口的地址（维护者用手机/电脑连这个） */
    private fun diagAddress(): String {
        val port = Prefs.port(this)
        val ip = localIp()
        return "http://$ip:$port/api/diag"
    }

    /** 复制访问口令——省得从一长串地址里抠那 8 个字符 */
    private fun copyToken() {
        copyText(Prefs.token(this), getString(R.string.toast_token_copied))
    }

    /**
     * 复制一份完整的诊断报告。
     *
     * 这是「连不上」时的兜底：连不上就没法远程读，
     * 那就把这台电视的底细复制出来，人工发出去也一样能查。
     */
    private fun copyDiagReport() {
        try {
            val text = Diag.snapshot(this).toString(2)
            copyText(text, getString(R.string.toast_diag_copied))
        } catch (e: Exception) {
            toast(getString(R.string.toast_copy_failed))
        }
    }

    /**
     * 免口令诊断：开着以后，同一个 Wi-Fi 下读诊断不用口令。
     *
     * 只放宽**只读**的诊断接口，改设置、清记录照样要口令。
     * 默认是关的——家长不主动开，别的设备就问不出任何东西。
     */
    private fun toggleDiagOpen() {
        val next = !Prefs.diagOpen(this)
        Prefs.setDiagOpen(this, next)
        refresh()
        toast(getString(
            if (next) R.string.toast_diag_open_on else R.string.toast_diag_open_off
        ))
    }

    private fun copyText(text: String, okMsg: String) {
        try {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("成长冒险岛", text))
            toast(okMsg)
        } catch (e: Exception) {
            toast(getString(R.string.toast_copy_failed))
        }
    }

    private fun localIp(): String {
        return try {
            val nif = java.net.NetworkInterface.getNetworkInterfaces()
            while (nif.hasMoreElements()) {
                val n = nif.nextElement()
                if (n.isLoopback || !n.isUp) continue
                for (a in n.inetAddresses) {
                    if (a is java.net.Inet4Address && !a.isLoopbackAddress) return a.hostAddress ?: "127.0.0.1"
                }
            }
            "127.0.0.1"
        } catch (e: Exception) {
            "127.0.0.1"
        }
    }

    /* ---------------- 刷新显示 ---------------- */
    private fun refresh() {
        val addr = address()
        addrText.text = addr
        val running = GateService.running

        val overlayOk = hasOverlayPermission()
        val notifOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        } else true
        val a11yOk = WatchAccessibilityService.running

        /* 第 1 步的状态单独显示——它是后面两步的前提 */
        val overlayText = findViewById<TextView>(R.id.permOverlayText)
        if (overlayText != null) {
            overlayText.text = getString(if (overlayOk) R.string.perm_overlay_ok else R.string.perm_overlay_no)
        }

        /* 「其他」里的两项 */
        val sb = StringBuilder()
        sb.append(getString(if (notifOk) R.string.perm_notif_ok else R.string.perm_notif_no)).append('\n')
        /* 全屏通知权限：这是唯一由系统发起的弹层路，
           实测这台电视上被系统忽略，很可能就是权限没给 */
        val fsOk = checkSelfPermission("android.permission.USE_FULL_SCREEN_INTENT") ==
            PackageManager.PERMISSION_GRANTED
        sb.append(getString(if (fsOk) R.string.perm_fs_ok else R.string.perm_fs_no)).append('\n')
        sb.append(getString(if (a11yOk) R.string.perm_a11y_ok else R.string.perm_a11y_no)).append('\n')
        val policy = try { BoxBackground.snapshot(this) } catch (_: Exception) { null }
        if (policy?.optBoolean("supported", false) == true) {
            sb.append(getString(if (policy.optBoolean("backgroundAllowed"))
                R.string.perm_box_background_ok else R.string.perm_box_background_no)).append('\n')
        }
        sb.append(getString(if (batteryIgnored()) R.string.perm_battery_ok else R.string.perm_battery_no))
        permText.text = sb.toString()

        btnOverlay.isEnabled = !overlayOk
        btnNotif.isEnabled = !notifOk
        btnToggle.setText(if (running) R.string.btn_stop else R.string.btn_start)
        statusText.setText(if (running) R.string.status_running else R.string.status_stopped)

        /* 没开悬浮窗权限时，把手动路径摆出来（跳转靠不住，得让人能照着点） */
        val pathText = findViewById<TextView>(R.id.overlayPath)
        if (pathText != null) {
            pathText.visibility = if (overlayOk) android.view.View.GONE else android.view.View.VISIBLE
        }

        /* 权限自检：把系统认的授予状态直接摆出来，省得反复试 */
        val selfText = findViewById<TextView>(R.id.permSelfCheck)
        if (selfText != null) {
            val s = permissionSelfCheck()
            selfText.text = s
            selfText.visibility = if (s.isEmpty()) android.view.View.GONE else android.view.View.VISIBLE
        }

        /* 弹层方式 */
        val mode = Prefs.gateMode(this)
        btnMode.setText(
            when (mode) {
                Prefs.MODE_FS -> R.string.mode_fs
                Prefs.MODE_ACTIVITY -> R.string.mode_activity
                Prefs.MODE_DREAM -> R.string.mode_dream
                else -> R.string.mode_overlay
            }
        )
        modeDesc.setText(
            when (mode) {
                /* ⚠️ 屏保这条路在真机上试过：触发之后整个 App 进程没了。
                   所以要明确告诉家长：这一条已经不用来自动弹题了。 */
                Prefs.MODE_DREAM -> getString(R.string.mode_desc_dream_warn)
                Prefs.MODE_FS -> getString(R.string.mode_desc_fs)
                Prefs.MODE_ACTIVITY -> getString(R.string.mode_desc_activity)
                else -> getString(R.string.mode_desc_overlay)
            }
        )

        /* 上次弹层为什么没弹起来——电视上没日志可看，得把原因摆出来 */
        val errText = findViewById<TextView>(R.id.lastError)
        if (errText != null) {
            val e = GateService.lastError
            errText.text = if (e.isEmpty()) getString(R.string.last_result_ok) else getString(R.string.last_result_fail, e)
            errText.visibility = android.view.View.VISIBLE
        }

        /* 当前选中的看片 App */
        val label = WatchApp.label(this)
        watchAppText.text = if (label.isEmpty()) {
            getString(R.string.watch_app_none)
        } else {
            getString(R.string.watch_app_set, label)
        }

        /* 开机先做题：开 = 电视一开机第一件事就是出题（主循环的入场券） */
        btnBootQuiz.setText(
            if (Prefs.bootQuiz(this)) R.string.boot_quiz_on else R.string.boot_quiz_off
        )
        /* 这个开关关着的时候，电视开机后是不会出题的——
           家长会以为「开机没反应」。所以在主页上摆一行提醒，别藏起来。 */
        bootWarn.visibility = if (Prefs.bootQuiz(this)) {
            android.view.View.GONE
        } else {
            android.view.View.VISIBLE
        }

        /* 「全部设置」默认展开：现在这一页排得很紧，
           所有设置一屏就装得下（以前是默认收起，得多点一下才知道有什么）。
           家长点「收起设置」还能收起来，留给孩子用。 */
        val moreOpen = Prefs.app(this).getBoolean(Prefs.P_MORE_OPEN, false)
        moreBox.visibility = if (moreOpen) android.view.View.VISIBLE else android.view.View.GONE
        btnMore.setText(if (moreOpen) R.string.btn_less else R.string.btn_more)

        /* 开机自启诊断：上次开机到底发生了什么（电视上没有日志，只能自己说） */
        bootStatus.text = bootStatusText()

        /* 上次崩溃：电视上没有日志，这是唯一的线索——有记录就是崩了，
           没记录但进程没了，那就是被系统杀的（两回事，别混）。 */
        val crashText = findViewById<TextView>(R.id.crashText)
        if (crashText != null) {
            val sp = Prefs.app(this)
            val at = sp.getLong(Prefs.P_LAST_CRASH_AT, 0L)
            val stack = sp.getString(Prefs.P_LAST_CRASH, "") ?: ""
            if (at > 0L) {
                val first = stack.lineSequence().firstOrNull { it.isNotBlank() } ?: ""
                crashText.text = getString(R.string.crash_line, fmtTime(at), first)
                crashText.visibility = android.view.View.VISIBLE
            } else {
                crashText.visibility = android.view.View.GONE
            }
        }

        /* 连接与诊断：把「外面怎么连进来」摆清楚。
           地址和口令并成一行——电视屏幕只有一屏高，
           每一行小字都是一行高度，省下来给上面真正要点的按钮。 */
        diagAddrText.text = getString(R.string.diag_addr_token_line, diagAddress(), Prefs.token(this))
        diagTokenText.visibility = android.view.View.GONE
        btnDiagOpen.setText(
            if (Prefs.diagOpen(this)) R.string.diag_open_on else R.string.diag_open_off
        )
        /* 通道开没开：没开的话外面根本连不上，这行必须显眼 */
        val httpOk = HttpHost.isRunning()
        diagAddrText.setTextColor(if (httpOk) android.graphics.Color.parseColor("#2F3338") else android.graphics.Color.parseColor("#B35A00"))

        /* 这台电视有没有 WebView —— 没有的话弹层根本出不来，必须提前说清楚 */
        val warn = findViewById<TextView>(R.id.webWarn)
        if (warn != null) warn.visibility = if (hasWebView()) android.view.View.GONE else android.view.View.VISIBLE
        listOf(btnChildLock, btnChildLockApps, btnChildLockTime, btnWatchApp, btnDream, btnDirect, btnBootTest, btnDiagOpen).forEach { it.visibility = android.view.View.GONE }
    }

    /**
     * 「开机自启」现在到底行不行——把最近一次的结果说清楚。
     *
     * 电视上没有 logcat，用户看不到任何日志，
     * 所以「开机没反应」这种事只能靠这一行字来定位。
     * 分三种情况说：
     *   · 收到过开机广播，而且服务确实被它拉起来了 → 成功
     *   · 收到过广播，但服务没起来 → 把原因写出来（闸门没启用 / 被 ROM 拦了）
     *   · 从来没收到过广播 → 这台电视可能把开机广播发给我们了，
     *     让用户去系统里给这个应用开「自启动」权限
     */
    private fun bootStatusText(): String {
        val sp = Prefs.app(this)
        val tryAt = sp.getLong(Prefs.P_BOOT_TRY_AT, 0L)
        val result = sp.getString(Prefs.P_BOOT_RESULT, "") ?: ""
        val svcAt = sp.getLong(Prefs.P_SVC_START_AT, 0L)
        val svcReason = sp.getString(Prefs.P_SVC_START_REASON, "") ?: ""

        val sb = StringBuilder()
        if (tryAt == 0L) {
            /* 从来没收到过广播 —— 这句话要说准：
             *   不是「还没试过」，而是「**这台电视从来没把开机广播发给我们**」。
             *   真机实测（创维 A4101 / Android 9）就是这样：
             *   广播一次都没收到，闸门当然不会自己起来。
             *   这种电视（国产 ROM）都要在系统里给应用开「自启动」，
             *   不开的话，代码写得再对也没用。 */
            sb.append(getString(R.string.boot_never_tried))
        } else {
            /* 广播到了，而且服务是在那之后被拉起来的 → 成功 */
            if (svcReason == "开机自动" && svcAt >= tryAt) {
                sb.append(getString(R.string.boot_ok, fmtTime(svcAt)))
            } else {
                sb.append(getString(R.string.boot_failed, fmtTime(tryAt)))
                if (result.isNotEmpty()) sb.append(result)
            }
        }
        if (svcAt > 0L) {
            sb.append('\n').append(getString(R.string.boot_svc_line, fmtTime(svcAt), svcReason))
        }
        sb.append('\n').append(watchdogStatusText())
        return sb.toString()
    }

    /**
     * 看门狗现在还活着没有——电视上直接看得见的一行字。
     *
     * 为什么要在首页上写这一行：
     *   「闸门不管用了」只有两种完全不同的原因，处置办法也完全不同：
     *
     *   ① 闹钟照响，但把服务拉不起来 → 拉起被系统拒了（后台启动限制）
     *   ② 闹钟压根不响了 → **ROM 把应用 force-stop 了**
     *      force-stop 会连所有闹钟一起取消，系统不会再回调我们的 receiver，
     *      **代码里怎么都救不回来**，只能去系统的
     *      「自启动 / 后台运行 / 允许后台弹窗」里把本应用放出来。
     *
     *   家长在电视上看一眼就知道该去哪儿，不用猜。
     */
    private fun watchdogStatusText(): String {
        val sp = Prefs.app(this)
        val at = sp.getLong(Prefs.P_WATCHDOG_AT, 0L)
        val fail = sp.getString(Prefs.P_WATCHDOG_FAIL, "") ?: ""
        val svcRunning = GateService.running

        if (at == 0L) {
            /* 还没响过。刚装上时头两分钟属于正常（闹钟两分钟才响一次），
               这时候不吓人；服务也不在的时候才要提醒。 */
            if (svcRunning) return getString(R.string.watchdog_waiting)
            return getString(R.string.watchdog_never)
        }
        val agoMs = System.currentTimeMillis() - at
        /* 3 个间隔（2 分钟一次）还没响 → 闹钟链断了 */
        val stale = agoMs > 6 * 60 * 1000L
        if (stale) {
            return getString(R.string.watchdog_dead, fmtTime(at))
        }
        val s = getString(R.string.watchdog_ok, fmtTime(at))
        return if (fail.isNotEmpty()) s + "\n" + getString(R.string.watchdog_fail, fail) else s
    }

    /** 简单的时间显示：11-03 15:32 */
    private fun fmtTime(ts: Long): String {
        try {
            val d = java.text.SimpleDateFormat("MM-dd HH:mm", java.util.Locale.CHINA)
            return d.format(java.util.Date(ts))
        } catch (e: Exception) {
            return ""
        }
    }

    /**
     * 这台设备有没有 WebView 组件。
     *
     * 为什么要单独查：国产智能电视经常不带 Google WebView，
     * 而我们的弹层是 WebView 画的——没有它，功能整个用不了，
     * 必须在首页就告诉用户，不然会以为是自己装错了。
     */
    private fun hasWebView(): Boolean {
        val candidates = listOf(
            "com.android.webview",
            "com.google.android.webview",
            "com.android.chrome",
            "com.webview.android",
            "com.tencent.mtt"
        )
        for (pkg in candidates) {
            try {
                packageManager.getPackageInfo(pkg, 0)
                return true
            } catch (e: Exception) { /* 没装，接着试下一个 */ }
        }
        return false
    }

    private fun toast(msg: String) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
    }

    /* ---------------- 屏幕截取 ---------------- */

    /**
     * 让电视把当前屏幕画面截给电脑看。
     *
     * 为什么要做这个（这不是锦上添花，是刚需）：
     *   这台电视没有 USB、也开不了网络 ADB，唯一通道是我们自己开的局域网服务。
     *   于是整个项目里最大的一笔时间成本，全花在同一件事上——
     *   「电视上现在是什么画面」只能靠家长口头描述。
     *   描述「弹层有没有盖满」「按钮挤没挤」「提示字有没有被截断」这种问题，
     *   光靠嘴说基本说不准，只能来回试、来回拍。
     *
     *   系统会弹一个「开始录制或投射屏幕」的框，家长点一下同意，
     *   我们就能持续拿到画面（`ScreenShot.kt`），
     *   电脑上再从 `/api/screen.jpg` 直接取图看。
     */
    /**
     * 远程发起截取授权（由 /api/screen-ask 触发）。
     *
     * 这时候这个页面已经在前台了（它是启动器页面，
     * 远程把它拉到最前面再带个标记过来），
     * 所以直接弹系统的投射授权框就行。
     */
    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        if (intent != null && intent.getBooleanExtra(EXTRA_ASK_SCREEN, false)) {
            requestScreenShot()
        }
    }

    private fun requestScreenShot() {
        toast(getString(R.string.toast_screen_jump))
        ScreenShot.requestPermission(this, this, REQ_SCREEN_SHOT)
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ_SCREEN_SHOT) return
        if (resultCode == RESULT_OK && data != null) {
            GateService.live?.prepareScreenCapture()
            ScreenShot.start(this, resultCode, data)
            if (ScreenShot.active) {
                toast(getString(R.string.toast_screen_ok))
            } else {
                toast(getString(R.string.toast_screen_fail))
            }
        } else {
            toast(getString(R.string.toast_screen_fail))
        }
    }
}
