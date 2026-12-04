package com.kids.quizgate

import android.content.Context
import android.content.SharedPreferences
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.util.Locale
import java.util.UUID

/** Portable family data only. Device preferences, accounts, connection secrets and WebView files are separate stores. */
internal object FamilyBackup {
    const val MAX_BYTES = 12 * 1024 * 1024
    private const val FORMAT = "growth-island-family"
    private const val LAST_RESTORE = "family_backup_receipt_v1"
    private const val PREVIEW_TTL = 10 * 60 * 1000L
    private val idPattern = Regex("child-([1-9][0-9]{0,7}|[0-9a-f]{32})")
    private val sections = listOf(Prefs.CFG_KEY, Prefs.TV_KEY, Prefs.APP_KEY)
    private data class Preview(val session: String, val fileHash: String, val targetHash: String, val ticket: String, val expires: Long)
    private var lastPreview: Preview? = null

    private fun rows(array: JSONArray) = (0 until array.length()).map { array.getJSONObject(it) }
    private fun strings(array: JSONArray) = (0 until array.length()).map { array.get(it) as String }
    private fun fields(source: JSONObject, keys: Iterable<String>) = JSONObject().apply {
        for (name in keys) if (source.has(name)) put(name, source.get(name))
    }
    private fun stored(sp: SharedPreferences, key: String) = sp.getString(key, null)?.let { JSONObject(it) }
    private fun digest(text: String) = MessageDigest.getInstance("SHA-256").digest(text.toByteArray(Charsets.UTF_8))
        .joinToString("") { "%02x".format(it) }

    internal fun rules(raw: JSONObject): JSONObject {
        val defaults = Kv.defaultCfg()
        val merged = Kv.merge(defaults, raw)
        val gate = fields(merged.getJSONObject("gate"), Kv.defaultGate().keys().asSequence().toList() + "setupVersion")
        val learn = gate.getJSONObject("learning")
        gate.put("learning", fields(learn, LearningTasks.defaults().keys().asSequence().toList() + listOf("automaticCourseIds", "primaryChoiceConfirmed")))
        return JSONObject().put("profile", fields(merged.getJSONObject("profile"), Kv.defaultProfile().keys().asSequence().toList()))
            .put("gate", gate).put("adaptive", fields(merged.getJSONObject("adaptive"), Kv.defaultAdaptive().keys().asSequence().toList()))
    }

    private fun snapshot(ctx: Context): JSONObject {
        val sp = Prefs.tv(ctx)
        return portableData(FamilyStore.ensure(sp), BankStore.published(ctx)) { key -> stored(sp, key) }
    }

    internal fun portableData(family: JSONObject, bank: JSONObject, read: (String) -> JSONObject?): JSONObject {
        val children = rows(family.getJSONArray("children")).map { child ->
            val id = child.getString("id")
            fun value(key: String) = read(FamilyStore.key(id, key)) ?: JSONObject()
            val tv = Kv.canonicalTv(value(Prefs.TV_KEY))
            fields(child, listOf("id","name","username","avatar","enabled","archived"))
                .put("rules", rules(value(Prefs.CFG_KEY)))
                .put("records", fields(tv, listOf("daily","progress","courseHistory","rotationLog")))
                .put("exercise", fields(value(Prefs.APP_KEY), listOf("done","wrong")))
        }
        return JSONObject().put("children", JSONArray(children)).put("viewingIds", family.getJSONArray("viewingIds"))
            .put("study", read(AdaptiveStudy.KEY) ?: JSONObject().put("children", JSONObject()))
            .put("rewards", read(RewardStore.KEY) ?: JSONObject.NULL)
            .put("bank", bank)
    }

    internal fun envelope(data: JSONObject, version: String, time: Long): JSONObject {
        val text = data.toString()
        val file = JSONObject().put("format", FORMAT).put("schema", 1).put("version", version)
            .put("createdAt", time).put("sha256", digest(text)).put("content", text)
        require(file.toString().toByteArray(Charsets.UTF_8).size <= MAX_BYTES) { "家庭备份超过 12 MB，无法生成可恢复的文件" }
        return file
    }

    internal fun unpack(file: JSONObject): JSONObject {
        require(file.optString("format") == FORMAT && file.optInt("schema") == 1) { "不支持此家庭备份格式" }
        val content = file.getString("content")
        require(content.length <= MAX_BYTES && digest(content) == file.getString("sha256")) { "备份内容校验失败，请重新选择原文件" }
        val result = JSONObject(content)
        require(file.getLong("createdAt") > 0 && file.getString("version").length in 1..40) { "备份版本或时间无效" }
        return result
    }

    fun export(ctx: Context): JSONObject = synchronized(BankStore) { synchronized(Kv) {
        envelope(snapshot(ctx), BuildConfig.VERSION_NAME, System.currentTimeMillis())
    } }

