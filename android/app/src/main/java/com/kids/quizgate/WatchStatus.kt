package com.kids.quizgate

import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.TextView

/** 可见的看片倒计时。窗口不接收触摸或遥控器焦点。 */
class WatchStatus(private val ctx: Context) {
    private val manager = ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private var label: TextView? = null
    var lastError: String = ""
        private set

    fun update(text: String, answering: Boolean, screenOn: Boolean) {
        if (answering || !screenOn) {
            label?.visibility = View.INVISIBLE
            return
        }
        if (!canShow(ctx)) { close(); return }
        if (label == null) {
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
                    WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
                PixelFormat.TRANSLUCENT
            ).apply {
                gravity = Gravity.TOP or Gravity.END
                x = (16 * density).toInt()
                y = (12 * density).toInt()
            }
            try { manager.addView(view, params); label = view; lastError = "" }
            catch (e: Exception) { lastError = e.toString(); return }
        }
        if(label?.text?.toString()!=text)label?.text = text
        label?.visibility = View.VISIBLE
    }

    fun close() {
        val view = label ?: return
        label = null
        try { manager.removeView(view) } catch (_: Exception) { }
    }

    companion object {
        fun canShow(ctx: Context): Boolean = Settings.canDrawOverlays(ctx)
    }
}
