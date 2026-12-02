package com.kids.quizgate

import android.util.Log
import android.webkit.JavascriptInterface
import android.content.Context
import org.json.JSONObject

/**
 * 网页 ↔ 安卓的桥。
 *
 * 网页那边通过 window.KBAndroid 调用这里的函数（js/kb-bridge.js 会再包一层）。
 *
 * ⚠️ 两个必须记住的坑：
 *
 * 1. addJavascriptInterface 的方法**不在主线程**上跑，
 *    所以这里不能直接动界面。要动界面（开窗、关窗）必须 post 回主线程。
 *    存取 SharedPreferences 是线程安全的，可以直接做。
 *
 * 2. 网页传过来的对象，Java 侧只得当字符串收。
 *    所以 notify 的第二个参数是 JSON 字符串（js/kb-bridge.js 负责 stringify）。
 *
 * 方法名不能改：网页那边是按名字调的，改了真机上就「没反应」，
 * 而且报错还很难看（只在真机上出现）。
 */
class WebBridge(private val host: WebHost) {

    /** 网页问「你是不是真原生」。真机上永远是 true。 */
    @JavascriptInterface
    fun isNative(): Boolean = true

    /** 读一个键，返回字符串或 null（没有这个键就是 null） */
    @JavascriptInterface
    fun get(key: String): String? {
        if (key == FamilyStore.KEY) return FamilyStore.bridge(host.prefs).toString()
        if (key == BankStore.BRIDGE_KEY) return try {
            BankStore.bridge(host as Context).toString()
        } catch (e: Exception) { JSONObject().put("error", e.message ?: "题库读取失败").toString() }
        return try {
            host.prefs.getString(key, null)
        } catch (e: Exception) {
            Log.w(TAG, "读取失败：$key", e)
            null
        }
    }

    /** 写一个键 */
    @JavascriptInterface
    fun set(key: String, value: String?) {
        try {
            require(key != RewardStore.KEY) { "奖励账本由原生结算" }
            synchronized(Kv) {
                if(value != null && LearningBridge.protect(host.prefs, key, value)) return
                if (value != null && RewardStore.writeTv(host.prefs, key, value)) return
                host.prefs.edit().putString(key, value ?: "").commit()
            }
        } catch (e: Exception) {
            Log.w(TAG, "写入失败：$key", e)
        }
    }

    /** 删一个键 */
    @JavascriptInterface
    fun remove(key: String) {
        try {
            host.prefs.edit().remove(key).apply()
        } catch (e: Exception) {
            Log.w(TAG, "删除失败：$key", e)
        }
    }

    /**
     * 网页通知安卓。
     * type:
     *   trigger —— 该弹题了（来自 brain.js）
     *   finish  —— 这一批做完了（来自 gate.html）
     *   empty   —— 没题可做（来自 gate.html）
     *   log     —— 网页里的日志，出问题时用来看
     * payload 是 JSON 字符串。
     */
    @JavascriptInterface
    fun notify(type: String?, payloadJson: String?) {
        val t = type ?: return
        val p = payloadJson ?: "{}"
        Log.i(TAG, "网页通知：$t $p")
        host.onWebNotify(t, p)
    }

    /** 关掉全屏遮罩（孩子做完题时调） */
    @JavascriptInterface
    fun closeGate() {
        host.onWebNotify("close", "{}")
    }

