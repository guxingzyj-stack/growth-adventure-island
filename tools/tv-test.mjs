// 电视模式核心逻辑自测：node tools/tv-test.mjs
//
// 目的：在不打开浏览器的情况下，验证「闸门 → 弹题 → 答错重做 → 放行 → 难度自适应」这套规则。
// 逻辑跑错了，界面再好看也没用，所以先测这个。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

// ---- 假 localStorage ----
const mem = {};
globalThis.localStorage = {
  getItem: (k) => (k in mem ? mem[k] : null),
  setItem: (k, v) => { mem[k] = String(v); },
  removeItem: (k) => { delete mem[k]; }
};

const Core = require(path.join(ROOT, 'js', 'tv-core.js'));

// ---- 载入真实题库 ----
const bank = { QUESTIONS: [], BY_ID: {} };
const files = fs.readdirSync(path.join(ROOT, 'data')).filter(f => /^[a-z]{2}-g[1-6]-s[12]\.js$/.test(f)).sort();
for (const f of files) {
  const c = { window: {}, KB_DATA: [] };
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'), c);
  for (const chunk of c.KB_DATA) for (const q of chunk.questions || []) { bank.QUESTIONS.push(q); bank.BY_ID[q.id] = q; }
}

// ---- 断言 ----
let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, extra) {
  if (cond) { pass++; }
  else { fail++; failures.push(name + (extra ? '  →  ' + extra : '')); }
}
function eq(name, a, b) { ok(name, a === b, `实际 ${JSON.stringify(a)} ≠ 期望 ${JSON.stringify(b)}`); }

function freshState() {
  delete mem[Core.CFG_KEY]; delete mem[Core.TV_KEY];
  delete mem[Core.APP_KEY];
  const s = Core.defaults();
  s.profile.grade = 3;
  return s;
}

/* 固定「今天」的时间基准，避免测试受真实日期影响 */
const T0 = new Date('2026-11-03T19:30:00').getTime();

console.log('=== 电视模式核心逻辑自测 ===\n');

/* ---------- 1. 配置 ---------- */
{
  const s = freshState();
  eq('默认年级是 3', s.profile.grade, 3);
  eq('默认每天 30 分钟', s.gate.dailyMinutes, 30);
  eq('默认每 25 分钟弹一次', s.gate.intervalMinutes, 25);
  eq('默认每批 6 道题', s.gate.batchQuestions, 6);
  ok('默认题型不含填空', s.profile.types.indexOf('fill') < 0);
}

/* ---------- 2. 候选池过滤 ---------- */
{
  const s = freshState();
  const pool = Core.buildPool(s, bank);
  ok('候选池非空', pool.length > 0, '长度 ' + pool.length);
  ok('候选池全是 3 年级', pool.every(q => q.grade === 3));
  ok('候选池不含填空题', pool.every(q => q.type !== 'fill'));
  ok('候选池不含非选择题', pool.every(q => ['choice', 'multi', 'short'].indexOf(q.type) >= 0));
  const originals = bank.QUESTIONS.filter(q => q.grade === 3 && ['choice', 'multi', 'short'].indexOf(q.type) >= 0);
  const expected = originals.reduce((n,q)=>n+1+(!q.variantOf&&q.variant&&q.variant.stem?1:0),0);
  eq('候选池复用当前范围原题及已有变式', pool.length, expected);
  ok('变式保留原题关系并绑定同一题组', pool.filter(q=>q.variantOf).every(q=>q.rotationGroup===Core.familyKey(bank.BY_ID[q.variantOf])));
}

/* ---------- 3. 抽题 ---------- */
{
  const s = freshState();
  const pool = Core.buildPool(s, bank);
  const ids = Core.pickQuestions(s, pool, 6, T0);
  eq('抽题数量正确', ids.length, 6);
  ok('抽到的题不重复', new Set(ids).size === ids.length);
  ok('抽到的题都在候选池里', ids.every(id => pool.some(q => q.id === id)));
}

/* 同一批单选题的正确选项位置及题目快照 */
{
  const s = freshState();
  const questions = ['苹果', '梨子', '香蕉', '橙子'].map((fruit, index) => ({
    id: 'order-' + index, type: 'choice', grade: 3, semester: 1, subject: '数学',
    stem: fruit + '有几组？', options: ['两组', '三组', '四组', '五组'],
    answer: 'A', analysis: '由每组数量可知共有两组。'
  }));
  questions.push({...questions[0], id: 'order-reference', stem: '选项A所示的数量是多少？'});
  const fixture = {QUESTIONS: questions, BY_ID: Object.fromEntries(questions.map(q => [q.id, q]))};
  const batch = Core.buildTask(s, fixture, T0);
  const displayed = questions.slice(0, 4).map(q => batch.questionSnapshot[q.id]);
  ok('原题全为 A 时，新一轮的可调整正确选项位置分散', new Set(displayed.map(q => q.answer)).size >= 3);
  eq('引用选项字母的题目保留原答案位置', batch.questionSnapshot['order-reference'].answer, 'A');
  ok('调整后正确字母仍指向原正确内容', displayed.every(q => q.options[Core.LETTERS.indexOf(q.answer)] === '两组'));
  ok('题库选项与答案保持原样', questions.every(q => q.answer === 'A' && q.options[0] === '两组'));
  Core.save(s);
  const saved = Core.load().gateState.pending;
  eq('恢复练习使用原展示顺序', JSON.stringify(saved.questionSnapshot), JSON.stringify(batch.questionSnapshot));
  ok('按展示后的答案判分', displayed.every(q => Core.submitAnswer(s, fixture, batch, q.id, [q.answer], T0).correct));
}

