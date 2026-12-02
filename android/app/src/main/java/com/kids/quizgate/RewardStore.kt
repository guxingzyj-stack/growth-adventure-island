package com.kids.quizgate

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/** 家庭奖励唯一账本。与答题完成在同一 SharedPreferences 事务提交。 */
object RewardStore {
    const val KEY = "kb_rewards_v1"
    private fun array(a: JSONArray) = (0 until a.length()).map { a.getJSONObject(it) }
    private fun date(at: Long): String = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).apply { timeZone = TimeZone.getTimeZone("Asia/Shanghai") }.format(at)
    private fun week(at: Long): String { val c = Calendar.getInstance(TimeZone.getTimeZone("Asia/Shanghai")); c.timeInMillis = at; c.add(Calendar.DATE, -((c.get(Calendar.DAY_OF_WEEK) + 5) % 7)); return date(c.timeInMillis) }
    private fun read(sp: SharedPreferences): JSONObject = (sp.getString(KEY, null)?.let { JSONObject(it) } ?: JSONObject()
        .put("revision", 1).put("children", JSONObject()).put("requests", JSONArray()).put("events", JSONArray())
        .put("policy", JSONObject().put("practice", 10).put("review", 5).put("goal", 5).put("dailyMinutes", 20))
        .put("catalog", JSONArray().put(JSONObject().put("id", "time-10").put("title", "额外观看10分钟").put("type", "time").put("cost", 50).put("minutes", 10).put("enabled", true)))).also { data ->
            val p = data.getJSONObject("policy")
            for ((key, value) in listOf("learn" to 10, "flowPractice" to 15, "combo" to 5)) if(!p.has(key)) p.put(key, value)
        }
    private fun child(data: JSONObject, id: String): JSONObject {
        val children = data.getJSONObject("children")
        if (!children.has(id)) children.put(id, JSONObject().put("xp", 0).put("coins", 0).put("days", JSONObject()).put("lastTask", 0).put("cycleSeconds", 0))
        return children.getJSONObject(id)
    }
    private fun event(d: JSONObject, who: String, text: String, id: String, at: Long = System.currentTimeMillis()) {
        val old = d.getJSONArray("events"); val a = JSONArray(); for (i in maxOf(0, old.length() - 99) until old.length()) a.put(old.get(i))
        a.put(JSONObject().put("at", at).put("actor", who).put("text", text).put("childId", id)); d.put("events", a)
    }
    private fun commit(sp: SharedPreferences, d: JSONObject) { d.put("revision", d.getInt("revision") + 1); check(sp.edit().putString(KEY, d.toString()).commit()) { "奖励保存失败，请刷新核对" } }
    fun bonus(sp: SharedPreferences, id: String): Int = synchronized(Kv) { read(sp).getJSONObject("children").optJSONObject(id)?.optInt("cycleSeconds") ?: 0 }
    fun snapshot(sp: SharedPreferences): JSONObject = synchronized(Kv) {
        val d = read(sp); val today = date(System.currentTimeMillis()); val monday = week(System.currentTimeMillis())
        val rows = JSONArray()
        for (f in FamilyStore.children(sp)) {
            val id = f.getString("id"); val c = child(d, id); val days = c.getJSONObject("days"); var stars = 0; var streak = 0; var activeDays=0
            for (key in days.keys()) if (key >= monday && key <= today) { val value=days.getJSONObject(key).optInt("stars");stars+=value;if(value>0)activeDays++ }
            val cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Shanghai")); if (!days.has(today)) cal.add(Calendar.DATE, -1)
            while (streak < 3660 && (days.optJSONObject(date(cal.timeInMillis))?.optInt("stars") ?: 0) > 0) { streak++; cal.add(Calendar.DATE, -1) }
            val xp = c.optInt("xp"); var level = 1; var base = 0; var needed = 30
            while (xp - base >= needed && level < 100) { base += needed; level++; needed = 30 + (level - 1) * 20 }
            val title = when { level < 5 -> "学习新手"; level < 10 -> "知识探索者"; level < 20 -> "闯关达人"; level < 30 -> "知识骑士"; else -> "学习大师" }
            rows.put(JSONObject().put("id", id).put("name", f.getString("name")).put("archived", f.optBoolean("archived")).put("enabled", f.optBoolean("enabled", true))
                .put("xp", xp).put("coins", c.optInt("coins")).put("level", level).put("title", title).put("levelXp", xp - base).put("nextXp", needed)
                .put("activeDays",activeDays).put("weekDays",((Calendar.getInstance(TimeZone.getTimeZone("Asia/Shanghai")).get(Calendar.DAY_OF_WEEK)+5)%7)+1).put("stars", stars).put("streak", streak).put("today", days.optJSONObject(today) ?: JSONObject()).put("bonusSeconds", c.optInt("cycleSeconds"))
                .put("lastAward", c.optJSONObject("lastAward") ?: JSONObject()).put("avatar", f.optString("avatar", "explorer-boy")).put("badges", c.optJSONArray("badges") ?: JSONArray()))
        }
        d.put("children", rows).put("week", monday).put("today", today)
    }
    /** 只接受原生存储中尚存在且所有题均已处理的任务，不依据网页上报的积分。 */
    fun writeTv(sp: SharedPreferences, key: String, incoming: String): Boolean = synchronized(Kv) {
        val id = FamilyStore.ids(sp).find { FamilyStore.key(it, Prefs.TV_KEY) == key } ?: return@synchronized false
        val old = sp.getString(key, null)?.let { JSONObject(it) }; val over = JSONObject(incoming)
        val incomingTask = over.optJSONObject("gateState")?.optJSONObject("pending")
        // 脑子与题页并发时，已结算任务的旧页面快照不能把任务重新写回来。
        if (incomingTask != null && incomingTask.optLong("createdAt") <= (read(sp).getJSONObject("children").optJSONObject(id)?.optLong("lastTask") ?: 0L)) return@synchronized true
        val task = old?.optJSONObject("gateState")?.optJSONObject("pending")
        if (task == null || over.optJSONObject("gateState")?.optJSONObject("pending") != null) return@synchronized false
        val ids = task.optJSONArray("questionIds") ?: return@synchronized false
        val answers = task.optJSONObject("answers") ?: return@synchronized false
        if (ids.length() == 0 || (0 until ids.length()).any { !answers.has(ids.getString(it)) }) return@synchronized false
        val correctRequired = Kv.readCfg(sp, id).getJSONObject("gate").optBoolean("requireCorrect", true)
        if (correctRequired && (0 until ids.length()).any { val a = answers.getJSONObject(ids.getString(it)); a.opt("right") != true && a.optString("right") != "partial" && !a.optBoolean("explained") }) return@synchronized false
        if(task.optJSONObject("flow")?.optString("stage") == "practice") {
            val flow=task.getJSONObject("flow")
            if(flow.optInt("videoSeconds")>0&&!flow.optBoolean("learningDone")){
                val today=date(System.currentTimeMillis());val daily=over.getJSONObject("daily")
                val rec=daily.optJSONObject(today) ?: JSONObject().also{daily.put(today,it)}
                rec.put("learningSeconds",rec.optInt("learningSeconds")+flow.optInt("videoSeconds"))
            }
            settleFlow(sp, id, task, over, false, true, true)
            return@synchronized true
        }
        val d = read(sp); val c = child(d, id); val stamp = task.optLong("createdAt"); if (stamp <= c.optLong("lastTask")) return@synchronized false
        val now = System.currentTimeMillis(); val today = date(now); val days = c.getJSONObject("days"); val day = days.optJSONObject(today) ?: JSONObject().put("stars", 0).put("earned", 0).put("minutes", 0)
        val policy = d.getJSONObject("policy"); var award = 0
        val kind = if (task.optString("rewardKind") == "review") "review" else "practice"
        if (!day.optBoolean(kind)) { award += policy.getInt(kind); day.put(kind, true).put("stars", day.optInt("stars") + 1) }
        if (day.optBoolean("practice") && day.optBoolean("review") && !day.optBoolean("goal") && !day.optBoolean("flowModeUsed")) { award += policy.getInt("goal"); day.put("goal", true).put("stars", day.optInt("stars") + 1) }
        day.put("earned", day.optInt("earned") + award); days.put(today, day)
        val medals = c.optJSONArray("badges") ?: JSONArray()
        val owned = (0 until medals.length()).map { medals.getString(it) }.toMutableSet()
        if (owned.add("启程徽章")) medals.put("启程徽章")
        if (kind == "review" && owned.add("复习达人")) medals.put("复习达人")
        val cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Shanghai")); var streak = 0
        while (streak < 3 && (days.optJSONObject(date(cal.timeInMillis))?.optInt("stars") ?: 0) > 0) { streak++; cal.add(Calendar.DATE, -1) }
        if(streak >= 3 && owned.add("坚持之星")) medals.put("坚持之星")
        c.put("badges", medals)
        c.put("xp", c.optInt("xp") + award).put("coins", c.optInt("coins") + award).put("lastTask", stamp)
            .put("lastAward", JSONObject().put("task", stamp).put("points", award).put("at", now)).put("cycleSeconds", 0)
        for (r in array(d.getJSONArray("requests"))) if (r.getString("childId") == id && r.optString("status") == "applied") r.put("status", "used").put("usedAt", now)
        for (r in array(d.getJSONArray("requests"))) if (r.getString("childId") == id && r.optString("status") == "approved" && r.optString("type") == "time") {
            val n = r.getInt("minutes"); if (day.optInt("minutes") + n <= policy.getInt("dailyMinutes")) {
                r.put("status", "applied").put("appliedAt", now); day.put("minutes", day.optInt("minutes") + n); c.put("cycleSeconds", c.optInt("cycleSeconds") + n * 60)
            }
        }
        event(d, "练习结算", if (award > 0) "获得 $award 经验及积分" else "本日此类练习已领奖，记录继续保存", id, now)
        d.put("revision", d.getInt("revision") + 1)
        check(sp.edit().putString(key, incoming).putString(KEY, d.toString()).commit()) { "练习结算保存失败" }; true
    }
    /** 学习和对应题目共用每日阶段标志，切换模式或分两次完成不会重复领奖。 */
    private fun settleFlow(sp: SharedPreferences, id: String, task: JSONObject, tv: JSONObject, learned: Boolean, practiced: Boolean, final: Boolean, studyState:JSONObject?=null) {
        val d = read(sp); val c = child(d, id); val flow = task.getJSONObject("flow"); val stamp = task.getLong("createdAt")
        val dayKey = date(stamp); val days = c.getJSONObject("days"); val day = days.optJSONObject(dayKey) ?: JSONObject().put("stars", 0).put("earned", 0).put("minutes", 0)
        val policy = d.getJSONObject("policy"); val courseId = flow.getJSONObject("course").getString("id"); var award = 0
        if(practiced){
            val history=tv.optJSONArray("courseHistory") ?: JSONArray();val rows=(0 until history.length()).map{history.getJSONObject(it)}.toMutableList();var record=rows.firstOrNull{it.optString("taskId")==flow.getString("id")}
            if(record==null){record=JSONObject().put("taskId",flow.getString("id")).put("courseId",courseId).put("title",flow.getJSONObject("course").getString("title")).put("mode",flow.getString("mode")).put("learningSeconds",flow.optInt("learningSeconds")).put("videoSeconds",flow.optInt("videoSeconds")).put("completedAt",System.currentTimeMillis());rows.add(record)}
            val answers=task.optJSONObject("answers") ?: JSONObject();requireNotNull(record).put("practiceCompletedAt",System.currentTimeMillis()).put("questions",task.getJSONArray("questionIds").length()).put("right",answers.keys().asSequence().count{answers.getJSONObject(it).optBoolean("right")});tv.put("courseHistory",JSONArray(rows.takeLast(100)))
        }
        day.put("flowModeUsed", true)
        val breakdown = JSONObject().put("learn", 0).put("practice", 0).put("combo", 0)
        fun courseList(key: String): JSONArray = day.optJSONArray(key) ?: JSONArray().also { day.put(key, it) }
        fun remember(a: JSONArray) { if((0 until a.length()).none { a.getString(it) == courseId }) a.put(courseId) }
        val learns = courseList("learnedCourses"); val practices = courseList("practicedCourses")
        if(learned) { remember(learns); if(!day.optBoolean("learn")) { val n = policy.getInt("learn"); award += n; breakdown.put("learn", n); day.put("learn", true) } }
        if(practiced) { remember(practices); if(!day.optBoolean("practice")) { val n = policy.getInt("flowPractice"); award += n; breakdown.put("practice", n); day.put("practice", true) } }
        if(!day.optBoolean("flowGoalStar")) { day.put("flowGoalStar", true).put("stars", day.optInt("stars") + 1) }
        if(!day.optBoolean("goal") && (0 until learns.length()).any { i -> (0 until practices.length()).any { j -> learns.getString(i) == practices.getString(j) } }) {
            val n = policy.getInt("combo"); award += n; breakdown.put("combo", n); day.put("goal", true)
        }
        day.put("earned", day.optInt("earned") + award); days.put(dayKey, day)
        c.put("xp", c.optInt("xp") + award).put("coins", c.optInt("coins") + award).put("lastAward", JSONObject().put("task", stamp).put("points", award).put("breakdown", breakdown).put("mode", flow.getString("mode")).put("at", System.currentTimeMillis()))
        val badges = c.optJSONArray("badges") ?: JSONArray(); if((0 until badges.length()).none { badges.getString(it) == "启程徽章" }) badges.put("启程徽章"); c.put("badges", badges)
        val gs = tv.getJSONObject("gateState")
        if(final) {
            c.put("lastTask", stamp).put("cycleSeconds", 0)
            gs.put("pending", JSONObject.NULL).put("accumulatedSec", 0).put("lastTickAt", System.currentTimeMillis()).put("force", false).put("pendingDue", false)
            val today = date(System.currentTimeMillis()); val currentDay = days.optJSONObject(today) ?: JSONObject().put("stars", 0).put("earned", 0).put("minutes", 0).also { days.put(today, it) }
            for(r in array(d.getJSONArray("requests"))) if(r.getString("childId") == id && r.optString("status") == "applied") r.put("status", "used").put("usedAt", System.currentTimeMillis())
            for(r in array(d.getJSONArray("requests"))) if(r.getString("childId") == id && r.optString("status") == "approved" && r.getString("type") == "time") { val n = r.getInt("minutes"); if(currentDay.optInt("minutes") + n <= policy.getInt("dailyMinutes")) { r.put("status", "applied").put("appliedAt", System.currentTimeMillis()); currentDay.put("minutes", currentDay.optInt("minutes") + n); c.put("cycleSeconds", c.optInt("cycleSeconds") + n * 60) } }
        }
        event(d, "冒险结算", "获得 $award 经验及积分", id)
        d.put("revision", d.getInt("revision") + 1)
        val edit=sp.edit().putString(KEY,d.toString()).putString(FamilyStore.key(id,Prefs.TV_KEY),tv.toString())
        if(studyState!=null){val scope=studyState.getJSONObject("children").getJSONObject(id).getJSONObject("scopes").getJSONObject(flow.getString("studyScope"));scope.getJSONObject("lastReport").put("points",award);array(scope.getJSONArray("history")).firstOrNull{it.optString("taskId")==flow.getString("id")}?.put("points",award);edit.putString("adaptive_study_v1",studyState.toString())}
        check(edit.commit()) { "学习结算保存失败" }
    }
    fun recordStudyTime(tv:JSONObject,task:JSONObject){
        val f=task.getJSONObject("flow");val daily=tv.getJSONObject("daily");val key=date(System.currentTimeMillis());val rec=daily.optJSONObject(key) ?: JSONObject().also{daily.put(key,it)}
        rec.put("seconds",rec.optInt("seconds")+f.optDouble("studyActiveSeconds").toInt()).put("learningSeconds",rec.optInt("learningSeconds")+f.optInt("videoSeconds"))
        if(f.optBoolean("learningDone")||(f.has("targetSeconds")&&f.optInt("videoSeconds")>=f.getInt("targetSeconds")))rec.put("lessons",rec.optInt("lessons")+1)
    }
    fun completeStudy(sp:SharedPreferences,id:String,task:JSONObject,tv:JSONObject,learned:Boolean,practiced:Boolean,studyState:JSONObject)=synchronized(Kv){
        val current=Kv.readTv(sp,id).getJSONObject("gateState").optJSONObject("pending")
        require(current?.optJSONObject("flow")?.optString("id")==task.getJSONObject("flow").getString("id")){"当前任务已结束"}
        if(learned&&!practiced){val f=task.getJSONObject("flow");val c=f.getJSONObject("course");val history=tv.optJSONArray("courseHistory") ?: JSONArray();val entries=array(history).filter{it.optString("taskId")!=f.getString("id")}.takeLast(99);tv.put("courseHistory",JSONArray(entries+JSONObject().put("taskId",f.getString("id")).put("courseId",c.getString("id")).put("title",c.getString("title")).put("mode",f.getString("mode")).put("videoSeconds",f.optInt("videoSeconds")).put("learningSeconds",f.optInt("videoSeconds")).put("completedAt",System.currentTimeMillis())))}
        recordStudyTime(tv,task)
        settleFlow(sp,id,task,tv,learned,practiced,true,studyState)
    }
    fun completeLearning(sp: SharedPreferences, id: String, task: JSONObject, tv: JSONObject, final: Boolean) = synchronized(Kv) {
        val flow=task.getJSONObject("flow");val course=flow.getJSONObject("course");val previous=tv.optJSONArray("courseHistory") ?: JSONArray()
        val entries=(0 until previous.length()).map{previous.getJSONObject(it)}.filter{it.optString("taskId")!=flow.getString("id")}.takeLast(99)
        tv.put("courseHistory",JSONArray(entries+JSONObject().put("taskId",flow.getString("id")).put("courseId",course.getString("id")).put("title",course.getString("title")).put("mode",flow.getString("mode")).put("videoSeconds",flow.optInt("videoSeconds")).put("learningSeconds",flow.optInt("learningSeconds")).put("completedAt",System.currentTimeMillis())))
        val now = date(System.currentTimeMillis()); val daily = tv.getJSONObject("daily"); val rec = daily.optJSONObject(now) ?: JSONObject().also { daily.put(now, it) }
        rec.put("learningSeconds", rec.optInt("learningSeconds") + task.getJSONObject("flow").optInt("learningSeconds")).put("lessons", rec.optInt("lessons") + 1)
        settleFlow(sp, id, task, tv, true, false, final)
    }
    fun request(sp: SharedPreferences, childId: String, rewardId: String): JSONObject = synchronized(Kv) {
        val f = FamilyStore.child(sp, childId); require(!f.optBoolean("archived") && f.optBoolean("enabled", true)) { "孩子身份已停用" }
        val d = read(sp); val reward = array(d.getJSONArray("catalog")).find { it.getString("id") == rewardId && it.optBoolean("enabled") } ?: error("奖励已停用，请刷新")
        val c = child(d, childId); require(c.optInt("coins") >= reward.getInt("cost")) { "积分还不够，完成学习后再来" }
        val all = d.getJSONArray("requests"); require(array(all).count { it.optString("status") == "pending" } < 16) { "请家长先处理已有申请" }
        require(array(all).none { it.getString("childId") == childId && it.optString("rewardId") == rewardId && it.optString("status") in listOf("pending", "approved", "applied") }) { "已有这项奖励的申请或待使用奖励" }
        val r = JSONObject(reward.toString()).put("id", UUID.randomUUID().toString()).put("rewardId", rewardId).put("childId", childId).put("status", "pending").put("at", System.currentTimeMillis())
        all.put(r); event(d, f.getString("name"), "申请兑换：" + reward.getString("title"), childId); commit(sp, d); snapshot(sp)
    }
    fun update(ctx: Context, body: JSONObject, actor: JSONObject): JSONObject = synchronized(Kv) {
        val sp = Prefs.tv(ctx); val d = read(sp); require(actor.getString("role") != "viewer") { "只读家长不能处理奖励" }
        if (body.optInt("expectedRevision", -1) != d.getInt("revision")) throw ParentSettings.Conflict("奖励已被其他家长处理，请刷新核对")
        val action = body.getString("action"); val who = actor.getString("name"); var id = body.optString("childId")
        when (action) {
            "request" -> return@synchronized request(sp, id, body.getString("rewardId"))
            "practice", "review" -> {
                val f = FamilyStore.child(sp, id); require(!f.optBoolean("archived") && f.optBoolean("enabled", true)) { "孩子身份已停用" }
                require(!FamilyStore.hasWork(sp, id)) { "请先完成当前练习" }
                val cfg = Kv.readCfg(sp, id); val at = System.currentTimeMillis(); cfg.getJSONObject("signal").put("forceAt", at)
                if (action == "review") cfg.getJSONObject("signal").put("reviewAt", at)
                check(sp.edit().putString(FamilyStore.key(id, Prefs.CFG_KEY), cfg.toString()).commit())
            }
            "policy" -> {
                require(actor.getString("role") == "owner") { "只有主管理员可设置奖励规则" }
                val p = body.getJSONObject("policy"); val out = JSONObject(d.getJSONObject("policy").toString())
                for (k in listOf("practice", "review", "goal", "dailyMinutes")) { val n = p.getInt(k); require(n in 0..if(k == "dailyMinutes") 60 else 100) { "奖励规则超出范围" }; out.put(k, n) }; d.put("policy", out)
                for(k in listOf("learn", "flowPractice", "combo")) if(p.has(k)) { val n = p.getInt(k); require(n in 0..100); out.put(k, n) }
            }
            "catalog" -> {
                require(actor.getString("role") == "owner") { "只有主管理员可管理奖励清单" }
                val r = body.getJSONObject("reward"); val title = r.getString("title").trim(); val cost = r.getInt("cost"); val type = r.getString("type")
                require(title.length in 1..30 && cost in 1..100000 && type in listOf("time", "activity")) { "请核对奖励名称、积分和类型" }
                val minutes = if(type == "time") r.getInt("minutes") else 0; require(type != "time" || minutes in 1..60) { "观看奖励需为1–60分钟" }
                val rewardId = r.optString("id").ifBlank { UUID.randomUUID().toString() }; val all = array(d.getJSONArray("catalog")); require(all.size < 30 || all.any { it.getString("id") == rewardId }) { "最多保存30种奖励" }
                val saved = JSONObject().put("id", rewardId).put("title", title).put("cost", cost).put("type", type).put("minutes", minutes).put("enabled", r.optBoolean("enabled", true))
                d.put("catalog", JSONArray(all.filter { it.getString("id") != rewardId }).put(saved))
            }
            "approve", "reject", "cancel", "fulfill" -> {
                val r = array(d.getJSONArray("requests")).find { it.getString("id") == body.getString("requestId") } ?: error("兑换记录不存在")
                id = r.getString("childId"); val c = child(d, id); val status = r.getString("status")
                when (action) {
                    "approve" -> { require(status == "pending") { "此申请已处理，请刷新" }; require(c.optInt("coins") >= r.getInt("cost")) { "当前积分不足" }
                        if(r.getString("type") == "time") { val today = date(System.currentTimeMillis()); val reserved = array(d.getJSONArray("requests")).filter { it.getString("childId") == id && it.optString("type") == "time" && it.optString("status") == "approved" }.sumOf { it.getInt("minutes") }; val used = c.getJSONObject("days").optJSONObject(today)?.optInt("minutes") ?: 0; require(used + reserved + r.getInt("minutes") <= d.getJSONObject("policy").getInt("dailyMinutes")) { "超过每日奖励时长上限，或已有待使用时长" } }
                        c.put("coins", c.getInt("coins") - r.getInt("cost")); r.put("status", "approved") }
                    "reject" -> { require(status == "pending") { "此申请已处理" }; r.put("status", "rejected") }
                    "cancel" -> { require(status in listOf("pending", "approved")) { "已开始使用的奖励不能取消" }; if(status == "approved") c.put("coins", c.getInt("coins") + r.getInt("cost")); r.put("status", "cancelled") }
                    "fulfill" -> { require(status == "approved" && r.getString("type") == "activity") { "只有已批准的活动或实物奖励可标记兑现" }; r.put("status", "fulfilled") }
                }; r.put("handledBy", who).put("handledAt", System.currentTimeMillis())
            }
            else -> error("未知奖励操作")
        }
        event(d, who, mapOf("approve" to "批准兑换", "reject" to "拒绝兑换", "cancel" to "取消兑换并退回已扣积分", "fulfill" to "奖励已兑现", "catalog" to "修改奖励清单", "policy" to "修改奖励规则", "practice" to "发起每日练习", "review" to "发起复习挑战")[action] ?: action, id)
        commit(sp, d); snapshot(sp)
    }
}
