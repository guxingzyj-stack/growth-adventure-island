#!/usr/bin/env node
/* 电视模式参考服务端（局域网）
 *
 * 干什么用的：
 *   1. 当「电视端」——把配置和进度放在服务端，家长手机扫码就能改设置。
 *      安卓 App 里的 HTTP 服务实现的是同一套协议，这个脚本是它的桌面版参考实现。
 *   2. 让家长端的**远程模式**今天就能测：电脑上跑这个脚本，
 *      手机浏览器打开 http://<电脑IP>:<端口>/parent.html 就能连上。
 *
 * 用法：
 *   node tools/tv-server.mjs                 # 默认 8788，只监听本机
 *   node tools/tv-server.mjs --port 8788 --host 0.0.0.0 --token abc123
 *
 *   --host 0.0.0.0   允许局域网里的手机访问（要设 token 才好用）
 *   --token abc      家长端访问要带 token（?t=abc 或 X-KB-Token 头）
 *
 * 接口（安卓侧照这套实现）：
 *   GET  /api/config    → { profile, gate, adaptive, clock, signal }
 *   POST /api/config    → 同上，写回
 *   POST /api/progress  → { gateState, daily, progress }，电视端写的进度
 *   GET  /api/progress  → 同上
 *   POST /api/force     → 让电视立刻弹题
 *   POST /api/clock     → { minutes } 虚拟时钟往前拨
 *   POST /api/reset     → 重置今日计时与统计，或重新开始初始设置向导
 *   GET  /api/ping      → { ok, version, ip, port }
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { applySettings, settingsSnapshot } from './lib/parent-api.mjs';
import { BankStore, BankDomain } from './lib/bank-store.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATE_FILE = process.env.KB_STATE_FILE || path.join(ROOT, '.tv-server-state.json');

/* ---------------- 参数 ---------------- */
function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return (i >= 0 && process.argv[i + 1]) ? process.argv[i + 1] : def;
}
const PORT = parseInt(arg('port', '8788'), 10);
const HOST = arg('host', '127.0.0.1');
const TOKEN = process.env.KB_TOKEN || arg('token', '');

/* ---------------- 状态 ---------------- */
function defaults() {
  return {
    cfg: {
      profile: {
        grade: 3, semester: 0,
        subjects: ['语文', '数学', '英语'],
        unitIds: [],
        types: ['choice', 'multi', 'short']
      },
      gate: {
        intervalMinutes: 25, batchQuestions: 6, dailyMinutes: 30,
        mode: 'cumulative', activeFrom: '19:00', activeTo: '21:30',
        requireCorrect: true, maxRetries: 2
      },
      adaptive: {
        enabled: true, targetAccuracy: 0.75, startDifficulty: 3,
        currentDifficulty: 3, windowSize: 20, step: 0.35
      },
      clock: { offsetMs: 0 },
      signal: { forceAt: 0 }
    },
    tv: {
      gateState: { accumulatedSec: 0, lastTickAt: 0, pending: null, force: false, seenForceAt: 0 },
      daily: {},
      progress: {}
    }
  };
}

function loadState() {
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const s = JSON.parse(raw);
    if (s && s.cfg && s.tv) return s;
  } catch (e) { /* 没有就新建 */ }
  return defaults();
}
let STATE = loadState();
const bankStore = new BankStore(path.join(ROOT, 'data/bank-base.json'), process.env.KB_BANK_DIR || path.join(ROOT, '.local/reference-bank'), bank => {
  const task = STATE.tv.gateState.pending;
  if (!task) return;
  task.questionSnapshot = task.questionSnapshot || {};
  for (const id of task.questionIds) if (!task.questionSnapshot[id] && bank.BY_ID[id]) task.questionSnapshot[id] = bank.BY_ID[id];
  saveState();
}, () => STATE.cfg.profile);

function saveState() {
  try { fs.writeFileSync(STATE_FILE, JSON.stringify(STATE, null, 2), 'utf8'); } catch (e) { /* 忽略 */ }
}

/* ---------------- 工具 ---------------- */
function lanIP() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const n of nets[name] || []) {
      if (n.family === 'IPv4' && !n.internal) return n.address;
    }
  }
  return '127.0.0.1';
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
};

