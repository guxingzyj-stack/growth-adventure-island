import{choice,num,expr,table}from'./aligned-math-items.mjs';
const remProof=(t,d)=>({op:'divrem',a:t,b:d});
export function remainderItem(order,i,v){const d=3+(i+v)%4,q=2+(i+2*v)%4,r=1+(i+v)%(d-1),t=d*q+r,notation=`${t}÷${d}=${q}……${r}`,visual={kind:'division',dividend:t,divisor:d,quotient:q,remainder:r};
 if(order===5)switch(i){
 case 0:return num(`${t}枚棋子，每${d}枚装一袋，能装满几袋？`,q,'先按每袋数量分组，剩余不足一整袋。','meaning','full-groups',{op:'floor',a:t,b:d});
 case 1:return num(`${t}根彩棒，每${d}根捆一捆，捆完完整的捆后剩几根？`,r,'不足再捆一整捆的部分是剩余。','meaning','remaining-objects',{op:'%',a:t,b:d});
 case 2:return choice(`${t}个小球，每${d}个一组，分成${q}组还剩${r}个。哪道算式表示这个过程？`,notation,[`${t}÷${d}=${r}……${q}`,`${t}÷${q}=${d}……${r}`,`${t}×${d}=${q}……${r}`],'商对应完整的组数，余数对应没有分入整组的个数。','notation','write-remainder-equation',{...remProof(t,d),format:'equation'});
 case 3:return choice(`${notation}。在每袋${d}枚的分装问题中，商${q}表示什么？`,`${q}袋`,[`${q}枚剩余棋子`,`${q}枚装在每袋里`],'商表示完整分成的份数。','parts','meaning-of-quotient');
 case 4:return choice(`${notation}。余数${r}表示什么？`,`${r}枚还不够再装一袋`,[`${r}个完整袋子`,`${r}枚是原来的总数`],'余数的单位与原来被分的物品相同。','parts','meaning-of-remainder');
 case 5:return choice(`算式${notation}应怎样读？`,`${t}除以${d}等于${q}余${r}`,[`${d}除以${t}等于${q}余${r}`,`${t}乘${d}等于${q}余${r}`],'先读被除数，再读除数，最后读商和余数。','notation','read-remainder-equation');
 case 6:return choice(`用${d*q}根棒，每${d}根一捆正好分完；改用${t}根会怎样？`,`${q}捆还剩${r}根`,[`${q+1}捆且没有剩余`,`${q+1}捆还剩${r}根`],'在原来完整的捆之外，多出的部分不足一捆。','meaning','connect-exact-and-leftover',{...remProof(t,d),format:'bundles'});
 case 7:return choice(`${t}张卡片每${d}张装一袋，怎样完整记录结果？`,`${q}袋，余${r}张`,[`${q}张，余${r}袋`,`${q+r}袋，不必记录剩余`],'完整组和剩余的单位不同，应分别记录。','notation','record-quotient-and-unit');
 case 8:return choice(`${notation}。每${d}枚棋子一组，算式中的除数${d}指什么？`,'每组规定的枚数',['已经分成的组数','剩下的枚数'],'除数与本题每组的数量相对应。','parts','meaning-of-divisor');
 default:return choice('分物后，把商和余数交换来记录，通常可以吗？','不可以，它们表示的数量不同',['可以，只要数字都写上','可以，只要余数写在前面'],'先弄清整组数量和剩余物品的不同意义。','parts','distinguish-quotient-remainder');
 }
 if(order===6)switch(i){
 case 0:return num(`除数是${d}，余数最大可以是几？`,d-1,'余数必须比除数小。','bound','largest-remainder',expr('-',d,1));
 case 1:return choice(`除数为${d}时，哪种结果不符合余数的要求？`,`余数为${d}`,[`余数为${d-1}`,`余数为1`],'若余数等于除数，还能再分成一份，不算分完。','bound','invalid-equal-remainder');
 case 2:return choice(`分${t}枚，每袋${d}枚。有人记录${q-1}袋余${r+d}枚，怎样改正？`,`${q}袋余${r}枚`,[`${q-1}袋余${r+d}枚已经分完`,`${q+1}袋余${r}枚`],'剩余还能分出一整袋，应继续分。','check','normalize-large-remainder',{...remProof(t,d),format:'bags'});
 case 3:return choice(`检验${notation}，应检查哪两个条件？`,`${d}×${q}+${r}=${t}，且${r}<${d}`,[`只要${r}小于${t}即可`,`只要${q}小于${t}即可`],'既检查总数还原，也检查余数小于除数。','check','verify-two-conditions');
 case 4:return choice(`${d*q}个珠子每${d}个一组正好分完，说明什么？`,'整除是没有剩余的情况',['每次分物一定有剩余','余数一定等于除数'],'没有剩余时是已学过的整除。','connection','division-without-remainder');
 case 5:return num(`${d*q}个球分组正好分完，再多1个，每组仍放${d}个，剩几个？`,1,'原来的完整组不变，多出的1个不足一组。','connection','one-more-than-exact',{op:'%',a:d*q+1,b:d});
 case 6:return choice(`每组${d}枚，剩${d+1}枚就停止分组，合理吗？`,'不合理，还能再分一整组',['合理，只看已经分了几组','合理，剩多少都行'],'能继续分成整组时，应继续分。','bound','why-bound-is-needed');
 case 7:return choice(`余数为${r}，可能的除数是哪一个？`,String(r+1),[String(r),'0'],'除数必须大于余数。','bound','infer-possible-divisor');
 case 8:return choice(`总数不变，分组恰好分完与有剩余的情况，有什么共同点？`,'都按相同的每份数进行分组',['商和余数必须相等','剩余都可以超过每份数'],'平均分的原则相同，区别在于是否正好分完。','connection','compare-division-cases');
 default:return num(`用商${q}、除数${d}、余数${r}核对，总数应为多少？`,t,'总数等于除数乘商再加余数。','check','restore-total',expr('+',expr('×',d,q),r));
 }
 if(order===7)switch(i){
 case 0:return choice(`计算${t}÷${d}的竖式，${t}是什么数？`,'被除数',['除数','商'],'被分的总数叫被除数。','parts','identify-dividend',null,visual);
 case 1:return num(`在${t}÷${d}的竖式中，商为${q}，已分掉的数量是多少？`,d*q,'商乘除数得到已经分成整份的数量。','parts','meaning-of-product',expr('×',d,q),visual);
 case 2:return choice(`竖式最后相减得到${r}，它表示什么？`,'余数',['除数','商'],'总数减去已分掉的数量，得到剩余。','parts','identify-final-difference',null,visual);
 case 3:return choice(`计算${t}÷${d}，正确的商和余数是哪组？`,`${q}余${r}`,[`${q+1}余${r}`,`${q}余${r+1}`],'先求完整份数，再算剩余，并检查余数。','calculate','calculate-division',remProof(t,d),{kind:'division',dividend:t,divisor:d,hideResult:true});
 case 4:return choice('除法竖式算出商后，下一步需要做什么？','商乘除数，求已分掉的数量',['直接把商加到被除数上','不再计算，随便写余数'],'竖式要把分物过程表示完整。','steps','multiply-after-quotient');
 case 5:return choice(`已分掉${d*q}个，总数${t}个，竖式的减法应怎样列？`,`${t}-${d*q}`,[`${d*q}-${t}`,`${t}+${d*q}`],'总数减去完整份的总数量。','steps','subtract-used-amount');
 case 6:return num(`竖式中总数${t}减去已分掉的${d*q}，最后得到多少？`,r,'相减得到余数。','calculate','calculate-remainder',expr('-',t,d*q));
 case 7:return choice(`竖式中的商写为${q+1}，乘除数后已经超过${t}，应该怎样？`,'把商调小后重新计算',['写一个负余数就行','把被除数改大'],'完整份数不能使用超过总数的物品。','steps','repair-vertical-work');
 case 8:return num(`按竖式结果商${q}、除数${d}、余数${r}，核对被除数是多少？`,t,'把整份数量和余数合起来。','calculate','verify-vertical-result',expr('+',expr('×',d,q),r));
 default:return choice('两位数除以一位数，得到一位数的商，商应写在哪里？','被除数的个位上方',['被除数的十位上方','除数的左边'],'商的位置要与位值对齐。','steps','align-quotient');
 }
 if(order===8)switch(i){
 case 0:return num(`计算${t}÷${d}，想${d}与几相乘最接近${t}且不超过它？`,q,'先用口诀试商，完整份数的乘积不能超过总数。','estimate','choose-quotient',{op:'floor',a:t,b:d});
 case 1:return choice(`试商${q+1}，得到${d}×${q+1}=${d*(q+1)}，超过${t}，该怎样调整？`,'把商调小',['把商调大','把余数改成负数'],'乘积过大说明分出了过多的份。','adjust','quotient-too-large');
 case 2:return choice(`试商${q-1}，剩下${r+d}，已经不少于除数${d}，该怎样调整？`,'把商调大',['把商调小','保持不变直接结束'],'还能继续分出一份，说明商偏小。','adjust','quotient-too-small');
 case 3:return choice(`试商时应选${d}×${q}还是${d}×${q+1}？总数是${t}。`,`${d}×${q}`,[`${d}×${q+1}`,'两者都不必比较'],'取不超过总数且最接近它的整份数量。','estimate','compare-neighbor-products');
 case 4:return num(`${t}÷${d}试商后，余数应该是多少？`,r,'用总数减去商乘除数。','check','compute-trial-remainder',{op:'%',a:t,b:d});
 case 5:return choice(`商${q}、余数${r}时，哪道计算可核对总数？`,`${d}×${q}+${r}`,[`${d}+${q}+${r}`,`${d}×${q}-${r}`],'除数乘商再加余数应回到被除数。','check','check-trial-product');
 case 6:return choice('用乘法口诀试商时，“最接近”还必须满足什么？','乘积不超过被除数',['乘积必须超过被除数','不需要考虑余数'],'只接近但超过总数，不能表示完整分组。','estimate','not-exceed-rule');
 case 7:return choice(`余数恰好等于除数${d}时，原来的商应该怎样改？`,'增加1',['减少1','不变'],'剩余恰好还能分出一整份。','adjust','equal-remainder-adjustment');
 case 8:return choice(`有人用${t}÷${d}算出${q}余${r+1}，怎样发现问题？`,`乘回再加余数得到${t+1}，与总数不符`,['因为商一定不能为'+q,'只要余数小于除数，就永远正确'],'余数满足大小要求还不够，总数也要还原。','check','wrong-total-despite-small-remainder');
 default:return choice(`为什么${t}÷${d}不能再多分一份？`,`剩下${r}个，不足${d}个`,[`因为${q}比${d}小`,'因为口诀只能用一次'],'用剩余不足一份解释最终商的确定。','estimate','justify-final-quotient');
 }
 if(order===9)switch(i){
 case 0:return num(`${t}人乘车，每车最多坐${d}人，至少要几车才能全部坐下？`,q+1,'有剩余的人仍需要一辆车，不能丢下。','roundup','transport-everyone',{op:'ceil',a:t,b:d});
 case 1:return num(`有${t}元，每本本子${d}元，最多买几本？`,q,'剩下的钱不足买一整本，不能多算一本。','discard','whole-items-with-budget',{op:'floor',a:t,b:d});
 case 2:return choice(`同样是${notation}，求至少几车把人全部送走，应该怎样用结果？`,`${q+1}车`,[`${q}车`,`${q+2}车`],'结合实际情境，剩余人数也必须安排车辆。','interpret','explain-round-up');
 case 3:return num(`${d*q}件物品，每箱装${d}件，至少需要几箱？`,q,'正好装完，没有剩余，不再增加一箱。','roundup','exact-fit-no-extra',{op:'ceil',a:d*q,b:d});
 case 4:return num(`${t}个小球每盒最多放${d}个，至少准备几盒？`,q+1,'剩余小球也需要容器。','roundup','containers-for-all',{op:'ceil',a:t,b:d});
 case 5:return num(`${t}根小棒，每${d}根做一个完整模型，最多做几个？`,q,'只统计完整模型，余下的小棒不够再做一个。','discard','complete-models',{op:'floor',a:t,b:d});
 case 6:return choice(`买每件${d}元的物品，钱不够再买一件时，剩下的钱表示什么？`,'余钱，不算一件完整物品',['必须再加一件','余钱的数就是购买件数'],'区分余钱和完整购买件数的单位。','interpret','interpret-money-remainder');
 case 7:return choice('哪些问题通常需要在有余数时把商增加1？','把所有物品装进容量固定的盒子',['只能购买完整商品且不能超预算','只统计已经做好的完整模型'],'是否必须容纳全部对象决定怎样处理余数。','interpret','select-round-up-context');
 case 8:return choice(`把${t}人每${d}人一组，只统计满员组数，不把不足的一组算入，结果是？`,`${q}组`,[`${q+1}组`,`${q+2}组`],'题目只统计满员组，不应把不足一组算成满员。','discard','explicit-full-groups');
 default:return choice('有余数的实际问题，是不是都要把商增加1？','不是，要看问题是否需要容纳全部对象',['是，所有余数都要变成1','不是，所有余数都可以不管'],'解释结果时要结合所求数量，而不是机械加一。','interpret','rounding-depends-on-context');
 }
 if(order===10){const colors=['红','蓝','黄','绿'].slice(0,2+v),period=colors.length,n=period*3+(i%period),color=colors[(n-1)%period],pattern=colors.join('、');switch(i){
 case 0:return choice(`彩旗按${pattern}不断重复，最小的一组包含什么？`,pattern,['只有红色','前后顺序可以任意交换'],'找出按原顺序不断重复的最小一组。','cycle','identify-repeating-unit');
 case 1:return choice(`从第1面开始按${pattern}重复，第${n}面是什么颜色？`,color,colors.filter(c=>c!==color).concat('紫').slice(0,2),'用位置除以每组数量，余数对应组内位置。','position','nth-color',{op:'cycle',items:colors,n});
 case 2:return choice(`按${pattern}重复，第${period*4}面正好是第4组的最后一面，是什么颜色？`,colors.at(-1),colors.slice(0,-1).concat('紫').slice(0,2),'整除时在每组最后一个位置，不能当成第一个。','position','zero-remainder-boundary',{op:'cycle',items:colors,n:period*4});
 case 3:return num(`按${pattern}不断重复，每组有几面彩旗？`,period,'先确定最小重复组，再进行除法定位。','cycle','count-period',{op:'constant',value:period});
 case 4:return choice('解决周期排列题，除法算式的余数为0表示什么？','这一项是完整一组的最后一项',['排列中没有这一项','这一项一定是第一项'],'序号从1开始，整除落在组末。','check','interpret-zero-remainder');
 case 5:return choice(`每${period}面颜色重复一次，第${n}面与第${n+period}面颜色怎样？`,'相同',['一定不同','无法根据周期判断'],'相隔一个完整周期的项在组内位置相同。','check','one-period-apart');
 case 6:return choice('定位重复图案中的某一项，应该先做什么？','确定重复的一组及组内顺序',['只看排列一共有多少行','随便选择一个除数'],'周期长度和顺序是定位的依据。','cycle','choose-divisor-for-cycle');
 case 7:return choice(`排列每组${period}个，第${period*2+1}个除以${period}余1，它是组内第几个？`,'第1个',['最后1个','第0个'],'非零余数直接对应从1开始的组内位置。','position','nonzero-remainder-position');
 case 8:return choice('周期题算出商为3、余数为1，为什么不能直接说“第3种颜色”？','商表示完整组数，余数才帮助定位组内位置',['因为商总是错误的','因为不能用除法'],'要区分完整组数与组内位置。','check','reject-quotient-as-position');
 default:return choice(`按${pattern}重复，要检查第${n}面，可以怎样核对？`,'按组标出序号，再数到所求位置',['删掉前面的彩旗再重新编号','把颜色顺序反过来'],'核对时保持起点、顺序和周期不变。','check','verify-cycle-by-grouping');
 }}
 // Review applies three different models; it does not ask only repeated division facts.
 if(i===0)return choice('整理有余数的除法知识，哪组联系正确？','分组过程、除法算式、商和余数的意义',['只列题号，不看数量关系','把商和余数当成同一种数量'],'把不同表示联系起来整理。','organize','organize-remainder-knowledge');
 if(i===1)return choice('把“余数小于除数”加入复习图，最合适关联到什么？','分完后不足再分一整份',['所有余数都等于1','所有结果都要进一'],'用分物道理解释运算条件。','organize','connect-rule-to-reason');
 if(i===2||i===6){const p=remainderItem(7,i===2?3:8,v);p.cap='calculate';p.form='review-'+p.form;return p;}
 if([3,4,7].includes(i)){const p=remainderItem(9,i===3?0:i===4?1:9,v);p.cap='apply';p.form='review-'+p.form;return p;}
 if(i===5)return choice(`检验${notation}，哪项不能省略？`,'既还原被除数，又检查余数小于除数',['只检查字写得是否整齐','只比较商与余数谁大'],'复习时把算理和检验方法关联起来。','calculate','review-check-division');
 if(i===8)return choice('把周期问题和装盒问题放在一起复习，应怎样整理？','列出余数在不同情境中的含义',['所有问题都用商加1','只记相同数字，不看所问数量'],'同样的除法结果在不同问题中有不同用法。','organize','compare-remainder-applications');
 return choice('复习中出现错误，哪种做法有帮助？','回到分物或画图，说明错误发生在哪一步',['只把错题答案背下来','把余数随便改小就结束'],'从数量关系和检验方法解释错误。','organize','reflect-on-division-error');
}
