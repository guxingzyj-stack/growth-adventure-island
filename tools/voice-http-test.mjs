import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import http from 'node:http';import net from 'node:net';import crypto from 'node:crypto';import assert from 'node:assert/strict';import {spawn,spawnSync} from 'node:child_process';import {once} from 'node:events';
const folder=fs.mkdtempSync(path.join(os.tmpdir(),'adventure-voice-test-')),token=crypto.randomBytes(20).toString('hex'),out='docs/reports/voice-step2-20261106';fs.mkdirSync(out,{recursive:true});let enabled=true,child;
const box=http.createServer((req,res)=>{res.setHeader('Content-Type','application/json');if(req.headers['x-kb-token']!==token){res.writeHead(403).end('{}');return;}
 const route=req.url.split('?')[0];res.end(JSON.stringify(route==='/api/settings'?{config:{gate:{tutorEnabled:true,tutorVoiceEnabled:enabled}}}:route==='/api/status'?{activeChildId:'child-1'}:{gateState:{pending:{idx:0,questionIds:['fixture-1']}}}));});await new Promise(r=>box.listen(0,'127.0.0.1',r));
const listener=net.createServer().listen(0,'127.0.0.1');await once(listener,'listening');const port=listener.address().port;await new Promise(r=>listener.close(r));const checks=[];
async function call(route,body,supplied=token){const response=await fetch('http://127.0.0.1:'+port+route,{method:'POST',headers:{'Content-Type':'application/json','X-KB-Token':supplied},body:JSON.stringify(body),signal:AbortSignal.timeout(65000)});return{status:response.status,body:await response.json()};}
try{
 child=spawn(process.execPath,['tools/manage.mjs'],{cwd:process.cwd(),windowsHide:true,stdio:'ignore',env:{...process.env,KB_MANAGEMENT_DIR:folder,KB_MANAGEMENT_PORT:String(port),KB_BOX_URL:'http://127.0.0.1:'+box.address().port,KB_TOKEN:token}});
 for(let i=0;;i++){try{const r=await fetch('http://127.0.0.1:'+port+'/api/local/config',{headers:{'X-KB-Local':'1'}});if(r.ok)break;}catch{}if(i>60)throw Error('测试语音服务未启动');await new Promise(r=>setTimeout(r,250));}
 const context={childId:'child-1',questionId:'fixture-1'};
 assert.equal((await call('/api/speech/synthesize',{...context,text:'你好'},'wrong')).status,403);checks.push('错误配对凭据不能使用语音');
 enabled=false;assert.equal((await call('/api/speech/synthesize',{...context,text:'你好'})).status,400);checks.push('家长关闭时禁止语音');enabled=true;
 assert.equal((await call('/api/speech/synthesize',{...context,questionId:'other',text:'你好'})).status,400);checks.push('不能跨题调用语音');
 assert.equal((await call('/api/speech/recognize',{...context,pcm:'invalid!'})).status,400);checks.push('拒绝非法录音格式');
 const voice=await call('/api/speech/synthesize',{...context,text:'这道题我不太明白，请给我一点提示。'});assert.equal(voice.status,200);assert.equal(voice.body.audioSaved,false);checks.push('配对后能返回本地中文朗读');
 const pcm=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-i','pipe:0','-ac','1','-ar','16000','-f','s16le','pipe:1'],{input:Buffer.from(voice.body.wav,'base64'),maxBuffer:1024*1024,windowsHide:true});assert.equal(pcm.status,0);
 const answer=await call('/api/speech/recognize',{...context,pcm:pcm.stdout.toString('base64')});assert.equal(answer.status,200);assert.ok(/提示|明白/.test(answer.body.text));checks.push('完整HTTP链路本地识别中文');
 const late=call('/api/speech/recognize',{...context,pcm:pcm.stdout.toString('base64')});await new Promise(r=>setTimeout(r,100));enabled=false;assert.equal((await late).status,400);checks.push('处理中关闭开关不再返回识别内容');
 fs.writeFileSync(out+'/speech-http.json',JSON.stringify({passed:true,checks,syntheticSpeechOnly:true,audioSaved:false,usedRealLocalEngine:true},null,2));console.log(JSON.stringify({passed:true,checks:checks.length}));
}finally{
 if(child){child.kill();await once(child,'exit').catch(()=>{});}box.closeAllConnections();await new Promise(r=>box.close(r));
 const resolved=path.resolve(folder),expected=path.resolve(os.tmpdir())+path.sep;if(!resolved.startsWith(expected)||!path.basename(resolved).startsWith('adventure-voice-test-'))throw Error('测试目录边界异常');fs.rmSync(resolved,{recursive:true,force:true});
}