/* ---------- 4. 闸门计时 ---------- */
{
  const s = freshState();
  s.gate.activeFrom = '00:00'; s.gate.activeTo = '23:59';
  let r = Core.tick(s, T0);
  eq('首次 tick 只初始化', r.trigger, false);
  r = Core.tick(s, T0 + 10 * 60 * 1000);          // 又过了 10 分钟
  eq('10 分钟不到间隔不触发', r.trigger, false);
  eq('累计时长已记录', s.gateState.accumulatedSec, 600);
  r = Core.tick(s, T0 + 25 * 60 * 1000);          // 到 25 分钟
  eq('到间隔触发', r.trigger, true);
  eq('触发原因正确', r.reason, 'interval');
  eq('触发后累计清零', s.gateState.accumulatedSec, 0);
}

/* ---------- 5. 时段外不触发 ---------- */
{
  const s = freshState();
  s.gate.activeFrom = '20:00'; s.gate.activeTo = '21:00';
  Core.tick(s, new Date('2026-11-03T15:00:00').getTime());
  const r = Core.tick(s, new Date('2026-11-03T15:40:00').getTime());
  eq('时段外不触发', r.trigger, false);
  eq('时段外不累计', s.gateState.accumulatedSec, 0);
}

/* ---------- 6. 答题期间不累计观看时长 ---------- */
{
  const s = freshState();
  s.gate.activeFrom = '00:00'; s.gate.activeTo = '23:59';
  Core.tick(s, T0);                                  // 先建立计时基线（真实运行时每秒都在 tick）
  const task = Core.buildTask(s, bank, T0);
  ok('任务已建立', !!task && task.questionIds.length === 6);
  const r = Core.tick(s, T0 + 5 * 60 * 1000);
  eq('答题期间不触发', r.trigger, false);
  eq('答题期间不累计', r.reason, 'answering');
  eq('累计仍为 0', s.gateState.accumulatedSec, 0);
}

/* ---------- 7. 每日目标做满了，闸门也不能罢工 ---------- */
{
  const s = freshState();
  s.gate.activeFrom = '00:00'; s.gate.activeTo = '23:59';
  const rec = Core.dailyRec(s, T0);
  rec.seconds = 30 * 60;                      // 练习时长目标已做满
  Core.tick(s, T0);
  const r = Core.tick(s, T0 + 40 * 60 * 1000);
  /* 目标做满是「家长端看板上的进度」，不是停闸门的开关。
     闸门一旦罢工，当天剩下的时间孩子想看多久看多久——和主循环正好相反。 */
  eq('每日目标做满后闸门仍然触发', r.trigger, true);
  eq('原因是到了间隔', r.reason, 'interval');
}

/* ---------- 8. 判分 ---------- */
{
  const q = { id: 't1', type: 'choice', options: ['甲', '乙', '丙'], answer: 'B' };
  eq('单选答对', Core.judge(q, ['B']), true);
  eq('单选答错', Core.judge(q, ['A']), false);
  const m = { id: 't2', type: 'multi', options: ['甲', '乙', '丙', '丁'], answer: 'ACD' };
  eq('多选全对', Core.judge(m, ['A', 'C', 'D']), true);
  eq('多选少选算错', Core.judge(m, ['A', 'C']), false);
  eq('多选顺序无关', Core.judge(m, ['D', 'A', 'C']), true);
  const sh = { id: 't3', type: 'short', answer: '参考答案' };
  eq('简答完全正确', Core.judge(sh, 'right'), true);
  eq('简答部分正确', Core.judge(sh, 'partial'), 'partial');
  eq('简答不正确', Core.judge(sh, 'wrong'), false);
  /* 界面上传的是数组（自评按钮），单测传的是字符串——两种都要认，
   * 不然电视上选「部分正确」会被判成「不正确」。 */
  eq('简答：数组形式也认（完全正确）', Core.judge(sh, ['right']), true);
  eq('简答：数组形式也认（部分正确）', Core.judge(sh, ['partial']), 'partial');
  eq('简答：数组形式也认（不正确）', Core.judge(sh, ['wrong']), false);
}

/* ---------- 9. 答错要重做，做对才放行 ---------- */
{
  const s = freshState();
  s.gate.requireCorrect = true;
  s.gate.maxRetries = 2;
  /* 只出单选 / 多选。
   * buildTask 是随机抽题的（自适应打分里有 Math.random），
   * 不限制题型的话有三分之一概率抽到简答题——
   * 简答题的「正确答案」是 right/partial/wrong 三档自评，不是选项字母，
   * 下面按字母作答的写法就会失效，测试变成「有时过有时不过」。
   * 限制题型 = 每次都测同一条路径，结果稳定。 */
  s.profile.types = ['choice', 'multi'];
  const task = Core.buildTask(s, bank, T0);
  const qid = task.questionIds[0];
  const q = task.questionSnapshot[qid];

  const wrongPick = (q.type === 'multi')
    ? [String(q.answer).split('').filter(c => c !== String(q.answer)[0])]
    : [String(q.answer) === 'A' ? 'B' : 'A'];
  const r1 = Core.submitAnswer(s, bank, task, qid, wrongPick, T0);
  eq('答错不算过', r1.passed, false);
  eq('答错要求重做', r1.needRetry, true);

  const rightPick = q.type === 'multi' ? String(q.answer).split('') : [String(q.answer)];
  const r2 = Core.submitAnswer(s, bank, task, qid, rightPick, T0 + 1000);
  eq('重做答对放行', r2.passed, true);
  eq('重做答对判正确', r2.correct, true);
}

