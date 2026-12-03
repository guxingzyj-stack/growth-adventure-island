/* 弹层（该做练习了）的界面逻辑
 *
 * 两个地方共用这一份，避免两处逻辑走样：
 *   tv.html    —— 电脑上的电视端原型（整屏页面，弹层盖在上面）
 *   gate.html  —— 真机上的全屏悬浮窗（安卓 WebView 加载，里面只有弹层）
 *
 * 这一层只管「弹出来 → 作答 → 判定 → 放行/重做」，
 * 不管计时、不管存储、不管单实例锁，那些在 tv-ui.js / 安卓侧。
 *
 * 用法：
 *   window.KBGate.mount({
 *     getState: function () { return state; },
 *     getBank:  function () { return bank; },
 *     onFinish: function (rec) { ... },   // 这一批做完了
 *     onOpen:   function () { ... }        // 弹层打开
 *   });
 */
(function () {
  'use strict';

  var C = window.KBTVCore;
  var LETTERS = C.LETTERS;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var env = {};
  var task = null;          /* 当前这批题 */
  var phase = 'answer';     /* answer 作答中 → result 已判定 */
  var picked = [];          /* 当前题的选中项 */
  var lastResult = null;    /* 上一次判定的结果（用于渲染讲解） */

  function state() { return env.getState ? env.getState() : null; }
  function bank() { return env.getBank ? env.getBank() : { QUESTIONS: [], BY_ID: {} }; }
  function question(id) { return task.questionSnapshot && task.questionSnapshot[id] || bank().BY_ID[id]; }

  /* ---------------- 渲染 ---------------- */
  function renderGate() {
    if (!task) return;
    var s = state();
    if (!s) return;
    var st = C.taskStats(s, task);
    var totalCount = task.questionIds.length || 1;
    var doneCount = phase === 'result' && !(lastResult && lastResult.needRetry)
      ? Math.min(totalCount, task.idx + 1)
      : Math.min(totalCount, task.idx);
    var progressBar = $('#gateProgressFill');
    if (progressBar) progressBar.style.width = Math.round((doneCount * 100) / totalCount) + '%';
    $('#gateProg').textContent = (state().childName ? state().childName + ' · ' : '') + '第 ' + (task.idx + 1) + ' 题 / 共 ' + task.questionIds.length + ' 题';
    var qid = task.questionIds[task.idx];
    var q = question(qid);
    if (!q) return;
    /* 右边只留一行「什么题」：科目 · 年级册 · 单元。
       原来这里还有知识点和难度星星——对三年级孩子是纯噪音，
       家长想看统计去家长端看就行，孩子这边要的是「干净」。 */
    $('#gateMeta').textContent = q.subject + ' · ' + q.grade + '年级' + (q.semester === 1 ? '上' : '下') + '册'
      + '';
    $('#gateStem').textContent = q.stem;
    var diagram=document.getElementById('gateDiagram');if(!diagram){diagram=document.createElement('div');diagram.id='gateDiagram';$('#gateStem').parentNode.insertBefore(diagram,$('#gateStem').nextSibling);}diagram.innerHTML=window.KBChildQuestion?KBChildQuestion.visual(q):'';
    if(window.KBChildQuestion)KBChildQuestion.fit($('#gateOpts'),q);
    var rotationNote=document.getElementById('practiceRotationNote');if(!rotationNote){rotationNote=document.createElement('p');rotationNote.id='practiceRotationNote';rotationNote.className='gate-note';$('#gateStem').parentNode.insertBefore(rotationNote,$('#gateStem'));}rotationNote.textContent=task.selectionNotice||'';rotationNote.hidden=task.idx!==0||!task.selectionNotice;
    document.body.classList.toggle('short-question', q.stem.length <= 45);

    var optsEl = $('#gateOpts');
    var actEl = $('#gateActions');
    var noteEl = $('#gateNote');

    if (phase === 'result') {
      optsEl.innerHTML = (q.type==='choice'||q.type==='multi')&&window.KBChildQuestion?KBChildQuestion.options(q,picked,lastResult,'data-opt',false,lastResult.ok):'';
      noteEl.className = 'gate-note show ' + (lastResult && lastResult.ok ? 'ok' : 'bad');
      var html = '';
      if (lastResult.partial) {
        html += '<div class="gn-title">答对了一部分</div>';
        html += '<div>记住正确做法，下次就能全对啦。</div>';
      } else if (lastResult.ok) {
        html += '<div class="gn-title">答对了，真棒！已完成 ' + Math.min(task.questionIds.length, task.idx + 1) + ' / ' + task.questionIds.length + ' 题</div>';
      } else {
        html += '<div class="gn-title">' + (lastResult.explained ? '这部分再巩固一下' : '再想一想') + '</div>';
        html += '<div>' + C.esc(q.tip||'先读清题目中的条件，再检查你的选择。') + '</div>';
        if (!lastResult.explained) html += '<div>这道题还没做对，再试一次吧。</div>';
      }
      if(lastResult.ok){html+=window.KBChildQuestion?KBChildQuestion.details(q.analysis):C.esc(q.analysis||'');}else{html+='<button class="gbtn" data-focus id="gateExplain" aria-expanded="false">查看解析</button><div id="gateExplanation" hidden>正确答案：'+C.esc(C.answerText(q))+(window.KBChildQuestion?KBChildQuestion.details(q.analysis):'')+'</div>';}
      /* 做错过就要补一道新题——告诉孩子为什么题变多了 */
      if (lastResult.extra) {
        html += '<div style="margin-top:10px"><b>这道题刚才做错了，所以多加一道题。</b>'
          + '要把这一批<b>全部做完</b>才算过关哦。</div>';
      }
      noteEl.innerHTML = html;

      var nextLabel = lastResult.needRetry ? '再试一次' : (task.idx >= task.questionIds.length - 1 ? '完成' : '下一题');
      actEl.innerHTML = '<button class="gbtn primary" data-focus data-act="' + (lastResult.needRetry ? 'retry' : 'next') + '">' + nextLabel + '</button>';
    } else {
      noteEl.className = 'gate-note';
      noteEl.innerHTML = '';
      if (q.type === 'choice' || q.type === 'multi') {
        optsEl.innerHTML = KBChildQuestion.options(q,picked,null,'data-opt',false);
        actEl.innerHTML = q.type === 'multi'
          ? '<button class="gbtn primary" data-focus data-act="submit"'+(!picked.length?' disabled':'')+'>提交答案</button>'
          : '';
      } else {
        optsEl.innerHTML = '<div class="gate-hint">对照答案，自己判断一下：</div>'
          + '<div class="gate-ans">' + C.esc(C.answerText(q)) + '</div>';
        actEl.innerHTML = [['right', '完全正确'], ['partial', '部分正确'], ['wrong', '不正确']].map(function (p) {
          return '<button class="gbtn" data-focus data-self="' + p[0] + '">' + p[1] + '</button>';
        }).join('');
      }
    }
    if(phase==='answer')actEl.innerHTML+='<button class="gbtn" data-focus id="gateUnknown">给一点提示</button>';
    var footEl = $('#gateFoot');
    if (footEl) {
      footEl.textContent = phase === 'result'
        ? (lastResult && lastResult.needRetry ? '按确认键再试一次' : (task.idx >= task.questionIds.length - 1 ? '按确认键完成本轮' : '按确认键继续下一题'))
        : q.type === 'multi'
          ? '方向键勾选多个选项 · 移到底部确认提交'
          : (q.type === 'choice' ? '方向键选择答案 · 确认键作答' : '对照答案后 · 方向键选择完成情况');
    }
    bindGate();
    if (window.KBTutor) window.KBTutor.update(q, s, phase === 'result');else if(window.KBQuestionReading)KBQuestionReading.update(q,s,document.getElementById('gateActions'),phase==='result');
    focusFirst();
  }

  function bindGate() {
    var unknown=$('#gateUnknown');if(unknown)unknown.onclick=function(){var n=$('#gateNote');n.className='gate-note show';n.textContent=question(task.questionIds[task.idx]).tip||'先读清题目，找出已知条件；也可以问星芽。';};
    var explain=$('#gateExplain');if(explain)explain.onclick=function(){var box=$('#gateExplanation');box.hidden=!box.hidden;explain.setAttribute('aria-expanded',String(!box.hidden));explain.textContent=box.hidden?'查看解析':'收起解析';var q=question(task.questionIds[task.idx]);$('#gateOpts').innerHTML=KBChildQuestion.options(q,picked,lastResult,'data-opt',false,!box.hidden);box.scrollIntoView({block:'nearest'});};

    $$('#gateOpts [data-opt]').forEach(function (b) {
      b.addEventListener('click', function () { onOption(b.dataset.opt); });
    });
    $$('#gateActions [data-self]').forEach(function (b) {
      b.addEventListener('click', function () { onSelf(b.dataset.self); });
    });
    $$('#gateActions [data-act]').forEach(function (b) {
      b.addEventListener('click', function () { onAction(b.dataset.act); });
    });
  }

  function focusables() {
    if(window.KBTutor&&window.KBTutor.isOpen())return window.KBTutor.focusables();
    return $$('#gate [data-focus]').filter(function(el){return !el.hidden&&!el.disabled&&!el.closest('[hidden]')&&!el.closest('.tutor-panel');});
  }
  function focusFirst() {
    var list = focusables(),next=phase==='result'?$('#gateActions [data-act]'):null;
    if(next)next.focus();else if(list.length)list[0].focus();
  }
  function moveFocus(delta) {
    var list = focusables();
    if (!list.length) return;
    var i = list.indexOf(document.activeElement);
    i = i < 0 ? 0 : (i + delta + list.length) % list.length;
    list[i].focus();
  }

  /* ---------------- 答题交互 ---------------- */
  function onOption(key) {
    var s = state();
    var q = question(task.questionIds[task.idx]);
    if (q.type === 'multi') {
      var i = picked.indexOf(key);
      if (i >= 0) picked.splice(i, 1); else picked.push(key);
      renderGate();
      /* 多选切换后重新聚焦到同一个选项 */
      var again = $('#gateOpts [data-opt="' + key + '"]');
      if (again) again.focus();
    } else {
      picked = [key];
      submit();
    }
  }
  function onSelf(v) { picked = [v]; submit(); }

  function onAction(act) {
    if (act === 'submit') { if(picked.length)submit(); return; }
    if (act === 'retry') {
      phase = 'answer';
      picked = [];
      lastResult = null;
      renderGate();
      return;
    }
    if (act === 'next') {
      task.idx++;
      if (task.idx >= task.questionIds.length) { finishBatch(); return; }
      C.save(state()); // 下一题索引即时落盘，恢复时不重复已通过的题。
      phase = 'answer';
      picked = [];
      lastResult = null;
      renderGate();
    }
  }

  function submit() {
    var s = state();
    var qid = task.questionIds[task.idx];
    var r = C.submitAnswer(s, bank(), task, qid, picked, C.nowOf(s));
    C.save(s);
    lastResult = {
      ok: r.correct,
      partial: r.right === 'partial',
      needRetry: !!r.needRetry,
      explained: !!r.explained,
      extra: !!r.extra
    };
    phase = 'result';
    renderGate();
  }

  function finishBatch() {
    if(window.KBTutor)window.KBTutor.close();
    var s = state();
    C.finishTask(s, C.nowOf(s));
    C.save(s);
    var rec = C.dailyRec(s, C.nowOf(s));
    task = null;
    phase = 'answer';
    picked = [];
    lastResult = null;
    $('#gate').hidden = true;
    if(window.KBQuestionReading)KBQuestionReading.clear();
    if (env.onFinish) env.onFinish(rec);
  }

  /* ---------------- 整屏提示（出题中 / 做完一句话） ----------------
   *
   * 真机上弹层页是「整屏就是弹层」，但有两段时间屏幕上并没有题目：
   *   ① 刚打开，正在把题库读进来（电视上要几秒）
   *   ② 刚做完，弹层已经收起，要让孩子看到「今天做了几题」
   * 这两段都靠这个整屏提示块，元素不存在时（比如电脑上的 tv.html）自动跳过。
   */
  function loadingEl() { return document.getElementById('gateLoading'); }

  function hideLoading() {
    var l = loadingEl();
    if (l) l.hidden = true;
  }

  /** 整屏提示。spinner=false 时不转圈（用来显示「做完了」这种静态消息） */
  function setLoading(title, sub, spinner) {
    var l = loadingEl();
    if (!l) return;
    var t = l.querySelector('.gl-title');
    var s = l.querySelector('.gl-sub');
    var sp = l.querySelector('.gl-spin');
    if (t && title) t.textContent = title;
    if (s) s.textContent = sub || '';
    if (sp) sp.style.display = (spinner === false) ? 'none' : '';
    l.hidden = false;
  }

  /* ---------------- 打开 / 接上 ---------------- */
  /** 新开一批题 */
  function open() {
    var s = state();
    var t = C.buildTask(s, bank(), C.nowOf(s));
    if (!t) {
      if (env.onEmpty) env.onEmpty();
      return false;
    }
    C.save(s);
    task = t;
    phase = 'answer';
    picked = [];
    lastResult = null;
    $('#gate').hidden = false;
    hideLoading();
    renderGate();
    if (env.onOpen) env.onOpen();
    return true;
  }

  /** 接上没做完的那批题（刷新后 / 进程被杀再拉起时） */
  function restore() {
    var s = state();
    if (!s) return false;
    var p = s.gateState.pending;
    if (!p || !p.questionIds || !p.questionIds.length) return false;
    var usable = p.questionIds.filter(function (id) { return !!bank().BY_ID[id]; });
    if (!usable.length) { s.gateState.pending = null; C.save(s); return false; }
    p.questionIds = usable;
    if (!(p.idx >= 0)) p.idx = 0;
    if (p.idx >= p.questionIds.length) p.idx = p.questionIds.length - 1;
    task = p;
    phase = 'answer';
    picked = [];
    lastResult = null;
    var answered = p.answers && p.answers[p.questionIds[p.idx]];
    if (answered) {
      var correct = answered.right === true || answered.right === 'partial';
      phase = 'result';
      picked = (answered.picked || []).slice();
      lastResult = { ok: correct, partial: answered.right === 'partial',
        needRetry: !correct && !answered.explained, explained: !!answered.explained, extra: false };
    }
    $('#gate').hidden = false;
    hideLoading();
    renderGate();
    if (env.onOpen) env.onOpen();
    return true;
  }

  function hasTask() { return !!task; }
  function isOpen() {
    var g = $('#gate');
    return !!(g && !g.hidden);
  }

  /* ---------------- 键盘（遥控器） ---------------- */
  /* 收到的按键次数——诊断用。
   *
   * 为什么在网页里数，而不是在安卓那边数：
   *   安卓那边只能给 WebView 挂 OnKeyListener，
   *   但 WebView 是个 ViewGroup，它的规则是「先派给有焦点的子 View」——
   *   网页内容自己就把按键吃掉了，外层的监听器**根本不会被调用**。
   *   （真机实测：孩子明明答了题，安卓那边计数还是 0。）
   *   网页里的 keydown 是按键真正到达的地方，在这儿数才准。
   *
   * 这个数字回答的是：「弹层出来了，按键进不进来？」
   * 计数是 0 → 按键压根没进到弹层（焦点/窗口的问题）；
   * 不是 0 → 按键进了页面，遥控器是通的。 */
  var keyCount = 0;

  function reportKey(k) {
    keyCount++;
    try {
      var A = window.KBAndroid;
      if (A && typeof A.notify === 'function') {
        A.notify('key', { count: keyCount, key: String(k) });
      }
    } catch (e) { /* 忽略 */ }
  }

  function onKey(e) {
    var g = $('#gate');
    if (!g || g.hidden) return;
    var k = e.key;
    reportKey(k);
    if(window.KBTutor&&window.KBTutor.isOpen()&&k==='Escape'){e.preventDefault();window.KBTutor.close();return;}
    if(document.activeElement&&document.activeElement.id==='tutorInput'&&k!=='Escape')return;
    if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault();
      if(window.KBChildFocus)window.KBChildFocus.move(focusables(),k);else moveFocus(k === 'ArrowUp' || k === 'ArrowLeft' ? -1 : 1);
    } else if (k === 'Enter' || k === ' ' || k === 'Spacebar') {
      e.preventDefault();
      if (document.activeElement && document.activeElement.dataset) {
        document.activeElement.click();
      }
    } else if (k === 'Escape') {
      e.preventDefault();   /* 故意不响应：弹层不能跳过 */
    }
  }

  function mount(options) {
    env = options || {};
    document.addEventListener('keydown', onKey);
  }

  window.KBGate = {
    mount: mount, open: open, restore: restore,
    hasTask: hasTask, isOpen: isOpen, render: renderGate,
    hideLoading: hideLoading, setLoading: setLoading,
    getTask: function () { return task; },
    // 远程键仍走与实体遥控器相同的页面处理器，不直接修改答案或进度。
    remoteKey: function (key) {
      var names = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', enter: 'Enter' };
      if (!names[key]) return { ok: false };
      var learningScreen=document.getElementById('learningScreen');
      if(learningScreen&&!learningScreen.hidden){document.dispatchEvent(new KeyboardEvent('keydown',{key:names[key],bubbles:true,cancelable:true}));return {ok:true,phase:'learning'};}
      var rewardScreen=document.getElementById('rewardScreen');
      if(rewardScreen&&!rewardScreen.hidden){document.dispatchEvent(new KeyboardEvent('keydown',{key:names[key],bubbles:true,cancelable:true}));return {ok:true,phase:'reward'};}
      if (!isOpen()) return { ok: false };
      if (focusables().indexOf(document.activeElement) < 0) focusFirst();
      onKey({ key: names[key], preventDefault: function () {} });
      var el = document.activeElement;
      return { ok: true, phase: phase, idx: task ? task.idx : -1,
        focus: el && el.dataset ? (el.dataset.opt || el.dataset.act || el.dataset.self || '') : '',
        picked: picked.slice() };
    },
    /* 收到过几个按键（诊断用） */
    keyCount: function () { return keyCount; }
  };
})();
