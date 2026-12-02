import {choice,num,expr,array,groups,table,ruler,map,compass,coreItem} from './aligned-math-items.mjs';

function classification(order,i,v){const r=2+v,b=3+v,vis=table(['颜色','数量'],[['红色',r],['蓝色',b]]);if(order===1){
 if(i%2===0)return num(`按颜色整理卡片，记录为红色${r}张、蓝色${b}张。两类一共几张？`,r+b,'分类后的记录中，每类数量相加应与总数相同。','record','classification-table-total',expr('+',r,b),vis,1);
 return choice(`把红色${r}张、蓝色${b}张记录下来，哪种做法方便看出每类数量？`,'每种颜色对应记录一个数量',['只写总数，不写各类数量','把颜色名称删掉，只留下数字'],'记录应让类别与数量对应起来。','record','record-categories',null,vis);
 }if(order===2){
 if(i%2===0)return choice(`同一批卡片，想比较圆片和方片的数量，统计表应使用哪组类别？`,'圆片、方片',['红色、蓝色','书本、铅笔'],'要按所比较的形状确定类别，不能改用颜色。','record','choose-table-headings',null,table(['形状','数量'],[['圆片',r],['方片',b]]));
 return num(`自选按颜色整理，红色${r}张、蓝色${b}张。统计表中蓝色一类应记几张？`,b,'表中的数量要对应所选标准下的类别。','record','read-category-table',{op:'constant',value:b},vis,1);
 }
 if(i%2===0)return num(`先按颜色，再按形状整理：红圆片${r}张、红方片1张、蓝圆片${b}张。红色大类一共有几张？`,r+1,'红色大类中的不同形状小类要合计起来。','record','nested-classification-count',expr('+',r,1),table(['颜色','形状','数量'],[['红色','圆片',r],['红色','方片',1],['蓝色','圆片',b]]));
 return choice(`整理同一批卡片，都使用颜色和形状两个标准。交换分类的先后顺序，会怎样？`,'最终各颜色与形状组合的数量不变',['卡片总数一定增加','红圆片会变成蓝方片'],'分类顺序改变不会改变物品本身的属性。','criteria','classification-order');
}
function divisionIntro(order,i,v){const a=2+(i+v)%4,b=2+(i+2*v)%3,total=a*b,sharing=order===16;switch(i){
 case 0:return choice(sharing?`把${total}枚棋子平均分给${b}人，求每人多少枚，应怎样列式？`:`${total}枚棋子，每${a}枚装一袋，求袋数，应怎样列式？`,`${total}÷${sharing?b:a}`,[`${total}×${sharing?b:a}`,`${total}+${sharing?b:a}`],sharing?'总数平均分成给定的份数，用除法求每份数。':'用除法表示总数里面包含几个每份数。',sharing?'sharing':'grouping','division-model',null,groups(b,a));
 case 1:return choice(`算式${total}÷${a}应怎样读？`,`${total}除以${a}`,[`${a}除以${total}`,`${total}乘${a}`],'按算式从左往右读，“÷”读作除以。','notation','read-division',null,null,1);
 case 2:return choice(sharing?`平均分成${b}份，${total}÷${b}中的${b}表示什么？`:`每袋放${a}枚，${total}÷${a}中的${a}表示什么？`,sharing?'平均分成的份数':'每份的数量',['物品的总数量',sharing?'每份已经分得的数量':'分成的袋数'],'同一个除法算式应与当前题目给出的数量关系对应。','meaning','quantity-meaning');
 case 3:return num(`${total}÷${a}=${b}，${sharing?'商':'计算结果'}是多少？`,b,sharing?'除法算出的结果叫商。':'分物的结果与算式右边的数对应。','notation','division-result',expr('÷',total,a),groups(b,a),1);
 case 4:return choice(sharing?`平均分给${b}人，下面哪句话体现平均分的要求？`:`把${total}枚按每袋${a}枚装袋，下面哪句话符合？`,sharing?'每个人分到的数量同样多':`每袋都是${a}枚`,['只保证袋子颜色一样','只保证第一份最多'],'平均分需要各份数量相同。',sharing?'sharing':'grouping','equal-distribution');
 case 5:return choice(`下面哪个符号表示除法？`,'÷',['×','+'],'除号表示平均分等除法关系。','notation','division-symbol',null,null,1);
 case 6:return num(sharing?`${total}张卡片平均放进${b}个袋子，借助分物，每袋应有几张？`:`${total}张卡片，每${a}张一组，借助分物可以分几组？`,sharing?a:b,'可以实际分一分、数一数，再把分物过程与除法算式对应起来。',sharing?'sharing':'grouping','operation-to-expression',sharing?expr('÷',total,b):expr('÷',total,a),groups(b,a));
 case 7:return choice(sharing?`每份数未知，已经知道总数和平均分成的份数，最后要找什么？`:`每份数已经固定，已经知道总数，最后要找什么？`,sharing?'每份有多少':'一共分成几份',[sharing?'物品的颜色':'每个袋子的颜色','没有给出的物品名称'],'要先读清问题，再解释除法表示求哪个数量。','meaning','identify-unknown');
 case 8:return choice(sharing?`在${total}÷${b}=${a}中，被除数是哪一个数？`:`已经装好${b}袋，每袋${a}枚，总数${total}枚。哪道算式表示求袋数？`,sharing?String(total):`${total}÷${a}`,[sharing?String(b):`${total}+${a}`,sharing?String(a):`${total}×${a}`,sharing?String(total+1):`${total}-${a}`],sharing?'除号前面的总数叫被除数。':'知道总数和每袋数量，求有几袋，用除法。',sharing?'notation':'grouping','division-structure');
 default:return choice(sharing?`在${total}÷${b}=${a}中，除数与题目“平均分成${b}份”怎样对应？`:`把${total}÷${a}读成“${a}除以${total}”，应怎样改正？`,sharing?`除数${b}表示平均分成的份数`:`应读${total}除以${a}`,[sharing?`除数${b}表示所有物品的总数`:'按数字从小到大读',sharing?`除数${b}表示分完后的每份数`:'除号与乘号读法相同'],'读法和各数意义都要与算式顺序及题目情境相符。',sharing?'meaning':'notation','connect-symbol-and-context');
}}
function priceDivision(i,v){const price=2+(i+v)%5,count=2+(i+2*v)%4,total=price*count;switch(i){
 case 0:return num(`${total}元可以买每个${price}元的小本子几个？`,count,`求总价里面包含几个${price}元，用${total}÷${price}。`,'grouping','count-from-price',expr('÷',total,price));
 case 1:return num(`${count}个相同的小本子共${total}元，每个多少钱？`,price,`总价平均分成${count}份，用${total}÷${count}。`,'sharing','unit-price',expr('÷',total,count));
 case 2:return choice(`同样是${total}÷${price}，在“每个${price}元，共${total}元”的题目中，结果表示什么？`,'可以买的个数',['每个的价钱','全部商品的总价'],'总价除以每个价钱，求可以买几份。','price','meaning-of-count');
 case 3:return choice(`${count}件同样的物品共${total}元，求每件价钱，已知的份数是多少？`,`${count}件`,[`${total}元`,`${price}元`],'分清总价、件数与每件价钱，不能只看数字大小。','price','known-parts');
 case 4:return choice(`一支笔${price}元，共花${total}元，求买了几支，应该列哪道算式？`,`${total}÷${price}`,[`${total}×${price}`,`${total}-${price}`],'每份价钱已知，用除法求份数。','grouping','choose-count-operation');
 case 5:return choice(`${count}盒相同彩泥共${total}元，求每盒多少元，应列哪道算式？`,`${total}÷${count}`,[`${total}×${count}`,`${total}+${count}`],'平均分成几盒，求每盒的价钱。','sharing','choose-price-operation');
 case 6:return choice(`笔每支${price}元，本子每本${price+1}元。共花${total}元买笔，只求笔的支数，应使用哪些信息？`,`${price}元和${total}元`,[`${price+1}元和${total}元`,`${price}元和${price+1}元`],'题目问笔，不用本子的价格。','price','select-shopping-information');
 case 7:return choice(`用${total}÷${price}求出可以买${count}件后，怎样检查？`,`${price}×${count}应等于${total}`,[`${price}+${count}应等于${total}`,`${total}+${count}应等于${price}`],'每件价钱乘件数，应回到总价。','grouping','check-count');
 case 8:return choice(`求每件价钱和求购买件数的两个问题，为什么都可以用除法？`,'都是知道总量后求平均分中的一个数量',['都因为题目中出现了钱','因为所有购物问题都只用除法'],'要看数量关系，不能只看情境中的物品名称。','price','compare-division-models');
 default:return choice(`几件相同商品一共花${total}元。要知道每件价钱，还缺什么信息？`,'买了几件',['商店的名字','包装的颜色'],'总量要平均分成几份，必须知道份数。','sharing','missing-number-of-parts');
}}
function directions(i,v,route=false){const facing=(i+v)%4,right=compass[(facing+1)%4],opposite=compass[(facing+2)%4];if(route){switch(i){
 case 0:return choice('平面图规定上方是北。花园到北边的阅览室，第一段朝哪个方向？','北',['南','东'],'按给出的北向标判断，不按电视或房间的实际朝向猜。','orientation','north-arrow',null,map(),1);
 case 1:return choice('从花园先到北边的阅览室，再到阅览室东边的画室，路线怎样描述？','先向北，再向东',['先向东，再向北','先向南，再向东'],'每一段都要以出发的地点为参照。','route','two-leg-route',null,map());
 case 2:return choice('画室在阅览室东边。从画室回阅览室，应朝哪个方向？','西',['东','北'],'同一条路反向走，方向也相反。','check','return-direction',null,map());
 case 3:return choice('图上校门在花园南边。由校门到花园，应怎样走？','向北',['向南','向西'],'花园在校门的北边。','orientation','change-start',null,map());
 case 4:return choice('从运动场经过花园到礼堂，已知花园在运动场东边，礼堂在花园东边。应怎样走？','先向东，再向东',['先向东，再向西','先向西，再向东'],'沿途每一段都要按对应地点的关系确定。','route','same-direction-legs',null,map());
 case 5:return choice('有人说“从礼堂向东到花园”。图上花园在礼堂西边，应怎样修改？','把向东改成向西',['把花园改成北边','不需要检查地点'],'出发点和目的地确定后，方向要按它们的相对位置判断。','check','route-error',null,map());
 case 6:return choice(`知道一个方向是${compass[facing]}，与它相反的方向是什么？`,opposite,compass.filter(x=>x!==opposite),'先确定一对相对方向，再确定其余方向。','orientation','opposite-start');
 case 7:return choice('要设计从校门经过花园到阅览室的路线，哪种做法合适？','先确定三处的方位，再按要求排列路段',['只记住最后一个地名','不看出发点，任选一个方向'],'路线应说明从哪里出发、经过哪里以及每段方向。','route','route-planning',null,map());
 case 8:return choice('核对一条行走路线时，为什么每走完一段都要重新看出发点？','下一段要从当前所在地点判断方向',['平面图的北向会自动改变','所有路段都必须朝同一方向'],'参照地点改变，下一段的方向要据此判断。','check','successive-reference');
 default:return choice('平面图上的北向标已经给出，判断东西南北应该依据什么？','依据图上给出的北向标',['依据电视边框朝向','依据自己坐在哪里'],'图上的方向约定不随观看者位置变化。','orientation','map-orientation');
 }}switch(i){
 case 0:return choice(`小宁面向${compass[facing]}，右边是什么方向？`,right,compass.filter(x=>x!==right),`从${compass[facing]}向右转，面向${right}。`,'opposites','right-turn');
 case 1:return choice(`已经知道一边是${compass[facing]}，与这一边相对的方向是什么？`,opposite,compass.filter(x=>x!==opposite),'东和西相对，南和北相对。','opposites','opposite-pairs',null,null,1);
 case 2:return choice('平面图约定上北下南。花园上方的阅览室在花园哪个方向？','北',['南','西'],'按图上给出的方向约定读图。','orientation','read-cardinal-map',null,map(),1);
 case 3:return choice('图上礼堂在花园东边。反过来看，花园在礼堂哪边？','西',['东','南'],'交换参照地点，方向变成相对的一边。','reference','reverse-reference',null,map());
 case 4:return choice('图上运动场在花园西边，礼堂在花园东边，哪两处位于花园相对的方向？','运动场和礼堂',['阅览室和礼堂','阅览室和运动场'],'西和东是一对相对方向。','opposites','opposite-places',null,map());
 case 5:return choice('图上校门在花园南边。这里说校门的方向，是以哪里为参照？','花园',['校门自己','电视屏幕外的人'],'说物体在某处的哪个方向，要先明确以哪处为参照。','reference','name-reference',null,map());
 case 6:return choice(`先面向${compass[facing]}，转身面向相反方向，现在面向哪里？`,opposite,compass.filter(x=>x!==opposite),'转向相反的一面，对应一对相对方向。','orientation','face-opposite');
 case 7:return choice('判断学校里各处的方位，先知道哪项信息最有帮助？','一个确定的方向和参照地点',['每栋楼的颜色','每个人喜欢哪个地方'],'先固定方向和参照地点，才能用方位词说明位置。','orientation','given-orientation');
 case 8:return choice('“在东边”这句话缺少参照地点，应该怎样补充才清楚？','说明是谁在谁的东边',['只把东边读得更大声','只说明物品的颜色'],'同一个地点相对不同地点，方位关系可能不同。','reference','complete-position');
 default:return choice('图中花园在阅览室南边。若以花园为参照，阅览室在哪里？','北边',['南边','东边'],'参照地点反过来，方向变成相对方向。','reference','switch-viewpoint',null,map());
}}
function length(i,v,mode){const start=1+v,len=3+(i+v)%4,end=start+len;switch(mode){
 case 'cm':switch(i){
  case 0:return choice('两人用长短不同的小纸条量同一张卡，得到的格数不同。怎样比较更公平？','改用同样长的长度单位',['只选格数较大的答案','把卡片换一种颜色'],'测量结果要用相同的长度单位才便于比较。','unit','unified-units');
  case 1:return choice('直尺相邻两个整厘米刻度之间的长度表示什么？','1厘米',['1米','10米'],'每个这样的单位长度都是1厘米。','unit','one-centimeter',null,ruler(0,1,6),1);
  case 2:return num(`纸条一端对着${start}厘米刻度，另一端对着${end}厘米刻度，长几厘米？`,len,`数出两个端点之间有${len}个1厘米，也可算${end}-${start}。`,'ruler','nonzero-start',expr('-',end,start),ruler(start,end));
  case 3:return choice('用直尺量长度时，物体左端通常应对齐哪里？','0刻度线',['直尺的塑料边缘，不看刻度','随便一处，不记录起点'],'对齐0刻度后，终点刻度直接表示长度。','method','zero-alignment');
  case 4:return num(`每小格代表1厘米，线段从0到${len}，表示几厘米？`,len,'从0起点数出几格1厘米，就表示几厘米。','ruler','count-unit-intervals',expr('-',len,0),ruler(0,len,8),1);
  case 5:return choice('用1厘米长的小纸条接着量，怎样摆放才正确？','首尾接齐，不重叠，也不留空隙',['每两张之间都留空隙','把相邻两张重叠一半'],'每个单位只应计算一次。','method','repeat-unit-correctly');
  case 6:return choice(`一端在${start}厘米、另一端在${end}厘米。有人说长${end}厘米，少注意了什么？`,'起点不是0刻度',['纸条的颜色','直尺的名字'],'应求两端之间的长度，不能只读终点。','method','end-number-error',null,ruler(start,end));
  case 7:return choice('想知道一枚小橡皮的长度，用哪个单位记录更方便？','厘米',['米','小时'],'较短物体的长度通常用厘米记录。','unit','choose-cm');
  case 8:return num(`用1厘米的小纸条，首尾接齐摆${len}次，长几厘米？`,len,`一共有${len}个1厘米。`,'unit','repeat-centimeter',{op:'constant',value:len});
  default:return choice('量完纸条后，记录“长5”还不完整，应补什么？','长度单位，例如厘米',['纸条的颜色','测量者的姓名'],'数量需要与长度单位一起记录。','method','record-unit');
 }case 'meter':switch(i){
  case 0:return num('1米等于多少厘米？',100,'1米与100个1厘米一样长。','relation','meter-centimeter',{op:'constant',value:100},null,1);
  case 1:return choice('估计普通教室门的高度，哪个结果更合理？','约2米',['约2厘米','约20米'],'可把1米作为参照，门高约几个1米。','estimate','meter-reference');
  case 2:return choice('要量教室里较长的一段距离，用哪个长度单位记录更方便？','米',['厘米','分钟'],'较长的距离通常用米记录。','meter','choose-meter');
  case 3:return choice(`1米和${80+v}厘米相比，哪个更长？`,'1米',[`${80+v}厘米`,'一样长'],'1米是100厘米，比八十多厘米长。','relation','compare-to-meter');
  case 4:return choice('把一条100厘米的纸带叫作“1米尺”，理由是什么？','100厘米和1米表示同样长',['100厘米一定比1米长','纸带颜色与米尺相同'],'这是同一长度用不同单位表示。','relation','same-length-different-unit');
  case 5:return choice('找生活中约1米长的参照物时，哪种做法可靠？','先用米尺实际测量，再作参照',['只看物品颜色就决定','不测量，认为所有物品都长1米'],'长度表象应通过实际测量和比较建立。','meter','establish-meter');
  case 6:return choice('记录课桌高度，下面哪个数量比较合理？',`${70+v}厘米`,[`${70+v}米`,`${70+v}小时`],'课桌高度通常不到1米，七十多厘米较合理。','estimate','choose-reasonable-unit');
  case 7:return num('一条绳子与1米尺一样长，用厘米记录应是多少？',100,'同样长的物体，可以用米或厘米表示。','relation','convert-one-meter',{op:'constant',value:100});
  case 8:return choice('拿一把米尺测量绳子，尺子应怎样放？','与绳子拉直后的方向对齐，起点对齐',['斜着放，起点不看','只把米尺放在绳子旁边就结束'],'测量时要按实际长度对齐。','meter','use-meter-stick');
  default:return choice('比较一支铅笔和走廊的长度，怎样选单位更方便？','铅笔用厘米，走廊用米',['都只写数字，不写单位','铅笔用米，走廊用小时'],'根据物体长短选合适的长度单位。','estimate','different-scales');
 }case 'segment':switch(i){
  case 0:return choice('下面哪种描述符合线段？','直的，并且可以测量长度',['弯曲的，长度不看','只要颜色相同就叫线段'],'线段具有直且可以测量长度的特征。','segment','segment-features');
  case 1:return choice('把弯曲的细绳拉直，两端之间的一段可以用什么来表示？','线段',['一个圆点','只用颜色表示'],'拉直后的两端之间可以表示一条可测量的线段。','segment','straighten-string');
  case 2:return num(`线段两端对着${start}厘米和${end}厘米刻度，长几厘米？`,len,`两端之间的刻度差是${end}-${start}=${len}厘米。`,'ruler','measure-segment',expr('-',end,start),ruler(start,end));
  case 3:return choice(`画${len}厘米长的线段，哪种步骤正确？`,`标出0和${len}厘米两点，再用尺连直`,[`标出1和${len}厘米两点，直接认为长${len}厘米`,'不量长度，随意画弯曲的线'],'两个端点的刻度差应等于要求的长度。','construction','draw-by-length');
  case 4:return choice(`从${start}厘米刻度画到${end}厘米刻度，与从0画到${len}厘米相比，长度怎样？`,'一样长',['前者一定更长','后者一定更长'],'比较的是两个端点之间的距离，不是终点数字本身。','ruler','compare-segments',null,ruler(start,end));
  case 5:return choice('用刻度尺画线段时，为什么画完要检查两个端点？','检查是否画直以及两端间的长度是否符合要求',['只检查颜色是否漂亮','只看终点的数字是否最大'],'检查端点之间的长度，不能只看一个数字。','construction','check-construction');
  case 6:return choice('同一条线段换个方向摆放，长度会怎样？','长度不因摆放方向改变',['竖着一定更长','斜着就不再能测量'],'摆放方向改变不会改变它的实际长度。','segment','orientation-invariance');
  case 7:return num(`要画${len}厘米长的线段，从0厘米刻度开始，另一端应在哪里？`,len,'从0开始时，另一端刻度就是所需长度。','construction','endpoint-position',{op:'constant',value:len},ruler(0,len));
  case 8:return choice('画好的线条明显弯曲，即使两端间的长度符合要求，怎样改正？','借助直尺重新连成直线',['只把数字写大一些','不必改，弯直都相同'],'画线段要符合直的特征。','construction','straightness-check');
  default:return num(`一条线段从0厘米到${len}厘米，它包含几个1厘米的长度单位？`,len,'测量线段就是数长度单位的个数。','ruler','count-segment-units',{op:'constant',value:len},ruler(0,len));
 }default:return null;
}}
function estimate(i,v){const n=3+v;switch(i){
 case 0:return choice('用1厘米作参照来估计哪种长度更方便？','小橡皮的长度',['操场一周的长度','从家到学校的路程'],'较短物体可以用厘米大小的参照来比较。','reference','small-reference');
 case 1:return choice('想估计教室门高，选择哪种参照更合适？','1米尺的长度',['针尖的大小','纸上的颜色深浅'],'选择与被估物体长短相近、已知长度的参照。','reference','large-reference');
 case 2:return choice('普通铅笔的长度，哪个估计更合理？',`约${17+v}厘米`,[`约${17+v}米`,'约1米'],'结合生活经验，普通铅笔通常是十几厘米长。','estimate','pencil-estimate');
 case 3:return choice('估计与实际测量相差较大时，怎样处理？','检查参照和单位，再测量核对',['把测量结果随意改成估计值','认为估计永远比测量准确'],'估计是大致判断，可以用测量来检查和修正。','check','estimate-vs-measure');
 case 4:return choice('一支笔只比10厘米的纸条长一点，哪个估计最合理？',`${11+v}厘米`,['1厘米','1米'],'已知10厘米的参照，再观察多出的少量长度。','estimate','near-reference');
 case 5:return choice('两个人对同一根绳子的估计不同，哪种检查办法合适？','用同一种长度单位实际测量',['选声音较大的人说的数','只看谁的数字写得整齐'],'估计要回到实际长度与统一单位来核对。','check','check-two-estimates');
 case 6:return choice('用一个参照单位反复估量时，怎样做更合理？','让各段首尾相接，避免重叠或空隙',['每一段都留出很大空隙','同一段重复算很多次'],'避免漏掉或重复计算长度。','reference','repeat-reference');
 case 7:return choice('把课桌长记录为“约1厘米”，怎样判断？','与生活经验不符，应重新选择单位和参照',['只要写了约字就一定合理','不需要比较实物大小'],'课桌通常远长于1厘米。','estimate','unreasonable-unit');
 case 8:return choice('先估计再测量，有什么用？','可以比较估计与实测，改进长度判断',['可以不用写长度单位','可以保证每次估计都完全精确'],'估计与测量各有作用，比较后可以改进判断。','check','purpose-of-check');
 default:return num(`一段彩带大约相当于${n}个10厘米长的纸条首尾相接，估计长几厘米？`,n*10,`把${n}段10厘米合起来，约${n*10}厘米。`,'estimate','repeat-ten-cm',expr('×',10,n));
}}
function body(i,v,use=false){const a=12+v,b=20+v;switch(i){
 case 0:return choice(use?'用身体尺估量课桌前，先做什么？':'测量腰围，选哪种工具更合适？',use?'先测出自己所用身体尺的长度':'能绕一圈的软尺',[use?'认为所有人的一拃都完全一样长':'不能弯曲的短直尺',use?'不测量，直接给身体尺取一个数字':'一块橡皮'],use?'身体尺必须先经过个人实际测量，才能作参照。':'工具需要适合被测物体的形状。',use?'calibrate':'tool','calibrate-or-tool');
 case 1:return choice(use?'想粗略估量较长的一段人行道，用哪种身体尺更方便？':'想测量身高，哪种做法合理？',use?'用自己正常步长作参照':'站直后用适合长度的尺测量',[use?'每次只用指尖的一点点距离':'弯着腰，随便放一下短尺',use?'完全不用长度参照':'只记住衣服颜色'],use?'参照的大小要与被估量的长度相适应。':'身体姿态和工具放置都影响测量结果。',use?'choose':'tool','appropriate-scale');
 case 2:return choice(use?'用一拃接着估量桌边，怎样放才合适？':'用直尺测量前臂长度，起点应怎样放？',use?'各拃首尾衔接，不留空隙':'对齐被测长度的起点并看清刻度',[use?'每拃都重叠一半':'从任意位置开始且不记录',use?'每拃之间留很大空隙':'只看尺子外边缘'],use?'重叠和空隙都会改变所数单位与实际长度的对应。':'测量应明确起点和终点。','method','measurement-placement');
 case 3:return choice(use?`小宁一拃${a}厘米，小岚一拃${a+2}厘米。能把两人的拃数直接当成相同长度比较吗？`:`测量后写“前臂长${b}”，记录还应补什么？`,use?'不能，两人的身体尺长度不同':'长度单位，例如厘米',[use?'能，只要都叫一拃就完全相同':'只补尺子的颜色',use?'不用管长度，只比较姓名':'不需要补任何内容'],use?'身体尺因人而异，比较前要知道各自单位长度。':'测量记录要有数量和单位。',use?'calibrate':'method','personal-unit-or-record');
 case 4:return num(use?`已测得正常一步约40厘米，按相同步长走2步，大约多少厘米？`:`记录中一段身体长度${a}厘米，另一段${b}厘米，较长的一段是多少厘米？`,use?80:b,use?'把两个40厘米合起来，约80厘米。':'根据实际记录比较两个长度，不凭身体部位名称猜。',use?'method':'compare',use?'estimate-by-body-unit':'compare-measurements',use?expr('+',40,40):{op:'constant',value:b});
 case 5:return choice(use?'用“一脚长”估量一条较短纸带，哪句话合适？':'想测量一只脚的长度，哪种步骤合理？',use?'先知道自己一脚长，再首尾衔接估量':'确定脚跟到脚尖的位置，再用尺读出长度',[use?'每个人一脚长都固定为相同厘米数':'只量鞋带有多长',use?'只量一次身体尺，以后不需要知道单位':'不找两端，直接写数字'],use?'个人身体尺只能作为经过测量的近似参照。':'要量清题目所指的那一段身体长度。',use?'calibrate':'method','define-body-unit');
 case 6:return choice(use?'估量一支短铅笔，哪个身体尺参照通常更方便？':'量比较长的身高，工具太短且多次挪动不便，怎样改进？',use?'自己测过的一拃或手指宽度':'选择适合较长长度的尺',[use?'从家到学校走的总步数':'把身体弯得更矮再量',use?'不用任何已知长度':'直接省略单位'],use?'参照应与物体长度相适应，并且自己知道其大致长度。':'选择合适工具可以减少测量误差和不便。',use?'choose':'tool','choose-body-reference');
 case 7:return choice(use?'两人用自己的步长估量同一路段，步数不同，一定是路段长度变了吗？':'同一个人重复测量得到的记录略有不同，先怎样做？',use?'不一定，可能两人的步长不同':'检查姿态、起止位置和读数后再量',[use?'一定，步数不同就说明道路变长':'直接认为测量不需要工具',use?'一定，人的姓名决定长度':'只留下自己喜欢的那个数字'],use?'单位长度不同，单位个数可能不同。':'测量要检查方法并合理核对结果。',use?'method':'method','check-variation');
 case 8:return choice(use?'估量走廊长时，用身体尺应注意什么？':'比较两条实测身体长度记录，应先注意什么？',use?'尽量保持步长接近，并说明是估计':'单位是否相同、所测部位是否相同',[use?'故意每一步都长短不一':'只比较数字，不看单位',use?'把估计一律写成精确值':'只看记录顺序'],use?'身体尺估量有误差，不宜冒充精确测量。':'只有比较对象和单位清楚，记录才有意义。',use?'method':'compare','precision-and-comparison');
 default:return choice(use?'测得自己的身体尺后，怎样记录便于以后使用？':'想了解身体上不同长度之间的联系，应怎样做？',use?'写清身体尺名称和实测长度、单位':'分别测量、记录，再比较数据',[use?'只写一个数字，不记含义':'只凭记忆认为各处都一样长',use?'用别人的数字代替自己的测量':'只选择一个部位，不作比较'],use?'记录应说明用的是谁的哪种身体尺以及大致长度。':'结论应基于实际测量，不能把所有人的身体比例当作完全相同。',use?'calibrate':'compare','record-and-relate');
}}
function chain(i,v,quantity=false){const pairs=[[3,4,2],[4,6,3],[5,6,6],[6,8,8],[4,9,6],[3,8,4],[6,6,4],[5,8,8],[6,9,9],[4,8,8]],a=pairs[(i+v*3)%10][0],b=pairs[(i+v*3)%10][1],per=pairs[(i+v*3)%10][2],total=a*b,answer=total/per;switch(i){
 case 0:return num(`有${b}盒彩笔，每盒${a}支。先求一共有多少支，再按每袋${per}支装袋，能装几袋？`,answer,`先求总数${a}×${b}=${total}支，再算${total}÷${per}=${answer}袋。`,'steps','multiply-divide-chain',expr('÷',expr('×',a,b),per));
 case 1:return choice(`每盒${a}支，共${b}盒。接着要算按每袋${per}支能装几袋，第一问的哪个结果会用到？`,'彩笔的总支数',['盒子的颜色','盒子排成几行'],'后一问需要总数作为已知条件。','dependency','link-first-answer');
 case 2:return choice(`题目先问${b}盒每盒${a}支共多少支，再问每袋${per}支装几袋。解题顺序怎样？`,'先求总数，再根据总数求袋数',['先把两个包装名称相加','只算第一问就不用看第二问'],'两个问题之间有先后依赖。','dependency','order-two-questions');
 case 3:return num(`已经求出总数${total}枚，现在每${per}枚放一袋，第二问可以装几袋？`,answer,`用第一问的总数求里面有几个${per}。`,'steps','use-intermediate-result',expr('÷',total,per));
 case 4:return choice(`算出${total}枚每${per}枚可装${answer}袋后，怎样检查第二问？`,`${per}×${answer}应等于${total}`,[`${per}+${answer}应等于${total}`,`${answer}+${total}应等于${per}`],'每袋数量乘袋数，应回到总数。','check','check-second-answer');
 case 5:return choice(`有人把“${b}盒、每盒${a}支”中的盒数${b}直接当成彩笔总数，再分袋。问题在哪里？`,'没有先求出彩笔的总支数',['盒子不能装彩笔','只要用了除法就不会错'],'第一问的总数要通过数量关系求出，不能直接拿份数代替。','dependency','wrong-intermediate');
 case 6:return num(`把${total}张卡平均分给${per}个小组，每组分得多少张？再求其中2组共有多少张。`,answer*2,`先求每组${total}÷${per}=${answer}张，再求2组共${answer}+${answer}=${answer*2}张。`,'steps','divide-then-multiply',expr('×',expr('÷',total,per),2));
 case 7:return choice(`算完连续两问，怎样检查结果的意思？`,'分别说清每一步求什么，并核对单位',['只检查最后一个数字是否最大','只看是否写了两个算式'],'计算顺序、数量含义和单位都应符合题目。','check','check-meanings-and-units');
 case 8:return choice(`已知每份${a}个、${b}份。先求总数，再平均分成${per}份，第二步为什么要用除法？`,'知道总数后，要按给定份数求每份数',['所有第二问都必须用除法','因为题目里有两个问题就用除法'],'应根据第二问的平均分关系选择运算。','steps','choose-second-operation');
 default:return choice(quantity?`每盒${a}支，买了${b}盒，另有${per}张彩纸。只求彩笔总数，需要哪些条件？`:`已知总数${total}、每袋${per}。要判断袋数是否正确，需要核对哪种关系？`,quantity?`每盒${a}支和${b}盒`:'每袋数量乘袋数是否等于总数',[quantity?`${per}张彩纸和${b}盒`:'把每袋数量与袋数直接相加',quantity?`每盒${a}支和${per}张彩纸`:'只比较袋子的名称'],'始终按题目所问的数量关系选条件并检查。',quantity?'information':'check','conditions-and-checks');
}}
function organize(order,i,v){const a=2+(i+v)%4,b=2+(i+2*v)%4,total=a*b;const multiply=[12,36].includes(order);
 if(order===12&&i===2)return choice(`乘法${a}×${b}按“相同加数×个数”表示，哪种加法与它对应？`,Array(b).fill(a).join('+'),[`${a}+${b}`,Array(b+1).fill(a).join('+')],'乘法与几个相同数连加相联系。','meaning','multiplication-meaning');
 if(order===12&&i===5)return choice(`检查${a}×${b}的结果，哪种办法合理？`,`把${b}个${a}相加`,[`只计算${a}+${b}`,'把两个乘数当成两个总数'],'根据相同加数和份数检验乘法。','meaning','addition-verification');
 if(order===12&&i===8)return choice(`每组${a}个，共${b}组。整理这类问题时，应抓住什么共同特点？`,'每份同样多，求几份的总数',['物品名字必须相同','只要两个数字就直接相加'],'用数量关系联系不同情境，而不是只看物品名称。','meaning','equal-groups-connection');
 switch(i){
 case 0:return choice(multiply?'整理算式时，哪种办法便于看出相同乘数对应的变化？':'整理除法算式时，哪种办法便于看出数量规律？',multiply?'把一个乘数相同的算式排在一起':'把除数相同的算式按被除数顺序排在一起',['不看数字，按字的颜色排列','只把结果最大的算式写很多遍'],'有序整理需要明确所依据的数量条件。','organize','sort-operation-table');
 case 1:return num(multiply?`一个乘数都是${a}，另一个从${b}增加到${b+1}，积增加多少？`:`被除数从${a*b}增加到${a*(b+1)}，除数都是${a}，商增加多少？`,multiply?a:1,multiply?`多一份${a}，积就增加${a}。`:`多了一个${a}，相应多一份。`,'pattern','adjacent-table-pattern',multiply?expr('-',a*(b+1),a*b):expr('-',b+1,b));
 case 2:return choice(`根据${a}×${b}=${total}，哪道除法算式成立？`,`${total}÷${a}=${b}`,[`${total}÷${a}=${b+1}`,`${total}×${a}=${b}`],'乘法和除法之间可以互相联系。','inverse','related-operation-facts');
 case 3:return choice(`读表时，为什么先看表头“${multiply?'每份数、份数':'总数、每份数'}”？`,'先弄清每列数量的含义',['只看哪一格颜色最深','表头不影响对数字的理解'],'表头说明数字表示什么，不能只读数字。','organize','read-operation-table',null,table(multiply?['每份数','份数','总数']:['总数','每份数','份数'],multiply?[[a,b,total],[a,b+1,a*(b+1)]]:[[total,a,b],[a*(b+1),a,b+1]]));
 case 4:return choice(multiply?`把${a}×1、${a}×2、${a}×3排在一起，哪句话正确？`:`把${a}÷${a}、${2*a}÷${a}、${3*a}÷${a}排在一起，哪句话正确？`,multiply?`一个乘数不变，另一个逐次增加1`:`除数不变，被除数每次增加${a}`,['只是物品名称不同','这些算式没有可以比较的条件'],'找规律要比较不变的量和变化的量。','pattern','constant-and-changing');
 case 5:return choice(`检查${total}÷${b}的结果时，最直接用哪个关系？`,`${b}×几=${total}`,[`${b}+几=${total}`,`${total}+几=${b}`],'除法想商，可以联系对应乘法。','inverse','check-by-multiplication');
 case 6:return num(multiply?`表中每份${a}个，份数为${b}，总数这一格应填几？`:`表中总数${total}，每份${a}，份数这一格应填几？`,multiply?total:b,'根据表头对应的数量关系填写。','organize','complete-table',multiply?expr('×',a,b):expr('÷',total,a),table(multiply?['每份数','份数','总数']:['总数','每份数','份数'],multiply?[[a,b,'？']]:[[total,a,'？']]));
 case 7:return choice('只按算式长短排列，却想解释数量变化，为什么还不够？','没有按相关数量建立对应关系',['算式都必须长得一样','数字越多就表示份数越多'],'表格和整理方法应帮助看清数量关系。','organize','useful-organization');
 case 8:return choice(`已知${a}×${b}=${total}，写成${total}÷${b}时，所求的是什么？`,`${a}`,[`${a+1}`,`${total+b}`],'已知总数与其中一个乘数，可以求另一个乘数。','inverse','missing-factor-link');
 default:return num(multiply?`积依次是${a}、${2*a}、${3*a}，每次多${a}，下一项是多少？`:`除数固定为${a}，总数是${4*a}，对应的份数是多少？`,multiply?4*a:4,'根据表中相同单位数量的变化判断。','pattern','continue-quantity-pattern',multiply?expr('×',a,4):expr('÷',4*a,a));
}}
function reviewOperations(order,i,v){if(order===20){if([1,4,9].includes(i)){const p=i===1?coreItem(10,1,v):priceDivision(i===4?4:5,v);p.cap='model';return p;}const p=organize(37,i,v);p.cap=p.cap==='inverse'?'meaning':p.cap;return p;}if(order===38){const p=i<6?coreItem(10,i,v):coreItem(8,i-6,v);p.cap=p.cap==='operation'?'meaning':p.cap==='information'||p.cap==='explain'?'connections':p.cap==='model'?'meaning':p.cap==='methods'?'connections':'calculate';return p;}return null;}
export function contextItem(order,i,v=0){
 if(order<=3)return classification(order,i,v);
 if([12,36,37].includes(order))return organize(order,i,v);
 if(order===15||order===16)return divisionIntro(order,i,v);
 if(order===19)return priceDivision(i,v);
 if(order===20||order===38)return reviewOperations(order,i,v);
 if(order===21||order===22)return directions(i,v,order===22);
 if(order===23)return length(i,v,'cm');if(order===24)return length(i,v,'meter');if(order===25)return length(i,v,'segment');
 if(order===26)return estimate(i,v);
 if(order===27){const p=i===1?length(3,v,'segment'):i===7?length(5,v,'segment'):i%3===0?length(i,v,'meter'):i%3===1?length(i,v,'cm'):estimate(i,v);p.cap=['relation','meter','unit'].includes(p.cap)?'unit':['method','construction','segment'].includes(p.cap)?'ruler':p.cap==='ruler'?'ruler':'estimate';return p;}
 if(order===28||order===29)return body(i,v,order===29);
 if(order===35||order===39){const p=chain(i,v,order===39);if(order===39)p.cap=i===1?'information':p.cap==='steps'?'model':p.cap==='check'?'model':p.cap;return p;}
 if(order===40){const p=i%3===0?directions(i,v):i%3===1?length(i,v,'cm'):classification(i<5?1:3,i,v);p.cap=i%3===0?'orientation':i%3===1?'length':'classification';return p;}
 return coreItem(order,i,v);
}
