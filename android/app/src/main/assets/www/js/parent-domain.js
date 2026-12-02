/* 家长设置与学习看板的纯逻辑；浏览器和电脑服务共用。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KBParentDomain = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function editable(cfg) {
    return {
      profile: clone(cfg.profile),
      gate: clone(cfg.gate),
      adaptive: { enabled: cfg.adaptive.enabled, targetAccuracy: cfg.adaptive.targetAccuracy,
        startDifficulty: cfg.adaptive.startDifficulty }
    };
  }
  function validate(c) {
    var errors = [];
    if (!c || !c.profile || !c.gate || !c.adaptive) return ['设置不完整，请重新读取盒子配置。'];
    var p = c.profile, g = c.gate, a = c.adaptive;
    function integer(x, min, max, label) {
      if (typeof x !== 'number' || !isFinite(x) || Math.floor(x) !== x || x < min || x > max)
        errors.push(label + '应为 ' + min + '–' + max + ' 的整数。');
    }
    function list(x, allowed, label) {
      if (!Array.isArray(x) || !x.length || x.some(function (v, i) {
        return allowed.indexOf(v) < 0 || x.indexOf(v) !== i;
      })) errors.push(label + '至少选择一项，且不能重复。');
    }
    integer(p.grade, 1, 6, '年级'); integer(p.semester, 0, 2, '学期');
    list(p.subjects, ['语文','数学','英语','道德与法治','科学','体育与健康','劳动与技术','艺术·美术','艺术·音乐','艺术·舞蹈/影视/戏剧','语文·书法练习指导','信息科技'], '科目');
    list(p.types, ['choice', 'multi', 'short'], '电视题型');
    if (!Array.isArray(p.unitIds) || p.unitIds.some(function (id, i) {
      var match = /^(yw|sx|yy)-g([1-6])-s([12])-u\d+$/.exec(id);
      var names = { yw: '语文', sx: '数学', yy: '英语' };
      return !match || +match[2] !== p.grade || (p.semester && +match[3] !== p.semester) ||
        p.subjects.indexOf(names[match[1]]) < 0 || p.unitIds.indexOf(id) !== i;
    })) errors.push('单元与所选年级、学期或科目不一致，请重新选择。');
    integer(g.intervalMinutes, 1, 180, '观看间隔'); integer(g.batchQuestions, 1, 30, '每批题数');
    integer(g.dailyMinutes, 1, 240, '每日学习目标'); integer(g.maxRetries, 1, 5, '重做次数');
    if (g.mode !== 'cumulative') errors.push('当前支持累计观看计时。');
    if (typeof g.requireCorrect !== 'boolean') errors.push('答错重做设置无效。');
    if ('bootQuiz' in g && typeof g.bootQuiz !== 'boolean') errors.push('开机练习设置无效。');
    if ('tutorEnabled' in g && typeof g.tutorEnabled !== 'boolean') errors.push('精灵讲题设置无效。');
    if ('tutorVoiceEnabled' in g && typeof g.tutorVoiceEnabled !== 'boolean') errors.push('语音问答设置无效。');
    if(g.learning){var l=g.learning;if(typeof l.enabled!=='boolean'||typeof l.confirmed!=='boolean'||(l.automatic!==undefined&&typeof l.automatic!=='boolean'))errors.push('学习模式开关无效。');integer(l.minutes,1,30,'学习目标');integer(l.questions,3,30,'本课题数');list(l.modes,['learn','practice','both'],'可选模式');if(!Array.isArray(l.modes)||l.modes.indexOf(l.defaultMode)<0)errors.push('默认模式必须在可选模式内。');if(!Array.isArray(l.courseIds)||l.courseIds.some(function(id,i){return typeof id!=='string'||l.courseIds.indexOf(id)!==i;}))errors.push('课程清单无效。');if(l.bookIds&&(!Array.isArray(l.bookIds)||l.bookIds.length>20||l.bookIds.some(function(id,i){return typeof id!=='string'||l.bookIds.indexOf(id)!==i;})))errors.push('教材清单无效。');if(l.enabled&&(!l.confirmed||!(l.courseIds&&l.courseIds.length||l.bookIds&&l.bookIds.length)))errors.push('请先选择课程或教材，并核对教材知识点。');}
    ['activeFrom', 'activeTo'].forEach(function (key) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(g[key] || '')) errors.push('生效时间请使用 00:00–23:59 格式。');
    });
    if (typeof a.enabled !== 'boolean') errors.push('自动难度设置无效。');
    if (typeof a.targetAccuracy !== 'number' || !isFinite(a.targetAccuracy) || a.targetAccuracy < 0.4 || a.targetAccuracy > 0.95)
      errors.push('目标正确率应为 40%–95%。');
    integer(a.startDifficulty, 1, 5, '起始难度');
    return errors;
  }
  function mergeConfig(current, value) {
    var errors = validate(value);
    if (errors.length) throw new Error(errors.join('\n'));
    var next = clone(current);
    next.profile = clone(value.profile); next.gate = clone(value.gate);
    next.adaptive.enabled = value.adaptive.enabled;
    next.adaptive.targetAccuracy = value.adaptive.targetAccuracy;
    next.adaptive.startDifficulty = value.adaptive.startDifficulty;
    return next;
  }
  function questionStats(snapshot, id) {
    var p = (snapshot.progress || {})[id] || {};
    var app = snapshot.app || {}, done = (app.done || {})[id], w = (app.wrong || {})[id];
    var right = done ? (+done.r || 0) : (+p.right || 0);
    var wrong = done ? (+done.w || 0) : (+p.wrong || 0);
    var seen = done ? right + wrong : (+p.seen || right + wrong);
    return { id: id, seen: seen, right: right, wrong: wrong, last: p.last || (w && w.at) || 0,
      mastery: seen ? right / seen : 0, pendingWrong: w ? !w.mastered : wrong > 0 && (!seen || right / seen < 0.7) };
  }
  function learning(snapshot, questions) {
    var kps = {}, wrong = [];
    (questions || []).forEach(function (q) {
      var r = questionStats(snapshot, q.id);
      if (!r.seen && !r.wrong) return;
      if (r.pendingWrong) wrong.push({ q: q, rec: r });
      (q.kp || []).forEach(function (name) {
        var key = q.subject + '/' + q.grade + '/' + name;
        var k = kps[key] || (kps[key] = { kp: q.subject + ' · ' + q.grade + '年级 · ' + name, seen: 0, right: 0 });
        k.seen += r.seen; k.right += r.right;
      });
    });
    return { wrong: wrong.sort(function (a, b) { return b.rec.wrong - a.rec.wrong || b.rec.last - a.rec.last; }),
      kps: Object.keys(kps).map(function (key) {
        var k = kps[key]; k.mastery = k.seen ? k.right / k.seen : 0; return k;
      }).sort(function (a, b) { return a.mastery - b.mastery || b.seen - a.seen; }) };
  }
  function ruleSummary(g) {
    var l=g.learning;
    return '看 '+g.intervalMinutes+' 分钟后安排任务。'+(l&&l.enabled?'每次学练 '+l.minutes+' 分钟，每课最多 '+l.questions+' 道题':'常规练习每轮 '+g.batchQuestions+' 道题')+'。每日练习目标 '+g.dailyMinutes+' 分钟。';
  }
  var ruleChoices = {
    interval: [5,10,15,20,25,30,45,60],
    study: [5,8,10,15,20,30],
    daily: [10,15,20,30,45,60],
    questions: [3,5,10,15,20,30]
  };
  function validRuleChoice(key, value, saved) {
    return Number.isInteger(value) && value>0 && (ruleChoices[key].indexOf(value)>=0 || value===saved);
  }
  function ruleChoiceOptions(key, value, saved) {
    var options = ruleChoices[key], unit=key==='questions'?'道题':'分钟';
    var legacy=Number.isInteger(saved)&&saved>0&&options.indexOf(saved)<0;
    function opt(n, prefix) { return '<option value="'+n+'"'+(n===value?' selected':'')+'>'+prefix+n+' '+unit+'</option>'; }
    return (validRuleChoice(key,value,saved)?'':'<option value="" disabled selected>请选择</option>')+
      (legacy?opt(saved,'原设置 · '):'')+options.map(function(n){return opt(n,'');}).join('');
  }
  return { editable: editable, validate: validate, mergeConfig: mergeConfig, ruleSummary: ruleSummary,
    validRuleChoice: validRuleChoice, ruleChoiceOptions:ruleChoiceOptions,
    questionStats: questionStats, learning: learning, clone: clone };
});
