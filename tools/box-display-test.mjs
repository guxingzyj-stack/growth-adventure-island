// 模拟显示尺寸和缩放，实际检查首页控件边界；最后恢复原显示设置，不作答。
import fs from 'node:fs';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {LocalVault} from './lib/local-vault.mjs';
const cfg=JSON.parse(fs.readFileSync('.local/management/settings.json','utf8')),secret=new LocalVault('.local/management/credentials.protected.json').get();
const adb='D:/androidtool/android-sdk/platform-tools/adb.exe',serial=new URL(cfg.boxUrl).hostname+':5555';
const run=args=>execFileSync(adb,['-s',serial,...args],{windowsHide:true,maxBuffer:16*1024*1024,timeout:20000});
const shell=(...args)=>run(['shell',...args]).toString('utf8');
const originalSize=shell('wm','size'),originalDensity=shell('wm','density');
const sizeOverride=originalSize.match(/Override size:\s*(\d+x\d+)/)?.[1],densityOverride=originalDensity.match(/Override density:\s*(\d+)/)?.[1];
const out='docs/reports/adventure-20261106';const tests=[];let restored=false;
const releaseVersion=fs.readFileSync('android/app/build.gradle','utf8').match(/versionName\s+"([0-9.]+)"/)[1];
function hierarchy(){shell('uiautomator','dump','/data/local/tmp/kb-display-ui.xml');return [...run(['exec-out','cat','/data/local/tmp/kb-display-ui.xml']).toString('utf8').matchAll(/<node\b([^>]+)>/g)].map(m=>Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(v=>[v[1],v[2]])));}
try{
 for(const [name,width,height,density]of[['720p-large',1280,720,320],['1080p',1920,1080,320],['4k',3840,2160,640]]){
  shell('wm','size',width+'x'+height);shell('wm','density',String(density));await new Promise(r=>setTimeout(r,1500));shell('am','start','-n','com.kids.quizgate/.MainActivity');
  const nodes=hierarchy(),buttons=nodes.filter(n=>n.class==='android.widget.Button'&&n.clickable==='true');assert.equal(buttons.length,3);
  for(const button of buttons){const bounds=button.bounds.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/).slice(1).map(Number);assert.ok(bounds[0]>=0&&bounds[1]>=0&&bounds[2]<=width&&bounds[3]<=height);assert.ok(bounds[3]-bounds[1]>=40*density/160);}
  assert.ok(nodes.some(n=>n.package==='com.kids.quizgate'&&n['visible-to-user']!=='false'));
  assert.ok(shell('dumpsys','package','com.kids.quizgate').includes('versionName='+releaseVersion));
  fs.writeFileSync(out+'/tv-display-'+name+'.png',run(['exec-out','screencap','-p']));tests.push({name,width,height,density,buttonsVisible:3,passed:true});
 }
}finally{
 shell('wm','size',sizeOverride||'reset');shell('wm','density',densityOverride||'reset');await new Promise(r=>setTimeout(r,1500));
 restored=shell('wm','size').trim()===originalSize.trim()&&shell('wm','density').trim()===originalDensity.trim();
 fs.writeFileSync(out+'/display-sizes.json',JSON.stringify({passed:tests.length===3&&restored,tests,restored,simulatedDisplaySizes:true,physicalPanelsTested:false},null,2));
 shell('am','start','-n','com.kids.quizgate/.MainActivity');shell('input','keyevent','3');
 console.log(JSON.stringify({passed:tests.length===3&&restored,restored,tests:tests.length}));assert.equal(restored,true);
}
