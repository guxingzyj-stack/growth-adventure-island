package com.kids.quizgate

import android.content.Context
import android.util.Log

/**
 * 局域网 HTTP 服务的「进程级宿主」。
 *
 * 为什么要单独抽出来：
 *   原来这个服务是 GateService 的一个字段——服务一停，端口就关了。
 *   于是出现一个很尴尬的局面：**正是「服务没起来」这个故障本身，
 *   把唯一的诊断通道也一起关掉了**，外面连都连不上，什么都查不了。
 *
 *   现在改成：HTTP 服务跟着**进程**走，不跟着服务走。
 *   · 启动器页面一打开 → HttpHost.ensure() → 端口就开了
 *   · 闸门服务起来 → 也调 HttpHost.ensure()（同一个实例，不会重复占端口）
 *   · 闸门服务被停掉 → 端口还开着（只读的诊断接口还能用）
 *
 * 什么时候真的关掉：进程死掉之后，端口自然就没了。
 * 这对「家长端设置」也有好处——服务停了，家长端的页面照样打得开，
 * 能看到「闸门没启动」，而不是「连不上」。
 *
 * @Suppress("StaticFieldLeak") 放心里了：
 *   静态字段里那个 LocalHttpServer 拿的是**应用级 Context**
 *   （HttpHost.ensure 里传的是 ctx.applicationContext），
 *   不是 Activity，所以不会跟着页面泄漏。
 */
@Suppress("StaticFieldLeak")
object HttpHost {

    private const val TAG = "KBHttpHost"

    @Volatile
    private var server: LocalHttpServer? = null

    /**
     * 拿到（必要时启动）局域网服务。
     *
     * @return 服务实例；端口被别的程序占着之类的失败就返回 null（不抛异常——
     *         这个地方抛异常会把调用方的流程整个打断，弊大于利）。
     */
    @Synchronized
    fun ensure(ctx: Context): LocalHttpServer? {
        FamilyStore.ensure(Prefs.tv(ctx))
        server?.let { if (it.isRunning()) return it }
        val port = Prefs.port(ctx)
        val token = Prefs.token(ctx)
        return try {
            val s = LocalHttpServer(ctx.applicationContext, port, token)
            s.start()
            server = s
            Log.i(TAG, "局域网服务已启动，端口 $port")
            s
        } catch (e: Exception) {
            Log.w(TAG, "局域网服务启动失败（端口 $port 可能被别的程序占着）", e)
            null
        }
    }

    /** 端口有没有真的在监听 */
    fun isRunning(): Boolean = server?.isRunning() == true

    /** 现在监听在哪个端口（0 = 没在监听） */
    fun port(): Int = server?.port() ?: 0
}
