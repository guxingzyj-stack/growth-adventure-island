// 本地服务：node tools/serve.mjs [--port 8787] [--no-open]
//
// 作用：让反馈「一键落地」到 inbox/，不用再手动搬文件。
//
// 为什么需要它：浏览器出于安全限制，file:// 打开的页面无法直接写本地文件。
// 但 http://localhost 是安全上下文，可以用两种方式落地：
//   1) 直接 POST 给本服务（最省事，不用任何授权弹窗）
//   2) 用 File System Access API 选目录写（服务端不可用时的兜底）
//
// 本服务同时提供：
//   GET  /                  应用页面
//   GET  /api/ping          探活（应用启动时探测本地服务在不在）
//   POST /api/feedback      收到反馈 → 写入 inbox/反馈清单_YYYY-MM-DD.md
//   GET  /api/check         跑一遍校验与回归，返回结果摘要
//
// 注意：本服务只监听 127.0.0.1，局域网内其他机器访问不到。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INBOX = path.join(ROOT, 'inbox');
const argv = process.argv.slice(2);
const argOf = (k, d) => {
  const i = argv.indexOf('--' + k);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
};
const PORT = parseInt(argOf('port', '8787'), 10);
const NO_OPEN = argv.includes('--no-open');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function send(res, code, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(code, {
    'Content-Type': type,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}
function sendJson(res, code, obj) {
  send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8');
}

// ---- 静态文件 ----
function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel === '/' || rel === '') rel = '/index.html';
  // 防目录穿越
  const target = path.normalize(path.join(ROOT, rel));
  if (!target.startsWith(ROOT)) return send(res, 403, '403');
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    return send(res, 404, '404 找不到：' + rel);
  }
  const ext = path.extname(target).toLowerCase();
  const data = fs.readFileSync(target);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store'
  });
  res.end(data);
}

// ---- 反馈落地 ----
function feedbackFileName() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `反馈清单_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.md`;
}

function writeFeedback(payload) {
  if (!fs.existsSync(INBOX)) fs.mkdirSync(INBOX, { recursive: true });
  const file = path.join(INBOX, feedbackFileName());
  const stamp = new Date().toLocaleString('zh-CN');
  const lines = [];
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (!items.length) return { ok: false, error: '没有反馈内容' };

  items.forEach(it => {
    const id = String(it.id || '').trim();
    if (!id) return;
    lines.push(`## ${id}`);
    lines.push('');
    lines.push(`- 学科：${it.meta || ''}`);
    lines.push(`- 知识点：${it.kp || ''}`);
    lines.push(`- 类型：${(it.types || []).join('、')}`);
    lines.push(`- 备注：${it.note || ''}`);
    lines.push(`- 反馈时间：${it.at || stamp}`);
    lines.push(`- 题干：${String(it.stem || '').replace(/\n/g, ' ')}`);
    lines.push('');
  });
  if (!lines.length) return { ok: false, error: '没有有效的反馈内容' };

  // 文件结构：头部（标题 + 计数） + 分隔线 --- + 一条条反馈
  // 同一天再次落地时：更新头部计数，把新反馈追加到末尾。
  let header, body = '';
  if (fs.existsSync(file)) {
    const old = fs.readFileSync(file, 'utf8');
    const sep = old.indexOf('\n---');
    if (sep >= 0) {
      header = old.slice(0, sep);
      body = old.slice(sep + 1).replace(/^\s*---\s*/, '').replace(/^\s*\n/, '');
    } else {
      // 老格式（没有头部）：整份当作正文，前面补个头
      header = '# 题目反馈清单';
      body = old;
    }
    const m = header.match(/^- 题目数：(\d+)/m);
    const prev = m ? parseInt(m[1], 10) : 0;
    if (m) {
      header = header.replace(/^- 题目数：\d+/m, `- 题目数：${prev + items.length}`);
    } else {
      header = header.replace(/\s*$/, '') + `\n- 题目数：${items.length}\n`;
    }
    header = header.replace(/\s*$/, '') + `\n- 本次追加：${items.length} 条（${stamp}）\n`;
  } else {
    header = `# 题目反馈清单\n\n- 导出时间：${stamp}\n- 题目数：${items.length}\n`;
  }

  const content = header + '\n---\n\n' + (body ? body.replace(/\s*$/, '') + '\n\n' : '') + lines.join('\n');
  fs.writeFileSync(file, content, 'utf8');
  return { ok: true, file: path.relative(ROOT, file), count: items.length };
}

