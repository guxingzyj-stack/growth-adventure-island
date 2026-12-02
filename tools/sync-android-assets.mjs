/* 把网页资源同步到安卓工程的 assets 目录
 *
 * 为什么要单独同步：安卓 App 里跑的是同一套网页（gate.html / parent.html / data/*.js）。
 * 网页改了、安卓里的没改，孩子看到的就是旧版本——这种 bug 最难查。
 * 所以每次改完网页就跑一次这个脚本，并且**跑完要人看一眼输出**。
 *
 * 用法（在项目根目录执行）：
 *   node tools/sync-android-assets.mjs            同步（有变化才复制）
 *   node tools/sync-android-assets.mjs --check    只看会改哪些，不动手
 *   node tools/sync-android-assets.mjs --force    全量重拷（忽略内容比对）
 *
 * 安全约定：
 *   - 同步前把旧内容留一份到 assets/.www-bak/，人可以直接 diff
 *   - 只动 assets/www/ 这一个目录，别的不碰
 *   - 每个文件同步后校验 sha256，对不上就报错退出
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DEST = path.resolve(ROOT, 'android/app/src/main/assets/www');
const BAK = path.resolve(ROOT, 'android/app/src/main/assets/.www-bak');

const args = process.argv.slice(2);
const CHECK = args.includes('--check');
const FORCE = args.includes('--force');

/* 要同步的东西：整个 css / js / data 目录 + 几个 html */
const DIRS = ['css', 'js', 'data', 'assets'];
const HTML = ['index.html', 'tv.html', 'gate.html', 'parent.html', 'bank.html', 'courses.html', 'brain.html', 'standalone-ai.html'];

function sha(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
}

function walk(dir, base = '') {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full, rel));
    else if (e.isFile()) out.push(rel);
  }
  return out;
}

function collect() {
  const files = [];
  for (const d of DIRS) {
    const dir = path.join(ROOT, d);
    if (!fs.existsSync(dir)) {
      console.warn(`  ! 目录不存在，跳过：${d}/`);
      continue;
    }
    for (const rel of walk(dir)) {
      // 旧插画已有部署用 WebP；星芽是透明 PNG 成品，需原样进入安装包。
      if(d === 'assets' && rel.endsWith('.png') && rel !== 'adventure/guide-spirit-xingya-v1.png') continue;
      files.push(`${d}/${rel}`);
    }
  }
  for (const h of HTML) {
    if (fs.existsSync(path.join(ROOT, h))) files.push(h);
  }
  return files.sort();
}

function readIfExists(p) {
  try { return fs.readFileSync(p); } catch { return null; }
}

function main() {
  execFileSync(process.execPath, [path.join(ROOT, 'tools/build-bank.mjs'), ...(CHECK ? ['--check'] : [])], { cwd: ROOT, stdio: 'inherit' });
  console.log('网页资源 → 安卓 assets 同步');
  console.log(`  源目录：${ROOT}`);
  console.log(`  目标：  ${DEST}`);
  console.log(`  模式：  ${CHECK ? '只检查（不动文件）' : FORCE ? '全量重拷' : '按内容比对'}`);
  console.log('');

  const files = collect();
  if (!files.length) {
    console.error('没找到任何可同步的文件，检查一下源目录。');
    process.exit(1);
  }

  let changed = 0;
  let same = 0;
  const changedList = [];
  const missing = [];

  for (const rel of files) {
    const src = path.join(ROOT, rel);
    const dst = path.join(DEST, rel);
    const sb = fs.readFileSync(src);
    const db = readIfExists(dst);

    if (db && sha(sb) === sha(db)) {
      same++;
      continue;
    }
    if (!db) missing.push(rel);
    changed++;
    changedList.push({ rel, bytes: sb.length, reason: db ? '内容有变' : '新增' });
  }

  console.log(`共 ${files.length} 个文件：需要处理 ${changed} 个，内容一致 ${same} 个`);
  if (changedList.length) {
    console.log('');
    console.log('会变化的文件：');
    for (const c of changedList) {
      console.log(`  ${c.reason === '新增' ? '+' : '~'} ${c.rel}  ${(c.bytes / 1024).toFixed(1)} KB`);
    }
  }

  const wanted = new Set(files);
  const extra = walk(DEST).filter(rel => !wanted.has(rel));
  if (CHECK) {
    for (const rel of extra) console.log('目标中多余的文件：' + rel);
    if (changed || extra.length) process.exitCode = 1;
    console.log('（--check 模式：没有改动任何文件）');
    return;
  }
  if (!changed && !extra.length) {
    console.log('');
    console.log('内容完全一致，不用动。');
    return;
  }

  /* 留备份：同步前的旧内容留一份，人可以直接 diff */
  console.log('');
  console.log('先备份旧内容到 ' + path.relative(ROOT, BAK));
  fs.mkdirSync(BAK, { recursive: true });
  for (const rel of files.concat(extra)) {
    const old = readIfExists(path.join(DEST, rel));
    if (old === null) continue;
    const bdst = path.join(BAK, rel);
    fs.mkdirSync(path.dirname(bdst), { recursive: true });
    fs.writeFileSync(bdst, old);
  }

  console.log('写入新内容...');
  for (const rel of files) {
    const src = path.join(ROOT, rel);
    const dst = path.join(DEST, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    const sb = fs.readFileSync(src);
    fs.writeFileSync(dst, sb);
    const back = readIfExists(dst);
    if (back === null || sha(back) !== sha(sb)) {
      console.error(`  × 校验失败：${rel}`);
      process.exit(1);
    }
  }

  /* 目标目录里多出来的文件（源里已经删了）要清掉，
   * 不然安卓里会留着旧版本的文件，页面加载到旧的就白搭了。 */
  for (const rel of extra) {
    fs.rmSync(path.join(DEST, rel));
    console.log(`  - 删除了多余文件：${rel}`);
  }

  const total = files.reduce((n, rel) => n + fs.statSync(path.join(DEST, rel)).size, 0);
  console.log('');
  console.log(`同步完成：${files.length} 个文件，${(total / 1024 / 1024).toFixed(2)} MB`);
  console.log('旧版本留在 ' + path.relative(ROOT, BAK) + '，可以拿它对比一下改了什么。');
}

main();