    private fun summary(data: JSONObject): JSONObject {
        val kids = rows(data.getJSONArray("children"))
        val bank = data.getJSONObject("bank")
        return JSONObject().put("names", JSONArray(kids.map { it.getString("name") }))
            .put("progress", kids.sumOf { it.getJSONObject("records").getJSONObject("progress").length() })
            .put("lessons", kids.sumOf { it.getJSONObject("records").getJSONArray("courseHistory").length() })
            .put("updated", bank.getJSONArray("questions").length()).put("disabled", bank.getJSONArray("disabled").length())
    }

    internal fun validateFamily(data: JSONObject) {
        require(listOf("children", "viewingIds", "study", "rewards", "bank").all(data::has)) { "家庭备份缺少数据" }
        val kids = rows(data.getJSONArray("children"))
        val ids = kids.map { it.getString("id") }
        require(kids.size in 1..8 && FamilyStore.FIRST in ids && ids.all(idPattern::matches) &&
            ids.distinct().size == ids.size) { "孩子档案或编号无效" }
        val accounts = kids.map { it.getString("username").lowercase(Locale.ROOT) }
        require(accounts.distinct().size == accounts.size && accounts.all { it.length in 1..20 && it.none { c -> c.isWhitespace() || c.isISOControl() } }) { "孩子账号无效或重复" }
        val viewing = strings(data.getJSONArray("viewingIds"))
        val available = kids.filter { it.getBoolean("enabled") && !it.getBoolean("archived") }.map { it.getString("id") }
        require(viewing.isNotEmpty() && viewing.distinct().size == viewing.size && viewing.all { it in available }) { "观看成员无效" }
        val activeNames = kids.filterNot { it.getBoolean("archived") }.map { it.getString("name") }
        require(activeNames.distinct().size == activeNames.size) { "孩子名字重复" }
        fun objectRows(o: JSONObject) = o.keys().asSequence().map { o.getJSONObject(it) }.toList()
        for (kid in kids) {
            require(kid.getString("name").trim().length in 1..20 && kid.getString("name").none(Char::isISOControl)) { "孩子名字无效" }
            val rules = kid.getJSONObject("rules")
            ParentSettings.validate(rules)
            val records = kid.getJSONObject("records")
            objectRows(records.getJSONObject("daily")); objectRows(records.getJSONObject("progress"))
            rows(records.getJSONArray("courseHistory")); rows(records.getJSONArray("rotationLog"))
            val exercise = kid.getJSONObject("exercise")
            for (key in listOf("done","wrong")) if (exercise.has(key)) objectRows(exercise.getJSONObject(key))
        }
        val studies = data.getJSONObject("study").getJSONObject("children")
        for (id in studies.keys()) {
            require(id in ids) { "学习计划引用了未知孩子" }
            val scopes = studies.getJSONObject(id).getJSONObject("scopes")
            for (s in objectRows(scopes)) {
                s.getJSONObject("used"); rows(s.getJSONArray("history"))
                for (k in objectRows(s.getJSONObject("knowledge"))) rows(k.getJSONArray("evidence"))
            }
        }
        if (!data.isNull("rewards")) {
            val rewards = data.getJSONObject("rewards")
            require(rewards.getInt("revision") in 0 until Int.MAX_VALUE) { "奖励版本无效" }
            val policy = rewards.getJSONObject("policy")
            require(listOf("practice","review","goal").all { policy.getInt(it) in 0..100 } &&
                policy.getInt("dailyMinutes") in 0..60) { "奖励规则无效" }
            rows(rewards.getJSONArray("events"))
            for (reward in rows(rewards.getJSONArray("catalog"))) {
                require(reward.getString("id").isNotBlank() && reward.getString("title").isNotBlank() &&
                    reward.getInt("cost") in 1..100000 && reward.getString("type") in listOf("activity","time")) { "奖励清单无效" }
            }
            for (request in rows(rewards.getJSONArray("requests"))) {
                require(request.getString("childId") in ids && request.getInt("cost") in 1..100000 &&
                    request.getString("status") in listOf("pending","approved","applied","used","cancelled","rejected","fulfilled")) { "奖励申请内容无效" }
            }
            val balances = rewards.getJSONObject("children")
            for (id in balances.keys()) {
                require(id in ids) { "积分账本引用了未知孩子" }
                val b = balances.getJSONObject(id)
                require(b.getInt("xp") >= 0 && b.getInt("coins") >= 0) { "积分账本无效" }
                objectRows(b.getJSONObject("days"))
            }
        }
    }

    private fun validate(ctx: Context, data: JSONObject) {
        validateFamily(data)
        val bank = BankStore.validateBackup(ctx, data.getJSONObject("bank"))
        data.put("bank", bank)
        for (kid in rows(data.getJSONArray("children"))) {
            val cfg = kid.getJSONObject("rules")
            LearningTasks.validate(ctx, cfg)
            BankStore.validateProfile(ctx, cfg.getJSONObject("profile"), bank, cfg.getJSONObject("gate").getJSONObject("learning"))
        }
    }

