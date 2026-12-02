/* 电视端界面（孩子用）
 *
 * 模拟「电视在播放内容 + 每隔一段时间弹题」的完整流程。
 * 真实版里这一层会换成 Android 的悬浮窗 + 无障碍服务，但界面部分基本原样搬过去。
 *
 * 分工：
 *   js/tv-ui.js    电视画面 + 计时循环 + 单实例锁（这一份）
 *   js/gate-ui.js  弹层（该做练习了）—— 真机的悬浮窗也用它，所以两边逻辑不走样
 *   js/tv-core.js  规则（配置、判分、出题、存储适配层）
 *
 * 键盘/遥控器操作（在 gate-ui.js 里统一处理）：
 *   ↑ ↓      移动焦点
 *   Enter    确认（单选直接提交；多选切换选中；简答选自评档）
 *   Esc      故意不响应 —— 弹层不能跳过，这是产品的核心
 */
(function () {
  'use strict';

  var C = window.KBTVCore;
  var G = window.KBGate;
  var state = C.load();
  var bank = { QUESTIONS: [], BY_ID: {} };
  var timer = null;         /* 计时循环的句柄（被别的实例接管时要停掉） */

  var $ = function (s) { return document.querySelector(s); };

  /* ---------------- 电视画面 ---------------- */
  function renderWatch() {
    var ts = C.nowOf(state);
    var rec = C.dailyRec(state, ts);
    var intervalSec = state.gate.intervalMinutes * 60;
    var left = Math.max(0, intervalSec - (state.gateState.accumulatedSec || 0));

    $('#tvClock').textContent = C.fmtClock(ts);
    $('#stWatched').textContent = Math.floor((rec.watchedSec || 0) / 60);
    /* 不在生效时段就说清楚，不然孩子会以为「25 分钟后会弹」结果一直没弹 */
    var inWindow = C.inActiveWindow(state, ts);
    if (state.gateState.pending) $('#stNext').textContent = '在做题';
    else if (!inWindow) $('#stNext').textContent = '不在生效时段';
    else $('#stNext').textContent = left > 0 ? C.fmtDuration(left) : '马上到';
    var targetQ = C.dailyRemainingQuestions(state, ts);
    $('#stDone').textContent = (rec.questions || 0) + ' 题';
    $('#stTarget').textContent = '目标 ' + state.gate.dailyMinutes + ' 分钟 · 还可做约 ' + targetQ + ' 题';

    if (state.gateState.pending) $('#tvScreen').style.opacity = '0.25';
    else $('#tvScreen').style.opacity = '1';
  }

  /* ---------------- 模拟看片（原型用） ---------------- */
  function simulate(minutes) {
    /* 虚拟时钟写在配置层，所以要和配置一起存，不会把家长端的改动冲掉 */
    state.clock = C.bumpClock(minutes);
    C.save(state);
    renderWatch();
  }
  function forceGate() {
    state.gateState.force = true;
    C.save(state);
    tickOnce();
  }

  /* ---------------- 主循环 ---------------- */
  /**
   * 刷新配置部分（家长端可能在另一个标签页改了设置）。
   * 只换配置，不动本地的进度与累计时长——这两样只有电视端自己会写。
   */
  function refreshConfig() {
    var latest = C.load();
    state.profile = latest.profile;
    state.gate = latest.gate;
    state.adaptive = latest.adaptive;
    state.clock = latest.clock;
    state.signal = latest.signal;
  }

  function tickOnce() {
    refreshConfig();
    var r = C.tick(state);
    if (r.trigger) {
      C.save(state);
      G.open();
      renderWatch();
    } else {
      C.save(state);
      renderWatch();
    }
  }

  /* 配置被家长端改了 → 重新读一份（保留正在做的这批题） */
  function reloadConfig() {
    var keep = G.hasTask();
    refreshConfig();
    renderWatch();
    if (keep) G.render();
  }

  /* ---------------- 单实例保护 ----------------
   * 同一个浏览器里如果开了两个电视端页面，两个都会计时、都会弹题，记录还会打架。
   * 用 sessionStorage 做标签页身份（刷新后不变、不同标签页不同），
   * 用 localStorage 做锁（谁在跑、多久没心跳）。
   */
  var LOCK_KEY = 'kb_tv_lock_v1';
  var TOK_KEY = 'kb_tv_token_v1';
  var LOCK_TTL = 12000;      // 超过这个时间没心跳，就认为那个页面已经关了
  var myToken = '';

  function token() {
    var t = '';
    try { t = sessionStorage.getItem(TOK_KEY) || ''; } catch (e) { t = ''; }
    if (!t) {
      t = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      try { sessionStorage.setItem(TOK_KEY, t); } catch (e) { /* 忽略 */ }
    }
    return t;
  }
  function readLock() {
    try { return JSON.parse(localStorage.getItem(LOCK_KEY) || 'null'); } catch (e) { return null; }
  }
  function writeLock() {
    try { localStorage.setItem(LOCK_KEY, JSON.stringify({ token: myToken, at: Date.now() })); } catch (e) { /* 忽略 */ }
  }
  /** 抢锁：已经有活的实例就返回 false */
  function claimLock() {
    var cur = readLock();
    var now = Date.now();
    if (cur && cur.token !== myToken && now - (cur.at || 0) < LOCK_TTL) return false;
    writeLock();
    return true;
  }
  /** 续期：锁已经不是我的了（被别的页面抢走或那个页面重新开过）就返回 false */
  function keepLock() {
    var cur = readLock();
    if (cur && cur.token !== myToken) return false;
    writeLock();
    return true;
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    /* 弹层逻辑挂上：读状态、答题、做完通知我 */
    G.mount({
      getState: function () { return state; },
      getBank: function () { return bank; },
      onOpen: function () { renderWatch(); },
      onEmpty: function () {
        /* 不用原生 alert：嵌入式 WebView 里经常不弹 */
        var tip = $('#tvTip');
        if (tip) {
          tip.textContent = state.rotationNotice || '当前设置下没有可以出的题目，请家长在家长端检查一下年级 / 科目 / 题型筛选。';
          tip.style.display = '';
        }
      },
      onFinish: function (rec) {
        renderWatch();
        var tip = $('#tvTip');
        if (tip) {
          tip.textContent = '这一批做完了！今天已经做了 ' + (rec.questions || 0) + ' 题，用了 '
            + C.fmtDuration(rec.seconds || 0) + '。可以继续看电视啦。';
          tip.style.display = '';
        }
      }
    });

    /* 先占锁：已经有电视端在跑，这个页面就只当旁观者，不再重复计时 */
    myToken = token();
    if (!claimLock()) {
      var tip = $('#tvTip');
      if (tip) {
        tip.textContent = '电视端已经在另一个窗口开着了，这里不再重复计时。把那个窗口关掉就行。';
        tip.style.display = '';
      }
      $('#stNext').textContent = '另一个窗口在跑';
      return;
    }

    $('#btnSim5').addEventListener('click', function () { simulate(5); });
    $('#btnSim25').addEventListener('click', function () { simulate(25); });
    $('#btnForce').addEventListener('click', forceGate);

    window.addEventListener('storage', function (e) {
      if (e.key === C.CFG_KEY) reloadConfig();
      else if (e.key === LOCK_KEY) {
        /* 锁被别的页面抢走了（那个页面刷新过），我这个让位 */
        var cur = readLock();
        if (cur && cur.token !== myToken) {
          var tip = $('#tvTip');
          if (tip) {
            tip.textContent = '另一个窗口的电视端接管了，这里停止计时。';
            tip.style.display = '';
          }
          $('#stNext').textContent = '另一个窗口在跑';
          if (timer) clearInterval(timer);
          timer = null;
        }
      }
    });

    /* 电脑端原型要列全部单元 → 全量加载（电视上的答题页才按需加载） */
    C.loadBank(function (b) {
      state = C.load();
      bank = b;
      $('#bankInfo').textContent = '题库已就绪 · ' + bank.QUESTIONS.length + ' 题 · 核心版本 ' + C.CORE_VER;
      /* 恢复没做完的那批题。
       * 页面刷新 / 电视端进程被系统杀掉再拉起时，未完成的批次还在状态层里，
       * 如果不接上，闸门会一直以为「正在答题」，从此再也不弹题了。 */
      G.restore();
      renderWatch();
      tickOnce();
      timer = setInterval(tickOnce, 1000);
      setInterval(function () { if (!keepLock()) return; if (G.hasTask()) return; reloadConfig(); }, 3000);
    }, { all: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
