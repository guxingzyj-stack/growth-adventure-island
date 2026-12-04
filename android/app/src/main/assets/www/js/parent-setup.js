/* Four steps, explicit final save, child-scoped revision and recoverable drafts. */
(function(){'use strict';
 var A=window.KBParentAuth,F=window.KBFamily,C=window.KBTVCore,D=window.KBParentDomain,layer=null,entry=null,model=null,busy=false,step=0,books=[],sources={},curated=[],courses=[],lastFocus=null,sessionKey='',ticket=0,health=null,finished=false;
 var e=C.esc,clone=D.clone;
 function actor(){return A&&A.actor();}function conn(){return A&&A.connection();}
 function key(){return 'kb_quick_setup:'+((conn()||{}).base||'')+':'+((actor()||{}).id||'');}
 function readable(){return document.body.dataset.ready==='true'&&actor()&&actor().role!=='viewer';}
 async function api(path,body){var r=await fetch(conn().base+path,{method:body===undefined?'GET':'POST',headers:Object.assign({'Content-Type':'application/json'},A.headers(conn().base)),body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout?AbortSignal.timeout(15000):undefined,cache:'no-store'});var d=await r.json();if(!r.ok){if(r.status===401)A.expire();throw Error(d.error||'连接失败，请重试');}return d;}
 function persist(){if(model&&!finished)try{sessionStorage.setItem(sessionKey,JSON.stringify({model:model,step:step}));}catch(_){}}
 function status(text){var n=layer&&layer.querySelector('#setupMessage');if(n)n.textContent=text;}
 function field(id,label,value,key,old,hint){return '<label class="pfield"><span>'+label+'</span><select id="'+id+'" aria-describedby="'+id+'Hint">'+D.ruleChoiceOptions(key,value,old)+'</select><small id="'+id+'Hint">'+hint+'</small></label>';}
 function fits(b){return (!b.applicableGrades||!b.applicableGrades.length||b.applicableGrades.indexOf(model.grade)>=0)&&(!model.semester||['上册','下册'].indexOf(b.volume)<0||b.volume===(model.semester===1?'上册':'下册'));}
 function supported(b){return curated.some(function(p){return p.bookId===b.id;})||sources[b.id]&&sources[b.id].sourceLessons>0;}
 function options(){return books.filter(function(b){return fits(b)&&b.subject===model.subject&&(!model.preferred||/人教|统编/.test(b.publisher));}).sort(function(a,b){return Number(b.edition==='新教材')-Number(a.edition==='新教材')||a.title.localeCompare(b.title,'zh-CN');});}
 function savedCourseMode(){return model.config.gate.learning.automatic?'auto':'free';}
 function canKeepCourse(){var learning=model.config.gate.learning,profile=model.config.profile;return learning.enabled&&learning.confirmed&&model.mode===savedCourseMode()&&model.grade===profile.grade&&model.semester===profile.semester;}
 function keepCourse(){return model.bookId==='__saved__'&&canKeepCourse();}
 function practiceSubject(){if(model.practiceSubject!==undefined)return model.practiceSubject;return model.subject!==model.config.profile.subjects[0]?model.subject:'';}
 function practiceSubjectsList(){if(Array.isArray(model.practiceSubjects)&&model.practiceSubjects.length)return model.practiceSubjects;var single=practiceSubject();return single?[single]:model.config.profile.subjects;}
 function practiceLabel(){return practiceSubjectsList().join('、');}
 function selectedBook(){return books.find(function(b){return b.id===model.bookId;});}
 function stable(v){if(Array.isArray(v))return v.map(stable);if(v&&typeof v==='object')return Object.keys(v).sort().reduce(function(a,k){a[k]=stable(v[k]);return a;},{});return v;}
 function same(a,b){return JSON.stringify(stable(a))===JSON.stringify(stable(b));}
 function ruleCheck(prefix){var course=model.mode!=='practice';return '<dl class="setup-review">'+(prefix||'')+'<dt>观看间隔</dt><dd>'+model.interval+' 分钟</dd>'+(course?'<dt>学练用时</dt><dd>'+model.minutes+' 分钟</dd>':'')+'<dt>每轮题数</dt><dd>'+(course?'每课最多 ':'常规练习 ')+model.questions+' 道题</dd><dt>守护时段</dt><dd>'+e(model.activeFrom)+'–'+e(model.activeTo)+(model.bootQuiz?' · 开机先做题':'')+'</dd><dt>星芽精灵</dt><dd>'+(model.tutorEnabled?'已开启':'已关闭')+(model.tutorVoiceEnabled?' · 含语音读题':' · 仅文字')+'</dd></dl>';}
 function focusHeading(){var h=layer.querySelector('h2');if(h)h.focus();}
 function render(){if(!layer||!model)return;var titles=['选择孩子','选择课程与科目','设置时间与题数','核对并保存'];layer.innerHTML='<div class="setup-wrap"><header class="setup-head"><button type="button" class="pbtn" id="setupClose">'+(finished?'完成':'稍后设置')+'</button><span>'+(finished?'已保存':(step+1)+' / 4')+'</span></header><h2 tabindex="-1">'+(finished?'设置已完成':titles[step])+'</h2><p id="setupMessage" role="status"></p><div id="setupBody"></div><footer id="setupActions" class="setup-actions"></footer></div>';
  var body=layer.querySelector('#setupBody'),actions=layer.querySelector('#setupActions'),l=model.config.gate.learning;
  if(finished){body.innerHTML='<p>已同步到电视。</p>'+ruleCheck()+'<div class="onboarding-actions"><a class="pbtn" href="bank.html#aiConnectionSettings">配置星芽密钥</a><button type="button" class="pbtn" id="setupTestQuiz">试弹一道题</button></div><div id="setupHealth"></div>';actions.innerHTML='<button type="button" class="pbtn primary" id="setupDone">完成设置</button>';layer.querySelector('#setupDone').onclick=close;layer.querySelector('#setupTestQuiz').onclick=function(){triggerTestQuiz(function(text){status(text);});};if(F.viewing&&F.viewing().indexOf(model.createdId||model.child)<0){var viewing=document.createElement('button');viewing.type='button';viewing.id='setupViewers';viewing.className='pbtn';viewing.textContent='选择观看成员';viewing.onclick=function(){close();F.open(2);};body.appendChild(viewing);}showHealth();}
  else if(step===0){var children=F.children().filter(function(c){return !c.archived&&c.enabled!==false;});body.innerHTML='<label class="pfield"><span>孩子</span><select id="setupChild">'+children.map(function(c){return '<option value="'+e(c.id)+'"'+(model.child===c.id?' selected':'')+'>'+e(c.name)+'</option>';}).join('')+'<option value="new"'+(model.child==='new'?' selected':'')+'>＋ 添加孩子</option></select></label><label class="pfield" id="setupNameField"'+(model.child==='new'?'':' hidden')+'><span>孩子名字</span><input id="setupName" maxlength="20" value="'+e(model.name)+'"></label><div class="two-fields"><label class="pfield"><span>年级</span><select id="setupGrade">'+[1,2,3,4,5,6].map(function(g){return '<option value="'+g+'"'+(model.grade===g?' selected':'')+'>'+g+'年级</option>';}).join('')+'</select></label><label class="pfield"><span>册次</span><select id="setupSemester"><option value="1">上册</option><option value="2">下册</option><option value="0">全年</option></select></label></div><p class="pnote">按孩子在读课本选择。</p>';layer.querySelector('#setupSemester').value=model.semester;
   layer.querySelector('#setupChild').onchange=function(){chooseChild(this.value);};layer.querySelector('#setupName').oninput=function(){model.name=this.value;persist();};layer.querySelector('#setupGrade').onchange=function(){model.grade=+this.value;model.bookId='';persist();};layer.querySelector('#setupSemester').onchange=function(){model.semester=+this.value;model.bookId='';persist();};
  }else if(step===1){body.innerHTML='<label class="pfield"><span>任务方式</span><select id="setupMode"><option value="auto">系统安排学练</option><option value="free">孩子自由选课</option><option value="practice">只做练习</option></select></label><div id="setupBooks"'+(model.mode==='practice'?' hidden':'')+'><label class="pfield"><span>学科</span><select id="setupSubject">'+Array.from(new Set(books.map(function(b){return b.subject;}))).sort().map(function(s){return '<option>'+e(s)+'</option>';}).join('')+'</select></label><label class="pchip pchip-check"><input type="checkbox" id="setupPreferred"'+(model.preferred?' checked':'')+'>优先人教／统编教材</label><label class="pfield"><span>教材版本</span><select id="setupBook"></select></label><p class="pnote" id="setupBookNote"></p><label class="pchip pchip-check"><input id="setupBookConfirmed" type="checkbox"'+(model.confirmed?' checked':'')+'>确认与孩子课本一致</label></div><div id="setupPractice"'+(model.mode==='practice'?'':' hidden')+'><div class="pfield"><span>练习科目（可多选）</span><div class="pchips" id="setupPracticeChips">'+['语文','数学','英语'].map(function(s){var on=practiceSubjectsList().indexOf(s)>=0;return '<button type="button" class="pchip'+(on?' on':'')+'" data-setup-sub="'+s+'" aria-pressed="'+String(on)+'">'+s+'</button>';}).join('')+'</div></div><select id="setupPracticeSubject" hidden>'+(model.child==='new'?'':'<option value="">沿用当前科目 · '+e(model.config.profile.subjects.join('、'))+'</option>')+['语文','数学','英语'].map(function(s){return '<option>'+s+'</option>';}).join('')+'</select></div>';
   layer.querySelector('#setupMode').value=model.mode;layer.querySelector('#setupSubject').value=model.subject;layer.querySelector('#setupPracticeSubject').value=practiceSubject();
   function updateBooks(){var rows=options(),select=layer.querySelector('#setupBook');select.innerHTML='<option value="">请选择教材</option>'+(canKeepCourse()?'<option value="__saved__">沿用已选教材范围</option>':'')+rows.map(function(b){var available=supported(b),disabled=model.mode==='auto'&&!available;return '<option value="'+e(b.id)+'"'+(disabled?' disabled':'')+'>'+e(b.title)+(disabled?' · 暂缺配题':'')+'</option>';}).join('');if(!keepCourse()&&!rows.some(function(b){return b.id===model.bookId&&(model.mode!=='auto'||supported(b));})){model.bookId='';model.confirmed=false;}select.value=model.bookId;layer.querySelector('#setupBookConfirmed').parentNode.hidden=keepCourse();layer.querySelector('#setupBookConfirmed').checked=model.confirmed;layer.querySelector('#setupBookNote').textContent=rows.length?'核对出版社与上下册。':'暂无匹配教材，可关闭“优先人教／统编”查看全部。';}
   layer.querySelector('#setupMode').onchange=function(){var wasPractice=model.mode==='practice';model.mode=this.value;var willPractice=model.mode==='practice';if(wasPractice!==willPractice){var counts=model.questionChoices||(model.questionChoices={});counts[wasPractice?'practice':'course']=model.questions;var g=model.config.gate;model.questions=counts[willPractice?'practice':'course']||(willPractice?g.batchQuestions:g.learning.questions);}model.confirmed=false;if(model.mode==='practice'&&['语文','数学','英语'].indexOf(model.subject)<0)model.subject='数学';persist();render();};layer.querySelector('#setupSubject').onchange=function(){model.subject=this.value;model.bookId='';model.confirmed=false;updateBooks();persist();};layer.querySelector('#setupPreferred').onchange=function(){model.preferred=this.checked;updateBooks();persist();};layer.querySelector('#setupBook').onchange=function(){model.bookId=this.value;model.confirmed=false;updateBooks();persist();};layer.querySelector('#setupBookConfirmed').onchange=function(){model.confirmed=this.checked;persist();};layer.querySelector('#setupPracticeSubject').onchange=function(){model.practiceSubject=this.value;if(this.value)model.practiceSubjects=[this.value];persist();};
   layer.querySelectorAll('[data-setup-sub]').forEach(function(btn){btn.onclick=function(){var sub=btn.dataset.setupSub,list=practiceSubjectsList().slice(),idx=list.indexOf(sub);if(idx>=0){if(list.length<=1){status('请至少保留一个科目');return;}list.splice(idx,1);}else list.push(sub);model.practiceSubjects=list;model.practiceSubject='';status('');layer.querySelectorAll('[data-setup-sub]').forEach(function(c){var on=list.indexOf(c.dataset.setupSub)>=0;c.classList.toggle('on',on);c.setAttribute('aria-pressed',String(on));});persist();};});updateBooks();
  }else if(step===2){var courseMode=model.mode!=='practice';body.innerHTML='<section class="rule-quantity rule-time"><h3>时间设置</h3>'+field('setupInterval','看多久出题',model.interval,'interval',model.config.gate.intervalMinutes,'累计观看满时弹出任务。')+(courseMode?field('setupMinutes','单次学练用时',model.minutes,'study',l.minutes,'单轮学练目标时长。'):'')+'</section><section class="rule-quantity rule-questions"><h3>题数设置</h3>'+field('setupQuestions',courseMode?'每课最多几题':'每轮做几题',model.questions,'questions',courseMode?l.questions:model.config.gate.batchQuestions,'修改后从下一轮生效。')+'</section><details class="pdetails setup-more"><summary>守护时段与星芽开关（可按需调整）</summary><div class="two-fields"><label class="pfield"><span>开始时间</span><input type="text" id="setupFrom" value="'+e(model.activeFrom)+'" placeholder="08:00" maxlength="5"></label><label class="pfield"><span>结束时间</span><input type="text" id="setupTo" value="'+e(model.activeTo)+'" placeholder="22:00" maxlength="5"></label></div><p><button type="button" class="pbtn" id="setupAllDay">设为全天（08:00–22:00）</button></p><label class="pchip pchip-check"><input type="checkbox" id="setupBootQuiz"'+(model.bootQuiz?' checked':'')+'>开机先做一组题</label><label class="pchip pchip-check"><input type="checkbox" id="setupTutorEnabled"'+(model.tutorEnabled?' checked':'')+'>允许召唤星芽讲题</label><label class="pchip pchip-check"><input type="checkbox" id="setupTutorVoiceEnabled"'+(model.tutorVoiceEnabled?' checked':'')+'>开启语音问答与读题</label></details>';['Interval','Minutes','Questions'].forEach(function(n){var input=layer.querySelector('#setup'+n);if(input)input.onchange=function(){model[n.toLowerCase()]=+this.value;persist();};});
   layer.querySelector('#setupFrom').oninput=function(){model.activeFrom=this.value.trim();persist();};layer.querySelector('#setupTo').oninput=function(){model.activeTo=this.value.trim();persist();};
   layer.querySelector('#setupAllDay').onclick=function(){model.activeFrom='08:00';model.activeTo='22:00';layer.querySelector('#setupFrom').value='08:00';layer.querySelector('#setupTo').value='22:00';persist();};
   layer.querySelector('#setupBootQuiz').onchange=function(){model.bootQuiz=this.checked;model.bootQuizDirty=true;persist();};
   layer.querySelector('#setupTutorEnabled').onchange=function(){model.tutorEnabled=this.checked;persist();};
   layer.querySelector('#setupTutorVoiceEnabled').onchange=function(){model.tutorVoiceEnabled=this.checked;persist();};
  }else{var b=selectedBook();body.innerHTML=ruleCheck('<dt>孩子</dt><dd>'+e(model.name)+' · '+model.grade+'年级</dd><dt>方式</dt><dd>'+e(model.mode==='auto'?'系统安排学练':model.mode==='free'?'自由选课':'只做练习')+'</dd>'+(model.mode==='practice'?'<dt>科目</dt><dd>'+e(practiceLabel())+'</dd>':'<dt>教材</dt><dd>'+e(keepCourse()?'沿用当前教材范围':b&&b.title)+'</dd>'))+'<p id="setupScopeNote" class="pnote"></p><div id="setupHealth"></div>';showHealth();var scopeNote=layer.querySelector('#setupScopeNote');if(scopeNote){var changed=model.config.profile.grade!==model.grade||model.config.profile.semester!==model.semester;scopeNote.textContent=changed?'年级或册次已变，历史学习记录保留。':'';}}
  if(!finished){actions.innerHTML=(step?'<button type="button" class="pbtn" id="setupPrev">上一步</button>':'')+'<button type="button" class="pbtn primary" id="setupNext">'+(step===3?'保存到电视':'下一步')+'</button>';if(step)layer.querySelector('#setupPrev').onclick=function(){if(busy)return;step--;persist();render();focusHeading();};layer.querySelector('#setupNext').onclick=next;}
  layer.querySelector('#setupClose').onclick=close;layer.querySelectorAll('button,input,select').forEach(function(el){el.disabled=busy;});
 }
 function check(){if(step===0){if(model.child==='new'&&!model.name.trim())return '请填写孩子名字';if(!(model.grade>=1&&model.grade<=6))return '请选择年级';}if(step===1&&model.mode==='practice'&&!practiceSubjectsList().length)return '请至少选择一个科目';if(step===1&&model.mode!=='practice'&&!keepCourse()){var b=selectedBook();if(!b||!fits(b))return '请选择适用教材';if(model.mode==='auto'&&!supported(b))return '本册暂缺配题，请换教材或自由选课';if(!model.confirmed)return '请勾选确认与孩子课本一致';}if(step===2){var g=model.config.gate,course=model.mode!=='practice';if(!D.validRuleChoice('interval',model.interval,g.intervalMinutes))return '请选择观看间隔';if(!D.validRuleChoice('questions',model.questions,course?g.learning.questions:g.batchQuestions))return '请选择题数';if(course&&!D.validRuleChoice('study',model.minutes,g.learning.minutes))return '请选择学练用时';}return '';}
 async function next(){if(busy)return;var error=check();if(error){status(error);return;}if(step<3){step++;persist();render();focusHeading();if(step===3)refreshHealth();}else await save();}
 function showHealth(){var mount=layer&&layer.querySelector('#setupHealth');if(!mount)return;if(!health){mount.innerHTML='<p class="pnote">暂未读到电视状态。</p>';return;}mount.innerHTML='<h3>电视状态</h3><p>'+e(health.setupTrialRenderedAt>0?'本版本已显示过验机样题':health.displayAvailable&&health.webViewAvailable?'等待试弹验机':'请检查题页显示权限与网页组件')+' · '+e(health.running&&health.enabled?'守护运行中':health.enabled?'守护服务待恢复':'守护未开启')+'</p>'+(finished&&!health.running?'<button type="button" class="pbtn" id="setupStartGuard">开启守护</button>':'');var start=mount.querySelector('#setupStartGuard');if(start)start.onclick=async function(){start.disabled=true;try{await api('/api/service',{action:'start'});await refreshHealth();status(health&&health.running&&health.enabled?'守护已开启':'已请求开启，请看电视');}catch(err){status(err.message);}finally{start.disabled=false;}};}
 async function refreshHealth(){try{health=await api('/api/device-health');showHealth();}catch(_){health=null;showHealth();}}
 function readFailure(error,retry){
  layer.innerHTML='<div class="setup-wrap"><h2 tabindex="-1">暂时无法设置</h2><p role="status"></p><button class="pbtn primary" type="button" id="setupRetry">重新读取</button><button class="pbtn" type="button" id="setupBack">返回</button></div>';
  layer.querySelector('p').textContent=A.errorText?A.errorText(error):error.message;
  layer.querySelector('#setupRetry').onclick=retry;layer.querySelector('#setupBack').onclick=close;focusHeading();
 }
 async function chooseChild(id){
  if(busy)return;
  busy=true;var mine=++ticket,previous=model;
  layer.innerHTML='<div class="setup-wrap"><p role="status">正在读取…</p></div>';
  try{
   var child=F.children().find(function(c){return c.id===id;});
   var s=id==='new'?{config:C.defaults(),revision:''}:await api('/api/settings?child='+encodeURIComponent(id));
   if(mine!==ticket||layer.hidden||!readable())return;
   var gate=s.config.gate,profile=s.config.profile,learning=gate.learning;
   if(id==='new'&&previous)gate.bootQuiz=previous.config.gate.bootQuiz;
   var mode=learning.enabled?(learning.automatic?'auto':'free'):(id==='new'?'auto':'practice');
   model={child:id,name:child?child.name:'',username:'kid'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),
    config:D.editable(s.config),revision:s.revision,grade:profile.grade,semester:profile.semester,subject:profile.subjects[0],practiceSubject:id==='new'?profile.subjects[0]:'',
    practiceSubjects:(profile.subjects&&profile.subjects.length?profile.subjects.slice():['语文']),
    mode:mode,bookId:id!=='new'&&learning.enabled&&learning.confirmed?'__saved__':(learning.bookIds||[])[0]||'',preferred:true,confirmed:false,
    interval:gate.intervalMinutes,minutes:learning.minutes,questions:mode==='practice'?gate.batchQuestions:learning.questions,
    activeFrom:gate.activeFrom||'19:00',activeTo:gate.activeTo||'21:30',bootQuiz:gate.bootQuiz!==false,bootQuizDirty:false,
    tutorEnabled:gate.tutorEnabled!==false,tutorVoiceEnabled:!!gate.tutorVoiceEnabled};
   step=0;persist();busy=false;render();focusHeading();
  }catch(err){if(mine===ticket&&!layer.hidden&&readable())readFailure(err,function(){chooseChild(id);});}
  finally{if(mine===ticket)busy=false;}
 }
 async function configuration(){var cfg=clone(model.config),p=cfg.profile,l=cfg.gate.learning,changed=p.grade!==model.grade||p.semester!==model.semester;p.grade=model.grade;p.semester=model.semester;if(changed){p.unitIds=[];l.bookIds=[];l.courseIds=[];l.automaticCourseIds=[];l.confirmed=false;}
  cfg.gate.intervalMinutes=model.interval;cfg.gate.setupVersion=1;
  var timeRe=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  cfg.gate.activeFrom=timeRe.test(model.activeFrom||'')?model.activeFrom:cfg.gate.activeFrom;
  cfg.gate.activeTo=timeRe.test(model.activeTo||'')?model.activeTo:cfg.gate.activeTo;
  if('bootQuiz' in cfg.gate||model.bootQuizDirty)cfg.gate.bootQuiz=!!model.bootQuiz;
  cfg.gate.tutorEnabled=!!model.tutorEnabled;
  cfg.gate.tutorVoiceEnabled=!!model.tutorVoiceEnabled;
  if(model.mode==='practice'){
   var nextSubs=practiceSubjectsList();
   if(nextSubs.length&&JSON.stringify(p.subjects)!==JSON.stringify(nextSubs)){p.subjects=nextSubs.slice();p.unitIds=[];}
   cfg.gate.batchQuestions=model.questions;if(l.enabled){l.enabled=false;l.automatic=false;}
  }else if(keepCourse()){l.minutes=model.minutes;l.questions=model.questions;}
  else{var book=selectedBook();if(!book||!fits(book)||!model.confirmed)throw Error('请重新核对教材');l.enabled=true;l.confirmed=true;l.minutes=model.minutes;l.questions=model.questions;l.bookIds=Array.from(new Set((l.bookIds||[]).concat(book.id)));l.automatic=model.mode==='auto';
   if(l.automatic){var source=sources[book.id],rows;if(source&&!source.handledByCurated&&source.sourceLessons>0)rows=(await api('/'+source.courseFile)).courses;else {rows=courses.filter(function(c){return c.bookId===book.id;});if(p.subjects.indexOf(book.subject)<0)p.subjects.push(book.subject);if(p.types.indexOf('choice')<0)p.types.push('choice');p.unitIds=[];}if(!rows||!rows.length)throw Error('本册暂缺配题，请换教材');l.automaticCourseIds=rows.map(function(c){return c.id;});l.courseIds=Array.from(new Set(l.courseIds.concat(l.automaticCourseIds)));l.primaryChoiceConfirmed=true;}
  }
  var errors=D.validate(cfg);if(errors.length)throw Error(errors[0]);return cfg;
 }
 async function save(){busy=true;render();status('正在保存…');try{
  var expected=await configuration();
  if(model.child==='new'&&!model.createdId){var family=await api('/api/family'),found=family.children.find(function(c){return c.username===model.username;});if(!found){family=await api('/api/family',{action:'add',name:model.name.trim(),username:model.username,grade:model.grade,expectedRevision:family.revision});found=family.children.find(function(c){return c.username===model.username;});}if(!found)throw Error('孩子未添加，请重试');model.createdId=found.id;persist();}
  var child=model.createdId||model.child,latest=await api('/api/settings?child='+encodeURIComponent(child));
  if(!model.createdId&&latest.revision!==model.revision&&!same(D.editable(latest.config),expected))throw Error('设置已被修改，请重新读取');
  if(!same(D.editable(latest.config),expected))await api('/api/settings?child='+encodeURIComponent(child),{expectedRevision:latest.revision,config:expected});
  var echo=await api('/api/settings?child='+encodeURIComponent(child));if(!same(D.editable(echo.config),expected))throw Error('保存未确认，请重新读取');
  finished=true;sessionStorage.removeItem(sessionKey);await F.load(conn());F.select(child);window.dispatchEvent(new Event('kb-study-changed'));busy=false;render();focusHeading();await refreshHealth();
  if(expected.gate.learning.enabled&&expected.gate.learning.automatic&&!keepCourse())try{await api('/api/study?child='+encodeURIComponent(child),{action:'prepare'});}catch(_){status('规则已保存，首次配题请检查智能服务');}
 }catch(err){busy=false;if(!layer||layer.hidden||!model)return;render();status((model.createdId?'孩子已添加，规则未确认。':'')+(A.errorText?A.errorText(err):err.message));var reload=document.createElement('button');reload.type='button';reload.className='pbtn';reload.textContent='重新读取';reload.onclick=function(){if(confirm('放弃本次设置，读取最新规则？'))chooseChild(model.createdId||model.child);};layer.querySelector('#setupActions').appendChild(reload);persist();}}
 function close(){if(busy)return;ticket++;persist();if(layer)layer.hidden=true;document.body.classList.remove('setup-panel-open');if(lastFocus&&lastFocus.isConnected)lastFocus.focus();finished=false;syncEntry();}
 async function open(){if(!readable())return;if(document.body.dataset.dirty==='true'){entry.querySelector('p').textContent='请先保存或还原当前修改';return;}if(document.body.classList.contains('family-panel-open'))return;lastFocus=document.activeElement;sessionKey=key();finished=false;health=null;var opening=++ticket;
  if(!layer){layer=document.createElement('section');layer.className='setup-layer';layer.setAttribute('role','dialog');layer.setAttribute('aria-modal','true');layer.setAttribute('aria-label','快速设置');layer.hidden=true;document.body.appendChild(layer);layer.addEventListener('keydown',function(ev){if(ev.key==='Escape'){ev.preventDefault();close();}if(ev.key==='Tab'){var list=[].slice.call(layer.querySelectorAll('button,input,select,summary,a,[tabindex="-1"]')).filter(function(el){return !el.disabled&&el.tabIndex>=0&&el.getClientRects().length;});if(ev.shiftKey&&document.activeElement===list[0]){ev.preventDefault();list[list.length-1].focus();}else if(!ev.shiftKey&&document.activeElement===list[list.length-1]){ev.preventDefault();list[0].focus();}}});}
  model=null;layer.hidden=false;document.body.classList.add('setup-panel-open');layer.innerHTML='<div class="setup-wrap"><p>正在读取…</p></div>';
  try{if(!books.length){var values=await Promise.all([api('/data/official-catalog.json'),api('/data/curricula/primary-index.json'),api('/data/curricula/index.json'),api('/data/courses.json')]);books=values[0].books;values[1].books.forEach(function(b){sources[b.bookId]=b;});curated=values[2].ready;courses=values[3].courses;}
   if(opening!==ticket||!readable()||layer.hidden)return;var old;try{old=JSON.parse(sessionStorage.getItem(sessionKey)||'null');}catch(_){}if(old&&old.model&&(old.model.child==='new'||F.children().some(function(c){return c.id===old.model.child&&!c.archived&&c.enabled!==false;}))){model=old.model;step=Math.min(3,old.step||0);render();}else await chooseChild(F.id());focusHeading();
  }catch(err){if(!layer||layer.hidden||opening!==ticket)return;readFailure(err,open);}
 }
 function syncEntry(){if(!entry){var mount=document.getElementById('settingsForm');if(!mount)return;entry=document.createElement('section');entry.className='pcard connected-only setup-entry';entry.dataset.page='setup';entry.innerHTML='<div class="card-heading"><div><h2>四步快速向导</h2><p class="pnote">按步骤选孩子、课本与时间</p></div><button class="pbtn primary" type="button">开始设置</button></div>';mount.before(entry);entry.querySelector('button').onclick=open;}entry.hidden=!readable();entry.querySelector('button').textContent=sessionStorage.getItem(key())?'继续设置':'开始设置';}
 window.addEventListener('kb-parent-expired',function(){ticket++;if(layer){layer.hidden=true;layer.innerHTML='';}document.body.classList.remove('setup-panel-open');model=null;busy=false;sessionStorage.removeItem('kb_first_setup');});
 new MutationObserver(function(){syncEntry();if(readable()&&sessionStorage.getItem('kb_first_setup')==='1'){sessionStorage.removeItem('kb_first_setup');open();}}).observe(document.body,{attributes:true,attributeFilter:['data-ready']});
 function onboardingKey(name){return 'kb_onboarding_'+name+':'+((conn()||{}).base||'');}
 function prefGet(name){try{return localStorage.getItem(onboardingKey(name))==='1';}catch(_){return false;}}
 function prefSet(name,on){try{if(on)localStorage.setItem(onboardingKey(name),'1');else localStorage.removeItem(onboardingKey(name));}catch(_){}}
 var trialBusy=false;
 async function triggerTestQuiz(onMsg){
  if(!readable()||trialBusy)return;
  trialBusy=true;
  var id='trial-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  onMsg('正在等待电视显示验机样题…');
  try{
   var result=await api('/api/setup-trial',{requestId:id});
   if(result.requestId!==id||result.rendered!==true||!(result.renderedAt>0))throw Error('尚未收到本次样题的显示回执，请查看电视后重试。');
   onMsg('电视已显示本次验机样题，可以用遥控器作答。');
   await refreshHealth();
  }catch(err){onMsg(err.message||'验机失败，请重试。',true);}
  finally{trialBusy=false;await refreshOnboarding();}
 }
 var onboardingCard=null,onboardingBusy=false,onboardingNote='',onboardingOpen=false,onboardingRevision=0;
 function ensureOnboardingCard(){
  if(onboardingCard)return onboardingCard;
  var anchor=document.getElementById('topHub')||document.getElementById('deviceSummary');if(!anchor)return null;
  onboardingCard=document.createElement('section');onboardingCard.id='onboardingCard';onboardingCard.className='pcard connected-only onboarding-card';onboardingCard.dataset.page='board';
  anchor.after(onboardingCard);return onboardingCard;
 }
 async function refreshOnboarding(){
  var revision=++onboardingRevision;
  var card=ensureOnboardingCard();if(!card)return;
  if(!readable()||prefGet('dismissed')){card.hidden=true;return;}
  var child=F&&F.id?F.id():'';
  var results=await Promise.all([
   api('/api/settings'+(child?'?child='+encodeURIComponent(child):'')).catch(function(){return null;}),
   api('/api/device-health').catch(function(){return null;}),
   api('/api/ai/status').catch(function(){return null;})
  ]);
  if(!readable()||prefGet('dismissed')){card.hidden=true;return;}
  if(revision!==onboardingRevision)return;
  var settings=results[0],dev=results[1],ai=results[2];
  var cfg=settings&&settings.config||{},gate=cfg.gate||{},prof=cfg.profile||{};
  var scopeDone=!!(gate.setupVersion>=1||(prof.subjects&&prof.subjects.length&&prof.grade));
  var timeDone=!!(gate.setupVersion>=1&&gate.intervalMinutes&&gate.activeFrom&&gate.activeTo);
  var aiSkipped=prefGet('skip_ai');
  var aiDone=!!(aiSkipped||(ai&&(ai.verified||ai.ttsVerified)));
  var guardDone=!!(dev&&dev.running&&dev.enabled);
  var testedDone=!!(dev&&dev.setupTrialRenderedAt>0);
  var items=[
   {title:'1. 孩子与课本范围',done:scopeDone,note:(prof.grade?prof.grade+'年级 · ':'')+((prof.subjects||[]).join('、')||'待选'),action:'wizard0',btn:scopeDone?'修改':'设置'},
   {title:'2. 观看间隔与时段',done:timeDone,note:'每 '+(gate.intervalMinutes||'—')+' 分钟 · '+(gate.activeFrom||'19:00')+'–'+(gate.activeTo||'21:30'),action:'wizard2',btn:timeDone?'调整':'设置'},
   {title:'3. 星芽讲题与读题',done:aiDone,note:aiSkipped?'暂只用内置题库':(ai&&ai.configured?(ai.verified?'已就绪':'待测试'):'可选配置'),action:'ai',btn:aiDone?'查看':'去配置'},
   {title:'4. 电视守护开关',done:guardDone,note:guardDone?'运行正常':'尚未开启',action:'guard',btn:guardDone?'已开启':'开启'},
   {title:'5. 试弹一题验机',done:testedDone,note:testedDone?'电视已显示本版本样题':'等待电视实际显示样题',action:'test',btn:testedDone?'再试':'试弹一题'}
  ];
  var doneCount=items.filter(function(x){return x.done;}).length;
  if(doneCount===items.length){prefSet('dismissed',true);card.hidden=true;return;}
  card.hidden=false;
  var nextTodo=items.find(function(x){return !x.done;});
  var pct=Math.round((doneCount*100)/items.length);
  var shouldOpen=onboardingOpen||doneCount<=1;
  card.innerHTML='<details class="onboarding-details"'+(shouldOpen?' open':'')+'><summary class="onboarding-summary"><div class="onb-sum-left"><span class="onboarding-count">'+doneCount+'/'+items.length+'</span><div><b>新装机引导</b><small>'+(nextTodo?'还差：'+e(nextTodo.title.replace(/^\d+\.\s*/,'')):'即将完成')+'</small></div></div><div class="onb-sum-right"><div class="pbar onb-mini-bar"><i style="width:'+pct+'%"></i></div><span class="onb-toggle-hint">明细</span></div></summary>'+
   '<div class="onboarding-body"><ul class="onboarding-list">'+items.map(function(x,i){
    var extra=!x.done&&x.action==='ai'?'<button type="button" class="pbtn" data-onb-skip-ai="1">跳过</button>':'';
    return '<li class="onboarding-item"><div class="onboarding-main"><span class="onboarding-badge '+(x.done?'is-done':'is-todo')+'">'+(x.done?'已就绪':'待设')+'</span><div><b>'+e(x.title)+'</b><small>'+e(x.note)+'</small></div></div><div class="onboarding-row-btns">'+extra+(x.action==='ai'?'<a class="pbtn" href="bank.html#aiConnectionSettings">'+e(x.btn)+'</a>':'<button type="button" class="pbtn" data-onb-act="'+x.action+'" data-idx="'+i+'"'+(onboardingBusy?' disabled':'')+'>'+e(x.btn)+'</button>')+'</div></li>';
   }).join('')+'</ul>'+
   (onboardingNote?'<p class="pnote" role="status">'+e(onboardingNote)+'</p>':'')+
   '<div class="onboarding-actions"><button type="button" class="pbtn primary" id="onbStartWizard">按向导设置</button><button type="button" class="pbtn" id="onbDismiss">收起引导</button></div></div></details>';
  var det=card.querySelector('.onboarding-details');
  if(det)det.ontoggle=function(){onboardingOpen=det.open;};
  card.querySelector('#onbStartWizard').onclick=function(){open();};
  card.querySelector('#onbDismiss').onclick=function(){prefSet('dismissed',true);card.hidden=true;};
  card.querySelectorAll('[data-onb-skip-ai]').forEach(function(b){b.onclick=function(){prefSet('skip_ai',true);refreshOnboarding();};});
  card.querySelectorAll('[data-onb-act]').forEach(function(b){b.onclick=async function(){
   var act=b.dataset.onbAct;
   if(act==='wizard0'||act==='wizard2'){await open();if(act==='wizard2'&&model){step=2;render();}return;}
   if(onboardingBusy)return;onboardingBusy=true;onboardingOpen=true;
   try{
    if(act==='guard'){await api('/api/service',{action:'start'});await refreshHealth();onboardingNote=health&&health.enabled&&health.running?'已开启电视守护。':'已请求开启，等待电视确认。';}
    else if(act==='test'){await triggerTestQuiz(function(t){onboardingNote=t;refreshOnboarding();});}
   }catch(err){onboardingNote=A.errorText?A.errorText(err):err.message;await refreshOnboarding();}
   finally{onboardingBusy=false;await refreshOnboarding();}
  };});
 }
 function bindResetSetup(){
  var btn=document.getElementById('btnResetSetup');
  if(!btn||btn.dataset.bound)return;
  btn.dataset.bound='1';
  btn.onclick=async function(){
   if(!readable())return;
   if(!window.confirm('重新打开当前孩子的装机引导？现有规则、计时、待答题和学习记录都会保留。'))return;
   btn.disabled=true;
   try{
    var child=F&&F.id?F.id():'';
    await api('/api/reset'+(child?'?child='+encodeURIComponent(child):''),{resetSetup:true});
    prefSet('dismissed',false);prefSet('tested',false);prefSet('skip_ai',false);onboardingOpen=true;
    try{sessionStorage.removeItem(key());}catch(_){}
    onboardingNote='已重置初始设置，请按步骤完成设置。';
    window.dispatchEvent(new Event('kb-study-changed'));
    var boardTab=document.querySelector('#pTabs [data-page="board"]');
    if(boardTab)boardTab.click();
    await refreshOnboarding();
    await open();
   }catch(err){alert(A.errorText?A.errorText(err):err.message);}
   finally{btn.disabled=false;}
  };
 }
 new MutationObserver(function(){refreshOnboarding();}).observe(document.body,{attributes:true,attributeFilter:['data-ready']});
 window.addEventListener('kb-family-updated',function(){syncEntry();refreshOnboarding();});
 window.addEventListener('kb-study-changed',refreshOnboarding);
 syncEntry();refreshOnboarding();bindResetSetup();
 window.KBQuickSetup={open:open,testQuiz:triggerTestQuiz};
})();
