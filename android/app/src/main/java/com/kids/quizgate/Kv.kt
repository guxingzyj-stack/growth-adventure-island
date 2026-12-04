package com.kids.quizgate

import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/**
 * KV 的 JSON 读写。
 *
 * 有个坑要注意：网页那边比较配置用的是「字符串完全相等」
 * （js/tv-parent.js 的 pullConfig 里 JSON.stringify(a) === JSON.stringify(b)）。
 * JSON.stringify 是按 key 的插入顺序输出的，所以**键的顺序必须一样**，
 * 不然家长端每 3 秒都会重画一次表单。
 * 所以这里统一按固定顺序重建对象：profile → gate → adaptive → clock → signal。
 *
 * 顺序和 js/tv-core.js 的 defaults() 保持一致，改那边就要改这边。
 */
object Kv {

    /* ---------------- 字段顺序 ---------------- */
    private val CFG_FIELDS = listOf("profile", "gate", "adaptive", "clock", "signal")
    private val PROFILE_FIELDS = listOf("grade", "semester", "subjects", "unitIds", "types")
    private val GATE_FIELDS = listOf(
        "intervalMinutes", "batchQuestions", "dailyMinutes", "mode",
        "activeFrom", "activeTo", "requireCorrect", "maxRetries", "tutorEnabled", "tutorVoiceEnabled"
    )
    private val ADAPTIVE_FIELDS = listOf(
        "enabled", "targetAccuracy", "startDifficulty", "currentDifficulty", "windowSize", "step"
    )
    private val CLOCK_FIELDS = listOf("offsetMs")
    private val SIGNAL_FIELDS = listOf("forceAt")
    private val TV_FIELDS = listOf("gateState", "daily", "progress")
    private val GATE_STATE_FIELDS = listOf(
        "accumulatedSec", "lastTickAt", "pending", "force", "seenForceAt"
    )

    /* ---------------- 默认值（和 tv-core.js 的 defaults() 对齐） ---------------- */
    fun defaultProfile(): JSONObject = JSONObject().apply {
        put("grade", 3)
        put("semester", 0)
        put("subjects", JSONArray(listOf("语文", "数学", "英语")))
        put("unitIds", JSONArray())
        put("types", JSONArray(listOf("choice", "multi", "short")))
    }

    fun defaultGate(): JSONObject = JSONObject().apply {
        put("intervalMinutes", 25)
        put("batchQuestions", 6)
        put("dailyMinutes", 30)
        put("mode", "cumulative")
        put("activeFrom", "19:00")
        put("activeTo", "21:30")
        put("requireCorrect", true)
        put("maxRetries", 2)
        put("tutorEnabled", true)
        put("tutorVoiceEnabled", false)
        put("learning", LearningTasks.defaults())
    }

    fun defaultAdaptive(): JSONObject = JSONObject().apply {
        put("enabled", true)
        put("targetAccuracy", 0.75)
        put("startDifficulty", 3)
        put("currentDifficulty", 3)
        put("windowSize", 20)
        put("step", 0.35)
    }

    fun defaultClock(): JSONObject = JSONObject().apply { put("offsetMs", 0) }

    fun defaultSignal(): JSONObject = JSONObject().apply { put("forceAt", 0) }

    fun defaultGateState(): JSONObject = JSONObject().apply {
        put("accumulatedSec", 0)
        put("lastTickAt", 0)
        put("pending", JSONObject.NULL)
        put("force", false)
        put("seenForceAt", 0)
    }

    fun defaultCfg(): JSONObject = JSONObject().apply {
        put("profile", defaultProfile())
        put("gate", defaultGate())
        put("adaptive", defaultAdaptive())
        put("clock", defaultClock())
        put("signal", defaultSignal())
    }

    fun defaultTv(): JSONObject = JSONObject().apply {
        put("gateState", defaultGateState())
        put("daily", JSONObject())
        put("progress", JSONObject())
    }

