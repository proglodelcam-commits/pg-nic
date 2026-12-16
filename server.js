import {instalarClubPublico} from './pg-club-publico.js';
import {crearFirebasePrivado} from './pg-firebase-admin.js';
import {instalarPedidosClub} from './pg-club-pedidos.js';
// =====================================================================
// SERVIDOR DEL BOT DE PG DEL CAMPO (sin IA externa, sin costo)
// - Burbuja de la Tienda: POST /chat-web
// - Guarda cada conversacion en Firebase para el PANEL-CHAT en vivo
// - Panel: /chat-sessions, /chat-messages, /chat-reply, /chat-mode
// =====================================================================
import express from 'express';
import fs from 'node:fs';
import { responderLocal, limpiarCatalogo, formatoCatalogo } from './bot.js';
import https from 'node:https';
import http from 'node:http';
import { URL as NodeURL } from 'node:url';

// fetch nativo existe desde Node 18. Esto cubre Node 16.
const _fetch = globalThis.fetch || (async (url, opt = {}) => {
  const u = new NodeURL(String(url));
  const lib = u.protocol === 'http:' ? http : https;
  return new Promise((resolve, reject) => {
    const r = lib.request({ hostname: u.hostname, path: u.pathname + u.search, method: opt.method || 'GET', headers: opt.headers || {} }, resp => {
      let d = '';
      resp.setEncoding('utf8');
      resp.on('data', c => { d += c; });
      resp.on('end', () => resolve({ ok: resp.statusCode >= 200 && resp.statusCode < 300, status: resp.statusCode, text: async () => d, json: async () => JSON.parse(d || 'null') }));
    });
    r.on('error', reject);
    if (opt.body) r.write(opt.body);
    r.end();
  });
});
const fetch = _fetch;

const app = express();
app.use(express.json({ limit: '5mb' }));
app.use(express.text({ type: ['text/plain', 'application/*+json'], limit: '5mb' }));

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Key, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

const PORT = parseInt(process.env.PORT || '10000', 10);
const ADMIN_KEY = process.env.ADMIN_KEY || 'pg-admin';
// Marca de version: sirve para saber QUE codigo esta corriendo de verdad.
// Si en /salud no ves esta misma fecha, el despliegue no entro.
const BUILD = 'V20 · BotsPG sin bloqueos de Firebase';
// Estado del aviso al dueno, en memoria (por si Firebase no deja escribir el campo)
const ALERTAS = new Map();
const FB_URL = (process.env.FIREBASE_DB_URL || '').replace(/\/$/, '');
const FB_AUTH = process.env.FIREBASE_DB_SECRET || process.env.FIREBASE_AUTH || '';
const FB_ON = Boolean(FB_URL);
const NEGOCIO_NOMBRE = process.env.NEGOCIO_NOMBRE || 'PG del Campo';

const firebasePrivado=crearFirebasePrivado(process.env);

// ---------- Límite de espera para Firebase ----------
// El SDK Admin de Realtime Database reintenta sin límite cuando las credenciales
// o la red no responden. Eso dejaba /chat-web colgado: el navegador abortaba a
// los 65 s y mostraba "No logramos conectar con BotsPG".
// Aquí cada operación tiene un tope y, si se agota, se usa el respaldo local.
const FB_TIMEOUT = Math.max(1500, parseInt(process.env.FB_TIMEOUT_MS || '3500', 10) || 3500);
function conLimite(promesa, ms = FB_TIMEOUT, etiqueta = 'firebase') {
  let timer;
  const limite = new Promise((_, rechazar) => {
    timer = setTimeout(() => rechazar(new Error(etiqueta + ': sin respuesta en ' + ms + ' ms')), ms);
    if (timer && timer.unref) timer.unref();
  });
  return Promise.race([Promise.resolve(promesa), limite]).finally(() => clearTimeout(timer));
}
const fbAdmin = {
  env: firebasePrivado.env,
  get: path => conLimite(firebasePrivado.get(path), FB_TIMEOUT, 'firebase.get ' + path),
  patch: async (path, data) => { await conLimite(firebasePrivado.patch(path, data), FB_TIMEOUT, 'firebase.patch ' + path); return data; },
  tx: (path, fn) => conLimite(firebasePrivado.tx(path, fn), FB_TIMEOUT, 'firebase.tx ' + path),
  verifyToken: token => conLimite(firebasePrivado.verifyToken(token), FB_TIMEOUT, 'firebase.verifyToken'),
  getUser: uid => conLimite(firebasePrivado.getUser(uid), FB_TIMEOUT, 'firebase.getUser'),
  revoke: uid => conLimite(firebasePrivado.revoke(uid), FB_TIMEOUT, 'firebase.revoke'),
};
// ---------- Firebase REST ----------
function fburl(path) {
  const a = FB_AUTH ? '?auth=' + encodeURIComponent(FB_AUTH) : '';
  return FB_URL + '/' + path + '.json' + a;
}
async function fbGet(path){return fbAdmin.get(path);}
async function fbPatch(path,obj){return fbAdmin.patch(path,obj);}

