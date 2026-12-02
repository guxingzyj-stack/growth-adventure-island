/* Child-facing empty states: short explanations; task actions stay with the caller. */
(function(){'use strict';
 function e(v){return window.KBTVCore.esc(String(v==null?'':v));}
 function render(container,options){
  container.innerHTML='<section class="child-state"><div class="child-state-picture"><img src="assets/adventure/guide-spirit-xingya-v1.png" alt="星芽"><span class="child-state-symbol" aria-hidden="true">'+(options.busy?'…':'Zz')+'</span></div><div class="child-state-copy"><h2>'+e(options.title)+'</h2><p>'+e(options.message)+'</p><div class="child-state-facts">'+(options.facts||[]).map(function(f){return '<div><b>'+e(f[0])+'</b><span>'+e(f[1])+'</span></div>';}).join('')+'</div><div class="learning-actions">'+options.actions.map(function(a,i){return '<button class="gbtn '+(i===0?'primary':'')+'" id="'+e(a.id)+'">'+e(a.label)+'</button>';}).join('')+'</div><p class="child-state-note" role="status">'+e(options.note||'')+'</p></div></section>';
  options.actions.forEach(function(a){container.querySelector('#'+a.id).onclick=a.run;});
 }
 window.KBChildState={render:render};
})();
