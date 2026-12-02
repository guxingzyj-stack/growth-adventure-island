import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import crypto from 'node:crypto';import {createRequire}from'node:module';
import {lessonSpecs,specByOrder}from'./content/alignment-lesson-specs.mjs';import {contextItem}from'./content/aligned-math-contexts.mjs';
const require=createRequire(import.meta.url),C=require('../js/tv-core.js'),B=require('../js/bank-domain.js');
const extra=JSON.parse(fs.readFileSync('data/course-bank.json')),catalog=JSON.parse(fs.readFileSync('data/courses.json')),spec=JSON.parse(fs.readFileSync('data/curricula/pep-math-g2-s1-2025.json'));
// A source checkout can reproduce the accepted pack without downloading teaching materials.
const evidenceFile='.local/alignment-20261117/evidence-private.json',acceptedFile='data/curricula/pep-math-g2-s1-alignment.json';
const evidence=fs.existsSync(evidenceFile)&&!process.argv.includes('--accepted-evidence')?JSON.parse(fs.readFileSync(evidenceFile)):(()=>{const accepted=JSON.parse(fs.readFileSync(acceptedFile));return {checkedAt:accepted.checkedAt,source:accepted.lessons[0].source.metadataUrl,lessons:accepted.lessons.map(l=>({id:l.courseId,title:l.title,directoryTitle:l.directoryTitle,resourceId:l.source.resourceId,pages:l.source.reviewedPages.map((number,i)=>({number,sha256:l.source.pageSha256[i],url:i===0?l.source.previewUrl:''}))}))};})();
const hash=x=>crypto.createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const legacy=extra.questions.filter(q=>/^sx-g2-s1-(?:8(?:0[1-9]|[12][0-9]|30)|2[0-3]\d{2})$/.test(q.id));assert.equal(legacy.length,400);const byId=Object.fromEntries(legacy.map(q=>[q.id,q]));
const legacyHash=hash(legacy),questions=[...legacy],proofs=[],entries=[],letters='ABCD';
function caps(order,cap,form=''){
 if(order===17)return cap==='array'||cap==='inverse'?'fact':cap;
 if(order===18)return form==='visual-quotient'?'array':cap==='calculate'?'fact':cap==='check'?'inverse':cap;
 if(order===33||order===34)return form==='visual-quotient'?'array':cap==='calculate'||cap==='inverse'?'fact':cap;
 if([36,37].includes(order))return cap==='calculate'||cap==='fact'?'foundation':order===37&&cap==='inverse'?'check':cap;
 if(order===39)return cap==='check'||cap==='steps'?'model':cap;
 return cap;
}
function oldCap(order,q,variant=false){const p=variant?q.variant:q,form=p.skillForm||q.skillForm||'';
 if(order<=3){const n=Number(q.id.slice(-3));const maps={1:{801:'standard',802:'standard',803:'standard',804:'count',805:'count',806:'count',809:'count',810:'standard'},2:{811:'choose',812:'choose',813:'compare',814:'choose',815:'choose',816:'compare',817:'choose',819:'choose'},3:{821:'layers',822:'layers',823:'layers',824:'record',826:'layers',827:'criteria',829:'criteria',830:'layers'}};return maps[order][n]||'foundation';}
 if(order===4)return'meaning';if([6,7,9,30,31,32].includes(order))return'calculate';if(order===8)return'sequence';if(order===15||order===16)return'notation';
 if(order===17)return form==='reasoning'?'check':form==='calculation'?'calculate':'fact';if(order===18)return'foundation';if(order===19)return /平均分给/.test(p.stem)?'sharing':'grouping';
 if(order===21)return'opposites';if(order===22)return'route';if(order===23)return'ruler';if(order===24)return'relation';if(order===25)return /刻度|厘米/.test(p.stem)?'ruler':'segment';if(order===26)return'estimate';if([36,37].includes(order))return'foundation';if(order===38)return'calculate';return'foundation';
}
const curated={1:[801,802,803,804,805,806,809,810],2:[811,812,813,814,815,816,817,819],3:[821,822,823,824,826,827,829,830]};
function compatible(order,q){for(const p of[q,q.variant]){
 const s=p.stem+' '+p.analysis;if(order===8){const m=s.match(/(\d+)×(\d+)/);if(!m||+m[1]>5||+m[2]>5)return false;}
 if(order===24&&(/[2-9]米=/.test(s)||/剪去|还剩/.test(s)||/(?:[2-9]\d\d)厘米/.test(s)))return false;
 if(order===33){const matches=[...s.matchAll(/(\d+)[×÷](\d+)/g)];if(matches.some(m=>m[0].includes('×')&&Math.max(+m[1],+m[2])>8))return false;}
 }return true;}
