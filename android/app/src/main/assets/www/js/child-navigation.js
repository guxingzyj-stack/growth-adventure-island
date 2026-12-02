/* 根据控件实际位置移动遥控焦点；滚动区域中的目标也会自动进入视野。 */
(function(){'use strict';
 window.KBChildFocus={move:function(list,key){
  list=list.filter(function(b){return !b.disabled&&b.getClientRects().length&&!b.closest('[hidden]');});
  var current=document.activeElement,index=list.indexOf(current);if(index<0){if(list[0])list[0].focus();return;}
  var r=current.getBoundingClientRect(),cx=(r.left+r.right)/2,cy=(r.top+r.bottom)/2,vertical=key==='ArrowUp'||key==='ArrowDown',sign=key==='ArrowUp'||key==='ArrowLeft'?-1:1,best=null,score=Infinity;
  list.forEach(function(b){if(b===current)return;var t=b.getBoundingClientRect(),x=(t.left+t.right)/2,y=(t.top+t.bottom)/2,along=sign*(vertical?y-cy:x-cx),across=Math.abs(vertical?x-cx:y-cy);if(along<=2)return;
   var overlap=vertical?Math.min(r.right,t.right)-Math.max(r.left,t.left):Math.min(r.bottom,t.bottom)-Math.max(r.top,t.top);
   var n=along+across*2+(overlap>0?0:10000);if(n<score){score=n;best=b;}
  });if(best)best.focus();
 }};
})();
