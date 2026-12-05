/* Consulta de fidelidad: los mismos campos que la Tarjeta existente. Solo lectura. */
const cfg={apiKey:'AIzaSyBfPmfE6axd_W0Z80b0L-Jbjy6q7l9_NTk',authDomain:'productos-globales-campo.firebaseapp.com',databaseURL:'https://productos-globales-campo-default-rtdb.firebaseio.com',projectId:'productos-globales-campo'};
let conexion;
async function conectar(){
 if(!conexion)conexion=Promise.all([
 import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js'),
 import('https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js'),
 import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js')]).then(async([a,d,u])=>{
 const app=a.initializeApp(cfg,'pg-consulta-club-v4'),db=d.getDatabase(app),auth=u.getAuth(app);
 await u.setPersistence(auth,u.inMemoryPersistence);
 if(!auth.currentUser)await u.signInAnonymously(auth);
 return {db,get:d.get,ref:d.ref};
 }).catch(e=>{conexion=null;throw e;});return conexion;
}
export async function consultar(tel){
 if(!/^[5678]\d{7}$/.test(tel))throw Error('Ingresá un WhatsApp válido de 8 dígitos, sin +505.');
 const {db,get,ref}=await conectar();
 // Nunca descarga la lista de clientes, compras individuales ni direcciones.
 const [nombre,total,reglas]=await Promise.all([get(ref(db,'clientes/'+tel+'/nombre')),get(ref(db,'clientes/'+tel+'/total_compras')),get(ref(db,'config/fidelidad'))]);
 if(!nombre.exists()&&!total.exists())return {encontrado:false};
 const compras=total.exists()?Number(total.val()):0,c=reglas.val()||{},ciclo=Number(c.comprasPorPremio??10),premio=Number(c.porcentajePremio??2);
 if(!Number.isSafeInteger(compras)||compras<0||!Number.isSafeInteger(ciclo)||ciclo<1||!Number.isFinite(premio)||premio<0)throw Error('El saldo o la configuración de fidelidad no es válido.');
 const estrellas=compras>0&&compras%ciclo===0?ciclo:compras%ciclo;
 return {encontrado:true,nombre:typeof nombre.val()==='string'?nombre.val().slice(0,80):'',compras,ciclo,estrellas,premio,volumen:Array.isArray(c.volumen)?c.volumen:(c.volumen&&typeof c.volumen==='object'?Object.values(c.volumen):[])};
}
