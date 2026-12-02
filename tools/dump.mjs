// 题目预览：node tools/dump.mjs [--subject 数学] [--grade 3] [--sem 1] [--unit u2] [--type fill] [--id sx-g3-s1-001] [--n 5] [--file 输出.txt]
// 不带参数时打印使用说明与各分片概览。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const argv = process.argv.slice(2);
const arg = (k, d = null) => {
  const i = argv.indexOf('--' + k);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
};

const ctx = { window: {}, KB_DATA: [] };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(DATA, 'catalog.js'), 'utf8'), ctx);
const CATALOG = ctx.window.KB_CATALOG;

const files = fs.readdirSync(DATA).filter(f => f.endsWith('.js') && f !== 'catalog.js').sort();
let all = [];
for (const f of files) {
  const c = { window: {}, KB_DATA: [] };
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(DATA, f), 'utf8'), c);
  for (const chunk of c.KB_DATA) for (const q of chunk.questions || []) all.push({ ...q, _file: f });
}

const TYPE_LABEL = { choice: '单选', multi: '多选', fill: '填空', short: '简答' };
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function fmt(q) {
  let s = '';
  s += `【${q.id}】${q.subject} ${q.grade}年级${q.semester === 1 ? '上' : '下'}册 · ${q.unitName}\n`;
  s += `知识点：${(q.kp || []).join(' / ')}　|　题型：${TYPE_LABEL[q.type]}　|　难度：${'★'.repeat(q.difficulty)}\n`;
  s += `题干：${q.stem}\n`;
  if (q.options) q.options.forEach((o, i) => { s += `　${LETTERS[i]}. ${o}\n`; });
  const ans = q.type === 'fill'
    ? (Array.isArray(q.answer) ? q.answer.join('　/　') : q.answer)
    : q.type === 'multi' || q.type === 'choice'
      ? String(q.answer).split('').map(k => {
          const i = LETTERS.indexOf(k);
          return `${k}. ${(q.options || [])[i] ?? ''}`;
        }).join('　')
      : q.answer;
  s += `答案：${ans}\n`;
  s += `解析：${q.analysis}\n`;
  if (q.tip) s += `提示：${q.tip}\n`;
  if (q.variant) {
    s += `变式：${q.variant.stem}\n`;
    if (q.variant.options) q.variant.options.forEach((o, i) => { s += `　${LETTERS[i]}. ${o}\n`; });
    const vAns = q.variant.type === 'fill' || q.type === 'fill'
      ? (Array.isArray(q.variant.answer) ? q.variant.answer.join('　/　') : q.variant.answer)
      : String(q.variant.answer);
    s += `变式答案：${vAns}\n`;
    if (q.variant.analysis) s += `变式解析：${q.variant.analysis}\n`;
  }
  s += '\n' + '─'.repeat(60) + '\n';
  return s;
}

const subject = arg('subject'), grade = arg('grade'), sem = arg('sem'), unit = arg('unit'), type = arg('type'), id = arg('id');
const n = parseInt(arg('n', '5'), 10);
const outFile = arg('file');

if (!subject && !grade && !sem && !unit && !type && !id && !outFile) {
  console.log('题库预览工具用法：\n');
  console.log('  node tools/dump.mjs --subject 数学 --grade 3 --sem 1        查看某学科某年级某册');
  console.log('  node tools/dump.mjs --subject 语文 --unit yw-g3-s1-u4       查看某单元');
  console.log('  node tools/dump.mjs --type fill --n 20                      随机 20 道填空题');
  console.log('  node tools/dump.mjs --id yw-g3-s1-031                       查看指定题号');
  console.log('  node tools/dump.mjs --subject 数学 --n 50 --file 数学题.txt     导出为文本文件');
  console.log('\n分片概览：');
  for (const f of files) {
    const c = { window: {}, KB_DATA: [] };
    vm.createContext(c);
    vm.runInContext(fs.readFileSync(path.join(DATA, f), 'utf8'), c);
    const ch = c.KB_DATA[0];
    console.log(`  ${f.padEnd(16)} ${ch.subject} ${ch.grade}年级${ch.semester === 1 ? '上' : '下'}册　${ch.questions.length} 题`);
  }
  process.exit(0);
}

let list = all;
if (subject) list = list.filter(q => q.subject === subject);
if (grade) list = list.filter(q => String(q.grade) === grade);
if (sem) list = list.filter(q => String(q.semester) === sem);
if (unit) list = list.filter(q => q.unitId === unit || q.unitName === unit);
if (type) list = list.filter(q => q.type === type);
if (id) list = list.filter(q => q.id === id);

if (outFile) {
  const txt = list.map(fmt).join('\n');
  fs.writeFileSync(path.resolve(ROOT, outFile), txt, 'utf8');
  console.log(`已导出 ${list.length} 题到 ${outFile}`);
} else {
  const show = id ? list : list.slice(0, n);
  console.log(show.map(fmt).join('\n'));
  if (!id && list.length > n) console.log(`（共 ${list.length} 题，已显示前 ${n} 题）`);
}