function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-KB-Token',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve) => {
    let buf = '';
    req.on('data', (c) => {
      buf += c;
      if (buf.length > 4 * 1024 * 1024) { req.destroy(); resolve(null); }   /* 配置不会这么大 */
    });
    req.on('end', () => {
      if (!buf) return resolve({});
      try { resolve(JSON.parse(buf)); } catch (e) { resolve(null); }
    });
    req.on('error', () => resolve(null));
  });
}

function authorized(req, url) {
  if (!TOKEN) return true;
  const h = req.headers['x-kb-token'];
  const q = url.searchParams.get('t');
  return h === TOKEN || q === TOKEN;
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  if (rel.split('/').some(part => part === '..' || part === '.')) { res.writeHead(403); res.end('forbidden'); return; }
  if (!/^\/(?:index|parent|bank|tv|gate|brain)\.html$/.test(rel) &&
      !/^\/(?:js|css|data)\/[a-zA-Z0-9_./-]+$/.test(rel) && !/^\/tools\/(?:demo|phone-preview)\.html$/.test(rel)) {
    res.writeHead(404); res.end('not found'); return;
  }
  /* 防目录穿越 */
  const full = path.join(ROOT, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!full.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 找不到：' + rel);
      return;
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-store'
    });
    fs.createReadStream(full).pipe(res);
  });
}

