package com.kids.quizgate

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.app.NotificationManager
import android.view.KeyEvent
import android.view.ViewGroup
import android.webkit.WebView
import android.widget.FrameLayout

/**
 * 备用弹层：**不用悬浮窗的**那一条路。
 *
 * 为什么要有它：
 *   悬浮窗（TYPE_APPLICATION_OVERLAY）需要「显示在其他应用上层」这个权限，
 *   而不少品牌智能电视的系统设置里根本没有这一项，或者给了也没用。
 *   那种电视上悬浮窗这条路是死的，但闸门不能就这么废掉——
 *   退一步：用一个全屏 Activity 盖上去，题照样能弹。
 *
 * 代价（必须跟用户说清楚）：
 *   开 Activity 会把电视上正在播的视频 App 顶到后台，视频可能暂停一下。
 *   悬浮窗模式（默认）没有这个问题——底下视频照常播。
 *   所以默认还是悬浮窗，备用模式由家长在启动器页面手动切。
 *
 * 跟悬浮窗模式共用同一套网页（gate.html），所以出题、判分、放行逻辑完全一样，
 * 不存在「两种模式表现不一样」的问题。
 */
class GateActivity : Activity(), WebHost {

    override val prefs get() = Prefs.tv(this)

    private var web: WebView? = null
    private var pageRoot:FrameLayout?=null
    @Volatile var learningWindowFocused = false
        private set
    @Volatile var learningResumed = false
        private set

    /** 网页的完成和关闭通知可能连续到达，只返回一次桌面。 */
    private var homeLaunched = false
    private var serviceReleased = false
    private var loadedTaskKey = ""
    private var pageEpoch = 0L
    private fun taskKey():String = try { val id=FamilyStore.activeId(prefs);val task=Kv.readTv(prefs,id).getJSONObject("gateState").optJSONObject("pending");id+":"+(task?.optLong("createdAt") ?: 0L)+":"+(task?.optJSONObject("flow")?.optString("stage") ?: "quiz") }catch(_:Exception){"unavailable"}
    private fun refreshTask(force:Boolean=false){if(isFinishing||web==null)return;val key=taskKey();if(hasPendingTask()&&(force||key!=loadedTaskKey)){loadedTaskKey=key;pageEpoch++;homeLaunched=false;serviceReleased=false;web?.loadUrl(GateService.ASSET_ROOT+"gate.html?build=1")}}

    /** 网页通知在 JS 线程上，关窗和返回桌面需要回到主线程。 */
    private val main = android.os.Handler(android.os.Looper.getMainLooper())

    private fun onMain(block: () -> Unit) {
        main.post(block)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        /* 答题页也可能崩（比如这台 ROM 的 WebView 有坑），
           所以这里也装一次崩溃自取器（重复装是安全的）。 */
        CrashCatcher.install(this)
        applyFullscreen()

        // 无待办时直接返回系统，不为一次跳转创建额外 WebView。
        if (isPlayMode && !hasPendingTask()) {
            launchTelevisionHome()
            closeNow()
            return
        }

        val root = FrameLayout(this)
        live = this
        /* 必须不透明：底下就是电视画面，透出来就露馅了 */
        root.setBackgroundColor(Color.parseColor("#F3EFE8"))
        pageRoot=root
        createPage()
        if(intent?.getBooleanExtra(EXTRA_CLOSE,false)==true)closeNow()
    }

