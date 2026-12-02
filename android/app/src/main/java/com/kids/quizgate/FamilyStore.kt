package com.kids.quizgate

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.Locale

/** 首个孩子沿用原存储键，其余孩子独立分区；手机查看对象不改变电视观看组合。 */
object FamilyStore {
    const val KEY = "kb_family_v1"
    const val FIRST = "child-1"
    fun key(id: String, key: String) = if (id == FIRST) key else "child_${id}_$key"
    fun ensure(sp: SharedPreferences): JSONObject = synchronized(Kv) {
        sp.getString(KEY, null)?.let {
            val existing = JSONObject(it); val children = existing.getJSONArray("children"); var changed = false
            val used = (0 until children.length()).map { i -> children.getJSONObject(i).optString("username").lowercase(Locale.ROOT) }.filter { it.isNotEmpty() }.toMutableSet()
            for (i in 0 until children.length()) {
                val child = children.getJSONObject(i)
                if (child.optString("username").isBlank()) { var n = i + 1; while (used.contains("child$n")) n++; child.put("username", "child$n"); used.add("child$n"); changed = true }
                if (!child.has("enabled")) { child.put("enabled", true); changed = true }
            }
            if (changed) { existing.put("schema", 2).put("revision", existing.getInt("revision") + 1); check(sp.edit().putString(KEY, existing.toString()).commit()) }
            return@synchronized existing
        }
        val family = JSONObject().put("schema", 2).put("revision", 1)
            .put("children", JSONArray().put(JSONObject().put("id", FIRST).put("name", "孩子1").put("username", "child1").put("enabled", true).put("archived", false)))
            .put("viewingIds", JSONArray().put(FIRST)).put("events", JSONArray())
        check(sp.edit().putString(KEY, family.toString()).commit()) { "家庭数据保存失败" }
        family
    }
    fun children(sp: SharedPreferences): List<JSONObject> {
        val a = ensure(sp).getJSONArray("children")
        return (0 until a.length()).map { a.getJSONObject(it) }
    }
    fun ids(sp: SharedPreferences) = children(sp).map { it.getString("id") }
    fun child(sp: SharedPreferences, id: String): JSONObject = children(sp).find { it.getString("id") == id }
        ?: throw IllegalArgumentException("孩子档案不存在，请重新选择")
    fun viewing(sp: SharedPreferences): List<String> {
        val a = ensure(sp).getJSONArray("viewingIds")
        return (0 until a.length()).map { a.getString(it) }
    }
    private fun raw(sp: SharedPreferences, id: String, storageKey: String): JSONObject =
        sp.getString(key(id, storageKey), null)?.let { JSONObject(it) } ?: JSONObject()
    fun hasWork(sp: SharedPreferences, id: String): Boolean {
        val gs = raw(sp, id, Prefs.TV_KEY).optJSONObject("gateState") ?: JSONObject()
        val signal = raw(sp, id, Prefs.CFG_KEY).optJSONObject("signal")?.optLong("forceAt") ?: 0
        return gs.optJSONObject("pending") != null || gs.optBoolean("force") || gs.optBoolean("pendingDue") || signal > gs.optLong("seenForceAt")
    }
    fun activeId(sp: SharedPreferences): String {
        if (!sp.contains(KEY)) return FIRST
        ids(sp).firstOrNull { raw(sp, it, Prefs.TV_KEY).optJSONObject("gateState")?.optJSONObject("pending") != null }?.let { return it }
        ids(sp).firstOrNull { hasWork(sp, it) }?.let { return it }
        return viewing(sp).minByOrNull { id ->
            val cfg = raw(sp, id, Prefs.CFG_KEY)
            val seconds = raw(sp, id, Prefs.TV_KEY).optJSONObject("gateState")?.optInt("accumulatedSec") ?: 0
            (cfg.optJSONObject("gate")?.optInt("intervalMinutes", 25) ?: 25) * 60 + RewardStore.bonus(sp, id) - seconds
        } ?: FIRST
    }
    fun alignClocks(sp: SharedPreferences) = synchronized(Kv) {
        val edit = sp.edit()
        for (id in ids(sp)) {
            val tv = Kv.canonicalTv(raw(sp, id, Prefs.TV_KEY))
            tv.getJSONObject("gateState").put("lastTickAt", System.currentTimeMillis())
            edit.putString(key(id, Prefs.TV_KEY), tv.toString())
        }
        edit.apply()
    }
    fun bootReady(sp: SharedPreferences) = synchronized(Kv) {
        val edit = sp.edit()
        for (id in viewing(sp)) if (!hasWork(sp, id)) {
            val tv = Kv.canonicalTv(raw(sp, id, Prefs.TV_KEY)); tv.getJSONObject("gateState").put("force", true)
            edit.putString(key(id, Prefs.TV_KEY), tv.toString())
        }
        edit.apply()
    }
    fun snapshot(ctx: Context): JSONObject = synchronized(Kv) {
        val sp = Prefs.tv(ctx); val f = ensure(sp)
        for (c in (0 until f.getJSONArray("children").length()).map { f.getJSONArray("children").getJSONObject(it) }) {
            val id = c.getString("id"); c.put("grade", Kv.readCfg(sp, id).getJSONObject("profile").getInt("grade"))
            c.put("hasWork", hasWork(sp, id))
        }
        f.put("activeChildId", activeId(sp))
    }
    fun bridge(sp: SharedPreferences) = ensure(sp).put("activeChildId", activeId(sp))
    fun update(ctx: Context, body: JSONObject, owner: Boolean): JSONObject = synchronized(Kv) {
        val sp = Prefs.tv(ctx); val f = ensure(sp)
        if (body.optInt("expectedRevision", -1) != f.getInt("revision")) throw ParentSettings.Conflict("家庭已被其他家长修改，请刷新后重试")
        val action = body.getString("action"); val list = f.getJSONArray("children"); val edit = sp.edit()
        when (action) {
            "add" -> {
                require(list.length() < 8) { "当前最多保存 8 个孩子档案" }
                val name = name(body.optString("name")); val grade = body.getInt("grade"); require(grade in 1..6) { "请选择 1–6 年级" }
                require(children(sp).none { !it.optBoolean("archived") && it.getString("name") == name }) { "孩子名字已存在" }
                val id = "child-" + UUID.randomUUID().toString().replace("-", "")
                var n = 1; val existing = children(sp).map { it.optString("username").lowercase(Locale.ROOT) }; while (existing.contains("child$n")) n++
                val account = username(body.optString("username", "child$n")); require(!existing.contains(account.lowercase(Locale.ROOT))) { "孩子账号已存在" }
                list.put(JSONObject().put("id", id).put("name", name).put("username", account).put("enabled", true).put("archived", false))
                val cfg = Kv.defaultCfg(); cfg.getJSONObject("profile").put("grade", grade)
                // 新孩子从独立默认档案开始，不复制兄弟姐妹的学习结果或未完成任务。
                edit.putString(key(id, Prefs.CFG_KEY), cfg.toString()).putString(key(id, Prefs.TV_KEY), Kv.defaultTv().toString())
                    .putString(key(id, Prefs.APP_KEY), "{}")
            }
            "rename" -> { val c = child(sp, body.getString("childId")); val name = name(body.optString("name"))
                require(children(sp).none { it.getString("id") != c.getString("id") && !it.optBoolean("archived") && it.getString("name") == name }) { "孩子名字已存在" }
                (0 until list.length()).map { list.getJSONObject(it) }.first { it.getString("id") == c.getString("id") }.put("name", name)
            }
            "editChild" -> {
                val id = body.getString("childId"); val c = child(sp, id)
                val account = username(body.optString("username", c.getString("username"))); val childName = name(body.optString("name", c.getString("name")))
                require(children(sp).none { it.getString("id") != id && it.getString("username").equals(account, true) }) { "孩子账号已存在" }
                require(children(sp).none { it.getString("id") != id && !it.optBoolean("archived") && it.getString("name") == childName }) { "孩子名字已存在" }
                require(!body.has("enabled") || body.opt("enabled") is Boolean) { "账号状态无效" }
                val avatar = body.optString("avatar", c.optString("avatar", "explorer-boy")); require(avatar in listOf("explorer-boy", "explorer-girl")) { "头像无效" }
                val enabled = body.optBoolean("enabled", c.optBoolean("enabled", true))
                if (!enabled) require(!viewing(sp).contains(id) && !hasWork(sp, id)) { "请先完成练习并从本次观看中移除，再停用孩子账号" }
                (0 until list.length()).map { list.getJSONObject(it) }.first { it.getString("id") == id }.put("name", childName).put("username", account).put("enabled", enabled).put("avatar", avatar)
            }
            "archive" -> {
                require(owner) { "只有主管理员可以归档孩子" }; val id = body.getString("childId"); child(sp, id)
                require(!viewing(sp).contains(id) && !hasWork(sp, id)) { "请先完成练习并从本次观看中移除，再归档" }
                (0 until list.length()).map { list.getJSONObject(it) }.first { it.getString("id") == id }.put("archived", true)
            }
            "restore" -> { require(owner) { "只有主管理员可以恢复档案" }; val id = body.getString("childId"); val c = child(sp, id)
                require(children(sp).none { it.getString("id") != id && !it.optBoolean("archived") && it.getString("name") == c.getString("name") }) { "请先修改重复的孩子名字" }
                (0 until list.length()).map { list.getJSONObject(it) }.first { it.getString("id") == id }.put("archived", false)
            }
            "viewing" -> {
                require(ids(sp).none { hasWork(sp, it) }) { "还有未完成练习，完成后才能更换观看孩子" }
                val a = body.getJSONArray("childIds"); val chosen = (0 until a.length()).map { a.getString(it) }
                require(chosen.isNotEmpty() && chosen.distinct().size == chosen.size && chosen.all { !child(sp, it).optBoolean("archived") && child(sp, it).optBoolean("enabled", true) }) { "请至少选择一个已启用的孩子，不能重复" }
                f.put("viewingIds", JSONArray(chosen))
                for (id in ids(sp)) {
                    val tv = Kv.canonicalTv(raw(sp, id, Prefs.TV_KEY)); tv.getJSONObject("gateState").put("lastTickAt", System.currentTimeMillis())
                    edit.putString(key(id, Prefs.TV_KEY), tv.toString())
                }
            }
            else -> throw IllegalArgumentException("未知家庭操作")
        }
        f.put("revision", f.getInt("revision") + 1)
        check(edit.putString(KEY, f.toString()).commit()) { "家庭设置保存失败" }
        snapshot(ctx)
    }
    private fun name(value: String): String { val v = value.trim(); require(v.length in 1..20 && v.none { it.isISOControl() }) { "名字请输入 1–20 个字符" }; return v }
    private fun username(value: String): String { val v = value.trim(); require(v.length in 1..20 && v.none { it.isWhitespace() || it.isISOControl() }) { "孩子账号请输入 1–20 个非空白字符" }; return v }
    fun audit(ctx: Context, actor: JSONObject?, action: String, childId: String = "") = synchronized(Kv) {
        val sp = Prefs.tv(ctx); val f = ensure(sp); val old = f.optJSONArray("events") ?: JSONArray(); val events = JSONArray()
        for (i in maxOf(0, old.length() - 49) until old.length()) events.put(old.get(i))
        events.put(JSONObject().put("at", System.currentTimeMillis()).put("parent", actor?.optString("name") ?: "设备维护")
            .put("action", action).put("childId", childId))
        f.put("events", events); sp.edit().putString(KEY, f.toString()).apply()
    }
}
