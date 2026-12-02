// 用本机假盒子验证电脑服务的家长会话检查；不调用真实模型。
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import http from 'node:http';import net from 'node:net';
import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {once} from 'node:events';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'quizgate-worker-auth-'));let worker,received='';let passed=0;
const parentSession='test-parent-session-without-device-token';
const viewerSession='test-viewer-parent-session-without-token';
const fake=http.createServer((req,res)=>{received=req.headers['x-kb-parent']||'';res.setHeader('Content-Type','application/json');res.end(JSON.stringify({configured:true,authorized:[parentSession,viewerSession].includes(received),actor:{role:received===viewerSession?'viewer':'parent'}}));});
try{
 fake.listen(0,'127.0.0.1');await once(fake,'listening');
 const listener=net.createServer().listen(0,'127.0.0.1');await once(listener,'listening');const port=listener.address().port;await new Promise(r=>listener.close(r));
 const boxUrl='http://127.0.0.1:'+fake.address().port,root='http://127.0.0.1:'+port,token='test-worker-connection';
 worker=spawn(process.execPath,['tools/manage.mjs'],{windowsHide:true,stdio:'ignore',env:{...process.env,KB_MANAGEMENT_DIR:temp,KB_MANAGEMENT_PORT:String(port),KB_BOX_URL:boxUrl,KB_TOKEN:token,DEEPSEEK_API_KEY:'test-only-not-a-real-provider-key'}});
 for(let i=0;i<60;i++){try{if((await fetch(root+'/api/ai/status',{headers:{'X-KB-Token':token}})).ok)break}catch{}await new Promise(r=>setTimeout(r,150));}
 const post=parent=>fetch(root+'/api/ai/jobs',{method:'POST',headers:{'X-KB-Token':token,'Content-Type':'application/json',...(parent?{'X-KB-Parent':parent}:{})},body:'{"type":"invalid-test-no-model-call"}'});
 assert.equal((await post()).status,401);passed++;
 assert.equal((await post('wrong-session')).status,401);passed++;
 assert.equal((await post(parentSession)).status,400);assert.equal(received,parentSession);passed++;
 const sessionOnly=await fetch(root+'/api/ai/status',{headers:{'X-KB-Parent':parentSession}});assert.equal(sessionOnly.status,200);passed++;
 const invalidSession=await fetch(root+'/api/ai/status',{headers:{'X-KB-Parent':'invalid-parent-session-without-token'}});assert.equal(invalidSession.status,401);passed++;
 const submit=await fetch(root+'/api/ai/jobs',{method:'POST',headers:{'X-KB-Parent':parentSession,'Content-Type':'application/json'},body:'{"type":"invalid-test-no-model-call"}'});assert.equal(submit.status,400);passed++;
 assert.equal((await post(viewerSession)).status,403);passed++;
 const jobs=await(await fetch(root+'/api/ai/jobs',{headers:{'X-KB-Token':token}})).json();assert.equal(jobs.jobs.length,0);passed++;
 const preflight=await fetch(root+'/api/ai/jobs',{method:'OPTIONS',headers:{Origin:boxUrl,'Access-Control-Request-Headers':'x-kb-parent'}});assert.match(preflight.headers.get('access-control-allow-headers'),/X-KB-Parent/);passed++;
 assert.equal((await fetch(root+'/api/local/config',{headers:{'X-KB-Token':token}})).status,403);passed++;
 console.log('电脑服务家长会话检查通过：'+passed+' 项；模型请求 0 次。');
}finally{
 if(worker){worker.kill();await once(worker,'exit').catch(()=>{});}await new Promise(r=>fake.close(r));
 const resolved=path.resolve(temp);if(!resolved.startsWith(path.resolve(os.tmpdir())+path.sep)||!path.basename(resolved).startsWith('quizgate-worker-auth-'))throw new Error('测试目录边界异常');fs.rmSync(resolved,{recursive:true,force:true});
}