    fun resetToday(tv: JSONObject, today: String, now: Long): JSONObject = canonicalTv(tv).apply {
        getJSONObject("daily").remove(today)
        getJSONObject("gateState").put("accumulatedSec", 0).put("lastTickAt", now)
    }

    /* ---------------- 深合并（和 tv-core.js 的 merge() 一个意思） ---------------- */
    /** 只有两边都是「对象」才递归，其他情况直接用 over 的值覆盖 */
    fun merge(base: JSONObject, over: JSONObject): JSONObject {
        val out = JSONObject(base.toString())
        for (k in over.keys()) {
            val b = out.opt(k)
            val o = over.opt(k)
            if (b is JSONObject && o is JSONObject) out.put(k, merge(b, o)) else out.put(k, o)
        }
        return out
    }

    /**
     * 按固定字段顺序重建一个对象，缺的用默认值补上。
     *
     * defaultObj 必须是**这一段自己的完整默认对象**（比如 profile 就传 defaultProfile()），
     * 不是「字段名 → 默认值」的映射——之前传错了映射，结果是：
     * 存档里少一个字段时，这里会把它写成 null 而不是默认值。
     * 家长端拿到 null 的 profile.types 会在页面上直接抛 TypeError，整个页面瘫掉。
     */
    private fun ordered(raw: JSONObject?, fields: List<String>, defaultObj: JSONObject): JSONObject {
        val base = JSONObject(defaultObj.toString())
        val merged = if (raw != null) merge(base, raw) else base
        val out = JSONObject()
        for (f in fields) {
            var v = merged.opt(f)
            if (v == null || v === JSONObject.NULL) v = base.opt(f)
            out.put(f, v)
        }
        /* raw 里多出来的字段（以后新加的）也要带上，别弄丢 */
        for (k in merged.keys()) {
            if (!fields.contains(k)) out.put(k, merged.opt(k))
        }
        return out
    }

    /* ---------------- 规范化 ---------------- */
    /** 认识的科目名（和 data/catalog.js 的 KB_SUBJECT_CODE 对得上） */
    private val VALID_SUBJECTS = listOf("语文", "数学", "英语")

    /** 认识的题型（填空题电视上答不了，但家长端可以选，所以留着） */
    private val VALID_TYPES = listOf("choice", "multi", "short", "fill")

    /**
     * 把写坏的科目名修回来。
     *
     * **真机踩过的坑**：配置里的 subjects 变成了 ["??","??"]。
     *   原因是写配置的那个客户端**没有按 UTF-8 发**（PowerShell 默认按 ASCII 发），
     *   中文全被换成了问号。
     *
     *   后果极难查：题库按需加载是按科目找分片的，认不出科目就一道题都找不到 →
     *   到点弹层「打开又立刻消失」，屏幕上什么都不剩；
     *   而服务在跑、看门狗正常、没有崩溃记录——所有状态都显示一切正常。
     *
     *   所以这里做自愈：只认认识的科目名，一个都不剩就退回默认三科。
     */
    private fun fixSubjects(raw: JSONArray?): JSONArray {
        val out = JSONArray()
        if (raw != null) {
            for (i in 0 until raw.length()) {
                val s = raw.optString(i, "")
                if (VALID_SUBJECTS.contains(s) && !outHas(out, s)) out.put(s)
            }
        }
        if (out.length() == 0) VALID_SUBJECTS.forEach { out.put(it) }
        return out
    }

    /** 题型同理：坏的全剔，一个都不剩就退回默认三种。 */
    private fun fixTypes(raw: JSONArray?): JSONArray {
        val out = JSONArray()
        if (raw != null) {
            for (i in 0 until raw.length()) {
                val s = raw.optString(i, "")
                if (VALID_TYPES.contains(s) && !outHas(out, s)) out.put(s)
            }
        }
        if (out.length() == 0) listOf("choice", "multi", "short").forEach { out.put(it) }
        return out
    }

