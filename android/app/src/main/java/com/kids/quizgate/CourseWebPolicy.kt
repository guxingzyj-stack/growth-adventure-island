package com.kids.quizgate

import android.net.Uri

/** 官网与登录共用会话；只有当前课的实际播放计时。 */
object CourseWebPolicy {
    const val FIRST_LESSON = "https://basic.smartedu.cn/syncClassroom/classActivity?activityId=87a8b820-1919-ddb5-0251-a7a4dd8fcba9&chapterId=384f2b20-581a-4e31-8d3d-d62e8a8f7293&teachingmaterialId=f547036d-8c1a-4dca-b8ef-b148a180bac8&fromPrepare=0"
    // 来自官网公开登录配置；state 仅包含公开的课程返回地址，不包含凭据。
    fun loginUrl(returnUrl: String): String = Uri.parse("https://auth.smartedu.cn/uias/app/view").buildUpon()
        .appendQueryParameter("client_id", "O9b107EvSr98frNb48oI98KVr4Q17NrR")
        .appendQueryParameter("state", android.util.Base64.encodeToString(returnUrl.toByteArray(Charsets.UTF_8), android.util.Base64.NO_WRAP))
        .appendQueryParameter("mtln", "1").build().toString()
    fun registerUrl(returnUrl: String): String = Uri.parse("https://www.smartedu.cn/register").buildUpon()
        .appendQueryParameter("__client_id", "O9b107EvSr98frNb48oI98KVr4Q17NrR")
        .appendQueryParameter("state", android.util.Base64.encodeToString(returnUrl.toByteArray(Charsets.UTF_8), android.util.Base64.NO_WRAP))
        .build().toString()
    fun official(uri: Uri): Boolean = uri.scheme == "https" &&
        (uri.host == "smartedu.cn" || uri.host?.endsWith(".smartedu.cn") == true) && uri.userInfo == null && uri.port in listOf(-1, 443)
    fun allowed(next: Uri, original: Uri): Boolean = if (official(original)) official(next)
        else if(LearningSources.allowed(original))LearningSources.sameProvider(next,original)
        else next.scheme == "https" && next.host == "www.tjyun.com" && next.host == original.host && next.path == original.path && next.userInfo == null && next.port in listOf(-1, 443)
    /** Use the three identifiers together. A shared title or chapter is insufficient. */
    internal fun lessonId(uri: Uri): String? {
        if (!official(uri) || uri.host != "basic.smartedu.cn" || uri.path != "/syncClassroom/classActivity") return null
        val keys = listOf("teachingmaterialId", "activityId", "chapterId")
        val ids = keys.map { uri.getQueryParameters(it).singleOrNull() ?: return null }
        if (ids.any { !uuid.matches(it) }) return null
        return "official:" + ids.joinToString(":")
    }

    private val uuid = Regex("[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}")

    internal fun matchesLesson(course: org.json.JSONObject): Boolean {
        val id = course.optString("officialCourseId").ifBlank { course.optString("id") }
        if (!id.startsWith("official:")) return true
        val url = course.optJSONObject("webResource")?.optString("url") ?: return false
        return lessonId(Uri.parse(url)) == id
    }

    fun sameLesson(current: Uri, original: Uri): Boolean {
        if (!allowed(current, original) || current.host != original.host || current.path != original.path) return false
        if (!official(original)) return true
        val id = lessonId(original) ?: return false
        return id == lessonId(current)
    }
}
