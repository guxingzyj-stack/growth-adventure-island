// DeepSeek 电脑工作台。密钥设置仅允许本机访问；盒子用连接口令提交审核/补题任务。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { LocalVault } from './lib/local-vault.mjs';
import { atomicJSON } from './lib/bank-store.mjs';
import { createDeepSeek } from './lib/deepseek.mjs';
import { createAITasks } from './lib/ai-tasks.mjs';
import { supplementPlan } from './lib/supplement-plan.mjs';
import { createTutor } from './lib/tutor.mjs';
import { createLocalSpeech } from './lib/local-speech.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const folder = process.env.KB_MANAGEMENT_DIR || path.join(root, '.local/management');
fs.mkdirSync(folder, { recursive: true });
const port = Number(process.env.KB_MANAGEMENT_PORT || 8790);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('电脑服务端口无效');
const settingsFile = path.join(folder, 'settings.json'), jobsFile = path.join(folder, 'jobs.json');
const read = (file, fallback) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
let settings = read(settingsFile, { boxUrl: process.env.KB_BOX_URL || 'http://192.168.0.53:8788', model: 'deepseek-flash' });
const vault = new LocalVault(path.join(folder, 'credentials.protected.json'));
if (process.env.KB_TOKEN && !vault.get().tvToken) vault.update({ tvToken: process.env.KB_TOKEN });
const getKey = () => vault.get().apiKey || process.env.DEEPSEEK_API_KEY || '';
const getToken = () => vault.get().tvToken || process.env.KB_TOKEN || '';
const getModel = () => settings.model;
function privateOrigin(value) {
  const u = new URL(value), p = u.hostname.split('.').map(Number);
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || p.length !== 4 ||
      !p.every(n => Number.isInteger(n) && n >= 0 && n <= 255) ||
      !(p[0] === 127 || p[0] === 10 || p[0] === 192 && p[1] === 168 || p[0] === 172 && p[1] >= 16 && p[1] <= 31))
    throw new Error('请使用盒子的局域网 HTTP 地址');
  return u.origin;
}
settings.boxUrl = privateOrigin(settings.boxUrl);
const interfaces = Object.values(os.networkInterfaces()).flat().filter(x => x && x.family === 'IPv4');
const addresses = [...new Set(['127.0.0.1', 'localhost', ...interfaces.map(x => x.address)])];
const origins = () => new Set([...addresses.map(a => 'http://' + a + ':' + port), settings.boxUrl]);
const loopback = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
function local(req) {
  return loopback(req) && req.headers['x-kb-local'] === '1' &&
    (!req.headers.origin || addresses.filter(a => a === '127.0.0.1' || a === 'localhost').some(a => req.headers.origin === 'http://' + a + ':' + port));
}
async function authorized(req) {
  const expected = getToken(), supplied = req.headers['x-kb-token'];
  if (local(req) || !!expected && typeof supplied === 'string' && supplied.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) return true;
  // 手机已用管理密码登录，凭电视签发的会话访问工作台，无需获取或填写设备连接口令。
  const parent = req.headers['x-kb-parent'];
  if (typeof parent !== 'string' || !/^[A-Za-z0-9_-]{20,128}={0,2}$/.test(parent)) return false;
  try { return (await box('/api/parent-auth', undefined, {'X-KB-Parent':parent})).authorized === true; } catch { return false; }
}
function send(req, res, status, body) {
  const text = JSON.stringify(body), origin = req.headers.origin;
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(text), 'X-Content-Type-Options': 'nosniff' };
  if (origin && origins().has(origin)) Object.assign(headers, { 'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Content-Type, X-KB-Token, X-KB-Local, X-KB-Parent', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', Vary: 'Origin' });
  res.writeHead(status, headers); res.end(text);
}
async function body(req) {
  const chunks = []; let length = 0;
  for await (const chunk of req) { length += chunk.length; if (length > 1024 * 1024) throw new Error('请求内容超过 1 MB'); chunks.push(chunk); }
  const value = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('请求应为 JSON 对象');
  return value;
}
async function box(route, payload, extraHeaders = {}) {
  if (!getToken()) throw new Error('电脑服务尚未配置盒子连接口令');
  const r = await fetch(settings.boxUrl + route, { method: payload === undefined ? 'GET' : 'POST',
    headers: { 'X-KB-Token': getToken(), 'Content-Type': 'application/json', ...extraHeaders },
    body: payload === undefined ? undefined : JSON.stringify(payload), signal: AbortSignal.timeout(15000) });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || (r.status === 403 ? '电脑保存的盒子口令不正确' : '盒子接口请求失败'));
  return data;
}
const modelClient = createDeepSeek({ getKey, getModel });
const tutor = createTutor({box,modelCall:createDeepSeek({getKey,getModel,timeoutMs:30000,maxTokens:900})});
const speech = createLocalSpeech();
async function voiceContext(input) {
  if(!/^child-[a-zA-Z0-9-]{1,64}$/.test(input.childId||'')||typeof input.questionId!=='string')throw Error('语音请求无效');
  const suffix='?child='+encodeURIComponent(input.childId);
  const [settings,learning,status]=await Promise.all([box('/api/settings'+suffix),box('/api/learning'+suffix),box('/api/status')]);
  if(settings.config.gate.tutorEnabled===false||settings.config.gate.tutorVoiceEnabled!==true)throw Error('家长尚未开启这个孩子的语音问答');
  const p=learning.gateState?.pending;if(status.activeChildId!==input.childId||!p||p.questionIds[p.idx]!==input.questionId)throw Error('题目或孩子已切换，请重新召唤');
}
const verificationFingerprint = () => crypto.createHash('sha256').update(getKey() + '\0' + getModel()).digest('hex');
async function modelCall(system, input) {
  const fingerprint = verificationFingerprint();
  try {
    const result = await modelClient(system, input);
    if (fingerprint === verificationFingerprint()) {
      settings.lastVerification = { fingerprint, ok: true, at: Date.now(), model: result.model };
      atomicJSON(settingsFile, settings);
    }
    return result;
  } catch (e) {
    if (fingerprint === verificationFingerprint()) {
      settings.lastVerification = { fingerprint, ok: false, at: Date.now(), error: String(e.message).slice(0, 500) };
      atomicJSON(settingsFile, settings);
    }
    throw e;
  }
}
const tasks = createAITasks({ box, modelCall, getModel });
let jobs = read(jobsFile, []), executing = false;
for (const job of jobs) if (['running', 'queued'].includes(job.status)) {
  job.status = 'failed'; job.error = '电脑服务重启，未继续调用模型；已有草稿保留，可查看后重新提交。'; job.finishedAt = Date.now();
}
const saveJobs = () => atomicJSON(jobsFile, jobs.slice(-100));
saveJobs();
async function processQueue() {
  if (executing) return;
  executing = true;
  try {
    let job;
    while ((job = jobs.find(j => j.status === 'queued'))) {
      job.status = 'running'; job.startedAt = Date.now(); saveJobs();
      try {
        const result = await tasks.run(job, (message, results) => { job.message = message; job.results = results; saveJobs(); });
        Object.assign(job, result, { status: result.partial ? 'failed' : 'succeeded', finishedAt: Date.now() });
        if (result.partial) job.error = '任务未全部完成，部分草稿已保留：' + result.message;
      } catch (e) { job.status = 'failed'; job.error = String(e.message || '任务执行失败').slice(0, 800); job.finishedAt = Date.now(); }
      saveJobs();
    }
  } finally { executing = false; }
}
function status() {
  const check = settings.lastVerification?.fingerprint === verificationFingerprint() ? settings.lastVerification : null;
  return { configured: !!getKey(), model: getModel(), connectedBox: settings.boxUrl,
    verified: !!check?.ok, verificationMessage: check ? check.ok ? '模型连接已验证' : check.error : '密钥保存后需验证连接',
    running: jobs.filter(j => j.status === 'running').length, queued: jobs.filter(j => j.status === 'queued').length };
}
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host || '';
    if (!addresses.some(a => host === a + ':' + port)) { send(req, res, 403, { error: '不允许的主机地址' }); return; }
    if (req.headers.origin && !origins().has(req.headers.origin)) { send(req, res, 403, { error: '不允许的页面来源' }); return; }
    const url = new URL(req.url, 'http://' + host), route = url.pathname;
    if (req.method === 'OPTIONS') { send(req, res, 204, {}); return; }
    if (route.startsWith('/api/')) {
      if (route.startsWith('/api/local/') ? !local(req) : !await authorized(req)) {
        send(req, res, !route.startsWith('/api/local/') && req.headers['x-kb-parent'] ? 401 : 403,
          { error: '请先使用家长管理密码登录；密钥设置仅允许电脑本机访问。' }); return;
      }
      const input = req.method === 'POST' ? await body(req) : {};
      if (['/api/speech/recognize','/api/speech/synthesize'].includes(route) && req.method === 'POST') {
        if (!getToken() || req.headers['x-kb-token'] !== getToken()) {send(req,res,403,{error:'请从电视当前题目使用语音'});return;}
        await voiceContext(input);
        const reply=route.endsWith('/recognize')?await speech.recognize(input.pcm):await speech.synthesize(input.text);
        await voiceContext(input);send(req,res,200,reply);return;
      }
      if (route === '/api/tutor' && req.method === 'POST') {
        // 电视原生桥使用配对凭据，不向网页暴露凭据或模型密钥。
        if (!getToken() || req.headers['x-kb-token'] !== getToken()) {send(req,res,403,{error:'请从电视当前题目召唤精灵'});return;}
        send(req,res,200,await tutor(input));return;
      }
      if (route === '/api/local/config' && req.method === 'GET') {
        send(req, res, 200, { ...status(), hasBoxToken: !!getToken(),
          localUrl: 'http://127.0.0.1:' + port + '/studio.html',
          lanUrls: interfaces.filter(x => !x.internal).map(x => 'http://' + x.address + ':' + port), keyStorage: 'Windows 当前用户加密保存' }); return;
      }
      if (route === '/api/local/config' && req.method === 'POST') {
        if (executing) throw new Error('审核任务正在处理中，请完成后再修改连接设置');
        const boxUrl = privateOrigin(input.boxUrl), model = String(input.model || '').trim();
        if (!/^[a-zA-Z0-9_.-]{1,80}$/.test(model)) throw new Error('模型名称格式无效');
        const patch = {};
        for (const [field, label] of [['apiKey', 'DeepSeek API 密钥'], ['tvToken', '盒子口令']]) {
          const value = String(input[field] || '').trim();
          if (value) { if (value.length < (field === 'apiKey' ? 16 : 6) || value.length > 512 || /\s/.test(value)) throw new Error(label + '格式无效'); patch[field] = value; }
        }
        if (Object.keys(patch).length) vault.update(patch);
        settings = { ...settings, boxUrl, model }; atomicJSON(settingsFile, settings);
        send(req, res, 200, { ok: true, configured: !!getKey(), hasBoxToken: !!getToken() }); return;
      }
      if (route === '/api/local/test' && req.method === 'POST') {
        const tested = await modelCall('请输出 JSON 对象 {"ok":true}，用于验证接口连接。', { task: 'connectivity' });
        if (tested.value.ok !== true) throw new Error('连接有响应，但返回内容未通过验证');
        send(req, res, 200, { ok: true, model: tested.model, usage: tested.usage }); return;
      }
      if (route === '/api/local/box-test' && req.method === 'POST') { const data = await box('/api/settings'); send(req, res, 200, { ok: true, grade: data.config.profile.grade }); return; }
      if (route === '/api/ai/status' && req.method === 'GET') { send(req, res, 200, status()); return; }
      if (route === '/api/ai/plan' && req.method === 'GET') {
        const child=url.searchParams.get('child'),suffix=child?'?child='+encodeURIComponent(child):'';
        const [catalog, config, learning] = await Promise.all([box('/api/bank'), box('/api/settings'+suffix), box('/api/learning'+suffix)]);
        send(req, res, 200, supplementPlan(catalog, config.config.profile, learning)); return;
      }
      if (route === '/api/ai/jobs' && req.method === 'GET') { send(req, res, 200, { jobs: jobs.slice(-30).reverse() }); return; }
      if (route === '/api/ai/jobs' && req.method === 'POST') {
        if (!local(req)) {
          const guard = await box('/api/parent-auth', undefined, { 'X-KB-Parent': String(req.headers['x-kb-parent'] || '') });
          if (guard.configured && !guard.authorized) { send(req, res, 401, { error: '请先在手机完成家长验证，再提交智能任务。' }); return; }
          if (guard.actor?.role === 'viewer') { send(req, res, 403, { error: '只读家长不能提交智能审核或补题任务。' }); return; }
        }
        if (!getKey()) throw new Error('请先在电脑本机连接设置中填写 DeepSeek API 密钥');
        if (!['audit', 'generate'].includes(input.type)) throw new Error('未知任务类型');
        if (input.type === 'audit' && (!Array.isArray(input.questionIds) || input.questionIds.length < 1 || input.questionIds.length > 10)) throw new Error('每次审核 1–10 题');
        if (input.type === 'generate' && (!Number.isInteger(input.count) || input.count < 1 || input.count > 6)) throw new Error('每次补充 1–6 题');
        if (jobs.filter(j => ['running', 'queued'].includes(j.status)).length >= 5) throw new Error('待处理任务已达 5 个，请等待完成');
        if(input.childId && !/^child-[a-zA-Z0-9-]{1,64}$/.test(input.childId))throw new Error('孩子档案标识无效');
        if(input.childId)await box('/api/settings?child='+encodeURIComponent(input.childId));
        const clean = { type: input.type, childId:input.childId, questionIds: input.questionIds, count: input.count, unitId: input.unitId,
          kp: String(input.kp || '').slice(0, 120), curriculum: String(input.curriculum || '').slice(0, 1000), reference: String(input.reference || '').slice(0, 12000) };
        const job = { id: crypto.randomUUID(), type: input.type, input: clean, status: 'queued', createdAt: Date.now(), message: '等待处理', results: [] };
        jobs.push(job); saveJobs(); send(req, res, 202, job); processQueue(); return;
      }
      const match = /^\/api\/ai\/jobs\/([a-f0-9-]+)$/.exec(route);
      if (match && req.method === 'GET') { const job = jobs.find(j => j.id === match[1]); send(req, res, job ? 200 : 404, job || { error: '任务不存在' }); return; }
      send(req, res, 404, { error: '接口不存在' }); return;
    }
    const fileName = route === '/' ? 'studio.html' : decodeURIComponent(route).replace(/^\//, '');
    if (fileName !== 'studio.html' && !/^(?:js|css)\/[a-zA-Z0-9_.-]+\.(?:js|css)$/.test(fileName)) { res.writeHead(404); res.end(); return; }
    const file = path.resolve(root, fileName);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'text/plain', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
  } catch (e) { if (!res.headersSent) send(req, res, 400, { error: String(e.message || '请求失败').slice(0, 800) }); else res.end(); }
});
server.listen(port, '0.0.0.0', () => {
  console.log('DeepSeek 电脑工作台已启动：http://127.0.0.1:' + port + '/studio.html');
  console.log('盒子管理端可使用的电脑服务地址：' + interfaces.filter(x => !x.internal).map(x => 'http://' + x.address + ':' + port).join('，'));
});
server.on('error', error => { console.error(error.code === 'EADDRINUSE' ? '端口已使用，请检查现有工作台。' : '工作台启动失败。'); process.exitCode = 1; });
