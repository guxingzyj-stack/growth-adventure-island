package com.kids.quizgate

import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.TextView
import org.json.JSONObject

/** 可见的看片倒计时。窗口不接收触摸或遥控器焦点。 */
class WatchStatus(private val ctx: Context) {
    private val manager = ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private var label: TextView? = null
    private var nextRetryAt: Long = 0L
    var lastError: String = ""
        private set
    var visible: Boolean = false
        private set
    var lastText: String = ""
        private set
    var hiddenReason: String = ""
        private set

    fun update(text: String, answering: Boolean, screenOn: Boolean) {
        lastText = text
        val preReason = hiddenReasonFor(answering, screenOn)
        if (preReason.isNotEmpty()) {
            hiddenReason = preReason
            visible = false
            label?.visibility = View.INVISIBLE
            return
        }
        if (label == null) {
            val now = SystemClock.uptimeMillis()
            if (now < nextRetryAt) return
            val density = ctx.resources.displayMetrics.density
            val view = TextView(ctx).apply {
                textSize = 14f
                setTextColor(Color.WHITE)
                typeface = Typeface.DEFAULT_BOLD
                setPadding((12 * density).toInt(), (7 * density).toInt(), (12 * density).toInt(), (7 * density).toInt())
                background = GradientDrawable().apply {
                    setColor(Color.parseColor("#E6324556"))
                    cornerRadius = 8 * density
                }
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            val type = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                type, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
            ).apply {
                gravity = Gravity.TOP or Gravity.END
                x = (16 * density).toInt()
                y = (12 * density).toInt()
            }
            try {
                manager.addView(view, params)
                label = view
                lastError = ""
                nextRetryAt = 0L
            } catch (e: Exception) {
                lastError = e.toString()
                hiddenReason = failureReasonFor(e)
                visible = false
                nextRetryAt = now + RETRY_DELAY_MS
                return
            }
        }
        if (label?.text?.toString() != text) label?.text = text
        label?.visibility = View.VISIBLE
        hiddenReason = ""
        visible = true
    }

    fun close() {
        val view = label
        label = null
        visible = false
        hiddenReason = "closed"
        if (view == null) return
        try { manager.removeView(view) } catch (_: Exception) { }
    }

    fun snapshot(): JSONObject = JSONObject()
        .put("canShow", canShow(ctx) || visible)
        .put("visible", visible)
        .put("lastText", lastText)
        .put("hiddenReason", hiddenReason)
        .put("lastError", lastError)

    companion object {
        private const val RETRY_DELAY_MS = 5000L

        fun canShow(ctx: Context): Boolean = Settings.canDrawOverlays(ctx)

        internal fun hiddenReasonFor(answering: Boolean, screenOn: Boolean): String = when {
            answering -> "answering"
            !screenOn -> "screen_off"
            else -> ""
        }

        internal fun failureReasonFor(e: Throwable): String = when (e) {
            is SecurityException, is WindowManager.BadTokenException -> "missing_overlay_permission"
            else -> "add_view_failed"
        }

        fun defaultSnapshot(ctx: Context): JSONObject {
            val allowed = canShow(ctx)
            return JSONObject()
                .put("canShow", allowed)
                .put("visible", false)
                .put("lastText", "")
                .put("hiddenReason", if (allowed) "service_stopped" else "missing_overlay_permission")
                .put("lastError", "")
        }
    }
}
