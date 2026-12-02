package com.kids.quizgate

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** A small index and at most four book files in memory. No global question expansion. */
internal object PrimaryCourses {
    private var index:List<JSONObject>?=null
    private val cache=object:LinkedHashMap<String,List<JSONObject>>(4,.75f,true){override fun removeEldestEntry(e:MutableMap.MutableEntry<String,List<JSONObject>>?)=size>4}
    fun books(ctx:Context):List<JSONObject> = synchronized(this){index ?: StudyModel.rows(JSONObject(ctx.assets.open("www/data/curricula/primary-index.json").bufferedReader().use{it.readText()}).getJSONArray("books")).also{index=it}}
    fun fits(b:JSONObject,p:JSONObject):Boolean {val grades=b.getJSONArray("profileGrades");return (0 until grades.length()).any{grades.getInt(it)==p.getInt("grade")}&&(p.getInt("semester")==0||b.getInt("semester")==0||b.getInt("semester")==p.getInt("semester"))&&(0 until p.getJSONArray("subjects").length()).any{p.getJSONArray("subjects").getString(it)==b.getString("subject")}}
    fun registered(ctx:Context,book:String)=books(ctx).firstOrNull{it.getString("bookId")==book&&!it.optBoolean("handledByCurated")&&it.optInt("sourceLessons")>0}
    @Synchronized private fun raw(ctx:Context,book:String):List<JSONObject>{val b=registered(ctx,book) ?: return emptyList();return cache[book] ?: StudyModel.rows(JSONObject(ctx.assets.open("www/"+b.getString("courseFile")).bufferedReader().use{it.readText()}).getJSONArray("courses")).filter(CourseWebPolicy::matchesLesson).also{cache[book]=it}}
    fun rows(ctx:Context,book:String,grade:Int):List<JSONObject> = raw(ctx,book).filter{c->val a=c.getJSONArray("profileGrades");(0 until a.length()).any{a.getInt(it)==grade}}.map{c->val q=JSONObject(c.toString()).put("grade",grade);q.put("kpIds",JSONArray(listOf(c.getJSONArray("kpIds").getString(0)+":g"+grade+":"+c.getString("sourceDigest").take(12))));PrimaryPractice.enrich(ctx,q)}
    fun find(ctx:Context,id:String,grade:Int?=null):JSONObject?{val m=Regex("^official:([a-fA-F0-9-]{36}):([a-fA-F0-9-]{36}):([a-fA-F0-9-]{36})$").matchEntire(id) ?: return null;val b=registered(ctx,m.groupValues[1]) ?: return null;val g=grade?.takeIf{it>0} ?: b.getJSONArray("profileGrades").getInt(0);return rows(ctx,b.getString("bookId"),g).firstOrNull{it.getString("id")==id}}
    fun selected(ctx:Context,p:JSONObject,learning:JSONObject):List<JSONObject>{val a=learning.optJSONArray("bookIds") ?: JSONArray();return (0 until a.length()).mapNotNull{registered(ctx,a.getString(it))}.filter{b->fits(b,JSONObject(p.toString()).put("subjects",JSONArray(listOf(b.getString("subject")))))}.flatMap{rows(ctx,it.getString("bookId"),p.getInt("grade"))}}
}
