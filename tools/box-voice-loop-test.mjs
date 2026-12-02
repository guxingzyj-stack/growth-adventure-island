// 独立应用的交互式语音闭环验收；需在电视按确认并说测试短句，不保存录音，保留真实家庭资料。
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';import http from 'node:http';import os from 'node:os';
import {execFileSync,spawnSync} from 'node:child_process';import {createRequire} from 'node:module';
import {createLocalSpeech} from './lib/local-speech.mjs';
import {LocalVault} from './lib/local-vault.mjs';import {createTutor} from './lib/tutor.mjs';import {createDeepSeek} from './lib/deepseek.mjs';
const require=createRequire(import.meta.url),C=require('../js/tv-core.js');
const adb='D:/androidtool/android-sdk/platform-tools/adb.exe',serial='192.168.0.53:5555',pkg='com.kids.quizgate.logintest',real='com.kids.quizgate',base='http://192.168.0.53:18789';
const out='docs/reports/voice-step2-20261106',folder='.local/voice-loop';fs.mkdirSync(out,{recursive:true});fs.mkdirSync(folder,{recursive:true});
const run=(args,input)=>execFileSync(adb,['-s',serial,...args],{input,windowsHide:true,maxBuffer:20*1024*1024,timeout:30000}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const apk=process.argv[2]||'.local/voice-step2/isolated.apk';assert.ok(execFileSync('D:/androidtool/android-sdk/build-tools/34.0.0/aapt.exe',['dump','badging',apk],{encoding:'utf8',windowsHide:true}).includes("package: name='"+pkg+"'"));
assert.ok(!spawnSync(adb,['-s',serial,'shell','pm','path',pkg],{encoding:'utf8',windowsHide:true}).stdout.includes('package:'));
const token=crypto.randomBytes(16).toString('hex'),pin=String(crypto.randomInt(100000,999999));let session='',installed=false,original=null,enabled=null,a11y=false,worker,browser,addedPolicy=false;
const checks=[],replies=[];const speech=createLocalSpeech();let asrRequests=0;const policyKey='com.skyworthdigital.backgroundwhitelist';
const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;');
function flag(text,value){const clean=text.replace(/\s*<boolean name="enabled" value="(?:true|false)"\s*\/>/g,'');return value===null?clean:clean.replace('</map>','<boolean name="enabled" value="'+value+'"/></map>');}
function writeApp(text){run(['shell','run-as',real,'sh','-c',"'cat > shared_prefs/kb_app.xml'"],text);run(['shell','run-as',real,'rm','-f','shared_prefs/kb_app.xml.bak']);}
async function call(route,body,auth=session){const response=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{'X-KB-Token':token,'Content-Type':'application/json',...(auth?{'X-KB-Parent':auth}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});const value=await response.json();if(!response.ok)throw new Error(value.error);return value;}
function hierarchy(){run(['shell','uiautomator','dump','/data/local/tmp/kb-tutor-ui.xml']);return run(['exec-out','cat','/data/local/tmp/kb-tutor-ui.xml']).toString();}
function tap(text){const source=hierarchy();const match=[...source.matchAll(/<node\b([^>]+)>/g)].map(m=>Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(x=>[x[1],x[2]]))).find(n=>(n.text||'').includes(text));assert.ok(match,'没有找到：'+text);const b=match.bounds.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/).slice(1).map(Number);run(['shell','input','tap',String(Math.round((b[0]+b[2])/2)),String(Math.round((b[1]+b[3])/2))]);}
async function waitReply(count){const end=Date.now()+45000;while(replies.length<count){if(Date.now()>end)throw new Error('模型讲题等待超时');await sleep(500);}await sleep(1100);assert.ok(hierarchy().includes(replies[count-1].text.slice(0,20)),'模型响应未显示在原生答题页');}
try{
 const monitor=JSON.parse(fs.readFileSync('.local/stability-monitor.json','utf8'));const processes=execFileSync('powershell.exe',['-NoProfile','-Command',`Get-CimInstance Win32_Process -Filter "ProcessId = ${Number(monitor.pid)}" | Select-Object -ExpandProperty CommandLine`],{encoding:'utf8',windowsHide:true});
 if(processes.includes('box-stability.mjs')){execFileSync('taskkill.exe',['/PID',String(monitor.pid),'/F'],{windowsHide:true});fs.writeFileSync(monitor.report+'/tutor-test-interruption.json',JSON.stringify({at:new Date().toISOString(),reason:'独立讲题测试及用户要求关机，24小时观察未完成'}));}
 original=run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString();fs.writeFileSync(folder+'/production-before.xml',original);enabled=original.match(/<boolean name="enabled" value="(true|false)"\s*\/>/)?.[1]||null;
 a11y=run(['shell','settings','get','secure','enabled_accessibility_services']).toString().includes(real+'/');run(['shell','am','force-stop',real]);writeApp(flag(run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString(),'false'));
 const policy=run(['shell','settings','get','system',policyKey]).toString().trim();assert.ok(/^[a-zA-Z0-9_.,]+$/.test(policy));if(!policy.split(',').includes(pkg)){run(['shell','settings','put','system',policyKey,policy+','+pkg]);addedPolicy=true;}
 run(['install',apk]);installed=true;
 const address=Object.values(os.networkInterfaces()).flat().find(x=>x?.family==='IPv4'&&x.address.startsWith('192.168.0.')&&!x.internal)?.address;assert.ok(address);
 const cfg=C.defaults();cfg.gate.tutorVoiceEnabled=true;cfg.profile.subjects=['数学'];cfg.profile.semester=1;cfg.profile.types=['choice'];cfg.gate.bootQuiz=false;
 const q=JSON.parse(fs.readFileSync('data/bank-base.json','utf8')).questions.find(q=>q.id==='sx-g3-s1-001');
 const pending={createdAt:Date.now(),idx:0,baseCount:1,questionIds:[q.id],answers:{},questionSnapshot:{[q.id]:q}};
 const tv={gateState:{...cfg.gateState,pending},daily:{},progress:{}};
 const app='<map><int name="port" value="18789"/><string name="token">'+token+'</string><boolean name="enabled" value="false"/><boolean name="boot_quiz" value="false"/><string name="ai_worker_url">http://'+address+':18790</string></map>';
 const storage='<map><string name="kb_tv_cfg_v1">'+xml(JSON.stringify(cfg))+'</string><string name="kb_tv_v2">'+xml(JSON.stringify(tv))+'</string><string name="kb_state_v1">{}</string></map>';
 run(['shell','run-as',pkg,'mkdir','-p','shared_prefs']);for(const [name,data] of [['kb_app',app],['kb_tv',storage]])run(['shell','run-as',pkg,'sh','-c',"'cat > shared_prefs/"+name+".xml'"],data);
 run(['shell','am','start','-n',pkg+'/com.kids.quizgate.MainActivity']);for(let i=0;;i++){try{await call('/api/parent-auth');break;}catch(e){if(i>30)throw e;await sleep(500);}}
 session=(await call('/api/parent-auth/setup',{pin,confirmation:pin,username:'测试家长'},'')).session;
 const marker='.local/voice-step2/begin-loop';if(fs.existsSync(marker))fs.unlinkSync(marker);let capture=null;
 const settings=JSON.parse(fs.readFileSync('.local/management/settings.json','utf8')),secret=new LocalVault('.local/management/credentials.protected.json').get();const tutor=createTutor({box:call,modelCall:createDeepSeek({getKey:()=>secret.apiKey,getModel:()=>settings.model,timeoutMs:30000,maxTokens:900})});
 worker=http.createServer(async(req,res)=>{try{assert.equal(req.headers['x-kb-token'],token);let body='';for await(const chunk of req)body+=chunk;const input=JSON.parse(body);let result;
 if(req.url==='/api/speech/recognize'){asrRequests++;const audio=Buffer.from(input.pcm,'base64');let sum=0;for(let i=0;i<audio.length;i+=2){const n=audio.readInt16LE(i);sum+=n*n;}const stats={samples:audio.length/2,rms:Math.sqrt(sum/(audio.length/2)),inputDevice:input.inputDevice};audio.fill(0);try{result=await speech.recognize(input.pcm);capture={...stats,success:true,text:result.text};}catch(e){capture={...stats,success:false,error:e.message};throw e;}}
 else if(req.url==='/api/tutor'){result=await tutor(input);replies.push(result);}else if(req.url==='/api/speech/synthesize')result=await speech.synthesize(input.text);else throw Error('未知测试接口');
 res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result));}catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}});await new Promise(r=>worker.listen(18790,'0.0.0.0',r));
 const before=await call('/api/learning?child=child-1');run(['shell','pm','grant',pkg,'android.permission.RECORD_AUDIO']);run(['shell','input','keyevent','23']);await sleep(2500);tap('召唤精灵');tap('和精灵说话');await sleep(700);assert.ok(hierarchy().includes('开始说话'));
 fs.writeFileSync('.local/voice-step2/loop-status.json',JSON.stringify({stage:'ready'}));console.log('完整闭环收音页已就绪，等待电脑开始。');
 let deadline;console.log('等待电视确认键开始；不从电脑启动。');
 deadline=Date.now()+900000;while(!capture){if(Date.now()>deadline)throw Error('收音未送达识别服务');await sleep(500);}
 fs.writeFileSync('.local/voice-step2/loop-recognition.json',JSON.stringify(capture,null,2));assert.ok(capture.success,capture.error);assert.ok(/题|怎么|想|明白|提示/.test(capture.text),'未识别到本次学习提问，未发送给模型');await sleep(1200);assert.equal(replies.length,0);tap('确认并追问');await waitReply(1);checks.push('真机收音经本地识别，确认后交给已配置的DeepSeek讲题');
 tap('朗读讲解');let playing=false;for(let i=0;i<20;i++){await sleep(500);if(hierarchy().includes('精灵正在朗读')){playing=true;break;}}assert.ok(playing,'模型讲解未进入朗读状态');checks.push('模型讲解经电脑中文合成在盒子上播放');fs.writeFileSync(out+'/voice-loop-playing.png',run(['exec-out','screencap','-p']));tap('停止朗读');await sleep(500);assert.ok(hierarchy().includes('已停止朗读'));checks.push('可主动停止朗读');assert.deepEqual(await call('/api/learning?child=child-1'),before);checks.push('完整语音求助不修改作答或积分');
 const report={passed:true,checks,recognizedText:capture.text,samples:capture.samples,rms:capture.rms,inputDevice:capture.inputDevice,asrRequests,realModelCalls:replies.length,recordedAudioSaved:false,audioSentOnlyToLocalComputer:true,onlyConfirmedTextSentToDeepSeek:true,remoteHardwareSourceProven:false,originalMicKeyTakenOver:false,isolatedPackage:pkg};fs.writeFileSync(out+'/voice-loop.json',JSON.stringify(report,null,2));console.log(JSON.stringify({...report,recognizedText:undefined}));
}finally{
 fs.writeFileSync(out+'/voice-loop-log.txt',run(['logcat','-d','-v','threadtime','-s','KBVoice:I']).toString());speech.stop();if(browser)await browser.close();if(worker){worker.closeAllConnections();await new Promise(r=>worker.close(r));}
 if(installed)run(['uninstall',pkg]);
 if(addedPolicy){const current=run(['shell','settings','get','system',policyKey]).toString().trim();run(['shell','settings','put','system',policyKey,current.split(',').filter(p=>p!==pkg).join(',')]);}
 if(original!==null){run(['shell','am','force-stop',real]);writeApp(flag(run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString(),enabled));execFileSync(process.execPath,['tools/box-setup.mjs','--apply',...(a11y?['--boot-service']:[])],{windowsHide:true,stdio:'pipe'});run(['shell','am','start','-n',real+'/.MainActivity']);fs.writeFileSync(out+'/restored.json',JSON.stringify({restored:true,enabled,probeRemoved:true}));console.log('原守护已恢复，独立测试包已卸载。');}
}
