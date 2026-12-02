/* Keep the authorised media session. Prepare the source before isolating its surface. */
(function(options){
  'use strict';options=options||{};
  // The platform may ask for login in a dialog without navigating to its auth host.
  // Its normal header also contains “登录”; only a visible access prompt counts.
  var official=location.hostname==='basic.smartedu.cn',loginRequired=false;
  if(official)loginRequired=Array.prototype.some.call(document.querySelectorAll('[role="dialog"],.fish-modal,.ant-modal'),function(el){
    var css=window.getComputedStyle(el),text=(el.innerText||'').replace(/\s+/g,'');
    return el.getClientRects().length>0&&css.display!=='none'&&css.visibility!=='hidden'&&el.getAttribute('aria-hidden')!=='true'&&/需要登录才可以查看|请先登录后观看|请登录后观看/.test(text);
  });
  if(loginRequired)return {found:false,isolated:false,ready:false,playing:false,phase:'login',loginRequired:true};
  var video=document.querySelector('video[data-adventure-video]')||document.querySelector('.video-js video')||document.querySelector('video');
  if(!video)return {found:false,isolated:false,ready:false,phase:'page'};
  var state=video.__adventurePlayback||(video.__adventurePlayback={started:false,pausedByUser:false,pending:false,lastAttempt:0,source:'',error:''});
  var source=video.currentSrc||video.getAttribute('src')||'',now=Date.now();
  if(source!==state.source){state.source=source;state.started=false;state.pending=false;state.error='';}
  function play(){state.lastAttempt=now;state.error='';if(!(video.currentSrc||video.getAttribute('src'))){state.pending=false;return;}state.pending=true;video.muted=false;try{var promise=video.play();if(promise&&promise.then)promise.then(function(){state.pending=false;},function(e){state.pending=false;state.error=e.name;});else state.pending=false;}catch(e){state.pending=false;state.error=e.name;}}
  if(options.action==='pause'){state.pausedByUser=true;state.started=true;video.pause();}
  else if(options.action==='play'||options.action==='retry'){
    state.pausedByUser=false;
    if(options.action==='retry'&&!source){var button=document.querySelector('.vjs-big-play-button');if(button)button.click();}
    play();
  }else if(!state.started&&!state.pausedByUser&&!state.pending&&source&&now-state.lastAttempt>=2500)play();
  var seekable=isFinite(video.duration)&&video.duration>0&&video.seekable.length>0;
  if(options.action==='seek'&&seekable)video.currentTime=Math.max(0,Math.min(Math.max(0,video.duration-.5),video.currentTime+(+options.seconds||0)));
  var ready=video.readyState>=2&&video.videoWidth>0,playing=!video.paused&&!video.ended&&!video.seeking&&video.readyState>=3;
  if(ready&&playing){state.started=true;video.setAttribute('data-adventure-started','1');}
  // Until the first frame, keep the platform's layout intact beneath the native black cover.
  // Hiding its player container early can prevent its media loader from initialising.
  if(ready){
    video.setAttribute('data-adventure-video','1');video.controls=false;
    if(!document.getElementById('adventure-video-only')){var style=document.createElement('style');style.id='adventure-video-only';style.textContent='html,body{background:#000!important;margin:0!important;overflow:hidden!important}body *{visibility:hidden!important;pointer-events:none!important}video[data-adventure-video]{visibility:visible!important;pointer-events:none!important;position:fixed!important;inset:0!important;top:0!important;left:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;object-fit:contain!important;background:#000!important;z-index:2147483647!important;opacity:1!important;transform:none!important}';(document.head||document.documentElement).appendChild(style);}
    for(var parent=video.parentElement;parent&&parent!==document.documentElement;parent=parent.parentElement){['transform','filter','perspective','clip','clip-path','contain'].forEach(function(key){parent.style.setProperty(key,'none','important');});parent.style.setProperty('overflow','visible','important');}
  }
  return {found:true,isolated:ready,ready:ready,phase:ready?'ready':source?'buffer':'prepare',position:video.currentTime,playing:playing,seeking:video.seeking,seekable:seekable,error:!!video.error,errorCode:video.error&&video.error.code,playError:state.error,duration:isFinite(video.duration)?video.duration:0,seekableEnd:video.seekable.length?video.seekable.end(video.seekable.length-1):0,ended:video.ended};
})