    private fun outHas(a: JSONArray, s: String): Boolean {
        for (i in 0 until a.length()) if (a.optString(i, "") == s) return true
        return false
    }

    /** 配置层：补齐缺的字段 + 固定顺序 + 修掉写坏的值 */
    fun canonicalCfg(raw: JSONObject?): JSONObject {
        val merged = if (raw != null) merge(defaultCfg(), raw) else defaultCfg()

        val profile = ordered(merged.optJSONObject("profile"), PROFILE_FIELDS, defaultProfile())
        /* 自愈：科目名 / 题型写坏了就地修好（见 fixSubjects 的说明） */
        profile.put("subjects", fixSubjects(profile.optJSONArray("subjects")))
        profile.put("types", fixTypes(profile.optJSONArray("types")))

        val out = JSONObject()
        out.put("profile", profile)
        out.put("gate", ordered(merged.optJSONObject("gate"), GATE_FIELDS, defaultGate()))
        out.put("adaptive", ordered(merged.optJSONObject("adaptive"), ADAPTIVE_FIELDS, defaultAdaptive()))
        out.put("clock", ordered(merged.optJSONObject("clock"), CLOCK_FIELDS, defaultClock()))
        out.put("signal", ordered(merged.optJSONObject("signal"), SIGNAL_FIELDS, defaultSignal()))
        return out
    }

    /** 状态层：补齐缺的字段 + 固定顺序 */
    fun canonicalTv(raw: JSONObject?): JSONObject {
        val merged = if (raw != null) merge(defaultTv(), raw) else defaultTv()
        val gs = merged.optJSONObject("gateState") ?: defaultGateState()
        val out = JSONObject()
        val gsOut = JSONObject(gs.toString())
        for (f in GATE_STATE_FIELDS) {
            val v = gs.opt(f)
            gsOut.put(f, if (v == null) defaultGateState().opt(f) else v)
        }
        out.put("gateState", gsOut)
        out.put("daily", merged.opt("daily") ?: JSONObject())
        out.put("progress", merged.opt("progress") ?: JSONObject())
        out.put("courseHistory", merged.optJSONArray("courseHistory") ?: JSONArray())
        out.put("rotationLog", merged.optJSONArray("rotationLog") ?: JSONArray())
        return out
    }

    /* ---------------- 读写 ---------------- */
    fun readObj(sp: SharedPreferences, key: String): JSONObject? {
        val raw = sp.getString(scoped(sp, key), null) ?: return null
        return try { JSONObject(raw) } catch (e: Exception) { null }
    }

    fun writeObj(sp: SharedPreferences, key: String, obj: JSONObject) {
        sp.edit().putString(scoped(sp, key), obj.toString()).apply()
    }

    private fun scoped(sp: SharedPreferences, key: String) = if (key in listOf(Prefs.CFG_KEY, Prefs.TV_KEY, Prefs.APP_KEY)) FamilyStore.key(FamilyStore.activeId(sp), key) else key
    private fun rawObj(sp: SharedPreferences, key: String): JSONObject? = try { sp.getString(key, null)?.let { JSONObject(it) } } catch (_: Exception) { null }
    fun readCfg(sp: SharedPreferences, childId: String = FamilyStore.activeId(sp)): JSONObject {
        val storageKey = FamilyStore.key(childId, Prefs.CFG_KEY)
        val raw = rawObj(sp, storageKey)
        val canon = canonicalCfg(raw)
        /* 自愈要落盘：修好了就写回去。
           否则每次读都得修一遍，而且家长端读到的还是坏值。 */
        if (needsHeal(raw)) {
            try {
                sp.edit().putString(storageKey, canon.toString()).apply()
            } catch (e: Exception) { /* 忽略 */ }
        }
        return canon
    }

