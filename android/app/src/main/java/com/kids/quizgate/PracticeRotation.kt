package com.kids.quizgate
import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

object PracticeRotation {
    fun key(q:JSONObject):String {val opts=q.optJSONArray("options");return QuestionRotation.key(q.getString("type"),q.getString("stem"),if(opts==null)emptyArray() else (0 until opts.length()).map{opts.getString(it)}.toTypedArray())}
    fun family(q:JSONObject):String {
        val kp=q.optJSONArray("kp");val scope=listOf(q.optString("subject"),q.optInt("grade").toString(),q.optInt("semester").toString(),if(kp==null)"" else (0 until kp.length()).map{kp.getString(it)}.sorted().joinToString(",")).joinToString("|")
        return QuestionRotation.family(q.getString("type"),q.getString("stem"),scope,q.optString("rotationGroup"))
    }
    fun expand(base:List<JSONObject>):List<JSONObject> = base.flatMap{q->
        val group=family(q);val main=JSONObject(q.toString()).put("rotationGroup",group);val list=mutableListOf(main)
        q.optJSONObject("variant")?.let { v ->
            if (v.optString("stem").isNotBlank() && v.optJSONArray("options") != null) {
                val item = JSONObject(main.toString())
                item.remove("visual")
                item.remove("replaces")
                for (k in listOf("stem", "type", "options", "answer", "analysis", "replaces", "skillForm", "visual", "studyCapabilities")) {
                    if (v.has(k)) item.put(k, v.get(k))
                }
                item.put("id", q.getString("id") + "~study-v1").put("variantOf", q.getString("id"))
                list.add(item)
            }
        }
        list
    }.distinctBy{key(it)}
    fun history(
        ctx: Context,
        child: String,
        progress: JSONObject = Kv.readTv(Prefs.tv(ctx), child).getJSONObject("progress"),
        catalog: JSONObject = BankStore.catalog(ctx)
    ): List<QuestionRotation.Item> {
        val sp=Prefs.tv(ctx);val app=sp.getString(FamilyStore.key(child,Prefs.APP_KEY),null)?.let{JSONObject(it)};val done=app?.optJSONObject("done")
        fun item(q:JSONObject):QuestionRotation.Item{val id=q.getString("id");val p=progress.optJSONObject(id) ?: JSONObject();val d=done?.optJSONObject(id);val right=maxOf(p.optInt("right"),d?.optInt("r") ?: 0);val wrong=maxOf(p.optInt("wrong"),d?.optInt("w") ?: 0);return QuestionRotation.Item(id,key(q),family(q),maxOf(p.optInt("seen"),right+wrong),right,wrong,p.optLong("last"),q.optDouble("difficulty",3.0))}
        // Only resolve identities for practiced IDs. Hashing the entire bank on every TV click is unnecessary.
        val bank=catalog.getJSONArray("questions");val history=(0 until bank.length()).asSequence().map{bank.getJSONObject(it)}.filter{progress.has(it.getString("id"))||done?.has(it.getString("id"))==true}.map{item(it)}.toMutableList()
        for(id in progress.keys()){val p=progress.getJSONObject(id);if(p.has("contentKey"))history.add(QuestionRotation.Item(id,p.getString("contentKey"),p.optString("familyKey",p.getString("contentKey")),p.optInt("seen"),p.optInt("right"),p.optInt("wrong"),p.optLong("last"),3.0))}
        return history
    }
    data class SelectionSnapshot(val progress: JSONObject, val difficulty: Double, val now: Long)

