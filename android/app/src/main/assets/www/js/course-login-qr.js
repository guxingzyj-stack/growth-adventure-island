(function (options) {
  'use strict';
  function visible(el) {
    if (!el || !el.getClientRects().length) return false;
    for (var p = el; p && p.nodeType === 1; p = p.parentElement) {
      var style = getComputedStyle(p);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  }
  var waiting = document.getElementById('qr_waiting');
  var expired = document.getElementById('qr_expired');
  var success = document.getElementById('qr_success');
  if (!waiting || !expired || !success) return 'unavailable';
  // 手机已扫码时，任何自动或手动刷新都不撤销待确认会话。
  if (visible(success)) return 'pending';
  var panel = waiting.closest('.flx_passw_log');
  if (!visible(panel)) {
    if (!options.switchMode) return 'password';
    var toggle = document.querySelector('.flx_v_codebox');
    if (!toggle) return 'unavailable';
    toggle.click();
    if (visible(success)) return 'pending';
    if (!visible(panel)) return 'unavailable';
  }
  if (visible(expired)) {
    var refresh = expired.querySelector('.flx_c_refresh');
    if (options.refreshExpired && refresh) { refresh.click(); return 'refreshed'; }
    return 'expired';
  }
  return visible(waiting) ? 'waiting' : 'unavailable';
})