// ---------- almacen local (si no hay Firebase) ----------
const local = new Map();
// Respaldo en memoria del estado del bot (carrito/pendiente) por si Firebase no deja escribir.
const perfiles = new Map();

async function guardarPerfil(sesion, datos) {
  const prev = perfiles.get(sesion) || {};
  const nuevo = { ...prev, datos: { ...(prev.datos || {}), ...datos }, ultimo: Date.now() };
  perfiles.set(sesion, nuevo);
  try { await fbPatch('bot_memoria/' + sesion, { datos: nuevo.datos, ultimo: nuevo.ultimo }); } catch {}
  return nuevo;
}

async function leerPerfil(sesion) {
  const mem = perfiles.get(sesion);
  if (mem) return mem;
  try {
    const o = (await fbGet('bot_memoria/' + sesion)) || {};
    perfiles.set(sesion, o);
    return o;
  } catch { return {}; }
}

function sesionDe(body) {
  const tel = String(body.tel || '').replace(/[^0-9]/g, '');
  if (body.sesion) return 'web_' + String(body.sesion).slice(0, 40);
  if (tel.length >= 8) return 'web_' + tel;
  return 'web_anon';
}

async function guardar(sesion, rol, texto, extra = {}) {
  const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  const ts = Date.now();
  if (FB_ON) {
    const prev = { ...((local.get(sesion) || {}).meta || {}) };
    try { Object.assign(prev, (await fbGet('chats_web/' + sesion + '/meta')) || {}); } catch {}
    const u = {};
    u['chats_web/' + sesion + '/mensajes/' + id] = { rol, texto: String(texto || ''), ts };
    u['chats_web/' + sesion + '/meta/ultima'] = ts;
    if (!prev.inicio) u['chats_web/' + sesion + '/meta/inicio'] = ts;
    if (!prev.modo) u['chats_web/' + sesion + '/meta/modo'] = 'bot';
    if (extra.nombre) u['chats_web/' + sesion + '/meta/nombre'] = extra.nombre;
    if (extra.tel) u['chats_web/' + sesion + '/meta/tel'] = extra.tel;
    if (extra.estado) u['chats_web/' + sesion + '/meta/estado'] = extra.estado;
    if (rol === 'cliente') u['chats_web/' + sesion + '/meta/no_leidos'] = (parseInt(prev.no_leidos || 0, 10) || 0) + 1;
    try {
      await fbPatch('/', u);
      return { id, ts };
    } catch (e) {
      console.warn('[chats_web] respaldo local:', e.message);
    }
  }
  {
    const s = local.get(sesion) || { meta: { modo: 'bot', inicio: ts, no_leidos: 0 }, mensajes: [] };
    if (extra.nombre) s.meta.nombre = extra.nombre;
    if (extra.tel) s.meta.tel = extra.tel;
    if (extra.estado) s.meta.estado = extra.estado;
    s.meta.ultima = ts;
    if (rol === 'cliente') s.meta.no_leidos = (s.meta.no_leidos || 0) + 1;
    s.mensajes.push({ id, rol, texto: String(texto || ''), ts });
    local.set(sesion, s);
  }
  return { id, ts };
}

async function leerMeta(sesion) {
  const loc = ((local.get(sesion) || {}).meta) || {};
  let rem = {};
  if (FB_ON) { try { rem = (await fbGet('chats_web/' + sesion + '/meta')) || {}; } catch {} }
  return { ...rem, ...loc };
}

