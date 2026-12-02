/* Original exercises mapped to the public official 2025 PEP grade-2 semester-1 directory.
 * No video, teacher slides, textbook text or credentials are copied into the package. */
if(!process.argv.includes('--legacy')){await import('./build-course-alignment.mjs');process.exit(0);}
import fs from 'node:fs';import assert from 'node:assert/strict';import crypto from 'node:crypto';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),B=require('../js/bank-domain.js'),C=require('../js/tv-core.js');
const spec=JSON.parse(fs.readFileSync('data/curricula/pep-math-g2-s1-2025.json','utf8'));
const catalog=JSON.parse(fs.readFileSync('data/courses.json','utf8')),extra=JSON.parse(fs.readFileSync('data/course-bank.json','utf8'));
const original=extra.questions.filter(q=>/^sx-g2-s1-8(?:0[1-9]|[12][0-9]|30)$/.test(q.id));assert.equal(original.length,30);
const preservedHash=crypto.createHash('sha256').update(JSON.stringify(original)).digest('hex'),checks=[];
const text=x=>String(x),letters='ABCDEF';
function choice(stem,correct,wrong,analysis,form='application',proof=null){return {stem,correct:text(correct),wrong:wrong.map(text),analysis,form,proof};}
function numeric(stem,value,analysis,form='calculation',proof=null){return choice(stem,value,[value+1,value-1,value+2,value===0?3:0],analysis,form,proof);}
const names=['小航','小禾','小林','小雨','小乐'];
function mul(n,table=null,max=5){const a=table||2+Math.floor(n/4)%3,b=1+Math.floor(n/4)%max,total=a*b,form=n%4;
 if(form===0)return numeric(`${a}×${b}=（ ）。`,total,`${a}×${b}表示${b}个${a}相加，结果是${total}。`,'calculation',{kind:'mul',a,b});
 if(form===1)return numeric(`每盒彩笔有${a}支，${b}盒彩笔一共有多少支？`,total,`每盒${a}支，共${b}盒，${a}×${b}=${total}（支）。`,'application',{kind:'mul',a,b});
 if(form===2)return numeric(`（ ）×${a}=${total}，括号里填几？`,b,`想${a}和几相乘得到${total}，${b}×${a}=${total}，所以填${b}。`,'missing-factor',{kind:'quotient',total,divisor:a});
 return numeric(`${names[n%5]}把${a}×${b}算成了${a}+${b}。正确的乘积是多少？`,total,`乘法表示相同加数的和，不能直接把两个因数相加。${a}×${b}=${total}。`,'reasoning',{kind:'mul',a,b});
}
function division(n,max=6,fixed=null){const divisor=fixed||2+n%Math.max(1,max-1),quotient=1+Math.floor(n/2)%max,total=divisor*quotient,form=n%4;
 if(form===0)return numeric(`${total}÷${divisor}=（ ）。`,quotient,`想${divisor}乘几等于${total}：${divisor}×${quotient}=${total}，所以商是${quotient}。`,'calculation',{kind:'quotient',total,divisor});
 if(form===1)return numeric(`${total}块积木，每${divisor}块装一袋，能装几袋？`,quotient,`求有几个${divisor}，用${total}÷${divisor}=${quotient}（袋）。`,'grouping',{kind:'quotient',total,divisor});
 if(form===2)return numeric(`${total}张卡片平均分给${divisor}个小朋友，每人分几张？`,quotient,`平均分，每人同样多。${total}÷${divisor}=${quotient}（张）。`,'sharing',{kind:'quotient',total,divisor});
 return numeric(`检验${total}÷${divisor}的商，可以想：${divisor}×（ ）=${total}。括号里填几？`,quotient,`乘法和除法相联系，${divisor}×${quotient}=${total}，所以${total}÷${divisor}=${quotient}。`,'reasoning',{kind:'quotient',total,divisor});
}
function operation(n){const a=2+n%5,b=3+Math.floor(n/5)%4,form=n%3;
 if(form===0)return choice(`有${a}盒彩笔，每盒${b}支，求一共有多少支，应选哪个算式？`,`${a}×${b}`,[`${a}+${b}`,`${b}-${a}`,`${a}÷${b}`],`每盒支数相同，求${a}个${b}是多少，用乘法。`,'model');
 if(form===1)return choice(`书架上有故事书${a}本、科普书${b}本，求一共有多少本，应选哪个算式？`,`${a}+${b}`,[`${a}×${b}`,`${a}÷${b}`,`${b}÷${a}`],`两种书的本数合起来，用加法。`,'model');
 const total=a+b;return choice(`原来有${total}支铅笔，借出${a}支，求还剩多少支，应选哪个算式？`,`${total}-${a}`,[`${total}+${a}`,`${total}×${a}`,`${total}÷${a}`],`从原来的支数中去掉借出的支数，用减法。`,'model');
}
const compass=['北','东','南','西'];
function direction(n){const face=n%4,form=Math.floor(n/4)%4,turn=form===0?1:form===1?3:2,target=compass[(face+turn)%4],where=form===0?'右边':form===1?'左边':'后面',place=['教室','操场','花园','校门','图书馆'][n%5];
 return choice(`${names[n%5]}站在${place}面向${compass[face]}，${where}是哪个方向？`,target,compass.filter(x=>x!==target),`面向${compass[face]}时，${where}是${target}面；东、西相对，南、北相对。`,'spatial',{kind:'direction',face,turn});
}
function route(n){const d1=n%4,d2=(d1+1)%4,start=['操场','校门','教室','花园','食堂'][n%5],mid=['图书馆','实验室','体育馆','音乐室','阅览室'][n%5];
 return choice(`${mid}在${start}的${compass[d1]}面，美术室在${mid}的${compass[d2]}面。从${start}经过${mid}到美术室，怎样走？`,`先向${compass[d1]}，再向${compass[d2]}`,[`先向${compass[d2]}，再向${compass[d1]}`,`先向${compass[(d1+2)%4]}，再向${compass[d2]}`,`先向${compass[d1]}，再向${compass[(d2+2)%4]}`],`先根据${mid}相对${start}的位置向${compass[d1]}走；到${mid}后，再向${compass[d2]}走。`,'route');
}
function centimeter(n){const start=n%5,length=2+Math.floor(n/3)%7,end=start+length;
 return numeric(`一根纸条的左端对着直尺${start}厘米刻度，右端对着${end}厘米刻度。纸条长多少厘米？`,length,`长度是两个端点刻度的差，${end}-${start}=${length}（厘米），不是只看右端数字。`,'measurement',{kind:'difference',end,start});
}
function meter(n){const form=n%4;
 if(form===0){const m=1+Math.floor(n/4)%4;return numeric(`${m}米=（ ）厘米。`,m*100,`1米是100厘米，${m}米是${m}个100厘米，共${m*100}厘米。`,'units',{kind:'meters',m});}
 if(form===1){const cm=80+n%15;return choice(`1米和${cm}厘米比较，哪一个更长？`,'1米',[`${cm}厘米`,'一样长'],`1米=100厘米，100厘米比${cm}厘米长。`,'comparison');}
 if(form===2)return choice(`学校一条走廊长${10+n}，填哪个长度单位更合适？`,'米',['厘米','克'],`走廊较长，通常用米作单位；克是质量单位。`,'units');
 const cm=100+10*(n%9+1);return numeric(`一根彩带长${cm}厘米，剪去1米，还剩多少厘米？`,cm-100,`先统一单位：1米=100厘米，再算${cm}-100=${cm-100}（厘米）。`,'application',{kind:'difference',end:cm,start:100});
}
function segment(n){const length=2+n%7,form=n%4;
 if(form===0)return numeric(`画一条${length}厘米长的线段，这条线段有几个端点？`,2,'线段是直的，有两个端点，端点数不会随长度改变。','concept',{kind:'constant',value:2});
 if(form===1)return choice(`${names[n%5]}要画一条${length}厘米长的线段，哪种做法正确？`,`从0厘米刻度画到${length}厘米刻度`,[`从1厘米刻度画到${length}厘米刻度`,'任意画一条弯曲的线'],'线段要直，两端刻度的差应等于要求的长度。','construction');
 if(form===2){const start=1+n%4;return numeric(`一条线段的左端在${start}厘米刻度，右端在${start+length}厘米刻度。它长多少厘米？`,length,`用右端刻度减去左端刻度：${start+length}-${start}=${length}（厘米）。`,'measurement',{kind:'difference',end:start+length,start});}
 return choice(`在${names[n%5]}的描述中，哪一种能表示线段的特征？`,'直的，并且有两个端点',['弯曲的，有两个端点','直的，没有端点'],'线段需要同时符合两个条件：直的、有两个端点。','concept');
}
const estimates=[['一支普通铅笔','约18厘米',['约18米','约1厘米']],['一扇教室门的高度','约2米',['约2厘米','约20米']],['一块橡皮的长度','约4厘米',['约4米','约40米']],['一根跳绳的长度','约2米',['约2厘米','约20厘米']],['一本练习本的宽度','约15厘米',['约15米','约1米']],['一把学生直尺的长度','约20厘米',['约20米','约2厘米']],['课桌桌面的长','约1米',['约1厘米','约10米']],['一枚图钉的长度','约1厘米',['约1米','约10米']],['一张银行卡的长','约9厘米',['约9米','约90米']],['普通教室的长','约8米',['约8厘米','约80厘米']]];
function estimate(n){const [object,right,wrong]=estimates[n%10];return choice(`${names[Math.floor(n/10)%5]}估计${object}，下面哪个长度最合理？`,right,wrong,`联系生活中的实际大小，${object}用“${right}”作粗略估计较合理；估计后还应测量核对。`,'estimation');}
function body(n,inverse=false){const span=10+n%9,times=2+Math.floor(n/5)%4,total=span*times,unit=n%2?'一脚长':'一拃长';
 return inverse?numeric(`小禾量得自己的${unit}是${span}厘米。一条纸带约${total}厘米，相当于这样的几${n%2?'脚':'拃'}？`,times,`以${span}厘米为一个身体尺单位，从${total}厘米中每次量出${span}厘米，正好能量${times}次。这里只使用题目中实际测得的长度，不把所有人的身体尺当成一样长。`,'body-estimate',{kind:'quotient',total,divisor:span}):numeric(`小航量得自己的${unit}是${span}厘米。他用这样的身体尺首尾相接量了${times}次，估计总长多少厘米？`,total,`每次约${span}厘米，把${times}段长度依次相加，合计约${total}厘米。不能重叠或留下空隙。`,'body-measurement',{kind:'mul',a:span,b:times});
}
function combined(n){const a=2+n%5,b=2+Math.floor(n/2)%5,c=1+n%4,minus=n%2===0,total=a*b+(minus?-c:c);return numeric(`${a}×${b}${minus?'－':'＋'}${c}=（ ）。`,total,`先计算乘法：${a}×${b}=${a*b}；再${minus?'减去':'加上'}${c}，结果是${total}。`,'combined',{kind:'combined',a,b,c,minus});}
function shopping(n){const price=2+n%5,count=2+Math.floor(n/5)%5,cost=price*count;
 if(n%2)return numeric(`一本练习本${price}元，买${count}本，需要多少元？`,cost,`单价相同，总价=每本价钱×本数，${price}×${count}=${cost}（元）。`,'shopping',{kind:'mul',a:price,b:count});
 const budget=cost+5+n%4;return numeric(`小林带${budget}元，买${count}支每支${price}元的笔，还剩多少元？`,budget-cost,`先算买笔用${price}×${count}=${cost}元，再算${budget}-${cost}=${budget-cost}元。`,'shopping',{kind:'shopping',price,count,budget});
}
function meaning(n,read=false){const per=2+n%5,groups=2+Math.floor(n/5)%5;
 if(read)return choice(`算式${groups}×${per}，正确的读法是哪一个？`,`${groups}乘${per}`,[`${groups}加${per}`,`${groups}除以${per}`],`“×”是乘号，${groups}×${per}读作${groups}乘${per}。`,'notation');
 return choice(`每盘放${per}块饼干，有${groups}盘。按每盘看，求总数就是求什么？`,`${groups}个${per}相加`,[`${groups}与${per}相加`,`${groups}个${per}相减`],`有${groups}盘，每盘${per}块，所以是${groups}个${per}相加，用乘法计算。`,'equal-groups');
}
function divMeaning(n,part=false){const divisor=2+n%5,q=2+Math.floor(n/5)%5,total=divisor*q;
 if(part){const target=['被除数','除数','商'][n%3],right=target==='被除数'?total:target==='除数'?divisor:q;return numeric(`在${total}÷${divisor}=${q}中，${target}是几？`,right,`被除数是${total}，除数是${divisor}，商是${q}。`,'notation',{kind:'constant',value:right});}
 return choice(`“${total}÷${divisor}”应怎样读？`,`${total}除以${divisor}`,[`${divisor}除以${total}`,`${total}乘${divisor}`],`“÷”是除号，按从左往右的顺序读作${total}除以${divisor}。`,'notation');
}
function twoStep(n){const per=2+n%7,groups=2+Math.floor(n/3)%7,total=per*groups,give=1+n%Math.min(total,9);return numeric(`有${groups}盒贴纸，每盒${per}张。先求一共有多少张，再送出${give}张，还剩多少张？`,total-give,`第一问：${per}×${groups}=${total}（张）；第二问要用第一问的结果：${total}-${give}=${total-give}（张）。`,'two-step',{kind:'combined',a:per,b:groups,c:give,minus:true});}
function make(order,n){switch(order){
 case 4:return meaning(n);case 5:return meaning(n,true);case 6:return mul(n,5,5);case 7:return mul(n);case 8:return combined(n);case 9:return mul(n,6,6);case 10:return operation(n);case 11:return shopping(n);case 12:return n%2?mul(n,2+n%5):meaning(n);
 case 13:{const divisor=2+n%5,q=2+Math.floor(n/5)%5,total=divisor*q;return numeric(`有${total}块饼干，每${divisor}块装一袋，能装几袋？`,q,`每袋同样多，求有几个${divisor}，用${total}÷${divisor}=${q}（袋）。`,'grouping',{kind:'quotient',total,divisor});}
 case 14:{const groups=2+n%5,each=2+Math.floor(n/5)%5,total=groups*each;return numeric(`有${total}块饼干，平均装进${groups}个袋子，每袋装几块？`,each,`平均分成${groups}份，求每份多少，用${total}÷${groups}=${each}（块）。`,'sharing',{kind:'quotient',total,divisor:groups});}
 case 15:return divMeaning(n);case 16:return divMeaning(n,true);case 17:return division(n);case 18:return division(n+3);case 19:return division(n+7);case 20:return n%2?divMeaning(n,true):division(n+9);
 case 21:return direction(n);case 22:return route(n);case 23:return centimeter(n);case 24:return meter(n);case 25:return segment(n);case 26:return estimate(n);case 27:return n%2?meter(n+2):centimeter(n+2);case 28:return body(n);case 29:return body(n,true);
 case 30:return mul(n,7,7);case 31:return mul(n,8,8);case 32:return mul(n,9,9);case 33:return division(n,9,7+n%2);case 34:return division(n,9,9);case 35:return twoStep(n);case 36:return mul(n,7+n%3,9);case 37:return division(n+4,9,7+n%3);case 38:return n%2?division(n+7,9):mul(n+7,7+n%3,9);case 39:return n%2?operation(n+3):twoStep(n+3);case 40:return n%2?direction(n+1):centimeter(n+4);default:throw Error('No original task for '+order);}}
