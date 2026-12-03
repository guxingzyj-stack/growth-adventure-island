package com.kids.quizgate

import android.app.Activity
import android.os.Build
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager

/**
 * 让窗口真正占满整块屏幕。
 *
 * 为什么要专门做这个：
 *   电视的系统栏（状态栏 / 导航栏）不一定在，而且**系统默认会把窗口内容往里缩一圈**
 *   （insets 内缩）。结果就是答题页只占了屏幕中间一块，
 *   四周空出 10% 左右，题目被裁掉一截——电视上看着就是「没全屏」。
 *
 *   只靠主题里的 `windowFullscreen` 是不够的，那只是去掉标题栏，
 *   管不住系统栏和 insets。所以这里显式做三件事：
 *     ① 隐藏系统栏
 *     ② 取消 insets 内缩（内容铺到整块屏幕）
 *     ③ 焦点回到窗口时再执行一遍（按遥控器可能把系统栏唤出来）
 *
 * 另外一个可能：**电视自己的画面缩放（overscan）**。
 *   如果做完这些还是有黑边，那就是电视的显示设置在缩放画面，
 *   得去电视的「显示 / 画面设置」里把缩放关掉（叫「 overscan 补偿」「画面比例」之类）。
 */
fun Activity.applyFullscreen() {
    window.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
    val decor = window.decorView

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        window.setDecorFitsSystemWindows(false)
        fun hideSystemBars() {
            decor.windowInsetsController?.let { controller ->
                controller.hide(WindowInsets.Type.systemBars())
                controller.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        }
        // Activities can request fullscreen from onCreate, before their window is attached.
        if (decor.isAttachedToWindow) {
            hideSystemBars()
        } else {
            decor.post { hideSystemBars() }
        }
    } else {
        @Suppress("DEPRECATION")
        decor.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            )
    }
}
