// 使用明确的模型测试替身验证生成→独立审核→草稿链路，不调用付费服务。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { BankStore, BankDomain } from './lib/bank-store.mjs';
import { createAITasks } from './lib/ai-tasks.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const C = require('../js/tv-core.js'), folder = fs.mkdtempSync(path.join(os.tmpdir(), 'quizgate-ai-tests-'));
let passed = 0;
try {
  const store = new BankStore(path.join(root, 'data/bank-base.json'), path.join(folder, 'bank'));
  const cfg = C.defaults(); cfg.profile.subjects = ['数学']; cfg.profile.semester = 1; cfg.profile.types = ['choice'];
  const box = async (route, body) => {
    if (route === '/api/bank') return store.catalog();
    if (route === '/api/settings') return { config: cfg };
    if (route === '/api/bank/drafts') return body ? store.saveDraft(body) : { drafts: store.drafts() };
    throw new Error('测试中不允许调用：' + route);
  };
  let calls = 0, independentHadNoAnswers = true;
  function candidate(n) {
    return { id: '模型提供的题号会被忽略', type: 'choice', difficulty: 3, stem: n + '分=( )秒',
      options: [String((n - 1) * 60) + '秒', String(n * 60) + '秒', String((n + 1) * 60) + '秒'], answer: 'B',
      analysis: '1分等于60秒，分钟数乘60换算为秒。', variant: { type: 'choice', stem: (n + 1) + '分=( )秒',
        options: [String(n * 60) + '秒', String((n + 1) * 60) + '秒', String((n + 2) * 60) + '秒'], answer: 'B', analysis: '分钟数乘60即可换算为秒。' } };
  }
  const modelCall = async (_, input) => {
    calls++;
    if (input.count) return { value: { questions: Array.from({ length: input.count }, (_, i) => candidate(43 + i)) }, model: 'test-double' };
    if (input.main) {
      independentHadNoAnswers &&= !('answer' in input.main) && !('analysis' in input.main) && !('answer' in input.variant);
      return { value: { main: { answer: BankDomain.solveSimple(input.main).answer, explanation: '分钟与秒核算', ambiguous: false },
        variant: { answer: BankDomain.solveSimple(input.variant).answer, explanation: '变式换算核算', ambiguous: false } }, model: 'test-double' };
    }
    return { value: { verdict: 'pass', issues: [], summary: '模型替身的合格结果' }, model: 'test-double' };
  };
  const engine = createAITasks({ box, modelCall, getModel: () => 'test-double' });
  const progress = [];
  const result = await engine.run({ type: 'generate', input: { count: 2, unitId: 'sx-g3-s1-u1', kp: '时间单位换算',
    curriculum: '现有三年级时分秒范围（测试）', reference: '1分等于60秒，已学分钟和秒的换算。' } }, (message, results) => progress.push({ message, count: results.length }));
  assert.equal(result.results.filter(x => x.accepted).length, 2); passed++;
  assert.equal(calls, 5); passed++;
  assert.equal(independentHadNoAnswers, true); passed++;
  assert.equal(store.drafts().length, 2); passed++;
  assert.ok(store.drafts().every(d => d.source === 'deepseek' && d.deepseekAudit.verdict === 'pass')); passed++;
  assert.ok(store.drafts().every(d => /^sx-g3-s1-\d{3}$/.test(d.question.id))); passed++;
  assert.equal(store.published().revision, 0); assert.equal(store.catalog().questions.length, 2448); passed++;
  assert.ok(progress.some(p => p.message.includes('独立审核'))); passed++;
  const q = store.catalog().questions.find(q => q.id === 'sx-g3-s1-001');
  let sequence = 0;
  const disagreement = createAITasks({ box, getModel: () => 'test-double', modelCall: async () => {
    sequence++;
    return sequence % 2 ? { value: { main: { answer: 'A', explanation: '模型测试替身答错', ambiguous: false }, variant: { answer: q.variant.answer, explanation: '变式结果', ambiguous: false } } } :
      { value: { verdict: 'pass', issues: [], summary: '模型测试' } };
  } });
  const audit = await disagreement.auditQuestion(q, { curriculum: '测试', reference: '1分等于60秒' }, store.base.units, []);
  assert.equal(audit.verdict, 'review'); assert.ok(audit.issues.some(i => /确定性核算冲突/.test(i.message))); passed++;
  const invalid = createAITasks({ box, getModel: () => 'test-double', modelCall: async () => {
    const q = candidate(91); q.answer = 'A'; return { value: { questions: [q] }, model: 'test-double' };
  } });
  const failed = await invalid.run({ type: 'generate', input: { count: 1, unitId: 'sx-g3-s1-u1', kp: '时间单位换算', curriculum: '测试', reference: '1分等于60秒' } }, () => {});
  assert.equal(failed.partial, true); assert.equal(store.drafts().length, 2); passed++;
  const input = { count: 1, unitId: 'sx-g3-s1-u1', kp: '时间单位换算', curriculum: '测试', reference: '1分等于60秒' };
  let mismatchCalls = 0;
  const wrongCount = createAITasks({ box, getModel: () => 'test-double', modelCall: async () => {
    mismatchCalls++; return { value: { questions: [candidate(51), candidate(52), candidate(53)] } };
  } });
  await assert.rejects(() => wrongCount.run({ type: 'generate', input }, () => {}), /要求生成 1 题，模型返回 3 题/);
  assert.equal(mismatchCalls, 1); assert.equal(store.drafts().length, 2); passed++;
  for (const variantType of ['同题型规则', 'multi']) {
    let unsupportedCalls = 0;
    const unsupported = createAITasks({ box, getModel: () => 'test-double', modelCall: async () => {
      unsupportedCalls++; const q = candidate(55); q.variant.type = variantType;
      return { value: { questions: [q] } };
    } });
    await assert.rejects(() => unsupported.run({ type: 'generate', input }, () => {}), /原题或变式使用了当前学习范围不支持的题型/);
    assert.equal(unsupportedCalls, 1); assert.equal(store.drafts().length, 2); passed++;
  }
  const younger=C.defaults();younger.profile.grade=1;younger.profile.subjects=['数学'];
  const scopes=[];let scopedCalls=0;
  const scoped=createAITasks({getModel:()=> 'test-double',box:async(route,body)=>{
    if(route.startsWith('/api/settings?child=')){scopes.push(route);return{config:route.endsWith('child-younger')?younger:cfg};}return box(route,body);
  },modelCall:async(...args)=>{scopedCalls++;return modelCall(...args)}});
  await assert.rejects(()=>scoped.run({type:'generate',input:{...input,childId:'child-younger'}},()=>{}),/当前启用的学习范围/);assert.equal(scopedCalls,0);passed++;
  await scoped.run({type:'generate',input:{...input,childId:'child-older',count:1}},()=>{});
  assert.deepEqual(scopes,['/api/settings?child=child-younger','/api/settings?child=child-older']);assert.ok(scopedCalls>0);passed++;
  console.log('智能题库链路测试通过：' + passed + ' 项（模型替身，未发起真实 DeepSeek 请求）。');
} finally {
  const resolved = path.resolve(folder), prefix = path.resolve(os.tmpdir()) + path.sep;
  if (!resolved.startsWith(prefix) || !path.basename(resolved).startsWith('quizgate-ai-tests-')) throw new Error('测试目录边界异常');
  fs.rmSync(resolved, { recursive: true, force: true });
}
