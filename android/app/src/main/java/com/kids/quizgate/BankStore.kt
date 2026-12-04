package com.kids.quizgate

import android.content.Context
import android.util.AtomicFile
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import java.util.UUID

/** 题库草稿、原子发布和历史回退。与 APK 资源分离，更新内容无需重装。 */
object BankStore {
    private var cachedBase: JSONObject? = null
    private var cachedSupplement: JSONObject? = null
    @Synchronized fun trimMemory(){cachedBase=null;cachedSupplement=null}
    const val BRIDGE_KEY = "kb_bank_published_v1"
    private fun base(ctx: Context): JSONObject = cachedBase ?: JSONObject(ctx.assets.open("www/data/bank-base.json")
        .bufferedReader(Charsets.UTF_8).use { it.readText() }).also { cachedBase = it }
    private fun supplement(ctx: Context): JSONObject = cachedSupplement ?: JSONObject(ctx.assets.open("www/data/course-bank.json")
        .bufferedReader(Charsets.UTF_8).use { it.readText() }).also { cachedSupplement = it }
    private fun units(ctx: Context): JSONObject = JSONObject(base(ctx).getJSONObject("units").toString()).also { result ->
        val extra = supplement(ctx).getJSONObject("units")
        extra.keys().forEach { key -> require(!result.has(key)) { "补充单元与基础目录重复" }; result.put(key, extra.getJSONObject(key)) }
    }
    // A restored generation becomes active in the same preference transaction as the family records.
    internal const val GENERATION = "family_bank_generation_v1"
    private fun folder(ctx: Context): File {
        val generation = Prefs.tv(ctx).getString(GENERATION, null)
        val name = if (generation == null) "question-bank" else {
            require(Regex("[0-9a-f-]{36}").matches(generation)) { "家庭题库目录无效" }
            "restored-bank/$generation"
        }
        return File(ctx.filesDir, name).apply { mkdirs() }
    }
    private fun read(ctx: Context, name: String): JSONObject? {
        val f = AtomicFile(File(folder(ctx), name))
        return if (!f.baseFile.exists() && !File(f.baseFile.path + ".bak").exists()) null
        else JSONObject(String(f.readFully(), Charsets.UTF_8))
    }
    private fun write(ctx: Context, name: String, obj: JSONObject) {
        writeFile(File(folder(ctx), name), obj)
    }
    private fun writeFile(file: File, obj: JSONObject) {
        file.parentFile?.mkdirs()
        val atomic = AtomicFile(file); val stream = atomic.startWrite()
        try { stream.write(obj.toString().toByteArray(Charsets.UTF_8)); atomic.finishWrite(stream) }
        catch (e: Exception) { atomic.failWrite(stream); throw e }
    }
    private fun copy(q: JSONObject) = JSONObject(q.toString())
    private fun hash(q: JSONObject?): String? = q?.let { MessageDigest.getInstance("SHA-256")
        .digest(it.toString().toByteArray(Charsets.UTF_8)).joinToString("") { n -> "%02x".format(n) } }
    private fun strings(array: JSONArray): List<String> = (0 until array.length()).map {
        array.get(it) as? String ?: throw IllegalArgumentException("列表项必须为文字")
    }
    private fun objects(array: JSONArray): List<JSONObject> = (0 until array.length()).map { array.getJSONObject(it) }

    @Synchronized fun published(ctx: Context): JSONObject {
        val b = base(ctx)
        val p = read(ctx, "published.json") ?: JSONObject().put("schema", 1).put("baseHash", b.getString("baseHash"))
            .put("baseVersion", b.getString("baseVersion")).put("revision", 0).put("questions", JSONArray())
            .put("disabled", JSONArray()).put("createdAt", 0).put("note", "内置基础题库")
        return compatibleBase(b, p)
    }

