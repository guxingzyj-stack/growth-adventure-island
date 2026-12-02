/* 电视与开发工具共用的纯逻辑，网络与存储由宿主提供。 */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory;else root.KBAITasksCore=factory;})(typeof self!=='undefined'?self:this,function(deps){
'use strict';
var BankDomain = deps.BankDomain;

const cleanIssues = issues => Array.isArray(issues) ? issues.slice(0, 20).map(i => ({
  code: String(i.code || 'content').slice(0, 60), severity: i.severity === 'block' ? 'block' : 'review',
  message: String(i.message || '').slice(0, 1200), evidence: String(i.evidence || '').slice(0, 1600)
})).filter(i => i.message) : [];
const equalAnswer = (type, a, b) => type === 'multi' ? String(a).split('').sort().join('') === String(b).split('').sort().join('') :
  type === 'choice' ? String(a).trim() === String(b).trim() : true;

function createAITasks({ box, modelCall, getModel }) {
  async function auditQuestion(q, context, units, all) {
    const rules = BankDomain.audit(q, units, all);
    const onlyProblem = item => ({ type: item.type || q.type, stem: item.stem, options: item.options || null });
    const independent = await modelCall('你是小学题目独立解答与可解性审核员。没有提供标准答案。请独立核验原题和变式，判断条件是否充分、是否多解。不要猜测未提供的教材原文。' +
      '输出 JSON：{"main":{"answer":"A或AC或参考答案，填空为字符串数组","explanation":"简要核验依据","ambiguous":false},"variant":{"answer":"同规则","explanation":"依据","ambiguous":false}}。',
    { subject: q.subject, grade: q.grade, semester: q.semester, unit: q.unitName,
      curriculum: context.curriculum, reference: context.reference, main: onlyProblem(q), variant: onlyProblem(q.variant) });
    for (const key of ['main', 'variant']) {
      const s = independent.value[key];
      if (!s || s.answer === undefined || typeof s.explanation !== 'string' || typeof s.ambiguous !== 'boolean')
        throw new Error('DeepSeek 独立解答返回结构不完整，本题未采用。');
    }
    const reviewed = await modelCall('你是小学题库复核员。比较原题标准答案、解析及独立解答，检查事实、单位、歧义、年级适配、变式价值。' +
      '教材适配只根据提供的参考资料，资料不足必须说明。不可因为原标准答案存在就认定它正确。' +
      '输出 JSON：{"verdict":"pass或review或block","issues":[{"code":"问题类别","severity":"review或block","message":"问题","evidence":"具体依据"}],"summary":"简短结论"}。',
    { question: q, independent: independent.value, rules, curriculum: context.curriculum, reference: context.reference });
    if (!['pass', 'review', 'block'].includes(reviewed.value.verdict) || !Array.isArray(reviewed.value.issues))
      throw new Error('DeepSeek 复核返回结构不完整，本题未采用。');
    const issues = [...rules.issues, ...cleanIssues(reviewed.value.issues)];
    for (const [key, item] of [['main', q], ['variant', { ...q.variant, type: q.variant.type || q.type }]]) {
      const solution = independent.value[key];
      if (solution.ambiguous) issues.push({ severity: 'review', code: key + '-ambiguous', message: '独立解答认为本题存在歧义', evidence: solution.explanation.slice(0, 1600) });
      if (!equalAnswer(item.type, solution.answer, item.answer)) {
        const computed = BankDomain.solveSimple(item);
        const calculationConfirmsStandard = computed && equalAnswer(item.type, computed.answer, item.answer);
        issues.push({ severity: calculationConfirmsStandard ? 'review' : 'block', code: key + '-answer-mismatch',
          message: calculationConfirmsStandard ? '模型解答与确定性核算冲突，需要复核模型结果' : '独立解答与标准答案不一致',
          evidence: String(solution.answer).slice(0, 200) + '；' + solution.explanation.slice(0, 1400) });
      }
    }
    if (!context.curriculum || !context.reference) issues.push({ severity: 'review', code: 'curriculum-unverified', message: '未提供完整教材范围或参考资料，教材适配尚未验证' });
    const verdict = reviewed.value.verdict === 'block' || issues.some(i => i.severity === 'block') ? 'block' :
      reviewed.value.verdict === 'review' || issues.length ? 'review' : 'pass';
    return { verdict, issues, independent: independent.value, summary: String(reviewed.value.summary || '').slice(0, 1200),
      model: reviewed.model, checkedAt: Date.now(), curriculum: context.curriculum || '', referenceProvided: !!context.reference,
      usage: [independent.usage, reviewed.usage] };
  }
  async function run(job, progress) {
    const catalog = await box('/api/bank'), settings = await box('/api/settings'+(job.input.childId?'?child='+encodeURIComponent(job.input.childId):''));
    const context = { curriculum: String(job.input.curriculum || '').slice(0, 1000), reference: String(job.input.reference || '').slice(0, 12000) };
    const results = [];
    if (job.type === 'audit') {
      const ids = job.input.questionIds;
      if (!Array.isArray(ids) || ids.length < 1 || ids.length > 10 || new Set(ids).size !== ids.length) throw new Error('每次请选择 1–10 道不同题目');
      const questions = ids.map(id => catalog.questions.find(q => q.id === id));
      if (questions.some(q => !q)) throw new Error('选中的题目已变化，请刷新题库');
      for (let i = 0; i < questions.length; i++) {
        progress('正在独立解答并审核第 ' + (i + 1) + '/' + questions.length + ' 题', results);
        const audit = await auditQuestion(questions[i], context, catalog.units, catalog.questions);
        results.push({ questionId: questions[i].id, audit });
      }
      return { message: '已审核 ' + results.length + ' 题，结果供家长复核，已发布内容未改变。', results };
    }
    if (job.type !== 'generate') throw new Error('未知任务类型');
    const unit = catalog.units[job.input.unitId], count = job.input.count;
    const profile = settings.config.profile;
    if (!unit || !Number.isInteger(count) || count < 1 || count > 6 || !context.curriculum || !context.reference || !job.input.kp)
      throw new Error('请填写有效单元、知识点、教材范围、参考内容及 1–6 题数量');
    if (unit.grade !== profile.grade || !profile.subjects.includes(unit.subject) || (profile.semester && unit.semester !== profile.semester) ||
        (profile.unitIds.length && !profile.unitIds.includes(job.input.unitId))) throw new Error('补题范围不在盒子当前启用的学习范围内');
    const allowedTypes = profile.types.filter(t => ['choice', 'multi', 'short'].includes(t));
    if (!allowedTypes.length) throw new Error('当前学习范围没有支持的补题题型，请先调整家长设置');
    const existing = catalog.questions.filter(q => q.unitId === job.input.unitId);
    const kp = String(job.input.kp).trim().slice(0, 120);
    progress('正在根据已学范围生成 ' + count + ' 道候选题', []);
    const sample = { type: allowedTypes[0], difficulty: 3, stem: '题干', answer: allowedTypes[0] === 'choice' ? 'A' : allowedTypes[0] === 'multi' ? 'AB' : '参考答案',
      analysis: '教学解析', variant: { type: allowedTypes[0], stem: '不同情境的变式题干',
        answer: allowedTypes[0] === 'choice' ? 'B' : allowedTypes[0] === 'multi' ? 'AC' : '参考答案', analysis: '变式解析' } };
    if (allowedTypes[0] !== 'short') { sample.options = ['选项一', '选项二', '选项三']; sample.variant.options = ['选项一', '选项二', '选项三']; }
    const generated = await modelCall('你是小学题目编写员。本次必须只生成恰好 ' + count + ' 道原题，每道原题带一个变式；questions 数组长度必须为 ' + count + '，变式不另占题数。' +
      '原题和变式的 type 只能取以下实际值之一：' + allowedTypes.join('、') + '。这是可选题型列表，不要求每种题型都出题。变式 type 与对应原题相同，不能填写“同题型规则”等说明文字。' +
      '只根据提供的学习范围和参考资料出题，不添加未学知识。每题有独立答案、教学解析和有训练价值的变式。' +
      '不得复用已有题干或只替换人名。题目不引用未提供的图。difficulty 为1到5的整数；choice 的 answer 为一个大写选项字母，multi 为至少两个升序字母，short 为参考答案。' +
      '选择题提供2至6个不带字母标号的 options，非选择题省略 options。输出一个 JSON 对象，字段结构示例（题目内容须重新编写）：' + JSON.stringify({ questions: [sample] }),
    { count, unit, kp, allowedTypes, curriculum: context.curriculum, reference: context.reference,
      existingStems: existing.map(q => q.stem).slice(0, 100) });
    if (!Array.isArray(generated.value.questions) || generated.value.questions.length !== count)
      throw new Error('要求生成 ' + count + ' 题，模型' + (Array.isArray(generated.value.questions) ? '返回 ' + generated.value.questions.length + ' 题' : '未返回 questions 数组') + '；本次结果未采用');
    const fingerprints = new Set(catalog.questions.map(BankDomain.fingerprint));
    let accepted = 0;
    for (let i = 0; i < count; i++) {
      const candidate = generated.value.questions[i];
      if (!candidate || !allowedTypes.includes(candidate.type) || !allowedTypes.includes((candidate.variant||{}).type || candidate.type))
        throw new Error('原题或变式使用了当前学习范围不支持的题型，未保存该题');
      const latest = await box('/api/bank'), drafts = (await box('/api/bank/drafts')).drafts;
      const prefix = { '语文': 'yw', '数学': 'sx', '英语': 'yy' }[unit.subject] + '-g' + unit.grade + '-s' + unit.semester + '-';
      const used = new Set(latest.questions.concat(drafts.map(d => d.question)).map(q => q.id));
      let n = 1; while (n <= 999 && used.has(prefix + String(n).padStart(3, '0'))) n++;
      if (n > 999) throw new Error('该分片题号已用完，请先扩展题号协议');
      const q = { id: prefix + String(n).padStart(3, '0'), subject: unit.subject, grade: unit.grade, semester: unit.semester,
        unitId: job.input.unitId, unitName: unit.name, kp: [kp], type: candidate.type, difficulty: candidate.difficulty,
        stem: candidate.stem, answer: candidate.answer, analysis: candidate.analysis, variant: candidate.variant,
        source: context.curriculum.slice(0, 500) };
      if (candidate.options) q.options = candidate.options;
      const rule = BankDomain.audit(q, latest.units);
      if (rule.verdict === 'block') { results.push({ questionId: q.id, accepted: false, issues: rule.issues }); progress('候选题未通过规则检查', results); continue; }
      const fingerprint = BankDomain.fingerprint(q);
      if (fingerprints.has(fingerprint) || latest.questions.some(x => BankDomain.fingerprint(x) === fingerprint) || drafts.some(x => BankDomain.fingerprint(x.question) === fingerprint)) {
        results.push({ questionId: q.id, accepted: false, reason: '与已有题目或草稿重复' }); continue;
      }
      progress('正在独立审核补题 ' + (i + 1) + '/' + count, results);
      const audit = await auditQuestion(q, context, latest.units, latest.questions);
      if (audit.verdict === 'block') { results.push({ questionId: q.id, accepted: false, audit }); continue; }
      const draft = await box('/api/bank/drafts', { expectedRevision: latest.revision, action: 'upsert', question: q,
        source: 'deepseek', deepseekAudit: audit });
      accepted++; fingerprints.add(fingerprint); results.push({ questionId: q.id, accepted: true, draftId: draft.id, audit });
      progress('已保存 ' + accepted + ' 道经审核的待发布草稿', results);
    }
    if (accepted !== count) return { message: '生成 ' + count + ' 道候选题，' + accepted + ' 道保存为草稿，其余因审核或重复未采用。可查看原因后重新补充。',
      results, partial: true, model: getModel() };
    return { message: '已生成并审核 ' + accepted + ' 道草稿，等待家长核对发布。', results, model: getModel() };
  }
  return { run, auditQuestion };
}

return {createAITasks: createAITasks};
});
