/* Anuncios publicados por el panel: solo lectura pública, sin login de clientes. */
export async function conectar(render,contexto){
 const BASE='https://productos-globales-campo-default-rtdb.firebaseio.com';
 let recibido=false,tiempoReal=false,consulta=false;
 async function leer(){
  if(consulta||tiempoReal)return;consulta=true;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
  try{const r=await fetch(BASE+'/anuncios.json',{cache:'no-store',signal:controller.signal});
   if(!r.ok)throw Error('Lectura de anuncios no disponible');
   const data=await r.json();if(!tiempoReal){render(data||{});recibido=true;}
  }catch{if(!recibido&&!tiempoReal)render(null);}
  finally{clearTimeout(timeout);consulta=false;}
 }
 // La primera carga no depende de Firebase Auth ni de que cargue el SDK.
 leer();const respaldo=setInterval(leer,15000);
 window.addEventListener('online',leer);document.addEventListener('visibilitychange',()=>{if(!document.hidden)leer();});
 try{
  const [{initializeApp},{getDatabase,ref,onValue}]=await Promise.all([
   import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js'),
   import('https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js')]);
  const app=initializeApp({databaseURL:BASE,projectId:'productos-globales-campo'},'pg-promociones-v3');
  const db=getDatabase(app);
  onValue(ref(db,'anuncios'),s=>{tiempoReal=true;recibido=true;clearInterval(respaldo);render(s.val()||{});},()=>{tiempoReal=false;leer();});
  onValue(ref(db,'productos'),s=>contexto('productos',s.val()||{}),()=>{});
  onValue(ref(db,'config/empresa'),s=>contexto('empresa',s.val()||{}),()=>{});
 }catch{/* Si no carga el SDK, continúa la lectura pública cada 15 segundos. */}
}
