// 真盒子验证家长会话边界。只在尚未设置真实密码时使用临时随机密码，最后恢复原应用设置。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LocalVault } from './lib/local-vault.mjs';
import { createRequire } from 'node:module';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(root, '.local/management/settings.json'), 'utf8'));
const secret = new LocalVault(path.join(root, '.local/management/credentials.protected.json')).get();
const adb = 'D:/androidtool/android-sdk/platform-tools/adb.exe', serial = new URL(cfg.boxUrl).hostname + ':5555';
const run = args => execFileSync(adb, ['-s',serial,...args], {windowsHide:true,maxBuffer:16*1024*1024});
const out = path.join(root,'docs/reports/simplification-implementation-20261105'); fs.mkdirSync(out,{recursive:true});
const privateDir = path.join(root,'.local/simplification-auth-test');fs.mkdirSync(privateDir,{recursive:true});
async function api(route,body,session) {
  const r = await fetch(cfg.boxUrl+route,{method:body===undefined?'GET':'POST',headers:{'X-KB-Token':secret.tvToken,'Content-Type':'application/json',...(session?{'X-KB-Parent':session}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  return {status:r.status,data:await r.json()};
}
const digest = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const learningData = value => ({daily:value.daily,progress:value.progress,app:value.app,
  pending:value.gateState?.pending ? {questionIds:value.gateState.pending.questionIds,answers:value.gateState.pending.answers,idx:value.gateState.pending.idx,questionSnapshot:value.gateState.pending.questionSnapshot}:null});
const initial = await api('/api/parent-auth');
if(initial.data.configured)throw new Error('已经设置真实家长密码，本测试不修改它。');
const original = run(['exec-out','run-as','com.kids.quizgate','cat','shared_prefs/kb_app.xml']);
const backup = path.join(privateDir,'kb_app.xml');fs.writeFileSync(backup,original);
const settings = (await api('/api/settings')).data, learning = (await api('/api/learning')).data, bank = (await api('/api/bank')).data;
const checks=[];let restored=false;
const captureOnly=process.argv.includes('--capture-only');
const expectedChecks=captureOnly?3:process.argv.includes('--browser')?14:13;
const pinA=String(crypto.randomInt(100000,999999)),pinB=String(crypto.randomInt(100000,999999));
const wrong=[pinA,pinB].includes('000000')?'999999':'000000';
try {
  if(!captureOnly){assert.equal((await api('/api/parent-auth/setup',{pin:'123',confirmation:'123'})).status,400);checks.push('拒绝无效密码');}
  const setup=await api('/api/parent-auth/setup',{pin:pinA,confirmation:pinA});assert.equal(setup.status,200);assert.ok(setup.data.session);checks.push('随机测试密码创建成功');
  let sessionA=setup.data.session;
  if(!captureOnly){
  assert.equal((await api('/api/settings',{expectedRevision:settings.revision,config:settings.config})).status,401);checks.push('缺少家长会话不能改规则');
  assert.equal((await api('/api/service')).status,401);checks.push('旧 GET 维护入口同样受保护');
  assert.equal((await api('/api/bank/publish',{expectedRevision:bank.revision,draftIds:[],parentApproved:true})).status,401);checks.push('连接口令不能代替发布验证');
  assert.equal((await api('/api/parent-auth/unlock',{pin:wrong})).status,400);checks.push('错误密码不会获得会话');
  const unlocked=await api('/api/parent-auth/unlock',{pin:pinA});assert.equal(unlocked.status,200);sessionA=unlocked.data.session;
  assert.equal((await api('/api/parent-auth',undefined,sessionA)).data.authorized,true);checks.push('正确密码会话可验证');
  assert.equal((await api('/api/settings',{expectedRevision:settings.revision,config:settings.config},sessionA)).status,200);checks.push('合法会话可原值保存并回读');
  }
  if(process.argv.includes('--browser')||captureOnly){
    const require=createRequire(import.meta.url),{chromium}=require(path.join(root,'.local/test-tools/node_modules/playwright'));
    const browser=await chromium.launch({channel:'msedge',headless:true});
    try{
      for(const width of [360,390,430]){
        const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true});
        await context.addInitScript(({base,token,session})=>{sessionStorage.setItem('kb_parent_connection',JSON.stringify({base,token}));sessionStorage.setItem('kb_parent_session',JSON.stringify({base,session}));},{base:cfg.boxUrl,token:secret.tvToken,session:sessionA});
        const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
        await page.goto(cfg.boxUrl+'/parent.html?view=board');await page.waitForFunction(()=>document.body.dataset.ready==='true'&&!document.querySelector('#settingsForm').disabled);
        await page.screenshot({path:path.join(out,'device-phone-overview-'+width+'.png'),fullPage:true});
        await page.click('button[data-page="setup"]');assert.equal(await page.inputValue('#cfgGrade'),String(settings.config.profile.grade));
        const geometry=await page.evaluate(()=>({save:document.querySelector('#btnSave').getBoundingClientRect().bottom,nav:document.querySelector('.bottom-nav').getBoundingClientRect().top,overflow:document.documentElement.scrollWidth>innerWidth+1}));
        assert.ok(geometry.save<=geometry.nav);assert.equal(geometry.overflow,false);
        await page.screenshot({path:path.join(out,'device-phone-rules-'+width+'.png'),fullPage:true});
        await page.click('#bankLink');await page.waitForFunction(()=>document.querySelector('#publishedVersion').textContent.includes('/ r2'));
        assert.ok((await page.locator('.draft-item').count())>=1);
        await page.locator('[data-review-draft]').first().locator('summary').first().click();
        assert.equal((await page.locator('#draftRows').textContent()).includes('prompt_tokens'),false);
        if(width===390)await page.locator('#draftSection').screenshot({path:path.join(out,'device-bank-draft-review.png')});
        assert.deepEqual(errors,[]);await context.close();
      }
      checks.push('真实盒子手机页面三个宽度显示、验证及草稿预览通过');
    }finally{await browser.close()}
  }
  if(!captureOnly){
  const changed=await api('/api/parent-auth/change',{pin:pinB,confirmation:pinB},sessionA);assert.equal(changed.status,200);
  assert.equal((await api('/api/parent-auth',undefined,sessionA)).data.authorized,false);checks.push('改密码后旧会话失效');
  assert.equal((await api('/api/parent-auth/unlock',{pin:pinA})).status,400);checks.push('旧密码失效');
  const second=await api('/api/parent-auth/unlock',{pin:pinB});assert.equal(second.status,200);
  await api('/api/parent-auth/lock',{},second.data.session);assert.equal((await api('/api/parent-auth',undefined,second.data.session)).data.authorized,false);checks.push('主动结束管理立即撤销会话');
  for(let n=0;n<5;n++)assert.equal((await api('/api/parent-auth/unlock',{pin:wrong})).status,400);
  assert.ok((await api('/api/parent-auth')).data.retryAfterSeconds>0);assert.equal((await api('/api/parent-auth/unlock',{pin:pinB})).status,400);checks.push('连续错误触发冷却且正确密码不能跳过');
  }
  // 读取管理页面时真实计时仍会推进；比较学习记录和未完成题目，不把 lastTickAt 等时钟字段当成学习写入。
  assert.equal(digest(learningData((await api('/api/learning')).data)),digest(learningData(learning)));assert.equal(digest((await api('/api/bank')).data),digest(bank));checks.push('学习记录与已发布题库未改变');
} finally {
  run(['shell','am','force-stop','com.kids.quizgate']);
  run(['push',backup,'/data/local/tmp/kb-parent-auth-restore.xml']);
  run(['shell','run-as','com.kids.quizgate','cp','/data/local/tmp/kb-parent-auth-restore.xml','shared_prefs/kb_app.xml']);
  run(['shell','run-as','com.kids.quizgate','rm','-f','shared_prefs/kb_app.xml.bak']);
  run(['shell','rm','-f','/data/local/tmp/kb-parent-auth-restore.xml']);
  execFileSync(process.execPath,['tools/box-setup.mjs','--apply','--boot-service'],{cwd:root,windowsHide:true,stdio:'pipe'});
  run(['shell','am','start','-n','com.kids.quizgate/.MainActivity']);
  for(let i=0;i<20;i++){try{const state=await api('/api/parent-auth');if(state.status===200&&!state.data.configured){restored=true;break}}catch{}await new Promise(r=>setTimeout(r,500));}
  fs.writeFileSync(path.join(out,captureOnly?'device-phone-check.json':'native-parent-auth.json'),JSON.stringify({passed:checks.length===expectedChecks&&restored,checks,restored,realUserPasswordChanged:false,physicalPhoneTested:false},null,2));
  console.log(JSON.stringify({passed:checks.length===expectedChecks&&restored,count:checks.length,restored}));
  assert.equal(restored,true);
}
assert.equal(checks.length,expectedChecks);
