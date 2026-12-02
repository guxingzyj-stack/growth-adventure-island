package com.kids.quizgate

import android.content.SharedPreferences
import org.json.JSONObject

/** 计时页可能持有旧快照，学习阶段与选题结果只由原生任务控制器推进。 */
object LearningBridge {
    fun protect(sp: SharedPreferences, key: String, incoming: String): Boolean {
        if(FamilyStore.ids(sp).none { FamilyStore.key(it, Prefs.TV_KEY) == key }) return false
        val old = sp.getString(key, null)?.let { JSONObject(it) } ?: return false
        val task = old.optJSONObject("gateState")?.optJSONObject("pending") ?: return false
        val flow = task.optJSONObject("flow") ?: return false
        val over = JSONObject(incoming); val next = over.optJSONObject("gateState")?.optJSONObject("pending")
        old.optJSONArray("courseHistory")?.let{over.put("courseHistory",it)}
        if(flow.optString("stage") != "practice") return true // 不接受旧计时页覆盖学习计时或清空任务。
        if(next == null) { RewardStore.writeTv(sp, key, incoming); return true } // 无效完成也不能落入普通写入。
        if(next.optLong("createdAt") != task.optLong("createdAt")) return true
        next.put("flow", flow)
        val answers = next.optJSONObject("answers") ?: JSONObject(); val previous = task.optJSONObject("answers") ?: JSONObject()
        for(qid in previous.keys()) { val a = previous.getJSONObject(qid); if(a.optLong("last") >= (answers.optJSONObject(qid)?.optLong("last") ?: 0L)) answers.put(qid, a) }
        next.put("answers", answers).put("idx", maxOf(next.optInt("idx"), task.optInt("idx")))
        val ids = task.getJSONArray("questionIds"); val snapshots = task.optJSONObject("questionSnapshot") ?: JSONObject()
        val extra = next.optJSONArray("questionIds")
        if(extra != null) for(i in 0 until extra.length()) { val qid = extra.getString(i); if((0 until ids.length()).none { ids.getString(it) == qid } && (0 until flow.getJSONObject("course").getJSONArray("questionIds").length()).any { flow.getJSONObject("course").getJSONArray("questionIds").getString(it) == qid }) { val q = next.optJSONObject("questionSnapshot")?.optJSONObject(qid); if(q != null) { ids.put(qid); snapshots.put(qid, q) } } }
        next.put("questionIds", ids).put("questionSnapshot", snapshots)
        check(sp.edit().putString(key, over.toString()).commit())
        return true
    }
}
