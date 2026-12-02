// A 类结构问题自动修复：node tools/autofix.mjs [--apply] [--ids 题号,题号] [--out 修复清单.md]
//
// 用途：把「判据唯一、修法唯一」的结构性缺陷自动修掉，不用人逐题看。
//
// ⚠ 严格边界（只改标注，不改内容）：
//   本脚本只允许修改变式的两个字段——type（题型标记）和 options（选项数组的形状）。
//   绝不修改 answer、stem、analysis、kp、difficulty。理由：
//   「把 type 从 choice 改成 multi」是让数据说实话；而「把答案 ACD 改成 AC」
//   是替人做内容判断，那是 B 类，必须人工。
//
// A 类（可自动修，判据唯一）：
//   1. 变式缺 type 标记      —— 由答案形态唯一推断
//   2. 变式 options 是字符串 —— 用 | 分隔的粘连字符串，拆成数组
//   3. 变式 type 与答案不符   —— 答案字母数唯一决定题型（1 个=choice，多个=multi）
//
// B 类（本脚本只报告、不修改）：
//   · 变式答案本身选错了（比如 D 那个选项其实是错的）
//   · 变式题干缺空位标记（补在哪里、怎么措辞，是内容判断）
//   · 选项意思相近、解析讲错、难度不合适
//
// 用法：
//   node tools/autofix.mjs                 预演：只打印将要做的改动，不写文件（默认）
//   node tools/autofix.mjs --apply         实际写入（写入前自动快照，写后自动校验，不通过自动回滚）
//   node tools/autofix.mjs --ids a,b       只处理指定题号
//   node tools/autofix.mjs --out 修复清单.md  把改动清单写成文件
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { analyzeVariant } from './lib/a-class.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const HISTORY = path.join(ROOT, 'docs', 'history');
const argv = process.argv.slice(2);
const arg = (k, d = null) => {
  const i = argv.indexOf('--' + k);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
};
const APPLY = argv.includes('--apply');
const idsArg = arg('ids');

const ctx = { window: {}, KB_DATA: [] };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(DATA, 'catalog.js'), 'utf8'), ctx);

const files = fs.readdirSync(DATA).filter(f => /^[a-z]{2}-g[1-6]-s[12]\.js$/.test(f)).sort();

// ---- 载入题库 ----
const ALL = [];
const byFile = new Map();
for (const f of files) {
  const c = { window: {}, KB_DATA: [] };
  vm.createContext(c);
  try { vm.runInContext(fs.readFileSync(path.join(DATA, f), 'utf8'), c); } catch (e) {
    console.error(`✗ ${f} 语法错误：${e.message}`); process.exit(1);
  }
  for (const chunk of c.KB_DATA) {
    for (const q of chunk.questions || []) {
      ALL.push(q);
      byFile.set(q.id, { file: f, q });
    }
  }
}

// ---- A 类判定 ----
// 判定规则放在 tools/lib/a-class.mjs，与 tools/regress.mjs 共用同一套判据。
// （A 类 / B 类的边界说明见那个文件的开头注释。）

// ---- 扫描 ----
let target = ALL;
if (idsArg) {
  const ids = idsArg.split(',').map(s => s.trim()).filter(Boolean);
  target = ALL.filter(q => ids.includes(q.id));
}

const plan = [];
for (const q of target) {
  const r = analyzeVariant(q);
  if (r.fixes.length || r.manual.length) plan.push({ q, ...r });
}

const fixCount = plan.reduce((n, p) => n + p.fixes.length, 0);
const manualCount = plan.reduce((n, p) => n + p.manual.length, 0);

console.log('=== A 类结构问题扫描 ===');
console.log(`扫描 ${target.length} 题，发现 ${fixCount} 处可自动修、${manualCount} 处需人工处理`);
console.log('');

if (!plan.length) {
  console.log('✅ 没有发现结构性问题。');
  process.exit(0);
}

