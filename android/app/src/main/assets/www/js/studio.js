(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); }, busy = false;
  function message(text, error) { $('#studioMessage').hidden = !text; $('#studioMessage').textContent = text;
    $('#studioMessage').classList.toggle('error', !!error); }
  function api(route, value) {
    return fetch(route, { method: value === undefined ? 'GET' : 'POST', headers: { 'Content-Type':'application/json','X-KB-Local':'1' },
      body: value === undefined ? undefined : JSON.stringify(value), cache:'no-store' }).then(function (r) { return r.json().then(function (j) {
        if (!r.ok) throw new Error(j.error || '请求失败'); return j;
      }); });
  }
  function run(fn) {
    if (busy) return; busy = true;
    document.querySelectorAll('button').forEach(function (el) { el.disabled = true; }); message('正在处理…');
    Promise.resolve().then(fn).catch(function (e) { message(e.message,true); }).then(function () {
      busy=false; document.querySelectorAll('button').forEach(function (el) { el.disabled=false; });
    });
  }
  function load() { return api('/api/local/config').then(function (s) {
    $('#studioBox').value=s.connectedBox; $('#studioModel').value=s.model;
    $('#studioStatus').textContent='DeepSeek 密钥：'+(s.configured?'已保存':'未配置')+'；连接：'+(s.verified?'已验证':s.verificationMessage||'待验证')+'；盒子口令：'+(s.hasBoxToken?'已配置':'未配置')+'。'+s.keyStorage+'。';
    $('#studioLan').textContent='电脑服务地址：'+s.lanUrls.join(' 或 ');
    $('#openParent').href=s.connectedBox+'/parent.html';
  }); }
  $('#studioForm').onsubmit=function(e){e.preventDefault();run(function(){
    var value={boxUrl:$('#studioBox').value.trim(),tvToken:$('#studioToken').value.trim(),apiKey:$('#studioKey').value.trim(),model:$('#studioModel').value.trim()};
    return api('/api/local/config',value).then(function(){ $('#studioKey').value='';$('#studioToken').value='';return load(); }).then(function(){message('连接设置已保存。密钥未返回到页面。');});
  });};
  $('#testBox').onclick=function(){run(function(){return api('/api/local/box-test',{}).then(function(s){message('盒子连接正常，当前 '+s.grade+' 年级。');});});};
  $('#testDeepSeek').onclick=function(){run(function(){return api('/api/local/test',{}).then(function(s){return load().then(function(){message('DeepSeek 连接验证通过：'+s.model);});});});};
  load().catch(function(e){message(e.message+' 请在电脑本机打开 http://127.0.0.1:8790/studio.html',true);});
})();
