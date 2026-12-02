import fs from'node:fs';import vm from'node:vm';import assert from'node:assert/strict';import{createRequire}from'node:module';
const require=createRequire(import.meta.url),C=require('../js/tv-core.js'),source=fs.readFileSync('js/gate-page.js','utf8'),checks=[];
function run({stage=null,enabled=false,pending=true,review=false}){
 let state=C.defaults(),reads=0,restores=0,starts=0,opens=0,learning;
 state.gate.learning.enabled=enabled;state.gateState.pending=pending?{createdAt:1,questionIds:['q'],...(stage?{flow:{id:'task',stage}}:{})}:null;if(review)state.signal.reviewAt=1;
 const box={location:{search:'?build=1'},setTimeout:()=>{},document:{getElementById:()=>null},KBAndroid:{isNative:()=>true},KBTVCore:{family:()=>null,load:()=>state,loadBank:cb=>{reads++;cb({QUESTIONS:[],BY_ID:{}})},tick:()=>({}),save:()=>{}},KBGate:{mount:()=>{},restore:()=>{restores++;return true},hideLoading:()=>{},open:()=>{opens++}},KBLearning:{start:options=>{starts++;learning=options}}};box.window=box;vm.runInNewContext(source,box);
 return{get reads(){return reads},restores,starts,opens,toPractice:()=>{state.gateState.pending.flow={id:'task',stage:'practice'};learning.onPractice()}};
}
for(const stage of ['choose','studyIntro','studyPlan','studyQuiz','learning','selecting','error','completed']){const r=run({stage});assert.equal(r.starts,1);assert.equal(r.reads,0);r.toPractice();assert.equal(r.reads,1);checks.push(stage+' defers bank until practice');}
for(const stage of [null,'practice']){const r=run({stage});assert.equal(r.reads,1);assert.equal(r.restores,1);assert.equal(r.starts,0);checks.push(String(stage)+' restores question bank');}
const fresh=run({enabled:true,pending:false});assert.equal(fresh.starts,1);assert.equal(fresh.reads,0);checks.push('new learning starts without bank');const review=run({enabled:true,pending:false,review:true});assert.equal(review.starts,0);assert.equal(review.reads,1);assert.equal(review.opens,1);checks.push('review still opens practice');
console.log(JSON.stringify({passed:true,checks}));
