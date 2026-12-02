import {LocalVault} from './lib/local-vault.mjs';
// Isolated package only. Simulated answers must never reach the real household.
import fs from 'node:fs';import http from 'node:http';import assert from 'node:assert/strict';import crypto from 'node:crypto';import{execFileSync}from'node:child_process';import{createRequire}from'node:module';
const require=createRequire(import.meta.url),C=require('../js/tv-core.js'),WS=require(process.cwd()+'/.local/test-tools/node_modules/ws');
const adb='D:/androidtool/android-sdk/platform-tools/adb.exe',serial='192.168.0.53:5555',real='com.kids.quizgate',pkg=real+'.logintest',base='http://192.168.0.53:18789',out='docs/reports/primary-final-20261117',privateDir='.local/g2-s2-native-'+Date.now();fs.mkdirSync(out,{recursive:true});fs.mkdirSync(privateDir,{recursive:true});
const run=(a,input)=>execFileSync(adb,['-s',serial,...a],{input,windowsHide:true,timeout:45000,maxBuffer:40*1024*1024}),sleep=ms=>new Promise(r=>setTimeout(r,ms)),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const token=crypto.randomBytes(16).toString('hex'),pin=String(crypto.randomInt(100000,999999));let session='',enabled,realHash,installed=false,active,changed=false,mediaServer;const checks=[];
const check=s=>{checks.push(s);console.log(s);fs.writeFileSync(out+'/native-progress.json',JSON.stringify({checks},null,2));};
function flag(s,v){return s.replace(/\s*<boolean name="enabled" value="(?:true|false)"\s*\/>/g,'').replace('</map>',v==null?'</map>':'<boolean name="enabled" value="'+v+'"/></map>');}
function writeApp(text){run(['shell','run-as',real,'sh','-c',"'cat > shared_prefs/kb_app.xml'"],text);run(['shell','run-as',real,'rm','-f','shared_prefs/kb_app.xml.bak']);}
const policyBefore=[];function testPolicy(add){for(const key of ['com.skyworthdigital.backgroundwhitelist','com.skyworthdigital.startupwhitelist']){const v=run(['shell','settings','get','system',key]).toString().trim();if(v==='null')continue;if(add)policyBefore.push({key,had:v.split(',').includes(pkg)});assert.match(v,/^[a-zA-Z0-9_.,]*$/);const ids=v.split(',').filter(s=>s&&s!==pkg);if(add||policyBefore.find(x=>x.key===key)?.had)ids.push(pkg);run(['shell','settings','put','system',key,ids.length?ids.join(','):"''"]);}}
async function api(route,body,auth=session){const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-KB-Token':token,...(auth?{'X-KB-Parent':auth}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(65000)});return {status:r.status,data:await r.json()};}
async function ok(route,body,auth=session){const r=await api(route,body,auth);assert.equal(r.status,200,route+': '+(r.data.error||r.status));return r.data;}
async function wait(fn,msg,ms=35000){const end=Date.now()+ms;while(Date.now()<end){try{const v=await fn();if(v)return v;}catch{}await sleep(500);}throw Error(msg);}
let child='child-1';
const current=()=>ok('/api/learning?child='+child),gate=()=>run(['shell','run-as',pkg,'am','start','--user','0','-n',pkg+'/com.kids.quizgate.GateActivity']);
async function cdp(){if(active)active.close();const pid=run(['shell','pidof',pkg]).toString().trim();run(['forward','tcp:19228','localabstract:webview_devtools_remote_'+pid]);const target=await wait(async()=>{const a=await(await fetch('http://127.0.0.1:19228/json')).json();return a.find(t=>t.url.includes('/gate.html'));},'No QA gate WebView');const ws=new WS(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.on('open',r);ws.on('error',j);});let n=0;const jobs=new Map();ws.on('message',raw=>{const m=JSON.parse(raw);const p=jobs.get(m.id);if(!p)return;jobs.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);});const client={eval:expression=>new Promise((resolve,reject)=>{const id=++n;jobs.set(id,{resolve:r=>r.exceptionDetails?reject(Error('QA UI evaluation failed: '+expression.slice(0,120)+' / '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||r.exceptionDetails.text))):resolve(r.result.value),reject});ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true,userGesture:true}}));setTimeout(()=>{if(jobs.delete(id))reject(Error('QA UI timeout'));},10000).unref();}),close:()=>{ws.close();active=null;}};active=client;return client;}
async function click(ui,selector){await wait(()=>ui.eval('!!document.querySelector('+JSON.stringify(selector)+')'),'Missing '+selector);await ui.eval('document.querySelector('+JSON.stringify(selector)+').click();true');}
function bridge(ui,action,extra={}){return ui.eval('JSON.parse(KBAndroid.learningAction('+JSON.stringify({action,childId:'child-1',...extra})+'))');}
async function resume(){gate();await sleep(1500);const ui=await cdp();await wait(()=>ui.eval('!!document.getElementById("learningScreen")&&!document.getElementById("learningScreen").hidden'),'QA journey not visible');return ui;}
async function prepare(){const d=await current();if(!d.gateState.pending)await ok('/api/tasks?child='+child,{action:'prepare'});else assert.ok(d.gateState.pending.flow,'隔离环境出现了普通练习，停止覆盖');return resume();}

