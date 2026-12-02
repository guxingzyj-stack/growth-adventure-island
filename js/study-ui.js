/* TV journey: one clear next step, native evidence, no client-side scores or invented mastery. */
(function(){'use strict';
 var C=window.KBTVCore,labels={unknown:'还未测',learn:'再学学',consolidate:'再练练',mastered:'已掌握'},modes={learn:'看视频',practice:'练习',both:'先学后练'};
 function e(v){return C.esc(String(v==null?'':v));}
 function metric(value,label){return '<div><strong>'+e(value)+'</strong><span>'+e(label)+'</span></div>';}
 function card(k){return '<article class="study-skill"><span class="study-status '+e(k.status)+'">'+e(labels[k.status])+'</span><h3>'+e(k.title)+'</h3>'+(k.due?'<small>可以复习了</small>':'')+'</article>';}
 function shell(root,title,child){root.hidden=false;root.innerHTML='<header class="study-heading"><div><p class="adventure-brand">成长冒险岛 · '+e(child)+'</p><h1>'+e(title)+'</h1></div><img class="study-sprite" src="assets/adventure/guide-spirit-xingya-v1.png" alt="" onerror="this.hidden=true"></header><div class="study-content"></div><p class="learning-message" role="status"></p><footer class="learning-footer">方向键选择 · 确认键继续</footer>';return root.querySelector('.study-content');}
 function render(root,snapshot,env,call){var f=snapshot.task&&snapshot.task.flow,study=snapshot.study||{},content;
  root.classList.remove('learning-lesson');
  root.classList.remove('journey-page','journey-report');
  root.classList.toggle('study-results',!f);root.classList.toggle('question-route',!!f&&f.stage==='studyQuiz');
  function act(action,data){try{call(action,data||{});}catch(err){root.querySelector('.learning-message').textContent=err.message;}}
  if(!f){
   var report=study.lastReport;if(!report)return false;
   content=shell(root,report.diagnostic?'起点测试完成':report.partial?'进度已保存':'这次完成啦',env.childName);
   root.classList.add('journey-page','journey-report');
   var skills=(report.knowledge||[]).slice(0,3),next=report.next&&report.next[0];
   var extra=report.diagnostic?metric('✓','不计排行'):metric('+'+report.points,'经验和积分');
   content.innerHTML='<section class="journey-card"><div class="journey-metrics">'+metric(report.answered,'道已作答')+metric(report.independentRight,'道独立答对')+(report.videoSeconds?metric(C.fmtDuration(report.videoSeconds),'已观看'):'')+extra+'</div>'+(report.partial?'<p class="journey-note">下次接着做。</p>':'')+'</section>'+(skills.length?'<div class="study-skill-grid">'+skills.map(card).join('')+'</div>':'')+'<div class="study-next"><b>下次</b> '+e(next?next.title:'继续学习')+'</div><div class="study-result-actions"><button class="gbtn primary" id="studyReturn">继续</button><button class="gbtn" id="studyRewards">我的奖励</button></div>';
   root.querySelector('#studyReturn').onclick=env.close;root.querySelector('#studyRewards').onclick=function(){if(window.KBAdventure)window.KBAdventure.board(env.childId,function(){document.getElementById('rewardScreen').hidden=true;root.querySelector('#studyRewards').focus();});};return true;
  }
  if(f.stage==='studyIntro'){
   content=shell(root,'起点小测试',env.childName);root.classList.add('journey-page');
   content.innerHTML='<section class="journey-card"><span class="journey-chip">'+e(study.diagnosticTitle||'学习路线')+'</span><h2>先做 '+e((study.diagnosticMin||6)+'–'+(study.diagnosticMax||9))+' 道题</h2><div class="journey-metrics">'+metric('✓','不会可以跳过')+metric('★','不计排行')+'</div><p class="journey-note">做完帮你选下一课。</p><button class="gbtn primary" id="studyBegin">开始测试</button></section>';root.querySelector('#studyBegin').onclick=function(){act('studyDiagnose');};return true;
  }
  if(f.stage==='studyPlan'){
   content=shell(root,'今日路线',env.childName);var plan=(study.plan||[]).slice(0,3);
   if(plan.length){
    root.classList.add('journey-page');var progress=study.progress;
    content.innerHTML='<div class="journey-route">'+plan.map(function(p,i){var kind=p.kind==='diagnostic'?'起点测试':p.kind==='review'?'复习':modes[p.mode]||'学习';return '<article class="journey-card route-stop '+(i===0?'recommended':'')+'"><span class="journey-mark" aria-hidden="true">'+(i===0?'★':'→')+'</span><div><span class="study-kicker">'+(i===0?'星芽推荐':'也可选')+' · '+e(kind)+'</span><h2>'+e(p.title)+'</h2></div><button class="gbtn '+(i===0?'primary':'')+'" data-study-course="'+e(p.courseId)+'">'+(i===0?'开始任务':'选这课')+'</button></article>';}).join('')+'</div>'+(progress?'<p class="journey-facts"><span>已了解 '+e(progress.assessed)+' / '+e(progress.total)+'</span><span>已掌握 '+e(progress.mastered)+'</span></p>':'');
   }
   if(!plan.length){root.querySelector('h1').textContent=study.preparing?'准备下一次冒险':study.preparationError?'请家长帮帮忙':'暂时没有新任务';KBChildState.render(content,{busy:!!study.preparing,title:study.preparing?'星芽正在备题':study.preparationError?'这次没准备好':'过会儿再看看吧',message:study.preparing?'准备好后，就可以开始啦。':study.preparationError?'再试一次，还不行就找家长。':'也可以请家长看看课程和题目。',facts:study.preparing?[['备题中','准备新挑战'],['已保存','之前的记录']]:[['已保存','学习记录']],actions:[{id:'studyPlanRefresh',label:study.preparationError?'再试一次':'再看看',run:function(){act(study.preparationError?'studyPrepare':'studyOther');}},{id:'studyPlanHelp',label:'找家长',run:function(){content.querySelector('.child-state-note').textContent='请家长在手机端查看课程和题目。';}}],note:'这次还没有完成练习。'});}root.querySelectorAll('[data-study-course]').forEach(function(b){b.onclick=function(){act('studyStart',{courseId:b.dataset.studyCourse});};});return true;}
  if(f.stage==='studyWait'){content=shell(root,'稍后再练这组题',env.childName);KBChildState.render(content,{title:'刚练过的题，先不重复啦',message:f.learningDone?'这次学习记好了，练习稍后继续。':'去看看还有什么任务吧。',facts:[['不重复','刚练过的题'],['已保存',f.learningDone?'这次的学习':'之前的记录']],actions:[{id:'studyWaitOther',label:f.learningDone?'保存学习':'看看任务'},{id:'studyWaitRetry',label:'再看看'}],note:'这次还没有完成练习。'});root.querySelector('#studyWaitOther').onclick=function(){act(f.learningDone?'studySaveLearning':'studyOther');};root.querySelector('#studyWaitRetry').onclick=function(){act('studyRetry');};return true;}
  if(f.stage!=='studyQuiz')return false;
  var task=snapshot.task,q=task.questionSnapshot[task.questionIds[task.idx]],answer=task.answers[q.id];
  content=shell(root,(f.course&&f.course.title)||((q.subject||'数学')+' · '+(f.diagnostic?'起点测试':'练习挑战')),env.childName);
  content.innerHTML='<div class="study-question-meta"><span>第 '+(task.idx+1)+' / '+task.questionIds.length+' 题</span><span>'+e(f.diagnostic?'起点测试 · 不计排行':'方向键选择 · 确认作答')+'</span></div><div class="question-scroll"><h2 class="study-stem">'+e(q.stem)+'</h2>'+KBChildQuestion.visual(q)+'<div class="study-options">'+KBChildQuestion.options(q,answer&&answer.picked,answer,'data-study-option',f.diagnostic,answer&&answer.right)+'</div><div id="studyFeedback" class="study-feedback" role="status"></div></div><div class="learning-actions" id="studyActions"></div>';
  KBChildQuestion.fit(root.querySelector('.study-options'),q);if(f.selectionNotice){var notice=document.createElement('p');notice.className='study-muted';notice.textContent=f.selectionNotice;content.insertBefore(notice,content.firstChild);}
  var actions=root.querySelector('#studyActions'),feedback=root.querySelector('#studyFeedback');
  if(answer){
   feedback.dataset.result=f.diagnostic||answer.skipped?'recorded':answer.right?'right':'review';
   feedback.innerHTML=f.diagnostic?'<b>已记录，继续探索吧。</b>':'<b>'+e(answer.skipped?'记好了，下次再学。':answer.right?(answer.helped?'答对了，下次自己试试。':'答对了！'):'再练练。')+'</b>'+(answer.right?KBChildQuestion.details(q.analysis):'<button class="gbtn" id="studyExplain" aria-expanded="false">查看解析</button><div id="studyExplanation" hidden>'+KBChildQuestion.details(q.analysis)+'</div>');
   actions.innerHTML='<button class="gbtn primary" id="studyNext">'+(task.idx+1===task.questionIds.length?'完成这一轮':'下一题')+'</button>';
   root.querySelector('#studyNext').onclick=function(){act('studyNext');};
   var explain=root.querySelector('#studyExplain');if(explain)explain.onclick=function(){var box=root.querySelector('#studyExplanation');box.hidden=!box.hidden;explain.setAttribute('aria-expanded',String(!box.hidden));explain.textContent=box.hidden?'查看解析':'收起解析';root.querySelector('.study-options').innerHTML=KBChildQuestion.options(q,answer.picked,answer,'data-study-option',false,!box.hidden);box.scrollIntoView({block:'nearest'});};
  }else{
   actions.innerHTML='<button class="gbtn" id="studyHelp" aria-expanded="false">不会 / 没学过</button><div id="studyHelpChoices" class="question-help" hidden><button class="gbtn" id="studyUnknown">还不会</button><button class="gbtn" id="studyUnlearned">没学过</button><button class="gbtn" id="studyHint">给一点提示</button></div>';
   root.querySelectorAll('[data-study-option]').forEach(function(b){b.onclick=function(){act('studyAnswer',{questionId:q.id,picked:b.dataset.studyOption});};});
   root.querySelector('#studyHelp').onclick=function(){var choices=root.querySelector('#studyHelpChoices');choices.hidden=!choices.hidden;this.setAttribute('aria-expanded',String(!choices.hidden));if(!choices.hidden)choices.querySelector('button').focus();};
   ['Unknown','Unlearned'].forEach(function(name){root.querySelector('#study'+name).onclick=function(){act('studyAnswer',{questionId:q.id,skip:name==='Unknown'?'unknown':'unlearned'});};});
   root.querySelector('#studyHint').onclick=function(){try{call('studyHint',{},true);feedback.textContent=q.tip||'先读清分类标准，再检查每个物品的特征。';root.querySelector('#studyHelpChoices').hidden=true;root.querySelector('#studyHelp').setAttribute('aria-expanded','false');root.querySelector('#studyHelp').focus();}catch(err){feedback.textContent=err.message;}};
  }
  if(window.KBTutor)window.KBTutor.update(q,{childId:env.childId,gate:{tutorEnabled:true}},!!answer,actions);
  if(f.budgetSeconds&&f.videoSeconds+(f.studyActiveSeconds||0)>=f.budgetSeconds){var b=document.createElement('button');b.className='gbtn';b.dataset.studyBudget='1';b.textContent='本次时间到了，保存进度';b.onclick=function(){act('studyBudgetFinish');};actions.appendChild(b);}
  return true;
 }
 window.KBStudyUI={render:render,budget:function(root,snapshot,done){var f=snapshot.task&&snapshot.task.flow,holder=root.querySelector('#studyActions');if(f&&holder&&f.budgetSeconds&&(f.videoSeconds||0)+(f.studyActiveSeconds||0)>=f.budgetSeconds&&!root.querySelector('[data-study-budget]')){var b=document.createElement('button');b.className='gbtn';b.dataset.studyBudget='1';b.textContent='时间到了，保存本次进度';b.onclick=done;holder.appendChild(b);}}};
})();
