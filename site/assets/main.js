(function(){
  var menu=document.getElementById('menu');
  var btn=document.querySelector('.menu-btn');
  if(btn&&menu){
    btn.addEventListener('click',function(){menu.classList.toggle('open')});
    menu.querySelectorAll('a').forEach(function(a){a.addEventListener('click',function(){menu.classList.remove('open')})});
  }
  var page=(location.pathname.split('/').pop()||'index.html');
  document.querySelectorAll('#menu a').forEach(function(a){if(a.getAttribute('href')===page)a.classList.add('active')});
})();
