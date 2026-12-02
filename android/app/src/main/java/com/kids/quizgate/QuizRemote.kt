package com.kids.quizgate

import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import java.lang.ref.WeakReference
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.json.JSONObject

/** 只向自己的答题 WebView 发送方向/确认键，不控制系统或其他应用。 */
object QuizRemote {
    private val main = Handler(Looper.getMainLooper())
    private var target = WeakReference<WebView>(null)
    private val keys = setOf("up", "down", "left", "right", "enter")
    private val testDown = mutableMapOf<Int, Long>()
    internal fun testHold(action: String, code: Int, system: Boolean): JSONObject {
        require(BuildConfig.APPLICATION_ID.endsWith(".logintest"))
        require(action in listOf("down","up","cancel") && code in listOf(23,66,231))
        val result=JSONObject(); val done=CountDownLatch(1)
        main.post {
            try {
                val now=android.os.SystemClock.uptimeMillis(); if(action=="down") testDown[code]=now
                val event=android.view.KeyEvent(testDown[code]?:now,now,if(action=="down") 0 else 1,code,0,0,-1,0,if(action=="cancel") android.view.KeyEvent.FLAG_CANCELED else 0)
                if(action!="down") testDown.remove(code)
                val view=target.get(); result.put("handled",if(system) HoldKeyRouter.filterSystem(event) else view?.dispatchKeyEvent(event) ?: false)
            } catch(e:Exception) { result.put("error",e.message) } finally { done.countDown() }
        }
        require(done.await(2,TimeUnit.SECONDS)) { "测试按键超时" }; return result
    }

    fun attach(view: WebView) { target = WeakReference(view); HoldKeyRouter.attach(view) }
    fun detach(view: WebView?) { if (target.get() === view) { HoldKeyRouter.detach(view); target.clear() } }

    fun send(key: String): JSONObject {
        if (key !in keys) return JSONObject().put("ok", false).put("error", "只支持 up/down/left/right/enter")
        val result = JSONObject()
        val done = CountDownLatch(1)
        val job = Runnable {
            try {
                val view = target.get()
                if (view == null || !view.isAttachedToWindow) {
                    result.put("ok", false).put("error", "答题页没有打开")
                    done.countDown()
                } else {
                    view.evaluateJavascript("JSON.stringify(window.KBGate.remoteKey(" + JSONObject.quote(key) + "))") { value ->
                        try {
                            val raw = org.json.JSONTokener(value).nextValue() as? String
                            val ui = JSONObject(raw ?: "{}")
                            result.put("ok", ui.optBoolean("ok", false)).put("key", key).put("ui", ui)
                        } catch (e: Exception) { result.put("ok", false).put("error", e.toString()) }
                        finally { done.countDown() }
                    }
                }
            } catch (e: Exception) { result.put("ok", false).put("error", e.toString()); done.countDown() }
        }
        if (Looper.myLooper() == Looper.getMainLooper()) job.run() else main.post(job)
        if (!done.await(2, TimeUnit.SECONDS)) {
            main.removeCallbacks(job)
            return JSONObject().put("ok", false).put("error", "答题页响应超时")
        }
        return result
    }
}
