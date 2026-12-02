// 定期体检报告：node tools/fixreport.mjs [--out 报告.md] [--quiet]
//
// 用途：定时任务用。只读扫描，出一份人能看懂的报告。
//
// ⚠ 本脚本绝不修改任何题目，也不改任何数据文件。
//    它只做「看」和「写报告」两件事。报告写到 docs/reports/ 下。
//    真要改题，走 node tools/autofix.mjs --apply（会先留快照）。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyzeVariant } from './lib/a-class.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const INBOX = path.join(ROOT, 'inbox');
const REPORTS = path.join(ROOT, 'docs', 'reports');
const argv = process.argv.slice(2);
const arg = (k, d = null) => {
  const i = argv.indexOf('--' + k);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
};
const quiet = argv.includes('--quiet');

// ---- 载入题库 ----
const files = fs.readdirSync(DATA).filter(f => /^[a-z]{2}-g[1-6]-s[12]\.js$/.test(f)).sort();
const ALL = [];
for (const f of files) {
  const c = { window: {}, KB_DATA: [] };
  vm.createContext(c);
  try { vm.runInContext(fs.readFileSync(path.join(DATA, f), 'utf8'), c); } catch (e) {
    console.error(`✗ ${f} 语法错误：${e.message}`);
    process.exit(1);
  }
  for (const chunk of c.KB_DATA) for (const q of chunk.questions || []) ALL.push(q);
}

// ---- 版本 ----
let version = '未知';
try {
  const c = { window: {} };
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(DATA, 'kb-version.js'), 'utf8'), c);
  version = (c.window.KB_VERSION && c.window.KB_VERSION.version) || '未知';
} catch (e) { /* 版本文件读不到就写未知 */ }

// ---- 跑一遍校验与回归 ----
function runTool(name) {
  try {
    const out = execFileSync(process.execPath, [path.join(ROOT, 'tools', name)], { cwd: ROOT, stdio: 'pipe' }).toString();
    return { ok: true, out };
  } catch (e) {
    const out = ((e.stdout || '') + (e.stderr || '')).toString();
    return { ok: false, out };
  }
}
const vRes = runTool('validate.mjs');
const rRes = runTool('regress.mjs');

function pickStat(text, re) {
  const m = text.match(re);
  return m ? m[1] : null;
}
const vErrCount = pickStat(vRes.out, /共\s*(\d+)\s*处错误/) || (vRes.ok ? '0' : '?');
const aCount = pickStat(rRes.out, /A 类（结构问题，可自动修）：(\d+)\s*处/) || '0';
const bCount = pickStat(rRes.out, /B 类（内容问题，需人工）：(\d+)\s*处/) || '0';
const rBad = pickStat(rRes.out, /❌\s*(\d+)\s*题存在错误/);
const rWarn = pickStat(rRes.out, /另有\s*(\d+)\s*条提示/);

// ---- A 类扫描（只看不改）----
const aFixes = [], aManual = [];
for (const q of ALL) {
  const r = analyzeVariant(q);
  if (r.fixes.length || r.manual.length) aFixes.push({ q, ...r });
}

// ---- inbox 里的反馈统计 ----
const fbCount = new Map();
let fbFiles = 0;
if (fs.existsSync(INBOX)) {
  for (const f of fs.readdirSync(INBOX)) {
    if (!/\.(md|txt)$/i.test(f)) continue;
    if (f === 'README.md') continue;
    fbFiles++;
    const txt = fs.readFileSync(path.join(INBOX, f), 'utf8');
    const re = /^##\s+([a-z]{2}-g[1-6]-s[12]-\d{3,5})\s*$/gm;
    let m;
    while ((m = re.exec(txt))) fbCount.set(m[1], (fbCount.get(m[1]) || 0) + 1);
  }
}

