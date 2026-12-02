import fs from 'node:fs';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.cwd()+'/.local/test-tools/node_modules/playwright');
const source=fs.readFileSync('js/course-login-qr.js','utf8'),browser=await chromium.launch({channel:'msedge',headless:true}),checks=[];
try{
 const page=await browser.newPage();await page.setContent('<button class="flx_v_codebox">切换扫码</button><section class="flx_passw_log"><div id="qr_waiting">等待扫码</div><div id="qr_expired" style="display:none"><button class="flx_c_refresh">点击刷新</button></div><div id="qr_success" style="display:none">请在手机确认</div></section><input type="password" value="fixture-password">');
 await page.evaluate(()=>{window.refreshes=0;window.switches=0;document.querySelector('.flx_c_refresh').onclick=()=>{window.refreshes++;document.getElementById('qr_expired').style.display='none';document.getElementById('qr_waiting').style.display='block';};document.querySelector('.flx_v_codebox').onclick=()=>{window.switches++;document.querySelector('.flx_passw_log').style.display='block';};});
 const action=options=>page.evaluate('('+source+')('+JSON.stringify(options)+')');
 const state=async (expired,success,panel=true)=>page.evaluate(({expired,success,panel})=>{document.querySelector('.flx_passw_log').style.display=panel?'block':'none';document.getElementById('qr_expired').style.display=expired?'block':'none';document.getElementById('qr_success').style.display=success?'block':'none';document.getElementById('qr_waiting').style.display=expired||success?'none':'block';},{expired,success,panel});
 assert.equal(await action({switchMode:false,refreshExpired:true}),'waiting');assert.equal(await page.evaluate(()=>window.refreshes),0);checks.push('有效二维码保持不变，不因轮询重复取码');
 await state(true,false);assert.equal(await action({switchMode:false,refreshExpired:true}),'refreshed');assert.equal(await page.evaluate(()=>window.refreshes),1);checks.push('过期状态调用官网现有刷新控件，恢复待扫码');
 await state(true,false);assert.equal(await action({switchMode:false,refreshExpired:false}),'expired');assert.equal(await page.evaluate(()=>window.refreshes),1);checks.push('刷新冷却和次数限制时不重复请求');
 await state(true,false);assert.equal(await action({switchMode:true,refreshExpired:true}),'refreshed');assert.equal(await page.evaluate(()=>window.refreshes),2);checks.push('手动入口可以重新获取过期二维码');
 await state(false,true);assert.equal(await action({switchMode:true,refreshExpired:true}),'pending');assert.equal(await page.evaluate(()=>window.refreshes),2);checks.push('已扫码待手机确认时，自动及手动入口均不撤销会话');
 await state(true,true);assert.equal(await action({switchMode:true,refreshExpired:true}),'pending');assert.equal(await page.evaluate(()=>window.refreshes),2);checks.push('异常同时显示过期与成功时优先保留待确认会话');
 await state(false,false,false);assert.equal(await action({switchMode:false,refreshExpired:true}),'password');assert.equal(await page.evaluate(()=>window.switches),0);checks.push('密码输入期间不自动切换二维码或改变输入');
 assert.equal(await action({switchMode:true,refreshExpired:true}),'waiting');assert.equal(await page.evaluate(()=>window.switches),1);assert.equal(await page.locator('input').inputValue(),'fixture-password');checks.push('主动扫码切换正常，账号输入值不变');
 await page.locator('#qr_waiting').evaluate(el=>el.remove());assert.equal(await action({switchMode:true,refreshExpired:true}),'unavailable');checks.push('官网结构变化时停止操作，不点其他控件');
 fs.mkdirSync('docs/reports/course-qr-20261106',{recursive:true});fs.writeFileSync('docs/reports/course-qr-20261106/core.json',JSON.stringify({passed:true,checks,accountCredentialsUsed:false},null,2));console.log(JSON.stringify({passed:true,checks:checks.length}));
}finally{await browser.close();}
