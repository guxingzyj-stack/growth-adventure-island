package com.kids.quizgate

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.view.KeyEvent
import android.webkit.WebView
import org.json.JSONObject
import java.lang.ref.WeakReference

/** 只管理自己的当前答题窗口：确认键短按回放原事件，长按说话；话筒键仅前台接管。 */
object HoldKeyRouter {
    private val main = Handler(Looper.getMainLooper())
    private var target = WeakReference<WebView>(null)
    private var ready = false
    private var down: KeyEvent? = null
    private var owned = -1
    private var longPress = false
    private var cancelled = false
    private var replaying = false
    private val ignoredMicrophones = mutableMapOf<Int, Long>()
    @Volatile var holding = false
        private set
    private val microphoneKeys = setOf(KeyEvent.KEYCODE_VOICE_ASSIST, KeyEvent.KEYCODE_ASSIST, KeyEvent.KEYCODE_SEARCH)
    private val confirmKeys = setOf(KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER)
    private fun front(view: WebView): Boolean {
        val host = view.context
        val visible = when(host) {
            is GateActivity -> host.learningResumed && !host.isFinishing
            is GateService -> host.learningWindowVisible()
            is QuizDreamService -> QuizDreamService.running
            else -> false
        }
        return visible && view.isAttachedToWindow && view.hasWindowFocus() &&
            (host.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isInteractive
    }
    private val trigger = Runnable {
        val view = target.get()
        if(owned < 0 || !ready || view == null || !front(view)) { cancel(); return@Runnable }
        longPress = true; holding = true
        view.evaluateJavascript("window.KBTutor&&window.KBTutor.holdStart()", null)
    }
    fun attach(view: WebView) { cancel(); target = WeakReference(view); ready = false }
    fun detach(view: WebView?) { if(target.get() === view) { cancel(); target.clear(); ready = false } }
    fun context(ctx: Context, input: JSONObject) {
        main.post {
            if(target.get()?.context !== ctx) return@post
            ready = input.optBoolean("ready") && target.get()?.let { front(it) } == true && try {
                SpeechClient.validate(ctx, input.getString("childId"), input.getString("questionId")); true
            } catch(_: Exception) { false }
        }
    }
    fun suspend(view: WebView?) { if(target.get() === view) { ready = false; cancel() } }
    fun cancel() {
        main.removeCallbacks(trigger); holding = false; cancelled = true
        HeldVoice.cancel()
        // 已吞下的按下必须配对吞下松开；不把残缺按键交给系统助手。
        main.postDelayed({ if(cancelled) { owned = -1; down = null } }, 20000)
    }
    fun filterSystem(event: KeyEvent): Boolean {
        if(event.keyCode !in microphoneKeys) return false
        if(consumeIgnored(event)) return true
        val view = target.get()
        if(view == null) {
            if(event.keyCode == owned && down?.downTime == event.downTime) {
                if(event.action == KeyEvent.ACTION_UP) { main.removeCallbacks(trigger); holding=false; owned=-1; down=null; HeldVoice.cancel() }
                return true
            }
            return false
        }
        return handle(view.context, view, event)
    }
    private fun consumeIgnored(event: KeyEvent): Boolean {
        val time = ignoredMicrophones[event.keyCode] ?: return false
        if(time == event.downTime) {
            if(event.action == KeyEvent.ACTION_UP) ignoredMicrophones.remove(event.keyCode)
            return true
        }
        if(event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) ignoredMicrophones.remove(event.keyCode)
        return false
    }
    fun handle(ctx: Context, view: WebView?, event: KeyEvent): Boolean {
        if(replaying || view == null || target.get() !== view) return false
        val code = event.keyCode
        if(code in microphoneKeys && consumeIgnored(event)) return true
        if(code == owned && down?.downTime == event.downTime) {
            if(event.action == KeyEvent.ACTION_DOWN && event.repeatCount > 0) return true
            if(event.action == KeyEvent.ACTION_UP) {
                main.removeCallbacks(trigger); val original = down; down = null; owned = -1
                holding = false
                if(longPress && !cancelled && !event.isCanceled) HeldVoice.release()
                else if(!longPress && !cancelled && !event.isCanceled && original != null && view.hasWindowFocus()) {
                    replaying = true
                    try { view.dispatchKeyEvent(original); view.dispatchKeyEvent(event) } finally { replaying = false }
                } else HeldVoice.cancel()
                longPress = false; cancelled = false
                return true
            }
        }
        if(event.action != KeyEvent.ACTION_DOWN || event.repeatCount != 0) return false
        if(code == owned && down?.downTime != event.downTime) { owned = -1; down = null }
        if(code == KeyEvent.KEYCODE_BACK && owned >= 0) { cancel(); return false }
        if(code !in confirmKeys && code !in microphoneKeys) return false
        if(!front(view) || !VoiceInput.enabled(ctx)) return false
        // 识别、回答或输入文字期间也属于答题模式：吞下额外话筒键，不误唤系统助手，且不打断原收音。
        if(code in microphoneKeys && (!ready || owned >= 0)) {
            val time = event.downTime
            ignoredMicrophones[code] = time
            main.postDelayed({ if(ignoredMicrophones[code] == time) ignoredMicrophones.remove(code) }, 20000)
            return true
        }
        if(!ready) return false
        main.removeCallbacks(trigger); down = KeyEvent(event); owned = code; longPress = false; cancelled = false
        main.postDelayed(trigger, if(code in microphoneKeys) 0 else 450)
        return true
    }
}
