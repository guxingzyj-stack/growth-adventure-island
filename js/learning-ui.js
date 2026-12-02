/* 新任务的选课和学习阶段；实际进度、计时和奖励均由电视原生保存。 */
(function () {
  'use strict';
  var A = window.KBAndroid, C = window.KBTVCore, root, env, snapshot, timer, courseId, mode, lastTaskId, optionsOpen=false, paused = true;
  var planPreparationVersion = null, planRefreshAt = 0;
  var labels = {learn:'只学习',practice:'只练习',both:'先学后练'};
  var modeMarks = {learn:'▶',practice:'✎',both:'★'};
  var taskActions = ['pulse', 'pause', 'studyPulse', 'studyAnswer', 'studyNext', 'studyHint', 'studyDiagnose', 'studyStart', 'studyRetry'];
  function call(action, extra) {
    var f = snapshot && snapshot.task && snapshot.task.flow;
    var value = JSON.parse(A.learningAction(Object.assign({action:action,childId:env.childId,taskId:f && f.id || '',taskOnly:taskActions.indexOf(action)>=0},extra || {})));
    if(value.error) throw Error(value.error); snapshot = value.partial?Object.assign({},snapshot,value):value;delete snapshot.partial;return snapshot;
  }
  function openChosenVideo(action){var f=snapshot.task&&snapshot.task.flow;if(['choose','studyStart'].indexOf(action)>=0&&f&&f.stage==='learning'&&f.mode==='learn'&&f.course&&f.course.webResource){var d=JSON.parse(A.learningVideo(env.childId,f.id));if(d.error)throw Error(d.error);}}
  function preparationVersion() {
    return typeof A.learningPreparationVersion === 'function' ? A.learningPreparationVersion() : null;
  }
  function read() {
    var versionBeforeRead = preparationVersion();
    var d = JSON.parse(A.learningSnapshot(env.childId));
    if (d.error) throw Error(d.error);
    snapshot = d;
    planPreparationVersion = versionBeforeRead;
    planRefreshAt = Date.now() + 60000;
  }
  function planView() {
    var study = snapshot.study;
    return JSON.stringify([study.plan, study.preparing, study.preparation, study.preparationError]);
  }
  function pollPlan() {
    // Recheck occasionally for manual course edits or a rotation window ending.
    if (preparationVersion() === planPreparationVersion && Date.now() < planRefreshAt) return;
    var before = planView();
    read();
    if (before !== planView()) render();
  }
  function buttons() { return [].slice.call(root.querySelectorAll('button:not([disabled])')).filter(function(b){return !b.closest('[hidden]');}); }
  function focus() { var f=snapshot.task&&snapshot.task.flow;var b=(f&&f.study&&f.mode==='both'&&f.stage==='learning'?root.querySelector('#learningVideoStart'):null)||root.querySelector('#learningDone:not([disabled])')||buttons()[0]; if(b)b.focus(); }
  function error(e) { var el=root.querySelector('.learning-message'); if(el)el.textContent=e.message; }
  function shell(title) { root.hidden=false; root.innerHTML='<header class="child-learning-head"><p class="adventure-brand">成长冒险岛 · '+C.esc(env.childName)+'</p><img src="assets/adventure/guide-spirit-xingya-v1.png" alt="星芽"></header><h1>'+C.esc(title)+'</h1><div class="learning-content"></div><p class="learning-message" role="status"></p><p class="learning-footer">方向键选择 · 确认键继续</p>'; return root.querySelector('.learning-content'); }
  function policy(){var d=JSON.parse(A.rewardSnapshot()),p=d.policy||{};return {learn:p.learn==null?10:p.learn,practice:p.flowPractice==null?15:p.flowPractice,combo:p.combo==null?5:p.combo,day:(d.children.find(function(c){return c.id===env.childId;})||{}).today||{}};}
  function reward(m){var p=policy(),n=(m!=='practice'&&!p.day.learn?p.learn:0)+(m!=='learn'&&!p.day.practice?p.practice:0)+(m==='both'&&!p.day.goal?p.combo:0);return n?'最高可得 '+n+' 经验 / '+n+' 积分':'本次不新增奖励，学习记录照常保存';}
  function render() {
    var t=snapshot.task, f=t&&t.flow;
    if(f)lastTaskId=f.id;
    root.classList.toggle('learning-lesson',!!f&&f.stage==='learning');
    if(!f||f.stage!=='studyQuiz')root.classList.remove('question-route');
    root.classList.remove('study-results');
    root.classList.remove('journey-page','journey-report');
    if(window.KBStudyUI&&((f&&f.study&&f.stage!=='learning')||(!f&&snapshot.study&&snapshot.study.lastReport&&snapshot.study.lastReport.taskId===lastTaskId))){
      if(window.KBTutor)window.KBTutor.clear();
      if(window.KBStudyUI.render(root,snapshot,{childId:env.childId,childName:env.childName,close:function(){stop();root.hidden=true;env.onFinish(true);}},function(action,data,quiet){call(action,data);if(!quiet){render();focus();openChosenVideo(action);}})){focus();return;}
    }
    if(!f){stop();root.hidden=true;env.onFinish();return;}
    if(f.stage==='practice'){stop();root.hidden=true;env.onPractice();return;}
    var content;
    if(f.stage==='choose') {
      if(window.KBTutor)window.KBTutor.clear();
      var settings=snapshot.settings, courses=snapshot.courses.filter(function(c){return settings.courseIds.indexOf(c.id)>=0;});
      if(settings.modes.indexOf(mode)<0)mode=settings.defaultMode;
      courses=courses.filter(function(c){return mode==='practice'||!!c.webResource;});var completed=(snapshot.history||[]).map(function(h){return h.courseId;});courses.sort(function(a,b){return Number(completed.indexOf(a.id)>=0)-Number(completed.indexOf(b.id)>=0);});
      if(!courses.some(function(c){return c.id===courseId;}))courseId=courses[0]&&courses[0].id;
      content=shell('选一课');root.classList.add('journey-page');
      var current=courses.find(function(c){return c.id===courseId;});
      content.innerHTML='<div class="course-recommend journey-card"><span class="journey-chip">'+labels[mode]+'</span><h2>'+C.esc(current?current.title:'从教材里选一课')+'</h2><p class="journey-facts">'+(mode!=='practice'?'<span>'+settings.minutes+' 分钟学习</span>':'')+(mode!=='learn'?'<span>最多 '+settings.questions+' 道练习</span>':'')+'<span>'+C.esc(reward(mode))+'</span></p><button id="learningStart" class="gbtn primary"'+(!current?' disabled':'')+'>开始本课</button><button id="learningOptions" class="gbtn" aria-expanded="'+optionsOpen+'">换课或方式</button></div><div id="learningChoices"'+(optionsOpen?'':' hidden')+'><h2>怎么学</h2><div class="learning-modes">'+settings.modes.map(function(m){return '<button class="learning-mode '+(m===mode?'selected':'')+'" data-mode="'+m+'" aria-pressed="'+(m===mode)+'"><span class="journey-mark" aria-hidden="true">'+modeMarks[m]+'</span><b>'+labels[m]+'</b></button>';}).join('')+'</div>'+(courses.length?'<h2>课程</h2><div class="learning-courses">'+courses.map(function(c){return '<button data-course="'+C.esc(c.id)+'" aria-pressed="'+(c.id===courseId)+'" class="gbtn '+(c.id===courseId?'primary':'')+'">'+C.esc(c.title)+'</button>';}).join('')+'</div>':'')+'</div>';
      root.querySelector('#learningOptions').onclick=function(){optionsOpen=!optionsOpen;root.querySelector('#learningChoices').hidden=!optionsOpen;this.setAttribute('aria-expanded',String(optionsOpen));if(optionsOpen){var b=root.querySelector('[data-mode]');if(b)b.focus();}};
      if((snapshot.officialBooks||[]).length){var official=document.createElement('button');official.className='gbtn'+(!current?' primary':'');official.id='learningOfficial';official.textContent='选教材';official.onclick=function(){try{var reply=JSON.parse(A.officialCourses(env.childId,f.id,mode));if(reply.error)throw Error(reply.error);}catch(e){error(e);}};content.querySelector('.course-recommend').appendChild(official);}
      root.querySelectorAll('[data-mode]').forEach(function(b){b.onclick=function(){mode=b.dataset.mode;render();var next=root.querySelector('[data-mode="'+mode+'"]');if(next)next.focus();};});
      root.querySelectorAll('[data-course]').forEach(function(b){b.onclick=function(){courseId=b.dataset.course;render();root.querySelector('[data-course="'+courseId+'"]').focus();};});
      root.querySelector('#learningStart').onclick=function(){try{call('choose',{mode:mode,courseId:courseId});render();openChosenVideo('choose');}catch(e){error(e);}};
      if(!courses.length&&!(snapshot.officialBooks||[]).length)root.querySelector('.learning-message').textContent='还没有可选的课，请家长帮忙。';
    } else if(f.stage==='learning') {
      content=shell(f.course.title);root.classList.add('journey-page');
      var hasVideo=!!f.course.webResource;
      content.innerHTML='<div class="journey-card"><span id="learningStatus" class="journey-chip">学习进度</span><div class="learning-progress"><span id="learningClock"></span></div>'+(hasVideo?'<progress id="learningMeter" class="journey-meter" aria-label="观看进度" max="1" value="0"></progress><p class="journey-note" id="learningNextStep"></p>':'')+'<div class="learning-actions">'+(hasVideo?'<button id="learningVideoStart" class="gbtn primary">继续看视频</button><button class="gbtn" id="learningDone" disabled>'+(f.mode==='both'?'开始练习':'完成学习')+'</button>':'<p>这课还没有视频。</p><button id="learningReselect" class="gbtn primary">换一课</button>')+'</div></div>';
      if(hasVideo){
        root.querySelector('#learningVideoStart').onclick=function(){try{var reply=JSON.parse(A.learningVideo(env.childId,f.id));if(reply.error)throw Error(reply.error);}catch(e){error(e);}};
        root.querySelector('#learningDone').onclick=function(){try{call('learned');render();}catch(e){error(e);}};
      } else {
        root.querySelector('#learningReselect').onclick=function(){try{call('reselect');render();}catch(e){error(e);}};
      }
      if(window.KBTutor){if(hasVideo)window.KBTutor.updateLesson(f.course,f,env.childId,root.querySelector('.learning-actions'));else window.KBTutor.clear();}
      updateClock();
    } else if(f.stage==='rotationWait') {
      if(window.KBTutor)window.KBTutor.clear();
      content=shell('稍后再练这组题');KBChildState.render(content,{title:'刚练过的题，先不重复啦',message:'换一课试试，或过会儿再来。',facts:[['不重复','刚练过的题'],['已保存','之前的学习']],actions:[{id:'learningRotationOther',label:'换一课'},{id:'learningRotationRetry',label:'再看看'}],note:'这次还没有完成练习。'});
      root.querySelector('#learningRotationOther').onclick=function(){try{call('rotationOther');render();}catch(e){error(e);}};root.querySelector('#learningRotationRetry').onclick=function(){try{call('retry');render();}catch(e){error(e);}};
    } else {
      if(window.KBTutor)window.KBTutor.clear();
      content=shell(f.stage==='error'?'练习还没准备好':'正在准备练习');
      KBChildState.render(content,{busy:f.stage!=='error',title:f.stage==='error'?'请家长帮帮忙':'星芽正在找题',message:f.stage==='error'?'请家长查看这课的题目，再试一次。':'准备好后，就可以开始啦。',facts:f.learningDone?[['已保存','这次的学习']]:[],actions:[{id:'learningRetry',label:f.stage==='error'?'再试一次':'再看看'}],note:'学习记录会保留。'});
      root.querySelector('#learningRetry').onclick=function(){try{if(f.stage==='error')call('retry');else read();render();}catch(e){error(e);}};
    }
    focus();
  }
  function updateClock(){var f=snapshot.task&&snapshot.task.flow,clock=root.querySelector('#learningClock');if(!f||!clock)return;
    var seen=f.videoSeconds||0,left=Math.max(0,f.targetSeconds-seen),meter=root.querySelector('#learningMeter'),done=root.querySelector('#learningDone'),both=f.mode==='both';
    clock.textContent=both?(seen?'已看 '+C.fmtDuration(seen):'看视频，或先做题'):'已看 '+C.fmtDuration(seen)+' / '+C.fmtDuration(f.targetSeconds);
    if(both){if(meter)meter.hidden=true;if(done){done.disabled=false;done.textContent='开始练习';done.classList.toggle('primary',!f.study);root.querySelector('#learningVideoStart').textContent=seen?'继续看视频':'看教学视频';root.querySelector('#learningVideoStart').classList.toggle('primary',!!f.study);root.querySelector('#learningStatus').textContent=f.study?'本课补学':'本课学习';root.querySelector('#learningNextStep').textContent='已经会了，可以直接练。';}return;}
    if(meter){meter.max=Math.max(1,f.targetSeconds);meter.value=Math.min(seen,meter.max);}
    if(done){done.disabled=left>0;done.classList.toggle('primary',!left);root.querySelector('#learningVideoStart').classList.toggle('primary',!!left);root.querySelector('#learningStatus').textContent=left?'学习进度':'已达到目标';root.querySelector('#learningNextStep').textContent=left?'还差 '+C.fmtDuration(left):(f.mode==='both'?'下一步：练习':'可以完成学习啦');}
  }

  function stop(){clearInterval(timer);timer=null;paused=true;if(window.KBTutor)window.KBTutor.clear();}
  function start(options){env=options;root=document.getElementById('learningScreen');mode='';courseId='';lastTaskId='';optionsOpen=false;paused=true;try{read();if(!snapshot.task)call('prepare');render();}catch(e){shell('暂时无法准备任务');error(e);return;}
    timer=setInterval(function(){try{var f=snapshot.task&&snapshot.task.flow;if(f&&f.stage==='learning'){var active=typeof A.learningVisible==='function'?A.learningVisible():(!document.hidden&&document.hasFocus());if(active){call('pulse');paused=false;updateClock();}else if(!paused){call('pause');paused=true;}}else if(f&&f.stage==='studyQuiz'){call('studyPulse');if(window.KBStudyUI)window.KBStudyUI.budget(root,snapshot,function(){call('studyBudgetFinish');render();});}else if(f&&f.stage==='studyPlan'&&snapshot.study&&(snapshot.study.preparing||snapshot.study.preparationError)&&!(snapshot.study.plan||[]).length){if (!document.hidden) pollPlan();}else if(f&&f.stage==='selecting'){read();if(snapshot.task&&snapshot.task.flow.stage!=='selecting')render();}}catch(e){error(e);}},2000);
  }
  document.addEventListener('visibilitychange',function(){if(root&&!root.hidden&&document.hidden&&snapshot.task&&snapshot.task.flow.stage==='learning'){try{call('pause');paused=true;}catch(_) {}}});
  document.addEventListener('keydown',function(e){if(!root||root.hidden)return;var tutor=window.KBTutor,open=tutor&&tutor.isOpen();if(open&&e.key==='Escape'){e.preventDefault();tutor.close();return;}if(open&&document.activeElement&&document.activeElement.id==='tutorInput')return;var list=open?tutor.focusables():buttons(),i=list.indexOf(document.activeElement);if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key)>=0){e.preventDefault();if(window.KBChildFocus)window.KBChildFocus.move(list,e.key);else{var d=e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1;if(list.length)list[(i+d+list.length)%list.length].focus();}}else if(e.key==='Enter'||e.key===' '){e.preventDefault();if(document.activeElement&&document.activeElement.click)document.activeElement.click();}else if(e.key==='Escape'){e.preventDefault();var help=root.querySelector('#studyHelpChoices:not([hidden])');if(help){help.hidden=true;var b=root.querySelector('#studyHelp');b.setAttribute('aria-expanded','false');b.focus();}else if(optionsOpen&&root.querySelector('#learningOptions')){optionsOpen=false;root.querySelector('#learningChoices').hidden=true;var b=root.querySelector('#learningOptions');b.setAttribute('aria-expanded','false');b.focus();}}},true);
  window.KBLearning={start:start,stop:stop};
})();
