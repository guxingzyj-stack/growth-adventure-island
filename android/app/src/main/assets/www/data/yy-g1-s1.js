// 英语 一年级上册（分片 yy-g1-s1）
KB_DATA.push({
  id: "yy-g1-s1",
  subject: "英语",
  grade: 1,
  semester: 1,
  questions: [
    {
      id: "yy-g1-s1-001",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u1",
      unitName: "Unit 1 Hello!",
      kp: ["问候语与自我介绍"],
      type: "choice",
      difficulty: 1,
      stem: "见到老师，你最合适的问候语是（ ）。",
      options: ["Goodbye!", "Hello!", "Thank you!", "Sorry!"],
      answer: "B",
      analysis: "Hello! 和 Hi! 都是打招呼用语，用来和别人见面时问好。Goodbye! 是告别语，Thank you! 是道谢语，Sorry! 是道歉语，都不符合“见面问好”的情境。",
      tip: "见面问好用 Hello! 或 Hi!，离开时说 Goodbye! 或 Bye!。",
      variant: {
        stem: "走进教室见到同学，你可以用哪句话打招呼？",
        options: ["Bye!", "Hi!", "You're welcome.", "How old are you?"],
        answer: "B",
        analysis: "Hi! 是你好，用在见面打招呼；Bye! 是再见；You're welcome. 是对 Thank you 的回答；How old are you? 是问年龄，都不能用来打招呼。"
      }
    },
    {
      id: "yy-g1-s1-002",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u1",
      unitName: "Unit 1 Hello!",
      kp: ["告别用语", "问候语与自我介绍"],
      type: "choice",
      difficulty: 1,
      stem: "放学的时候和老师说再见，应该说（ ）。",
      options: ["Hello!", "Thank you!", "Good morning!", "Goodbye!"],
      answer: "D",
      analysis: "Goodbye! 或 Bye! 表示告别，常用在放学、下课或分别的时候。Hello! 是见面问候，Good morning! 只在早上使用。",
      variant: {
        stem: "早上到学校见到老师，你应该说（ ）。",
        options: ["Good morning!", "Good night!", "Goodbye!", "Thank you!"],
        answer: "A",
        analysis: "早上问好用 Good morning!；Good night! 是晚上道别；Goodbye! 用于分别；Thank you! 用于道谢。"
      }
    },
    {
      id: "yy-g1-s1-003",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u1",
      unitName: "Unit 1 Hello!",
      kp: ["上午与下午的问候"],
      type: "choice",
      difficulty: 2,
      stem: "“Good morning!” 应该在什么时候说？",
      options: ["早上", "中午", "下午", "晚上"],
      answer: "A",
      analysis: "morning 是“早上”，所以 Good morning! 用在上午问好；下午要用 Good afternoon!，晚上用 Good evening!。",
      tip: "看到 morning 就想到“早上”，看到 afternoon 就想到“下午”。",
      variant: {
        stem: "下午见到同学，下面哪句问候最合适？",
        options: ["Good morning!", "Good afternoon!", "Goodbye!", "Sorry!"],
        answer: "B",
        analysis: "下午是 afternoon，所以问好用 Good afternoon!；Good morning! 只能用在一早，Goodbye! 是告别语。"
      }
    },
    {
      id: "yy-g1-s1-004",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u1",
      unitName: "Unit 1 Hello!",
      kp: ["致谢与回应用语"],
      type: "choice",
      difficulty: 2,
      stem: "同学帮你捡起了铅笔，你应该说（ ）。",
      options: ["You're welcome.", "Hello!", "Thank you!", "Goodbye!"],
      answer: "C",
      analysis: "别人帮助你，要说 Thank you!（谢谢）。You're welcome. 是别人说谢谢时你的回答，Hello! 和 Goodbye! 分别用于见面和告别。",
      variant: {
        stem: "你对老师说“Thank you!”，老师最合适的回答是（ ）。",
        options: ["Good morning!", "I'm nine.", "Sit down!", "You're welcome."],
        answer: "D",
        analysis: "别人道谢时回答 You're welcome.（不客气）。其余三项分别用于问好、介绍年龄和发出指令，都不回应谢谢。"
      }
    },
    {
      id: "yy-g1-s1-005",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u1",
      unitName: "Unit 1 Hello!",
      kp: ["自我介绍", "英文名字"],
      type: "choice",
      difficulty: 2,
      stem: "“Hello! I'm Li Ming.” 这句话的意思是（ ）。",
      options: ["再见！我是李明。", "谢谢！我是李明。", "对不起！我是李明。", "你好！我是李明。"],
      answer: "D",
      analysis: "Hello! 是你好，I'm 是我是，后面接自己的名字，所以整句是“你好！我是李明。”。Goodbye 是再见，Thank you 是谢谢，Sorry 是对不起。",
      variant: {
        stem: "“Hi! I'm Amy.” 这句话的意思是（ ）。",
        options: ["嗨！我九岁。", "再见！我是艾米。", "我是艾米的妈妈。", "嗨！我是艾米。"],
        answer: "D",
        analysis: "Hi 是嗨，I'm 后面接名字 Amy，所以是“嗨！我是艾米。”。说年龄要用 I'm nine，说家人要用 She's my mother."
      }
    },
    {
      id: "yy-g1-s1-006",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u1",
      unitName: "Unit 1 Hello!",
      kp: ["上午与下午的问候"],
      type: "fill",
      difficulty: 2,
      stem: "早上向老师问好，要说 Good ____（早上）。",
      answer: ["morning"],
      analysis: "morning 表示“早上”，和 good 组成 Good morning!，专用于上午问好，所以填 morning。",
      variant: {
        stem: "跟朋友分别时可以说 ____（再见）。",
        answer: ["Bye|Goodbye|bye|goodbye"],
        analysis: "告别用 Bye! 或 Goodbye!，两种说法都对，注意句首字母要大写。"
      }
    },
    {
      id: "yy-g1-s1-007",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u1",
      unitName: "Unit 1 Hello!",
      kp: ["自我介绍", "物主代词"],
      type: "fill",
      difficulty: 3,
      stem: "介绍自己的名字，可以说 ____ name's Sarah.（我的名字是萨拉）",
      answer: ["My"],
      analysis: "英文里说“我的名字是……”用 My name's…，My 表示“我的”，所以空里填 My。",
      variant: {
        stem: "介绍自己是杰克，应说 I'm ____.（杰克）",
        answer: ["Jack"],
        analysis: "I'm 是我是，后面直接接自己的名字，杰克是 Jack，所以填 Jack。"
      }
    },
    {
      id: "yy-g1-s1-008",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u1",
      unitName: "Unit 1 Hello!",
      kp: ["英文名字", "自我介绍"],
      type: "fill",
      difficulty: 3,
      stem: "I'm ____.（我的名字是莉莉）",
      answer: ["Lily|Lili"],
      analysis: "I'm 后面接名字，莉莉的英文是 Lily（也可写作 Lili），所以填 Lily。",
      variant: {
        stem: "I'm ____.（我的名字是吴玉斌）",
        answer: ["Wu Yubin|Wuyubin"],
        analysis: "吴玉斌的英文名字是 Wu Yubin，写的时候两个单词之间要空一格。"
      }
    },
    {
      id: "yy-g1-s1-009",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u1",
      unitName: "Unit 1 Hello!",
      kp: ["问候语与自我介绍"],
      type: "multi",
      difficulty: 3,
      stem: "下面哪些话是打招呼或者告别的用语？（多选）",
      options: ["Hello!", "Goodbye!", "Good morning!", "Thank you!"],
      answer: "ABC",
      analysis: "Hello! 是见面问候，Goodbye! 是告别，Good morning! 是早上问好，这三个都属于打招呼或告别用语，所以选 ABC。D 项 Thank you! 是道谢语，用在别人帮助你之后，不属于打招呼或告别，所以排除。",
      variant: {
        stem: "下面哪些句子是介绍自己的？（多选）",
        options: ["I'm Sarah.", "I'm nine.", "My name's Mike.", "I'm fine."],
        answer: "ACD",
        analysis: "I'm Sarah. 和 My name's Mike. 都直接说出了自己的名字，属于自我介绍，I'm fine. 是回答“身体好吗”，B 项 I'm nine. 说的是年龄，是介绍年龄而不是介绍自己，所以选 ACD。"
      }
    },
    {
      id: "yy-g1-s1-010",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u1",
      unitName: "Unit 1 Hello!",
      kp: ["问候语与自我介绍", "身体状况的问答"],
      type: "choice",
      difficulty: 3,
      stem: "同学问“How are you?”，下面哪句回答最合适？",
      options: ["I'm nine.", "My name's Sarah.", "I'm fine, thank you.", "Goodbye!"],
      answer: "C",
      analysis: "How are you? 是问“你好吗”，所以要回答身体怎么样，I'm fine, thank you. 表示“我很好，谢谢”。I'm nine. 回答年龄，My name's 回答名字，Goodbye! 是告别，都答非所问。",
      variant: {
        stem: "同桌今天生病了，老师问“How are you?”，他应该回答（ ）。",
        options: ["I'm fine, thank you.", "I'm ten.", "I'm not fine.", "Goodbye!"],
        answer: "C",
        analysis: "生病了身体不舒服，要说 I'm not fine.（我不太好）。答成 I'm fine, thank you. 与事实不符，其余两项是年龄和告别语，都不合适。"
      }
    },
    {
      id: "yy-g1-s1-011",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u1",
      unitName: "Unit 1 Hello!",
      kp: ["问候语与自我介绍"],
      type: "choice",
      difficulty: 4,
      stem: "看对话，选出最合适的一句。\nA: Hello! I'm Amy.\nB: Hi! I'm Wu Bin.\nB: ____",
      options: ["Goodbye!", "Nice to meet you!", "How many books?", "Stand up!"],
      answer: "B",
      analysis: "两个人第一次互相报了名字，最自然的一句是 Nice to meet you!（很高兴认识你）。Goodbye! 是告别，How many books? 是问数量，Stand up! 是课堂指令，都不符合初次见面的情境。",
      variant: {
        stem: "看对话，选出最合适的一句。\nA: Hi! I'm John.\nB: Hello! I'm Mike.\nA: ____",
        options: ["How old are you?", "Sit down!", "Nice to meet you!", "Thank you!"],
        answer: "C",
        analysis: "初次见面互相介绍后说 Nice to meet you! 最合适。How old are you? 问年龄，Sit down! 是指令，Thank you! 用于道谢，都不合适。"
      }
    },
    {
      id: "yy-g1-s1-012",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u1",
      unitName: "Unit 1 Hello!",
      kp: ["自我介绍", "问候语与自我介绍"],
      type: "short",
      difficulty: 3,
      stem: "用英语向一位新同学介绍自己，至少写三句话。",
      answer: "Hello! I'm ... . I'm a student. Nice to meet you!（例如：Hello! I'm Wang Fang. I'm a student. Nice to meet you!）",
      analysis: "自我介绍的一般顺序是：先打招呼 Hello!，再说 I'm + 名字，然后说说自己是谁（a student / a boy / a girl），最后可以说 Nice to meet you!。注意 I'm 后面接名字，句末要有句号。",
      tip: "Hello! → I'm + 名字 → I'm a + 身份 → Nice to meet you!",
      variant: {
        stem: "用英语向老师问好，并说出自己的名字和年龄（至少三句）。",
        answer: "Good morning! I'm ... . I'm nine. Thank you!（例如：Good morning! I'm Li Ming. I'm nine. Thank you!）",
        analysis: "先根据时间用 Good morning! 问好，再用 I'm + 名字介绍自己，用 I'm + 数字说年龄，最后可以说 Thank you! 表示礼貌。注意 I'm 后面要跟名字或数字。"
      }
    },

    {
      id: "yy-g1-s1-013",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u2",
      unitName: "Unit 2 Colours",
      kp: ["颜色词汇"],
      type: "choice",
      difficulty: 1,
      stem: "苹果通常是红色的，“红色”用英语怎么说？",
      options: ["red", "green", "blue", "black"],
      answer: "A",
      analysis: "red 是红色；green 是绿色，blue 是蓝色，black 是黑色，所以选 red。",
      tip: "红 red 绿 green 蓝 blue，黄 yellow 一起来记忆。",
      variant: {
        stem: "小草是绿色的，“绿色”用英语怎么说？",
        options: ["yellow", "green", "white", "brown"],
        answer: "B",
        analysis: "green 是绿色，和 red（红）、yellow（黄）、white（白）都是本单元要记的颜色词。"
      }
    },
    {
      id: "yy-g1-s1-014",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u2",
      unitName: "Unit 2 Colours",
      kp: ["颜色词汇"],
      type: "choice",
      difficulty: 1,
      stem: "香蕉是黄色的，“黄色”用英语怎么说？",
      options: ["brown", "yellow", "black", "blue"],
      answer: "B",
      analysis: "yellow 是黄色；brown 是棕色，black 是黑色，blue 是蓝色，所以选 yellow。",
      variant: {
        stem: "牛奶是白色的，“白色”用英语怎么说？",
        options: ["red", "green", "yellow", "white"],
        answer: "D",
        analysis: "white 是白色，其余三项分别是红、绿、黄，都是本单元学过的颜色词。"
      }
    },
    {
      id: "yy-g1-s1-015",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u2",
      unitName: "Unit 2 Colours",
      kp: ["颜色与物品搭配"],
      type: "choice",
      difficulty: 2,
      stem: "“Look! It's a black cat.” 这句话里 black 的意思是（ ）。",
      options: ["白色的", "棕色的", "红色的", "黑色的"],
      answer: "D",
      analysis: "black 是黑色的，后面 cat 是猫，整句是“看！这是一只黑猫。”。white 是白，brown 是棕，red 是红，都不符合。",
      variant: {
        stem: "“Look at the brown bear.” 中 brown 的意思是（ ）。",
        options: ["蓝色的", "黄色的", "棕色的", "绿色的"],
        answer: "C",
        analysis: "brown 是棕色的，bear 是熊，整句说的是“棕色的熊”。"
      }
    },
    {
      id: "yy-g1-s1-016",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u2",
      unitName: "Unit 2 Colours",
      kp: ["颜色与物品搭配", "It's a... 句型"],
      type: "choice",
      difficulty: 3,
      stem: "妈妈买了一个黄颜色的梨，下面哪句话说得对？",
      options: ["It's brown.", "It's green.", "It's yellow.", "It's black."],
      answer: "C",
      analysis: "梨是黄颜色的，所以用 yellow 说“它是黄色的”。句型是 It's + 颜色词，选项只有 C 与事实相符。",
      variant: {
        stem: "你看到一只蓝色的鸟，下面哪句话说得对？",
        options: ["It's red.", "It's blue.", "It's white.", "It's brown."],
        answer: "B",
        analysis: "鸟是蓝色的，用 It's blue. 表达；It's 是 it is 的缩写，后面加颜色词。"
      }
    },
    {
      id: "yy-g1-s1-017",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u2",
      unitName: "Unit 2 Colours",
      kp: ["I see... 句型"],
      type: "choice",
      difficulty: 3,
      stem: "“I see a green tree.” 这句话的意思是（ ）。",
      options: ["我有一棵绿色的树。", "我想种一棵树。", "我看见一棵绿色的树。", "绿色的树很高。"],
      answer: "C",
      analysis: "I see 是“我看见”，后面接看到的东西，a green tree 是“一棵绿色的树”，所以整句是“我看见一棵绿色的树。”。",
      variant: {
        stem: "“I see a yellow bird.” 这句话的意思是（ ）。",
        options: ["我看见一只黄色的鸟。", "我有一只黄色的鸟。", "这只鸟会飞。", "鸟是黄色的。"],
        answer: "A",
        analysis: "I see 表示“我看见”，a yellow bird 是“一只黄色的鸟”，合起来就是“我看见一只黄色的鸟。”。"
      }
    },
    {
      id: "yy-g1-s1-018",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u2",
      unitName: "Unit 2 Colours",
      kp: ["颜色词汇"],
      type: "choice",
      difficulty: 4,
      stem: "下面哪个颜色词没有在本单元出现过？",
      options: ["red", "green", "purple", "brown"],
      answer: "C",
      analysis: "本单元学过的颜色有 red、green、yellow、blue、black、brown、white，只有 purple（紫色）没学过，所以选 C。",
      variant: {
        stem: "下面哪个颜色词是本单元学过的？",
        options: ["pink", "blue", "grey", "gold"],
        answer: "B",
        analysis: "本单元学过 red、green、yellow、blue、black、brown、white，其中只有 blue 出现过；pink（粉）、grey（灰）、gold（金）都没有学过。"
      }
    },
    {
      id: "yy-g1-s1-019",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u2",
      unitName: "Unit 2 Colours",
      kp: ["颜色词的位置", "I see... 句型"],
      type: "choice",
      difficulty: 5,
      stem: "下面哪一句的语序是正确的？",
      options: ["I see a red apple.", "I see red a apple.", "I see an apple red.", "I see a reds apple."],
      answer: "A",
      analysis: "英语名词前要放形容词，所以是 a red apple。B 把颜色词放到了名词后面，C 把颜色词放到了句尾，D 的 reds 用错了形式，正确语序只有 A。",
      tip: "英语像“戴帽子”一样：颜色词戴在名词前面。",
      variant: {
        stem: "下面哪个说法符合英语的习惯语序？",
        options: ["I see big a elephant.", "I see an elephant big.", "I see a bigs elephant.", "I see a big elephant."],
        answer: "D",
        analysis: "big 是形容词，要放在名词 elephant 前面，还要用 a（辅音音素开头）加名词，所以 D 正确。"
      }
    },
    {
      id: "yy-g1-s1-020",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u2",
      unitName: "Unit 2 Colours",
      kp: ["颜色词汇"],
      type: "fill",
      difficulty: 2,
      stem: "天空是蓝色的，The sky is ____（蓝色）。",
      answer: ["blue"],
      analysis: "blue 是蓝色，填在 is 后面构成“天空是蓝色的”。注意句首 The 已经大写，填入的单词也要小写。",
      variant: {
        stem: "雪是白色的，The snow is ____（白色）。",
        answer: ["white"],
        analysis: "white 是白色，snow 是雪，填 white 后句子表示“雪是白色的”。"
      }
    },
    {
      id: "yy-g1-s1-021",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u2",
      unitName: "Unit 2 Colours",
      kp: ["颜色词汇"],
      type: "fill",
      difficulty: 3,
      stem: "写出“黄色”的英文：____。",
      answer: ["yellow"],
      analysis: "黄色是 yellow，注意 y 是小写字母开头，写成 Yellow 也表示专有名词，这里应写成 yellow。",
      variant: {
        stem: "写出“蓝色”的英文：____。",
        answer: ["blue"],
        analysis: "蓝色是 blue，b 和 l 都要写清楚，拼写时注意不要漏字母。"
      }
    },
    {
      id: "yy-g1-s1-022",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u2",
      unitName: "Unit 2 Colours",
      kp: ["颜色与物品搭配", "It's a... 句型"],
      type: "fill",
      difficulty: 4,
      stem: "Look! It's a ____（黑色的）____（猫）。",
      answer: ["black", "cat"],
      analysis: "第一个空填表示颜色的 black，第二个空填表示动物的 cat，连起来就是 Look! It's a black cat.（看！这是一只黑猫。）",
      variant: {
        stem: "Look! It's a ____（棕色的）____（熊）。",
        answer: ["brown", "bear"],
        analysis: "第一个空填颜色 brown，第二个空填动物 bear，组成“一只棕色的熊”。两个空分别对应两个意思，要按顺序填。"
      }
    },
    {
      id: "yy-g1-s1-023",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u2",
      unitName: "Unit 2 Colours",
      kp: ["I see... 句型"],
      type: "multi",
      difficulty: 3,
      stem: "下面哪些句子用了“I see...”的句型？（多选）",
      options: ["I see a red apple.", "I like a green tree.", "I see a black cat.", "I have a yellow bag."],
      answer: "AC",
      analysis: "A 和 C 都是“I see + 颜色 + 名词”，用了 I see... 的句型，所以选 AC。B 说“喜欢”，D 说“有”，句型完全不同，因此排除。",
      variant: {
        stem: "下面哪些句子表示“看见……”？（多选）",
        options: ["I see a blue bird.", "I am a student.", "I see a white sheep.", "I have a red pen."],
        answer: "AC",
        analysis: "I see 意思是“我看见”，A 和 C 都表示看见某样东西；B 是自我介绍，D 表示“我有”，都不表示看见，所以选 AC。"
      }
    },
    {
      id: "yy-g1-s1-024",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u2",
      unitName: "Unit 2 Colours",
      kp: ["颜色词汇", "I see... 句型"],
      type: "short",
      difficulty: 3,
      stem: "用英语说说你教室里看到的两种颜色（写完整句子）。",
      answer: "I see a black board and a green tree.（示例：I see a red apple and a yellow banana.）",
      analysis: "用 I see + a + 颜色 + 名词来描述看到的颜色。答案不唯一，只要句型正确、颜色用本单元学过的词即可。",
      tip: "I see a + 颜色 + 名词。",
      variant: {
        stem: "用英语说说你最喜欢的颜色，并说说用它形容什么（写两句）。",
        answer: "My favourite colour is blue. I like a blue kite.（示例：My favourite colour is red. I like a red apple.）",
        analysis: "第一句用 My favourite colour is + 颜色词，第二句用 I like a + 颜色 + 名词，注意颜色词要放在名词前面。"
      }
    },

    {
      id: "yy-g1-s1-025",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u3",
      unitName: "Unit 3 Look at me!",
      kp: ["身体部位词汇"],
      type: "choice",
      difficulty: 1,
      stem: "“眼睛”用英语怎么说？",
      options: ["ear", "eye", "nose", "mouth"],
      answer: "B",
      analysis: "eye 是眼睛，ear 是耳朵，nose 是鼻子，mouth 是嘴巴，所以选 eye。",
      tip: "eye 眼睛，ear 耳朵，nose 鼻子，mouth 嘴巴。",
      variant: {
        stem: "“鼻子”用英语怎么说？",
        options: ["eye", "leg", "nose", "arm"],
        answer: "C",
        analysis: "nose 是鼻子；eye 是眼睛，leg 是腿，arm 是手臂。"
      }
    },
    {
      id: "yy-g1-s1-026",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u3",
      unitName: "Unit 3 Look at me!",
      kp: ["身体部位词汇"],
      type: "choice",
      difficulty: 1,
      stem: "“手”用英语怎么说？",
      options: ["head", "foot", "hand", "face"],
      answer: "C",
      analysis: "hand 是手，head 是头，foot 是脚，face 是脸，所以选 hand。",
      variant: {
        stem: "“脚”用英语怎么说？",
        options: ["foot", "hand", "arm", "body"],
        answer: "A",
        analysis: "foot 是脚；hand 是手，arm 是手臂，body 是身体。"
      }
    },
    {
      id: "yy-g1-s1-027",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u3",
      unitName: "Unit 3 Look at me!",
      kp: ["How are you? 问候语"],
      type: "choice",
      difficulty: 2,
      stem: "别人问“How are you?”，下面哪句回答最合适？",
      options: ["I'm nine.", "My name's Sarah.", "Goodbye!", "I'm fine, thank you."],
      answer: "D",
      analysis: "How are you? 问“你好吗”，回答身体情况用 I'm fine, thank you.。I'm nine. 回答年龄，My name's 回答名字，Goodbye! 是告别，都答非所问。",
      variant: {
        stem: "老师问“How are you?”，下面哪句回答不对？",
        options: ["I'm fine, thank you.", "I'm not fine.", "I'm eight.", "How old are you?"],
        answer: "D",
        analysis: "How old are you? 是问年龄，不能用来回答“身体好吗”，所以 D 不对；A、B 都是回答身体情况，C 回答年龄但答非所问。"
      }
    },
    {
      id: "yy-g1-s1-028",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u3",
      unitName: "Unit 3 Look at me!",
      kp: ["常用指令（Stand up / Sit down）"],
      type: "choice",
      difficulty: 2,
      stem: "“Stand up!” 的意思是（ ）。",
      options: ["站起来", "坐下", "举手", "拍手"],
      answer: "A",
      analysis: "stand 是站，up 是起来，所以 Stand up! 是“站起来！”；Sit down! 才是“坐下！”。",
      tip: "up 是起来，down 是下去：stand up 站起来，sit down 坐下。",
      variant: {
        stem: "“Sit down!” 的意思是（ ）。",
        options: ["站起来", "摸摸头", "坐下", "看这里"],
        answer: "C",
        analysis: "sit 是坐，down 是向下，所以 Sit down! 表示“坐下！”；Stand up! 才是“站起来！”。"
      }
    },
    {
      id: "yy-g1-s1-029",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u3",
      unitName: "Unit 3 Look at me!",
      kp: ["常用指令（Stand up / Sit down）", "祈使句（Let's...）"],
      type: "choice",
      difficulty: 3,
      stem: "老师让全班同学起立，最合适的英语指令是（ ）。",
      options: ["Sit down, please.", "Look at me, please.", "Touch your nose, please.", "Stand up, please."],
      answer: "D",
      analysis: "“站起来”对应 Stand up，sit down 是坐下，Look at me 是“看着我”，Touch your nose 是“摸鼻子”，只有 D 表示起立。",
      variant: {
        stem: "老师让大家安静地坐下，最合适的英语指令是（ ）。",
        options: ["Stand up, please.", "Touch your ear, please.", "Sit down, please.", "Goodbye, please."],
        answer: "C",
        analysis: "“坐下”用 Sit down，stand up 是起立，Touch your ear 是摸耳朵，Goodbye 是告别语，都不符合要求。"
      }
    },
    {
      id: "yy-g1-s1-030",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u3",
      unitName: "Unit 3 Look at me!",
      kp: ["身体部位词汇", "Look at me! 祈使句"],
      type: "fill",
      difficulty: 3,
      stem: "指着自己的脸说：“Look at my ____.”（我的脸）",
      answer: ["face"],
      analysis: "face 是脸，Look at my face. 意思是“看看我的脸”，所以填 face。",
      variant: {
        stem: "指着自己的头说：“Look at my ____.”（我的头）",
        answer: ["head"],
        analysis: "head 是头，Look at my head. 意思是“看看我的头”，所以填 head。"
      }
    },
    {
      id: "yy-g1-s1-031",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u3",
      unitName: "Unit 3 Look at me!",
      kp: ["常用指令（Stand up / Sit down）", "身体部位词汇"],
      type: "fill",
      difficulty: 2,
      stem: "老师说“摸摸你的耳朵”，英语是“Touch your ____.”",
      answer: ["ear"],
      analysis: "ear 是耳朵，Touch your ear. 就是“摸摸你的耳朵”，所以填 ear。",
      variant: {
        stem: "老师说“摸摸你的手”，英语是“Touch your ____.”",
        answer: ["hand"],
        analysis: "hand 是手，Touch your hand. 意思是“摸摸你的手”，所以填 hand。"
      }
    },
    {
      id: "yy-g1-s1-032",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u3",
      unitName: "Unit 3 Look at me!",
      kp: ["身体部位词汇"],
      type: "fill",
      difficulty: 3,
      stem: "“我的身体”用英语说成“my ____”。",
      answer: ["body"],
      analysis: "body 是身体，my body 意思是“我的身体”，所以填 body。",
      variant: {
        stem: "“我的手臂”用英语说成“my ____”。",
        answer: ["arm"],
        analysis: "arm 是手臂，my arm 意思是“我的手臂”，所以填 arm。"
      }
    },
    {
      id: "yy-g1-s1-033",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u3",
      unitName: "Unit 3 Look at me!",
      kp: ["祈使句（Let's...）", "常用指令（Stand up / Sit down）"],
      type: "multi",
      difficulty: 3,
      stem: "下面哪些句子是老师上课时发出的指令？（多选）",
      options: ["Stand up!", "Sit down!", "How are you?", "Touch your nose."],
      answer: "ABD",
      analysis: "Stand up!、Sit down!、Touch your nose. 都是祈使句，直接告诉别人做什么，属于课堂指令，所以选 ABD。C 项 How are you? 是问句，用来询问对方的情况，不是指令，所以排除。",
      variant: {
        stem: "下面哪些句子是祈使句？（多选）",
        options: ["Look at me!", "Touch your ear!", "Who's that boy?", "Sit down, please."],
        answer: "ABD",
        analysis: "祈使句以动词开头，直接发出命令或请求，A、B、D 都是这样；C 项 Who's that boy? 是疑问句，要回答，所以排除。"
      }
    },
    {
      id: "yy-g1-s1-034",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u3",
      unitName: "Unit 3 Look at me!",
      kp: ["身体部位词汇", "常用指令（Stand up / Sit down）"],
      type: "short",
      difficulty: 4,
      stem: "做“听指令做动作”的游戏：老师发三个指令（Stand up! / Sit down! / Touch your nose.），请把听到的三个指令按顺序写下来，并写一个你最喜欢的身体部位。",
      answer: "Stand up! Sit down! Touch your nose!（示例；最后再写：My favourite body part is my head.）",
      analysis: "指令句是祈使句，动词开头、句末用感叹号或句号。写的时候要按听到的顺序排列，并注意 Stand up 和 Sit down 意思相反，不能写错。",
      tip: "祈使句：动词开头，句末加感叹号更有精神。",
      variant: {
        stem: "用英语写出你身上五个部位的名称（如：head, eye, nose, mouth, ear），再写一句话介绍你最喜欢的部位。",
        answer: "head, eye, nose, mouth, ear. I like my eyes.（示例：I like my hands.）",
        analysis: "先写出学过的身体部位单词，注意单词之间用逗号隔开；再说一句 I like my + 部位，表示自己最喜欢哪个部位。"
      }
    },

    {
      id: "yy-g1-s1-035",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u3",
      unitName: "Unit 3 Look at me!",
      kp: ["Look at me! 祈使句"],
      type: "choice",
      difficulty: 3,
      stem: "“Look at me!” 这句话的意思是（ ）。",
      options: ["我很好！", "看看我！", "我是学生！", "再见！"],
      answer: "B",
      analysis: "look 是“看”，at me 是“看我”，Look at me! 是让别人看自己，意思是“看看我！”。I'm fine. 是回答身体情况，I'm a student. 是自我介绍，Goodbye! 是告别，都不符合。",
      tip: "祈使句让别人做事：Look at me! / Touch your nose!",
      variant: {
        stem: "“Touch your ear.” 这句话的意思是（ ）。",
        options: ["看看我的耳朵。", "摸摸你的耳朵。", "站直身体。", "你的耳朵很小。"],
        answer: "B",
        analysis: "Touch 是“触摸”，your ear 是“你的耳朵”，所以整句是“摸摸你的耳朵。”"
      }
    },
    {
      id: "yy-g1-s1-036",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u3",
      unitName: "Unit 3 Look at me!",
      kp: ["身体部位词汇", "物主代词"],
      type: "choice",
      difficulty: 4,
      stem: "在句子“Touch your nose.”中，“your”的意思是（ ）。",
      options: ["我的", "你的", "他的", "这个"],
      answer: "B",
      analysis: "your 表示“你的”，my 表示“我的”，his 表示“他的”，this 表示“这个”。这里 Touch your nose. 是让别人摸自己的鼻子，所以用 your。",
      variant: {
        stem: "在句子“Look at my head.”中，“my”的意思是（ ）。",
        options: ["你的", "他的", "我的", "那些"],
        answer: "C",
        analysis: "my 表示“我的”，your 表示“你的”，his 表示“他的”，those 表示“那些”。Look at my head. 是让别人看自己的头，所以用 my。"
      }
    },
    {
      id: "yy-g1-s1-037",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u4",
      unitName: "Unit 4 We love animals",
      kp: ["动物词汇"],
      type: "choice",
      difficulty: 1,
      stem: "“熊猫”用英语怎么说？",
      options: ["monkey", "panda", "rabbit", "squirrel"],
      answer: "B",
      analysis: "panda 是熊猫，monkey 是猴子，rabbit 是兔子，squirrel 是松鼠，所以选 panda。",
      tip: "panda 熊猫，monkey 猴子，duck 鸭子，pig 猪。",
      variant: {
        stem: "“猴子”用英语怎么说？",
        options: ["panda", "bear", "mouse", "monkey"],
        answer: "D",
        analysis: "monkey 是猴子；panda 是熊猫，bear 是熊，mouse 是老鼠。"
      }
    },
    {
      id: "yy-g1-s1-038",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u4",
      unitName: "Unit 4 We love animals",
      kp: ["动物词汇"],
      type: "choice",
      difficulty: 1,
      stem: "“大象”用英语怎么说？",
      options: ["rabbit", "duck", "elephant", "bird"],
      answer: "C",
      analysis: "elephant 是大象；rabbit 是兔子，duck 是鸭子，bird 是鸟，所以选 elephant。",
      variant: {
        stem: "“鸭子”用英语怎么说？",
        options: ["duck", "dog", "pig", "cat"],
        answer: "A",
        analysis: "duck 是鸭子；dog 是狗，pig 是猪，cat 是猫。"
      }
    },
    {
      id: "yy-g1-s1-039",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u4",
      unitName: "Unit 4 We love animals",
      kp: ["It's a... 句型"],
      type: "choice",
      difficulty: 2,
      stem: "“It's a cat.” 的意思是（ ）。",
      options: ["它是一只狗。", "这是一只鸟。", "它很可爱。", "它是一只猫。"],
      answer: "D",
      analysis: "It is 是“它是”，a cat 是“一只猫”，所以整句是“它是一只猫。”。",
      variant: {
        stem: "“It's a dog.” 的意思是（ ）。",
        options: ["它很凶。", "它在睡觉。", "这是一只猫。", "它是一只狗。"],
        answer: "D",
        analysis: "It's 是 It is 的缩写，后面接 a dog 就是“它是一只狗。”。"
      }
    },
    {
      id: "yy-g1-s1-040",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u4",
      unitName: "Unit 4 We love animals",
      kp: ["动物词汇"],
      type: "choice",
      difficulty: 2,
      stem: "下面哪种动物会飞？",
      options: ["pig", "rabbit", "elephant", "bird"],
      answer: "D",
      analysis: "bird 是鸟，会飞；pig 是猪，rabbit 是兔子，elephant 是大象，它们都不会飞，所以选 D。",
      variant: {
        stem: "下面哪种动物会游泳，但不是鱼？",
        options: ["cat", "bear", "duck", "mouse"],
        answer: "C",
        analysis: "duck 是鸭子，会游泳；cat 是猫，bear 是熊，mouse 是老鼠，都不会游泳。"
      }
    },
    {
      id: "yy-g1-s1-041",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u4",
      unitName: "Unit 4 We love animals",
      kp: ["感叹语", "It's a... 句型"],
      type: "choice",
      difficulty: 3,
      stem: "同学指着一只鸭子说“Look! It's a duck!”，下面哪句回应最合适？",
      options: ["Thank you!", "Cool!", "Goodbye!", "I'm nine."],
      answer: "B",
      analysis: "看到好玩的动物用 Cool! 或 Wow! 表示赞叹；Thank you! 是道谢，Goodbye! 是告别，I'm nine. 是说年龄，都不合适。",
      variant: {
        stem: "同学指着一只大熊猫说“Look! It's a panda!”，下面哪句回应最合适？",
        options: ["Wow!", "Hello!", "I'm fine.", "Thank you!"],
        answer: "A",
        analysis: "看到稀奇可爱的动物要赞叹，用 Wow! 或 Cool!；其余三项是问候、回答和道谢，都不表示惊讶。"
      }
    },
    {
      id: "yy-g1-s1-042",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u4",
      unitName: "Unit 4 We love animals",
      kp: ["动物词汇", "根据描述判断"],
      type: "choice",
      difficulty: 4,
      stem: "一种动物身体很大，鼻子长长的，它是（ ）。",
      options: ["elephant", "mouse", "rabbit", "squirrel"],
      answer: "A",
      analysis: "大鼻子、长鼻子是大象(elephant)的特征；mouse 是老鼠很小，rabbit 是兔子，squirrel 是松鼠，都不符合描述。",
      variant: {
        stem: "一种动物有长耳朵，尾巴短短的，还爱吃萝卜，它是（ ）。",
        options: ["elephant", "rabbit", "panda", "duck"],
        answer: "B",
        analysis: "长耳朵、爱吃萝卜是兔子(rabbit)的典型特点；大象鼻子长，熊猫黑白，鸭子是扁嘴的，都不符合。"
      }
    },
    {
      id: "yy-g1-s1-043",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u4",
      unitName: "Unit 4 We love animals",
      kp: ["It's a... 句型", "缩写形式"],
      type: "fill",
      difficulty: 5,
      stem: "填入正确的形式：Look! ____ a dog.",
      answer: ["It's"],
      analysis: "It is 的缩写形式是 It's（it + apostrophe + s），句子里只能用缩写形式，不能写成 Its（它的）或 Its 后面直接跟名词。",
      tip: "It's = It is（它是）；its = 它的，后面只跟名词。",
      variant: {
        stem: "填入正确的形式：Look! ____ my cat.",
        answer: ["It's"],
        analysis: "It's 是 It is 的缩写，表示“它是”，所以填 It's，注意 s 不能丢掉。"
      }
    },
    {
      id: "yy-g1-s1-044",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u4",
      unitName: "Unit 4 We love animals",
      kp: ["动物词汇"],
      type: "fill",
      difficulty: 2,
      stem: "写出“熊猫”的英文单词：____。",
      answer: ["panda"],
      analysis: "熊猫是 panda，注意 p-a-n-d-a 的顺序，写的时候别漏掉最后一个 a。",
      variant: {
        stem: "写出“兔子”的英文单词：____。",
        answer: ["rabbit"],
        analysis: "兔子是 rabbit，注意中间是两个 b，结尾是 it。"
      }
    },
    {
      id: "yy-g1-s1-045",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u4",
      unitName: "Unit 4 We love animals",
      kp: ["It's a... 句型"],
      type: "fill",
      difficulty: 3,
      stem: "句中填空：Look! It's a ____.（一只老鼠）",
      answer: ["mouse"],
      analysis: "mouse 是老鼠，前面有 a，说明用单数形式，所以填 mouse。",
      variant: {
        stem: "句中填空：Look! It's a ____.（一只松鼠）",
        answer: ["squirrel"],
        analysis: "squirrel 是松鼠，注意双写字母 rr 的拼写，前面用 a 时用单数。"
      }
    },
    {
      id: "yy-g1-s1-046",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u4",
      unitName: "Unit 4 We love animals",
      kp: ["动物词汇"],
      type: "multi",
      difficulty: 3,
      stem: "下面哪些动物是本单元学过的？（多选）",
      options: ["cat", "horse", "panda", "duck"],
      answer: "ACD",
      analysis: "cat（猫）、panda（熊猫）、duck（鸭子）都是本单元学过的动物，所以选 ACD。horse（马）本单元没有学过，因此排除 B。",
      variant: {
        stem: "下面哪些动物会爬树？（多选）",
        options: ["monkey", "pig", "squirrel", "bear"],
        answer: "ACD",
        analysis: "猴子、松鼠、熊都善于爬树，所以选 ACD。猪是胖胖的家猪，不擅长爬树，因此排除 B。"
      }
    },
    {
      id: "yy-g1-s1-047",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u4",
      unitName: "Unit 4 We love animals",
      kp: ["动物词汇", "It's a... 句型"],
      type: "short",
      difficulty: 3,
      stem: "用英语说说你最喜欢的两种动物，并写一句你为什么喜欢它们。",
      answer: "I like the panda and the rabbit. They are cute.（示例：I like the monkey and the bird. They are funny.）",
      analysis: "先用 I like the + 动物 说喜欢什么，再用 They are + 形容词补充原因。注意动物名词前要加 the 或 a/an，句末要有句号。",
      tip: "I like the + 动物。They are + 形容词。",
      variant: {
        stem: "用英语画出（写下）你最喜欢的动物，并用它说一句英语介绍给同学。",
        answer: "Look! It's my favourite animal. It's a panda.（示例：Look! It's a rabbit. It's white and cute.）",
        analysis: "介绍画出的动物用 It's a + 动物，再说说它的特点。注意要加 a 或 an，元音音素开头的词用 an。"
      }
    },

    {
      id: "yy-g1-s1-048",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u4",
      unitName: "Unit 4 We love animals",
      kp: ["动物词汇", "根据描述判断"],
      type: "choice",
      difficulty: 3,
      stem: "一种动物嘴巴扁扁的，走路一摇一摆，还很会游泳，它是（ ）。",
      options: ["cat", "mouse", "panda", "duck"],
      answer: "D",
      analysis: "扁嘴巴、走路摇摇摆摆、会游泳，是鸭子(duck)的特征。cat 是猫，mouse 是老鼠，panda 是熊猫，都不符合描述。",
      variant: {
        stem: "一种动物身体小小的，尾巴长长的，最爱吃萝卜，它是（ ）。",
        options: ["rabbit", "duck", "elephant", "panda"],
        answer: "A",
        analysis: "小小身体、长尾巴、爱吃萝卜说明是兔子(rabbit)；duck 扁嘴会游泳，elephant 鼻子长，panda 黑白，都不符合。"
      }
    },
    {
      id: "yy-g1-s1-049",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u5",
      unitName: "Recycle & Review",
      kp: ["字母的大小写与顺序"],
      type: "choice",
      difficulty: 1,
      stem: "大写字母“A”的小写形式是（ ）。",
      options: ["a", "A", "b", "1"],
      answer: "A",
      analysis: "大写 A 对应的小写字母是 a；B 项还是大写 A，C 是另一个字母 b，D 是数字 1。",
      tip: "大小写字母是一对：Aa, Bb, Cc…",
      variant: {
        stem: "小写字母“b”的大写形式是（ ）。",
        options: ["B", "b", "d", "D"],
        answer: "A",
        analysis: "小写 b 对应大写 B，C、D 是别的字母，D 是 d 的大写，与 b 不对应。"
      }
    },
    {
      id: "yy-g1-s1-050",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u5",
      unitName: "Recycle & Review",
      kp: ["字母的大小写与顺序"],
      type: "choice",
      difficulty: 2,
      stem: "在字母表中，字母“C”的后面一个字母是（ ）。",
      options: ["D", "B", "E", "A"],
      answer: "A",
      analysis: "字母表按 A B C D E 的顺序排列，C 后面紧接着就是 D，所以选 A。",
      tip: "26 个字母要按顺序背：ABCDEFG…",
      variant: {
        stem: "在字母表中，字母“A”的前面一个字母是（ ）。",
        options: ["B", "Z", "C", "D"],
        answer: "B",
        analysis: "字母表是循环的，A 前面一个字母是最后一个字母 Z，所以选 B。"
      }
    },
    {
      id: "yy-g1-s1-051",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u5",
      unitName: "Recycle & Review",
      kp: ["字母的大小写与顺序"],
      type: "short",
      difficulty: 2,
      stem: "把 b、B、c 三个字母按从小到大的顺序写出来，并说出排在中间的是哪个字母。",
      answer: "顺序是 b、B、c，排在中间的是大写字母 B（写成小写 b 也表示同一个字母）。",
      analysis: "同一个字母的大小写形式在字母表里是挨在一起的，所以 b B c 中间是大写的 B。写的时候可以写成 b、B、c，注意大写 B 在中间。",
      tip: "大小写字母是一对，排序时挨在一起。",
      variant: {
        stem: "把 h、F、G 三个字母按字母表顺序写出来，并写出排在最前面的字母。",
        answer: "顺序是 F、G、h，排在最前面的是大写字母 F（写成小写 f 也表示同一个字母）。",
        analysis: "按 f、F、G、h 的顺序排列，最前面的是 F。h 在字母表里排在 g 的后面。"
      }
    },
    {
      id: "yy-g1-s1-052",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u5",
      unitName: "Recycle & Review",
      kp: ["字母的大小写与顺序"],
      type: "choice",
      difficulty: 3,
      stem: "把 b、d、a、c 按字母顺序排好，第一个字母是（ ）。",
      options: ["b", "c", "a", "d"],
      answer: "C",
      analysis: "a、b、c、d 中 a 的字母顺序最靠前，所以排第一的是 a，完整顺序是 a、b、c、d。",
      variant: {
        stem: "把 h、f、g、e 按字母顺序排好，最后一个字母是（ ）。",
        options: ["f", "g", "e", "h"],
        answer: "D",
        analysis: "这四个字母的顺序是 e、f、g、h，所以最后一个是 h。"
      }
    },
    {
      id: "yy-g1-s1-053",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u5",
      unitName: "Recycle & Review",
      kp: ["字母的大小写与顺序", "颜色词汇"],
      type: "choice",
      difficulty: 3,
      stem: "单词 green（绿色）的首字母是（ ）。",
      options: ["g", "b", "r", "m"],
      answer: "A",
      analysis: "green 的第一个字母是小写 g，g 在字母表里排在 f 后面、h 前面，所以选 A。",
      variant: {
        stem: "单词 blue（蓝色）的首字母是（ ）。",
        options: ["b", "l", "u", "e"],
        answer: "A",
        analysis: "blue 以 b 开头，b 是字母表里的第二个字母。"
      }
    },
    {
      id: "yy-g1-s1-054",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u5",
      unitName: "Recycle & Review",
      kp: ["句型综合运用", "颜色与动物搭配"],
      type: "choice",
      difficulty: 5,
      stem: "下面哪一句写得完全正确？",
      options: ["Look! It's a green duck.", "Look! It's a green duckes.", "Look! Its a green duck.", "Look! Its a green ducks."],
      answer: "A",
      analysis: "It's 是 It is 的缩写，a green duck 是“一只绿色的鸭子”，A 完全正确。B 的 duckes 拼错了，C、D 把 It's 写成了表示“它的”的 Its，而且 D 的名词还多了 s。",
      variant: {
        type: "multi",
        stem: "下面哪些说法没有语法错误？（多选）",
        options: ["Hello! I'm Sarah.", "Goodbye! I'm seven.", "My name's Mike.", "Thank you!"],
        answer: "ACD",
        analysis: "A 是打招呼并介绍自己，C 是介绍自己的名字，D 是道谢，都没有语法错误，所以选 ACD。B 项说了再见以后又突然介绍年龄，前后不通顺，因此排除 B。"
      }
    },
    {
      id: "yy-g1-s1-055",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u5",
      unitName: "Recycle & Review",
      kp: ["颜色词汇"],
      type: "fill",
      difficulty: 2,
      stem: "复习颜色词：雪是白色的，The snow is ____（白色）。",
      answer: ["white"],
      analysis: "white 是白色，snow 是雪，句子意思是“雪是白色的”，所以填 white。",
      variant: {
        stem: "复习颜色词：草地是绿色的，The grass is ____（绿色）。",
        answer: ["green"],
        analysis: "green 是绿色，grass 是草地，填 green 后句子通顺。"
      }
    },
    {
      id: "yy-g1-s1-056",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u5",
      unitName: "Recycle & Review",
      kp: ["动物词汇"],
      type: "fill",
      difficulty: 3,
      stem: "复习动物词：猴子的英文单词是 ____。",
      answer: ["monkey"],
      analysis: "monkey 是猴子，注意 key 结尾的读音，拼写为 m-o-n-k-e-y。",
      variant: {
        stem: "复习动物词：猫的英文单词是 ____。",
        answer: ["cat"],
        analysis: "cat 是猫，是本册反复出现的基础单词。"
      }
    },
    {
      id: "yy-g1-s1-057",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u5",
      unitName: "Recycle & Review",
      kp: ["字母的大小写与顺序"],
      type: "fill",
      difficulty: 4,
      stem: "复习大小写：大写字母“C”的小写形式是 ____。",
      answer: ["c"],
      analysis: "大写 C 对应的小写是 c，形状一样只是大小不同，所以填 c。",
      variant: {
        stem: "复习大小写：小写字母“d”的大写形式是 ____。",
        answer: ["D"],
        analysis: "小写 d 对应的大写字母是 D，两者是一对大小写字母。"
      }
    },
    {
      id: "yy-g1-s1-058",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u5",
      unitName: "Recycle & Review",
      kp: ["问候语与自我介绍", "句型综合运用"],
      type: "multi",
      difficulty: 4,
      stem: "下面哪些句子是正确的？（多选）",
      options: ["I'm Wu Yubin.", "Hello! I'm Sarah.", "Goodbye! I'm seven.", "My name's Mike."],
      answer: "ABD",
      analysis: "A、B、D 都是说得通的介绍自己的句子。C 有点不通：说了 Goodbye（再见）以后不应该再介绍年龄，所以排除 C。",
      variant: {
        stem: "下面哪些句子可以表示“早上问好”？（多选）",
        options: ["Good morning!", "Good afternoon!", "Good evening!", "Good night!"],
        answer: "AD",
        analysis: "Good morning! 和 Good night! 分别用于早上和晚上；Good afternoon! 是下午，Good evening! 是傍晚，都不符合“早上问好”。"
      }
    },
    {
      id: "yy-g1-s1-059",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u5",
      unitName: "Recycle & Review",
      kp: ["问候语与自我介绍", "句型综合运用"],
      type: "short",
      difficulty: 3,
      stem: "把下面三句打乱顺序，排成一段通顺的小对话。\n① Hi! I'm Wu Bin.\n② Hello! I'm Sarah.\n③ Nice to meet you!",
      answer: "②①③（Hello! I'm Sarah. Hi! I'm Wu Bin. Nice to meet you!）",
      analysis: "先互相打招呼并介绍自己，最后才说“很高兴认识你”，所以顺序是 ②①③。Nice to meet you! 放在两句自我介绍之后最自然。",
      tip: "打招呼 → 介绍自己 → Nice to meet you!",
      variant: {
        stem: "把下面三句排成一段通顺的小对话。\n① Good morning!\n② I'm nine.\n③ Good morning! Teacher!",
        answer: "③①②（Good morning! Teacher! Good morning! I'm nine.）",
        analysis: "学生先问好并叫老师，然后老师回一句 Good morning!，学生再介绍自己的年龄，所以顺序是 ③①②。"
      }
    },
    {
      id: "yy-g1-s1-060",
      subject: "英语",
      grade: 1,
      semester: 1,
      unitId: "yy-g1-s1-u5",
      unitName: "Recycle & Review",
      kp: ["综合复习", "自我介绍", "身体部位词汇", "动物词汇"],
      type: "short",
      difficulty: 4,
      stem: "综合任务：用五句英语介绍你自己（姓名、问候、喜欢的颜色、身体部位、喜欢的动物）。",
      answer: "Hello! I'm ... . Good morning! My favourite colour is blue. Look at my head. I like the panda. （示例：Hello! I'm Wang Fang. Good morning! My favourite colour is blue. Look at my head. I like the panda.）",
      analysis: "五句话分别用到本册的五个单元：Unit 1 的问候与自我介绍、Unit 2 的颜色、Unit 3 的身体部位、Unit 4 的动物。句子之间要各自成句，注意 I'm + 名字、颜色词放在名词前面。",
      tip: "一句一个知识点，写完检查每句的句型和大小写。",
      variant: {
        stem: "综合任务：给你的好朋友写一张英文小卡片，至少写三句话（问候 + 介绍 + 一个你喜欢的动物或颜色）。",
        answer: "Hello! I'm ... . Nice to meet you! I like the duck. （示例：Hi! I'm Li Ming. Nice to meet you! I like the duck.）",
        analysis: "卡片先用 Hello!/Hi! 打招呼并介绍名字，再写 Nice to meet you!，最后加一句你喜欢的动物或颜色，注意动物单词前要加 a 或 the。"
      }
    }
  ]
});