async function setModo(sesion, modo) {
  const m = modo === 'humano' ? 'humano' : 'bot';
  if (FB_ON) {
    try { await fbPatch('chats_web/' + sesion + '/meta', { modo: m, ultima: Date.now() }); }
    catch (e) { console.warn('[modo] respaldo local:', e.message); }
  }
  { const s = local.get(sesion) || { meta: {}, mensajes: [] }; s.meta.modo = m; s.meta.ultima = Date.now(); local.set(sesion, s); }
  return m;
}

async function mensajesDe(sesion, after = 0) {
  const arr = [];
  if (FB_ON) {
    try {
      const o = (await fbGet('chats_web/' + sesion + '/mensajes')) || {};
      for (const [id, m] of Object.entries(o)) arr.push({ id, ...m });
    } catch {}
  }
  for (const m of ((local.get(sesion) || {}).mensajes || [])) arr.push(m);
  const vistos = new Set();
  return arr
    .filter(m => { if (vistos.has(m.id)) return false; vistos.add(m.id); return (m.ts || 0) > after; })
    .sort((a, b) => (a.ts || 0) - (b.ts || 0));
}

async function listar(limit = 80) {
  const mapa = new Map();
  if (FB_ON) {
    try {
      const o = (await fbGet('chats_web')) || {};
      for (const [sesion, v] of Object.entries(o)) mapa.set(sesion, { sesion, ...(v && v.meta ? v.meta : {}) });
    } catch {}
  }
  for (const [sesion, v] of local.entries()) {
    const prev = mapa.get(sesion) || { sesion };
    mapa.set(sesion, { ...prev, ...(v.meta || {}) });
  }
  const out = [...mapa.values()].sort((a, b) => (b.ultima || 0) - (a.ultima || 0)).slice(0, limit);
  for (const s of out) {
    const a = ALERTAS.get(s.sesion);
    if (a && !s.alerta) { s.alerta = a.estado; s.alertaTs = a.ts; }
  }
  return out;
}

// ---------- catalogo / empresa ----------
// Se limpia (sin fotos base64) y se guarda en cache 60s para no leer 3MB en cada mensaje.
let cacheCat = { ts: 0, data: null };
let cacheEmp = { ts: 0, data: null };
const CACHE_MS = 60 * 1000;

// Respaldo en disco: si Firebase no responde al reiniciar, el bot sigue
// conociendo el último catálogo leído correctamente en vez de quedarse mudo.
const CACHE_FILE = new URL('./cache-catalogo.json', import.meta.url);
function leerCacheDisco() {
  try {
    const o = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    return o && typeof o === 'object' && Object.keys(o).length ? o : null;
  } catch { return null; }
}
function guardarCacheDisco(data) {
  try { fs.writeFileSync(CACHE_FILE, JSON.stringify(data)); } catch (e) { console.warn('[catalogo] no se pudo guardar el respaldo en disco:', e.message); }
}

async function leerCatalogo() {
  if (cacheCat.data && Date.now() - cacheCat.ts < CACHE_MS) return cacheCat.data;
  let raw = null;
  try {
    raw = await fbGet('productos');
  } catch (e) {
    console.warn('[catalogo] Firebase:', e.message);
  }
  if (!raw && cacheCat.data) return cacheCat.data; // usa lo ultimo bueno en memoria
  if (!raw) {
    const disco = leerCacheDisco();
    if (disco) { console.warn('[catalogo] Firebase no respondió: usando respaldo en disco.'); return disco; }
    return {};
  }
  const limpio = limpiarCatalogo(raw);
  cacheCat = { ts: Date.now(), data: limpio };
  if (Object.keys(limpio).length) guardarCacheDisco(limpio);
  return limpio;
}

async function leerEmpresa() {
  if (cacheEmp.data && Date.now() - cacheEmp.ts < CACHE_MS) return cacheEmp.data;
  let raw = null;
  try { raw = await fbGet('config/empresa'); } catch {}
  // Solo lo que el bot usa (evita traer imagenes/enlaces pesados)
  const e = raw || {};
  const limpio = {
    nombre: e.nombre, lugar: e.lugar || e.direccion, tel: e.tel, whatsapp: e.whatsapp,
    horarios: Array.isArray(e.horarios) ? e.horarios : undefined,
    envio: e.envio, pagoEntrega: e.pagoEntrega, banco: e.banco, cuenta: e.cuenta, ach: e.ach,
  };
  cacheEmp = { ts: Date.now(), data: limpio };
  return limpio;
}

// ---------- rutas ----------
app.get('/', (_req, res) => res.send('Bot PG del Campo activo ☕ (' + BUILD + ')'));

