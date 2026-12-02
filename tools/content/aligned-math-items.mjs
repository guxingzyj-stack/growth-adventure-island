// Original exercises and compact procedural visuals. No textbook wording or illustrations are copied.
import assert from 'node:assert/strict';
const expr=(op,a,b)=>({op,a,b});
const text=String;
function choice(stem,correct,wrong,analysis,cap,form,proof=null,visual=null,level=2){
 correct=text(correct);wrong=[...new Set(wrong.map(text))].filter(s=>s!==correct);assert.ok(wrong.length>=2,stem);
 return {stem,correct,wrong:wrong.slice(0,3),analysis,cap,form,proof,visual,level};
}
function num(stem,n,analysis,cap,form,proof,visual=null,level=2){return choice(stem,n,[n+1,Math.max(0,n-1),n+2,n+3],analysis,cap,form,proof,visual,level);}
const calc=(op,a,b,cap='calculate',visual=null)=>num(`${a}${op}${b}=（ ）。`,op==='×'?a*b:op==='÷'?a/b:op==='+'?a+b:a-b,op==='×'?`把${b}个${a}相加，得到${a*b}。`:op==='÷'?`想${b}和几相乘得到${a}，再用乘法检查。`:`根据两个数的数量关系计算。`,cap,'calculation',expr(op,a,b),visual,1);
const array=(rows,cols)=>({kind:'array',rows,cols});
const groups=(count,each)=>({kind:'groups',count,each});
const table=(headers,rows)=>({kind:'table',headers,rows});
const ruler=(start,end,total=10)=>({kind:'ruler',start,end,total});
const map=()=>({kind:'map',cells:['','阅览室','画室','运动场','花园','礼堂','','校门','']});
const compass=['北','东','南','西'];
const facts=['','一','二','三','四','五','六','七','八','九'];
function saying(a,b){const x=Math.min(a,b),y=Math.max(a,b),p=x*y;return facts[x]+facts[y]+(p<10?'得':'')+(p<10?facts[p]:p<20?'十'+(p%10?facts[p%10]:''):facts[Math.floor(p/10)]+'十'+(p%10?facts[p%10]:''));}
function mul(t,i,v){const b=i===8?Math.min(t,2+v):1+(i+v*2)%t,total=t*b,previous=Math.max(1,b-1),obj=v?'盒彩笔':'袋珠子';switch(i){
 case 0:return calc('×',t,b);
 case 1:return choice(`要计算${b}×${t}，选用哪句口诀？`,saying(t,b),[saying(t,Math.max(1,b===t?b-1:b+1)),saying(t===2?3:2,1)],`口诀把${b}和${t}相乘的结果联系起来。`,'meaning','fact-meaning',null,groups(b,t));
 case 2:return choice(`有${b}${obj}，每${obj.slice(0,1)}${t}${v?'支':'颗'}。按“每份数×份数”列式，哪一个符合？`,`${t}×${b}`,[`${t}+${b}`,`${t}-${b}`],`每份有${t}，共有${b}份，应求${b}个${t}相加。`,'meaning','equal-groups',null,groups(b,t));
 case 3:return num(`从${previous}份增加到${previous+1}份，每份都是${t}个。总数增加几个？`,t,`只增加一份，所以增加${t}个。`,'pattern','adjacent-facts',expr('-',t*(previous+1),t*previous));
 case 4:return num(`每${v?'辆小车':'张桌子'}有${t}个${v?'车轮':'座位'}，${b}${v?'辆车':'张桌子'}共有几个？`,total,`${b}份，每份${t}个，合起来是${t}×${b}=${total}个。`,'calculate','application',expr('×',t,b));
 case 5:return choice(`${v?'小宁':'小岚'}把${t}×${b}写成${t}+${b}。检查时应怎样解释？`,'乘法要计算相同加数的和',['乘号和加号可以随便替换','把两个数交换后再相加就行'],`几个相同数相加与两个数相加不是同一回事。`,'meaning','error-reasoning');
 case 6:return choice(`横着看是${b}行，每行${t}个；竖着看是${t}列，每列${b}个。哪句话正确？`,'观察方式不同，总数相同',['换一种看法，总数一定变多','只能按横行数，不能按竖列数'],`都是同一批物品，按行、按列只是分组方式不同。`,'meaning','representations',null,array(b,t));
 case 7:{const next=Math.min(t,b+1);return num(`已经数出${next}份共${t*next}个。拿走一份${t}个后，还剩几个？`,t*(next-1),`从已知总数中去掉一份：${t*next}-${t}=${t*(next-1)}。`,'pattern','one-group-less',expr('-',t*next,t));}
 case 8:return choice(`每份${t}个，共${b}份。可以怎样用加法检验乘积？`,Array(b).fill(t).join('+'),[`${t}+${b}`,`${total}+${t}`].filter(s=>s!==Array(b).fill(t).join('+')).concat(['每次加不同的数']),`检验时应有${b}个相同的加数${t}。`,'calculate','addition-check',null,groups(b,t));
 default:return num(`一排算式的第一个乘数都是${t}，第二个乘数依次是1、2、3。下一道${t}×4的积是多少？`,t*4,`每增加一份，积增加${t}；第4份对应${t}×4。`,'pattern','fact-table',expr('×',t,4),table(['算式','积'],[[`${t}×1`,`${t}`],[`${t}×2`,`${t*2}`],[`${t}×3`,`${t*3}`]]));
}}
function div(max,i,v,high=null){let d=high===9?9:high==='78'?(v?8:7):2+(i+v)%Math.max(1,max-1),q=1+(i+v*2)%max;if(high==='78')q=Math.min(q,8);const total=d*q;switch(i){
 case 0:return calc('÷',total,d,'calculate');
 case 1:return choice(`计算${total}÷${d}时，先想哪个乘法问题？`,`${d}×几=${total}`,[`${d}+几=${total}`,`${total}×几=${d}`],`求商时，想除数乘几得到被除数。`,'fact','inverse-question');
 case 2:return num(`${total}枚棋子，每组${d}枚，能分成几组？`,q,`求${total}里面有几个${d}，可用${total}÷${d}。`,'calculate','grouping',expr('÷',total,d),groups(q,d));
 case 3:return num(`${total}张卡片平均放进${d}个袋子，每袋多少张？`,q,`总数与份数已知，求每份数。${total}÷${d}=${q}。`,'calculate','sharing',expr('÷',total,d));
 case 4:return choice(`把${total}÷${d}算得${q}，怎样检查结果？`,`${q}×${d}=${total}`,[`${q}+${d}=${q+d}`,`${total}+${d}=${total+d}`],`每份数和份数相乘应回到总数。`,'check','multiplication-check');
 case 5:return choice(`点阵有${d}行，每行${q}个。已知总数${total}，求每行个数应列哪道算式？`,`${total}÷${d}`,[`${total}×${d}`,`${total}+${d}`],`把总数平均分成${d}份，求每份数。`,'array','array-division',null,array(d,q));
 case 6:return choice(`根据${d}×${q}=${total}，哪道除法算式与它对应？`,`${total}÷${q}=${d}`,[`${total}÷${q}=${q===d?d+1:q}`,`${d}+${total}=${q}`],`乘积可作总数，一个乘数作每份数，另一个表示份数。`,'inverse','related-facts');
 case 7:return choice(`计算${total}÷${d}时，用到的口诀是哪句？`,saying(d,q),[saying(d,Math.max(1,q===max?q-1:q+1)),saying(2,2)],`根据乘法口诀想：${d}乘${q}是${total}。`,'fact','fact-selection');
 case 8:return choice(`每袋${d}枚，${q}袋共${total}枚。有人算出可以装${q+1}袋，怎样检验最直接？`,`算${d}×${q+1}，看是否等于${total}`,[`只看${q+1}是不是比${d}大`,'换成加号就一定正确'],`装成的总数必须与题目给出的总数相同。`,'check','wrong-answer-check');
 default:return num(`同样多的物品平均分，${total}÷${d}的结果是多少？`,q,`可以借助${d}×${q}=${total}检查。`,'calculate','visual-quotient',expr('÷',total,d),array(d,q));
}}
function multiplicationIntro(i,v){const per=2+(i+v)%4,count=2+(i+v*2)%3,total=per*count;switch(i){
 case 0:return choice(`每篮有${per}个球，${count}篮同样多，求总数就是求什么？`,`${count}个${per}相加`,[`${count}与${per}相加`,`${per}个${count}相减`],`相同加数是每篮的${per}，这样的加数有${count}个。`,'meaning','equal-groups',null,groups(count,per),1);
 case 1:return choice(`把${Array(count).fill(per).join('+')}改写成乘法，按“相同加数×个数”应选哪一个？`,`${per}×${count}`,[`${per}+${count}`,`${per}×${count+1}`],`每个加数都是${per}，一共有${count}个相同加数。`,'model','addition-to-multiplication');
 case 2:return choice(`算式${per}×${count}应怎样读？`,`${per}乘${count}`,[`${per}加${count}`,`${per}减${count}`],`“×”读作“乘”，按算式从左往右读。`,'notation','read-multiplication',null,null,1);
 case 3:return num(`在${per}×${count}=${total}中，积是多少？`,total,`乘法计算得到的结果叫作积，这里是${total}。`,'notation','product-name',expr('×',per,count));
 case 4:return choice(`每组有${per}枚棋子，共${count}组。按“每组数×组数”写乘法，第二个乘数表示什么？`,'相同加数的个数',['每组棋子的个数','所有棋子的总数'],`第二个乘数表示这样的组有几组。`,'meaning','factor-role',null,groups(count,per));
 case 5:return choice(`下面哪种情况可以直接用乘法表示同数连加？`,`${count}袋里每袋都是${per}颗`,[`${count}袋里的颗数各不相同`,'只知道有一些袋子，不知道每袋有多少颗'],`每份同样多、份数已知，才能按每份数乘份数求总数。`,'model','model-condition');
 case 6:return num(`每行${per}个圆点，共${count}行。通过相加数一数，总共有几个？`,total,`相加时有${count}个${per}，和是${total}，也能用乘法记录。`,'model','count-array',expr('×',per,count),array(count,per));
 case 7:return choice(`小宁说“${per}×${count}就是${per}+${count}”。下面哪个理由能说明这句话不对？`,`应把${count}个${per}相加`,['两个算式里数字相同，所以一定相等','只有换一个符号才看得清楚'],`乘法记录的是几个相同加数的和。`,'meaning','different-additions');
 case 8:return choice(`用一个符号把${per}和${count}写成乘法算式，应填哪个符号？`,'×',['+','－'],`乘号表示乘法运算。`,'notation','write-symbol',null,null,1);
 default:return choice(`已经写出${per}×${count}=${total}。这个算式中的两个乘数是哪两个数？`,`${per}和${count}`,[`${per}和${total}`,`${count}和${total}`,`${total}和${total}`],`乘号两边的两个数叫乘数，等号右边的结果叫积。`,'notation','factor-names');
}}
function arrays(i,v){const rows=2+(i+v)%3,cols=3+(i+v*2)%3,total=rows*cols,vis=array(rows,cols);switch(i){
 case 0:return num(`圆点排成${rows}行，每行${cols}个。按横行看，一共有几个相同的加数？`,rows,`按横行看，每行是一份，行数就是相同加数的个数。`,'array','count-rows',{op:'constant',value:rows},vis,1);
 case 1:return num(`同一方阵有${rows}行、${cols}列。按竖列看，每列有几个圆点？`,rows,`每列贯穿${rows}行，所以每列有${rows}个。`,'array','count-columns',{op:'constant',value:rows},vis,1);
 case 2:return choice(`按“每行个数×行数”写算式。${rows}行、每行${cols}个，应写哪一个？`,`${cols}×${rows}`,[`${cols}+${rows}`,`${cols}×${rows+1}`],`第一个乘数表示每行的个数，第二个表示有几行。`,'factors','row-expression',null,vis);
 case 3:return choice(`按“每列个数×列数”观察${rows}行、${cols}列的圆点，哪句说明正确？`,`第一个乘数是${rows}，第二个是${cols}`,[`第一个乘数是${total}，第二个是${cols}`,`第一个乘数是${rows}，第二个是${total}`],`按竖列看，每份有${rows}个，这样的份有${cols}份。`,'factors','column-factor-role',null,vis);
 case 4:return choice(`同一批圆点，横着看写${cols}×${rows}，竖着看写${rows}×${cols}。总数怎样？`,'总数相同，分组方式不同',['总数随观察方式变化','只有第一种数法正确'],`没有增加或拿走圆点，所以总数保持不变。`,'invariant','same-total',null,vis);
 case 5:return choice(`按横行数${rows}行、每行${cols}个圆点，哪道加法对应这种数法？`,Array(rows).fill(cols).join('+'),[`${rows}+${cols}`,Array(rows+1).fill(cols).join('+')],`每行${cols}个，共${rows}行，应有${rows}个相同加数${cols}。`,'array','row-addition',null,vis);
 case 6:return choice(`按竖列数，每列${rows}个、共${cols}列。算式${rows}×${cols}中的${cols}表示什么？`,'有几列',['每列有几个','圆点的总个数'],`按每列看，第二个乘数表示有这样的几列。`,'factors','explain-second-factor',null,vis);
 case 7:return num(`把${rows}行、每行${cols}个圆点改成竖着数，总数仍是多少？`,total,`改变数法不会改变这批圆点的数量。`,'invariant','recount-array',expr('×',rows,cols),vis);
 case 8:return choice(`小岚按列数圆点。每列${rows}个，共${cols}列，下面哪一种记录符合她的数法？`,Array(cols).fill(rows).join('+'),[`${rows}+${cols}`,Array(cols+1).fill(rows).join('+')],`按列数时，相同加数是每列的${rows}，共有${cols}个。`,'array','column-addition',null,vis);
 default:return choice(`两名同学分别按行和按列数同一个方阵，算出的总数不同。先怎样检查？`,'检查有没有漏数、重数或读错行列',['认为数法不同，总数就一定不同','不看方阵，任选一个答案'],`同一批圆点的总数固定，应回到行列关系检查记录。`,'invariant','array-check',null,vis);
}}
function average(sharing,i,v){const per=2+(i+v)%4,count=2+(i+2*v)%3,total=per*count,first=sharing?'sharing':'grouping';switch(i){
 case 0:return choice(`把${total}枚棋子分成${count}份，下面哪种结果是平均分？`,`每份都是${per}枚`,[`一份${per-1}枚，另一份${per+1}枚`,'有的份多，有的份少'],`平均分最重要的特征是每份同样多。`,'equal','equal-definition',null,groups(count,per),1);
 case 1:return num(sharing?`${total}枚棋子平均分给${count}人，每人分几枚？`:`${total}枚棋子，每${per}枚分一组，可以分成几组？`,sharing?per:count,sharing?`轮流分给每个人，分完时每人都有${per}枚。`:`每次取出${per}枚，连续取${count}次正好分完。`,first,sharing?'sharing-count':'grouping-count',sharing?expr('÷',total,count):expr('÷',total,per),groups(count,per));
 case 2:return choice(sharing?`把${total}个果子平均分给${count}人，哪种分法能保证每人同样多？`:`按每组${per}枚分棋子时，哪种做法符合要求？`,sharing?'每轮给每人一样多，分到全部分完':`每次都取${per}枚成一组`,[sharing?'先让一个人拿很多，剩下的人随便拿':`第一组${per}枚，第二组${per+1}枚`,'不检查数量，放在一起就算分完'],`分的过程中要保持每份同样多。`,first,'fair-process');
 case 3:return num(sharing?`已经给${count}人每人分了1枚，还要再分一轮，每人再给1枚。两轮后每人有几枚？`:`已经分好2组，每组${per}枚。再分相同的1组后，共有几组？`,sharing?2:3,sharing?'每人每轮得到1枚，两轮就是2枚。':'原有2组，再加1组，共3组。',first,'process-tracking',sharing?expr('+',1,1):expr('+',2,1));
 case 4:return choice(`检查${total}枚棋子的分法时，应同时看哪两件事？`,'每份是否同样多，是否全部分完',['只看袋子的颜色和大小','只看最多的一份有多少'],`平均分不仅要每份一样多，还要符合题目要求并检查有没有剩下。`,'check','complete-and-equal');
 case 5:return choice(`两份各有${per}枚，另一份有${per+2}枚。这三份是平均分吗？`,'不是，因为每份数量不相同',['是，因为分成了三份','是，因为都装在袋子里'],`份数相同不能代替每份数量相同。`,'equal','unequal-counterexample');
 case 6:return num(sharing?`把${total}枚平均分成${count}份。每份${per}枚，合起来应有几枚？`:`每${per}枚一组，分成${count}组。检查总数时要合计几枚？`,total,`把所有份中的棋子合起来，应与原来的${total}枚一样多。`,'check','recombine-count',expr('×',per,count),groups(count,per));
 case 7:return choice(sharing?`题目要求“平均分成${count}份”。分的时候，哪个数量已经确定？`:`题目要求“每${per}枚一组”。分的时候，哪个数量已经确定？`,sharing?'要分成的份数':'每一份的数量',[sharing?'每份的数量':'最后分成的份数','棋子的颜色'],`先分清题目已经告诉的是份数还是每份数。`,first,'known-quantity');
 case 8:return choice(`分完后发现一份比其他份多2枚，应该怎样检查？`,'检查是否漏分或多分，重新使各份同样多',['直接把这份叫作平均分','只把袋子摆得整齐'],`平均分看数量是否相同，与外观摆放是否整齐无关。`,'check','repair-distribution');
 default:return choice(sharing?`为了把${total}枚平均分给${count}人，小宁逐人每次给1枚，小岚每人先给2枚再继续分。哪句话正确？`:`有人每次分出${per}枚，有人先数出两组再摆开。怎样判断结果是否符合要求？`,sharing?'方法可以不同，最终要每人一样多且全部分完':`检查是否每组${per}枚并且全部分完`,['只要动作快就一定正确','只要袋子一样大就不必数'],`可以采用不同操作方法，最后都要按平均分的要求检验。`,first,'different-methods');
}}
function operation(i,v){const a=3+(i+v)%3,b=2+(i+v)%3,total=a*b;switch(i){
 case 0:return choice(`每排${a}把椅子，有${b}排，求一共有多少把，选哪个算式？`,`${a}×${b}`,[`${a}+${b}`,`${a}-${b}`],`各排同样多，求几个相同数的和，用乘法。`,'operation','multiply-model',null,array(b,a));
 case 1:return choice(`书架上有${a}本故事书和${b}本科普书，求一共有多少本，应怎样列式？`,`${a}+${b}`,[`${a}×${b}`,`${a}-${b}`],`把两部分数量合起来，用加法。`,'operation','addition-model');
 case 2:return choice(`原有${a+b}盒彩泥，用掉${b}盒，求还剩多少盒，应列哪道算式？`,`${a+b}-${b}`,[`${a+b}+${b}`,`${a+b}×${b}`],`从原有数量中去掉用掉的部分，用减法。`,'operation','subtraction-model');
 case 3:return choice(`每盒彩笔${a}支，买了${b}盒，另外有${a+1}张彩纸。只求买了多少支彩笔，需要哪些信息？`,`${a}支和${b}盒`,[`${a+1}张和${b}盒`,`${a}支和${a+1}张`],`题目只问彩笔，彩纸张数不用参加这次计算。`,'information','select-needed-data');
 case 4:return choice(`有${b}盘饼干，每盘${a}块。选择乘法解决总数问题的原因是什么？`,'每盘同样多，要求几份合起来的总数',['看到两个数字就一定用乘法','物品只要能吃，就都用乘法'],`要根据数量关系选运算，不能只看物品或数字。`,'explain','why-multiply');
 case 5:return choice(`两组物品的数量分别是${a}和${b}，并没有说两组一样多。求合起来的数量，最直接的方法是什么？`,'用加法把两组数量合起来',['把两个数相乘','把较大的数重复写两次'],`这是两部分合并的问题，不是求相同数量的几份。`,'explain','addition-not-multiplication');
 case 6:return num(`每${v?'个盒子':'只盘子'}装${a}个，共${b}个这样的${v?'盒子':'盘子'}。总数是多少？`,total,`${a}×${b}=${total}，表示${b}个${a}相加。`,'operation','solve-one-step',expr('×',a,b),groups(b,a));
 case 7:return choice(`“还剩多少”这类问题，已知原有数量和拿走数量，通常先考虑哪种关系？`,'从原有数量中去掉拿走的部分',['把两种数量都重复几遍','把拿走数量算成原有数量'],`剩余、原有、拿走之间是去掉一部分的关系。`,'explain','why-subtract');
 case 8:return choice(`想求${b}排、每排${a}个的总数，下面哪句话有用？`,`每排${a}个，共${b}排`,['这些物品摆得很整齐','这些物品的颜色很漂亮'],`列式需要每份数和份数，不能只靠外观描述。`,'information','identify-sufficient-data');
 default:return choice(`小宁画了${b}个圈，每圈写${a}。这个记录最适合表示哪个问题？`,`${b}袋里每袋${a}枚，共多少枚`,[`${b}枚和${a}枚合起来多少枚`,`${a+b}枚拿走${b}枚还剩多少枚`],`每圈表示一份，每份写同一个数，表示几份同样多。`,'information','interpret-group-model',null,groups(b,a));
}}
function shopping(i,v){const price=2+(i+v)%5,count=2+(i+v*2)%5,total=price*count,product=v?'橡皮':'彩泥';switch(i){
 case 0:return num(`每块${product}${price}元，买${count}块一共多少元？`,total,`每块价钱相同，把${count}个${price}元合起来。`,'price','total-price',expr('×',price,count));
 case 1:return choice(`每本练习本${price}元，买${count}本。按“每本价钱×本数”列式应选哪一个？`,`${price}×${count}`,[`${price}+${count}`,`${price}-${count}`],`价格相同的物品，总价是每份价钱与份数的乘积。`,'model','price-expression');
 case 2:return choice(`一块橡皮${price}元，一盒彩笔${price+2}元。买${count}块橡皮，需要哪些信息？`,`橡皮${price}元和${count}块`,[`彩笔${price+2}元和${count}块`,`橡皮${price}元和彩笔${price+2}元`],`只计算橡皮的总价，不用彩笔价格。`,'information','irrelevant-price');
 case 3:return choice(`小岚用${price}+${count}计算${count}件、每件${price}元的总价。哪句解释合适？`,'应把相同的每件价钱重复相加',['两种数量都表示价钱，可以直接相加','物品名字不同就不能用乘法'],`一个数是价钱，一个数是件数，不能直接把它们相加当总价。`,'model','unit-reasoning');
 case 4:return num(`价目记录写着：每盒彩泥${price}元。买${count}盒的总价是多少元？`,total,`每盒${price}元，${count}盒合计${price*count}元。`,'price','price-table',expr('×',price,count),table(['物品','每件价钱'],[['彩泥',`${price}元`],['贴纸',`${price+1}元`]]));
 case 5:return choice(`要计算买${count}支同样的笔共要多少钱，还需要知道什么？`,'每支笔的价钱',['笔盒的颜色','商店离家有多远'],`件数已经知道，还要知道每件价钱。`,'information','missing-unit-price');
 case 6:return choice(`把买${count}件、每件${price}元的总价用加法记录，哪一种正确？`,Array(count).fill(price).join('+'),[`${price}+${count}`,Array(count+1).fill(price).join('+')],`有几件物品，就有几个相同的每件价钱相加。`,'model','repeated-price');
 case 7:return num(`${count}个同款小本子，每个${price}元。店员收款${total}元是否对应正确？应付金额是多少元？`,total,`按同一单价重复${count}次，共${price}×${count}=${total}元。`,'price','check-total',expr('×',price,count));
 case 8:return choice(`购物记录中“每件${price}元”表示什么？`,'买一件要付的价钱',['一共买了多少件','所有商品合起来的总价'],`先分清每件价钱和件数，才能求总价。`,'information','meaning-of-price');
 default:return choice(`同样的商品买了${count}件。哪种情况能直接用同一个价钱乘件数求总价？`,'每件都是相同价钱',['每件价钱各不相同，又没有给出各件价格','只知道颜色，不知道价钱'],`同一单价重复若干次，才能用这一单价乘件数。`,'model','same-price-condition');
}}
function combined(i,v){const per=2+(i+v)%4,count=2+(i+v)%3,extra=1+(i+v)%2,total=per*count,minus=i%2===1,n=minus?total-extra:total+extra;switch(i){
 case 0:return choice(`有${count}整盒，每盒${per}个，另外散放${extra}个。求总数应选哪种列式？`,`${per}×${count}+${extra}`,[`${per}+${count}+${extra}`,`${per}×${count}-${extra}`],`先算整盒的相同部分，再加上散放的个数。`,'model','extra-part');
 case 1:return choice(`原计划摆${count}排、每排${per}个，现在有一排少${extra}个。求实际总数，应选哪种列式？`,`${per}×${count}-${extra}`,[`${per}×${count}+${extra}`,`${per}+${count}-${extra}`],`先按完整的相同份数计算，再去掉少的部分。`,'model','missing-part');
 case 2:return choice(`计算${per}×${count}+${extra}时，应该先算哪一步？`,`${per}×${count}`,[`${count}+${extra}`,'两步不分先后，随便算'],`乘法先计算相同的部分，再把多出的数量加进去。`,'sequence','operation-order');
 case 3:return num(`${per}×${count}－${extra}=（ ）。`,n,`先算${per}×${count}=${total}，再算${total}-${extra}=${n}。`,'sequence','multiply-then-subtract',expr('-',expr('×',per,count),extra));
 case 4:return choice(`有${count}组每组${per}枚，另有${extra}枚。小宁直接算(${per}+${count})+${extra}，问题在哪里？`,'没有先求相同各组的总数',['不应该数散放的物品','加法算式里不能出现三个数'],`每组数和组数不能直接相加，应先求几组同样多的数量。`,'methods','compare-reasoning');
 case 5:return choice(`摆成${count}排、每排${per}个，但最后一排少1个。哪种思路可以求总数？`,'先按完整方阵求总数，再减1',['先求完整方阵，再加1','只数排数，不看每排个数'],`补齐再去掉多算的部分，是一种合理的方法。`,'methods','complete-and-remove');
 case 6:return num(`同样多的${count}堆，每堆${per}枚，又添了${extra}枚。合计多少枚？`,total+extra,`相同部分有${total}枚，再添${extra}枚。`,'model','count-with-extra',expr('+',expr('×',per,count),extra),groups(count,per));
 case 7:return choice(`有人把${per}×${count}－1先算成${per}×(${count}－1)。这两种记录所表示的意思怎样？`,'前者少1个，后者少了一整份',['都是少1个，意思完全一样','只要乘号一样，结果一定一样'],`减去一个物品与减去一整份不同。`,'sequence','one-item-vs-one-group');
 case 8:return num(`先算出${count}组每组${per}个，再加上2个，结果是多少？`,total+2,`先求几组同样多的数量，再加散放的2个。`,'sequence','multiply-then-add',expr('+',expr('×',per,count),2));
 default:return choice(`求不完全相同的几排物品总数，下面哪句话正确？`,'可以先找相同部分，再处理多出或少去的部分',['只要排数相同，每排数量就可以忽略','有一排不同就无法计算总数'],`乘加和乘减可以表示相同部分与不相同部分的合并。`,'methods','choose-method');
}}
export function coreItem(order,i,v=0){
 if(order===4)return multiplicationIntro(i,v);if(order===5)return arrays(i,v);
 if([6,7,9,30,31,32].includes(order))return mul(({6:5,7:2+i%3,9:6,30:7,31:8,32:9})[order],i,v);
 if(order===8)return combined(i,v);if(order===10)return operation(i,v);if(order===11)return shopping(i,v);
 if(order===13||order===14)return average(order===14,i,v);
 if([17,18,19,33,34].includes(order))return div(order<30?6:order===33?8:9,i,v,order===33?'78':order===34?9:null);
 return null;
}
export {choice,num,expr,calc,array,groups,table,ruler,map,compass,saying};
