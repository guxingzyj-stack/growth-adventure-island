package com.kids.quizgate

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import org.json.JSONObject
import java.net.HttpURLConnection
import java.util.UUID
import java.util.concurrent.Executors

/** 收到PCM就播放；停止、失焦和新一轮说话会同时中断下载与播放器。 */
object SpeechPlayback {
    private val executor=Executors.newSingleThreadExecutor()
    @Volatile private var generation=0
    private var id=""
    private var result=JSONObject().put("state","idle")
    private class Run(val ticket:Int,val started:Long){
        var connection:HttpURLConnection?=null;var track:AudioTrack?=null;var manager:AudioManager?=null
        var focus:AudioManager.OnAudioFocusChangeListener?=null;var frames=0L;var firstMs=0L;var sampleRate=16000
    }
    @Volatile private var active:Run?=null
    internal fun isActive():Boolean=active!=null
    private fun cleanup(run:Run){
        run.connection?.disconnect();run.connection=null
        try{run.track?.pause();run.track?.flush();run.track?.release()}catch(_:Exception){};run.track=null
        run.focus?.let{run.manager?.abandonAudioFocus(it)};run.manager=null;run.focus=null
    }
    @Synchronized fun stop(){generation++;active?.let{cleanup(it)};active=null;result=JSONObject().put("state","stopped")}
    @Synchronized fun start(ctx:Context,raw:String):String=try{
        val input=JSONObject(raw);val child=input.getString("childId");val question=input.getString("questionId")
        SpeechClient.validate(ctx,child,question)
        val texts=if(input.optString("purpose")=="question")QuestionReading.parts(Tutor.context(ctx,child,question).first)else listOf(input.getString("text").also{require(it.isNotBlank()&&it.length<=600){"朗读内容过长"}})
        require(!VoiceInput.capturing){"收音结束后再朗读"}
        stop();id=UUID.randomUUID().toString();val key=id;val run=Run(generation,android.os.SystemClock.elapsedRealtime());active=run
        result=JSONObject().put("state","preparing")
        executor.execute{
            var remainder=-1
            fun current()=run.ticket==generation
            try{
                for(text in texts){SpeechClient.stream(ctx,JSONObject(input.toString()).put("text",text),::current,{connection->synchronized(this){check(current()){"朗读已取消"};run.connection=connection}},{rate->run.sampleRate=rate}){bytes->
                    check(current()){"朗读已取消"}
                    val track=synchronized(this){
                        check(current()){"朗读已取消"}
                        run.track?:kotlin.run{
                            val audio=ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                            val listener=AudioManager.OnAudioFocusChangeListener{change->if(change<0)synchronized(this){if(active===run)stop()}}
                            require(audio.requestAudioFocus(listener,AudioManager.STREAM_MUSIC,AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)==AudioManager.AUDIOFOCUS_REQUEST_GRANTED){"暂时无法朗读，请稍后重试"}
                            run.manager=audio;run.focus=listener
                            val min=AudioTrack.getMinBufferSize(run.sampleRate,AudioFormat.CHANNEL_OUT_MONO,AudioFormat.ENCODING_PCM_16BIT)
                            AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                                .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(run.sampleRate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                                .setTransferMode(AudioTrack.MODE_STREAM).setBufferSizeInBytes(maxOf(6400,min*2)).build().also{
                                    run.track=it;require(it.state==AudioTrack.STATE_INITIALIZED){"设备暂时无法播放朗读声音"};it.play()
                                }
                        }
                    }
                    // HTTP数据块可在16位采样中间截断：拼接单字节余数，避免噪声和错位。
                    val joined=ByteArray(bytes.size+if(remainder<0)0 else 1)
                    var at=0;if(remainder>=0){joined[0]=remainder.toByte();at=1};System.arraycopy(bytes,0,joined,at,bytes.size)
                    val length=joined.size/2*2;remainder=if(length<joined.size)joined.last().toInt() and 255 else -1
                    try{
                        var offset=0
                        while(offset<length){check(current()){"朗读已取消"};val n=track.write(joined,offset,minOf(3200,length-offset),AudioTrack.WRITE_BLOCKING);require(n>0&&n%2==0){"设备播放朗读时中断，请重试"};offset+=n;run.frames+=n/2
                            if(run.firstMs==0L)synchronized(this){if(current()){run.firstMs=android.os.SystemClock.elapsedRealtime()-run.started;result=JSONObject().put("state","playing").put("firstAudioMs",run.firstMs).put("sampleRate",track.sampleRate);android.util.Log.i("KBVoicePerf","tts_first_audio_ms="+run.firstMs)}}
                        }
                    }finally{joined.fill(0)}
                }
                require(remainder<0){"语音返回采样不完整"}}
                val until=android.os.SystemClock.elapsedRealtime()+run.frames*1000/run.sampleRate+3000
                while(current()&&((run.track?.playbackHeadPosition?.toLong()?:0L) and 0xffffffffL)<run.frames){check(android.os.SystemClock.elapsedRealtime()<until){"设备播放朗读超时"};Thread.sleep(20)}
                synchronized(this){if(current()){cleanup(run);active=null;result=JSONObject().put("state","stopped").put("firstAudioMs",run.firstMs)}}
            }catch(e:Exception){synchronized(this){if(current()){cleanup(run);active=null;result=JSONObject().put("state","error").put("error",e.message?:"朗读暂不可用")}}}
        }
        JSONObject().put("id",key).toString()
    }catch(e:Exception){JSONObject().put("error",e.message?:"暂时无法朗读").toString()}
    @Synchronized fun poll(key:String):String=if(key==id)result.toString() else JSONObject().put("state","stopped").toString()
    @Synchronized internal fun diagnostic():JSONObject=JSONObject(result.toString())
}
