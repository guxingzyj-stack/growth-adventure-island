// 从现有分片生成原生可读取的 JSON；内容哈希用于防止向不同基础题库发布补丁。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { baseShards } from './lib/base-shards.mjs';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const context = { window: {}, KB_DATA: [] };
vm.createContext(context);
for (const name of ['catalog.js', 'kb-version.js', ...baseShards(path.join(root, 'data'))])
  vm.runInContext(fs.readFileSync(path.join(root, 'data', name), 'utf8'), context);
const questions = context.KB_DATA.flatMap(chunk => chunk.questions).sort((a, b) => a.id.localeCompare(b.id));
const units = {};
for (const [subject, grades] of Object.entries(context.window.KB_CATALOG))
  for (const [grade, semesters] of Object.entries(grades)) for (const [semester, names] of Object.entries(semesters))
    names.forEach((name, i) => { units[context.window.KB_SUBJECT_CODE[subject] + '-g' + grade + '-s' + semester + '-u' + (i + 1)] =
      { name, subject, grade: +grade, semester: +semester }; });
const body = { schema: 1, baseVersion: context.window.KB_VERSION.version, units, questions };
// Shipped banks with the same question IDs and units. A compatibility-list change
// also changes the digest below, so include the outgoing released bank.
body.compatibleBaseHashes = [
  'c7e019393cd4e783adb9e65e37abce78503e1e65bff3b7d59a4a62454f4e2253',
  'db25d3ac4d1902a008068bfb33dbb98a74a9c48d49186564e2a050f9195a5d3f',
  'b7256158a1d82f2dd68d22dbb81d22cf05f98a580a96491ef5afe7a9fb271821',
  '3c5f24d7d8419c2258f4414f1bc2926d6924e02fa4d807d2815ca1cc18823612', // 5.59.1 / 5.59.4
  '844d5d7bdb02d60628271c024a61ff2b373147d53c2ebf751d084a6adf57e02f', // 5.60.3
  '20592470513dffd2d09b270580f05414704da84b087dbe2676e1654e1cb7ad8b'  // 5.61.0–5.64.0
];
body.baseHash = crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');
const text = JSON.stringify(body);
const target = path.join(root, 'data/bank-base.json');
if (process.argv.includes('--check')) {
  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== text) throw new Error('基础题库 JSON 未同步，请运行 node tools/build-bank.mjs');
  console.log('基础题库 JSON 一致：' + questions.length + ' 题');
} else {
  fs.writeFileSync(target, text); console.log('已生成基础题库 JSON：' + questions.length + ' 题，' + Object.keys(units).length + ' 个单元');
}
