/* 家长验证会话只保存在当前浏览器会话；密码不写入浏览器存储。 */
(function () {
  'use strict';
  var saved = null, active = null;
  try { saved = JSON.parse(sessionStorage.getItem('kb_parent_session') || 'null'); } catch (_) {}
  // 只长期记住设备地址；管理会话限当前浏览器会话，密码与初始化口令均不长期保存。
  function connection() {
    var value;
    try { value = JSON.parse(sessionStorage.getItem('kb_parent_connection') || localStorage.getItem('kb_parent_device') || 'null'); } catch (_) {}
    return value && value.base ? {base:value.base,token:''} : null;
  }
  function rememberConnection(conn) {
    var value = JSON.stringify({base:conn.base});
    try { sessionStorage.setItem('kb_parent_connection', value); localStorage.setItem('kb_parent_device', value); } catch (_) {}
  }
  function headers(base) { return saved && saved.base === base ? { 'X-KB-Parent': saved.session } : {}; }
  function remember(base, session, actor) { saved = { base: base, session: session, actor:actor || null }; sessionStorage.setItem('kb_parent_session', JSON.stringify(saved)); }
  function expire() { saved = null; sessionStorage.removeItem('kb_parent_session'); window.dispatchEvent(new Event('kb-parent-expired')); }
  function errorText(error) {
    var text = error && error.message || String(error || '');
    if (/Failed to fetch|fetch failed|NetworkError|Load failed|network request failed/i.test(text)) return '连接暂时中断，请确认手机和电视在同一网络、电视已开机，再点“重新读取”。';
    if (/AbortError|TimeoutError|aborted|timed out/i.test(text)) return '连接超时，请确认电视已开机并连接同一网络后重试。';
    return text || '暂时无法完成，请重试。';
  }
  function ensure(conn, selector) {
    if (active) return active;
    var mount = document.querySelector(selector || '#parentAuthMount');
    if (!mount) { mount = document.createElement('div'); mount.id = 'parentAuthMount'; document.querySelector('.pwrap').prepend(mount); }
    function api(path, body) {
      return fetch(conn.base + path, { method: body === undefined ? 'GET' : 'POST', cache: 'no-store',
        headers: Object.assign({ 'X-KB-Token': conn.token, 'Content-Type': 'application/json' }, headers(conn.base)),
        body: body === undefined ? undefined : JSON.stringify(body), signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined
      }).then(function (r) {
        if (r.status === 404) throw new Error('电视版本不支持家长密码登录，请更新电视应用。');
        return r.json().then(function (v) { if (!r.ok) throw new Error(v.error || '家长验证失败'); return v; });
      });
    }
    active = api('/api/parent-auth').then(function (state) {
      if (typeof state.configured !== 'boolean' || typeof state.authorized !== 'boolean') throw new Error('电视未返回有效的家长验证状态，请更新应用后重试。');
      if (state.authorized) { if(saved)remember(conn.base,saved.session,state.actor); mount.innerHTML = ''; return; }
      if (!state.configured && !state.setupAllowed) {
        mount.innerHTML = '<section class="pcard auth-card"><h2>首次设置家长密码</h2><p>请扫描电视“手机管理”中的二维码，或在电视“家长入口”先设置密码。设置完成后，收藏这个链接，以后直接用管理密码登录。</p></section>';
        throw new Error('尚未设置家长管理密码，请先在电视完成首次设置或重新扫码。');
      }
      return new Promise(function (resolve, reject) {
        mount.innerHTML = '<section class="pcard auth-card"><h2>' + (state.configured ? '家长验证' : '创建家长管理密码') + '</h2><p class="pdesc">' +
          (state.configured ? '请输入自己的家长账号和 6 位密码。旧版升级的原账号是“家长”，原密码继续使用。' : '首次使用请设置 6 位数字密码。以后打开收藏链接，只需使用这个管理密码。') +
          '</p><form id="parentAuthForm">' + (state.accountsSupported ? '<label class="pfield"><span>家长账号</span><input id="parentUsername" type="text" maxlength="20" autocomplete="username" value="家长" required></label>' : '') + '<label class="pfield"><span>家长管理密码</span><input id="parentPin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="' +
          (state.configured ? 'current-password' : 'new-password') + '" required></label>' + (!state.configured ? '<label class="pfield"><span>再次输入密码</span><input id="parentPinRepeat" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required></label>' : '') +
          '<p class="auth-message" role="status"></p><button class="pbtn primary" type="submit">' + (state.configured ? '验证并进入' : '创建并进入') +
          '</button></form><button class="pbtn" id="cancelParentAuth" type="button">返回连接</button></section>';
        var form = mount.querySelector('form'), message = mount.querySelector('.auth-message');
        var username=mount.querySelector('#parentUsername');
        if(username){try{username.value=localStorage.getItem('kb_parent_login_name')||'家长';}catch(_){} }
        mount.querySelector('#cancelParentAuth').onclick = function () { mount.innerHTML = ''; reject(new Error('家长验证已取消，可重新连接。')); };
        form.onsubmit = function (event) {
          event.preventDefault(); var button = form.querySelector('button'); button.disabled = true; message.textContent = '正在验证…';
          var input = { pin: mount.querySelector('#parentPin').value };
          if(username)input.username=username.value.trim();
          if (!state.configured) input.confirmation = mount.querySelector('#parentPinRepeat').value;
          api('/api/parent-auth/' + (state.configured ? 'unlock' : 'setup'), input).then(function (value) {
            if (!value.session) throw new Error('验证未完成，请重试');
            remember(conn.base, value.session, value.actor); if(!state.configured)try{sessionStorage.setItem('kb_first_setup','1');}catch(_){} if(username)try{localStorage.setItem('kb_parent_login_name',input.username);}catch(_){} form.reset(); mount.innerHTML = ''; resolve();
          }).catch(function (error) {
            message.textContent = errorText(error); form.querySelector('#parentPin').value = ''; button.disabled = false;
            if (!state.configured) api('/api/parent-auth').then(function (latest) {
              if (!latest.configured) return;
              state.configured = true; var repeat = mount.querySelector('#parentPinRepeat'); if (repeat) { repeat.required = false; repeat.closest('label').hidden = true; }
              button.textContent = '验证并进入'; message.textContent = '密码已设置，请输入刚才的密码完成验证。';
            }).catch(function () {});
          });
        };
      });
    }).then(function () { rememberConnection(conn); active = null; }, function (error) { active = null; throw new Error(errorText(error)); });
    return active;
  }
  function lock(conn) {
    return fetch(conn.base + '/api/parent-auth/lock', { method: 'POST', headers: Object.assign({ 'X-KB-Token': conn.token, 'Content-Type': 'application/json' }, headers(conn.base)), body: '{}' })
      .then(function (r) { if (!r.ok) throw new Error('结束管理未成功，请检查网络'); expire(); });
  }
  window.KBParentAuth = { errorText:errorText, ensure: ensure, headers: headers, expire: expire, lock: lock, connection: connection, accept:remember, actor:function(){return saved&&saved.actor;} };
  if (window.visualViewport) {
    var initialHeight = window.visualViewport.height;
    window.visualViewport.addEventListener('resize', function () {
      var editing = /^(INPUT|TEXTAREA)$/.test(document.activeElement && document.activeElement.tagName);
      document.body.classList.toggle('keyboard-open', editing && window.visualViewport.height < initialHeight - 120);
    });
    window.addEventListener('focusout', function () { if (!/^(INPUT|TEXTAREA)$/.test(document.activeElement && document.activeElement.tagName)) document.body.classList.remove('keyboard-open'); });
  }
})();
