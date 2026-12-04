package com.kids.quizgate

import android.content.Context
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest

/** Per-child, per-curriculum evidence. All grading, timing and rewards stay on the TV. */
object AdaptiveStudy {
    internal const val KEY="adaptive_study_v1"
    private val clocks=mutableMapOf<String,Long>()
    private var bundledCache:List<JSONObject>?=null
    fun pause(){clocks.clear()}
    private fun rows(a:JSONArray)=StudyModel.rows(a)
    private fun settings(ctx:Context,id:String)=Kv.readCfg(Prefs.tv(ctx),id).getJSONObject("gate").getJSONObject("learning")
    private fun bundled(ctx:Context)=bundledCache ?: CurriculumRegistry.courses(ctx).also{bundledCache=it}
    private fun compatible(ctx:Context,p:JSONObject,id:String):List<JSONObject>{
        val l=settings(ctx,id);val extra=PrimaryCourses.selected(ctx,p,l);val books=l.optJSONArray("bookIds") ?: JSONArray();val selected=(0 until books.length()).map{books.getString(it)}.toSet();val base=if(extra.isEmpty())bundled(ctx)else bundled(ctx).filter{it.optString("bookId") in selected}
        return (base+extra).filter{c->c.getInt("grade")==p.getInt("grade")&&(p.getInt("semester")==0||c.getInt("semester")==0||c.getInt("semester")==p.getInt("semester"))&&(c.optBoolean("primarySource")||(0 until p.getJSONArray("subjects").length()).any{p.getJSONArray("subjects").getString(it)==c.getString("subject")})}
    }
    private fun scopeCourses(ctx:Context,id:String):List<JSONObject>{
        val cfg=Kv.readCfg(Prefs.tv(ctx),id);val p=cfg.getJSONObject("profile");val l=settings(ctx,id)
        val selected=(0 until l.getJSONArray("courseIds").length()).map{l.getJSONArray("courseIds").getString(it)}.toSet()
        val books=l.optJSONArray("bookIds") ?: JSONArray();val whole=(0 until books.length()).map{books.getString(it)}.toSet()
        val approved=l.optJSONArray("automaticCourseIds")?.let{a->(0 until a.length()).map{a.getString(it)}.toSet()}
        val units=p.getJSONArray("unitIds");val unitIds=(0 until units.length()).map{units.getString(it)}
        return compatible(ctx,p,id).filter{c->(c.optBoolean("primarySource")||unitIds.isEmpty()||c.getJSONArray("unitIds").let{a->(0 until a.length()).any{a.getString(it) in unitIds}})&&c.getInt("grade")==p.getInt("grade")&&(p.getInt("semester")==0||c.getInt("semester")==0||c.getInt("semester")==p.getInt("semester"))&&(c.optBoolean("primarySource")||(0 until p.getJSONArray("subjects").length()).any{p.getJSONArray("subjects").getString(it)==c.getString("subject")})&&CurriculumScope.permitted(c.getString("id"),c.optString("curriculumId"),c.optString("bookId"),selected,whole,approved,l.optBoolean("automatic"))}
    }
    private fun scopeId(courses:List<JSONObject>)=MessageDigest.getInstance("SHA-256").digest(courses.map{it.getString("id")}.sorted().joinToString("|").toByteArray()).joinToString(""){"%02x".format(it)}.take(20)
    private fun root(ctx:Context)=JSONObject(Prefs.tv(ctx).getString(KEY,"{\"children\":{}}")!!)
    private fun state(root:JSONObject,id:String,key:String,courses:List<JSONObject> = emptyList()):JSONObject{
        val children=root.getJSONObject("children");val child=children.optJSONObject(id) ?: JSONObject().put("scopes",JSONObject()).also{children.put(id,it)}
        val scopes=child.getJSONObject("scopes");val current=scopes.optJSONObject(key) ?: StudyModel.fresh().also{scopes.put(key,it)}
        if(courses.isNotEmpty()){
            val sources=scopes.keys().asSequence().filter{it!=key}.map{scopes.getJSONObject(it)}.filter{s->s.getJSONObject("knowledge").keys().asSequence().any{kp->courses.any{it.getJSONArray("kpIds").getString(0)==kp}}}.toList()
            StudyModel.mergeEvidence(current,sources,courses);current.put("curriculumIds",JSONArray(courses.map{it.optString("curriculumId")}.distinct()))
        }
        return current
    }
    private fun save(ctx:Context,root:JSONObject){check(Prefs.tv(ctx).edit().putString(KEY,root.toString()).commit()){"学习计划未保存，请重试"}}
    private fun pending(ctx:Context,id:String)=Kv.readTv(Prefs.tv(ctx),id).getJSONObject("gateState").optJSONObject("pending")
    private fun writeTask(ctx:Context,id:String,task:JSONObject?,study:JSONObject?=null,q:JSONObject?=null,answer:JSONObject?=null,completed:JSONObject?=null){
        val sp=Prefs.tv(ctx);val tv=Kv.readTv(sp,id);val gs=tv.getJSONObject("gateState");gs.put("pending",task ?: JSONObject.NULL).put("force",false).put("pendingDue",false).put("seenForceAt",Kv.readCfg(sp,id).getJSONObject("signal").optLong("forceAt")).put("lastTickAt",System.currentTimeMillis());if(task==null)gs.put("accumulatedSec",0)
        if(q!=null&&answer!=null){val day=java.text.SimpleDateFormat("yyyy-MM-dd",java.util.Locale.ROOT).format(java.util.Date());val daily=tv.getJSONObject("daily");val rec=daily.optJSONObject(day) ?: JSONObject().also{daily.put(day,it)};val right=answer.optBoolean("right");rec.put("questions",rec.optInt("questions")+1).put(if(right)"right" else "wrong",rec.optInt(if(right)"right" else "wrong")+1)
            val at=System.currentTimeMillis();val progress=tv.getJSONObject("progress");val p=progress.optJSONObject(q.getString("id")) ?: JSONObject();p.put("seen",p.optInt("seen")+1).put(if(right)"right" else "wrong",p.optInt(if(right)"right" else "wrong")+1).put("last",at).put(if(right)"lastRight" else "lastWrong",at).put("contentKey",PracticeRotation.key(q)).put("familyKey",PracticeRotation.family(q));progress.put(q.getString("id"),p)
            if(task!=null)PracticeRotation.record(tv,q,at,task.getJSONObject("flow").getString("id"),task.getJSONObject("flow").optBoolean("review"))}
        if(completed!=null)RewardStore.recordStudyTime(tv,completed)
        val edit=sp.edit().putString(FamilyStore.key(id,Prefs.TV_KEY),tv.toString());if(study!=null)edit.putString(KEY,study.toString());check(edit.commit()){"本次进度未保存，请重试"}
    }
    fun automatic(ctx:Context,id:String)=settings(ctx,id).optBoolean("automatic")&&scopeCourses(ctx,id).isNotEmpty()
    fun summary(ctx:Context,id:String,activeTask:Boolean=false):JSONObject=synchronized(BankStore){synchronized(Kv){
        FamilyStore.child(Prefs.tv(ctx),id);val f=if(activeTask)pending(ctx,id)?.optJSONObject("flow")?.takeIf{it.optBoolean("study")}else null
        val courses=if(f!=null)rows(f.getJSONArray("scopeCourses"))else scopeCourses(ctx,id);val key=f?.getString("studyScope") ?: scopeId(courses);val s=state(root(ctx),id,key,courses);val now=System.currentTimeMillis()
        val profile=Kv.readCfg(Prefs.tv(ctx),id).getJSONObject("profile")
        val compatible=compatible(ctx,profile,id);val supported=compatible.isNotEmpty();val scopeTitle=compatible.map{c->CurriculumRegistry.ready(ctx).first{it.getString("id")==c.getString("curriculumId")}.getString("title")}.distinct().joinToString("、")
        val packIds=compatible.map{it.getString("curriculumId")}.toSet();val packs=CurriculumRegistry.ready(ctx).filter{it.getString("id") in packIds&&(it.optBoolean("sourceOnly")||CurriculumRegistry.fits(it,profile))};val expected=packs.sumOf{it.optInt("expectedLessons",compatible.count{c->c.optString("curriculumId")==it.getString("id")})};val contentComplete=expected==compatible.size&&packs.all{it.optBoolean("contentComplete",true)}
        val preparation=JSONArray(StudyModel.diagnosticCourses(s,courses).filter{it.optBoolean("primarySource")}.map{c->JSONObject().put("courseId",c.getString("id")).put("title",c.getString("title")).put("status",PrimaryPractice.status(ctx,c))});val preparing=rows(preparation).any{it.getJSONObject("status").optString("state") in listOf("new","queued","preparing")};val failedPreparation=rows(preparation).firstOrNull{it.getJSONObject("status").optString("state") in listOf("error","interrupted","outdated")}
        val dynamicSource=compatible.any{it.optBoolean("primarySource")};val preparedCount=compatible.count{!it.optBoolean("primarySource")||PrimaryPractice.status(ctx,it).optString("state")=="ready"}
        val all=StudyModel.assess(s,courses,now);val plan=rotationPlan(ctx,id,s,courses,now);val plannedTargets=plan.optJSONObject(0)?.takeIf{it.optString("kind")=="diagnostic"}?.optJSONArray("diagnosticCourseIds")
        val diagnostic=if(plannedTargets!=null)courses.filter{c->(0 until plannedTargets.length()).any{plannedTargets.getString(it)==c.getString("id")}}else StudyModel.diagnosticCourses(s,courses);val rotationHistory=rotationHistory(ctx,id,s)
        val diagnosticSizes=diagnostic.map{PracticeRotation.choose(ctx,id,questions(ctx,id,it),3,false,rotationHistory).first.size}
        JSONObject().put("enabled",settings(ctx,id).optBoolean("automatic")&&settings(ctx,id).optBoolean("enabled")).put("supported",supported).put("available",courses.isNotEmpty()).put("scopeId",key)
            .put("scopeTitle",if(dynamicSource)"$scopeTitle · 可准备${compatible.size}课，已配题${preparedCount}课" else if(courses.size==compatible.size&&contentComplete)"$scopeTitle · 全册" else "$scopeTitle · 已开放${courses.size}课，配套${compatible.size}/$expected 课").put("revision",s.optInt("revision")).put("diagnosedAt",s.optLong("diagnosedAt"))
            .put("expectedCourseCount",expected).put("contentComplete",contentComplete).put("coverageMessage",if(dynamicSource)"已配题${preparedCount}课，可按目标准备${compatible.size}课；配套题按课审核后使用，缺少依据的课时不进入自动计划。" else if(!contentComplete&&supported)"当前已配套${compatible.size}/$expected 课，${expected-compatible.size}课待补齐；只安排已配套内容，后续新增课时需家长确认扩展。" else "").put("fullCourseCount",compatible.size).put("selectedCourseCount",courses.size).put("fullSemester",courses.size==compatible.size&&compatible.isNotEmpty()).put("progress",StudyModel.progress(s,courses,now))
            .put("diagnosticTitle",diagnostic.firstOrNull()?.optString("chapter") ?: "学习起点").put("diagnosticMin",diagnosticSizes.sumOf{minOf(2,it)}).put("diagnosticMax",diagnosticSizes.sum())
            .put("dynamicSource",dynamicSource).put("preparedCourseCount",preparedCount).put("preparation",preparation).put("preparing",preparing).put("preparationError",failedPreparation?.getJSONObject("status")?.optString("message") ?: "").put("knowledge",all).put("plan",plan).put("history",s.getJSONArray("history"))
            .put("lastReport",if(activeTask&&f==null)root(ctx).getJSONObject("children").optJSONObject(id)?.optJSONObject("latestReport") ?: JSONObject.NULL else s.optJSONObject("lastReport") ?: JSONObject.NULL).put("childId",id)
            .put("message",if(!supported)"当前范围还没有完整的诊断配套，原课程与练习仍可使用。" else if(courses.isEmpty())"开启本册自动计划后，系统会分段了解学习起点并安排学练。" else "每次只安排少量知识点；学练后调整，按1、3、7天复习。未评估的内容不视为掌握，视频目录接入不等于逐课播放已验收。")
    }
    }
    fun enable(ctx:Context,id:String,input:JSONObject):JSONObject{
        val snapshot=ParentSettings.snapshot(ctx,id);require(input.optString("expectedRevision")==snapshot.getString("revision")){"其他家长已修改规则，请刷新后重试"}
        val cfg=JSONObject(snapshot.getJSONObject("config").toString());val p=cfg.getJSONObject("profile")
        if(input.optString("bookId").isNotBlank()){val book=input.getString("bookId");val l=cfg.getJSONObject("gate").getJSONObject("learning");val books=l.optJSONArray("bookIds") ?: JSONArray();require((0 until books.length()).any{books.getString(it)==book}){"请先将教材加入孩子范围"};require(PrimaryCourses.registered(ctx,book)!=null){"本册尚无可核对的逐课依据"};require(OfficialCourseLibrary.fits(OfficialCatalog.book(ctx,book),p)){"教材与孩子年级或册次不符"};l.put("primaryChoiceConfirmed",true)}
        val compatible=compatible(ctx,p,id).filter{input.optString("bookId").isBlank()||it.optString("bookId")==input.getString("bookId")};require(compatible.isNotEmpty()){"当前年级、册次和学科尚无已验收的自动配套"}
        val l=cfg.getJSONObject("gate").getJSONObject("learning")
        val scope=input.optString("scope","selected");require(scope in listOf("selected","semester")){"计划范围无效"}
        val selected=scopeCourses(ctx,id).ifEmpty{compatible.take(3)}
        if(scope=="semester"&&input.optString("bookId").isBlank()&&compatible.none{it.optBoolean("primarySource")})p.put("unitIds",JSONArray())
        val target=if(scope=="semester")compatible else selected;val previous=l.getJSONArray("courseIds");val retained=if(input.optString("bookId").isNotBlank())(0 until previous.length()).map{previous.getString(it)}else emptyList();l.put("enabled",true).put("confirmed",true).put("automatic",true).put("courseIds",JSONArray((retained+target.map{it.getString("id")}).distinct()))
        l.put("automaticCourseIds",JSONArray((if(scope=="semester")compatible else selected).map{it.getString("id")}))
        ParentSettings.update(ctx,JSONObject().put("expectedRevision",snapshot.getString("revision")).put("config",cfg),id)
        kick(ctx,id)
        return summary(ctx,id)
    }
    fun retryPreparation(ctx:Context,id:String):JSONObject{require(settings(ctx,id).optBoolean("enabled")&&settings(ctx,id).optBoolean("automatic")){"请先开启课程自动学练"};kick(ctx,id,true);return summary(ctx,id)}
    private fun kick(ctx:Context,id:String,retry:Boolean=false){if(!settings(ctx,id).optBoolean("automatic"))return;val cs=scopeCourses(ctx,id);val st=state(root(ctx),id,scopeId(cs),cs);val unknown=StudyModel.diagnosticCourses(st,cs);for(c in unknown.take(3))PrimaryPractice.ensure(ctx,c,retry)}
    private fun questions(
        ctx: Context,
        id: String,
        course: JSONObject,
        bank: JSONObject = BankStore.catalog(ctx),
        profile: JSONObject = Kv.readCfg(Prefs.tv(ctx), id).getJSONObject("profile")
    ): List<JSONObject> {
        val base=CoursePracticeStore.pool(ctx,course,bank,profile).filter{it.getString("type")=="choice"}
        if (base.isEmpty()) return emptyList()
        val effective = if (course.optBoolean("primarySource")) PrimaryPractice.enrich(ctx,JSONObject(course.toString())) else course
        val contextual=base.map{original->val q=JSONObject(original.toString());q.put("studyKp",course.getJSONArray("kpIds").getString(0));val mapping=effective.optJSONObject("questionCapabilities")?.optJSONObject(q.getString("id"));q.put("studyCapabilities",LessonCoverage.capabilities(q,mapping,"main"));q.optJSONObject("variant")?.let{v->v.put("studyCapabilities",LessonCoverage.capabilities(JSONObject(v.toString()).put("type",q.getString("type")),mapping,"variant"))};q}
        return PracticeRotation.expand(contextual)
    }
    fun rotationCoverage(ctx:Context,id:String):JSONObject{
        val need=settings(ctx,id).optInt("questions",3);val entries=scopeCourses(ctx,id).map{c->val qs=questions(ctx,id,c);JSONObject().put("title",c.getString("title")).put("courseId",c.getString("id")).put("questions",qs.size).put("families",qs.map{PracticeRotation.family(it)}.distinct().size)}
        return JSONObject().put("courses",entries.size).put("targetPerBatch",need).put("lowDiversityCount",entries.count{it.getInt("families")<need}).put("examples",JSONArray(entries.filter{it.getInt("families")<need}.take(5)))
    }
    /** Legacy content timestamps have no family evidence: never assign another lesson's family to them. */
    private fun rotationHistory(
        ctx: Context,
        id: String,
        s: JSONObject,
        progress: JSONObject = Kv.readTv(Prefs.tv(ctx), id).getJSONObject("progress"),
        bank: JSONObject = BankStore.catalog(ctx)
    ): List<QuestionRotation.Item> {
        val used=s.getJSONObject("used")
        return PracticeRotation.history(ctx,id,progress,bank)+used.keys().asSequence().map{key->QuestionRotation.Item("legacy-"+key,key,key,1,0,0,used.optLong(key),3.0)}.toList()
    }
    /** Only inspect alternatives when a recommendation has no eligible question; do not change scope. */
    private fun rotationPlan(ctx:Context,id:String,s:JSONObject,courses:List<JSONObject>,now:Long):JSONArray{
        val plan=StudyModel.plan(s,courses,now);if(plan.length()==0)return plan
        val bank = BankStore.catalog(ctx)
        val cfg = Kv.readCfg(Prefs.tv(ctx), id)
        val profile = cfg.getJSONObject("profile")
        val progress = Kv.readTv(Prefs.tv(ctx), id).getJSONObject("progress")
        val selection = PracticeRotation.SelectionSnapshot(
            progress, cfg.getJSONObject("adaptive").optDouble("currentDifficulty", 3.0), now
        )
        val history = rotationHistory(ctx, id, s, progress, bank)
        val availability=mutableMapOf<String,Boolean>()
        fun ready(c:JSONObject,review:Boolean=false)=availability.getOrPut(c.getString("id")+":"+review){
            val candidates = questions(ctx, id, c, bank, profile)
            PracticeRotation.choose(ctx, id, candidates, 1, review, history, snapshot = selection).first.isNotEmpty()
        }
        val targets=StudyModel.diagnosticCourses(s,courses)
        val blocked=rows(plan).any{rec->if(rec.optString("kind")=="diagnostic")targets.none{ready(it)}else courses.firstOrNull{it.getString("id")==rec.optString("courseId")}?.let{!ready(it,rec.optString("kind")=="review")} ?: false}
        if(!blocked)return plan
        val due=rows(StudyModel.assess(s,courses,now)).filter{it.optBoolean("due")}.map{it.getString("courseId")}.toSet()
        return StudyModel.plan(s,courses.filter{ready(it,it.getString("id") in due)},now)
    }
    fun prepare(ctx:Context,id:String,task:JSONObject){
        kick(ctx,id)
        val courses=scopeCourses(ctx,id);require(courses.isNotEmpty()){"当前范围暂未配好自动计划"};val root=root(ctx);val key=scopeId(courses);val s=state(root,id,key,courses);val f=task.getJSONObject("flow")
        val plan=rotationPlan(ctx,id,s,courses,System.currentTimeMillis())
        f.put("study",true).put("studyScope",key).put("scopeCourses",JSONArray(courses)).put("stage",if(plan.optJSONObject(0)?.optString("kind")=="diagnostic")"studyIntro" else "studyPlan")
        if(plan.optJSONObject(0)?.optString("kind")=="diagnostic")f.put("diagnosticCourseOverride",plan.getJSONObject(0).optJSONArray("diagnosticCourseIds"))
        f.put("studyActiveSeconds",0).put("lastInputAt",SystemClock.elapsedRealtime());writeTask(ctx,id,task,root)
    }
    private fun chooseQuestion(ctx:Context,id:String,task:JSONObject,course:JSONObject,s:JSONObject):JSONObject?{
        val candidates=questions(ctx,id,course);val history=rotationHistory(ctx,id,s)
        val chosen=task.getJSONObject("questionSnapshot");val excluded=chosen.keys().asSequence().map{chosen.getJSONObject(it)}.toList()
        val eligible=PracticeRotation.choose(ctx,id,candidates,candidates.size,task.getJSONObject("flow").optBoolean("review"),history,excluded).first
        val k=s.getJSONObject("knowledge").optJSONObject(course.getJSONArray("kpIds").getString(0));val coverage=rows(StudyModel.capabilityCoverage(k,course)).associate{it.getString("id") to it.optInt("independentRight")}
        return eligible.minByOrNull{q->StudyModel.eventCapabilities(JSONObject().put("capabilities",q.optJSONArray("studyCapabilities") ?: JSONArray())).filter{it in coverage}.minOfOrNull{cap->coverage.getValue(cap)+excluded.count{old->old.optString("studyKp")==q.optString("studyKp")&&StudyModel.eventCapabilities(JSONObject().put("capabilities",old.optJSONArray("studyCapabilities") ?: JSONArray())).contains(cap)}} ?: Int.MAX_VALUE}
    }
    private fun addQuestion(ctx:Context,id:String,task:JSONObject,course:JSONObject,s:JSONObject):Boolean{
        val q=chooseQuestion(ctx,id,task,course,s) ?: return false;val key=PracticeRotation.key(q)
        val ids = task.getJSONArray("questionIds")
        val snapshots = task.getJSONObject("questionSnapshot")
        val previous = (0 until ids.length()).map { snapshots.getJSONObject(ids.getString(it)) }
        val snapshot = StudyOptionOrder.arrange(q, previous)
        task.getJSONObject("studyUsed").put(key, true)
        ids.put(q.getString("id"))
        snapshots.put(q.getString("id"), snapshot)
        return true
    }
    private fun startQuiz(ctx:Context,id:String,task:JSONObject,s:JSONObject,diagnostic:Boolean){
        val f=task.getJSONObject("flow");task.put("questionIds",JSONArray()).put("questionSnapshot",JSONObject()).put("answers",JSONObject()).put("idx",0).put("studyUsed",JSONObject())
        f.put("stage","studyQuiz").put("diagnostic",diagnostic).put("quizFeedback",JSONObject.NULL).put("helpedKps",JSONArray())
        f.put("lastInputAt",SystemClock.elapsedRealtime());clocks.remove(f.getString("id"))
        val courses=rows(f.getJSONArray("scopeCourses"));val override=f.optJSONArray("diagnosticCourseOverride");val targets=if(diagnostic&&override!=null)courses.filter{c->(0 until override.length()).any{override.getString(it)==c.getString("id")}}else if(diagnostic)StudyModel.diagnosticCourses(s,courses)else listOf(f.getJSONObject("course"))
        if(diagnostic){require(targets.isNotEmpty()){ "本段已评估，请返回查看新的计划" };f.put("diagnosticCourses",JSONArray(targets.map{it.getString("id")}))}
        val requested=if(diagnostic)targets.size*2 else f.optInt("requestedQuestions",f.optInt("questionCount",3))
        if(diagnostic)targets.forEach{course->repeat(2){addQuestion(ctx,id,task,course,s)}}
        else for(n in 0 until requested){if(!addQuestion(ctx,id,task,targets[0],s))break}
        val count=task.getJSONArray("questionIds").length()
        if(count==0){f.put("stage","studyWait").put("selectionNotice","本课题目正在轮换休息，暂不重复刚练过的题。可以换个任务，或稍后再来。");return}
        if(count<requested)f.put("selectionNotice",if(diagnostic)"本轮先测 ${count} 道。" else LearningTasks.shortBatchNotice(requested,count))else f.remove("selectionNotice")
        if(!diagnostic)f.put("questionCount",count)
    }
    private fun currentQuestion(task:JSONObject)=task.getJSONObject("questionSnapshot").getJSONObject(task.getJSONArray("questionIds").getString(task.getInt("idx")))
    fun markHelp(ctx:Context,id:String,questionId:String)=synchronized(Kv){
        val task=pending(ctx,id) ?: return@synchronized;val f=task.optJSONObject("flow") ?: return@synchronized
        if(!f.optBoolean("study")||f.optString("stage")!="studyQuiz"||currentQuestion(task).getString("id")!=questionId||task.getJSONObject("answers").has(questionId))return@synchronized
        val cq=currentQuestion(task);val kp=cq.optString("studyKp",cq.getJSONArray("kp").getString(0));val helped=f.getJSONArray("helpedKps");if((0 until helped.length()).none{helped.getString(it)==kp})helped.put(kp)
        f.put("lastInputAt",SystemClock.elapsedRealtime());writeTask(ctx,id,task)
    }
    private fun pulse(ctx: Context, id: String, task: JSONObject, visible: Boolean) {
        val flow = task.getJSONObject("flow")
        val taskId = flow.getString("id")
        if (!visible) {
            clocks.remove(taskId)
            return
        }

        val now = SystemClock.elapsedRealtime()
        val previous = clocks.put(taskId, now) ?: return
        val elapsed = now - previous
        if (elapsed !in 1..5000 || now - flow.optLong("lastInputAt", now) !in 0..60000) return

        flow.put("studyActiveSeconds", flow.optDouble("studyActiveSeconds") + elapsed / 1000.0)
        writeTask(ctx, id, task)
    }
    fun learned(ctx:Context,id:String,task:JSONObject,videoDone:Boolean):JSONObject{
        val f=task.getJSONObject("flow");val root=root(ctx);val s=state(root,id,f.getString("studyScope"));val c=f.getJSONObject("course");val kp=c.getJSONArray("kpIds").getString(0)
        if(f.getString("mode")=="both"){
            if(videoDone){val k=StudyModel.evidence(s,kp);k.put("videoSeconds",k.optInt("videoSeconds")+f.optInt("videoSeconds")).put("videoPosition",f.optDouble("videoPosition")).put("lastLearningAt",System.currentTimeMillis())}
            f.put("learningDone",videoDone);startQuiz(ctx,id,task,s,false);writeTask(ctx,id,task,root)
        }else complete(ctx,id,task,false)
        return LearningTasks.snapshot(ctx,id)
    }
    fun action(ctx:Context,id:String,task:JSONObject,input:JSONObject,visible:Boolean):JSONObject{
        val f = task.getJSONObject("flow")
        require(f.optBoolean("study")) { "当前不是自动学练任务" }
        val action = input.getString("action")
        if (action == "studyPulse") {
            if (f.optString("stage") == "studyQuiz") {
                pulse(ctx, id, task, visible)
                if (input.optBoolean("taskOnly")) return LearningTasks.taskSnapshot(id, task)
            }
            return LearningTasks.snapshot(ctx, id)
        }

        val root = root(ctx)
        val s = state(root, id, f.getString("studyScope"))
        val courses = rows(f.getJSONArray("scopeCourses"))
        val now = System.currentTimeMillis()
        when (action) {
            "studyDiagnose"->{require(f.getString("stage")=="studyIntro");startQuiz(ctx,id,task,s,true);writeTask(ctx,id,task)}
            "studyStart"->{
                require(f.getString("stage")=="studyPlan");val plan=rotationPlan(ctx,id,s,courses,now);require(plan.length()>0){"当前题目正在轮换，稍后再来，或请家长补充本课题目"};val wanted=input.optString("courseId",plan.getJSONObject(0).optString("courseId"));val rec=rows(plan).firstOrNull{it.optString("courseId")==wanted} ?: error("请选择当前计划内的课程")
                if(rec.optString("kind")=="diagnostic"){f.put("diagnosticCourseOverride",rec.optJSONArray("diagnosticCourseIds"));startQuiz(ctx,id,task,s,true);writeTask(ctx,id,task,root);return actionResult(ctx,id,f,input)}
                val c=courses.first{it.getString("id")==wanted};val l=settings(ctx,id);val modes=l.getJSONArray("modes");val allowed=(0 until modes.length()).map{modes.getString(it)};val mode=if(rec.getString("mode") in allowed)rec.getString("mode")else allowed.first()
                val budget=l.getInt("minutes")*60;val target=if(mode=="both")(budget*0.65).toInt().coerceAtLeast(30)else budget
                f.put("course",JSONObject(c.toString())).put("mode",mode).put("reason",rec.getString("reason")).put("review",rec.getString("kind")=="review").put("requestedQuestions",l.getInt("questions")).put("questionCount",l.getInt("questions")).put("budgetSeconds",budget)
                    .put("targetSeconds",target).put("videoSeconds",0).put("learningSeconds",0).put("videoPosition",StudyModel.evidence(s,rec.getString("kp")).optDouble("videoPosition",0.0)).put("studyActiveSeconds",0).put("learningDone",false).put("lastInputAt",SystemClock.elapsedRealtime())
                if(mode=="practice")startQuiz(ctx,id,task,s,false)else f.put("stage","learning");writeTask(ctx,id,task)
            }
            "studyHint"->{require(f.getString("stage")=="studyQuiz");markHelp(ctx,id,currentQuestion(task).getString("id"))}
            "studyPrepare"->{require(f.getString("stage")=="studyPlan");kick(ctx,id,true);writeTask(ctx,id,task)}
            "studyOther"->{kick(ctx,id);require(f.getString("stage") in listOf("studyWait","studyPlan"));require(!f.optBoolean("learningDone")){"请先保存已完成的学习"};f.put("stage","studyPlan");writeTask(ctx,id,task)}
            "studyRetry"->{require(f.getString("stage")=="studyWait");startQuiz(ctx,id,task,s,f.optBoolean("diagnostic"));writeTask(ctx,id,task)}
            "studySaveLearning"->{require(f.getString("stage")=="studyWait"&&f.optBoolean("learningDone"));complete(ctx,id,task,true);return LearningTasks.snapshot(ctx,id)}
            "studyAnswer"->{
                require(visible&&f.getString("stage")=="studyQuiz"){"请在当前电视题目页作答"};val q=currentQuestion(task);val qid=q.getString("id");require(input.getString("questionId")==qid){"题目已变化，请继续当前题"}
                if(!task.getJSONObject("answers").has(qid)){
                    val picked=input.optString("picked");val skipped=input.optString("skip") in listOf("unlearned","unknown");require(skipped||(picked.length==1&&picked[0]-'A' in 0 until q.getJSONArray("options").length())){"请选择答案，或选择还不会"}
                    val kp=q.optString("studyKp",q.getJSONArray("kp").getString(0));val helped=(0 until f.getJSONArray("helpedKps").length()).any{f.getJSONArray("helpedKps").getString(it)==kp};val right=!skipped&&picked==q.getString("answer")
                    val answer=JSONObject().put("right",right).put("helped",helped).put("skipped",skipped).put("skip",input.optString("skip")).put("picked",picked).put("tries",1).put("explained",!right).put("last",now)
                    task.getJSONObject("answers").put(qid,answer);f.put("lastInputAt",SystemClock.elapsedRealtime())
                    StudyModel.observe(s,kp,JSONObject(answer.toString()).put("at",now).put("taskId",f.getString("id")).put("questionId",qid).put("contentKey",PracticeRotation.key(q)).put("capabilities",q.optJSONArray("studyCapabilities") ?: JSONArray()))
                    writeTask(ctx,id,task,root,q,answer)
                }
            }
            "studyNext"->{
                require(f.getString("stage")=="studyQuiz");val q=currentQuestion(task);require(task.getJSONObject("answers").has(q.getString("id"))){"请先选择答案或还不会"}
                task.put("idx",task.getInt("idx")+1);f.put("lastInputAt",SystemClock.elapsedRealtime())
                if(task.getInt("idx")>=task.getJSONArray("questionIds").length()){
                    if(f.optBoolean("diagnostic")&&task.getJSONArray("questionIds").length()<9){
                        val targets=f.optJSONArray("diagnosticCourses");val targetIds=if(targets!=null)(0 until targets.length()).map{targets.getString(it)}else courses.take(3).map{it.getString("id")}
                        val uncertain=courses.filter{it.getString("id") in targetIds}.filter{c->val kp=c.getJSONArray("kpIds").getString(0);val events=rows(StudyModel.evidence(s,kp).getJSONArray("evidence")).filter{it.optString("taskId")==f.getString("id")};events.size==2&&events.count{it.optBoolean("right")&&!it.optBoolean("helped")}==1}
                        uncertain.forEach{addQuestion(ctx,id,task,it,s)}
                    }
                    if(task.getInt("idx")>=task.getJSONArray("questionIds").length()){complete(ctx,id,task,false);return LearningTasks.snapshot(ctx,id)}
                };writeTask(ctx,id,task)
            }
            "studyBudgetFinish"->{require(f.has("course")&&f.optInt("videoSeconds")+f.optDouble("studyActiveSeconds")>=f.getInt("budgetSeconds")){"本次任务尚未达到时间边界"};complete(ctx,id,task,true)}
            else->error("未知自动学习操作")
        }
        return actionResult(ctx, id, f, input)
    }
    private fun actionResult(ctx: Context, id: String, flow: JSONObject, input: JSONObject): JSONObject {
        val stage = flow.optString("stage")
        val taskOnly = when (input.optString("action")) {
            "studyStart" -> stage == "studyQuiz" || stage == "learning"
            "studyAnswer", "studyNext", "studyHint", "studyDiagnose", "studyRetry" -> stage == "studyQuiz"
            else -> false
        }
        // The quiz and video screens read task fields. A finished round returns the full report above.
        return if (input.optBoolean("taskOnly") && taskOnly) {
            LearningTasks.taskSnapshot(ctx, id)
        } else {
            LearningTasks.snapshot(ctx, id)
        }
    }
    private fun complete(ctx:Context,id:String,task:JSONObject,partial:Boolean){
        val f=task.getJSONObject("flow");val root=root(ctx);val s=state(root,id,f.getString("studyScope"));val now=System.currentTimeMillis();val diagnostic=f.optBoolean("diagnostic")
        val results=task.getJSONObject("answers");val courses=rows(f.getJSONArray("scopeCourses"));val answered=results.keys().asSequence().count();val right=results.keys().asSequence().count{results.getJSONObject(it).optBoolean("right")&&!results.getJSONObject(it).optBoolean("helped")}
        val prior=s.optJSONObject("lastReport")?.takeIf{it.optString("taskId")==f.getString("id")}
        if(diagnostic&&prior==null)s.put("diagnosedAt",now)
        if(prior==null)for(c in courses){val kp=c.getJSONArray("kpIds").getString(0);val events=rows(StudyModel.evidence(s,kp).getJSONArray("evidence")).filter{it.optString("taskId")==f.getString("id")};StudyModel.schedule(s,kp,events,now)}
        val learned=!diagnostic&&f.optInt("videoSeconds")>=f.optInt("targetSeconds",Int.MAX_VALUE);val practiced=!diagnostic&&!partial&&answered>=f.optInt("questionCount",3)
        if(prior==null&&f.has("course")){val k=StudyModel.evidence(s,f.getJSONObject("course").getJSONArray("kpIds").getString(0));k.put("videoPosition",f.optDouble("videoPosition"));if(!f.optBoolean("learningDone"))k.put("videoSeconds",k.optInt("videoSeconds")+f.optInt("videoSeconds"));if(learned&&!f.optBoolean("learningDone"))k.put("lastLearningAt",now)}
        val report=prior ?: JSONObject().put("taskId",f.getString("id")).put("at",now).put("diagnostic",diagnostic).put("partial",partial).put("title",if(diagnostic)"学习起点已记录" else if(partial)"本次进度已保存" else "这次冒险完成啦")
            .put("answered",answered).put("independentRight",right).put("videoSeconds",f.optInt("videoSeconds")).put("knowledge",JSONArray(rows(StudyModel.assess(s,courses,now)).filter{skill->results.keys().asSequence().any{qid->task.getJSONObject("questionSnapshot").getJSONObject(qid).let{it.optString("studyKp",it.getJSONArray("kp").getString(0))}==skill.getString("kp")}||(f.optJSONObject("course")?.getJSONArray("kpIds")?.getString(0)==skill.getString("kp"))})).put("progress",StudyModel.progress(s,courses,now)).put("next",rotationPlan(ctx,id,s,courses,now)).put("points",0)
        s.put("revision",s.optInt("revision")+1).put("lastReport",report).put("history",JSONArray((rows(s.getJSONArray("history")).filter{it.optString("taskId")!=f.getString("id")}+JSONObject(report.toString())).takeLast(100)))
        root.getJSONObject("children").getJSONObject(id).put("latestReport",report)
        // Report, history, cleared task and rewards commit together. A retry cannot award twice.
        val tv=Kv.readTv(Prefs.tv(ctx),id)
        if(learned||practiced)RewardStore.completeStudy(Prefs.tv(ctx),id,task,tv,learned,practiced,root)else writeTask(ctx,id,null,root,completed=task)
        clocks.remove(f.getString("id"))
        kick(ctx,id)
    }
}
