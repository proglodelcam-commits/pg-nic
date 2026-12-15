if('serviceWorker' in navigator){
let refreshed=false;
navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!refreshed){refreshed=true;location.reload();}});
window.addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js').then(r=>r.update()).catch(()=>{});});
}

function markPage(){const hash=location.hash||'#inicio';document.querySelectorAll('.bottom-nav-new a').forEach(a=>{if(a.getAttribute('href')===hash)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});}
window.addEventListener('hashchange',markPage);markPage();
