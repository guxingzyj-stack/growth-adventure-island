// 改题回归自测：node tools/regress.mjs [--ids yw-g5-s1-028,sx-g4-s1-011] [--file ids.txt] [--quiet]
// 用途：改完题目后跑一遍，确认「答案和选项对得上、解析没写错、变式还完整、答案仍然唯一」。
// 全量跑（不带参数）会检查全部 2448 题；指定 --ids 只检查改动过的题。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { analyzeVariant } from './lib/a-class.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const argv = process.argv.slice(2);
const arg = (k, d = null) => {
  const i = argv.indexOf('--' + k);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
};
const quiet = argv.includes('--quiet');

const ctx = { window: {}, KB_DATA: [] };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(DATA, 'catalog.js'), 'utf8'), ctx);
const CODE = ctx.window.KB_SUBJECT_CODE;

const files = fs.readdirSync(DATA).filter(f => /^[a-z]{2}-g[1-6]-s[12]\.js$/.test(f)).sort();
let ALL = [];
for (const f of files) {
  const c = { window: {}, KB_DATA: [] };
  vm.createContext(c);
  try { vm.runInContext(fs.readFileSync(path.join(DATA, f), 'utf8'), c); } catch (e) {
    console.error(`✗ ${f} 语法错误：${e.message}`); process.exit(1);
  }
  for (const chunk of c.KB_DATA) for (const q of chunk.questions || []) ALL.push(q);
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const BLANK_RE = /_{4,}|（\s*）|\(\s*\)/g;

function exactNorm(s) { return String(s == null ? '' : s).trim(); }
function looseNorm(s) {
  // 只做「全角转半角 + 去空格 + 忽略大小写」，**不删标点**：
  // 标点本身可能就是答案（如「。」「？」），删掉会把不同选项误判成重复。
  return String(s == null ? '' : s)
    .replace(/[\uff01-\uff5e]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\s+/g, '')
    .toLowerCase();
}

function check(q) {
  const errs = [];
  const warns = [];
  const E = m => errs.push(m);
  const W = m => warns.push(m);

  if (!/^[a-z]{2}-g[1-6]-s[12]-\d{3,5}$/.test(q.id || '')) E(`题号格式不合法：${q.id}`);
  if (!q.stem || !String(q.stem).trim()) E('题干为空');
  if (!q.analysis || String(q.analysis).trim().length < 6) E('解析为空或过短');
  if (!Array.isArray(q.kp) || !q.kp.length) E('知识点为空');
  if (!(q.difficulty >= 1 && q.difficulty <= 5)) E(`难度越界：${q.difficulty}`);
  if (!['choice', 'multi', 'fill', 'short'].includes(q.type)) E(`题型非法：${q.type}`);
  if (/如图|下图|见图|如右图/.test(String(q.stem || ''))) E('题干引用了图示，脱离图片无法作答');

  if (q.type === 'choice' || q.type === 'multi') {
    const opts = q.options;
    if (!Array.isArray(opts) || opts.length < 2) E('选项缺失或不足 2 个');
    else {
      // 完全相同的选项：一定是坏题（两个孩子看选项都分不清）
      const seen = new Map();
      opts.forEach((o, i) => {
        const k = exactNorm(o);
        if (seen.has(k)) E(`选项 ${LETTERS[i]} 与 ${LETTERS[seen.get(k)]} 内容完全相同：${o}`);
        seen.set(k, i);
      });
      // 忽略大小写/空格后相同：多为干扰项设计问题，个别（如大写 A 与小写 a）本身是合理答案，降级为提示
      const loose = new Map();
      opts.forEach((o, i) => {
        const k = looseNorm(o);
        if (loose.has(k) && exactNorm(o) !== exactNorm(opts[loose.get(k)])) {
          W(`选项 ${LETTERS[i]}「${o}」与 ${LETTERS[loose.get(k)]}「${opts[loose.get(k)]}」仅大小写或空格不同，易混淆`);
        } else loose.set(k, i);
      });
    }
    if (typeof q.answer !== 'string' || !/^[A-F]+$/.test(q.answer)) E(`答案格式非法：${q.answer}`);
    else {
      const keys = q.answer.split('');
      if (new Set(keys).size !== keys.length) E(`答案含重复字母：${q.answer}`);
      if (Array.isArray(opts)) keys.forEach(k => { if ('ABCDEF'.indexOf(k) >= opts.length) E(`答案 ${k} 超出选项范围`); });
      if (q.type === 'choice' && keys.length !== 1) E(`单选题答案只能 1 个字母：${q.answer}`);
      if (q.type === 'multi' && keys.length < 2) E(`多选题答案至少 2 个字母：${q.answer}`);
      // 答案唯一性：答案选项若与其它选项字面相同，说明有两个"正确答案"
      if (Array.isArray(opts)) {
        const ansSet = new Set(keys.map(k => exactNorm(opts['ABCDEF'.indexOf(k)])));
        opts.forEach((o, i) => {
          const k = 'ABCDEF'[i];
          if (keys.includes(k)) return;
          if (ansSet.has(exactNorm(o))) E(`选项 ${k} 与正确答案内容完全相同，可能存在两个正确答案：${o}`);
        });
      }
    }
  }

  if (q.type === 'fill') {
    if (!Array.isArray(q.answer) || !q.answer.length) E('填空题答案必须是数组');
    else {
      const blanks = (String(q.stem).match(BLANK_RE) || []).length;
      if (blanks === 0) E('填空题题干里没有找到空位标记（____ 或 （ ））');
      if (blanks > q.answer.length) E(`题干空数 ${blanks} 多于答案个数 ${q.answer.length}`);
      q.answer.forEach(a => { if (a === undefined || a === null || String(a).trim() === '') E('填空答案存在空值'); });
    }
  }

  if (q.type === 'short') {
    if (!q.answer || String(q.answer).trim().length < 4) E('简答题参考答案过短');
  }

  // 解析里若显式写了"所以选X"，与标准答案必须一致
  // 注意排除"不选X"——"所以不选D"是在排除D，不能当成"选D"
  const m = String(q.analysis || '').match(/(?<!不)选\s*([A-F]{1,4})(?![A-Za-z])/);
  if (m && (q.type === 'choice' || q.type === 'multi')) {
    const picked = m[1];
    const ans = String(q.answer);
    if (picked.length === 1 ? ans !== picked : (ans.split('').sort().join('') !== picked.split('').sort().join(''))) {
      E(`解析里说"选${picked}"，但标准答案是 ${ans}`);
    }
  }

  // 变式题
  const v = q.variant;
  // 这几类错误可能被 A 类结构问题解释（比如「变式单选题答案只能 1 个字母」，
  // 其实只是变式没标 multi）。先收集起来，等 A 类判定跑完再决定是报 A 还是报 B，
  // 避免同一个毛病报两遍。
  const deferred = [];
  if (!v || typeof v !== 'object') E('缺少变式训练');
  else {
    if (!v.stem || !String(v.stem).trim()) E('变式题干为空');
    if (!v.analysis || String(v.analysis).trim().length < 4) E('变式解析为空或过短');
    if (v.answer === undefined || v.answer === null || v.answer === '') E('变式答案为空');
    const vType = v.type || q.type;
    if (vType === 'choice' || vType === 'multi') {
      if (!Array.isArray(v.options) || v.options.length < 2) deferred.push({ k: 'opts', msg: '变式缺少选项' });
      else if (typeof v.answer === 'string' && /^[A-F]+$/.test(v.answer)) {
        v.answer.split('').forEach(k => { if ('ABCDEF'.indexOf(k) >= v.options.length) E(`变式答案 ${k} 超出变式选项范围`); });
        if (vType === 'choice' && v.answer.length !== 1) deferred.push({ k: 'typeAns', msg: `变式单选题答案只能 1 个字母：${v.answer}` });
        if (vType === 'multi' && v.answer.length < 2) deferred.push({ k: 'typeAns', msg: `变式多选题答案至少 2 个字母：${v.answer}` });
      } else if (Array.isArray(v.answer)) {
        deferred.push({ k: 'typeAns', msg: '变式题型为选择/多选，但答案写成了数组' });
      } else deferred.push({ k: 'typeAns', msg: `变式答案格式非法：${v.answer}` });
      const sameStem = String(v.stem).trim() === String(q.stem).trim();
      const sameOpts = JSON.stringify(v.options || null) === JSON.stringify(q.options || null);
      if (sameStem && sameOpts) E('变式与原题完全相同');
    }
    if (vType === 'fill') {
      if (!Array.isArray(v.answer) || !v.answer.length) deferred.push({ k: 'typeAns', msg: '变式填空答案必须是数组' });
      else {
        const vb = (String(v.stem).match(BLANK_RE) || []).length;
        if (vb > v.answer.length) E(`变式空数 ${vb} 多于变式答案个数 ${v.answer.length}`);
        if (vb === 0) E('变式题干里没有空位标记');
      }
    }
  }

  // ---- A 类 / B 类标记 ----
  // A 类 = 标注与事实对不上，修法唯一（变式的 type 标记、options 的形状），可自动修
  // B 类 = 内容本身对不对，得人来判断（答案选得对不对、题干措辞、解析）
  // 判定规则与 tools/autofix.mjs 共用（tools/lib/a-class.mjs），两边不会打架。
  const aRes = analyzeVariant(q);
  const aKinds = new Set(aRes.fixes.map(f => f.kind));
  for (const d of deferred) {
    if (d.k === 'opts' && aKinds.has('A2')) continue;                      // 被 A2 覆盖
    if (d.k === 'typeAns' && (aKinds.has('A1') || aKinds.has('A3'))) continue; // 被 A1/A3 覆盖
    E(`[B类] ${d.msg}`);
  }
  for (const f of aRes.fixes) E(`[A类:${f.kind}] ${f.why}`);
  for (const m of aRes.manual) W(`[B类] ${m.why}`);
  return { errs, warns };
}

// ---- 选择要检查的题 ----
let list = ALL;
const idsArg = arg('ids');
const fileArg = arg('file');
if (idsArg) {
  const ids = idsArg.split(',').map(s => s.trim()).filter(Boolean);
  list = ALL.filter(q => ids.includes(q.id));
  const found = new Set(list.map(q => q.id));
  ids.filter(i => !found.has(i)).forEach(i => console.log(`✗ 找不到题号：${i}`));
} else if (fileArg) {
  const ids = fs.readFileSync(path.resolve(ROOT, fileArg), 'utf8')
    .split(/\s+/).map(s => s.trim()).filter(s => /^yw-|^sx-|^yy-/.test(s));
  list = ALL.filter(q => ids.includes(q.id));
}

let bad = 0, totalErr = 0, totalWarn = 0, aCount = 0, bCount = 0;
for (const q of list) {
  const r = check(q);
  const errs = r.errs, warns = r.warns;
  errs.forEach(e => { if (e.startsWith('[A类')) aCount++; else if (e.startsWith('[B类')) bCount++; });
  if (errs.length || warns.length) {
    if (errs.length) { bad++; totalErr += errs.length; }
    totalWarn += warns.length;
    console.log(`\n${errs.length ? '✗' : '⚠'} ${q.id}　${q.subject} ${q.grade}年级${q.semester === 1 ? '上' : '下'}册 · ${q.unitName}`);
    console.log(`  题干：${String(q.stem).slice(0, 60).replace(/\n/g, ' ')}`);
    errs.forEach(e => console.log('   - ' + e));
    warns.forEach(e => console.log('   ~ ' + e));
  }
}

console.log('\n=== 回归自测报告 ===');
console.log(`检查题目：${list.length} 题（题库总计 ${ALL.length} 题）`);
console.log(`A 类（结构问题，可自动修）：${aCount} 处　　B 类（内容问题，需人工）：${bCount} 处`);
if (bad === 0) {
  console.log('✅ 已覆盖的结构与一致性规则通过（未进行完整语义正确性或教材适配审查）');
  if (totalWarn) console.log(`（另有 ${totalWarn} 条提示，非错误，处理与否由你决定）`);
} else {
  console.log(`❌ ${bad} 题存在错误，共 ${totalErr} 处`);
  if (aCount) console.log(`   其中 A 类 ${aCount} 处：可用 node tools/autofix.mjs --apply 自动修（改前会留快照）`);
  if (bCount) console.log(`   其中 B 类 ${bCount} 处：需要人工判断，脚本不会动`);
  if (totalWarn) console.log(`   另有 ${totalWarn} 条提示`);
  process.exit(1);
}
