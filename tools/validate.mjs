// 题库数据校验：node tools/validate.mjs
// 校验项：分片完整性 / 字段合法性 / 答案与选项匹配 / 变式题完整 / ID 唯一 / 题量达标 / 题干重复
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { baseShards } from './lib/base-shards.mjs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');

const catalogSrc = fs.readFileSync(path.join(DATA, 'catalog.js'), 'utf8');
const ctx = { window: {}, KB_DATA: [] };
vm.createContext(ctx);
vm.runInContext(catalogSrc, ctx);
const CATALOG = ctx.window.KB_CATALOG;
const CODE = ctx.window.KB_SUBJECT_CODE;
const TARGET = ctx.window.KB_CHUNK_TARGET;

const errors = [];
const warns = [];
const seenIds = new Map();
const seenStems = new Map();
let totalQ = 0;
const typeCount = { choice: 0, multi: 0, fill: 0, short: 0 };
const diffCount = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
const bySubject = {};

function unitIdOf(subject, grade, sem, index) {
  return `${CODE[subject]}-g${grade}-s${sem}-u${index + 1}`;
}
function unitNameOf(subject, grade, sem, index) {
  const arr = CATALOG[subject][grade][sem] || [];
  return arr[index];
}
function normStem(s) {
  return String(s).replace(/\s+/g, '').replace(/[，。！？、；：""''（）()]/g, '').slice(0, 40);
}

const files = baseShards(DATA);
const expected = [];
for (const subject of Object.keys(CATALOG)) {
  for (const grade of Object.keys(CATALOG[subject])) {
    for (const sem of Object.keys(CATALOG[subject][grade])) {
      expected.push(`${CODE[subject]}-g${grade}-s${sem}.js`);
    }
  }
}
for (const f of expected) if (!files.includes(f)) errors.push(`缺少分片文件：${f}`);
for (const f of files) if (!expected.includes(f)) errors.push(`多余分片文件：${f}`);