// ---------- PANEL DE CHAT (se sirve desde el mismo bot) ----------
app.get(['/panel', '/panel-chat'], (_req, res) => {
  try {
    const html = fs.readFileSync(new URL('./panel-chat.html', import.meta.url), 'utf8');
    return res.type('html').send(html);
  } catch (e) {
    return res.type('text').send('No encontre panel-chat.html junto a server.js. Subilo al mismo lugar del repo y volve a desplegar.');
  }
});

app.post('/chat-web', async (req, res) => {
  let sesion = 'web_anon';
  try {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    body = body || {};
    const mensaje = String(body.mensaje || body.texto || '').trim();
    if (!mensaje) return res.json({ respuesta: '¿En qué te puedo ayudar? ☕', modo: 'bot' });

    sesion = sesionDe(body);
    const tel = String(body.tel || '').replace(/[^0-9]/g, '');

    // Guardar el mensaje del cliente NUNCA debe tumbar ni retrasar la respuesta:
    // se guarda en segundo plano y, si Firebase no responde, queda el respaldo local.
    guardar(sesion, 'cliente', mensaje, { tel: tel || undefined, nombre: body.nombre || undefined })
      .catch(e => console.warn('[chat-web] no se pudo guardar:', e.message));

    const [meta, catalogo, empresa, perfil] = await Promise.all([
      leerMeta(sesion), leerCatalogo(), leerEmpresa(), leerPerfil(sesion),
    ]);
    if (meta && meta.modo === 'humano') return res.json({ respuesta: null, modo: 'humano' });

    const r = responderLocal({ texto: mensaje, perfil, catalogo, empresa, canal: 'web' });

    {
      const datos = {};
      if (r.carrito !== undefined) datos.carrito = r.carrito;
      if (r.pendiente !== undefined) datos.pendiente = r.pendiente;
      if (r.cantidad !== undefined) datos.cantidad = r.cantidad;
      if (r.pendResto !== undefined) datos.pendResto = r.pendResto;
      if (r.datos !== undefined) datos.datos = r.datos;
      datos.estado = r.estado || 'inicio';
      guardarPerfil(sesion, datos).catch(() => {});
    }

    // El bot ya NO cierra pedidos: si el modelo viejo devolviera un resumen,
    // NO se escribe nada en el panel (asi no quedan pedidos fantasma).
    // El pedido nace en la tienda en linea, que es la unica fuente de verdad.
    if (r.resumenPedido) console.log('[aviso] resumenPedido ignorado (el bot ya no cierra pedidos): ' + sesion);

    if (r.handoff) {
      // El modo humano se activa YA (para que el bot no siga contestando),
      // pero el aviso sale en segundo plano: si WhatsApp o Firebase tardan,
      // la burbuja no se queda esperando.
      setModo(sesion, 'humano').catch(() => {});
      avisarHumano(sesion, mensaje, { canal: 'web', tel: tel || null, nombre: body.nombre || null }).catch(() => {});
      guardar(sesion, 'nota', 'El cliente pidió atención humana. Queda pendiente en el Panel-Chat.').catch(() => {});
    }

    guardar(sesion, 'bot', r.respuesta, { estado: r.estado }).catch(() => {});
    return res.json({ respuesta: r.respuesta, modo: r.handoff ? 'humano' : 'bot' });
  } catch (e) {
    console.error('[chat-web] error:', e && e.stack ? e.stack : e);
    return res.json({
      respuesta: 'Disculpá, se me fue un detalle técnico 🙅. Probá de nuevo o escribí "humano" y te atiende una persona.',
      modo: 'bot',
    });
  }
});

app.get('/chat-poll', async (req, res) => {
  try {
    const sesion = req.query.sesion ? 'web_' + String(req.query.sesion).slice(0, 40) : 'web_anon';
    const after = parseInt(req.query.after || '0', 10) || 0;
    const meta = await leerMeta(sesion);
    const nuevos = (await mensajesDe(sesion, after)).filter(m =>
      m.rol === 'humano' &&
      // La nota interna del handoff se guardaba antes como 'humano' y se le
      // mostraba al cliente. Ya no se guarda asi, pero filtramos las viejas.
      !/^El cliente pidi[oó] atenci[oó]n humana/i.test(String(m.texto || ''))
    );
    return res.json({ mensajes: nuevos, modo: (meta && meta.modo) || 'bot', ts: Date.now() });
  } catch { return res.json({ mensajes: [], modo: 'bot' }); }
});

