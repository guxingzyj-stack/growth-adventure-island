package com.kids.quizgate

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings

/**
 * 电视系统特殊权限检测与一键直达跳转。
 * Android 11+ 不允许普通应用后台静默授出悬浮窗、电池优化白名单或自启动权限，
 * 只能尽量直达系统授权弹窗或具体开关页，并在缺项时顺序引导。
 */
object PermissionNavigator {

    data class MissingItem(
        val id: String,
        val title: String,
        val actionLabel: String
    )

    fun hasOverlay(ctx: Context): Boolean = Settings.canDrawOverlays(ctx)

    fun hasNotifications(ctx: Context): Boolean =
        Build.VERSION.SDK_INT < 33 ||
            ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    fun hasBatteryOptimizationUi(ctx: Context): Boolean {
        val pkg = "package:${ctx.packageName}"
        val pm = ctx.packageManager
        val candidates = listOf(
            Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse(pkg)),
            Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
        )
        return candidates.any { pm.resolveActivity(it, PackageManager.MATCH_DEFAULT_ONLY) != null }
    }

    fun isBatteryIgnored(ctx: Context): Boolean {
        if (!hasBatteryOptimizationUi(ctx)) return true
        return try {
            val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
            pm.isIgnoringBatteryOptimizations(ctx.packageName)
        } catch (_: Exception) {
            true
        }
    }

    fun missingItems(ctx: Context): List<MissingItem> = buildList {
        if (!hasOverlay(ctx)) {
            add(MissingItem("overlay", "悬浮窗权限", "去开启悬浮窗"))
        }
        if (!hasNotifications(ctx)) {
            add(MissingItem("notifications", "守护通知", "去允许通知"))
        }
        if (!isBatteryIgnored(ctx)) {
            add(MissingItem("battery", "后台电池白名单", "去放行后台运行"))
        }
    }

    fun openNextMissing(activity: Activity, notifRequestCode: Int): Boolean {
        val next = missingItems(activity).firstOrNull() ?: return false
        return when (next.id) {
            "overlay" -> openOverlay(activity)
            "notifications" -> {
                if (Build.VERSION.SDK_INT >= 33) {
                    activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), notifRequestCode)
                    true
                } else {
                    false
                }
            }
            "battery" -> openBatteryOptimization(activity)
            else -> false
        }
    }

    fun openOverlay(ctx: Context): Boolean {
        val pkg = "package:${ctx.packageName}"
        val candidates = listOf(
            Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse(pkg)),
            Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION),
            Intent("android.settings.MANAGE_OVERLAY_PERMISSION"),
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(pkg)),
            Intent(Settings.ACTION_SETTINGS)
        )
        return launchFirst(ctx, candidates)
    }

    fun openBatteryOptimization(ctx: Context): Boolean {
        val pkg = "package:${ctx.packageName}"
        val candidates = listOf(
            Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse(pkg)),
            Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(pkg))
        )
        return launchFirst(ctx, candidates)
    }

    fun openAutoStart(ctx: Context): Boolean {
        val pkg = "package:${ctx.packageName}"
        val candidates = listOf(
            Intent().setClassName("com.skyworth.tv.settings", "com.skyworth.tv.settings.ui.AutoStartActivity"),
            Intent().setClassName("com.skyworth.tv.settings", "com.skyworth.tv.settings.ui.AutoStartManageActivity"),
            Intent().setClassName("com.skyworth.tv.launcher", "com.skyworth.tv.launcher.autostart.AutoStartActivity"),
            Intent().setClassName("com.hisense.tv.settings", "com.hisense.tv.settings.autostart.AutoStartActivity"),
            Intent().setClassName("com.hisense.vidaa.settings", "com.hisense.vidaa.settings.autostart.AutoStartActivity"),
            Intent().setClassName("com.hisense.hitv.hicloud.appstore", "com.hisense.hitv.hicloud.appstore.manager.AppManagerActivity"),
            Intent().setClassName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"),
            Intent().setClassName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
            Intent().setClassName("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"),
            Intent().setClassName("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"),
            Intent().setClassName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
            Intent().setClassName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
            Intent().setClassName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"),
            Intent().setClassName("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity"),
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(pkg)),
            Intent(Settings.ACTION_SETTINGS)
        )
        return launchFirst(ctx, candidates)
    }

    fun openAccessibility(ctx: Context) {
        WatchAccessibilityService.openSettings(ctx)
    }

    fun canInstallPackages(ctx: Context): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try { ctx.packageManager.canRequestPackageInstalls() } catch (_: Exception) { true }
        } else {
            true
        }

    fun openInstallUnknownApps(ctx: Context): Boolean {
        val pkg = "package:${ctx.packageName}"
        val candidates = buildList {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                add(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse(pkg)))
                add(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES))
            }
            add(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(pkg)))
            add(Intent(Settings.ACTION_SETTINGS))
        }
        return launchFirst(ctx, candidates)
    }

    private fun launchFirst(ctx: Context, candidates: List<Intent>): Boolean {
        for (intent in candidates) {
            try {
                if (ctx !is Activity) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                ctx.startActivity(intent)
                return true
            } catch (_: Exception) {
                // 当前 ROM 不存在该入口，继续尝试下一个候选
            }
        }
        return false
    }
}
