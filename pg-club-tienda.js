// ============================================================================
// CLUB EN LA TIENDA · acceso con PIN de 4 digitos
// ----------------------------------------------------------------------------
// - La cuenta es el WhatsApp del cliente; el PIN lo crea el cliente.
// - El correo se usa SOLO para crear el PIN y para recuperarlo.
// - No se manda ningun SMS.
// - Las estrellas se leen del servidor del Club (no de Firebase en el navegador).
// - Sin PIN valido no se ven estrellas ni se genera el pase de Wallet.
// ============================================================================
(function () {
  'use strict';

  var TEXTO_CONFIG = 'Falta configurar la URL del nuevo servidor de Club en pg-club-config.js. El servicio del BotsPG no se modifica.';

  function config() {
    var c = window.PG_CLUB_CONFIG || {};
    return String(c.api || c.url || c.base || c.servidor || window.PG_CLUB_API || '').trim().replace(/\/$/, '');
  }
  function base() {
    var b = config();
    if (b) return b;
    // Si la pagina se sirve desde el propio dominio del Club, sirve el mismo origen.
    if (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
      if (/club/i.test(location.hostname) || window.PG_CLUB_MISMO_ORIGEN === true) return location.origin;
    }
    return '';
  }
  function guardarSesion(s) {
    try {
      window.PG_CLUB_LOGIN = s;
      if (s && s.token) sessionStorage.setItem('pg_club_token', JSON.stringify({ tel: s.tel, token: s.token }));
      else sessionStorage.removeItem('pg_club_token');
    } catch (e) {
      window.PG_CLUB_LOGIN = s;
    }
  }
  function leerSesion() {
    try {
      var raw = sessionStorage.getItem('pg_club_token');
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || !d.token || !/^[5678]\d{7}$/.test(String(d.tel || ''))) return null;
      return d;
    } catch (e) {
      return null;
    }
  }

  function tiempoMax() { return Number(window.PG_CLUB_TIEMPO_MAX || 30000) / 1000; }

  function conTiempo(promesa, control, segundos) {
    var reloj = setTimeout(function () { try { control.abort(); } catch (e) {} }, segundos * 1000);
    return promesa.finally ? promesa.finally(function () { clearTimeout(reloj); }) : promesa.then(
      function (v) { clearTimeout(reloj); return v; },
      function (e) { clearTimeout(reloj); throw e; }
    );
  }

  function llamar(ruta, cuerpo, token, segundos) {
    var b = base();
    if (!b) return Promise.reject(new Error(TEXTO_CONFIG));
    var cab = { 'Content-Type': 'application/json' };
    if (token) cab.Authorization = 'Bearer ' + token;
    var control = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var opciones = { method: 'POST', headers: cab, body: JSON.stringify(cuerpo || {}), cache: 'no-store' };
    if (control) opciones.signal = control.signal;
    var pedido = fetch(b + ruta, opciones)
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) {
            var e = new Error(d && d.error ? d.error : 'No se pudo conectar con el Club. Probá de nuevo.');
            e.status = r.status;
            throw e;
          }
          return d;
        });
      })
      .catch(function (e) {
        if (e && e.status) throw e;
        if (e && (e.name === 'AbortError' || /abort/i.test(String(e.message || '')))) {
          throw new Error('El servidor del Club está tardando en responder. Puede estar despertando: esperá unos segundos y volvé a intentar.');
        }
        throw new Error('No pudimos conectar con el Club. Revisá tu conexión y volvé a intentar.');
      });
    return conTiempo(pedido, control, segundos || tiempoMax());
  }

  // Latido: sirve para despertar el servicio y saber si tiene el correo listo.
  function salud(tel) {
    var b = base();
    if (!b) return Promise.reject(new Error(TEXTO_CONFIG));
    var control = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var opciones = { method: 'GET', cache: 'no-store' };
    if (control) opciones.signal = control.signal;
    var limpio = String(tel || '').replace(/\D/g, '');
    var url = b + '/club/pin/salud' + (limpio.length === 8 ? '?tel=' + limpio : '');
    var pedido = fetch(url, opciones).then(function (r) {
      if (!r.ok) throw new Error('salud ' + r.status);
      return r.json();
    });
    return conTiempo(pedido, control, 15);
  }

  var Club = {
    base: base,
    configurado: function () { return Boolean(base()); },
    textoConfig: TEXTO_CONFIG,
    estado: function (tel) { return llamar('/club/pin/estado', { tel: tel }); },
    crearIniciar: function (tel, correo, segundos) { return llamar('/club/pin/crear/iniciar', { tel: tel, correo: correo }, null, segundos || tiempoMax()); },
    crearConfirmar: function (tel, codigo, pin, segundos) { return llamar('/club/pin/crear/confirmar', { tel: tel, codigo: codigo, pin: pin }, null, segundos || 60); },
    entrar: function (tel, pin) { return llamar('/club/pin/entrar', { tel: tel, pin: pin }); },
    crearDirecto: function (tel, pin) { return llamar('/club/pin/crear/directo', { tel: tel, pin: pin }); },
    recuperarIniciar: function (dato) {
      var esCorreo = String(dato || '').indexOf('@') > -1;
      return llamar('/club/pin/recuperar/iniciar', esCorreo ? { correo: dato } : { tel: dato });
    },
    recuperarConfirmar: function (tel, codigo, pin, segundos) { return llamar('/club/pin/recuperar/confirmar', { tel: tel, codigo: codigo, pin: pin }, null, segundos || 60); },
    tarjeta: function (token) { return llamar('/club/tarjeta', {}, token); },
    pase: function (token) { return llamar('/club/tarjeta/pase', {}, token); },
    sesion: function () { return window.PG_CLUB_LOGIN || null; },
    guardarSesion: guardarSesion,
    leerSesion: leerSesion,
    salir: function () { guardarSesion(null); },
    salud: salud,
  };
  window.PG_CLUB = Club;

  // ---------- Interfaz del PIN dentro de la pantalla de bienvenida ----------
  var estado = { tel: '', modo: 'entrar', pin: '', pin1: '', codigo: '', panel: null, resultado: null };
  var PIN_FACIL = ['0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '1234', '4321', '1212', '2121', '0123', '3210'];

  function porId(id) { return document.getElementById(id); }
  function texto(id, t) { var el = porId(id); if (el) el.textContent = t || ''; }
  function mostrarPanel(si) {
    if (!estado.panel) return;
    estado.panel.hidden = !si;
    if (si) {
      try { estado.panel.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { estado.panel.scrollIntoView(); }
    }
  }
  function aviso(t, error) {
    var el = porId('pin-aviso');
    if (!el) return;
    el.textContent = t || '';
    el.hidden = !t;
    el.className = 'pin-aviso' + (error ? ' pin-aviso-error' : '');
  }
  function pintarPuntos(cantidad, llenos) {
    var c = porId('pin-puntos');
    if (!c) return;
    c.innerHTML = '';
    for (var i = 0; i < cantidad; i++) {
      var d = document.createElement('span');
      d.className = 'pin-punto' + (i < llenos ? ' lleno' : '');
      c.appendChild(d);
    }
  }
  function pintarTeclado() {
    var c = porId('pin-teclado');
    if (!c) return;
    c.innerHTML = '';
    var teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'borrar'];
    teclas.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pin-tecla' + (t === 'borrar' ? ' pin-tecla-borrar' : '') + (t === '' ? ' pin-tecla-vacia' : '');
      b.textContent = t === 'borrar' ? 'Borrar' : t;
      if (t !== '') {
        b.addEventListener('click', function () { tecla(t); });
      }
      c.appendChild(b);
    });
  }

  function abrir(tel, resultado) {
    estado.tel = String(tel || '').replace(/\D/g, '');
    estado.modo = 'entrar';
    estado.pin = '';
    estado.pin1 = '';
    estado.codigo = '';
    estado.resultado = resultado || null;
    if (!estado.panel) {
      estado.panel = porId('pin-acceso');
    }
    if (!estado.panel) return;
    porId('pin-crear').hidden = true;
    porId('pin-teclado').hidden = false;
    porId('pin-puntos').hidden = false;
    porId('pin-olvide').hidden = false;
    aviso('');
    mostrarPanel(true);
    texto('pin-titulo', 'Ingresá tu PIN');
    texto('pin-sub', 'Escribí los 4 dígitos de tu tarjeta. Si todavía no tenés PIN, lo creás en un minuto.');
    pintarPuntos(4, 0);
    pintarTeclado();
    Club.estado(estado.tel).then(function (d) {
      if (!d.existe) {
        modoCrear();
      } else if (d.bloqueadoMinutos > 0) {
        aviso('La cuenta está bloqueada por seguridad. Probá en ' + d.bloqueadoMinutos + ' minutos o recuperá tu PIN.', true);
      } else if (d.correo) {
        texto('pin-sub', 'Cuenta ' + estado.tel + ' · ' + d.correo);
      }
    }).catch(function (e) {
      aviso(e.message, true);
    });
  }

  function modoCrear() {
    estado.modo = 'crear';
    texto('pin-titulo', 'Creá tu PIN');
    texto('pin-sub', 'Poné tu correo: te mandamos un código para confirmar que sos vos. Después elegís 4 dígitos.');
    pintarPuntos(0, 0);
    porId('pin-teclado').hidden = true;
    porId('pin-puntos').hidden = true;
    porId('pin-crear').hidden = false;
    porId('pin-codigo').hidden = true;
    porId('pin-confirmar-codigo').hidden = true;
    porId('pin-olvide').hidden = true;
  }

  function modoCodigo() {
    estado.modo = 'codigo';
    texto('pin-titulo', 'Revisá tu correo');
    texto('pin-sub', 'Escribí los 6 números que te llegaron. Vencen en 10 minutos.');
    porId('pin-enviar').hidden = true;
    porId('pin-correo').hidden = true;
    porId('pin-codigo').hidden = false;
    porId('pin-confirmar-codigo').hidden = false;
    porId('pin-codigo').value = '';
    porId('pin-codigo').focus();
  }

  function modoPin(finalidad) {
    estado.modo = finalidad;
    estado.pin = '';
    estado.pin1 = '';
    texto('pin-titulo', finalidad === 'crear' ? 'Elegí tu PIN' : 'Elegí un PIN nuevo');
    texto('pin-sub', '4 dígitos. Evitá 1234, 0000 o fechas fáciles.');
    porId('pin-crear').hidden = true;
    porId('pin-teclado').hidden = false;
    porId('pin-puntos').hidden = false;
    porId('pin-olvide').hidden = finalidad === 'crear';
    pintarPuntos(4, 0);
    pintarTeclado();
  }

  function entrarConTarjeta(tel, d) {
    Club.guardarSesion({ tel: tel, token: d.token, tarjeta: d.tarjeta });
    mostrarPanel(false);
    if (typeof window.pintarTarjeta === 'function') {
      window.pintarTarjeta(tel, d.tarjeta);
    }
  }

  function tecla(t) {
    if (t === 'borrar') {
      estado.pin = estado.pin.slice(0, -1);
      pintarPuntos(4, estado.pin.length);
      return;
    }
    if (estado.pin.length >= 4) return;
    estado.pin += t;
    pintarPuntos(4, estado.pin.length);
    if (estado.pin.length === 4) {
      var pin = estado.pin;
      setTimeout(function () { enviarPin(pin); }, 120);
    }
  }

  function enviarPin(pin) {
    if (estado.modo === 'crear' || estado.modo === 'recuperar') {
      if (!estado.pin1) {
        if (PIN_FACIL.indexOf(pin) > -1) {
          aviso('Ese PIN es muy fácil de adivinar. Elegí otro.', true);
          estado.pin = '';
          pintarPuntos(4, 0);
          return;
        }
        estado.pin1 = pin;
        estado.pin = '';
        pintarPuntos(4, 0);
        texto('pin-sub', 'Repetí el PIN para confirmarlo.');
        return;
      }
      if (estado.pin1 !== pin) {
        aviso('Los dos PIN no coinciden. Probá de nuevo.', true);
        estado.pin1 = '';
        estado.pin = '';
        pintarPuntos(4, 0);
        return;
      }
      var finalidad = estado.modo;
      var fn = finalidad === 'crear' ? Club.crearConfirmar : Club.recuperarConfirmar;
      aviso('Guardando…');
      fn(estado.tel, estado.codigo, pin).then(function (d) {
        aviso('');
        entrarConTarjeta(estado.tel, d);
      }).catch(function (e) {
        aviso(e.message, true);
        estado.pin1 = '';
        estado.pin = '';
        pintarPuntos(4, 0);
      });
      return;
    }
    aviso('Revisando tu PIN…');
    Club.entrar(estado.tel, pin).then(function (d) {
      aviso('');
      entrarConTarjeta(estado.tel, d);
    }).catch(function (e) {
      aviso(e.message, true);
      estado.pin = '';
      pintarPuntos(4, 0);
      if (e.status === 404) modoCrear();
    });
  }

  function conectar() {
    estado.panel = porId('pin-acceso');
    if (!estado.panel) return;
    porId('pin-volver').addEventListener('click', function () {
      mostrarPanel(false);
      aviso('');
    });
    porId('pin-olvide').addEventListener('click', function () {
      aviso('Mandando el código a tu correo…');
      Club.recuperarIniciar(estado.tel).then(function (d) {
        aviso('Te mandamos un código a ' + (d.correo || 'tu correo') + '.', false);
        modoCodigo();
        estado.modo = 'recuperar';
      }).catch(function (e) { aviso(e.message, true); });
    });
    porId('pin-enviar').addEventListener('click', function () {
      var correo = String(porId('pin-correo').value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(correo)) { aviso('Escribí un correo válido, por ejemplo nombre@correo.com.', true); return; }
      aviso('Mandando el código…');
      Club.crearIniciar(estado.tel, correo).then(function (d) {
        aviso('Te mandamos un código a ' + (d.correo || correo) + '.', false);
        modoCodigo();
      }).catch(function (e) { aviso(e.message, true); });
    });
    porId('pin-confirmar-codigo').addEventListener('click', function () {
      var c = String(porId('pin-codigo').value || '').replace(/\D/g, '');
      if (c.length !== 6) { aviso('El código tiene 6 números.', true); return; }
      estado.codigo = c;
      modoPin(estado.modo === 'recuperar' ? 'recuperar' : 'crear');
      aviso('');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar);
  else conectar();

  // Aviso de configuracion (se muestra si falta la URL del Club)
  function revisarAviso() {
    var el = porId('pin-config');
    if (!el) return;
    el.hidden = Boolean(base());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', revisarAviso);
  else revisarAviso();

  window.PG_PIN = { abrir: abrir, aviso: aviso, revisarAviso: revisarAviso };
})();
