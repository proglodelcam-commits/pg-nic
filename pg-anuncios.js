const DB='https://productos-globales-campo-default-rtdb.firebaseio.com';
async function leer(path){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);try{const r=await fetch(DB+'/'+path+'.json',{cache:'no-store',signal:controller.signal});if(!r.ok)throw Error('No se pudo leer '+path);return r.json();}finally{clearTimeout(timer);}}
export function conectar(render,datos){let alive=true,loading=false;async function refresh(){if(!alive||loading)return;loading=true;try{render(await leer('anuncios'));}catch{render(null);}finally{loading=false;}}
refresh();leer('config/empresa').then(v=>datos('empresa',v||{})).catch(()=>{});leer('productos').then(v=>datos('productos',v||{})).catch(()=>{});
const timer=setInterval(()=>{if(!document.hidden)refresh();},60000);window.addEventListener('pagehide',()=>{alive=false;clearInterval(timer);},{once:true});return ()=>{alive=false;clearInterval(timer);};}