// ---------- panel ----------
function adminOk(req) {
  const k = req.query.key || (req.body && typeof req.body === 'object' && req.body.key) || req.headers['x-admin-key'];
  return k && String(k) === ADMIN_KEY;
}

app.get('/chat-sessions', async (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ ok: false, error: 'no autorizado' });
  try { return res.json({ ok: true, sesiones: await listar(80) }); }
  catch (e) { return res.json({ ok: false, error: e.message }); }
});

app.get('/chat-messages', async (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ ok: false, error: 'no autorizado' });
  try {
    const sesion = String(req.query.sesion || '');
    if (!sesion) return res.json({ ok: false, error: 'falta sesion' });
    const after = parseInt(req.query.after || '0', 10) || 0;
    if (FB_ON) { try { await fbPatch('chats_web/' + sesion + '/meta', { no_leidos: 0 }); } catch {} }
    { const s = local.get(sesion); if (s) { s.meta = s.meta || {}; s.meta.no_leidos = 0; } }
    const meta = await leerMeta(sesion);
    return res.json({ ok: true, modo: (meta && meta.modo) || 'bot', mensajes: await mensajesDe(sesion, after), ts: Date.now() });
  } catch (e) { return res.json({ ok: false, error: e.message }); }
});

app.post('/chat-reply', async (req, res) => {
  let body = req.body; if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  req.body = body;
  if (!adminOk(req)) return res.status(401).json({ ok: false, error: 'no autorizado' });
  try {
    const sesion = String(body.sesion || '');
    const texto = String(body.texto || '').trim();
    if (!sesion || !texto) return res.json({ ok: false, error: 'falta sesion o texto' });
    await setModo(sesion, 'humano');
    const r = await guardar(sesion, 'humano', texto);
    return res.json({ ok: true, id: r.id, ts: r.ts });
  } catch (e) { return res.json({ ok: false, error: e.message }); }
});

app.post('/chat-mode', async (req, res) => {
  let body = req.body; if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  req.body = body;
  if (!adminOk(req)) return res.status(401).json({ ok: false, error: 'no autorizado' });
  try {
    const sesion = String(body.sesion || '');
    const modo = await setModo(sesion, body.modo);
    await guardar(sesion, 'humano', modo === 'humano'
      ? 'Hola 👋, te atiende una persona de PG del Campo.'
      : 'Te dejo de nuevo con nuestro asistente ☕. ¡Gracias!');
    return res.json({ ok: true, modo });
  } catch (e) { return res.json({ ok: false, error: e.message }); }
});

app.get('/catalogo', async (_req, res) => {
  const c = await leerCatalogo();
  return res.json({ ok: true, texto: formatoCatalogo(c, 50), productos: Object.keys(c).length });
});

// Diagnosticos utiles
// /ping responde siempre al instante: sirve para despertar Render desde la web.
app.get('/ping', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, build: BUILD, uptime: Math.round(process.uptime()) });
});

// /salud NO debe esperar a Firebase: si la base no responde, igual contesta.
app.get('/salud', async (_req, res) => {
  const t0 = Date.now();
  let baseDatos = 'omitida';
  if (FB_ON) {
    try { await conLimite(fbAdmin.get('config/empresa'), 3000, 'salud'); baseDatos = 'ok'; }
    catch (e) { baseDatos = /sin respuesta/.test(e.message) ? 'sin respuesta' : 'error: ' + e.message; }
  }
  const cat = cacheCat.data || leerCacheDisco() || {};
  const emp = cacheEmp.data || {};
  res.set('Cache-Control', 'no-store');
  res.json({
    ok: true, build: BUILD, firebaseConfigurada: FB_ON, firebaseRespuesta: baseDatos,
    productos: Object.keys(cat).length,
    empresa: Boolean(emp.nombre || emp.lugar),
    adminKeyConfigurada: ADMIN_KEY !== 'pg-admin',
    whatsappToken: Boolean(process.env.WHATSAPP_TOKEN),
    whatsappPhoneId: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID),
    alertaTel: Boolean(process.env.ALERTA_TEL),
    timeoutFirebaseMs: FB_TIMEOUT,
    ms: Date.now() - t0,
  });
});

