// 真盒子管理接口验收：临时设置立即恢复；发布临时草稿后回退。保留真实学习记录。
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), D = require('../js/parent-domain.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const host = process.env.KB_HOST || '192.168.0.53', token = process.env.KB_TOKEN;
if (!token) throw new Error('请通过 KB_TOKEN 提供盒子连接口令');
const out = path.join(root, 'docs/reports', 'box-management-' + new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, { recursive: true });
const save = (name, data) => fs.writeFileSync(path.join(out, name), JSON.stringify(data, null, 2).split(token).join('[REDACTED]'));
async function api(route, body, expected = 200) {
  const r = await fetch('http://' + host + ':8788' + route, { method: body === undefined ? 'GET' : 'POST',
    headers: { 'X-KB-Token': token, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000) });
  const value = await r.json();
  if (r.status !== expected) throw new Error(route + ' HTTP ' + r.status + ': ' + (value.error || '响应不符合预期'));
  return value;
}
let baseline, recordsBefore, bankBefore, settingsChanged = false, testConfig, publishedRevision, rolledBack = false;
const draftIds = [], evidence = [], clone = x => JSON.parse(JSON.stringify(x));
let passed = false, restored = false;
async function restoreSettings() {
  if (!settingsChanged) return;
  const now = await api('/api/settings'), current = D.editable(now.config), original = D.editable(baseline.config);
  for (const field of ['intervalMinutes', 'batchQuestions']) if (current.gate[field] === testConfig.gate[field]) current.gate[field] = original.gate[field];
  await api('/api/settings', { expectedRevision: now.revision, config: current }); settingsChanged = false;
}
try {
  baseline = await api('/api/settings'); recordsBefore = await api('/api/learning'); bankBefore = await api('/api/bank');
  if (!recordsBefore.gateState.pending) throw new Error('本次快照验收要求已有未完成任务，避免临时题影响真实出题。');
  save('settings-before.json', baseline); save('records-before.json', recordsBefore);
  save('bank-before.json', { revision: bankBefore.revision, count: bankBefore.questions.length, disabled: bankBefore.disabled });
  testConfig = D.editable(baseline.config); testConfig.gate.intervalMinutes = 2; testConfig.gate.batchQuestions = 1;
  await api('/api/settings', { expectedRevision: baseline.revision, config: testConfig }); settingsChanged = true;
  const echo = await api('/api/settings');
  if (!isDeepStrictEqual(D.editable(echo.config), testConfig)) throw new Error('设置保存后回读不一致');
  evidence.push('设置保存与回读一致');
  await api('/api/settings', { expectedRevision: baseline.revision, config: testConfig }, 409); evidence.push('旧配置版本被拒绝');
  const badConfig = clone(testConfig); badConfig.gate.batchQuestions = 31;
  await api('/api/settings', { expectedRevision: echo.revision, config: badConfig }, 400); evidence.push('越界题量被拒绝');
  await restoreSettings();
  console.log('真机设置保存、回读、冲突与校验通过，原配置已恢复。');

  const math = bankBefore.questions.find(q => q.id === 'sx-g3-s1-001'), badMath = clone(math); badMath.answer = 'A';
  await api('/api/bank/drafts', { expectedRevision: bankBefore.revision, question: badMath }, 400); evidence.push('原生端拦截错误的单位换算答案');
  const task = recordsBefore.gateState.pending, currentId = task.questionIds[task.idx || 0];
  const current = bankBefore.questions.find(q => q.id === currentId);
  const updated = clone(current); updated.analysis += '（发布通道验收，结束后回退。）';
  const d1 = await api('/api/bank/drafts', { expectedRevision: bankBefore.revision, question: updated }); draftIds.push(d1.id);
  const used = new Set(bankBefore.questions.map(q => q.id));
  let n = 1; while (n <= 999 && used.has('sx-g3-s1-' + String(n).padStart(3, '0'))) n++;
  const added = clone(math); added.id = 'sx-g3-s1-' + String(n).padStart(3, '0');
  added.stem = '10分=( )秒'; added.options = ['60秒','600秒','6000秒','3600秒']; added.answer = 'B';
  added.analysis = '1分是60秒，10×60=600，因此是600秒。'; added.source = '发布通道临时验收，结束后回退';
  added.variant = { type:'choice',stem:'2时=( )分',options:['60分','120分','180分','240分'],answer:'B',analysis:'1时有60分，2×60=120分。' };
  const d2 = await api('/api/bank/drafts', { expectedRevision: bankBefore.revision, question: added }); draftIds.push(d2.id);
  const staged = await api('/api/bank');
  if (staged.revision !== bankBefore.revision || staged.questions.length !== bankBefore.questions.length) throw new Error('草稿提前改变了已发布题库');
  await api('/api/bank/publish', { expectedRevision: bankBefore.revision, draftIds }, 400); evidence.push('未经家长确认不能发布');
  const publication = await api('/api/bank/publish', { expectedRevision: bankBefore.revision, draftIds, parentApproved: true, note: '管理通道验收：临时修订与新增，随后回退' });
  publishedRevision = publication.revision;
  const live = await api('/api/bank'), learning = await api('/api/learning');
  if (live.questions.length !== bankBefore.questions.length + 1 || !live.questions.some(q => q.id === added.id)) throw new Error('新增题未进入题库');
  if (learning.gateState.pending.questionSnapshot[currentId].analysis !== current.analysis) throw new Error('正在做的题未冻结原内容');
  evidence.push('草稿不提前生效、发布后新增题可读、旧批次快照保持');
  save('published-evidence.json', { revision: publishedRevision, count: live.questions.length, addedId: added.id, frozenId: currentId, frozenAnalysisMatches: true });
  console.log('真机题库发布通过：新增与修订已回读，原未完成任务保留快照。');
  if (process.argv.includes('--reboot')) {
    const child = spawn(process.execPath, ['tools/box-boot.mjs'], { cwd: root, env: process.env, stdio: 'inherit', windowsHide: true });
    const [code] = await once(child, 'exit'); if (code !== 0) throw new Error('发布后重启验收失败');
    const afterBoot = await api('/api/bank'), afterRecords = await api('/api/learning');
    if (afterBoot.revision !== publishedRevision || afterRecords.gateState.pending.questionSnapshot[currentId].analysis !== current.analysis)
      throw new Error('重启后发布版本或原题快照丢失');
    evidence.push('发布版本与旧批次快照跨真实重启保持');
  }
  await api('/api/bank/rollback', { expectedRevision: publishedRevision, targetRevision: bankBefore.revision, parentApproved: true }); rolledBack = true;
  const finalBank = await api('/api/bank'), finalRecords = await api('/api/learning');
  if (!isDeepStrictEqual(finalBank.questions, bankBefore.questions) || !isDeepStrictEqual(finalBank.disabled, bankBefore.disabled)) throw new Error('回退后题库内容不一致');
  if (!isDeepStrictEqual(finalRecords.daily, recordsBefore.daily) || !isDeepStrictEqual(finalRecords.progress, recordsBefore.progress) ||
      !isDeepStrictEqual(finalRecords.app, recordsBefore.app)) throw new Error('测试期间学习记录发生变化，需要核对，未自动回滚真实记录。');
  const finalConfig = await api('/api/settings');
  if (!isDeepStrictEqual(D.editable(finalConfig.config), D.editable(baseline.config))) throw new Error('测试期间设置发生并行变化，已保留现场。');
  evidence.push('回退后内容完全一致，原学习记录和家长配置保持');
  save('final-settings.json', finalConfig); save('final-records.json', finalRecords);
  passed = true;
} catch(e) { save('failure.json', { error: e.message }); console.error('真机管理验收未通过：' + e.message); process.exitCode = 1; }
finally {
  try {
    await restoreSettings();
    if (publishedRevision !== undefined && !rolledBack) {
      const current = await api('/api/bank');
      if (current.revision !== publishedRevision) throw new Error('存在并行发布，未覆盖他人更新。');
      await api('/api/bank/rollback', { expectedRevision: publishedRevision, targetRevision: bankBefore.revision, parentApproved: true });
    }
    const list = (await api('/api/bank/drafts')).drafts;
    for (const id of draftIds) if (list.some(d => d.id === id)) await api('/api/bank/drafts', { operation:'delete',draftId:id });
    restored = true;
  } catch(e) { save('RESTORE-REQUIRED.json', { error:e.message }); console.error('仍需恢复：'+e.message); process.exitCode=1; }
  save('result.json', { passed, restored, evidence, report:out });
  console.log('证据目录：'+out);
}