/* ---------------- 请求处理 ---------------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const p = url.pathname;

  if (req.method === 'OPTIONS') { sendJSON(res, 204, {}); return; }

  if (p.startsWith('/api/')) {
    if (!authorized(req, url)) { sendJSON(res, 403, { ok: false, error: 'token 不对' }); return; }
    const body = req.method === 'POST' ? await readBody(req) : null;
    if (req.method === 'POST' && body === null) { sendJSON(res, 400, { ok: false, error: 'JSON 解析失败' }); return; }

    switch (p) {
      case '/api/ai-worker':
        try {
          if (req.method === 'POST') {
            const u = new URL(body.url), parts = u.hostname.split('.').map(Number);
            if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || parts.length !== 4 ||
                !parts.every(n => Number.isInteger(n) && n >= 0 && n <= 255) ||
                !(parts[0] === 10 || parts[0] === 127 || parts[0] === 192 && parts[1] === 168 || parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31))
              throw new Error('请填写电脑的局域网服务地址');
            STATE.workerUrl = u.origin; saveState();
          }
          sendJSON(res, 200, { url: STATE.workerUrl || '' });
        } catch (e) { sendJSON(res, 400, { error: e.message }); }
        return;
      case '/api/bank': case '/api/bank/published': case '/api/bank/drafts':
      case '/api/bank/publish': case '/api/bank/history': case '/api/bank/rollback':
        try {
          let result;
          if (req.method === 'GET' && p === '/api/bank') result = bankStore.catalog();
          else if (req.method === 'GET' && p === '/api/bank/published') result = bankStore.published();
          else if (req.method === 'GET' && p === '/api/bank/drafts') result = { drafts: bankStore.drafts() };
          else if (req.method === 'GET' && p === '/api/bank/history') result = { history: bankStore.history() };
          else if (req.method === 'POST' && p === '/api/bank/drafts') result = body.operation === 'delete' ? bankStore.deleteDraft(body.draftId) : bankStore.saveDraft(body);
          else if (req.method === 'POST' && p === '/api/bank/publish') result = bankStore.commit(body);
          else if (req.method === 'POST' && p === '/api/bank/rollback') result = bankStore.rollback(body);
          else { sendJSON(res, 405, { error: '不支持的方法' }); return; }
          sendJSON(res, 200, result);
        } catch (e) { sendJSON(res, e.status || 400, { error: e.message }); }
        return;
      case '/api/settings':
        try {
          if (req.method === 'POST') {
            const next = applySettings(STATE.cfg, body);
            if (!BankDomain.pool(bankStore.catalog(), next.profile).length) throw new Error('当前出题范围没有可用题目');
            STATE.cfg = next; saveState();
          }
          else if (req.method !== 'GET') { sendJSON(res, 405, { error: '不支持的方法' }); return; }
          sendJSON(res, 200, settingsSnapshot(STATE.cfg));
        } catch (e) { sendJSON(res, e.status || 400, { error: e.message }); }
        return;
      case '/api/learning':
        sendJSON(res, 200, { ...STATE.tv, app: STATE.app || {} }); return;
      case '/api/status':
        sendJSON(res, 200, { phase: STATE.tv.gateState.pending ? 'answering' : 'counting', running: true,
          accumulatedSec: STATE.tv.gateState.accumulatedSec, intervalMinutes: STATE.cfg.gate.intervalMinutes,
          pendingCount: STATE.tv.gateState.pending?.questionIds.length || 0,
          pendingIndex: STATE.tv.gateState.pending?.idx || 0, bankRevision: bankStore.published().revision, version: '电脑参考服务' }); return;
      case '/api/ping':
        sendJSON(res, 200, { ok: true, version: 'tv5', ip: lanIP(), port: PORT, time: Date.now() });
        return;

      case '/api/config':
        if (req.method === 'POST') {
          if (!body || !body.profile) { sendJSON(res, 400, { ok: false, error: '配置不完整' }); return; }
          STATE.cfg = body;
          saveState();
          sendJSON(res, 200, { ok: true });
          return;
        }
        sendJSON(res, 200, STATE.cfg);
        return;

      case '/api/progress':
        if (req.method === 'POST') {
          STATE.tv = body || STATE.tv;
          saveState();
          sendJSON(res, 200, { ok: true });
          return;
        }
        sendJSON(res, 200, STATE.tv);
        return;

      case '/api/setup-trial':
        sendJSON(res, 409, { rendered: false, error: '本地预览无法验证电视画面，请连接电视后再验机。' });
        return;

      case '/api/force':
        STATE.cfg.signal = STATE.cfg.signal || { forceAt: 0 };
        STATE.cfg.signal.forceAt = Date.now();
        saveState();
        sendJSON(res, 200, { ok: true, forceAt: STATE.cfg.signal.forceAt });
        return;

      case '/api/clock': {
        const min = (body && body.minutes) || 30;
        STATE.cfg.clock = STATE.cfg.clock || { offsetMs: 0 };
        STATE.cfg.clock.offsetMs = (STATE.cfg.clock.offsetMs || 0) + Math.round(min) * 60000;
        saveState();
        sendJSON(res, 200, { ok: true, clock: STATE.cfg.clock });
        return;
      }

      case '/api/reset': {
        if (req.method !== 'POST') { sendJSON(res, 405, { ok: false, error: '不支持的方法' }); return; }
        if (body?.resetSetup === true) {
          delete STATE.cfg.gate.setupVersion;
        } else {
          const now = Date.now() + (STATE.cfg.clock?.offsetMs || 0);
          const local = new Date(now);
          const today = [local.getFullYear(), local.getMonth() + 1, local.getDate()]
            .map(part => String(part).padStart(2, '0')).join('-');
          delete STATE.tv.daily[today];
          Object.assign(STATE.tv.gateState, { accumulatedSec: 0, lastTickAt: now });
        }
        saveState();
        sendJSON(res, 200, { ok: true });
        return;
      }

      default:
        sendJSON(res, 404, { ok: false, error: '没有这个接口：' + p });
        return;
    }
  }

  serveStatic(req, res, p);
});

server.listen(PORT, HOST, () => {
  const ip = lanIP();
  console.log('');
  console.log('  电视模式参考服务端已启动');
  console.log('  ------------------------------------------');
  console.log('  本机    http://127.0.0.1:' + PORT + '/');
  if (HOST === '0.0.0.0') {
    console.log('  局域网  http://' + ip + ':' + PORT + '/' + (TOKEN ? '?t=' + TOKEN : ''));
    console.log('           家长端 http://' + ip + ':' + PORT + '/parent.html' + (TOKEN ? '?t=' + TOKEN : ''));
  } else {
    console.log('  （只监听本机。手机要连的话加 --host 0.0.0.0 --token <随便一串>）');
  }
  console.log('  状态文件 ' + STATE_FILE);
  console.log('');
});
