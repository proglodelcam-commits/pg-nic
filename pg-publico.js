import {PG_CONFIG} from './pg-config.js';
let confirmed='',revision=0;
const $=id=>document.getElementById(id);
async function request(path,data={}){
 if(!PG_CONFIG.api||!/^https:\/\/[^/]+$/.test(PG_CONFIG.api)||PG_CONFIG.api==='https://pg-del-campo-agente.onrender.com')throw Error('Falta configurar la URL del NUEVO servidor del Club en pg-club-config.js. El servicio de BotsPG no se modifica.');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),65000);
 try{const r=await fetch(PG_CONFIG.api+path,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(data),cache:'no-store',signal:controller.signal});const text=await r.text();let d;try{d=JSON.parse(text);}catch{throw Error('El servidor publicado no tiene la versión V19. Publicá también los archivos del servidor.');}if(!r.ok)throw Error(d.error||'No se pudo completar la consulta.');return d;
 }catch(e){if(e.name==='AbortError')throw Error('El servidor tardó demasiado. Esperá un minuto y reintentá.');if(e instanceof TypeError)throw Error('No se pudo conectar con el servidor del Club. Revisá internet; el negocio debe comprobar Render y publicar V19.');throw e;}finally{clearTimeout(timer);}
}
function valid(tel){if(!/^[5678]\d{7}$/.test(tel))throw Error('Ingresá un WhatsApp de Nicaragua de 8 dígitos, sin +505.');return tel;}
function reset(){confirmed='';revision++;window.PG_clearClubState?.();}
/* Las estrellas y el pase de Wallet YA NO se consultan por esta via: sin PIN
   no se puede ver la tarjeta de nadie. De eso se encarga pg-club-panel.js
   (WhatsApp + PIN -> /club/pin/entrar y /club/tarjeta con el pase firmado). */
window.PGClub={reset,request,autorizado:tel=>confirmed===tel,pedido:d=>request('/club/pedido',{...d,invitado:confirmed!==d.tel})};
const phone=$('card-phone')||$('clientPhone');
/* Si el cliente cambia el numero, se borra lo que se estaba mostrando: las
   estrellas de un numero nunca quedan a la vista con otro numero escrito. */
phone?.addEventListener('input',()=>{phone.value=phone.value.replace(/\D/g,'').slice(0,8);reset();$('clientStampResult')?.replaceChildren();if($('card-summary'))$('card-summary').textContent='Consultá tu WhatsApp para ver tus estrellas.';if($('stars')){$('stars').replaceChildren();$('progress-fill').style.width='0%';}});
if($('request-form')){
 $('request-form').addEventListener('submit',e=>{e.preventDefault();const tel=$('request-phone').value,nombre=$('request-name').value.trim(),items=$('request-items').value.trim();try{valid(tel);if(!nombre||!items)throw Error('Completá nombre y productos con cantidades.');const text=['Hola PG del Campo. Solicitud de compra pendiente de confirmación.','Nombre: '+nombre,'WhatsApp: '+tel,'Productos: '+items,'Entrega: '+$('request-zone').value,'Dirección: '+$('request-address').value,'Precios y descuentos a confirmar por el negocio.'].join('\n');window.open('https://wa.me/50557973097?text='+encodeURIComponent(text),'_blank','noopener,noreferrer');$('request-status').textContent='Pedido preparado. Tocá Enviar en WhatsApp. La estrella se suma al confirmar el pago.';}catch(e){$('request-status').textContent=e.message;}});
}
