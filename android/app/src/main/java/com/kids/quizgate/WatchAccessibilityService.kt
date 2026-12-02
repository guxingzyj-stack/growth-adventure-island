package com.kids.quizgate

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.util.Log
import android.view.accessibility.AccessibilityEvent

/**
 * 无障碍服务：监听前台应用；在拦截开机广播的盒子上提供系统绑定的恢复入口。
 *
 * 为什么留着它：
 *   「什么算看电视」这件事，最准的判断是「当前前台 App 是不是视频类」。
 *   没有它的话只能保守地按「屏幕亮着、且孩子不在用我们的 App」来算——
 *   也就是说写作业的时候也会被计时弹题。这个太烦人，早晚要改。
 *
 * 常规计时不依赖它；创维 A4101 的开机广播被延迟时，已启用的系统绑定
 * 可以更早恢复闸门。仍服从家长启用开关，并按真实 BOOT_COUNT 去重。
 *
 * 这里只听「窗口切换」事件，不读屏幕内容（canRetrieveWindowContent=false），
 * 尽量少碰孩子的隐私。
 */
class WatchAccessibilityService : AccessibilityService() {

    companion object {
        private const val TAG = "KBWatchService"

        /** 当前前台 App 的包名（可能在任意线程被读，用 volatile） */
        @Volatile
        var foregroundPackage: String? = null
            private set

        /** 无障碍服务是否正在运行 */
        @Volatile
        var running: Boolean = false
            private set

        /** 打开系统的无障碍设置页 */
        fun openSettings(context: Context) {
            val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            try {
                context.startActivity(intent)
            } catch (e: Exception) {
                Log.w(TAG, "打开无障碍设置失败", e)
            }
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        serviceInfo = serviceInfo.apply { flags = flags or android.accessibilityservice.AccessibilityServiceInfo.FLAG_REQUEST_FILTER_KEY_EVENTS }
        running = true
        Log.i(TAG, "无障碍服务已连接")
        // 系统在用户解锁后主动绑定；不依赖厂商串行的 BOOT_COMPLETED 队列。
        // 同一轮开机中的重新绑定只恢复服务，不重复安排开机题。
        BootReceiver().handleBoot(this)
    }
    override fun onKeyEvent(event: android.view.KeyEvent): Boolean = HoldKeyRouter.filterSystem(event)

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val pkg = event?.packageName?.toString() ?: return
        if (pkg.isEmpty()) return
        if (pkg == packageName) return          /* 我们自己的 App 不算「看电视」 */
        foregroundPackage = pkg
    }

    override fun onInterrupt() {
        Log.i(TAG, "无障碍服务被打断")
    }

    override fun onDestroy() {
        running = false
        foregroundPackage = null
        super.onDestroy()
    }
}