// ---- 组装报告 ----
const now = new Date();
const p2 = n => String(n).padStart(2, '0');
const stamp = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())} ${p2(now.getHours())}:${p2(now.getMinutes())}`;
const dateOnly = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;

const L = [];
L.push('# 题库体检报告');
L.push('');
L.push(`- 生成时间：${stamp}`);
L.push(`- 题库版本：${version}`);
L.push(`- 本次为只读检查，未改动任何题目`);
L.push('');
L.push('## 一、总览');
L.push('');
L.push('| 项目 | 结果 |');
L.push('| --- | --- |');
L.push(`| 题目总数 | ${ALL.length} 题（${files.length} 个分片） |`);
L.push(`| 结构校验 | ${vRes.ok ? '✅ 通过' : `❌ 有 ${vErrCount} 处错误`} |`);
L.push(`| 回归自测 | ${rRes.ok ? '✅ 通过' : `❌ ${rBad} 题有问题`}${rWarn ? `（另有 ${rWarn} 条提示）` : ''} |`);
L.push(`| A 类结构问题 | ${aCount} 处（可自动修，脚本不会自己动） |`);
L.push(`| B 类内容问题 | ${bCount} 处（需人工判断） |`);
L.push(`| 待处理反馈 | ${fbCount.size} 道题（来自 ${fbFiles} 个反馈文件） |`);
L.push('');

L.push('## 二、A 类结构问题（可以自动修）');
L.push('');
if (!aFixes.length) {
  L.push('没有发现结构性问题。');
} else {
  L.push('以下是「标注与事实对不上」的问题：题型标记缺失或写错、选项被 `|` 粘在一起。');
  L.push('它们修法唯一，可以放心让脚本改（改前会自动留快照）。');
  L.push('');
  L.push('```bash');
  L.push('node tools/autofix.mjs          # 先预演，看看会改什么');
  L.push('node tools/autofix.mjs --apply  # 确认后实际写入');
  L.push('```');
  L.push('');
  for (const p of aFixes) {
    L.push(`### ${p.q.id}　${p.q.subject} ${p.q.grade}年级${p.q.semester === 1 ? '上' : '下'}册 · ${p.q.unitName}`);
    L.push('');
    L.push(`- 题干：${String(p.q.stem).replace(/\n/g, ' ').slice(0, 80)}`);
    for (const f of p.fixes) L.push(`- ✎ **[${f.kind}]** ${f.field}：${f.before === null ? '(没有)' : JSON.stringify(f.before)} → ${JSON.stringify(f.after)}　—　${f.why}`);
    for (const m of p.manual) L.push(`- ⚠ **需人工**：${m.why}`);
    L.push('');
  }
}

L.push('## 三、B 类内容问题（必须人工判断）');
L.push('');
if (!bCount || bCount === '0') {
  L.push('当前没有 B 类问题。');
} else {
  L.push('这些涉及「答案对不对、题干怎么措辞、解析讲得对不对」，脚本不会动，请人工判断。');
  L.push('');
  const bLines = (rRes.out || '').split('\n').filter(l => l.includes('[B类]'));
  bLines.forEach(l => L.push('- ' + l.trim()));
}
L.push('');

L.push('## 四、待处理的用户反馈');
L.push('');
if (!fbCount.size) {
  L.push('inbox/ 里没有待处理的反馈。');
} else {
  L.push('孩子/用户标记过的题目问题，等着人工改：');
  L.push('');
  L.push('| 题号 | 标记次数 |');
  L.push('| --- | --- |');
  [...fbCount.entries()].sort((a, b) => b[1] - a[1]).forEach(([id, n]) => L.push(`| ${id} | ${n} |`));
  L.push('');
  L.push('汇总成修订清单：');
  L.push('');
  L.push('```bash');
  L.push('node tools/feedback.mjs --out 修订清单.md');
  L.push('```');
}
L.push('');

L.push('## 五、建议的下一步');
L.push('');
const steps = [];
if (aCount !== '0') steps.push(`跑 \`node tools/autofix.mjs --apply\` 自动修掉 ${aCount} 处 A 类结构问题（会先留快照）`);
if (bCount !== '0') steps.push(`人工处理 ${bCount} 处 B 类内容问题`);
if (fbCount.size) steps.push(`跑 \`node tools/feedback.mjs\` 汇总 ${fbCount.size} 道题的反馈，改完后补新题`);
if (!vRes.ok) steps.push('结构校验有错误，先看 `node tools/validate.mjs` 的输出');
if (!steps.length) steps.push('题库当前是干净的，无需处理');
steps.forEach((s, i) => L.push(`${i + 1}. ${s}`));
L.push('');
L.push('---');
L.push('');
L.push('> 本报告由 `node tools/fixreport.mjs` 生成，只读，不改动任何题目。');
L.push('> 报告本身也算一份留痕：每次体检都留一份，方便回头看什么时候改了什么。');

const text = L.join('\n');
fs.mkdirSync(REPORTS, { recursive: true });
const outPath = arg('out') ? path.resolve(ROOT, arg('out')) : path.join(REPORTS, `体检报告_${dateOnly}.md`);
fs.writeFileSync(outPath, text, 'utf8');

if (!quiet) {
  console.log('=== 题库体检报告 ===');
  console.log(`题库：${version}　${ALL.length} 题（${files.length} 个分片）`);
  console.log(`结构校验：${vRes.ok ? '✅ 通过' : `❌ ${vErrCount} 处错误`}`);
  console.log(`回归自测：${rRes.ok ? '✅ 通过' : `❌ ${rBad} 题有问题`}${rWarn ? `（另有 ${rWarn} 条提示）` : ''}`);
  console.log(`A 类（可自动修）：${aCount} 处`);
  console.log(`B 类（需人工）  ：${bCount} 处`);
  console.log(`待处理反馈     ：${fbCount.size} 道题`);
  console.log('');
  console.log(`报告已写入：${path.relative(ROOT, outPath)}`);
  console.log('（本次为只读检查，未改动任何题目）');
}