/* ---------- 10. 连续错到上限 → 讲过答案后放行，但算未掌握 ---------- */
{
  const s = freshState();
  s.gate.requireCorrect = true;
  s.gate.maxRetries = 2;
  s.profile.types = ['choice', 'multi'];   /* 同上：只出单选/多选，结果稳定 */
  const task = Core.buildTask(s, bank, T0);
  const qid = task.questionIds[0];
  const q = task.questionSnapshot[qid];
  const wrongPick = q.type === 'multi'
    ? [String(q.answer).split('').filter(c => c !== String(q.answer)[0])]
    : [String(q.answer) === 'A' ? 'B' : 'A'];
  Core.submitAnswer(s, bank, task, qid, wrongPick, T0);
  const r2 = Core.submitAnswer(s, bank, task, qid, wrongPick, T0 + 1000);
  eq('错到上限后放行', r2.passed, true);
  eq('但标记为已讲解', r2.explained, true);
  const st = Core.qStat(s, qid);
  ok('计入错误次数', st.wrong >= 2, 'wrong=' + st.wrong);
}

/* ---------- 11. 进度同步到桌面应用共享状态 ---------- */
{
  const s = freshState();
  s.profile.types = ['choice', 'multi'];   /* 同上：只出单选/多选，结果稳定 */
  const task = Core.buildTask(s, bank, T0);
  const qid = task.questionIds[0];
  const q = task.questionSnapshot[qid];
  const rightPick = q.type === 'multi' ? String(q.answer).split('') : [String(q.answer)];
  Core.submitAnswer(s, bank, task, qid, rightPick, T0);
  const app = Core.appState();
  ok('桌面状态里有这题的记录', !!(app.done && app.done[qid]), JSON.stringify(app.done && app.done[qid]));
  eq('正确次数 +1', app.done[qid].r, 1);
}

/* ---------- 12. 难度自适应：正确率高就升难度 ---------- */
{
  const s = freshState();
  s.adaptive.enabled = true;
  s.adaptive.startDifficulty = 3;
  s.adaptive.currentDifficulty = 3;
  s.adaptive.targetAccuracy = 0.75;
  /* 造 10 道全对的记录 */
  for (let i = 0; i < 10; i++) {
    s.progress['t' + i] = { seen: 2, right: 2, wrong: 0, last: T0 - i * 1000 };
  }
  const d = Core.adjustDifficulty(s);
  ok('正确率高 → 难度上升', d > 3, '难度=' + d.toFixed(2));
}

/* ---------- 13. 难度自适应：正确率低就降难度 ---------- */
{
  const s = freshState();
  s.adaptive.enabled = true;
  s.adaptive.startDifficulty = 3;
  s.adaptive.currentDifficulty = 3;
  s.adaptive.targetAccuracy = 0.75;
  for (let i = 0; i < 10; i++) {
    s.progress['t' + i] = { seen: 2, right: 0, wrong: 2, last: T0 - i * 1000 };
  }
  const d = Core.adjustDifficulty(s);
  ok('正确率低 → 难度下降', d < 3, '难度=' + d.toFixed(2));
}

/* ---------- 14. 难度不会越走越偏（向起点回落） ---------- */
{
  const s = freshState();
  s.adaptive.enabled = true;
  s.adaptive.startDifficulty = 3;
  s.adaptive.currentDifficulty = 4.5;
  s.adaptive.targetAccuracy = 0.75;
  /* 正确率正好卡在目标上（3/4 = 0.75）→ 不该升也不该降，只会向起点回落 */
  for (let i = 0; i < 30; i++) s.progress['t' + i] = { seen: 4, right: 3, wrong: 1, last: T0 };
  const d = Core.adjustDifficulty(s);
  ok('难度向起点回落', d < 4.5 && d > 4.0, '难度=' + d.toFixed(2));
}

/* ---------- 15. 抽题会优先给做错过的题 ---------- */
{
  const s = freshState();
  const pool = Core.buildPool(s, bank);
  const wrongId = pool[0].id;
  s.progress[wrongId] = { seen: 3, right: 0, wrong: 3, last: T0 - 86400000 };
  const ids = Core.pickQuestions(s, pool, 3, T0);
  ok('普通练习有新题时不反复抽错题', ids.indexOf(wrongId) < 0, '抽到 ' + ids.join(','));
}

/* ---------- 16. 结束任务结算用时并写入今日记录 ---------- */
{
  const s = freshState();
  const task = Core.buildTask(s, bank, T0);
  const res = Core.finishTask(s, T0 + 4 * 60 * 1000);
  eq('结算用时 4 分钟', res.seconds, 240);
  const rec = Core.dailyRec(s, T0);
  eq('今日记录累计 4 分钟', rec.seconds, 240);
  eq('任务已关闭', s.gateState.pending, null);
}

