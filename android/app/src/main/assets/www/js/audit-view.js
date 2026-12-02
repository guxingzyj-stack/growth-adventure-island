/* 将审核依据呈现给家长，不暴露模型原始结构和调用统计。 */
(function () {
  'use strict';
  var esc = window.KBTVCore.esc;
  function audit(value) {
    if (!value) return '';
    var verdict = {pass:'检查通过',review:'需要复核',block:'未采用'}[value.verdict] || '需要核对';
    var html = '<div class="audit-readable"><b class="audit-verdict ' + (value.verdict === 'block' ? 'blocked' : value.verdict === 'pass' ? 'passed' : 'review') + '">' + verdict + '</b>';
    if (value.summary) html += '<p>' + esc(value.summary) + '</p>';
    (Array.isArray(value.issues) ? value.issues : []).forEach(function (issue) {
      html += '<div class="audit-issue"><b>' + (issue.severity === 'block' ? '需修正' : '请复核') + '：' + esc(issue.message || '') + '</b>' +
        (issue.evidence ? '<p>' + esc(issue.evidence) + '</p>' : '') + '</div>';
    });
    if (value.independent) ['main','variant'].forEach(function (key) {
      var item = value.independent[key]; if (!item) return;
      var answer = Array.isArray(item.answer) ? item.answer.join('、') : item.answer;
      html += '<details><summary>' + (key === 'main' ? '原题独立核算' : '变式独立核算') + '</summary><p>解答：' + esc(String(answer || '待核对')) +
        '</p><p>' + esc(item.explanation || '') + '</p>' + (item.ambiguous ? '<p>存在歧义，需要家长复核。</p>' : '') + '</details>';
    });
    if (value.referenceProvided === false) html += '<p class="pnote">未提供完整参考资料，教材适配尚未验证。</p>';
    if (value.curriculum) html += '<p class="pnote">审核范围：' + esc(value.curriculum) + '</p>';
    return html + '<p class="pnote">智能结论供复核，发布前仍需核对题目、答案与孩子已学范围。</p></div>';
  }
  function question(q) {
    function item(value, type, title) {
      return '<div class="question-review"><h3>' + title + '</h3><p>' + esc(value.stem || '') + '</p>' +
        (value.options ? '<ol type="A">' + value.options.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' : '') +
        '<p><b>答案：</b>' + esc(Array.isArray(value.answer) ? value.answer.join('、') : String(value.answer || '')) + '</p><p><b>解析：</b>' + esc(value.analysis || '') + '</p></div>';
    }
    return item(q,q.type,'原题') + (q.variant ? item(q.variant,q.variant.type || q.type,'变式训练') : '');
  }
  window.KBAuditView = { audit:audit, question:question };
})();