const courses=JSON.parse(fs.readFileSync('data/courses.json')).courses.filter(c=>c.curriculumId==='pep-math-g2-s2-2026');const first=courses[0],single=courses[3];
let a11y=false;
try{
 assert.ok(!run(['shell','pm','list','packages',pkg]).toString().trim(),'已有隔离包，停止覆盖');
 let app=run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString();fs.writeFileSync(privateDir+'/real-app-before.xml',app);enabled=app.match(/<boolean name="enabled" value="(true|false)"\s*\/>/)?.[1]||null;a11y=run(['shell','settings','get','secure','enabled_accessibility_services']).toString().includes(real+'/');
 run(['shell','am','force-stop',real]);app=run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString();writeApp(flag(app,'false'));changed=true;realHash=hash(run(['exec-out','run-as',real,'cat','shared_prefs/kb_tv.xml']));
 testPolicy(true);run(['install','.local/primary-20261117/qa.apk']);installed=true;run(['shell','run-as',pkg,'mkdir','-p','shared_prefs','files']);
 const cfg=C.defaults();cfg.profile={grade:2,semester:2,subjects:['数学'],types:['choice'],unitIds:[]};cfg.gate.bootQuiz=false;cfg.gate.intervalMinutes=180;cfg.gate.activeFrom=cfg.gate.activeTo='00:00';cfg.gate.learning={...cfg.gate.learning,enabled:true,confirmed:true,automatic:true,courseIds:[first.id],minutes:1,questions:3};
 const xml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');const data={kb_tv_cfg_v1:cfg,kb_tv_v2:{gateState:cfg.gateState,daily:{},progress:{}}};
 const appXML='<map><int name="port" value="18789"/><string name="token">'+token+'</string><boolean name="enabled" value="true"/><boolean name="boot_quiz" value="false"/><string name="gate_mode">activity</string></map>';
 for(const [name,value] of [['kb_app',appXML],['kb_tv','<map>'+Object.entries(data).map(([k,v])=>'<string name="'+k+'">'+xml(JSON.stringify(v))+'</string>').join('')+'</map>']])run(['shell','run-as',pkg,'sh','-c',"'cat > shared_prefs/"+name+".xml'"],value);
 run(['shell','appops','set',pkg,'SYSTEM_ALERT_WINDOW','allow']);run(['shell','am','start','-n',pkg+'/com.kids.quizgate.MainActivity']);await wait(async()=>(await api('/api/parent-auth',undefined,'')).status===200,'QA HTTP unavailable');session=(await ok('/api/parent-auth/setup',{username:'轮换验收家长',pin,confirmation:pin},'')).session;



 const secret=new LocalVault('.local/management/credentials.protected.json').get(),settings=JSON.parse(fs.readFileSync('.local/management/settings.json'));
 const connect=()=>ok('/api/ai/config',{modelProvider:'deepseek',deepseekApiKey:secret.apiKey,deepseekModel:settings.model});await connect();
 const books=JSON.parse(fs.readFileSync('data/curricula/primary-index.json')).books,results=[],allKeys=new Set();let answerCount=0;
 const cases=[[2,'艺术·音乐']];
 for(const [grade,subject] of cases){
  const book=books.find(b=>b.profileGrades.includes(grade)&&[0,1].includes(b.semester)&&b.subject===subject&&b.sourceLessons&&!b.handledByCurated&&b.preferred);assert.ok(book,grade+subject);
  const course=JSON.parse(fs.readFileSync(book.courseFile)).courses[0];
  const snap=await ok('/api/settings?child='+child),config=snap.config;config.profile={grade,semester:1,subjects:['数学'],types:['choice'],unitIds:[]};config.gate.learning={...config.gate.learning,enabled:true,confirmed:true,automatic:true,courseIds:[course.id],bookIds:[book.bookId],automaticCourseIds:[course.id],minutes:1,questions:3};
  await ok('/api/settings?child='+child,{expectedRevision:snap.revision,config});assert.deepEqual((await ok('/api/settings?child='+child)).config.profile,config.profile);
  if(results.length===0)await ok('/api/ai/config',{clearDeepseekApiKey:true});await ok('/api/tasks?child='+child,{action:'prepare'});let ui=await resume();let s=await ok('/api/study?child='+child);assert.equal(s.selectedCourseCount,1);assert.equal(s.dynamicSource,true);assert.equal(s.progress.mastered,0);assert.ok(s.preparing||s.preparationError);
  const started=Date.now();let retries=0;
  while(true){
   s=await ok('/api/study?child='+child);const prep=s.preparation[0].status;
   if(prep.state==='ready')break;
   if(['error','interrupted','outdated'].includes(prep.state)){
    console.log(grade+' '+subject+' preparation: '+prep.message);assert.ok(retries<2,'Preparation failed after explicit retries');
    if(results.length===0&&retries===0){assert.equal(s.progress.mastered,0);assert.equal(s.plan.length,0);await connect();check('无密钥时明确失败，没有虚构题目或完成记录；恢复连接后显式重试');}
    retries++;await ok('/api/study?child='+child,{action:'prepare'});
   }
   assert.ok(Date.now()-started<420000,'Preparation timeout '+grade+subject);await sleep(2000);
  }
  const pool=await ok('/api/courses/practice?child='+child+'&courseId='+encodeURIComponent(course.id));
  const qs=pool.autoQuestions;assert.ok(qs.length>=8);assert.equal(pool.preparation.state,'ready');
  fs.writeFileSync(privateDir+'/prepared-'+grade+'-'+subject.replaceAll('/','-')+'.json',JSON.stringify(pool));
  await wait(()=>ui.eval('!!document.querySelector("[data-study-course]")||!!document.querySelector("#studyBegin")'),'Prepared plan not automatically rendered',25000);
  const intro=await ui.eval('!!document.querySelector("#studyBegin")');await click(ui,intro?'#studyBegin':'[data-study-course]');
  let pending,round=0;const goals=new Set();
  while((pending=(await current()).gateState.pending)&&pending.idx<pending.questionIds.length){
   const q=pending.questionSnapshot[pending.questionIds[pending.idx]];assert.ok(q.studyCapabilities.length>0);q.studyCapabilities.forEach(c=>goals.add(c));const key=C.contentKey(q);assert.ok(!allKeys.has(key));allKeys.add(key);
   await click(ui,'[data-study-option="'+q.answer+'"]');await click(ui,'#studyNext');answerCount++;assert.ok(++round<8);
  }
  await wait(async()=>!(await current()).gateState.pending,'Diagnostic task not completed');s=await ok('/api/study?child='+child);assert.equal(s.progress.assessed,1);assert.equal(s.progress.mastered,0);assert.ok(goals.size>=2);assert.equal(s.rotation.repeatCount,0);
  if(['体育与健康','艺术·音乐'].includes(subject)){assert.equal(s.knowledge[0].practicalPending,true);assert.notEqual(s.knowledge[0].status,'mastered');}

  ui=await prepare();await click(ui,'[data-study-course]');let next=(await current()).gateState.pending;assert.equal(next.flow.stage,'studyQuiz');assert.equal(next.questionIds.length,3);
  while((next=(await current()).gateState.pending)&&next.idx<next.questionIds.length){const q=next.questionSnapshot[next.questionIds[next.idx]],key=C.contentKey(q);assert.ok(!allKeys.has(key));allKeys.add(key);assert.ok(q.studyCapabilities.length>0);await click(ui,'[data-study-option="'+q.answer+'"]');await click(ui,'#studyNext');answerCount++;}
  await wait(async()=>!(await current()).gateState.pending,'Targeted practice not completed');s=await ok('/api/study?child='+child);assert.ok(s.knowledge[0].capabilities.every(c=>c.independentRight>0));assert.equal(s.progress.mastered,0);assert.equal(s.knowledge[0].practicalPending,true);check('新题组诊断后，针对练习补足第三目标；5题不重复，实际演唱仍待观察');
  const ids=qs.map(q=>q.id);if(results.length===0){if(active)active.close();run(['shell','am','force-stop',pkg]);run(['shell','am','start','-n',pkg+'/com.kids.quizgate.MainActivity']);await wait(async()=>(await api('/api/parent-auth',undefined,'')).status===200,'Restart unavailable');session=(await ok('/api/parent-auth/unlock',{username:'轮换验收家长',pin},'')).session;const after=await ok('/api/courses/practice?child='+child+'&courseId='+encodeURIComponent(course.id));assert.deepEqual(after.autoQuestions.map(q=>q.id),ids);check('已审核题组和学习证据重启后保留，不重复付费准备');}
  results.push({grade,subject,title:course.title,bookId:book.bookId,questions:qs.length,elapsedMs:Date.now()-started,retries,diagnosticAnswers:round,goals:goals.size,practicalPending:s.knowledge[0].practicalPending===true,mastered:0});check(grade+'年级'+subject+'：按目标配题、盲解复核、电视诊断完成');
  fs.writeFileSync(out+'/live-cases.json',JSON.stringify(results,null,2));
 }
 assert.equal(hash(run(['exec-out','run-as',real,'cat','shared_prefs/kb_tv.xml'])),realHash);
 fs.writeFileSync(out+'/native.json',JSON.stringify({passed:true,version:'5.40',checks,results,simulatedAnswers:answerCount,isolatedPackage:true,realFamilyUnchanged:true,allVideosTested:false},null,2));
}catch(err){try{fs.writeFileSync(privateDir+'/last-audit.json',run(['exec-out','run-as',pkg,'cat','files/primary-last-audit.json']));}catch{}try{fs.writeFileSync(privateDir+'/qa-failure.xml',run(['exec-out','run-as',pkg,'cat','shared_prefs/kb_tv.xml']));}catch{}try{fs.writeFileSync(out+'/box-failure.png',run(['exec-out','screencap','-p']));}catch{}throw err;}finally{
 if(active)active.close();if(installed)run(['uninstall',pkg]);if(policyBefore.length)testPolicy(false);if(changed){run(['shell','am','force-stop',real]);writeApp(flag(run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString(),enabled));run(['shell','am','start','-n',real+'/.MainActivity']);execFileSync(process.execPath,['tools/box-setup.mjs','--apply',...(a11y?['--boot-service']:[])],{windowsHide:true,stdio:'pipe'});console.log('真实家庭守护已恢复');}
}
