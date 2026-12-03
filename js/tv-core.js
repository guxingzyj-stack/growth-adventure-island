/* 电视模式核心逻辑（纯逻辑，不碰 DOM）
 *
 * 用途：支撑「屏幕时间闸门」原型 —— 孩子正常看电视，每隔一段时间自动弹题，做完才放行。
 *
 * 分工：
 *   本文件 = 规则（配置、掌握度、自适应出题、闸门状态机、判分）
 *   js/tv-ui.js      = 电视端界面（孩子用）
 *   js/tv-parent.js  = 家长端界面（配置 + 完成度看板）
 *
 * 存储：
 *   kb_tv_cfg_v1  配置层（孩子档案 / 闸门设置 / 难度策略 / 虚拟时钟 / 信号）—— 家长端写
 *   kb_tv_v1      状态层（闸门状态 / 今日进度 / 每题最近一次作答时间）—— 电视端写
 *   kb_state_v1   与现有桌面应用共用（done / wrong）→ 电视上做的题，电脑上的错题本和统计立刻能看到
 *
 * 配置层和状态层分开存，是为了家长端和电视端同时在写时互不覆盖。
 *
 * ⚠ 判分规则与 js/app.js 保持一致。若 app.js 改了判分，这里要跟着改
 *   （后续可以把判分抽到本文件，app.js 反过来引用，彻底避免两边分叉）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KBTVCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* 存储分两层，家长端和电视端各写各的，互不覆盖：
   *   kb_tv_cfg_v1  配置层（孩子档案 / 闸门设置 / 难度策略 / 虚拟时钟 / 信号）
   *   kb_tv_v2      状态层（闸门状态 / 今日进度 / 每题最近一次作答时间）
   *
   * 为什么必须分开：家长端改设置、电视端同时在记进度时，
   * 如果共用一个 key，谁后写谁就把对方的改动冲掉——
   * 表现为「家长改了设置没反应」或「进度被清零」。
   *
   * 状态层用 v2 而不是 v1：万一同一个浏览器里还开着一个旧版电视端页面，
   * 它会继续往 kb_tv_v1 写，把计数覆盖成旧值。新版读 v2，两边互不干扰。
   * 旧数据在首次启动时一次性迁移过来，不会丢。
   */
  var CFG_KEY = 'kb_tv_cfg_v1';
  var TV_KEY = 'kb_tv_v2';
  var OLD_TV_KEY = 'kb_tv_v1';
  var APP_KEY = 'kb_state_v1';
  /* 版本号：改了这个文件就要把 tv.html / parent.html / gate.html 里的 ?v= 一起改，
   * 否则浏览器可能还在跑旧版本（实测踩过一次：家长端改了设置，电视端读不到）。 */
  var CORE_VER = 'tv7';
  var LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

  /* 每道题的预估耗时（秒）。用于把「每天 30 分钟」换算成题数 */
  var EST_SEC = { choice: 25, multi: 40, short: 60 };
  var DEFAULT_EST = 30;

  /* ---------------- 基础工具 ---------------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function isPlainObject(o) {
    return o && typeof o === 'object' && !Array.isArray(o);
  }
  /* 浅层深合并：只对 plain object 递归，其余直接覆盖 */
  function merge(base, over) {
    if (!isPlainObject(base) || !isPlainObject(over)) return over === undefined ? base : over;
    var out = clone(base);
    Object.keys(over).forEach(function (k) {
      out[k] = isPlainObject(base[k]) && isPlainObject(over[k]) ? merge(base[k], over[k]) : over[k];
    });
    return out;
  }
  /* ---------------- 存储适配层 ----------------
   * 为什么要这一层：真机上有三种存储来源，配置和进度的字节得跟着换地方放。
   *   电脑原型  → localStorage（默认，不用改任何代码）
   *   安卓电视端 → JSBridge 落 SharedPreferences
   *     （安卓 WebView 的 localStorage 在部分国产 ROM 上会被「清理缓存」清掉，
   *       孩子的做题记录和家长的设置不能只存在那儿）
   *   手机家长端 → 走 HTTP，读写电视上的服务（见 js/tv-parent.js 的远程模式）
   *
   * 注入方式（安卓侧在加载 tv-core.js 之前定义 window.KBStorage 即可）：
   *   window.KBStorage = {
   *     get: function (key) { return KBAndroid.get(key); },   // 返回字符串或 null
   *     set: function (key, value) { KBAndroid.set(key, value); }
   *   };
   */
  var memStore = {};      /* localStorage 不可用时（隐私模式等）的内存兜底 */
  var adapter = null;

  function localAdapter() {
    return {
      mode: 'local',
      get: function (k) {
        try {
          /* localStorage 能用就以它为准：它返回 null 就是「没有这个键」，
           * 不能再去内存副本里兜底——不然删掉的值又会被读回来。 */
          if (typeof localStorage !== 'undefined') return localStorage.getItem(k);
        } catch (e) { /* localStorage 不可用，往下走 */ }
        return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null;
      },
      set: function (k, v) {
        memStore[k] = v;
        try { if (typeof localStorage !== 'undefined') localStorage.setItem(k, v); } catch (e) { /* 忽略 */ }
      },
      remove: function (k) {
        delete memStore[k];
        try { if (typeof localStorage !== 'undefined') localStorage.removeItem(k); } catch (e) { /* 忽略 */ }
      }
    };
  }

  /** 取当前适配器；没有就按默认的 localStorage 来 */
  function storage() {
    if (!adapter) {
      /* 安卓侧注入了就用注入的 */
      if (typeof window !== 'undefined' && window.KBStorage && typeof window.KBStorage.get === 'function') {
        setStorage(window.KBStorage);
      } else {
        adapter = localAdapter();
      }
    }
    return adapter;
  }

  /** 手动指定适配器（家长端远程模式、单测都用得上）。
   *  外面包一层：统一补上 mode，并把异常挡住——适配器挂了不能让整个页面瘫掉。 */
  function setStorage(a) {
    if (!a) { adapter = null; return storage(); }
    adapter = {
      mode: a.mode || 'native',
      get: function (k) {
        try {
          var v = a.get(k);
          return (v === undefined) ? null : v;
        } catch (e) { return null; }
      },
      set: function (k, v) {
        try { a.set(k, v); } catch (e) { /* 忽略 */ }
      },
      remove: function (k) {
        try { if (typeof a.remove === 'function') a.remove(k); } catch (e) { /* 忽略 */ }
      }
    };
    return adapter;
  }

  var childScope = null;
  function family() {
    var raw = storage().get('kb_family_v1'); if (!raw) return null;
    var f = JSON.parse(raw); if (!Array.isArray(f.children) || !f.children.length) throw new Error('家庭档案不完整'); return f;
  }
  function activeChild() { if(childScope)return childScope;var f = family(); return (f && (f.activeChildId || f.viewingIds[0])) || null; }
  function useChild(id) { var f = family(); if (id && (!f || !f.children.some(function(c){return c.id===id;}))) throw new Error('孩子档案不存在'); childScope = id; }
  function withChild(id, action) { var previous = childScope; useChild(id); try { return action(); } finally { childScope = previous; } }
  function scopedKey(k) {
    if ([CFG_KEY, TV_KEY, APP_KEY, OLD_TV_KEY].indexOf(k) < 0) return k;
    var id = activeChild(); return id && id !== 'child-1' ? 'child_' + id + '_' + k : k;
  }
  function storeGet(k) { return storage().get(scopedKey(k)); }
  function storeSet(k, v) { storage().set(scopedKey(k), v); }
  function storeDel(k) { storage().remove(scopedKey(k)); }
  function familyWork(exclude) {
    var f = family(); if (!f) return null;
    var due=null;
    for (var i=0;i<f.children.length;i++) { var child=f.children[i]; if(child.id===exclude) continue;
      var pending=withChild(child.id,function(){return !!load().gateState.pending;});if(pending)return child;
      var needed=withChild(child.id,function(){var s=load(),g=s.gateState;return !!(g.pending||g.force||g.pendingDue||(s.signal.forceAt||0)>(g.seenForceAt||0));});
      if(needed&&!due)due=child;
    } return due;
  }

  /* ---------------- 默认配置 ---------------- */
  function defaults() {
    return {
      version: 1,
      profile: {
        grade: 3,                 // 孩子年级
        semester: 0,              // 0 = 上下册都要，1 = 上册，2 = 下册
        subjects: ['语文', '数学', '英语'],
        unitIds: [],              // 空 = 该年级全部单元
        types: ['choice', 'multi', 'short']   // 电视上答不了的填空题直接排除
      },
      gate: {
        intervalMinutes: 25,      // 每累计看多久弹一次
        batchQuestions: 6,        // 每次弹几道题
        dailyMinutes: 30,         // 每天做题时长目标（分钟）
        mode: 'cumulative',       // cumulative = 累计观看时长；interval = 固定间隔
        activeFrom: '19:00',      // 闸门生效时段
        activeTo: '21:30',
        requireCorrect: true,     // 答错要重做才放行
        maxRetries: 2,            // 连续错几次就放行（防卡死）
        tutorEnabled: true,      // 只读讲题，不修改作答或奖励
        tutorVoiceEnabled: false, // 由家长按设备收音能力开启
        learning: { enabled: false, automatic: false, modes: ['learn','practice','both'], defaultMode: 'both', minutes: 8, questions: 3, courseIds: [], bookIds: [], confirmed: false }
      },
      adaptive: {
        enabled: true,
        targetAccuracy: 0.75,     // 目标正确率：高了就升难度，低了就降
        startDifficulty: 3,       // 起始难度（1–5 星）
        currentDifficulty: 3,
        windowSize: 20,           // 用最近多少题的表现来判断
        step: 0.35                // 每次难度调整幅度
      },
      clock: { offsetMs: 0 },     // 原型用：虚拟时钟偏移（模拟「又看了 N 分钟」）
      signal: { forceAt: 0 },    // 家长端点「立刻弹题」写在这里，不碰电视端的进度
      gateState: { accumulatedSec: 0, lastTickAt: 0, pending: null, force: false, seenForceAt: 0 },
      daily: {},                  // dayKey -> {questions, seconds, right, wrong, completed}
      progress: {}                // qid -> {seen, right, wrong, last}
    };
  }

  function readJson(k) {
    var raw = storeGet(k);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }  /** 读出「配置 + 状态」的合并视图。
   *  状态层只认 gateState / daily / progress 三个字段——
   *  早期版本把配置也塞在同一个 key 里，旧存档里的残留配置不能盖住家长端的新设置。 */
  function load() {
    var base = merge(defaults(), readJson(CFG_KEY) || {});
    /* ⚠️ 这里必须把「写坏的科目名」修回来：
     *   真机踩过：配置里的 subjects 变成了 ["??","??"]——
     *   原因是某次写配置时用的客户端**没有按 UTF-8 发**（PowerShell 默认 ASCII），
     *   中文全被换成了问号。
     *   后果特别难查：题库按需加载按科目找分片，找不到 → 题池是空的 →
     *   到点弹层「打开又立刻消失」，屏幕上什么都不剩，
     *   而所有状态（服务在跑、看门狗正常、没报错）都显示一切正常。
     *   所以这里做一次自愈：只认认识的科目名，全坏就退回默认三科。 */
    base.profile.subjects = fixSubjects(base.profile.subjects);
    base.profile.types = fixTypes(base.profile.types);
    var st = readJson(TV_KEY);
    if (!st) {
      /* 一次性迁移：旧版状态层只在这时候读一次，之后只用新 key */
      var old = readJson(OLD_TV_KEY);
      if (old) st = { gateState: old.gateState, daily: old.daily, progress: old.progress };
    }
    if (!st) st = {};
    if (st.gateState) base.gateState = st.gateState;
    if (st.daily) base.daily = st.daily;
    if (st.progress) base.progress = st.progress;
    base.rotationLog = st.rotationLog || [];
    var f = family(), id = activeChild();
    if (f && id) { base.childId=id; var child=f.children.find(function(c){return c.id===id;}); base.childName=child ? child.name : ''; }
    try { if (typeof window !== 'undefined' && window.KBAndroid && typeof window.KBAndroid.rewardBonus === 'function') base.bonusSeconds = window.KBAndroid.rewardBonus(id || 'child-1'); } catch (_) {}
    return base;
  }

  /* ---------------- 配置自愈 ---------------- */
  /** 认识的科目名（和 data/catalog.js 的 KB_SUBJECT_CODE 对得上） */
  var VALID_SUBJECTS = ['语文', '数学', '英语'];
  /** 认识的题型。填空题电视上答不了，但家长端可以选，所以留着。 */
  var VALID_TYPES = ['choice', 'multi', 'short', 'fill'];

  /**
   * 把科目列表里写坏的名字剔掉；一个都不剩就退回默认三科。
   *
   * 「写坏」的样子：中文变成了 "??"、空字符串、或者压根不认识的词。
   */
  function fixSubjects(list) {
    var out = [];
    if (list && list.length) {
      for (var i = 0; i < list.length; i++) {
        var s = list[i];
        if (VALID_SUBJECTS.indexOf(s) >= 0 && out.indexOf(s) < 0) out.push(s);
      }
    }
    if (!out.length) out = VALID_SUBJECTS.slice();
    return out;
  }

  /** 题型同理：坏的全剔，一个都不剩就退回默认三种。 */
  function fixTypes(list) {
    var out = [];
    if (list && list.length) {
      for (var i = 0; i < list.length; i++) {
        var s = list[i];
        if (VALID_TYPES.indexOf(s) >= 0 && out.indexOf(s) < 0) out.push(s);
      }
    }
    if (!out.length) out = ['choice', 'multi', 'short'];
    return out;
  }
  /** 每日记录合并：取两边的较大值。
   *  万一同一个浏览器里开着两个电视端页面，各自记的次数不该互相抹成 0。 */
  function mergeDaily(base, over) {
    var out = {};
    var k;
    for (k in base) if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
    for (k in over) {
      if (!Object.prototype.hasOwnProperty.call(over, k)) continue;
      var b = base[k] || {}, o = over[k] || {};
      out[k] = merge(b, o);
      Object.assign(out[k], {
        questions: Math.max(b.questions || 0, o.questions || 0),
        seconds: Math.max(b.seconds || 0, o.seconds || 0),
        right: Math.max(b.right || 0, o.right || 0),
        wrong: Math.max(b.wrong || 0, o.wrong || 0),
        completed: !!(b.completed || o.completed),
        learningSeconds: Math.max(b.learningSeconds || 0, o.learningSeconds || 0),
        lessons: Math.max(b.lessons || 0, o.lessons || 0)
      });
    }
    return out;
  }
  function matchesOldContent(previous, current) {
    var old = current && current.replaces;
    if (!previous || !old || previous.stem !== old.stem) return false;
    if (old.tip !== undefined && previous.tip !== old.tip) return false;
    if (previous.answer !== old.answer &&
        (!Array.isArray(old.answer) || JSON.stringify(previous.answer) !== JSON.stringify(old.answer))) return false;
    if (old.analysis && previous.analysis !== old.analysis) return false;
    return JSON.stringify(previous.options) === JSON.stringify(old.options || current.options);
  }
  function isCorrection(previous, current) {
    if (!previous || !current || previous.id !== current.id) return false;
    if (previous.optionOrderSource) previous = merge(previous, previous.optionOrderSource);
    if (current.optionOrderSource) current = merge(current, current.optionOrderSource);
    if (!current.replaces && !(current.variant && current.variant.replaces)) return false;
    var oldTip = current.replaces && current.replaces.tip;
    if (previous.tip !== current.tip && previous.tip !== oldTip) return false;
    if (matchesOldContent(previous, current)) return true;
    return previous.stem === current.stem && previous.analysis === current.analysis &&
      previous.answer === current.answer && JSON.stringify(previous.options) === JSON.stringify(current.options) &&
      matchesOldContent(previous.variant, current.variant);
  }
  function mergeProgress(base,over){var result=merge(base||{},over||{});Object.keys(result).forEach(function(id){var a=(base||{})[id]||{},b=(over||{})[id]||{},latest=(a.last||0)>(b.last||0)?a:b;result[id]=merge(result[id],latest);['seen','right','wrong','last','lastRight','lastWrong'].forEach(function(k){result[id][k]=Math.max(a[k]||0,b[k]||0);});});return result;}
  /** 只写状态层（电视端专用）。配置层原样保留，不会把家长端刚改的设置冲掉。
   *  progress / daily 用合并写入：万一有两个页面同时在写（多窗口、多设备），
   *  不同题的记录不会互相抹掉。 */
  function save(state) {
    if (state.childId && state.childId !== activeChild()) throw new Error('孩子档案已切换，拒绝写入其他孩子记录');
    var cur = readJson(TV_KEY) || {};
    var oldTask = cur.gateState && cur.gateState.pending, incomingTask = state.gateState && state.gateState.pending;
    if (oldTask && incomingTask && oldTask.createdAt === incomingTask.createdAt && oldTask.questionSnapshot) {
      var incomingSnapshot = incomingTask.questionSnapshot || {};
      incomingTask.questionSnapshot = merge(incomingSnapshot, oldTask.questionSnapshot);
      Object.keys(incomingSnapshot).forEach(function (id) {
        var earlier = oldTask.questionSnapshot[id], corrected = incomingSnapshot[id];
        if (!(oldTask.answers || {})[id] && isCorrection(earlier, corrected)) incomingTask.questionSnapshot[id] = clone(corrected);
      });
    }
    cur.gateState = state.gateState;
    cur.daily = mergeDaily(cur.daily || {}, state.daily || {});
    cur.progress = mergeProgress(cur.progress || {}, state.progress || {});
    var rotationRows={};(cur.rotationLog||[]).concat(state.rotationLog||[]).forEach(function(row){rotationRows[row.taskId+'|'+row.key]=row;});
    cur.rotationLog=Object.keys(rotationRows).map(function(k){return rotationRows[k];}).sort(function(a,b){return a.at-b.at;}).slice(-600);
    storeSet(TV_KEY, JSON.stringify(cur));
  }
  /** 只写配置层（家长端专用）。状态层原样保留，不会把电视端刚记的进度冲掉。 */
  function saveConfig(state) {
    var cur = readJson(CFG_KEY) || {};
    cur.profile = state.profile;
    cur.gate = state.gate;
    cur.adaptive = state.adaptive;
    cur.clock = state.clock;
    cur.signal = state.signal;
    storeSet(CFG_KEY, JSON.stringify(cur));
  }
  /** 虚拟时钟往前拨（原型用：模拟「又看了 N 分钟」） */
  function bumpClock(minutes) {
    var cur = readJson(CFG_KEY) || {};
    var clock = cur.clock || { offsetMs: 0 };
    clock.offsetMs = (clock.offsetMs || 0) + Math.round(minutes) * 60000;
    cur.clock = clock;
    storeSet(CFG_KEY, JSON.stringify(cur));
    return clock;
  }
  /** 家长端请求电视端立刻弹题（只写信号，不碰电视端的进度） */
  function requestForce() {
    var cur = readJson(CFG_KEY) || {};
    var signal = cur.signal || { forceAt: 0 };
    signal.forceAt = Date.now();
    cur.signal = signal;
    storeSet(CFG_KEY, JSON.stringify(cur));
    return signal.forceAt;
  }
  /** 清空电视模式的全部记录（配置 + 状态） */
  function resetAll() {
    var d = defaults();
    storeSet(CFG_KEY, JSON.stringify({
      profile: d.profile, gate: d.gate, adaptive: d.adaptive,
      clock: d.clock, signal: d.signal
    }));
    storeSet(TV_KEY, JSON.stringify({
      gateState: d.gateState, daily: d.daily, progress: d.progress
    }));
  }

  /* 桌面应用共享状态（done / wrong） */
  function appState() {
    var raw = storeGet(APP_KEY);
    try { return raw ? (JSON.parse(raw) || {}) : {}; } catch (e) { return {}; }
  }
  function saveAppState(app) { storeSet(APP_KEY, JSON.stringify(app)); }

  /* ---------------- 时间 ---------------- */
  function nowOf(state) {
    return Date.now() + ((state.clock && state.clock.offsetMs) || 0);
  }
  function dayKey(state, ts) { return dateKey(new Date(ts == null ? nowOf(state) : ts)); }
  function secondsOfDay(ts) {
    var d = new Date(ts);
    return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  }
  function parseHM(s) {
    var p = String(s || '').split(':');
    return (parseInt(p[0], 10) || 0) * 3600 + (parseInt(p[1], 10) || 0) * 60;
  }
  function inActiveWindow(state, ts) {
    var g = state.gate;
    var from = parseHM(g.activeFrom), to = parseHM(g.activeTo);
    var s = secondsOfDay(ts);
    if (from === to) return true;              // 没限制
    if (from < to) return s >= from && s < to;
    return s >= from || s < to;                // 跨零点
  }
  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    if (m >= 60) {
      var h = Math.floor(m / 60);
      return h + ' 小时 ' + (m % 60) + ' 分';
    }
    return m + ' 分 ' + (s ? s + ' 秒' : '');
  }
  function fmtClock(ts) {
    var d = new Date(ts);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  /* ---------------- 每日记录 ---------------- */
  function dailyRec(state, ts) {
    var k = dayKey(state, ts);
    if (!state.daily[k]) {
      state.daily[k] = { questions: 0, seconds: 0, right: 0, wrong: 0, completed: false };
    }
    return state.daily[k];
  }
  function dailyDone(state, ts) {
    var d = dailyRec(state, ts);
    if (d.completed) return true;
    return (d.seconds || 0) >= state.gate.dailyMinutes * 60;
  }
  /* 今天的额度还够做几道题（按实际节奏推算） */
  function dailyRemainingQuestions(state, ts) {
    var d = dailyRec(state, ts);
    var left = state.gate.dailyMinutes * 60 - (d.seconds || 0);
    if (left <= 0) return 0;
    /* 只答了题但还没结算用时（seconds 还是 0）时，按默认节奏估，别算成「几分钟能做完」 */
    var per = (d.questions && d.seconds) ? (d.seconds / d.questions) : DEFAULT_EST;
    return Math.max(0, Math.floor(left / Math.max(10, per)));
  }

  /* ---------------- 掌握度 ---------------- */
  function qStat(state, id, cachedApp) {
    var app = cachedApp || appState();
    var done = app.done && app.done[id];
    var p = state.progress[id] || {};
    var seen = Math.max(p.seen || 0, done ? (done.r || 0) + (done.w || 0) : 0);
    var right = Math.max(p.right || 0, done && done.r || 0);
    var wrong = Math.max(p.wrong || 0, done && done.w || 0);
    var last = p.last || (app.wrong && app.wrong[id] && app.wrong[id].at) || 0;
    seen=Math.max(seen,right+wrong);return { seen: seen, right: right, wrong: wrong, last: last, mastery: seen ? right / seen : 0 };
  }
  function recentResults(state, n) {
    var arr = Object.keys(state.progress).map(function (id) { return state.progress[id]; });
    arr.sort(function (a, b) { return (b.last || 0) - (a.last || 0); });
    return arr.slice(0, n);
  }
  function currentAccuracy(state) {
    var r = recentResults(state, state.adaptive.windowSize);
    var seen = 0, right = 0;
    r.forEach(function (x) { seen += x.seen || 0; right += x.right || 0; });
    if (!seen) return null;
    return right / seen;
  }

  /* ---------------- 自适应难度 ---------------- */
  function adjustDifficulty(state) {
    var a = state.adaptive;
    if (!a.enabled) { a.currentDifficulty = a.startDifficulty; return a.currentDifficulty; }
    var recent = recentResults(state, a.windowSize);
    if (recent.length >= 5) {
      var acc = currentAccuracy(state);
      if (acc !== null) {
        if (acc > a.targetAccuracy + 0.08) a.currentDifficulty += a.step;
        else if (acc < a.targetAccuracy - 0.08) a.currentDifficulty -= a.step;
      }
    }
    /* 每轮向起点回落一点，避免一路偏到底 */
    if (a.currentDifficulty > a.startDifficulty) a.currentDifficulty -= 0.05;
    else if (a.currentDifficulty < a.startDifficulty) a.currentDifficulty += 0.05;
    a.currentDifficulty = Math.max(1, Math.min(5, a.currentDifficulty));
    return a.currentDifficulty;
  }

  /* ---------------- 候选池与抽题 ---------------- */
  function buildPool(state, bank) {
    var p = state.profile;
    var out = [];
    var list = bank.QUESTIONS || [];
    for (var i = 0; i < list.length; i++) {
      var q = list[i];
      if (q.grade !== p.grade) continue;
      if (p.semester && q.semester !== p.semester) continue;
      if (p.subjects.indexOf(q.subject) < 0) continue;
      if (p.types.indexOf(q.type) < 0) continue;
      if (p.unitIds && p.unitIds.length && p.unitIds.indexOf(q.unitId) < 0) continue;
      out.push(q);
      if (!q.variantOf && q.variant && q.variant.stem) {
        var id = q.id + '~study-v1', existing = bank.BY_ID && bank.BY_ID[id];
        var variant = existing && existing.variantOf === q.id ? existing : studyVariant(q);
        if (p.types.indexOf(variant.type) < 0) continue;
        out.push(variant);
        if (bank.BY_ID) bank.BY_ID[id] = variant;
      }
    }
    return out;
  }

  function studyVariant(q) {
    var v = clone(q);
    delete v.visual;
    delete v.replaces;
    ['stem', 'type', 'options', 'answer', 'analysis', 'replaces', 'skillForm', 'visual', 'studyCapabilities'].forEach(function (k) {
      if (q.variant[k] !== undefined) v[k] = clone(q.variant[k]);
    });
    v.id = q.id + '~study-v1';
    v.variantOf = q.id;
    v.rotationGroup = familyKey(q);
    return v;
  }
  /**
   * 按内容和题组去重。没有可轮换题时减少题量，不回退到近期题。
   */
  function contentKey(q) {
    function clean(s){return String(s||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();}
    var stem=clean(q.stem),opts=(q.options||[]).map(clean).sort(),text=q.type+'|'+stem+(/^[0-9].*[+＋×*÷/=<>－-].*/.test(stem)?'':'|'+opts.join('\u001f')),a=0x811c9dc5,b=0;
    for(var i=0;i<text.length;i++){a=Math.imul(a^text.charCodeAt(i),16777619);b=(Math.imul(b,31)+text.charCodeAt(i))|0;}return ('00000000'+(a>>>0).toString(16)).slice(-8)+':'+('00000000'+(b>>>0).toString(16)).slice(-8);
  }
  function rotationStats(state,pool,historyPool,app){var stats={};function add(key,st){var old=stats[key]||{seen:0,right:0,wrong:0,last:0};['seen','right','wrong','last'].forEach(function(k){old[k]=Math.max(old[k],st[k]||0);});old.seen=Math.max(old.seen,old.right+old.wrong);stats[key]=old;}
    (historyPool||pool).forEach(function(q){add(contentKey(q),qStat(state,q.id,app));});Object.keys(state.progress||{}).forEach(function(id){var st=state.progress[id];if(st.contentKey)add(st.contentKey,st);});return stats;
  }
  function familyKey(q){
    if(q.rotationGroup)return q.rotationGroup;
    var scope=[q.subject||'',q.grade||0,q.semester||0,(q.kp||[]).slice().sort().join(',')].join('|');
    var template=String(q.stem||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase().replace(/[0-9]+(?:\.[0-9]+)?/g,'#').replace(/小[明红丽华刚军芳强航]/g,'某同学');
    return contentKey({type:'family',stem:q.type+'|'+scope+'|'+template,options:[]});
  }
  function rotationTier(st,ts,review){if(!st.seen)return review?2:0;var age=st.last?Math.max(0,ts-st.last):Infinity;if(age<86400000)return 4;var weak=st.wrong>0&&st.right/Math.max(1,st.seen)<0.8;if(review)return weak?0:1;if(weak)return 1;return age>=(st.right>=2?7:3)*86400000?2:3;}
  function pickQuestions(state, pool, n, ts, options) {
    ts=ts==null?nowOf(state):ts;options=options||{};var app=appState(),target=adjustDifficulty(state),stats=rotationStats(state,pool,options.historyPool,app),used={};
    var familyLast={};(options.historyPool||pool).forEach(function(q){var st=qStat(state,q.id,app),g=familyKey(q);if(st.seen)familyLast[g]=Math.max(familyLast[g]||0,st.last);});Object.keys(state.progress||{}).forEach(function(id){var p=state.progress[id];if(p.familyKey&&p.seen)familyLast[p.familyKey]=Math.max(familyLast[p.familyKey]||0,p.last||0);});
    var excludedKeys={},excludedFamilies={};(options.excluded||[]).forEach(function(q){excludedKeys[contentKey(q)]=true;excludedFamilies[familyKey(q)]=true;});
    var ranked=pool.filter(function(q){var key=contentKey(q);if(used[key]||excludedKeys[key]||excludedFamilies[familyKey(q)])return false;used[key]=true;return true;}).map(function(q){var st=stats[contentKey(q)]||qStat(state,q.id,app);return {q:q,st:st,family:familyKey(q),tier:rotationTier(st,ts,!!options.review)};});
    ranked=ranked.filter(function(r){return r.tier<=2&&(!familyLast[r.family]||Math.max(0,ts-familyLast[r.family])>=1800000);});
    ranked.sort(function(a,b){return a.tier-b.tier||(a.st.seen>0?a.st.last:0)-(b.st.seen>0?b.st.last:0)||Math.abs((a.q.difficulty||3)-target)-Math.abs((b.q.difficulty||3)-target)||String(a.q.id).localeCompare(String(b.q.id));});
    var families={},selected=[];ranked.forEach(function(r){if(selected.length<n&&!families[r.family]){families[r.family]=true;selected.push(r.q.id);}});return selected;
  }
  function recordExposure(state,q,ts,task){
    var key=contentKey(q),family=familyKey(q),taskId=String(task.flow&&task.flow.id||task.createdAt),rows=state.rotationLog||[];
    if(rows.some(function(r){return r.taskId===taskId&&r.key===key;}))return;
    var review=task.rewardKind==='review'||!!(task.flow&&task.flow.review);
    var row={at:ts,key:key,family:family,taskId:taskId,review:review,repeat:rows.some(function(r){return r.key===key&&ts-r.at>=0&&ts-r.at<7*86400000;}),familyRepeat:rows.some(function(r){return r.family===family&&ts-r.at>=0&&ts-r.at<86400000;})};
    state.rotationLog=rows.filter(function(r){return ts-r.at<=14*86400000;}).concat([row]).slice(-600);
  }

  /* ---------------- 判分 ---------------- */
  function judge(q, picked) {
    if (q.type === 'short') {
      /* 简答题自评三档：right 完全正确 / partial 部分正确 / wrong 不正确
       * 界面传的是数组（['partial']），单测传的是字符串（'partial'），两种都认。 */
      var v = Array.isArray(picked) ? (picked[0] || '') : picked;
      if (v === 'right') return true;
      if (v === 'partial') return 'partial';
      return false;
    }
    var real = String(q.answer || '').split('').sort().join('');
    var mine = (picked || []).slice().sort().join('');
    return mine === real && real !== '';
  }
  function answerText(q) {
    if (q.type === 'choice' || q.type === 'multi') {
      return String(q.answer || '').split('').map(function (k) {
        return k + '. ' + ((q.options || [])[LETTERS.indexOf(k)] || '');
      }).join('　');
    }
    if (q.type === 'fill') return (Array.isArray(q.answer) ? q.answer : [q.answer]).join('　/　');
    return String(q.answer || '');
  }

  /* ---------------- 闸门 ---------------- */
  function remainingWatchSeconds(state) {
    var limit = state.gate.intervalMinutes * 60 + (state.bonusSeconds || 0);
    return Math.max(0, limit - state.gateState.accumulatedSec);
  }

  /** 推进闸门，返回 {trigger, reason, delta}。 */
  function tick(state, ts) {
    var g = state.gateState;
    ts = ts == null ? nowOf(state) : ts;
    if (g.force) { g.force = false; return { trigger: true, reason: 'forced', delta: 0 }; }
    /* 家长端点「立刻弹题」：写的是配置层的信号，不会碰电视端的进度 */
    var sig = state.signal || {};
    if (sig.forceAt && sig.forceAt > (g.seenForceAt || 0)) {
      g.seenForceAt = sig.forceAt;
      return { trigger: true, reason: 'forced', delta: 0 };
    }
    if (!g.lastTickAt) { g.lastTickAt = ts; return { trigger: false, reason: 'init', delta: 0 }; }
    var delta = Math.floor((ts - g.lastTickAt) / 1000);
    if (delta <= 0) return { trigger: false, reason: 'idle', delta: 0 };
    if (g.pending) { g.lastTickAt = ts; return { trigger: false, reason: 'answering', delta: 0 }; }
    if (!inActiveWindow(state, ts)) { g.lastTickAt = ts; return { trigger: false, reason: 'outside', delta: 0 }; }
    // 保留不足一秒的余数；配置刷新、原生驱动等额外 tick 不能吞掉观看时间。
    g.lastTickAt += delta * 1000;
    /* ⚠️ 这里原来有一句「今天的练习时长目标做够了 → 今天不再弹题」，已经去掉了。
       那个逻辑是反着的：做题做够了，闸门反而罢工，
       当天剩下的时间孩子想看多久看多久——正好和「到点就出题」的主循环相反。
       家长设的那个分钟数是**目标**（看板上的进度条），不是停闸门的开关；
       闸门要一直有效，才谈得上「到点出题，做完才准接着看」。
       真要「到点就锁死电视」，那是另一件事（要一个家长密码才能关掉的页面），单独做。 */
    g.accumulatedSec += delta;
    if (remainingWatchSeconds(state) === 0) {
      g.accumulatedSec = 0;
      return { trigger: true, reason: 'interval', delta: delta };
    }
    return { trigger: false, reason: 'counting', delta: delta };
  }

  function correctChoicePosition(q, length) {
    if (!q || q.type !== 'choice' || !q.options || q.options.length !== length || !/^[A-F]$/.test(q.answer)) return -1;
    var position = LETTERS.indexOf(q.answer);
    return position < length ? position : -1;
  }

  function choiceCanMove(q) {
    var options = q.options || [];
    if (options.length < 2 || options.length > 6 || correctChoicePosition(q, options.length) < 0) return false;
    var letter = /(^|[^A-Za-z0-9])[A-FＡ-Ｆ]{1,6}(?![A-Za-z0-9])|(?:选(?:择|项)?|第)\s*[a-fａ-ｆ](?![A-Za-z])/;
    var position = /以上(?:都|均|皆|全|选项|各项)|上述(?:都|均|皆|全|各项)|(?:前|后|最先|最后)\s*(?:[一二三四五六两1-6]+\s*)?(?:个选项|项|个都)/;
    return !options.some(function (value) { return /^\s*(?:以上|上述|前面|后面)/.test(value); }) &&
      ![q.stem, q.analysis, q.tip].concat(options).some(function (value) {
        return letter.test(value || '') || position.test(value || '');
      });
  }

  function snapshotChoice(q, previous) {
    var snapshot = clone(q);
    if (!choiceCanMove(q)) return snapshot;
    var options = q.options;
    var correct = correctChoicePosition(q, options.length);
    var counts = options.map(function () { return 0; });
    var last = -1;
    previous.forEach(function (item) {
      var index = correctChoicePosition(item, options.length);
      if (index >= 0) { counts[index]++; last = index; }
    });
    var fewest = Math.min.apply(null, counts);
    var targets = counts.map(function (_, index) { return index; }).filter(function (index) { return counts[index] === fewest; });
    if (targets.length > 1) targets = targets.filter(function (index) { return index !== last; });
    var target = targets[Math.floor(Math.random() * targets.length)];
    var reordered = options.filter(function (_, index) { return index !== correct; });
    for (var i = reordered.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var option = reordered[i]; reordered[i] = reordered[j]; reordered[j] = option;
    }
    reordered.splice(target, 0, options[correct]);
    snapshot.optionOrderSource = q.optionOrderSource || { options: options.slice(), answer: q.answer };
    snapshot.options = reordered;
    snapshot.answer = LETTERS[target];
    return snapshot;
  }

  function buildTask(state, bank, ts) {
    ts = ts == null ? nowOf(state) : ts;
    var pool = buildPool(state, bank);
    if (!pool.length) return null;
    var isReview = state.signal.reviewAt && state.signal.reviewAt > (state.gateState.seenReviewAt || 0);
    var requestedReview=!!isReview;
    if (isReview) { var reviewed = pool.filter(function(q) { return qStat(state,q.id).seen > 0; }); if (reviewed.length) pool = reviewed; else isReview=false; }
    var requestedCount=Math.max(1,Math.min(30,state.gate.batchQuestions));
    var n=Math.min(requestedCount,pool.length);
    var ids = pickQuestions(state, pool, n, ts, {review:!!isReview,historyPool:bank.QUESTIONS});
    state.rotationNotice='';
    if(!ids.length){state.rotationNotice='本范围的题目正在轮换休息，暂不重复近期题。请家长补充配题或调整学习范围。';return null;}
    var chosen = ids.map(function (id) { return bank.BY_ID[id]; });
    var positions = chosen.filter(function (q) { return !choiceCanMove(q); });
    var snapshots = {};
    chosen.forEach(function (q) {
      var snapshot = snapshotChoice(q, positions);
      snapshots[q.id] = snapshot;
      if (snapshot.optionOrderSource) positions.push(snapshot);
    });
    var task = {
      rewardKind: isReview ? 'review' : 'practice',
      createdAt: ts, startedAt: ts, questionIds: ids, answers: {}, idx: 0, seconds: 0,
      bankRevision: bank.revision || 0,
      questionSnapshot: snapshots,
      /* 初始题量：用来算「最多补到几道」，防止一直错就一直加、永远做不完 */
      selectionNotice: ids.length<requestedCount?'本范围本轮可轮换题量不足，先完成这'+ids.length+'道，避免立即重复已练题。':(!isReview&&ids.every(function(id){return qStat(state,id).seen>0;})?'本范围暂无未练新题，本轮复习较早练过的题；可请家长扩充范围或补题。':''),
      baseCount: ids.length
    };
    var g = state.gateState;
    if (requestedReview) { g.seenReviewAt = state.signal.reviewAt;if(!isReview)task.selectionNotice='当前范围还没有已练题，本轮先进行新题练习。'; }
    g.pending = task;
    g.force = false;
    /* 计时基线：答题期间不算观看时长，所以从这一刻开始重新计时 */
    if (!g.lastTickAt) g.lastTickAt = ts;
    return task;
  }

  function taskStats(state, task) {
    var total = task.questionIds.length;
    var answered = 0, right = 0, wrong = 0, mastered = 0;
    task.questionIds.forEach(function (id) {
      var a = task.answers[id];
      if (!a) return;
      answered++;
      if (a.right === true) { right++; mastered++; }
      else if (a.right === 'partial') { right++; wrong++; }
      else wrong++;
    });
    return {
      total: total, answered: answered, right: right, wrong: wrong, mastered: mastered,
      done: answered >= total
    };
  }
  /* 任务是否允许放行：requireCorrect 时每题都得答对（或已讲过答案） */
  function taskPassed(state, task) {
    var st = taskStats(state, task);
    if (!st.done) return false;
    if (!state.gate.requireCorrect) return true;
    return task.questionIds.every(function (id) {
      var a = task.answers[id];
      return a && (a.right === true || a.right === 'partial' || a.explained);
    });
  }

  /**
   * 答错补题。
   *
   * 孩子做错一道题，看完提示再做对了——**不能就这么算了**：
   * 这一批要**再出一道新题**，把整批题全部做完才放行。
   *
   * 为什么这么设计：
   *   「做错 → 看答案 → 做对 → 这题过了」这种流程，等于做错只要多花三十秒，
   *   孩子很快就会学会「先乱选、错了就看答案」，闸门就形同虚设。
   *   补一道新题的意思是：**做错要付出额外一道题的时间**，
   *   而且是「新题」，不是把刚才那道再做一遍。
   *
   * 上限：最多补到初始题量的两倍。
   *   没有上限的话，孩子一直错就能一直加，理论上永远做不完——
   *   那就不是闸门，是把孩子困住了。
   */
  function appendExtraQuestion(state, bank, task, ts) {
    var base = task.baseCount || task.questionIds.length || 1;
    var limit = base * 2;
    if (task.questionIds.length >= limit) return null;

    var approved = task.flow && task.flow.course && task.flow.course.practiceSnapshot;
    var pool = approved ? Object.keys(approved).map(function(id){return approved[id];}) : buildPool(state, bank);
    var origin=task.questionSnapshot&&task.questionSnapshot[task.questionIds[task.idx]]||bank.BY_ID[task.questionIds[task.idx]];
    if(origin)pool=pool.filter(function(q){return q.subject===origin.subject&&(q.kp||[]).some(function(k){return (origin.kp||[]).indexOf(k)>=0;});});
    var used = {},usedContent={};
    task.questionIds.forEach(function(id){var q=task.questionSnapshot&&task.questionSnapshot[id]||bank.BY_ID[id];if(q)usedContent[contentKey(q)]=true;});
    if(task.flow && task.flow.course) pool = pool.filter(function(q){ return task.flow.course.questionIds.indexOf(q.id) >= 0; });
    task.questionIds.forEach(function (id) { used[id] = 1; });
    var fresh = [];
    for (var i = 0; i < pool.length; i++) if (!used[pool[i].id]&&!usedContent[contentKey(pool[i])]) fresh.push(pool[i]);
    if (!fresh.length) return null;

    var ids = pickQuestions(state, fresh, 1, ts, {historyPool:bank.QUESTIONS,excluded:task.questionIds.map(function(id){return task.questionSnapshot&&task.questionSnapshot[id]||bank.BY_ID[id];}).filter(Boolean)});
    if (!ids || !ids.length) return null;
    task.questionIds.push(ids[0]);
    task.questionSnapshot = task.questionSnapshot || {};
    var previous = task.questionIds.slice(0, -1).map(function (id) { return task.questionSnapshot[id] || bank.BY_ID[id]; });
    task.questionSnapshot[ids[0]] = snapshotChoice(approved ? approved[ids[0]] : bank.BY_ID[ids[0]], previous);
    if(approved)bank.BY_ID[ids[0]]=task.questionSnapshot[ids[0]];
    return ids[0];
  }

  /**
   * 记录一次作答。
   * 返回 {right, correct, passed, needRetry, explained, extra}
   *   right   —— 判定结果（true / false / 'partial'）
   *   passed  —— 这一题是否算「已经过关」（答对，或达到重试上限被讲解）
   *   extra   —— 因为这题做错过而**补出来的新题 id**（没有则为空）
   */
  function submitAnswer(state, bank, task, qid, picked, ts) {
    ts = ts == null ? nowOf(state) : ts;
    var q = task.questionSnapshot && task.questionSnapshot[qid] || bank.BY_ID[qid];
    if (!q) return { right: false, correct: false, passed: false };
    var right = judge(q, picked);
    var prev = task.answers[qid] || { tries: 0 };
    if(!prev.tries)recordExposure(state,q,ts,task);
    prev.picked = picked;
    prev.right = right;
    prev.tries = (prev.tries || 0) + 1;
    prev.last = ts;

    var ok = right === true || right === 'partial';
    if (ok) {
      prev.explained = false;
      task.answers[qid] = prev;
      recordResult(state, qid, right === 'partial' ? 'partial' : true, ts, q);
      /* 错过又做对（tries > 1）→ 补一道新题，整批做完才放行 */
      var extra = prev.tries > 1 ? appendExtraQuestion(state, bank, task, ts) : null;
      return { right: right, correct: ok, passed: true, extra: extra };
    } else {
      /* 答错：先记一次错误，重试次数没超就要求重做 */
      recordResult(state, qid, false, ts, q);
      if (state.gate.requireCorrect && prev.tries < state.gate.maxRetries) {
        prev.explained = false;
        task.answers[qid] = prev;
        return { right: right, correct: false, passed: false, needRetry: true };
      }
      prev.explained = true;      /* 连续错太多次 → 讲过答案后放行，但算未掌握 */
      task.answers[qid] = prev;
      /* 这题错过了（不管是被讲答案放行，还是错过又做对）→ 补一道新题 */
      var extra2 = appendExtraQuestion(state, bank, task, ts);
      return { right: right, correct: false, passed: true, explained: true, extra: extra2 };
    }
  }

  /* 记录一次作答结果，并同步到桌面应用共享状态 */
  function recordResult(state, qid, right, ts, question) {
    ts = ts == null ? nowOf(state) : ts;
    var partial = right === 'partial';
    var isRight = right === true;
    var p = merge(state.progress[qid] || {}, qStat(state, qid));
    p.seen++;
    if (isRight) p.right++; else p.wrong++;
    p.last = ts;
    if (isRight) p.lastRight = ts; else p.lastWrong = ts;
    if (question) {p.contentKey = contentKey(question);p.familyKey=familyKey(question);}
    state.progress[qid] = p;

    var app = appState();
    app.done = app.done || {};
    app.wrong = app.wrong || {};
    var d = app.done[qid] || { r: 0, w: 0 };
    if (isRight) d.r++; else d.w++;
    app.done[qid] = d;
    if (!isRight) {
      var w = app.wrong[qid] || { count: 0, mastered: false };
      w.count = (w.count || 0) + 1;
      w.mastered = false;
      w.at = ts;
      app.wrong[qid] = w;
    }
    saveAppState(app);

    var rec = dailyRec(state, ts);
    rec.questions++;
    if (isRight) rec.right++; else rec.wrong++;
  }

  /* 结束一批任务：结算用时、关掉任务 */
  function finishTask(state, ts) {
    ts = ts == null ? nowOf(state) : ts;
    var task = state.gateState.pending;
    if (!task) return null;
    var spent = Math.max(1, Math.round((ts - (task.startedAt || task.createdAt)) / 1000));
    var rec = dailyRec(state, ts);
    rec.seconds += spent;
    task.seconds = spent;
    state.gateState.pending = null;
    state.gateState.accumulatedSec = 0;
    state.gateState.lastTickAt = ts;
    return { task: task, seconds: spent };
  }

  /* ---------------- 看板统计 ---------------- */
  function kpStats(state, bank) {
    var ids = {};
    var app = appState();
    Object.keys(app.done || {}).forEach(function (k) { ids[k] = 1; });
    Object.keys(state.progress).forEach(function (k) { ids[k] = 1; });
    var map = {};
    Object.keys(ids).forEach(function (id) {
      var q = bank.BY_ID[id];
      if (!q) return;
      var st = qStat(state, id);
      (q.kp || []).forEach(function (k) {
        var m = map[k] || (map[k] = { kp: k, seen: 0, right: 0, wrong: 0, last: 0 });
        m.seen += st.seen; m.right += st.right; m.wrong += st.wrong;
        if (st.last > m.last) m.last = st.last;
      });
    });
    var arr = Object.keys(map).map(function (k) {
      var m = map[k];
      m.mastery = m.seen ? m.right / m.seen : 0;
      return m;
    });
    arr.sort(function (a, b) { return a.mastery - b.mastery; });
    return arr;
  }

  function dailySeries(state, days) {
    var out = [];
    var base = nowOf(state);
    for (var i = days - 1; i >= 0; i--) {
      var d = new Date(base - i * 86400000);
      var k = dateKey(d);
      var rec = state.daily[k] || { questions: 0, seconds: 0, right: 0, wrong: 0 };
      out.push({
        key: k, label: (d.getMonth() + 1) + '/' + d.getDate(),
        questions: rec.questions, seconds: rec.seconds, right: rec.right, wrong: rec.wrong
      });
    }
    return out;
  }

  /* ---------------- 单元列表 ---------------- */
  var SUB_ORDER = { '语文': 0, '数学': 1, '英语': 2 };
  function unitNo(unitId) {
    var m = /u(\d+)$/.exec(String(unitId || ''));
    return m ? parseInt(m[1], 10) : 0;
  }
  /**
   * 可选单元列表。
   * 顺序必须固定：学科 → 学期 → 单元号。
   * 之前直接按题库加载顺序输出，而 36 个分片是并行加载的、到达顺序不保证，
   * 结果就是每次刷新单元列表的排列都不一样——家长点第二次「取消」时
   * 位置已经变了，取消的其实是另一个单元，看着就像乱选。
   */
  function unitOptions(state, bank) {
    var p = state.profile;
    var list = bank.QUESTIONS || [];
    var seen = {};
    var counts = {};
    var info = {};
    var i;
    for (i = 0; i < list.length; i++) {
      var id = list[i].unitId;
      if (!id) continue;
      counts[id] = (counts[id] || 0) + 1;
      if (!info[id]) info[id] = list[i];
    }
    var out = [];
    for (i = 0; i < list.length; i++) {
      var q = list[i];
      if (q.grade !== p.grade) continue;
      if (p.subjects.indexOf(q.subject) < 0) continue;
      if (seen[q.unitId]) continue;
      seen[q.unitId] = 1;
      out.push({
        unitId: q.unitId,
        name: q.subject + ' · ' + q.unitName + (q.semester === 2 ? '（下册）' : '（上册）'),
        count: counts[q.unitId] || 0,
        subject: q.subject,
        semester: q.semester || 1,
        no: unitNo(q.unitId)
      });
    }
    out.sort(function (a, b) {
      var d = (SUB_ORDER[a.subject] === undefined ? 9 : SUB_ORDER[a.subject])
            - (SUB_ORDER[b.subject] === undefined ? 9 : SUB_ORDER[b.subject]);
      if (d) return d;
      if (a.semester !== b.semester) return a.semester - b.semester;
      if (a.no !== b.no) return a.no - b.no;
      return a.unitId < b.unitId ? -1 : (a.unitId > b.unitId ? 1 : 0);
    });
    return out;
  }

  /* ---------------- 题库加载（浏览器） ---------------- */
  /**
   * 算出「这次要加载哪些分片」。
   *
   * ⚠️ 为什么以前是全部 36 个分片、现在只按需加载：
   *   以前不管孩子几年级，都把「语文/数学/英语 × 6 个年级 × 2 个学期」
   *   全部加载进来——那是 2.3 MB 的 JS，解析完 2448 道题全在内存里。
   *   真机（创维 A4101，内存很小）上就是**加载完的瞬间被系统 OOM 杀掉**：
   *   现象是「弹层明明加上了，进程却没了」。
   *   而弹层其实只要 6~12 道题，范围内的题库足够补题用。
   *   现在只加载「当前年级 + 当前学期 + 所选科目」，内存降到 1/10。
   *
   * 另外还要把 **pending 里那道题所在的分片**一起加载：
   *   家长改了年级以后，孩子上次没做完的题还挂在 pending 里，
   *   那个 id 属于旧年级——不加载就找不到那道题，恢复不了。
   */
  function filesForState(state) {
    var codes = window.KB_SUBJECT_CODE || {};
    var p = (state && state.profile) || {};
    var grade = p.grade || 3;
    /* ⚠️ semester 的语义不是「0=上册」，而是：
     *     0 = 上下册都要，1 = 上册，2 = 下册。
     *   （跟 buildPool 里的 `if (p.semester && ...)` 一致：
     *    semester 为 0 时那个判断是假的，等于不按学期筛。）
     *   这里要是按 0=上册 来算，默认配置就只会加载上册，
     *   下册的题一道都抽不到。 */
    var sems = [];
    var sem = p.semester || 0;
    if (sem === 1) sems = [1];
    else if (sem === 2) sems = [2];
    else sems = [1, 2];
    var subs = (p.subjects && p.subjects.length)
      ? p.subjects
      : ['语文', '数学', '英语'];
    var set = {};
    subs.forEach(function (sub) {
      var c = codes[sub];
      if (!c) return;
      sems.forEach(function (sm) {
        set[c + '-g' + grade + '-s' + sm] = 1;
      });
    });
    /* pending 里的题可能是旧年级的，把那个年级学期的分片也带上 */
    var gs = state && state.gateState;
    var pend = gs && gs.pending;
    if (pend && pend.questionIds) {
      pend.questionIds.forEach(function (id) {
        var m = /-g(\d+)-s(\d+)-/.exec(String(id));
        if (!m) return;
        Object.keys(codes).forEach(function (sub) {
          set[codes[sub] + '-g' + m[1] + '-s' + m[2]] = 1;
        });
      });
    }
    return Object.keys(set);
  }

  /**
   * 加载题库：先 catalog.js（它往 window 上挂 KB_CATALOG / KB_SUBJECT_CODE），
   * 再按「当前设置用得上的」拼出分片文件名逐个加载。
   *
   * @param onReady 回调
   * @param opts.all  true = 把 36 个分片全加载（家长端要看全部单元时用）
   */
  function loadBank(onReady, opts) {
    if (typeof document === 'undefined') return;
    var s0 = document.createElement('script');
    s0.src = 'data/catalog.js';
    s0.onload = function () {
      var codes = window.KB_SUBJECT_CODE || {};
      var files = [];
      if (opts && opts.all) {
        Object.keys(codes).forEach(function (sub) {
          for (var g = 1; g <= 6; g++) for (var s = 1; s <= 2; s++) files.push(codes[sub] + '-g' + g + '-s' + s);
        });
      } else {
        var st = null;
        try { st = load(); } catch (e) { st = null; }
        files = filesForState(st);
      }
      files.push('course-bank');
      var pending = files.length;
      var bank = { QUESTIONS: [], BY_ID: {} };
      function finish() {
        (window.KB_DATA || []).forEach(function (chunk) {
          (chunk.questions || []).forEach(function (q) {
            /* 去重：同一页里如果加载过两次（KB_DATA 是全局累加的），
               同一道题会出现两遍——抽题就会抽到「刚做过的那道题」，
               而规则要求补的是一道**新**题。 */
            if (bank.BY_ID[q.id]) return;
            bank.QUESTIONS.push(q); bank.BY_ID[q.id] = q;
          });
        });
        /* 分片是并行加载的，到达顺序不保证。排一次序，
         * 让单元列表、抽题顺序在不同次启动之间保持一致。 */
        bank.QUESTIONS.sort(function (a, b) {
          var x = String(a.id), y = String(b.id);
          return x < y ? -1 : (x > y ? 1 : 0);
        });
        var published = opts && opts.published;
        if (!published && window.KBAndroid && typeof window.KBAndroid.isNative === 'function' && window.KBAndroid.isNative()) {
          try { published = JSON.parse(window.KBAndroid.get('kb_bank_published_v1') || 'null'); }
          catch (e) { published = { error: '题库发布内容读取失败' }; }
        }
        if (published && published.error) { onReady({ QUESTIONS: [], BY_ID: {}, error: published.error }); return; }
        if (published && window.KBQuestionBank) bank = window.KBQuestionBank.apply(bank.QUESTIONS, published);
        var latest = load(), pendingTask = latest.gateState.pending, correctedSnapshot = false;
        var overrides = new Set((published && published.questions || []).map(function (q) { return q.id; }));
        var liveQuestions = Object.assign({}, bank.BY_ID);
        if (pendingTask && pendingTask.questionSnapshot) Object.keys(pendingTask.questionSnapshot).forEach(function (id) {
          var current = liveQuestions[id], previous = pendingTask.questionSnapshot[id];
          var parent = previous.variantOf && liveQuestions[previous.variantOf];
          if (!current && parent && parent.variant && id === parent.id + '~study-v1') current = studyVariant(parent);
          if (!overrides.has(previous.variantOf || id) && !(pendingTask.answers || {})[id] && isCorrection(previous, current)) {
            pendingTask.questionSnapshot[id] = clone(current);
            bank.BY_ID[id] = current;
            correctedSnapshot = true;
            return;
          }
          bank.BY_ID[id] = previous;
        });
        if (correctedSnapshot) save(latest);
        onReady(bank);
      }
      if (!pending) { finish(); return; }
      files.forEach(function (f) {
        var sc = document.createElement('script');
        sc.src = 'data/' + f + '.js';
        sc.onload = function () { if (--pending === 0) finish(); };
        sc.onerror = function () { if (--pending === 0) finish(); };
        document.head.appendChild(sc);
      });
    };
    /* catalog.js 加载失败也要回调，否则界面永远停在「加载中」 */
    s0.onerror = function () { onReady({ QUESTIONS: [], BY_ID: {} }); };
    document.head.appendChild(s0);
  }

  return {
    TV_KEY: TV_KEY, CFG_KEY: CFG_KEY, APP_KEY: APP_KEY, EST_SEC: EST_SEC, LETTERS: LETTERS,
    CORE_VER: CORE_VER,
    storage: storage, setStorage: setStorage,
    family: family, useChild: useChild, withChild: withChild, familyWork: familyWork,
    defaults: defaults, load: load, save: save, saveConfig: saveConfig,
    bumpClock: bumpClock, requestForce: requestForce, resetAll: resetAll,
    merge: merge, clone: clone, esc: esc,
    nowOf: nowOf, dayKey: dayKey, inActiveWindow: inActiveWindow,
    fmtDuration: fmtDuration, fmtClock: fmtClock,
    dailyRec: dailyRec, dailyDone: dailyDone, dailyRemainingQuestions: dailyRemainingQuestions,
    qStat: qStat, currentAccuracy: currentAccuracy, adjustDifficulty: adjustDifficulty,
    buildPool: buildPool, pickQuestions: pickQuestions, contentKey:contentKey, familyKey:familyKey, mergeProgress:mergeProgress,
    judge: judge, answerText: answerText,
    remainingWatchSeconds: remainingWatchSeconds,
    tick: tick, buildTask: buildTask, taskStats: taskStats, taskPassed: taskPassed,
    submitAnswer: submitAnswer, finishTask: finishTask, recordResult: recordResult,
    kpStats: kpStats, dailySeries: dailySeries, unitOptions: unitOptions,
    appState: appState, saveAppState: saveAppState,
    loadBank: loadBank,
    /* 配置自愈的两个函数也导出去，方便自测直接断言 */
    fixSubjects: fixSubjects, fixTypes: fixTypes
  };
});
