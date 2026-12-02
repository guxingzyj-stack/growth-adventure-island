package com.kids.quizgate

import org.json.JSONArray
import org.json.JSONObject

/** Evidence and a bounded, progressive curriculum plan. No cloud call or client-side grading. */
internal object StudyModel {
    const val DAY=86400000L
    fun videoTarget(planned:Int,duration:Double):Int=if(duration.isFinite()&&duration>=3.0)minOf(planned,(duration.toInt()-2).coerceAtLeast(1))else planned
    fun rows(a:JSONArray)= (0 until a.length()).map{a.getJSONObject(it)}
    fun fresh()=JSONObject().put("revision",0).put("diagnosedAt",0).put("knowledge",JSONObject()).put("history",JSONArray()).put("used",JSONObject())
    fun evidence(state:JSONObject,kp:String)=state.getJSONObject("knowledge").optJSONObject(kp)
        ?: JSONObject().put("evidence",JSONArray()).put("reviewLevel",0).also{state.getJSONObject("knowledge").put(kp,it)}
    private fun distinctEvents(events:List<JSONObject>)=events.withIndex().groupBy{(_,e)->e.optString("contentKey").ifBlank{e.optString("questionId").ifBlank{"legacy-${events.indexOf(e)}"}}}.values.map{list->list.maxByOrNull{it.value.optLong("at")}!!.value}.sortedBy{it.optLong("at")}
    fun requirements(c:JSONObject):List<String> = c.optJSONArray("requiredCapabilities")?.let{a->(0 until a.length()).map{a.getString(it)}} ?: emptyList()
    fun eventCapabilities(e:JSONObject):List<String> = e.optJSONArray("capabilities")?.let{a->(0 until a.length()).map{a.getString(it)}} ?: emptyList()
    fun capabilityCoverage(k:JSONObject?,c:JSONObject):JSONArray {
        val events=k?.optJSONArray("evidence")?.let{distinctEvents(rows(it)).takeLast(12)} ?: emptyList()
        return JSONArray(requirements(c).map{cap->val matching=events.filter{cap in eventCapabilities(it)};JSONObject().put("id",cap).put("label",c.optJSONObject("capabilityLabels")?.optString(cap,cap) ?: cap).put("answered",matching.size).put("independentRight",matching.count{it.optBoolean("right")&&!it.optBoolean("helped")&&!it.optBoolean("skipped")})})
    }
    fun status(k:JSONObject?,required:List<String> = emptyList()):String {
        if(k==null||k.optJSONArray("evidence")==null||k.getJSONArray("evidence").length()==0)return "unknown"
        val all=rows(k.getJSONArray("evidence"));val recent=distinctEvents(all).takeLast(6)
        val independent=recent.filter{!it.optBoolean("helped")&&!it.optBoolean("skipped")}
        val right=independent.count{it.optBoolean("right")}
        val delayed=recent.any{it.optBoolean("delayed")&&it.optBoolean("right")&&!it.optBoolean("helped")&&!it.optBoolean("skipped")}
        val covered=required.all{cap->distinctEvents(all).takeLast(12).any{cap in eventCapabilities(it)&&it.optBoolean("right")&&!it.optBoolean("helped")&&!it.optBoolean("skipped")}}
        if(independent.size>=5&&right>=5&&delayed&&covered)return "mastered"
        // A reduced one-question diagnostic is insufficient to declare a learning deficit.
        if(recent.size==1&&right==1)return "consolidate"
        if(right>=2&&right.toDouble()/recent.size>=0.66)return "consolidate"
        return "learn"
    }
    fun observe(state:JSONObject,kp:String,event:JSONObject){
        val k=evidence(state,kp);val list=rows(k.getJSONArray("evidence"))
        if(list.any{it.optString("taskId")==event.getString("taskId")&&it.optString("questionId")==event.getString("questionId")})return
        val first=k.optLong("firstCorrectAt")
        event.put("delayed",event.optBoolean("right")&&!event.optBoolean("helped")&&!event.optBoolean("skipped")&&first>0&&event.getLong("at")-first>=DAY)
        if(event.optBoolean("right")&&!event.optBoolean("helped")&&!event.optBoolean("skipped")&&first==0L)k.put("firstCorrectAt",event.getLong("at"))
        k.put("evidence",JSONArray((list+event).takeLast(60))).put("lastAt",event.getLong("at"))
        state.getJSONObject("used").put(event.getString("contentKey"),event.getLong("at"))
    }
    /** Widening or narrowing an approved scope preserves evidence, but never issues rewards. */
    fun mergeEvidence(target:JSONObject,sources:List<JSONObject>,courses:List<JSONObject>){
        val all=listOf(target)+sources
        for(c in courses){val kp=c.getJSONArray("kpIds").getString(0);val candidates=all.mapNotNull{it.getJSONObject("knowledge").optJSONObject(kp)};if(candidates.isEmpty())continue
            val latest=candidates.maxByOrNull{maxOf(it.optLong("lastAt"),it.optLong("lastLearningAt"))}!!
            val merged=JSONObject(latest.toString());val events=candidates.flatMap{it.optJSONArray("evidence")?.let(::rows) ?: emptyList()}.groupBy{it.optString("taskId")+"|"+it.optString("questionId")}.values.map{it.last()}.sortedBy{it.optLong("at")}.takeLast(60)
            merged.put("evidence",JSONArray(events));val first=candidates.map{it.optLong("firstCorrectAt")}.filter{it>0}.minOrNull();if(first!=null)merged.put("firstCorrectAt",first)
            merged.put("lastLearningAt",candidates.maxOf{it.optLong("lastLearningAt")}).put("videoSeconds",candidates.maxOf{it.optInt("videoSeconds")})
            target.getJSONObject("knowledge").put(kp,merged)
        }
        for(s in sources){val used=s.getJSONObject("used");used.keys().forEach{k->target.getJSONObject("used").put(k,maxOf(used.optLong(k),target.getJSONObject("used").optLong(k)))}}
        target.put("diagnosedAt",all.maxOf{it.optLong("diagnosedAt")})
        target.put("history",JSONArray(all.flatMap{rows(it.getJSONArray("history"))}.distinctBy{it.optString("taskId")}.sortedBy{it.optLong("at")}.takeLast(100)))
    }
    fun assess(state:JSONObject,courses:List<JSONObject>,now:Long):JSONArray=JSONArray(courses.map{c->
        val kp=c.getJSONArray("kpIds").getString(0);val k=state.getJSONObject("knowledge").optJSONObject(kp);val events=k?.optJSONArray("evidence")?.let{rows(it)} ?: emptyList();val knowledgeStatus=status(k,requirements(c));val practical=c.optString("assessmentKind")=="knowledge-and-practice"
        JSONObject().put("kp",kp).put("title",c.getString("title")).put("courseId",c.getString("id")).put("status",if(practical&&knowledgeStatus=="mastered")"consolidate" else knowledgeStatus).put("knowledgeStatus",knowledgeStatus).put("practicalPending",practical).put("capabilities",capabilityCoverage(k,c))
            .put("chapter",c.optString("chapter")).put("moduleId",c.optString("moduleId")).put("order",c.optInt("order"))
            .put("answered",events.size).put("independentRight",events.count{it.optBoolean("right")&&!it.optBoolean("helped")&&!it.optBoolean("skipped")})
            .put("helped",events.count{it.optBoolean("helped")}).put("nextReviewAt",k?.optLong("nextReviewAt") ?: 0)
            .put("unlearned",events.count{it.optString("skip")=="unlearned"}).put("unknownAnswers",events.count{it.optString("skip")=="unknown"})
            .put("due",events.isNotEmpty()&&(k?.optLong("nextReviewAt") ?: 0).let{it>0&&it<=now})
    })
    fun diagnosticCourses(state:JSONObject,courses:List<JSONObject>):List<JSONObject>{
        val first=courses.firstOrNull{status(state.getJSONObject("knowledge").optJSONObject(it.getJSONArray("kpIds").getString(0)),requirements(it))=="unknown"} ?: return emptyList()
        val group=first.optString("diagnosticGroup","legacy")
        return courses.filter{it.optString("diagnosticGroup","legacy")==group&&status(state.getJSONObject("knowledge").optJSONObject(it.getJSONArray("kpIds").getString(0)),requirements(it))=="unknown"}.take(3)
    }
    fun progress(state:JSONObject,courses:List<JSONObject>,now:Long):JSONObject{
        val skills=rows(assess(state,courses,now));return JSONObject().put("total",skills.size).put("assessed",skills.count{it.getString("status")!="unknown"}).put("mastered",skills.count{it.getString("status")=="mastered"}).put("consolidating",skills.count{it.getString("status")=="consolidate"}).put("needsLearning",skills.count{it.getString("status")=="learn"}).put("due",skills.count{it.optBoolean("due")})
    }
    fun plan(state:JSONObject,courses:List<JSONObject>,now:Long):JSONArray {
        val skills=rows(assess(state,courses,now));if(skills.isEmpty())return JSONArray()
        val diagnostic=diagnosticCourses(state,courses);val firstUnknown=skills.indexOfFirst{it.getString("status")=="unknown"}
        val weakBefore=if(firstUnknown>=0)skills.take(firstUnknown).any{it.getString("status")=="learn"}else false
        val due=skills.filter{it.optBoolean("due")};val weak=skills.filter{it.getString("status")=="learn"}
        if(diagnostic.isNotEmpty()&&!weakBefore&&due.isEmpty()){
            val count=diagnostic.size*2;return JSONArray().put(JSONObject().put("kind","diagnostic").put("courseId",diagnostic[0].getString("id")).put("title","先了解："+diagnostic[0].optString("chapter","下一段知识"))
                .put("reason","本次只测${diagnostic.size}个专题，约${count}—${diagnostic.size*3}题；没学过可直接记录，不参与排行。")
                .put("mode","practice").put("diagnosticCourseIds",JSONArray(diagnostic.map{it.getString("id")})))
        }
        val ordered=(due+weak+skills.filter{it.getString("status") in listOf("consolidate","mastered")}).distinctBy{it.getString("kp")}
        return JSONArray(ordered.take(3).map{skill->
            val k=state.getJSONObject("knowledge").optJSONObject(skill.getString("kp"));val isDue=skill.optBoolean("due")
            val lastLearn=k?.optLong("lastLearningAt") ?: 0L
            val after=if(k!=null)rows(k.getJSONArray("evidence")).filter{it.optLong("at")>lastLearn}.takeLast(3)else emptyList()
            val needsRelearn=skill.getString("status")=="learn"||(lastLearn>0&&after.size>=2&&after.count{it.optBoolean("right")&&!it.optBoolean("helped")&&!it.optBoolean("skipped")}.toDouble()/after.size<0.5)
            val exposed=lastLearn>0||(k?.optInt("videoSeconds") ?: 0)>=60
            val mode=if(needsRelearn)"both" else if(isDue||skill.getString("status") in listOf("consolidate","mastered"))"practice" else if(exposed)"practice" else "both"
            val reason=when{needsRelearn->"练习还有困难，先回到本课补学，再换题检查。";isDue->"到了间隔复习时间，用不同的题看看是否还记得。";skill.getString("status")=="mastered"->"有独立作答与延后复习证据，少量变式保持熟练。";mode=="practice"&&exposed->"已经学习过本课，接下来检查能否独立运用。";mode=="practice"->"已经有基础，先用新题巩固。";else->"这部分还需要补学，先看本课视频，再做少量针对练习。"}
            JSONObject().put("kind",if(isDue)"review" else "lesson").put("courseId",skill.getString("courseId")).put("kp",skill.getString("kp"))
                .put("chapter",skill.optString("chapter")).put("title",skill.getString("title")).put("mode",mode).put("reason",reason)
        })
    }
    fun schedule(state:JSONObject,kp:String,results:List<JSONObject>,now:Long){
        if(results.isEmpty())return
        val k=evidence(state,kp);val correct=results.count{it.optBoolean("right")&&!it.optBoolean("helped")&&!it.optBoolean("skipped")}
        val success=results.size>=2&&correct.toDouble()/results.size>=0.8
        val wasDue=k.optLong("nextReviewAt").let{it>0&&it<=now}
        val level=if(success&&wasDue)(k.optInt("reviewLevel")+1).coerceAtMost(2) else if(!success)0 else k.optInt("reviewLevel")
        k.put("reviewLevel",level).put("nextReviewAt",now+listOf(1L,3L,7L)[level]*DAY)
    }
}
