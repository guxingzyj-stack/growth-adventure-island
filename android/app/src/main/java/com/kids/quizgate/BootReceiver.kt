package com.kids.quizgate

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

/**
 * 开机自启：电视一开机，就把闸门拉起来。
 *
 * 为什么必须有这个：
 *   这个闸门的整个逻辑是「在后台一直计时，到点弹题」。
 *   家长手动点一次「启动闸门」只能管到下一次关机——
 *   电视重启以后服务没了，就再没人计时了，闸门等于不存在。
 *   孩子于是养成了「重启电视就绕过去」的习惯，闸门形同虚设。
 *
 * 为什么开机还要先出一批题：
 *   主循环是「开机 → 先做题 → 做完给一段看电视时间 → 时间到再做题 → 做完才准继续」。
 *   开机那一批题，就是这一整段看电视时间的入场券。
 *   所以服务起来之后要主动弹一次，不是干等着计时走完。
 *
 * 一个前提：家长得先在页面上启动过一次闸门。
 *   家长点过「停止闸门」= 不想用，那就别在开机时偷偷爬起来——
 *   所以这里认一个「家长启用过」的开关，没启用过就什么都不做。
 */
class BootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        when (action) {
            Intent.ACTION_BOOT_COMPLETED,
            "android.intent.action.QUICKBOOT_POWERON",
            /* 有些国产 ROM 的电视只发 LOCKED_BOOT_COMPLETED（解锁前那一下），
               只接 BOOT_COMPLETED 就会一次都收不到。多接一个，多一分机会。 */
            "android.intent.action.LOCKED_BOOT_COMPLETED" -> handleBoot(context)
            /* 待机唤醒：很多智能电视的「关机」其实是待机，唤醒时系统**不会**重启，
               也就不会发开机广播——服务早被系统杀了，就再没人计时了。
               所以唤醒时也要把闸门拉回来（但不弹题：那不是「开机」）。 */
            Intent.ACTION_SCREEN_ON,
            Intent.ACTION_USER_PRESENT -> handleWake(context)
            /* 刚更新完 App：把闸门顺手拉起来。
               不然每次升级之后都得家长手动点一次「启动闸门」，
               忘了这一下，电视开机后就没人管了。 */
            Intent.ACTION_MY_PACKAGE_REPLACED -> handleUpdated(context)
            else -> return
        }
    }

    /** App 刚被更新：启动服务（不安排开机出题——这不是开机） */
    private fun handleUpdated(ctx: Context) {
        val app = ctx.applicationContext
        try {
            if (!Prefs.app(app).getBoolean(Prefs.P_ENABLED, false)) return
            val i = Intent(app, GateService::class.java).setAction(GateService.ACTION_START)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                app.startForegroundService(i)
            } else {
                app.startService(i)
            }
            record(app, "App 刚更新，已自动把闸门拉起来")
        } catch (e: Exception) {
            Log.e(TAG, "更新后启动失败", e)
            record(app, "更新后启动失败：" + (e.message ?: e.javaClass.simpleName))
        }
    }

    /** 待机唤醒：服务还活着就什么都不做，死了就拉回来 */
    private fun handleWake(ctx: Context) {
        try {
            if (GateService.running) return
            val app = ctx.applicationContext
            if (!Prefs.app(app).getBoolean(Prefs.P_ENABLED, false)) return
            val i = Intent(app, GateService::class.java).setAction(GateService.ACTION_START)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                app.startForegroundService(i)
            } else {
                app.startService(i)
            }
            Log.i(TAG, "唤醒：闸门已自动恢复")
            record(app, "屏幕唤醒后自动恢复了闸门")
        } catch (e: Exception) {
            Log.e(TAG, "唤醒后恢复失败", e)
            record(ctx, "唤醒后恢复失败：" + (e.message ?: e.javaClass.simpleName))
        }
    }

    /** 完整开机（系统真的重启了）：启动服务 + 安排开机第一道题 */
    internal fun handleBoot(ctx: Context, retry: Boolean = true) {
        if (!PolicyBootReceiver.isUnlocked(ctx)) {
            PolicyBootReceiver.deferUntilUnlocked(ctx)
            return
        }
        val app = ctx.applicationContext
        try {
            if (!Prefs.app(app).getBoolean(Prefs.P_ENABLED, false)) {
                /* 闸门是关着的（家长主动停过，或者从来没启用过）→ 不开机自启 */
                Log.i(TAG, "闸门没启用，开机不自动启动")
                record(app, "闸门没启用（家长停过或从没启用过），所以没启动")
                return
            }
            val bootCount = android.provider.Settings.Global.getInt(app.contentResolver,
                android.provider.Settings.Global.BOOT_COUNT, -1)
            val alreadyStarted = bootCount >= 0 &&
                Prefs.app(app).getInt("last_handled_boot_count", -2) == bootCount
            if (alreadyStarted && GateService.running) return
            val i = Intent(app, GateService::class.java).setAction(
                if (alreadyStarted) GateService.ACTION_START else GateService.ACTION_BOOT)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                app.startForegroundService(i)
            } else {
                app.startService(i)
            }
            if (bootCount >= 0) Prefs.app(app).edit().putInt("last_handled_boot_count", bootCount).apply()
            Log.i(TAG, "开机：闸门已自动启动")
            record(app, "已发出开机启动指令")
            /* 看门狗也挂上：万一服务又被 ROM 杀了，闹钟会把它拉回来 */
            WatchdogReceiver.schedule(app)
            /* 兜底：开机那一瞬间系统往往还没准备好，后台启动容易被拒。
               再设个 20 秒后的闹钟，那会儿再试一次。 */
            if (retry) scheduleFallback(app)
        } catch (e: Exception) {
            /* 国产 ROM 有可能在开机阶段禁掉后台启动，失败就失败，
               下次家长手动开一次就行，别把开机搞崩了。 */
            Log.e(TAG, "开机自启失败", e)
            record(app, "启动失败：" + (e.message ?: e.javaClass.simpleName))
            if (retry) scheduleFallback(app)
        }
    }

    /**
     * 兜底闹钟：20 秒后再启动一次服务。
     *
     * 为什么需要：
     *   电视刚开机那一两秒，系统还在加载桌面和各个后台，
     *   这时候很多 ROM 不让后台启动服务——广播收到了，但服务起不来，
     *   表现就是「开机完全没反应」，而我们什么都查不到。
     *   过 20 秒系统松快了，再试一次就有很大机会成。
     *
     * 用的是「不精确闹钟」，不需要任何额外权限。
     */
    private fun scheduleFallback(ctx: Context) {
        try {
            val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val pi = PendingIntent.getBroadcast(
                ctx, 9001,
                Intent(ctx, WatchdogReceiver::class.java).setAction(WatchdogReceiver.ACTION_BOOT_RETRY),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                android.os.SystemClock.elapsedRealtime() + FALLBACK_DELAY_MS, pi)
        } catch (e: Exception) {
            Log.w(TAG, "兜底闹钟设置失败", e)
        }
    }

    /**
     * 把这一次开机广播的处理结果记下来。
     *
     * 为什么非记不可：
     *   电视上没有 logcat，用户只能看到屏幕。
     *   「开机没反应」有好几种原因（广播没收到 / ROM 拦了 / 闸门没启用 / 服务起来了但弹层弹不出来），
     *   不留个记录就只能靠猜。这里记下来，首页直接显示给用户看。
     */
    private fun record(ctx: Context, msg: String) {
        try {
            Prefs.app(ctx).edit()
                .putLong(Prefs.P_BOOT_TRY_AT, System.currentTimeMillis())
                .putString(Prefs.P_BOOT_RESULT, msg)
                .apply()
        } catch (e: Exception) { /* 忽略 */ }
    }

    companion object {
        private const val TAG = "KBBootReceiver"

        /** 兜底闹钟延后多久（毫秒） */
        private const val FALLBACK_DELAY_MS = 20000L
    }
}
