package com.kids.quizgate

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.TextureView
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.HttpDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/** A bounded streaming player. URLs and authorised request headers stay in memory only. */
@androidx.annotation.OptIn(UnstableApi::class)
internal class CourseNativePlayer(
    private val ctx:Context,frame:FrameLayout,private val uri:Uri,headers:Map<String,String>,
    authorisedRequests:Map<String,Map<String,String>>,private val sessionKeyUri:Uri?,private val sessionKey:ByteArray?,position:Double,
    private val firstFrame:()->Unit,private val failure:()->Unit
){
    private val surface=TextureView(ctx).apply{isFocusable=false}
    private val handler=Handler(Looper.getMainLooper())
    private var player:ExoPlayer?=null
    private var rendered=false;private var ended=false;private var failed=false;private var disposed=false
    private var suspended=false;private var wantsPlay=true;private var firstReported=false
    private var savedPosition=(position*1000).toLong().coerceAtLeast(0)
    private var length=0L;private var errorCode=0;private var errorExtra=0
    private var startChecked=false
    private val client=OkHttpClient.Builder().connectTimeout(10,TimeUnit.SECONDS).readTimeout(15,TimeUnit.SECONDS)
        .addInterceptor{chain->
            val request=chain.request();val builder=request.newBuilder()
            // The official SDK already authorised this exact lesson/key request. Continue that in-memory session.
            if(sessionKeyUri!=null&&sessionKey!=null&&request.url.toString()==sessionKeyUri.toString()){
                return@addInterceptor Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(200).message("OK").body(sessionKey.toResponseBody()).build()
            }
            headers.filterKeys{it.equals("User-Agent",true)||it.equals("Referer",true)}.forEach{(k,v)->builder.header(k,v)}
            // Keep credentials scoped to the exact official requests observed in this signed-in page.
            val keyRequest=if(request.url.host=="ndvideo-key.ykt.eduyun.cn")authorisedRequests.entries.firstOrNull{val observed=Uri.parse(it.key);observed.scheme=="https"&&observed.host==request.url.host&&observed.encodedPath==request.url.encodedPath}else null
            if(keyRequest!=null)builder.url(keyRequest.key)
            val scoped=authorisedRequests[request.url.toString()] ?: keyRequest?.value ?: if(request.url.host==uri.host)headers else emptyMap()
            scoped.forEach{(k,v)->if(k.lowercase() in listOf("authorization","cookie","referer","origin","user-agent","x-nd-auth"))builder.header(k,v)}
            chain.proceed(builder.build())
        }.build()
    private val timeout=Runnable{if(!disposed&&!rendered&&!suspended)fail(0,0)}
    init{frame.addView(surface,0,FrameLayout.LayoutParams(-1,-1,Gravity.CENTER));prepare()}
    private fun prepare(){
        if(disposed)return
        releasePlayer();rendered=false;failed=false;suspended=false;errorCode=0;errorExtra=0;startChecked=false
        val initialPosition=savedPosition
        val data=DefaultDataSource.Factory(ctx,OkHttpDataSource.Factory(client))
        val load=DefaultLoadControl.Builder().setBufferDurationsMs(3000,12000,750,1500)
            .setBackBuffer(3000,false).setTargetBufferBytes(12*1024*1024).setPrioritizeTimeOverSizeThresholds(false).build()
        val p=ExoPlayer.Builder(ctx).setMediaSourceFactory(DefaultMediaSourceFactory(data)).setLoadControl(load).build()
        player=p;p.setVideoTextureView(surface)
        p.addListener(object:Player.Listener{
            override fun onRenderedFirstFrame(){if(player!==p||disposed)return;rendered=true;handler.removeCallbacks(timeout);if(!firstReported){firstReported=true;firstFrame()}}
            override fun onPlaybackStateChanged(state:Int){
                if(player!==p||disposed)return
                if(p.duration!=C.TIME_UNSET&&p.duration>0)length=p.duration
                if(!startChecked&&length>0&&state in listOf(Player.STATE_READY,Player.STATE_ENDED)){
                    startChecked=true
                    if(initialPosition>=length-1500){savedPosition=0;ended=false;p.seekTo(0);if(wantsPlay)p.play();return}
                }
                if(state==Player.STATE_ENDED){ended=true;wantsPlay=false;savedPosition=length}
            }
            override fun onPlayerError(error:PlaybackException){
                var cause:Throwable?=error;var response=0
                while(cause!=null){if(cause is HttpDataSource.InvalidResponseCodeException)response=cause.responseCode;cause=cause.cause}
                fail(error.errorCode,response)
            }
        })
        p.setMediaItem(MediaItem.fromUri(uri),savedPosition);p.playWhenReady=wantsPlay;p.prepare()
        handler.removeCallbacks(timeout);handler.postDelayed(timeout,25000)
    }
    private fun releasePlayer(){val p=player;player=null;if(p!=null){p.clearVideoTextureView(surface);p.release()}}
    private fun fail(code:Int,extra:Int){if(disposed||failed)return;failed=true;errorCode=code;errorExtra=extra;handler.removeCallbacks(timeout);handler.post{if(!disposed&&failed){releasePlayer();rendered=false;failure()}}}
    fun state():JSONObject{
        val p=player
        if(!ended&&p!=null)savedPosition=p.currentPosition.coerceAtLeast(0)
        return JSONObject().put("found",true).put("isolated",rendered).put("ready",rendered&&!failed)
            .put("playing",rendered&&!failed&&!suspended&&p?.isPlaying==true)
            .put("seekable",length>0&&p?.isCurrentMediaItemSeekable==true)
            .put("seeking",p?.playbackState==Player.STATE_BUFFERING)
            .put("position",savedPosition/1000.0).put("duration",length/1000.0).put("ended",ended).put("error",failed)
            .put("errorCode",errorCode).put("errorExtra",errorExtra)
    }
    fun play(){wantsPlay=true;if(ended){ended=false;savedPosition=0;player?.seekTo(0)};if(failed||suspended)prepare()else player?.play()}
    fun pause(){wantsPlay=false;player?.pause()}
    fun seek(seconds:Int){val p=player ?: return;if(length<=0||!p.isCurrentMediaItemSeekable)return;savedPosition=(p.currentPosition+seconds*1000).coerceIn(0,(length-500).coerceAtLeast(0));ended=false;p.seekTo(savedPosition)}
    fun retry(){wantsPlay=true;prepare()}
    fun suspend(){if(disposed||suspended)return;state();handler.removeCallbacks(timeout);releasePlayer();suspended=true;rendered=false}
    fun resume(){if(!disposed&&suspended)prepare()}
    fun dispose(){if(disposed)return;disposed=true;handler.removeCallbacksAndMessages(null);releasePlayer();sessionKey?.fill(0);client.dispatcher.executorService.execute{runCatching{client.connectionPool.evictAll()};client.dispatcher.executorService.shutdown()};(surface.parent as? ViewGroup)?.removeView(surface)}
}
