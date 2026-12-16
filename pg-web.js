
const MODALIDAD_BOT="Vendemos únicamente en línea. Podes comprar nuestros productos en establecimientos a los que abastecemos";
function normalizarRespuestaBot(raw){
 let text=String(raw||'');
 const anterior=/(?:Nuestra tienda es 100% en línea[:.]?\s*)?(?:no tenemos|no contamos con|no existe|sin)\s+(?:un\s+)?local[^\n.!?]*[.!?]?\s*|Entregamos(?: tus pedidos| los pedidos| de| tus compras)?[^\n.!?]*1 a 3 días[^\n.!?]*[.!?]?\s*|(?:Preparamos tus productos|Preparamos cada pedido)[^\n.!?]*[.!?]?\s*/gi;
 const cambia=anterior.test(text);anterior.lastIndex=0;text=text.replace(anterior,'');
 if(cambia&&!text.includes(MODALIDAD_BOT))text=MODALIDAD_BOT+'.\n\n'+text.trim();
 if(/(?:saco la cuenta|subtotal)/i.test(text)&&! /cancelar/i.test(text))text+='\n\nEscribí *cancelar* para iniciar una nueva conversación.';
 return text;
}
if('serviceWorker' in navigator){
let refreshed=false;
navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!refreshed){refreshed=true;location.reload();}});
window.addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js').then(r=>r.update()).catch(()=>{});});
}

function markPage(){const hash=location.hash||'#inicio';document.querySelectorAll('.bottom-nav-new a').forEach(a=>{if(a.getAttribute('href')===hash)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});}
window.addEventListener('hashchange',markPage);markPage();

