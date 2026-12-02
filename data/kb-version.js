// 题库版本信息：应用读取此文件显示「题库已更新」提示
// version 递增规则：题库内容或数据结构变更时 +1；仅修 bug 不加内容时可保持小版本后缀
//
// 重要：changes 是给孩子看的文案，用大白话，不写术语。
// 面向维护者的技术细节记录在 tools/changes.md，不要写进这里。
window.KB_VERSION = {
  version: 'v1.6',
  date: '2026-12-02',
  title: '题库更新啦',
  changes: [
    '修正了比大小、估长度的题和数图形的提示。'
  ],
  history: [
    { version: 'v1.6', date: '2026-12-02', title: '修正比大小、估长度和数图形的提示', count: 2448 },
    { version: 'v1.5', date: '2026-11-23', title: '修正数学题和单选答案位置', count: 2448 },
    { version: 'v1.4', date: '2026-11-18', title: '修正数数和位置题', count: 2448 },
    { version: 'v1.3', date: '2026-11-02', title: '一键交给大人', count: 2448 },
    { version: 'v1.2', date: '2026-11-02', title: '题库更新啦', count: 2448 },
    { version: 'v1.1', date: '2026-11-02', title: '加入反馈与整理闭环', count: 2448 },
    { version: 'v1.0', date: '2026-11-02', title: '首版：语数英 1-6 年级 2448 题', count: 2448 }
  ]
};
