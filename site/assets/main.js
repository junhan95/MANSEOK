(function(){
  var menu=document.getElementById('menu');
  var btn=document.querySelector('.menu-btn');
  if(btn&&menu){
    function setOpen(o){menu.classList.toggle('open',o);btn.setAttribute('aria-expanded',o?'true':'false');btn.setAttribute('aria-label',o?'메뉴 닫기':'메뉴 열기');}
    btn.addEventListener('click',function(){setOpen(!menu.classList.contains('open'))});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&menu.classList.contains('open')){setOpen(false);btn.focus();}});
    menu.querySelectorAll('a').forEach(function(a){a.addEventListener('click',function(){setOpen(false)})});
  }
  var page=(location.pathname.split('/').pop()||'index.html');
  document.querySelectorAll('#menu a').forEach(function(a){if(a.getAttribute('href')===page)a.classList.add('active')});
})();
