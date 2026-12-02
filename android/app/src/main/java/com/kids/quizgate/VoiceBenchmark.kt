package com.kids.quizgate

import android.content.Context
import android.os.SystemClock
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.Executors

/** 授权ADB私有测速：使用固定合成句，不开麦克风、不输出密钥；有待做题时验证短句播放。 */
internal object VoiceBenchmark {
    private val executor=Executors.newSingleThreadExecutor()
    fun start(ctx:Context){
        check(BuildConfig.DEBUG)
        executor.execute{
            val file=File(ctx.filesDir,"voice-benchmark.json");val report=JSONObject().put("state","running").put("version",BuildConfig.VERSION_NAME).put("realMicrophone",false)
            fun save(){file.writeText(report.toString(),Charsets.UTF_8)}
            fun time()=SystemClock.elapsedRealtime()
            var pcm=ByteArray(0)
            try{
                save();val cfg=AIConnection.speechSettings(ctx);val ds=AIConnection.provider(cfg)=="deepseek";report.put("provider",AIConnection.provider(cfg));val rate=if(ds)24000 else 16000;val output=ByteArrayOutputStream();val ttsStart=time();var first=0L
                SpeechClient.streamSynthesis(cfg,"你好，我是星芽学习精灵。",1024044,chunk={if(first==0L)first=time()-ttsStart;output.write(it)})
                pcm=output.toByteArray();report.put("ttsFirstChunkMs",first).put("ttsFullDownloadMs",time()-ttsStart).put("audioDurationMs",pcm.size*1000/(rate*2));save()
                val batchStart=time();val batch=if(ds){val wav=DeepSeekSpeech.wave(pcm,rate);try{DeepSeekSpeech.recognizeWave(cfg,wav)}finally{wav.fill(0)}}else VolcASR.recognize(cfg,pcm);report.put("batchAsrAfterRecordingMs",time()-batchStart);save()
                fun normal(s:String)=s.replace(Regex("[^\\p{L}\\p{N}]"),"")
                report.put("batchRecognizedFixedPhrase",normal(batch)=="你好我是星芽学习精灵")
                if(!ds){
                val liveStart=time();val live=VolcASR.Live(cfg)
                val streamed=try{
                    var offset=0
                    while(offset<pcm.size){val end=minOf(offset+6400,pcm.size);val block=pcm.copyOfRange(offset,end);try{live.write(block)}finally{block.fill(0)};offset=end;Thread.sleep(block.size*1000L/32000)}
                    val release=time();val text=live.finish();report.put("liveAsrAfterReleaseMs",time()-release).put("liveAsrIncludingSpeechMs",time()-liveStart);text
                }finally{live.cancel()}
                report.put("liveRecognizedFixedPhrase",normal(streamed)=="你好我是星芽学习精灵")
                }
                report.put("asrMode",if(ds)"recording-upload" else "streaming");save()
                val modelStart=time();val reply=AIConnection.model(ctx,"你是面向小学二年级的讲题精灵。只用60至120字解释如何理解题目，不给最终答案。输出JSON {\"text\":\"简短的讲解\"}。",JSONObject().put("question","一段绳子长2米，剪去50厘米，应该先想什么？"),450,35000)
                report.put("modelMs",time()-modelStart).put("model",reply.optString("model")).put("modelResponseChars",reply.getJSONObject("value").optString("text").length);save()
                val prefs=Prefs.tv(ctx);val child=FamilyStore.activeId(prefs);val pending=Kv.readTv(prefs,child).getJSONObject("gateState").optJSONObject("pending")
                val flow=pending?.optJSONObject("flow")
                val qid=if(flow?.optString("stage")=="learning") "lesson:${flow.optString("id")}:video"
                    else pending?.optJSONArray("questionIds")?.optString(pending.optInt("idx"))?.takeIf{it.isNotBlank()}
                val playable=qid!=null&&VoiceInput.enabled(ctx)&&try{SpeechClient.validate(ctx,child,qid);true}catch(_:Exception){false}
                if(playable){
                    ctx.startActivity(android.content.Intent(ctx,GateActivity::class.java).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
                    val speech=JSONObject(SpeechPlayback.start(ctx,JSONObject().put("childId",child).put("questionId",qid).put("text","语音速度测试完成，我们可以接着学习。").toString()))
                    require(!speech.has("error")){speech.optString("error")};val until=time()+25000
                    while(true){val state=JSONObject(SpeechPlayback.poll(speech.getString("id")));require(state.optString("state")!="error"){state.optString("error")};if(state.optLong("firstAudioMs")>0)report.put("deviceFirstAudioMs",state.getLong("firstAudioMs"));if(state.optString("state")=="stopped")break;check(time()<until){"电视播放测速超时"};Thread.sleep(100)}
                    report.put("devicePlaybackCompleted",true)
                }else report.put("devicePlaybackSkipped","当前没有可讲解的题目或课程，不创建测试任务")
                report.put("state","done");save()
            }catch(e:Exception){report.put("state","error").put("error",e.message?:"测速未完成");save()}
            finally{pcm.fill(0)}
        }
    }
}