/* PG del Campo: bienvenida, anuncios y BotsPG; no modifica pedidos ni fidelidad. */
(function(){
'use strict';
const KYTE='https://pgdelcampo.catalog.kyte.site',BOT='https://pg-del-campo-agente.onrender.com/chat-web';
const $=id=>document.getElementById(id);let empresa={},productos={},conocimientoBot=null;
fetch('./pg-bot-conocimiento.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(d=>{conocimientoBot=d;}).catch(()=>{});
function elemento(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function enlace(raw){try{const u=new URL(String(raw||''));return u.protocol==='https:'?u.href:'';}catch{return '';}}
function imagen(raw){
 const s=String(raw||'');if(!s.startsWith('data:'))return enlace(s);
 const m=/^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i.exec(s);if(!m||m[2].length>16000000)return '';
 try{const b=atob(m[2].replace(/\s/g,'')),a=Uint8Array.from(b,c=>c.charCodeAt(0));
 const mime=m[1].toLowerCase().replace('jpg','jpeg');
 const valid=mime==='png'?a[0]===137&&a[1]===80&&a[2]===78&&a[3]===71:mime==='jpeg'?a[0]===255&&a[1]===216:mime==='gif'?b.startsWith('GIF8'):b.startsWith('RIFF')&&b.slice(8,12)==='WEBP';
 return valid?URL.createObjectURL(new Blob([a],{type:'image/'+mime})):'';
 }catch{return '';}
}
// Animación original, seguida de la pantalla de beneficios.
const intro=$('pantalla-bienvenida'),welcome=$('welcome-modal');let introCerrada=false;
function abrirBienvenida(){welcome.style.display='flex';welcome.classList.add('show');welcome.querySelector('.wm-close').focus();}
function cerrarIntro(){if(introCerrada)return;introCerrada=true;intro.classList.add('fade-out');setTimeout(()=>{intro.style.display='none';abrirBienvenida();},950);}
intro.addEventListener('click',cerrarIntro);setTimeout(cerrarIntro,4000);
function cerrarBienvenida(){welcome.classList.remove('show');welcome.style.display='none';$('chatbot-launcher').focus();}
welcome.querySelector('.wm-close').addEventListener('click',cerrarBienvenida);
welcome.querySelector('.wm-cta').addEventListener('click',cerrarBienvenida);
welcome.addEventListener('click',e=>{if(e.target===welcome)cerrarBienvenida();});
welcome.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const items=[...welcome.querySelectorAll('button')];if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus();}});
// Anuncios: contenido insertado como texto, imágenes raster verificadas y enlaces HTTPS.
let timer,index=0,total=0,blobURLs=[];const box=$('carrusel-container');
function ir(n){if(!total)return;index=(n+total)%total;const track=box.querySelector('.carrusel-track');if(track)track.style.transform='translateX(-'+index*100+'%)';box.querySelectorAll('.carrusel-dot').forEach((d,i)=>{d.classList.toggle('active',i===index);d.setAttribute('aria-current',String(i===index));});}
function pausar(){clearInterval(timer);}function continuar(){pausar();if(total>1)timer=setInterval(()=>{if(!document.hidden)ir(index+1);},4500);}
function render(anuncios){
 pausar();blobURLs.forEach(u=>URL.revokeObjectURL(u));blobURLs=[];index=0;
 const activos=Object.values(anuncios||{}).filter(a=>a&&typeof a==='object'&&a.activo!==false);
 total=activos.length;box.replaceChildren();
 if(!total){box.append(elemento('div','carrusel-empty',anuncios===null?'No se pudieron cargar los anuncios. Podés consultar promociones por WhatsApp.':'Próximamente más promociones'));return;}
 for(let i=activos.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[activos[i],activos[j]]=[activos[j],activos[i]];}
 const wrap=elemento('div','carrusel-wrap'),track=elemento('div','carrusel-track');wrap.append(track);
 activos.forEach(a=>{
 const slide=elemento('div','carrusel-slide');if(/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(a.fondo||''))slide.style.background=a.fondo;
 let content=slide;const href=enlace(a.enlace);if(href){content=elemento('a');content.href=href;content.target='_blank';content.rel='noopener noreferrer';slide.append(content);}
 const img=imagen(a.imagen);if(img){const im=elemento('img');im.src=img;im.alt=String(a.titulo||'Promoción PG del Campo');im.loading='lazy';content.append(im);if(img.startsWith('blob:'))blobURLs.push(img);}
 else if(a.tipo==='video'&&enlace(a.url)){
 const u=new URL(a.url);if(['www.youtube.com','www.youtube-nocookie.com','player.vimeo.com'].includes(u.hostname)&&/^\/(embed\/|video\/)/.test(u.pathname)){
 const frame=elemento('iframe');frame.src=u.href;frame.title=String(a.titulo||'Video promocional');frame.loading='lazy';frame.setAttribute('allowfullscreen','');content.append(frame);
 }else if(/\.(mp4|webm)(?:\?|$)/i.test(u.href)){const v=elemento('video');v.src=u.href;v.controls=true;v.preload='metadata';content.append(v);}else{const v=elemento('a',null,'▶ Ver anuncio en video');v.href=u.href;v.target='_blank';v.rel='noopener noreferrer';content.append(v);}}
 else{const t=elemento('div',null,a.titulo||'PG del Campo');t.style.cssText='width:100%;min-height:180px;display:grid;place-items:center;padding:25px;background:#1b382b;color:#f4e7c7;text-align:center';content.append(t);}
 if(a.titulo||a.descripcion){const overlay=elemento('div','slide-overlay');if(a.titulo)overlay.append(elemento('h3',null,a.titulo));if(a.descripcion)overlay.append(elemento('p',null,a.descripcion));content.append(overlay);}track.append(slide);
 });
 if(total>1){[['prev','‹',-1,'Anuncio anterior'],['next','›',1,'Anuncio siguiente']].forEach(([cls,text,dir,label])=>{const b=elemento('button','carrusel-btn '+cls,text);b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',()=>{ir(index+dir);continuar();});wrap.append(b);});}
 box.append(wrap);
 if(total>1){const dots=elemento('div','carrusel-dots');activos.forEach((_,i)=>{const d=elemento('button','carrusel-dot');d.type='button';d.setAttribute('aria-label','Ir al anuncio '+(i+1));d.addEventListener('click',()=>{ir(i);continuar();});dots.append(d);});box.append(dots);}
 ir(0);continuar();
}
box.addEventListener('mouseenter',pausar);box.addEventListener('mouseleave',continuar);box.addEventListener('focusin',pausar);box.addEventListener('focusout',continuar);
let touchX;box.addEventListener('touchstart',e=>{touchX=e.touches[0].clientX;pausar();},{passive:true});box.addEventListener('touchend',e=>{const diff=e.changedTouches[0].clientX-touchX;if(Math.abs(diff)>40)ir(index+(diff<0?1:-1));continuar();},{passive:true});
import('./pg-anuncios.js').then(m=>m.conectar(render,(key,value)=>{if(key==='empresa')empresa=value;else productos=value;})).catch(()=>render(null));
// Bot de respuestas fijas. Solo memoria de la página; no acceso a credenciales ni almacenamiento.
const chat=$('chatbot-window'),launcher=$('chatbot-launcher'),input=$('texto'),hist=$('historial'),send=$('btn-enviar');let busy=false;
const sesion='web-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2));
function toggle(open){const show=typeof open==='boolean'?open:chat.style.display!=='flex';chat.style.display=show?'flex':'none';launcher.setAttribute('aria-expanded',String(show));if(show)input.focus();else launcher.focus();}
launcher.addEventListener('click',()=>toggle());chat.querySelector('.btn-close-bot').addEventListener('click',()=>toggle(false));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!introCerrada)cerrarIntro();else if(welcome.classList.contains('show'))cerrarBienvenida();else toggle(false);}});
function formato(parent,text){
 parent.replaceChildren();const str=String(text||'').replace(/https:\/\/[^\s<>"']*(?:\.catalog)?\.kyte\.site[^\s<>"']*/gi,KYTE).replace(/https:\/\/proglodelcam-commits\.github\.io\/pg-nic\/[^\s<>"']*/gi,KYTE);
 const rx=/https:\/\/[^\s<>"']+/g;let pos=0,m;
 while((m=rx.exec(str))){parent.append(document.createTextNode(str.slice(pos,m.index)));const a=elemento('a',null,m[0]);a.href=enlace(m[0]);a.rel='noopener noreferrer';a.target='_blank';a.style.color='inherit';parent.append(a);pos=m.index+m[0].length;}parent.append(document.createTextNode(str.slice(pos)));
}
function mensaje(text,role='ia'){const p=elemento('div','mensaje '+role);formato(p,text);hist.append(p);hist.scrollTop=hist.scrollHeight;return p;}
const saludoOriginal=hist.querySelector('.mensaje.ia');if(saludoOriginal)formato(saludoOriginal,'¡Hola! Soy BotsPG, asistente de PG del Campo. '+MODALIDAD_BOT+'.\n\nPodés comprar en la única tienda: '+KYTE+'\nEn Mi Tarjeta consultás tus estrellas y guardás tu pase en Google Wallet, sin catálogo ni carrito.');
function contexto(){const lines=[
 'PG del Campo. Única tienda y catálogo para compras: '+KYTE,
 "Vendemos únicamente en línea. Podes comprar nuestros productos en establecimientos a los que abastecemos",
 'NO existe la sección Pedido ni un botón Pedido en la navegación. Nunca indiques tocar Pedido abajo ni cambiar a otra tienda.',
 'Mi Tarjeta es solo el monedero de fidelidad: el cliente recurrente consulta estrellas confirmadas, ve el progreso hacia la décima compra y guarda su pase en Google Wallet. Mi Tarjeta NO tiene catálogo ni carrito; todas las compras se hacen en la única tienda Kyte.',
 'No añadas explicaciones sobre ausencia de local, retiro, plazos ni frescura a las respuestas. No inventes nombres ni direcciones de establecimientos; se publicarán posteriormente.',
 'Responsabilidad ambiental: usando menos papel, se talan menos árboles. Sí enviamos recibos digitales por WhatsApp para reducir el uso de papel.',
 'Atención humana: https://wa.me/50557973097'];
 if(conocimientoBot&&Array.isArray(conocimientoBot.reglas)){lines.push('Rol: '+String(conocimientoBot.rol));conocimientoBot.reglas.forEach(r=>lines.push(String(r)));}
 Object.values(productos).filter(p=>p&&p.visible!==false).slice(0,200).forEach(p=>lines.push(String(p.nombre||'Producto')+' | Precio: C$ '+Number(p.precio||0).toFixed(2)+' | '+(p.controla_stock===false||Number(p.stock)>0?'Disponible':'Agotado')));
 return lines.join('\n');}
function consultaActual(text){
 const q=String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const entrega="Vendemos únicamente en línea. Podes comprar nuestros productos en establecimientos a los que abastecemos";
 if(/recibo|factura|papel|arbol|ambiental/.test(q))return 'Promovemos el uso responsable del papel: usando menos papel, se talan menos árboles. Sí enviamos recibos digitales por WhatsApp para reducir el uso de papel. Para consultar un comprobante, contactá al negocio: https://wa.me/50557973097';
 if(/local|ubicacion|direccion|retir|recoger|recogida|tienda fisica|entrega|envio|domicilio|cuanto tarda|dias/.test(q))return entrega+'\nComprá en nuestra única tienda: '+KYTE+'\nPara coordinar la entrega: https://wa.me/50557973097';
 if(/wallet|pase|tarjeta|estrella|fidelidad/.test(q))return 'Si ya sos cliente recurrente, entrá a Mi Tarjeta: ahí consultás tus estrellas confirmadas, el progreso hacia la décima compra y guardás tu pase en Google Wallet. No existe una sección Pedido en el menú.\nTodas las compras se hacen en la única tienda: '+KYTE+'\n'+entrega;
 return null;
}
function respuestaActual(raw){
 let t=String(raw||'');
 t=t.replace(/[^\n.!?]*tarjeta[^\n.!?]*(?:solo|[uú]nicamente)[^\n.!?]*(?:consultar|consulta|ver estrellas)[^\n.!?]*[.!?]?/gi,' En Mi Tarjeta el cliente recurrente consulta sus estrellas y guarda su pase en Google Wallet. Las compras se hacen en la única tienda Kyte.');
 t=t.replace(/\(?si no lo ves[^\n]*?(?:Pedido[^\n]*?(?:tienda|abajo)|tienda)[.!?)]*/gi,'Podés comprar desde Mi Tarjeta o en la única tienda Kyte.');
 t=t.replace(/[^\n.!?]*(?:toc[aá]|puls[aá]|presion[aá]|haz clic|hac[eé] clic)[^\n.!?]*(?:[“"']Pedido[”"']|secci[oó]n (?:de )?Pedido|apartado (?:de )?Pedido)[^\n.!?]*[.!?]?/gi,' Comprá desde Mi Tarjeta o en la única tienda Kyte.');
 t=normalizarRespuestaBot(t);
 return t;
}
async function pedirBot(texto,esperaMs){
 const controller=new AbortController(),t=setTimeout(()=>controller.abort(),esperaMs);
 try{
  const r=await fetch(BOT,{method:'POST',headers:{'Content-Type':'text/plain','Accept':'application/json'},cache:'no-store',signal:controller.signal,body:JSON.stringify({mensaje:texto,contexto:contexto(),sesion})});
  if(!r.ok)throw Error('HTTP '+r.status);
  const d=await r.json();
  if(!d||typeof d!=='object')throw Error('Respuesta no válida');
  return d;
 }finally{clearTimeout(t);}
}
async function despertar(){try{await fetch(BOT.replace(/\/chat-web$/,'/ping'),{cache:'no-store'});}catch{}}
async function enviar(){
 const text=input.value.trim();
 if(!text||busy)return;
 busy=true;send.disabled=true;
 mensaje(text,'usuario');input.value='';
 const pending=mensaje('Consultando a BotsPG…');
 const fija=consultaActual(text);
 if(fija){formato(pending,fija);busy=false;send.disabled=false;hist.scrollTop=hist.scrollHeight;return;}
 let d=null,motivo='';
 try{d=await pedirBot(text,30000);}
 catch(e){
  motivo=(e&&e.name==='AbortError')?'timeout':'red';
  // Render gratuito se suspende: se despierta el servicio y se reintenta una sola vez.
  await despertar();
  try{d=await pedirBot(text,45000);}
  catch(e2){motivo=(e2&&e2.name==='AbortError')?'timeout':'red';}
 }
 if(d&&d.respuesta){
  formato(pending,respuestaActual(d.respuesta));
  if(d.derivacion==='whatsapp'&&!String(d.respuesta).includes('wa.me'))mensaje('Atención humana: https://wa.me/50557973097');
 }else{
  const wa='\nhttps://wa.me/50557973097?text='+encodeURIComponent('Hola PG del Campo. Mi consulta es: '+text);
  formato(pending,(motivo==='timeout'
   ?'BotsPG está tardando más de lo normal. Esperá un momento y volvé a enviar tu consulta.'
   :'No logramos conectar con BotsPG. Revisá tu conexión a internet y volvé a intentar.')
   +'\nSi el problema sigue, escribinos por WhatsApp:'+wa+'\nComprá en Kyte: '+KYTE);
 }
 busy=false;send.disabled=false;hist.scrollTop=hist.scrollHeight;
}
// Despierta el servicio al abrir la página, antes de que el cliente pregunte.
addEventListener('load',()=>{despertar();},{once:true});
send.addEventListener('click',enviar);input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();enviar();}});
})();

