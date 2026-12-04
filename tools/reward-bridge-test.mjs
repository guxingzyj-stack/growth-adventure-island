import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import{createRequire}from'node:module';
const require=createRequire(import.meta.url),C=require('../js/tv-core.js'),store=new Map(),shadow=new Map();
const cfg=C.defaults();cfg.gate.activeFrom=cfg.gate.activeTo='00:00';cfg.gate.intervalMinutes=1;
store.set('kb_family_v1',JSON.stringify({children:[{id:'child-1',name:'甲',enabled:true},{id:'child-2',name:'乙',enabled:true}],viewingIds:['child-1','child-2'],activeChildId:'child-1'}));
for(const id of['child-1','child-2']){const prefix=id==='child-1'?'':'child_'+id+'_';store.set(prefix+'kb_tv_cfg_v1',JSON.stringify(cfg));store.set(prefix+'kb_tv_v2',JSON.stringify({gateState:{...cfg.gateState,lastTickAt:100000},daily:{},progress:{}}));}
let bonusSeconds = 60;
const root={console,localStorage:{getItem:k=>shadow.get(k)||null,setItem:(k,v)=>shadow.set(k,v),removeItem:k=>shadow.delete(k)},KBAndroid:{isNative:()=>true,get:k=>store.get(k)||null,set:(k,v)=>store.set(k,v),remove:k=>store.delete(k),notify:()=>{},closeGate:()=>{},rewardBonus:id=>id==='child-1'?bonusSeconds:0,rewardSnapshot:()=>'{}',rewardRequest:()=>'{}'}};
root.window=root;const context=vm.createContext(root);for(const f of['js/kb-bridge.js','js/tv-core.js'])vm.runInContext(fs.readFileSync(f,'utf8'),context,{filename:f});
const core=root.KBTVCore;assert.equal(typeof root.KBAndroid.rewardSnapshot,'function');assert.equal(typeof root.KBAndroid.rewardRequest,'function');assert.equal(root.KBAndroid.rewardBonus('child-1'),60);
let s=core.load();assert.equal(s.bonusSeconds,60);assert.equal(core.tick(s,160000).trigger,false);assert.equal(core.tick(s,220000).trigger,true);
core.useChild('child-2');s=core.load();assert.equal(s.bonusSeconds,0);assert.equal(core.tick(s,160000).trigger,true);
core.useChild('child-1');s=core.load();s.gateState.force=true;assert.equal(core.tick(s,101000).trigger,true);
console.log('奖励原生桥与独立计时回归：9项通过。');

// Use the same bridge and tickSnapshot call as the TV overlay.
let now = new Date(2026, 10, 23, 12, 0, 0).getTime();
root.Date = class extends Date { static now() { return now; } };
root.document = {readyState: 'complete', addEventListener() {}};
function viewing(ids) {
  const family = JSON.parse(store.get('kb_family_v1'));
  family.viewingIds = ids;
  store.set('kb_family_v1', JSON.stringify(family));
}
function resetChild(id, minutes, outside = false) {
  core.withChild(id, () => {
    const state = core.defaults();
    state.gate.intervalMinutes = minutes;
    state.gate.activeFrom = outside ? '22:00' : '00:00';
    state.gate.activeTo = outside ? '23:00' : '00:00';
    state.gateState.lastTickAt = now;
    core.saveConfig(state);
    core.save(state);
  });
}
viewing(['child-1']);
resetChild('child-1', 25);
resetChild('child-2', 1);
bonusSeconds = 10 * 60;
vm.runInContext(fs.readFileSync('js/brain.js', 'utf8'), context);
const brain = root.KBBrain;
const left = () => brain.tickSnapshot().remainingSeconds;
assert.equal(left(), 35 * 60);
assert.equal(brain.tickSnapshot().clockReason, 'counting');
assert.equal(brain.tickSnapshot().countingChild, 'child-1');
now += 25 * 60000;
assert.equal(left(), 600, 'base interval elapsed but bonus time is still available');
now += 599000;
assert.equal(left(), 1);
now += 1000;
assert.equal(left(), null);
assert.equal(brain.tickSnapshot().clockReason, 'due');
assert.equal(core.withChild('child-1', () => core.load().gateState.force), true);

resetChild('child-1', 25);
resetChild('child-2', 5);
viewing(['child-1', 'child-2']);
assert.equal(left(), 300, 'the earliest watching child controls the next gate');
assert.equal(brain.tickSnapshot().countingChild, 'child-2');
resetChild('child-2', 5, true);
assert.equal(left(), 35 * 60, 'a child outside active hours is excluded');
brain.pause();
now += 30000;
assert.equal(left(), null);
assert.equal(brain.tickSnapshot().clockReason, 'paused');
brain.resume();
assert.equal(left(), 35 * 60, 'paused time is excluded on resume');
viewing(['child-2']);
assert.equal(left(), null, 'all viewers are outside active hours');
assert.equal(brain.tickSnapshot().clockReason, 'outside');
console.log('电视角标与奖励截止、多孩观看、生效时段和暂停恢复回归通过。');