    private fun createPage(){
        val root=pageRoot ?: return
        if(web!=null||isFinishing)return
        root.removeAllViews()

        val w = makeAppWebView(this) { msg ->
            /* 网页没加载出来时，屏幕上给一句人话，别是一片空白 */
            runOnUiThread {
                try {
                    root.removeAllViews()
                    root.addView(errorView(this, msg))
                } catch (e: Exception) { /* 忽略 */ }
            }
        }
        /* 挡住返回键：孩子一按返回就把弹层关了，闸门就形同虚设 */
        w.setOnKeyListener { _, keyCode, event ->
            ChildNavigation.back(w,keyCode,event)
        }
        root.addView(
            w,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(root)
        web = w
        w.isFocusable = true
        w.isFocusableInTouchMode = true
        w.keepScreenOn = true
        w.requestFocus()
        QuizRemote.attach(w)

        GateService.activityAlive = true
        GateService.activityVisible = true
        /* 备用模式下这一页就是我们的 App 在前台 → 暂停看片计时 */
        GateService.appInForeground = true

        loadedTaskKey=taskKey();pageEpoch++
        w.loadUrl(GateService.ASSET_ROOT + "gate.html?build=1")

    }

    private fun releasePage(){
        val old=web ?: return
        web=null;pageEpoch++
        HoldKeyRouter.suspend(old);QuizRemote.detach(old)
        runCatching{old.stopLoading();old.removeJavascriptInterface("KBAndroid");(old.parent as? ViewGroup)?.removeView(old);old.removeAllViews();old.destroy()}
    }

    fun onRendererLost(dead: WebView) {
        if (web === dead) {
            web = null
            pageEpoch++
        }
        HoldKeyRouter.suspend(dead)
        QuizRemote.detach(dead)
        runCatching { (dead.parent as? ViewGroup)?.removeView(dead); dead.destroy() }
        if (!isFinishing && !isDestroyed) recreate()
    }

    /** 焦点回到窗口时系统栏可能又冒出来，再藏一次 */
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        learningWindowFocused = hasFocus
        if (hasFocus) { applyFullscreen(); web?.post { web?.requestFocus() } }
    }

    override fun onResume() {
        super.onResume()
        learningResumed = true
        createPage()
        refreshTask()
        if (!isFinishing) {
            GateService.activityAlive = true
            GateService.activityVisible = true
            GateService.live?.setOurAppForeground(true)
            web?.post { web?.requestFocus() }
        }
    }

