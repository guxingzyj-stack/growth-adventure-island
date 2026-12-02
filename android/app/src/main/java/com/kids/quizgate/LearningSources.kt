package com.kids.quizgate
import android.content.Context
import android.net.Uri
import org.json.JSONObject

object LearningSources {
    private val groups=listOf(listOf("pep.com.cn"),listOf("centv.cn","cetv.cn"),listOf("cctv.com","cctv.cn"))
    private fun group(uri:Uri):List<String>?{if(uri.scheme!="https"||uri.userInfo!=null||uri.port !in listOf(-1,443))return null;val host=uri.host?.lowercase(java.util.Locale.ROOT) ?: return null;return groups.firstOrNull{g->g.any{host==it||host.endsWith(".$it")}}}
    fun allowed(uri:Uri)=group(uri)!=null
    fun sameProvider(next:Uri,original:Uri)=group(original)?.let{g->val host=next.host?.lowercase(java.util.Locale.ROOT) ?: "";next.scheme=="https"&&next.userInfo==null&&next.port in listOf(-1,443)&&g.any{host==it||host.endsWith(".$it")}} ?: false
    fun source(ctx:Context,id:String):JSONObject {val rows=JSONObject(ctx.assets.open("www/data/learning-sources.json").bufferedReader().use{it.readText()}).getJSONArray("sources");return (0 until rows.length()).map{rows.getJSONObject(it)}.firstOrNull{it.getString("id")==id} ?: throw IllegalArgumentException("资料来源不存在")}
}
