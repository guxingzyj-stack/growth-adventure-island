/* 全屏弹层页面的启动脚本（真机用）
 *
 * 这个页面由安卓的悬浮窗 WebView 加载，里面**只有弹层**：
 *   电视画面那边是别的 App（视频），我们这边是盖在它上面的一整屏。
 *   所以这一页的背景必须是不透明的，否则会透出底下的视频。
 *
 * 跟电脑原型的区别：
 *   电脑：tv.html 一直开着，自己计时，到点自己弹层。
 *   真机：安卓服务负责计时，弹层是安卓拉起的一个全屏 WebView。
 *          状态通过 JSBridge 和 SharedPreferences 共享（见 tv-core.js 的存储适配层）。
 *
 * 与原生（安卓）的约定（window.KBAndroid）：
 *   get(key) / set(key, value) / remove(key)   存取 SharedPreferences
 *   notify(type, payload)                      type: 'finish' | 'empty' | 'log'
 *   closeGate()                                关掉悬浮窗
 */
(function () {
  'use strict';

  var C = window.KBTVCore;
  var G = window.KBGate;

  /* 原生拉起这一页时带 ?build=1：意思是「该弹题了，这批题还没建，现场建一批」。
   * 没有这个参数（比如网页里手工打开 gate.html）就只接着做没做完的那批。 */
  var BUILD = /[?&]build=1/.test(location.search);

  var family=C.family(); if(family)C.useChild(family.activeChildId||family.viewingIds[0]);
  var state = C.load();
  var bank = { QUESTIONS: [], BY_ID: {} };
  var A = window.KBAndroid || null;

  function notify(type, payload) {
    if (!A || typeof A.notify !== 'function') return;
    try { A.notify(type, payload || {}); } catch (e) { /* 忽略 */ }
  }

  function show(msg, sub) {
    /* 整屏提示 vs 弹层里的提示：
     *   弹层开着的时候（判分后的讲解）写弹层里；
     *   弹层没开的时候（刚打开在加载题库、刚做完已经收起），
     *   写进弹层里是看不见的——那种情况要写整屏提示块，孩子才看得到。 */
    if (G.isOpen && G.isOpen()) {
      var el = document.getElementById('gateNote');
      if (el) {
        el.className = 'gate-note show ok';
        el.innerHTML = '<div class="gn-title">' + msg + '</div>';
      }
      return;
    }
    if (G.setLoading) G.setLoading(msg, sub || '', false);
  }

  G.mount({
    getState: function () { return state; },
    getBank: function () { return bank; },
    onOpen: function () { notify('open'); },
    onEmpty: function () {
      show(state.rotationNotice || '当前范围暂时没有可用题目，请家长检查配题。');
      var holder=document.getElementById('gateLoading');if(holder&&!document.getElementById('rotationRetry')){var retry=document.createElement('button');retry.id='rotationRetry';retry.className='gbtn primary';retry.textContent='重新检查题目';retry.onclick=function(){retry.remove();state=C.load();G.open();};holder.appendChild(retry);retry.focus();}
      /* ⚠️ 把「为什么没有题」一起报上去。
         以前这里只报一个 'empty'，弹层就悄悄消失了，
         外面什么线索都没有——真机上就栽过：
         配置里的科目名被写坏成 "??"，题库一道都加载不到，
         表现是「到点弹层一开就没」，而服务、看门狗、崩溃记录全都正常。
         现在把题库实际加载了多少题报出去，一眼能看出是「题库没加载到」。 */
      notify('empty', {
        bankSize: (bank && bank.QUESTIONS) ? bank.QUESTIONS.length : 0,
        reason: state.rotationNotice || '题库里没有能出的题'
      });
      // 加载失败不等于做完，留在本页由家长处理。
    },
    onFinish: function (rec) {
      var next=C.familyWork(state.childId);
      if(window.KBAdventure){window.KBAdventure.finish(state,next,function(){
        if(next){location.reload();return;}
        notify('finish', { questions: rec.questions || 0, seconds: rec.seconds || 0 });
      });return;}
      if(next){show('接下来是'+next.name+'。');setTimeout(function(){location.reload();},1500);return;}
      show('本次练习完成');setTimeout(function(){notify('finish',{});},1500);
    }
  });

  function closeLater(ms) {
    setTimeout(function () {
      if (A && typeof A.closeGate === 'function') {
        try { A.closeGate(); } catch (e) { /* 忽略 */ }
      }
    }, ms);
  }

  /* 有没有要做的事？ */
  function hasWork() {
    if (state.gateState.pending) return 'pending';
    var sig = state.signal || {};
    if (sig.forceAt && sig.forceAt > (state.gateState.seenForceAt || 0)) return 'forced';
    if (state.gateState.force) return 'forced';
    return '';
  }

  /* 学习/诊断已有原生任务，等真正进入普通练习时才加载题库分片。 */
  var old = state.gateState.pending;
  var review = state.signal.reviewAt && state.signal.reviewAt > (state.gateState.seenReviewAt || 0);
  if(window.KBLearning && A && A.isNative() && ((old && old.flow && old.flow.stage !== 'practice') || (!old && state.gate.learning && state.gate.learning.enabled && !review))) {
      G.hideLoading();
      window.KBLearning.start({childId:state.childId || 'child-1',childName:state.childName || '',onPractice:function(){
        C.loadBank(function(nextBank){state=C.load();bank=nextBank;G.restore();});
      },onFinish:function(quiet){state=C.load();var next=C.familyWork(state.childId);var done=function(){if(next){location.reload();return;}notify('finish',{});};if(quiet)done();else window.KBAdventure.finish(state,next,done);}});
    return;
  }
  C.loadBank(function (b) {
    bank = b;
    state = C.load();
    var kind = hasWork();
    if (kind === 'pending') {
      /* 接着做上次没做完的 */
      if (!G.restore()) notify('empty');
      return;
    }
    if (kind === 'forced') {
      /* 原生那边说"该弹题了" */
      var r = C.tick(state);
      C.save(state);
      if (r.trigger) { G.open(); return; }
    }
    if (BUILD) {
      /* 原生说该弹，但这批题还没建 → 现在建一批。
       * 建不出来（没题可出）时 G.open 会回调 onEmpty，这里直接收工，不要再报一次。 */
      G.open();
      return;
    }
    /* 没活干：告诉原生关窗 */
    show('现在没有需要做的题目。');
    notify('empty');
    closeLater(1200);
  });
})();