// ---- 跑校验 ----
function runTool(name) {
  try {
    const out = execFileSync(process.execPath, [path.join(ROOT, 'tools', name)], { cwd: ROOT, stdio: 'pipe' }).toString();
    return { ok: true, out: out.split('\n').slice(-12).join('\n') };
  } catch (e) {
    const out = ((e.stdout || '') + (e.stderr || '')).toString();
    return { ok: false, out: out.split('\n').filter(l => l.startsWith('✗')).slice(0, 20).join('\n') };
  }
}

// ---- 请求处理 ----
const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, '');

  const url = req.url || '/';

  if (url.startsWith('/api/ping')) {
    return sendJson(res, 200, { ok: true, service: 'kb-local', inbox: path.relative(ROOT, INBOX) });
  }

  if (url.startsWith('/api/check')) {
    const v = runTool('validate.mjs');
    const r = runTool('regress.mjs');
    return sendJson(res, 200, { ok: v.ok && r.ok, validate: v, regress: r });
  }

  if (url.startsWith('/api/feedback') && req.method === 'POST') {
    let body = '';
    let tooBig = false;
    req.on('data', c => {
      body += c;
      if (body.length > 5 * 1024 * 1024) { tooBig = true; req.destroy(); }
    });
    req.on('end', () => {
      if (tooBig) return sendJson(res, 413, { ok: false, error: '内容太大' });
      try {
        const payload = JSON.parse(body || '{}');
        const res2 = writeFeedback(payload);
        if (!res2.ok) return sendJson(res, 400, res2);
        console.log(`[反馈] 收到 ${res2.count} 条 → ${res2.file}`);
        return sendJson(res, 200, res2);
      } catch (e) {
        return sendJson(res, 400, { ok: false, error: '内容格式不对：' + e.message });
      }
    });
    return;
  }

  if (req.method !== 'GET') return send(res, 405, '405');

  return serveStatic(req, res, url);
});

// ---- 打开浏览器 ----
/**
 * 打开默认浏览器。
 * 注意：Windows 上的 `start` 是 cmd 的**内建命令**，不是可执行文件，
 * 直接 spawn('start', ...) 会抛 ENOENT；而且如果不给它挂 error 监听，
 * 还会变成 unhandled 'error' 事件，把整个服务带崩。所以必须走 cmd /c，
 * 并且一定要把错误兜住——打不开浏览器不该影响服务本身。
 */
function openBrowser(url) {
  let child;
  try {
    if (process.platform === 'win32') {
      child = spawn('cmd', ['/c', 'start', '""', url], { detached: true, stdio: 'ignore', windowsHide: true });
    } else if (process.platform === 'darwin') {
      child = spawn('open', [url], { detached: true, stdio: 'ignore' });
    } else {
      child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
    }
  } catch (e) {
    console.log('  （没能自动打开浏览器，请手动访问上面的地址）');
    return;
  }
  child.on('error', () => {
    console.log('  （没能自动打开浏览器，请手动访问上面的地址）');
  });
  try { child.unref(); } catch (e) { /* 忽略 */ }
}

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${PORT}/`;
  console.log('');
  console.log('  小学知识题库 · 本地服务已启动');
  console.log('  ─────────────────────────────────');
  console.log(`  应用地址：${url}`);
  console.log(`  反馈落地：${path.relative(ROOT, INBOX)}/`);
  console.log('');
  console.log('  在这个地址打开应用，点「一键存到题库文件夹」时，');
  console.log('  反馈会直接写进上面的文件夹，不用再手动搬文件。');
  console.log('');
  console.log('  这个窗口开着就代表服务在跑，关掉窗口服务就停了。');
  console.log('  练习记录不会丢，都存在你自己的浏览器里。');
  console.log('');
  console.log('  按 Ctrl+C 停止服务。');
  console.log('');

  if (!NO_OPEN) openBrowser(url);
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`✗ 端口 ${PORT} 已被占用。换一个端口：node tools/serve.mjs --port 8788`);
  } else {
    console.error('✗ 服务启动失败：' + e.message);
  }
  process.exit(1);
});
