import fs from 'node:fs';import assert from 'node:assert/strict';import http from 'node:http';import path from 'node:path';import {createRequire} from 'node:module';
import {createTutor} from './lib/tutor.mjs';
const require=createRequire(import.meta.url),C=require('../js/tv-core.js');
const root=process.cwd(),out='docs/reports/tutor-20261106';fs.mkdirSync(out,{recursive:true});
const q=JSON.parse(fs.readFileSync('data/bank-base.json','utf8')).questions.find(q=>q.id==='sx-g3-s1-001');
const cfg=C.defaults(),pending={createdAt:Date.now(),idx:0,questionIds:[q.id],baseCount:1,answers:{},questionSnapshot:{[q.id]:q}};
let enabled=true,grade=3,seen=[],bankReads=0,modelText='先看看题目里的时间单位，你能找到它们之间的关系吗？';
const box=async route=>route==='/api/bank'?(bankReads++,{questions:[q]}):route.startsWith('/api/settings')?{config:{profile:{grade},gate:{tutorEnabled:enabled}}}:{gateState:{pending}};
const tutor=createTutor({box,modelCall:async(system,input)=>{seen.push({system,input});return {value:{text:modelText}};}});
const checks=[];const base={childId:'child-1',questionId:q.id,mode:'hint'};
let r=await tutor(base);assert.ok(r.session);assert.equal(r.source,'model');checks.push('模型提示返回有效会话');
assert.equal(bankReads,0);checks.push('当前题快照存在时不读取整库，减少语音每轮开销');
assert.equal('answer' in seen[0].input.question,false);assert.equal('analysis' in seen[0].input.question,false);checks.push('未提交不向模型发送答案或解析');
await tutor({...base,session:r.session,mode:'followup',message:'再简单一点'});assert.equal(seen[1].input.history.length,1);checks.push('追问使用本题历史');
await assert.rejects(tutor({...base,mode:'explain'}),/先试着作答/);checks.push('未提交不能请求完整解答');
enabled=false;await assert.rejects(tutor(base),/家长已关闭/);enabled=true;checks.push('家长关闭后模型不调用');
await assert.rejects(tutor({...base,questionId:'other'}),/题目已切换/);checks.push('不能跨题获取解释');
await assert.rejects(tutor({...base,mode:'followup',message:'a'.repeat(161)}),/160/);checks.push('追问长度限制');
modelText='正确答案：B。';await assert.rejects(tutor(base),/调整提示/);checks.push('拦截直接报正确选项');
modelText='你可以数60下，看看一分钟里有多少秒。';const protectedHint=await tutor(base);assert.equal(protectedHint.source,'local');assert.ok(!protectedHint.text.includes('60'));checks.push('未作答时拦截直接带出数值答案的提示');
modelText='数六十下就是一分钟。';assert.equal((await tutor(base)).source,'local');checks.push('中文数字形式的答案也要拦截');
modelText='先比较单位，再想换算的方法。';grade=1;await tutor({...base,childId:'child-2'});assert.equal(seen.at(-1).input.grade,1);assert.equal(seen.at(-1).input.history.length,0);checks.push('不同孩子年级及对话隔离');grade=3;
pending.answers[q.id]={picked:['A'],right:false};await tutor({...base,mode:'explain',session:r.session});assert.equal(seen.at(-1).input.question.answer,q.answer);assert.deepEqual(seen.at(-1).input.question.submitted,['A']);assert.equal(seen.at(-1).input.history.length,0);checks.push('提交后讲解并重置提示阶段会话');
assert.equal(seen.at(-1).input.question.stem,q.stem);checks.push('使用任务快照题目');pending.answers={};
delete pending.questionSnapshot[q.id];const readsBefore=bankReads;await tutor(base);assert.equal(bankReads,readsBefore+1);pending.questionSnapshot[q.id]=q;checks.push('旧任务没有快照时仍可从题库读取本题');