/* ---------- 17. 虚拟时钟（模拟看片）能推动闸门 ---------- */
{
  const s = freshState();
  s.gate.activeFrom = '00:00'; s.gate.activeTo = '23:59';
  Core.tick(s);                              // 建立基线（走虚拟时钟）
  s.clock.offsetMs = 26 * 60 * 1000;        // 假装又看了 26 分钟
  const r = Core.tick(s);
  eq('虚拟时钟推进后触发', r.trigger, true);
}

/* ---------- 18. 家长端强制触发 ---------- */
{
  const s = freshState();
  s.gateState.force = true;
  const r = Core.tick(s, T0);
  eq('家长端可强制触发', r.trigger, true);
  eq('触发后 force 复位', s.gateState.force, false);
}

/* ---------- 19. 每日剩余题数推算 ---------- */
{
  const s = freshState();
  const rec = Core.dailyRec(s, T0);
  rec.seconds = 10 * 60; rec.questions = 20;   // 10 分钟做了 20 题 → 每题 30 秒
  const left = Core.dailyRemainingQuestions(s, T0);
  eq('按当前节奏还能做 40 道', left, 40);
}

/* ---------- 20. 看板：知识点掌握度 ---------- */
{
  const s = freshState();
  const task = Core.buildTask(s, bank, T0);
  task.questionIds.forEach(function (qid, i) {
    const q = task.questionSnapshot[qid];
    const pick = q.type === 'multi' ? String(q.answer).split('') : [String(q.answer)];
    Core.submitAnswer(s, bank, task, qid, pick, T0 + i * 1000);
  });
  const kps = Core.kpStats(s, bank);
  ok('知识点统计非空', kps.length > 0, '知识点数 ' + kps.length);
  ok('掌握度在 0–1 之间', kps.every(k => k.mastery >= 0 && k.mastery <= 1));
  ok('薄弱知识点排在前面', kps.length < 2 || kps[0].mastery <= kps[kps.length - 1].mastery);
}

/* ---------- 21. 近 7 天序列 ---------- */
{
  const s = freshState();
  const series = Core.dailySeries(s, 7);
  eq('返回 7 天', series.length, 7);
  ok('日期递增', series[0].key < series[6].key);
}

/* ---------- 22. 存档读写往返 ---------- */
{
  const s = freshState();
  s.gate.intervalMinutes = 33;
  s.profile.grade = 4;
  Core.saveConfig(s);
  Core.save(s);
  const s2 = Core.load();
  eq('间隔读回一致', s2.gate.intervalMinutes, 33);
  eq('年级读回一致', s2.profile.grade, 4);
}

/* ---------- 23. 配置层与状态层互不覆盖 ---------- */
{
  const s = freshState();
  s.gate.intervalMinutes = 40;
  Core.saveConfig(s);                       // 家长端改设置
  const s2 = Core.load();
  s2.progress['tx'] = { seen: 1, right: 1, wrong: 0, last: T0 };
  s2.gateState.accumulatedSec = 300;
  Core.save(s2);                            // 电视端记进度
  const s3 = Core.load();
  eq('电视端写进度后，家长的设置还在', s3.gate.intervalMinutes, 40);
  eq('进度也写进去了', s3.progress.tx.right, 1);
  eq('累计观看时长也在', s3.gateState.accumulatedSec, 300);
}

/* ---------- 24. 家长端点「立刻弹题」 ---------- */
{
  const s = freshState();
  const task = Core.buildTask(s, bank, T0);
  Core.save(s);
  Core.requestForce();
  const s2 = Core.load();
  const r = Core.tick(s2, T0 + 1000);
  eq('家长端点一下就触发', r.trigger, true);
  eq('触发原因正确', r.reason, 'forced');
  eq('正在做的这批题没被冲掉', s2.gateState.pending.questionIds.length, task.questionIds.length);
  Core.save(s2);
  const s3 = Core.load();
  const r2 = Core.tick(s3, T0 + 2000);
  eq('同一个信号不会连着触发两次', r2.trigger, false);
}

/* ---------- 25. 虚拟时钟由 core 统一加减 ---------- */
{
  const s = freshState();
  Core.saveConfig(s);
  Core.bumpClock(30);
  const s2 = Core.load();
  eq('时钟往前拨了 30 分钟', s2.clock.offsetMs, 30 * 60 * 1000);
  Core.bumpClock(5);
  eq('再拨 5 分钟是累加', Core.load().clock.offsetMs, 35 * 60 * 1000);
}

/* ---------- 26. 家长端改配置不丢电视端进度 ---------- */
{
  const s = freshState();
  const task = Core.buildTask(s, bank, T0);
  Core.save(s);
  const s2 = Core.load();
  s2.profile.types = ['multi'];
  s2.gate.batchQuestions = 3;
  Core.saveConfig(s2);                      // 家长端改配置（只写配置层）
  const s3 = Core.load();
  eq('题型设置生效', s3.profile.types.join(','), 'multi');
  eq('每批题数生效', s3.gate.batchQuestions, 3);
  eq('电视端正在做的题还在', s3.gateState.pending.questionIds.length, task.questionIds.length);
}

