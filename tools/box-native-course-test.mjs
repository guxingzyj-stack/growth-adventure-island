// Owned-media replay/lifecycle QA in a separate app; never awards real family points.
import fs from 'node:fs';import assert from 'node:assert/strict';import crypto from 'node:crypto';import{execFileSync}from'node:child_process';import{createRequire}from'node:module';
import http from 'node:http';
const require=createRequire(import.meta.url),C=require('../js/tv-core.js'),real='com.kids.quizgate',pkg=real+'.logintest',out='docs/reports/course-memory-20261109';fs.mkdirSync(out,{recursive:true});
const run=(a,input)=>execFileSync('D:/androidtool/android-sdk/platform-tools/adb.exe',['-s','192.168.0.53:5555',...a],{input,windowsHide:true,timeout:40000,maxBuffer:32*1024*1024}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(f,why,ms=30000){const until=Date.now()+ms;while(Date.now()<until){try{const x=await f();if(x)return x}catch{}await sleep(500)}throw Error(why)}
function flag(s,v){return s.replace(/\s*<boolean name="enabled" value="(?:true|false)"\s*\/>/g,'').replace('</map>',v==null?'</map>':'<boolean name="enabled" value="'+v+'"/></map>')}
const xml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
const original=run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString(),enabled=original.match(/<boolean name="enabled" value="(true|false)"\s*\/>/)?.[1]||null;let installed=false;
const owned=fs.readFileSync('tests/fixtures/course-playback.mp4');
const server=http.createServer((req,res)=>{if(req.url!='/owned-video.mp4'){res.writeHead(404);res.end();return}const range=req.headers.range?.match(/bytes=(\d+)-(\d*)/);let start=range?+range[1]:0,end=range&&range[2]?Math.min(+range[2],owned.length-1):owned.length-1;res.writeHead(range?206:200,{'Content-Type':'video/mp4','Content-Length':end-start+1,'Accept-Ranges':'bytes',...(range?{'Content-Range':`bytes ${start}-${end}/${owned.length}`}:{})});res.end(owned.subarray(start,end+1));});await new Promise(r=>server.listen(19300,'127.0.0.1',r));
const state=()=>JSON.parse(run(['exec-out','run-as',pkg,'cat','files/course-native-state.json']).toString());
function ui(){run(['shell','uiautomator','dump','/data/local/tmp/kb-memory-ui.xml']);return run(['exec-out','cat','/data/local/tmp/kb-memory-ui.xml']).toString()}
function flow(){const s=run(['exec-out','run-as',pkg,'cat','shared_prefs/kb_tv.xml']).toString().match(/<string name="kb_tv_v2">([\s\S]*?)<\/string>/)[1];return JSON.parse(s.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&amp;','&')).gateState.pending.flow}
function open(){run(['shell','run-as',pkg,'rm','-f','files/course-native-state.json']);run(['shell','run-as',pkg,'am','start','--user','0','-n',pkg+'/com.kids.quizgate.LearningVideoActivity','--es','childId','child-1','--es','taskId','native-memory-fixture','--ez','testCoursePlayer','true','--ez','testNativeCourse','true'])}
try{
 run(['reverse','tcp:19300','tcp:19300']);
 run(['shell','am','force-stop',real]);run(['shell','run-as',real,'sh','-c',"'cat > shared_prefs/kb_app.xml'"],flag(run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString(),'false'));run(['shell','run-as',real,'rm','-f','shared_prefs/kb_app.xml.bak']);
 run(['install','-r','.local/course-tasks-native/test.apk']);installed=true;run(['shell','run-as',pkg,'mkdir','-p','shared_prefs','files']);
 const cfg=C.defaults();cfg.gate.learning={...cfg.gate.learning,enabled:true,confirmed:true};const course=JSON.parse(fs.readFileSync('data/courses.json')).courses[0],task={createdAt:Date.now(),questionIds:[],answers:{},idx:0,flow:{id:'native-memory-fixture',stage:'learning',mode:'both',course,videoSeconds:15,learningSeconds:15,videoPosition:2,targetSeconds:480,questionCount:3,learningDone:false}};
 run(['shell','run-as',pkg,'sh','-c',"'cat > shared_prefs/kb_app.xml'"],'<map><int name="port" value="18789"/><string name="token">'+crypto.randomBytes(16).toString('hex')+'</string><boolean name="enabled" value="false"/></map>');
 run(['shell','run-as',pkg,'sh','-c',"'cat > shared_prefs/kb_tv.xml'"],'<map><string name="kb_tv_cfg_v1">'+xml(JSON.stringify(cfg))+'</string><string name="kb_tv_v2">'+xml(JSON.stringify({gateState:{...cfg.gateState,pending:task},daily:{},progress:{}}))+'</string></map>');
 run(['shell','run-as',pkg,'sh','-c',"'cat > files/owned-course-player.html'"],'<meta charset="utf-8"><h1>平台导航不可显示</h1><video></video>');
 open();let s=await wait(()=>{const x=state();return x.ready&&x.playing&&x.webReleased&&x.position>=1.5&&x},'Native handoff and saved position did not render');const pid=run(['shell','pidof',pkg]).toString().trim();const memory=[];
 for(let round=0;round<3;round++){
   await wait(()=>state().ended,'Owned video did not complete');assert.ok(ui().includes('text="重新播放"'));run(['shell','input','keyevent','23']);await wait(()=>{const x=state();return x.playing&&!x.ended&&x.position<5},'Remote OK failed to replay completed video');assert.equal(run(['shell','pidof',pkg]).toString().trim(),pid);memory.push(run(['shell','dumpsys','meminfo',pkg]).toString().match(/TOTAL\s+(\d+)/)?.[1]);console.log('Completed and replayed owned video: '+(round+1));
 }
 await wait(()=>state().ended,'Final owned replay did not finish');assert.ok(flow().videoSeconds>15);assert.equal(flow().stage,'learning');run(['shell','input','keyevent','4']);await sleep(2000);const exited=run(['shell','dumpsys','activity','activities']).toString();assert.ok(!exited.split('\n').some(s=>s.includes('mResumedActivity')&&s.includes(pkg)&&s.includes('LearningVideoActivity')),'Leaving must close the course activity');
 open();await wait(()=>{const x=state();return x.ready&&x.playing&&x.webReleased&&x.position<5},'Completed course must reopen from the beginning');assert.equal(flow().id,'native-memory-fixture');fs.writeFileSync(out+'/native-playing.png',run(['exec-out','screencap','-p']));
 fs.writeFileSync(out+'/owned-native.json',JSON.stringify({passed:true,replayRounds:3,reopenedAfterExit:true,completedCourseReopensFromStart:true,sameProcessDuringReplay:true,webReleased:true,exitClosesActivity:true,savedPositionRestored:true,learningContinues:true,noRealRewards:true,memoryPssKB:memory},null,2));
}catch(e){
 for(const name of ['course-native-state.json','course-page-state.json','course-player-controls.jsonl'])try{fs.writeFileSync(out+'/'+name,run(['exec-out','run-as',pkg,'cat','files/'+name]))}catch{}
 fs.writeFileSync(out+'/failed.png',run(['exec-out','screencap','-p']));throw e
}finally{
 try{run(['reverse','--remove','tcp:19300'])}catch{}server.close();
 if(installed)run(['uninstall',pkg]);run(['shell','am','force-stop',real]);run(['shell','run-as',real,'sh','-c',"'cat > shared_prefs/kb_app.xml'"],flag(run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString(),enabled));run(['shell','run-as',real,'rm','-f','shared_prefs/kb_app.xml.bak']);run(['shell','am','start','-n',real+'/.MainActivity']);await sleep(2500);execFileSync(process.execPath,['tools/box-setup.mjs','--apply','--boot-service'],{windowsHide:true,stdio:'pipe'});console.log('Original guard restored');
}
