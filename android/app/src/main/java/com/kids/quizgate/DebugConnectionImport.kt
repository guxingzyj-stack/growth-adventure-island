package com.kids.quizgate

import android.content.Context
import org.json.JSONObject
import java.io.File

/** 已授权调试部署的一次性私有迁移；不开放网络入口，不迁移家长密码或学习数据。 */
internal object DebugConnectionImport {
    fun consume(ctx: Context) {
        if (!BuildConfig.DEBUG) return
        consumeChecks(ctx)
        val file = File(ctx.filesDir, "ai-connection-import.json")
        if (!file.exists()) return
        try {
            val bytes = file.inputStream().use { AIConnection.limited(it, 8192) }
            val input = try { JSONObject(String(bytes, Charsets.UTF_8)) } finally { bytes.fill(0) }
            require(input.optInt("schema") == 1 && System.currentTimeMillis() - input.getLong("createdAt") in 0..300000L)
            val connection = input.getJSONObject("connection")
            require(connection.keys().asSequence().all { it in setOf("modelProvider", "volcApiKey", "volcModel", "volcSpeechKey", "volcVoice", "deepseekApiKey", "deepseekModel", "deepseekVoice") })
            val provider=connection.optString("modelProvider", "volcengine")
            require(provider in listOf("volcengine", "deepseek"))
            // 显式选择可复用电视内已有连接；旧方舟迁移仍必须提供密钥。
            require(connection.has("modelProvider") || connection.optString("volcApiKey").isNotBlank())
            AIConnection.update(ctx, connection.put("modelProvider", provider))
            Prefs.app(ctx).edit().putString("ai_import_result", "done").apply()
            if (input.optBoolean("verify")) LocalAI.submit(ctx, JSONObject().put("type", "test"))
        } catch (_: Exception) {
            Prefs.app(ctx).edit().putString("ai_import_result", "failed").apply()
        } finally {
            // 明文只在本应用私有目录中短时中转；使用后删除，即使失败也不保留。
            if (!file.delete()) file.writeText("{}", Charsets.UTF_8)
        }
    }
    /** 已获授权的ADB部署可发起现有连接自检，凭据始终留在电视；没有网络或广播入口。 */
    private fun consumeChecks(ctx: Context) {
        val file = File(ctx.filesDir, "ai-connection-check.json")
        if (!file.exists()) return
        try {
            val input = file.inputStream().use { JSONObject(String(AIConnection.limited(it, 1024), Charsets.UTF_8)) }
            require(input.keys().asSequence().all { it in setOf("schema", "createdAt", "checks") })
            require(input.optInt("schema") == 1 && System.currentTimeMillis() - input.getLong("createdAt") in 0..300000L)
            val items = input.getJSONArray("checks")
            require(items.length() in 1..2)
            val types = (0 until items.length()).map { items.getString(it) }.distinct()
            require(types.all { it in listOf("test", "speech-test", "latency-test") })
            // 先删除一次性请求，再提交任务；应用重开不会重复消耗云额度。
            check(file.delete())
            types.forEach { if(it=="latency-test")VoiceBenchmark.start(ctx) else LocalAI.submit(ctx, JSONObject().put("type", it)) }
            Prefs.app(ctx).edit().putString("ai_check_result", "queued").apply()
        } catch (_: Exception) { Prefs.app(ctx).edit().putString("ai_check_result", "failed").apply() }
        finally { if(file.exists()) file.delete() }
    }
}
