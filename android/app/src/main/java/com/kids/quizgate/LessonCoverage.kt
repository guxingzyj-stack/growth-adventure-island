package com.kids.quizgate

import org.json.JSONArray
import org.json.JSONObject

/** An edited question must not inherit the accepted original's skill certification by ID alone. */
internal object LessonCoverage {
    fun capabilities(q:JSONObject,mapping:JSONObject?,part:String):JSONArray {
        if(mapping==null)return JSONArray()
        val a=q.optJSONArray("options") ?: JSONArray()
        val key=QuestionRotation.key(q.getString("type"),q.getString("stem"),(0 until a.length()).map{a.getString(it)}.toTypedArray())
        return if(mapping.optString(part+"Key")==key&&mapping.optString(part+"Answer")==q.optString("answer"))mapping.optJSONArray(part) ?: JSONArray()else JSONArray()
    }
}