/* ---------- 27. 旧存档里的残留配置不能盖住新设置 ---------- */
{
  const s = freshState();
  s.gate.intervalMinutes = 45;
  s.profile.grade = 5;
  Core.saveConfig(s);
  /* 模拟早期版本：一个 key 里又存配置又存状态的旧存档 */
  mem[Core.TV_KEY] = JSON.stringify({
    gateState: { accumulatedSec: 0, lastTickAt: 0, pending: null, force: false, seenForceAt: 0 },
    daily: {}, progress: {},
    gate: { intervalMinutes: 99, dailyMinutes: 1 },
    profile: { grade: 1 }
  });
  const s2 = Core.load();
  eq('新设置没被旧存档盖掉（间隔）', s2.gate.intervalMinutes, 45);
  eq('新设置没被旧存档盖掉（年级）', s2.profile.grade, 5);
}

/* ---------- 28. 单元列表顺序固定，且能分清上册下册 ---------- */
{
  const s = freshState();
  const opts = Core.unitOptions(s, bank);
  ok('单元列表非空', opts.length > 0, '单元数 ' + opts.length);
  /* 学科顺序：语文 → 数学 → 英语 */
  const subjects = opts.map(o => o.subject);
  const firstMath = subjects.indexOf('数学');
  const firstYy = subjects.indexOf('英语');
  const lastYw = subjects.lastIndexOf('语文');
  ok('语文排在最前', lastYw < firstMath, '语文最后位置 ' + lastYw + '，数学首位置 ' + firstMath);
  ok('数学排在英语前', firstMath < firstYy, '数学 ' + firstMath + '，英语 ' + firstYy);
  /* 同一学科内：上册在前，下册在后 */
  const yw = opts.filter(o => o.subject === '语文');
  const sems = yw.map(o => o.semester);
  let okSem = true;
  for (let i = 1; i < sems.length; i++) if (sems[i] < sems[i - 1]) okSem = false;
  ok('同一学科内先上册后下册', okSem, sems.join(','));
  /* 同名单元要能分清：名字里带上「上册 / 下册」 */
  const rr = opts.filter(o => /Recycle/.test(o.name));
  ok('英语有两个 Recycle & Review', rr.length === 2, '找到 ' + rr.length + ' 个');
  ok('两个 Recycle 名字不重样', rr.length === 2 && rr[0].name !== rr[1].name,
     rr.map(o => o.name).join(' | '));
  /* 再算一次，顺序必须一致（不能因为加载顺序变化而变） */
  const opts2 = Core.unitOptions(s, bank);
  ok('两次算出来的顺序一致',
     opts.map(o => o.unitId).join(',') === opts2.map(o => o.unitId).join(','));
}

/* ---------- 29. 存储适配层（真机要用） ---------- */
{
  /* 默认：走 localStorage */
  delete mem[Core.CFG_KEY]; delete mem[Core.TV_KEY];
  const s0 = Core.load();
  s0.profile.grade = 4;
  Core.saveConfig(s0);
  const s1 = Core.load();
  eq('默认适配器把配置写进了 localStorage', s1.profile.grade, 4);

  /* 删掉之后必须读不到（不能被内存副本兜底回来） */
  mem[Core.CFG_KEY] = undefined;
  delete mem[Core.CFG_KEY];
  const s2 = Core.load();
  eq('删掉配置后回到默认值（不是旧值）', s2.profile.grade, 3);

  /* 注入一个自定义适配器（安卓 JSBridge 就是这么接的） */
  const box = {};
  const custom = {
    get: (k) => (k in box ? box[k] : null),
    set: (k, v) => { box[k] = String(v); },
    remove: (k) => { delete box[k]; }
  };
  Core.setStorage(custom);
  eq('切到自定义适配器', Core.storage().mode, 'native');
  const s3 = Core.load();
  s3.profile.grade = 6;
  Core.saveConfig(s3);
  ok('自定义适配器里写进了东西', !!box[Core.CFG_KEY]);
  eq('自定义适配器读回来的年级是 6', Core.load().profile.grade, 6);
  /* 自定义适配器下，localStorage 里不该有同样的东西 */
  ok('切到自定义适配器后不再写 localStorage', !mem[Core.CFG_KEY]);

  /* 切回默认 */
  Core.setStorage(null);
  eq('切回默认适配器', Core.storage().mode, 'local');
  const s4 = Core.load();
  eq('切回后读到的是 localStorage 里的（默认年级）', s4.profile.grade, 3);
}

