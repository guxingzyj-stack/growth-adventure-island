import{choice,num,expr,table,groups}from'./aligned-math-items.mjs';
export function ratioItem(order,i,v){const a=3+(i+v)%4,b=3+(2*i+v)%4,t=a*b,vis=table(['物品','数量'],[['红珠',a],['蓝珠',t]]);
 if(order===12)switch(i){
 case 0:return choice(`红珠${a}颗，蓝珠${t}颗。说蓝珠是红珠的${b}倍，是把哪个数量看作一份？`,`${a}颗红珠`,[`${t}颗蓝珠`,`${a+t}颗全部珠子`],'比较的标准量看作一份。','unit','identify-reference',null,vis);
 case 1:return num(`${t}颗蓝珠，每${a}颗圈成一份，能圈几份？`,b,'有几个与标准量相同的份，就是它的几倍。','multiple','count-standard-groups',expr('÷',t,a),groups(b,a));
 case 2:return choice(`蓝珠的数量是${a}颗红珠的${b}倍，蓝珠可怎样表示？`,`${b}份，每份${a}颗`,[`${a}份，每份${a}颗`,`${b}颗加上${a}颗`],'倍的关系对应几个相同的标准量。','multiple','represent-multiple');
 case 3:return choice(`每组${a}枚，共${b}组，求总数用什么算式？`,`${a}×${b}`,[`${a}+${b}`,`${a}÷${b}`],'一份数乘份数得到总数。','model','one-part-times-count');
 case 4:return choice(`红珠和蓝珠分别是${a}颗与${t}颗。比较蓝珠是红珠的几倍，标准量是什么？`,'红珠的颗数',['蓝珠的颗数','两种珠子的总颗数'],'“是红珠的几倍”以红珠为比较标准。','unit','read-reference-in-language');
 case 5:return choice(`蓝珠是红珠的${b}倍，它说的是哪种关系？`,`${b}个同样多的红珠数量`,[`比红珠多${b}颗`,`两种珠子共${b}颗`],'倍表示相同数量的份数，不是直接相差几颗。','multiple','multiple-vs-difference');
 case 6:return choice(`总数${t}颗，分为${b}个相同的组，求每组几颗，用什么？`,`${t}÷${b}`,[`${t}×${b}`,`${t}+${b}`],'总数除以相同的份数，得到每份数。','model','total-divided-by-parts');
 case 7:return choice('改变作为一份的标准量后，还能直接沿用原来的倍数吗？','不能，要重新按新的标准量比较',['能，倍数与标准量无关','能，只看物品名称'],'倍数取决于用哪个数量作为一份。','unit','reference-matters');
 case 8:return choice(`图示把${t}个物体圈成${b}份，每份${a}个。怎样说明总数与一份数的关系？`,`总数包含${b}个${a}`,['总数只比一份数多1',`总数总是${a+b}`],'用几个几解释倍的含义。','multiple','explain-equal-group-model',null,groups(b,a));
 default:return choice(`已知总数${t}和每份数${a}，求份数，用什么算式？`,`${t}÷${a}`,[`${t}+${a}`,`${t}×${a}`],'求总数里包含几个每份数，用除法。','model','total-divided-by-unit');
 }
 if(order===13)switch(i){
 case 0:return choice(`红花${a}朵，黄花${t}朵。求黄花是红花的几倍，应列什么算式？`,`${t}÷${a}`,[`${t}×${a}`,`${t}-${a}`],'求较多数量里面有几个标准量。','model','choose-quotient-for-multiple');
 case 1:return num(`红花${a}朵，黄花${t}朵。黄花是红花的几倍？`,b,'把黄花按每份红花的数量分组。','model','calculate-multiple',expr('÷',t,a),table(['花','朵数'],[['红花',a],['黄花',t]]));
 case 2:return choice(`黄花是红花的几倍，这个问题中除数应该对应什么？`,'红花的数量',['黄花的数量','两种花的总数量'],'除数是作为一份的标准量。','unit','select-standard-divisor');
 case 3:return choice(`说${t}是${a}的${b}倍，哪句乘法可核对？`,`${a}×${b}=${t}`,[`${a}+${b}=${t}`,`${a}×${t}=${b}`],'标准量乘倍数应回到被比较的数量。','check','check-multiple-by-product');
 case 4:return choice(`蓝珠${t}颗、红珠${a}颗，题目问蓝珠是红珠的几倍。应把蓝珠按多少颗一组圈？`,`${a}颗`,[`${t}颗`,`${a+t}颗`],'每组与红珠同样多。','unit','group-by-reference');
 case 5:return choice(`有人用${t}-${a}求黄花是红花的几倍，这样对吗？`,'不对，减法求的是相差数量',['对，所有比较都用减法','对，只要计算结果是整数'],'相差几朵与是几倍属于不同的比较。','check','reject-subtraction-for-ratio');
 case 6:return choice(`画图求${t}是${a}的几倍，正确思路是什么？`,`每${a}个圈一组，数共有几组`,[`把所有物体合起来加${a}`,`只数有${t}个，不考虑${a}`],'把求倍数转化成求包含几份。','model','diagram-to-division');
 case 7:return choice(`“小本子数量是大本子的几倍”中，哪项是标准量？`,'大本子数量',['小本子数量','所有本子数量'],'“谁的几倍”中的“谁”提供比较标准。','unit','identify-standard-from-sentence');
 case 8:return num(`每份标准量${a}个，${t}个共能分几份？`,b,'按标准量分组，份数就是倍数。','model','group-count-as-multiple',expr('÷',t,a));
 default:return choice(`得出倍数${b}后，为什么不把它解释成“相差${b}颗”？`,'倍数表示份数关系，相差数量要另作比较',['所有数字都没有意义','倍数总是带长度单位'],'根据数量关系解释结果。','check','interpret-ratio-result');
 }
 if(order===14)switch(i){
 case 0:return choice(`红球${a}个，蓝球是红球的${b}倍。求蓝球，用哪道算式？`,`${a}×${b}`,[`${a}+${b}`,`${a}÷${b}`],'求几个相同数量的总和用乘法。','model','choose-product-for-multiple');
 case 1:return num(`一本书有${a}张插图，另一本是它的${b}倍。另一本有几张插图？`,t,'一份数乘份数得到所求数量。','calculate','find-compared-amount',expr('×',a,b),groups(b,a));
 case 2:return choice(`小禾有${a}张卡片，小雨是她的${b}倍。哪种图示数量关系正确？`,`小雨有${b}份，每份${a}张`,[`小雨有${a}份，每份${a}张`,`小雨只比小禾多${b}张`],'把倍数看成相同标准量的份数。','model','represent-known-multiple');
 case 3:return choice(`算出蓝球${t}个后，怎样核对它是${a}个红球的${b}倍？`,`用${t}÷${a}看是否等于${b}`,[`看${t}是否大于${b}就够了`,`把${a}、${b}随意相加`],'把求得数量按标准量分组检查份数。','check','verify-product-with-division');
 case 4:return num(`每一份${a}枚，共有${b}份，总数是多少枚？`,t,'多个相同份数用乘法合计。','calculate','equal-part-total',expr('×',a,b));
 case 5:return choice(`求${a}的${b}倍，写成${a}+${b}为什么不合适？`,`${b}表示有几份，不是再添${b}个`,['因为加法从来不能用','因为倍数总是减法关系'],'把份数和直接增加的个数区分开。','check','reject-addition-for-multiple');
 case 6:return choice(`一份有${a}个，画${b}个同样长的部分表示另一个数量，所求是什么？`,'另一个数量的总数',['每份原来多少个','两个数量相差几倍'],'图示中的每段代表相同的一份。','model','read-equal-segments');
 case 7:return num(`原有${a}面旗，新做旗的数量是原有的${b}倍。只求新做旗的数量，是几面？`,t,'只求新做的数量，不再把原有数量加上。','calculate','read-target-not-combined-total',expr('×',a,b));
 case 8:return choice('求一个数的几倍是多少，解答时应先确定什么？','一份数是多少、共有几份',['先猜一个较大的数','先把所有数字都加起来'],'先明确标准量和倍数再列式。','model','identify-product-conditions');
 default:return choice(`某答案把${a}的${b}倍写成${a+b}，怎样检查发现错误？`,`按${b}个${a}合起来核对`,['只看字写得是否整齐','只要答案比两个数都大就正确'],'回到相同份数的意义进行检验。','check','check-by-repeated-addition');
 }
 if(order===15)switch(i){
 case 0:return choice(`蓝球${t}个，是红球的${b}倍。要求红球，未知的是哪种数量？`,'一份的标准量',['蓝球总数','倍数'],'已知几份合计，要求其中一份。','unit','unknown-reference');
 case 1:return choice(`蓝球${t}个，是红球的${b}倍。求红球应列什么算式？`,`${t}÷${b}`,[`${t}×${b}`,`${t}-${b}`],'把总数平均分成倍数所表示的份数。','model','choose-division-for-reference');
 case 2:return num(`一段长纸条${t}厘米，是短纸条的${b}倍。短纸条长几厘米？`,a,'已知几份是多少，平均分后求一份。','model','calculate-reference',expr('÷',t,b));
 case 3:return choice(`算出红球${a}个，怎样核对蓝球${t}个是它的${b}倍？`,`${a}×${b}应等于${t}`,[`${a}+${b}应等于${t}`,`${t}+${b}应等于${a}`],'把一份数乘倍数还原总数。','check','verify-reference');
 case 4:return choice(`总数${t}代表${b}份相同数量，线段图中一份未知。应把总数怎样分？`,`平均分成${b}份`,[`平均分成${t}份`,`任意分成${b}份，不要求一样`],'每份都代表同一个标准量，必须同样多。','unit','equal-reference-parts');
 case 5:return choice(`把${t}÷${b}写成${t}×${b}求一份，会怎样？`,'把已有几份再次扩大，偏离所求一份',['两式含义相同','会直接得到正确的一份量'],'根据所求是一份还是总数来选择运算。','check','reject-multiplication-for-one-part');
 case 6:return num(`几份相同的珠子共${t}颗，图中标明${b}份。一份几颗？`,a,'总数除以份数求每份数。','model','diagram-to-reference',expr('÷',t,b));
 case 7:return choice(`“甲是乙的${b}倍，甲有${t}个，乙有几个”中，谁被看作一份？`,'乙',['甲','甲乙合计'],'乙是比较的标准量。','unit','reference-unknown-in-language');
 case 8:return choice(`已知${b}倍的量是${t}，求一份量，需要哪些已知条件？`,'几倍的量和倍数',['物品的颜色和名字','只需总量，完全不必知道几倍'],'一份量由总量和份数共同确定。','unit','needed-conditions-for-reference');
 default:return choice(`求得一份量后，哪种方法可以同时检查算式和情境？`,'把一份重复倍数所示的次数，核对原总量',['把倍数改成想要的数','只看结果是否小于100'],'用原来的数量关系验证结果。','check','substitute-into-original-relation');
 }
 if(order===16)switch(i){
 case 0:return choice(`甲有${a}张，乙是甲的${b}倍，丙比乙多2张。第二问求丙，先需要算出什么？`,'乙有多少张',['甲乙名字的笔画','只需要知道丙的颜色'],'乙的数量是解决第二问的必要中间量。','dependency','identify-intermediate');
 case 1:return num(`甲有${a}张，乙是甲的${b}倍。第一问求乙，第二问求比乙多2张的丙。只答第二问：丙有几张？`,t+2,'先乘法求乙，再把乙的数量加2。','calculate','multiply-then-add',expr('+',expr('×',a,b),2));
 case 2:return choice(`甲${a}个，乙是甲的${b}倍，丙是乙的2倍。图中丙的每一份应对应谁的数量？`,'乙的数量',['甲的名字','甲乙的差'],'第二层倍数关系以乙的完整数量为一份。','explain','reference-changes-between-questions');
 case 3:return num(`红旗${a}面，蓝旗是红旗的${b}倍。先求蓝旗，再求红、蓝合计。第二问合计多少面？`,t+a,'第二问合计要使用第一问算出的蓝旗数量。','calculate','multiply-then-total',expr('+',expr('×',a,b),a));
 case 4:return choice(`题目第一问求蓝花数量，第二问求蓝花是绿花的几倍。为何不能跳过第一问？`,'蓝花数量是第二问所需的已知条件',['所有题都必须写两问','第二问与蓝花无关'],'理解两问共享的中间数量。','dependency','why-first-result-needed');
 case 5:return choice('解释连续两问的解法，哪种说法完整？','先说明第一步求什么，再说明结果如何用于第二步',['只报最后一个数字','把两道算式随便调换顺序'],'按数量关系说明两问的衔接。','explain','explain-two-step-work');
 case 6:return num(`小禾${a}枚，小雨是小禾的${b}倍，小林是小雨的2倍。第一问求小雨，第二问小林有几枚？`,t*2,'先算小雨的数量，再把这个数量乘2。','calculate','multiply-then-multiply',expr('×',expr('×',a,b),2));
 case 7:return choice(`第一问得到${t}张，第二问需要把这些卡片每2张一组。第二步用哪一个数作为总数？`,String(t),[String(a),String(b)],'第二步的总数来自第一步的结果。','dependency','carry-forward-result');
 case 8:return choice('画连续两问的示意图，怎样表现两问之间的关联？','清楚标出第一问结果在第二问中的位置',['把两个图完全分开且不写数量','只画装饰图案'],'图示要能看出中间量被继续使用。','explain','link-two-diagrams');
 default:return choice('把第一问算错的结果直接用于第二问，即使第二步计算正确，最后结果一定可靠吗？','不可靠，还需回查第一问',['可靠，最后一步对就行','可靠，两问没有关系'],'前一步是后一步的条件，应逐步检查。','dependency','propagation-of-error');
 }
 if(order===17)switch(i){
 case 0:return choice(`已知${b}袋珠子，每袋${a}颗，可以直接解决哪个问题？`,'一共有多少颗',['每颗珠子多少钱','珠子哪天买的'],'从已知数量关系提出可解的问题。','question','ask-solvable-total');
 case 1:return choice(`已知共有${t}颗，要问平均每袋几颗，还必须补充什么？`,'平均分成几袋',['珠子什么颜色','袋子上的图案'],'求一份数还需要份数。','condition','supply-number-of-parts');
 case 2:return choice(`已知红珠${a}颗，要问蓝珠是红珠的几倍，还必须知道什么？`,'蓝珠有多少颗',['珠子是谁送的','盒子的颜色'],'求两个量的倍数关系，需要两个量。','condition','supply-compared-quantity');
 case 3:return choice(`有${b}盒，每盒${a}支笔，给出的价格和颜色都未说明。哪个问题不能据此确定？`,'这些笔共多少钱',['共有多少支笔','把各盒笔合起来是多少支'],'单价未提供，不能编造价格。','check','detect-missing-price');
 case 4:return choice(`甲${a}个，乙是甲的${b}倍，哪一个问题能由条件直接解决？`,'乙有多少个',['乙是哪天买的','每个东西有多重'],'问题必须对应已知的数量关系。','question','ask-solvable-compared-amount');
 case 5:return choice(`问“共有${t}颗，每袋${a}颗，可以装几袋”，需要补充包装颜色吗？`,'不需要，已有数量条件足够',['必须知道颜色才能除法','必须知道品牌才能计算'],'只使用解决当前数量问题所需的信息。','check','ignore-irrelevant-condition');
 case 6:return choice('问“一份有多少”，补上“有很多份”够不够？','不够，需要明确的份数或其他等价数量关系',['够，很多就是固定的数','够，可以任意猜份数'],'补充条件必须提供可确定的数量。','condition','condition-must-be-specific');
 case 7:return choice(`甲有${a}张，乙有${t}张，要提出一个倍数问题，应选哪句？`,'乙的数量是甲的几倍',['两人各喜欢什么颜色','甲比乙早起几分钟'],'用两个已知数量提出倍数关系问题。','question','formulate-ratio-question');
 case 8:return choice('补条件后，怎样检查是否合理？','检查条件与问题是否相关，且数量关系不矛盾',['条件越多越好，不必检查','只看字数够不够'],'充足且一致的条件才能支持解答。','check','validate-supplied-information');
 default:return choice(`已知甲是乙的${b}倍，要问甲有多少，最直接补充什么？`,'乙有多少个',['甲的颜色','乙的名字'],'标准量和倍数能共同确定甲的数量。','condition','supply-reference-quantity');
 }
 // Distinguish all three unknowns and additive versus multiplicative comparison.
 if(i===0)return choice('整理倍数问题，可以按什么分类？','求倍数、求几倍的量、求一份量',['按题目中人的姓名分类','所有题都归为加法'],'按所求数量区分模型。','organize','classify-ratio-problems');
 if(i===1){const p=ratioItem(13,0,v);p.cap='model';p.form='review-find-multiple';return p;}
 if(i===2){const p=ratioItem(14,0,v);p.cap='model';p.form='review-find-compared';return p;}
 if(i===3){const p=ratioItem(15,1,v);p.cap='model';p.form='review-find-reference';return p;}
 if(i===4)return choice(`“比${a}多${b}个”和“是${a}的${b}倍”，含义相同吗？`,'不同，前者相差关系，后者相同份数关系',['相同，只要数字一样','相同，都必须做乘法'],'比较关系不同，应按实际问题选择模型。','check','additive-versus-multiplicative');
 if(i===5)return choice(`已知标准量${a}、倍数${b}、较多量${t}，哪种整理清楚？`,`${a}×${b}=${t}，${t}÷${a}=${b}，${t}÷${b}=${a}`,[`只把三个数从小到大抄写`,`把所有数字相加即可`],'同一组数量可从不同未知数建立乘除联系。','organize','connect-three-equations');
 if(i===6){const p=ratioItem(14,3,v);p.cap='check';p.form='review-verify-relation';return p;}
 if(i===7)return choice('倍数关系示意图中，相同长的小段通常代表什么？','同一个标准量',['每段可以随意表示不同数量','装饰，没有数量意义'],'用统一的一份表示几份的关系。','organize','common-part-in-models');
 if(i===8){const p=ratioItem(15,5,v);p.cap='check';p.form='review-correct-operation';return p;}
 return choice('一道倍数题换了物品名称，选择运算时应依据什么？','已知与所求的数量关系',['题目里出现哪种物品','数字哪一个写在前面'],'从关系而非表面词语选择模型。','organize','transfer-between-contexts');
}
