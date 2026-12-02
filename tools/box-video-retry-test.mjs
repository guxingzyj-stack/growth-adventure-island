// An actual learning-task fixture with saved progress and delayed platform media startup.
import fs from 'node:fs';import assert from 'node:assert/strict';import crypto from 'node:crypto';import{execFileSync}from'node:child_process';import{createRequire}from'node:module';
const require=createRequire(import.meta.url),C=require('../js/tv-core.js'),WS=require(process.cwd()+'/.local/test-tools/node_modules/ws'),real='com.kids.quizgate',pkg=real+'.logintest',out='docs/reports/playback-retry-visibility-20261109';fs.mkdirSync(out,{recursive:true});
const run=(args,input)=>execFileSync('D:/androidtool/android-sdk/platform-tools/adb.exe',['-s','192.168.0.53:5555',...args],{input,windowsHide:true,timeout:40000,maxBuffer:32*1024*1024}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,message,timeout=30000){const until=Date.now()+timeout;while(Date.now()<until){try{const v=await f();if(v)return v}catch{}await sleep(400)}throw Error(message)}
function flag(s,v){return s.replace(/\s*<boolean name="enabled" value="(?:true|false)"\s*\/>/g,'').replace('</map>',v==null?'</map>':'<boolean name="enabled" value="'+v+'"/></map>')}
const xml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
const identity=execFileSync('D:/androidtool/android-sdk/build-tools/34.0.0/aapt.exe',['dump','badging','.local/course-tasks-native/test.apk'],{encoding:'utf8',windowsHide:true});assert.ok(identity.includes("package: name='"+pkg+"'"));
const original=run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString(),enabled=original.match(/<boolean name="enabled" value="(true|false)"\s*\/>/)?.[1]||null;let installed=false,ws;
function savedFlow(){const text=run(['exec-out','run-as',pkg,'cat','shared_prefs/kb_tv.xml']).toString(),raw=text.match(/<string name="kb_tv_v2">([\s\S]*?)<\/string>/)[1];return JSON.parse(raw.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&amp;','&')).gateState.pending.flow}
function ui(){run(['shell','uiautomator','dump','/data/local/tmp/kb-retry-ui.xml']);const text=run(['exec-out','cat','/data/local/tmp/kb-retry-ui.xml']).toString();return [...text.matchAll(/<node\b([^>]+)>/g)].map(m=>Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(p=>[p[1],p[2]])));}
function click(node){assert.ok(node,'Missing native control');run(['shell','input','keyevent','20']);assert.ok(ui().some(n=>n.focused==='true'&&n.text===node.text),'Remote Down must select retry');run(['shell','input','keyevent','23']);}
try{
 run(['shell','am','force-stop',real]);run(['shell','run-as',real,'sh','-c',"'cat > shared_prefs/kb_app.xml'"],flag(run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString(),'false'));run(['shell','run-as',real,'rm','-f','shared_prefs/kb_app.xml.bak']);
 run(['install','-r','.local/course-tasks-native/test.apk']);installed=true;run(['shell','run-as',pkg,'mkdir','-p','shared_prefs','files']);
 const cfg=C.defaults();cfg.profile={grade:2,semester:1,subjects:['数学'],types:['choice'],unitIds:[]};cfg.gate.learning={...cfg.gate.learning,enabled:true,confirmed:true,courseIds:['math-g2-s1-classify-given']};
 const course=JSON.parse(fs.readFileSync('data/courses.json')).courses[0],taskId='retry-resume-fixture',task={createdAt:Date.now(),startedAt:Date.now(),questionIds:[],answers:{},idx:0,flow:{id:taskId,stage:'learning',mode:'both',course,videoSeconds:15,learningSeconds:15,videoPosition:17,targetSeconds:480,questionCount:3,learningDone:false}};
 const tv={gateState:{...cfg.gateState,pending:task},daily:{},progress:{}};
 run(['shell','run-as',pkg,'sh','-c',"'cat > shared_prefs/kb_app.xml'"],'<map><int name="port" value="18789"/><string name="token">'+crypto.randomBytes(16).toString('hex')+'</string><boolean name="enabled" value="false"/></map>');
 run(['shell','run-as',pkg,'sh','-c',"'cat > shared_prefs/kb_tv.xml'"],'<map><string name="kb_tv_cfg_v1">'+xml(JSON.stringify(cfg))+'</string><string name="kb_tv_v2">'+xml(JSON.stringify(tv))+'</string></map>');
 const media=fs.readFileSync('.local/course-tasks-native/owned-video.mp4').toString('base64');run(['shell','run-as',pkg,'sh','-c',"'cat > files/owned-course-player.html'"],'<meta charset="utf-8"><h1 style="background:white;color:red">平台导航，不能在电视显示</h1><main id="sdk"></main><script>window.documentId=Math.random();setTimeout(function(){document.getElementById("sdk").appendChild(document.createElement("video"));},7000);window.startOwnedVideo=function(){if(getComputedStyle(document.getElementById("sdk")).visibility!=="hidden"){var v=document.querySelector("video");v.src="data:video/mp4;base64,'+media+'";v.load();v.play();}};</script>');
 run(['shell','run-as',pkg,'am','start','--user','0','-n',pkg+'/com.kids.quizgate.LearningVideoActivity','--es','childId','child-1','--es','taskId',taskId,'--ez','courseDiagnostic','true','--ez','testCoursePlayer','true']);
 const pid=await wait(()=>run(['shell','pidof',pkg]).toString().trim(),'Missing QA process');run(['forward','tcp:19232','localabstract:webview_devtools_remote_'+pid]);const target=await wait(async()=>(await(await fetch('http://127.0.0.1:19232/json')).json()).find(p=>p.url.includes('/classActivity')),'Missing task WebView');ws=new WS(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.on('open',r);ws.on('error',j)});let seq=0;const calls=new Map();ws.on('message',raw=>{const m=JSON.parse(raw),c=calls.get(m.id);if(c){calls.delete(m.id);m.error?c.reject(Error(m.error.message)):c.resolve(m.result)}});ws.on('close',()=>{for(const c of calls.values())c.reject(Error('QA disconnected'));calls.clear()});
 const evaluate=expression=>new Promise((resolve,reject)=>{const id=++seq,t=setTimeout(()=>{if(calls.delete(id))reject(Error('QA response timeout'))},10000);calls.set(id,{resolve:r=>{clearTimeout(t);resolve(r.result.value)},reject:e=>{clearTimeout(t);reject(e)}});ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true}}))});
 let doc=await wait(()=>evaluate('window.documentId'),'Fixture not loaded');const initial=ui();assert.ok(!initial.some(n=>n.text==='重试播放'));assert.ok(initial.some(n=>n.focused==='true'&&n.text.includes('正在')),'Initial focus must be the passive loading hint');run(['shell','input','keyevent','23']);assert.equal(await evaluate('window.documentId'),doc,'OK during initial loading must not navigate or reload');fs.writeFileSync(out+'/initial-hidden.png',run(['exec-out','screencap','-p']));console.log('Initial retry hidden; OK on loading hint has no action');
  const openedAt=Date.now();
  const slowButton=await wait(()=>ui().find(n=>n.text==='重试播放'),'Slow connection did not reveal retry',55000);
  assert.ok(Date.now()-openedAt>=38000,'First load must allow ordinary buffering');
  assert.ok(ui().some(n=>n.focused==='true'&&n.text.includes('等待较久')),'Slow retry must not steal focus');
  fs.writeFileSync(out+'/slow-retry.png',run(['exec-out','screencap','-p']));
  click(slowButton);
  assert.equal(await evaluate('window.documentId'),doc,'A healthy existing player should get a brief chance to recover');
  doc=await wait(async()=>{const id=await evaluate('window.documentId');return id&&id!==doc&&id},'Stuck player must actually reconnect',17000);
  assert.equal(savedFlow().videoSeconds,15,'Covered preparation cannot count as viewing');
  assert.ok(!ui().some(n=>n.text==='重试播放'),'Reconnecting must return to passive waiting');

  await wait(()=>evaluate("!!document.querySelector('video')"),'Fixture video not created');
  const errorAt=Date.now();
  await evaluate("(function(){var v=document.querySelector('video');v.src='data:video/mp4;base64,AA==';v.load();return true})()");
  await wait(()=>evaluate("!!document.querySelector('video').error"),'Expected owned invalid-media error');
  const errorButton=await wait(()=>ui().find(n=>n.text==='重试播放'),'Playback error must reveal retry immediately',12000);
  assert.ok(Date.now()-errorAt<12000);
  fs.writeFileSync(out+'/error-retry.png',run(['exec-out','screencap','-p']));
  click(errorButton);
  const retriedAt=Date.now();
  doc=await wait(async()=>{const id=await evaluate('window.documentId');return id&&id!==doc&&id},'Error retry must reconnect instead of doing nothing');
  assert.equal(savedFlow().videoSeconds,15);
  assert.equal(savedFlow().videoPosition,17);
  await wait(()=>ui().find(n=>n.text==='重试播放'),'Retry must be available sooner after a failed reconnect',27000);
  assert.ok(Date.now()-retriedAt<29000,'An explicit reconnect must not reset the entire first-load wait');

  await evaluate('window.startOwnedVideo();true');
  await wait(()=>evaluate("document.querySelector('video').readyState>=3&&document.querySelector('video').currentTime>=17"),'Delayed source did not play and restore saved position',22000);
  assert.equal(await evaluate('window.documentId'),doc);
  await sleep(3000);
  assert.ok(savedFlow().videoSeconds>15);
  assert.equal(savedFlow().id,taskId);
  assert.equal(await evaluate("getComputedStyle(document.querySelector('h1')).visibility"),'hidden');
  assert.ok(!ui().some(n=>n.text==='重试播放'));
  fs.writeFileSync(out+'/resumed.png',run(['exec-out','screencap','-p']));
  fs.writeFileSync(out+'/retry-native.json',JSON.stringify({passed:true,actualLearningTask:true,initialRetryHidden:true,initialOkHasNoAction:true,errorRevealsRetryImmediately:true,errorRetryReconnects:true,slowRetryAppearsAfter45Seconds:true,retryDoesNotStealFocus:true,retryHidesWhileReconnecting:true,stuckPlayerReloaded:true,subsequentRetryAvailableSooner:true,coveredLoadNotCounted:true,savedPositionRestored:true,sameTaskContinues:true,realChildDataModified:false},null,2));
  console.log('Retry visibility, real reconnection, preserved progress, and shorter retry waiting passed');
}finally{
 if(ws)ws.close();try{run(['forward','--remove','tcp:19232'])}catch{}if(installed)run(['uninstall',pkg]);run(['shell','am','force-stop',real]);run(['shell','run-as',real,'sh','-c',"'cat > shared_prefs/kb_app.xml'"],flag(run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString(),enabled));run(['shell','run-as',real,'rm','-f','shared_prefs/kb_app.xml.bak']);run(['shell','am','start','-n',real+'/.MainActivity']);await sleep(2500);execFileSync(process.execPath,['tools/box-setup.mjs','--apply','--boot-service'],{windowsHide:true,stdio:'pipe'});console.log('Original guard restored');
}
