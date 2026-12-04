package com.kids.quizgate

import android.content.Context
import android.os.Build
import android.provider.Settings
import org.json.JSONObject
import java.net.NetworkInterface

/** 展示实际能力与待验收项，不把权限齐全等同于跨机型验收成功。 */
object DeviceHealth {
    fun origin(ctx: Context): String {
        val ip = try { NetworkInterface.getNetworkInterfaces().toList().flatMap { it.inetAddresses.toList() }
            .firstOrNull { !it.isLoopbackAddress && it is java.net.Inet4Address }?.hostAddress } catch (_: Exception) { null }
        return "http://${ip ?: "127.0.0.1"}:${Prefs.port(ctx)}"
    }
    fun snapshot(ctx: Context): JSONObject {
        val app = Prefs.app(ctx)
        val policy = try { BoxBackground.snapshot(ctx) } catch (_: Exception) { JSONObject() }
        val lastPath = Prefs.lastGatePath(ctx)
        val display = Build.VERSION.SDK_INT < 29 || Settings.canDrawOverlays(ctx) ||
            lastPath == Prefs.MODE_FS || lastPath == Prefs.MODE_ACTIVITY
        val enabled = app.getBoolean(Prefs.P_ENABLED, false)
        val webView = try { if (Build.VERSION.SDK_INT >= 26) android.webkit.WebView.getCurrentWebViewPackage() != null
            else android.webkit.WebViewDatabase.getInstance(ctx) != null } catch (_: Throwable) { false }
        val lastError = GateService.lastError
        return JSONObject().put("manufacturer", Build.MANUFACTURER).put("model", Build.MODEL).put("android", Build.VERSION.RELEASE).put("sdk", Build.VERSION.SDK_INT)
            .put("displayAvailable", display).put("webViewAvailable", webView).put("parentConfigured", ParentGuard.configured(ctx))
            .put("setupTrialRenderedAt", SetupTrial.renderedAt(ctx))
            .put("running", GateService.running).put("enabled", enabled).put("manufacturerAdapter", policy.optBoolean("supported"))
            .put("backgroundAllowed", policy.optBoolean("backgroundAllowed")).put("startupAllowed", policy.optBoolean("startupAllowed"))
            .put("lastError", lastError).put("verified", app.getString("validated_fingerprint", "") == Build.FINGERPRINT &&
                app.getInt("validated_version", 0) == BuildConfig.VERSION_CODE)
            .put("state", if (!app.contains(Prefs.P_ENABLED)) "需要设置" else if (!enabled) "已暂停" else if (!display || !webView || lastError.isNotBlank() || !GateService.running) "需要设置" else "正在守护")
            .put("hint", when {
                !ParentGuard.configured(ctx) -> "请家长先设置管理密码，再连接手机管理。"
                !app.contains(Prefs.P_ENABLED) -> "请家长先完成学习规则和设备设置，再开启守护。"
                !enabled -> "家长可在家长入口恢复守护。"
                !webView -> "这台设备缺少可用的网页显示组件，暂不能显示练习。"
                !GateService.running -> "守护服务未运行，请进入家长入口检查。"
                !display -> "尚未取得可靠显示题页的能力，请家长完成设置并实测。"
                lastError.isNotBlank() -> "最近出题未成功，请家长检查设备设置。"
                else -> "正常使用电视，到时自动练习；完成后返回原界面。"
            })
    }
}