function material(p,seed){let options=[p.correct,...p.wrong].slice(0,4);const n=seed%options.length;options=options.slice(n).concat(options.slice(0,n));const result={stem:p.stem,options,answer:letters[options.indexOf(p.correct)],analysis:p.analysis,skillForm:p.form};if(p.visual)result.visual=p.visual;return result;}
function key(p){return C.contentKey({type:'choice',stem:p.stem,options:[p.correct,...p.wrong]});}
for(const ls of lessonSpecs){const prior=catalog.courses.find(c=>c.curriculumId===spec.id&&c.order===ls.order);assert.ok(prior);const ev=evidence.lessons.find(l=>l.id===prior.id);assert.ok(ev&&ev.pages.length);const allowed=new Set(ls.goals.map(g=>g.id));
 let oldIds=curated[ls.order]?curated[ls.order].map(n=>'sx-g2-s1-'+n):Array.from({length:10},(_,i)=>'sx-g2-s1-'+(2001+(ls.order-4)*10+i));
 const reused=oldIds.map(id=>byId[id]).filter(q=>q&&compatible(ls.order,q)).slice(0,ls.reuse);const candidates=[];const used=new Set(reused.flatMap(q=>[C.contentKey(q),C.contentKey({type:q.type,...q.variant})]));
 for(let i=0;i<10;i++){
  const main=contextItem(ls.order,i,0);assert.ok(main,ls.order+':'+i);main.cap=caps(ls.order,main.cap,main.form);assert.ok(allowed.has(main.cap),`Unmapped skill ${ls.order}:${i}:${main.cap}`);
  let variant=contextItem(ls.order,i,1);variant.cap=caps(ls.order,variant.cap,variant.form);
  if(key(main)===key(variant)){const good=i%2===0,claim=good?main.correct:main.wrong[0];variant={stem:`${main.stem}小宁回答“${claim}”。这个回答符合题意吗？`,correct:good?'符合题意':'不符合题意',wrong:[good?'不符合题意':'符合题意','不必看条件，可以随意判断'],analysis:main.analysis,cap:main.cap,form:main.form+'-judge',proof:{op:'claim',claim,correctClaim:main.correct,isCorrect:good},visual:main.visual,level:2};}
  assert.equal(variant.cap,main.cap,`Variant changes skill ${ls.order}:${i}`);assert.notEqual(key(main),key(variant));if(used.has(key(main))||used.has(key(variant)))continue;
  const id='sx-g2-s1-'+(3001+(ls.order-1)*20+i);candidates.push({id,main,variant});
 }
 const selected=[...reused.map(q=>({id:q.id,legacy:q,cap:oldCap(ls.order,q)}))];const families=new Set(selected.map(x=>C.familyKey(x.legacy)));
 function coverage(cap){return new Set(selected.filter(x=>x.cap===cap).map(x=>x.legacy?C.familyKey(x.legacy):C.familyKey({type:'choice',subject:'数学',grade:2,semester:1,kp:prior.kpIds,stem:x.main.stem,options:[]}))).size;}
 const remaining=[...candidates];while(selected.length<10&&remaining.length){remaining.sort((a,b)=>{const need=p=>Math.max(0,2-coverage(p.main.cap));return need(b)-need(a)||a.id.localeCompare(b.id);});const next=remaining.shift();if(used.has(key(next.main))||used.has(key(next.variant)))continue;selected.push({...next,cap:next.main.cap});used.add(key(next.main));used.add(key(next.variant));}
 assert.equal(selected.length,10,`Not enough distinct active items: ${ls.order}`);const mapping={};for(const item of selected){
  if(item.legacy){mapping[item.id]={main:[oldCap(ls.order,item.legacy)],variant:[oldCap(ls.order,item.legacy,true)]};continue;}
  const {id,main,variant}=item;const q={id,subject:'数学',grade:2,semester:1,unitId:prior.unitIds[0],unitName:extra.units[prior.unitIds[0]].name,kp:[...prior.kpIds],type:'choice',difficulty:main.level||2,...material(main,+id.split('-').at(-1)),tip:ls.goals.find(g=>g.id===main.cap).text+'；先找已知条件，再检查所求数量。',source:'成长冒险岛原创 · 官方教学设计对照 · '+ev.title,variant:material(variant,+id.split('-').at(-1)+1)};
  assert.deepEqual(B.validate(q,extra.units),[],id);questions.push(q);mapping[id]={main:[main.cap],variant:[variant.cap]};for(const[part,p]of[['main',main],['variant',variant]])proofs.push({id,part,courseId:prior.id,courseOrder:ls.order,cap:p.cap,proof:p.proof,expected:p.correct,stem:p.stem});
 }
 const active=selected.map(x=>byId[x.id]||questions.find(q=>q.id===x.id)),distinctFamilies=new Set(active.map(q=>C.familyKey(q))).size;
 for(const q of active){mapping[q.id].mainKey=C.contentKey(q);mapping[q.id].variantKey=C.contentKey({type:q.type,...q.variant});mapping[q.id].mainAnswer=q.answer;mapping[q.id].variantAnswer=q.variant.answer;}
 assert.ok(distinctFamilies>=8,`Only ${distinctFamilies} families: ${ls.order}`);for(const goal of ls.goals)assert.ok(coverage(goal.id)>=2,`Not enough independent forms: ${ls.order} ${goal.id}`);
 entries.push({courseId:prior.id,order:ls.order,title:ev.title,directoryTitle:ev.directoryTitle,goals:ls.goals,textbookPages:ls.pages,bounds:ls.bounds,activeQuestionIds:selected.map(x=>x.id),questionCapabilities:mapping,templateFamilies:distinctFamilies,reusedQuestionCount:reused.length,source:{type:'official-teaching-plan',resourceId:ev.resourceId,metadataUrl:evidence.source,previewUrl:ev.pages[0].url,reviewedPages:ev.pages.map(p=>p.number),pageSha256:ev.pages.map(p=>p.sha256)},review:{level:'teaching-plan-reviewed',reviewer:'project-content-review',videoSegmentReview:false,teacherCertification:false,practicalAbilitiesVerified:false}});
}
assert.equal(hash(questions.slice(0,400)),legacyHash);const otherQuestions=extra.questions.filter(q=>!q.id.startsWith('sx-g2-s1-'));const newPack={...extra,revision:Math.max(extra.revision,3),questions:[...questions,...otherQuestions]};fs.writeFileSync('data/course-bank.json',JSON.stringify(newPack,null,2)+'\n');fs.writeFileSync('data/course-bank.js','/* 原创课程补充包：旧题保持，新增教学设计对照配题。 */\n(window.KB_DATA=window.KB_DATA||[]).push('+JSON.stringify({questions:newPack.questions})+');\n');
const alignment={schema:1,revision:1,curriculumId:spec.id,bookId:spec.bookId,checkedAt:evidence.checkedAt,contentBasis:'official-teaching-plan-reviewed',videoContentReviewed:false,teacherCertified:false,legacyQuestionHash:legacyHash,legacyQuestions:400,addedQuestions:questions.length-400,lessons:entries};
fs.writeFileSync('data/curricula/pep-math-g2-s1-alignment.json',JSON.stringify(alignment,null,2)+'\n');
for(const entry of entries){const c=catalog.courses.find(c=>c.id===entry.courseId);c.title=entry.title;c.objectives=entry.goals.map(g=>g.text);c.questionIds=entry.activeQuestionIds;c.requiredCapabilities=entry.goals.map(g=>g.id);c.capabilityLabels=Object.fromEntries(entry.goals.map(g=>[g.id,g.text]));c.questionCapabilities=entry.questionCapabilities;c.alignment={revision:1,status:'teaching-plan-reviewed',sourceType:'official-teaching-plan',evidenceUrl:entry.source.previewUrl,videoReviewed:false,teacherCertified:false,practicalAbilitiesVerified:false};c.referenceStatus='已对照本课官方教学设计核对目标与配题；视频逐段内容、实际动手能力仍待核验';}
for(const c of catalog.courses)if(c.curriculumId===spec.id&&c.webResource)c.webResource.title=c.title;
catalog.revision=Math.max(catalog.revision,6);fs.writeFileSync('data/courses.json',JSON.stringify(catalog,null,2)+'\n');
fs.mkdirSync('tests/fixtures',{recursive:true});fs.writeFileSync('tests/fixtures/course-alignment-proofs.json',JSON.stringify(proofs,null,2)+'\n');console.log(JSON.stringify({courses:entries.length,activeQuestions:entries.reduce((n,e)=>n+e.activeQuestionIds.length,0),reused:entries.reduce((n,e)=>n+e.reusedQuestionCount,0),addedQuestions:alignment.addedQuestions,totalSupplement:questions.length,minFamilies:Math.min(...entries.map(e=>e.templateFamilies)),legacyPreserved:true,videoReviewed:false}));