    override fun onPause() {
        learningResumed = false
        HoldKeyRouter.suspend(web)
        LearningTasks.pauseReading()
        learningWindowFocused = false
        SpeechPlayback.stop()
        GateService.activityVisible = false
        GateService.appInForeground = false
        super.onPause()
        GateService.live?.setOurAppForeground(false)
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK && hasPendingTask()) {
            web?.let { ChildNavigation.back(it, event.keyCode, event) }
            return true
        }
        if (VoiceInput.handleKey(this, web, event.keyCode, event)) return true
        return super.dispatchKeyEvent(event)
    }

    @Deprecated("Android back")
    override fun onBackPressed() {
        if (hasPendingTask()) {
            web?.evaluateJavascript("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))", null)
            return
        }
        super.onBackPressed()
    }

    override fun onStop() {
        super.onStop()
        if(LearningVideoActivity.visible)releasePage()
        if (!isFinishing && !isChangingConfigurations && hasPendingTask())
            GateService.live?.ensurePendingActivityVisible()
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        /* GateActivity 是 singleTask：如果它还开着，新的 Intent 从这里进来。
           必须 setIntent，否则下面读到的还是上一次那个 Intent。 */
        if (intent != null) setIntent(intent)
        if (intent?.getBooleanExtra(EXTRA_CLOSE, false) == true) {
            closeNow()
            return
        }
        /* 孩子又按了一次「开始看电视」：重新走一遍放行判断 */
        if (intent?.getBooleanExtra(EXTRA_PLAY, false) == true) {
            if (!hasPendingTask()) {
                launchTelevisionHome()
                closeNow()
            } else {
                refreshTask(true)
            }
        } else refreshTask()
    }

    /**
     * 网页通知这边。
     *
     * 网页完成奖励页后发 finish。退出前还要确认没有下一位孩子的待办。
     */
    override fun onWebNotify(type: String, payloadJson: String) {
        when (type) {
            "finish" -> onMain { delayedFinish(250) }
            "empty" -> android.util.Log.w("KBGateActivity", "题库加载失败，保留答题页等待家长处理")
            "close" -> onMain {
                if(hasPendingTask()){refreshTask();return@onMain}
                // 自动弹题完成后只退出答题页，保留盒子原来的应用和界面。
                // 主动从首页进入时返回桌面，不绑定任何视频应用。
                if (isPlayMode) launchTelevisionHome()
                closeNow()
            }
            "log" -> android.util.Log.i("KBGateActivity", "网页日志：$payloadJson")
        }
    }

    /** 放行模式吗（家长按了「开始看电视」） */
    private val isPlayMode: Boolean
        get() = intent?.getBooleanExtra(EXTRA_PLAY, false) == true

    /**
     * 有没有没做完的题。
     *
     * 状态层（kb_tv_v2）里 gateState.pending 非空 = 上次没做完。
     * 有的话就得先做完才能放行。
     */
    private fun hasPendingTask(): Boolean {
        return try {
            val tv = Kv.readTv(prefs)
            val gs = tv.optJSONObject("gateState")
            val p = gs?.opt("pending")
            val signal = Kv.readCfg(prefs).optJSONObject("signal")?.optLong("forceAt", 0L) ?: 0L
            (p != null && p !== org.json.JSONObject.NULL) ||
                gs?.optBoolean("force", false) == true ||
                signal > (gs?.optLong("seenForceAt", 0L) ?: 0L)
        } catch (e: Exception) {
            true // 无法读取待办时不误当成已完成。
        }
    }

    /** 仅用于首页主动返回；周期答题完成只关闭自身，露出原来的任务。 */
    private fun launchTelevisionHome() {
        if (homeLaunched) return
        try {
            startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            homeLaunched = true
        } catch (e: Exception) {
            android.util.Log.e("KBGateActivity", "无法返回盒子桌面", e)
        }
    }

    /**
     * 关掉这个弹层，并且**把电视还给孩子正在看的东西**。
     *
     * 这里有个容易忽略的问题：
     *   弹层是开在「我们的任务」里的，而孩子看片在别的 App 的任务里。
     *   光 finish() 的话，屏幕会回到我们的启动器页面——
     *   孩子做完题，看到的是「设置界面」，不是动画片。
     *
     * 所以分两种情况：
     *   · 这个任务里只有弹层（我们的 App 从没被打开过）→ 整个任务撤掉，
     *     下面那个任务（视频）自然回到前台
     *   · 这个任务里还有启动器页面 → 先关弹层，再把整个任务挪到后台，
     *     让下面那个任务（视频）回到前台
     */
    private fun closeNow() {
        try {
            if (isTaskRoot) {
                finishAndRemoveTask()
            } else {
                finish()
                moveTaskToBack(true)
            }
        } catch (e: Exception) {
            try { finish() } catch (e2: Exception) { /* 忽略 */ }
        }
    }

    private fun releaseService() {
        if (serviceReleased) return
        serviceReleased = true
        GateService.activityAlive = false
        GateService.activityVisible = false
        GateService.appInForeground = false
        GateService.live?.onQuizActivityDestroyed()
    }

    private fun delayedFinish(ms: Long) {
        val expectedEpoch=pageEpoch
        web?.postDelayed({
            if(hasPendingTask()){refreshTask();return@postDelayed}
            if (!isFinishing && pageEpoch==expectedEpoch) {
                if (isPlayMode) launchTelevisionHome()
                else android.widget.Toast.makeText(this, R.string.gate_resume_tip, android.widget.Toast.LENGTH_SHORT).show()
                closeNow()
            }
        }, ms)
    }

    override fun onDestroy() {
        if(live===this)live=null
        releaseService()
        /* 全屏通知那条别留在通知栏里 */
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.cancel(GateService.FS_NOTIF_ID)
        } catch (e: Exception) { /* 忽略 */ }
        /* ⚠️ 网页必须 destroy：
         *   光 removeAllViews 的话，WebView 底下的网页还在跑，
         *   内存一直占着。这台电视内存很小，弹几次就会被系统杀掉。
         */
        releasePage();pageRoot=null
        super.onDestroy()
    }

    companion object {
        @Volatile private var live:GateActivity?=null
        fun isResumed(): Boolean = live?.let { it.learningResumed && !it.isFinishing } == true
        fun refreshCurrent(){live?.let{activity->activity.main.post{activity.refreshTask()}}}
        fun releaseForCourse(){live?.let{activity->if(!activity.learningResumed)activity.releasePage()}}
        fun dismissAutomatic() {
            val activity = live ?: return
            if (!activity.isPlayMode && !activity.isFinishing) {
                activity.releaseService()
                activity.closeNow()
            }
        }
        /** 服务用这个 extra 让已经开着的备用弹层自己关掉 */
        const val EXTRA_CLOSE = "close"

        /**
         * 「放行模式」标记：家长（孩子）按了首页的「开始看电视」。
         *
         * 跟平常弹题的区别：
         *   平常 = 闸门到点强制弹的，做完必须走完这一批才放行；
         *   放行 = 孩子自己主动要看，先看有没有上次没做完的题，
         *          有就接着做，没有就直接返回盒子桌面。
         */
        const val EXTRA_PLAY = "play"
    }
}