// Diagnostico del aviso al dueno (protegido con la clave admin)
app.get('/diag', async (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ ok: false, error: 'no autorizado' });
  const sesiones = await listar(200);
  const conAlerta = sesiones.filter(s => s.alerta).slice(0, 20).map(s => ({ sesion: s.sesion, alerta: s.alerta, ts: s.alertaTs || null }));
  // Sondeo medido: indica si la base responde y cuánto tarda, sin mostrar claves.
  let sondeo = { respuesta: 'no probado', ms: null };
  if (FB_ON) {
    const t0 = Date.now();
    try { await conLimite(fbAdmin.get('config/empresa'), 3000, 'diag'); sondeo = { respuesta: 'ok', ms: Date.now() - t0 }; }
    catch (e) { sondeo = { respuesta: /sin respuesta/.test(e.message) ? 'sin respuesta' : 'error', detalle: e.message, ms: Date.now() - t0 }; }
  }
  res.json({
    ok: true,
    build: BUILD,
    firebaseSondeo: sondeo,
    credencialServidorJson: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON),
    credencialAplicacionPorDefecto: Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS),
    secretoBaseDatos: Boolean(process.env.FIREBASE_DB_SECRET || process.env.FIREBASE_AUTH),
    timeoutFirebaseMs: FB_TIMEOUT,
    adminKeyPersonalizada: ADMIN_KEY !== 'pg-admin',
    whatsappToken: Boolean(process.env.WHATSAPP_TOKEN),
    whatsappPhoneId: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID),
    alertaTelConfigurada: Boolean(process.env.ALERTA_TEL),
    firebase: FB_ON,
    sesionesGuardadas: sesiones.length,
    avisos: conAlerta,
    nota: 'Si whatsappToken es false, el aviso al dueno NO sale y el bot no dice que aviso.',
  });
});

// ---------- WhatsApp (opcional) ----------
const VISTOS = new Set();
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token === (process.env.WHATSAPP_VERIFY_TOKEN || 'agente-pg-del-campo-verify-2026')) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

app.post('/webhook', async (req, res) => {
  res.sendStatus(200);
  try {
    const entries = (req.body && req.body.entry) || [];
    for (const en of entries) for (const ch of (en.changes || [])) {
      const msgs = (ch.value && ch.value.messages) || [];
      for (const m of msgs) {
        if (!m.from || VISTOS.has(m.id)) continue;
        VISTOS.add(m.id); if (VISTOS.size > 3000) VISTOS.clear();
        const texto = (m.text && m.text.body) || '';
        if (!texto) continue;
        const wa = String(m.from);
        const sesion = 'wa_' + wa;
        const nombre = (m.contacts && m.contacts[0] && m.contacts[0].profile && m.contacts[0].profile.name) || undefined;
        await guardar(sesion, 'cliente', texto, { tel: wa, nombre });
        const meta = await leerMeta(sesion);
        let respuesta = null;
        if (!(meta && meta.modo === 'humano')) {
          const [catalogo, empresa] = await Promise.all([leerCatalogo(), leerEmpresa()]);
          const perfil = await leerPerfil(sesion);
          const r = responderLocal({ texto, perfil, catalogo, empresa, canal: 'wa' });
          {
            const datos = {};
            if (r.carrito !== undefined) datos.carrito = r.carrito;
            if (r.pendiente !== undefined) datos.pendiente = r.pendiente;
            if (r.cantidad !== undefined) datos.cantidad = r.cantidad;
            if (r.pendResto !== undefined) datos.pendResto = r.pendResto;
            datos.estado = r.estado || 'inicio';
            await guardarPerfil(sesion, datos);
          }
          if (r.handoff) await avisarHumano(sesion, texto, { canal: 'wa', tel: wa, nombre });
          respuesta = r.respuesta;
          await guardar(sesion, 'bot', respuesta, { estado: r.estado });
        }
        await enviarWhatsApp(wa, respuesta);
      }
    }
  } catch (e) { console.error('[webhook]', e.message); }
});

// Devuelve true SOLO si WhatsApp aceptó el mensaje. Sirve para no prometer
// un aviso que no salió: si esto devuelve false, el bot no dice "ya le avisé".
async function enviarWhatsApp(to, texto) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const v = process.env.WHATSAPP_GRAPH_VERSION || 'v21.0';
  if (!texto || !token || !phoneId || !to) return false;
  try {
    const r = await fetch('https://graph.facebook.com/' + v + '/' + phoneId + '/messages', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: texto.slice(0, 4000) } }),
    });
    if (r && r.ok === false) { console.warn('[wa] rechazo ' + r.status); return false; }
    return true;
  } catch (e) { console.warn('[wa]', e.message); return false; }
}

