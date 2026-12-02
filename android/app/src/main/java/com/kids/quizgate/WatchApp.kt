package com.kids.quizgate

import android.content.Context
import android.content.Intent
import android.content.pm.ResolveInfo

/**
 * 「看片 App」——孩子平时看动画片的那个应用。
 *
 * 为什么要知道它：
 *   电视自己的「少儿模式 / 少儿守护」能在到点时**强制把孩子踢出视频**，
 *   这是系统级的能力，我们抢不过，也不该抢。
 *   那我们的位置就换一下：
 *     · 电视负责「到点强制停」
 *     · 我们负责「出题 + 放行」——孩子想继续看，先做题，做完我们把他送回视频
 *   所以要知道孩子的视频 App 是哪个，做完题才能把他放回去。
 *
 * 怎么选：
 *   家长在电视上，从「所有能启动的应用」里挑一个（遥控器上下键选，确定）。
 *   列表用 `queryIntentActivities` + 清单里的 `<queries>` 声明拿到——
 *   这样不需要 `QUERY_ALL_PACKAGES` 那种敏感权限。
 */
object WatchApp {

    /** 存包名的 preferences key（放在 App 自己的 prefs 里，不跟做题记录混） */
    const val P_WATCH_PKG = "watch_pkg"

    /** 当前选中的看片 App 包名（空 = 还没选） */
    fun pkg(ctx: Context): String = Prefs.app(ctx).getString(P_WATCH_PKG, "") ?: ""

    fun setPkg(ctx: Context, p: String) {
        Prefs.app(ctx).edit().putString(P_WATCH_PKG, p).apply()
    }

    /** 选中 App 的显示名（家长看得懂的名字，不是包名） */
    fun label(ctx: Context): String {
        val p = pkg(ctx)
        if (p.isEmpty()) return ""
        return try {
            val pm = ctx.packageManager
            pm.getApplicationLabel(pm.getApplicationInfo(p, 0)).toString()
        } catch (e: Exception) {
            p
        }
    }

    /** 电视上所有能启动的应用（用来让家长挑一个「看片用哪个」） */
    fun list(ctx: Context): List<Pair<String, String>> {
        val pm = ctx.packageManager
        val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val infos: List<ResolveInfo> = try {
            pm.queryIntentActivities(main, 0)
        } catch (e: Exception) {
            emptyList()
        }
        val out = ArrayList<Pair<String, String>>()
        val seen = HashSet<String>()
        for (i in infos) {
            val p = i.activityInfo.packageName
            if (p == ctx.packageName) continue      /* 不用把我们自己列进去 */
            if (!seen.add(p)) continue
            val label = try { i.loadLabel(pm).toString() } catch (e: Exception) { p }
            out.add(p to label)
        }
        out.sortBy { it.second }
        return out
    }

    /**
     * 电视上**所有**已安装的包（不只是启动器里能看到的那些）。
     *
     * 为什么需要：
     *   「电视卫士」这类家长控制功能，很多是**系统内置**的——
     *   它不在桌面启动器里，所以 `list()` 列不出来，
     *   但它在电视的系统菜单里是能打开的。
     *   要确认这台电视到底有没有这个功能，只能把全部包装出来看。
     *
     * 只读接口，给维护者排查用。
     */
    fun listAllPackages(ctx: Context): List<Pair<String, String>> {
        val pm = ctx.packageManager
        val infos: List<android.content.pm.PackageInfo> = try {
            pm.getInstalledPackages(0)
        } catch (e: Exception) {
            emptyList()
        }
        val out = ArrayList<Pair<String, String>>()
        for (i in infos) {
            val p = i.packageName ?: continue
            if (p == ctx.packageName) continue
            val label = try {
                pm.getApplicationLabel(i.applicationInfo ?: continue).toString()
            } catch (e: Exception) {
                p
            }
            out.add(p to label)
        }
        out.sortBy { it.second }
        return out
    }

    /** 把孩子放回看片 App。返回 false = 没选，或者起不来。 */
    fun launch(ctx: Context): Boolean {        val p = pkg(ctx)
        if (p.isEmpty()) return false
        return try {
            val i = ctx.packageManager.getLaunchIntentForPackage(p)
            if (i == null) {
                false
            } else {
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                ctx.startActivity(i)
                true
            }
        } catch (e: Exception) {
            false
        }
    }
}
