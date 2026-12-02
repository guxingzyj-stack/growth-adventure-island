import{choice,num,expr,table}from'./aligned-math-items.mjs';
const chinese='零一二三四五六七八九';
export function cn(n){if(n===10000)return'一万';if(n===0)return'零';let out='',zero=false;for(const [place,unit]of[[1000,'千'],[100,'百'],[10,'十'],[1,'']]){const d=Math.floor(n/place)%10;if(!d){if(out)zero=true;continue;}if(zero)out+='零';out+=chinese[d]+unit;zero=false;}return out.startsWith('一十')?out.slice(1):out;}
const reading=(n)=>({op:'readChinese',value:n}),writing=(n)=>({op:'writeChinese',text:cn(n)});
export function numberItem(order,i,v){const h=3+v,te=2+i%4,o=4+v,n=h*100+te*10+o,th=2+v,b=3+i%3,k=th*1000+b*100+te*10+o,pv=table(['千','百','十','个'],[[th,b,te,o]]),p3=table(['百','十','个'],[[h,te,o]]);
 if(order===19)switch(i){
 case 0:return num(`${h}个百、${te}个十和${o}个一合起来是多少？`,n,'把各计数单位的数量合起来。','compose','hundreds-tens-ones',expr('+',expr('+',h*100,te*10),o),p3);
 case 1:return choice(`数${n}中，百位上的${h}表示什么？`,`${h}个百`,[`${h}个十`,`${h}个一`],'同一个数字在不同数位表示不同的计数单位。','compose','place-value-of-hundreds',null,p3);
 case 2:return choice(`${n}怎样读？`,cn(n),[cn(n+10),cn(n-100)],'从百位读起，依次读出百、十、个。','readwrite','read-three-digit',reading(n));
 case 3:return num(`“${cn(n)}”写成数字是多少？`,n,'按百、十、个的位置写出各位数字。','readwrite','write-three-digit',writing(n));
 case 4:return num(`从${n}开始，一个一个数，下一个数是多少？`,n+1,'个位增加一，数的顺序向后一步。','count','count-by-one',expr('+',n,1));
 case 5:return num(`从${h*100+20}开始，十个十个数，下一个数是多少？`,h*100+30,'增加一个十就是增加10。','count','count-by-ten',expr('+',h*100+20,10));
 case 6:return choice(`要数出几百根小棒，哪种整理方法便于数清？`,'先十根一捆，再十捆一大捆',['不分组，数过和没数过混放','只看颜色就能确定总数'],'按十进关系分组便于计数和检查。','count','structured-counting');
 case 7:return num(`把${n}分成整百、整十和个数，个位部分是多少？`,o,'个位数字表示几个一。','compose','ones-component',{op:'constant',value:o},p3);
 case 8:return choice(`百位${h}、十位0、个位${o}的数，应怎样记录？`,String(h*100+o),[String(h*10+o),String(h*100+o*10)],'十位没有十也要用0占位。','readwrite','zero-in-three-digit',{op:'constant',value:h*100+o});
 default:return num(`${h}百再增加1个百，是多少？`,(h+1)*100,'相同的计数单位按数量增加。','count','count-by-hundred',expr('+',h*100,100));
 }
 if(order===20)switch(i){
 case 0:return num('10个百是多少？',1000,'十个百组成一个千。','thousand','ten-hundreds',{op:'×',a:10,b:100});
 case 1:return num('999再添1是多少？',1000,'个位、十位、百位连续满十，形成1个千。','count','cross-999',expr('+',999,1));
 case 2:return choice('1000中千位上的1表示什么？','1个千',['1个百','1个一'],'数字所在数位决定它表示的计数单位。','place','one-on-thousands');
 case 3:return choice('1000中的三个0表示什么？','百位、十位、个位上都没有剩余的单位',['这个数没有数量','1的位置可以任意移动'],'用0占住相应数位。','place','zeros-in-1000');
 case 4:return choice('从900开始，一百一百数，下一个数是什么？','1000',['901','910'],'900再增加一个百就是一千。','count','count-hundreds-to-thousand',expr('+',900,100));
 case 5:return choice('“一千”怎样写？','1000',['100','10000'],'1在千位，其余三位写0。','thousand','write-one-thousand',writing(1000));
 case 6:return num('从990开始，十个十个数，再数一次是多少？',1000,'990再增加10。','count','count-tens-to-thousand',expr('+',990,10));
 case 7:return choice('计数器百位有10颗珠子时，怎样换成高一位的表示？','百位换成0颗，千位增加1颗',['个位增加1颗，百位不变','直接删掉所有数量'],'满十个百换成一个千，数量不变。','place','exchange-hundreds-for-thousand');
 case 8:return choice('1个千与10个百相比，数量怎样？','同样多',['1个千更少','10个百更少'],'计数单位不同，但表示的总量相等。','thousand','equivalent-units');
 default:return num('1000的前一个整数是多少？',999,'从一千倒退一个一。','count','predecessor-of-1000',expr('-',1000,1));
 }
 if(order===21)switch(i){
 case 0:return num(`${th}个千、${b}个百、${te}个十和${o}个一，合起来是多少？`,k,'各数位的数字对应不同的计数单位。','compose','four-place-composition',{op:'constant',value:k},pv);
 case 1:return choice(`在${k}中，千位数字${th}表示什么？`,`${th}个千`,[`${th}个百`,`${th}个十`],'千位表示有几个千。','compose','four-digit-place-meaning',null,pv);
 case 2:return choice(`${k}应怎样读？`,cn(k),[cn(k+10),cn(k-100)],'从千位到个位按顺序读出计数单位。','readwrite','read-four-digit',reading(k));
 case 3:return num(`“${cn(k)}”写成数字是多少？`,k,'按千、百、十、个从高位写起。','readwrite','write-four-digit',writing(k));
 case 4:return num(`从${k}开始，一个一个数，下一个数是多少？`,k+1,'按一个一的单位增加。','count','four-digit-count-one',expr('+',k,1));
 case 5:return num(`从${k}开始，一百一百数，下一个数是多少？`,k+100,'增加一个百就是增加100。','count','four-digit-count-hundred',expr('+',k,100));
 case 6:return choice(`数${k}的十位上是哪个数字？`,String(te),[String(b),String(o),String(th),'9'],'按千、百、十、个的位置逐位确定。','compose','identify-tens-place',null,pv);
 case 7:return choice(`计数器上千、百、十、个分别有${th}、${b}、${te}、${o}颗珠子，怎样写数？`,String(k),[String(th*1000+te*100+b*10+o),String(b*1000+th*100+te*10+o)],'不能交换计数器上不同档所代表的数位。','readwrite','counter-to-number',{op:'constant',value:k},pv);
 case 8:return num(`从${th*1000+b*100+90}开始，十个十个数，下一个数是多少？`,th*1000+(b+1)*100,'满十个十，换成一个百。','count','cross-hundred-in-four-digit',expr('+',th*1000+b*100+90,10));
 default:return num(`从${k}倒着一个一个数，前一个数是多少？`,k-1,'减少一个一。','count','four-digit-count-backward',expr('-',k,1));
 }
 if(order===22){const d=5+v,ab={kind:'abacus',digits:[th,0,d,o]};switch(i){
 case 0:return choice('算盘中把上珠和下珠隔开的横条叫什么？','梁',['档','个位'],'梁把上下两部分珠子分开。','structure','name-abacus-beam');
 case 1:return choice('算盘上一根穿珠的竖条叫一档。右边一档定为个位后，它左边相邻的一档是什么位？','十位',['百位','千位'],'数位从右往左依次是个、十、百、千。','structure','assign-abacus-places');
 case 2:return num(`某档1颗上珠靠梁，${v}颗下珠靠梁，这一档表示几？`,5+v,'每颗上珠当五，每颗下珠当一；只有靠梁的珠计数。','bead','upper-plus-lower',expr('+',5,v));
 case 3:return choice('表示某一档的9，应怎样拨靠梁的珠？','1颗上珠和4颗下珠',['只有4颗下珠','2颗上珠和1颗下珠'],'5加4等于9。','bead','represent-nine-on-rod');
 case 4:return choice('算盘某一数位没有珠靠梁，应怎样理解？','这一数位表示0，仍保留它的位置',['这一档和其他数位一起删掉','这一档一定表示5'],'空档表示该位是0，不应让其他位移位。','place','empty-rod-is-zero');
 case 5:return choice(`算盘千、百、十、个各档表示${th}、0、${d}、${o}，应读成哪个数？`,String(th*1000+d*10+o),[String(th*100+d*10+o),String(th*1000+d*100+o)],'保留百位空档，按数位读写。','place','read-abacus-with-zero',{op:'constant',value:th*1000+d*10+o},ab);
 case 6:return choice('算盘计数时，怎样判断哪些珠子计入数值？','看哪些珠子靠梁，并考虑所在数位',['看珠子是什么颜色','把算盘上所有珠都加起来'],'靠梁与数位共同决定表示的数。','structure','abacus-reading-convention');
 case 7:return num('在个位档拨靠梁3颗下珠，不用上珠，表示几？',3,'每颗个位下珠表示一个一。','bead','lower-beads-only',{op:'constant',value:3});
 case 8:return choice('同样一颗下珠靠梁，在十位与个位表示的量一样吗？','不一样，十位表示10，个位表示1',['一样，都是1','一样，都是5'],'相同珠形在不同数位有不同位值。','place','same-bead-different-place');
 default:return choice('把个位档表示5的珠移到十位，表示的量变成什么？','50',['5','500'],'数位向左相邻一位，相应计数单位变大十倍。','place','move-five-to-tens');
 }}
 if(order===23)switch(i){
 case 0:return num('10个一千是多少？',10000,'十个千组成一个万。','tenThousand','ten-thousands-compose',{op:'×',a:10,b:1000});
 case 1:return choice('万以内的数位，从右往左正确顺序是？','个、十、百、千、万',['万、千、百、十、个','个、百、十、万、千'],'从低位向高位，每相邻一位对应更大的计数单位。','sequence','place-order-right-to-left');
 case 2:return num('100个百是多少？',10000,'每个百是100，100个百是一万。','tenThousand','hundred-hundreds',{op:'×',a:100,b:100});
 case 3:return choice('一万写成10000，数字1在哪个数位？','万位',['千位','百位'],'从右数第五位是万位。','place','one-on-ten-thousands');
 case 4:return choice('千位的左边相邻的一位是什么位？','万位',['百位','十位'],'从右往左数位依次升高。','sequence','neighbor-of-thousands');
 case 5:return choice('9999再添1，为什么会得到10000？','个、十、百、千逐位满十，形成1个万',['因为数字9不能再写','因为只把最后一位变成1'],'逐位满十进一，数量只增加一个一。','tenThousand','carry-to-ten-thousand');
 case 6:return choice('数位“百位”对应的计数单位是什么？','百',['百位','千'],'数位是位置名称，计数单位说明按什么单位计数。','place','place-vs-counting-unit');
 case 7:return choice('从高位到低位读10000，最先看的数位是？','万位',['个位','千位'],'先确定最高非零位再从高往低读。','sequence','highest-place-first');
 case 8:return num('1万里面有几个千？',10,'万与千相邻，10个千组成1万。','tenThousand','thousands-in-ten-thousand',{op:'÷',a:10000,b:1000});
 default:return choice('数字4在千位与百位，表示的数量分别是什么？','4000和400',['400和40','4和4'],'位值由所在数位决定。','place','same-digit-place-values');
 }
 const nums=[k,th*1000+o,th*1000+200+o,th*1000+200,th*1000+te*10,th*1000,th*1000+o,th*1000+te*100+o,th*1000+20,th*1000+100+o],z=nums[i];
 if(order===24)switch(i){
 case 0:return choice(`${z}怎样读？`,cn(z),[cn(z+10),cn(z-100)],'从高位起依次读出各位的计数单位。','read','read-complete-four-digit',reading(z));
 case 1:return choice(`${z}中间连续有0，正确读法是？`,cn(z),[`${chinese[th]}千零零${chinese[o]}`,`${chinese[th]}千${chinese[o]}`],'中间一个或连续几个0，都只读一个零。','zero','read-consecutive-middle-zeros',reading(z));
 case 2:return choice(`读${z}时，为什么需要读一个“零”？`,'百位与个位之间缺少十，需要表示空位',['因为所有四位数都要先读零','因为末尾一定读零'],'中间空位需按读数规则处理。','explain','explain-middle-zero');
 case 3:return choice(`${z}的末尾有0，应怎样读？`,cn(z),[cn(z)+'零',cn(z)+'零零'],'末尾的零不读。','zero','omit-final-zeros',reading(z));
 case 4:return choice(`数${z}应从哪一位开始读？`,'千位',['个位','十位'],'先从最高非零数位开始。','read','reading-direction');
 case 5:return choice(`数${z}读作${cn(z)}，为什么末尾不再读三个“零”？`,'末尾的0占位，但读数时不读出来',['因为末尾的0没有位置','因为这个数等于'+th],'书写保留位数，读法按末尾零的规则。','explain','explain-trailing-zeros');
 case 6:return choice(`${z}正确读法是哪一个？`,cn(z),[cn(z+100),cn(z+10)],'中间连续空位只读一个零。','zero','select-correct-zero-reading',reading(z));
 case 7:return choice(`把${z}读成${cn(z+10)}，怎样核对？`,'逐位比较原数各位数字与读法中的计数单位',['只看读了几个字','只看声音是否响亮'],'读数应对应原数的组成。','explain','check-reading-by-composition');
 case 8:return choice(`${z}怎样读？`,cn(z),[cn(z)+'零',cn(z+100)],'从千位读起，中间空位读零，末尾零不读。','read','middle-and-end-zero',reading(z));
 default:return choice('总结万以内数的读法，哪种规则正确？','从高位读起，中间连续0读一个零，末尾0不读',['从个位开始读','所有0都必须读出来'],'读法与数位、数的组成联系。','explain','summarize-reading-rule');
 }
 if(order===25)switch(i){
 case 0:return num(`“${cn(z)}”应写成什么数？`,z,'从高位往低位写，按计数单位确定每一位。','write','write-from-reading',writing(z));
 case 1:return choice(`“${cn(z)}”写数时，中间没有百和十，应该怎样做？`,'百位和十位都用0占位',['把这两位省掉','只写一个0代替所有位置'],'写数时每个缺少计数单位的数位都要写0。','zero','write-all-empty-places');
 case 2:return choice(`“${cn(z)}”正确写法是？`,String(z),[String(th*100+20+o),String(th*1000+20+o)],'千、百、十、个位逐位写，十位用0占位。','zero','zero-between-hundred-and-one',writing(z));
 case 3:return choice(`把“${cn(z)}”写成${th*100+2}，怎样发现错误？`,'读回所写数，发现千与百的数位没有保留',['不需要检查，数字少更好','把所有0都删掉再比'],'读回和数位分析可检查是否漏写零。','check','detect-missing-placeholders');
 case 4:return num(`“${cn(z)}”写成什么数？`,z,'中间与末尾的空位都需要用0占位。','write','write-with-middle-and-end-zero',writing(z));
 case 5:return choice(`写“${cn(z)}”，1个数字${th}后面应有几个0？`,'3个',['1个','2个'],'千位后面还有百、十、个三位。','zero','trailing-placeholder-count');
 case 6:return choice(`已写出${z}，怎样检查它是否是“${cn(z)}”？`,'按数位读回，并核对各位组成',['只数一共有几个笔画','只看最后一个数字'],'检查读法与组成应相互一致。','check','read-back-to-verify');
 case 7:return num(`千位${th}、百位${te}、十位0、个位${o}，应写成多少？`,z,'数字按数位对应，不能把十位省掉。','write','write-from-place-table',{op:'constant',value:z});
 case 8:return choice('读数中的一个“零”，是不是写数时一定只写一个0？','不是，要按每个数位是否空缺来写',['是，读一个零永远写一个0','不是，可以随意多写0'],'读法会合并连续零，写数仍要保留每个位置。','zero','spoken-zero-vs-written-zeros');
 default:return choice(`“${cn(z)}”写完后，哪组信息能帮助核对？`,'原读法与千百十个各位的组成',['纸张颜色','写字用了几秒'],'用数位和计数单位检查，不凭外观猜测。','check','verify-writing-by-place-values');
 }
 if(order===26)switch(i){
 case 0:return choice(`比较${k}和${n}，哪个数大？`,String(k),[String(n),'一样大'],'四位数比三位数大。','digits','different-digit-length',{op:'larger',a:k,b:n});
 case 1:return choice(`比较${k}与${k+1000}，哪一位就能决定大小？`,'千位',['个位','十位'],'位数相同，从最高位起比较。','compare','compare-thousands');
 case 2:return choice(`比较${k}和${k+100}，千位相同，接着比较什么位？`,'百位',['个位','不用比较'],'最高位相同就按顺序比较下一位。','compare','next-place-after-tie');
 case 3:return choice(`把${k+20}、${k}、${k+10}从小到大排列，正确的是？`,`${k}、${k+10}、${k+20}`,[`${k+20}、${k+10}、${k}`,`${k+10}、${k}、${k+20}`],'逐位比较后按题目指定方向排列。','order','sort-ascending',{op:'sort',values:[k+20,k,k+10],ascending:true});
 case 4:return choice('比较一个三位数和一个四位数，首先可以看什么？','位数',['个位数字谁大','数的颜色'],'位数不同，先比较位数。','digits','choose-digit-length-first');
 case 5:return choice(`有人说999比${th*1000}大，因为9比${th}大，错在哪里？`,'没有先比较位数',['千位数字不能比较','所有带0的数都小'],'不能忽略数位只比表面数字。','digits','reject-left-digit-only');
 case 6:return choice(`在${k}和${k+1}中，千百十位都相同，怎样比较？`,'比较个位',['随机选择','两个数一定相等'],'前面数位相同，就继续比较下一位。','compare','compare-ones-after-ties');
 case 7:return choice(`三家商店价格为${k}元、${k+100}元、${k-100}元，哪家价格最低？`,`${k-100}元`,[`${k}元`,`${k+100}元`],'逐位比较，选出最小的数。','order','find-minimum-price',{op:'min',values:[k,k+100,k-100],unit:'元'});
 case 8:return choice(`将${k}、${k+10}、${k-10}从大到小排，正确的是？`,`${k+10}、${k}、${k-10}`,[`${k-10}、${k}、${k+10}`,`${k}、${k+10}、${k-10}`],'先确认排列方向，再逐位比较。','order','sort-descending',{op:'sort',values:[k,k+10,k-10],ascending:false});
 default:return choice('比较两个同样位数的数，为什么要从高位向低位比？','较高数位首先决定数量的较大部分',['个位永远最重要','从任何数位只比一次结果都一样'],'先比较高位，只有相同才继续向低位。','compare','explain-lexicographic-comparison');
 }
 if(order===27){const u=i===0||i===6?1000:i%2?100:10,A=2+(i+v)%5,B=2+(i+2*v)%4,total=(A+B)*u;switch(i){
 case 0:return num(`${2+v}000+3000=（ ）。`,(5+v)*1000,'按千相加：几个千加几个千。','calculate','add-whole-thousands',expr('+',(2+v)*1000,3000));
 case 1:return num(`${(A+B)*100}-${B*100}=（ ）。`,A*100,'转化成几个百的减法。','calculate','subtract-whole-hundreds',expr('-',(A+B)*100,B*100));
 case 2:return choice(`计算${A*10}+${B*10}，哪种想法正确？`,`${A}个十加${B}个十`,[`${A}个百加${B}个一`,`把两个0都改成1`],'计数单位相同，直接合计单位的个数。','unit','explain-round-tens-addition');
 case 3:return num(`书架上有${A*100}本书，又放上${B*100}本，现在多少本？`,total,'合起来的数量用加法，按百计算。','apply','add-round-hundreds-in-context',expr('+',A*100,B*100));
 case 4:return num(`计算${A*10}+${B*10}的结果。`,total,'几个十相加，结果仍按十表示。','calculate','add-whole-tens',expr('+',A*10,B*10));
 case 5:return choice(`计算${(A+B)*100}-${B*100}，为什么不能只写${A}？`,'结果是几个百，要写出相应的数量',['减法的结果一律要加0','所有答案都要写成四位数'],'不能丢掉所使用的计数单位。','unit','retain-counting-unit');
 case 6:return num(`仓库有7000张纸，用掉${2+v}000张，还剩多少张？`,(5-v)*1000,'剩余用减法，按千相减。','apply','subtract-round-thousands-context',expr('-',7000,(2+v)*1000));
 case 7:return choice(`把${12+v}个百与${3+v}个百合起来，结果的计数单位是什么？`,'百',['十','个'],'单位相同才可以直接相加单位个数。','unit','same-unit-preserved');
 case 8:return num(`一箱有${A*10}支笔，另一箱${B*10}支。两箱合计多少支？`,total,'合计两个数量，口算整十数相加。','apply','sum-round-tens-context',expr('+',A*10,B*10));
 default:return choice('口算整百、整千的加减法，怎样核对是否漏了计数单位？','先算单位个数，再把结果读回原来的单位',['只看答案是否以0结尾','把所有0删掉后就结束'],'正确处理相同的计数单位，并用情境核对。','unit','check-unit-in-oral-calculation');
 }}
 // Review of numeration, not the unpublished general column-addition lessons.
 if(i===0)return choice('整理万以内数的知识，哪组联系清楚？','计数单位、数位顺序、数的组成、读写与比较',['只把数字按颜色分类','只抄几道答案，不看它们的联系'],'把不同表示及其联系整理出来。','organize','organize-numeration');
 if(i===1){const p=numberItem(24,1,v);p.cap='readwrite';p.form='review-read-zero-number';return p;}
 if(i===2){const p=numberItem(25,4,v);p.cap='readwrite';p.form='review-write-zero-number';return p;}
 if(i===3){const p=numberItem(26,7,v);p.cap='apply';p.form='review-compare-prices';return p;}
 if(i===4)return choice('一个数用计数器、数字和中文读法表示，怎样核对它们一致？','逐位对照相同的计数单位及个数',['比较字数是否一样','看颜色是否一样'],'不同表示要还原为同一组数位数量。','organize','connect-representations');
 if(i===5){const p=numberItem(27,3,v);p.cap='apply';p.form='review-round-hundred-application';return p;}
 if(i===6)return num('9999之后紧接着的整数是多少？',10000,'满十逐位进一，来到一万。','apply','review-cross-ten-thousand',expr('+',9999,1));
 if(i===7){const p=numberItem(25,8,v);p.cap='readwrite';p.form='review-spoken-written-zeros';return p;}
 if(i===8)return choice('把“千位上的3”与“3个千”关联起来，说明什么？','数字的意义由数位和计数单位共同决定',['数字3无论在哪都表示3个一','所有四位数都相等'],'把数位、计数单位和数的组成联系起来。','organize','review-place-value-meaning');
 return choice('用自己的方法回顾本单元，哪项能看出知识间的联系？','用同一个数说明组成、读写、比较与按单位数数',['只背书页的编号','只写最喜欢的数字'],'围绕同一数量建立多种表示和运用之间的联系。','organize','review-one-number-many-views');
}
