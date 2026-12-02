package com.kids.quizgate

import org.json.JSONArray
import org.json.JSONObject

/** A rejected candidate never reaches the published pool. Answers are solved without the standard key. */
internal object PrimaryQuestionPolicy {
    fun key(q:JSONObject)=QuestionRotation.key("choice",q.getString("stem"),(0 until q.getJSONArray("options").length()).map{q.getJSONArray("options").getString(it)}.toTypedArray())
    fun validate(q:JSONObject,capabilities:Set<String>){
        require(q.optString("capability") in capabilities){"题目目标不在本课范围"}
        for(p in listOf(q,q.getJSONObject("variant"))){val opts=p.getJSONArray("options");require(p.getString("stem").length in 4..600&&!Regex("如图|下图|见图").containsMatchIn(p.getString("stem"))){"题目不能引用缺失图片"};require(opts.length() in 3..4);val a=(0 until opts.length()).map{opts.getString(it).trim()};require(a.all{it.isNotBlank()&&it.length<=160}&&a.distinct().size==a.size);require(p.getString("answer").length==1&&p.getString("answer")[0]-'A' in a.indices);require(p.getString("analysis").length in 4..1200)}
        require(key(q)!=key(q.getJSONObject("variant"))){"变式与原题相同"}
    }
    fun accept(candidates:List<JSONObject>,blind:JSONArray,review:JSONArray,caps:Set<String>):List<JSONObject>{
        require(blind.length()==candidates.size*2&&review.length()==candidates.size){"审核结果不完整"}
        fun rows(a:JSONArray)=(0 until a.length()).map{a.getJSONObject(it)}
        val solves=rows(blind);require(solves.map{it.getInt("index").toString()+it.getString("part")}.distinct().size==blind.length());val checks=rows(review);require(checks.map{it.getInt("index")}.distinct().size==candidates.size)
        val keys=mutableSetOf<String>();val accepted=candidates.filterIndexed{i,q->validate(q,caps);val r=checks.single{it.getInt("index")==i};val pass=r.optBoolean("pass")&&r.optBoolean("inScope")&&listOf("main","variant").all{part->val s=solves.single{it.getInt("index")==i&&it.getString("part")==part};val p=if(part=="main")q else q.getJSONObject("variant");s.has("ambiguous")&&!s.getBoolean("ambiguous")&&s.getString("answer")==p.getString("answer")};if(!pass)false else{val ks=listOf(key(q),key(q.getJSONObject("variant")));if(ks.any{it in keys})false else{keys.addAll(ks);true}}}
        require(accepted.map{QuestionRotation.family("choice",it.getString("stem"),"primary","")}.distinct().size>=8){"题组多样性不足，不能只换数字凑数"};require(accepted.size>=8){"通过审核的独立题型不足8道，请重新准备"};for(cap in caps)require(accepted.count{it.getString("capability")==cap}>=2){"本课核心目标覆盖不足"};return accepted
    }
}
