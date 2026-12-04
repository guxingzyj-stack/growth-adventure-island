// Render production parent pages with a synthetic two-child household; no real TV mutations.
import fs from'node:fs';import path from'node:path';import http from'node:http';import assert from'node:assert/strict';import{createRequire}from'node:module';const require=createRequire(import.meta.url),C=require('../js/tv-core.js'),{chromium}=require(process.env.KB_PLAYWRIGHT_MODULE||process.cwd()+'/.local/test-tools/node_modules/playwright'),root=process.cwd(),out=process.env.KB_REPORT_DIR||'docs/reports/usability-complete-20261117';fs.mkdirSync(out,{recursive:true});
const courses=JSON.parse(fs.readFileSync('data/courses.json')).courses,bank=JSON.parse(fs.readFileSync('data/bank-base.json')),children=[{id:'child-1',name:'小航',username:'xiaohang',grade:2,enabled:true,archived:false},{id:'child-2',name:'小禾',username:'xiaohe',grade:5,enabled:true,archived:false}],day=new Date().toLocaleDateString('sv-SE'),checks=[];let role='owner';const actor=()=>({id:'p1',name:'妈妈',role});
function cfg(id){const c=C.defaults();c.profile={grade:id==='child-2'?5:2,semester:1,subjects:['数学'],types:['choice'],unitIds:[]};c.gate.learning={...c.gate.learning,enabled:id!=='child-2',confirmed:id!=='child-2',automatic:id!=='child-2',courseIds:id==='child-2'?[]:courses.slice(0,3).map(c=>c.id)};return c;}
const server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost'),p=u.pathname,id=u.searchParams.get('child')||'child-1';res.setHeader('Cache-Control','no-store');function json(v,status=200){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(v));}if(p.startsWith('/api/')){
 if(req.method==='POST'){json({error:'Visual fixture does not mutate family data'},403);return;}
 if(p==='/api/parent-auth')return json({configured:true,authorized:true,actor:actor(),accountsSupported:true});if(p==='/api/family')return json({revision:1,children,viewingIds:['child-1'],activeChildId:'child-1',events:[]});if(p==='/api/parents')return json({revision:1,actor:actor(),users:[{...actor(),enabled:true},{id:'p2',name:'爸爸',role:'parent',enabled:true}]});if(p==='/api/settings')return json({config:cfg(id),revision:id+':fixture'});if(p==='/api/learning')return json({daily:{[day]:{questions:12,right:9,wrong:3,seconds:480,learningSeconds:720,lessons:1}},progress:{},app:{},gateState:{pending:null}});if(p==='/api/status')return json({version:'5.31',phase:'counting',running:true,enabled:true,intervalMinutes:25,accumulatedSec:450,bonusSeconds:0,childName:'小航'});if(p==='/api/bank')return json({...bank,revision:0,baseRevision:bank.revision||1,disabled:[]});if(p==='/api/bank/drafts')return json({drafts:[]});if(p==='/api/bank/history')return json({history:[]});
 if(p==='/api/ai/status')return json({model:'doubao-seed-2-0-mini-260428',configured:true,verified:true,speechConfigured:true,ttsVerified:true,asrVerified:true,voice:'zh_female_xiaohe_uranus_bigtts'});if(p==='/api/ai/jobs')return json({jobs:[]});
 if(p==='/api/rewards')return json({revision:1,policy:{practice:15,review:10,goal:5,learn:10,flowPractice:15,combo:5,dailyMinutes:15},children:children.map((c,i)=>({...c,level:i?2:3,title:'森林探索者',xp:120,coins:85,stars:5,streak:3,levelXp:20,nextXp:60,badges:['启程徽章']})),catalog:[{id:'time',title:'额外观看5分钟',cost:50,type:'time',minutes:5,enabled:true}],requests:[{id:'r1',childId:'child-1',title:'额外观看5分钟',cost:50,type:'time',minutes:5,status:'pending',at:Date.now()}],events:[]});
 if(p==='/api/study')return json({enabled:id!=='child-2',supported:id!=='child-2',available:id!=='child-2',scopeTitle:'人教版二年级上册数学 · 分类与整理',diagnosedAt:Date.now()-86400000,knowledge:courses.slice(0,3).map((c,i)=>({title:c.title,status:['consolidate','learn','unknown'][i],independentRight:i?1:4,answered:5,helped:i?1:0,nextReviewAt:Date.now()+86400000})),plan:[{kind:'lesson',title:'自选标准分类',mode:'both',reason:'这个知识点还需要帮助，先补学，再用不同的题目练习。'}],history:[],message:'计划根据本单元表现调整；其他年级继续使用原有课程与练习。'});
 if(p==='/api/tasks')return json({settings:cfg(id).gate.learning,courses:courses.map(c=>({...c,availableQuestions:10})),officialBooks:[],task:null});if(p==='/api/courses/plans')return json({books:[],config:cfg(id)});if(p==='/api/courses/records')return json({history:[],task:null});return json({error:'Fixture route unavailable'},404);
 }const f=path.join(root,decodeURIComponent(p));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png'})[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({channel:'msedge',headless:true});const errors=[];
