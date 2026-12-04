package com.kids.quizgate

import android.content.Context
import android.os.PowerManager
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest

/** 家长配置的乐观并发控制。修订号不包含运行时难度、时钟和强制出题信号。 */
object ParentSettings {
    private fun config(ctx: Context, childId: String) = Kv.readCfg(Prefs.tv(ctx), childId).also { it.getJSONObject("gate").put("bootQuiz", Prefs.bootQuiz(ctx)) }
    private fun editable(cfg: JSONObject) = JSONObject().put("profile", cfg.getJSONObject("profile"))
        .put("gate", cfg.getJSONObject("gate")).put("adaptive", JSONObject().apply {
            val a = cfg.getJSONObject("adaptive")
            for (key in listOf("enabled", "targetAccuracy", "startDifficulty")) put(key, a.get(key))
        })

    private fun revision(cfg: JSONObject): String = MessageDigest.getInstance("SHA-256")
        .digest(editable(cfg).toString().toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }

    private fun selected(ctx: Context, requested: String?): String = (requested ?: FamilyStore.activeId(Prefs.tv(ctx))).also { FamilyStore.child(Prefs.tv(ctx), it) }
    fun snapshot(ctx: Context, requested: String? = null): JSONObject = synchronized(Kv) {
        val id = selected(ctx, requested); val cfg = config(ctx, id)
        JSONObject().put("config", cfg).put("revision", id + ":" + revision(cfg)).put("childId", id)
    }

    fun update(ctx: Context, body: JSONObject, requested: String? = null): JSONObject = synchronized(BankStore) { synchronized(Kv) {
        val sp = Prefs.tv(ctx)
        require(requested != null || FamilyStore.ids(sp).size == 1) { "请明确选择需要修改的孩子" }
        val id = selected(ctx, requested); val current = config(ctx, id)
        require(!FamilyStore.child(sp, id).optBoolean("archived")) { "已归档的孩子只能查看记录" }
        if (body.optString("expectedRevision") != id + ":" + revision(current))
            throw Conflict("设置已被其他设备修改，请读取最新配置后再保存。")
        val value = body.optJSONObject("config") ?: throw IllegalArgumentException("设置不完整")
        validate(value)
        BankStore.validateProfile(ctx, value.getJSONObject("profile"), learning=value.getJSONObject("gate").optJSONObject("learning"))
        LearningTasks.validate(ctx, value)
        current.put("profile", value.getJSONObject("profile"))
        current.put("gate", value.getJSONObject("gate"))
        val a = current.getJSONObject("adaptive")
        val incoming = value.getJSONObject("adaptive")
        for (key in listOf("enabled", "targetAccuracy", "startDifficulty")) a.put(key, incoming.get(key))
        Kv.writeCfg(sp, current, id)
        if (value.getJSONObject("gate").has("bootQuiz")) Prefs.setBootQuiz(ctx, value.getJSONObject("gate").getBoolean("bootQuiz"))
        snapshot(ctx, id)
    } }

    internal fun validate(value: JSONObject) {
        val p = value.getJSONObject("profile")
        val g = value.getJSONObject("gate")
        val a = value.getJSONObject("adaptive")
        fun integer(o: JSONObject, key: String, min: Int, max: Int) {
            val n = o.opt(key) as? Number ?: throw IllegalArgumentException("$key 必须为数字")
            require(n.toDouble().isFinite() && n.toDouble() == n.toInt().toDouble() && n.toInt() in min..max) { "$key 超出允许范围 $min–$max" }
        }
        fun selected(key: String, allowed: List<String>): List<String> {
            val arr = p.getJSONArray(key)
            val list = (0 until arr.length()).map { arr.getString(it) }
            require(list.isNotEmpty() && list.distinct().size == list.size && list.all { it in allowed }) { "$key 至少选择一项且不能重复" }
            return list
        }
        integer(p, "grade", 1, 6); integer(p, "semester", 0, 2)
        val subjects = selected("subjects", SchoolSubjects.all)
        selected("types", listOf("choice", "multi", "short"))
        val units = p.getJSONArray("unitIds")
        val unitIds = (0 until units.length()).map { units.getString(it) }
        require(unitIds.distinct().size == unitIds.size) { "单元不能重复" }
        for (id in unitIds) {
            val m = Regex("^(yw|sx|yy)-g([1-6])-s([12])-u\\d+$").matchEntire(id)
                ?: throw IllegalArgumentException("单元格式无效")
            val subject = mapOf("yw" to "语文", "sx" to "数学", "yy" to "英语")[m.groupValues[1]]
            require(subject in subjects && m.groupValues[2].toInt() == p.getInt("grade") &&
                (p.getInt("semester") == 0 || m.groupValues[3].toInt() == p.getInt("semester"))) { "单元与当前档案不一致" }
        }
        integer(g, "intervalMinutes", 1, 180); integer(g, "batchQuestions", 1, 30)
        integer(g, "dailyMinutes", 1, 240); integer(g, "maxRetries", 1, 5)
        require(g.opt("requireCorrect") is Boolean && a.opt("enabled") is Boolean) { "开关设置无效" }
        require(!g.has("bootQuiz") || g.opt("bootQuiz") is Boolean) { "开机练习设置无效" }
        require(!g.has("tutorEnabled") || g.opt("tutorEnabled") is Boolean) { "精灵讲题设置无效" }
        require(!g.has("tutorVoiceEnabled") || g.opt("tutorVoiceEnabled") is Boolean) { "语音问答设置无效" }
        require(g.optString("mode") == "cumulative") { "当前支持累计观看计时" }
        for (key in listOf("activeFrom", "activeTo"))
            require(Regex("^([01]\\d|2[0-3]):[0-5]\\d$").matches(g.optString(key))) { "时间请使用 HH:mm 格式" }
        val target = a.opt("targetAccuracy") as? Number ?: throw IllegalArgumentException("目标正确率必须为数字")
        require(target.toDouble().isFinite() && target.toDouble() in 0.4..0.95) { "目标正确率应为 40%–95%" }
        integer(a, "startDifficulty", 1, 5)
    }

