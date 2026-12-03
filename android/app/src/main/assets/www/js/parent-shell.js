(function(){'use strict';
 var title=document.getElementById('parentPageTitle');
 function ensureBrand(){
  var nav=document.querySelector('.parentbody .bottom-nav');
  if(!nav||nav.querySelector('.sidebar-brand'))return;
  var brand=document.createElement('div');
  brand.className='sidebar-brand';
  brand.innerHTML='<span class="brand-leaf" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M19 4C11 4 6 8.5 5 16c3.5-.5 7.5-.5 10.5-3.5S19 7.5 19 4ZM5 16c-.5 1.8-.8 3.2-1 4m1-4c2.8-2.8 5.8-4.5 9.5-5.5"/></svg></span><div><strong>成长冒险岛</strong><small>家庭守护中心</small></div>';
  nav.insertBefore(brand,nav.firstChild);
  var foot=document.createElement('div');
  foot.className='sidebar-foot';
  foot.id='sidebarFoot';
  foot.textContent='护眼森林版 · 局域网直连';
  nav.appendChild(foot);
 }
 function sync(){
  var page=document.body.dataset.page;
  if(title&&document.getElementById('settingsForm'))title.textContent=page==='setup'?'学习与观看规则':(page==='device'?'设备与更新':'今日成长');
  document.querySelectorAll('#pTabs [data-page]').forEach(function(b){if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  var foot=document.getElementById('sidebarFoot');
  if(foot){var ready=document.body.dataset.ready==='true';foot.textContent=ready?'🟢 电视已连线 · 数据实时同步':'⚪ 等待连接电视';}
 }
 document.addEventListener('click',function(e){
  var jump=e.target.closest('[data-parent-jump]');
  if(jump){var tab=document.querySelector('#pTabs [data-page="'+jump.dataset.parentJump+'"]');if(tab)tab.click();return;}
  var preset=e.target.closest('[data-time-preset]');
  if(preset){var parts=preset.dataset.timePreset.split(','),f=document.getElementById('cfgFrom'),t=document.getElementById('cfgTo');if(f&&t&&parts.length===2){f.value=parts[0];t.value=parts[1];f.dispatchEvent(new Event('input',{bubbles:true}));t.dispatchEvent(new Event('input',{bubbles:true}));}}
 });
 ensureBrand();
 new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-page','data-ready']});
 sync();
})();
