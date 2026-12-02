import fs from'node:fs';import assert from'node:assert/strict';import{createRequire}from'node:module';const require=createRequire(import.meta.url),{chromium}=require(process.cwd()+'/.local/test-tools/node_modules/playwright'),script=fs.readFileSync('js/course-player.js','utf8'),browser=await chromium.launch({channel:'msedge',headless:true}),out='docs/reports/course-login-fix-20261117';fs.mkdirSync(out,{recursive:true});const checks=[];
try{
 const page=await browser.newPage();await page.route('https://basic.smartedu.cn/**',r=>r.fulfill({contentType:'text/html',body:'<header>登录 注册</header><main>当前课程</main>'}));await page.goto('https://basic.smartedu.cn/syncClassroom/classActivity');
 const sample=()=>page.evaluate(s=>new Function('return ('+s+')({action:"sample"})')(),script);
 assert.equal((await sample()).loginRequired,undefined);checks.push('普通导航中的登录文字不误判');
 await page.evaluate(()=>{var m=document.createElement('div');m.id='prompt';m.setAttribute('role','dialog');m.className='fish-modal-wrap';m.textContent='需要登录才可以查看，是否登录？';document.body.appendChild(m);});assert.equal((await sample()).loginRequired,true);assert.equal((await sample()).playing,false);checks.push('官网页内登录弹窗立即识别，无须跳转认证域名');
 await page.evaluate(()=>document.querySelector('#prompt').style.display='none');assert.equal((await sample()).loginRequired,undefined);checks.push('已关闭弹窗不继续拦截');
 await page.evaluate(()=>{var m=document.querySelector('#prompt');m.style.display='';m.style.visibility='hidden';});assert.equal((await sample()).loginRequired,undefined);checks.push('隐藏弹窗不误判');
 await page.evaluate(()=>{var m=document.querySelector('#prompt');m.style.visibility='';m.setAttribute('aria-hidden','true');});assert.equal((await sample()).loginRequired,undefined);checks.push('无效弹窗状态不误判');
 await page.evaluate(()=>{var m=document.querySelector('#prompt');m.removeAttribute('aria-hidden');m.textContent='登录可以收藏课程';});assert.equal((await sample()).loginRequired,undefined);checks.push('普通收藏提示不误判');
 await page.evaluate(()=>{document.querySelector('#prompt').textContent='请登录后观看';document.body.appendChild(document.createElement('video'));});assert.equal((await sample()).loginRequired,true);checks.push('空视频元素不会掩盖登录提示');
 await page.route('https://example.test/**',r=>r.fulfill({contentType:'text/html',body:'<div role="dialog">需要登录才可以查看，是否登录？</div>'}));await page.goto('https://example.test/');assert.equal((await sample()).loginRequired,undefined);checks.push('识别只作用于对应官方课程站点');
 fs.writeFileSync(out+'/login-state.json',JSON.stringify({passed:true,checks,fixturesOnly:true},null,2));console.log(JSON.stringify({passed:true,checks}));
}finally{await browser.close()}