    @JavascriptInterface fun rewardBonus(childId: String): Int = RewardStore.bonus(host.prefs, childId)
    @JavascriptInterface fun learningPreparationVersion(): String = PrimaryPractice.version()
    @JavascriptInterface fun learningSnapshot(childId: String): String = try {
        LearningTasks.resumeSelection(host as Context, childId)
        LearningTasks.snapshot(host as Context, childId).toString()
    } catch(e: Exception) { JSONObject().put("error", e.message ?: "读取学习任务失败").toString() }
    @JavascriptInterface fun learningVisible(): Boolean = when(host) {
        is GateActivity -> host.learningResumed && !host.isFinishing && (host.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isInteractive
        is GateService -> host.learningWindowVisible()
        else -> false
    }
    @JavascriptInterface fun learningVideo(childId: String, taskId: String): String = try { LearningVideoActivity.open(host as Context, childId, taskId); "{}" }
        catch(e: Exception) { JSONObject().put("error", e.message ?: "课程网页暂不可用").toString() }
    @JavascriptInterface fun officialCourses(childId:String,taskId:String,mode:String):String = try {
        val ctx=host as Context;val state=LearningTasks.snapshot(ctx,childId)
        require(FamilyStore.activeId(host.prefs)==childId&&state.getJSONObject("task").getJSONObject("flow").getString("id")==taskId&&state.getJSONObject("task").getJSONObject("flow").getString("stage")=="choose")
        val settings=state.getJSONObject("settings");require(settings.getBoolean("enabled")&&(0 until settings.getJSONArray("modes").length()).any{settings.getJSONArray("modes").getString(it)==mode})
        android.os.Handler(android.os.Looper.getMainLooper()).post {ctx.startActivity(android.content.Intent(ctx,OfficialLessonsActivity::class.java).putExtra("childId",childId).putExtra("taskId",taskId).putExtra("mode",mode).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))};"{}"
    }catch(e:Exception){JSONObject().put("error",e.message ?: "暂不能选择教材").toString()}
    @JavascriptInterface fun learningAction(input: String): String = try {
        val value = JSONObject(input)
        if(value.optString("action").startsWith("study")){require(FamilyStore.activeId(host.prefs)==value.getString("childId")){"孩子已切换"};value.put("nativeVisible",learningVisible())}
        if(value.optString("action") == "pulse" && !learningVisible()) value.put("action", "pause")
        LearningTasks.action(host as Context, value).toString()
    }
        catch(e: Exception) { JSONObject().put("error", e.message ?: "学习操作失败").toString() }
    @JavascriptInterface fun tutorEnabled(): Boolean = Tutor.enabled(host as Context)
    @JavascriptInterface fun tutorStart(input: String): String = Tutor.start(host as Context, input)
    @JavascriptInterface fun tutorPoll(id: String): String = Tutor.poll(id)
    @JavascriptInterface fun tutorVoiceEnabled(): Boolean = VoiceInput.enabled(host as Context)
    @JavascriptInterface fun tutorVoiceStart(input: String): String = VoiceInput.start(host as Context, input)
    @JavascriptInterface fun tutorVoicePoll(id: String): String = VoiceInput.poll(id)
    @JavascriptInterface fun tutorVoiceCancel() = VoiceInput.cancel()
    @JavascriptInterface fun tutorHoldContext(input: String) { try { HoldKeyRouter.context(host as Context, JSONObject(input)) } catch(_: Exception) {} }
    @JavascriptInterface fun tutorHoldStart(input: String): String = HeldVoice.start(host as Context,input)
    @JavascriptInterface fun tutorHoldPoll(id: String): String = HeldVoice.poll(id)
    @JavascriptInterface fun tutorSpeak(input: String): String = SpeechPlayback.start(host as Context, input)
    @JavascriptInterface fun readQuestion(input: String): String = try {
        val value=JSONObject(input);SpeechPlayback.start(host as Context,JSONObject().put("childId",value.getString("childId")).put("questionId",value.getString("questionId")).put("purpose","question").toString())
    }catch(e:Exception){JSONObject().put("error",e.message ?: "读题暂不可用").toString()}
    @JavascriptInterface fun tutorSpeakPoll(id: String): String = SpeechPlayback.poll(id)
    @JavascriptInterface fun tutorStopSpeaking() = SpeechPlayback.stop()
    @JavascriptInterface fun rewardSnapshot(): String = RewardStore.snapshot(host.prefs).toString()
    @JavascriptInterface fun rewardRequest(childId: String, rewardId: String): String = try { RewardStore.request(host.prefs, childId, rewardId).toString() } catch(e: Exception) { JSONObject().put("error", e.message).toString() }

    companion object {
        const val TAG = "KBBridge"
    }
}