/* ---------- 30. 网页 ↔ 原生桥接（js/kb-bridge.js） ---------- */
{
  const bridgeSrc = fs.readFileSync(path.join(ROOT, 'js', 'kb-bridge.js'), 'utf8');

  /* 造一个假的「浏览器窗口」来跑桥接层 */
  function fakeWindow(withNative) {
    const box = {};
    const ls = {};
    const win = {};
    win.localStorage = {
      getItem: (k) => (k in ls ? ls[k] : null),
      setItem: (k, v) => { ls[k] = String(v); },
      removeItem: (k) => { delete ls[k]; }
    };
    win.console = { warn: () => {}, log: () => {}, error: () => {} };
    win.__box = box;
    win.__ls = ls;
    if (withNative) {
      win.KBAndroid = {
        isNative: () => true,
        get: (k) => (k in box ? box[k] : null),
        set: (k, v) => { if (win.__broken) throw new Error('native down'); box[k] = String(v); },
        remove: (k) => { if (win.__broken) throw new Error('native down'); delete box[k]; },
        notify: () => {},
        closeGate: () => {}
      };
    }
    win.window = win;
    const ctx = vm.createContext(win);
    vm.runInContext(bridgeSrc, ctx);
    return win;
  }

  /* 电脑原型：没有原生，不能接管存储 */
  const w1 = fakeWindow(false);
  eq('没有原生时模式是 web', w1.KBBridge.mode, 'web');
  ok('没有原生时不注入 KBStorage（让 core 走 localStorage）', !w1.KBStorage);
  ok('没有原生时也留了 KBAndroid 空壳', !!w1.KBAndroid && w1.KBAndroid.isNative() === false);

  /* 真机：接管存储，读写都走原生 */
  const w2 = fakeWindow(true);
  eq('有原生时模式是 native', w2.KBBridge.mode, 'native');
  ok('有原生时注入了 KBStorage', !!w2.KBStorage);
  w2.KBStorage.set('kb_tv_cfg_v1', '{"a":1}');
  eq('写入落到原生那一侧', w2.__box.kb_tv_cfg_v1, '{"a":1}');
  eq('读回来也是原生的值', w2.KBStorage.get('kb_tv_cfg_v1'), '{"a":1}');
  eq('原生没有的键读出来是 null', w2.KBStorage.get('没这个键'), null);
  w2.KBStorage.remove('kb_tv_cfg_v1');
  eq('删除后原生那边也没了', w2.__box.kb_tv_cfg_v1, undefined);
  eq('删除后读出来是 null', w2.KBStorage.get('kb_tv_cfg_v1'), null);

  /* 原生那边把值清掉了，桥接层不能拿旧备份把值「复活」 */
  w2.KBStorage.set('kb_tv_v2', '{"b":2}');
  delete w2.__box.kb_tv_v2;
  eq('原生清掉后不会被旧备份复活', w2.KBStorage.get('kb_tv_v2'), null);

  /* 原生挂掉时不能丢数据：先写进备份，再从备份读回来 */
  const w3 = fakeWindow(true);
  w3.__broken = true;
  w3.KBStorage.set('kb_state_v1', '{"c":3}');
  eq('原生挂了也把值存进备份', w3.__ls.__kb_shadow_v1 ? JSON.parse(w3.__ls.__kb_shadow_v1).kb_state_v1 : null, '{"c":3}');
  eq('原生挂了还能从备份读出来', w3.KBStorage.get('kb_state_v1'), '{"c":3}');

  /* 桥接层跟 core 对接：注入后 core 的存储走 native */
  const w4 = fakeWindow(true);
  const ctx4 = vm.createContext(w4);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'tv-core.js'), 'utf8'), ctx4);
  const Core4 = w4.KBTVCore;
  ok('注入 KBStorage 后 core 认得出这是 native', Core4.storage().mode === 'native', Core4.storage().mode);
  const st = Core4.defaults();
  st.profile.grade = 5;
  Core4.saveConfig(st);
  eq('core 写配置落到原生那一侧', w4.__box.kb_tv_cfg_v1 ? JSON.parse(w4.__box.kb_tv_cfg_v1).profile.grade : null, 5);
  eq('core 读配置也能读回来', Core4.load().profile.grade, 5);
}

