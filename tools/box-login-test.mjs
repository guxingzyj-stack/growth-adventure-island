// 使用独立包与端口验证密码登录；绝不替换家庭应用的家长密码或学习存储。
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import crypto from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';import {createRequire} from 'node:module';
const adb='D:/androidtool/android-sdk/platform-tools/adb.exe',serial='192.168.0.53:5555',pkg='com.kids.quizgate.logintest',base='http://192.168.0.53:18789';
const apk=process.argv[2]||'android/app/build/outputs/apk/debug/app-debug.apk';
const badge=execFileSync('D:/androidtool/android-sdk/build-tools/34.0.0/aapt.exe',['dump','badging',apk],{windowsHide:true,encoding:'utf8'});
assert.ok(badge.includes("package: name='"+pkg+"'"),'仅允许安装独立登录测试包');
const run=args=>execFileSync(adb,['-s',serial,...args],{windowsHide:true,maxBuffer:16*1024*1024,timeout:30000});
const out='docs/reports/login-hotfix-20261105';fs.mkdirSync(out,{recursive:true});fs.mkdirSync('.local/login-hotfix',{recursive:true});
const existing=spawnSync(adb,['-s',serial,'shell','pm','path',pkg],{windowsHide:true,encoding:'utf8'});assert.ok(!existing.stdout.includes('package:'),'测试包已存在，未修改现有数据');
const bootstrap=crypto.randomBytes(16).toString('hex'),pin=String(crypto.randomInt(100000,999999));let installed=false,browser;const checks=[];
const api=async(route,body,session,paired=false)=>{const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(paired?{'X-KB-Token':bootstrap}:{}),...(session?{'X-KB-Parent':session}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});return{status:r.status,data:await r.json()}};
try{
 run(['install',apk]);installed=true;
 const file='.local/login-hotfix/test-prefs.xml';fs.writeFileSync(file,'<?xml version="1.0" encoding="utf-8"?><map><int name="port" value="18789"/><string name="token">'+bootstrap+'</string></map>');
 run(['push',file,'/data/local/tmp/kb-login-isolated.xml']);run(['shell','run-as',pkg,'mkdir','-p','shared_prefs']);run(['shell','run-as',pkg,'cp','/data/local/tmp/kb-login-isolated.xml','shared_prefs/kb_app.xml']);run(['shell','rm','/data/local/tmp/kb-login-isolated.xml']);
 run(['shell','am','start','-n',pkg+'/com.kids.quizgate.MainActivity']);
 for(let n=0;;n++){try{await api('/api/parent-auth');break}catch(e){if(n>=20)throw e;await new Promise(r=>setTimeout(r,500))}}
 assert.equal((await api('/api/parent-auth')).data.setupAllowed,false);assert.equal((await api('/api/parent-auth/setup',{pin,confirmation:pin})).status,403);checks.push('普通链接不能抢先创建家长密码');
 assert.equal((await api('/api/settings',{},undefined,true)).status,401);checks.push('未设置密码时设备口令也不能修改规则');
 const setup=await api('/api/parent-auth/setup',{pin,confirmation:pin},undefined,true);assert.equal(setup.status,200);checks.push('首次二维码凭据可创建密码');
 assert.equal((await api('/api/parent-auth/unlock',{pin:'000000'})).status,400);checks.push('无连接口令时错误密码仍被拒绝');
 const login=await api('/api/parent-auth/unlock',{pin});assert.equal(login.status,200);const session=login.data.session;checks.push('只输入管理密码可以登录');
 const settings=await api('/api/settings',undefined,session);assert.equal(settings.status,200);checks.push('家长会话独立读取设置');
 assert.equal((await api('/api/settings',{expectedRevision:settings.data.revision,config:settings.data.config},session)).status,200);checks.push('家长会话独立保存设置');
 assert.equal((await api('/api/settings',{},undefined,true)).status,401);checks.push('初始化口令不能代替家长管理权限');
 await api('/api/parent-auth/lock',{},session);assert.equal((await api('/api/settings',undefined,session)).status,401);checks.push('退出后旧会话不能访问设置并提示重新登录');
 const require=createRequire(import.meta.url),{chromium}=require(path.resolve('.local/test-tools/node_modules/playwright'));browser=await chromium.launch({channel:'msedge',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true});const page=await context.newPage();let reads=0;const errors=[];
 page.on('request',r=>{if(r.url()===base+'/api/settings')reads++});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/parent.html#pair='+bootstrap);await page.waitForSelector('#parentAuthForm');assert.equal(reads,0);assert.equal(await page.locator('#boxToken').isVisible(),false);assert.equal(page.url().includes('pair='),false);checks.push('扫码链接先显示管理密码且不提前读取孩子设置');
 await page.screenshot({path:out+'/phone-password-login.png',fullPage:true});
 await page.fill('#parentPin',pin);await page.locator('#parentAuthForm button').click();await page.waitForFunction(()=>document.body.dataset.ready==='true');
 const storage=await page.evaluate(()=>({local:localStorage.getItem('kb_parent_device'),connection:sessionStorage.getItem('kb_parent_connection')}));assert.deepEqual(JSON.parse(storage.local),{base});assert.deepEqual(JSON.parse(storage.connection),{base});checks.push('浏览器仅记设备地址，不保存密码和连接口令');
 await page.click('#bankLink');await page.waitForFunction(()=>document.body.dataset.ready==='true'&&document.querySelector('#publishedVersion').textContent.includes('/ r0'));assert.equal(await page.locator('#parentAuthForm').count(),0);checks.push('同一次管理切换题库不重复输入密码');
 const state=await context.storageState();await context.close();
 const second=await browser.newContext({viewport:{width:390,height:844},isMobile:true,storageState:state});const bookmark=await second.newPage();await bookmark.goto(base+'/parent.html');await bookmark.waitForSelector('#parentAuthForm');assert.equal(await bookmark.locator('#boxToken').isVisible(),false);checks.push('重新打开收藏链接直接要求管理密码');
 await bookmark.fill('#parentPin',pin);await bookmark.locator('#parentAuthForm button').click();await bookmark.waitForFunction(()=>document.body.dataset.ready==='true');checks.push('收藏链接无需初始化口令即可登录');
 await second.close();const third=await browser.newContext({storageState:state});const bank=await third.newPage();await bank.goto(base+'/bank.html');await bank.waitForSelector('#parentAuthForm');checks.push('直接收藏题库页面也必须先验证密码');await third.close();assert.deepEqual(errors,[]);
 fs.writeFileSync(out+'/isolated-native-login.json',JSON.stringify({passed:true,checks,isolatedPackage:pkg,realFamilyPasswordChanged:false,realChildDataModified:false},null,2));console.log(JSON.stringify({passed:true,count:checks.length,isolated:true}));
}finally{if(browser)await browser.close();if(installed)run(['uninstall',pkg]);run(['shell','am','start','-n','com.kids.quizgate/.MainActivity']);}
