/* One reading control shared by ordinary, review and diagnostic questions. */
(function(){'use strict';
 var A=window.KBAndroid,current=null,button=null,note=null,timer=null,serial=0,job='';
 function ready(){try{return A&&A.readQuestion&&A.tutorVoiceEnabled&&A.tutorVoiceEnabled();}catch(_){return false;}}
 function reset(){clearTimeout(timer);timer=null;job='';if(button)button.textContent='读题';}
 function stop(){serial++;if(job&&A&&A.tutorStopSpeaking)try{A.tutorStopSpeaking();}catch(_){}reset();if(note)note.textContent='';}
 function message(text){if(note)note.textContent=text;}
 function update(q,state,holder,answered){
  if(!holder||q.type==='learning'){clear();return;}
  var key=(state.childId||'child-1')+'|'+q.id+'|'+!!answered;if(!current||current.key!==key)stop();current={key:key,childId:state.childId||'child-1',questionId:q.id};
  if(!button){button=document.createElement('button');button.type='button';button.textContent='读题';button.className='gbtn question-read';button.id='questionRead';button.setAttribute('data-focus','');button.onclick=start;note=document.createElement('span');note.className='question-read-status';note.setAttribute('role','status');}
  holder.appendChild(button);holder.appendChild(note);button.hidden=false;button.title=ready()?'读题干和选项':'请家长开启语音朗读';
 }
 function start(){if(job){stop();return;}if(!current)return;if(!ready()){message('请家长开启朗读');return;}
  var mine=++serial;try{var value=JSON.parse(A.readQuestion({childId:current.childId,questionId:current.questionId}));if(value.error)throw Error(value.error);job=value.id;button.textContent='停止读题';message('正在准备…');
   function poll(){if(mine!==serial)return;try{var r=JSON.parse(A.tutorSpeakPoll(job));if(r.state==='error'){reset();message('朗读暂不可用，请稍后再试');return;}if(r.state==='stopped'||r.state==='idle'){reset();message('');return;}message(r.state==='playing'?'':'正在准备…');timer=setTimeout(poll,500);}catch(_){reset();message('朗读已中断');}}
   poll();
  }catch(e){reset();message(/家长|配置|开启/.test(e.message)?'请家长设置朗读':'朗读暂不可用，请稍后再试');}
 }
 function clear(){stop();current=null;if(button)button.hidden=true;if(note)note.textContent='';}
 document.addEventListener('visibilitychange',function(){if(document.hidden)stop();});
 window.KBQuestionReading={update:update,clear:clear,stop:stop};
})();
