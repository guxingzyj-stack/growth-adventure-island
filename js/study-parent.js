/* Phone study overview. Child-scoped requests discard stale responses after a switch. */
(function(){'use strict';
 var F=window.KBFamily,A=window.KBParentAuth,C=window.KBTVCore,epoch=0,busy=false,lastStamp='',visibleChild='',labels={unknown:'还未评估',learn:'需要补学',consolidate:'继续巩固',mastered:'已经掌握'},modes={learn:'只学习',practice:'只练习',both:'先学后练'};
 function e(s){return C.esc(String(s==null?'':s));}
 function rotation(r){if(!r)return '';function rate(n,d){return d?Math.round(100*n/d)+'%':'暂无记录';}return '<details class="pdetails" data-rotation-summary><summary>练习轮换与题量</summary><p>近7天原题重复率 '+rate(r.repeatCount,r.sampleCount)+' · 同题组重复率 '+rate(r.familyRepeatCount,r.sampleCount)+'</p><p>其中计划复习 '+r.plannedReviewCount+'题；普通练习原题重复率 '+rate(r.ordinaryRepeatCount,r.ordinaryCount)+'。</p><p>当前规则范围剩余未练原题 '+r.unseen+' / '+r.total+' 道。</p><small>升级后开始记录，最多保留600条首次作答。原题按7天、同题组按24小时回看统计；复习也会计入总重复率。同题组识别明显的换数字、常用姓名和配套变式，不等于全部语义相似题。'+e(r.scope)+'</small>'+(r.coverage&&r.coverage.lowDiversityCount?'<p>已开放的自动计划中，'+r.coverage.lowDiversityCount+' / '+r.coverage.courses+'课的题组不足本轮目标，系统会减少题量。优先补充不同形式：'+r.coverage.examples.map(function(c){return e(c.title)+'（'+c.families+'组）';}).join('、')+'。</p>':'')+'</details>';}
 function mounts(){return [].slice.call(document.querySelectorAll('[data-study-parent]'));}
 function request(path,body){var conn=A.connection();if(!conn) return Promise.reject(Error('请先登录电视'));var ctrl=typeof AbortController==='function'?new AbortController():null,t=setTimeout(function(){if(ctrl)ctrl.abort();},10000);return fetch(conn.base+path,{method:body?'POST':'GET',headers:Object.assign({'Content-Type':'application/json'},A.headers(conn.base)),body:body?JSON.stringify(body):undefined,cache:'no-store',signal:ctrl?ctrl.signal:undefined}).then(function(r){return r.json().then(function(v){if(!r.ok){if(r.status===401)A.expire();throw Error(v.error||'读取失败，请重新登录后重试');}return v;});}).then(function(v){clearTimeout(t);return v;},function(err){clearTimeout(t);throw err;});}
 function render(d,id){if(id!==visibleChild||id!==F.id())return;var stamp=id+'|'+JSON.stringify(d)+'|'+JSON.stringify(F.actor());if(lastStamp===stamp)return;lastStamp=stamp;var child=F.selected(),actor=F.actor(),readOnly=!actor||actor.role==='viewer'||child.archived||child.enabled===false;
  mounts().forEach(function(m){var setup=m.dataset.studyParent==='setup',plan=d.plan||[],next=plan[0],history=(d.history||[]).slice(-5).reverse();
   var failedCourse=(d.preparation||[]).find(function(item){return item.status&&['error','interrupted','outdated'].indexOf(item.status.state)>=0;});
   var ruleNotes=[];
   if(d.enabled&&d.available)ruleNotes.push(d.diagnosedAt?'每次练习后调整；按1、3、7天安排后续复习。':'每段约2—9题，不一次考完整册；没学过、不会、获得帮助会分别记录，不计排名和积分。');
   if(d.enabled&&d.available&&d.message)ruleNotes.push(d.message);
   if(d.progress)ruleNotes.push('未评估不代表不会，也不计为掌握。');
   m.innerHTML='<div class="card-heading"><h2>'+(setup?'自动学练计划':'下一步学什么')+'</h2><span class="study-phone-badge '+(d.enabled&&d.available?'is-active':'')+'">'+e(d.enabled&&d.available?'已开启':d.supported?'待设置':'自由选课')+'</span></div><p class="pdesc">'+e(child.name)+' · '+e(d.supported?d.scopeTitle:'当前范围尚无自动诊断配套')+'</p>'+
    (d.progress?'<div class="study-stat-pills"><span class="stat-pill">已评估 <b>'+d.progress.assessed+'/'+d.progress.total+'</b></span><span class="stat-pill is-green">已掌握 <b>'+d.progress.mastered+'</b></span><span class="stat-pill is-amber">待复习 <b>'+d.progress.due+'</b></span></div>':'')+
    (!d.enabled||!d.available?'<p class="study-compact-note">'+e(d.supported?'家长选择范围，系统安排学练。':d.message)+'</p>':next?'<article class="study-phone-next"><small>'+e(next.kind==='diagnostic'?'起点测试':next.kind==='review'?'到期复习':modes[next.mode]||'学习任务')+'</small><h3>'+e(next.title)+'</h3><p>'+e(next.reason)+'</p></article>':d.preparing?'<p role="status">正在备题，准备好后电视会自动显示任务。</p>':!d.preparationError?'<p>当前范围暂无可练题。可稍后再看，或查看课程配题。</p><a class="pbtn" href="courses.html">查看课程配题</a>':'')+
    (d.preparationError?'<p role="status"><strong>'+e(failedCourse?failedCourse.title+' · 备题未完成':'备题未完成')+'</strong><br>'+e(d.preparationError)+'</p>':'')+
    (d.preparationError&&actor&&actor.role==='owner'&&!readOnly?'<a class="pbtn" href="bank.html#aiConnectionSettings">检查智能服务</a>':'')+
    (d.supported&&(!d.enabled||!d.fullSemester)&&!readOnly?'<button type="button" class="pbtn primary" data-study-enable>'+e(d.dynamicSource?'开启按课自动学练':d.contentComplete===false?'开启已配套课时计划':'开启全册自动计划')+'</button><p class="pnote study-compact-note">将开放'+e(d.dynamicSource?'当前可按目标准备的':d.contentComplete===false?'当前已配套的':'本册全部单元和')+e(d.fullCourseCount)+'个课时，分段评估与间隔复习。</p>':'')+
    (d.preparationError&&!d.preparing&&!readOnly?'<button class="pbtn" type="button" data-study-retry>重新准备本段练习</button>':'')+
    (d.coverageMessage?'<p class="pnote study-compact-note">'+e(d.coverageMessage)+'</p>':'')+
    (!d.supported?'<p class="pnote study-compact-note">当前年级或册次的逐课配套尚未验收，仍可自由选课与练习。<a href="courses.html">查看课程与教材</a></p>':'')+
    (readOnly?'<p class="pnote study-compact-note">当前身份仅可查看，或孩子账号已停用。</p>':'')+
    (d.available?'<details class="pdetails"><summary>知识点与复习</summary><div class="study-phone-skills">'+d.knowledge.map(function(k){return '<article><div><b>'+e(k.title)+'</b><span class="study-phone-badge '+e(k.status)+'">'+e(labels[k.status])+'</span></div><p>'+k.independentRight+'次独立答对 / '+k.answered+'次记录'+(k.helped?' · '+k.helped+'次求助':'')+(k.unlearned?' · '+k.unlearned+'次没学过':'')+(k.unknownAnswers?' · '+k.unknownAnswers+'次还不会':'')+'</p><small>'+e(k.nextReviewAt?(k.due?'已到复习时间':new Date(k.nextReviewAt).toLocaleDateString('zh-CN')+'安排复习'):'收集不同题目和延后复习记录后再判断掌握')+'</small>'+(k.practicalPending?'<p class="pnote">本课还有实践表现需要实际活动观察；答对选择题不代表实践达标。</p>':'')+((k.capabilities||[]).length?'<ul class="study-capabilities">'+k.capabilities.map(function(g){return '<li>'+e(g.label)+'：'+(g.independentRight?'已有独立答对记录':'待补充独立练习')+'</li>';}).join('')+'</ul>':'')+'</article>';}).join('')+'</div></details>':'')+
    (!setup&&history.length?'<details class="pdetails"><summary>最近的计划记录</summary>'+history.map(function(h){return '<article class="study-phone-history"><b>'+e(h.title)+'</b><p>'+e(new Date(h.at).toLocaleDateString('zh-CN'))+' · '+h.answered+'题 · 独立答对'+h.independentRight+'题'+(h.diagnostic?' · 起点评估':' · '+h.points+'积分')+'</p></article>';}).join('')+'</details>':'')+
    rotation(d.rotation)+
    (ruleNotes.length?'<details class="pdetails study-rule-notes"><summary>计划规则说明</summary>'+ruleNotes.map(function(t){return '<p class="pnote">'+e(t)+'</p>';}).join('')+'</details>':'')+
    '<p data-study-message class="parent-message" role="status" hidden></p><div class="study-footer-row"><button type="button" class="pbtn study-refresh-btn" data-study-refresh>刷新计划</button></div>';
   m.querySelector('[data-study-refresh]').onclick=load;
   var retry=m.querySelector('[data-study-retry]');
   if(retry)retry.onclick=function(){
    if(id!==visibleChild||id!==F.id()||!m.contains(retry)||busy)return;
    busy=true;retry.disabled=true;var ticket=++epoch;
    request('/api/study?child='+encodeURIComponent(id),{action:'prepare'}).then(function(result){
     if(ticket===epoch)render(result,id);
    }).catch(function(err){if(ticket===epoch&&id===F.id())show(m,err.message);})
    .finally(function(){busy=false;if(m.contains(retry))retry.disabled=false;});
   };
   var b=m.querySelector('[data-study-enable]');if(b)b.onclick=function(){if(id===visibleChild&&id===F.id()&&m.contains(b))enable(id,m);};
  });
 }
 function load(){
  var id=F.id(),switched=visibleChild!==id;
  if(busy&&!switched)return;
  var ticket=++epoch;
  if(switched){visibleChild=id;lastStamp='';}
  var valid=id&&F.selected();
  mounts().forEach(function(m){if(!valid)m.innerHTML='';else if(switched||!m.innerHTML)m.innerHTML='<h2>自动学练计划</h2><p role="status">正在读取这个孩子的计划…</p>';});
  if(!valid)return;
  request('/api/study?child='+encodeURIComponent(id)).then(function(d){if(ticket===epoch)render(d,id);})
   .catch(function(err){if(ticket!==epoch||id!==F.id())return;lastStamp='';mounts().forEach(function(m){m.innerHTML='<h2>暂时没有读到计划</h2><p role="status">'+e(err.message)+'</p><button class="pbtn" type="button">重新读取</button>';m.querySelector('button').onclick=load;});});
 }
 function enable(id,m){if(busy)return;if(document.body.dataset.dirty==='true'){show(m,'请先保存或重新读取规则，再开启计划。');return;}busy=true;var ticket=++epoch;m.querySelector('[data-study-enable]').disabled=true;show(m,'正在核对规则并开启…');request('/api/settings?child='+encodeURIComponent(id)).then(function(s){if(ticket!==epoch||id!==F.id())throw Error('查看的孩子已切换，请重新操作');return request('/api/study?child='+encodeURIComponent(id),{action:'enable',scope:'semester',expectedRevision:s.revision});}).then(function(v){if(ticket!==epoch||id!==F.id())return;render(v,id);window.dispatchEvent(new Event('kb-study-changed'));}).catch(function(err){if(ticket===epoch&&id===F.id()){show(m,err.message);var b=m.querySelector('[data-study-enable]');if(b)b.disabled=false;}}).finally(function(){busy=false;var b=m.querySelector('[data-study-enable]');if(id===F.id()&&b)b.disabled=false;});}
 function show(m,text){var p=m.querySelector('[data-study-message]');p.hidden=false;p.textContent=text;}
 window.addEventListener('kb-child-change',load);window.addEventListener('kb-family-updated',load);window.addEventListener('kb-parent-expired',function(){epoch++;lastStamp='';visibleChild='';mounts().forEach(function(m){m.innerHTML='';});});window.addEventListener('kb-study-changed',load);
 setInterval(function(){if(!document.hidden&&!busy&&F.id())load();},30000);
})();
