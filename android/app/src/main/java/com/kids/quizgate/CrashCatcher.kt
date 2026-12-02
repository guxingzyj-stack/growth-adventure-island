package com.kids.quizgate

import android.content.Context
import android.util.Log

/**
 * 崩溃自取器。
 *
 * 为什么要有这个：
 *   这台电视没有 USB 口、也开不了网络 ADB，**拿不到 logcat**。
 *   应用一旦崩了，屏幕上什么都没有（有的 ROM 连「应用已停止运行」的框都不弹），
 *   外面只知道「进程没了」，不知道死在哪一行——
 *   只能靠猜，猜错一次就白折腾一轮（这一晚上已经猜了好几轮）。
 *
 *   所以这里装一个全局的未捕获异常处理器：
 *   崩之前先把堆栈写进 SharedPreferences（**同步写**，进程马上就死，异步写来不及），
 *   然后照常交给系统处理（崩溃行为不变，用户该看到的提示还是能看到）。
 *
 *   下次诊断接口一读，就知道上次死在什么上面了。
 *
 * ⚠️ 还有一个副作用很好用：
 *   如果进程死了、但**没有**崩溃记录，那就说明不是崩的，
 *   是被系统/ROM 杀掉的（后台管控、内存不足）。
 *   「崩了」和「被杀了」是两回事，这个判断能一次分清。
 */
object CrashCatcher {

    private const val TAG = "KBCrash"

    @Volatile
    private var installed = false

    /** 装一次就够，重复装会把上一个处理器套进套套里 */
    fun install(ctx: Context) {
        if (installed) return
        installed = true
        val app = ctx.applicationContext
        val prev = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { t, e ->
            try {
                save(app, t, e)
            } catch (e2: Throwable) {
                Log.w(TAG, "连崩溃记录都写不进去", e2)
            }
            /* 照常交给系统：崩溃的表现不变，用户还是能看到系统的提示 */
            try {
                prev?.uncaughtException(t, e)
            } catch (e3: Throwable) { /* 忽略 */ }
        }
    }

    private fun save(app: Context, t: Thread, e: Throwable) {
        val sb = StringBuilder()
        sb.append(e.javaClass.name).append(": ").append(e.message ?: "（没有说明）").append('\n')
        sb.append("线程：").append(t.name).append('\n')
        val frames = e.stackTrace
        for (i in frames.indices) {
            if (i >= 12) break
            sb.append("  at ").append(frames[i].toString()).append('\n')
        }
        val cause = e.cause
        if (cause != null) {
            sb.append("原因：").append(cause.javaClass.name).append(": ")
                .append(cause.message ?: "").append('\n')
            for (i in cause.stackTrace.indices) {
                if (i >= 6) break
                sb.append("  at ").append(cause.stackTrace[i].toString()).append('\n')
            }
        }
        /* commit() 不是 apply()：进程马上就要死了，异步写可能来不及落盘 */
        try {
            Prefs.app(app).edit()
                .putString(Prefs.P_LAST_CRASH, sb.toString())
                .putLong(Prefs.P_LAST_CRASH_AT, System.currentTimeMillis())
                .commit()
        } catch (e2: Throwable) { /* 忽略 */ }
    }
}
