// 不同应用身份的真机验收；模拟云服务验证协议，绝不修改真实孩子数据或家长密码。
import {gzipSync,gunzipSync} from 'node:zlib';import fs from 'node:fs';import os from 'node:os';import http from 'node:http';import crypto from 'node:crypto';import assert from 'node:assert/strict';

import {execFileSync,spawnSync} from 'node:child_process';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),C=require('../js/tv-core.js'),B=require('../js/bank-domain.js');
const adb='D:/androidtool/android-sdk/platform-tools/adb.exe',serial='192.168.0.53:5555',pkg='com.kids.quizgate.logintest',real='com.kids.quizgate',base='http://192.168.0.53:18789';
const out='docs/reports/deepseek-20261117',folder='.local/deepseek-native-test';fs.mkdirSync(out,{recursive:true});fs.mkdirSync(folder,{recursive:true});
const run=(args,input)=>execFileSync(adb,['-s',serial,...args],{input,windowsHide:true,maxBuffer:24*1024*1024,timeout:45000}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const apk=process.argv[2]||'android/app/build/outputs/apk/debug/app-debug.apk';assert.ok(execFileSync('D:/androidtool/android-sdk/build-tools/34.0.0/aapt.exe',['dump','badging',apk],{encoding:'utf8',windowsHide:true}).includes("package: name='"+pkg+"'"));
assert.ok(!spawnSync(adb,['-s',serial,'shell','pm','path',pkg],{encoding:'utf8',windowsHide:true}).stdout.includes('package:'));
const token=crypto.randomBytes(16).toString('hex'),pin=String(crypto.randomInt(100000,999999)),secret='fixture-'+crypto.randomBytes(16).toString('hex');
const dsSecret='fixture-ds-'+crypto.randomBytes(16).toString('hex');let dsFault='',modelFault='';let session='',installed=false,original=null,enabled=null,a11y=false,server,browser;let asrFault='',ttsFault='';let wsServer;let frameMode=0;const checks=[],calls=[];
const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;');
const flag=(text,value)=>{const clean=text.replace(/\s*<boolean name="enabled" value="(?:true|false)"\s*\/>/g,'');return value===null?clean:clean.replace('</map>','<boolean name="enabled" value="'+value+'"/></map>');};
function writeApp(text){run(['shell','run-as',real,'sh','-c',"'cat > shared_prefs/kb_app.xml'"],text);run(['shell','run-as',real,'rm','-f','shared_prefs/kb_app.xml.bak']);}
async function api(route,body,auth=session){const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{'X-KB-Token':token,'Content-Type':'application/json',...(auth?{'X-KB-Parent':auth}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});return {status:r.status,data:await r.json()};}
async function ok(route,body,auth=session){const r=await api(route,body,auth);assert.ok(r.status>=200&&r.status<300,route+': '+JSON.stringify(r.data));return r.data;}
async function waitJob(job){const end=Date.now()+90000;while(Date.now()<end){const now=await ok('/api/ai/jobs/'+job.id);if(['succeeded','failed'].includes(now.status))return now;await sleep(500);}throw Error('任务等待超时');}
function hierarchy(){run(['shell','uiautomator','dump','/data/local/tmp/kb-standalone-ui.xml']);return run(['exec-out','cat','/data/local/tmp/kb-standalone-ui.xml']).toString();}
function tap(text){const match=[...hierarchy().matchAll(/<node\b([^>]+)>/g)].map(m=>Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(x=>[x[1],x[2]]))).find(n=>(n.text||'').includes(text));assert.ok(match,'没有找到：'+text);const b=match.bounds.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/).slice(1).map(Number);run(['shell','input','tap',String(Math.round((b[0]+b[2])/2)),String(Math.round((b[1]+b[3])/2))]);}
const wav=Buffer.alloc(44+16000*2*18);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);for(let i=0;i<(wav.length-44)/2;i++)wav.writeInt16LE(Math.round(1500*Math.sin(i*2*Math.PI*440/16000)),44+i*2);
try{
 original=run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString();fs.writeFileSync(folder+'/production-app-before-'+Date.now()+'.xml',original);enabled=original.match(/<boolean name="enabled" value="(true|false)"\s*\/>/)?.[1]||null;
 let learningBefore;
 a11y=run(['shell','settings','get','secure','enabled_accessibility_services']).toString().includes(real+'/');run(['shell','am','force-stop',real]);writeApp(flag(run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString(),'false'));const pausedData=run(['exec-out','run-as',real,'cat','shared_prefs/kb_tv.xml']);learningBefore=crypto.createHash('sha256').update(pausedData).digest('hex');fs.writeFileSync(folder+'/production-tv-paused-'+Date.now()+'.xml',pausedData);
 run(['install',apk]);installed=true;run(['shell','pm','grant',pkg,'android.permission.RECORD_AUDIO']);
 const address=Object.values(os.networkInterfaces()).flat().find(x=>x?.family==='IPv4'&&x.address.startsWith('192.168.0.')&&!x.internal)?.address;assert.ok(address);
 const cfg=C.defaults();cfg.gate.tutorVoiceEnabled=true;cfg.profile.subjects=['数学'];cfg.profile.semester=1;cfg.profile.types=['choice'];cfg.gate.bootQuiz=false;
 const q=JSON.parse(fs.readFileSync('data/bank-base.json','utf8')).questions.find(q=>q.id==='sx-g3-s1-001');const pending={createdAt:Date.now(),idx:0,baseCount:1,questionIds:[q.id],answers:{},questionSnapshot:{[q.id]:q}};
 const tv={gateState:{...cfg.gateState,pending},daily:{},progress:{}};
 const app='<map><int name="port" value="18789"/><string name="token">'+token+'</string><boolean name="enabled" value="false"/><boolean name="boot_quiz" value="false"/></map>';
 const storage='<map><string name="kb_tv_cfg_v1">'+xml(JSON.stringify(cfg))+'</string><string name="kb_tv_v2">'+xml(JSON.stringify(tv))+'</string><string name="kb_state_v1">{}</string></map>';
 run(['shell','run-as',pkg,'mkdir','-p','shared_prefs']);for(const [name,data] of [['kb_app',app],['kb_tv',storage]])run(['shell','run-as',pkg,'sh','-c',"'cat > shared_prefs/"+name+".xml'"],data);
 run(['shell','am','start','-n',pkg+'/com.kids.quizgate.MainActivity']);for(let i=0;;i++){try{await api('/api/parent-auth');break;}catch(e){if(i>30)throw e;await sleep(500);}}
 session=(await ok('/api/parent-auth/setup',{pin,confirmation:pin,username:'测试家长'},'')).session;
 assert.equal((await api('/api/ai/config',undefined,'')).status,401);assert.equal((await api('/api/ai/config',{apiKey:secret},'')).status,401);checks.push('连接口令不能查看智能设置或写入密钥，仍需家长身份');
 server=http.createServer(async(req,res)=>{try{const buffers=[];for await(const chunk of req)buffers.push(chunk);const text=Buffer.concat(buffers).toString(req.url==='/v1/tools/asr'?'latin1':'utf8');if(req.url==='/v1/tools/asr'){
   assert.equal(req.headers.authorization,'Bearer '+dsSecret);const raw=Buffer.from(text,'latin1');
   const cut=raw.indexOf(Buffer.from('RIFF'));assert.ok(cut>0);const wave=raw.subarray(cut);assert.equal(wave.subarray(8,16).toString(),'WAVEfmt ');assert.equal(wave.readUInt16LE(20),1);assert.equal(wave.readUInt16LE(22),1);assert.equal(wave.readUInt16LE(34),16);
   const rate=wave.readUInt32LE(24),size=wave.readUInt32LE(40);assert.ok([16000,24000].includes(rate));assert.ok(size>0&&size%2===0&&size<=6*1024*1024);assert.ok(req.headers['content-type'].startsWith('multipart/form-data; boundary='));assert.match(raw.subarray(0,cut).toString(),/name="file"; filename="speech.wav"/);assert.ok(wave.length>44+size);
   calls.push({route:req.url,rate,bytes:size});if(Number(dsFault)){res.writeHead(Number(dsFault));res.end(dsSecret);return;}
   if(dsFault==='delay'){await sleep(5000);}
   res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({request_id:'fixture',text:dsFault==='empty'?'':dsFault==='long'?'字'.repeat(161):'这题怎么想',duration_ms:Math.floor(size/rate*500)}));return;
  }
  const body=JSON.parse(text);calls.push({route:req.url,model:body.model});let result;
  if(req.url==='/v1/tools/tts'){
   assert.equal(req.headers.authorization,'Bearer '+dsSecret);assert.equal(body.format,'pcm');assert.equal(body.filter_markdown,true);assert.ok(['stella','tide'].includes(body.voice_id));
   if(Number(ttsFault)){res.writeHead(Number(ttsFault));res.end(dsSecret);return;}
   if(ttsFault==='json'){res.writeHead(200,{'Content-Type':'application/json'});res.end('{"error":"fixture"}');return;}
   const count=body.text.startsWith('你好')?24000*2:24000*2*10,pcm=Buffer.alloc(count);for(let i=0;i<count/2;i++)pcm.writeInt16LE(Math.round(1400*Math.sin(i*2*Math.PI*440/24000)),i*2);
   res.writeHead(200,{'Content-Type':'application/octet-stream',...(ttsFault==='truncated'?{'Content-Length':pcm.length+100}:{})});
   const end=ttsFault==='odd'?pcm.length-1:pcm.length;for(let i=0;i<end;i+=13001)res.write(pcm.subarray(i,Math.min(i+13001,end)));res.end();return;
  }
  if(req.url.startsWith('/api/v3/')){
   assert.equal(req.headers['x-api-key'],secret);assert.equal(req.headers.authorization,undefined);assert.match(req.headers['x-api-request-id'],/^[a-f0-9-]{36}$/);
   assert.equal(req.headers['x-api-resource-id'],'seed-tts-2.0');assert.equal(body.req_params.audio_params.format,'pcm');assert.equal(body.req_params.audio_params.sample_rate,16000);assert.ok(body.req_params.speaker.endsWith('_uranus_bigtts'));
   res.writeHead(200,{'Content-Type':'application/json'});
   if(ttsFault==='error'){res.end(JSON.stringify({code:45000001,message:secret})+'\n');return;}
   const pcm=wav.subarray(44,body.req_params.text.startsWith('你好')?44+32000*3:wav.length);
   for(let i=0;i<pcm.length;i+=13001)res.write(JSON.stringify({code:0,data:pcm.subarray(i,i+13001).toString('base64')})+'\n');
   if(ttsFault!=='truncated')res.write(JSON.stringify({code:20000000,data:null})+'\n');res.end();return;
  }
  assert.equal(req.headers.authorization,'Bearer '+(body.model==='deepseek-flash'?dsSecret:secret));assert.equal(body.response_format.type,'json_object');assert.equal(body.thinking.type,'disabled');assert.ok(body.model==='deepseek-flash'||body.model.startsWith('doubao-'));if(modelFault==='http'){res.writeHead(401);res.end(dsSecret);return;}
  {const sys=body.messages[0].content;let value;
   if(sys.includes('connectivity')||body.messages[1].content.includes('connectivity'))value={ok:true};
   else if(sys.includes('独立解答与可解性')){const problem=JSON.parse(body.messages[1].content);const solve=item=>({answer:B.solveSimple(item)?.answer||q.answer,explanation:'隔离测试独立核算',ambiguous:false});value={main:solve(problem.main),variant:solve(problem.variant)};}
   else if(sys.includes('编写员'))value={questions:[{type:'choice',difficulty:3,stem:'13分=( )秒',options:['730秒','780秒','800秒'],answer:'B',analysis:'13乘60等于780。',variant:{type:'choice',stem:'14分=( )秒',options:['820秒','840秒','860秒'],answer:'B',analysis:'14乘60等于840。'}}]};
   else if(sys.includes('复核员'))value={verdict:'pass',issues:[],summary:'隔离测试复核'};
   else value={text:'我们先看题目给出的条件，再想想单位之间的关系。你可以说说第一步准备怎么做。'};
   result={choices:[{finish_reason:modelFault==='truncated'?'length':'stop',message:{content:modelFault==='blank'?'   ':JSON.stringify(value)}}],model:'fixture-model'};
  }
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result));
 }catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'测试替身校验失败'}));}});await new Promise(r=>server.listen(18790,'0.0.0.0',r));
 const {WebSocketServer}=require(process.cwd()+'/.local/test-tools/node_modules/ws');
 wsServer=new WebSocketServer({noServer:true,perMessageDeflate:false,maxPayload:1024*1024});
 const packet=(kind,flags,value,code)=>{const json=Buffer.from(JSON.stringify(value));const data=kind===15?json:gzipSync(json);const seq=kind!==15&&(flags&1)?4:0;const header=Buffer.alloc(8+seq+(kind===15?4:0));header[0]=0x11;header[1]=(kind<<4)|flags;header[2]=kind===15?0x10:0x11;let at=4;if(kind===15){header.writeUInt32BE(code,at);at+=4;}else if(seq){header.writeInt32BE(flags&2?-2:1,at);at+=4;}header.writeUInt32BE(data.length,at);return Buffer.concat([header,data]);};
 server.on('upgrade',(req,socket,head)=>{try{
  assert.equal(req.url,'/api/v3/sauc/bigmodel_nostream');assert.equal(req.headers['x-api-key'],secret);assert.equal(req.headers.authorization,undefined);assert.equal(req.headers['x-api-resource-id'],'volc.seedasr.sauc.duration');assert.match(req.headers['x-api-request-id'],/^[a-f0-9-]{36}$/);
  if(asrFault==='forbidden'){socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n');return;}
  wsServer.handleUpgrade(req,socket,head,ws=>{
   calls.push({route:req.url,resource:req.headers['x-api-resource-id']});let configured=false,chunks=[],lastAt=0;
   ws.on('message',(bytes,binary)=>{try{
    assert.equal(binary,true);assert.equal(bytes[0],0x11);const kind=bytes[1]>>4,flags=bytes[1]&15;assert.ok(flags===0||flags===2);assert.equal(bytes[2]&15,1);assert.equal(bytes.readUInt32BE(4),bytes.length-8);const plain=gunzipSync(bytes.subarray(8));
    if(kind===1){assert.equal(configured,false);configured=true;assert.equal(bytes[2]>>4,1);const c=JSON.parse(plain.toString());assert.equal(c.audio.format,'pcm');assert.equal(c.audio.rate,16000);assert.equal(c.audio.bits,16);assert.equal(c.audio.channel,1);assert.equal(c.request.model_name,'bigmodel');ws.send(packet(9,1,{result:{text:'尚未最终确认'}}));return;}
    assert.equal(kind,2);assert.equal(configured,true);assert.ok(plain.length>0&&plain.length<=6400&&plain.length%2===0);const now=Date.now();if(lastAt)assert.ok(now-lastAt>=100,'发送间隔过短');lastAt=now;chunks.push(plain);
    if(flags&2){const pcm=Buffer.concat(chunks);assert.ok(pcm.length>=6400&&pcm.length<=384000);if(asrFault==='silence'){ws.send(packet(15,0,{detail:secret},20000003));return;}
     if(asrFault==='truncated'){ws.send(packet(9,1,{result:{text:'不完整的文字'}}));ws.close();return;}
     if(asrFault==='malformed'){ws.send(Buffer.from([0x11,0x93,0x11,0,255]));return;}
     if(asrFault==='compressed-limit'){ws.send(packet(9,3,{result:{text:'x'.repeat(300000)}}));return;}
     ws.send(packet(9,++frameMode%2===0?2:3,asrFault==='missing'?{}:{result:{text:'这题怎么想'}}));
    }
   }catch(e){ws.send(packet(15,0,{detail:'fixture failed'},45000001));ws.close();}});
  });
 }catch(e){socket.destroy();}});
const check=message=>{checks.push(message);fs.writeFileSync(out+'/progress.json',JSON.stringify({checks},null,2));console.log(message);};
const ttsCount=()=>calls.filter(c=>c.route==='/v1/tools/tts').length,asrCount=()=>calls.filter(c=>c.route==='/v1/tools/asr').length;
const empty=await ok('/api/ai/status');assert.equal(empty.modelProvider,'volcengine');assert.equal(empty.configured,false);assert.equal((await api('/api/ai/config',{modelProvider:'deepseek'})).status,400);
await ok('/api/ai/config',{volcApiKey:secret,volcSpeechKey:secret,testOrigin:'http://'+address+':18790'});
let j=await waitJob(await ok('/api/ai/test',{}));assert.equal(j.status,'succeeded',j.error);
j=await waitJob(await ok('/api/ai/speech-test',{}));assert.equal(j.status,'succeeded',j.error);check('原火山文字、16k流式合成与识别仍通过');
const volcBefore=(await ok('/api/ai/status')).providers.volcengine;
await ok('/api/ai/config',{modelProvider:'deepseek',deepseekApiKey:dsSecret});let st=await ok('/api/ai/status');assert.equal(st.model,'deepseek-flash');assert.equal(st.voice,'stella');assert.equal(st.requiresComputer,false);assert.deepEqual(st.providers.volcengine,volcBefore);
let saved=run(['exec-out','run-as',pkg,'cat','shared_prefs/kb_app.xml']).toString();assert.ok(saved.includes('ai_connection_encrypted_v1')&&!saved.includes(secret)&&!saved.includes(dsSecret));assert.ok(!JSON.stringify(st).includes(dsSecret));check('DeepSeek独立加密保存，不覆盖火山密钥、音色、模型与验证状态');
j=await waitJob(await ok('/api/ai/test',{}));assert.equal(j.status,'succeeded',j.error);assert.equal((await ok('/api/ai/status')).verified,true);check('DeepSeek官方文字协议与JSON结构验证通过');
for(const fault of ['blank','truncated','http']){modelFault=fault;j=await waitJob(await ok('/api/ai/test',{}));assert.equal(j.status,'failed');assert.ok(!JSON.stringify(j).includes(dsSecret));}modelFault='';check('空白、截断和鉴权失败不会作为有效文字回答');
j=await waitJob(await ok('/api/ai/speech-test',{}));assert.equal(j.status,'succeeded',j.error);assert.equal(calls.filter(c=>c.route==='/v1/tools/asr').at(-1).rate,24000);st=await ok('/api/ai/status');assert.ok(st.ttsVerified&&st.asrVerified);check('24k合成声音回送ASR保留真实采样率，语音两项分别验证');
const probe={childId:'child-1',questionId:q.id,pcm:wav.subarray(44,44+32000).toString('base64')};assert.equal((await ok('/api/ai/probe',probe)).text,'这题怎么想');assert.equal(calls.filter(c=>c.route==='/v1/tools/asr').at(-1).rate,16000);check('16k录音只在内存封装WAV，通过multipart file字段识别');
const silentBefore=asrCount();assert.equal((await api('/api/ai/probe',{...probe,pcm:Buffer.alloc(32000).toString('base64')})).status,400);assert.equal(asrCount(),silentBefore);
for(const fault of ['401','403','429','503','empty','long']){dsFault=fault;const r=await api('/api/ai/probe',probe);assert.equal(r.status,400);assert.ok(!JSON.stringify(r).includes(dsSecret));}dsFault='';
for(const fault of ['401','429','json','odd','truncated']){ttsFault=fault;j=await waitJob(await ok('/api/ai/speech-test',{}));assert.equal(j.status,'failed');assert.ok(!JSON.stringify(j).includes(dsSecret));}ttsFault='';check('静音本地拒绝；语音错误、畸形、奇数PCM与提前断流均不误报成功、不泄露密钥');
await ok('/api/ai/config',{deepseekApiKey:''});assert.equal((await ok('/api/ai/status')).configured,true);
const audit=await waitJob(await ok('/api/ai/jobs',{type:'audit',childId:'child-1',questionIds:[q.id],curriculum:'测试已学范围',reference:'测试参考'}));assert.equal(audit.status,'succeeded',audit.error);assert.equal(audit.results.length,1);assert.ok(audit.results[0].audit.independent);checks.push('原有独立解答与二次复核链路迁到电视，未直接发布');
 const bankBefore=await ok('/api/bank');const generated=await waitJob(await ok('/api/ai/jobs',{type:'generate',childId:'child-1',unitId:q.unitId,kp:'时间换算',count:1,curriculum:'小学三年级已学分钟与秒',reference:'1分钟等于60秒，训练分钟换算成秒。'}));assert.equal(generated.status,'succeeded',generated.error);assert.equal(generated.results[0].accepted,true);assert.equal((await ok('/api/bank')).revision,bankBefore.revision);const savedDraft=(await ok('/api/bank/drafts')).drafts[0];assert.equal((await ok('/api/bank/drafts')).drafts.length,1);assert.equal(savedDraft.source,'ai');assert.equal(savedDraft.aiProvider,'deepseek');assert.ok(savedDraft.aiAudit);checks.push('电视生成候选题、独立审核并仅保存草稿，原题库版本未变化');

 const members=await ok('/api/parents'),viewerPin=String(100000+((Number(pin)-100000+1)%900000));await ok('/api/parents',{action:'add',expectedRevision:members.revision,name:'只读测试',role:'viewer',pin:viewerPin,confirmation:viewerPin});const viewer=(await ok('/api/parent-auth/unlock',{username:'只读测试',pin:viewerPin},'')).session;
for(const [route,body] of [['/api/ai/config',{modelProvider:'volcengine'}],['/api/ai/test',{}],['/api/ai/speech-test',{}]])assert.equal((await api(route,body,viewer)).status,403);check('只读家长不能切换服务、改密钥或触发收费验证');
const before=await ok('/api/learning?child=child-1');run(['shell','run-as',pkg,'am','start','--user','0','-n',pkg+'/com.kids.quizgate.GateActivity']);await sleep(2000);tap('问星芽');const t=ttsCount();tap('讲讲题意');for(let i=0;;i++){const state=await ok('/api/ai/hold-state');if(state.playback.state==='playing'){assert.equal(state.playback.sampleRate,24000);break;}if(i>70)throw Error('自动24k播放未开始：'+JSON.stringify(state));await sleep(200);}assert.equal(ttsCount(),t+1);assert.equal((await api('/api/ai/config',{modelProvider:'volcengine'})).status,400);tap('停止朗读');check('答题讲解自动朗读，AudioTrack实际24k播放；朗读期间禁止切换服务');
const holdKey=(action)=>ok('/api/ai/hold-key-probe',{action,keyCode:23});
const waitHold=async(wanted)=>{for(let i=0;i<60;i++){const s=await ok('/api/ai/hold-state');if(s.state===wanted)return s;await sleep(150);}throw Error('未进入按住说话状态：'+wanted);};
const pcmFixture=()=>{const sample=wav.subarray(44,44+32000*4);fs.writeFileSync(folder+'/hold-tone.raw',sample);run(['push',folder+'/hold-tone.raw','/data/local/tmp/kb-hold-fixture.raw']);run(['shell','run-as',pkg,'cp','/data/local/tmp/kb-hold-fixture.raw','files/hold-test-pcm.raw']);assert.equal(Number(run(['shell','run-as',pkg,'wc','-c','files/hold-test-pcm.raw']).toString().trim().split(/\s+/)[0]),sample.length);};
const holdASR=asrCount(),holdTTS=ttsCount();pcmFixture();await holdKey('down');await waitHold('recording');await sleep(650);assert.equal(asrCount(),holdASR);assert.equal((await api('/api/ai/config',{modelProvider:'volcengine'})).status,400);await holdKey('up');
for(let i=0;;i++){if(ttsCount()>holdTTS)break;if(i>80)throw Error('松手后未自动讲解朗读：'+JSON.stringify(await ok('/api/ai/hold-state')));await sleep(200);}await sleep(500);assert.equal(asrCount(),holdASR+1);tap('停止朗读');check('按住确认键收音期间不上传；松手一次识别并自动追问朗读，无需发送按钮');
let canceled=asrCount();pcmFixture();await holdKey('down');await waitHold('recording');await sleep(300);await holdKey('cancel');await sleep(700);assert.equal(asrCount(),canceled);check('收音中取消不上传，不改变答案');
dsFault='delay';pcmFixture();await holdKey('down');await waitHold('recording');await sleep(400);await holdKey('up');for(let i=0;asrCount()===canceled;i++){if(i>40)throw Error('没有上传');await sleep(100);}const oldTTS=ttsCount();tap('返回题目');await sleep(5500);assert.equal(ttsCount(),oldTTS);assert.equal((await ok('/api/ai/hold-state')).state,'cancelled');dsFault='';check('上传后取消断开连接，晚到识别结果不会再请求回答');
assert.deepEqual(await ok('/api/learning?child=child-1'),before);check('精灵讲解与取消不改变测试孩子答案、分数和进度');
await ok('/api/ai/config',{modelProvider:'volcengine'});assert.deepEqual((await ok('/api/ai/status')).providers.volcengine,volcBefore);j=await waitJob(await ok('/api/ai/speech-test',{}));assert.equal(j.status,'succeeded',j.error);await ok('/api/ai/config',{modelProvider:'deepseek'});check('切回火山无需重填密钥且原语音仍可用，再切DeepSeek仍保留配置');
const {chromium}=require(process.cwd()+'/.local/test-tools/node_modules/playwright');browser=await chromium.launch({channel:'msedge',headless:true});
for(const width of [360,390,430]){
 const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true});await context.addInitScript(({base,session})=>{sessionStorage.setItem('kb_parent_connection',JSON.stringify({base,token:''}));sessionStorage.setItem('kb_parent_session',JSON.stringify({base,session}));},{base,session});const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/bank.html');await page.waitForFunction(()=>document.body.dataset.ready==='true');await page.waitForFunction(()=>document.querySelector('#workerState').textContent.includes('无需电脑'));await page.locator('#aiConnectionSettings > summary').click();assert.equal(await page.locator('#aiProvider').inputValue(),'deepseek');assert.equal(await page.locator('#aiDeepseekKey').inputValue(),'');assert.ok(await page.locator('#aiDeepSeekFields').isVisible());assert.equal(await page.locator('#aiVolcFields').isVisible(),false);
 if(width===390){await page.locator('#aiDeepseekVoice').selectOption('tide');await page.locator('#testSpeechConnection').click();await page.waitForFunction(()=>document.querySelector('#bankMessage').textContent.includes('先保存'));await page.locator('#aiDeepseekKey').fill(dsSecret);await page.locator('#aiProvider').selectOption('volcengine');assert.equal(await page.locator('#aiModelKey').inputValue(),'');await page.locator('#aiProvider').selectOption('deepseek');assert.equal(await page.locator('#aiDeepseekKey').inputValue(),dsSecret);await page.locator('#saveAIConnection').click();await page.waitForFunction(()=>document.querySelector('#bankMessage').textContent.includes('已加密'));assert.equal(await page.locator('#aiDeepseekKey').inputValue(),'');assert.equal((await ok('/api/ai/status')).voice,'tide');}
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);fs.writeFileSync(out+'/phone-'+width+'.png',await page.locator('#aiConnectionSettings').screenshot());assert.deepEqual(errors,[]);await context.close();
}check('手机360/390/430宽度无横向溢出；切换输入区保留草稿，保存后清空密钥，未保存不误测另一服务');
await ok('/api/ai/config',{clearDeepseekApiKey:true});st=await ok('/api/ai/status');assert.equal(st.configured,false);assert.equal(st.voiceReady,false);assert.equal(st.providers.volcengine.configured,true);assert.equal(st.providers.volcengine.ttsVerified,true);assert.equal(st.asrVerified,false);check('移除DeepSeek仅禁用该通道，不回退、不删除火山配置');
assert.equal(crypto.createHash('sha256').update(run(['exec-out','run-as',real,'cat','shared_prefs/kb_tv.xml'])).digest('hex'),learningBefore);check('真实家庭学习数据文件保持逐字一致');
fs.writeFileSync(out+'/native.json',JSON.stringify({passed:true,version:'5.34',checks,cloudMock:true,liveDeepSeek:false,realUserAudioRecorded:false,naturalVoiceAudibilityVerified:false,calls},null,2));
}catch(e){console.error('验收失败：'+e.message);throw e;}finally{
 if(browser)await browser.close();if(wsServer){for(const ws of wsServer.clients)ws.terminate();wsServer.close();}if(server){server.closeAllConnections();server.close();}
 if(installed)run(['uninstall',pkg]);run(['shell','rm','-f','/data/local/tmp/kb-hold-fixture.raw']);
 if(original!==null){run(['shell','am','force-stop',real]);writeApp(flag(run(['exec-out','run-as',real,'cat','shared_prefs/kb_app.xml']).toString(),enabled));execFileSync(process.execPath,['tools/box-setup.mjs','--apply',...(a11y?['--boot-service']:[])],{windowsHide:true,stdio:'pipe'});run(['shell','am','start','-n',real+'/.MainActivity']);console.log('真实应用已恢复；隔离测试包已移除。守护开关原值：'+enabled);}
}