    private fun blocked(ctx: Context): String {
        val sp = Prefs.tv(ctx)
        return when {
            FamilyStore.ids(sp).any { FamilyStore.hasWork(sp, it) } -> "请先在电视完成当前任务，再恢复备份"
            Prefs.app(ctx).getBoolean(Prefs.P_ENABLED, false) || GateService.running -> "请先关闭电视守护，再恢复备份"
            BankStore.drafts(ctx).length() > 0 -> "本机还有题库草稿，请先处理草稿再恢复"
            else -> ""
        }
    }

    fun preview(ctx: Context, file: JSONObject, session: String): JSONObject = synchronized(BankStore) { synchronized(Kv) {
        val incoming = unpack(file)
        validate(ctx, incoming)
        val current = snapshot(ctx)
        val reason = blocked(ctx)
        val ticket = UUID.randomUUID().toString()
        lastPreview = if (reason.isEmpty()) Preview(session, file.getString("sha256"), digest(current.toString()), ticket,
            SystemClock.elapsedRealtime() + PREVIEW_TTL) else null
        JSONObject().put("incoming", summary(incoming)).put("current", summary(current)).put("blocked", reason)
            .put("ticket", if (reason.isEmpty()) ticket else "").put("version", file.getString("version")).put("createdAt", file.getLong("createdAt"))
    } }

    fun restore(ctx: Context, file: JSONObject, session: String, ticket: String): JSONObject = synchronized(BankStore) { synchronized(Kv) restoreLock@ {
        val sp = Prefs.tv(ctx)
        val data = unpack(file)
        val confirmation = lastPreview
        if (confirmation == null || confirmation.session != session || confirmation.ticket != ticket || confirmation.fileHash != file.getString("sha256") ||
            confirmation.expires < SystemClock.elapsedRealtime()) throw ParentSettings.Conflict("请重新预览备份再确认恢复")
        if (ticket == sp.getString(LAST_RESTORE, null)) return@restoreLock JSONObject().put("ok", true)
        val reason = blocked(ctx)
        require(reason.isEmpty()) { reason }
        val current = snapshot(ctx)
        if (confirmation.targetHash != digest(current.toString())) throw ParentSettings.Conflict("本机家庭数据已变化，请重新预览")
        validate(ctx, data)
        val family = FamilyStore.ensure(sp)
        val beforeIds = FamilyStore.ids(sp)
        val edit = sp.edit()
        for (id in beforeIds) for (section in sections) edit.remove(FamilyStore.key(id, section))
        val list = JSONArray()
        for (kid in rows(data.getJSONArray("children"))) {
            val id = kid.getString("id")
            list.put(fields(kid, listOf("id","name","username","enabled","archived","avatar")))
            val cfg = rules(kid.getJSONObject("rules")).put("clock", Kv.defaultClock()).put("signal", Kv.defaultSignal())
            val tv = fields(kid.getJSONObject("records"), listOf("daily","progress","courseHistory","rotationLog"))
                .put("gateState", Kv.defaultGateState().put("lastTickAt", System.currentTimeMillis()))
            edit.putString(FamilyStore.key(id, Prefs.CFG_KEY), cfg.toString())
                .putString(FamilyStore.key(id, Prefs.TV_KEY), tv.toString())
                .putString(FamilyStore.key(id, Prefs.APP_KEY), fields(kid.getJSONObject("exercise"), listOf("done","wrong")).toString())
        }
        val event = JSONObject().put("at", System.currentTimeMillis()).put("parent", "主管理员")
            .put("action", "从本地文件恢复家庭备份").put("childId", "")
        val replacement = JSONObject().put("schema", 2).put("revision", family.getInt("revision") + 1)
            .put("children", list).put("viewingIds", data.getJSONArray("viewingIds")).put("events", JSONArray().put(event))
        edit.putString(FamilyStore.KEY, replacement.toString()).putString(AdaptiveStudy.KEY, data.getJSONObject("study").toString())
        if (!data.isNull("rewards")) {
            val rewards = data.getJSONObject("rewards")
            rewards.put("revision", maxOf(rewards.getInt("revision"), current.optJSONObject("rewards")?.optInt("revision") ?: 1) + 1)
            edit.putString(RewardStore.KEY, rewards.toString())
        } else edit.remove(RewardStore.KEY)
        val bank = data.getJSONObject("bank").put("revision", maxOf(current.getJSONObject("bank").getInt("revision"), data.getJSONObject("bank").getInt("revision")) + 1)
        val generation = BankStore.stageBackup(ctx, bank)
        check(edit.putString(BankStore.GENERATION, generation).putString(LAST_RESTORE, ticket).commit()) { "保存家庭备份失败，请核对本机数据" }
        JSONObject().put("ok", true)
    } }
}
