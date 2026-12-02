import fs from'node:fs';import vm from'node:vm';import assert from'node:assert/strict';import{createRequire}from'node:module';
const require=createRequire(import.meta.url),source=fs.readFileSync('js/brain.js','utf8'),checks=[];const T0=Date.parse('2026-11-16T20:00:00+08:00');
function setup({second=0,watching=['child-1','child-2'],outside=false}={}){
 delete require.cache[require.resolve('../js/tv-core.js')];const C=require('../js/tv-core.js'),mem={};C.setStorage({get:k=>mem[k]??null,set:(k,v)=>mem[k]=v,remove:k=>delete mem[k]});mem.kb_family_v1=JSON.stringify({children:[{id:'child-1',name:'测试1',enabled:true},{id:'child-2',name:'测试2',enabled:true}],viewingIds:watching});let now=T0;const events=[];
 for(const id of ['child-1','child-2'])C.withChild(id,()=>{const s=C.defaults();s.gate.activeFrom=outside?'22:00':'00:00';s.gate.activeTo=outside?'23:00':'00:00';s.gate.intervalMinutes=1;s.gateState.lastTickAt=now;s.gateState.accumulatedSec=id==='child-2'?second:0;s.progress.fixture={seen:3,right:2,wrong:1};C.saveConfig(s);C.save(s);});
 const context={window:{KBTVCore:C,KBAndroid:{isNative:()=>true,notify:type=>{if(type==='trigger')events.push(now)}}},Date:class extends Date{static now(){return now}},document:{readyState:'complete',addEventListener(){}},setInterval:()=>{throw Error('native must not install a timer')}};vm.runInNewContext(source,context);const brain=context.window.KBBrain;
 return{C,brain,events,setNow:v=>now=v,advance:ms=>now+=ms,load:id=>C.withChild(id,()=>C.load()),edit:(id,fn)=>C.withChild(id,()=>{const s=C.load();fn(s);C.save(s);}),mem};
}
{
 const h=setup();let next=T0,evals=0;for(let sec=1;sec<=60;sec++){const now=T0+sec*1000;h.setNow(now);if(now>=next){const delay=h.brain.tickNow();assert.ok(delay>=1000&&delay<=5000);next=now+delay;evals++;}}
 assert.equal(h.events[0],T0+60000);assert.ok(evals<=17);assert.equal(h.load('child-1').gateState.force,true);h.advance(1000);assert.equal(h.brain.tickNow(),1000);assert.equal(h.events.length,2);checks.push('5-second schedule reaches the 60-second deadline and retries owed work');
 assert.deepEqual(h.load('child-1').progress.fixture,{seen:3,right:2,wrong:1,last:0,lastRight:0,lastWrong:0});checks.push('background clock preserves answer progress');
}
{
 const h=setup({second:55});h.advance(5000);assert.equal(h.brain.tickNow(),1000);assert.equal(h.events.length,1);assert.equal(h.load('child-1').gateState.accumulatedSec,5);assert.equal(h.load('child-2').gateState.force,true);h.advance(5000);h.brain.tickNow();assert.equal(h.load('child-1').gateState.accumulatedSec,5);checks.push('earliest child deadline pauses the other child while work is owed');
}
{
 const h=setup();h.brain.pause();h.advance(600000);h.brain.tickNow();assert.equal(h.load('child-1').gateState.accumulatedSec,0);h.brain.resume();h.advance(5000);h.brain.tickNow();assert.equal(h.load('child-1').gateState.accumulatedSec,5);checks.push('paused and sleep gaps are excluded on resume');
 h.brain.pause();h.C.withChild('child-1',()=>{const s=h.C.load();s.signal.forceAt=T0+700000;h.C.saveConfig(s);});h.brain.tickNow();assert.ok(h.events.length);checks.push('explicit config wake can force work even while paused');
}
{
 const h=setup({watching:['child-1']});h.advance(30000);h.brain.tickNow();assert.equal(h.load('child-2').gateState.accumulatedSec,0);assert.equal(h.load('child-1').gateState.accumulatedSec,30);checks.push('non-watching children do not accrue viewing time');
}
{
 const h=setup({outside:true});for(let i=0;i<6;i++){h.advance(5000);assert.equal(h.brain.tickNow(),5000);}assert.equal(h.load('child-1').gateState.accumulatedSec,0);assert.equal(h.events.length,0);checks.push('outside active hours remains paused');
}
console.log(JSON.stringify({passed:true,checks}));

{const h=setup();h.advance(3000);h.brain.pause();assert.equal(h.load('child-1').gateState.accumulatedSec,3);h.advance(60000);h.brain.resume();h.advance(1000);h.brain.tickNow();assert.equal(h.load('child-1').gateState.accumulatedSec,4);console.log('pause transition flushes unsampled viewing time: passed');}

{const h=setup();const save=h.C.save;h.C.save=()=>{throw Error('fixture write failure')};assert.throws(()=>h.brain.pause());assert.equal(h.brain.isPaused(),true);h.C.save=save;console.log('pause state survives a final checkpoint error: passed');}
