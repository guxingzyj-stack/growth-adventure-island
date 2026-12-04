package com.kids.quizgate

import android.annotation.SuppressLint
import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

/** A sample question with its own window, no family JS bridge and no learning storage. */
object SetupTrial {
    private const val PAGE = "file:///android_asset/setup-trial.html"
    private val ui = Handler(Looper.getMainLooper())
    // Owned by the UI thread. Each HTTP request waits only for its own window.
    private var active: Trial? = null
    private class Trial(val id: String, val deadline: Long) {
        val result = CompletableFuture<JSONObject>()
        var view: WebView? = null
        var dismiss: (() -> Unit)? = null
    }

    fun renderedAt(ctx: Context): Long = Prefs.app(ctx).let {
        if (it.getInt("setup_trial_version", 0) == BuildConfig.VERSION_CODE) it.getLong("setup_trial_rendered_at", 0) else 0
    }
    fun clearReceipt(ctx: Context) {
        ui.post { cancel("验机已重置"); Prefs.app(ctx).edit().remove("setup_trial_version").remove("setup_trial_rendered_at").apply() }
    }
    private fun blocked(ctx: Context): String? {
        if (!GateService.running || !Prefs.app(ctx).getBoolean(Prefs.P_ENABLED, false)) return "请先开启电视守护，再试弹样题。"
        if (!(ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive ||
            (ctx.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked)
            return "电视处于待机或锁屏，请唤醒并解锁后重试。"
        val sp = Prefs.tv(ctx)
        if (GateService.overlayShowing || GateService.activityVisible || LearningVideoActivity.visible ||
            FamilyStore.ids(sp).any { FamilyStore.hasWork(sp, it) }) return "电视有进行中的任务，请完成后再验机。"
        return null
    }

    fun run(ctx: Context, id: String): JSONObject {
        require(id.matches(Regex("[A-Za-z0-9-]{8,80}"))) { "验机请求标识无效" }
        val trial = Trial(id, SystemClock.uptimeMillis() + 8000)
        ui.post {
            val reason = if (active != null) "电视上已有验机样题，请稍后再试。" else safeBlockReason(ctx)
            if (reason != null) { trial.result.complete(failure(trial, reason)); return@post }
            if (SystemClock.uptimeMillis() >= trial.deadline) return@post
            active = trial
            try {
                if (Settings.canDrawOverlays(ctx)) {
                    val manager = ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
                    val web = createView(ctx, trial)
                    val type = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                        else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
                    manager.addView(web, WindowManager.LayoutParams(-1, -1, type, WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED, PixelFormat.OPAQUE))
                    trial.dismiss = { manager.removeViewImmediate(web) }
                    web.requestFocus()
                    web.loadUrl(PAGE)
                } else {
                    ctx.startActivity(Intent(ctx, SetupTrialActivity::class.java).putExtra("trialId", id)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_MULTIPLE_TASK))
                }
            } catch (_: Exception) { cancel("电视未能打开样题，请检查题页显示权限后重试。") }
        }
        return try { trial.result.get(8500, TimeUnit.MILLISECONDS) } catch (_: Exception) {
            ui.post { if (active === trial) cancel("未收到电视画面回执，请检查屏幕和后台弹窗权限。") }
            failure(trial, "未收到电视画面回执，请检查屏幕和后台弹窗权限。")
        }
    }
    private fun failure(t: Trial, reason: String) = JSONObject().put("requestId", t.id).put("rendered", false).put("error", reason)
    private fun safeBlockReason(ctx: Context): String? = try { blocked(ctx) } catch (_: Exception) { "暂时无法确认电视状态，请稍后重试。" }

    fun cancel(reason: String) {
        val trial = active ?: return
        active = null
        runCatching { trial.dismiss?.invoke() }
        runCatching { trial.view?.destroy() }
        trial.result.complete(failure(trial, reason))
    }
    fun attach(activity: SetupTrialActivity, id: String?) {
        val t = active
        if (t == null || t.id != id || t.view != null) { activity.finish(); return }
        try {
            val view = createView(activity, t)
            t.dismiss = { activity.setContentView(View(activity)); activity.finishAndRemoveTask() }
            activity.setContentView(view)
            view.requestFocus()
            view.loadUrl(PAGE)
        } catch (_: Exception) { cancel("电视无法加载验机题页。"); activity.finish() }
    }
    fun activityClosed(activity: SetupTrialActivity) {
        if (active?.view?.context === activity) cancel("验机画面已关闭。")
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createView(ctx: Context, trial: Trial): WebView {
        var contentReady = false
        val web = object : WebView(ctx) {
            override fun onWindowFocusChanged(focused: Boolean) {
                super.onWindowFocusChanged(focused)
                if (focused && contentReady) invalidate()
            }
            override fun onDraw(canvas: Canvas) {
                super.onDraw(canvas)
                if (contentReady && hasWindowFocus() && isShown && getGlobalVisibleRect(Rect()) && !trial.result.isDone) post {
                    if (active !== trial || trial.result.isDone || !isShown || !hasWindowFocus() || SystemClock.uptimeMillis() >= trial.deadline) return@post
                    val reason = safeBlockReason(ctx)
                    if (reason != null) { cancel(reason); return@post }
                    val at = System.currentTimeMillis()
                    Prefs.app(ctx).edit().putInt("setup_trial_version", BuildConfig.VERSION_CODE).putLong("setup_trial_rendered_at", at).apply()
                    trial.result.complete(JSONObject().put("requestId", trial.id).put("rendered", true).put("renderedAt", at))
                    ui.postDelayed({ if (active === trial) cancel("验机已结束。") }, 10000)
                }
            }
        }
        trial.view = web
        web.settings.javaScriptEnabled = true
        web.settings.blockNetworkLoads = true
        web.isFocusableInTouchMode = true
        web.setOnKeyListener { _, key, event ->
            if (key != KeyEvent.KEYCODE_BACK) false
            else { if (event.action == KeyEvent.ACTION_UP && active === trial) cancel("验机画面已关闭。"); true }
        }
        web.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                if (url != PAGE || active !== trial) return
                view.evaluateJavascript("!!(document.getElementById('question') && document.querySelectorAll('button').length === 2)") { ready ->
                    if (ready == "true" && active === trial) view.postVisualStateCallback(1, object : WebView.VisualStateCallback() {
                        override fun onComplete(requestId: Long) { contentReady = true; view.invalidate() }
                    })
                }
            }
        }
        return web
    }
}

class SetupTrialActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        SetupTrial.attach(this, intent.getStringExtra("trialId"))
    }
    override fun onDestroy() { SetupTrial.activityClosed(this); super.onDestroy() }
}
