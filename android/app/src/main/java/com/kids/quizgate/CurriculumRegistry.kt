package com.kids.quizgate

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Only explicitly accepted lesson-alignment packs may participate in automatic planning. */
internal object CurriculumRegistry {
    private var cache:List<JSONObject>?=null
    private fun rows(a:JSONArray)=(0 until a.length()).map{a.getJSONObject(it)}
    private fun bundled(ctx:Context)=cache ?: rows(JSONObject(ctx.assets.open("www/data/curricula/index.json").bufferedReader().use{it.readText()}).getJSONArray("ready")).also{cache=it}
    fun ready(ctx:Context)=bundled(ctx)+PrimaryCourses.books(ctx).filter{!it.optBoolean("handledByCurated")&&it.optInt("sourceLessons")>0}
    fun fits(pack:JSONObject,p:JSONObject):Boolean=if(pack.has("profileGrades"))PrimaryCourses.fits(pack,p)else pack.getInt("grade")==p.getInt("grade")&&(p.getInt("semester")==0||pack.getInt("semester")==p.getInt("semester"))&&(0 until p.getJSONArray("subjects").length()).any{p.getJSONArray("subjects").getString(it)==pack.getString("subject")}
    fun courses(ctx:Context):List<JSONObject>{val ids=ready(ctx).map{it.getString("id")}.toSet();return rows(LearningTasks.courses(ctx)).filter{it.optString("curriculumId") in ids}.sortedWith(compareBy({it.optString("curriculumId")},{it.optInt("order")}))}
}