for (const p of plan) {
  console.log(`${p.q.id}　${p.q.subject} ${p.q.grade}年级${p.q.semester === 1 ? '上' : '下'}册 · ${p.q.unitName}`);
  console.log(`  题干：${String(p.q.stem).slice(0, 50).replace(/\n/g, ' ')}`);
  for (const f of p.fixes) {
    const b = f.before === null ? '(没有)' : (typeof f.before === 'string' ? f.before : JSON.stringify(f.before));
    const a = typeof f.after === 'string' ? f.after : JSON.stringify(f.after);
    console.log(`  ✎ [${f.kind}] ${f.field}：${b} → ${a}`);
    console.log(`     ${f.why}`);
  }
  for (const m of p.manual) {
    console.log(`  ⚠ [${m.kind}] ${m.why}`);
  }
  console.log('');
}

// ---- 写清单文件 ----
const outFile = arg('out');
if (outFile) {
  const L = [];
  L.push('# 结构问题自动修复清单');
  L.push('');
  L.push(`- 生成时间：${new Date().toLocaleString('zh-CN')}`);
  L.push(`- 扫描题目：${target.length} 题`);
  L.push(`- 可自动修：${fixCount} 处　需人工：${manualCount} 处`);
  L.push(`- 模式：${APPLY ? '已写入' : '仅预演（未写入）'}`);
  L.push('');
  L.push('> 本清单只涉及变式的 `type` 与 `options` 两个字段。答案、题干、解析一律不改。');
  L.push('');
  for (const p of plan) {
    L.push(`## ${p.q.id}`);
    L.push('');
    L.push(`- 位置：${p.q.subject} ${p.q.grade}年级${p.q.semester === 1 ? '上' : '下'}册 · ${p.q.unitName}`);
    L.push(`- 题干：${String(p.q.stem).replace(/\n/g, ' ').slice(0, 100)}`);
    for (const f of p.fixes) {
      const b = f.before === null ? '(没有)' : (typeof f.before === 'string' ? f.before : JSON.stringify(f.before));
      const a = typeof f.after === 'string' ? f.after : JSON.stringify(f.after);
      L.push(`- ✎ 自动修 [${f.kind}] \`${f.field}\`：${b} → ${a}　（${f.why}）`);
    }
    for (const m of p.manual) L.push(`- ⚠ 人工处理：${m.why}`);
    L.push('');
  }
  fs.writeFileSync(path.resolve(ROOT, outFile), L.join('\n'), 'utf8');
  console.log(`修复清单已写入：${outFile}`);
  console.log('');
}

// ---- 不写入模式到此为止 ----
if (!APPLY) {
  console.log('ℹ 这是预演模式，未改动任何文件。确认无误后加 --apply 实际写入。');
  process.exit(0);
}

// ================= 实际写入 =================
console.log('=== 开始写入 ===');

// ---- 源码级精确定位工具 ----
/**
 * 在 src 中找到从 startIdx 开始、与之配对的右大括号位置。
 * 会跳过字符串字面量（含转义）与注释，避免被字符串里的括号骗到。
 */
function matchBrace(src, startIdx) {
  let depth = 0, i = startIdx;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      i++;
      while (i < src.length) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === quote) { i++; break; }
        i++;
      }
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (ch === '/' && src[i + 1] === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) return i; }
    i++;
  }
  return -1;
}

/**
 * 在一个对象字面量的源码区间内，找出指定 key 的值区间 [valueStart, valueEnd)。
 * 只匹配该对象「直接子属性」，不会误伤嵌套对象里的同名 key。
 * 同时支持两种键写法：裸键（id: "x"）与带引号键（"id": "x"）。
 */