for (const f of files) {
  const src = fs.readFileSync(path.join(DATA, f), 'utf8');
  const c = { window: {}, KB_DATA: [] };
  vm.createContext(c);
  try { vm.runInContext(src, c); } catch (e) { errors.push(`${f} 语法错误：${e.message}`); continue; }
  if (c.KB_DATA.length !== 1) { errors.push(`${f} 应包含且仅包含 1 个分片对象，实际 ${c.KB_DATA.length}`); continue; }
  const chunk = c.KB_DATA[0];
  const subject = chunk.subject, grade = chunk.grade, semester = chunk.semester;
  const tag = `${f}`;
  if (!CATALOG[subject]) { errors.push(`${tag} 未知学科 ${subject}`); continue; }
  const expectId = `${CODE[subject]}-g${grade}-s${semester}`;
  if (chunk.id !== expectId) errors.push(`${tag} 分片 id 应为 ${expectId}，实际 ${chunk.id}`);
  const unitNames = CATALOG[subject][grade][semester] || [];
  const qs = chunk.questions || [];
  for (const variant of [false, true]) {
    const positions = new Map();
    for (const original of qs) {
      const item = variant ? original.variant : original;
      if (!item || (item.type || original.type) !== 'choice' || !Array.isArray(item.options)) continue;
      const counts = positions.get(item.options.length) || Array(item.options.length).fill(0);
      const index = 'ABCDEF'.indexOf(item.answer);
      if (index >= 0 && index < counts.length) counts[index]++;
      positions.set(counts.length, counts);
    }
    for (const [size, counts] of positions) {
      const total = counts.reduce((a, b) => a + b, 0);
      console.log(tag, variant ? '变式' : '原题', size + '选一', '各位置题量', counts.join('/'));
      if (total >= size * 3 && Math.max(...counts) > total / size + Math.max(2, total * 0.1))
        errors.push(tag + (variant ? '变式' : '原题') + '单选答案过于集中：' + counts.join('/'));
    }
  }
  totalQ += qs.length;
  bySubject[subject] = (bySubject[subject] || 0) + qs.length;
  const target = TARGET[subject] || 60;
  if (qs.length < target) warns.push(`${tag} 题量 ${qs.length} < 目标 ${target}`);
  if (qs.length === 0) errors.push(`${tag} 没有题目`);

  const unitSeen = {};
  for (const q of qs) {
    const qid = q.id || '(缺id)';
    const err = m => errors.push(`${qid} ${m}`);
    if (!q.id) err('缺少 id');
    if (!/^[a-z]{2}-g[1-6]-s[12]-\d{3,5}$/.test(q.id || '')) err(`id 格式不合法：${q.id}`);
    if (seenIds.has(q.id)) err(`id 与 ${seenIds.get(q.id)} 重复`);
    else seenIds.set(q.id, tag);
    if (q.subject !== subject) err(`subject 应为 ${subject}`);
    if (q.grade !== grade) err(`grade 应为 ${grade}`);
    if (q.semester !== semester) err(`semester 应为 ${semester}`);
    if (!q.unitId) err('缺少 unitId');
    else {
      const ui = unitIdOf(subject, grade, semester, unitNames.indexOf(unitNameOf(subject, grade, semester, unitNames.indexOf(unitNameOf(subject, grade, semester, -1)))));
      const idx = unitNames.indexOf(q.unitName);
      if (idx < 0) err(`unitName「${q.unitName}」不在目录中`);
      else if (q.unitId !== unitIdOf(subject, grade, semester, idx)) err(`unitId 应为 ${unitIdOf(subject, grade, semester, idx)}，实际 ${q.unitId}`);
    }
    if (!Array.isArray(q.kp) || !q.kp.length) err('kp 必须是非空数组');
    if (!['choice', 'multi', 'fill', 'short'].includes(q.type)) err(`type 非法：${q.type}`);
    else typeCount[q.type]++;
    if (!(q.difficulty >= 1 && q.difficulty <= 5)) err(`difficulty 必须在 1-5，实际 ${q.difficulty}`);
    else diffCount[q.difficulty]++;
    if (!q.stem || !String(q.stem).trim()) err('stem 为空');
    if (!q.analysis || String(q.analysis).trim().length < 6) err('analysis 过短或为空');
    if (!q.variant || typeof q.variant !== 'object') err('缺少 variant 变式题');
    else {
      const v = q.variant;
      if (!v.stem || !String(v.stem).trim()) err('variant.stem 为空');
      if (!v.analysis) err('variant.analysis 为空');
      if (v.answer === undefined || v.answer === null || v.answer === '') err('variant.answer 为空');
      const sameStem = v.stem && String(v.stem).trim() === String(q.stem).trim();
      const sameOpts = JSON.stringify(v.options || null) === JSON.stringify(q.options || null);
      if (sameStem && sameOpts) err('variant 与原题完全相同（题干和选项都没变）');
      else if (sameStem) warns.push(`${qid} 变式题干与原题相同（选项已不同，可接受但建议换问法）`);
      // 规则：变式答案必须与变式题型匹配
      const vType = v.type || q.type;
      if (vType === 'choice' || vType === 'multi') {
        if (!Array.isArray(v.options) || v.options.length < 2) err('variant 缺少选项');
        else if (typeof v.answer !== 'string' || !/^[A-F]+$/.test(v.answer)) err(`variant 答案格式非法：${v.answer}`);
        else v.answer.split('').forEach(k => { if ('ABCDEF'.indexOf(k) >= v.options.length) err(`variant 答案 ${k} 超出选项范围`); });
      } else if (vType === 'fill') {
        if (!Array.isArray(v.answer) || !v.answer.length) err('variant 为填空题但答案不是数组');
        else {
          const vb = (String(v.stem).match(/_{4,}|（\s*）|\(\s*\)/g) || []).length;
          if (vb > v.answer.length) err(`variant 空数 ${vb} 多于答案个数 ${v.answer.length}`);
        }
      }
    }
    if (q.type === 'choice' || q.type === 'multi') {
      if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6) err('options 数量应为 2-6');
      if (typeof q.answer !== 'string' || !q.answer) err('answer 应为字母字符串');
      else {
        const keys = q.answer.split('');
        if (new Set(keys).size !== keys.length) err('answer 有重复字母');
        if (keys.some(k => !'ABCDEF'.includes(k))) err(`answer 含非法字母：${q.answer}`);
        if (Array.isArray(q.options) && keys.some(k => 'ABCDEF'.indexOf(k) >= q.options.length)) err('answer 超出选项范围');
        if (q.type === 'multi' && keys.length < 2) err('多选题答案至少 2 个字母');
        if (q.type === 'choice' && keys.length !== 1) err('单选题答案只能 1 个字母');
      }
      const dup = new Set((q.options || []).map(o => String(o).trim()));
      if (dup.size !== (q.options || []).length) err('存在完全相同的选项');
      // 规则：答案唯一——字面完全相同 = 有两个正确答案（错）；
      // 仅大小写/空格不同 = 易混淆（提示），因为大小写字母题本身可能以大小写为考点
      if (Array.isArray(q.options) && typeof q.answer === 'string') {
        const exact = s => String(s).trim();
        const loose = s => String(s).replace(/[\uff01-\uff5e]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\s+/g, '').toLowerCase();
        const ansKeys = q.answer.split('');
        const exactSet = new Set(ansKeys.map(k => exact((q.options || [])['ABCDEF'.indexOf(k)])));
        const looseSet = new Set(ansKeys.map(k => loose((q.options || [])['ABCDEF'.indexOf(k)])));
        (q.options || []).forEach((o, i) => {
          const k = 'ABCDEF'[i];
          if (ansKeys.includes(k)) return;
          if (exactSet.has(exact(o))) err(`选项 ${k} 与正确答案完全相同，存在两个正确答案：${o}`);
          else if (looseSet.has(loose(o))) warns.push(`${qid} 选项 ${k}「${o}」与正确答案仅大小写/空格不同，易混淆`);
        });
      }
    } else if (q.type === 'fill') {
      if (!Array.isArray(q.answer) || !q.answer.length) err('fill 的 answer 必须是数组');
      const blanks = (String(q.stem).match(/_{4,}|（\s*）|\(\s*\)/g) || []).length;
      if (Array.isArray(q.answer) && blanks > q.answer.length) err(`题干空数 ${blanks} 多于答案个数 ${q.answer.length}，有空无法判分`);
      else if (Array.isArray(q.answer) && blanks < q.answer.length) warns.push(`${qid} 答案个数 ${q.answer.length} 多于空数 ${blanks}，多余的将并入最后一个空（建议改用 "|" 合并写法）`);
    } else if (q.type === 'short') {
      if (!q.answer || String(q.answer).trim().length < 4) err('short 的参考答案过短');
    }
    const key = normStem(q.stem) + '§' + (q.options || []).join('/');
    if (key.length >= 6) {
      if (seenStems.has(key)) warns.push(`${qid} 题干与 ${seenStems.get(key)} 高度相似`);
      else seenStems.set(key, qid);
    }
    unitSeen[q.unitId] = (unitSeen[q.unitId] || 0) + 1;
  }
  // 单元覆盖检查
  unitNames.forEach((name, i) => {
    const uid = unitIdOf(subject, grade, semester, i);
    if (!unitSeen[uid]) warns.push(`${tag} 单元「${name}」没有题目`);
  });
}

