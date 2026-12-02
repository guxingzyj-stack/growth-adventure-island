package com.kids.quizgate

import android.graphics.Color
import android.service.dreams.DreamService
import android.view.KeyEvent
import android.webkit.WebView
import android.widget.FrameLayout

/**
 * 屏保路：把答题页做成**系统的屏幕保护程序**。
 *
 * 为什么这是第三条路：
 *   悬浮窗需要「显示在其他应用上层」这个权限，很多品牌智能电视根本不给；
 *   备用全屏页（GateActivity）不挑权限，但它会把视频 App 顶到后台；
 *   而 Dream 是**系统自己的全屏窗口**——不需要任何权限，
 *   而且天生就是盖在所有东西上面的。
 *
 * 怎么用（家长要做一步）：
 *   电视「设置 → 显示 → 屏幕保护程序」里选「成长冒险岛」。
 *   之后电视一空闲就显示我们的页面。
 *   到点时我们还会主动尝试触发一次（ACTION_DREAM），
 *   触发不了就自动退回备用全屏页，不会让孩子卡在黑屏前什么也做不了。
 *
 * 和另外两条路共用同一套网页（gate.html），出题、判分、放行逻辑完全一样。
 */
class QuizDreamService : DreamService(), WebHost {

    override val prefs get() = Prefs.tv(this)

    private var web: WebView? = null

    /** 是不是已经关了（DreamService 不是 Activity，没有 isFinishing） */
    private var closed = false

    /** 网页通知是跑在 JS 线程上的，要动界面得回主线程 */
    private val main = android.os.Handler(android.os.Looper.getMainLooper())

    private fun onMain(block: () -> Unit) {
        main.post(block)
    }

    override fun onAttachedToWindow() {
        if (!Prefs.app(this).getBoolean(Prefs.P_ENABLED, false)) {
            closeNow()
            return
        }
        /* 允许触摸和遥控器操作，不然孩子按不动 */
        setInteractive(true)
        /* 铺满整块屏幕，别在四周留一圈空隙 */
        setFullscreen(true)

        val root = FrameLayout(this)
        root.setBackgroundColor(Color.parseColor("#F3EFE8"))

        val w = makeAppWebView(this) { msg ->
            /* 网页没加载出来时，屏幕上给一句人话，别是一片空白 */
            onMain {
                try {
                    root.removeAllViews()
                    root.addView(errorView(this, msg))
                } catch (e: Exception) { /* 忽略 */ }
            }
        }
        /* 挡住返回键：孩子一按返回就把题跳过了 */
        w.setOnKeyListener { _, keyCode, event -> VoiceInput.handleKey(this, w, keyCode, event) || ChildNavigation.back(w,keyCode,event) }
        root.addView(
            w,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(root)
        web = w
        QuizRemote.attach(w)
        active = this
        running = true

        w.loadUrl(GateService.ASSET_ROOT + "gate.html?build=1")
    }

    /**
     * 网页通知这边。
     * 延时关闭的理由和 GateActivity 一样：
     *   网页要停 1.5 秒让孩子看清「这一批做完了」，所以不能收到 finish 就关。
     */
    override fun onWebNotify(type: String, payloadJson: String) {
        when (type) {
            "finish" -> onMain { delayedFinish(1700) }
            "empty" -> android.util.Log.w("KBDream", "题库加载失败，保留答题页")
            "close" -> onMain { closeNow() }
            "log" -> android.util.Log.i("KBDream", "网页日志：$payloadJson")
        }
    }

    private fun delayedFinish(ms: Long) {
        web?.postDelayed({ if (!closed) closeNow() }, ms)
    }

    /** 退出屏保，电视回到刚才的画面 */
    private fun closeNow() {
        if (closed) return
        closed = true
        try {
            finish()
        } catch (e: Exception) { /* 忽略 */ }
    }

    override fun onDetachedFromWindow() {
        SpeechPlayback.stop(); VoiceInput.cancel()
        if (active === this) active = null
        running = false
        try {
            QuizRemote.detach(web)
            web?.destroy()
        } catch (e: Exception) { /* 忽略 */ }
        web = null
        super.onDetachedFromWindow()
    }

    companion object {
        private var active: QuizDreamService? = null

        fun dismiss() { active?.closeNow() }

        /**
         * 屏保是不是正开着。
         *
         * 用途：主动触发屏保之后，要能判断「到底起没起来」——
         * 有的 ROM 不认 ACTION_DREAM，intent 发出去了但什么也没发生。
         * 这种情况下要自动退回备用全屏页，不然孩子就对着黑屏发呆了。
         */
        @Volatile
        var running: Boolean = false
    }
}
