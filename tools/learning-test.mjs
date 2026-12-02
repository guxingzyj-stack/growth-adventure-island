import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),C=require('../js/tv-core.js'),P=require('../js/parent-domain.js');
const data=JSON.parse(fs.readFileSync('data/courses.json','utf8')),questions=[...JSON.parse(fs.readFileSync('data/bank-base.json','utf8')).questions,...JSON.parse(fs.readFileSync('data/course-bank.json','utf8')).questions];
const bank={QUESTIONS:questions,BY_ID:Object.fromEntries(questions.map(q=>[q.id,q]))};
let checks=0;function check(f){f();checks++;}
check(()=>assert.equal(C.defaults().gate.learning.enabled,false));
for(const course of data.courses){
 check(()=>assert.ok(!Object.hasOwn(course,'cards')&&course.objectives.length&&course.kpIds.length));
 check(()=>assert.equal(new Set(course.questionIds).size,course.questionIds.length));
 check(()=>assert.ok(course.questionIds.every(id=>bank.BY_ID[id]?.grade===course.grade&&bank.BY_ID[id]?.semester===course.semester&&bank.BY_ID[id]?.subject===course.subject)));
 check(()=>assert.ok(course.questionIds.filter(id=>bank.BY_ID[id].type!=='fill').length>=3));
}
const s=C.defaults();s.profile={grade:2,semester:1,subjects:['数学'],types:['choice','multi','short'],unitIds:[]};s.gate.learning={...s.gate.learning,enabled:true,confirmed:true,courseIds:[data.courses[0].id]};
check(()=>assert.deepEqual(P.validate(P.editable(s)),[]));
check(()=>assert.ok(P.validate(P.editable({...s,gate:{...s.gate,learning:{...s.gate.learning,confirmed:false}}})).length));
check(()=>assert.ok(P.validate(P.editable({...s,gate:{...s.gate,learning:{...s.gate.learning,questions:1}}})).length));
check(()=>assert.ok(P.validate(P.editable({...s,gate:{...s.gate,learning:{...s.gate.learning,modes:['learn'],defaultMode:'both'}}})).length));
const mem=new Map();C.setStorage({get:k=>mem.get(k)||null,set:(k,v)=>mem.set(k,v),remove:k=>mem.delete(k)});C.saveConfig(s);
const old=C.buildTask(s,bank,Date.now());C.save(s);check(()=>assert.ok(!C.load().gateState.pending.flow));
s.daily['2026-11-06']={learningSeconds:120,lessons:1,questions:3};C.save(s);const stale=C.load();stale.daily['2026-11-06']={questions:2};C.save(stale);check(()=>assert.equal(C.load().daily['2026-11-06'].learningSeconds,120));
const subset=data.courses[1].questionIds;const task={questionIds:[subset[0]],baseCount:1,questionSnapshot:{[subset[0]]:bank.BY_ID[subset[0]]},answers:{},flow:{course:data.courses[1]}};s.gateState.pending=task;s.gate.maxRetries=1;
C.submitAnswer(s,bank,task,subset[0],['Z'],Date.now());check(()=>assert.ok(task.questionIds.every(id=>subset.includes(id))));
check(()=>assert.equal(C.load().gate.intervalMinutes,25));
C.setStorage(null);
console.log('学习任务核心与课程对应：'+checks+'项通过。');