function findFieldInObject(src, objStart, objEnd, key) {
  let depth = 0, i = objStart;
  while (i < objEnd) {
    const ch = src[i];

    // --- 情况一：带引号的键 ---
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      const strStart = i;
      i++;
      while (i < src.length) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === quote) { i++; break; }
        i++;
      }
      if (depth === 1) {
        const after = src.slice(i, i + 40);
        const m = after.match(/^\s*:\s*/);
        if (m && src.slice(strStart + 1, i - 1) === key) {
          const r = readValue(src, i + m[0].length);
          if (r) return r;
        }
      }
      continue;
    }

    // --- 情况二：裸键（标识符）---
    if (/[A-Za-z_$]/.test(ch)) {
      const idStart = i;
      while (i < src.length && /[A-Za-z0-9_$]/.test(src[i])) i++;
      const ident = src.slice(idStart, i);
      // 裸键后面必须紧跟冒号
      const m = src.slice(i, i + 40).match(/^\s*:\s*/);
      if (m && depth === 1 && ident === key) {
        const r = readValue(src, i + m[0].length);
        if (r) return r;
      }
      continue;
    }

    if (ch === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (ch === '/' && src[i + 1] === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
    if (ch === '{' || ch === '[' || ch === '(') depth++;
    else if (ch === '}' || ch === ']' || ch === ')') depth--;
    i++;
  }
  return null;
}

/** 从值起点读取一个 JS 字面量的区间（字符串 / 数组 / 对象） */
function readValue(src, vStart) {
  const c = src[vStart];
  if (c === '"' || c === "'" || c === '`') {
    let j = vStart + 1;
    while (j < src.length) {
      if (src[j] === '\\') { j += 2; continue; }
      if (src[j] === c) { j++; break; }
      j++;
    }
    return { start: vStart, end: j };
  }
  if (c === '[') {
    let d = 0, j = vStart;
    while (j < src.length) {
      const c2 = src[j];
      if (c2 === '"' || c2 === "'" || c2 === '`') {
        const q = c2; j++;
        while (j < src.length) { if (src[j] === '\\') { j += 2; continue; } if (src[j] === q) { j++; break; } j++; }
        continue;
      }
      if (c2 === '[') d++;
      else if (c2 === ']') { d--; if (d === 0) { j++; break; } }
      j++;
    }
    return { start: vStart, end: j };
  }
  if (c === '{') {
    const end = matchBrace(src, vStart);
    if (end < 0) return null;
    return { start: vStart, end: end + 1 };
  }
  return null;
}

/** 找到题目对象：先用 id 锚点定位，再往回找它所属的 `{` */
function locateQuestionObject(src, qid) {
  const anchor = `id: "${qid}"`;
  let from = 0, ai;
  while ((ai = src.indexOf(anchor, from)) >= 0) {
    // 往前找最近的 '{'，并确认这个 id 就在这个对象的第一层
    let ob = src.lastIndexOf('{', ai);
    while (ob >= 0) {
      const end = matchBrace(src, ob);
      if (end > ai) {
        // 找到该对象内 id 字段的值区间，确认它就是我们要找的那个 id
        const field = findFieldInObject(src, ob, end, 'id');
        if (field && field.end === ai + anchor.length) {
          return { objStart: ob, objEnd: end };
        }
      }
      ob = src.lastIndexOf('{', ob - 1);
    }
    from = ai + anchor.length;
  }
  return null;
}

// 1. 先快照（回退地基）
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const snapDir = path.join(HISTORY, `autofix-${stamp}`);
fs.mkdirSync(snapDir, { recursive: true });
for (const f of files) fs.copyFileSync(path.join(DATA, f), path.join(snapDir, f));
console.log(`已快照到 docs/history/autofix-${stamp}/（${files.length} 个文件）`);

// 2. 按文件分组，逐题精确改写
const touched = new Map(); // file -> [{qid, fixes}]
for (const p of plan) {
  if (!p.fixes.length) continue;
  const info = byFile.get(p.q.id);
  if (!touched.has(info.file)) touched.set(info.file, []);
  touched.get(info.file).push(p);
}

