package com.kids.quizgate

import android.content.Context
import org.json.JSONObject
import java.util.UUID

/** 前台题目求助，网络工作在后台线程；不写答案、积分或观看规则。 */
object Tutor {
    private val jobs = LinkedHashMap<String, JSONObject>()
    private var busy = false

    internal fun context(ctx: Context, childId: String, qid: String): Pair<JSONObject, JSONObject?> {
        val sp = Prefs.tv(ctx)
        require(FamilyStore.activeId(sp) == childId) { "孩子已切换，请重新召唤精灵" }
        require(Kv.readCfg(sp, childId).getJSONObject("gate").optBoolean("tutorEnabled", true)) { "家长已关闭精灵讲题" }
        val pending = Kv.readTv(sp, childId).getJSONObject("gateState").optJSONObject("pending")
            ?: throw IllegalArgumentException("请在学习或答题时召唤精灵")
        val flow = pending.optJSONObject("flow")
        if (qid.startsWith("lesson:")) {
            require(flow != null && flow.optString("stage") == "learning" && qid == "lesson:${flow.optString("id")}:video") { "课程已切换，请重新召唤精灵" }
            val course=flow.getJSONObject("course")
            val lesson=JSONObject().put("courseTitle",course.getString("title")).put("objectives",course.getJSONArray("objectives")).put("contextSource","course-metadata")
            return Pair(JSONObject().put("id",qid).put("type","learning").put("grade",course.getInt("grade")).put("subject",course.getString("subject")).put("kp",course.getJSONArray("kpIds")).put("stem",course.getString("title")).put("lesson",lesson),null)

        }
        require(flow == null || flow.optString("stage") in listOf("practice","studyQuiz")) { "当前在学习，请结合当前课程提问" }
        require(pending.getJSONArray("questionIds").optString(pending.optInt("idx")) == qid) { "题目已切换" }
        val q = pending.optJSONObject("questionSnapshot")?.optJSONObject(qid)
            ?: run { val all = BankStore.catalog(ctx).getJSONArray("questions"); (0 until all.length()).map { all.getJSONObject(it) }.firstOrNull { it.optString("id") == qid } }
            ?: throw IllegalArgumentException("这道题暂时没有讲解资料")
        return Pair(q, pending.optJSONObject("answers")?.optJSONObject(qid))
    }

    private fun local(q: JSONObject, answer: JSONObject?, mode: String): JSONObject {
        val text = if (q.optString("type") == "learning") "你正在学习《"+q.getJSONObject("lesson").getString("courseTitle")+"》。请把不明白的内容或视频里的例子告诉我，我们一起想一想。"
        else if (answer != null && mode in listOf("explain", "followup"))
            q.optString("analysis").ifBlank { "先对照题目中的条件，逐步检查自己的做法；这道题还没有详细解析，可以请家长一起看看。" }
        else if (mode == "meaning") "先读一遍：" + q.optString("stem") + "\n想一想：题目告诉了你什么？最后要找什么？"
        else "先找出题目给出的条件，再看它要你解决什么。留意数字、单位和关键词，试着把第一步说出来。"
        return JSONObject().put("text", text.take(600)).put("source", "local")
            .put("notice", "智能讲解暂时不可用，先看本地学习提示").put("answered", answer != null)
    }

    @Synchronized fun start(ctx: Context, raw: String): String = try {
        require(!busy) { "精灵还在思考，请稍等" }
        val input = JSONObject(raw)
        val childId = input.getString("childId"); val qid = input.getString("questionId")
        val mode = input.getString("mode")
        require(mode in listOf("meaning", "hint", "explain", "followup")) { "求助方式无效" }
        require(input.optString("message").length <= 160) { "追问不能超过160字" }
        val (q, answer) = context(ctx, childId, qid)
        AdaptiveStudy.markHelp(ctx,childId,qid)
        require(mode != "explain" || answer != null) { "先试着作答，再看完整思路" }
        val id = UUID.randomUUID().toString()
        jobs.clear(); jobs[id] = JSONObject().put("state", "thinking"); busy = true
        val started=android.os.SystemClock.elapsedRealtime()
        LocalAI.invoke(ctx, "tutor", input) { reply ->
            val result = if (reply.has("error")) local(q, answer, mode) else reply
            val elapsed=android.os.SystemClock.elapsedRealtime()-started;result.put("elapsedMs",elapsed);android.util.Log.i("KBVoicePerf","tutor_reply_ms="+elapsed)
            synchronized(this) {
                // 家长关闭或切换题目后，旧结果不再交给当前页面。
                jobs[id] = try { context(ctx, childId, qid); result.put("state", "done") }
                catch(e: Exception) { JSONObject().put("state", "error").put("error", e.message) }
                busy = false
            }
        }
        JSONObject().put("id", id).toString()
    } catch(e: Exception) { JSONObject().put("error", e.message ?: "暂时无法召唤精灵").toString() }

    @Synchronized fun poll(id: String): String = (jobs[id] ?: JSONObject().put("state", "error").put("error", "求助已结束，请重新召唤")).toString()
    fun enabled(ctx: Context): Boolean = Kv.readCfg(Prefs.tv(ctx), FamilyStore.activeId(Prefs.tv(ctx)))
        .getJSONObject("gate").optBoolean("tutorEnabled", true)
}
