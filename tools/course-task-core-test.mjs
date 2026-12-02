import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),C=require('../js/tv-core.js');
const state=C.defaults();state.profile={grade:3,semester:1,subjects:['数学'],types:['choice'],unitIds:[]};
function question(id,stem,subject='科学'){return {id,subject,grade:3,semester:1,unitId:'official-test',unitName:'平衡实验',difficulty:2,kp:['平衡'],type:'choice',stem,options:['观察平衡','忽略变量'],answer:'A',analysis:'围绕同一变量观察结果。',variant:{stem:stem+'（变式）',options:['记录结果','随意猜测'],answer:'A',analysis:'记录结果再比较。'}};}
const a=question('oc-00000000-0000-0000-0000-000000000001','第一次实验'),b=question('oc-00000000-0000-0000-0000-000000000002','第二次实验'),unrelated=question('sx-g3-s1-001','无关数学题','数学');
const bank={QUESTIONS:[unrelated],BY_ID:{[a.id]:a,[unrelated.id]:unrelated}},task={createdAt:Date.now(),questionIds:[a.id],questionSnapshot:{[a.id]:structuredClone(a)},baseCount:1,answers:{},idx:0,flow:{stage:'practice',course:{videoOnly:true,questionIds:[a.id,b.id],practiceSnapshot:{[a.id]:a,[b.id]:b}}}};
assert.equal(C.submitAnswer(state,bank,task,a.id,['B']).passed,false);const corrected=C.submitAnswer(state,bank,task,a.id,['A']);assert.equal(corrected.extra,b.id);assert.equal(task.questionSnapshot[b.id].subject,'科学');assert.ok(!task.questionIds.includes(unrelated.id));assert.equal(task.questionIds.length,2);
bank.BY_ID[b.id]={...b,stem:'后续修改'};assert.equal(task.questionSnapshot[b.id].stem,'第二次实验');C.submitAnswer(state,bank,task,b.id,['B']);assert.equal(C.submitAnswer(state,bank,task,b.id,['A']).extra,null);
console.log('全科任务补题限本课已批准快照、跨科目隔离、旧题快照及补题上限：通过');
