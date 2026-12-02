// 记录播放器解码计数与闸门状态，不发送播放或答题操作，不输出媒体 URL。
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';import {LocalVault} from './lib/local-vault.mjs';
const cfg=JSON.parse(fs.readFileSync('.local/management/settings.json','utf8')),secret=new LocalVault('.local/management/credentials.protected.json').get();
const serial=new URL(cfg.boxUrl).hostname+':5555',adb='D:/androidtool/android-sdk/platform-tools/adb.exe';
const loop=fs.readdirSync('docs/reports').filter(n=>n.startsWith('box-loop-')).sort().at(-1),loopDir=path.join('docs/reports',loop);
const out='docs/reports/simplification-implementation-20261105/player-observation.json';const samples=[];let last='';const started=Date.now();
function adbRead(args){return execFileSync(adb,['-s',serial,...args],{windowsHide:true,encoding:'utf8',timeout:5000,maxBuffer:4*1024*1024});}
while(Date.now()-started<35*60000){
 try{
  const r=await fetch(cfg.boxUrl+'/api/status',{headers:{'X-KB-Token':secret.tvToken},signal:AbortSignal.timeout(3000)});if(!r.ok)throw new Error('状态不可读');const s=await r.json();
  const pids=adbRead(['shell','pidof','com.gitvvideo.skyworthopen']).trim().split(/\s+/);const dump=adbRead(['shell','dumpsys','media.player']);
  const index=pids.map(pid=>dump.indexOf('pid('+pid+')')).find(i=>i>=0);let video=null;
  if(index!==undefined){const next=dump.indexOf('pid(',index+4),part=dump.slice(index,next<0?undefined:next);video={pid:pids.find(p=>part.startsWith('pid('+p+')')),state:Number(part.match(/\bstate\((\d+)\)/)?.[1]??-1),frames:Number(part.match(/numFramesTotal\((\d+)\)/)?.[1]??-1),endOfStream:part.match(/atEOS\((\d+)\)/)?.[1]==='1'};}
  const foreground=adbRead(['shell','dumpsys','activity','activities']).split('\n').find(l=>l.includes('mResumedActivity:'))?.match(/ u\d+ ([^ ]+)/)?.[1]||'';
  const sample={at:new Date().toISOString(),phase:s.phase,accumulatedSec:s.accumulatedSec,pendingCount:s.pendingCount,foreground,video};samples.push(sample);
  const label=s.phase+' / '+(video?.state??'无解码器');if(label!==last){console.log('播放器观察：'+label);last=label;}
  const active=samples.filter(x=>x.phase==='counting'&&x.video?.frames>=0);
  const resumed=samples.some((x,i)=>i>0&&samples[i-1].phase==='answering'&&x.phase==='counting'&&x.foreground.startsWith('com.gitvvideo.skyworthopen/'));
  fs.writeFileSync(out,JSON.stringify({readOnly:true,loopReport:loopDir,playbackFramesAdvanced:active.some((x,i)=>i>0&&x.video.pid===active[i-1].video.pid&&x.video.frames>active[i-1].video.frames),returnedToPlayerObserved:resumed,samples},null,2));
  if(fs.existsSync(path.join(loopDir,'result.json')))break;
  const remaining=s.intervalMinutes*60-s.accumulatedSec;await new Promise(resolve=>setTimeout(resolve,s.phase==='answering'||remaining<120?1000:5000));
 }catch(e){samples.push({at:new Date().toISOString(),error:e.name});await new Promise(r=>setTimeout(r,1000));}
}
console.log('播放器观察结束，记录已保存。');