(function(){const $=id=>document.getElementById(id);
 // Instalación: diálogo nativo si está disponible, instrucciones si no.
 const install=$('installBtn'),msg=$('install-status');let deferred=null;
 function instalada(){return window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;}
 function actualizarInstalacion(){if(instalada()){install.textContent='✓ App instalada';install.disabled=true;msg.textContent='Ya estás usando PG del Campo como app.';}}
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;install.disabled=false;install.textContent='📲 Instalar PG del Campo como app';msg.textContent='Instalá el acceso directo sin pasar por una tienda de aplicaciones.';});
 window.addEventListener('appinstalled',()=>{deferred=null;install.textContent='✓ App instalada';install.disabled=true;msg.textContent='PG del Campo se instaló. Buscala entre tus aplicaciones.';});
 install.addEventListener('click',async()=>{
  if(deferred){const prompt=deferred;deferred=null;try{await prompt.prompt();const choice=await prompt.userChoice;msg.textContent=choice.outcome==='accepted'?'Instalación aceptada. Esperá la confirmación del navegador.':'No se instaló. Podés intentarlo desde el menú del navegador.';}catch{msg.textContent='Usá el menú del navegador y seleccioná Instalar app o Añadir a pantalla de inicio.';}return;}
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  msg.textContent=ios?'En Safari: tocá Compartir y luego “Añadir a pantalla de inicio”.':'En Chrome o Edge: abrí el menú ⋮ o … y elegí “Instalar app” o “Añadir a pantalla de inicio”, si está disponible. Si no aparece, abrí esta web por HTTPS fuera del navegador de WhatsApp.';
 });actualizarInstalacion();
})();