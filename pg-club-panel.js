// ============================================================================
// MI TARJETA (seccion #tarjeta de la tienda) · estrellas con PIN de 4 digitos
// ----------------------------------------------------------------------------
// Dos caminos, siempre a la vista:
//   - "Creá tu PIN": correo -> codigo de 6 numeros -> PIN de 4 digitos
//   - "Ya tengo PIN": WhatsApp + PIN
// El campo del codigo y el teclado estan siempre visibles: si el correo tarda,
// el cliente igual puede escribir el codigo cuando le llegue.
// ============================================================================
(function () {
  'use strict';

  var IDS = {
    panel: 'club-pin-panel',
    tabs: 'club-pin-tabs',
    tabCrear: 'club-pin-tab-crear',
    tabEntrar: 'club-pin-tab-entrar',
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
    ayuda: 'club-pin-ayuda',
    olvide: 'club-pin-olvide',
    noLlego: 'club-pin-no-llego',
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
  var est = { tel: '', modo: 'crear', pin: '', pin1: '', codigo: '', existe: false, requiereMostrador: false, correo: '', enviando: false, espera: 0, reloj: null, salud: null };

  function $(id) { return document.getElementById(id); }
  function txt(id, t) { var el = $(id); if (el) el.textContent = t || ''; }
  function ver(id, si) { var el = $(id); if (el) el.hidden = !si; }
  function aviso(t, error) {
    var el = $(IDS.aviso);
    if (!el) return;
    el.textContent = t || '';
    el.hidden = !t;
    el.className = 'club-pin-aviso' + (error ? ' club-pin-aviso-error' : (t ? ' club-pin-aviso-ok' : ''));
  }
  function ayuda(t, tipo) {
    var el = $(IDS.ayuda);
    if (!el) return;
    el.textContent = t || '';
    el.hidden = !t;
    el.className = 'club-pin-ayuda' + (tipo ? ' club-pin-ayuda-' + tipo : '');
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
  function marcarTab(cual) {
    var a = $(IDS.tabCrear), b = $(IDS.tabEntrar);
    if (a) a.className = 'club-pin-tab' + (cual === 'crear' || cual === 'recuperar' ? ' activo' : '');
    if (b) b.className = 'club-pin-tab' + (cual === 'entrar' ? ' activo' : '');
    ver(IDS.tabs, true);
  }
  function teclado() {
    var c = $(IDS.teclado);
    if (!c || c.getAttribute('data-listo') === '1') return;
    c.setAttribute('data-listo', '1');
    c.innerHTML = '';
    var teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'borrar'];
    teclas.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'club-pin-tecla' + (t === 'borrar' ? ' club-pin-tecla-borrar' : '') + (t === '' ? ' club-pin-tecla-vacia' : '');
      b.textContent = t === 'borrar' ? 'Borrar' : t;
      if (t === '') { b.disabled = true; b.setAttribute('aria-hidden', 'true'); }
      if (t !== '') b.addEventListener('click', function () { tecla(t); });
      c.appendChild(b);
    });
  }

  // ---------------------------------------------------------------- pantallas
  function mostrarPanel(si) {
    var p = $(IDS.panel);
    if (!p) return;
    p.hidden = !si;
    if (si) { try { p.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { p.scrollIntoView(); } }
  }

  // Pantalla 1: crear el PIN. Solo WhatsApp (ya escrito) + PIN dos veces.
  function modoCrear(motivo) {
    est.modo = 'crear';
    est.pin = '';
    est.pin1 = '';
    ver(IDS.tabs, false);
    ver(IDS.crear, false);
    ver(IDS.olvide, false);
    modoPin();
    if (motivo) aviso(motivo);
  }

  // Pantalla 2: ya tiene PIN, entra con WhatsApp + 4 digitos.
  function modoEntrar(motivo) {
    est.modo = 'entrar';
    est.pin = '';
    est.pin1 = '';
    ver(IDS.tabs, false);
    ver(IDS.crear, false);
    txt(IDS.titulo, 'Ingresá tu PIN');
    txt(IDS.sub, 'Escribí tus 4 dígitos para ver tus estrellas.');
    ver(IDS.teclado, true);
    ver(IDS.puntos, true);
    ver(IDS.olvide, true);
    puntos(4, 0);
    teclado();
    aviso(motivo || '');
    ayuda('');
  }

  // Un numero que ya tiene compras y todavia no tiene PIN no se puede abrir
  // desde aca: el PIN lo crea el negocio. Asi nadie ve la tarjeta de otro
  // cliente solo por escribir su WhatsApp.
  function modoMostrador() {
    est.modo = 'mostrador';
    est.pin = '';
    est.pin1 = '';
    ver(IDS.tabs, false);
    ver(IDS.crear, false);
    ver(IDS.olvide, false);
    ver(IDS.teclado, false);
    ver(IDS.puntos, false);
    txt(IDS.titulo, 'Este WhatsApp ya es cliente del Club');
    txt(IDS.sub, 'Para crear tu PIN, escribinos al WhatsApp 5797 3097 y te lo creamos al instante. Después entrás acá con tus 4 dígitos.');
    aviso('');
    ayuda('');
  }

  // Pantalla 3: recuperar (manda el codigo al correo ya guardado).
  function modoRecuperar() {
    est.modo = 'recuperar';
    est.pin = '';
    est.pin1 = '';
    marcarTab('recuperar');
    txt(IDS.titulo, 'Recuperá tu PIN');
    txt(IDS.sub, 'Te mandamos un código al correo con el que creaste tu PIN. Después elegís 4 dígitos nuevos.');
    ver(IDS.crear, true);
    ver(IDS.correo, false);
    ver(IDS.enviar, true);
    ver(IDS.codigo, true);
    ver(IDS.confirmar, true);
    ver(IDS.teclado, false);
    ver(IDS.puntos, false);
    ver(IDS.olvide, false);
    if (!est.enviando) { txt(IDS.enviar, est.espera > 0 ? 'Reenviar en ' + est.espera + ' s' : 'Mandarme el código al correo'); $(IDS.enviar).disabled = est.espera > 0; }
    aviso('');
  }

  // Pantalla 4: elegir el PIN de 4 digitos (dos veces).
  function modoPin() {
    est.pin = '';
    est.pin1 = '';
    txt(IDS.titulo, 'Creá tu PIN');
    txt(IDS.sub, 'Elegí 4 dígitos y repetilos. Con eso entrás a ver tus estrellas.');
    ver(IDS.crear, false);
    ver(IDS.tabs, false);
    ver(IDS.teclado, true);
    ver(IDS.puntos, true);
    ver(IDS.olvide, false);
    puntos(4, 0);
    teclado();
    aviso('');
  }

  function tecla(t) {
    if (t === 'borrar') {
      est.pin = est.pin.slice(0, -1);
      return puntos(4, est.pin.length);
    }
    if (!/^[0-9]$/.test(t)) return;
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
        aviso('');
        return;
      }
      if (est.pin1 !== pin) {
        aviso('Los dos PIN no coinciden. Probá de nuevo.', true);
        est.pin1 = '';
        est.pin = '';
        puntos(4, 0);
        txt(IDS.sub, '4 dígitos. Evitá 1234, 0000 o fechas fáciles.');
        return;
      }
      aviso('Guardando…');
      window.PG_CLUB.crearDirecto(est.tel, pin).then(function (d) {
        aviso('');
        sesionLista(d);
      }).catch(function (e) {
        var m = (e && e.message) || 'No se pudo guardar el PIN.';
        if (e && e.status === 409) { modoEntrar('Ese número ya tiene PIN. Entrá con tus 4 dígitos.'); return; }
        aviso(m, true);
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
      if (e.status === 404) modoCrear('Ese número todavía no tiene PIN. Elegí uno de 4 dígitos.');
    });
  }

  function sesionLista(d) {
    var t = (d && d.tarjeta) || {};
    // La sesion queda atada al WhatsApp que devolvio el servidor (el del pase).
    var tel = String(t.tel || est.tel || '').replace(/\D/g, '');
    window.PG_CLUB.guardarSesion({ tel: tel, token: d.token, tarjeta: t });
    mostrarPanel(false);
    aviso('');
    ayuda('');
    pintar(t);
  }

  function limpiarTarjeta() {
    var c = $(IDS.estrellas);
    if (c) c.innerHTML = '';
    var barra = $(IDS.barra);
    if (barra) barra.style.width = '0%';
    txt(IDS.resumen, 'Tu saldo aparecerá después de una consulta válida.');
  }

  function pintar(t) {
    t = t || {};
    // Lo que se muestra tiene que ser la tarjeta del numero que esta escrito.
    var escrito = String((($(IDS.tel) || {}).value) || '').replace(/\D/g, '');
    if (t.tel && escrito && String(t.tel) !== escrito) { limpiarTarjeta(); return; }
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

  // ------------------------------------------------------- envio del codigo
  function esperar(segundos) {
    est.espera = segundos;
    if (est.reloj) clearInterval(est.reloj);
    var boton = $(IDS.enviar);
    if (!boton) return;
    boton.disabled = true;
    txt(IDS.enviar, 'Reenviar en ' + est.espera + ' s');
    est.reloj = setInterval(function () {
      est.espera -= 1;
      if (est.espera <= 0) {
        clearInterval(est.reloj);
        est.reloj = null;
        est.espera = 0;
        boton.disabled = false;
        txt(IDS.enviar, est.modo === 'recuperar' ? 'Mandarme el código al correo' : 'Reenviar código al correo');
        return;
      }
      txt(IDS.enviar, 'Reenviar en ' + est.espera + ' s');
    }, 1000);
  }

  function mandarCodigo() {
    if (est.enviando) return;
    var boton = $(IDS.enviar);
    var esRecuperar = est.modo === 'recuperar';
    var correo = '';
    if (!esRecuperar) {
      correo = String(($(IDS.correo) || {}).value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(correo)) {
        aviso('Escribí un correo válido, por ejemplo nombre@correo.com.', true);
        return;
      }
    }
    est.enviando = true;
    if (boton) { boton.disabled = true; boton.textContent = 'Mandando…'; }
    aviso('Mandando el código… puede tardar unos segundos.');
    ayuda('');
    var pedido = esRecuperar
      ? window.PG_CLUB.recuperarIniciar(est.tel)
      : window.PG_CLUB.crearIniciar(est.tel, correo);
    pedido.then(function (d) {
      est.enviando = false;
      var destino = (d && d.correo) ? d.correo : correo;
      aviso('Código enviado a ' + (destino || 'tu correo') + '. Escribilo acá abajo.');
      ayuda('Si no llega en 1 o 2 minutos, mirá en Spam o Promociones y tocá «Reenviar».', 'aviso');
      esperar(60);
      var c = $(IDS.codigo);
      if (c) { try { c.focus(); } catch (e) {} }
    }).catch(function (e) {
      est.enviando = false;
      if (boton) { boton.disabled = false; boton.textContent = esRecuperar ? 'Mandarme el código al correo' : 'Enviar código al correo'; }
      aviso((e && e.message) || 'No se pudo mandar el código.', true);
      ayuda('Sin código no se puede crear el PIN. Revisá el correo o probá de nuevo en unos segundos.', 'aviso');
    });
  }

  // ------------------------------------------------------------------- salud
  function latido() {
    if (!window.PG_CLUB || typeof window.PG_CLUB.salud !== 'function') return;
    window.PG_CLUB.salud().then(function (d) {
      est.salud = d || {};
    }).catch(function () { /* si no contesta, se intenta igual */ });
  }

  // ------------------------------------------------------------------- abrir
  function abrir(tel) {
    est.tel = String(tel || '').replace(/\D/g, '');
    est.pin = '';
    est.pin1 = '';
    est.codigo = '';
    est.existe = false;
    est.requiereMostrador = false;
    est.correo = '';
    est.espera = 0;
    if (est.reloj) { clearInterval(est.reloj); est.reloj = null; }
    mostrarPanel(true);
    ayuda('');
    aviso('');
    latido();
    if (!window.PG_CLUB || !window.PG_CLUB.configurado()) {
      modoEntrar();
      aviso(window.PG_CLUB ? window.PG_CLUB.textoConfig : 'Falta configurar la URL del servidor del Club.', true);
      return;
    }
    aviso('Revisando tu WhatsApp…');
    window.PG_CLUB.estado(est.tel).then(function (d) {
      d = d || {};
      est.existe = Boolean(d.existe);
      est.requiereMostrador = Boolean(d.requiereMostrador);
      est.correo = d.correo || '';
      if (d.bloqueadoMinutos > 0) {
        modoEntrar('La cuenta está bloqueada por seguridad. Probá en ' + d.bloqueadoMinutos + ' minutos o pedí que te reinicien el PIN en el negocio.');
        return;
      }
      if (est.existe) modoEntrar('');
      else if (est.requiereMostrador) modoMostrador();
      else modoCrear('');
    }).catch(function (e) {
      modoEntrar();
      aviso((e && e.message) || 'No pudimos revisar tu número. Probá de nuevo.', true);
    });
  }

  // ---------------------------------------------------------------- conectar
  function conectar() {
    var btn = $('lookup-button');
    var form = $('card-form');
    var wallet = $(IDS.wallet);
    var panel = $(IDS.panel);
    if (!btn || !form || !panel) return;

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
        mostrarPanel(true);
        txt(IDS.titulo, 'Falta tu WhatsApp');
        txt(IDS.sub, 'Escribí tu número de 8 dígitos y volvé a tocar «Consultar estrellas».');
        ver(IDS.crear, false);
        ver(IDS.tabs, false);
        ver(IDS.teclado, false);
        ver(IDS.puntos, false);
        ver(IDS.olvide, false);
        aviso('El número tiene que tener 8 dígitos, sin espacios.', true);
        return;
      }
      var ses = window.PG_CLUB_LOGIN;
      if (ses && ses.tel === tel && ses.tarjeta) { pintar(ses.tarjeta); return; }
      // Otro numero: se cierra la sesion anterior. El PIN se pide de nuevo.
      if (ses && ses.tel !== tel) { window.PG_CLUB.salir(); limpiarTarjeta(); }
      abrir(tel);
    }

    // La tienda enlaza a la pagina de Mi Tarjeta (el boton es un enlace, no
    // un boton con id): si existe el boton con id, se conecta el pase directo.
    if (wallet) wallet.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      guardarPase();
    }, true);

    // Si el cliente escribe otro numero, se borra la tarjeta que habia a la
    // vista y se cierra la sesion del numero anterior.
    var campo = $(IDS.tel);
    if (campo) campo.addEventListener('input', function () {
      var escrito = String(campo.value || '').replace(/\D/g, '');
      var ses = window.PG_CLUB_LOGIN;
      if (ses && ses.tel !== escrito) { window.PG_CLUB.salir(); }
      limpiarTarjeta();
      mostrarPanel(false);
      txt(IDS.estado, 'Ingresá tu WhatsApp de 8 dígitos para consultar.');
    });

    function guardarPase() {
      var ses = window.PG_CLUB_LOGIN;
      if (!ses || !ses.token) {
        var tel = String(($(IDS.tel) || {}).value || '').replace(/\D/g, '');
        if (tel.length === 8) abrir(tel); else { mostrarPanel(true); modoCrear(); }
        aviso('Para armar el pase necesitás tu PIN. Si todavía no lo tenés, creálo con tu WhatsApp y 4 dígitos.', true);
        return;
      }
      txt(IDS.walletEstado, 'Preparando tu pase…');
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

    // ------------------------------------------------------- botones del panel
    var tabCrear = $(IDS.tabCrear);
    if (tabCrear) tabCrear.addEventListener('click', function () {
      if (!est.tel) { modoCrear(); aviso('Escribí tu WhatsApp y tocá «Consultar estrellas».', true); return; }
      if (est.requiereMostrador) { modoMostrador(); return; }
      modoCrear();
    });
    var tabEntrar = $(IDS.tabEntrar);
    if (tabEntrar) tabEntrar.addEventListener('click', function () {
      if (!est.tel) { modoCrear(); aviso('Escribí tu WhatsApp y tocá «Consultar estrellas».', true); return; }
      modoEntrar();
    });

    var cancelar = $(IDS.cancelar);
    if (cancelar) cancelar.addEventListener('click', function () { mostrarPanel(false); aviso(''); ayuda(''); });

    var noLlego = $(IDS.noLlego);
    if (noLlego) noLlego.addEventListener('click', function () {
      aviso('Revisando el envío…');
      window.PG_CLUB.salud(est.tel).then(function (d) {
        d = d || {};
        var u = d.ultimoEnvio;
        var c = d.correo || {};
        if (c.configurado === false) {
          aviso('El servicio del Club no tiene el correo configurado, por eso no llega. Avisá al negocio.', true);
          return;
        }
        if (!u) {
          aviso('El Club no registró ningún envío para este número. Puede que el servicio del Club no esté actualizado: avisá al negocio.', true);
          return;
        }
        var hace = u.cuando ? Math.max(0, Math.round((Date.now() - u.cuando) / 1000)) : 0;
        if (u.ok) {
          aviso('El Club sí mandó el código a ' + (u.correo || 'tu correo') + (hace ? ' hace ' + (hace < 90 ? hace + ' segundos' : Math.round(hace / 60) + ' minutos') : '') + '. Si no lo ves, mirá en Spam o Promociones.');
        } else {
          aviso('El Club no pudo mandar el correo: ' + (u.error || 'el proveedor lo rechazó') + '. Avisá al negocio.', true);
        }
      }).catch(function () {
        aviso('No pudimos consultar el estado del envío. Probá de nuevo en unos segundos.', true);
      });
    });

    var olvide = $(IDS.olvide);
    if (olvide) olvide.addEventListener('click', function () {
      ayuda('Para recuperar tu PIN, pedí en el negocio que te lo reinicien. Te dan uno nuevo al momento y entrás con ese.', 'aviso');
      aviso('');
    });

    $(IDS.enviar).addEventListener('click', mandarCodigo);

    $(IDS.confirmar).addEventListener('click', function () {
      var c = String(($(IDS.codigo) || {}).value || '').replace(/\D/g, '');
      if (c.length !== 6) { aviso('El código tiene 6 números. Copialo del correo que te llegó.', true); return; }
      est.codigo = c;
      aviso('');
      ayuda('');
      modoPin();
    });

    var codigoInput = $(IDS.codigo);
    if (codigoInput) {
      codigoInput.addEventListener('input', function () { codigoInput.value = codigoInput.value.replace(/\D/g, '').slice(0, 6); });
      codigoInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); $(IDS.confirmar).click(); }
      });
    }
    var correoInput = $(IDS.correo);
    if (correoInput) correoInput.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); $(IDS.enviar).click(); }
    });

    // Aviso si falta la URL del servidor del Club
    var avisoCfg = $(IDS.config);
    if (avisoCfg) avisoCfg.hidden = Boolean(window.PG_CLUB && window.PG_CLUB.configurado());

    // Si habia una sesion abierta, se muestran las estrellas sin pedir nada
    var ses = window.PG_CLUB && window.PG_CLUB.leerSesion && window.PG_CLUB.leerSesion();
    if (ses) {
      window.PG_CLUB_LOGIN = ses;
      window.PG_CLUB.tarjeta(ses.token).then(function (t) {
        ses.tarjeta = t;
        var tel = $(IDS.tel);
        if (tel && !tel.value && t && t.tel) tel.value = t.tel;
        pintar(t);
      }).catch(function () { window.PG_CLUB.salir(); });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar);
  else conectar();
})();
