// 参考样例（此文件不参与正式题库加载，仅作为格式与质量基准）
KB_DATA.push({
  id: "sx-g1-s1-sample",
  subject: "数学",
  grade: 1,
  semester: 1,
  questions: [
    {
      id: "sx-g1-s1-sample-001",
      subject: "数学",
      grade: 1,
      semester: 1,
      unitId: "sx-g1-s1-u1",
      unitName: "准备课",
      kp: ["数一数", "比多少"],
      type: "choice",
      difficulty: 1,
      stem: "数一数，下面一共有几颗小星星？\n★ ★ ★ ★ ★",
      options: ["3颗", "4颗", "5颗", "6颗"],
      answer: "C",
      analysis: "一个一个地数：第1颗、第2颗、第3颗、第4颗、第5颗，一共5颗。",
      tip: "数数时可以按从左到右的顺序，指着一个数一个。",
      variant: {
        stem: "数一数，下面一共有几朵小花？\n🌸 🌸 🌸 🌸 🌸 🌸 🌸",
        options: ["5朵", "6朵", "7朵", "8朵"],
        answer: "C",
        analysis: "从左到右一个一个数，一共是7朵。"
      }
    },
    {
      id: "sx-g1-s1-sample-002",
      subject: "数学",
      grade: 1,
      semester: 1,
      unitId: "sx-g1-s1-u1",
      unitName: "准备课",
      kp: ["比多少"],
      type: "choice",
      difficulty: 2,
      stem: "小明有3支铅笔，小红有5支铅笔。谁的铅笔多？",
      options: ["小明多", "小红多", "一样多", "不能确定"],
      answer: "B",
      analysis: "把两边的数量比一比，5比3大，所以小红的铅笔多，比小明多2支。",
      variant: {
        stem: "哥哥有4个苹果，姐姐有4个苹果。谁的苹果少？",
        options: ["哥哥少", "姐姐少", "一样多", "不能确定"],
        answer: "C",
        analysis: "4和4一样大，所以两人的苹果一样多，谁也不比谁少。"
      }
    },
    {
      id: "sx-g1-s1-sample-003",
      subject: "数学",
      grade: 1,
      semester: 1,
      unitId: "sx-g1-s1-u1",
      unitName: "准备课",
      kp: ["认位置"],
      type: "choice",
      difficulty: 2,
      stem: "从左数，小明排第3；从右数，小明也排第3。这一排一共有几个人？",
      options: ["5人", "6人", "7人", "8人"],
      answer: "A",
      analysis: "小明左边有2人，右边有2人，加上小明自己，一共是2+1+2=5人。",
      variant: {
        stem: "一排小朋友，小红从左数是第4，从右数是第2。这一排一共几个人？",
        options: ["5人", "6人", "7人", "8人"],
        answer: "A",
        analysis: "小红左边3人，右边1人，加上自己，3+1+1=5人。"
      }
    },
    {
      id: "sx-g1-s1-sample-004",
      subject: "数学",
      grade: 1,
      semester: 1,
      unitId: "sx-g1-s1-u1",
      unitName: "准备课",
      kp: ["简单加法"],
      type: "fill",
      difficulty: 2,
      stem: "3个苹果和2个苹果合起来，一共是____个苹果。",
      answer: ["5|五"],
      analysis: "把两部分合起来用加法：3+2=5，一共5个苹果。",
      variant: {
        stem: "4朵花和3朵花合起来，一共是____朵花。",
        answer: ["7|七"],
        analysis: "合起来用加法：4+3=7，一共7朵花。"
      }
    },
    {
      id: "sx-g1-s1-sample-005",
      subject: "数学",
      grade: 1,
      semester: 1,
      unitId: "sx-g1-s1-u1",
      unitName: "准备课",
      kp: ["简单减法"],
      type: "choice",
      difficulty: 2,
      stem: "盘子里有5个鸡蛋，早饭吃掉了2个，还剩下几个？",
      options: ["2个", "3个", "7个", "8个"],
      answer: "B",
      analysis: "从总数里去掉吃掉的部分用减法：5-2=3，还剩3个。",
      tip: "从总数里去掉一些，求剩下多少，用减法。",
      variant: {
        stem: "书架上有6本书，借走了1本，书架上还剩几本？",
        options: ["5本", "6本", "7本", "8本"],
        answer: "A",
        analysis: "借出去一部分，求剩下用减法：6-1=5，还剩5本。"
      }
    },
    {
      id: "sx-g1-s1-sample-006",
      subject: "数学",
      grade: 1,
      semester: 1,
      unitId: "sx-g1-s1-u1",
      unitName: "准备课",
      kp: ["认识图形", "分与合"],
      type: "multi",
      difficulty: 3,
      stem: "下面哪些物体的面是圆形的？（多选）",
      options: ["硬币", "三角尺", "一元硬币", "自行车车轮", "长方形的纸"],
      answer: "ACD",
      analysis: "硬币和自行车车轮的面是圆的；三角尺是三角形，长方形的纸是长方形，所以选ACD。",
      variant: {
        stem: "下面哪些物体的面是长方形的？（多选）",
        options: ["数学书", "橡皮", "铅笔", "方格纸", "三角形卡片"],
        answer: "ABD",
        analysis: "数学书、橡皮、方格纸的面是长方形；铅笔是圆柱形，三角形卡片是三角形，所以选ABD。"
      }
    },
    {
      id: "sx-g1-s1-sample-007",
      subject: "数学",
      grade: 1,
      semester: 1,
      unitId: "sx-g1-s1-u1",
      unitName: "准备课",
      kp: ["分与合"],
      type: "fill",
      difficulty: 2,
      stem: "5可以分成2和____；5可以分成3和____。",
      answer: ["3", "2"],
      analysis: "分与合要凑成原来的数：2+3=5，所以5可以分成2和3，也可以分成3和2。",
      variant: {
        stem: "6可以分成1和____；6可以分成4和____。",
        answer: ["5", "2"],
        analysis: "1+5=6，4+2=6，分开的两部分合起来都等于6。"
      }
    },
    {
      id: "sx-g1-s1-sample-008",
      subject: "数学",
      grade: 1,
      semester: 1,
      unitId: "sx-g1-s1-u1",
      unitName: "准备课",
      kp: ["比多少", "分与合"],
      type: "choice",
      difficulty: 3,
      stem: "两根同样长的绳子，第一根剪去一半，第二根也剪去一半。两根剩下的长度相比，（ ）。",
      options: ["第一根长", "第二根长", "一样长", "无法比较"],
      answer: "C",
      analysis: "两根绳子原来一样长，剪去的一样多，剩下的也一样长，所以一样长。",
      variant: {
        stem: "两堆同样多的棋子，第一堆拿走2枚，第二堆拿走3枚。剩下的棋子相比，（ ）。",
        options: ["第一堆多", "第二堆多", "一样多", "无法比较"],
        answer: "A",
        analysis: "原来一样多，第一堆拿走的少，所以剩下的第一堆多。"
      }
    },
    {
      id: "sx-g1-s1-sample-009",
      subject: "数学",
      grade: 1,
      semester: 1,
      unitId: "sx-g1-s1-u1",
      unitName: "准备课",
      kp: ["数一数"],
      type: "short",
      difficulty: 2,
      stem: "说一说：停车场里有5辆小汽车、3辆大客车，一共停着多少辆车？你是怎么想的？",
      answer: "一共停着8辆车。因为要把两部分合起来，用加法算：5+3=8。",
      analysis: "求一共，用加法：5+3=8辆。注意要先说清是「合起来」。",
      variant: {
        stem: "树上有7只小鸟，飞走了2只，树上还剩多少只小鸟？你是怎么想的？",
        answer: "还剩5只小鸟。因为从总数里去掉飞走的，用减法算：7-2=5。",
        analysis: "从总数里去掉一部分求剩下，用减法：7-2=5。"
      }
    }
  ]
});