let changedFiles = 0, changedItems = 0, failedItems = [];
for (const [f, items] of touched) {
  const full = path.join(DATA, f);
  let src = fs.readFileSync(full, 'utf8');
  let fileChanged = false;

  for (const p of items) {
    let applied = 0;
    // 每次改动后都重新定位，避免偏移量失效
    for (const fx of p.fixes) {
      const loc = locateQuestionObject(src, p.q.id);
      if (!loc) { console.log(`  ⚠ 找不到 ${p.q.id} 的源码位置，跳过`); failedItems.push(p.q.id); break; }

      const vField = findFieldInObject(src, loc.objStart, loc.objEnd, 'variant');
      if (!vField) { console.log(`  ⚠ ${p.q.id} 找不到 variant 字段，跳过`); failedItems.push(p.q.id); break; }
      const vObjStart = vField.start;
      const vObjEnd = matchBrace(src, vObjStart);
      if (vObjEnd < 0) { console.log(`  ⚠ ${p.q.id} 的 variant 块不完整，跳过`); failedItems.push(p.q.id); break; }

      const fld = findFieldInObject(src, vObjStart, vObjEnd, fx.field);
      if (fld) {
        // 已有该字段 → 替换值
        const rep = fx.field === 'type' ? `"${fx.after}"` : JSON.stringify(fx.after);
        src = src.slice(0, fld.start) + rep + src.slice(fld.end);
      } else if (fx.field === 'type') {
        // 没有 type 字段 → 在 variant 的 { 之后插入
        const at = vObjStart + 1;
        src = src.slice(0, at) + `\n        type: "${fx.after}",` + src.slice(at);
      } else {
        console.log(`  ⚠ ${p.q.id} 的 variant 里没有 options 字段，跳过`);
        failedItems.push(p.q.id);
        break;
      }
      applied++;
      changedItems++;
      fileChanged = true;
    }
    if (applied < p.fixes.length) {
      console.log(`  ⚠ ${p.q.id} 只改成了 ${applied}/${p.fixes.length} 处`);
    }
  }

  if (fileChanged) {
    fs.writeFileSync(full, src, 'utf8');
    changedFiles++;
  }
}
console.log(`已写入 ${changedFiles} 个分片文件，共 ${changedItems} 处改动`);
if (failedItems.length) console.log(`⚠ ${failedItems.length} 处未能自动定位：${failedItems.join('、')}`);

// 3. 校验：跑 validate + regress，只比对「新增错误」——仓库里本来就有的错不该算在本次头上
console.log('');
console.log('=== 写入后校验 ===');
const { execFileSync } = await import('node:child_process');

function runCheck(script) {
  try {
    const out = execFileSync(process.execPath, [path.join(ROOT, 'tools', script)], { cwd: ROOT, stdio: 'pipe' }).toString();
    return { ok: true, errs: [] };
  } catch (e) {
    const out = ((e.stdout || '') + (e.stderr || '')).toString();
    return { ok: false, errs: out.split('\n').filter(l => l.trim().startsWith('✗')).map(l => l.trim()) };
  }
}

// 写入前的基线
const baseline = {};
for (const s of ['validate.mjs', 'regress.mjs']) baseline[s] = runCheck(s);

let newErrs = [];
for (const script of ['validate.mjs', 'regress.mjs']) {
  const after = runCheck(script);
  const before = new Set(baseline[script].errs);
  const added = after.errs.filter(l => !before.has(l));
  if (added.length) {
    console.log(`❌ ${script} 新增 ${added.length} 处错误`);
    added.slice(0, 10).forEach(l => console.log('   ' + l));
    newErrs.push(script);
  } else {
    const keep = baseline[script].errs.length;
    console.log(`✅ ${script} 通过${keep ? `（仓库原有 ${keep} 处错误未变化）` : ''}`);
  }
}

if (newErrs.length) {
  console.log('');
  console.log('=== 校验出现新增错误，自动回滚 ===');
  for (const f of files) fs.copyFileSync(path.join(snapDir, f), path.join(DATA, f));
  console.log(`已回滚到写入前状态（快照在 docs/history/autofix-${stamp}/）`);
  process.exit(1);
}

console.log('');
console.log('✅ 写入完成且校验通过。');
console.log(`   快照：docs/history/autofix-${stamp}/`);
console.log('   别忘了把这次改动追加到 tools/changes.md。');
