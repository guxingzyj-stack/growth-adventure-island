package com.kids.quizgate

import android.content.Context
import android.content.Intent
import org.json.JSONObject
import java.util.UUID

object VoiceInput {
    fun handleKey(ctx: Context, view: android.webkit.WebView?, keyCode: Int, event: android.view.KeyEvent): Boolean {
        return HoldKeyRouter.handle(ctx, view, event)
    }
    private var activity = java.lang.ref.WeakReference<VoiceInputActivity>(null)
    fun attach(value: VoiceInputActivity) { activity = java.lang.ref.WeakReference(value) }
    fun detach(value: VoiceInputActivity) { if(activity.get() === value) activity.clear() }
    @Volatile var manualCapturing = false
        private set
    val capturing: Boolean get() = manualCapturing || HeldVoice.capturing
    private var id = ""
    private var child = ""
    private var question = ""
    private var result = JSONObject().put("state", "idle")
    @Synchronized fun enabled(ctx: Context): Boolean = Tutor.enabled(ctx) && Kv.readCfg(Prefs.tv(ctx), FamilyStore.activeId(Prefs.tv(ctx)))
        .getJSONObject("gate").optBoolean("tutorVoiceEnabled", false) && AIConnection.speechReady(ctx)
    @Synchronized fun start(ctx: Context, raw: String): String = try {
        val input = JSONObject(raw); val c = input.getString("childId"); val q = input.getString("questionId")
        SpeechClient.validate(ctx, c, q)
        require(result.optString("state") !in listOf("waiting", "recording", "recognizing")) { "请先结束这次收音" }
        id = UUID.randomUUID().toString(); child = c; question = q; result = JSONObject().put("state", "waiting")
        SpeechPlayback.stop()
        ctx.startActivity(Intent(ctx, VoiceInputActivity::class.java).putExtra("voiceId", id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        JSONObject().put("id", id).toString()
    } catch(e: Exception) { JSONObject().put("error", e.message ?: "暂时无法开始收音").toString() }
    @Synchronized fun poll(key: String): String = if (key == id) result.toString() else JSONObject().put("state", "cancelled").toString()
    @Synchronized fun update(key: String, value: JSONObject) { if (key == id && result.optString("state") != "cancelled") { result = value; manualCapturing = value.optString("state") in listOf("recording", "recognizing"); android.util.Log.i("KBVoice", "state=" + value.optString("state") + if(value.has("error")) "; error=" + value.optString("error").take(160) else "") } }
    @Synchronized fun context(key: String): Pair<String, String> { require(key == id && result.optString("state") != "cancelled"); return Pair(child, question) }
    @Synchronized fun cancel() {
        HeldVoice.cancel()
        result = JSONObject().put("state", "cancelled"); manualCapturing = false
        activity.get()?.let { it.runOnUiThread { it.finishFromCancellation() } }
    }
}
