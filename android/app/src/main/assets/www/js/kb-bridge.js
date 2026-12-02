/* 网页 ↔ 安卓原生桥接
 *
 * 干什么用的：
 *   真机上，配置和进度不能只放在 WebView 的 localStorage 里
 *   （国产 ROM 的「清理缓存」一按就没了）。要落到安卓的 SharedPreferences。
 *   这个文件负责把原生那套 KV 包装成网页认识的样子，
 *   让 js/tv-core.js 的存储适配层直接能用。
 *
 * 两套 KV 语义必须完全一致（key 名一模一样）：
 *   kb_tv_cfg_v1   配置层（家长端写）
 *   kb_tv_v2       状态层（电视端写）
 *   kb_state_v1    与桌面应用共享（做题记录 / 错题本）
 *
 * 电脑原型上这个文件什么都不做：
 *   只有检测到「真原生」才接管存储。检测方法 =
 *   window.KBAndroid 存在，且它自己说 isNative() === true。
 *   （网页里自己 new 一个 KBAndroid 模拟对象不算原生，否则原型会被误伤。）
 *
 * 用法（安卓侧在加载 tv-core.js 之前准备好接口）：
 *   window.KBAndroid = {
 *     isNative:   function () { return true; },
 *     get:        function (key) { return ...; },   // 返回字符串或 null
 *     set:        function (key, value) { ...; },
 *     remove:     function (key) { ...; },
 *     notify:     function (type, payload) { ...; },
 *     closeGate:  function () { ...; }
 *   };
 *   （安卓用 addJavascriptInterface 加进去的，get/set 都是同步调用，
 *     所以 tv-core.js 那边可以保持同步写法，不用改成 async。）
 *
 * 加载顺序：必须在 js/tv-core.js 之前引入。
 *   <script src="js/kb-bridge.js"></script>
 *   <script src="js/tv-core.js"></script>
 */