    private fun compatibleBase(base: JSONObject, published: JSONObject): JSONObject {
        val source = published.getString("baseHash")
        val current = base.getString("baseHash")
        if (source == current) return published
        if (source !in strings(base.optJSONArray("compatibleBaseHashes") ?: JSONArray())) {
            throw Conflict("基础题库已变化，请先核对发布版本")
        }
        // Rebase only this known revision. Preserve explicit family edits and disabled IDs.
        return published.put("baseHash", current).put("baseVersion", base.getString("baseVersion"))
    }
    internal fun validateBackup(ctx: Context, value: JSONObject): JSONObject {
        val data = compatibleBase(base(ctx), copy(value))
        require(data.getInt("schema") == 1 && data.getInt("revision") in 0 until Int.MAX_VALUE) { "题库版本无效" }
        val questions = objects(data.getJSONArray("questions"))
        require(questions.distinctBy { it.getString("id") }.size == questions.size) { "家庭题库含重复题号" }
        questions.forEach { validate(ctx, it) }
        val disabled = strings(data.getJSONArray("disabled"))
        val all = merged(ctx, data)
        require(disabled.distinct().size == disabled.size && disabled.all { it in all }) { "停用题目清单无效" }
        return data
    }
    internal fun stageBackup(ctx: Context, data: JSONObject): String {
        val generation = UUID.randomUUID().toString()
        writeFile(File(ctx.filesDir, "restored-bank/$generation/published.json"), data)
        return generation
    }
    private fun merged(ctx: Context, p: JSONObject): LinkedHashMap<String, JSONObject> {
        val map = linkedMapOf<String, JSONObject>()
        for (q in objects(base(ctx).getJSONArray("questions"))) map[q.getString("id")] = q
        for (q in objects(supplement(ctx).getJSONArray("questions"))) {
            require(!map.containsKey(q.getString("id"))) { "补充题号与基础题库重复" }; map[q.getString("id")] = q
        }
        for (q in objects(p.getJSONArray("questions"))) map[q.getString("id")] = q
        return map
    }
    @Synchronized fun bridge(ctx: Context): JSONObject = JSONObject(published(ctx).toString()).also { result ->
        result.put("questions", JSONArray(objects(supplement(ctx).getJSONArray("questions")) + objects(result.getJSONArray("questions"))))
    }
    @Synchronized fun catalog(ctx: Context): JSONObject {
        val b = base(ctx); val p = published(ctx)
        return JSONObject().put("baseHash", b.getString("baseHash")).put("baseVersion", b.getString("baseVersion"))
            .put("revision", p.getInt("revision")).put("questions", JSONArray(merged(ctx, p).values.sortedBy { it.getString("id") }))
            .put("disabled", p.getJSONArray("disabled")).put("units", units(ctx)).put("supplementRevision", supplement(ctx).getInt("revision"))
    }
    @Synchronized fun validateProfile(ctx: Context, profile: JSONObject, p: JSONObject = published(ctx), learning:JSONObject?=null) {
        val disabled = strings(p.getJSONArray("disabled")).toSet()
        val subjects = strings(profile.getJSONArray("subjects")); val types = strings(profile.getJSONArray("types"))
        val units = strings(profile.getJSONArray("unitIds"))
        require(merged(ctx, p).values.any { q -> q.getString("id") !in disabled && q.getInt("grade") == profile.getInt("grade") &&
            (profile.getInt("semester") == 0 || q.getInt("semester") == profile.getInt("semester")) &&
            q.getString("subject") in subjects && q.getString("type") in types && (units.isEmpty() || q.getString("unitId") in units) } || (learning?.optBoolean("enabled")==true&&learning.optBoolean("confirmed")&&units.isEmpty()&&subjects.all{it in SchoolSubjects.all}&&(learning.optJSONArray("bookIds")?.length() ?: 0)>0)) {
            "当前孩子的出题范围没有可用题目，请调整设置或保留可用题目"
        }
    }
    @Synchronized fun drafts(ctx: Context): JSONArray = read(ctx, "drafts.json")?.optJSONArray("items") ?: JSONArray()
    private fun saveDrafts(ctx: Context, list: List<JSONObject>) = write(ctx, "drafts.json", JSONObject().put("items", JSONArray(list)))