// ---------------------------------------------------------------------
// AVISO AL DUEÑO CUANDO EL BOT PASA LA CONVERSACION A UNA PERSONA
// Antes el bot decia "ya le avise a una persona del equipo" pero NADIE
// recibia nada: solo cambiaba la sesion a modo humano. Aqui si se manda.
//   ALERTA_TEL = numero que recibe los avisos (ej. 50557973097)
// Si no esta configurado, se usa el telefono de la empresa en Firebase.
// ---------------------------------------------------------------------
async function avisarHumano(sesion, textoCliente, opts = {}) {
  try {
    let destino = String(process.env.ALERTA_TEL || '').replace(/[^0-9]/g, '');
    if (!destino) {
      try {
        const emp = await leerEmpresa();
        destino = String((emp && (emp.tel || emp.whatsapp)) || '').replace(/[^0-9]/g, '');
      } catch {}
    }
    if (!destino) destino = '50557973097'; // WhatsApp oficial de PG del Campo
    if (destino && destino.length <= 8) destino = '505' + destino;

    const canal = opts.canal === 'wa' ? 'WhatsApp' : 'Tienda en Línea';
    const quien = opts.tel ? ('+ ' + opts.tel) : (opts.nombre || sesion);
    const alerta = '🔔 *PG del Campo — alguien pide atención humana*\n\n' +
      '*Canal:* ' + canal + '\n' +
      '*Cliente:* ' + quien + '\n' +
      '*Sesión:* ' + sesion + '\n\n' +
      '*Escribió:* ' + String(textoCliente || '(sin texto)').slice(0, 400) + '\n\n' +
      'Contestá desde el Panel-Chat o por WhatsApp.';

    let enviado = false;
    try { enviado = await enviarWhatsApp(destino, alerta); } catch { enviado = false; }

    const estado = enviado ? 'enviado' : 'fallido';
    const ts = Date.now();
    ALERTAS.set(sesion, { estado, ts, destino: destino.slice(-4) ? '...' + destino.slice(-4) : '' });

    try { await setModo(sesion, 'humano'); } catch {}
    try {
      await fbPatch('chats_web/' + sesion + '/meta', { alerta: estado, alertaTs: ts });
    } catch (e) {
      console.warn('[handoff] no se pudo guardar el estado de la alerta en Firebase: ' + e.message);
    }

    if (enviado) console.log('[handoff] aviso enviado a ' + destino + ' (' + sesion + ')');
    else console.warn('[handoff] NO se pudo avisar (' + sesion + '): revise WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID / ALERTA_TEL');
    return enviado;
  } catch (e) {
    console.warn('[handoff] error: ' + (e && e.message));
    ALERTAS.set(sesion, { estado: 'fallido', ts: Date.now() });
    return false;
  }
}

const clubIO={...fbAdmin,fetcher:fetch};
clubIO.clubPublico=instalarClubPublico(app,clubIO);
instalarPedidosClub(app,clubIO);
app.listen(PORT, () => {
  console.log('☕ Bot ' + NEGOCIO_NOMBRE + ' escuchando en http://localhost:' + PORT);
  console.log('   Modo: ' + (FB_ON ? 'Firebase RTDB' : 'memoria local (sin Firebase)'));
  console.log('   Tope por operación Firebase: ' + FB_TIMEOUT + ' ms');
});

// Sondeo de arranque: deja el catálogo listo (memoria/disco) sin bloquear el servidor
// y sin dejar procesos colgados si Firebase no responde.
setTimeout(() => {
  leerCatalogo()
    .then(c => console.log('[arranque] catálogo disponible: ' + Object.keys(c).length + ' productos'))
    .catch(e => console.warn('[arranque] catálogo no disponible: ' + e.message));
}, 2000).unref();

// Una promesa rechazada (por ejemplo, un reintento interno del SDK) no debe
// tumbar el proceso ni quedar sin registro.
process.on('unhandledRejection', motivo => {
  console.warn('[promesa sin manejar] ' + (motivo && motivo.message ? motivo.message : String(motivo)));
});
