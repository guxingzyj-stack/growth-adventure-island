/* 真机上的「脑子」：只负责计时、判断该不该弹题
 *
 * 为什么要有这个页面：
 *   安卓那边只该干「开窗、关窗」这种笨活，**不要在 Kotlin 里重写一遍规则**——
 *   规则一写两份就一定会走样（生效时段、每日额度、难度自适应都在里面）。
 *   所以真机上跑一个隐藏的 WebView，里面还是同一份 js/tv-core.js，
 *   计时、判断、出题全都用它。安卓只在它说「该弹了」的时候拉起全屏遮罩。
 *
 * 它跟电脑原型的 tv.html 的区别：
 *   tv.html —— 电视画面 + 弹层都在一个页面里（电脑上看得见）
 *   brain.html —— 没有画面，只有一个看不见的计时循环，弹层由安卓另外拉起
 *
 * 它不需要题库：出题是弹层那边干的（gate.html 会加载题库）。
 *
 * 原生那边可以叫它：
 *   window.KBBrain.pause()    暂停计时（孩子在用我们自己的 App 时）
 *   window.KBBrain.resume()   恢复计时
 */
(function () {
  'use strict';

  var C = window.KBTVCore;
  var A = window.KBAndroid || null;
  var paused = false;
  var timer = null;

  function notify(type, payload) {
    if (!A || typeof A.notify !== 'function') return;
    try { A.notify(type, payload || {}); } catch (e) { /* 忽略 */ }
  }

  function tick() {
    var family;
    try { family=C.family(); } catch(e) { notify('log',{message:'家庭档案读取失败，停止计时'}); return; }
    if (family) return tickFamily(family);
    var s;
    try { s = C.load(); } catch (e) { return; }
    var now = Date.now();
    /* 暂停的时候，把时间戳钉在上一次的 lastTickAt 上：
     * 这样这一段不会被算成「看了电视」，
     * 但 lastTickAt 会被刷新，恢复之后不会突然冒出一大截时长。 */
    var ts = paused ? (s.gateState.lastTickAt || now) : now;
    var r;
    try { r = C.tick(s, ts); } catch (e) { return; }
    // 弹窗尚未建立任务时保留出题义务，加载失败或进程重启后仍须继续出题。
    if (r && r.trigger && !s.gateState.pending) s.gateState.force = true;
    try { C.save(s); } catch (e) { return; }
    if (r && r.trigger) {
      /* 家长点了「立刻弹题」也是走这条路（forceAt），
       * 暂停状态下也会生效——那是家长主动要求的，不该被拦。 */
      notify('trigger', { reason: r.reason || 'interval' });
    }
    return watchSnapshot(countdown(s, now), r && r.trigger, s.gateState.pending ? 'task' : 'outside', s.childId);
  }

  // null means no viewing clock is advancing. Use the same threshold as C.tick.
  function countdown(s, now) {
    if (paused || s.gateState.pending || !C.inActiveWindow(s, now)) return null;
    return C.remainingWatchSeconds(s);
  }
  function watchSnapshot(remaining, triggered, idleReason, childId) {
    return {
      clockReason: triggered ? 'due' : paused ? 'paused' : remaining === null ? idleReason : 'counting',
      countingChild: !triggered && remaining !== null ? (childId || '') : '',
      remainingSeconds: triggered ? null : remaining,
      delayMs: triggered || (remaining !== null && remaining <= 5) ? 1000 : 5000
    };
  }
  function tickFamily(family) {
    var now=Date.now(), trigger=false, earliest=null, earliestChild='', hasViewer=false, rows=family.children.map(function(child){return C.withChild(child.id,function(){return {child:child,state:C.load()};});});
    var work=rows.some(function(row){var s=row.state,g=s.gateState;return !!(g.pending||g.force||g.pendingDue||(s.signal.forceAt||0)>(g.seenForceAt||0));});
    rows.forEach(function(row){C.withChild(row.child.id,function(){
      var child=row.child,s=row.state,watching=family.viewingIds.indexOf(child.id)>=0&&child.enabled!==false&&!child.archived;
      if(paused||work||!watching)s.gateState.lastTickAt=now;
      var needed=s.gateState.force||(s.signal.forceAt||0)>(s.gateState.seenForceAt||0);
      var r=watching||s.gateState.pending||needed?C.tick(s,now):null;
      if(r&&r.trigger){if(!s.gateState.pending)s.gateState.force=true;trigger=true;}
      if (watching && !work) {
        hasViewer = true;
        var remaining = countdown(s, now);
        if (remaining !== null && (earliest === null || remaining < earliest)) {
          earliest = remaining;
          earliestChild = child.id;
        }
      }
      C.save(s);
    });});
    if(trigger)notify('trigger',{reason:'family-due'});
    return watchSnapshot(earliest, trigger, work ? 'task' : hasViewer ? 'outside' : 'no_viewers', earliestChild);
  }

  window.KBBrain = {
    pause: function () { try{if(!paused)tick();}finally{paused=true;} },
    resume: function () {
      /* 恢复计时的那一刻，把基准点钉到「现在」。
       *
       * 为什么必须钉：
       *   暂停期间（电视息屏、孩子在用我们自己的 App、正在答题），
       *   计时是停的，lastTickAt 也停在那儿不动。
       *   一恢复，下一次 tick 一减——「现在 - 暂停前」= 整段暂停时间，
       *   全被当成「看电视」加进去。息屏半小时回来就弹题，
       *   关机几小时开机就弹题——那不是「开机先做题」，那是把关机时间也算成了看电视。
       *
       * 钉到「现在」之后，那段空档不算数，计时从零继续。
       */
      paused = false;
      try {
        var family=C.family(); if(family){family.children.forEach(function(c){C.withChild(c.id,function(){var v=C.load();v.gateState.lastTickAt=Date.now();C.save(v);});});return;}
        var s = C.load();
        s.gateState.lastTickAt = Date.now();
        C.save(s);
      } catch (e) { /* 忽略 */ }
    },
    isPaused: function () { return paused; },
    tickNow: function () { var snapshot = tick(); return snapshot && snapshot.delayMs; },
    tickSnapshot: tick
  };

  function boot() {
    tick();
    // 安卓由前台服务每秒驱动；浏览器原型继续用页面定时器。
    if (!A || !A.isNative || !A.isNative()) timer = setInterval(tick, 1000);
    notify("brain-ready");
    /* 页面被隐藏也不停：服务在后台跑着，计时不能断 */
    document.addEventListener('visibilitychange', function () { tick(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