/* ---------- 31. 整屏提示（真机上「屏幕上没有题目」的那两段时间） ---------- */
{
  /*
   * 背景：真机的弹层页整屏就是弹层，但有两段时间屏幕上并没有题目——
   *   ① 刚打开，正在把 36 个题库分片读进来（电视上要几秒）
   *   ② 刚做完，弹层已经收起，要让孩子看到「今天做了几题」
   * 这两段如果不给人看提示，电视上就是白屏几秒，看着像卡死。
   *
   * 这几项是静态检查：盯住「整屏提示块存在、样式不透明、开关接对了、
   * 做完那句话走的是整屏提示而不是弹层里的提示」。
   */
  const gateHtml = fs.readFileSync(path.join(ROOT, 'gate.html'), 'utf8');
  const gateCss  = fs.readFileSync(path.join(ROOT, 'css', 'tv.css'), 'utf8');
  const gateUi   = fs.readFileSync(path.join(ROOT, 'js', 'gate-ui.js'), 'utf8');
  const gatePage = fs.readFileSync(path.join(ROOT, 'js', 'gate-page.js'), 'utf8');

  ok('gate.html 有整屏提示块', /id="gateLoading"/.test(gateHtml));
  ok('整屏提示块里有标题行', /class="gl-title"/.test(gateHtml));
  ok('整屏提示块里有副标题行', /class="gl-sub"/.test(gateHtml));
  ok('整屏提示块里有转圈动画', /class="gl-spin"/.test(gateHtml));

  ok('css 里有 .gate-loading 样式', /\.gate-loading\s*\{/.test(gateCss));
  ok('整屏提示块背景不透明（用页面底色，不能透出底下的视频）',
     /\.gate-loading\s*\{[^}]*background:\s*var\(--tv-bg\)/s.test(gateCss));
  ok('整屏提示块能整块隐藏', /\.gate-loading\[hidden\]\s*\{\s*display:\s*none/.test(gateCss));

  ok('gate-ui 导出了 hideLoading', /hideLoading:\s*hideLoading/.test(gateUi));
  ok('gate-ui 导出了 setLoading', /setLoading:\s*setLoading/.test(gateUi));

  /* open() 和 restore() 都要把整屏提示收起来，不然题目和提示会叠在一起 */
  const openBody  = gateUi.slice(gateUi.indexOf('function open()'), gateUi.indexOf('function restore()'));
  const restoreBody = gateUi.slice(gateUi.indexOf('function restore()'), gateUi.indexOf('function hasTask()'));
  ok('open() 打开题目时会收起整屏提示', /hideLoading\(\)/.test(openBody));
  ok('restore() 接上旧批次时会收起整屏提示', /hideLoading\(\)/.test(restoreBody));

  /* show() 必须分两种情况：弹层开着写弹层里，没开着写整屏上。
     少了后半句，真机上「这一批做完了」这句话孩子根本看不见。 */
  ok('gate-page 的 show() 会用整屏提示', /G\.setLoading/.test(gatePage));
  ok('show() 会先判断弹层是否开着', /G\.isOpen/.test(gatePage));
}

/* ---------- 32. 答错补题（做错就要多做一道） ---------- */
{
  /*
   * 用户要的规则：
   *   「做错一道题，提示了，再做对了——不能就这么算了，
   *     要再出一道新题，必须所有题一次性做完才结束。」
   *
   * 所以：
   *   · 一次就做对        → 不补题
   *   · 答错（还没结束）  → 先不补，等这题真正结束再说
   *   · 错过又做对        → 补一道新题
   *   · 连续错到讲答案    → 也补一道新题
   *   · 补题有上限        → 最多补到初始题量的两倍（不能永远做不完）
   */
  const s = freshState();
  const choiceQ = bank.QUESTIONS.find(q =>
    q.grade === 3 && q.type === 'choice' && Array.isArray(q.options) && q.options.length >= 3
  );
  ok('找到一道可用的选择题', !!choiceQ);
  if (choiceQ) {
    const ansL = String(choiceQ.answer || '').toUpperCase().split('')
      .filter(c => Core.LETTERS.indexOf(c) >= 0);
    const wrongL = Core.LETTERS.find(L => ansL.indexOf(L) < 0);
    const mkTask = () => ({
      createdAt: T0, startedAt: T0, questionIds: [choiceQ.id],
      answers: {}, idx: 0, seconds: 0, baseCount: 1
    });

    /* 一次做对 */
    let t = mkTask();
    let r = Core.submitAnswer(s, bank, t, choiceQ.id, ansL, T0);
    ok('一次做对算过关', r.passed === true);
    eq('一次做对不补题', t.questionIds.length, 1);
    ok('一次做对没有补题标记', !r.extra);

    /* 答错一次：这题还没结束，先不补 */
    t = mkTask();
    r = Core.submitAnswer(s, bank, t, choiceQ.id, [wrongL], T0);
    ok('答错一次要求重做', r.needRetry === true);
    eq('答错一次（这题还没结束）先不补题', t.questionIds.length, 1);

    /* 错过又做对 → 必须补一道新题 */
    t = mkTask();
    Core.submitAnswer(s, bank, t, choiceQ.id, [wrongL], T0);
    r = Core.submitAnswer(s, bank, t, choiceQ.id, ansL, T0);
    eq('错过又做对要补一道题', t.questionIds.length, 2);
    ok('补出来的是一道新题', t.questionIds[1] !== choiceQ.id);
    ok('补题 id 写在返回结果里', r.extra === t.questionIds[1]);

    /* 补题没答 → 整批不算做完（这就是「必须全部做完」） */
    const st = Core.taskStats(s, t);
    eq('总数变成 2 道', st.total, 2);
    ok('补题没做完就不算完成', st.done === false);

    /* 连续错两次 → 讲答案放行，也要补一道 */
    t = mkTask();
    Core.submitAnswer(s, bank, t, choiceQ.id, [wrongL], T0);
    r = Core.submitAnswer(s, bank, t, choiceQ.id, [wrongL], T0);
    ok('连续错两次会讲答案放行', r.explained === true);
    eq('讲答案放行也要补一道题', t.questionIds.length, 2);

    /* 补题有上限：最多补到初始题量的两倍 */
    t = mkTask();
    t.baseCount = 2;
    t.questionIds = [choiceQ.id, choiceQ.id];
    let guard = 0;
    while (t.questionIds.length < 10 && guard++ < 20) {
      const extra = Core.submitAnswer(s, bank, t, choiceQ.id, [wrongL], T0);
      if (!extra.extra) break;
    }
    ok('补题不会无限加（最多到初始题量的两倍）', t.questionIds.length <= 4, '现在 ' + t.questionIds.length + ' 道');
  }

  /* buildTask 要记下初始题量（补题上限靠它算） */
  const s2 = freshState();
  s2.gate.batchQuestions = 4;
  const t2 = Core.buildTask(s2, bank, T0);
  eq('buildTask 按设置抽 4 道', t2.questionIds.length, 4);
  eq('buildTask 记下了初始题量', t2.baseCount, 4);
}

/* ---------- 33. 脑子：暂停/恢复不把空档算成看电视 ---------- */
{
  /* 这个是「息屏半小时回来就弹题」「关机几小时开机就弹题」的根因所在：
     暂停期间计时停着、lastTickAt 也停着，一恢复就把整段空档算成看电视。 */
  let fakeNow = T0;
  const ctx = {
    window: { KBTVCore: Core },
    Date: { now: () => fakeNow },
    document: { readyState: 'complete', addEventListener: () => {} },
    setInterval: () => 0,
    clearInterval: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'brain.js'), 'utf8'), ctx);
  const brain = ctx.window.KBBrain;
  ok('脑子装起来了', !!brain && typeof brain.resume === 'function');

  /* 准备一份随时都在生效的配置 */
  const s = freshState();
  s.gate.activeFrom = '00:00'; s.gate.activeTo = '23:59';
  s.gateState.lastTickAt = 0;
  Core.saveConfig(s);
  Core.save(s);

  brain.tickNow();                       // 第一下：把基准点钉在 T0
  fakeNow = T0 + 60 * 1000;
  brain.tickNow();                       // 看了一分钟
  eq('看了一分钟，累计 60 秒', Core.load().gateState.accumulatedSec, 60);

  /* 息屏 / 孩子在用我们的 App → 暂停计时一小时 */
  brain.pause();
  fakeNow = T0 + 3600 * 1000;
  brain.tickNow();
  eq('暂停期间不累计', Core.load().gateState.accumulatedSec, 60);

  /* 恢复计时：这一小时是「没看电视」，不能算进去 */
  brain.resume();
  fakeNow = T0 + 3660 * 1000;
  brain.tickNow();
  eq('恢复后只算恢复之后的时间', Core.load().gateState.accumulatedSec, 120);
}

