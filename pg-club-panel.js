// ============================================================================
// MI TARJETA (seccion #tarjeta de la tienda) · acceso con PIN de 4 digitos
// ----------------------------------------------------------------------------
// Toma los botones "Consultar estrellas" y "Guardar en Google Wallet" y los
// resuelve contra el servidor del Club, con el PIN del cliente.
// - Primera vez: WhatsApp + correo -> codigo -> PIN de 4 digitos.
// - Despues: WhatsApp + PIN.
// - Sin PIN no se muestran estrellas ni se arma el pase de Wallet.
// ============================================================================
(function () {
  'use strict';

  var IDS = {
    panel: 'club-pin-panel',
    titulo: 'club-pin-titulo',
    sub: 'club-pin-sub',
    puntos: 'club-pin-puntos',
    teclado: 'club-pin-teclado',
    crear: 'club-pin-crear',
    correo: 'club-pin-correo',
    enviar: 'club-pin-enviar',
    codigo: 'club-pin-codigo',
    confirmar: 'club-pin-confirmar',
    aviso: 'club-pin-aviso',
    olvide: 'club-pin-olvide',
    cancelar: 'club-pin-cancelar',
    tel: 'card-phone',
    estado: 'lookup-status',
    resumen: 'card-summary',
    estrellas: 'stars',
    barra: 'progress-fill',
    wallet: 'wallet-button',
    walletEstado: 'wallet-status',
    config: 'club-config-hint',
  };
  var PIN_FACIL = ['0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '1234', '4321', '1212', '2121', '0123', '3210'];
  var est = { tel: '', modo: 'entrar', pin: '', pin1: '', codigo: '' };

  function $(id) { return document.getElementById(id); }
  function txt(id, t) { var el = $(id); if (el) el.textContent = t || ''; }
  function ver(id, si) { var el = $(id); if (el) el.hidden = !si; }
  function aviso(t, error) {
    var el = $(IDS.aviso);
    if (!el) return;
    el.textContent = t || '';
    el.hidden = !t;
    el.className = 'club-pin-aviso' + (error ? ' club-pin-aviso-error' : '');
  }
  function puntos(cantidad, llenos) {
    var c = $(IDS.puntos);
    if (!c) return;
    c.innerHTML = '';
    for (var i = 0; i < cantidad; i++) {
      var d = document.createElement('span');
      d.className = 'club-pin-punto' + (i < llenos ? ' lleno' : '');
      c.appendChild(d);
    }
  }
  function teclado() {
    var c = $(IDS.teclado);
    if (!c) return;
    c.innerHTML = '';
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'borrar'].forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'club-pin-tecla' + (t === 'borrar' ? ' club-pin-tecla-borrar' : '') + (t === '' ? ' club-pin-tecla-vacia' : '');
      b.textContent = t === 'borrar' ? 'Borrar' : t;
      if (t !== '') b.addEventListener('click', function () { tecla(t); });
      c.appendChild(b);
    });
  }

  function mostrarPanel(si) { ver(IDS.panel, si); if (si) { try { $(IDS.panel).scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} } }

  function abrir(tel) {
    est.tel = String(tel || '').replace(/\D/g, '');
    est.modo = 'entrar';
    est.pin = '';
    est.pin1 = '';
    est.codigo = '';
    aviso('');
    mostrarPanel(true);
    ver(IDS.crear, false);
    ver(IDS.teclado, true);
    ver(IDS.puntos, true);
    ver(IDS.olvide, true);
    txt(IDS.titulo, 'Ingresá tu PIN');
    txt(IDS.sub, 'Cuatro dígitos para ver tus estrellas. Si todavía no tenés PIN, lo creás con tu correo.');
    puntos(4, 0);
    teclado();
    if (!window.PG_CLUB || !window.PG_CLUB.configurado()) {
      aviso(window.PG_CLUB ? window.PG_CLUB.textoConfig : 'Falta configurar la URL del servidor del Club.', true);
      return;
    }
    window.PG_CLUB.estado(est.tel).then(function (d) {
      if (!d.existe) return modoCrear();
      if (d.bloqueadoMinutos > 0) {
        aviso('La cuenta está bloqueada por seguridad. Probá en ' + d.bloqueadoMinutos + ' minutos o recuperá tu PIN.', true);
        return;
      }
      if (d.correo) txt(IDS.sub, 'Cuenta ' + est.tel + ' · ' + d.correo);
    }).catch(function (e) { aviso(e.message, true); });
  }

  function modoCrear() {
    est.modo = 'crear';
    txt(IDS.titulo, 'Creá tu PIN');
    txt(IDS.sub, 'Poné tu correo: te mandamos un código para confirmar. Después elegís 4 dígitos.');
    puntos(0, 0);
    ver(IDS.teclado, false);
    ver(IDS.puntos, false);
    ver(IDS.crear, true);
    ver(IDS.codigo, false);
    ver(IDS.confirmar, false);
    ver(IDS.olvide, false);
    $(IDS.correo).focus();
  }

  function modoCodigo() {
    est.modo = 'codigo';
    txt(IDS.titulo, 'Revisá tu correo');
    txt(IDS.sub, 'Escribí los 6 números que te llegaron. Vencen en 10 minutos.');
    ver(IDS.enviar, false);
    ver(IDS.correo, false);
    ver(IDS.codigo, true);
    ver(IDS.confirmar, true);
    $(IDS.codigo).value = '';
    $(IDS.codigo).focus();
  }

  function modoPin(finalidad) {
    est.modo = finalidad;
    est.pin = '';
    est.pin1 = '';
    txt(IDS.titulo, finalidad === 'crear' ? 'Elegí tu PIN' : 'Elegí un PIN nuevo');
    txt(IDS.sub, '4 dígitos. Evitá 1234, 0000 o fechas fáciles.');
    ver(IDS.crear, false);
    ver(IDS.teclado, true);
    ver(IDS.puntos, true);
    ver(IDS.olvide, false);
    puntos(4, 0);
    teclado();
  }

  function tecla(t) {
    if (t === 'borrar') {
      est.pin = est.pin.slice(0, -1);
      return puntos(4, est.pin.length);
    }
    if (est.pin.length >= 4) return;
    est.pin += t;
    puntos(4, est.pin.length);
    if (est.pin.length === 4) {
      var pin = est.pin;
      setTimeout(function () { enviarPin(pin); }, 120);
    }
  }

  function enviarPin(pin) {
    if (est.modo === 'crear' || est.modo === 'recuperar') {
      if (!est.pin1) {
        if (PIN_FACIL.indexOf(pin) > -1) {
          aviso('Ese PIN es muy fácil de adivinar. Elegí otro.', true);
          est.pin = '';
          puntos(4, 0);
          return;
        }
        est.pin1 = pin;
        est.pin = '';
        puntos(4, 0);
        txt(IDS.sub, 'Repetí el PIN para confirmar.');
        return;
      }
      if (est.pin1 !== pin) {
        aviso('Los dos PIN no coinciden. Probá de nuevo.', true);
        est.pin1 = '';
        est.pin = '';
        puntos(4, 0);
        return;
      }
      var finalidad = est.modo;
      var fn = finalidad === 'crear' ? window.PG_CLUB.crearConfirmar : window.PG_CLUB.recuperarConfirmar;
      aviso('Guardando…');
      fn(est.tel, est.codigo, pin).then(function (d) {
        aviso('');
        sesionLista(d);
      }).catch(function (e) {
        aviso(e.message, true);
        est.pin1 = '';
        est.pin = '';
        puntos(4, 0);
      });
      return;
    }
    aviso('Revisando tu PIN…');
    window.PG_CLUB.entrar(est.tel, pin).then(function (d) {
      aviso('');
      sesionLista(d);
    }).catch(function (e) {
      aviso(e.message, true);
      est.pin = '';
      puntos(4, 0);
      if (e.status === 404) modoCrear();
    });
  }

  function sesionLista(d) {
    window.PG_CLUB.guardarSesion({ tel: est.tel, token: d.token, tarjeta: d.tarjeta });
    mostrarPanel(false);
    pintar(d.tarjeta);
  }

  function pintar(t) {
    t = t || {};
    var total = parseInt(t.ciclo || 0) || 10;
    var llenas = Math.max(0, Math.min(total, parseInt(t.estrellas || 0) || 0));
    var c = $(IDS.estrellas);
    if (c) {
      c.innerHTML = '';
      for (var i = 0; i < total; i++) {
        var s = document.createElement('span');
        s.textContent = '★';
        if (i < llenas) s.className = 'active';
        c.appendChild(s);
      }
      c.setAttribute('aria-label', llenas + ' de ' + total + ' estrellas');
    }
    var barra = $(IDS.barra);
    if (barra) barra.style.width = Math.min(100, Math.round((llenas / total) * 100)) + '%';
    var nombre = t.nombre ? 'Hola, ' + t.nombre + '. ' : '';
    var faltan = Math.max(0, total - llenas);
    txt(IDS.resumen, nombre + 'Tenés ' + llenas + ' de ' + total + ' estrellas' +
      (t.compras ? ' (' + t.compras + ' compras confirmadas)' : '') +
      (faltan === 0 ? ' · ¡Premio disponible!' : ' · Te faltan ' + faltan + ' para el premio.'));
    txt(IDS.estado, 'Tarjeta actualizada. Guardá tu pase en Google Wallet si querés llevarlo en el teléfono.');
    var w = $(IDS.walletEstado);
    if (w) w.textContent = 'El pase se arma con tus estrellas reales, con tu PIN.';
  }

  function conectar() {
    var btn = $('lookup-button');
    var form = $('card-form');
    var wallet = $(IDS.wallet);
    var panel = $(IDS.panel);
    if (!btn || !form || !panel) return;

    // 1) Consultar estrellas -> abre el PIN (no consulta sin PIN)
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      consultar();
    }, true);
    btn.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      consultar();
    }, true);

    function consultar() {
      var tel = String(($(IDS.tel) || {}).value || '').replace(/\D/g, '');
      if (tel.length !== 8) {
        aviso('Escribí tu WhatsApp de 8 dígitos, sin espacios.', true);
        mostrarPanel(true);
        txt(IDS.titulo, 'Falta tu WhatsApp');
        txt(IDS.sub, 'Escribí tu número de 8 dígitos y volvé a tocar "Consultar estrellas".');
        ver(IDS.crear, false);
        ver(IDS.puntos, false);
        ver(IDS.teclado, false);
        return;
      }
      var ses = window.PG_CLUB_LOGIN;
      if (ses && ses.tel === tel && ses.tarjeta) { pintar(ses.tarjeta); return; }
      abrir(tel);
    }

    // 2) Guardar en Google Wallet -> exige PIN
    wallet.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      guardarPase();
    }, true);

    function guardarPase() {
      var ses = window.PG_CLUB_LOGIN;
      if (!ses || !ses.token) {
        aviso('Para armar el pase necesitás tu PIN de 4 dígitos. Si no lo tenés, lo creás con tu correo.', true);
        var tel = String(($(IDS.tel) || {}).value || '').replace(/\D/g, '');
        if (tel.length === 8) abrir(tel); else mostrarPanel(true);
        return;
      }
      txt(IDS.walletEstado, 'Preparando tu pase…');
      // La pestaña se abre en el toque del cliente (si no, el navegador la bloquea).
      var ventana = null;
      try { ventana = window.open('about:blank', '_blank'); } catch (e) { ventana = null; }
      window.PG_CLUB.pase(ses.token).then(function (d) {
        if (!d || !d.jwt) throw new Error('El pase no está disponible. Avisá al negocio.');
        var destino = 'https://pay.google.com/gp/v/save/' + encodeURIComponent(d.jwt);
        if (ventana && !ventana.closed) { try { ventana.location.href = destino; } catch (e) { ventana = null; } }
        if (!ventana || ventana.closed) { window.location.href = destino; return; }
        txt(IDS.walletEstado, 'Pase abierto. Guardalo en Google Wallet.');
      }).catch(function (e) {
        if (ventana && !ventana.closed) { try { ventana.close(); } catch (x) {} }
        txt(IDS.walletEstado, e.message || 'No se pudo preparar el pase.');
      });
    }

    // 3) Botones del panel de PIN
    $(IDS.cancelar).addEventListener('click', function () { mostrarPanel(false); aviso(''); });
    $(IDS.olvide).addEventListener('click', function () {
      aviso('Mandando el código a tu correo…');
      window.PG_CLUB.recuperarIniciar(est.tel).then(function (d) {
        aviso('Te mandamos un código a ' + (d.correo || 'tu correo') + '.');
        modoCodigo();
        est.modo = 'recuperar';
      }).catch(function (e) { aviso(e.message, true); });
    });
    $(IDS.enviar).addEventListener('click', function () {
      var correo = String(($(IDS.correo) || {}).value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(correo)) { aviso('Escribí un correo válido, por ejemplo nombre@correo.com.', true); return; }
      aviso('Mandando el código…');
      window.PG_CLUB.crearIniciar(est.tel, correo).then(function (d) {
        aviso('Te mandamos un código a ' + (d.correo || correo) + '.');
        modoCodigo();
      }).catch(function (e) { aviso(e.message, true); });
    });
    $(IDS.confirmar).addEventListener('click', function () {
      var c = String(($(IDS.codigo) || {}).value || '').replace(/\D/g, '');
      if (c.length !== 6) { aviso('El código tiene 6 números.', true); return; }
      est.codigo = c;
      modoPin(est.modo === 'recuperar' ? 'recuperar' : 'crear');
      aviso('');
    });

    // 4) Aviso de configuracion
    var avisoCfg = $(IDS.config);
    if (avisoCfg) avisoCfg.hidden = Boolean(window.PG_CLUB && window.PG_CLUB.configurado());

    // 5) Si habia una sesion abierta, se muestran las estrellas sin pedir PIN
    var ses = window.PG_CLUB && window.PG_CLUB.leerSesion && window.PG_CLUB.leerSesion();
    if (ses) {
      window.PG_CLUB_LOGIN = ses;
      window.PG_CLUB.tarjeta(ses.token).then(function (t) {
        ses.tarjeta = t;
        var tel = $(IDS.tel);
        if (tel && !tel.value) tel.value = ses.tel;
        pintar(t);
      }).catch(function () { window.PG_CLUB.salir(); });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar);
  else conectar();
})();