    private fun validate(ctx: Context, q: JSONObject) {
        require(q.toString().length <= 30000) { "题目内容过长" }
        val m = Regex("^(yw|sx|yy)-g([1-6])-s([12])-\\d{3,5}$").matchEntire(q.optString("id"))
            ?: throw IllegalArgumentException("题号格式无效")
        require(mapOf("yw" to "语文", "sx" to "数学", "yy" to "英语")[m.groupValues[1]] == q.optString("subject") &&
            q.optInt("grade") == m.groupValues[2].toInt() && q.optInt("semester") == m.groupValues[3].toInt()) { "题号与学科年级不一致" }
        val unit = units(ctx).optJSONObject(q.optString("unitId"))
            ?: throw IllegalArgumentException("单元不在题库目录中")
        require(unit.getString("name") == q.optString("unitName") && unit.getInt("grade") == q.getInt("grade") &&
            unit.getInt("semester") == q.getInt("semester") && unit.getString("subject") == q.getString("subject")) { "单元信息不一致" }
        val difficulty = q.opt("difficulty") as? Number ?: throw IllegalArgumentException("难度必须为数字")
        require(difficulty.toDouble() == difficulty.toInt().toDouble() && difficulty.toInt() in 1..5) { "难度应为 1–5 的整数" }
        val kp = q.getJSONArray("kp")
        require(kp.length() in 1..8 && strings(kp).all { it.isNotBlank() && it.length <= 120 }) { "知识点无效" }
        fun content(item: JSONObject, type: String) {
            val stem = item.opt("stem") as? String ?: throw IllegalArgumentException("题干必须为文字")
            val analysis = item.opt("analysis") as? String ?: throw IllegalArgumentException("解析必须为文字")
            require(stem.isNotBlank() && stem.length <= 4000 && analysis.isNotBlank() && analysis.length <= 6000) { "题干或解析为空/过长" }
            require(!Regex("如图|下图|见图|如右图").containsMatchIn(stem)) { "题干引用了未提供的图片" }
            require(type in listOf("choice", "multi", "fill", "short")) { "题型无效" }
            when (type) {
                "choice", "multi" -> {
                    val opts = strings(item.getJSONArray("options"))
                    require(opts.size in 2..6 && opts.all { it.isNotBlank() && it.length <= 1500 } && opts.map { it.trim() }.distinct().size == opts.size) { "选项无效或重复" }
                    val answer = item.opt("answer") as? String ?: throw IllegalArgumentException("选择题答案须为字母")
                    require(Regex("^[A-F]+$").matches(answer) && answer.toSet().size == answer.length &&
                        answer.all { "ABCDEF".indexOf(it) < opts.size } && (if (type == "choice") answer.length == 1 else answer.length >= 2)) { "答案与选项或题型不一致" }
                    solveSimple(stem, opts)?.let { expected ->
                        require(expected == answer.toCharArray().sorted().joinToString("")) { "确定性计算发现标准答案错误，应为 $expected" }
                    }
                }
                "fill" -> {
                    val blanks = Regex("_{4,}|（\\s*）|\\(\\s*\\)").findAll(stem).count()
                    val answers = strings(item.getJSONArray("answer"))
                    require(blanks > 0 && answers.size >= blanks && answers.all { it.isNotBlank() && it.length <= 1000 }) { "填空答案与空位不匹配" }
                }
                else -> require((item.opt("answer") as? String)?.let { it.isNotBlank() && it.length <= 4000 } == true) { "参考答案为空或过长" }
            }
        }
        content(q, q.getString("type"))
        val variant = q.getJSONObject("variant")
        content(variant, variant.optString("type", q.getString("type")))
        require(variant.getString("stem") != q.getString("stem") || (variant.optJSONArray("options")?.toString() ?: "[]") != (q.optJSONArray("options")?.toString() ?: "[]")) { "变式与原题完全相同" }
    }
    internal fun computedChoice(raw: String, options: List<String>): String? = solveSimple(raw, options)
    private fun solveSimple(raw: String, options: List<String>): String? {
        val s = raw.replace(Regex("\\s"), "")
        var unit = ""
        val arithmetic = Regex("^([\\d.]+)([+＋\\-－×*÷/])([\\d.]+)=(?:[（(][）)]|_{4,})[。?？]?$").matchEntire(s)
        val result: Double
        if (arithmetic != null) {
            val a = arithmetic.groupValues[1].toDoubleOrNull() ?: return null
            val b = arithmetic.groupValues[3].toDoubleOrNull() ?: return null
            result = when (arithmetic.groupValues[2]) { "+", "＋" -> a + b; "-", "－" -> a - b; "×", "*" -> a * b; else -> a / b }
        } else {
            val units = "秒|分|分钟|时|小时|天|米|厘米|毫米|千米|克|千克|公斤|元|角"
            val match = Regex("^([\\d.]+)($units)=(?:[（(][）)]|_{4,})($units)[。?？]?$").matchEntire(s) ?: return null
            val source = match.groupValues[2]; unit = match.groupValues[3]
            val groups = listOf(mapOf("秒" to 1.0, "分" to 60.0, "分钟" to 60.0, "时" to 3600.0, "小时" to 3600.0, "天" to 86400.0),
                mapOf("毫米" to 1.0, "厘米" to 10.0, "米" to 1000.0, "千米" to 1000000.0),
                mapOf("克" to 1.0, "千克" to 1000.0, "公斤" to 1000.0), mapOf("分" to 1.0, "角" to 10.0, "元" to 100.0))
                .filter { it.containsKey(source) && it.containsKey(unit) }
            if (groups.size != 1) return null
            result = (match.groupValues[1].toDoubleOrNull() ?: return null) * groups[0].getValue(source) / groups[0].getValue(unit)
        }
        if (!result.isFinite()) return null
        val values = options.map { rawOption ->
            val match = Regex("^(-?\\d+(?:\\.\\d+)?)([^\\d.]*)$").matchEntire(rawOption.replace(Regex("\\s"), "")) ?: return null
            if (match.groupValues[2].isNotEmpty() && match.groupValues[2] != unit) return null
            match.groupValues[1].toDouble()
        }
        return values.mapIndexedNotNull { i, n -> if (kotlin.math.abs(n - result) < 1e-8) "ABCDEF"[i].toString() else null }.joinToString("")
    }

