// 补题建议：node tools/suggest.mjs [--out 补题建议.md]
// 依据两部分数据给出补题清单：
//   A. 题库自身结构缺口（单元题数、难度配比、题型配比、知识点覆盖）
//   B. 实际使用情况（inbox/ 里的学习记录导出：谁在哪儿错得多）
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

const ctx = { window: {}, KB_DATA: [] };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(DATA, 'catalog.js'), 'utf8'), ctx);
const CATALOG = ctx.window.KB_CATALOG;
const CODE = ctx.window.KB_SUBJECT_CODE;

const files = fs.readdirSync(DATA).filter(f => /^[a-z]{2}-g[1-6]-s[12]\.js$/.test(f)).sort();
let ALL = [];
for (const f of files) {
  const c = { window: {}, KB_DATA: [] };
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(DATA, f), 'utf8'), c);
  for (const chunk of c.KB_DATA) for (const q of chunk.questions || []) ALL.push(q);
}

const TARGET_TYPE = { choice: 55, fill: 25, multi: 8, short: 12 };
const TARGET_DIFF = { 1: 15, 2: 25, 3: 40, 4: 15, 5: 5 };
const UNIT_MIN = 8;
const DIFF_HARD_MIN = 15;   // 单元内 4-5 星题占比下限 %
const DIFF_EASY_MAX = 40;   // 单元内 1-2 星题占比上限 %

// ---- A. 结构缺口 ----
const unitStat = new Map();
for (const q of ALL) {
  if (!unitStat.has(q.unitId)) unitStat.set(q.unitId, { uid: q.unitId, subject: q.subject, grade: q.grade, semester: q.semester, name: q.unitName, n: 0, diff: {}, type: {}, kp: {} });
  const u = unitStat.get(q.unitId);
  u.n++;
  u.diff[q.difficulty] = (u.diff[q.difficulty] || 0) + 1;
  u.type[q.type] = (u.type[q.type] || 0) + 1;
  (q.kp || []).forEach(k => { u.kp[k] = (u.kp[k] || 0) + 1; });
}

const structIssues = [];
for (const u of unitStat.values()) {
  const hard = ((u.diff[4] || 0) + (u.diff[5] || 0)) / u.n * 100;
  const easy = ((u.diff[1] || 0) + (u.diff[2] || 0)) / u.n * 100;
  const acts = [];
  if (u.n < UNIT_MIN) acts.push(`题数 ${u.n} < ${UNIT_MIN}，建议补到 ${UNIT_MIN} 题（补 ${UNIT_MIN - u.n} 题）`);
  if (hard < DIFF_HARD_MIN) acts.push(`难题占比 ${hard.toFixed(0)}% < ${DIFF_HARD_MIN}%，建议补 2 道 ★★★★ 以上`);
  if (easy > DIFF_EASY_MAX) {
    const balance = Math.ceil(((u.diff[1] || 0) + (u.diff[2] || 0)) / (DIFF_EASY_MAX / 100) - u.n);
    acts.push(`基础题占比 ${easy.toFixed(0)}% > ${DIFF_EASY_MAX}%，建议补 ${balance} 道 ★★★ 及以上，使基础题占比回落；不要继续增加基础题`);
  }
  const thinKp = Object.entries(u.kp).filter(([, c]) => c < 4);
  if (thinKp.length) acts.push(`知识点偏少：${thinKp.map(([k, c]) => `${k}(${c})`).join('、')}，每个建议补到 4 题`);
  const typeOff = Object.entries(TARGET_TYPE).filter(([t, p]) => {
    const actual = (u.type[t] || 0) / u.n * 100;
    return Math.abs(actual - p) >= 12;
  });
  if (typeOff.length) acts.push(`题型配比偏离：${typeOff.map(([t, p]) => `${t}(目标${p}%，实际${((u.type[t] || 0) / u.n * 100).toFixed(0)}%)`).join('、')}`);
  if (acts.length) structIssues.push({ u, acts });
}

// ---- B. 实际使用数据 ----
let usage = null;
if (fs.existsSync(INBOX)) {
  for (const f of fs.readdirSync(INBOX).filter(x => x.toLowerCase().endsWith('.json'))
    .sort((a, b) => fs.statSync(path.join(INBOX, b)).mtimeMs - fs.statSync(path.join(INBOX, a)).mtimeMs)) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(INBOX, f), 'utf8'));
      if (j && j.done) { usage = j; break; }
    } catch (e) { /* 跳过坏文件 */ }
  }
}

