// 家长端/题库/DeepSeek 适配回归。所有发布操作使用临时存储，不改真实题库或盒子。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { BankStore, BankDomain } from './lib/bank-store.mjs';
import { applySettings, settingsSnapshot, ParentDomain as P } from './lib/parent-api.mjs';
import { supplementPlan } from './lib/supplement-plan.mjs';
import { createDeepSeek } from './lib/deepseek.mjs';
import { createAITasks } from './lib/ai-tasks.mjs';
const require = createRequire(import.meta.url), C = require('../js/tv-core.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'quizgate-management-tests-'));
const baseFile = path.join(root, 'data/bank-base.json'), base = JSON.parse(fs.readFileSync(baseFile, 'utf8'));
let passed = 0;
function check(label, fn) { fn(); passed++; }
const clone = x => JSON.parse(JSON.stringify(x));
let child;
try {
  const cfg = C.defaults(), editable = P.editable(cfg);
  check('默认设置可保存', () => assert.deepEqual(P.validate(editable), []));
  for (const [field, value] of [['intervalMinutes', 0], ['batchQuestions', 31], ['activeFrom', '25:00']]) {
    check('拒绝非法设置 ' + field, () => { const bad = clone(editable); bad.gate[field] = value; assert.ok(P.validate(bad).length); });
  }
  check('拒绝空科目', () => { const bad = clone(editable); bad.profile.subjects = []; assert.ok(P.validate(bad).length); });
  const initial = settingsSnapshot(cfg), update = clone(editable); update.gate.batchQuestions = 1;
  check('保存保留时钟与运行时难度', () => {
    const newer = clone(cfg); newer.clock.offsetMs = 888; newer.adaptive.currentDifficulty = 4;
    const saved = applySettings(newer, { expectedRevision: initial.revision, config: update });
    assert.equal(saved.clock.offsetMs, 888); assert.equal(saved.adaptive.currentDifficulty, 4); assert.equal(saved.gate.batchQuestions, 1);
  });
  check('配置冲突返回 409', () => assert.throws(() => applySettings(cfg, { expectedRevision: 'stale', config: update }), e => e.status === 409));
  const q = base.questions.find(x => x.id === 'sx-g3-s1-001');
  check('全量基础题结构符合新协议', () => assert.ok(base.questions.every(x => !BankDomain.validate(x, base.units).length)));
  check('错误的秒数答案被拦截', () => { const bad = clone(q); bad.answer = 'A'; assert.equal(BankDomain.audit(bad, base.units).verdict, 'block'); });
  check('正确的单位换算可核算', () => assert.equal(BankDomain.solveSimple(q).answer, 'B'));
  check('看板只使用传入的盒子记录', () => {
    const view = P.learning({ app: {}, progress: { [q.id]: { seen: 2, right: 0, wrong: 2, last: 100 } } }, [q]);
    assert.equal(view.wrong.length, 1); assert.equal(view.wrong[0].rec.wrong, 2); assert.equal(view.kps[0].mastery, 0);
  });
  const mem = {};
  C.setStorage({ get: k => mem[k] ?? null, set: (k, v) => { mem[k] = v; }, remove: k => { delete mem[k]; } });
  const state = C.defaults(); state.profile.subjects = ['数学']; state.profile.semester = 1; state.profile.types = ['choice']; state.gate.batchQuestions = 1;
  const bank = { QUESTIONS: [q], BY_ID: { [q.id]: clone(q) }, revision: 9 };
  const task = C.buildTask(state, bank, Date.now());
  check('每批设置一题实际出一题', () => assert.equal(task.questionIds.length, 1));
  check('题目快照记录版本', () => { assert.equal(task.bankRevision, 9); assert.equal(task.questionSnapshot[q.id].answer, 'B'); });
  bank.BY_ID[q.id].answer = 'A';
  check('当前批次按原快照判分', () => assert.equal(C.submitAnswer(state, bank, task, q.id, ['B']).right, true));
  delete task.questionSnapshot; C.save(state);
  const outdated = clone(state), stored = JSON.parse(mem[C.TV_KEY]);
  stored.gateState.pending.questionSnapshot = { [q.id]: q }; mem[C.TV_KEY] = JSON.stringify(stored); C.save(outdated);
  check('旧页面保存不删除原生补入的快照', () => assert.equal(C.load().gateState.pending.questionSnapshot[q.id].answer, 'B'));
  let preserved;
  const store = new BankStore(baseFile, path.join(temp, 'bank'), b => { preserved = clone(b.BY_ID[q.id]); });
  const changed = clone(q); changed.analysis += '请先确认单位再计算。';
  const draft = store.saveDraft({ expectedRevision: 0, question: changed });
  check('草稿不修改已发布题库', () => assert.equal(store.catalog().questions.find(x => x.id === q.id).analysis, q.analysis));
  check('未经家长确认不可发布', () => assert.throws(() => store.commit({ expectedRevision: 0, draftIds: [draft.id] })));
  store.commit({ expectedRevision: 0, draftIds: [draft.id], parentApproved: true });
  check('发布保存旧快照', () => assert.equal(preserved.analysis, q.analysis));
  check('发布后可读到修订', () => assert.equal(store.catalog().questions.find(x => x.id === q.id).analysis, changed.analysis));
  check('重启存储后版本保持', () => assert.equal(new BankStore(baseFile, path.join(temp, 'bank')).published().revision, 1));
  store.rollback({ expectedRevision: 1, targetRevision: 0, parentApproved: true });
  check('回退作为新版本且恢复原内容', () => { assert.equal(store.published().revision, 2); assert.equal(store.catalog().questions.find(x => x.id === q.id).analysis, q.analysis); });
  const d1 = store.saveDraft({ expectedRevision: 2, question: changed }), d2 = store.saveDraft({ expectedRevision: 2, question: changed });
  store.commit({ expectedRevision: 2, draftIds: [d1.id], parentApproved: true });
  check('旧草稿不能覆盖其他已发布修订', () => assert.throws(() => store.commit({ expectedRevision: 3, draftIds: [d2.id], parentApproved: true }), e => e.status === 409));
  const fakeQuestions = Array.from({ length: 8 }, (_, i) => ({ ...q, id: 'test-' + i, kp: ['测试知识点'], difficulty: i < 4 ? 1 : 3 }));
  const plan = supplementPlan({ questions: fakeQuestions, disabled: [] }, { ...cfg.profile, subjects: ['数学'] }, { progress: {} });
  check('基础题过多时规划补中高难度题', () => { assert.deepEqual(plan.items[0].difficulty, [3, 4]); assert.equal(plan.items[0].count, 2); });
  check('无成绩不冒充真实薄弱点', () => assert.match(plan.basis, /仅按/));
  const narrowProfile = { ...cfg.profile, subjects: ['数学'], semester: 1, types: ['choice'], unitIds: ['sx-g3-s1-u1'] };
  const protectedStore = new BankStore(baseFile, path.join(temp, 'protected-bank'), () => {}, () => narrowProfile);
  const usable = BankDomain.pool(protectedStore.catalog(), narrowProfile);
  const disables = usable.map(q => protectedStore.saveDraft({ expectedRevision: 0, action: 'disable', questionId: q.id }));
  check('拒绝清空当前孩子的可用题池', () => assert.throws(() => protectedStore.commit({ expectedRevision: 0, parentApproved: true,
    draftIds: disables.map(d => d.id) }), /当前孩子/));
  check('被拒绝的发布不改变版本', () => assert.equal(protectedStore.published().revision, 0));
  const secret = 'test-only-not-a-real-api-key'; let captured;
  const deepseek = createDeepSeek({ getKey: () => secret, getModel: () => 'deepseek-flash', fetchImpl: async (url, options) => {
    captured = { url, options }; return { ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }] }) };
  } });
  await deepseek('返回 JSON', { task: 'test' });
  check('模型使用官方端点及结构化输出', () => { assert.equal(captured.url, 'https://api.deepseek.com/chat/completions');
    assert.equal(JSON.parse(captured.options.body).response_format.type, 'json_object'); assert.ok(!captured.options.body.includes(secret)); });
  const blank = createDeepSeek({ getKey: () => secret, getModel: () => 'deepseek-flash', fetchImpl: async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '  ' } }] }) }) });
  await assert.rejects(() => blank('JSON', {}), /空内容/); passed++;
  const invalid = createDeepSeek({ getKey: () => secret, getModel: () => 'deepseek-flash', fetchImpl: async () => ({ ok: false, status: 401 }) });
  await assert.rejects(() => invalid('JSON', {}), e => /密钥无效/.test(e.message) && !e.message.includes(secret)); passed++;
  let firstInput;
  const tasks = createAITasks({ box: () => {}, getModel: () => 'mock-test', modelCall: async (system, input) => {
    if (!firstInput) { firstInput = input; return { value: { main: { answer: 'B', explanation: '单位核算', ambiguous: false },
      variant: { answer: q.variant.answer, explanation: '变式核算', ambiguous: false } }, model: 'mock-test' }; }
    return { value: { verdict: 'pass', issues: [], summary: '模型测试' }, model: 'mock-test' };
  } });
  const bad = clone(q); bad.answer = 'A';
  const audited = await tasks.auditQuestion(bad, { curriculum: '测试课程范围', reference: '测试参考' }, base.units, []);
  check('独立解答输入不提供标准答案与解析', () => { assert.ok(!('answer' in firstInput.main)); assert.ok(!('analysis' in firstInput.main)); });
  check('模型说通过也不能覆盖确定性错误', () => assert.equal(audited.verdict, 'block'));

  const listener = net.createServer(); listener.listen(0, '127.0.0.1'); await once(listener, 'listening');
  const port = listener.address().port; await new Promise(resolve => listener.close(resolve));
  const token = cryptoToken();
  child = spawn(process.execPath, ['tools/tv-server.mjs', '--port', String(port)], { cwd: root, windowsHide: true,
    env: { ...process.env, KB_TOKEN: token, KB_STATE_FILE: path.join(temp, 'reference.json'), KB_BANK_DIR: path.join(temp, 'http-bank') }, stdio: 'ignore' });
  const url = 'http://127.0.0.1:' + port;
  const api = async (route, input, auth = true) => {
    const r = await fetch(url + route, { method: input === undefined ? 'GET' : 'POST', headers: { ...(auth ? { 'X-KB-Token': token } : {}), 'Content-Type': 'application/json' },
      body: input === undefined ? undefined : JSON.stringify(input), signal: AbortSignal.timeout(5000) }); return { status: r.status, data: await r.json() };
  };
  const deadline = Date.now() + 10000;
  while (true) { try { await api('/api/ping'); break; } catch (e) { if (Date.now() > deadline) throw e; await new Promise(r => setTimeout(r, 100)); } }
  check('未授权不能读家长设置', () => {}); assert.equal((await api('/api/settings', undefined, false)).status, 403);
  const before = (await api('/api/settings')).data, desired = P.editable(before.config); desired.gate.batchQuestions = 1;
  assert.equal((await api('/api/settings', { expectedRevision: before.revision, config: desired })).status, 200); passed++;
  assert.equal((await api('/api/settings', { expectedRevision: before.revision, config: desired })).status, 409); passed++;
  const fresh = (await api('/api/settings')).data, emptyRange = P.editable(fresh.config);
  emptyRange.profile.subjects = ['数学']; emptyRange.profile.unitIds = ['sx-g3-s1-u999'];
  assert.equal((await api('/api/settings', { expectedRevision: fresh.revision, config: emptyRange })).status, 400); passed++;
  const hd = await api('/api/bank/drafts', { expectedRevision: 0, question: changed }); assert.equal(hd.status, 200); passed++;
  const published = await api('/api/bank/publish', { expectedRevision: 0, draftIds: [hd.data.id], parentApproved: true });
  assert.equal(published.data.revision, 1); passed++;
  assert.equal((await api('/api/bank/rollback', { expectedRevision: 1, targetRevision: 0, parentApproved: true })).data.revision, 2); passed++;
  const rawSecret = await fetch(url + '/js/%2e%2e%2f.local/management/credentials.protected.json'); assert.notEqual(rawSecret.status, 200); passed++;
  console.log('管理端回归通过：' + passed + ' 项（配置冲突、真实记录、答案核算、快照、发布回退、模型失败与 HTTP 协议）。');
} finally {
  if (child) { child.kill(); await once(child, 'exit').catch(() => {}); }
  const resolved = path.resolve(temp), intended = path.resolve(os.tmpdir()) + path.sep;
  if (!resolved.startsWith(intended) || !path.basename(resolved).startsWith('quizgate-management-tests-')) throw new Error('测试目录边界校验失败');
  fs.rmSync(resolved, { recursive: true, force: true });
}
function cryptoToken() { return 'test-' + Math.random().toString(36).slice(2); }