pending.flow={id:'video-lesson-test',stage:'learning',course:JSON.parse(fs.readFileSync('data/courses.json')).courses[0]};
await tutor({...base,questionId:'lesson:video-lesson-test:video'});assert.equal(seen.at(-1).input.question.lesson.contextSource,'course-metadata');assert.ok(!('cardText' in seen.at(-1).input.question.lesson));assert.match(seen.at(-1).system,/不能读取视频/);await assert.rejects(tutor({...base,questionId:'lesson:video-lesson-test:0'}),/课程已切换/);delete pending.flow;checks.push('学习精灵只使用课程目标，不读取导学卡或声称看过视频；旧卡片请求失效');

const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
  res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.png':'image/png'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 const {chromium}=require(path.join(root,'.local/test-tools/node_modules/playwright'));browser=await chromium.launch({channel:'msedge',headless:true});
 for(const size of [[1280,720],[1920,1080]]){
  const context=await browser.newContext({viewport:{width:size[0],height:size[1]}}),page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({cfg,pending})=>{const data={kb_tv_cfg_v1:JSON.stringify(cfg),kb_tv_v2:JSON.stringify({gateState:{pending},daily:{},progress:{}})};
   window.__tutorOn=true;window.__requests=[];let count=0;
   window.KBAndroid={isNative:()=>true,get:k=>data[k]||null,set:(k,v)=>data[k]=v,remove:k=>delete data[k],notify:()=>{},closeGate:()=>{},tutorEnabled:()=>window.__tutorOn,tutorStart:s=>{window.__requests.push(JSON.parse(s));count=0;return JSON.stringify({id:'test-job'});},tutorPoll:()=>JSON.stringify(++count<2?{state:'thinking'}:{state:'done',source:'model',session:'test-session',text:'先看看题目中的单位，你发现了什么？'})};window.__storage=data;
  },{cfg,pending});
  await page.goto('http://127.0.0.1:'+server.address().port+'/gate.html');await page.waitForSelector('#tutorLaunch');
  const before=await page.evaluate(()=>JSON.stringify(window.__storage));
  await page.evaluate(()=>KBGate.remoteKey('up'));assert.equal(await page.evaluate(()=>document.activeElement.id),'tutorLaunch');await page.evaluate(()=>KBGate.remoteKey('enter'));
  await page.waitForSelector('#tutorPanel:not([hidden])');assert.equal(await page.locator('[data-tutor-mode="explain"]').count(),0);checks.push(size.join('x')+'遥控召唤且未作答隐藏完整解答');
  await page.evaluate(()=>KBGate.remoteKey('down'));await page.evaluate(()=>KBGate.remoteKey('enter'));await page.waitForFunction(()=>document.querySelector('#tutorChat').textContent.includes('你发现了什么'));
  await page.locator('[data-follow="再简单一点"]').click();await page.waitForFunction(()=>window.__requests.length===2);await page.waitForFunction(()=>!document.querySelector('#tutorSend').disabled);
  assert.equal(await page.evaluate(()=>window.__requests[1].session),'test-session');checks.push(size.join('x')+'连续追问保留会话');
  await page.screenshot({path:out+'/tutor-'+size[0]+'.png'});
  const bounds=await page.locator('#tutorPanel').boundingBox();assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=size[0]&&bounds.y+bounds.height<=size[1]);
  for(const el of await page.locator('#tutorPanel button').all()){const b=await el.boundingBox();assert.ok(!b||b.y+b.height<=size[1]);}
  assert.equal(await page.evaluate(()=>JSON.stringify(window.__storage)),before);checks.push(size.join('x')+'求助不改答案进度积分');
  await page.keyboard.press('Escape');assert.equal(await page.locator('#tutorPanel').isVisible(),false);assert.equal(await page.evaluate(()=>document.activeElement.id),'tutorLaunch');
  await page.locator('#tutorLaunch').click();await page.evaluate(()=>window.__tutorOn=false);await page.waitForFunction(()=>document.querySelector('#tutorLaunch').hidden);assert.equal(await page.locator('#tutorPanel').isVisible(),false);checks.push(size.join('x')+'家长关闭实时隐藏入口并收起精灵');
  assert.deepEqual(errors,[]);await context.close();
 }
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync(out+'/automated.json',JSON.stringify({passed:true,checks,modelTestDouble:true},null,2));console.log(JSON.stringify({passed:true,checks:checks.length,report:out+'/automated.json'}));
