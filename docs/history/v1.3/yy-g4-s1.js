// 英语 四年级上册（分片 yy-g4-s1）
KB_DATA.push({
  id: "yy-g4-s1",
  subject: "英语",
  grade: 4,
  semester: 1,
  questions: [
    {
      id: "yy-g4-s1-001",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u1",
      unitName: "Unit 1 My classroom",
      kp: ["教室与学习用品词汇"],
      type: "choice",
      difficulty: 1,
      stem: "在英语中表示「地板」的那个词是（ ）。",
      options: ["floor", "wall", "seat", "light"],
      answer: "A",
      analysis: "floor 是「地板」，是踩在脚下的那个面；wall 是「墙」，seat 是「座位」，light 是「灯」。这四个词都出现在我们的教室里，要注意区分。",
      tip: "floor 是脚下的地板，wall 是立起来的墙。",
      variant: {
        stem: "在英语中表示「窗户」的那个词是（ ）。",
        options: ["window", "wind", "winter", "win"],
        answer: "A",
        analysis: "window 是「窗户」；wind 是「风」，winter 是「冬天」，都和窗户没有关系，只是长得像。"
      }
    },
    {
      id: "yy-g4-s1-002",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u1",
      unitName: "Unit 1 My classroom",
      kp: ["日常指令用语", "教室与学习用品词汇"],
      type: "choice",
      difficulty: 2,
      stem: "「Let's clean the classroom!」这句话的意思是（ ）。",
      options: ["让我们打扫教室吧！", "让我们打扫房间吧！", "这间教室很干净。", "快到教室里来！"],
      answer: "A",
      analysis: "Let's 是「让我们」，后面接动词原形；clean the classroom 就是「打扫这间教室」。其余三项分别表示打扫房间、描述教室和叫人过来。",
      tip: "Let's + 动词原形，表示提议大家一起做某事。",
      variant: {
        stem: "「Let's clean the window!」这句话的意思是（ ）。",
        options: ["让我们擦擦窗户吧！", "让我们打开窗户吧！", "窗户有点脏。", "别擦窗户。"],
        answer: "A",
        analysis: "clean the window 是「擦窗户」；open the window 是「打开窗户」，意思完全不同，其余两项是陈述和否定。"
      }
    },
    {
      id: "yy-g4-s1-003",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u1",
      unitName: "Unit 1 My classroom",
      kp: ["There be 句型"],
      type: "choice",
      difficulty: 4,
      stem: "教室里有三张课桌、一扇门和一张讲台。下面哪一句说得完全正确？",
      options: [
        "There is a teacher's desk and three desks in the classroom.",
        "There are a teacher's desk and three desks in the classroom.",
        "There is a teacher's desk and three desk in the classroom.",
        "There are teacher's desk and three desks in the classroom."
      ],
      answer: "A",
      analysis: "There be 句型是「就近原则」：离 be 最近的是 a teacher's desk（单数），所以用 is，desks 是复数不变。B 项把单数名词和 are 搭配，C 项单复数错误，D 项少了冠词 a。",
      tip: "There be 句型看紧跟 be 后面的那个名词是单数还是复数。",
      variant: {
        stem: "教室里有一张讲台、三扇窗户和很多图片。选出正确的句子。",
        options: [
          "There is a teacher's desk and three windows in the classroom.",
          "There are a teacher's desk and three window in the classroom.",
          "There is a teacher desk and three windows in the classroom.",
          "There are teacher's desk and three windows in the classroom."
        ],
        answer: "A",
        analysis: "离 be 最近的是单数 a teacher's desk，所以用 is；后面的 windows 是复数保持不变。B 项把单数名词和 are 搭配，C 项的 teacher desk 少了所有格符号 's，D 项缺了冠词 a。"
      }
    },
    {
      id: "yy-g4-s1-004",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u1",
      unitName: "Unit 1 My classroom",
      kp: ["位置与方向介词（near / next to）"],
      type: "fill",
      difficulty: 3,
      stem: "— Where is the computer? — It's ____ the blackboard.（在黑板旁边）",
      answer: ["near|next to"],
      analysis: "near 和 next to 都能表示「在……旁边」，符合中文提示「在黑板旁边」。in 表示「在……里面」，on 表示「在……上面」，都不合题意。",
      tip: "near 和 next to 都表示「旁边」，in 表示「在里面」。",
      variant: {
        stem: "— Where is the seat? — It's ____ the door.（在门的旁边）",
        answer: ["near|next to"],
        analysis: "「在门的旁边」用 near 或 next to；behind 是「在……后面」，on 是「在……上面」，都不表示旁边。"
      }
    },
    {
      id: "yy-g4-s1-005",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u1",
      unitName: "Unit 1 My classroom",
      kp: ["颜色问答（What colour is it?）"],
      type: "choice",
      difficulty: 2,
      stem: "— What colour is the light? — It's ____.",
      options: ["black and white", "black and white.", "black or white", "white and black"],
      answer: "A",
      analysis: "两种颜色并排要用 and 连接，而且「黑白色」习惯说成 black and white。B 项多了句号，C 项用 or 表示「或者」，D 项语序反了。",
      tip: "英语里两种颜色并列用 and：black and white。",
      variant: {
        stem: "— What colour is the blackboard? — It's ____.",
        options: ["black", "a black", "the black", "blacks"],
        answer: "A",
        analysis: "问颜色回答时直接说颜色名词 black 即可；blackboard 本身就是「黑板」，不能说 a black 或 the black。"
      }
    },
    {
      id: "yy-g4-s1-006",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u1",
      unitName: "Unit 1 My classroom",
      kp: ["教室与学习用品词汇"],
      type: "choice",
      difficulty: 3,
      stem: "下面哪一个东西不是我们教室里有的？",
      options: ["blackboard", "window", "chalk", "bed"],
      answer: "D",
      analysis: "bed 是「床」，它出现在卧室而不是教室。blackboard 是黑板，window 是窗户，chalk 是粉笔，三样教室里都有。",
      variant: {
        stem: "下面哪一个东西通常不出现在教室里？",
        options: ["desk", "picture", "sofa", "computer"],
        answer: "C",
        analysis: "sofa 是「沙发」，一般放在客厅；desk（课桌）、picture（图片）、computer（电脑）都是教室里常见的物品。"
      }
    },
    {
      id: "yy-g4-s1-007",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u1",
      unitName: "Unit 1 My classroom",
      kp: ["位置与方向介词（near / next to）"],
      type: "fill",
      difficulty: 3,
      stem: "The computer is ____ the teacher's desk, and the pictures are ____ the wall.（第一空：在讲台旁边；第二空：在墙上）",
      answer: ["near|next to", "on"],
      analysis: "「在讲台旁边」用 near 或 next to；「在墙上」要用 on 表示「在……表面上」，不能用 in（在……里面）。",
      tip: "on 表示贴在表面上，in 表示在里面。",
      variant: {
        stem: "The picture is ____ the wall, and the computer is ____ the teacher's desk.（第一空：在墙上；第二空：在讲台旁边）",
        answer: ["on", "near|next to"],
        analysis: "挂在墙上用 on the wall；放在讲台旁边用 near 或 next to。两个空的位置顺序和原题相反，要注意一一对应。"
      }
    },
    {
      id: "yy-g4-s1-008",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u1",
      unitName: "Unit 1 My classroom",
      kp: ["教室与学习用品词汇"],
      type: "multi",
      difficulty: 3,
      stem: "下面哪些东西在我们的教室里能找到？（多选）",
      options: ["blackboard", "clock", "tree", "bike"],
      answer: "AB",
      analysis: "教室里通常有黑板（blackboard）和挂钟（clock），所以选 AB。tree 是大树、bike 是自行车，都是室外或家庭里的东西，不在教室里。",
      variant: {
        stem: "下面哪些东西可以在教室里找到？（多选）",
        options: ["fan", "light", "fridge", "bed"],
        answer: "AB",
        analysis: "fan 是风扇、light 是灯，教室里都有；fridge 是冰箱，bed 是床，都不在教室里，所以选 AB。"
      }
    },
    {
      id: "yy-g4-s1-009",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u1",
      unitName: "Unit 1 My classroom",
      kp: ["There be 句型"],
      type: "short",
      difficulty: 1,
      stem: "用英语写一句话，说说你的教室里有什么（至少写出两样物品），并用上 There is 或 There are。",
      answer: "There are forty desks and twenty chairs in our classroom.（参考）There are three lights and two fans in our classroom. 也可以。",
      analysis: "先确定数量用 There is 还是 There are：后面跟单数用 is，跟复数用 are；再把教室里的物品名称写上去。注意句末要有句号。",
      tip: "There be 句型：就近看 be 后面的名词，单数用 is，复数用 are。",
      variant: {
        stem: "用英语写一句话，说说你的教室里有什么东西，至少写两样。",
        answer: "There is a computer and many pictures in our classroom.（参考）There are many desks and chairs in our classroom. 也可以。",
        analysis: "同样是运用 There be 句型描述教室，注意 be 动词要和紧跟其后的名词保持一致，不会写错单复数。"
      }
    },
    {
      id: "yy-g4-s1-010",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u1",
      unitName: "Unit 1 My classroom",
      kp: ["教室与学习用品词汇", "词类辨析"],
      type: "choice",
      difficulty: 3,
      stem: "下面哪一组单词全部表示教室里可以看见的实物？",
      options: [
        "light, picture, seat",
        "near, next to, where",
        "clean, help, please",
        "white, black, blue"
      ],
      answer: "A",
      analysis: "light（灯）、picture（图画）、seat（座位）都是教室里的实物名词。B 组的 near 和 next to 是介词，where 是疑问词；C 组都是动词或礼貌用语；D 组都是颜色词，只有 A 组全是物品名词。",
      tip: "判断一类词是不是同类，先看它们在句子里做什么成分。",
      variant: {
        stem: "下面哪一组单词全部表示颜色？",
        options: [
          "white, black, blue",
          "light, picture, seat",
          "clean, help, please",
          "near, next to, where"
        ],
        answer: "A",
        analysis: "white、black、blue 都是颜色词。B 组是教室里的物品名词，C 组是动词和礼貌用语，D 组是介词和疑问词，所以选 A。"
      }
    },
    {
      id: "yy-g4-s1-011",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u2",
      unitName: "Unit 2 My schoolbag",
      kp: ["学习用品词汇"],
      type: "choice",
      difficulty: 1,
      stem: "在英语中表示「文具盒」的那个词是（ ）。",
      options: ["pencil-case", "schoolbag", "storybook", "notebook"],
      answer: "A",
      analysis: "pencil-case 是「文具盒」，中间的连字符不能漏写；schoolbag 是书包，storybook 是故事书，notebook 是笔记本。",
      tip: "pencil-case 是铅笔盒，文具盒；schoolbag 是书包。",
      variant: {
        stem: "在英语中表示「故事书」的那个词是（ ）。",
        options: ["storybook", "notebook", "maths book", "English book"],
        answer: "A",
        analysis: "storybook 是「故事书」；notebook 是笔记本，maths book 是数学书，English book 是英语书，都不是故事书。"
      }
    },
    {
      id: "yy-g4-s1-012",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u2",
      unitName: "Unit 2 My schoolbag",
      kp: ["There be 句型", "数量表达（twenty ~ fifty）"],
      type: "fill",
      difficulty: 2,
      stem: "我的书包里有一本英语书、两本故事书和一本数学书。There is ____ English book, ____ storybooks and ____ maths book in my schoolbag.",
      answer: ["an|one", "two|2", "a|one"],
      analysis: "一本用 a/an（an 用于元音音素开头的词前，如 an English book），两本用复数 two。数量后面的名词要用复数：storybooks。",
      tip: "one book → a/an book；two books → two books。",
      variant: {
        stem: "我的书包里有三本英语书和一本数学书。There are ____ English books and ____ maths book in my schoolbag.",
        answer: ["three|3", "a|one"],
        analysis: "三本英语书用复数 are 和 books；一本数学书前面用 a，所以 There are 后面出现不同数目的名词时要特别注意单复数搭配。"
      }
    },
    {
      id: "yy-g4-s1-013",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u2",
      unitName: "Unit 2 My schoolbag",
      kp: ["How many 句型", "数量表达（twenty ~ fifty）"],
      type: "choice",
      difficulty: 3,
      stem: "— How many books do you have? — I have ____.",
      options: ["twenty", "twenty book", "twelves", "twentys"],
      answer: "A",
      analysis: "How many 后面接可数名词复数，回答时直接说数量。twenty 是二十，twenty books 才带名词；twelve 是十二，twelves 不作数量词用。",
      tip: "How many 问数量，回答用数字词，不要重复名词。",
      variant: {
        stem: "— How many storybooks do you have? — I have ____.",
        options: ["fifty", "fifty storybooks", "fivethy", "fifteens"],
        answer: "A",
        analysis: "How many 问的是数量，答语直接用数量词 fifty（五十）。fifty storybooks 把名词重复了；fifteens 不是正确的数量词。"
      }
    },
    {
      id: "yy-g4-s1-014",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u2",
      unitName: "Unit 2 My schoolbag",
      kp: ["数量表达（twenty ~ fifty）"],
      type: "choice",
      difficulty: 2,
      stem: "Sarah 的书包里有一本英语书和三本故事书。她的书包里一共有几本书？",
      options: ["4", "3", "5", "2"],
      answer: "A",
      analysis: "把两部分合起来用加法：1 + 3 = 4，一共4本书。注意问的是「一共」，不能只答故事书的3本。",
      tip: "「一共」用加法：把两样的数量合起来。",
      variant: {
        stem: "John 的书包里有两本笔记本和两本故事书，他的书包里一共有几本书？",
        options: ["4", "3", "5", "2"],
        answer: "A",
        analysis: "2 + 2 = 4，一共4本。问「一共」时要把两部分都算上，不能只答2本。"
      }
    },
    {
      id: "yy-g4-s1-015",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u2",
      unitName: "Unit 2 My schoolbag",
      kp: ["学习用品词汇"],
      type: "multi",
      difficulty: 3,
      stem: "下面哪些东西属于学习用品？（多选）",
      options: ["storybook", "maths book", "candy", "notebook"],
      answer: "ABD",
      analysis: "storybook（故事书）、maths book（数学书）、notebook（笔记本）都是学习用品，所以选 ABD。candy 是糖果，属于食物，不能算学习用品。",
      variant: {
        stem: "下面哪些东西可以装进书包里带去学校？（多选）",
        options: ["English book", "candy", "pencil-case", "toy"],
        answer: "ABD",
        analysis: "英语书、糖果、文具盒都能装进书包带去学校；玩具（toy）通常太大了，不适合装进书包，所以选 ABD。"
      }
    },
    {
      id: "yy-g4-s1-016",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u2",
      unitName: "Unit 2 My schoolbag",
      kp: ["颜色问答（What colour is it?）"],
      type: "fill",
      difficulty: 3,
      stem: "我的书包是蓝白色的。My schoolbag is ____ and ____.",
      answer: ["blue", "white"],
      analysis: "两种颜色并列用 and 连接：blue and white。颜色词做表语时不用加 the，也不能写成 blue-white。",
      tip: "两种颜色并列：颜色1 and 颜色2。",
      variant: {
        stem: "我的新书包是红色和黄色的。My new schoolbag is ____ and ____.",
        answer: ["red", "yellow"],
        analysis: "同样用 and 连接两个颜色：red and yellow。注意 black and white 前面的顺序习惯是把深色放前面，但 red and yellow 两种说法都可以。"
      }
    },
    {
      id: "yy-g4-s1-017",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u2",
      unitName: "Unit 2 My schoolbag",
      kp: ["特殊疑问句（What's in ...?）"],
      type: "choice",
      difficulty: 3,
      stem: "— What's in your schoolbag? — ____",
      options: [
        "An English book, a maths book and three storybooks.",
        "An English book, a maths book and a storybook.",
        "Two English books and three maths books.",
        "A schoolbag and a storybook."
      ],
      answer: "A",
      analysis: "回答 What's in ...? 要把书包里的东西一样一样说出来，数量和名称都要对得上。B 项少了一本故事书，C 项数量顺序不对，D 项把书包本身也算进去了。",
      tip: "回答 What 的问题，要把内容逐项说清楚。",
      variant: {
        stem: "— What's in John's schoolbag? — ____",
        options: [
          "Two storybooks and a notebook.",
          "A storybook and two storybooks.",
          "Two storybook and a notebook.",
          "I have a schoolbag."
        ],
        answer: "A",
        analysis: "回答时先说物品再说数量：two storybooks and a notebook。B 项数量前后矛盾，C 项 storybook 没有用复数，D 项答非所问。"
      }
    },
    {
      id: "yy-g4-s1-018",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u2",
      unitName: "Unit 2 My schoolbag",
      kp: ["数量表达（twenty ~ fifty）"],
      type: "fill",
      difficulty: 4,
      stem: "我有很多书。— How many books do you have? — I have ____ books.（五十本）",
      answer: ["fifty|50"],
      analysis: "「五十」是 fifty，属于本单元的整十数量词。fifteen 是十五，fifth 是第五，都不符合中文提示；回答时直接填数量词即可。",
      tip: "twenty / thirty / forty / fifty 都是整十数量词。",
      variant: {
        stem: "— How many pens do you have? — I have ____ pens.（三十支）",
        answer: ["thirty|30"],
        analysis: "「三十」是 thirty。thirteen 是十三，thirtieth 是第三十，都不符合提示，注意区分整十和十几。"
      }
    },
    {
      id: "yy-g4-s1-019",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u2",
      unitName: "Unit 2 My schoolbag",
      kp: ["特殊疑问句（What's in ...?）"],
      type: "short",
      difficulty: 1,
      stem: "用英语写一写：你的书包里有什么东西？至少写三样。",
      answer: "There is an English book, a maths book and three storybooks in my schoolbag.（参考）There are two notebooks and a pencil-case in my schoolbag. 也可以。",
      analysis: "先确定用 There is 还是 There are，再列出物品和数量。可以照着课文的例子仿写，注意名词复数和句末标点。",
      tip: "写句子时先想清楚「有什么」和「有几样」。",
      variant: {
        stem: "用英语写一写：书包里有多少本书？至少写一句完整的问句和答句。",
        answer: "How many books do you have? I have six books.（参考）How many storybooks do you have? I have three storybooks. 也可以。",
        analysis: "How many 问可数名词的数量，问句用 do you have，答语用 I have 加数量词。写的时候注意问句要有问号。"
      }
    },
    {
      id: "yy-g4-s1-020",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u2",
      unitName: "Unit 2 My schoolbag",
      kp: ["词类辨析", "数量表达（twenty ~ fifty）"],
      type: "choice",
      difficulty: 2,
      stem: "下面哪一组单词全部是表示数量的数词？",
      options: [
        "twelve, thirty, fifty",
        "schoolbag, book, candy",
        "black, white, blue",
        "English, maths, Chinese"
      ],
      answer: "A",
      analysis: "twelve（十二）、thirty（三十）、fifty（五十）都能表示数量，所以选 A。B 组是物品名词，C 组是颜色词，D 组是学科名称。",
      tip: "数词用来表示多少；名词、颜色词、学科词都不表示数量。",
      variant: {
        stem: "下面哪一组单词全部表示学科名称？",
        options: [
          "English, maths, Chinese",
          "twelve, thirty, fifty",
          "black, white, blue",
          "schoolbag, book, candy"
        ],
        answer: "A",
        analysis: "English（英语）、maths（数学）、Chinese（语文）都是学科；B 组是数词，C 组是颜色，D 组是物品名词。"
      }
    }
    ,
    {
      id: "yy-g4-s1-021",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u3",
      unitName: "Unit 3 My friends",
      kp: ["朋友描述（He's tall.）"],
      type: "choice",
      difficulty: 1,
      stem: "在英语中表示「朋友」的那个词是（ ）。",
      options: ["friend", "family", "teacher", "classmate"],
      answer: "A",
      analysis: "friend 是「朋友」；family 是「家庭」，teacher 是「老师」，classmate 是「同学」，意思都和「朋友」不同。",
      tip: "friend 是朋友，family 是家人。",
      variant: {
        stem: "在英语中表示「眼镜」的那个词是（ ）。",
        options: ["glasses", "glass", "grass", "class"],
        answer: "A",
        analysis: "glasses 是「眼镜」，总是用复数形式；glass 是玻璃杯，grass 是草，class 是班级。"
      }
    },
    {
      id: "yy-g4-s1-022",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u3",
      unitName: "Unit 3 My friends",
      kp: ["形容词性物主代词（his / her）"],
      type: "choice",
      difficulty: 2,
      stem: "「他的帽子」用英语怎么说？",
      options: ["his hat", "her hat", "he hat", "his a hat"],
      answer: "A",
      analysis: "his 是「他的」，her 是「她的」，都放在名词前面当定语。he 是主格「他」，不能直接修饰名词；his a hat 多了一个 a。",
      tip: "his / her + 名词，表示「他的 / 她的……」。",
      variant: {
        stem: "「她的书包」用英语怎么说？",
        options: ["her schoolbag", "his schoolbag", "she schoolbag", "her a schoolbag"],
        answer: "A",
        analysis: "「她的」用 her；his 是「他的」，she 是主格「她」不能直接作定语，her a schoolbag 也多了冠词。"
      }
    },
    {
      id: "yy-g4-s1-023",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u3",
      unitName: "Unit 3 My friends",
      kp: ["朋友描述（He's tall.）"],
      type: "choice",
      difficulty: 3,
      stem: "「She's quiet.」这句话的意思是（ ）。",
      options: ["她很文静。", "她很安静地走了。", "她很吵闹。", "她很漂亮。"],
      answer: "A",
      analysis: "quiet 在这里表示「文静的、不爱说话的」，是人物性格或特点的形容词，quietly 才是副词。C 项吵闹与 quiet 意思相反。",
      tip: "quiet 是形容词「文静的」；quietly 是副词「安静地」。",
      variant: {
        stem: "「My friend has long hair.」这句话的意思是（ ）。",
        options: ["我的朋友留着长头发。", "我的朋友有长长的头发。", "我的朋友把头发留长了。", "我的朋友头发很脏。"],
        answer: "A",
        analysis: "have long hair 是「留着长头发」，是描述外貌的固定说法；B、C 意思虽接近但都没有体现出「他的头发是长的」这一外貌特征，D 意思完全不同。"
      }
    },
    {
      id: "yy-g4-s1-024",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u3",
      unitName: "Unit 3 My friends",
      kp: ["人物外貌与能力描述"],
      type: "fill",
      difficulty: 3,
      stem: "Zhang Peng ____ short hair. He is very ____.（第一空：短；第二空：高的）",
      answer: ["has", "tall"],
      analysis: "has 是 have 的第三人称单数形式，后面跟 hair；tall 是「高的」，用来描述身高。注意别把 has 写成 have。",
      tip: "第三人称单数用 has：He has short hair.",
      variant: {
        stem: "Amy ____ long hair. She is very ____.（第一空：长的；第二空：文静的）",
        answer: ["has", "quiet"],
        analysis: "第三人称单数用 has；quiet 表示「文静的」。两个空分别考 have 的三单形式和人物特点形容词。"
      }
    },
    {
      id: "yy-g4-s1-025",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u3",
      unitName: "Unit 3 My friends",
      kp: ["人物外貌与能力描述", "特殊疑问句（Who is he?）"],
      type: "choice",
      difficulty: 3,
      stem: "— Who is he? — He's tall and strong. He has short hair. He is Zhang Peng.",
      options: ["Zhang Peng", "John", "Sarah", "Amy"],
      answer: "A",
      analysis: "问句里已经自己说出「He is Zhang Peng」，所以被问的人就是 Zhang Peng。John 和 Sarah 是男生名，Amy 是女生名，都与题干不符。",
      tip: "答语里出现的人名，就是问题的答案。",
      variant: {
        stem: "— Who is she? — She has long hair and big eyes. She is Sarah.",
        options: ["Sarah", "Amy", "Zhang Peng", "John"],
        answer: "A",
        analysis: "答语最后一句「She is Sarah」直接给出了答案，所以选 Sarah；其余三个人名都与题干描述不符。"
      }
    },
    {
      id: "yy-g4-s1-026",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u3",
      unitName: "Unit 3 My friends",
      kp: ["人物外貌与能力描述"],
      type: "multi",
      difficulty: 3,
      stem: "下面哪些词可以用来描述人物的外貌和特点？（多选）",
      options: ["thin", "strong", "quiet", "fat"],
      answer: "ABC",
      analysis: "thin（瘦的）、strong（强壮的）、quiet（文静的）都能描述人物；fat（胖的）是相反方向的评价，课文里没有这个词，所以选 ABC。",
      variant: {
        stem: "下面哪些词可以用来描述人物的外貌和特点？（多选）",
        options: ["friendly", "clever", "polite", "hungry"],
        answer: "ABC",
        analysis: "friendly（友好的）、clever（聪明的）、polite（有礼貌的）都是人物特点词；hungry（饥饿的）说的是身体的感觉，不是人物特点，所以选 ABC。"
      }
    },
    {
      id: "yy-g4-s1-027",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u3",
      unitName: "Unit 3 My friends",
      kp: ["人物外貌与能力描述"],
      type: "choice",
      difficulty: 4,
      stem: "下面哪一组搭配是正确的？",
      options: [
        "long hair, strong, friendly",
        "long hairs, strong, friendly",
        "long hair, strongs, friendly",
        "long hair, strong, friendlies"
      ],
      answer: "A",
      analysis: "hair 表示头发时通常是不可数名词，不加 s；strong 和 friendly 都是形容词，原形直接使用，不加 s 或 -ly。",
      tip: "hair 作「头发」讲时一般不加 s。",
      variant: {
        stem: "下面哪一组搭配是正确的？",
        options: [
          "short hair, thin, quiet",
          "short hairs, thin, quiet",
          "short hair, thins, quiets",
          "short hair, thin, quiets"
        ],
        answer: "A",
        analysis: "hair 不加 s；thin 和 quiet 是形容词，要用原形，不能加 -s。"
      }
    },
    {
      id: "yy-g4-s1-028",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u3",
      unitName: "Unit 3 My friends",
      kp: ["形容词性物主代词（his / her）"],
      type: "fill",
      difficulty: 4,
      stem: "My friend is a boy. ____ hair is short. He is very friendly and he has glasses.",
      answer: ["His"],
      analysis: "句中说的是男孩，男孩的头发要用「他的」his。her 用于女孩，he 是主格「他」不能直接放在名词前修饰 hair。",
      tip: "先判断是男孩还是女孩，再选 his 或 her。",
      variant: {
        stem: "My friend is a girl. ____ hair is long. She is very quiet and she has a big head.",
        answer: ["Her"],
        analysis: "句中说的是女孩，所以用 her。his 用于男孩，she 也不能直接修饰 hair。"
      }
    },
    {
      id: "yy-g4-s1-029",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u3",
      unitName: "Unit 3 My friends",
      kp: ["人物外貌与能力描述"],
      type: "short",
      difficulty: 2,
      stem: "用英语介绍你的好朋友：他或她叫什么名字，有什么外貌特点？（写 2～3 句话）",
      answer: "His name is Zhang Peng. He is tall and strong. He has short hair and glasses.（参考）She is Amy. She has long hair and big eyes. 也可以。",
      analysis: "先介绍名字，再用一个 He's / She's + 形容词的结构说特点，最后用 He has / She has 说外貌。注意 he 和 she 不要用混。",
      tip: "介绍人：名字 + He's/She's + 形容词 + He/She has + 外貌。",
      variant: {
        stem: "用英语向别人介绍你的好朋友，要说出他的名字和两个特点。（写 2～3 句话）",
        answer: "This is my friend, John. He is short and thin. He has short hair and a big head.（参考）This is Sarah. She is kind and quiet. She has long hair. 也可以。",
        analysis: "介绍朋友可以先说 This is my friend，再补充特点。句型 He's/She's + 形容词 和 He/She has + 名词 是本单元的重点。"
      }
    },
    {
      id: "yy-g4-s1-030",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u3",
      unitName: "Unit 3 My friends",
      kp: ["朋友描述（He's tall.）", "特殊疑问句（Who is he?）"],
      type: "choice",
      difficulty: 2,
      stem: "你想知道坐在你旁边的同学叫什么名字，下面哪一句问法最合适？",
      options: ["Who is he?", "What's he like?", "How old is he?", "Where is he?"],
      answer: "A",
      analysis: "问「他是谁」用 Who is he?；What's he like? 问的是性格特点（高高的、友好的等），How old is he? 问年龄，Where is he? 问地点。",
      tip: "Who 问「是谁」，What 问「怎么样」，How old 问年龄，Where 问地点。",
      variant: {
        stem: "你想知道老师是个怎样的人（如高高的、很和蔼），下面哪一句问法最合适？",
        options: ["What's he like?", "Who is he?", "How old is he?", "What is he?"],
        answer: "A",
        analysis: "问人物特点用 What's he like?；Who is he? 问名字，How old is he? 问年龄，What is he? 的问法不完整，答语会不清楚。"
      }
    },
    {
      id: "yy-g4-s1-031",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u4",
      unitName: "Unit 4 My body",
      kp: ["身体部位"],
      type: "choice",
      difficulty: 1,
      stem: "在英语中表示「鼻子」的那个词是（ ）。",
      options: ["nose", "mouse", "rose", "note"],
      answer: "A",
      analysis: "nose 是「鼻子」；mouse 是老鼠，rose 是玫瑰，note 是笔记或便条，都不是身体部位。",
      tip: "nose 是鼻子，读音和 mouse、rose 很像，注意区分。",
      variant: {
        stem: "在英语中表示「耳朵」的那个词是（ ）。",
        options: ["ear", "bear", "eat", "eye"],
        answer: "A",
        analysis: "ear 是「耳朵」；bear 是熊，eat 是吃，eye 是眼睛，都与耳朵不同。"
      }
    },
    {
      id: "yy-g4-s1-032",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u4",
      unitName: "Unit 4 My body",
      kp: ["祈使句（Touch your ...）"],
      type: "choice",
      difficulty: 2,
      stem: "「Touch your nose!」这句话的意思是（ ）。",
      options: ["摸摸你的鼻子！", "你的鼻子受伤了！", "用鼻子闻一闻！", "别碰鼻子！"],
      answer: "A",
      analysis: "Touch 是动词「触摸」，your nose 是「你的鼻子」，这是一个祈使句，表示让人做某事。B、C、D 意思都不符合。",
      tip: "祈使句用动词原形开头，表示「请做某事」。",
      variant: {
        stem: "「Touch your ear!」这句话的意思是（ ）。",
        options: ["摸摸你的耳朵！", "你的耳朵很脏！", "用耳朵听一听！", "把耳朵捂起来！"],
        answer: "A",
        analysis: "同样表示触摸身体部位，Touch your ear 就是「摸摸你的耳朵」。"
      }
    },
    {
      id: "yy-g4-s1-033",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u4",
      unitName: "Unit 4 My body",
      kp: ["身体部位"],
      type: "choice",
      difficulty: 3,
      stem: "下面哪一组词全部是身体部位？",
      options: ["arm, hand, leg", "arm, hand, desk", "hand, leg, book", "leg, desk, pen"],
      answer: "A",
      analysis: "arm（手臂）、hand（手）、leg（腿）都是身体部位；desk 是课桌，book 是书，pen 是笔，都不是身体部位。",
      tip: "body、head、face、eye、ear、nose、mouth、arm、hand、finger、leg、foot 都是身体部位。",
      variant: {
        stem: "下面哪一个词不是身体部位？",
        options: ["finger", "head", "chair", "foot"],
        answer: "C",
        analysis: "chair 是「椅子」，属于家具；finger（手指）、head（头）、foot（脚）都是身体部位。"
      }
    },
    {
      id: "yy-g4-s1-034",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u4",
      unitName: "Unit 4 My body",
      kp: ["身体部位", "There be 句型"],
      type: "fill",
      difficulty: 3,
      stem: "This is my body. My ____ is small.（我的嘴很小）",
      answer: ["mouth"],
      analysis: "mouth 是「嘴」；nose 是鼻子，ear 是耳朵，eye 是眼睛，都不符合中文提示「嘴」。这里用 My + 身体部位名词。",
      tip: "My + 身体部位名词，表示「我的……」。",
      variant: {
        stem: "This is my body. My ____ is big.（我的头很大）",
        answer: ["head"],
        analysis: "head 是「头」；face 是脸，body 是身体，arm 是手臂，都不符合「头」的意思。"
      }
    },
    {
      id: "yy-g4-s1-035",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u4",
      unitName: "Unit 4 My body",
      kp: ["日常指令用语"],
      type: "choice",
      difficulty: 3,
      stem: "「Let's make a puppet!」这句话的意思是（ ）。",
      options: ["我们来做个木偶吧！", "我们来做个蛋糕吧！", "木偶不见了！", "我喜欢木偶。"],
      answer: "A",
      analysis: "make 是「做」，a puppet 是「一个木偶」，Let's + 动词原形表示提议一起做某事。其余三项分别表示做蛋糕、丢失和单纯喜欢。",
      tip: "Let's + 动词原形 + 名词，表示提议一起动手做。",
      variant: {
        stem: "「Let's make a birthday card!」这句话的意思是（ ）。",
        options: ["我们来做一张生日贺卡吧！", "我们来做一张贺卡生日吧！", "生日快乐！", "这张贺卡是买的。"],
        answer: "A",
        analysis: "make a birthday card 是「做一张生日贺卡」，单词顺序不能颠倒；B 项语序错误，C 是祝福语，D 与提议无关。"
      }
    },
    {
      id: "yy-g4-s1-036",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u4",
      unitName: "Unit 4 My body",
      kp: ["身体部位"],
      type: "multi",
      difficulty: 3,
      stem: "下面哪些词指的都是身体上「手」的部分？（多选）",
      options: ["hand", "finger", "arm", "foot"],
      answer: "ABC",
      analysis: "hand 是手，finger 是手指，arm 是手臂，都和手有关；foot 是脚，不属于手的部分，所以选 ABC。",
      variant: {
        stem: "下面哪些词都属于头部和脸部的部位？（多选）",
        options: ["head", "eye", "nose", "leg"],
        answer: "ABC",
        analysis: "head 是头，eye 是眼睛，nose 是鼻子，都在头部；leg 是腿，属于下半身，所以选 ABC。"
      }
    },
    {
      id: "yy-g4-s1-037",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u4",
      unitName: "Unit 4 My body",
      kp: ["身体部位"],
      type: "fill",
      difficulty: 4,
      stem: "「手指」的英文是 ____，「脚」的英文是 ____。",
      answer: ["finger", "foot"],
      analysis: "finger 是「手指」，foot 是「脚（连着脚趾的整只脚）」。本单元只学了 finger，没有学 toe（脚趾），所以第二空只能填 foot。",
      tip: "finger = 手指；foot = 脚。",
      variant: {
        stem: "「手臂」的英文是 ____，「手」的英文是 ____。",
        answer: ["arm", "hand"],
        analysis: "arm 是手臂（肩到手腕的部分），hand 是手（手掌和手指）。两个词的顺序不能互换。"
      }
    },
    {
      id: "yy-g4-s1-038",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u4",
      unitName: "Unit 4 My body",
      kp: ["身体部位"],
      type: "fill",
      difficulty: 4,
      stem: "按从上到下的顺序填入正确的身体部位：head, ____, nose, mouth, ____.",
      answer: ["eye|eyes", "hand|arm"],
      analysis: "按从上到下的顺序，头下面是眼睛，眼睛下面是鼻子，再下面是嘴，最后可以是手或手臂。所以两个空分别填 eye 和 hand（或 arm）。",
      tip: "从上到下：head → eye → nose → mouth → …",
      variant: {
        stem: "填入正确的身体部位：head, neck, ____, leg, ____.",
        answer: ["body|body.", "foot"],
        analysis: "按从上到下的顺序，脖子下面是身体，再下面是腿，最后是脚。注意答案用小写英文单词填写。"
      }
    },
    {
      id: "yy-g4-s1-039",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u4",
      unitName: "Unit 4 My body",
      kp: ["身体部位", "祈使句（Touch your ...）"],
      type: "short",
      difficulty: 2,
      stem: "请你当小老师，写出 5 个身体部位的英文单词，并给其中两个写上中文意思。",
      answer: "head（头）, eye（眼睛）, nose（鼻子）, mouth（嘴）, hand（手）, arm（手臂）, leg（腿）, foot（脚）任选五个即可。",
      analysis: "可以按从头到脚的顺序写，这样不容易漏也不会重复。写完后用中文对照检查一下每个词的意思是否对应。",
      tip: "按从上到下的顺序记身体部位：head → face → eye → ear → nose → mouth → arm → hand → leg → foot。",
      variant: {
        stem: "用英语写三句祈使句，让同桌指出你的头、鼻子和手。",
        answer: "Touch your head! Touch your nose! Touch your hand! （意思分别是：摸摸你的头！摸摸你的鼻子！摸摸你的手！）",
        analysis: "祈使句用动词原形开头：Touch + your + 身体部位名词，每句开头字母要大写，句末用感叹号更符合课堂口令的语气。"
      }
    },
    {
      id: "yy-g4-s1-040",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u4",
      unitName: "Unit 4 My body",
      kp: ["身体部位", "祈使句（Touch your ...）"],
      type: "choice",
      difficulty: 5,
      stem: "下面哪一组句子全部是正确的英语句子？",
      options: [
        "Touch your nose. Touch your ear.",
        "Touch your nose. Touch your ears.",
        "Touch your noses. Touch your ear.",
        "Touch you nose. Touch your ear."
      ],
      answer: "A",
      analysis: "身体部位名词在祈使句中用单数：nose、ear；B 项 ears 复数、C 项 noses 复数都不合适，D 项把 your 写成 you，语法错误。",
      tip: "祈使句里指身体的一个部位时用单数形式。",
      variant: {
        stem: "下面哪一组句子全部是正确的英语句子？",
        options: [
          "Let's make a puppet. Touch your face.",
          "Let's make a puppets. Touch your faces.",
          "Let's makes a puppet. Touch your face.",
          "Let's make a puppet. Touch you face."
        ],
        answer: "A",
        analysis: "Let's 后接动词原形 make，a puppet 是单数；B 项名词复数错误，C 项 makes 形式错误，D 项缺 your。"
      }
    }
    ,
    {
      id: "yy-g4-s1-041",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u5",
      unitName: "Unit 5 Do you have a pen?",
      kp: ["一般疑问句与简答（Do you have ...?）"],
      type: "choice",
      difficulty: 1,
      stem: "— Do you have a pen? — Yes, I ____.",
      options: ["do", "does", "am", "is"],
      answer: "A",
      analysis: "问句用 Do you have ...?，肯定回答是 Yes, I do.，否定回答是 No, I don't.。回答里必须用和问句一样的助动词 do。",
      tip: "Do 开头的问句：Yes, I do. / No, I don't.",
      variant: {
        stem: "— Do you have a ruler? — No, I ____.",
        options: ["don't", "doesn't", "am not", "isn't"],
        answer: "A",
        analysis: "Do 开头的问句否定回答用 don't：No, I don't.。doesn't 用于第三人称单数，isn't 用于 be 动词。"
      }
    },
    {
      id: "yy-g4-s1-042",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u5",
      unitName: "Unit 5 Do you have a pen?",
      kp: ["文具词汇"],
      type: "fill",
      difficulty: 2,
      stem: "在英语中表示「蜡笔」的单词是 ____（提示：一支蜡笔叫 a crayon）。",
      answer: ["crayon"],
      analysis: "crayon 是「蜡笔」，一支用单数 a crayon，多支才用 crayons。pen 是钢笔，pencil 是铅笔，都不是蜡笔。",
      tip: "a crayon 一支蜡笔，crayons 多支蜡笔。",
      variant: {
        stem: "在英语中表示「橡皮」的单词是 ____（提示：可以擦掉铅笔字的那个）。",
        answer: ["eraser"],
        analysis: "eraser 是「橡皮」；erase 是动词「擦掉」，erasers 是复数形式，这里要的是单数 eraser。"
      }
    },
    {
      id: "yy-g4-s1-043",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u5",
      unitName: "Unit 5 Do you have a pen?",
      kp: ["一般疑问句与简答（Do you have ...?）"],
      type: "choice",
      difficulty: 3,
      stem: "— ____ you have a maths book? — Yes, I do.",
      options: ["Do", "Are", "Is", "Have"],
      answer: "A",
      analysis: "回答里有 do，说明问句也要用 Do。Are 用于 be 动词问句（Are you ...?），Is 用于单数第三人称，Have 不能单独作一般疑问句的助动词。",
      tip: "听到答语里的 do / don't，问句就用 Do / Don't。",
      variant: {
        stem: "— ____ you have a computer? — No, I don't.",
        options: ["Do", "Are", "Does", "Is"],
        answer: "A",
        analysis: "答语是 No, I don't.，问句必须用 Do you have ...?；Are 和 Is 属于 be 动词问句，Does 用于第三人称单数。"
      }
    },
    {
      id: "yy-g4-s1-044",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u5",
      unitName: "Unit 5 Do you have a pen?",
      kp: ["特殊疑问句（What do you have?）"],
      type: "fill",
      difficulty: 3,
      stem: "— What do you have? — I have a ____ and a ____.（第一空：尺子；第二空：铅笔盒）",
      answer: ["ruler", "pencil-case"],
      analysis: "What do you have? 问「你有什么」，答语用 I have + 物品。尺子是 ruler，铅笔盒是 pencil-case，中间连字符不能漏。",
      tip: "I have 后面的物品要用单数，多件物品之间用 and 连接。",
      variant: {
        stem: "— What do you have? — I have an ____ and three ____.（第一空：橡皮；第二空：蜡笔）",
        answer: ["eraser", "crayons"],
        analysis: "三支蜡笔要用复数 crayons；一块橡皮用单数 eraser，前面用 an（因为读音以元音音素开头）。"
      }
    },
    {
      id: "yy-g4-s1-045",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u5",
      unitName: "Unit 5 Do you have a pen?",
      kp: ["一般疑问句与简答（Can I have ...?）"],
      type: "choice",
      difficulty: 3,
      stem: "— Can I have some water? — ____",
      options: ["Sorry, you can't.", "Yes, I can.", "Here you are.", "Thank you."],
      answer: "A",
      analysis: "Can I have ...? 是在请求，回答同意用 Yes, you can. 或 Here you are.，不同意用 Sorry, you can't.。这里 A 项是恰当的拒绝回答；B 项答非所问（I 指说话人自己）。",
      tip: "Can I have ...? 的否定回答用 Sorry, you can't.",
      variant: {
        stem: "— Can I have a book? — ____",
        options: ["Yes, you can. Here you are.", "Sorry, you can't.", "No, I don't.", "You're welcome."],
        answer: "A",
        analysis: "同意并且把东西递过去时说 Yes, you can. Here you are.；B 项是不同意；C 项用 do 回答不合语境；D 项是回应谢谢。"
      }
    },
    {
      id: "yy-g4-s1-046",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u5",
      unitName: "Unit 5 Do you have a pen?",
      kp: ["文具词汇"],
      type: "short",
      difficulty: 3,
      stem: "请写出三个学习用品的英文单词，并在后面写出它们的中文意思。",
      answer: "pencil（铅笔）, ruler（尺子）, eraser（橡皮）任选三个即可；也可以写 crayon（蜡笔）、book（书）、pencil-case（文具盒）。",
      analysis: "本单元要会写铅笔盒、尺子、橡皮、蜡笔、书、钢笔、铅笔等文具名称。写的时候先写英文单词，空一格再写中文意思，注意 crayon、eraser 的拼写。",
      tip: "pencil-case 文具盒 / ruler 尺子 / eraser 橡皮 / crayon 蜡笔。",
      variant: {
        stem: "请写出三个身体部位的英文单词，并在后面写出它们的中文意思。",
        answer: "head（头）, eye（眼睛）, nose（鼻子）任选三个即可；也可以写 mouth（嘴）、hand（手）、arm（手臂）。",
        analysis: "本单元的身体部位词有 head、face、eye、ear、nose、mouth、arm、hand、finger、leg、foot 等。写的时候注意 ear 和 eye 不要混淆。"
      }
    },
    {
      id: "yy-g4-s1-047",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u5",
      unitName: "Unit 5 Do you have a pen?",
      kp: ["一般疑问句与简答（Do you have ...?）"],
      type: "choice",
      difficulty: 2,
      stem: "下面哪一组问答搭配是正确的？",
      options: [
        "— Do you have a pen? — Yes, I do.",
        "— Do you have a pen? — Yes, I am.",
        "— Do you have a pen? — No, I am not.",
        "— Do you have a pen? — Yes, I does."
      ],
      answer: "A",
      analysis: "Do 开头的问句，主语是 I 时答语用 do 或 don't，所以 A 正确。B、C 用 am / am not 回答是 be 动词问句的答法，D 的 does 只能用于第三人称单数。",
      tip: "Do 问句 → I do / I don't；Are 问句 → I am / I'm not。",
      variant: {
        stem: "下面哪一组问答搭配是正确的？",
        options: [
          "— Do you have a ruler? — No, I don't.",
          "— Do you have a ruler? — No, I am not.",
          "— Do you have a ruler? — No, I doesn't.",
          "— Do you have a ruler? — Yes, I don't."
        ],
        answer: "A",
        analysis: "否定回答必须与问句的助动词一致：No, I don't.。B 用 am，C 用 doesn't，D 把肯定和否定搞反了。"
      }
    },
    {
      id: "yy-g4-s1-048",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u5",
      unitName: "Unit 5 Do you have a pen?",
      kp: ["文具词汇"],
      type: "fill",
      difficulty: 4,
      stem: "补全单词：p____（钢笔），r____r（尺子），e____（橡皮）",
      answer: ["en", "ule", "raser"],
      analysis: "pen 是钢笔，ruler 是尺子，eraser 是橡皮。注意 ruler 的拼写是 u-l-e-r，eraser 中间是 -as-，不要写成 eraser 之外的形状。",
      tip: "pen 钢笔 / ruler 尺子 / eraser 橡皮 / crayon 蜡笔。",
      variant: {
        stem: "补全单词：b____k（书），p____cil（铅笔），c____on（蜡笔）",
        answer: ["oo", "en", "ray"],
        analysis: "book 是书，pencil 是铅笔，crayon 是蜡笔。pencil 中间是 -en-，crayon 中间是 -ray-，容易拼错。"
      }
    },
    {
      id: "yy-g4-s1-049",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u5",
      unitName: "Unit 5 Do you have a pen?",
      kp: ["一般疑问句与简答（Do you have ...?）"],
      type: "short",
      difficulty: 2,
      stem: "用英语写一段小对话，问同学有没有尺子，并作出回答。",
      answer: "— Do you have a ruler? — Yes, I do. / No, I don't. （参考）— Do you have a pencil and an eraser? — Yes, I do. I have a ruler, too. 也可以。",
      analysis: "问句用 Do you have ...?，答语用 Yes, I do. 或 No, I don't.。写的时候注意句首字母大写，句末要有标点。",
      tip: "一问一答的格式：Do you have ...? — Yes, I do. / No, I don't.",
      variant: {
        stem: "用英语写一段小对话，问同学有没有橡皮，并作出回答。",
        answer: "— Do you have an eraser? — No, I don't. — Do you have a crayon? — Yes, I do. Here you are.（参考）",
        analysis: "注意 eraser 前用 an，crayon 前用 a。连续问的时候可以先问一个得到否定回答，再问一个得到肯定回答。"
      }
    },
    {
      id: "yy-g4-s1-050",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u5",
      unitName: "Unit 5 Do you have a pen?",
      kp: ["一般疑问句与简答（Do you have ...?）", "情景交际"],
      type: "choice",
      difficulty: 5,
      stem: "你想向同桌借一支笔，下面哪一句最合适？",
      options: [
        "Excuse me, can I have a pen?",
        "How many pens do you have?",
        "Do you have a pen? Thank you!",
        "Here you are, a pen."
      ],
      answer: "A",
      analysis: "向别人要东西要用 Can I have ...?，并在句首加 Excuse me 表示打扰。B 是问数量，C 先问后谢不符合礼貌用语习惯（应先 Can I have），D 是把东西给别人。",
      tip: "借东西：Excuse me, can I have ...? — Sure. / Sorry, you can't.",
      variant: {
        stem: "你有一把尺子，同桌向你借，下面哪一句是你给出的正确回答？",
        options: [
          "Sure. Here you are.",
          "No, I don't. Thank you.",
          "How many rulers?",
          "I have a ruler."
        ],
        answer: "A",
        analysis: "同意并且把东西递过去时回答 Sure. Here you are.；B 把否定和道谢混在一起，C 答非所问，D 只是陈述自己有什么，没有回应对方的请求。"
      }
    },
    {
      id: "yy-g4-s1-051",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u6",
      unitName: "Recycle & Review",
      kp: ["教室与学习用品词汇", "文具词汇"],
      type: "choice",
      difficulty: 1,
      stem: "下面哪一组词全部是教室里和书包里常见的物品？",
      options: ["desk, pen, book", "desk, pen, happy", "desk, pen, strong", "desk, pen, near"],
      answer: "A",
      analysis: "desk（课桌）、pen（钢笔）、book（书）都是物品名词；happy 是「开心的」，strong 是「强壮的」，near 是「在……旁边」，都不能作这类物品。",
      tip: "先判断词是「东西」还是「性质 / 位置」，再作答。",
      variant: {
        stem: "下面哪一组词全部表示人物的特点？",
        options: ["tall, friendly, strong", "desk, pen, book", "black, white, blue", "near, next to, where"],
        answer: "A",
        analysis: "tall（高的）、friendly（友好的）、strong（强壮的）都是描述人物的形容词；B 组是物品，C 组是颜色，D 组是介词和疑问词。"
      }
    },
    {
      id: "yy-g4-s1-052",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u6",
      unitName: "Recycle & Review",
      kp: ["一般疑问句与简答（Do you have ...?）", "特殊疑问句（What do you have?）"],
      type: "choice",
      difficulty: 2,
      stem: "— What do you have in your schoolbag? — ____",
      options: [
        "I have an English book and a ruler.",
        "Yes, I do.",
        "It's near the door.",
        "I'm fine, thank you."
      ],
      answer: "A",
      analysis: "What do you have ...? 是特殊疑问句，要用 I have ... 回答，不能用 Yes / No。B 是对一般疑问句的回答，C 是回答 Where 的，D 是问候语的答语。",
      tip: "特殊疑问句不能用 Yes / No 回答。",
      variant: {
        stem: "— What's in your classroom? — ____",
        options: [
          "There are forty desks and many chairs.",
          "Yes, it is.",
          "It's black and white.",
          "I like it."
        ],
        answer: "A",
        analysis: "What's in ...? 要用 There be 句型回答；B 是对 Is it ...? 的回答，C 是对 What colour 的回答，D 表示喜好，都不对应问句。"
      }
    },
    {
      id: "yy-g4-s1-053",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u6",
      unitName: "Recycle & Review",
      kp: ["There be 句型", "数量表达（twenty ~ fifty）"],
      type: "fill",
      difficulty: 3,
      stem: "我们教室里有三十张课桌和一台电脑。There are ____ desks and ____ computer in our classroom.",
      answer: ["thirty|30", "a|one"],
      analysis: "三十张课桌用复数 thirty desks；一台电脑用单数 a computer。这里 There are 后面出现了单复数不同的名词，要分别看清每一组名词。",
      tip: "There be 的单复数看紧跟 be 的那个名词，其余名词照常用自己的单复数。",
      variant: {
        stem: "我的书包里有一本英语书和四十本故事书。There is ____ English book and ____ storybooks in my schoolbag.",
        answer: ["an|one", "forty|40"],
        analysis: "第一组是单数用 is，第二组是复数用 are；数量词 forty 后面名词也用复数 storybooks。"
      }
    },
    {
      id: "yy-g4-s1-054",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u6",
      unitName: "Recycle & Review",
      kp: ["朋友描述（He's tall.）", "人物外貌与能力描述"],
      type: "choice",
      difficulty: 3,
      stem: "Zhang Peng is my friend. ____ has short hair and ____ is tall.",
      options: ["He, he", "He, him", "Him, he", "His, he"],
      answer: "A",
      analysis: "句首作主语要用主格 He，第二个空作主语也用 he；him 是宾格，his 是物主代词，都不能作句子的主语。",
      tip: "句子的主语用主格：I / you / he / she / it。",
      variant: {
        stem: "Amy is my friend. ____ has long hair. ____ is quiet.",
        options: ["She, she", "She, her", "Her, she", "Hers, she"],
        answer: "A",
        analysis: "两个空都作主语，都要用人称代词主格 She。her 是宾格／物主代词，hers 表示「她的东西」，都不能直接作主语。"
      }
    },
    {
      id: "yy-g4-s1-055",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u6",
      unitName: "Recycle & Review",
      kp: ["文具词汇", "身体部位"],
      type: "multi",
      difficulty: 3,
      stem: "下面哪些词是本册学过的学习用品或身体部位？（多选）",
      options: ["pencil-case", "ruler", "finger", "shoulder"],
      answer: "ABC",
      analysis: "pencil-case（文具盒）、ruler（尺子）是学习用品，finger（手指）是身体部位；shoulder（肩膀）本册没有学到，所以选 ABC。",
      variant: {
        stem: "下面哪些词是本册学过的身体部位？（多选）",
        options: ["arm", "leg", "elbow", "foot"],
        answer: "ABD",
        analysis: "arm（手臂）、leg（腿）、foot（脚）都在本册的身体部位词里；elbow（手肘）本册没有学过，所以选 ABD。"
      }
    },
    {
      id: "yy-g4-s1-056",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u6",
      unitName: "Recycle & Review",
      kp: ["位置与方向介词（near / next to）", "一般疑问句与简答（Do you have ...?）"],
      type: "choice",
      difficulty: 4,
      stem: "下面哪一组问答意思和句型都正确？",
      options: [
        "— Do you have a book? — Yes, I do. It's near the window.",
        "— Do you have a book? — Yes, I am. It's near the window.",
        "— Where is your book? — Yes, I do. It's near the window.",
        "— Do you have a book? — No, I don't. It's near the window."
      ],
      answer: "A",
      analysis: "Do 开头的问句答语必须是 I do / I don't，B 错；Where 问句不能用 Yes / No 回答，C 错；D 明明说「有书」却答 No，前后矛盾。",
      tip: "答题时先看问句的关键词，再选对应的答语，别让前后句子打架。",
      variant: {
        stem: "下面哪一组问答意思和句型都正确？",
        options: [
          "— Where is your schoolbag? — It's near the door.",
          "— Where is your schoolbag? — Yes, it is.",
          "— Do you have a schoolbag? — It's near the door.",
          "— Do you have a schoolbag? — Yes, I am."
        ],
        answer: "A",
        analysis: "Where 问句用 It is / It's 回答地点；B 用 Yes / No 回答特殊疑问句不对，C 用地点回答一般疑问句不对，D 的答语和助动词不匹配。"
      }
    },
    {
      id: "yy-g4-s1-057",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u6",
      unitName: "Recycle & Review",
      kp: ["词类辨析", "朋友描述（He's tall.）"],
      type: "fill",
      difficulty: 1,
      stem: "补全句子：My friend is very ____. She has long hair and she is ____.（第一空：漂亮的；第二空：友善的）",
      answer: ["pretty", "kind"],
      analysis: "pretty 是「漂亮的」，kind 是「友善的」，两个空都要填形容词原形。中文提示里「……的」前面是形容词，空格里就填对应的英文形容词。",
      tip: "中文提示是「……的」时，空里通常填形容词。",
      variant: {
        stem: "补全句子：John is very ____. He is tall and he is very ____.（第一空：高的；第二空：强壮的）",
        answer: ["tall", "strong"],
        analysis: "tall 是「高的」，strong 是「强壮的」，都是描述人物的形容词，用原形填写即可。"
      }
    },
    {
      id: "yy-g4-s1-058",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u6",
      unitName: "Recycle & Review",
      kp: ["特殊疑问句（Who is he?）", "人物外貌与能力描述"],
      type: "choice",
      difficulty: 4,
      stem: "你想介绍照片上的男孩，下面哪一句话的说法最完整？",
      options: [
        "He's my friend. He's tall and strong. He has short hair.",
        "He's tall and strong.",
        "He has short hair.",
        "This is a boy."
      ],
      answer: "A",
      analysis: "介绍人物一般先说明是谁（He's my friend / He's Zhang Peng），再说特点，最后说外貌。A 三句话完整；B、C 只说了部分信息，D 没有说出任何特点。",
      tip: "介绍人：是谁 → 什么样 → 长什么样，三步走。",
      variant: {
        stem: "你想介绍照片上的女孩，下面哪一句话的说法最完整？",
        options: [
          "She's Amy. She's kind and quiet. She has long hair.",
          "She's kind and quiet.",
          "She has long hair.",
          "This is a girl."
        ],
        answer: "A",
        analysis: "同样按「是谁—什么样—长什么样」的顺序介绍，A 句把三方面都说了，其余选项信息不完整。"
      }
    },
    {
      id: "yy-g4-s1-059",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u6",
      unitName: "Recycle & Review",
      kp: ["综合运用"],
      type: "short",
      difficulty: 2,
      stem: "用英语写三句话介绍你的教室：教室有什么物品、你的好朋友是什么样的人。",
      answer: "There are forty desks and twenty chairs in our classroom. This is my classroom. My friend Zhang Peng is tall and strong.（参考）也可以写 There is a big blackboard in our classroom. He has short hair and glasses. 等。",
      analysis: "先写教室（用 There be 句型），再写好朋友（用 He's/She's + 形容词 和 He/She has + 外貌）。句子之间用句号连接，注意每句开头大写。",
      tip: "复习时把本册的三个大句型连起来：There be 介绍物品，He/She has 说外貌，He's/She's + 形容词说特点。",
      variant: {
        stem: "用英语写三句话介绍你的书包和你的好朋友。",
        answer: "There are two storybooks and a maths book in my schoolbag. My schoolbag is blue and white. My friend Amy is quiet and she has long hair.（参考）",
        analysis: "书包用 There's / There are 和颜色句型描述，好朋友用 He's/She's 和 He/She has 描述，把两种句型合起来写就可以。"
      }
    },
    {
      id: "yy-g4-s1-060",
      subject: "英语",
      grade: 4,
      semester: 1,
      unitId: "yy-g4-s1-u6",
      unitName: "Recycle & Review",
      kp: ["综合运用", "词类辨析"],
      type: "choice",
      difficulty: 5,
      stem: "下面哪一组单词按「物品名词、形容词、介词」排列是正确的？",
      options: [
        "book, friendly, near",
        "friendly, book, near",
        "book, near, friendly",
        "near, book, friendly"
      ],
      answer: "A",
      analysis: "book 是物品名词，friendly 是形容词，near 是介词，所以顺序是「book, friendly, near」。其余三种排列都不符合题目要求的词类顺序。",
      tip: "先给每个词贴上词类标签，再按要求排序。",
      variant: {
        stem: "下面哪一组单词按「介词、物品名词、形容词」排列是正确的？",
        options: [
          "near, schoolbag, strong",
          "schoolbag, near, strong",
          "strong, schoolbag, near",
          "near, strong, schoolbag"
        ],
        answer: "A",
        analysis: "near 是介词，schoolbag 是物品名词，strong 是形容词，顺序与题目要求一致。其余选项都调错了位置。"
      }
    }
  ]
});
