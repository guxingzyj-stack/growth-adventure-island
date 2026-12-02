import{choice,num,expr,table}from'./aligned-math-items.mjs';
export const clock=(hour,minute)=>({kind:'clock',hour,minute});
export function timeItem(order,i,v){const h=7+v,m=10+v*5,t=h+':'+String(m).padStart(2,'0'),later=h+':'+String(m+15).padStart(2,'0');
 if(order===1)switch(i){
 case 0:return choice(`钟面上短针在${h}和${h+1}之间，长针指向${2+v}，表示什么时刻？`,t,[`${h+1}:${String(m).padStart(2,'0')}`,`${h}:02`,`${h}:50`],'先按时针确定几时，再用分针所指大格乘5确定分钟。','clock','read-clock',null,clock(h,m));
 case 1:return num('钟面上相邻两个数字之间有5小格。分针从12走到3，经过多少分？',15,'分针走3个大格，每大格5分。','clock','count-minute-marks',expr('×',3,5),clock(8,15));
 case 2:return num(`1${v?'分':'时'}等于多少${v?'秒':'分'}？`,60,'时、分、秒中，相邻两个时间单位的进率是60。','units','unit-rate',{op:'constant',value:60});
 case 3:return choice('分针转一整圈，时针会怎样走？','走一个大格',['走一整圈','保持不动'],'分针一圈60分是一小时，时针走一个大格。','interpret','hands-relationship');
 case 4:return choice('钟面上通常标有1至12这12个数，共分成多少个大格？','12个',['60个','10个'],'相邻数字之间为一个大格。','clock','clock-structure');
 case 5:return choice('秒针走一整圈表示什么？','经过60秒，也就是1分',['经过12秒','经过1时'],'秒针每小格1秒，整圈60小格。','units','seconds-turn');
 case 6:return choice('记录比赛用时“1分20秒”，换成秒应怎样想？','60秒再加20秒',['12秒再加20秒','100秒再加20秒'],'1分先换成60秒，再和20秒合起来。','units','mixed-time-unit');
 case 7:return choice(`想把钟拨到${h}时半，时针应在什么位置？`,`${h}和${h+1}的正中间`,[`正好指向${h}`,`正好指向${h+1}`],'分针走半圈时，时针也走了半个大格。','interpret','hour-hand-halfway',null,clock(h,30));
 case 8:return choice('钟上最短的针通常叫什么？','时针',['分针','秒针'],'认清指针后，再结合钟面的刻度读时间。','clock','identify-hand');
 default:return choice('有人说分针从12走到1只经过1分，这个说法哪里不对？','把大格当成了小格，应为5分',['分针不表示分钟','应为60分'],'分针每小格1分，每大格5分。','interpret','correct-minute-reading');
 }
 if(order===2)switch(i){
 case 0:return choice('眨一下眼大约用1（ ），应选择哪个时间单位？','秒',['时','分'],'很短的动作通常用秒记录。','units','choose-seconds');
 case 1:return choice('一节课大约40（ ），应选择哪个时间单位？','分',['时','秒'],'课堂持续时间通常用分钟表示。','units','choose-minutes');
 case 2:return choice('夜间睡眠大约9（ ），应选择哪个时间单位？','时',['分','秒'],'较长的睡眠时段用小时表示较合适。','units','choose-hours');
 case 3:return choice('想感受1分钟有多长，哪种做法可靠？','计时60秒，记录自己完成的活动',['看别人写了多少字就算1分钟','只凭感觉，说完一句话就是1分钟'],'借助计时工具体验时长，不把不同人的速度当固定时长。','experience','measure-experience');
 case 4:return choice('两次阅读活动分别记录为35秒和50秒。哪次用时较短？','35秒的那次',['50秒的那次','用时一样长'],'同样用秒记录，可以直接比较数值。','record','compare-observations',null,table(['活动','用时'],[['第一次','35秒'],['第二次','50秒']]));
 case 5:return choice('想估计刷牙时间，怎样使估计更有依据？','先感受1分钟，再用计时工具核对',['把所有活动都写成1秒','不同活动一律写成1小时'],'先建立时长感受，再用记录修正估计。','experience','estimate-and-check');
 case 6:return choice('同一项活动昨天用2分，今天用1分40秒，怎样比较？','先把2分换成120秒再比较',['直接用2和40比较','因为2大于1，昨天一定更快'],'比较时先统一时间单位。','record','compare-different-units');
 case 7:return choice('同学们1分钟写的字数不一样，说明什么？','相同时长内完成的数量可以不同',['1分钟因人不同而变长短','字多的人1分钟一定是100秒'],'一分钟的时长固定，不同人的活动速度会不同。','experience','fixed-duration');
 case 8:return choice('做时间观察记录，哪组内容最完整？','活动名称、用时数值和时间单位',['只有一个数字','只写自己喜不喜欢'],'记录活动、数值和单位，才便于理解与比较。','record','complete-time-record');
 default:return choice('想知道跑步实际用了多久，应该从哪一刻开始计时？','开始跑时计时，到达终点时停止',['跑完后随便猜一个数','从前一天睡觉时开始'],'用明确的开始和结束测量，不能用猜测冒充实际体验。','experience','start-stop-measurement');
 }
 if(order===3)switch(i){
 case 0:return choice(`同一上午，先在${t}开始画画，再在${later}开始读书。哪项活动开始得早？`,'画画',['读书','同时开始'],'按小时再按分钟比较时刻。','order','sequence-of-activities');
 case 1:return num(`同一上午，从${t}到${later}经过多少分？`,15,'小时相同，结束分钟数减去开始分钟数。','elapsed','same-hour-duration',expr('-',m+15,m),clock(h,m));
 case 2:return num(`同一上午，从${h}时50分到${h+1}时10分，经过多少分？`,20,'先到整点10分，再过10分，共20分。','elapsed','cross-hour-duration',expr('+',10,10));
 case 3:return choice('做时间小书，哪种安排顺序清楚？','按活动发生的先后记录时刻',['按自己喜欢的颜色打乱时刻','只画图，不记录活动或时间'],'时间小书应把活动和时刻对应，并体现先后。','order','timeline-record');
 case 4:return choice(`计划${h}时30分出门，整理书包需10分，最晚何时开始整理？`,`${h}时20分`,[`${h}时40分`,`${h}时30分`],'从出门时刻向前推10分钟。','plan','backward-planning');
 case 5:return choice(`从${h}时40分到${h+1}时05分，哪种算法正确？`,'先算到整点20分，再加5分',['直接用5减40','只看小时相差1就算60分'],'跨整点时可以分段计算，不能只减分钟数字。','elapsed','duration-method');
 case 6:return choice('上午活动记录有8:10、8:05、8:20。按先后排列是哪组？','8:05、8:10、8:20',['8:20、8:10、8:05','8:10、8:20、8:05'],'小时相同，按分钟数从小到大排列。','order','sort-time-points');
 case 7:return choice('计划在10分钟内完成两项不能同时做的活动，用时分别8分和7分。如何判断？','不够，合计15分，需要调整',['够，两项中较短的是7分','够，因为8和7都比10小'],'顺序完成的活动用时要相加。','plan','check-time-budget');
 case 8:return choice('记录“8:20”表示什么？','一个时刻',['经过了8分20秒','一定完成了20分钟活动'],'时刻表示在时间线上的位置，与经过多久不同。','order','point-vs-duration');
 default:return choice('时间安排与实际记录不一致，应该怎样做？','根据实际用时修订后续计划',['把记录改成和计划一样','以后不再记录'],'计划可根据事实调整，记录应保持真实。','plan','revise-time-plan');
 }
 const forms=[
 ['想分享“我1分钟能完成什么”，哪项材料最有依据？','实际计时后的活动与数量记录',['随便猜的数字','别人的名字'],'用观察记录支持结论。','evidence','use-observed-data'],
 ['介绍一次时间研究，哪种顺序清楚？','研究问题、计时方法、记录和发现',['先讲无关故事，再跳过记录','只说答案，不说做过什么'],'把问题、方法和依据联系起来。','explain','present-investigation'],
 ['同伴测得的结果与自己不同，怎样交流合适？','先比较活动、计时方法和记录',['立刻认定对方错了','只挑与自己一样的结果'],'先核对方法和条件，再讨论差异。','evidence','compare-methods'],
 ['发现整理书包实际常用8分，原来只留3分，应该怎样调整？','根据记录多留整理时间',['坚持只留3分','把8分改写为3分'],'根据真实记录改进安排。','reflect','adjust-schedule'],
 ['讲解“1分等于60秒”，哪种说法有依据？','秒针走一圈60小格，每格1秒',['因为60比1大','所有单位都相差60'],'解释应说清单位和观察依据。','explain','explain-time-rate'],
 ['小讲堂展示时间表时，哪项信息不可少？','活动名称及对应的时间单位',['纸张的价格','作者喜欢的颜色'],'完整记录方便别人理解和核对。','evidence','readable-evidence'],
 ['小组分享后，怎样检查是否讲清楚？','请同伴根据记录复述结论并提问',['不允许任何人提问','只看声音是否最大'],'用理解和交流检查表达，不以音量判断。','explain','feedback-on-explanation'],
 ['怎样把“珍惜时间”落实到下一天？','按记录规划活动并检查执行情况',['把所有休息都取消','时间表写完后不再看'],'合理安排活动与休息，再依据记录调整。','reflect','actionable-time-plan'],
 ['要说明“第二次活动更快”，应展示什么？','两次活动相同条件下的用时记录',['只有第二次的日期','只有活动名称，没有用时'],'比较需要相关且可比较的记录。','evidence','support-a-comparison'],
 ['反思活动时，哪种总结有助于进步？','指出实际困难并提出下一次的改进方法',['只说自己永远不会','掩盖计时结果'],'反思关注具体证据与可执行的改进。','reflect','constructive-reflection']
 ];const [s,c,w,a,cap,form]=forms[i];return choice(s,c,w,a,cap,form);
}
