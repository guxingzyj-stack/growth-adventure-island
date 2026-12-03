package com.kids.quizgate

import android.app.AlarmManager
import android.app.PendingIntent
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

/**
 * 看门狗：闸门服务被杀之后，自己把它拉回来。
 *
 * **为什么必须有这个**（真机踩出来的）：
 *   创维 A4101 这类国产 ROM 有「后台管控」——
 *   应用退到后台一会儿就被杀掉。实测三种触发方式：
 *     ① 从我们的页面跳到系统设置页 → 进程当场没了
 *     ② 后台启动 Activity 被系统拦掉 → 我们的 App 退到后台 → 进程也没了
 *     ③ 弹层网页把 2.3 MB 题库全灌进 WebView → 内存爆掉 → 进程没了
 *   进程一死，闸门服务跟着死，**看片计时就停在那一刻**，
 *   而屏幕上什么提示都没有——家长完全看不出来闸门已经不工作了。
 *   （服务是 START_STICKY，本该被系统拉回来，但这个 ROM 不理它。）
 *
 * **怎么办**：
 *   用 AlarmManager 挂一个重复闹钟。闹钟是由系统持有的，
 *   我们的进程被杀了它照样在响——响的时候检查一下：
 *   服务还活着就接着挂下一个；死了就把它拉起来。
 *
 *   顺便还解决了一件事：**开机自启**。
 *   有些电视的「关机」其实是待机，唤醒时不发开机广播；
 *   但只要服务起来过一次，闹钟就挂上了，
 *   后面服务被杀多少次都能自己回来。
 *
 * **v4.2 改的三处**（都是真机打出来的）：
 *   ① `setRepeating` → `setExactAndAllowWhileIdle`
 *      setRepeating 在 Android 6 以后是「不精确」的，系统忙的时候能拖十几分钟，
 *      而且 Doze（待机）里可能干脆不响。闸门被拖着不弹，孩子就多看一集。
 *      改成精确闹钟，并且**每次响完自己续下一个**（链式），
 *      漏掉一次也不会整条链断掉。
 *   ② 间隔 5 分钟 → 2 分钟
 *   ③ 记心跳 `watchdog_at`
 *      以前只能看到「服务不在了」，分不清是
 *      「闹钟响过但拉不起来」还是「闹钟压根没响」。
 *      后者只有一种解释：**ROM 把我们的应用强杀了（force-stop）**，
 *      force-stop 会连所有闹钟一起取消，只有家长手动打开 App 才能恢复。
 *      这跟「被杀」是两回事，处置办法也不同（加白名单 / 允许自启动）。
 */
class WatchdogReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val app = context.applicationContext
        if (intent?.action == ACTION_BOOT_RETRY) {
            if (!GateService.running) {
                try {
                    BootReceiver().handleBoot(app, retry = false)
                } catch (e: Exception) {
                    val reason = e.message ?: e.javaClass.name
                    Log.e(TAG, "开机兜底重试失败", e)
                    Prefs.app(app).edit()
                        .putLong(Prefs.P_BOOT_TRY_AT, System.currentTimeMillis())
                        .putString(Prefs.P_BOOT_RESULT, "开机兜底重试失败：$reason")
                        .putString(Prefs.P_WATCHDOG_FAIL, reason)
                        .apply()
                }
            }
            return
        }
        if (!Prefs.app(app).getBoolean(Prefs.P_ENABLED, false)) { cancel(app); return }
        try {
            /* 心跳：告诉诊断接口「看门狗还活着」。 */
            Prefs.app(app).edit().putLong(Prefs.P_WATCHDOG_AT, System.currentTimeMillis()).apply()

            if (GateService.running) {
                Log.i(TAG, "看门狗：闸门还在跑，接着挂下一个闹钟")
            } else {
                Log.i(TAG, "看门狗：闸门不在了，把它拉起来")
                val i = Intent(app, GateService::class.java).setAction(GateService.ACTION_START)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    app.startForegroundService(i)
                } else {
                    app.startService(i)
                }
                /* 拉起来之后记一笔，过一会儿诊断里能看到「是看门狗救回来的」。 */
                Prefs.app(app).edit()
                    .putLong(Prefs.P_WATCHDOG_RESCUE_AT, System.currentTimeMillis())
                    .apply()
            }
        } catch (e: Exception) {
            Log.e(TAG, "看门狗拉起服务失败", e)
            /* 失败也要说清楚，否则诊断里只看到「服务不在了」，不知道是它没响还是拉不起来。 */
            Prefs.app(app).edit()
                .putString(Prefs.P_WATCHDOG_FAIL, (e.message ?: e.javaClass.name)).apply()
        } finally {
            /* 不管成没成功，都要把下一个闹钟挂上，
               不然一次失败之后就再也没人管了。 */
            if (Prefs.app(app).getBoolean(Prefs.P_ENABLED, false)) schedule(app)
        }
    }

    companion object {
        private const val TAG = "KBWatchdog"

        /** 闹钟的动作名（自己定义的，系统和别的 App 不会碰它） */
        const val ACTION = "com.kids.quizgate.action.WATCHDOG"
        internal const val ACTION_BOOT_RETRY = "com.kids.quizgate.action.BOOT_RETRY"

        /**
         * 隔多久检查一次（毫秒）。2 分钟。
         *
         * 不用太短：每次响都要占一点内存（拉起服务 = 重建 WebView），
         * 而这台电视内存很小。2 分钟是「孩子察觉不到」和「别太费」之间的折中。
         */
        private const val INTERVAL_MS = 2 * 60 * 1000L

        private const val REQUEST_CODE = 9002

        /**
         * 挂一个 2 分钟一次的闹钟。
         *
         * 精确闹钟（setExactAndAllowWhileIdle）：
         *   Android 12（API 31）起，系统要用户单独给「精确闹钟」权限。
         *   没给就调 setExactAndAllowWhileIdle 会抛异常——
         *   所以先问一句 canScheduleExactAlarms()，不行就退回普通闹钟。
         *   这台电视是 Android 9，用不着这个分支，但新设备上不能炸。
         */
        @SuppressLint("MissingPermission")
        fun schedule(ctx: Context) {
            try {
                val app = ctx.applicationContext
                val am = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
                val pi = pending(app)
                val at = android.os.SystemClock.elapsedRealtime() + INTERVAL_MS
                /* 精确 + 待机也能响。minSdk 是 24（Android 7.0），M 以下的分支不用写了。 */
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                        throw SecurityException("系统没给「精确闹钟」权限")
                    }
                    am.setExactAndAllowWhileIdle(
                        AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pi
                    )
                } catch (e: Exception) {
                    Log.w(TAG, "精确闹钟不可用，退回普通闹钟", e)
                    am.setRepeating(
                        AlarmManager.ELAPSED_REALTIME_WAKEUP, at, INTERVAL_MS, pi
                    )
                }
            } catch (e: Exception) {
                Log.w(TAG, "看门狗闹钟设置失败", e)
            }
        }

        /** 停掉看门狗（家长主动「停止闸门」时才用） */
        fun cancel(ctx: Context) {
            try {
                val app = ctx.applicationContext
                val am = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
                am.cancel(pending(app))
            } catch (e: Exception) { /* 忽略 */ }
        }

        private fun pending(app: Context): PendingIntent = PendingIntent.getBroadcast(
            app, REQUEST_CODE,
            Intent(app, WatchdogReceiver::class.java).setAction(ACTION),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }
}
