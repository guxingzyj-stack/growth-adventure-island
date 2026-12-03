(function () {
  'use strict';
  var current=null, panel=null, launch=null, serial=0, timer=null, session='', turns=[], busy=false, lastFocus=null, openedAt=0;
  var A=window.KBAndroid, C=window.KBTVCore;
  var latestText='',voiceReview=false,voiceStatus='',voiceListening=false,speaking=false,speechTimer=null;
  function voiceEnabled(){try{return native()&&enabled()&&A.tutorVoiceEnabled&&A.tutorVoiceEnabled();}catch(_){return false;}}
  function voiceContext(){return {childId:current.state.childId||'child-1',questionId:current.q.id};}
  function syncHold(){
    try{if(!A||!A.tutorHoldContext)return;var el=document.activeElement;
      var typing=el&&(/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)||el.isContentEditable);
      A.tutorHoldContext(Object.assign(current?voiceContext():{},{ready:!!current&&voiceEnabled()&&!busy&&!voiceListening&&!typing}));
    }catch(_){}
  }
  function stopSpeaking(){clearTimeout(speechTimer);speaking=false;try{if(A.tutorStopSpeaking)A.tutorStopSpeaking();}catch(_){} }
  function native(){return A&&A.isNative&&A.isNative();}
  function enabled(){try{return current&&(native()?A.tutorEnabled():current.state.gate.tutorEnabled!==false);}catch(_){return false;}}
  function visible(){return !!(panel&&!panel.hidden);}
  function $(id){return document.getElementById(id);}
  function buttons(){return panel?Array.prototype.slice.call(panel.querySelectorAll('[data-focus]')).filter(function(el){return !el.disabled&&!el.closest('[hidden]');}):[];}
  function focusFirst(){var first=panel&&panel.querySelector('#tutorModes button:not(:disabled)'),list=buttons();if(first)first.focus();else if(list.length)list[0].focus();}
  function close(){serial++;clearTimeout(timer);busy=false;voiceListening=false;stopSpeaking();try{if(A.tutorVoiceCancel)A.tutorVoiceCancel();}catch(_){}if(panel)panel.hidden=true;document.body.classList.remove('tutor-open');if(lastFocus&&document.contains(lastFocus))lastFocus.focus();syncHold();}
  function create(){
    if(panel)return;
    launch=document.createElement('button');launch.id='tutorLaunch';launch.className='gbtn tutor-launch';launch.setAttribute('data-focus','');
    launch.innerHTML='<img class="tutor-mascot" src="assets/adventure/guide-spirit-xingya-v1.png" alt="" aria-hidden="true"> 问星芽';
    launch.onclick=function(){if(!enabled())return;if(window.KBQuestionReading)KBQuestionReading.stop();openedAt=Date.now();lastFocus=document.activeElement;panel.hidden=false;render();focusFirst();document.body.classList.add('tutor-open');var learning=$('learningScreen');if(learning&&!learning.hidden)learning.scrollTop=0;};
    panel=document.createElement('aside');panel.id='tutorPanel';panel.className='tutor-panel';panel.hidden=true;panel.setAttribute('aria-label','讲题精灵');
    panel.innerHTML='<header><img class="tutor-mascot" src="assets/adventure/guide-spirit-xingya-v1.png" alt="" aria-hidden="true"><div><h2>星芽 · 你的讲题精灵</h2><p>一步一步，一起想明白</p></div></header>'+
      '<div class="tutor-topbar"><div id="tutorModes" class="tutor-modes"></div><button id="tutorClose" class="gbtn" data-focus>返回题目</button></div>'+
      '<div id="tutorVoiceBar" class="tutor-voice-bar" hidden><p id="tutorVoice" class="tutor-note">按住确认/OK键说话 · 松手发送</p><button id="tutorRead" class="gbtn" data-focus hidden>再听一遍</button></div>'+
      '<div id="tutorChat" class="tutor-chat" aria-live="polite"></div><div id="tutorFollow" class="tutor-follow"></div>'+
      '<button id="tutorTextToggle" class="gbtn" data-focus aria-expanded="false">文字提问</button><label class="tutor-input-label" for="tutorInput" hidden>还想问什么？</label><div class="tutor-compose" hidden><input id="tutorInput" data-focus maxlength="160" autocomplete="off" placeholder="也可以输入你的问题"><button id="tutorSend" class="gbtn" data-focus>追问</button></div>'+
      '<p id="tutorVoiceStatus" class="tutor-note" role="status"></p><p class="tutor-note">求助不扣积分 · 提示后自己作答</p>';
    document.body.appendChild(panel);$('tutorClose').onclick=close;$('tutorTextToggle').onclick=function(){var box=panel.querySelector('.tutor-compose'),label=panel.querySelector('.tutor-input-label');box.hidden=!box.hidden;label.hidden=box.hidden;this.setAttribute('aria-expanded',String(!box.hidden));this.textContent=box.hidden?'文字提问':'收起键盘输入';if(!box.hidden)$('tutorInput').focus();};
    $('tutorSend').onclick=function(){var text=$('tutorInput').value.trim();if(!text){$('tutorInput').focus();return;}ask('followup',text);};
    $('tutorInput').onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();e.stopPropagation();$('tutorSend').click();}};
    $('tutorRead').onclick=readAloud;
  }
  function render(){
    if(!panel||!current)return;
    var lesson=current.q.type==='learning';
    panel.querySelector('h2').textContent=lesson?'星芽 · 你的学习精灵':'星芽 · 你的讲题精灵';
    $('tutorClose').textContent=lesson?'返回学习':'返回题目';
    panel.querySelector('.tutor-note:last-child').textContent=lesson?'围绕当前课程提问 · 请描述视频中不明白的内容':'求助不扣积分 · 提示后自己作答';
    var modes=[['hint','给我一点提示'],['meaning',lesson?'讲讲这一课':'讲讲题意']];if(current.answered)modes=[['explain','为什么这样做'],['meaning','讲讲题意']];
    $('tutorModes').innerHTML=modes.map(function(x){return '<button class="gbtn" data-focus data-tutor-mode="'+x[0]+'"'+(busy?' disabled':'')+'>'+x[1]+'</button>';}).join('');
    Array.prototype.forEach.call(panel.querySelectorAll('[data-tutor-mode]'),function(el){el.onclick=function(){ask(el.dataset.tutorMode,el.textContent);};});
    var chat=$('tutorChat');chat.textContent='';
    if(!turns.length){var intro=document.createElement('p');intro.textContent=lesson?'正在学“'+current.q.lesson.courseTitle+'”。可以让我讲讲这一课，也可以按住确认键直接问。':current.answered?'已经试过啦！我们来想想为什么这样做。':'先选一种帮助。我会给你方向，答案留给你自己发现。';chat.appendChild(intro);}
    turns.forEach(function(t){var el=document.createElement('p');el.className='tutor-'+t.role;el.textContent=t.text;chat.appendChild(el);});
    if(busy){var thinking=document.createElement('p');thinking.textContent=voiceListening?'按住确认键说话，松手后自动发送。':'星芽正在想一个好懂的说法…';chat.appendChild(thinking);}
    chat.scrollTop=chat.scrollHeight;
    $('tutorFollow').innerHTML=turns.some(function(t){return t.role==='sprite';})?['再简单一点','举个类似例子','下一步怎么想'].map(function(text){return '<button class="gbtn" data-focus data-follow="'+text+'"'+(busy?' disabled':'')+'>'+text+'</button>';}).join(''):'';
    Array.prototype.forEach.call(panel.querySelectorAll('[data-follow]'),function(el){el.onclick=function(){ask('followup',el.dataset.follow);};});
    $('tutorSend').disabled=busy;$('tutorInput').disabled=busy;
    $('tutorSend').textContent=voiceReview?'确认并追问':'追问';$('tutorVoiceBar').hidden=!voiceEnabled();$('tutorVoice').disabled=busy;
    $('tutorRead').hidden=!latestText;$('tutorRead').disabled=busy||!latestText;$('tutorRead').textContent=speaking?'停止朗读':'再听一遍';$('tutorVoiceStatus').textContent=voiceStatus||(voiceEnabled()?'回答后自动朗读':'');syncHold();
  }
  function listen(held){
    if(busy||!voiceEnabled())return;stopSpeaking();voiceReview=false;voiceStatus='';voiceListening=true;busy=true;render();var ticket=++serial;
    function finish(value){if(ticket!==serial||!visible())return;busy=false;voiceListening=false;
      if(held&&value.text){voiceStatus='刚才听到：'+value.text;render();ask('followup',value.text);return;}
      if(value.text){voiceReview=true;voiceStatus='先核对下面这句话，确认后再追问精灵。';}else voiceStatus=value.error||'已取消收音。';render();
      if(value.text){panel.querySelector('.tutor-compose').hidden=false;panel.querySelector('.tutor-input-label').hidden=false;$('tutorTextToggle').setAttribute('aria-expanded','true');$('tutorInput').value=value.text;$('tutorSend').focus();}else focusFirst();}
    try{var started=JSON.parse(held?A.tutorHoldStart(voiceContext()):A.tutorVoiceStart(voiceContext()));if(started.error){finish(started);return;}var deadline=0;
      function poll(){if(ticket!==serial||!visible())return;try{var value=JSON.parse(held?A.tutorHoldPoll(started.id):A.tutorVoicePoll(started.id));if(['done','error','cancelled'].indexOf(value.state)>=0){finish(value);return;}
        if(held){voiceStatus=value.state==='recording'?'正在听，请按住说话，松手发送。':value.state==='recognizing'?'已结束收音，正在识别…':'正在打开麦克风…';$('tutorVoiceStatus').textContent=voiceStatus;}
        if(!deadline&&['recording','recognizing'].indexOf(value.state)>=0)deadline=Date.now()+90000;
      }catch(_){finish({error:'语音连接中断，请使用文字追问'});return;}
        if(deadline&&Date.now()>deadline){A.tutorVoiceCancel();finish({error:'收音已超时，请重新开始'});return;}timer=setTimeout(poll,120);}poll();
    }catch(_){finish({error:'设备暂不支持语音，请使用文字追问'});}
  }
  function readAloud(){
    if(speaking){stopSpeaking();voiceStatus='已停止朗读。';render();return;}if(!voiceEnabled()||!latestText||busy)return;
    try{var started=JSON.parse(A.tutorSpeak(Object.assign(voiceContext(),{text:latestText})));if(started.error){voiceStatus=started.error;render();return;}
      speaking=true;voiceStatus='正在准备朗读…';render();var ticket=serial;
      function poll(){if(ticket!==serial||!visible()||!speaking)return;try{var value=JSON.parse(A.tutorSpeakPoll(started.id));if(['error','stopped'].indexOf(value.state)>=0){speaking=false;voiceStatus=value.error||'朗读结束。';render();return;}voiceStatus=value.state==='playing'?'精灵正在朗读，按“停止朗读”可结束。':'正在准备朗读…';$('tutorVoiceStatus').textContent=voiceStatus;}catch(_){stopSpeaking();voiceStatus='朗读连接中断。';render();return;}speechTimer=setTimeout(poll,400);}poll();
    }catch(_){voiceStatus='设备暂时无法朗读。';render();}
  }
  function fallback(mode){var q=current.q;if(q.type==='learning')return '请描述《'+q.lesson.courseTitle+'》中不明白的内容。';return current.answered&&(mode==='explain'||mode==='followup')?(q.analysis||'先对照题目里的条件，逐步检查自己的做法。'):mode==='meaning'?'先读一遍：'+q.stem+'\n题目告诉了你什么？最后要找什么？':'先圈出已知条件和关键词，再想第一步可以用什么方法。注意单位是否一致。';}
  function ask(mode,text){
    if(busy||!enabled()||Date.now()-openedAt<350)return;
    stopSpeaking();voiceReview=false;voiceStatus='';
    turns.push({role:'child',text:text});turns=turns.slice(-12);busy=true;$('tutorInput').value='';render();$('tutorClose').focus();
    var request=++serial;
    function finish(result){if(request!==serial||!visible())return;busy=false;if(result.session)session=result.session;
      latestText=result.text||'';turns.push({role:'sprite',text:(result.notice?result.notice+'\n':'')+(result.text||result.error||'请先自己想一想，稍后再召唤我。')});render();
      var first=panel.querySelector('[data-tutor-mode="'+mode+'"]');(first||$('tutorClose')).focus();
      if(latestText&&voiceEnabled())readAloud();}
    if(!native()){finish({source:'local',notice:'本地学习提示',text:fallback(mode)});return;}
    try{
      var started=JSON.parse(A.tutorStart({childId:current.state.childId||'child-1',questionId:current.q.id,mode:mode,message:text,session:session}));
      if(started.error){finish(started);return;}
      var until=Date.now()+42000;
      function poll(){if(request!==serial||!visible())return;try{var r=JSON.parse(A.tutorPoll(started.id));if(r.state!=='thinking'){finish(r);return;}}catch(_){finish({error:'连接暂时中断，请稍后再试'});return;}
        if(Date.now()>until){finish({notice:'智能讲解响应较慢，先看本地提示',text:fallback(mode)});return;}timer=setTimeout(poll,150);}
      poll();
    }catch(_){finish({notice:'智能讲解暂时不可用，先看本地提示',text:fallback(mode)});}
  }
  function update(q,state,answered,holder){
    var key=(state.childId||'child-1')+'|'+q.id+'|'+!!answered;
    if(!current||current.key!==key){close();session='';turns=[];latestText='';voiceReview=false;voiceStatus='';}
    current={key:key,q:q,state:state,answered:!!answered};create();
    var actions=holder||$('gateActions');if(window.KBQuestionReading)KBQuestionReading.update(q,state,actions,answered);actions.appendChild(launch);launch.hidden=!enabled();
    var scope=holder&&holder.closest('#learningScreen'),footer=scope?scope.querySelector('.learning-footer'):document.querySelector('#gate .gate-foot');
    if(footer)footer.textContent='方向键选择 · 确认键作答'+(voiceEnabled()?' · 按住确认/OK问星芽，松手发送':'');
    if(!enabled())close();syncHold();
  }
  // 家长在手机关闭开关后，不必等孩子翻题。
  setInterval(function(){if(!current||!panel)return;if(!enabled()){launch.hidden=true;if(visible())close();}else launch.hidden=false;
    if(!voiceEnabled()){if(speaking)stopSpeaking();if(voiceListening){A.tutorVoiceCancel();serial++;clearTimeout(timer);busy=false;voiceListening=false;voiceStatus='家长已关闭语音。';render();}if($('tutorVoiceBar'))$('tutorVoiceBar').hidden=true;}
    else if($('tutorVoiceBar'))$('tutorVoiceBar').hidden=false;syncHold();
  },2000);
  document.addEventListener('focusin',function(){setTimeout(syncHold,0);});document.addEventListener('focusout',function(){setTimeout(syncHold,0);});
  function clear(){current=null;close();if(window.KBQuestionReading)KBQuestionReading.clear();if(launch)launch.hidden=true;}
  function updateLesson(course,flow,childId,holder){update({id:'lesson:'+flow.id+':video',type:'learning',stem:course.title,lesson:{courseTitle:course.title,objectives:course.objectives}},{childId:childId,gate:{tutorEnabled:true}},false,holder);}
  window.KBTutor={update:update,updateLesson:updateLesson,clear:clear,close:close,isOpen:visible,focusables:buttons,focusFirst:focusFirst,
    syncHold:syncHold,
    holdStart:function(){if(!current||!voiceEnabled()||busy)return false;if(!visible())launch.click();listen(true);return true;},
    voiceShortcut:function(){if(!current||!voiceEnabled()||busy)return false;if(!visible())launch.click();listen();return true;}};
})();
