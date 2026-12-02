#!/usr/bin/env node
/* 页面元素自检：抓「JS 里引用了页面里不存在的元素 id」这类低级错
 *
 * 背景（真实踩过）：重写 parent.html 时删掉了 #verInfo，
 * tv-parent.js 里 $('#verInfo').textContent = ... 直接抛 TypeError，
 * 结果 loadBank 回调整个挂掉，页面上所有输入框都停在默认状态，
 * 但页面看起来「正常」，只有眼尖才发现年级是 1 年级。
 * 这种错浏览器不会报警，只能靠自检。
 *
 * 用法：node tools/ui-lint.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/* 哪个页面用哪个脚本 */
const PAGES = [
  { html: 'tv.html', scripts: ['js/tv-ui.js', 'js/gate-ui.js', 'js/tv-core.js', 'js/kb-bridge.js'] },
  { html: 'gate.html', scripts: ['js/gate-page.js', 'js/gate-ui.js', 'js/tv-core.js', 'js/kb-bridge.js'] },
  { html: 'parent.html', scripts: ['js/tv-parent.js', 'js/tv-core.js', 'js/kb-bridge.js'] },
  { html: 'bank.html', scripts: ['js/bank-console.js'] },
  { html: 'brain.html', scripts: ['js/brain.js', 'js/tv-core.js', 'js/kb-bridge.js'] },
  { html: 'index.html', scripts: ['js/app.js'] },
];

const ID_RE = /\$\('#([A-Za-z0-9_-]+)'/g;
const HTML_ID_RE = /id="([A-Za-z0-9_-]+)"/g;

let problems = 0;
let checked = 0;

for (const page of PAGES) {
  let html;
  try {
    html = readFileSync(join(ROOT, page.html), 'utf8');
  } catch {
    console.log(`跳过 ${page.html}（文件不存在）`);
    continue;
  }
  const htmlIds = new Set([...html.matchAll(HTML_ID_RE)].map((m) => m[1]));

  for (const script of page.scripts) {
    let src;
    try {
      src = readFileSync(join(ROOT, script), 'utf8');
    } catch {
      continue;
    }
    const used = new Set([...src.matchAll(ID_RE)].map((m) => m[1]));
    for (const id of used) {
      checked++;
      /* 以 - 结尾的是动态拼接的前缀（如 '#view-' + name），静态检查不了，跳过 */
      if (id.endsWith('-')) continue;
      if (!htmlIds.has(id)) {
        problems++;
        console.log(`✗ ${script} 用到 #${id}，但 ${page.html} 里没有这个元素`);
      }
    }
  }
}

console.log(`\n共检查 ${checked} 处元素引用，${problems} 处问题。`);
if (problems) {
  console.log('提示：元素缺失会在运行时抛 TypeError，把后面的初始化全部打断。');
  process.exit(1);
}
console.log('通过 ✓');
