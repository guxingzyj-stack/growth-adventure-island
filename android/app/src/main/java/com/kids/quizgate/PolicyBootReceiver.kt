package com.kids.quizgate

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.app.AlarmManager
import android.app.PendingIntent
import android.os.SystemClock
import android.os.UserManager
import android.util.Log

/** 同签名兼容组件收到真实开机广播后通知主程序；由清单的签名权限保护。 */
class PolicyBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != ACTION_READY && intent?.action != ACTION_UNLOCK_RETRY) return
        if (isUnlocked(context)) BootReceiver().handleBoot(context)
        else deferUntilUnlocked(context, intent.getIntExtra("attempt", 0))
    }

    companion object {
        private const val ACTION_READY = "com.kids.quizgate.action.BOX_BOOT_READY"
        private const val ACTION_UNLOCK_RETRY = "com.kids.quizgate.action.BOOT_UNLOCK_RETRY"

        internal fun isUnlocked(context: Context): Boolean =
            context.getSystemService(UserManager::class.java).isUserUnlocked

        /** 早期开机入口只使用系统服务，不访问尚未解锁的题库和家长配置。 */
        internal fun deferUntilUnlocked(context: Context, attempt: Int = 0) {
            if (attempt >= 150) {
                Log.w("KBBootReceiver", "用户尚未解锁，等待常规开机通知")
                return
            }
            val alarm = context.getSystemService(AlarmManager::class.java)
            val pending = PendingIntent.getBroadcast(context, 9002,
                Intent(context, PolicyBootReceiver::class.java).setAction(ACTION_UNLOCK_RETRY)
                    .putExtra("attempt", attempt + 1),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            // 本地 Android 9 盒子无需额外精确闹钟授权；其他系统保留不精确兜底。
            val at = SystemClock.elapsedRealtime() + 2000L
            if (android.os.Build.VERSION.SDK_INT < 31 || alarm.canScheduleExactAlarms())
                alarm.setExact(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pending)
            else alarm.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pending)
        }
    }
}