/* ---------- 34. 关机几小时再开机，不能一开机就误弹题 ---------- */
{
  /* 这是「开机先出题」和「误弹题」的分界线：
     关机那几小时不是看电视时间，必须靠「服务启动时对齐基准点」挡掉。
     安卓那边在 GateService.syncTickBase() 里做这件事，
     这儿测的是同一件事在规则层的行为：基准点对齐后不该立刻触发。 */
  const s = freshState();
  s.gate.activeFrom = '00:00'; s.gate.activeTo = '23:59';
  Core.saveConfig(s);
  Core.save(s);

  /* 上次关机前最后记下的时间：3 小时前 */
  const st = Core.load();
  st.gateState.lastTickAt = T0;
  st.gateState.accumulatedSec = 0;
  Core.save(st);

  /* 开机：服务启动时把基准点对齐到「现在」（= 安卓里 syncTickBase 干的事） */
  const s2 = Core.load();
  s2.gateState.lastTickAt = T0 + 3 * 3600 * 1000;
  Core.save(s2);

  const st3 = Core.load();
  const r = Core.tick(st3, T0 + 3 * 3600 * 1000 + 5000);
  Core.save(st3);
  eq('对齐基准点后不会立刻触发', r.trigger, false);
  eq('原因是还在累计中', r.reason, 'counting');
  eq('累计的是开机后这 5 秒', Core.load().gateState.accumulatedSec, 5);
}

/* ---------------- 配置自愈（真机踩出来的坑） ----------------
   背景：某次写配置时客户端没按 UTF-8 发（PowerShell 默认 ASCII），
   配置里的科目名变成了字面的 "??"。后果是题库一道都加载不到，
   到点弹层「打开又立刻消失」，而所有状态都显示正常。
   这里把自愈规则钉住：只认认识的科目名，全坏就退回默认三科。 */
{
  eq('科目全坏时退回默认三科', JSON.stringify(Core.fixSubjects(['??', '??', '??'])),
    JSON.stringify(['语文', '数学', '英语']));
  eq('科目里有坏的就剔掉、好的留下', JSON.stringify(Core.fixSubjects(['语文', '??', '数学'])),
    JSON.stringify(['语文', '数学']));
  eq('空列表退回默认三科', JSON.stringify(Core.fixSubjects([])),
    JSON.stringify(['语文', '数学', '英语']));
  eq('没传也退回默认三科', JSON.stringify(Core.fixSubjects(null)),
    JSON.stringify(['语文', '数学', '英语']));
  eq('好的不动', JSON.stringify(Core.fixSubjects(['英语', '语文'])),
    JSON.stringify(['英语', '语文']));
  eq('题型全坏退回默认三种', JSON.stringify(Core.fixTypes(['??'])),
    JSON.stringify(['choice', 'multi', 'short']));
  eq('题型里坏的剔掉', JSON.stringify(Core.fixTypes(['choice', '??', 'short'])),
    JSON.stringify(['choice', 'short']));
  eq('填空题是认识的题型', JSON.stringify(Core.fixTypes(['choice', 'fill'])),
    JSON.stringify(['choice', 'fill']));

  /* 存档里真的写坏了，load() 读出来也必须是修好的 */
  delete mem[Core.CFG_KEY];
  mem[Core.CFG_KEY] = JSON.stringify({
    profile: { grade: 3, semester: 0, subjects: ['??', '??', '??'], unitIds: [], types: ['choice', 'multi', 'short'] }
  });
  const healed = Core.load();
  eq('存档里科目坏掉时 load 会修好', JSON.stringify(healed.profile.subjects),
    JSON.stringify(['语文', '数学', '英语']));

  /* 修好之后题池必须真的有题（这一条是那次故障的直接后果） */
  const st = Core.load();
  const pool = Core.buildPool(st, bank);
  ok('科目坏过时题池不为空', pool.length > 0, `题池 ${pool.length} 题`);
}

console.log(`通过 ${pass} 项，失败 ${fail} 项`);
if (failures.length) {
  console.log('\n失败明细：');
  failures.forEach(f => console.log('  ✗ ' + f));
  process.exit(1);
}
console.log('✅ 全部通过');
