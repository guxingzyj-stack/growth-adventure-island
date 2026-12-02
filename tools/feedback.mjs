// 反馈清单汇总：node tools/feedback.mjs [--out 修订清单.md]
// 读取 inbox/ 目录下应用导出的反馈文件（Markdown）与学习记录（JSON），汇总成一份可直接执行的修订清单。
//
// 用法：
//   1. 在应用里点「导出反馈清单」，浏览器会下载 反馈清单_YYYY-MM-DD.md
//   2. 把这个文件放进  本项目/inbox/  目录
//   3. 运行本脚本，得到汇总后的修订清单（含当前题目的答案与解析，便于直接改）
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const INBOX = path.join(ROOT, 'inbox');
const argv = process.argv.slice(2);
const arg = (k, d = null) => {
  const i = argv.indexOf('--' + k);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
};

if (!fs.existsSync(INBOX)) {
  console.log('还没有 inbox/ 目录，也没有可读的反馈文件。');
  console.log('请在应用里点「导出反馈清单」，把下载到的 .md 文件放进 ' + INBOX + ' 后再运行本脚本。');
  process.exit(0);
}

// ---- 载入题库，拿到每题的现状 ----
const ctx = { window: {}, KB_DATA: [] };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(DATA, 'catalog.js'), 'utf8'), ctx);
const files = fs.readdirSync(DATA).filter(f => /^[a-z]{2}-g[1-6]-s[12]\.js$/.test(f));
const BY_ID = {};
for (const f of files) {
  const c = { window: {}, KB_DATA: [] };
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(DATA, f), 'utf8'), c);
  for (const chunk of c.KB_DATA) for (const q of chunk.questions || []) BY_ID[q.id] = q;
}

// ---- 解析 inbox 里的反馈 Markdown ----
function parseFeedbackMd(text) {
  const out = [];
  const blocks = text.split(/^##\s+/m).slice(1);
  for (const b of blocks) {
    const lines = b.split(/\r?\n/);
    const id = (lines[0] || '').trim();
    if (!/^(yw|sx|yy)-g[1-6]-s[12]-\d{3,5}$/.test(id)) continue;
    const pick = (label) => {
      const m = b.match(new RegExp('^- ' + label + '：(.+)$', 'm'));
      return m ? m[1].trim() : '';
    };
    out.push({
      id,
      meta: pick('学科'),
      kp: pick('知识点'),
      types: pick('类型'),
      note: pick('备注'),
      at: pick('反馈时间'),
      stem: pick('题干')
    });
  }
  return out;
}

const mdFiles = fs.readdirSync(INBOX).filter(f => f.toLowerCase().endsWith('.md') && !/^readme\.md$/i.test(f));
const jsonFiles = fs.readdirSync(INBOX).filter(f => f.toLowerCase().endsWith('.json'));

const entries = [];
for (const f of mdFiles) {
  const text = fs.readFileSync(path.join(INBOX, f), 'utf8');
  entries.push(...parseFeedbackMd(text));
}

// 同一题可能多次反馈，按题号合并，类型并集、备注拼接
const merged = new Map();
for (const e of entries) {
  const cur = merged.get(e.id) || { ...e, types: [], notes: [], ats: [] };
  cur.types.push(...(e.types || '').split(/[、,，]/).map(s => s.trim()).filter(Boolean));
  if (e.note) cur.notes.push(e.note);
  if (e.at) cur.ats.push(e.at);
  merged.set(e.id, cur);
}

// 键名与应用里的问题标签一致（面向孩子的口语说法）
const TYPE_ACTION = {
  '答案不对': '核对正确解法，改 answer，必要时同步改解析',
  '说明写错了': '重写 analysis，讲清思路',
  '两个选项很像': '改写容易混淆的选项，保证只有唯一正确项',
  '内容太深了': '降低难度或换成该年级已学内容',
  '有错别字': '修正错别字（注意题干、选项、解析、变式四处）',
  '和别的题重复': '改写题干或换情境；若与别题重复，改动其中一道',
  '太简单': '提升难度或换更复杂的设问',
  '太难': '降低难度或拆成更简单的两步',
  '还没学过': '降难度或换成孩子学过的情境',
  '归错类了': '修正 kp 标签（检查相关变体是否也要跟着改）',
  '其他': '按备注处理'
};

const lines = [];
lines.push('# 待修订题目清单');
lines.push('');
lines.push(`- 生成时间：${new Date().toLocaleString('zh-CN')}`);
lines.push(`- 来源文件：${mdFiles.length ? mdFiles.join('、') : '（无）'}`);
lines.push(`- 待修订题目：${merged.size} 题`);
lines.push('');
lines.push('> 修订原则：**只改内容，不改题号**。改完把改动追加到 `tools/changes.md`，并跑 `node tools/regress.mjs --ids <题号>`。');
lines.push('');

let idx = 0;
for (const [id, e] of merged) {
  idx++;
  const q = BY_ID[id];
  lines.push(`## ${idx}. ${id}`);
  lines.push('');
  lines.push(`- 位置：${e.meta || (q ? `${q.subject} ${q.grade}年级${q.semester === 1 ? '上' : '下'}册 · ${q.unitName}` : '（题库中已无此题）')}`);
  lines.push(`- 知识点：${e.kp || (q ? (q.kp || []).join(' / ') : '')}`);
  lines.push(`- 反馈类型：${[...new Set(e.types)].join('、') || '未标注'}`);
  if (e.notes.length) lines.push(`- 备注：${e.notes.join(' / ')}`);
  lines.push(`- 反馈时间：${e.ats.join('、') || '—'}`);
  if (q) {
    lines.push(`- 当前题干：${String(q.stem).replace(/\n/g, ' ').slice(0, 120)}`);
    if (q.options) lines.push(`- 当前选项：${q.options.map((o, i) => 'ABCD'[i] + '.' + o).join('　')}`);
    lines.push(`- 当前答案：${Array.isArray(q.answer) ? q.answer.join(' / ') : q.answer}`);
    lines.push(`- 当前解析：${String(q.analysis).slice(0, 120)}`);
    lines.push(`- 建议动作：${[...new Set(e.types)].map(t => TYPE_ACTION[t] || TYPE_ACTION['其他']).join('；')}`);
  } else {
    lines.push('- ⚠ 该题号在题库中不存在（可能已删除），请确认是否需要新题补位');
  }
  lines.push('');
}

if (!merged.size) {
  lines.push('（没有待处理的问题）');
  lines.push('');
}

const out = lines.join('\n');
const outFile = arg('out');
if (outFile) {
  fs.writeFileSync(path.resolve(ROOT, outFile), out, 'utf8');
  console.log(`已生成修订清单：${outFile}（${merged.size} 题待处理）`);
} else {
  console.log(out);
}

// 学习记录文件提示
if (jsonFiles.length) {
  console.log(`\n提示：inbox/ 里还有 ${jsonFiles.length} 个学习记录文件（${jsonFiles.join('、')}），`);
  console.log('运行 `node tools/suggest.mjs` 可以据此生成补题建议。');
}