const goals={4:['识别相同加数与相同份数','把几个相同数相加表示成乘法'],5:['认识乘号并读写乘法算式','联系同数连加理解乘法'],6:['运用5的乘法口诀','用口诀解决相同数量问题'],7:['运用2、3、4的乘法口诀','用口诀解释计算结果'],8:['先算乘法再算加法或减法','区分相同部分和多出、少去的部分'],9:['运用6的乘法口诀','联系相同份数解决问题'],10:['区分合并、剩余和相同数量问题','按数量关系选择加减乘运算'],11:['根据单价与数量求总价','在购物中先求花费再求剩余'],12:['联系乘法含义与口诀','用不同情境检查能否独立运用'],13:['理解按每份数量平均分','用除法求份数'],14:['理解平均分成几份','用除法求每份数'],15:['把平均分表示成除法算式','正确读除法算式'],16:['认识被除数、除数和商','理解等分情境中的数量关系'],17:['用2～6的乘法口诀求商','联系乘法检验除法'],18:['巩固用口诀求商','在平均分情境中运用除法'],19:['区分求份数和求每份数','解释除法算式对应的数量'],20:['联系乘除法含义','在平均分问题中选择合适运算'],21:['辨认东南西北及相对方向','根据面向判断左、右、前、后'],22:['根据参照点判断行走方向','按先后顺序描述路线'],23:['认识厘米','按两端刻度差正确测量'],24:['认识米及1米=100厘米','选用合适单位并比较长度'],25:['认识线段的直与两个端点','按长度要求画、量线段'],26:['联系生活经验估计长度','估测后用实际测量核对'],27:['联系厘米和米比较长度','检查测量起点与单位'],28:['测量个人身体长度','使用测得数据进行计算'],29:['把实际测得身体长度作为估测单位','注意身体尺因人而异及测量误差'],30:['运用7的乘法口诀','解决相同份数问题'],31:['运用8的乘法口诀','理解口诀和相同加数的联系'],32:['运用9的乘法口诀','用不同方式检查计算'],33:['用7、8的乘法口诀求商','联系乘法验证平均分结果'],34:['用9的乘法口诀求商','解决求份数和求每份数问题'],35:['按顺序解决连续两问','后一问正确使用前一问的结果'],36:['整理1～9的表内乘法','综合应用乘法含义与口诀'],37:['整理表内除法','联系乘除法检验计算'],38:['联系乘除法运算与口诀','用不同表示方式检查计算'],39:['区分加减乘除的数量关系','解释连续两问的解决过程'],40:['联系相对方向与测量','在生活情境中核对方向、长度与单位']};
function material(p,seed){const wrong=[...new Set(p.wrong)].filter(x=>x!==p.correct).slice(0,3);if(wrong.length<2){for(let i=1;wrong.length<3;i++){const v='无法确定'+i;if(v!==p.correct&&!wrong.includes(v))wrong.push(v);}}const opts=[p.correct,...wrong],rotate=seed%opts.length;const options=opts.slice(rotate).concat(opts.slice(0,rotate));const answer=letters[options.indexOf(p.correct)];return {stem:p.stem,options,answer,analysis:p.analysis};}
const courses=[],questions=[...original],units={...extra.units};for(const module of spec.modules){
 units[module.unitId]={name:module.order===1?'新教材·分类与整理（第一单元）':'新教材·'+module.title,grade:2,semester:1,subject:'数学'};
 for(const lesson of module.lessons){const prior=catalog.courses.find(c=>c.id===lesson.id),kp=prior?.kpIds?.[0]||'pep2a.skill.'+String(lesson.order).padStart(2,'0');let qids;
 if(lesson.order<=3){assert.ok(prior);qids=prior.questionIds;}else{
  qids=[];const used=new Set();let cursor=0;function fresh(seed){for(let tries=0;tries<1000;tries++){const raw=make(lesson.order,cursor++),m=material(raw,seed),key=C.contentKey({type:'choice',...m});if(!used.has(key)){used.add(key);return [raw,m];}}throw Error('Insufficient distinct exercises for '+lesson.title);}
  for(let i=0;i<10;i++){const index=2001+(lesson.order-4)*10+i,id='sx-g2-s1-'+index,[p,main]=fresh(index),[v,variant]=fresh(index+1);
   if(main.stem===variant.stem&&JSON.stringify(main.options)===JSON.stringify(variant.options))throw Error('Identical variant '+id);
   const q={id,subject:'数学',grade:2,semester:1,unitId:module.unitId,unitName:units[module.unitId].name,kp:[kp],type:'choice',difficulty:i<3?1:i<7?2:3,...main,tip:goals[lesson.order][0]+'；先找已知条件，再说清为什么这样算。',source:'成长冒险岛原创 · 新教材二上 · '+module.title+' · '+lesson.title,skillForm:p.form,variant:{...variant,skillForm:v.form}};
   questions.push(q);qids.push(id);for(const [key,raw,m] of [['main',p,main],['variant',v,variant]])checks.push({id,part:key,courseOrder:lesson.order,form:raw.form,proof:raw.proof,stem:m.stem,options:m.options,answer:m.answer});
  }
 }
 const url='https://basic.smartedu.cn/syncClassroom/classActivity?'+new URLSearchParams({activityId:lesson.activityId,chapterId:lesson.chapterId,teachingmaterialId:spec.bookId,fromPrepare:'0'});
 courses.push({...prior,id:lesson.id,title:lesson.title,grade:2,semester:1,subject:'数学',publisher:'人教版',edition:'新教材 · 二年级上册',curriculumId:spec.id,bookId:spec.bookId,chapterId:lesson.chapterId,activityId:lesson.activityId,officialCourseId:`official:${spec.bookId}:${lesson.activityId}:${lesson.chapterId}`,moduleId:module.id,moduleOrder:module.order,order:lesson.order,chapter:module.title,diagnosticGroup:module.id,format:'video',videoOnly:true,sourceName:'国家中小学智慧教育平台',referenceUrl:url,referenceAccess:'login-required',referenceStatus:'官方同名课程目录已核对；需登录播放，尚未全部逐课实机验收',unitIds:[module.unitId],kpIds:[kp],objectives:lesson.order<=3?prior.objectives:goals[lesson.order],questionIds:qids,webResource:{...(prior?.webResource||{}),title:lesson.title,source:'国家中小学智慧教育平台',url,primary:true,requiresLogin:true,verification:prior?.webResource?.verification||'directory-verified-playback-pending',note:'使用官方课程会话联网播放；无离线视频，无课后导学卡。'},prerequisiteKps:lesson.order<=3?[]:[courses.at(-1).kpIds[0]]});
 }
}
for(const q of questions)assert.deepEqual(B.validate(q,units),[],q.id);
assert.equal(crypto.createHash('sha256').update(JSON.stringify(questions.slice(0,30))).digest('hex'),preservedHash);
const supplement={schema:1,revision:2,units,questions};fs.writeFileSync('data/course-bank.json',JSON.stringify(supplement,null,2)+'\n');fs.writeFileSync('data/course-bank.js','/* 原创课程补充包；保留旧基础题库与题号。 */\n(window.KB_DATA=window.KB_DATA||[]).push('+JSON.stringify({questions})+');\n');
const other=catalog.courses.filter(c=>c.curriculumId!==spec.id);fs.writeFileSync('data/courses.json',JSON.stringify({...catalog,revision:5,courses:[...courses,...other]},null,2)+'\n');fs.mkdirSync('.local/semester',{recursive:true});fs.writeFileSync('.local/semester/checks.json',JSON.stringify(checks,null,2));console.log(JSON.stringify({courses:courses.length,modules:spec.modules.length,originalQuestions:questions.length,variants:questions.length,preservedClassificationHash:preservedHash}));