    @Synchronized fun saveDraft(ctx: Context, body: JSONObject): JSONObject {
        val p = published(ctx)
        if (body.optInt("expectedRevision", -1) != p.getInt("revision")) throw Conflict("题库已被更新，请重新读取后核对")
        val byId = merged(ctx, p); val action = body.optString("action", "upsert")
        require(action in listOf("upsert", "enable", "disable")) { "未知的题库操作" }
        val q = if (action == "upsert") body.getJSONObject("question") else byId[body.getString("questionId")] ?: throw IllegalArgumentException("未找到题目")
        if (action != "disable") validate(ctx, q)
        val list = objects(drafts(ctx)); val previous = list.find { it.getString("id") == body.optString("draftId") }
        if (body.has("draftId") && previous == null) throw Conflict("草稿已变化，请刷新")
        require(list.size < 200 || previous != null) { "草稿超过 200 条，请先处理已有草稿" }
        require(previous == null || previous.getJSONObject("question").getString("id") == q.getString("id")) { "不能变更草稿题号" }
        val disabled = strings(p.getJSONArray("disabled"))
        val d = JSONObject().put("id", previous?.getString("id") ?: UUID.randomUUID().toString())
            .put("action", action).put("question", q).put("beforeHash", hash(byId[q.getString("id")]) ?: JSONObject.NULL)
            .put("disabledBefore", q.getString("id") in disabled).put("source", body.optString("source").takeIf { it in listOf("deepseek", "ai") } ?: "parent")
            .put("aiProvider", body.optString("aiProvider").takeIf { it in listOf("volcengine", "deepseek") } ?: JSONObject.NULL)
            .put("aiAudit", body.optJSONObject("aiAudit") ?: JSONObject.NULL)
            .put("deepseekAudit", body.optJSONObject("deepseekAudit") ?: JSONObject.NULL)
            .put("createdAt", previous?.getLong("createdAt") ?: System.currentTimeMillis()).put("updatedAt", System.currentTimeMillis())
        saveDrafts(ctx, list.filter { it.getString("id") != d.getString("id") } + d)
        return d
    }
    @Synchronized fun deleteDraft(ctx: Context, id: String): JSONObject {
        val list = objects(drafts(ctx)); require(list.any { it.getString("id") == id }) { "草稿不存在" }
        saveDrafts(ctx, list.filter { it.getString("id") != id }); return JSONObject().put("ok", true)
    }
    private fun preservePending(ctx: Context, current: JSONObject) = synchronized(Kv) {
        val sp = Prefs.tv(ctx); val tv = Kv.readTv(sp); val task = tv.getJSONObject("gateState").optJSONObject("pending") ?: return@synchronized
        val byId = merged(ctx, current)
        val snapshots = task.optJSONObject("questionSnapshot") ?: JSONObject()
        for (id in strings(task.getJSONArray("questionIds"))) if (!snapshots.has(id)) byId[id]?.let { snapshots.put(id, it) }
        task.put("questionSnapshot", snapshots); task.put("bankRevision", current.getInt("revision"))
        Kv.writeTv(sp, tv)
    }
    @Synchronized fun publish(ctx: Context, body: JSONObject): JSONObject {
        val current = published(ctx)
        if (body.optInt("expectedRevision", -1) != current.getInt("revision")) throw Conflict("发布版本已变化，请刷新")
        require(body.optBoolean("parentApproved", false)) { "请先确认已核对发布内容" }
        val ids = strings(body.getJSONArray("draftIds"))
        require(ids.size in 1..100 && ids.distinct().size == ids.size) { "请选择 1–100 条草稿" }
        val drafts = objects(drafts(ctx)); val selected = ids.map { id -> drafts.find { it.getString("id") == id } ?: throw IllegalArgumentException("草稿不存在") }
        require(selected.map { it.getJSONObject("question").getString("id") }.distinct().size == selected.size) { "同一题存在多个冲突草稿" }
        val byId = merged(ctx, current)
        val updates = objects(current.getJSONArray("questions")).associateBy { it.getString("id") }.toMutableMap()
        val disabled = strings(current.getJSONArray("disabled")).toMutableSet()
        for (draft in selected) {
            val q = draft.getJSONObject("question"); val id = q.getString("id")
            val beforeHash = if (draft.isNull("beforeHash")) null else draft.getString("beforeHash")
            if (hash(byId[id]) != beforeHash || (id in disabled) != draft.getBoolean("disabledBefore")) throw Conflict("题目 $id 已变化，请重新对比保存草稿")
            if (draft.getString("action") != "disable") validate(ctx, q)
            when (draft.getString("action")) { "upsert" -> updates[id] = q; "disable" -> disabled.add(id); "enable" -> disabled.remove(id) }
        }
        val next = copy(current).put("revision", current.getInt("revision") + 1).put("questions", JSONArray(updates.values.sortedBy { it.getString("id") }))
            .put("disabled", JSONArray(disabled.sorted())).put("createdAt", System.currentTimeMillis()).put("note", body.optString("note", "家长确认发布").take(400))
        require(merged(ctx, next).values.any { it.getString("id") !in disabled && it.optString("type") in listOf("choice", "multi", "short") }) { "发布后没有可供电视使用的题目" }
        validateProfile(ctx, Kv.readCfg(Prefs.tv(ctx)).getJSONObject("profile"), next)
        preservePending(ctx, current)
        write(ctx, "history/${current.getInt("revision")}.json", current); write(ctx, "published.json", next)
        saveDrafts(ctx, drafts.filter { it.getString("id") !in ids })
        return JSONObject().put("ok", true).put("revision", next.getInt("revision")).put("count", selected.size)
    }
    @Synchronized fun history(ctx: Context): JSONArray {
        fun summary(p: JSONObject): JSONObject =
            JSONObject().put("revision", p.getInt("revision")).put("createdAt", p.optLong("createdAt")).put("note", p.optString("note"))
                .put("updates", p.getJSONArray("questions").length()).put("disabled", p.getJSONArray("disabled").length())
        val historical = File(folder(ctx), "history").listFiles()?.filter { Regex("^\\d+\\.json$").matches(it.name) }
            ?.sortedByDescending { it.nameWithoutExtension.toInt() }?.take(29)
            ?.mapNotNull { read(ctx, "history/${it.name}")?.let { p -> summary(p) } } ?: emptyList()
        return JSONArray(listOf(summary(published(ctx))) + historical)
    }
    @Synchronized fun rollback(ctx: Context, body: JSONObject): JSONObject {
        val current = published(ctx); val targetRevision = body.optInt("targetRevision", -1)
        if (body.optInt("expectedRevision", -1) != current.getInt("revision")) throw Conflict("版本已变化，请刷新后核对")
        require(body.optBoolean("parentApproved", false)) { "请确认回退操作" }
        require(targetRevision in 0 until current.getInt("revision")) { "目标版本无效" }
        val target = read(ctx, "history/$targetRevision.json") ?: throw IllegalArgumentException("历史版本不存在")
        compatibleBase(base(ctx), target)
        validateProfile(ctx, Kv.readCfg(Prefs.tv(ctx)).getJSONObject("profile"), target)
        preservePending(ctx, current)
        val next = copy(target).put("revision", current.getInt("revision") + 1).put("createdAt", System.currentTimeMillis())
            .put("note", "家长确认回退到 r$targetRevision")
        write(ctx, "history/${current.getInt("revision")}.json", current); write(ctx, "published.json", next)
        return JSONObject().put("ok", true).put("revision", next.getInt("revision"))
    }
    class Conflict(message: String) : Exception(message)
}
