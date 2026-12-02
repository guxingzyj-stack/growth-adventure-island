/* 小学知识题库 —— 应用主逻辑 */
(function () {
  'use strict';

  /* ---------------- 状态持久化 ---------------- */
  var LS = { state: 'kb_state_v1', session: 'kb_session_v1' };
  var state = load(LS.state, { wrong: {}, done: {}, fav: [] });
  state.feedback = state.feedback || {};
  state.tidy = state.tidy || { lastAt: 0, seenUnits: [], snoozeUntil: 0 };
  state.seenVersion = state.seenVersion || '';
  var session = null;
  var QUESTIONS = [], BY_ID = {}, BANK = { ready: false, loaded: 0, total: 0, missing: [] };

  // 给孩子看的问题标签：用口语说法，不用术语。工具侧（tools/feedback.mjs）已同步这些名字。
  var FB_TYPES = ['答案不对', '说明写错了', '两个选项很像', '内容太深了', '有错别字', '和别的题重复', '太简单', '太难', '还没学过', '归错类了', '其他'];

  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function saveState() { save(LS.state, state); }
  function saveSession() { if (session) save(LS.session, session); else localStorage.removeItem(LS.session); }

  /* ---------------- 工具 ---------------- */
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
  var TYPE_LABEL = { choice: '单选题', multi: '多选题', fill: '填空题', short: '简答题' };

  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\uff01-\uff5e]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); })
      .replace(/\u3000/g, ' ')
      .replace(/\s+/g, '')
      .replace(/[。．.,，;；:：!！?？、'"“”‘’()（）\[\]【】]/g, '')
      .toLowerCase();
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function now() { return Date.now(); }
  function fmtTime(ms) { var s = Math.floor(ms / 1000), m = Math.floor(s / 60), ss = s % 60; return (m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function stars(d) { return '★'.repeat(d || 1); }
  function dateStr() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function download(content, filename, mime) {
    try {
      var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      return true;
    } catch (e) {
      return false;
    }
  }
  /* 填空题的空位标记：____ 或 （ ） 或 ( ) */
  var BLANK_RE = /_{4,}|（\s*）|\(\s*\)/g;
  function blankCount(stem) { var m = String(stem || '').match(BLANK_RE); return m ? m.length : 0; }
  function splitBlanks(stem) { return String(stem || '').split(BLANK_RE); }

  /* ---------------- 题库加载 ---------------- */
  function chunkList() {
    var out = [], codes = KB_SUBJECT_CODE;
    Object.keys(codes).forEach(function (sub) {
      for (var g = 1; g <= 6; g++) for (var s = 1; s <= 2; s++) out.push({ subject: sub, code: codes[sub], file: codes[sub] + '-g' + g + '-s' + s });
    });
    return out;
  }
  function loadBank() {
    var list = chunkList(); BANK.total = list.length; var pending = list.length;
    list.forEach(function (c) {
      var s = document.createElement('script');
      s.src = 'data/' + c.file + '.js';
      s.onload = function () { pending--; done(); };
      s.onerror = function () { pending--; BANK.missing.push(c.file); done(); };
      document.head.appendChild(s);
    });
    function done() {
      BANK.loaded++;
      if (pending === 0) { buildIndex(); BANK.ready = true; $('#bankStatus').textContent = '题库已就绪 · 共 ' + QUESTIONS.length + ' 题'; enableSetup(); restoreSession(); }
      else $('#bankStatus').textContent = '正在加载题库… ' + BANK.loaded + '/' + BANK.total;
    }
  }
  function buildIndex() {
    QUESTIONS = [];
    KB_DATA.forEach(function (chunk) {
      (chunk.questions || []).forEach(function (q) {
        q._chunk = chunk.id; q._unit = q.unitName; QUESTIONS.push(q); BY_ID[q.id] = q;
      });
    });
  }
  function unitsOf(subject, grade, sem) {
    var arr = KB_CATALOG[subject][grade][sem] || [];
    return arr.map(function (name, i) {
      return { id: KB_SUBJECT_CODE[subject] + '-g' + grade + '-s' + sem + '-u' + (i + 1), name: name };
    });
  }

  /* ---------------- 应用内确认弹窗 ---------------- */
  function askConfirm(msg, okText) {
    return new Promise(function (resolve) {
      var ov = $('#modalOverlay');
      $('#modalMsg').textContent = msg;
      $('#modalOk').textContent = okText || '确定';
      ov.classList.add('show');
      function close(v) {
        ov.classList.remove('show');
        $('#modalOk').onclick = null; $('#modalCancel').onclick = null;
        resolve(v);
      }
      $('#modalOk').onclick = function () { close(true); };
      $('#modalCancel').onclick = function () { close(false); };
      ov.onclick = function (e) { if (e.target === ov) close(false); };
    });
  }

  /* ---------------- 视图切换 ---------------- */
  function show(view) {
    $$('.view').forEach(function (v) { v.classList.remove('active'); });
    var target = $('#view-' + view);
    if (!target) return;
    target.classList.add('active');
    $$('.tab').forEach(function (t) { t.classList.toggle('active', t.dataset.view === view); });
    if (view === 'wrong') { renderWrong(); renderTidyBanner(); }
    if (view === 'feedback') { renderFeedbackPage(); updateFbBadge(); }
    if (view === 'stats') renderStats();
    if (view === 'practice') {
      var btn = $('#btnResume');
      if (btn) btn.style.display = (session && !session.submitted) ? '' : 'none';
    }
    window.scrollTo(0, 0);
  }

  /* ---------------- 练习设置 ---------------- */
  function initSetup() {
    var subs = Object.keys(KB_CATALOG);
    $('#selSubject').innerHTML = subs.map(function (s) { return '<option>' + s + '</option>'; }).join('');
    fillGrade('#selGrade', subs[0]);
    fillSem('#selSemester', subs[0], 1);
    $('#selSubject').addEventListener('change', function () {
      var s = this.value; fillGrade('#selGrade', s); fillSem('#selSemester', s, +$('#selGrade').value);
      renderUnits(); renderKps();
    });
    $('#selGrade').addEventListener('change', function () { fillSem('#selSemester', $('#selSubject').value, +this.value); renderUnits(); renderKps(); });
    $('#selSemester').addEventListener('change', function () { renderUnits(); renderKps(); });
    $('#selScope').addEventListener('change', renderKps);
    $('#unitAll').addEventListener('click', function () { $$('#unitList .chip').forEach(function (c) { c.classList.add('on'); }); renderKps(); });
    $('#unitNone').addEventListener('click', function () { $$('#unitList .chip').forEach(function (c) { c.classList.remove('on'); }); renderKps(); });
    $('#kpNone').addEventListener('click', function () { $$('#kpList .chip').forEach(function (c) { c.classList.remove('on'); }); });
    $('#btnStart').addEventListener('click', startPractice);
    renderUnits(); renderKps();
  }
  function fillGrade(sel, subject) {
    var g = [];
    for (var i = 1; i <= 6; i++) if (KB_CATALOG[subject][i]) g.push(i);
    $(sel).innerHTML = g.map(function (x) { return '<option value="' + x + '">' + x + '年级</option>'; }).join('');
  }
  function fillSem(sel, subject, grade) {
    var s = Object.keys(KB_CATALOG[subject][grade]);
    $(sel).innerHTML = s.map(function (x) { return '<option value="' + x + '">' + (x == 1 ? '上学期' : '下学期') + '</option>'; }).join('');
  }
  function renderUnits() {
    var subject = $('#selSubject').value, grade = +$('#selGrade').value, sem = +$('#selSemester').value;
    var us = unitsOf(subject, grade, sem);
    $('#unitList').innerHTML = us.map(function (u, i) {
      var n = QUESTIONS.filter(function (q) { return q.unitId === u.id; }).length;
      return '<label class="chip' + (i < 3 ? ' on' : '') + '" data-uid="' + u.id + '"><input type="checkbox"' + (i < 3 ? ' checked' : '') + '>' + esc(u.name) + ' <small style="opacity:.6">(' + n + ')</small></label>';
    }).join('');
    $$('#unitList .chip').forEach(function (c) {
      c.addEventListener('click', function () { c.classList.toggle('on'); renderKps(); });
    });
  }
  function effectiveUnitIds() {
    var subject = $('#selSubject').value, grade = +$('#selGrade').value, sem = +$('#selSemester').value;
    var scope = $('#selScope').value;
    var ids = [];
    if (scope === 'unit') {
      $$('#unitList .chip.on').forEach(function (c) { ids.push(c.dataset.uid); });
    } else if (scope === 'grade') {
      [1, 2].forEach(function (s) { unitsOf(subject, grade, s).forEach(function (u) { ids.push(u.id); }); });
    } else {
      for (var g = 1; g <= 6; g++) for (var s = 1; s <= 2; s++) {
        if (KB_CATALOG[subject][g]) unitsOf(subject, g, s).forEach(function (u) { ids.push(u.id); });
      }
    }
    return ids;
  }
  function renderKps() {
    var ids = effectiveUnitIds();
    var set = {};
    QUESTIONS.forEach(function (q) { if (ids.indexOf(q.unitId) >= 0) (q.kp || []).forEach(function (k) { set[k] = (set[k] || 0) + 1; }); });
    var keys = Object.keys(set).sort();
    $('#kpList').innerHTML = keys.length ? keys.map(function (k) {
      return '<label class="chip" data-kp="' + esc(k) + '"><input type="checkbox">' + esc(k) + ' <small style="opacity:.6">(' + set[k] + ')</small></label>';
    }).join('') : '<span class="hint">该范围内暂无题目</span>';
    $$('#kpList .chip').forEach(function (c) {
      c.addEventListener('click', function () { c.classList.toggle('on'); });
    });
  }
  function enableSetup() {
    $('#btnStart').disabled = false;
    $('#setupHint').textContent = '题库共 ' + QUESTIONS.length + ' 题';
    // 题库是异步加载的：initSetup() 里那会儿 QUESTIONS 还是空的，
    // 不重画一次的话单元计数会一直是 0、知识点会一直显示「暂无题目」。
    renderUnits(); renderKps();
  }

  /* ---------------- 开始练习 ---------------- */
  function startPractice() {
    if (!BANK.ready) return;
    var ids = effectiveUnitIds();
    var kps = $$('#kpList .chip.on').map(function (c) { return c.dataset.kp; });
    var type = $('#selType').value, diff = $('#selDifficulty').value;
    var onlyWrong = $('#chkOnlyWrong').checked, onlyUndone = $('#chkOnlyUndone').checked;
    var count = +$('#selCount').value;

    var pool = QUESTIONS.filter(function (q) {
      if (ids.indexOf(q.unitId) < 0) return false;
      if (kps.length && !kps.some(function (k) { return (q.kp || []).indexOf(k) >= 0; })) return false;
      if (type !== 'all' && q.type !== type) return false;
      if (diff !== 'all' && String(q.difficulty) !== diff) return false;
      if (onlyWrong && !(state.wrong[q.id] && !state.wrong[q.id].mastered)) return false;
      if (onlyUndone && state.done[q.id]) return false;
      return true;
    });
    if (!pool.length) { alert('当前条件下没有匹配题目，请放宽筛选条件。'); return; }
    if ($('#selOrder').value === 'random') pool = shuffle(pool);
    pool = pool.slice(0, count);

    session = {
      list: pool.map(function (q) { return q.id; }),
      idx: 0, answers: {}, graded: {}, counted: {}, startTs: now(), elapsed: 0, submitted: false,
      config: {
        subject: $('#selSubject').value, grade: +$('#selGrade').value, sem: +$('#selSemester').value,
        feedback: $('#chkFeedback').checked, scope: $('#selScope').value
      }
    };
    saveSession(); show('quiz'); renderQuestion(); startTimer();
  }

  /* ---------------- 答题界面 ---------------- */
  var timerId = null;
  function startTimer() {
    stopTimer();
    timerId = setInterval(function () {
      if (!session || session.submitted) return;
      session.elapsed = now() - session.startTs;
      $('#quizTimer').textContent = fmtTime(session.elapsed);
    }, 1000);
  }
  function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }
  function curQ() { return BY_ID[session.list[session.idx]]; }

  function renderQuestion() {
    var q = curQ();
    if (!q) return;
    if ($('#fbPanel').dataset.qid && $('#fbPanel').dataset.qid !== q.id) closeReportPanel();
    $('#quizTitle').textContent = q.subject + ' · ' + q.grade + '年级' + (q.semester === 1 ? '上' : '下') + '册 · ' + q.unitName;
    $('#quizProgress').textContent = (session.idx + 1) + ' / ' + session.list.length;
    $('#quizBar').style.width = ((session.idx + 1) / session.list.length * 100) + '%';
    $('#qType').textContent = TYPE_LABEL[q.type] || q.type;
    $('#qDiff').textContent = stars(q.difficulty);
    $('#qKp').textContent = (q.kp || []).join(' / ');
    $('#qUnit').textContent = q.unitName;
    $('#qFlagged').style.display = state.feedback[q.id] ? '' : 'none';
    $('#qStem').innerHTML = highlightBlank(q.stem);
    $('#qFeedback').className = 'feedback';
    $('#qFeedback').innerHTML = '';
    $('#btnFav').textContent = state.fav.indexOf(q.id) >= 0 ? '★ 已收藏' : '☆ 收藏';
    $('#btnPrev').disabled = session.idx === 0;
    $('#btnNext').textContent = session.idx === session.list.length - 1 ? '完成' : '下一题';

    var body = $('#qBody'); body.innerHTML = '';
    var ans = session.answers[q.id];

    if (q.type === 'choice' || q.type === 'multi') {
      var box = document.createElement('div'); box.className = 'options';
      (q.options || []).forEach(function (text, i) {
        var key = LETTERS[i];
        var sel = ans ? String(ans).indexOf(key) >= 0 : false;
        var el = document.createElement('div');
        el.className = 'opt' + (sel ? ' sel' : '');
        el.innerHTML = '<span class="key">' + key + '</span><span>' + esc(text) + '</span>';
        el.addEventListener('click', function () { pickOption(key, q.type); });
        box.appendChild(el);
      });
      body.appendChild(box);
    } else if (q.type === 'fill') {
      var wrap = document.createElement('div'); wrap.className = 'blanks';
      var parts = splitBlanks(q.stem);
      var idx = 0;
      for (var p = 0; p < parts.length; p++) {
        if (p > 0) {
          var row = document.createElement('div'); row.className = 'blank-row';
          var lab = document.createElement('span'); lab.textContent = '第' + (idx + 1) + '空：';
          var inp = document.createElement('input'); inp.type = 'text';
          inp.dataset.i = idx;
          inp.value = (ans && ans[idx]) ? ans[idx] : '';
          inp.addEventListener('input', function () {
            var a = session.answers[q.id] || (session.answers[q.id] = []);
            a[+this.dataset.i] = this.value;
            delete session.graded[q.id];
            saveSession();
          });
          inp.addEventListener('change', function () {
            if (session.config.feedback) showFeedback(q);
          });
          row.appendChild(lab); row.appendChild(inp); wrap.appendChild(row); idx++;
        }
      }
      body.appendChild(wrap);
    } else if (q.type === 'short') {
      var ta = document.createElement('textarea');
      ta.rows = 4; ta.placeholder = '把你的想法写下来，再对照参考答案自评';
      ta.value = (ans && ans.text) ? ans.text : '';
      ta.addEventListener('input', function () {
        session.answers[q.id] = { text: ta.value, self: (ans && ans.self) || null };
        delete session.graded[q.id]; saveSession();
      });
      var sg = document.createElement('div'); sg.className = 'selfgrade';
      [['right', '完全正确'], ['partial', '部分正确'], ['wrong', '不正确']].forEach(function (pair) {
        var b = document.createElement('button');
        b.className = 'ghost'; b.textContent = pair[1];
        if (ans && ans.self === pair[0]) b.style.borderColor = 'var(--brand)';
        b.addEventListener('click', function () {
          var prev = session.graded[q.id];
          session.answers[q.id] = { text: ta.value, self: pair[0] };
          session.graded[q.id] = pair[0];
          adjustOutcome(q.id, prev, pair[0]);
          renderQuestion();
          if (session.config.feedback) showFeedback(q);
          saveSession();
        });
        sg.appendChild(b);
      });
      body.appendChild(ta); body.appendChild(sg);
    }
    renderNumMap();
    if (session.config.feedback) {
      var a = session.answers[q.id];
      var has = a != null && a !== '' && !(Array.isArray(a) && a.every(function (v) { return String(v || '').trim() === ''; }));
      if (has) showFeedback(q);
    }
  }
  function highlightBlank(stem) {
    return esc(stem).replace(/_{4,}|（\s*）|\(\s*\)/g, '<u style="text-decoration:none;border-bottom:2px solid var(--brand);padding:0 14px">&nbsp;</u>');
  }
  function pickOption(key, type) {
    var q = curQ();
    var cur = session.answers[q.id] || '';
    var set = cur ? cur.split('') : [];
    var i = set.indexOf(key);
    if (type === 'multi') {
      if (i >= 0) set.splice(i, 1); else { set.push(key); set.sort(); }
      session.answers[q.id] = set.join('');
    } else {
      session.answers[q.id] = key;
    }
    var prev = session.graded[q.id];
    if (session.config.feedback) {
      var g = isCorrect(q, session.answers[q.id]);
      adjustOutcome(q.id, prev, g);
      session.graded[q.id] = g;
    } else { delete session.graded[q.id]; }
    saveSession(); renderQuestion();
    if (session.config.feedback) showFeedback(q);
  }
  function isCorrect(q, ans) {
    if (ans == null || ans === '') return false;
    if (q.type === 'choice') return String(ans).toUpperCase() === String(q.answer).toUpperCase();
    if (q.type === 'multi') {
      var a = String(ans).split('').sort().join(''), b = String(q.answer).split('').sort().join('');
      return a === b;
    }
    if (q.type === 'fill') {
      var arr = Array.isArray(ans) ? ans : [ans];
      var exp = Array.isArray(q.answer) ? q.answer : [q.answer];
      var blanks = blankCount(q.stem);
      if (!blanks) blanks = exp.length;
      // 答案数组长度与空数不一致时：多出的元素并入最后一个空（同一空的多种写法）
      var groups = [];
      for (var i = 0; i < blanks; i++) {
        if (exp.length === blanks) groups.push([exp[i]]);
        else if (exp.length > blanks) groups.push(i < blanks - 1 ? [exp[i]] : exp.slice(blanks - 1));
        else groups.push(i < exp.length ? [exp[i]] : []);
      }
      for (var j = 0; j < blanks; j++) {
        var accepted = [];
        groups[j].forEach(function (e) { String(e).split('|').forEach(function (v) { accepted.push(norm(v)); }); });
        if (accepted.indexOf(norm(arr[j])) < 0) return false;
      }
      return true;
    }
    return false;
  }
  function answerText(q, type) {
    var t = type || q.type;
    if (t === 'choice' || t === 'multi') {
      var keys = String(q.answer).split('');
      return keys.map(function (k, i) {
        var t2 = (q.options || [])[LETTERS.indexOf(k)];
        return k + '. ' + (t2 || '');
      }).join('　');
    }
    if (t === 'fill') return (Array.isArray(q.answer) ? q.answer : [q.answer]).join('　/　');
    return String(q.answer || '');
  }
  /* 计算当前作答的判定结果：true 正确 / false 错误 / 'partial' 部分正确 / null 未作答 */
  function gradeQuestion(q) {
    var ans = session.answers[q.id];
    if (q.type === 'short') return (ans && ans.self) ? ans.self : null;
    if (ans == null || ans === '' || (Array.isArray(ans) && !ans.length)) return false;
    if (Array.isArray(ans) && ans.every(function (v) { return String(v || '').trim() === ''; })) return false;
    return isCorrect(q, ans);
  }
  /* 交卷前把所有题目的判定结果刷新一遍（填空题在输入时没有实时判定） */
  function gradeAll() {
    session.list.forEach(function (id) {
      var q = BY_ID[id];
      var g = gradeQuestion(q);
      if (g !== null && g !== undefined) {
        adjustOutcome(id, session.graded[id], g);
        session.graded[id] = g;
      }
    });
  }
  function showFeedback(q) {
    var fb = $('#qFeedback');
    var res = session.graded[q.id];
    if (res === undefined || res === null) {
      var g = gradeQuestion(q);
      if (g !== null && g !== undefined) { adjustOutcome(q.id, undefined, g); session.graded[q.id] = g; }
      res = session.graded[q.id];
    }
    var isShort = q.type === 'short';
    var ok = res === true || res === 'right';
    var pending = res === undefined || res === null;
    fb.className = 'feedback show ' + (pending ? '' : (ok ? 'ok' : 'bad'));
    var html = '<div class="fb-title">' + (pending ? '📝 请对照参考答案自评' : (ok ? '✅ 回答正确' : (isShort && res === 'partial' ? '🟡 部分正确' : '❌ 回答错误'))) + '</div>';
    html += '<div>参考答案：<span class="fb-answer">' + esc(answerText(q)) + '</span></div>';
    if (q.analysis) html += '<div style="margin-top:8px">解析：' + esc(q.analysis) + '</div>';
    if (q.tip) html += '<div style="margin-top:6px;color:var(--muted)">💡 ' + esc(q.tip) + '</div>';
    if (q.variant) {
      var vType = q.variant.type || q.type;
      html += '<div class="fb-variant"><b>变式训练：</b>' + esc(q.variant.stem);
      if (q.variant.options) {
        html += '<div class="options" style="margin-top:8px">';
        q.variant.options.forEach(function (t, i) {
          html += '<div class="opt disabled"><span class="key">' + LETTERS[i] + '</span><span>' + esc(t) + '</span></div>';
        });
        html += '</div>';
      }
      html += '<div style="margin-top:6px">变式答案：<span class="fb-answer">' + esc(answerText(q.variant, vType)) + '</span></div>';
      if (q.variant.analysis) html += '<div style="margin-top:4px">解析：' + esc(q.variant.analysis) + '</div>';
      html += '</div>';
    }
    fb.innerHTML = html;
  }
  function markDone(qid, correct) {
    var d = state.done[qid] || { r: 0, w: 0 };
    if (correct) d.r++; else d.w++;
    state.done[qid] = d;
    var w = state.wrong[qid];
    if (!correct) {
      state.wrong[qid] = { count: (w ? w.count : 0) + 1, mastered: false, at: now() };
    } else if (w) {
      w.count = Math.max(0, w.count - 1);
      if (w.count === 0) w.mastered = true;
    }
    saveState(); updateBadge();
  }
  /* 记录一次作答结果：同一道题在一次练习中只统计一次 */
  function recordOutcome(qid, correct) {
    if (!session) return;
    if (session.counted && session.counted[qid]) return;
    session.counted = session.counted || {};
    session.counted[qid] = true;
    markDone(qid, correct);
  }
  /* 同一题在练习中改答案时，修正错题本计数 */
  function adjustOutcome(qid, prev, next) {
    var norm = function (v) {
      if (v === 'right') return true;
      if (v === 'wrong' || v === 'partial') return false;
      return v;
    };
    var pv = norm(prev), nv = norm(next);
    if (pv === undefined || pv === null) {
      if (nv === false) recordOutcome(qid, false);
      else if (nv === true) recordOutcome(qid, true);
      return;
    }
    if (pv === nv) return;
    if (pv === true && nv === false) markDone(qid, false);
    else if (pv === false && nv === true) markDone(qid, true);
  }
  function renderNumMap() {
    $('#numMap').innerHTML = session.list.map(function (id, i) {
      var cls = 'num';
      if (i === session.idx) cls += ' cur';
      if (session.graded[id] === true) cls += ' done';
      else if (session.graded[id] === false) cls += ' err';
      return '<div class="' + cls + '" data-i="' + i + '">' + (i + 1) + '</div>';
    }).join('');
    $$('#numMap .num').forEach(function (n) {
      n.addEventListener('click', function () { session.idx = +n.dataset.i; saveSession(); renderQuestion(); });
    });
  }

  /* ---------------- 交卷与结果 ---------------- */
  function submitQuiz() {
    stopTimer();
    gradeAll();
    session.submitted = true; saveSession();
    var right = 0, partial = 0, answered = 0;
    session.list.forEach(function (id) {
      var q = BY_ID[id], g = session.graded[id];
      if (g === true) right++;
      else if (g === 'partial') partial++;
      var a = session.answers[id];
      if (a != null && a !== '' && !(Array.isArray(a) && !a.length)) answered++;
    });
    var total = session.list.length;
    var score = (right + partial * 0.5) / total * 100;
    var html = '<div class="scorebox">';
    html += card('得分', score.toFixed(1) + ' 分', '百分制');
    html += card('正确', right + ' 题', '完全正确');
    if (partial) html += card('部分正确', partial + ' 题', '简答题自评');
    html += card('正确率', ((right + partial * 0.5) / total * 100).toFixed(1) + '%', '共 ' + total + ' 题');
    html += card('用时', fmtTime(session.elapsed), '本次练习');
    html += '</div>';
    $('#scoreBox').innerHTML = html;
    $('#resultList').innerHTML = session.list.map(function (id, i) {
      var q = BY_ID[id], g = session.graded[id];
      var ok = g === true || g === 'partial';
      var myAns = session.answers[id];
      var mine = q.type === 'fill' ? (Array.isArray(myAns) ? myAns.join(' / ') : (myAns || '')) :
        q.type === 'short' ? ((myAns && myAns.text) || '（未作答）') : (myAns || '（未作答）');
      return '<div class="resitem ' + (ok ? 'ok' : 'bad') + '">' +
        '<div class="reshead"><span class="idx">第 ' + (i + 1) + ' 题 · ' + esc(q.unitName) + ' · ' + (q.kp || []).join('/') + ' · ' + stars(q.difficulty) + '</span>' +
        '<span class="' + (ok ? 'stat-ok' : 'stat-bad') + '">' + (ok ? '正确' : '错误') + '</span></div>' +
        '<div class="resstem">' + esc(q.stem) + '</div>' +
        '<div class="hint">你的答案：' + esc(mine) + '　|　正确答案：' + esc(answerText(q)) + '</div>' +
        (q.analysis ? '<div style="margin-top:6px">解析：' + esc(q.analysis) + '</div>' : '') +
        (q.variant ? '<div class="fb-variant"><b>变式训练：</b>' + esc(q.variant.stem) +
          (q.variant.options ? '<div class="hint">变式选项：' + q.variant.options.map(function (t, j) { return LETTERS[j] + '.' + t; }).join('　') + '</div>' : '') +
          '<div class="hint">变式答案：' + esc(answerText(q.variant, q.variant.type || q.type)) + '</div>' +
          (q.variant.analysis ? '<div class="hint">解析：' + esc(q.variant.analysis) + '</div>' : '') + '</div>' : '') +
        '</div>';
    }).join('');
    show('result');
  }
  function card(label, value, sub) {
    return '<div class="score-card"><span>' + label + '</span><b>' + value + '</b><span>' + sub + '</span></div>';
  }

  /* ---------------- 错题本 ---------------- */
  function wrongList() {
    return Object.keys(state.wrong).map(function (id) {
      return { id: id, rec: state.wrong[id], q: BY_ID[id] };
    }).filter(function (x) { return x.q; });
  }
  function renderWrong() {
    var subs = Object.keys(KB_CATALOG);
    if (!$('#wSubject').options.length) {
      $('#wSubject').innerHTML = '<option value="all">全部学科</option>' + subs.map(function (s) { return '<option>' + s + '</option>'; }).join('');
      $('#wGrade').innerHTML = '<option value="all">全部年级</option>' + [1, 2, 3, 4, 5, 6].map(function (g) { return '<option value="' + g + '">' + g + '年级</option>'; }).join('');
      ['wSubject', 'wGrade', 'wKp', 'wStatus'].forEach(function (id) {
        $('#' + id).addEventListener('change', renderWrong);
      });
    }
    var list = wrongList();
    var set = {}; list.forEach(function (x) { (x.q.kp || []).forEach(function (k) { set[k] = 1; }); });
    var kps = Object.keys(set).sort();
    var cur = $('#wKp').value;
    $('#wKp').innerHTML = '<option value="all">全部知识点</option>' + kps.map(function (k) { return '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('');
    var fs = $('#wSubject').value, fg = $('#wGrade').value, fk = $('#wKp').value, fst = $('#wStatus').value;
    list = list.filter(function (x) {
      if (fs !== 'all' && x.q.subject !== fs) return false;
      if (fg !== 'all' && String(x.q.grade) !== fg) return false;
      if (fk !== 'all' && (x.q.kp || []).indexOf(fk) < 0) return false;
      if (fst === 'active' && x.rec.mastered) return false;
      if (fst === 'mastered' && !x.rec.mastered) return false;
      return true;
    });
    $('#wrongCount').textContent = '共 ' + list.length + ' 条 · 待巩固 ' + list.filter(function (x) { return !x.rec.mastered; }).length + ' 条';
    $('#wrongList').innerHTML = list.length ? list.map(function (x) {
      var q = x.q;
      var my = state.done[q.id] ? '' : '';
      return '<div class="wrongitem ' + (x.rec.mastered ? 'mastered' : '') + '">' +
        '<div class="reshead"><span class="idx">' + q.subject + ' · ' + q.grade + '年级' + (q.semester === 1 ? '上' : '下') + ' · ' + esc(q.unitName) + ' · ' + (q.kp || []).join('/') + ' · 错 ' + x.rec.count + ' 次</span>' +
        '<span class="' + (x.rec.mastered ? 'stat-ok' : 'stat-bad') + '">' + (x.rec.mastered ? '已掌握' : '待巩固') + '</span></div>' +
        '<div class="resstem">' + esc(q.stem) + '</div>' +
        '<div class="hint">正确答案：' + esc(answerText(q)) + '</div>' +
        (q.analysis ? '<div style="margin-top:6px">解析：' + esc(q.analysis) + '</div>' : '') +
        (q.variant ? '<div class="fb-variant"><b>变式：</b>' + esc(q.variant.stem) + '<div class="hint">变式答案：' + esc(answerText(q.variant, q.variant.type || q.type)) + '</div></div>' : '') +
        '<div class="actions" style="margin-top:10px"><button class="mini" data-master="' + q.id + '">' + (x.rec.mastered ? '取消已掌握' : '标记已掌握') + '</button></div>' +
        '</div>';
    }).join('') : '<p class="hint">暂无符合条件的错题。</p>';
    $$('#wrongList [data-master]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.dataset.master, r = state.wrong[id];
        r.mastered = !r.mastered; if (r.mastered) r.count = 0; saveState(); renderWrong();
      });
    });
    updateBadge();
  }
  function updateBadge() {
    var n = wrongList().filter(function (x) { return !x.rec.mastered; }).length;
    $('#wrongBadge').textContent = n;
    updateFbBadge();
  }
  function updateFbBadge() {
    var el = $('#fbBadge');
    if (!el) return;
    var n = Object.keys(state.feedback || {}).filter(function (k) {
      return !(state.feedback[k] && state.feedback[k].done);
    }).length;
    el.textContent = n;
    el.style.display = n ? '' : 'none';
  }
  function exportWrongCSV() {
    var list = wrongList();
    if (!list.length) { alert('错题本为空。'); return; }
    var rows = [['学科', '年级', '学期', '单元', '知识点', '难度', '题型', '题干', '正确答案', '解析', '变式题干', '变式答案', '错误次数']];
    list.forEach(function (x) {
      var q = x.q;
      rows.push([q.subject, q.grade, q.semester, q.unitName, (q.kp || []).join('/'), q.difficulty, TYPE_LABEL[q.type] || q.type,
        String(q.stem).replace(/\n/g, ' '), answerText(q), q.analysis || '',
        q.variant ? String(q.variant.stem).replace(/\n/g, ' ') : '', q.variant ? answerText(q.variant) : '', x.rec.count]);
    });
    var csv = '\ufeff' + rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = '错题本_' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }

  /* ---------------- 题目反馈 ---------------- */
  function fbPending() {
    return Object.keys(state.feedback).filter(function (id) { return !state.feedback[id].done; }).length;
  }
  function openReportPanel(q) {
    var rec = state.feedback[q.id] || { types: [], note: '' };
    var sel = (rec.types || []).slice();
    $('#fbTypes').innerHTML = FB_TYPES.map(function (t) {
      return '<label class="chip' + (sel.indexOf(t) >= 0 ? ' on' : '') + '" data-t="' + esc(t) + '">' + esc(t) + '</label>';
    }).join('');
    $$('#fbTypes .chip').forEach(function (c) {
      c.addEventListener('click', function () { c.classList.toggle('on'); });
    });
    $('#fbNote').value = rec.note || '';
    $('#fbPanel').dataset.qid = q.id;
    $('#fbPanel').style.display = '';
  }
  function closeReportPanel() {
    $('#fbPanel').style.display = 'none';
    $('#fbPanel').dataset.qid = '';
  }
  function saveReport() {
    var qid = $('#fbPanel').dataset.qid;
    if (!qid) return;
    var types = $$('#fbTypes .chip.on').map(function (c) { return c.dataset.t; });
    var note = $('#fbNote').value.trim();
    if (!types.length && !note) { alert('请至少选一个问题类型，或写一句备注。'); return; }
    var old = state.feedback[qid];
    state.feedback[qid] = { types: types, note: note, at: now(), done: old ? !!old.done : false };
    saveState(); closeReportPanel(); updateBadge(); renderQuestion();
  }
  function renderFeedbackPage() {
    if (!$('#fSubject').options.length) {
      var subs = Object.keys(KB_CATALOG);
      $('#fSubject').innerHTML = '<option value="all">全部学科</option>' + subs.map(function (s) { return '<option>' + s + '</option>'; }).join('');
      $('#fType').innerHTML = '<option value="all">全部类型</option>' + FB_TYPES.map(function (t) { return '<option>' + t + '</option>'; }).join('');
      ['fSubject', 'fType', 'fStatus'].forEach(function (id) {
        $('#' + id).addEventListener('change', renderFeedbackPage);
      });
    }
    var fs = $('#fSubject').value, ft = $('#fType').value, fst = $('#fStatus').value;
    var all = Object.keys(state.feedback).map(function (id) {
      return { id: id, rec: state.feedback[id], q: BY_ID[id] };
    }).filter(function (x) { return x.q; });
    var list = all.filter(function (x) {
      if (fs !== 'all' && x.q.subject !== fs) return false;
      if (ft !== 'all' && (x.rec.types || []).indexOf(ft) < 0) return false;
      if (fst === 'pending' && x.rec.done) return false;
      if (fst === 'done' && !x.rec.done) return false;
      return true;
    }).sort(function (a, b) { return (b.rec.at || 0) - (a.rec.at || 0); });
    var pending = all.filter(function (x) { return !x.rec.done; }).length;
    $('#fbCount').textContent = '共 ' + all.length + ' 条 · 待处理 ' + pending + ' 条';
    $('#fSummary').textContent = '上次交给大人：' + (state.tidy.lastAt ? new Date(state.tidy.lastAt).toLocaleDateString('zh-CN') : '还没有');
    $('#fbList').innerHTML = list.length ? list.map(function (x) {
      var q = x.q;
      return '<div class="fbitem' + (x.rec.done ? ' done' : '') + '">' +
        '<div class="reshead"><span class="idx">' + q.id + ' · ' + q.subject + ' ' + q.grade + '年级' + (q.semester === 1 ? '上' : '下') + '册 · ' + esc(q.unitName) + '</span>' +
        '<span class="' + (x.rec.done ? 'stat-ok' : 'stat-bad') + '">' + (x.rec.done ? '已处理' : '待处理') + '</span></div>' +
        '<div class="fbstem">' + esc(q.stem) + '</div>' +
        '<div class="fbtypes-line">类型：' + ((x.rec.types || []).join('、') || '未标注') + '</div>' +
        (x.rec.note ? '<div class="fbnote">备注：' + esc(x.rec.note) + '</div>' : '') +
        '<div class="hint">' + new Date(x.rec.at).toLocaleString('zh-CN') + '</div>' +
        '<div class="actions" style="margin-top:9px">' +
        '<button class="mini" data-done="' + q.id + '">' + (x.rec.done ? '标回待处理' : '标记已处理') + '</button>' +
        '<button class="mini" data-del="' + q.id + '">删除这条</button>' +
        '</div></div>';
    }).join('') : '<div class="fb-empty">这里还没有标记过的问题。<br>做题时遇到别扭的题，点「⚠ 这题有问题」记一笔。</div>';
    $$('#fbList [data-done]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.dataset.done;
        state.feedback[id].done = !state.feedback[id].done;
        saveState(); updateBadge(); renderFeedbackPage();
      });
    });
    $$('#fbList [data-del]').forEach(function (b) {
      b.addEventListener('click', function () {
        delete state.feedback[b.dataset.del];
        saveState(); updateBadge(); renderFeedbackPage();
      });
    });
  }
  function feedbackIds() {
    return Object.keys(state.feedback).filter(function (id) { return BY_ID[id]; });
  }
  function feedbackMdText() {
    var ids = feedbackIds();
    var L = [];
    L.push('# 题目反馈清单');
    L.push('');
    L.push('- 导出时间：' + new Date().toLocaleString('zh-CN'));
    L.push('- 题目数：' + ids.length);
    L.push('');
    L.push('---');
    L.push('');
    ids.forEach(function (id) {
      var q = BY_ID[id], r = state.feedback[id];
      L.push('## ' + id);
      L.push('');
      L.push('- 学科：' + q.subject + ' ' + q.grade + '年级' + (q.semester === 1 ? '上' : '下') + '册 · ' + q.unitName);
      L.push('- 知识点：' + (q.kp || []).join(' / '));
      L.push('- 类型：' + (r.types || []).join('、'));
      L.push('- 备注：' + (r.note || ''));
      L.push('- 反馈时间：' + new Date(r.at).toLocaleString('zh-CN'));
      L.push('- 题干：' + String(q.stem).replace(/\n/g, ' '));
      L.push('');
    });
    return L.join('\n');
  }
  function feedbackCsvText() {
    var ids = feedbackIds();
    var rows = [['题号', '学科', '年级', '学期', '单元', '知识点', '问题类型', '备注', '反馈时间', '状态', '题干', '当前答案']];
    ids.forEach(function (id) {
      var q = BY_ID[id], r = state.feedback[id];
      rows.push([id, q.subject, q.grade, q.semester, q.unitName, (q.kp || []).join('/'),
        (r.types || []).join('、'), r.note || '', new Date(r.at).toLocaleString('zh-CN'),
        r.done ? '已处理' : '待处理', String(q.stem).replace(/\n/g, ' '),
        Array.isArray(q.answer) ? q.answer.join(' / ') : q.answer]);
    });
    return '\ufeff' + rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n');
  }
  /* 导出后无论下载是否成功，都视为"本轮整理完成"，横幅随之消退 */
  function afterExport() {
    markTidyDone();
    renderFeedbackPage();
  }
  function exportFeedbackMd() {
    if (!feedbackIds().length) { alert('还没有标记过任何问题。'); return; }
    var text = feedbackMdText();
    var ok = download(text, '反馈清单_' + dateStr() + '.md', 'text/markdown;charset=utf-8');
    afterExport();
    if (!ok) showCopyBox(text, '浏览器没让下载。下面是清单全文，全选复制下来，交给大人就可以啦。');
  }
  function exportFeedbackCsv() {
    if (!feedbackIds().length) { alert('还没有标记过任何问题。'); return; }
    var text = feedbackCsvText();
    var ok = download(text, '反馈清单_' + dateStr() + '.csv', 'text/csv;charset=utf-8');
    afterExport();
    if (!ok) showCopyBox(text, '浏览器没让下载。下面是表格全文，全选复制下来，交给大人就可以啦。');
  }
  function showCopyBox(text, msg) {
    var box = $('#fbCopyBox');
    if (!box) return;
    box.value = text;
    box.hidden = false;
    box.focus();
    box.select();
    var hint = $('#fbExportHint');
    if (hint) hint.textContent = msg;
  }
  function copyFeedbackMd() {
    if (!feedbackIds().length) { alert('还没有标记过任何问题。'); return; }
    var text = feedbackMdText();
    var box = $('#fbCopyBox');
    box.value = text; box.hidden = false; box.focus(); box.select();
    var done = false;
    try { done = document.execCommand('copy'); } catch (e) { done = false; }
    if (!done && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { afterExport(); }, function () {});
    } else {
      afterExport();
    }
    var hint = $('#fbExportHint');
    if (hint) hint.textContent = done ? '已复制到剪贴板，交给大人就可以啦。' : '已选中清单全文，请按 Ctrl+C 复制，再交给大人。';
  }
  /* ---------------- 一键落地：把反馈直接存进题库目录 ----------------
   * 三级兜底，从省事到保底：
   *   1) 本地服务 POST  →  直接写进题库的 inbox/，最省事
   *   2) 选文件夹写     →  服务没起时用（需要浏览器支持，且页面要在安全上下文里）
   *   3) 复制清单文字   →  都不行时的最后保底，至少内容不丢
   * 注意：三级都只是「把内容送出去」，不改动任何题目。
   */
  var LAND = { base: null, checked: false, busy: false };

  function landBases() {
    var out = [];
    // 页面本身就跑在本地服务上时，直接用当前地址
    if (/^https?:$/.test(location.protocol)) out.push(location.origin);
    // 直接双击打开（file://）时，挨个试常见的本地服务端口
    ['http://127.0.0.1:8787', 'http://127.0.0.1:8788', 'http://localhost:8787'].forEach(function (b) {
      if (out.indexOf(b) < 0) out.push(b);
    });
    return out;
  }
  function fetchWithTimeout(url, opts, ms) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms);
    var opt2 = opts || {};
    if (ctl) opt2.signal = ctl.signal;
    return fetch(url, opt2).then(function (r) {
      clearTimeout(timer);
      return r;
    }, function (e) {
      clearTimeout(timer);
      throw e;
    });
  }
  /** 探一探本地服务在不在（在不在都很快返回，最多等 1.2 秒一个） */
  function probeService() {
    if (LAND.base) return Promise.resolve(LAND.base);
    var bases = landBases();
    function tryAt(i) {
      if (i >= bases.length) { LAND.checked = true; return Promise.resolve(null); }
      return fetchWithTimeout(bases[i] + '/api/ping', {}, 1200).then(function (r) {
        if (!r.ok) throw new Error('bad status');
        return r.json();
      }).then(function (j) {
        if (j && j.ok && j.service === 'kb-local') { LAND.base = bases[i]; LAND.checked = true; return bases[i]; }
        throw new Error('not kb service');
      }).catch(function () { return tryAt(i + 1); });
    }
    return tryAt(0);
  }
  function feedbackPayload() {
    return {
      items: feedbackIds().map(function (id) {
        var q = BY_ID[id], r = state.feedback[id];
        return {
          id: id,
          meta: q.subject + ' ' + q.grade + '年级' + (q.semester === 1 ? '上' : '下') + '册 · ' + q.unitName,
          kp: (q.kp || []).join(' / '),
          types: r.types || [],
          note: r.note || '',
          at: new Date(r.at).toLocaleString('zh-CN'),
          stem: String(q.stem).replace(/\n/g, ' ')
        };
      })
    };
  }
  function setLandHint(msg) {
    var el = $('#fbLandHint');
    if (el) el.textContent = msg;
  }
  /** 落地成功：算作「这一轮交给大人了」，横幅随之消退 */
  function afterLanded(msg) {
    afterExport();
    setLandHint(msg);
  }
  /** 给一个 promise 加超时：超时后按 fallback 走，不让界面一直卡着 */
  function withTimeout(promise, ms, fallbackValue) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        resolve(fallbackValue);
      }, ms);
      promise.then(function (v) {
        if (settled) return;
        settled = true; clearTimeout(timer); resolve(v);
      }, function () {
        if (settled) return;
        settled = true; clearTimeout(timer); resolve(fallbackValue);
      });
    });
  }
  /** 第 2 级：让用户选一个文件夹，把清单写进去 */
  function landToDirectory(text) {
    if (!window.showDirectoryPicker) return Promise.resolve(false);
    return window.showDirectoryPicker({ mode: 'readwrite' }).then(function (dir) {
      // 优先写进题库根目录下的 inbox/，没有就写用户选的那个目录本身
      return dir.getDirectoryHandle('inbox', { create: true }).catch(function () { return dir; })
        .then(function (target) {
          return target.getFileHandle('反馈清单_' + dateStr() + '.md', { create: true })
            .then(function (fh) { return fh.createWritable(); })
            .then(function (w) {
              return w.write(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
                .then(function () { return w.close(); });
            });
        });
    }).then(function () { return true; }, function () { return false; });
  }
  /** 一键落地主流程 */
  function landFeedback() {
    if (LAND.busy) return;
    if (!feedbackIds().length) { alert('还没有标记过任何问题。'); return; }
    LAND.busy = true;
    var btn = $('#btnFbLand');
    if (btn) btn.disabled = true;
    var text = feedbackMdText();
    setLandHint('正在存下……');

    probeService().then(function (base) {
      if (!base) {
        setLandHint('没找到本地服务，改用选文件夹的方式……');
        return withTimeout(landToDirectory(text), 25000, false).then(function (ok) {
          if (ok) { afterLanded('已存到题库文件夹的 inbox/ 里了。'); return true; }
          showCopyBox(text, '没能直接写进文件。下面是清单全文，全选复制下来，交给大人就可以啦。');
          return false;
        });
      }
      return fetchWithTimeout(base + '/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(feedbackPayload())
      }, 8000).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (j) {
        if (!j || !j.ok) throw new Error((j && j.error) || '保存失败');
        afterLanded('已存到题库的 ' + j.file + ' 里了。');
        return true;
      }).catch(function () {
        setLandHint('本地服务没接上，改用选文件夹的方式……');
        return withTimeout(landToDirectory(text), 25000, false).then(function (ok) {
          if (ok) { afterLanded('已存到题库文件夹的 inbox/ 里了。'); return true; }
          showCopyBox(text, '没能直接写进文件。下面是清单全文，全选复制下来，交给大人就可以啦。');
          return false;
        });
      });
    }).catch(function () {
      showCopyBox(text, '没能直接写进文件。下面是清单全文，全选复制下来，交给大人就可以啦。');
    }).then(function () {
      LAND.busy = false;
      if (btn) btn.disabled = false;
    });
  }
  /** 页面打开时探一下服务，好让按钮显示得「准」 */
  function probeOnBoot() {
    probeService().then(function (base) {
      var btn = $('#btnFbLand');
      var canPick = !!window.showDirectoryPicker;
      if (base) {
        setLandHint('已连上本地服务，可以一键存进题库文件夹。');
        if (btn) btn.textContent = '一键存到题库文件夹';
      } else if (canPick) {
        setLandHint('没连上本地服务。点这个按钮会让你选个文件夹来存；也可以用下面的「导出问题清单」。');
        if (btn) btn.textContent = '一键存下（选文件夹）';
      } else {
        setLandHint('没连上本地服务，这个浏览器也不支持直接选文件夹。点这个按钮会把清单全文选出来，复制给大人就行。');
        if (btn) btn.textContent = '一键存下（复制文字）';
      }
    });
  }

  function exportLearningRecord() {
    var payload = {
      exportedAt: new Date().toISOString(),
      done: state.done,
      wrong: state.wrong,
      feedback: state.feedback
    };
    download(JSON.stringify(payload, null, 2), '学习记录_' + dateStr() + '.json', 'application/json');
  }

  /* ---------------- 整理周期：一个单元 / 一周 ---------------- */
  function completedUnits() {
    var set = {};
    Object.keys(state.done).forEach(function (id) {
      var q = BY_ID[id];
      if (q && (state.done[id].r || 0) > 0) set[q.unitId] = 1;
    });
    return Object.keys(set);
  }
  function tidyStatus() {
    var seen = state.tidy.seenUnits || [];
    var units = completedUnits().filter(function (u) { return seen.indexOf(u) < 0; });
    var days = state.tidy.lastAt ? (now() - state.tidy.lastAt) / 86400000 : 999;
    var snoozed = state.tidy.snoozeUntil && now() < state.tidy.snoozeUntil;
    return {
      newUnits: units.length,
      days: days,
      snoozed: snoozed,
      pending: fbPending(),
      need: !snoozed && fbPending() > 0 && (units.length >= 1 || days >= 7)
    };
  }
  function markTidyDone() {
    state.tidy.lastAt = now();
    state.tidy.seenUnits = completedUnits();
    state.tidy.snoozeUntil = 0;
    saveState();
    renderTidyBanner();
  }
  function renderTidyBanner() {
    var st = tidyStatus();
    var b = $('#tidyBanner');
    if (!st.need) { b.style.display = 'none'; return; }
    var why = [];
    if (st.newUnits >= 1) why.push('又学完了 ' + st.newUnits + ' 个新单元');
    if (st.days >= 7) why.push('距离上次整理已经 ' + Math.floor(st.days) + ' 天了');
    $('#tidyText').textContent = why.join('，') + '，还记下了 ' + st.pending + ' 道有问题的题。可以导出清单，交给大人一起改好。';
    b.style.display = '';
  }

  /* ---------------- 统计 ---------------- */
  function renderStats() {
    var subs = Object.keys(KB_CATALOG);
    if (!$('#sSubject').options.length) {
      $('#sSubject').innerHTML = '<option value="all">全部学科</option>' + subs.map(function (s) { return '<option>' + s + '</option>'; }).join('');
      $('#sGrade').innerHTML = '<option value="all">全部年级</option>' + [1, 2, 3, 4, 5, 6].map(function (g) { return '<option value="' + g + '">' + g + '年级</option>'; }).join('');
      $('#sSubject').addEventListener('change', renderStats);
      $('#sGrade').addEventListener('change', renderStats);
    }
    var fs = $('#sSubject').value, fg = $('#sGrade').value;
    var map = {};
    Object.keys(state.done).forEach(function (id) {
      var q = BY_ID[id]; if (!q) return;
      if (fs !== 'all' && q.subject !== fs) return;
      if (fg !== 'all' && String(q.grade) !== fg) return;
      var k = q.subject + '|' + q.grade + '|' + (q.kp || [])[0];
      var m = map[k] || (map[k] = { r: 0, w: 0, label: q.subject + ' ' + q.grade + '年级 · ' + (q.kp || [])[0] });
      m.r += state.done[id].r; m.w += state.done[id].w;
    });
    var totR = 0, totW = 0, rows = Object.keys(map).map(function (k) { totR += map[k].r; totW += map[k].w; return map[k]; })
      .sort(function (a, b) {
        var aa = (a.r + a.w) ? a.r / (a.r + a.w) : 1, bb = (b.r + b.w) ? b.r / (b.r + b.w) : 1;
        if (aa !== bb) return aa - bb;              // 正确率低的排在前面（薄弱知识点优先）
        return (b.r + b.w) - (a.r + a.w);
      });
    var shown = rows.slice(0, 60);
    var overall = (totR + totW) ? (totR / (totR + totW) * 100).toFixed(1) : '0.0';
    $('#statsOverview').innerHTML = '<div class="scorebox">' +
      card('累计答题', (totR + totW) + ' 题', '历史记录') +
      card('累计正确', totR + ' 题', '完全正确') +
      card('总体正确率', overall + '%', '全部记录') +
      card('待巩固错题', wrongList().filter(function (x) { return !x.rec.mastered; }).length + ' 条', '错题本') +
      '</div>';
    $('#statsKp').innerHTML = rows.length ? '<h3 style="font-size:15px;margin:6px 0">按知识点掌握情况（正确率从低到高，薄弱项优先）</h3><table class="kptable"><thead><tr><th>知识点</th><th>题次</th><th>正确率</th><th>掌握度</th></tr></thead><tbody>' +
      shown.map(function (m) {
        var tot = m.r + m.w, acc = m.r / tot * 100;
        return '<tr><td>' + esc(m.label) + '</td><td>' + tot + '</td><td>' + acc.toFixed(1) + '%</td>' +
          '<td><div class="barcell"><div class="minibar"><i style="width:' + acc.toFixed(0) + '%"></i></div></div></td></tr>';
      }).join('') + '</tbody></table>' + (rows.length > shown.length ? '<p class="hint">共 ' + rows.length + ' 个知识点，此处显示正确率最低的 ' + shown.length + ' 个。</p>' : '')
      : '<p class="hint">还没有练习记录，先去做一组题吧。</p>';
  }

  /* ---------------- 事件绑定 ---------------- */
  function bindEvents() {
    $$('.tab').forEach(function (t) {
      t.addEventListener('click', function () { show(t.dataset.view); });
    });
    $('#btnResume').addEventListener('click', function () {
      if (!session || session.submitted) { show('practice'); return; }
      show('quiz'); renderQuestion(); startTimer();
    });
    $('#btnNext').addEventListener('click', async function () {
      if (session.idx === session.list.length - 1) { if (await askConfirm('已经到最后一道题，现在交卷并查看结果吗？', '交卷')) submitQuiz(); }
      else { session.idx++; saveSession(); renderQuestion(); }
    });
    $('#btnPrev').addEventListener('click', function () { if (session.idx > 0) { session.idx--; saveSession(); renderQuestion(); } });
    $('#btnSkip').addEventListener('click', async function () {
      if (session.idx === session.list.length - 1) { if (await askConfirm('已经到最后一道题，现在交卷并查看结果吗？', '交卷')) submitQuiz(); }
      else { session.idx++; saveSession(); renderQuestion(); }
    });
    $('#btnSubmit').addEventListener('click', async function () { if (await askConfirm('确定交卷吗？交卷后将显示成绩、解析和变式题。', '交卷')) submitQuiz(); });
    $('#btnExit').addEventListener('click', async function () { if (await askConfirm('退出练习？做错的题会保留在错题本中。', '退出')) { stopTimer(); session = null; saveSession(); show('practice'); } });
    $('#btnFav').addEventListener('click', function () {
      var q = curQ(), i = state.fav.indexOf(q.id);
      if (i >= 0) state.fav.splice(i, 1); else state.fav.push(q.id);
      saveState(); $('#btnFav').textContent = state.fav.indexOf(q.id) >= 0 ? '★ 已收藏' : '☆ 收藏';
    });
    $('#btnReport').addEventListener('click', function () {
      var q = curQ();
      if (!q) return;
      if ($('#fbPanel').dataset.qid === q.id && $('#fbPanel').style.display !== 'none') closeReportPanel();
      else openReportPanel(q);
    });
    $('#btnFbSave').addEventListener('click', saveReport);
    $('#btnFbCancel').addEventListener('click', closeReportPanel);
    $('#btnFbExportMd').addEventListener('click', exportFeedbackMd);
    $('#btnFbExportCsv').addEventListener('click', exportFeedbackCsv);
    $('#btnFbCopyMd').addEventListener('click', copyFeedbackMd);
    $('#btnFbLand').addEventListener('click', landFeedback);
    $('#btnFbClearDone').addEventListener('click', function () {
      Object.keys(state.feedback).forEach(function (k) { if (state.feedback[k].done) delete state.feedback[k]; });
      saveState(); updateBadge(); renderFeedbackPage();
    });
    $('#btnExportRecord').addEventListener('click', exportLearningRecord);
    $('#btnTidyGo').addEventListener('click', function () { show('feedback'); });
    $('#btnTidyLater').addEventListener('click', function () {
      state.tidy.snoozeUntil = now() + 3 * 86400000;
      saveState(); renderTidyBanner();
    });
    $('#btnVersionOk').addEventListener('click', function () {
      if (window.KB_VERSION) state.seenVersion = window.KB_VERSION.version;
      saveState(); $('#versionBanner').style.display = 'none';
    });
    $('#btnBackSetup').addEventListener('click', function () { show('practice'); });
    $('#btnRetryWrong').addEventListener('click', function () {
      var ids = session.list.filter(function (id) { return session.graded[id] !== true && session.graded[id] !== 'partial'; });
      if (!ids.length) { alert('本次练习全部答对，太棒了！'); return; }
      session.list = ids; session.idx = 0; session.answers = {}; session.graded = {}; session.counted = {}; session.startTs = now(); session.submitted = false;
      saveSession(); show('quiz'); renderQuestion(); startTimer();
    });
    $('#btnWrongPractice').addEventListener('click', function () {
      var ids = wrongList().filter(function (x) { return !x.rec.mastered; }).map(function (x) { return x.id; });
      if (!ids.length) { alert('错题本里没有待巩固的题。'); return; }
      session = {
        list: ids, idx: 0, answers: {}, graded: {}, counted: {}, startTs: now(), elapsed: 0, submitted: false,
        config: { subject: '错题重练', grade: 0, sem: 0, feedback: true, scope: 'wrong' }
      };
      saveSession(); show('quiz'); renderQuestion(); startTimer();
    });
    $('#btnExport').addEventListener('click', exportWrongCSV);
    $('#btnClearMastered').addEventListener('click', function () {
      Object.keys(state.wrong).forEach(function (k) { if (state.wrong[k].mastered) delete state.wrong[k]; });
      saveState(); renderWrong();
    });
  }

  /* ---------------- 启动 ---------------- */
  function checkVersion() {
    var v = window.KB_VERSION || {};
    if (v.version) $('#kbVersion').textContent = v.version;
    if (!v.version || state.seenVersion === v.version) return;
    $('#versionTitle').textContent = '题库已更新到 ' + v.version + '（' + (v.date || '') + '）：' + (v.title || '');
    $('#versionList').innerHTML = (v.changes || []).map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('');
    $('#versionBanner').style.display = '';
  }
  function restoreSession() {
    var saved = load(LS.session, null);
    if (!saved || !saved.list || !saved.list.length) return;
    if (!saved.list.every(function (id) { return BY_ID[id]; })) return;
    session = saved;
    session.graded = session.graded || {};
    session.answers = session.answers || {};
    session.counted = session.counted || {};
    if (!session.submitted) { show('quiz'); renderQuestion(); startTimer(); }
  }
  function boot() {
    initSetup(); bindEvents(); updateBadge(); checkVersion(); renderTidyBanner(); loadBank(); probeOnBoot();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