    fun choose(ctx:Context,child:String,candidates:List<JSONObject>,count:Int,review:Boolean=false,history:List<QuestionRotation.Item> = history(ctx,child),excluded:List<JSONObject> = emptyList(),snapshot:SelectionSnapshot? = null):Pair<List<JSONObject>,String>{
        val progress=snapshot?.progress ?: Kv.readTv(Prefs.tv(ctx),child).getJSONObject("progress")
        val usedKeys=excluded.map{key(it)}.toSet();val usedFamilies=excluded.map{family(it)}.toSet()
        val eligible=candidates.filter{key(it) !in usedKeys&&family(it) !in usedFamilies}
        val items=eligible.map{q->val p=progress.optJSONObject(q.getString("id")) ?: JSONObject();QuestionRotation.Item(q.getString("id"),key(q),family(q),p.optInt("seen"),p.optInt("right"),p.optInt("wrong"),p.optLong("last"),q.optDouble("difficulty",3.0))}
        val difficulty = snapshot?.difficulty ?: Kv.readCfg(Prefs.tv(ctx), child)
            .getJSONObject("adaptive").optDouble("currentDifficulty", 3.0)
        val selected=QuestionRotation.select(items,history,count,snapshot?.now ?: System.currentTimeMillis(),difficulty,review)
        val byId=candidates.associateBy{it.getString("id")};val notice=when{selected.isEmpty()->"本课题目正在轮换休息，暂不重复刚练过的题。可以换个任务，或稍后再来。";selected.size<count->"本轮先练${selected.size}道不同题组的题，暂不重复近期题。";review->"间隔复习任务：换题检查，原题至少间隔24小时。";selected.any{it.seen>0}->"本轮包含已到间隔的复习题。";else->""}
        return selected.map{byId.getValue(it.id)} to notice
    }
    fun record(tv:JSONObject,q:JSONObject,at:Long,taskId:String,review:Boolean){
        val logs=tv.optJSONArray("rotationLog") ?: JSONArray();val old=(0 until logs.length()).map{logs.getJSONObject(it)}
        val k=key(q);if(old.any{it.optString("taskId")==taskId&&it.optString("key")==k})return
        val row=JSONObject().put("at",at).put("key",k).put("family",family(q)).put("taskId",taskId).put("review",review)
            .put("repeat",old.any{it.optString("key")==k&&at-it.optLong("at") in 0 until 7*QuestionRotation.DAY})
            .put("familyRepeat",old.any{it.optString("family")==family(q)&&at-it.optLong("at") in 0 until QuestionRotation.DAY})
        tv.put("rotationLog",JSONArray((old.filter{at-it.optLong("at")<=14*QuestionRotation.DAY}+row).takeLast(600)))
    }
    fun summary(ctx:Context,id:String):JSONObject{
        val p=Kv.readCfg(Prefs.tv(ctx),id).getJSONObject("profile");val bank=BankStore.catalog(ctx);val disabled=bank.getJSONArray("disabled").let{a->(0 until a.length()).map{a.getString(it)}.toSet()}
        fun strings(a:JSONArray)=(0 until a.length()).map{a.getString(it)}
        val candidates=StudyModel.rows(bank.getJSONArray("questions")).filter{q->q.getString("id") !in disabled&&q.getInt("grade")==p.getInt("grade")&&(p.getInt("semester")==0||q.getInt("semester")==p.getInt("semester"))&&q.getString("subject") in strings(p.getJSONArray("subjects"))&&q.getString("type") in strings(p.getJSONArray("types"))&&(p.getJSONArray("unitIds").length()==0||q.getString("unitId") in strings(p.getJSONArray("unitIds")))}.distinctBy{key(it)}
        val history=history(ctx,id);val seen=history.filter{it.seen>0}.map{it.key}.toSet();val tv=Kv.readTv(Prefs.tv(ctx),id);val log=tv.optJSONArray("rotationLog") ?: JSONArray();val now=System.currentTimeMillis();val rows=(0 until log.length()).map{log.getJSONObject(it)}.filter{now-it.optLong("at") in 0..7*QuestionRotation.DAY};val ordinary=rows.filter{!it.optBoolean("review")}
        return JSONObject().put("windowDays",7).put("sampleCount",rows.size).put("repeatCount",rows.count{it.optBoolean("repeat")}).put("familyRepeatCount",rows.count{it.optBoolean("familyRepeat")}).put("plannedReviewCount",rows.count{it.optBoolean("review")}).put("ordinaryCount",ordinary.size).put("ordinaryRepeatCount",ordinary.count{it.optBoolean("repeat")}).put("unseen",candidates.count{key(it) !in seen}).put("total",candidates.size).put("scope","当前规则范围的已发布原题；课程专属题和变式不计入余量").put("retainedLimit",600)
    }
}
