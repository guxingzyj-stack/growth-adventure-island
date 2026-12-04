package com.kids.quizgate

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import org.json.JSONObject

/**
 * 开机默认桌面模式（防孩子按主页键或重启绕过）：
 * 通过动态启用/停用 AndroidManifest 中的 HomeLauncherAlias 实现。
 */
object HomeLauncherMode {
    private const val ALIAS_CLASS = "com.kids.quizgate.HomeLauncherAlias"

    private fun component(ctx: Context): ComponentName =
        ComponentName(ctx.packageName, ALIAS_CLASS)

    fun isEnabled(ctx: Context): Boolean = try {
        ctx.packageManager.getComponentEnabledSetting(component(ctx)) ==
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED
    } catch (_: Exception) {
        false
    }

    fun isDefaultHome(ctx: Context): Boolean = try {
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        val res = ctx.packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)
        res?.activityInfo?.packageName == ctx.packageName
    } catch (_: Exception) {
        false
    }

    fun setEnabled(ctx: Context, enabled: Boolean): Boolean = try {
        val state = if (enabled) {
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED
        } else {
            PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        }
        ctx.packageManager.setComponentEnabledSetting(
            component(ctx),
            state,
            PackageManager.DONT_KILL_APP
        )
        true
    } catch (_: Exception) {
        false
    }

    fun openHomeChooser(ctx: Context): Boolean {
        val candidates = listOf(
            Intent(Settings.ACTION_HOME_SETTINGS),
            Intent(Settings.ACTION_SETTINGS),
        )
        for (intent in candidates) {
            try {
                if (ctx !is Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                ctx.startActivity(intent)
                return true
            } catch (_: Exception) {
                // 继续尝试下一个入口
            }
        }
        return false
    }

    fun openTelevisionHome(ctx: Context): Boolean {
        val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (!isDefaultHome(ctx)) return runCatching { ctx.startActivity(home) }.isSuccess

        // An implicit HOME intent would reopen this app when our alias is the default.
        return ctx.packageManager.queryIntentActivities(home, PackageManager.MATCH_DEFAULT_ONLY)
            .map { it.activityInfo }
            .filter { it.packageName != ctx.packageName && it.exported && it.enabled }
            .any { candidate ->
                val target = Intent(home).setClassName(candidate.packageName, candidate.name)
                runCatching { ctx.startActivity(target) }.isSuccess
            }
    }

    fun stateText(ctx: Context): String = when {
        isDefaultHome(ctx) -> "已设为开机默认桌面（孩子按主页键也会回到这里）"
        isEnabled(ctx) -> "已开启桌面选项，请在系统选择页把「成长冒险岛」设为默认主屏幕"
        else -> "未开启（在安卓盒子上开启后，开机和按主页键都会直接进入这里）"
    }

    fun snapshot(ctx: Context): JSONObject = JSONObject()
        .put("enabled", isEnabled(ctx))
        .put("isDefault", isDefaultHome(ctx))
        .put("stateText", stateText(ctx))
}
