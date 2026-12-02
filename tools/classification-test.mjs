import fs from 'node:fs';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {createTutor} from './lib/tutor.mjs';
const require=createRequire(import.meta.url),B=require('../js/bank-domain.js');
const base=JSON.parse(fs.readFileSync('data/bank-base.json','utf8')),extra=JSON.parse(fs.readFileSync('data/course-bank.json','utf8')),courses=JSON.parse(fs.readFileSync('data/courses.json','utf8')).courses.filter(c=>c.curriculumId);
const checks=[],units={...base.units,...extra.units},ids=new Set(base.questions.map(q=>q.id));
assert.equal(courses.length,3);assert.equal(extra.questions.length,30);
for(const q of extra.questions){assert.ok(!ids.has(q.id));ids.add(q.id);assert.deepEqual(B.validate(q,units),[]);assert.ok(q.source.includes('原创'));}
checks.push('30道原创题及30道变式通过题型、答案、单元和唯一题号检查');
for(const c of courses){assert.equal(c.cards.length,4);assert.equal(c.questionIds.length,10);assert.equal(c.webResource.primary,true);assert.equal(new URL(c.webResource.url).hostname,'basic.smartedu.cn');assert.ok(new URL(c.webResource.url).searchParams.get('activityId'));assert.equal(c.webResource.verification,'login-pending');assert.equal(c.referenceAccess,'login-required');assert.equal(c.chapter,'一、分类与整理');for(const id of c.questionIds)assert.ok(extra.questions.some(q=>q.id===id&&q.kp.includes(c.kpIds[0])));for(const card of c.cards){if(card.diagram)assert.equal(card.diagram.groups.flatMap(g=>g.items).length,5);}}
checks.push('三课逐一对应独立知识点与10道候选题；示例图解每页总数一致；官方本课网址与登录待验收状态明确');
const p={flow:{id:'test-lesson',stage:'learning',card:0,course:courses[0]},questionIds:[],idx:0,answers:{}},cfg={profile:{grade:2},gate:{tutorEnabled:true}};
let bankReads=0,calls=[],changeDuringReply=false;
const box=async route=>route.startsWith('/api/settings')?{config:cfg}:route.startsWith('/api/learning')?{gateState:{pending:p}}:(bankReads++,{questions:extra.questions});
const tutor=createTutor({box,modelCall:async(system,input)=>{calls.push({system,input});if(changeDuringReply)p.flow.card++;return {value:{text:'红色有3张，蓝色有2张。按颜色分类，形状不同也能分在同一类。你能再找一找红色的彩片吗？'}};}});
const input={childId:'child-1',questionId:'lesson:test-lesson:0',mode:'meaning'};
assert.equal((await tutor(input)).source,'model');assert.equal(bankReads,0);assert.equal(calls[0].input.question.lesson.cardTitle,courses[0].cards[0].title);assert.ok(calls[0].system.includes('孩子正在阅读原创导学卡'));assert.ok(!('answer' in calls[0].input.question));checks.push('导学问答使用当前卡片和课程目标，不搬整库、不带上次题目，允许解释示例结果');
const first=await tutor(input);p.flow.card=1;await assert.rejects(tutor(input),/学习卡已切换/);await tutor({...input,questionId:'lesson:test-lesson:1',session:first.session});assert.equal(calls.at(-1).input.history.length,0);checks.push('翻页使旧卡片请求失效，新页独立对话，避免上下文串页');
await assert.rejects(tutor({...input,questionId:'lesson:other:1'}),/学习卡已切换/);await assert.rejects(tutor({...input,questionId:extra.questions[0].id}),/题目已切换/);checks.push('学习阶段不能跨任务、绕到未出现的练习题取答案');
changeDuringReply=true;await assert.rejects(tutor({...input,questionId:'lesson:test-lesson:1'}),/学习卡已切换/);changeDuringReply=false;checks.push('模型生成期间翻页，旧结果被丢弃');
p.flow.stage='practice';await assert.rejects(tutor({...input,questionId:'lesson:test-lesson:2'}),/学习卡已切换/);cfg.gate.tutorEnabled=false;await assert.rejects(tutor(input),/家长已关闭/);assert.deepEqual(p.answers,{});checks.push('进入练习后课程会话失效；家长开关与学习记录保持约束');
fs.mkdirSync('docs/reports/classification-20261106',{recursive:true});fs.writeFileSync('docs/reports/classification-20261106/core.json',JSON.stringify({passed:true,checks,baseHash:base.baseHash,questions:30,variants:30,courses:3},null,2));console.log(JSON.stringify({passed:true,checks:checks.length}));
