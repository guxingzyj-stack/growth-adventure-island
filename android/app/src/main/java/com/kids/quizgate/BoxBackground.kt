package com.kids.quizgate

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.database.ContentObserver
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Parcel
import android.provider.Settings
import org.json.JSONObject

/** 只通过同签名的单用途兼容服务维护本项目的两个后台名单条目。 */
object BoxBackground {
    const val BACKGROUND_KEY = "com.skyworthdigital.backgroundwhitelist"
    const val STARTUP_KEY = "com.skyworthdigital.startupwhitelist"
    const val BRIDGE = "com.kids.quizgate.policybridge"
    private fun hasBridge(ctx: Context) = ctx.packageManager.checkSignatures(ctx.packageName, BRIDGE) ==
        PackageManager.SIGNATURE_MATCH

    fun snapshot(ctx: Context): JSONObject {
        val background = Settings.System.getString(ctx.contentResolver, BACKGROUND_KEY)
        val startup = Settings.System.getString(ctx.contentResolver, STARTUP_KEY)
        fun includes(value: String?) = value?.split(',')?.any { it.trim() == ctx.packageName } == true
        return JSONObject().put("supported", background != null)
            .put("backgroundAllowed", if (background == null) JSONObject.NULL else includes(background))
            .put("startupAllowed", if (startup == null) JSONObject.NULL else includes(startup))
            .put("bridgeInstalled", hasBridge(ctx))
            .put("canMaintain", hasBridge(ctx) && Prefs.app(ctx).getBoolean("box_policy_bound", false))
            .put("lastRepairAt", Prefs.app(ctx).getLong("box_policy_repair_at", 0L))
            .put("lastError", Prefs.app(ctx).getString("box_policy_error", "") ?: "")
    }

    class Guard(ctx: Context) {
        private val app = ctx.applicationContext
        private val keys = listOf(BACKGROUND_KEY, STARTUP_KEY)
        private val main = Handler(Looper.getMainLooper())
        private var registered = false
        private var bound = false
        private var remote: IBinder? = null
        private val connection = object : ServiceConnection {
            override fun onServiceConnected(name: ComponentName?, service: IBinder?) {
                remote = service
                Prefs.app(app).edit().putBoolean("box_policy_bound", true).apply()
                ensure()
            }
            override fun onServiceDisconnected(name: ComponentName?) {
                remote = null
                Prefs.app(app).edit().putBoolean("box_policy_bound", false).apply()
            }
        }
        private val observer = object : ContentObserver(main) {
            override fun onChange(selfChange: Boolean) { ensure() }
        }

        fun start() {
            if (registered) return
            keys.forEach { app.contentResolver.registerContentObserver(Settings.System.getUriFor(it), false, observer) }
            registered = true
            if (Settings.System.getString(app.contentResolver, BACKGROUND_KEY) != null && hasBridge(app)) {
                bound = app.bindService(Intent().setComponent(ComponentName(BRIDGE, "$BRIDGE.PolicyService")),
                    connection, Context.BIND_AUTO_CREATE or Context.BIND_IMPORTANT)
            }
        }

        fun ensure() {
            if (!Prefs.app(app).getBoolean(Prefs.P_ENABLED, false)) return
            val service = remote ?: return
            val request = Parcel.obtain()
            val reply = Parcel.obtain()
            try {
                request.writeInterfaceToken("com.kids.quizgate.policybridge.POLICY")
                check(service.transact(IBinder.FIRST_CALL_TRANSACTION, request, reply, 0)) { "后台许可服务未响应" }
                reply.readException()
                val changed = reply.readInt() != 0
                val edit = Prefs.app(app).edit().putString("box_policy_error", "")
                if (changed) edit.putLong("box_policy_repair_at", System.currentTimeMillis())
                edit.apply()
            } catch (e: Exception) {
                Prefs.app(app).edit().putString("box_policy_error", e.message ?: e.javaClass.name).apply()
            } finally { request.recycle(); reply.recycle() }
        }

        fun close() {
            if (registered) app.contentResolver.unregisterContentObserver(observer)
            if (bound) app.unbindService(connection)
            registered = false
            bound = false
            remote = null
            Prefs.app(app).edit().putBoolean("box_policy_bound", false).apply()
        }
    }
}
