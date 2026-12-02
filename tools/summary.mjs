// 题库构成统计：node tools/summary.mjs
// 输出按学科 / 年级 / 学期 / 单元 / 知识点 / 题型 / 难度的分布
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');

const ctx = { window: {}, KB_DATA: [] };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(DATA, 'catalog.js'), 'utf8'), ctx);
const CATALOG = ctx.window.KB_CATALOG;

const files = fs.readdirSync(DATA).filter(f => f.endsWith('.js') && f !== 'catalog.js').sort();
let all = [];
for (const f of files) {
  const c = { window: {}, KB_DATA: [] };
  vm.createContext(c);
  try { vm.runInContext(fs.readFileSync(path.join(DATA, f), 'utf8'), c); } catch (e) { console.log(`跳过 ${f}：${e.message}`); continue; }
  for (const chunk of c.KB_DATA) for (const q of chunk.questions || []) all.push({ ...q, _file: f });
}

const TYPE_LABEL = { choice: '单选', multi: '多选', fill: '填空', short: '简答' };
const subjects = Object.keys(CATALOG);

console.log('=== 题库总览 ===');
console.log(`分片文件：${files.length} 个　题目总数：${all.length} 题`);

console.log('\n--- 按学科 / 年级 / 学期 ---');
const grid = {};
for (const q of all) {
  const k = `${q.subject}|${q.grade}|${q.semester}`;
  grid[k] = (grid[k] || 0) + 1;
}
for (const s of subjects) {
  const line = [];
  let total = 0;
  for (let g = 1; g <= 6; g++) {
    const a = grid[`${s}|${g}|1`] || 0, b = grid[`${s}|${g}|2`] || 0;
    if (a || b) { line.push(`${g}年级 ${a}+${b}`); total += a + b; }
  }
  console.log(`${s}（共 ${total} 题）：${line.join('，')}`);
}

console.log('\n--- 题型分布 ---');
const t = {};
all.forEach(q => t[q.type] = (t[q.type] || 0) + 1);
Object.keys(TYPE_LABEL).forEach(k => console.log(`  ${TYPE_LABEL[k]}：${t[k] || 0} 题（${((t[k] || 0) / all.length * 100).toFixed(1)}%）`));

console.log('\n--- 难度分布 ---');
const d = {};
all.forEach(q => d[q.difficulty] = (d[q.difficulty] || 0) + 1);
[1, 2, 3, 4, 5].forEach(k => console.log(`  ${'★'.repeat(k)}：${d[k] || 0} 题（${((d[k] || 0) / all.length * 100).toFixed(1)}%）`));

console.log('\n--- 单元覆盖（题数 < 5 的单元需补充）---');
const unitCount = {};
all.forEach(q => { unitCount[q.unitId] = (unitCount[q.unitId] || 0) + 1; });
let thin = 0, covered = 0, totalUnits = 0;
for (const s of subjects) for (const g of Object.keys(CATALOG[s])) for (const sem of Object.keys(CATALOG[s][g])) {
  const names = CATALOG[s][g][sem];
  names.forEach((name, i) => {
    totalUnits++;
    const uid = `${ctx.window.KB_SUBJECT_CODE[s]}-g${g}-s${sem}-u${i + 1}`;
    const n = unitCount[uid] || 0;
    if (n === 0) { console.log(`  ✗ 缺题：${s} ${g}年级${sem === '1' ? '上' : '下'}册 ${name}`); }
    else if (n < 5) { console.log(`  ⚠ 偏少(${n})：${s} ${g}年级${sem === '1' ? '上' : '下'}册 ${name}`); thin++; }
    else covered++;
  });
}
console.log(`  单元总数 ${totalUnits}，达标(≥5题) ${covered} 个，偏少 ${thin} 个`);

console.log('\n--- 知识点数量 ---');
const kps = new Set();
all.forEach(q => (q.kp || []).forEach(k => kps.add(k)));
console.log(`  共 ${kps.size} 个不同知识点`);
