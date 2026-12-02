/* 电视与开发工具共用的纯逻辑，网络与存储由宿主提供。 */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory;else root.KBSupplementPlanCore=factory;})(typeof self!=='undefined'?self:this,function(deps){
'use strict';
var P = deps.ParentDomain;
/** 对当前孩子、当前终端出题范围规划，先合并学习数据，再考虑结构缺口。 */
function supplementPlan(catalog, profile, learning) {
  const disabled = new Set(catalog.disabled);
  const questions = catalog.questions.filter(q => !disabled.has(q.id) && q.grade === profile.grade &&
    (!profile.semester || q.semester === profile.semester) && profile.subjects.includes(q.subject) && profile.types.includes(q.type) &&
    (!profile.unitIds.length || profile.unitIds.includes(q.unitId)));
  const groups = new Map();
  let observedAttempts = 0;
  for (const q of questions) for (const kp of q.kp) {
    const key = q.unitId + '/' + kp;
    const group = groups.get(key) || { subject: q.subject, unitId: q.unitId, unitName: q.unitName, kp,
      n: 0, easy: 0, seen: 0, right: 0, wrong: 0 };
    const record = P.questionStats(learning, q.id);
    group.n++; group.easy += q.difficulty <= 2 ? 1 : 0;
    group.seen += record.seen; group.right += record.right; group.wrong += record.wrong;
    observedAttempts += record.seen; groups.set(key, group);
  }
  const items = [];
  for (const group of groups.values()) {
    const acc = group.seen ? group.right / group.seen : null;
    if (group.seen >= 5 && acc < 0.65) items.push({ ...group, priority: 100 + group.wrong,
      reason: '盒子实际作答 ' + group.seen + ' 次，正确率 ' + Math.round(acc * 100) + '%；补不同情境的基础与巩固题。', count: 4, difficulty: [1, 2, 3], types: profile.types });
    else if (group.n < 4) items.push({ ...group, priority: 30 + (4 - group.n),
      reason: '当前可出题型中该知识点只有 ' + group.n + ' 题；结构性补充，尚不能据此认定孩子未掌握。', count: Math.min(6, 4 - group.n), difficulty: [2, 3], types: profile.types });
    else if (group.easy / group.n > 0.4) {
      const needed = Math.ceil(group.easy / 0.4 - group.n);
      items.push({ ...group, priority: 10, reason: '基础题占比 ' + Math.round(group.easy / group.n * 100) +
        '% 偏高，建议补三星及以上题；继续补基础题会扩大失衡。', count: Math.min(6, Math.max(1, needed)), difficulty: [3, 4], types: profile.types });
    }
  }
  return { basis: observedAttempts ? '依据：盒子真实学习记录＋当前出题范围的结构缺口。' :
    '暂无可用的真实学习记录，以下仅按当前出题范围的结构缺口规划，不代表孩子的薄弱点。',
  items: items.sort((a, b) => b.priority - a.priority || a.unitId.localeCompare(b.unitId)).slice(0, 20) };
}

return {supplementPlan: supplementPlan};
});