// The course supplement has its own units and IDs. Validate both shipped representations.
const supplement = JSON.parse(fs.readFileSync(path.join(DATA, 'course-bank.json'), 'utf8'));
const courseWeb = { window: { KB_DATA: [] } };
vm.runInNewContext(fs.readFileSync(path.join(DATA, 'course-bank.js'), 'utf8'), courseWeb);
if (JSON.stringify(courseWeb.window.KB_DATA.flatMap(chunk => chunk.questions)) !== JSON.stringify(supplement.questions))
  errors.push('课程补充包网页题目与原生 JSON 不一致');
for (const q of supplement.questions) {
  if (!q.id || seenIds.has(q.id)) errors.push('课程补充包题号缺失或重复：' + q.id);
  seenIds.set(q.id, 'course-bank');
  if (!supplement.units[q.unitId]) errors.push(q.id + ' 课程补充包单元不存在');
  for (const item of [q, q.variant]) {
    if (!item || !item.stem || !item.analysis || !item.answer) { errors.push(q.id + ' 课程题干、答案或解析缺失'); continue; }
    if ((item.type || q.type) === 'choice' && (!Array.isArray(item.options) || !/^[A-F]$/.test(item.answer) ||
      'ABCDEF'.indexOf(item.answer) >= item.options.length || new Set(item.options).size !== item.options.length))
      errors.push(q.id + ' 课程单选题选项或答案无效');
  }
}
console.log('=== 题库校验报告 ===');
console.log('课程补充包：' + supplement.questions.length + ' 题（独立核验）');
console.log(`文件数：${files.length} / 期望 ${expected.length}`);
console.log(`题目总数：${totalQ}`);
console.log('各科题量：', bySubject);
console.log('题型分布：', typeCount);
console.log('难度分布：', diffCount);
const hard = (diffCount[4] + diffCount[5]) / totalQ * 100;
console.log(`较难+挑战占比：${hard.toFixed(1)}%（建议 15%-25%）`);
if (warns.length) { console.log(`\n--- 警告 ${warns.length} 条 ---`); warns.slice(0, 40).forEach(w => console.log('  ⚠ ' + w)); if (warns.length > 40) console.log(`  ... 其余 ${warns.length - 40} 条省略`); }
if (errors.length) { console.log(`\n--- 错误 ${errors.length} 条 ---`); errors.slice(0, 60).forEach(e => console.log('  ✗ ' + e)); if (errors.length > 60) console.log(`  ... 其余 ${errors.length - 60} 条省略`); process.exit(1); }
console.log('\n✅ 校验通过：无错误');