    fun learning(ctx: Context, requested: String? = null): JSONObject {
        val sp = Prefs.tv(ctx)
        val id = selected(ctx, requested)
        return Kv.readTv(sp, id).put("app", sp.getString(FamilyStore.key(id, Prefs.APP_KEY), null)?.let { JSONObject(it) } ?: JSONObject()).put("childId", id)
    }

    fun status(ctx: Context): JSONObject = guardStatus(ctx)
        .put("version", ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName)
        .put("bankRevision", BankStore.published(ctx).getInt("revision"))

    fun guardStatus(ctx: Context): JSONObject {
        val sp = Prefs.tv(ctx)
        val clock = GateService.live?.watchClock
        val workId = FamilyStore.ids(sp).firstOrNull { FamilyStore.hasWork(sp, it) }
        val id = if (workId != null) FamilyStore.activeId(sp)
            else clock?.child?.takeIf { it.isNotEmpty() && it in FamilyStore.viewing(sp) } ?: FamilyStore.activeId(sp)
        val cfg = Kv.readCfg(Prefs.tv(ctx), id)
        val gs = Kv.readTv(Prefs.tv(ctx), id).getJSONObject("gateState")
        val pending = gs.optJSONObject("pending")
        val screenOn = (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive
        val enabled = Prefs.app(ctx).getBoolean(Prefs.P_ENABLED, false)
        val reason = when {
            !enabled -> "disabled"
            !GateService.running -> "stopped"
            !screenOn -> "standby"
            pending?.optJSONObject("flow")?.optString("stage") in listOf("choose", "learning", "selecting", "error", "studyIntro", "studyPlan", "studyQuiz") -> "learning"
            pending != null -> "answering"
            workId != null -> "due"
            GateService.appInForeground -> "foreground"
            else -> clock?.reason ?: "starting"
        }
        return JSONObject().put("running", GateService.running).put("enabled", enabled).put("screenOn", screenOn)
            .put("activeChildId", id).put("childName", FamilyStore.child(Prefs.tv(ctx), id).getString("name"))
            .put("phase", when (reason) { "disabled", "stopped" -> "stopped"; "counting", "answering", "learning", "standby" -> reason; else -> "paused" })
            .put("guardReason", reason)
            .put("remainingSeconds", if (reason == "counting") clock?.remainingNow() ?: JSONObject.NULL else JSONObject.NULL)
            .put("taskStage", pending?.optJSONObject("flow")?.optString("stage") ?: "").put("courseTitle", pending?.optJSONObject("flow")?.optJSONObject("course")?.optString("title") ?: "")
            .put("bonusSeconds", RewardStore.bonus(Prefs.tv(ctx), id)).put("accumulatedSec", gs.optInt("accumulatedSec")).put("intervalMinutes", cfg.getJSONObject("gate").optInt("intervalMinutes"))
            .put("pendingCount", pending?.optJSONArray("questionIds")?.length() ?: 0).put("pendingIndex", pending?.optInt("idx") ?: 0)
            .put("countdownOverlayAllowed", WatchStatus.canShow(ctx))
    }
    class Conflict(message: String) : Exception(message)
}
