// 用独立 Edge 上下文验证手机宽度的真实页面；只连接临时参考服务，不操作孩子记录。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || path.join(root, '.local/test-tools/node_modules/playwright'));
const browserEngine = process.env.KB_BROWSER_ENGINE === 'webkit' ? 'webkit' : 'edge';
const C = require('../js/tv-core.js'), P = require('../js/parent-domain.js');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'quizgate-browser-tests-'));
const out = path.resolve(root, process.env.KB_REPORT_DIR || 'docs/reports/simplification-implementation-20261105'); fs.mkdirSync(out, { recursive: true });
let browser, server;
const actor={id:'owner',name:'家长',role:'owner'};
async function familyMocks(context){
 await context.route('**/api/family',r=>r.fulfill({json:{revision:1,events:[],children:[{id:'child-1',name:'验收孩子',username:'child1',enabled:true,archived:false}],viewingIds:['child-1']}}));
 await context.route('**/api/parents',r=>r.fulfill({json:{revision:1,users:[{...actor,enabled:true}],actor}}));
}

const token = 'test-browser-' + Math.random().toString(36).slice(2), qid = 'sx-g3-s1-001';
let passed = 0;
try {
  const base = JSON.parse(fs.readFileSync(path.join(root, 'data/bank-base.json'), 'utf8'));
  const q = base.questions.find(q => q.id === qid), cfg = C.defaults();
  const fixture = { cfg, tv: { daily: {}, progress: { [qid]: { seen: 3, right: 0, wrong: 3, last: Date.now() } },
    gateState: { accumulatedSec: 0, lastTickAt: Date.now(), pending: { createdAt: 1, questionIds: [qid], answers: {}, idx: 0, baseCount: 1 } } },
  app: { done: { [qid]: { r: 0, w: 3 } }, wrong: { [qid]: { count: 3, mastered: false } } } };
  const file = path.join(temp, 'state.json'); fs.writeFileSync(file, JSON.stringify(fixture));
  const listener = net.createServer().listen(0, '127.0.0.1'); await once(listener, 'listening');
  const port = listener.address().port; await new Promise(r => listener.close(r));
  const baseUrl = 'http://127.0.0.1:' + port;
  server = spawn(process.execPath, ['tools/tv-server.mjs','--port',String(port)], { cwd:root, windowsHide:true, stdio:'ignore',
    env:{...process.env,KB_TOKEN:token,KB_STATE_FILE:file,KB_BANK_DIR:path.join(temp,'bank')} });
  const api = async (route, body) => {
    const r = await fetch(baseUrl + route, { method:body===undefined?'GET':'POST',headers:{'X-KB-Token':token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error); return j;
  };
  const deadline = Date.now()+10000;
  while(true) { try { await api('/api/ping');break; } catch(e) { if(Date.now()>deadline)throw e;await new Promise(r=>setTimeout(r,100)); } }
  browser = browserEngine === 'webkit' ? await webkit.launch({headless:true}) : await chromium.launch({ channel:'msedge',headless:true });
  const context = await browser.newContext({ viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1 });
  // 参考服务无原生密码接口，测试中明确提供验证替身；不再依赖 404 跳过密码。
  await context.route(baseUrl+'/api/**',route=>route.continue({headers:{...route.request().headers(),'X-KB-Token':token}}));
  await familyMocks(context);
  let referenceAuthenticated=false;
  await context.route('**/api/parent-auth**',route=>{
    if(route.request().method()==='GET')return route.fulfill({json:{actor,configured:true,authorized:referenceAuthenticated&&route.request().headers()['x-kb-parent']==='browser-reference-parent-session'}});
    referenceAuthenticated=true;return route.fulfill({json:{actor,session:'browser-reference-parent-session'}});
  });
  const page = await context.newPage(), errors=[];
  page.on('dialog', dialog => dialog.accept());
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({ qid,baseUrl })=>{
    sessionStorage.setItem('kb_parent_connection',JSON.stringify({base:baseUrl,token:''}));
    localStorage.setItem('kb_state_v1',JSON.stringify({done:{[qid]:{r:999,w:0}},wrong:{}}));
  },{qid,baseUrl});
  await page.goto(baseUrl+'/parent.html');
  await page.waitForSelector('#parentAuthForm').catch(async e=>{console.log(JSON.stringify({pageErrors:errors,message:await page.locator('#pMsg').textContent(),auth:await page.locator('#parentAuthMount').textContent(),form:await page.locator('#connectionStatus').textContent()}));throw e;});
  assert.equal(await page.locator('#cfgGrade').isDisabled(),true);passed++;
  assert.equal(await page.locator('#settingsForm').isVisible(),false);passed++;
  await page.fill('#parentPin','111111');await page.locator('#parentAuthForm button').click();
  await page.waitForFunction(()=>!document.querySelector('#settingsForm').disabled && document.querySelector('#poolInfo').textContent.includes('候选')).catch(async e=>{console.log(JSON.stringify({errors,message:await page.locator('#pMsg').textContent(),family:await page.locator('#familyMount').textContent(),pool:await page.locator('#poolInfo').textContent()}));throw e;});
  assert.equal(await page.inputValue('#cfgGrade'),'3');passed++;
  await page.click('button[data-page="board"]');
  await page.waitForFunction(()=>document.querySelector('#wrongTable').textContent.includes('sx-g3-s1-001'));
  assert.match(await page.locator('#wrongTable').textContent(),/3 次/);passed++;
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:path.join(out,'parent-mobile-records.png'),fullPage:true});
  await page.click('button[data-page="setup"]');
  assert.equal(await page.locator('#practiceQuantity').isVisible(),true);
  assert.equal(await page.locator('#learningQuantity').isVisible(),false);
  await page.selectOption('#cfgTaskKind','learning');
  assert.equal(await page.locator('#practiceQuantity').isVisible(),false);
  assert.equal(await page.locator('#learningQuantity').isVisible(),true);
  assert.equal(await page.locator('#learningRules').isVisible(),true);
  await page.selectOption('#cfgTaskKind','practice');passed++;
  await page.selectOption('#cfgInterval','10');await page.locator('#cfgInterval').press('Tab');
  assert.equal((await api('/api/settings')).config.gate.intervalMinutes,25);passed++;
  await page.click('#btnSave');await page.waitForFunction(()=>document.querySelector('#pMsg').textContent.includes('已保存到电视'));
  assert.equal((await api('/api/settings')).config.gate.intervalMinutes,10);passed++;
  await page.route('**/api/settings*',async route=>route.request().method()==='POST' ? route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'模拟断网保存失败'})}) : route.fallback());
  await page.selectOption('#cfgInterval','15');await page.locator('#cfgInterval').press('Tab');await page.click('#btnSave');
  await page.waitForFunction(()=>document.querySelector('#pMsg').textContent.includes('模拟断网保存失败'));
  assert.equal((await api('/api/settings')).config.gate.intervalMinutes,10);assert.equal(await page.inputValue('#cfgInterval'),'15');passed++;
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:path.join(out,'parent-mobile-save-failure.png'),fullPage:true});
  await page.unroute('**/api/settings*');
  const snapshot=await api('/api/settings'),other=P.editable(snapshot.config);other.gate.batchQuestions=2;
  await api('/api/settings',{expectedRevision:snapshot.revision,config:other});
  await page.click('#btnSave');await page.waitForFunction(()=>document.querySelector('#pMsg').textContent.includes('其他设备'));
  assert.equal(await page.inputValue('#cfgInterval'),'15');passed++;
  await page.click('#btnReload');await page.waitForFunction(()=>document.querySelector('#cfgInterval').value==='10'&&document.querySelector('#cfgBatch').value==='2');passed++;
  await page.selectOption('#cfgInterval','20');await page.waitForTimeout(5300);
  assert.equal(await page.inputValue('#cfgInterval'),'20');passed++;
  await page.locator('#cfgInterval').press('Tab');await page.click('#btnReload');
  await page.waitForFunction(()=>document.querySelector('#cfgInterval').value==='10');
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:path.join(out,'parent-mobile-settings.png'),fullPage:true});
  await page.click('#bankLink');await page.waitForFunction(()=>document.querySelector('#publishedVersion').textContent.includes('/ r0'));
  await page.waitForFunction(()=>document.querySelector('#aiCurriculum').value.length>0);
  assert.ok(await page.inputValue('#generateKp'));assert.ok(await page.inputValue('#aiReference'));
  assert.equal(await page.locator('#publishDrafts').isDisabled(),true);passed++;
  await page.fill('#aiReference','家长自己补充的课内要求');await page.click('#refreshBank');
  await page.waitForFunction(()=>!document.querySelector('#refreshBank').disabled);
  assert.equal(await page.inputValue('#aiReference'),'家长自己补充的课内要求');passed++;
  await page.locator('[data-edit="'+qid+'"]').click();
  await page.fill('#qAnalysis',q.analysis+'浏览器验证说明。');
  await page.getByRole('button',{name:'检查并保存草稿',exact:true}).click();
  await page.waitForSelector('[data-draft]');assert.equal((await api('/api/bank')).revision,0);passed++;
  await page.locator('[data-draft]').first().check();await page.check('#publishApproved');await page.click('#publishDrafts');
  await page.waitForFunction(()=>document.querySelector('#bankMessage').textContent.includes('请先逐题展开'));
  assert.equal((await api('/api/bank')).revision,0);passed++;
  await page.locator('[data-review-draft]').first().locator('summary').first().click();
  await page.locator('[data-draft]').first().check();await page.check('#publishApproved');await page.click('#publishDrafts');
  await page.waitForFunction(()=>document.querySelector('#bankMessage').textContent.includes('回读确认 r1'));
  const published=await api('/api/bank');assert.match(published.questions.find(x=>x.id===qid).analysis,/浏览器验证说明/);passed++;
  assert.equal((await api('/api/progress')).gateState.pending.questionSnapshot[qid].analysis,q.analysis);passed++;
  await page.locator('details.pcard').last().locator('summary').click();
  await page.selectOption('#rollbackTarget','0');await page.check('#rollbackApproved');await page.click('#rollbackBank');
  await page.waitForFunction(()=>document.querySelector('#bankMessage').textContent.includes('回退内容'));
  assert.equal((await api('/api/bank')).questions.find(x=>x.id===qid).analysis,q.analysis);passed++;
  // 当前电视直接联网调用火山；旧电脑工作服务入口已移除，由原生隔离接口验收覆盖云服务。
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:path.join(out,'bank-mobile-published.png'),fullPage:true});
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
  assert.equal(overflow,false);passed++;
  assert.deepEqual(errors,[]);passed++;
  for (const width of [360,390,430]) {
    await page.setViewportSize({width,height:844});
    await page.goto(baseUrl+'/parent.html?view=setup');
    await page.waitForFunction(()=>document.body.dataset.ready==='true');
    const before=+(await page.inputValue('#cfgInterval'));
    const next=before===15?20:15;await page.selectOption('#cfgInterval',String(next));
    assert.equal(+(await page.inputValue('#cfgInterval')),next);assert.equal((await api('/api/settings')).config.gate.intervalMinutes,before);passed++;
    const geometry=await page.evaluate(()=>({save:document.querySelector('#btnSave').getBoundingClientRect().bottom,nav:document.querySelector('.bottom-nav').getBoundingClientRect().top,overflow:document.documentElement.scrollWidth>innerWidth+1}));
    assert.ok(geometry.save<=geometry.nav);assert.equal(geometry.overflow,false);passed++;
    await page.screenshot({path:path.join(out,browserEngine+'-rules-'+width+'.png'),fullPage:true});
    await page.click('#btnReload');await page.waitForFunction(value=>+document.querySelector('#cfgInterval').value===value,before);
  }
  const authContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true});
  await authContext.route(baseUrl+'/api/**',route=>route.continue({headers:{...route.request().headers(),'X-KB-Token':token}}));
  await familyMocks(authContext);
  const authPage=await authContext.newPage();let authorized=false,saveAttempts=0;
  await authPage.route('**/api/parent-auth**',async route=>{
    const request=route.request();
    if(request.method()==='GET')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({actor,configured:true,authorized:authorized&&request.headers()['x-kb-parent']==='test-parent-session'})});
    if(request.postDataJSON().pin==='111111'){authorized=true;return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({session:'test-parent-session',actor})})}
    return route.fulfill({status:400,contentType:'application/json',body:'{"error":"家长管理密码不正确"}'});
  });
  await authPage.route('**/api/settings*',async route=>{
    if(route.request().method()==='POST'){
      saveAttempts++;authorized=false;
      return route.fulfill({status:401,contentType:'application/json',body:'{"error":"请先完成家长验证，未保存的内容保留"}'});
    }
    return route.fallback();
  });
  await authPage.goto(baseUrl+'/parent.html?t='+token+'&view=setup');
  await authPage.waitForSelector('#parentAuthForm');assert.equal(await authPage.locator('#settingsForm').isVisible(),false);passed++;
  await authPage.fill('#parentPin','222222');await authPage.locator('#parentAuthForm button').click();
  await authPage.waitForFunction(()=>document.querySelector('.auth-message').textContent.includes('不正确'));passed++;
  await authPage.fill('#parentPin','111111');await authPage.locator('#parentAuthForm button').click();
  await authPage.waitForFunction(()=>document.body.dataset.ready==='true');
  assert.equal(authPage.url().includes('t='),false);assert.equal(await authPage.locator('#settingsForm').isVisible(),true);passed++;
  await authPage.selectOption('#cfgInterval','30');await authPage.click('#btnSave');
  await authPage.waitForSelector('#parentAuthForm');assert.equal(saveAttempts,1);passed++;
  await authPage.fill('#parentPin','111111');await authPage.locator('#parentAuthForm button').click();
  await authPage.waitForFunction(()=>document.body.dataset.ready==='true');
  assert.equal(await authPage.inputValue('#cfgInterval'),'30');assert.equal(saveAttempts,1);assert.notEqual((await api('/api/settings')).config.gate.intervalMinutes,30);passed++;
  assert.equal(await authPage.locator('#pMsg').isVisible(),false,JSON.stringify(await authPage.evaluate(()=>({message:document.querySelector('#pMsg').textContent,connection:document.querySelector('#connectionStatus').textContent,auth:!!document.querySelector('#parentAuthForm')}))));passed++;
  await authPage.unroute('**/api/settings*');
  await authPage.route('**/api/settings*',route=>route.abort('failed'));
  await authPage.click('#btnReload');
  await authPage.waitForFunction(()=>document.querySelector('#pMsg').textContent.includes('同一网络'));
  assert.equal((await authPage.locator('#pMsg').textContent()).includes('Failed to fetch'),false);passed++;
  await authPage.unroute('**/api/settings*');await authPage.click('#btnReload');
  await authPage.waitForFunction(()=>document.querySelector('#pMsg').hidden||!document.querySelector('#pMsg').classList.contains('error'));passed++;
  await authContext.close();
  const legacy=await browser.newContext();const legacyPage=await legacy.newPage();
  await legacyPage.addInitScript(base=>sessionStorage.setItem('kb_parent_connection',JSON.stringify({base,token:''})),baseUrl);
  await legacyPage.route('**/api/parent-auth',route=>route.fulfill({status:404,body:'not found'}));
  await legacyPage.goto(baseUrl+'/parent.html');await legacyPage.waitForFunction(()=>document.querySelector('#pMsg').textContent.includes('不支持家长密码登录'));
  assert.equal(await legacyPage.locator('#settingsForm').isVisible(),false);passed++;
  await legacyPage.route('**/api/parent-auth',route=>route.fulfill({json:{authorized:true}}));
  await legacyPage.reload();await legacyPage.waitForFunction(()=>document.querySelector('#pMsg').textContent.includes('有效的家长验证状态'));
  assert.equal(await legacyPage.locator('#settingsForm').isVisible(),false);passed++;
  await legacy.close();
  fs.writeFileSync(path.join(out,browserEngine+'-browser-result.json'),JSON.stringify({passed,engine:browserEngine,viewports:[360,390,430],pageErrors:errors,realChildDataModified:false,physicalPhoneTested:false},null,2));
  console.log('手机页面回归通过：'+passed+' 项（'+browserEngine+'）；设置回读、断网、并发冲突、真实错题、发布回退及登录失效保护均通过。');
}finally{
  if(browser)await browser.close();
  if(server){server.kill();await once(server,'exit').catch(()=>{});}
  const target=path.resolve(temp),expected=path.resolve(os.tmpdir())+path.sep;
  if(!target.startsWith(expected)||!path.basename(target).startsWith('quizgate-browser-tests-'))throw new Error('测试目录边界异常');
  fs.rmSync(target,{recursive:true,force:true});
}