const reports=[];
async function fixture(width,legacy=false){
 const p=await browser.newPage({viewport:{width,height:844},isMobile:true}),cs={'child-1':cfg('child-1'),'child-2':cfg('child-2')},rev={'child-1':1,'child-2':1},kids=structuredClone(children),writes=[],viewers=['child-1'];let childRev=1,guard=false,guardRunning=false,failGuard=false,failEcho=false,failAdd=false,failNextSettings=false,allowViewer=false;
 if(legacy)cs['child-1'].gate.dailyMinutes=27;
 p.on('pageerror',error=>errors.push(error.message));p.on('dialog',d=>d.accept());
 await p.addInitScript(base=>{sessionStorage.setItem('kb_parent_connection',JSON.stringify({base}));sessionStorage.setItem('kb_parent_session',JSON.stringify({base,session:'visual-fixture'}));},base);
 await p.route('**/api/**',async route=>{
  const u=new URL(route.request().url()),path=u.pathname,id=u.searchParams.get('child')||'child-1',post=route.request().method()==='POST',body=post?route.request().postDataJSON():null;
  const reply=(value,status=200)=>route.fulfill({status,json:value});
  if(path==='/api/parent-auth')return reply({configured:true,authorized:true,actor:actor(),accountsSupported:true});
  if(path==='/api/parents')return reply({revision:1,actor:actor(),users:[{...actor(),enabled:true}]});
  if(path==='/api/family'){
   if(post){writes.push({path,body});if(body.expectedRevision!==childRev)return reply({error:'家庭已更新'},409);
    if(body.action==='add'){kids.push({id:'child-'+(kids.length+1),name:body.name,username:body.username,grade:body.grade,enabled:true});const kid=kids.at(-1);cs[kid.id]=cfg('child-2');cs[kid.id].profile.grade=body.grade;rev[kid.id]=1;childRev++;if(failAdd){failAdd=false;return reply({error:'连接中断'},503);}}
    if(body.action==='viewing'){viewers.splice(0,viewers.length,...body.childIds);childRev++;}
   }return reply({revision:childRev,children:kids,viewingIds:viewers,activeChildId:'child-1',events:[]});
  }
  if(path==='/api/settings'){
   if(post){writes.push({path,id,body});if(body.expectedRevision!==id+':'+rev[id])return reply({error:'设置已更新'},409);cs[id]=structuredClone(body.config);rev[id]++;if(failNextSettings){failNextSettings=false;failEcho=true;}}
   else if(failEcho){failEcho=false;return reply({error:'读取失败'},503);}
   return reply({config:cs[id],revision:id+':'+rev[id],childId:id});
  }
  if(path==='/api/device-health')return reply({displayAvailable:true,webViewAvailable:true,running:guardRunning,enabled:guard,verified:false});
  if(path==='/api/status')return reply({version:'5.59',phase:guard&&guardRunning?'counting':'stopped',running:guardRunning,enabled:guard});
  if(path==='/api/service'){
   writes.push({path,body,child:u.searchParams.get('child')});
   if(failGuard)return reply({ok:false,error:'盒子拒绝了操作'});
   guard=guardRunning=body.action==='start';
   return reply({ok:true});
  }
  if(path==='/api/study'&&post){writes.push({path,id,body});return reply({supported:true});}
  if(post)return reply({error:'Unexpected mutation '+path},400);
  return route.fallback();
 });
 await p.goto(base+'/parent.html');await p.waitForFunction(()=>document.body.dataset.ready==='true'&&document.querySelector('#familyChild'));await p.locator('#pTabs [data-page=setup]').click();
 return {p,cs,rev,kids,writes,viewers,setGuardFailure(value){failGuard=value;},setGuardState(enabled,running){guard=enabled;guardRunning=running;},setEchoFailure:()=>{failNextSettings=true;},setAddFailure:()=>{failAdd=true;}};
}
async function openWizard(p){await p.locator('.setup-entry button').click();await p.locator('#setupChild').waitFor();}
async function courseSteps(p){await p.locator('#setupNext').click();await p.selectOption('#setupMode','auto');await p.selectOption('#setupSubject','数学');await p.selectOption('#setupBook','f547036d-8c1a-4dca-b8ef-b148a180bac8');await p.locator('#setupBookConfirmed').check();await p.locator('#setupNext').click();await p.selectOption('#setupInterval','15');await p.selectOption('#setupMinutes','5');await p.selectOption('#setupQuestions','30');await p.locator('#setupQuestions').evaluate(el=>{if(el.tagName!=='SELECT'||Number(el.value)!==30)throw Error('30 questions must be valid');});await p.locator('#setupNext').click();}
try{
 {
  const {p}=await fixture(390);
  await p.evaluate(base=>localStorage.setItem('kb_onboarding_tested:'+base,'1'),base);
  await p.reload();
  await p.waitForFunction(()=>document.body.dataset.ready==='true'&&document.querySelector('#onboardingCard [data-onb-act="test"]'));
  assert.equal(await p.locator('#onboardingCard [data-onb-act="test"]').textContent(),'试弹一题');
  let attempts=0;
  await p.route('**/api/setup-trial',route=>{
   const {requestId}=route.request().postDataJSON();
   attempts++;
   const result=attempts===1?{ok:true}:attempts===2?{requestId:'stale',rendered:true,renderedAt:1000}:attempts===3?{rendered:false,error:'电视有进行中的任务'}:{requestId,rendered:true,renderedAt:Date.now()};
   return route.fulfill({status:attempts===3?409:200,json:result});
  });
  await p.locator('#pTabs [data-page=device]').click();
  await p.evaluate(()=>{
   const testQuiz=window.KBQuickSetup.testQuiz;
   window.KBQuickSetup.testQuiz=notify=>(window.trialRequest=testQuiz(notify));
  });
  const text=p.locator('#pMsg');
  for (const expected of ['尚未收到本次样题','尚未收到本次样题','电视有进行中的任务','电视已显示本次验机样题']){
   await p.locator('#btnForce').click();
   await p.evaluate(()=>window.trialRequest);
   await text.filter({hasText:expected}).waitFor();
  }
  assert.equal(attempts,4);
  await p.close();
  reports.push('验机拒绝旧浏览器标记、下发成功和陈旧回执，显示真实任务阻塞原因，仅接受本次渲染回执');
 }
 {
  const {p}=await fixture(390);
  let phase='paused',guardReason='outside';
  await p.route('**/api/status',route=>route.fulfill({json:{enabled:true,running:true,phase,guardReason,remainingSeconds:83,intervalMinutes:25,bonusSeconds:600,accumulatedSec:0}}));
  for (const [reason,expected] of [['outside','不在观看成员的守护时段内'],['foreground','返回观看节目后继续计时'],['counting','正在累计观看时间']]){
   guardReason=reason;
   phase=reason==='counting'?'counting':'paused';
   await p.reload();await p.locator('#pTabs [data-page=board]').click();
   await p.locator('#guardStatusNote').filter({hasText:expected}).waitFor();
   assert.equal(await p.locator('#nextGate').textContent(),reason==='counting'?C.fmtDuration(83):'—');
  }
  reports.push('家长概况能区分时段外、应用在前台与正在计时，只在计时中显示电视实际剩余时间');
  await p.close();
 }
 {
  const f=await fixture(390),{p}=f;
  const toggle=p.getByRole('switch',{name:'守护总开关'});
  const feedback=p.locator('#guardFeedback');
  await p.reload();
  await p.waitForFunction(()=>document.body.dataset.ready==='true'&&document.body.dataset.page==='setup'&&!document.querySelector('#btnGuardToggle').disabled);
  assert.equal(await toggle.isVisible(),true,'从上次停留的规则页重新进入，仍应看到电视守护总开关');
  const bounds=await toggle.boundingBox();
  assert.ok(bounds.y>=0&&bounds.y+bounds.height<844,'规则页首屏应显示总开关');
  await p.locator('#pTabs [data-page=board]').click();
  assert.equal(await toggle.isVisible(),true);
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  f.setGuardFailure(true);
  await toggle.click();
  await feedback.filter({hasText:'盒子拒绝了操作'}).waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  f.setGuardFailure(false);
  await toggle.click();
  await feedback.filter({hasText:'电视已开启守护'}).waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'),'true');
  p.removeAllListeners('dialog');p.once('dialog',d=>d.dismiss());
  await toggle.click();
  assert.equal(f.writes.length,2);
  p.on('dialog',d=>d.accept());
  await toggle.click();
  await feedback.filter({hasText:'电视已暂停守护'}).waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  f.setGuardState(true,false);
  await p.getByRole('button',{name:'重新启动守护'}).click();
  await feedback.filter({hasText:'电视已开启守护'}).waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'),'true');
  assert.equal(await p.getByRole('button',{name:'重新启动守护'}).count(),0);
  assert.deepEqual(f.writes.map(w=>[w.path,w.body.action,w.child]),[
   ['/api/service','start',null],['/api/service','start',null],['/api/service','stop',null],['/api/service','start',null]
  ]);
  await p.route('**/api/status',route=>route.fulfill({status:503,json:{error:'电视状态暂不可用'}}));
  await p.reload();
  await p.locator('#guardStatusNote').filter({hasText:'暂未读到电视守护状态'}).waitFor();
  assert.equal(await toggle.isVisible(),true);
  assert.equal(await toggle.isDisabled(),true);
  await p.unroute('**/api/status');
  await p.waitForFunction(()=>!document.querySelector('#btnGuardToggle').disabled);
  assert.equal(await toggle.getAttribute('aria-checked'),'true');
  reports.push('电视总开关：规则页重新登录后首屏可见、概况页可见、拒绝操作、确认取消、开启、暂停、异常恢复及全局作用范围');
  await p.close();
 }
 {
  role='viewer';
  const f=await fixture(360),{p}=f;
  await p.locator('#pTabs [data-page=board]').click();
  const toggle=p.getByRole('switch',{name:'守护总开关'});
  await toggle.waitFor();
  assert.equal(await toggle.isDisabled(),true);
  assert.equal(f.writes.length,0);
  await p.close();
  role='owner';
  reports.push('手机只读家长可查看总开关状态');
 }
 {
  const f=await fixture(390),{p}=f,config=f.cs['child-1'];
  Object.assign(config.profile,{subjects:['语文','数学'],unitIds:['yw-g2-s1-u1','sx-g2-s1-u2']});
  Object.assign(config.gate,{batchQuestions:10,intervalMinutes:25,learning:{...config.gate.learning,enabled:false,automatic:false}});
  const before=structuredClone(config);
  await openWizard(p);
  await p.locator('#setupNext').click();
  assert.equal(await p.inputValue('#setupMode'),'practice');
  assert.match(await p.locator('#setupPracticeSubject option:checked').innerText(),/语文、数学/);
  await p.locator('#setupNext').click();
  assert.equal(await p.inputValue('#setupQuestions'),'10');
  await p.selectOption('#setupInterval','30');
  await p.locator('#setupNext').click();
  assert.match(await p.locator('.setup-review').innerText(),/语文、数学/);
  await p.locator('#setupNext').click();await p.locator('#setupDone').waitFor();
  const saved=f.cs['child-1'];
  assert.deepEqual(saved.profile,before.profile);
  assert.deepEqual(saved.gate,{...before.gate,intervalMinutes:30,setupVersion:1});
  assert.equal(f.writes.some(w=>w.path==='/api/study'),false);
  reports.push('多科常规练习只改 25 至 30 分钟，回读科目、单元及题数均保留');await p.close();
 }
 {
  const f=await fixture(390),{p}=f;
  await p.route('**/api/settings?child=child-1',r=>r.fulfill({status:503,json:{error:'暂时读不到孩子规则'}}),{times:1});
  await p.locator('.setup-entry button').click();await p.locator('#setupRetry').waitFor();
  assert.equal(await p.locator('#setupBack').isVisible(),true);assert.equal(f.writes.length,0);
  await p.locator('#setupRetry').click();await p.locator('#setupChild').waitFor();assert.equal(await p.inputValue('#setupChild'),'child-1');
  await p.locator('#setupClose').click();reports.push('首次读取规则中断时可返回并可就地重试');await p.close();
 }
 {
  const f=await fixture(390),{p}=f;
  let signalRequest,release;const pending=new Promise(resolve=>signalRequest=resolve),gate=new Promise(resolve=>release=resolve);
  await p.route('**/api/study?child=*',async r=>{
   if(r.request().method()!=='GET')return r.fallback();
   const child=new URL(r.request().url()).searchParams.get('child');
   if(child==='child-2'){signalRequest();await gate;}
   return r.fulfill({json:{supported:true,scopeTitle:child,available:false,enabled:false,fullCourseCount:4,preparationError:'可重新准备'}});
  });
  await p.evaluate(()=>dispatchEvent(new Event('kb-family-updated')));
  const card=p.locator('[data-study-parent="board"]');
  await card.locator('[data-study-enable]').waitFor({state:'attached'});
  await card.evaluate(m=>{window.oldPlanButtons=[m.querySelector('[data-study-enable]'),m.querySelector('[data-study-retry]')];});
  await p.selectOption('#familyChild','child-2');await pending;
  assert.equal(await card.locator('[data-study-enable],[data-study-retry]').count(),0);
  await p.evaluate(()=>oldPlanButtons.forEach(b=>b.click()));
  release();await p.waitForFunction(()=>document.querySelector('[data-study-parent="board"] .pdesc')?.textContent.includes('child-2'));
  assert.equal(f.writes.length,0);
  reports.push('切换孩子时立即移除旧计划，旧开启和重试按钮均未发送请求');await p.close();
 }
 {
  const f=await fixture(390),{p}=f;
  await p.route('**/api/learning?*',route=>route.fulfill({json:{daily:{},progress:{},app:{},gateState:{pending:{questionIds:['a','b','c'],flow:{stage:'studyQuiz'}}}}}));
  await p.waitForFunction(()=>document.querySelector('#ruleRoundNote').textContent.includes('3 道题'));
  assert.equal(await p.locator('.rule-time h3').innerText(),'时间设置');assert.equal(await p.locator('.rule-questions h3').innerText(),'题数设置');
  assert.equal(await p.locator('#cfgDaily option:checked').innerText(),'30 分钟');assert.equal(await p.locator('#cfgLearningQuestions option:checked').innerText(),'3 道题');
  assert.match(await p.locator('#cfgDailyHint').innerText(),/选 30 是每天练 30 分钟/);
  await p.selectOption('#cfgDaily','45');await p.selectOption('#cfgLearningQuestions','30');await p.locator('#cfgLearningQuestions').press('Tab');await p.locator('#btnSave').click();
  await p.waitForFunction(()=>document.querySelector('#saveStatus').textContent.includes('每课最多 30 道题'));
  assert.match(await p.locator('#saveStatus').innerText(),/每日练习目标 45 分钟/);
  assert.equal(f.cs['child-1'].gate.learning.questions,30);assert.equal(f.cs['child-1'].gate.dailyMinutes,45);
  assert.equal(f.cs['child-1'].gate.learning.minutes,8);assert.match(await p.locator('#ruleRoundNote').innerText(),/本轮已有 3 道/);
  await p.locator('.rule-card').filter({has:p.locator('#ruleRoundNote')}).screenshot({path:out+'/390-time-and-count.png'});
  reports.push('规则页分别保存每日 45 分钟与每课最多 30 道，提示当前 3 道不变');await p.close();
 }
 {
  const f=await fixture(390,true),{p}=f;
  assert.equal(await p.locator('#cfgDaily option:checked').textContent(),'原设置 · 27 分钟');
  assert.deepEqual(await p.locator('#cfgLearningQuestions option').evaluateAll(els=>els.map(o=>Number(o.value))),[3,5,10,15,20,30]);
  assert.equal(await p.locator('.rule-quantity input[type=number]').count(),0);
  await p.selectOption('#cfgLearningQuestions','10');await p.locator('#btnSave').click();
  await p.waitForFunction(()=>document.querySelector('#saveStatus').textContent.includes('每课最多 10 道题'));
  assert.equal(f.cs['child-1'].gate.dailyMinutes,27);
  await p.selectOption('#cfgDaily','30');await p.locator('#btnSave').click();
  await p.waitForFunction(()=>document.querySelector('#saveStatus').textContent.includes('每日练习目标 30 分钟'));
  assert.equal(await p.locator('#cfgDaily option[value="27"]').count(),0);
  reports.push('老设置 27 分钟可原样保存，改成预设后不再显示旧选项');await p.close();
 }
 for(const width of[360,390,430]){
  const f=await fixture(width),{p}=f;
  await p.getByRole('button',{name:'家庭管理',exact:true}).click();await p.locator('#familyBack').waitFor();assert.ok(await p.locator('#familyManage').evaluate(el=>{const r=el.getBoundingClientRect();return Math.abs(r.top)<1&&r.width<=innerWidth&&r.height<=innerHeight;}));
  await p.screenshot({path:out+'/'+width+'-members-children.png'});await p.locator('[data-family-tab="1"]').click();assert.equal(await p.locator('#renameChildForm').isVisible(),false);await p.screenshot({path:out+'/'+width+'-members-parents.png'});await p.locator('[data-family-tab="2"]').click();assert.equal(await p.locator('#saveViewers').isVisible(),true);assert.deepEqual(f.viewers,['child-1']);await p.locator('#familyBack').click();assert.equal(await p.locator('#familyManage').evaluate(el=>el.open),false);assert.equal(await p.locator(':focus').textContent(),'家庭管理');
  await openWizard(p);await courseSteps(p);assert.equal(f.writes.length,0);assert.match(await p.locator('.setup-review').innerText(),/15\s*分钟/);await p.screenshot({path:out+'/'+width+'-setup-review.png'});await p.locator('#setupClose').click();await p.locator('.setup-entry button').click();await p.locator('.setup-review').waitFor();assert.equal(f.writes.length,0);
  const other=JSON.stringify(f.cs['child-2']);await p.locator('#setupNext').click();await p.locator('#setupDone').waitFor();assert.equal(f.writes.filter(w=>w.path==='/api/settings').length,1);assert.equal(f.cs['child-1'].gate.intervalMinutes,15);assert.equal(f.cs['child-1'].gate.learning.minutes,5);assert.equal(f.cs['child-1'].gate.learning.questions,30);assert.match(await p.locator('.setup-review').innerText(),/30 道题/);assert.equal(f.cs['child-1'].gate.learning.automaticCourseIds.length,40);assert.equal(JSON.stringify(f.cs['child-2']),other);assert.equal(f.writes.some(w=>w.path==='/api/service'),false);await p.locator('#setupStartGuard').click();await p.waitForFunction(()=>document.querySelector('#setupHealth').textContent.includes('守护运行中'));await p.screenshot({path:out+'/'+width+'-setup-done.png'});await p.locator('#setupDone').click();assert.equal(await p.locator('.setup-layer').isVisible(),false);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(f.viewers,['child-1']);reports.push(width+'：独立成员页、四步设置、取消续设、显式保存、40课确认范围与守护检查');await p.close();
 }
 {
  const f=await fixture(390),{p}=f;await openWizard(p);await courseSteps(p);f.rev['child-1']++;f.cs['child-1'].gate.intervalMinutes=35;await p.locator('#setupNext').click();await p.waitForFunction(()=>document.querySelector('#setupMessage').textContent.includes('已被修改'));assert.equal(f.writes.filter(w=>w.path==='/api/settings').length,0);assert.equal(f.cs['child-1'].gate.intervalMinutes,35);await p.locator('#setupClose').click();reports.push('并发改动被拦截，没有覆盖其他家长规则');await p.close();
 }
 {
  const f=await fixture(390),{p}=f;await openWizard(p);await courseSteps(p);f.setEchoFailure();await p.locator('#setupNext').click();await p.waitForFunction(()=>document.querySelector('#setupMessage').textContent.includes('读取失败'));await p.locator('#setupNext').click();await p.locator('#setupDone').waitFor();assert.equal(f.writes.filter(w=>w.path==='/api/settings').length,1);reports.push('保存后断线可回读恢复，不重复写入');await p.close();
 }
 {
  const f=await fixture(390),{p}=f;await openWizard(p);await p.selectOption('#setupChild','new');await p.waitForFunction(()=>document.querySelector('#setupName').value==='');await p.fill('#setupName','新伙伴');await p.locator('#setupNext').click();await p.selectOption('#setupMode','practice');await p.locator('#setupNext').click();assert.equal(await p.locator('#setupInterval option[value="0"]').count(),0);assert.equal(f.writes.length,0);await p.selectOption('#setupInterval','20');await p.locator('#setupNext').click();f.setAddFailure();await p.locator('#setupNext').click();await p.waitForFunction(()=>document.querySelector('#setupMessage').textContent.length>0);await p.waitForFunction(()=>!document.querySelector('#setupNext').disabled);await p.locator('#setupNext').click();await p.locator('#setupDone').waitFor();assert.equal(f.kids.filter(c=>c.name==='新伙伴').length,1);assert.equal(f.writes.filter(w=>w.path==='/api/family'&&w.body.action==='add').length,1);reports.push('固定选项与新增孩子断线重试通过，没有重复孩子');await p.close();
 }
 {
  const f=await fixture(390),{p}=f;await openWizard(p);await p.evaluate(()=>dispatchEvent(new Event('kb-parent-expired')));assert.equal(await p.locator('.setup-layer').isVisible(),false);assert.equal(f.writes.length,0);reports.push('登录过期收起设置页，未提交设置');await p.close();
 }
 {
  const f=await fixture(390),{p}=f;await p.locator('.family-open').click();await p.locator('#renameChildForm input[name=name]').fill('未保存名字');p.removeAllListeners('dialog');p.once('dialog',d=>d.dismiss());await p.locator('#familyBack').click();assert.equal(await p.locator('#familyManage').evaluate(el=>el.open),true);p.on('dialog',d=>d.accept());await p.locator('#familyBack').click();await p.locator('.family-open').click();assert.equal(await p.inputValue('#renameChildForm input[name=name]'),'小航');assert.equal(f.writes.length,0);reports.push('成员未保存修改有提示，放弃后恢复原值');await p.close();
 }
 assert.deepEqual(errors,[]);fs.writeFileSync(out+'/phone-flows.json',JSON.stringify({passed:true,checks:reports,fixtureOnly:true,phoneWidths:[360,390,430],physicalPhoneTested:false},null,2));console.log(JSON.stringify({passed:true,checks:reports}));
}finally{await browser.close();server.closeAllConnections();server.close();}
