// 只读观察真实盒子，不作答、不更改设置。时间完成与后台实际观察时长分别报告。
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {LocalVault} from './lib/local-vault.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const arg=(name,fallback)=>{const i=process.argv.indexOf('--'+name);return i<0?fallback:process.argv[i+1]};
const hours=Number(arg('hours','24'));if(!Number.isFinite(hours)||hours<=0||hours>168)throw new Error('观察小时数无效');
const cfg=JSON.parse(fs.readFileSync(path.join(root,'.local/management/settings.json'),'utf8'));
const token=new LocalVault(path.join(root,'.local/management/credentials.protected.json')).get().tvToken;
const started=Date.now(),out=path.join(root,'docs/reports','box-stability-'+new Date(started).toISOString().replace(/[:.]/g,'-'));fs.mkdirSync(out,{recursive:true});
const result={startedAt:new Date(started).toISOString(),timezone:'Asia/Shanghai',requestedHours:hours,readOnly:true,completed:false,samples:0,unreachableSamples:0,unexpectedStoppedSamples:0,backgroundObservedSeconds:0,answeringObservedSeconds:0,fullBackground24hVerified:false};
let previous=null,lastWritten=started,stopping=false;
function save(){const tmp=path.join(out,'result.tmp');fs.writeFileSync(tmp,JSON.stringify({...result,updatedAt:new Date().toISOString(),elapsedSeconds:Math.floor((Date.now()-started)/1000)},null,2));fs.renameSync(tmp,path.join(out,'result.json'));}
process.on('SIGINT',()=>{stopping=true;save()});process.on('SIGTERM',()=>{stopping=true;save()});
fs.writeFileSync(path.join(root,'.local/stability-monitor.json'),JSON.stringify({pid:process.pid,report:out,startedAt:started}));
console.log('只读稳定性观察开始，目标 '+hours+' 小时；报告：'+out);save();
while(!stopping&&Date.now()-started<hours*3600000){
 const at=Date.now();
 try{
  const r=await fetch(cfg.boxUrl+'/api/status',{headers:{'X-KB-Token':token},signal:AbortSignal.timeout(6000)});if(!r.ok)throw new Error('HTTP '+r.status);const state=await r.json();
  result.samples++;if(state.enabled&&!state.running)result.unexpectedStoppedSamples++;
  const seconds=previous?Math.min(75,(at-previous.at)/1000):0;
  if(previous?.phase==='counting'&&state.phase==='counting'&&state.running)result.backgroundObservedSeconds+=seconds;
  if(previous?.phase==='answering'&&state.phase==='answering'&&state.running)result.answeringObservedSeconds+=seconds;
  previous={at,phase:state.phase};result.latest={running:state.running,enabled:state.enabled,phase:state.phase,intervalMinutes:state.intervalMinutes,version:state.version};
  fs.appendFileSync(path.join(out,'samples.jsonl'),JSON.stringify({at:new Date(at).toISOString(),...result.latest})+'\n');
 }catch(e){result.unreachableSamples++;previous=null;fs.appendFileSync(path.join(out,'samples.jsonl'),JSON.stringify({at:new Date(at).toISOString(),unreachable:true,error:e.name})+'\n');}
 save();lastWritten=Date.now();await new Promise(resolve=>setTimeout(resolve,Math.min(55000,Math.max(0,started+hours*3600000-lastWritten))));
}
result.completed=!stopping&&Date.now()-started>=hours*3600000;
result.fullBackground24hVerified=result.backgroundObservedSeconds>=86400&&result.unreachableSamples===0&&result.unexpectedStoppedSamples===0;
result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({completed:result.completed,fullBackground24hVerified:result.fullBackground24hVerified,report:out}));