(function (root) {
  'use strict';

  /* 影子备份：原生那套出问题时，至少东西没丢。
   * 正常情况下它和原生保持一致（set/remove 都同步写一份），
   * 所以它只是「原生不可用时的兜底」，不是第二份数据源。 */
  var SHADOW_KEY = '__kb_shadow_v1';
  var shadow = null;
  var shadowBroken = false;

  function readShadow() {
    if (shadow) return shadow;
    shadow = {};
    if (shadowBroken) return shadow;
    try {
      var raw = root.localStorage ? root.localStorage.getItem(SHADOW_KEY) : null;
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') shadow = o;
      }
    } catch (e) { shadowBroken = true; }
    return shadow;
  }

  function writeShadow() {
    if (shadowBroken) return;
    try {
      if (root.localStorage) root.localStorage.setItem(SHADOW_KEY, JSON.stringify(shadow));
    } catch (e) { shadowBroken = true; }
  }

  /** 找到真正的原生对象；找不到就返回 null（电脑原型走 localStorage） */
  function findNative() {
    var a = root.KBAndroid;
    if (!a) return null;
    if (typeof a.isNative !== 'function') return null;
    try {
      return a.isNative() ? a : null;
    } catch (e) {
      return null;
    }
  }

  function log(msg) {
    try { if (root.console && root.console.warn) root.console.warn('[kb-bridge] ' + msg); } catch (e) { /* 忽略 */ }
    notifyNative('log', { message: String(msg) });
  }

  function notifyNative(type, payload) {
    var a = findNative();
    if (!a || typeof a.notify !== 'function') return;
    try { a.notify(type, payload || {}); } catch (e) { /* 忽略 */ }
  }

  /** 组装给 tv-core.js 用的存储适配器
   *
   *  这里有两条线要同时顾着：
   *   1. shadow —— 影子备份，正常情况下和原生一致，纯粹是「原生整个挂掉时」的兜底。
   *   2. pendingWrite / pendingRemove —— 记账本。
   *      只在「写原生失败了」的时候记一笔，等下次读到时补写回去。
   *
   *  为什么不能直接拿 shadow 顶替原生：
   *   原生说「这个键没有」，可能是它真没有，也可能是我们刚才那次写失败了。
   *   这两种情况必须分开——不然会出现两种翻车：
   *     · 写失败后，shadow 里的值被当成「原生已删」抹掉 → 孩子的记录丢了
   *     · 删成功后，shadow 里的旧值把已删的键复活 → 设置删不掉
   */
  function buildStorage(a) {
    var pendingWrite = {};   /* key -> 值：写原生失败，等着补写 */
    var pendingRemove = {};  /* key -> 1：删原生失败，等着补删 */

    return {
      mode: 'native',
      get: function (k) {
        var v;
        var err = false;
        try {
          v = a.get(k);
        } catch (e) {
          err = true;
        }
        if (err) {
          /* 原生整个读不了 → 只能拿影子顶上 */
          log('读取失败，改用备份：' + k);
          var s = readShadow();
          return Object.prototype.hasOwnProperty.call(s, k) ? s[k] : null;
        }
        if (v === undefined) v = null;
        if (v !== null) {
          /* 原生有值 → 原生说了算，清掉记账 */
          delete pendingWrite[k];
          delete pendingRemove[k];
          var s2 = readShadow();
          if (s2[k] !== v) { s2[k] = v; writeShadow(); }
          return v;
        }
        /* 原生说没有 */
        if (Object.prototype.hasOwnProperty.call(pendingWrite, k)) {
          /* 很可能是我们上次的写没落地 → 补写一次，再把值给出去 */
          var val = pendingWrite[k];
          try {
            a.set(k, val);
            delete pendingWrite[k];
          } catch (e) {
            log('补写失败，暂用备份：' + k);
          }
          return val;
        }
        if (pendingRemove[k]) {
          /* 之前删没成功 → 再删一次 */
          try { a.remove(k); } catch (e) { log('补删失败：' + k); }
          delete pendingRemove[k];
          var s3 = readShadow();
          if (Object.prototype.hasOwnProperty.call(s3, k)) { delete s3[k]; writeShadow(); }
          return null;
        }
        /* 真的没有：影子里的旧值要一起清掉，不能让它把删掉的键复活 */
        var s4 = readShadow();
        if (Object.prototype.hasOwnProperty.call(s4, k)) { delete s4[k]; writeShadow(); }
        return null;
      },
      set: function (k, v) {
        var s = readShadow();
        s[k] = v;
        writeShadow();
        try {
          a.set(k, v);
          delete pendingWrite[k];
          delete pendingRemove[k];
        } catch (e) {
          pendingWrite[k] = v;
          log('写入失败，已记账等补写：' + k);
        }
      },
      remove: function (k) {
        var s = readShadow();
        delete s[k];
        writeShadow();
        try {
          if (typeof a.remove === 'function') a.remove(k);
          else if (typeof a.set === 'function') a.set(k, '');
          delete pendingRemove[k];
          delete pendingWrite[k];
        } catch (e) {
          pendingRemove[k] = 1;
          log('删除失败，已记账等补删：' + k);
        }
      }
    };
  }

  var native = findNative();

  if (native) {
    /* 真机：接管存储 */
    try {
      root.KBStorage = buildStorage(native);
    } catch (e) { /* 忽略 */ }

    /* 把原生对象包一层再放出去，有两个原因：
     *   1. 不能直接改原生对象上的方法——注入进来的 Java 对象在 JS 里
     *      是被代理过的，赋新方法不一定生效。
     *   2. notify 的第二个参数：网页传的是对象，但安卓那边只收字符串
     *      （addJavascriptInterface 传对象会变成 "[object Object]"）。
     *      所以在这里统一 JSON.stringify 一下。 */
    var raw = native;
    root.KBAndroid = {
      isNative: function () { return true; },
      tutorEnabled: function () { return typeof raw.tutorEnabled === 'function' && raw.tutorEnabled(); },
      tutorStart: function (input) { return typeof raw.tutorStart === 'function' ? raw.tutorStart(JSON.stringify(input)) : '{"error":"请更新电视应用"}'; },
      tutorPoll: function (id) { return typeof raw.tutorPoll === 'function' ? raw.tutorPoll(id) : '{"state":"error","error":"请更新电视应用"}'; },
      tutorVoiceEnabled: function () { return typeof raw.tutorVoiceEnabled === 'function' && raw.tutorVoiceEnabled(); },
      tutorVoiceStart: function (input) { return raw.tutorVoiceStart(JSON.stringify(input)); },
      tutorVoicePoll: function (id) { return raw.tutorVoicePoll(id); },
      tutorVoiceCancel: function () { if(typeof raw.tutorVoiceCancel==='function')raw.tutorVoiceCancel(); },
      tutorHoldContext: function (input) { if(typeof raw.tutorHoldContext==='function')raw.tutorHoldContext(JSON.stringify(input)); },
      tutorHoldStart: function (input) { return raw.tutorHoldStart(JSON.stringify(input)); },
      tutorHoldPoll: function (id) { return raw.tutorHoldPoll(id); },
      tutorSpeak: function (input) { return raw.tutorSpeak(JSON.stringify(input)); },
      readQuestion: function (input) { return typeof raw.readQuestion==='function'?raw.readQuestion(JSON.stringify(input)):'{"error":"请更新电视应用"}'; },
      tutorSpeakPoll: function (id) { return raw.tutorSpeakPoll(id); },
      tutorStopSpeaking: function () { if(typeof raw.tutorStopSpeaking==='function')raw.tutorStopSpeaking(); },
      rewardBonus: function (id) { return typeof raw.rewardBonus === 'function' ? raw.rewardBonus(id) : 0; },
      learningPreparationVersion: function () {
        return typeof raw.learningPreparationVersion === 'function' ? raw.learningPreparationVersion() : null;
      },
      learningSnapshot: function (id) { return typeof raw.learningSnapshot === 'function' ? raw.learningSnapshot(id) : '{"error":"请更新电视应用"}'; },
      learningVisible: function () { return typeof raw.learningVisible === 'function' && raw.learningVisible(); },
      learningVideo: function (childId, taskId) { return raw.learningVideo(childId, taskId); },
      officialCourses: function(childId,taskId,mode){return typeof raw.officialCourses==='function'?raw.officialCourses(childId,taskId,mode):'{"error":"请更新电视应用后选择全科教材"}';},
      learningAction: function (input) { return typeof raw.learningAction === 'function' ? raw.learningAction(JSON.stringify(input)) : '{"error":"请更新电视应用"}'; },
      rewardSnapshot: function () { return typeof raw.rewardSnapshot === 'function' ? raw.rewardSnapshot() : '{}'; },
      rewardRequest: function (id, reward) { return typeof raw.rewardRequest === 'function' ? raw.rewardRequest(id, reward) : '{"error":"请更新电视应用"}'; },
      get: function (k) {
        try { return raw.get(k); } catch (e) { return null; }
      },
      set: function (k, v) {
        try { raw.set(k, v); } catch (e) { /* 忽略 */ }
      },
      remove: function (k) {
        try { raw.remove(k); } catch (e) { /* 忽略 */ }
      },
      notify: function (type, payload) {
        var s;
        try { s = (typeof payload === 'string') ? payload : JSON.stringify(payload || {}); }
        catch (e) { s = '{}'; }
        try { raw.notify(String(type), s); } catch (e) { /* 忽略 */ }
      },
      closeGate: function () {
        try { raw.closeGate(); } catch (e) { /* 忽略 */ }
      }
    };
  } else {
    /* 电脑原型：什么都不做，tv-core.js 会用 localStorage。
     * 但把 KBAndroid 的空壳留着，页面代码不用到处判断「有没有原生」。 */
    if (!root.KBAndroid) {
      root.KBAndroid = {
        isNative: function () { return false; },
        get: function () { return null; },
        set: function () { },
        remove: function () { },
        notify: function () { },
        closeGate: function () { }
      };
    }
  }

  root.KBBridge = {
    /* 'native' = 真机上（存储走原生）；'web' = 电脑原型（存储走 localStorage） */
    mode: native ? 'native' : 'web',
    /* 页面想知道「这台是不是真机」时用这个 */
    isNative: function () { return !!native; },
    /* 手动通知原生（页面里一般是直接用 KBAndroid.notify） */
    notify: notifyNative,
    /* 原生出问题时记下来的备份，原型下永远是空的 */
    shadowDump: function () { return readShadow(); }
  };
})(typeof window !== 'undefined' ? window : this);
