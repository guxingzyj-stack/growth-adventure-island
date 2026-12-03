package com.kids.quizgate

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.Executors

/** 学习阶段也使用原有 pending，退出、共同观看和开机恢复不能漏掉它。 */
object LearningTasks {
    private val network = Executors.newSingleThreadExecutor()
    private val clocks = mutableMapOf<String, Long>()
    private var catalog: JSONArray? = null
    fun pauseReading() = synchronized(Kv) { clocks.clear();AdaptiveStudy.pause() }
    private val videoRemainders = mutableMapOf<String, Double>()
    fun videoProgress(ctx: Context, id: String, taskId: String, position: Double, seconds: Double, duration:Double=0.0) = synchronized(Kv) {
        if (!position.isFinite() || !seconds.isFinite()) return@synchronized
        val tv = Kv.readTv(Prefs.tv(ctx), id)
        val task = tv.getJSONObject("gateState").optJSONObject("pending") ?: return@synchronized
        val flow = task.optJSONObject("flow") ?: return@synchronized
        if (flow.optString("id") != taskId || flow.optString("stage") != "learning") return@synchronized

        val durationChanged = duration.isFinite() && duration >= 3.0 &&
            (!flow.has("plannedVideoSeconds") || duration != flow.optDouble("videoDuration"))
        val total = (videoRemainders[taskId] ?: 0.0) + seconds.coerceIn(0.0, 6.0)
        val wholeSeconds = total.toInt()
        val evidence = "original-page-player"
        if (durationChanged || wholeSeconds > 0 || position != flow.optDouble("videoPosition") ||
            flow.optString("videoEvidence") != evidence
        ) {
            if (durationChanged) {
                val planned = flow.optInt("plannedVideoSeconds", flow.getInt("targetSeconds"))
                flow.put("plannedVideoSeconds", planned)
                    .put("videoDuration", duration)
                    .put("targetSeconds", StudyModel.videoTarget(planned, duration))
            }
            flow.put("learningSeconds", flow.optInt("learningSeconds") + wholeSeconds)
                .put("videoSeconds", flow.optInt("videoSeconds") + wholeSeconds)
                .put("videoPosition", position)
                .put("videoEvidence", evidence)
            write(ctx, id, task, tv)
        }
        videoRemainders[taskId] = total - wholeSeconds
    }
    fun defaults() = JSONObject().put("enabled", false).put("modes", JSONArray(listOf("learn", "practice", "both")))
        .put("defaultMode", "both").put("minutes", 8).put("questions", 3).put("courseIds", JSONArray())
        .put("confirmed", false).put("bookIds", JSONArray()).put("automatic",false)
    private fun items(a: JSONArray) = (0 until a.length()).map { a.getJSONObject(it) }
    private fun strings(a: JSONArray) = (0 until a.length()).map { a.getString(it) }
    internal fun courses(ctx: Context): JSONArray = catalog ?: JSONObject(ctx.assets.open("www/data/courses.json").bufferedReader(Charsets.UTF_8).use { it.readText() }).getJSONArray("courses").let { JSONArray(items(it).filter(CourseWebPolicy::matchesLesson)) }.also { catalog = it }
    internal fun course(ctx:Context,wanted:String,grade:Int):JSONObject?=items(courses(ctx)).firstOrNull{it.getString("id")==wanted} ?: PrimaryCourses.find(ctx,wanted,grade)
    internal fun linkedCourse(ctx:Context,officialId:String):JSONObject? =
        items(courses(ctx)).firstOrNull{it.optString("officialCourseId")==officialId&&it.has("webResource")}
    fun options(ctx: Context, id: String): JSONObject = synchronized(BankStore) { synchronized(Kv) {
        val cfg = Kv.readCfg(Prefs.tv(ctx), id); val p = cfg.getJSONObject("profile")
        val setting = Kv.merge(defaults(), cfg.getJSONObject("gate").optJSONObject("learning") ?: JSONObject())
        val available = (items(courses(ctx))+PrimaryCourses.selected(ctx,p,setting)).filter { it.getInt("grade") == p.getInt("grade") && (p.getInt("semester") == 0 || it.getInt("semester")==0 || it.getInt("semester") == p.getInt("semester")) && (it.optBoolean("primarySource")||it.getString("subject") in strings(p.getJSONArray("subjects"))) && (it.optBoolean("primarySource")||p.getJSONArray("unitIds").length() == 0 || strings(it.getJSONArray("unitIds")).any { u -> u in strings(p.getJSONArray("unitIds")) }) }
        val bank=if(available.isNotEmpty())BankStore.catalog(ctx)else null
        JSONObject().put("settings", setting).put("history",Kv.readTv(Prefs.tv(ctx),id).optJSONArray("courseHistory") ?: JSONArray()).put("officialBooks",OfficialCourseLibrary.allowedBooks(ctx,id)).put("courses", JSONArray(available.map { c -> JSONObject(c.toString()).put("availableQuestions", pool(ctx, id, c, bank!!, p,false).size) }))
    } }
    private fun pool(ctx: Context, id: String, course: JSONObject, bank:JSONObject=BankStore.catalog(ctx), p:JSONObject=Kv.readCfg(Prefs.tv(ctx),id).getJSONObject("profile"), expand:Boolean=true): List<JSONObject> {
        val disabled=strings(bank.getJSONArray("disabled")).toSet()
        val types = strings(p.getJSONArray("types")).toSet()
        if(course.optBoolean("videoOnly")){val base=CoursePracticeStore.pool(ctx,course,bank,p);return if(expand)PracticeRotation.expand(base).filter { it.getString("type") in types } else base}
        val approved=strings(course.getJSONArray("questionIds")).toSet()
        val subjects=strings(p.getJSONArray("subjects")).toSet();val units=strings(p.getJSONArray("unitIds")).toSet()
        val base=items(bank.getJSONArray("questions")).filter { q -> q.getString("id") in approved && q.getString("id") !in disabled && q.getInt("grade") == p.getInt("grade") && q.getInt("semester") == course.getInt("semester") && q.getString("subject") in subjects && q.getString("type") in types && (units.isEmpty() || q.getString("unitId") in units) }.distinctBy{PracticeRotation.key(it)}
        return if(expand)PracticeRotation.expand(base).filter { it.getString("type") in types } else base
    }
    fun validate(ctx: Context, cfg: JSONObject) {
        val l = cfg.getJSONObject("gate").optJSONObject("learning") ?: return
        require(l.opt("enabled") is Boolean && l.opt("confirmed") is Boolean && (!l.has("automatic") || l.opt("automatic") is Boolean)) { "学习模式开关无效" }
        for ((key, range) in listOf("minutes" to 1..30, "questions" to 3..30)) { val n = l.opt(key) as? Number; require(n != null && n.toDouble() == n.toInt().toDouble() && n.toInt() in range) { "请核对学习分钟数（1～30）和本课题数（3～30）" } }
        val modes = strings(l.getJSONArray("modes")); require(modes.isNotEmpty() && modes.distinct().size == modes.size && modes.all { it in listOf("learn", "practice", "both") } && l.optString("defaultMode") in modes) { "请选择有效模式和默认模式" }
        val ids = strings(l.getJSONArray("courseIds")); require(ids.distinct().size == ids.size && ids.all { wanted -> course(ctx,wanted,cfg.getJSONObject("profile").getInt("grade"))!=null }) { "课程不存在或重复" }
        if(l.has("automaticCourseIds")){val approved=l.getJSONArray("automaticCourseIds");val a=strings(approved);require(a.size<=500&&a.distinct().size==a.size&&a.all{wanted->course(ctx,wanted,0)!=null}){"自动计划确认范围无效，请重新开启计划"}}
        val books=l.optJSONArray("bookIds") ?: JSONArray();val bookIds=strings(books)
        require(bookIds.size<=20&&bookIds.distinct().size==bookIds.size&&bookIds.all{OfficialCourseLibrary.fits(OfficialCatalog.book(ctx,it),cfg.getJSONObject("profile"))}) {"开放教材与孩子年级或册次不符，或超过20本"}
        if (l.getBoolean("enabled")) {
            if(l.optBoolean("automatic")){
                val p=cfg.getJSONObject("profile");val paired=(CurriculumRegistry.courses(ctx)+PrimaryCourses.selected(ctx,p,l)).filter{c->c.getInt("grade")==p.getInt("grade")&&(p.getInt("semester")==0||c.getInt("semester")==0||c.getInt("semester")==p.getInt("semester"))&&(c.optBoolean("primarySource")||c.getString("subject") in strings(p.getJSONArray("subjects")))}
                val readyBooks=CurriculumRegistry.ready(ctx).filter{CurriculumRegistry.fits(it,p)}.map{it.getString("bookId")}
                require(("choice" in strings(p.getJSONArray("types"))||l.optBoolean("primaryChoiceConfirmed"))&&(paired.any{it.getString("id") in ids}||readyBooks.any{it in bookIds})){"自动计划需要已验收的年级、册次、学科配套及单选题；其他范围请先关闭自动计划"}
            }
            require(l.getBoolean("confirmed") && (ids.isNotEmpty()||bookIds.isNotEmpty())) { "请先选择课程或教材，并核对孩子的实际教材" }
            val p = cfg.getJSONObject("profile")
            require(ids.all { wanted -> val c = course(ctx,wanted,p.getInt("grade"))!!; c.getInt("grade") == p.getInt("grade") && (p.getInt("semester") == 0 || c.getInt("semester")==0 || c.getInt("semester") == p.getInt("semester")) && (c.optBoolean("primarySource")||c.getString("subject") in strings(p.getJSONArray("subjects"))) && (c.optBoolean("primarySource")||p.getJSONArray("unitIds").length() == 0 || strings(c.getJSONArray("unitIds")).any { it in strings(p.getJSONArray("unitIds")) }) }) { "课程与孩子的年级、学期、科目或单元不一致" }
        }
    }
    fun allowedCourse(ctx:Context,id:String,courseId:String):JSONObject = synchronized(BankStore){synchronized(Kv){
        val cfg=Kv.readCfg(Prefs.tv(ctx),id)
        val primary=PrimaryCourses.find(ctx,courseId,cfg.getJSONObject("profile").getInt("grade"))
        val c=if(primary!=null){
            require(primary.getString("bookId") in strings(cfg.getJSONObject("gate").getJSONObject("learning").optJSONArray("bookIds") ?: JSONArray())&&OfficialCourseLibrary.fits(OfficialCatalog.book(ctx,primary.getString("bookId")),cfg.getJSONObject("profile"))){"此教材不在家长给当前孩子开放的范围内"};primary
        }else if(courseId.startsWith("official:"))OfficialCourseLibrary.allowedCourse(ctx,id,courseId) else {
            val o=options(ctx,id);require(courseId in strings(o.getJSONObject("settings").getJSONArray("courseIds"))){"此课程尚未开放"}
            items(o.getJSONArray("courses")).firstOrNull{it.getString("id")==courseId} ?: throw IllegalArgumentException("此课程不在孩子范围内")
        }
        val enriched=PrimaryCourses.find(ctx,c.getString("id"),Kv.readCfg(Prefs.tv(ctx),id).getJSONObject("profile").getInt("grade")) ?: c
        enriched.put("availableQuestions",pool(ctx,id,enriched).size)
    }}
    fun enabled(ctx: Context, id: String): Boolean = Kv.readCfg(Prefs.tv(ctx), id).getJSONObject("gate").optJSONObject("learning")?.optBoolean("enabled") == true
    fun cancel(ctx: Context, id: String, taskId: String): JSONObject = synchronized(BankStore) { synchronized(Kv) {
        val task = pending(ctx, id) ?: throw IllegalArgumentException("任务已经结束")
        require(task.optJSONObject("flow")?.optString("id") == taskId) { "任务已变化，请刷新后重试" }
        clocks.remove(taskId); videoRemainders.remove(taskId); write(ctx, id, null); snapshot(ctx, id)
    } }
    private fun pending(ctx: Context, id: String) = Kv.readTv(Prefs.tv(ctx), id).getJSONObject("gateState").optJSONObject("pending")
    private fun write(ctx: Context, id: String, task: JSONObject?, tv: JSONObject = Kv.readTv(Prefs.tv(ctx), id)) {
        val sp = Prefs.tv(ctx); val g = tv.getJSONObject("gateState")
        g.put("pending", task ?: JSONObject.NULL).put("force", false).put("pendingDue", false).put("seenForceAt", Kv.readCfg(sp, id).getJSONObject("signal").optLong("forceAt")).put("lastTickAt", System.currentTimeMillis())
        if (task == null) g.put("accumulatedSec", 0)
        check(sp.edit().putString(FamilyStore.key(id, Prefs.TV_KEY), tv.toString()).commit()) { "任务未能保存，请重试" }
    }
    internal fun taskSnapshot(ctx: Context, id: String) = taskSnapshot(id, pending(ctx, id))
    internal fun taskSnapshot(id: String, task: JSONObject?) =
        JSONObject().put("partial", true).put("childId", id).put("task", task ?: JSONObject.NULL)
    fun snapshot(ctx: Context, id: String): JSONObject {
        val task=pending(ctx,id)
        // The automatic journey has its own bounded plan. Do not expand all 40 courses on each answer.
        val result=if(task?.optJSONObject("flow")?.optBoolean("study")==true)JSONObject().put("settings",Kv.readCfg(Prefs.tv(ctx),id).getJSONObject("gate").getJSONObject("learning")).put("courses",JSONArray()).put("officialBooks",JSONArray()).put("history",JSONArray())else options(ctx,id)
        return result.put("task",task ?: JSONObject.NULL).put("childId",id).put("study",AdaptiveStudy.summary(ctx,id,true))
    }
    fun action(ctx: Context, input: JSONObject): JSONObject = synchronized(BankStore) { synchronized(Kv) {
        val id = input.getString("childId"); val sp = Prefs.tv(ctx); val child = FamilyStore.child(sp, id)
        require(!child.optBoolean("archived") && child.optBoolean("enabled", true)) { "孩子身份已停用" }
        val action = input.getString("action"); var task = pending(ctx, id)
        if (action == "prepare") {
            require(enabled(ctx, id)) { "家长尚未开启三种任务模式" }
            if (task == null) { val stamp = System.currentTimeMillis(); task = JSONObject().put("createdAt", stamp).put("startedAt", stamp).put("questionIds", JSONArray()).put("answers", JSONObject()).put("idx", 0).put("flow", JSONObject().put("id", UUID.randomUUID().toString()).put("stage", "choose").put("version", 1));if(AdaptiveStudy.automatic(ctx,id))AdaptiveStudy.prepare(ctx,id,task)else write(ctx, id, task) }
        } else {
            val current = task ?: throw IllegalArgumentException("任务已结束，请重新读取")
            val f = current.optJSONObject("flow") ?: throw IllegalArgumentException("请先完成原有练习")
            require(input.optString("taskId") == f.getString("id")) { "任务已变化，请重新读取" }
            if(action.startsWith("study"))return@synchronized AdaptiveStudy.action(ctx,id,current,input,input.optBoolean("nativeVisible",false))
            when (action) {
                "choose" -> {
                    require(f.getString("stage") == "choose") { "任务已经开始，请继续当前阶段" }
                    val options = options(ctx, id); val l = options.getJSONObject("settings"); require(l.getBoolean("enabled")) { "家长已关闭新模式，请由家长处理本次任务" }
                    val mode = input.getString("mode"); require(mode in strings(l.getJSONArray("modes"))) { "此模式未开放" }
                    val course = allowedCourse(ctx,id,input.getString("courseId"))
                    require(mode=="practice"||course.has("webResource")){"本课暂无教学视频，请选择视频课程或只练习"}
                    require(mode == "learn" || course.getInt("availableQuestions") > 0) { "本课尚无配套题，请选择其他课程或只学习" }
                    if(course.optBoolean("videoOnly"))course.put("questionIds",JSONArray(pool(ctx,id,course).map{it.getString("id")}))
                    course.remove("cards")
                    f.put("mode", mode).put("course", course).put("targetSeconds", l.getInt("minutes") * 60).put("requestedQuestions", l.getInt("questions")).put("questionCount", l.getInt("questions")).put("learningSeconds", 0).put("videoSeconds",0).put("videoPosition",0).put("learningDone", false).put("stage", if(mode == "practice") "selecting" else "learning")
                    write(ctx, id, current)
                    if(mode == "practice") select(ctx, id, f.getString("id"))
                }
                "pulse", "pause" -> {
                    require(f.getString("stage") == "learning") { "当前不是学习阶段" }
                    clocks.remove(f.getString("id"))
                }
                "reselect" -> {
                    require(f.getString("stage")=="learning"&&!f.getJSONObject("course").has("webResource")){"请继续当前视频课程"}
                    clocks.remove(f.getString("id"));videoRemainders.remove(f.getString("id"))
                    current.put("flow",JSONObject().put("id",f.getString("id")).put("stage","choose").put("version",2));write(ctx,id,current)
                }
                "learned" -> {
                    val videoDone = f.getJSONObject("course").has("webResource") && f.optInt("videoSeconds") >= f.getInt("targetSeconds")
                    val both=f.getString("mode")=="both"
                    require(f.getString("stage") == "learning" && (both||videoDone)) { "请先观看教学视频达到学习目标" }
                    clocks.remove(f.getString("id"));videoRemainders.remove(f.getString("id"))
                    if(f.optBoolean("study"))return@synchronized AdaptiveStudy.learned(ctx,id,current,videoDone)
                    f.put("learningDone",videoDone).put("stage",if(both)"selecting" else "completed")
                    if(videoDone){
                        f.put("evidence","video-playback-confirmed")
                        val tv=Kv.readTv(sp,id);tv.getJSONObject("gateState").put("pending",current)
                        RewardStore.completeLearning(sp,id,current,tv,!both)
                    }else write(ctx,id,current)
                    if(both)select(ctx,id,f.getString("id"))
                }
                "retry" -> { require(f.getString("stage") in listOf("selecting", "error", "rotationWait")); f.put("stage", "selecting"); write(ctx, id, current); select(ctx, id, f.getString("id")) }
                "rotationOther" -> {require(f.getString("stage")=="rotationWait");current.put("flow",JSONObject().put("id",f.getString("id")).put("stage","choose").put("version",2));write(ctx,id,current)}
                else -> throw IllegalArgumentException("未知学习操作")
            }
        }
        if(input.optBoolean("taskOnly")&&action in listOf("pulse","pause"))taskSnapshot(ctx,id)else snapshot(ctx,id)
    } }
    private val selecting = mutableSetOf<String>()
    private fun select(ctx: Context, id: String, taskId: String) {
        if (!selecting.add(taskId)) return
        val task = pending(ctx, id) ?: return; val f = task.getJSONObject("flow"); val course = f.getJSONObject("course"); val count = f.optInt("requestedQuestions",f.getInt("questionCount"))
        val candidates = pool(ctx, id, course); val progress = Kv.readTv(Prefs.tv(ctx), id).getJSONObject("progress")
        val rotation=PracticeRotation.choose(ctx,id,candidates,count)
        network.execute {
            val method = "local-rotation"; val chosen = rotation.first
            try {
                require(candidates.isNotEmpty()) { "课程配套题目不足，请家长补充或调整题型" }
                synchronized(Kv) {
                    val latest = pending(ctx, id); val flow = latest?.optJSONObject("flow")
                    if(flow?.optString("id") == taskId && flow.optString("stage") == "selecting") {
                        val snapshots = JSONObject()
                        val previous = mutableListOf<JSONObject>()
                        chosen.forEach { question ->
                            val arranged = StudyOptionOrder.arrange(question, previous)
                            snapshots.put(question.getString("id"), arranged)
                            previous.add(arranged)
                        }
                        val approved=JSONObject();candidates.forEach{approved.put(it.getString("id"),it)};flow.getJSONObject("course").put("questionIds",JSONArray(candidates.map{it.getString("id")})).put("practiceSnapshot",approved)
                        val notice=if(chosen.size in 1 until count)shortBatchNotice(count,chosen.size)else rotation.second
                        latest.put("questionIds", JSONArray(chosen.map { it.getString("id") })).put("questionSnapshot", snapshots).put("answers", JSONObject()).put("idx", 0).put("baseCount", chosen.size).put("selectionNotice",notice).put("rewardKind", "practice").put("startedAt", System.currentTimeMillis())
                        flow.put("questionCount",if(chosen.isEmpty())count else chosen.size).put("stage", if(chosen.isEmpty())"rotationWait" else "practice").put("selection", method); write(ctx, id, latest)
                    }
                }
            } catch (_: Exception) { synchronized(Kv) { val latest = pending(ctx, id); if(latest?.optJSONObject("flow")?.optString("id") == taskId) { latest.getJSONObject("flow").put("stage", "error").put("error", "课程配套题不足，请家长检查题型或补充题目后重试"); write(ctx, id, latest) } } }
            finally { synchronized(Kv) { selecting.remove(taskId) } }
        }
    }
    internal fun shortBatchNotice(requested:Int,actual:Int)="目标 ${requested} 道，本课可练 ${actual} 道。先做这些。"

    /** 进程中断选题可恢复；模型返回后仍核对原任务，不能覆盖新任务。 */
    fun resumeSelection(ctx: Context, id: String) = synchronized(BankStore) { synchronized(Kv) {
        val f = pending(ctx, id)?.optJSONObject("flow")
        if(f?.optString("stage") == "selecting") select(ctx, id, f.getString("id"))
    } }
}