const usageIssues = [];
if (usage && usage.done) {
  const kpStat = new Map();
  const unitStat2 = new Map();
  for (const [id, rec] of Object.entries(usage.done)) {
    const q = ALL.find(x => x.id === id);
    if (!q) continue;
    const tot = (rec.r || 0) + (rec.w || 0);
    if (!tot) continue;
    const acc = (rec.r || 0) / tot * 100;
    const kpName = (q.kp || [])[0] || q.unitName;
    const key = [q.subject, q.grade, q.semester, kpName].join('/');
    const k = kpStat.get(key) || { r: 0, w: 0, n: 0, subject: q.subject, grade: q.grade, kpName };
    k.r += rec.r || 0; k.w += rec.w || 0; k.n++;
    kpStat.set(key, k);
    const u = unitStat2.get(q.unitId) || { r: 0, w: 0, name: q.unitName, subject: q.subject, grade: q.grade, semester: q.semester };
    u.r += rec.r || 0; u.w += rec.w || 0;
    unitStat2.set(q.unitId, u);
  }
  for (const [kp, k] of kpStat) {
    const tot = k.r + k.w;
    if (tot >= 5 && k.r / tot < 0.6) {
      usageIssues.push({ kp: k.kpName, k, acc: k.r / tot * 100, kind: '知识点' });
    }
  }
  for (const [uid, u] of unitStat2) {
    const tot = u.r + u.w;
    if (tot >= 8 && u.r / tot < 0.65) {
      usageIssues.push({ uid, u, acc: u.r / tot * 100, kind: '单元' });
    }
  }
  usageIssues.sort((a, b) => a.acc - b.acc);
}

// ---- 输出 ----
const L = [];
L.push('# 补题建议清单');
L.push('');
L.push(`- 生成时间：${new Date().toLocaleString('zh-CN')}`);
L.push(`- 题库规模：${ALL.length} 题 / ${unitStat.size} 个单元`);
L.push(`- 依据：${usage ? '题库结构 + 实际使用记录（inbox/*.json）' : '题库结构（inbox/ 里还没有学习记录文件，暂不含使用数据）'}`);
L.push('');

L.push('## 🔴 优先补：实际使用中反复做错的地方');
L.push('');
if (!usageIssues.length) {
  L.push('（暂无数据。练习后在「学习统计」页点「导出学习记录」，把 JSON 文件放进 `inbox/`，再跑一次本脚本即可）');
} else {
  L.push('| 类别 | 位置 | 题次 | 正确率 | 建议 |');
  L.push('|---|---|---|---|---|');
  for (const it of usageIssues.slice(0, 30)) {
    if (it.kind === '知识点') {
      L.push(`| 知识点 | ${it.k.subject} ${it.k.grade}年级 · ${it.kp} | ${it.k.r + it.k.w} | ${it.acc.toFixed(0)}% | 该知识点补 4-6 题，含 2 道基础题 + 2 道变式 |`);
    } else {
      L.push(`| 单元 | ${it.u.subject} ${it.u.grade}年级${it.u.semester === 1 ? '上' : '下'}册 · ${it.u.name} | ${it.u.r + it.u.w} | ${it.acc.toFixed(0)}% | 整个单元补 4-6 题 |`);
    }
  }
}
L.push('');

L.push('## 🟡 结构性缺口');
L.push('');
if (!structIssues.length) {
  L.push('（题量、难度、题型、知识点覆盖均达标）');
} else {
  for (const { u, acts } of structIssues) {
    L.push(`- **${u.subject} ${u.grade}年级${u.semester === 1 ? '上' : '下'}册 · ${u.name}**（现有 ${u.n} 题）`);
    acts.forEach(a => L.push(`  - ${a}`));
  }
}
L.push('');

let est = 0;
for (const { u, acts } of structIssues) {
  if (u.n < UNIT_MIN) est += UNIT_MIN - u.n;
  if (((u.diff[4] || 0) + (u.diff[5] || 0)) / u.n * 100 < DIFF_HARD_MIN) est += 2;
  if (((u.diff[1] || 0) + (u.diff[2] || 0)) / u.n * 100 > DIFF_EASY_MAX)
    est += Math.ceil(((u.diff[1] || 0) + (u.diff[2] || 0)) / (DIFF_EASY_MAX / 100) - u.n);
}
for (const it of usageIssues) est += it.kind === '知识点' ? 5 : 5;

L.push('## 📋 建议补题量');
L.push('');
L.push(`按上述规则，本轮建议补 **约 ${est} 题**，分片写入对应单元，新增编号从各分片末尾往后追加。`);
L.push('');
L.push('补题时同样遵守 `docs/SPEC.md`：每题必须有解析与变式训练；填空题空数 = 答案个数；');
L.push('答案唯一；不与已有题重复；完成后跑 `node tools/validate.mjs` 与 `node tools/regress.mjs`。');
L.push('');

const out = L.join('\n');
const outFile = arg('out');
if (outFile) {
  fs.writeFileSync(path.resolve(ROOT, outFile), out, 'utf8');
  console.log(`已生成补题建议：${outFile}（建议补约 ${est} 题）`);
} else {
  console.log(out);
}