    /**
     * 存档里的科目/题型是不是写坏了。
     *
     * 判断方式：列表里有名字，但**一个认识的都没有**。
     * （像 ["语文","数学"] 这种少了一项的，是家长自己改的，不算坏，不动它。）
     */
    private fun needsHeal(raw: JSONObject?): Boolean {
        val p = raw?.optJSONObject("profile") ?: return false
        val subs = p.optJSONArray("subjects")
        if (subs != null && subs.length() > 0) {
            var good = 0
            for (i in 0 until subs.length()) if (VALID_SUBJECTS.contains(subs.optString(i, ""))) good++
            if (good == 0) return true
        }
        val types = p.optJSONArray("types")
        if (types != null && types.length() > 0) {
            var good = 0
            for (i in 0 until types.length()) if (VALID_TYPES.contains(types.optString(i, ""))) good++
            if (good == 0) return true
        }
        return false
    }

    fun writeCfg(sp: SharedPreferences, cfg: JSONObject, childId: String = FamilyStore.activeId(sp)) {
        sp.edit().putString(FamilyStore.key(childId, Prefs.CFG_KEY), canonicalCfg(cfg).toString()).apply()
    }

    fun readTv(sp: SharedPreferences, childId: String = FamilyStore.activeId(sp)): JSONObject = canonicalTv(rawObj(sp, FamilyStore.key(childId, Prefs.TV_KEY)))

    fun writeTv(sp: SharedPreferences, tv: JSONObject, childId: String = FamilyStore.activeId(sp)) {
        sp.edit().putString(FamilyStore.key(childId, Prefs.TV_KEY), canonicalTv(tv).toString()).apply()
    }

    /**
     * 写状态层时的合并规则（照抄 tv-core.js 的 save()）：
     *   daily   —— 每项取两边的较大值（防止两个页面各写各的把次数抹成 0）
     *   progress—— 按题号深合并（不同题的记录不能互相抹掉）
     */
    fun mergeTv(cur: JSONObject, over: JSONObject): JSONObject {
        val out = JSONObject(cur.toString())

        val curDaily = cur.optJSONObject("daily") ?: JSONObject()
        val overDaily = over.optJSONObject("daily") ?: JSONObject()
        val daily = JSONObject(curDaily.toString())
        for (k in overDaily.keys()) {
            val b = curDaily.optJSONObject(k)
            val o = overDaily.optJSONObject(k)
            if (b == null) { daily.put(k, o ?: JSONObject()); continue }
            if (o == null) { daily.put(k, b); continue }
            daily.put(k, merge(b, o).apply {
                put("questions", maxInt(b, o, "questions"))
                put("seconds", maxInt(b, o, "seconds"))
                put("right", maxInt(b, o, "right"))
                put("wrong", maxInt(b, o, "wrong"))
                put("completed", b.optBoolean("completed") || o.optBoolean("completed"))
                put("learningSeconds", maxInt(b, o, "learningSeconds"))
                put("lessons", maxInt(b, o, "lessons"))
            })
        }
        out.put("daily", daily)

        val curProg = cur.optJSONObject("progress") ?: JSONObject()
        val overProg = over.optJSONObject("progress") ?: JSONObject()
        val progress=merge(curProg,overProg)
        for(id in progress.keys()){
            val a=curProg.optJSONObject(id) ?: JSONObject();val b=overProg.optJSONObject(id) ?: JSONObject();val latest=if(a.optLong("last")>b.optLong("last"))a else b;val item=merge(progress.getJSONObject(id),latest)
            for(field in listOf("seen","right","wrong","last","lastRight","lastWrong"))item.put(field,maxOf(a.optLong(field),b.optLong(field)))
            progress.put(id,item)
        }
        out.put("progress", progress)

        val overGs = over.optJSONObject("gateState")
        if (overGs != null) {
            out.put("gateState", merge(cur.optJSONObject("gateState") ?: defaultGateState(), overGs))
        }
        return out
    }

    private fun maxInt(a: JSONObject, b: JSONObject, key: String): Int =
        maxOf(a.optInt(key), b.optInt(key))
}
