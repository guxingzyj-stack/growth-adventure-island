/* 题库内容协议和确定性检查；模型输出也必须经过这些检查。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KBQuestionBank = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var codes = { '语文': 'yw', '数学': 'sx', '英语': 'yy' };
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function text(x, max) { return typeof x === 'string' && x.trim().length > 0 && x.length <= max; }
  function normalized(s) { return String(s || '').replace(/\s+/g, '').replace(/[，。！？、；：‘’“”"'（）()]/g, '').toLowerCase(); }
  function fingerprint(q) { return normalized(q.stem) + '|' + (q.options || []).map(normalized).sort().join('|'); }
  function validate(q, catalog) {
    var errors = [];
    if (!q || typeof q !== 'object' || Array.isArray(q)) return ['题目必须是对象'];
    var m = /^(yw|sx|yy)-g([1-6])-s([12])-\d{3,5}$/.exec(q.id || '');
    if (!m || codes[q.subject] !== m[1] || q.grade !== +m[2] || q.semester !== +m[3]) errors.push('题号与学科、年级、学期不一致');
    if (!Number.isInteger(q.difficulty) || q.difficulty < 1 || q.difficulty > 5) errors.push('难度应为 1–5 的整数');
    var unitMatch = /^(yw|sx|yy)-g([1-6])-s([12])-u\d+$/.test(q.unitId || '');
    if (!unitMatch || !text(q.unitName, 200) || (m && q.unitId.indexOf(m[1] + '-g' + q.grade + '-s' + q.semester + '-u') !== 0)) errors.push('单元信息无效');
    if (catalog && (!catalog[q.unitId] || catalog[q.unitId].name !== q.unitName)) errors.push('单元名称不在当前教材目录中');
    if (!Array.isArray(q.kp) || !q.kp.length || q.kp.length > 8 || q.kp.some(function (x) { return !text(x, 120); })) errors.push('知识点应为 1–8 条非空文字');
    function content(item, type, prefix) {
      if (!item || !text(item.stem, 4000) || !text(item.analysis, 6000)) { errors.push(prefix + '题干或解析为空/过长'); return; }
      if (['choice', 'multi', 'fill', 'short'].indexOf(type) < 0) { errors.push(prefix + '题型无效'); return; }
      if (type === 'choice' || type === 'multi') {
        if (!Array.isArray(item.options) || item.options.length < 2 || item.options.length > 6 ||
            item.options.some(function (x) { return !text(x, 1500); })) errors.push(prefix + '应有 2–6 个非空选项');
        else {
          if (new Set(item.options.map(function (x) { return x.trim(); })).size !== item.options.length) errors.push(prefix + '存在重复选项');
          if (typeof item.answer !== 'string' || !/^[A-F]+$/.test(item.answer) || new Set(item.answer).size !== item.answer.length ||
              item.answer.split('').some(function (x) { return 'ABCDEF'.indexOf(x) >= item.options.length; }) ||
              (type === 'choice' ? item.answer.length !== 1 : item.answer.length < 2)) errors.push(prefix + '答案与题型或选项不匹配');
        }
      } else if (type === 'fill') {
        var blanks = (item.stem.match(/_{4,}|（\s*）|\(\s*\)/g) || []).length;
        if (!blanks || !Array.isArray(item.answer) || item.answer.length < blanks ||
            item.answer.some(function (x) { return !text(x, 1000); })) errors.push(prefix + '空位与答案不匹配');
      } else if (!text(item.answer, 4000)) errors.push(prefix + '参考答案为空/过长');
      if (/如图|下图|见图|如右图/.test(item.stem)) errors.push(prefix + '引用了未提供的图片');
    }
    content(q, q.type, '');
    if (!q.variant || typeof q.variant !== 'object') errors.push('缺少变式训练');
    else {
      content(q.variant, q.variant.type || q.type, '变式：');
      if (q.variant.stem === q.stem && JSON.stringify(q.variant.options || []) === JSON.stringify(q.options || [])) errors.push('变式与原题完全相同');
    }
    return errors;
  }
  function apply(base, published) {
    var byId = {}, disabled = new Set((published && published.disabled) || []);
    (base || []).forEach(function (q) { byId[q.id] = q; });
    ((published && published.questions) || []).forEach(function (q) { byId[q.id] = q; });
    return { QUESTIONS: Object.keys(byId).filter(function (id) { return !disabled.has(id); }).sort().map(function (id) { return byId[id]; }),
      BY_ID: byId, revision: published ? published.revision : 0 };
  }
  function pool(catalog, profile) {
    var disabled = new Set(catalog.disabled || []);
    return catalog.questions.filter(function (q) { return !disabled.has(q.id) && q.grade === profile.grade &&
      (!profile.semester || q.semester === profile.semester) && profile.subjects.indexOf(q.subject) >= 0 &&
      profile.types.indexOf(q.type) >= 0 && (!profile.unitIds.length || profile.unitIds.indexOf(q.unitId) >= 0); });
  }
  function solveSimple(q) {
    if (q.type !== 'choice' && q.type !== 'multi') return null;
    var s = String(q.stem).trim().replace(/\s/g, ''), result, target = '';
    var m = /^([\d.]+)([+＋\-－×*÷/])([\d.]+)=(?:[（(][）)]|_{4,})[。?？]?$/.exec(s);
    if (m) {
      var a = +m[1], b = +m[3];
      result = /[+＋]/.test(m[2]) ? a + b : /[-－]/.test(m[2]) ? a - b : /[×*]/.test(m[2]) ? a * b : b ? a / b : NaN;
    } else {
      m = /^([\d.]+)(秒|分|分钟|时|小时|天|米|厘米|毫米|千米|克|千克|公斤|元|角)=(?:[（(][）)]|_{4,})(秒|分|分钟|时|小时|天|米|厘米|毫米|千米|克|千克|公斤|元|角)[。?？]?$/.exec(s);
      if (!m) return null;
      var groups = [ { 秒: 1, 分: 60, 分钟: 60, 时: 3600, 小时: 3600, 天: 86400 },
        { 毫米: 1, 厘米: 10, 米: 1000, 千米: 1000000 }, { 克: 1, 千克: 1000, 公斤: 1000 }, { 分: 1, 角: 10, 元: 100 } ];
      var group = groups.filter(function (g) { return g[m[2]] && g[m[3]]; });
      if (group.length !== 1) return null;
      result = +m[1] * group[0][m[2]] / group[0][m[3]]; target = m[3];
    }
    if (!isFinite(result) || !Array.isArray(q.options)) return null;
    var values = q.options.map(function (x) {
      var option = /^(-?\d+(?:\.\d+)?)([^\d.]*)$/.exec(x.trim().replace(/\s/g, ''));
      if (!option || (option[2] && option[2] !== target)) return NaN;
      return +option[1];
    });
    if (values.some(function (x) { return !isFinite(x); })) return null;
    var answer = values.map(function (n, i) { return Math.abs(n - result) < 1e-8 ? 'ABCDEF'[i] : ''; }).join('');
    return { answer: answer, value: result, unit: target, evidence: '确定性计算结果为 ' + result + target };
  }
  function audit(q, catalog, all) {
    var issues = validate(q, catalog).map(function (message) { return { severity: 'block', code: 'schema', message: message }; });
    var solved = solveSimple(q);
    if (solved && (!solved.answer || solved.answer !== String(q.answer).split('').sort().join('')))
      issues.push({ severity: 'block', code: 'answer', message: solved.evidence + '，正确选项应为 ' + (solved.answer || '无匹配项') + '，标注为 ' + q.answer });
    if (solved && q.type === 'choice' && solved.answer.length > 1)
      issues.push({ severity: 'block', code: 'ambiguous', message: '有多个数值正确的选项，不适合作为单选题' });
    if (q.variant) {
      var variant = solveSimple(Object.assign({}, q.variant, { type: q.variant.type || q.type }));
      if (variant && variant.answer !== String(q.variant.answer).split('').sort().join(''))
        issues.push({ severity: 'block', code: 'variant-answer', message: '变式：' + variant.evidence + '，标准答案不一致' });
      if (normalized(q.stem) === normalized(q.variant.stem))
        issues.push({ severity: 'review', code: 'variant-value', message: '变式题干与原题相同，需要核对训练价值' });
    }
    var duplicate = (all || []).filter(function (other) { return other.id !== q.id && fingerprint(other) === fingerprint(q); }).map(function (x) { return x.id; });
    if (duplicate.length) issues.push({ severity: 'review', code: 'duplicate', message: '与 ' + duplicate.slice(0, 8).join('、') + ' 的题干及选项高度相同' });
    return { issues: issues, solved: solved, contentVerified: !!solved && !issues.some(function (x) { return x.severity === 'block'; }),
      verdict: issues.some(function (x) { return x.severity === 'block'; }) ? 'block' : issues.length ? 'review' : 'rules-pass' };
  }
  return { validate: validate, apply: apply, pool: pool, audit: audit, solveSimple: solveSimple, fingerprint: fingerprint, clone: clone };
});
