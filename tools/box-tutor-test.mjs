// 独立应用身份、测试家长与题目；实际调用已配置模型，不改真实家庭密码或学习记录。
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';import http from 'node:http';import os from 'node:os';
import {execFileSync,spawnSync} from 'node:child_process';import {createRequire} from 'node:module';
import {LocalVault} from './lib/local-vault.mjs';import {createTutor} from './lib/tutor.mjs';import {createDeepSeek} from './lib/deepseek.mjs';
const require=createRequire(import.meta.url),C=require('../js/tv-core.js');
const adb='D:/androidtool/android-sdk/platform-tools/adb.exe',serial='192.168.0.53:5555',pkg='com.kids.quizgate.logintest',real='com.kids.quizgate',base='http://192.168.0.53:18789';
const out='docs/reports/tutor-20261106',folder='.local/tutor-native';fs.mkdirSync(out,{recursive:true});fs.mkdirSync(folder,{recursive:true});
const run=(args,input)=>execFileSync(adb,['-s',serial,...args],{input,windowsHide:true,maxBuffer:20*1024*1024,timeout:30000}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const apk=process.argv[2]||'.local/tutor-native/isolated.apk';assert.ok(execFileSync('D:/androidtool/android-sdk/build-tools/34.0.0/aapt.exe',['dump','badging',apk],{encoding:'utf8',windowsHide:true}).includes("package: name='"+pkg+"'"));
assert.ok(!spawnSync(adb,['-s',serial,'shell','pm','path',pkg],{encoding:'utf8',windowsHide:true}).stdout.includes('package:'));
const token=crypto.randomBytes(16).toString('hex'),pin=String(crypto.randomInt(100000,999999));let session='',installed=false,original=null,enabled=null,a11y=false,worker,browser,addedPolicy=false;
const checks=[],replies=[];const policyKey='com.skyworthdigital.backgroundwhitelist';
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
 const cfg=C.defaults();cfg.profile.subjects=['数学'];cfg.profile.semester=1;cfg.profile.types=['choice'];cfg.gate.bootQuiz=false;
 const q=JSON.parse(fs.readFileSync('data/bank-base.json','utf8')).questions.find(q=>q.id==='sx-g3-s1-001');
 const pending={createdAt:Date.now(),idx:0,baseCount:1,questionIds:[q.id],answers:{},questionSnapshot:{[q.id]:q}};
 const tv={gateState:{...cfg.gateState,pending},daily:{},progress:{}};
 const app='<map><int name="port" value="18789"/><string name="token">'+token+'</string><boolean name="enabled" value="false"/><boolean name="boot_quiz" value="false"/><string name="ai_worker_url">http://'+address+':18790</string></map>';
 const storage='<map><string name="kb_tv_cfg_v1">'+xml(JSON.stringify(cfg))+'</string><string name="kb_tv_v2">'+xml(JSON.stringify(tv))+'</string><string name="kb_state_v1">{}</string></map>';
 run(['shell','run-as',pkg,'mkdir','-p','shared_prefs']);for(const [name,data] of [['kb_app',app],['kb_tv',storage]])run(['shell','run-as',pkg,'sh','-c',"'cat > shared_prefs/"+name+".xml'"],data);
 run(['shell','am','start','-n',pkg+'/com.kids.quizgate.MainActivity']);for(let i=0;;i++){try{await call('/api/parent-auth');break;}catch(e){if(i>30)throw e;await sleep(500);}}
 session=(await call('/api/parent-auth/setup',{pin,confirmation:pin,username:'测试家长'},'')).session;
 const settings=JSON.parse(fs.readFileSync('.local/management/settings.json','utf8')),secret=new LocalVault('.local/management/credentials.protected.json').get();
 const tutor=createTutor({box:call,modelCall:createDeepSeek({getKey:()=>secret.apiKey,getModel:()=>settings.model,timeoutMs:30000,maxTokens:900})});
 worker=http.createServer(async(req,res)=>{try{assert.equal(req.headers['x-kb-token'],token);let body='';for await(const chunk of req)body+=chunk;const result=await tutor(JSON.parse(body));replies.push(result);res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result));}catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}});await new Promise(r=>worker.listen(18790,'0.0.0.0',r));
 const before=await call('/api/learning?child=child-1');
 run(['shell','input','keyevent','23']);await sleep(2500);
 tap('召唤精灵');tap('讲讲题意');await waitReply(1);checks.push('真机原生桥经已配置DeepSeek返回题意讲解');
 tap('再简单一点');await waitReply(2);assert.equal(replies[1].session,replies[0].session);checks.push('真机连续追问使用同一会话');
 fs.writeFileSync(out+'/native-tutor-live.png',run(['exec-out','screencap','-p']));
 assert.deepEqual(await call('/api/learning?child=child-1'),before);checks.push('真机求助不改学习记录或任务');
 tap('返回题目');
 // 使用独立测试题提交一个错误答案，再核实解释按实际作答生成。
 await call('/api/quiz-key',{key:'down'});await call('/api/quiz-key',{key:'enter'});await sleep(600);
 const after=await call('/api/learning?child=child-1');assert.ok(after.gateState.pending.answers[q.id]);
 tap('召唤精灵');tap('为什么这样做');await waitReply(3);assert.equal(replies[2].answered,true);checks.push('提交后可解释本题实际作答');
 fs.writeFileSync(out+'/native-tutor-explain.png',run(['exec-out','screencap','-p']));
 // 电脑服务关闭后，本地解析仍可显示。
 await new Promise(r=>worker.close(r));worker=null;tap('为什么这样做');await sleep(7000);fs.writeFileSync(out+'/native-tutor-offline.png',run(['exec-out','screencap','-p']));assert.ok(hierarchy().includes('本地学习提示'));checks.push('电脑离线自动显示本地解析');
 // 手机页面保存开关，电视当前精灵实时收起；修改只针对测试孩子。
 const {chromium}=require(process.cwd()+'/.local/test-tools/node_modules/playwright');browser=await chromium.launch({channel:'msedge',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true});const page=await context.newPage();
 await page.goto(base+'/parent.html');await page.waitForSelector('#parentPin');await page.fill('#parentUsername','测试家长').catch(()=>{});await page.fill('#parentPin',pin);await page.locator('#parentAuthForm button').click();await page.waitForFunction(()=>document.body.dataset.ready==='true');
 await page.locator('#pTabs [data-page="setup"]').click();await page.locator('#moreRules summary').click();await page.locator('#cfgTutorEnabled').uncheck();await page.locator('#btnSave').click();await page.waitForFunction(()=>document.querySelector('#btnSave').disabled);await sleep(2500);
 assert.equal((await call('/api/settings?child=child-1')).config.gate.tutorEnabled,false);assert.ok(!hierarchy().includes('你的讲题精灵'));checks.push('手机保存家长开关，真机精灵实时关闭');
 fs.writeFileSync(out+'/live-responses.json',JSON.stringify(replies,null,2));
 fs.writeFileSync(out+'/native.json',JSON.stringify({passed:true,checks,realModelCalls:replies.length,isolatedPackage:pkg,realFamilyPasswordChanged:false,realChildDataModified:false},null,2));console.log(JSON.stringify({passed:true,checks:checks.length,realModelCalls:replies.length}));
}finally{
 if(browser)await browser.close();if(worker){worker.closeAllConnections();await new Promise(r=>worker.close(r));}
 if(installed)run(['uninstall',pkg]);
 if(addedPolicy){const current=run(['shell','settings','get','system',policyKey]).toString().trim();run(['shell','settings','put','system',policyKey,current.split(',').filter(p=>p!==pkg).join(',')]);}
 if(original!==null){run(['shell','am','force-stop',real]);writeApp(flag(run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString(),enabled));execFileSync(process.execPath,['tools/box-setup.mjs','--apply',...(a11y?['--boot-service']:[])],{windowsHide:true,stdio:'pipe'});run(['shell','am','start','-n',real+'/.MainActivity']);fs.writeFileSync(out+'/restored.json',JSON.stringify({restored:true,enabled,probeRemoved:true}));console.log('原守护已恢复，独立测试包已卸载。');}
}
