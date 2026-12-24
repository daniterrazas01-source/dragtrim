/* carrera.js — Race 1 vs 1 (0.7): dos autos, cada uno con Drag Tree en su teléfono. Se juntan en una sala por internet
   con un código de 5 letras (cada teléfono con sus datos, sin hotspot: sala.js y fuente/sala/) o, sin señal, con dos QR
   (WebRTC por la misma red Wi-Fi). Daniel alinea los autos, los dos tocan "Listo" y la app prende pre-stage, stage y
   baja el árbol en los dos teléfonos a la vez (relojes sincronizados). Cada quien se mide contra su propia verde con la
   medición de siempre (app.js) y al final la boleta junta los dos carriles con las reglas de pista.
   Piezas: DragSala (sala.js), DragQR (qr.js), DragEnlace (enlace.js), DragCarreraNucleo (carrera_nucleo.js) y DragApp.
   Diseño: archivo/ideas/race_1vs1.md, race_1vs1_programa.md y race_1vs1_notas.md (la sala por internet). */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const isFin = Number.isFinite;
  const N = window.DragCarreraNucleo;
  const A = () => window.DragApp;
  if (!N || !document.getElementById('rc')) return;
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } },
  };
  const PARAMS = new URLSearchParams(location.search);
  const SIM_SENS = PARAMS.has('simsens');   // pruebas: el auto de este teléfono es simulado aunque el rival sea real
  // Sala por internet (fuente/sala/, en la cuenta de Cloudflare de Daniel, publicada el 31 oct con .github/workflows/sala.yml).
  // ?sala=ws://… pone otra (pruebas con fuente/pruebas/sala_local.mjs); ?sala= (vacía) hace como si no hubiera sala.
  const SALA_PUBLICADA = 'wss://dragtree-sala.dani-terrazas01.workers.dev';
  const SALA_URL = PARAMS.has('sala') ? PARAMS.get('sala') : SALA_PUBLICADA;
  const ANTICIPO_MS = 1500;                 // el anfitrión manda la salida con este tiempo de anticipación (Wi-Fi)
  const ANTICIPO_SALA_MS = 2500;            // por internet la salida pasa por la sala y el otro confirma: más tiempo
  const SIN_SALIDA_S = 25;                  // si no arrancó a los 25 s de la verde, cuenta como "no salió"
  // Nadie corre solo (31 oct 2026, sincronia_test.py): con un corte total de señal justo al mandar la salida, el árbol bajaba
  // en un solo teléfono (su "sí" o el "cancela" del otro se quedaban atorados). Ahora, mientras corre la cuenta, cada
  // teléfono le manda al otro un latido cada 250 ms; 1 s antes de los ámbar, si alguno lleva más de 1.5 s sin oír al otro,
  // cancela en los dos (el aviso llega antes de los ámbar). Solo con un otro teléfono que también late (0.7.4 o más nueva).
  const LATIDO_MS = 250, REVISION_MS = 1000, SILENCIO_MS = 1500;
  const otroCarril = (c) => (c === 'izq' ? 'der' : 'izq');
  const CANCELO = 'El otro carril canceló la salida.';

  // lo que se sabe del otro teléfono (err: cota de su reloj contra la sala; seFue: tocó "Salir")
  const otroNuevo = () => ({ listo: false, sensores: false, gps: null, sinc: false, err: null, app: null, visto: false, seFue: false, late: false });
  const R = {
    fase: 'cerrado',   // cerrado | inicio | emparejar | sala | arbol | corriendo | boleta | detalle (viendo su corrida)
    rol: null, simulado: false, E: null, id: '', carrilAnf: 'izq', intento: 0,
    cfg: Object.assign({ arbol: 'pro', dist: 402.336 }, LS.get('dragtrim.carrera.cfg', {})),
    yo: { listo: false }, otro: otroNuevo(),
    ronda: 0, prog: null, tVerde: NaN, tUltAmbar: NaN, raf: 0, timers: [], okSalida: false, tOtro: 0, anulada: 0,
    salida: null, tMandado: 0,   // con qué se corrió esta ronda (carril, árbol, distancia, sincronía): en la sala ya pudo cambiar
    resYo: null, resOtro: null, resMandado: false, runYo: null, marcador: { yo: 0, otro: 0 }, contadas: new Set(),
    motivo: '',        // por qué se canceló la salida: se queda en la sala hasta volver a tocar Listo
    escaner: null, cam: null, codigoMio: '', autoSim: false,
  };
  const miCarril = () => (R.rol === 'invitado' ? otroCarril(R.carrilAnf) : R.carrilAnf);
  const esAnfitrion = () => R.rol === 'anfitrion';
  const usaSimulado = () => SIM_SENS || (R.simulado && !A().sensoresActivos());
  const esSala = () => !!(R.E && R.E.tipo === 'sala');
  // Cómo está la medición de cada teléfono. Sin GPS no deja ponerse Listo, igual que "Armar medición": antes la sala decía
  // "Sensores listos" aunque el permiso estuviera negado o no hubiera señal, y la carrera se perdía con un "No salió".
  const GPS_TXT = { simulado: 'Auto simulado', apagado: 'Sin sensores', sin_permiso: 'Sin permiso de ubicación', buscando: 'Buscando GPS…', solo_gps: 'Solo GPS, sin acelerómetro', debil: 'GPS débil', listo: 'Sensores listos' };
  const GPS_SIRVE = new Set(['simulado', 'solo_gps', 'debil', 'listo']);
  const miGps = () => (usaSimulado() ? 'simulado' : A().estadoGps());
  // Reloj del programa del árbol: por la sala, la hora de la sala; por Wi-Fi, la del teléfono que creó la carrera
  const enRef = () => !!R.E && (esSala() || !esAnfitrion());
  const relojAlDia = () => { if (R.E && R.E.revisarReloj) R.E.revisarReloj(); };   // por si el teléfono se durmió (sala.js)
  const aRef = (t) => (enRef() ? R.E.aOtro(t) : t);
  const deRef = (t) => (enRef() ? R.E.aLocal(t) : t);
  // Qué tan parejas salen las dos verdes (cota, ms): por la sala se suman la de los dos teléfonos contra ella
  function errSinc() {
    const r = R.E && R.E.reloj;
    if (!r || !r.listo || !isFin(r.error_ms)) return NaN;
    return esSala() ? r.error_ms + (isFin(R.otro.err) ? R.otro.err : 0) : r.error_ms;
  }
  // Identidad de este teléfono para la sala (así lo reconoce si se reconecta)
  function idTelefono() {
    let id = LS.get('dragtrim.carrera.id', '');
    if (!id) { id = 'T' + Math.random().toString(36).slice(2, 12); LS.set('dragtrim.carrera.id', id); }
    return id;
  }

  // La sala abierta se recuerda en este teléfono: si se cierra la app (o el teléfono la cierra para ahorrar memoria), "Volver
  // a la sala" regresa con el mismo lugar, la ronda y el marcador. Antes, quien creó la sala ya no podía volver a entrar.
  const SALA_LS = 'dragtrim.carrera.sala', SALA_VIVE_MS = 12 * 3600 * 1000;
  function recordarSala() {
    if (!esSala()) return;
    LS.set(SALA_LS, { codigo: R.E.codigo, rol: R.rol, t: Date.now(), id: R.id, carrilAnf: R.carrilAnf, ronda: R.ronda, marcador: R.marcador, contadas: [...R.contadas].slice(-5),
      res: R.resYo, corriendo: !R.resYo && (R.fase === 'arbol' || R.fase === 'corriendo') });
  }
  function salaGuardada() {
    const g = LS.get(SALA_LS, null);
    return g && window.DragSala && DragSala.RE_CODIGO.test(g.codigo || '') && (g.rol === 'anfitrion' || g.rol === 'invitado') && Date.now() - g.t < SALA_VIVE_MS ? g : null;
  }
  function restaurar(g) {
    const n = (x) => (isFin(x) && x > 0 ? x : 0), m = g.marcador || {};
    R.id = g.id || ''; R.carrilAnf = g.carrilAnf === 'der' ? 'der' : 'izq'; R.ronda = n(g.ronda);
    R.marcador = { yo: n(m.yo), otro: n(m.otro) }; R.contadas = new Set(g.contadas || []);
    // se cerró a media corrida: esa medición se perdió; el rival recibe un "no terminó" en vez de esperar para siempre
    R.resYo = g.res || (g.corriendo ? { ok: false, motivo: 'Se cerró la app' } : null);
  }

  function despues(ms, fn) { const id = setTimeout(fn, ms); R.timers.push(id); return id; }
  function limpiarTimers() { R.timers.forEach(clearTimeout); R.timers = []; cancelAnimationFrame(R.raf); R.raf = 0; }

  // ---------------------------------------------------------------- pantallas
  const PASOS = ['rcInicio', 'rcCodigo', 'rcUnir', 'rcQr', 'rcEscaner', 'rcTexto', 'rcSala', 'rcArbol'];
  function verPaso(id) {
    for (const p of PASOS) $('#' + p).hidden = p !== id;
    $('#rc').classList.toggle('en-arbol', id === 'rcArbol');
    $('#rcSalir').textContent = id === 'rcArbol' ? 'Cancelar' : 'Salir';
  }
  function mostrarOverlay(si) {
    $('#rc').hidden = !si;
    document.body.classList.toggle('carrera', !!si);
  }
  function chip(txt, cls) {
    const c = $('#rcChip');
    c.hidden = !txt; c.textContent = txt || ''; c.className = 'rc-chip' + (cls ? ' ' + cls : '');
  }
  function aviso(el, txt, err) { el.textContent = txt || ''; el.classList.toggle('err', !!err); }

  // ---------------------------------------------------------------- abrir / cerrar
  function abrir() {
    if (R.fase !== 'cerrado') { volver(); return; }
    R.fase = 'inicio';
    verPaso('rcInicio'); chip(''); aviso($('#rcInicioMsg'), '');
    const g = salaGuardada(), b = $('#rcVolverSala');
    b.hidden = !g; b.disabled = false;
    if (g) b.textContent = `Volver a la sala ${g.codigo}`;
    mostrarOverlay(true);
  }
  function apagarCamara() {
    if (R.escaner) { try { R.escaner.detener(); } catch (e) { /* */ } R.escaner = null; }
    if (R.cam && window.DragQR) { DragQR.soltar(R.cam); R.cam = null; }
  }
  // Termina la carrera por completo: cierra la conexión, desarma la medición y vuelve a Medir
  function terminar() {
    limpiarTimers(); apagarCamara();
    const E = R.E; R.E = null;   // primero se suelta: lo que avise al cerrarse ya no toca las pantallas
    if (E) { try { E.enviar({ tipo: 'adios' }); } catch (e) { /* */ } try { E.cerrar(); } catch (e) { /* */ } }
    R.rol = null; R.simulado = false; R.fase = 'cerrado'; R.intento++;
    R.yo.listo = false; R.otro = otroNuevo(); R.motivo = '';
    R.resYo = null; R.resOtro = null; R.runYo = null; R.prog = null; R.salida = null; R.anulada = 0;
    R.marcador = { yo: 0, otro: 0 }; R.contadas = new Set(); R.ronda = 0;
    mostrarOverlay(false);
    // siempre de regreso a Medir: la boleta de la carrera puede seguir en pantalla aunque la medición ya se haya cerrado
    // (al cancelar ya corriendo o con "No salió"); antes "Salir de la carrera" no hacía nada ahí (Daniel, 31 oct)
    A().salir();
  }
  function botonSalir() {
    // con la verde ya encendida es "Canceló la corrida", como en la pantalla de la medición: la carrera cuenta
    if (R.fase === 'arbol') { if (isFin(R.tVerde)) { A().salir(); alCancelar(); } else cancelarRonda('Cancelaste la salida.', CANCELO); return; }
    if (R.fase === 'sala' && !confirm('¿Salir de la carrera? Se corta la conexión con el otro teléfono.')) return;
    terminar();
  }
  // Desde la boleta: si el resultado no ha salido de este teléfono (sin señal), el otro se quedaría esperándolo
  function salirDeBoleta() {
    if (R.resYo && !R.resMandado && R.E && !confirm('Tu resultado todavía no le llega al otro teléfono porque aquí no hay señal. ¿Salir de todos modos?')) return;
    terminar();
  }
  // Desde el resultado o el historial: regresa a la sala de la carrera abierta
  function volver() {
    if (!R.E) { terminar(); abrir(); return; }
    A().salir();   // debajo de la sala queda Medir, no la boleta anterior
    R.yo.listo = false; R.motivo = ''; enviarEstado();
    entrarSala();
  }

  // ---------------------------------------------------------------- conexión: sala por internet o dos QR
  // Los dos caminos (DragSala y DragEnlace) se portan igual: estado, mensaje, reloj, enviar, aLocal/aOtro, cerrar.
  function escuchar(E) {
    E.on('estado', (s, info) => { if (R.E === E) alEstado(s, info); });
    E.on('mensaje', (m) => { if (R.E === E) alMensaje(m); });
    let sincAntes = false, tEstado = 0;
    E.on('reloj', (rel) => {
      if (R.E !== E) return;
      if (R.fase === 'sala') { pintarSala(); revisarSalida(); }
      // cómo va su reloj: el que no decide la salida (por la sala, los dos: cada uno se sincroniza con ella)
      const ahora = performance.now();
      if ((!esAnfitrion() || esSala()) && (!!(rel && rel.listo) !== sincAntes || ahora - tEstado > (esSala() ? 10000 : 3000))) { sincAntes = !!(rel && rel.listo); tEstado = ahora; enviarEstado(); }
    });
    return E;
  }
  function nuevoEnlace(rol) { const E = DragEnlace.crear({ rol }); R.E = E; return escuchar(E); }

  // ---- sala por internet: uno la crea y le dice el código al otro (sin hotspot; cada teléfono con sus datos)
  function sinSala(texto) {
    R.fase = 'inicio'; R.rol = null; verPaso('rcInicio'); chip('');
    aviso($('#rcInicioMsg'), texto || (DragSala.TXT.sin_url + ' Por ahora usen "¿Sin señal en la pista? Conectar con QR".'), true);
    $('.rc-sinred').open = true;
  }
  // sin internet no hay sala: de regreso al inicio, con lo del QR abierto
  const sinInternet = (e) => sinSala(`${(e && e.message) || DragSala.TXT.sin_red} Sin internet, conéctense con QR por Wi-Fi:`);
  async function crearSala() {
    if (!window.DragSala) return;
    if (!SALA_URL) { sinSala(); return; }
    const tok = ++R.intento;
    R.rol = 'anfitrion'; R.simulado = false; R.id = Math.random().toString(36).slice(2, 10); R.fase = 'emparejar';
    verPaso('rcCodigo');
    $('#rcCodigoTxt').textContent = '· · · · ·'; $('#rcCopiarCodigo').hidden = true; $('#rcCodigoEspera').hidden = true;
    aviso($('#rcCodigoMsg'), 'Creando la sala…');
    let S;
    try { S = await DragSala.crearSala({ url: SALA_URL, id: idTelefono() }); }
    catch (e) {
      if (tok !== R.intento) return;
      if (e && e.causa === 'sin_red') sinInternet(e); else aviso($('#rcCodigoMsg'), (e && e.message) || 'No se pudo crear la sala.', true);
      return;
    }
    if (tok !== R.intento) { S.cerrar(); return; }   // salió mientras se creaba
    R.E = escuchar(S);
    $('#rcCodigoTxt').textContent = S.codigo; $('#rcCopiarCodigo').hidden = false;
    aviso($('#rcCodigoMsg'), '');
    alEstado(S.estado, { motivo: S.motivo });
  }
  function unirSala() {
    if (!window.DragSala) return;
    if (!SALA_URL) { sinSala(); return; }
    R.intento++;
    R.rol = 'invitado'; R.simulado = false; R.fase = 'emparejar';
    verPaso('rcUnir');
    aviso($('#rcUnirMsg'), 'Son 5 letras y números; te lo dice el que creó la sala.');
    $('#rcEntrar').disabled = false;
    const inp = $('#rcCodIn'); inp.value = '';
    setTimeout(() => { try { inp.focus(); } catch (e) { /* */ } }, 60);
  }
  async function entrarConCodigo() {
    const cod = $('#rcCodIn').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cod.length !== 5) { aviso($('#rcUnirMsg'), 'El código tiene 5 letras y números.', true); return; }
    if (!DragSala.RE_CODIGO.test(cod)) { aviso($('#rcUnirMsg'), 'Revisa el código: no lleva O, I, 0 ni 1.', true); return; }
    const tok = ++R.intento;
    $('#rcEntrar').disabled = true; aviso($('#rcUnirMsg'), 'Entrando a la sala…');
    let S;
    try { S = await DragSala.unirse({ url: SALA_URL, codigo: cod, id: idTelefono() }); }
    catch (e) {
      if (tok !== R.intento) return;
      $('#rcEntrar').disabled = false;
      if (e && e.causa === 'sin_red') sinInternet(e); else aviso($('#rcUnirMsg'), (e && e.message) || 'No se pudo entrar a la sala.', true);
      return;
    }
    if (tok !== R.intento) { S.cerrar(); return; }
    $('#rcEntrar').disabled = false;
    const g = salaGuardada();
    if (g && g.codigo === cod && g.rol === 'invitado') restaurar(g);   // volvió tecleando el código
    R.E = escuchar(S);
    alEstado(S.estado, { motivo: S.motivo });
  }
  // "Volver a la sala": la misma de antes, con el mismo lugar (también quien la creó)
  async function volverASala() {
    const g = salaGuardada(), b = $('#rcVolverSala');
    if (!g || !SALA_URL) return;
    const tok = ++R.intento;
    b.disabled = true; aviso($('#rcInicioMsg'), `Volviendo a la sala ${g.codigo}…`);
    const S = DragSala.crear({ url: SALA_URL, rol: g.rol, codigo: g.codigo, id: idTelefono(), crear: false });
    try { await S.iniciar(); }
    catch (e) {
      S.cerrar();
      if (tok !== R.intento) return;
      b.disabled = false;
      if (e && e.causa === 'sin_red') { aviso($('#rcInicioMsg'), e.message, true); return; }
      LS.set(SALA_LS, null); b.hidden = true;
      aviso($('#rcInicioMsg'), 'Esa sala ya no se puede abrir. Crea otra o entra con un código.', true);
      return;
    }
    if (tok !== R.intento) { S.cerrar(); return; }
    R.rol = g.rol; R.simulado = false; restaurar(g);
    R.E = escuchar(S);
    entrarSala();
    alEstado(S.estado, { motivo: S.motivo });
  }
  async function crear() {
    if (!window.DragEnlace || !window.DragQR) return;
    R.rol = 'anfitrion'; R.simulado = false; R.id = Math.random().toString(36).slice(2, 10);
    R.fase = 'emparejar';
    const tok = ++R.intento;
    verPaso('rcQr');
    $('#rcQrPaso').textContent = 'Paso 1 de 2'; $('#rcQrTit').textContent = 'Escanea este código con el otro teléfono';
    aviso($('#rcQrTxt'), 'Preparando el código…');
    $('#rcLeerResp').hidden = true; $('#rcQrEspera').hidden = true;
    limpiarQr();
    // con permiso de cámara el navegador pone las IP reales en el código (sin él puede no conectar)
    const cam = await DragQR.pedirCamara();
    if (tok !== R.intento) { DragQR.soltar(cam); return; }   // salió (o empezó otra vez) mientras contestaba el permiso
    R.cam = cam;
    let codigo = '';
    try {
      codigo = await nuevoEnlace('anfitrion').oferta();
    } catch (e) {
      if (tok !== R.intento) return;
      aviso($('#rcQrTxt'), 'No se pudo preparar la conexión: ' + (e && e.message || e), true);
      apagarCamara();
      return;
    }
    if (tok !== R.intento) return;
    R.codigoMio = codigo;
    apagarCamara();
    DragQR.dibujar($('#rcQrCanvas'), R.codigoMio);
    aviso($('#rcQrTxt'), 'En el otro teléfono: Race 1 vs 1 → "Unirme a una carrera", y apunta su cámara aquí.');
    $('#rcLeerResp').hidden = false;
  }
  function unirme() {
    if (!window.DragEnlace || !window.DragQR) return;
    R.rol = 'invitado'; R.simulado = false; R.fase = 'emparejar'; R.intento++;
    escanear('o', 'Paso 1 de 2', 'Escanea el código del teléfono que creó la carrera');
  }
  // Abre la cámara para leer el código del otro: 'o' = oferta (invitado), 'a' = respuesta (anfitrión)
  function escanear(tipo, paso, titulo) {
    verPaso('rcEscaner');
    $('#rcEscPaso').textContent = paso; $('#rcEscTit').textContent = titulo;
    aviso($('#rcEscTxt'), 'Acerca el teléfono hasta que el código llene el cuadro.');
    apagarCamara();
    R.escaner = DragQR.escaner($('#rcVideo'), {
      filtro: (t) => t.startsWith('DT1' + tipo) || t.startsWith('DT1' + tipo.toUpperCase()),
      alLeer: (t) => { R.escaner = null; usarCodigo(t); },
      alError: (m) => aviso($('#rcEscTxt'), m + ' Puedes usar el código en texto.', true),
      // un código que no toca en este paso: se dice por qué y la cámara sigue buscando
      alRechazar: (t) => aviso($('#rcEscTxt'), /^DT1/i.test(t)
        ? (tipo === 'o' ? 'Ese es el código de respuesta. Escanea el del teléfono que creó la carrera.' : 'Ese es tu propio código o el de otra carrera. Escanea el que muestra el otro teléfono.')
        : 'Ese código no es de Drag Tree.', true),
    });
    R.escaner.iniciar().catch((e) => aviso($('#rcEscTxt'), String(e && e.message || e), true));
  }
  // Código del otro teléfono (leído con la cámara o pegado)
  async function usarCodigo(codigo) {
    codigo = String(codigo || '').trim();
    const tok = R.intento;   // si sale a medias, lo que falte por contestar ya no toca nada
    try {
      if (esAnfitrion()) {
        aviso($('#rcEscTxt'), 'Conectando…');
        verPaso('rcQr'); $('#rcQrPaso').textContent = 'Paso 2 de 2'; $('#rcQrTit').textContent = 'Conectando con el otro teléfono';
        $('#rcLeerResp').hidden = true; $('#rcQrEspera').hidden = false; limpiarQr(); aviso($('#rcQrTxt'), '');
        await R.E.aceptar(codigo);
        apagarCamara();
        esperarConexion();
      } else {
        verPaso('rcQr'); $('#rcQrPaso').textContent = 'Paso 2 de 2'; $('#rcQrTit').textContent = 'Ahora el otro teléfono escanea este código';
        aviso($('#rcQrTxt'), 'Preparando tu código…'); $('#rcLeerResp').hidden = true; $('#rcQrEspera').hidden = true; limpiarQr();
        if (R.E) { const viejo = R.E; R.E = null; try { viejo.cerrar(); } catch (e) { /* */ } }
        // la cámara sigue prendida mientras se arma la respuesta: así el código lleva la IP real
        if (!R.cam && !R.escaner) {
          const cam = await DragQR.pedirCamara();
          if (tok !== R.intento) { DragQR.soltar(cam); return; }
          R.cam = cam;
        }
        const mio = await nuevoEnlace('invitado').responder(codigo);
        if (tok !== R.intento) return;
        R.codigoMio = mio;
        apagarCamara();
        DragQR.dibujar($('#rcQrCanvas'), R.codigoMio);
        aviso($('#rcQrTxt'), 'En el otro teléfono toca "Ya lo escaneó: leer su código" y apunta su cámara aquí.');
        $('#rcQrEspera').hidden = false;
        $('#rcCodMio').value = R.codigoMio;
        esperarConexion();
      }
    } catch (e) {
      if (tok !== R.intento) return;
      apagarCamara();
      const msg = String(e && e.message || e);
      if (!$('#rcTexto').hidden) { aviso($('#rcTxtMio'), msg, true); return; }
      verPaso('rcEscaner'); aviso($('#rcEscTxt'), msg, true);
    }
  }
  function limpiarQr() { const c = $('#rcQrCanvas'); c.width = 0; c.height = 0; }
  function esperarConexion() {
    despues(25000, () => {
      if (R.fase !== 'emparejar' || !R.E || R.E.estado === 'conectado') return;
      aviso($('#rcQrTxt'), 'No conecta. Revisa que los dos teléfonos estén en la misma red Wi-Fi (el punto de acceso de uno) y vuelvan a empezar.', true);
    });
  }
  function abrirTexto() {
    apagarCamara();
    verPaso('rcTexto');
    $('#rcCodMio').value = R.codigoMio || '';
    aviso($('#rcTxtMio'), esAnfitrion() ? 'Manda este código al otro teléfono (por mensaje) y pega aquí el que te regrese.'
      : (R.codigoMio ? 'Manda este código al teléfono que creó la carrera.' : 'Pega aquí el código del teléfono que creó la carrera. Luego te sale tu código para mandárselo.'));
    $('#rcCodOtro').value = '';
  }

  // ---------------------------------------------------------------- conexión y mensajes
  function enviar(m) { return R.E ? R.E.enviar(m) : false; }
  function enviarEstado() {
    const rel = R.E && R.E.reloj, gps = miGps();
    enviar({ tipo: 'estado', ronda: R.ronda, listo: R.yo.listo, sensores: GPS_SIRVE.has(gps), gps, sinc: !!(rel && rel.listo), err: rel && isFin(rel.error_ms) ? +rel.error_ms.toFixed(1) : null });
  }
  function enviarResultado() { if (R.resYo && R.ronda) { R.resMandado = enviar({ tipo: 'resultado', ronda: R.ronda, res: R.resYo }); R.tMandado = performance.now(); } }
  // Al entrar o volver: quién soy, la carrera, cómo voy y mi resultado. También si el otro no está ("esperando"): la sala
  // guarda lo último de cada quien para dárselo cuando vuelva, aunque para entonces este teléfono ya no esté.
  function presentarse() {
    enviar({ tipo: 'hola', app: A().version, rol: R.rol, id: R.id, late: true });
    enviarConfig(); enviarEstado(); enviarResultado();
  }
  function enviarConfig() { if (esAnfitrion()) enviar({ tipo: 'config', arbol: R.cfg.arbol, dist: R.cfg.dist, carrilAnf: R.carrilAnf }); }
  function alEstado(est, info) {
    const motivo = (info && info.motivo) || '';
    // se fue la señal poco después de mandar el resultado (tarda ~5 s en notarse): no se sabe si salió; al volver se repite
    if (est === 'desconectado' && performance.now() - R.tMandado < 6000) R.resMandado = false;
    if (esSala() && R.fase === 'emparejar') {
      // por la sala: el anfitrión espera con su código en pantalla; el invitado entra a la sala aunque el otro aún no esté
      if (est === 'fallo') { aviso($(esAnfitrion() ? '#rcCodigoMsg' : '#rcUnirMsg'), motivo || 'No se pudo conectar con la sala.', true); return; }
      if (est === 'esperando') {
        presentarse();
        if (esAnfitrion()) { chip(''); $('#rcCodigoEspera').hidden = false; aviso($('#rcCodigoMsg'), ''); }
        else { entrarSala(); chip('Esperando rival…', 'mal'); }
        return;
      }
      if (est === 'desconectado') { chip('Sin señal, reintentando…', 'mal'); return; }
    }
    if ((est === 'fallo' || est === 'cerrado') && R.fase === 'emparejar') {
      apagarCamara();
      verPaso('rcQr'); $('#rcLeerResp').hidden = true; $('#rcQrEspera').hidden = true;
      aviso($('#rcQrTxt'), ((info && info.motivo) || 'No se pudo conectar.') + ' Revisa que los dos teléfonos estén en la misma red Wi-Fi (el punto de acceso de uno) y vuelvan a empezar.', true);
      return;
    }
    if (est === 'conectado') {
      chip('');
      presentarse();
      if (R.fase === 'emparejar') { apagarCamara(); limpiarTimers(); entrarSala(); }
      else if (R.fase === 'sala') pintarSala();
    } else if (est === 'esperando') {
      // por la sala: este teléfono sigue dentro, el otro se salió o perdió la señal (lo que mande al volver, llega)
      R.otro.listo = false;
      chip(R.otro.seFue ? 'El rival salió' : 'Esperando rival…', 'mal');
      presentarse();
      if (R.fase === 'sala') pintarSala();
    } else if (est === 'desconectado') {
      chip(esSala() ? 'Sin señal, reintentando…' : 'Sin conexión, reintentando…', 'mal');
      if (R.fase === 'sala') pintarSala();
    } else if (est === 'fallo' || est === 'cerrado') {
      chip('Sin conexión', 'mal');
      R.otro.listo = false;
      if (R.fase === 'sala') pintarSala();
    }
    pintarEspera();
  }
  function alMensaje(m) {
    if (!m || typeof m.tipo !== 'string') return;
    switch (m.tipo) {
      case 'hola':
        R.otro.visto = true; R.otro.app = m.app || null; R.otro.seFue = false; R.otro.late = !!m.late;
        if (!esAnfitrion() && typeof m.id === 'string' && m.id) R.id = m.id.slice(0, 40);   // la misma carrera en los dos zips
        if (R.fase === 'sala') pintarSala();
        break;
      case 'config':
        if (esAnfitrion()) break;
        // "Listo" fue para la carrera que se veía: si cambia (la medición ya estaba armada con la otra distancia), se quita
        if (R.fase === 'sala' && R.yo.listo && ((isFin(m.dist) && m.dist !== R.cfg.dist) || (m.arbol && m.arbol !== R.cfg.arbol) || (m.carrilAnf && m.carrilAnf !== R.carrilAnf)))
          quitarListo('El otro teléfono cambió la carrera. Revísala y vuelve a tocar Listo.');
        if (m.arbol === 'pro' || m.arbol === 'full') R.cfg.arbol = m.arbol;
        if (isFin(m.dist)) R.cfg.dist = m.dist;
        if (m.carrilAnf === 'izq' || m.carrilAnf === 'der') R.carrilAnf = m.carrilAnf;
        if (R.fase === 'sala') pintarSala();
        break;
      case 'estado': {
        // un "Listo" de antes de la última salida no cuenta (puede llegar tarde); si el anfitrión ya va en otra ronda
        // (canceló una salida que aquí no llegó), el invitado se pone en esa
        const r = isFin(m.ronda) ? m.ronda : R.ronda;
        if (r > R.ronda && !(esAnfitrion() && R.fase !== 'sala')) {
          R.ronda = r;
          if (!esAnfitrion() && R.fase === 'sala' && R.yo.listo) quitarListo('Una salida no alcanzó a llegar a este teléfono. Vuelvan a tocar Listo.');
        }
        R.otro.listo = !!m.listo && r >= R.ronda; R.otro.sensores = !!m.sensores; R.otro.sinc = !!m.sinc;
        R.otro.gps = GPS_TXT[m.gps] ? m.gps : null;
        R.otro.err = isFin(m.err) ? m.err : null;
        if (R.fase === 'sala') { pintarSala(); revisarSalida(); }
        break;
      }
      case 'salida':
        if (!esAnfitrion()) recibirSalida(m);
        break;
      case 'salida_ok':
        if (m.ronda === R.ronda) { R.okSalida = true; R.tOtro = performance.now(); }
        break;
      case 'latido':
        if (m.ronda === R.ronda) R.tOtro = performance.now();
        break;
      case 'cancelar':
        // solo antes de la verde: ya corriendo, cada carril termina su corrida
        if (!esAnfitrion() && isFin(m.ronda) && m.ronda > R.ronda && R.fase === 'sala') R.ronda = m.ronda;   // la salida no llegó aquí
        if (m.ronda === R.ronda && (R.fase === 'sala' || (R.fase === 'arbol' && !isFin(R.tVerde)))) cancelarRonda(m.motivo || CANCELO);
        // el árbol ya había bajado aquí pero en el otro no (se perdió la señal en el peor momento): esta carrera no cuenta
        else if (m.ronda === R.ronda && R.ronda !== R.anulada && ['arbol', 'corriendo', 'boleta', 'detalle'].includes(R.fase)) {
          R.anulada = R.ronda;
          if (R.runYo) { R.runYo.race = datosRace(); A().guardar(R.runYo); }
          if (R.fase === 'boleta') pantallaBoleta(R.runYo);
        }
        break;
      case 'resultado':
        if (m.ronda === R.ronda && m.res && typeof m.res === 'object') { R.resOtro = m.res; alResultadoOtro(); }
        break;
      case 'adios':
        chip('El rival salió', 'mal');
        R.otro.listo = false; R.otro.seFue = true;
        if (R.fase === 'sala') pintarSala();
        pintarEspera();
        break;
    }
  }

  // ---------------------------------------------------------------- sala
  function entrarSala() {
    limpiarTimers();
    R.fase = 'sala';
    verPaso('rcSala');
    mostrarOverlay(true);
    if (A().sensoresActivos()) A().pedirPantalla();
    recordarSala();
    pintarSala();
    vigilarGps(miGps());
  }
  // el GPS cambia solo (llega la señal, se pierde): la sala lo revisa cada segundo y se lo dice al otro
  function vigilarGps(antes) {
    if (R.fase !== 'sala') return;
    const g = miGps();
    if (g !== antes) { pintarSala(); enviarEstado(); }
    despues(1000, () => vigilarGps(g));
  }
  function pintarSala() {
    const yo = miCarril(), rel = R.E && R.E.reloj;
    for (const c of ['izq', 'der']) {
      const card = $('#rcCarril_' + c), mio = c === yo;
      card.classList.toggle('mio', mio);
      card.querySelector('.rc-quien').textContent = mio ? 'Tú' : (R.simulado ? 'Rival simulado' : 'El otro teléfono');
      const gps = mio ? miGps() : (R.otro.gps || (R.otro.sensores ? 'listo' : 'apagado'));
      const sens = gps === 'listo' || gps === 'simulado';   // en verde solo lo que mide completo
      const listo = mio ? R.yo.listo : R.otro.listo;
      const conectado = mio || (R.E && R.E.estado === 'conectado' && R.otro.visto);
      card.querySelector('.rc-est').innerHTML = [
        conectado ? '' : '<li class="no">Sin conexión</li>',
        `<li class="${sens ? 'si' : 'no'}">${GPS_TXT[gps]}</li>`,
        `<li class="${listo ? 'si' : 'no'}">${listo ? 'Listo' : 'Esperando'}</li>`,
      ].join('');
    }
    if (R.simulado) chip('Rival simulado', 'ok');
    else if (R.E && R.E.estado === 'conectado') {
      // corto para que quepa junto al título: por la sala, su código; por Wi-Fi, "Conectados"
      const e = errSinc(), quien = esSala() ? 'Sala ' + R.E.codigo : 'Conectados';
      chip(isFin(e) && (!esSala() || R.otro.sinc) ? `${quien} · ±${Math.max(1, Math.round(e))} ms` : `${quien} · sincronizando…`, 'ok');
    }
    // árbol y distancia: los elige quien creó la carrera
    const puede = esAnfitrion();
    for (const [id, val] of [['#segRcArbol', R.cfg.arbol], ['#segRcDist', String(R.cfg.dist)]]) {
      $(id).querySelectorAll('button').forEach((b) => { b.setAttribute('aria-checked', String(b.dataset.v === val)); b.disabled = !puedeCambiar(); });
    }
    $('#rcCfgNota').textContent = !puede ? 'Los elige el teléfono que creó la carrera.'
      : R.yo.listo ? 'Para cambiarlo, toca "Ya no estoy listo".'
        : puedeCambiar() ? 'Tú eliges el árbol y la distancia de la carrera.' : 'El otro carril ya está listo: para cambiarlo, que toque "Ya no estoy listo".';
    // por persona, no por carril: entre carreras se puede cambiar de carril
    $('#rcMarcador').hidden = !(R.marcador.yo + R.marcador.otro);
    $('#rcMarcador').textContent = `Marcador: tú ${R.marcador.yo} – ${R.marcador.otro} rival`;
    // botones
    const gps = miGps(), sinSens = gps === 'apagado' || gps === 'sin_permiso';
    const accApagado = A().ajustes.usar_acc === false;   // Ajustes → "Usar acelerómetro": ahí el permiso no es lo que falta
    $('#rcSensores').hidden = !(sinSens || (gps === 'solo_gps' && !accApagado));
    $('#rcSensores').textContent = sinSens ? 'Activar sensores' : 'Dar permiso de movimiento';
    $('#rcListo').hidden = sinSens;
    $('#rcListo').disabled = !GPS_SIRVE.has(gps) && !R.yo.listo;
    $('#rcListo').textContent = R.yo.listo ? 'Ya no estoy listo' : 'Listo: ya estamos alineados';
    $('#rcListo').classList.toggle('go', !R.yo.listo);
    $('#rcListoTxt').textContent = R.yo.listo
      ? (R.otro.listo ? 'Los dos listos: el árbol va a bajar.' : 'Esperando a que el otro carril toque Listo…')
      : gps === 'buscando' ? 'Buscando la señal del GPS: sal a cielo abierto. En cuanto llegue podrás tocar Listo.'
      : 'Alinea los dos autos. Cuando los dos toquen Listo, el árbol prende pre-stage, luego stage y baja solo.';
    $('#rcCambiar').hidden = !puedeCambiar();
    // por la sala no hay que volver a emparejar: se reconecta sola y el otro puede volver a entrar con el código
    $('#rcReemparejar').hidden = R.simulado || !R.E || esSala() || R.E.estado === 'conectado' || R.E.estado === 'conectando';
    $('#rcSalaCod').hidden = !esSala();
    if (esSala()) $('#rcSalaCod').textContent = `Sala ${R.E.codigo}: si alguien se sale, vuelve a entrar con este código.`;
    // Qué hay que saber ahora: por qué se canceló la salida (antes se borraba al segundo, con el siguiente aviso del reloj)
    // y, si hay, el problema de la conexión.
    const est = R.E ? R.E.estado : '', e = errSinc();
    const di = (txt, err) => aviso($('#rcMsg'), [R.motivo, txt].filter(Boolean).join(' '), err || !!R.motivo);
    if (gps === 'sin_permiso') di('Este teléfono no tiene permiso de ubicación. Actívalo para Drag Tree en los ajustes del teléfono o del navegador y toca "Activar sensores".', true);
    else if (R.otro.app && R.otro.app !== A().version) di(`El otro teléfono tiene la versión ${R.otro.app} y este la ${A().version}. Abran la app con internet para que los dos se actualicen.`, true);
    else if (esSala() && est === 'esperando') di(R.otro.seFue ? `El otro teléfono salió. Puede volver a entrar con el código ${R.E.codigo}.` : 'El otro teléfono no está en la sala (sin señal o fuera de la app). En cuanto vuelva, se conecta solo.', true);
    else if (esSala() && est === 'desconectado') di('Este teléfono perdió la señal: reintentando conectar con la sala…', true);
    else if (esSala() && est === 'fallo') di((R.E.motivo || 'Se cerró la sala.') + ' Toquen "Salir" y creen otra sala.', true);
    else if (R.E && est !== 'conectado' && !R.simulado) di('Se perdió la conexión con el otro teléfono. Si no vuelve sola, toca "Volver a emparejar".', true);
    else if (gps === 'solo_gps') di('Este teléfono mide sin acelerómetro: tu reacción puede salir 0.3 s mal. ' + (accApagado ? 'Préndelo en Ajustes.'
      : 'Toca "Dar permiso de movimiento"; si no sale la pregunta, cierra la app y ábrela otra vez.'), true);
    else if (!R.simulado && isFin(e) && e > (esSala() ? 100 : 30)) di(esSala()
      ? `La señal está lenta: las verdes pueden prender hasta ${Math.round(e)} ms una de otra. La boleta sale justa igual (cada quien contra su verde).`
      : 'La conexión está lenta: las dos verdes pueden no salir parejas. Acerquen los teléfonos.', false);
    else di('');
  }
  // el árbol, la distancia y los carriles se cambian solo si ninguno ha tocado Listo
  const puedeCambiar = () => esAnfitrion() && !R.yo.listo && !R.otro.listo;
  function cambiarCfg(clave, valor) {
    if (!puedeCambiar()) return;
    R.cfg[clave] = valor;
    LS.set('dragtrim.carrera.cfg', R.cfg);
    enviarConfig(); pintarSala();
  }
  function alListo() {
    if (R.fase !== 'sala') return;
    if (R.yo.listo) { quitarListo(''); return; }
    if (!GPS_SIRVE.has(miGps())) { pintarSala(); return; }
    relojAlDia();
    R.yo.listo = true; R.motivo = '';
    // la medición de siempre queda armada desde aquí: el arranque se detecta solo
    A().armarCarrera({ dist: R.cfg.dist, simulado: usaSimulado(), alArrancar, alTerminar, mostrar, alCancelar });
    mostrarOverlay(true);
    enviarEstado(); pintarSala();
    revisarSalida();
  }
  // Deja de estar listo: por su botón, o solo (cambió la carrera, se salió de la app, arrancó antes de tiempo)
  function quitarListo(motivo) {
    R.yo.listo = false; R.motivo = motivo;
    if (A().fase() === 'espera') A().salir();
    mostrarOverlay(true);
    enviarEstado(); pintarSala();
  }
  // El arranque se detectó con la sala en pantalla (todavía no hay salida): no es de esta carrera. Se mide como una corrida
  // normal y queda en el Historial. Antes salía una boleta con la reacción vacía y al rival le llegaba como resultado.
  function alArrancar() {
    if (R.fase === 'sala') quitarListo('Arrancaste antes de la salida: no cuenta para la carrera. Alinéate y vuelve a tocar Listo.');
  }

  // ---------------------------------------------------------------- salida: pre-stage, stage y árbol
  function revisarSalida() {
    if (!esAnfitrion() || R.fase !== 'sala' || document.visibilityState !== 'visible') return;
    if (!R.yo.listo || !R.otro.listo || !R.otro.sinc) return;
    if (!R.simulado && (!R.E || R.E.estado !== 'conectado')) return;
    relojAlDia();
    if (esSala() && !(R.E.reloj && R.E.reloj.listo)) return;   // por la sala, los dos relojes van contra el de ella
    R.ronda++; R.resYo = null; R.resOtro = null; R.resMandado = false; R.runYo = null; R.okSalida = false;
    // el programa va en el reloj de referencia (hora de la sala, o la de este teléfono por Wi-Fi) y cada uno lo pasa al suyo
    const prog = N.programa({ arbol: R.cfg.arbol, t0: aRef(performance.now()) + (esSala() ? ANTICIPO_SALA_MS : ANTICIPO_MS), azar: Math.random() });
    enviar({ tipo: 'salida', ronda: R.ronda, prog, arbol: R.cfg.arbol, dist: R.cfg.dist });
    const local = N.moverPrograma(prog, deRef(prog.tPre) - prog.tPre);
    programar(local);
    // si el otro no confirma antes del pre-stage, no baja el árbol en ninguno (nadie corre solo)
    if (!R.simulado) despues(Math.max(0, local.tPre - 300 - performance.now()), () => {
      if (!R.okSalida && R.fase === 'arbol') cancelarRonda('El otro teléfono no respondió a tiempo. Vuelvan a tocar Listo.', 'Este teléfono no respondió a tiempo. Vuelvan a tocar Listo.');
    });
  }
  function recibirSalida(m) {
    if (R.fase !== 'sala' || !R.yo.listo) { enviar({ tipo: 'cancelar', ronda: m.ronda, motivo: 'El otro carril no estaba listo.' }); return; }
    R.ronda = m.ronda; R.resYo = null; R.resOtro = null; R.resMandado = false; R.runYo = null;
    if (isFin(m.dist) && m.dist !== R.cfg.dist) { cancelarRonda('La distancia cambió. Revísala y vuelvan a tocar Listo.', 'El otro teléfono tenía otra distancia. Vuelvan a tocar Listo.'); return; }
    if (m.arbol === 'pro' || m.arbol === 'full') R.cfg.arbol = m.arbol;
    relojAlDia();
    // del reloj de referencia (el del anfitrión, o la hora de la sala) al de este teléfono
    const prog = N.moverPrograma(m.prog, deRef(m.prog.tPre) - m.prog.tPre);
    if (!isFin(prog.tPre) || !R.E.reloj.listo) { cancelarRonda('Tu reloj aún no se sincroniza. Vuelvan a tocar Listo en unos segundos.', 'El otro teléfono aún no sincroniza su reloj. Vuelvan a tocar Listo en unos segundos.'); return; }
    if (prog.tPre < performance.now() + 60) { cancelarRonda('La salida llegó tarde. Vuelvan a tocar Listo.', 'La salida llegó tarde al otro teléfono. Vuelvan a tocar Listo.'); return; }
    enviar({ tipo: 'salida_ok', ronda: m.ronda });
    programar(prog);
  }
  function programar(prog) {
    limpiarTimers();
    R.prog = prog; R.tVerde = NaN; R.tUltAmbar = NaN; R.motivo = '';
    const rel = R.E && R.E.reloj;
    R.salida = { ronda: R.ronda, carril: miCarril(), arbol: prog.arbol, dist: R.cfg.dist,
      sincronia: rel && rel.listo ? { offset_ms: rel.offset_ms, error_ms: errSinc(), rtt_ms: rel.rtt_ms } : null };
    R.fase = 'arbol';
    recordarSala();
    R.tOtro = performance.now();   // acaba de oírlo: el anfitrión su "Listo", el invitado la salida
    R.yo.listo = false; R.otro.listo = false;   // cada salida usa los dos "Listo": para la siguiente se vuelven a tocar
    R.autoSim = usaSimulado();
    verPaso('rcArbol');
    mostrarOverlay(true);
    const yo = miCarril();
    $('#rcQuien_' + yo).textContent = 'Tú'; $('#rcQuien_' + otroCarril(yo)).textContent = R.simulado ? 'Simulado' : 'Rival';
    $('#rcFase').textContent = '';
    if (R.autoSim) correrSimulado(prog);
    if (R.simulado) correrRival(prog);
    R.raf = requestAnimationFrame(dibujar);
    despues(Math.max(0, prog.tFin - performance.now()), finArbol);
    despues(Math.max(0, prog.tVerde - performance.now()) + SIN_SALIDA_S * 1000, revisarSinSalida);
    if (!R.simulado) {
      latir();
      despues(Math.max(0, prog.tArbol - REVISION_MS - performance.now()), revisarOtro);
    }
  }
  // mientras corre la cuenta: "sigo aquí" al otro teléfono, hasta que bajan los ámbar
  function latir() {
    if (R.fase !== 'arbol' || !R.prog) return;
    enviar({ tipo: 'latido', ronda: R.ronda });
    if (performance.now() < R.prog.tArbol) despues(LATIDO_MS, latir);
  }
  // 1 s antes de los ámbar: si no se ha oído al otro teléfono, se perdió la señal; no baja en ninguno
  function revisarOtro() {
    if (R.fase !== 'arbol' || R.simulado || !R.otro.late) return;
    if (performance.now() - R.tOtro <= SILENCIO_MS) return;
    const m = 'Se perdió la señal entre los dos teléfonos antes del árbol: no bajó en ninguno. Vuelvan a tocar Listo.';
    cancelarRonda(m, m);
  }
  // La app dejó de verse (otra app, pantalla apagada): ahí el árbol no se pinta y el GPS se detiene. En la sala se quita el
  // "Listo"; durante la cuenta no baja en ninguno (antes el otro teléfono salía solo). Ya corriendo no se toca nada.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { if (R.fase === 'sala') pintarSala(); return; }
    if (R.fase === 'sala' && R.yo.listo) quitarListo('Saliste de la app. Vuelve a tocar Listo cuando estés alineado.');
    else if (R.fase === 'arbol' && !isFin(R.tVerde)) cancelarRonda('Saliste de la app antes del árbol: no bajó en ninguno. Vuelvan a tocar Listo.', 'En el otro teléfono se cerró o se tapó la app antes del árbol: no bajó en ninguno. Vuelvan a tocar Listo.');
  });
  function luz(id, on) { const e = document.getElementById(id); if (e) e.classList.toggle('on', !!on); }
  function dibujar(ts) {
    if (R.fase !== 'arbol' || !R.prog) return;
    const L = N.luces(R.prog, ts);
    // la verde y el último ámbar: la marca del cuadro en que se pintaron (la reacción se mide contra esa)
    if (L.verde && !isFin(R.tVerde)) R.tVerde = ts;
    if (L.ambar[2] && !isFin(R.tUltAmbar)) R.tUltAmbar = ts;
    for (const c of ['izq', 'der']) {
      luz(`rc_${c}_pre1`, L.pre); luz(`rc_${c}_pre2`, L.pre);
      luz(`rc_${c}_stg1`, L.stage); luz(`rc_${c}_stg2`, L.stage);
      for (let i = 0; i < 3; i++) luz(`rc_${c}_a${i}`, L.ambar[i]);
      luz(`rc_${c}_g`, L.verde); luz(`rc_${c}_r`, false);
    }
    $('#rcFase').textContent = ts < R.prog.tStage ? 'Pre-stage' : ts < R.prog.tArbol ? 'Stage' : '';
    R.raf = requestAnimationFrame(dibujar);
  }
  // Después de la verde el árbol se quita: la pantalla queda neutral, como al medir (el piloto mira la pista)
  function finArbol() {
    if (R.fase !== 'arbol') return;
    cancelAnimationFrame(R.raf); R.raf = 0;
    R.fase = 'corriendo';
    mostrarOverlay(false);
  }
  function revisarSinSalida() {
    if (R.fase !== 'arbol' && R.fase !== 'corriendo') return;
    if (A().fase() !== 'espera') return;   // ya arrancó (o ya terminó)
    R.resYo = { ok: false, motivo: 'No salió' };
    A().salir();
    sinCorrida();
  }
  // Este carril terminó sin corrida (no salió o la canceló): su resultado y la boleta
  function sinCorrida() {
    R.fase = 'boleta';
    enviarResultado(); contar(); recordarSala();
    pantallaBoleta(null);
  }
  // "Cancelar" en la pantalla de la medición: antes de la verde se cancela la salida de los dos; ya corriendo, solo este
  // carril se da por no terminado (el otro sigue y su resultado cuenta)
  function alCancelar() {
    if (R.fase === 'corriendo' || (R.fase === 'arbol' && isFin(R.tVerde))) {
      limpiarTimers(); mostrarOverlay(false);
      R.resYo = { ok: false, motivo: 'Canceló la corrida' };
      sinCorrida();
    } else if (R.fase === 'arbol' || R.fase === 'sala') cancelarRonda('Cancelaste la salida.', CANCELO);
  }
  // Se cancela la salida (antes de la verde): motivo = lo que se lee aquí; alOtro = lo que se le manda decir al otro
  function cancelarRonda(motivo, alOtro) {
    if (alOtro) enviar({ tipo: 'cancelar', ronda: R.ronda, motivo: alOtro });
    limpiarTimers();
    for (const c of ['izq', 'der']) for (const s of ['pre1', 'pre2', 'stg1', 'stg2', 'a0', 'a1', 'a2', 'g', 'r']) luz(`rc_${c}_${s}`, false);
    R.yo.listo = false; R.otro.listo = false;
    if (A().fase() !== 'idle') A().salir();
    if (!R.E) { terminar(); return; }
    R.motivo = motivo;
    entrarSala();
    enviarEstado();
  }

  // ---------------------------------------------------------------- resultados
  function alTerminar(run, Rp) {
    if (R.fase !== 'arbol' && R.fase !== 'corriendo') return;   // un arrancón sin salida (alArrancar): corrida normal
    // si la verde no alcanzó a pintarse (el teléfono se trabó en ese momento), cuenta la hora programada
    R.resYo = N.resultadoPropio({ R: Rp, tVerde: isFin(R.tVerde) ? R.tVerde : R.prog.tVerde, tUltimoAmbar: R.tUltAmbar, ajusteMs: 0, arbol: R.salida.arbol, dist: R.salida.dist });
    R.runYo = run;
    run.race = datosRace();
    enviarResultado(); recordarSala();
  }
  // Con qué se corrió sale de R.salida, no de la sala: al llegar tarde el resultado del otro, en la sala ya se pudo cambiar
  // de carril, de árbol o de distancia
  function datosRace() {
    const sala = esSala(), s = R.salida || { carril: miCarril(), arbol: R.cfg.arbol, dist: R.cfg.dist, sincronia: null };
    const rc = {
      v: 1, id: R.id || null, ronda: R.ronda, rol: R.rol, carril: s.carril, arbol: s.arbol, dist: s.dist,
      simulado: R.simulado, auto_simulado: R.autoSim, prog: R.prog, t_verde: R.tVerde, t_ultimo_ambar: R.tUltAmbar,
      conexion: R.simulado ? 'simulada' : (sala ? 'internet' : 'wifi'), sala: sala ? R.E.codigo : null,
      // por la sala: offset y rtt de este teléfono contra ella; error = la cota de los dos juntos
      sincronia: s.sincronia,
      propio: R.resYo, rival: R.resOtro, app_rival: R.otro.app, anulada: R.anulada === R.ronda,
    };
    rc.ganador = rc.propio && rc.rival && !rc.anulada ? N.ganador(...lados(rc)) : null;
    return rc;
  }
  const lados = (rc) => (rc.carril === 'izq' ? [rc.propio, rc.rival] : [rc.rival, rc.propio]);
  async function alResultadoOtro() {
    if (R.runYo) {
      R.runYo.race = datosRace();
      await A().guardar(R.runYo);
    }
    contar();
    if (R.fase === 'boleta') pantallaBoleta(R.runYo);
    else if (R.fase === 'sala') pintarSala();
    else if (viendoMia()) {   // viendo los detalles: se completa la boleta de arriba sin mover la pantalla
      const s = $('#vResultado .rc-slip'), g = $('#vResultado .rc-ganador');
      if (s && g) { g.remove(); s.outerHTML = htmlBoleta(R.runYo); }
    }
  }
  function contar() {
    if (!R.resYo || !R.resOtro || R.contadas.has(R.ronda) || R.anulada === R.ronda) return;
    const g = N.ganador(R.resYo, R.resOtro);   // aquí 'izq' soy yo y 'der' el rival
    if (g && g.ganador) R.marcador[g.ganador === 'izq' ? 'yo' : 'otro']++;
    R.contadas.add(R.ronda);
    recordarSala();
  }
  // La app terminó de medir: en vez del resultado de siempre, la boleta de la carrera
  function mostrar(run) {
    if (!run.race) { A().salir(); entrarSala(); return; }   // arrancón sin salida: ya quedó en el Historial; de vuelta a la sala
    limpiarTimers(); mostrarOverlay(false);
    R.fase = 'boleta';
    contar();
    pantallaBoleta(run);
  }
  function pantallaBoleta(run) {
    const rc = run && run.race ? run.race : datosRace();
    const v = A().pantallaResultado(`<div class="rc-res">${htmlBoleta(null, rc)}
      <div class="actions">
        <button class="primary go" id="rcOtra">Otra carrera</button>
        ${run ? '<button class="ghost" id="rcVerMia">Ver los detalles de mi corrida</button>' : ''}
        ${run ? '<button class="ghost" id="rcPasarQR">Pasar mi corrida a Claude con QR</button>' : ''}
        <button class="ghost" id="rcSalirRes">Salir de la carrera</button>
      </div></div>`);
    const on = (id, fn) => { const b = v.querySelector('#' + id); if (b) b.onclick = fn; };
    on('rcOtra', volver);
    // los detalles se ven con las pestañas de la app: la medición se cierra antes, si no "Armar medición" seguía siendo de la
    // carrera (su distancia, y al terminar le mandaba al rival otro resultado) y Medir se quedaba sin leer el GPS
    on('rcVerMia', () => { if (run) { A().salir(); R.fase = 'detalle'; A().mostrarResultado(run, false); } });
    on('rcPasarQR', () => A().pasarQR(run));
    on('rcSalirRes', salirDeBoleta);
  }

  // La boleta que espera al otro carril dice por qué no llega (la señal de este teléfono, la del otro, o que ya se fue)
  function txtEspera(rc) {
    if (!R.E || rc.id !== (R.id || null) || rc.ronda !== R.ronda) return 'No llegó el resultado del otro carril.';   // del Historial
    const est = R.E.estado;
    if (R.otro.seFue) return 'El otro teléfono salió de la carrera antes de mandar su resultado.';
    if (est === 'esperando') return 'El otro teléfono está sin señal o fuera de la app: su resultado llega en cuanto vuelva.';
    if (est !== 'conectado') return 'Este teléfono está sin señal: el resultado del otro carril llega en cuanto vuelva.';
    return 'Esperando el resultado del otro carril…';
  }
  const viendoMia = () => R.fase === 'detalle' && !!R.runYo && A().corridaEnPantalla() === R.runYo.id;
  function pintarEspera() {
    const p = (R.fase === 'boleta' || viendoMia()) && $('#vResultado .rc-ganador.espera');
    if (p) p.textContent = txtEspera(R.runYo && R.runYo.race ? R.runYo.race : datosRace());
  }

  // ---------------------------------------------------------------- boleta de los dos carriles
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function htmlBoleta(run, rcDado) {
    const rc = rcDado || (run && run.race);
    if (!rc) return '';
    const [izq, der] = lados(rc);
    const g = izq && der && !rc.anulada ? N.ganador(izq, der) : null;
    let filas = [];
    try { filas = N.filasTicket(izq || null, der || null, { dist: rc.dist, formato: A().formatoRT(), unidad: A().ajustes.unidad }); } catch (e) { filas = []; }
    const quien = (c) => (c === rc.carril ? 'TÚ' : (rc.simulado ? 'SIMULADO' : 'RIVAL'));
    const fecha = run && run.fecha ? new Date(run.fecha) : new Date();
    const hora = fecha.toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    const espera = (!izq || !der) && !rc.anulada;
    const txt = rc.anulada ? 'En el otro teléfono no bajó el árbol (se canceló o se perdió la señal en ese momento): esta carrera no cuenta.'
      : g ? g.texto : (espera ? txtEspera(rc) : '');
    const win = (c) => (g && g.ganador === c ? '<b class="rc-win">WIN</b>' : '');
    return `<div class="slip rc-slip">
        <header><b>DRAG&nbsp;TREE · RACE&nbsp;1&nbsp;VS&nbsp;1</b><span>${esc(hora)} &nbsp; ${rc.arbol === 'full' ? 'FULL&nbsp;.500' : 'PRO&nbsp;.400'} &nbsp; ${rc.dist < 300 ? '1/8&nbsp;MI' : '1/4&nbsp;MI'}</span></header>
        <table>
          <tr class="hd"><td></td><td>IZQ · ${quien('izq')}</td><td>DER · ${quien('der')}</td></tr>
          ${filas.map((f) => `<tr class="${esc(f.clase || '')}"><td>${esc(f.etiqueta)}</td><td>${esc(f.izq)}</td><td>${esc(f.der)}</td></tr>`).join('')}
          <tr class="rc-wins"><td></td><td>${win('izq')}</td><td>${win('der')}</td></tr>
        </table>
        <footer><span>${rc.sincronia ? `SINCRONÍA ±${Math.max(1, Math.round(rc.sincronia.error_ms))} MS` : (rc.simulado ? 'RIVAL SIMULADO' : '')}</span><span>RONDA ${rc.ronda || 1}</span></footer>
        ${rc.simulado || rc.auto_simulado ? '<span class="stamp">SIMULADA</span>' : ''}
      </div>
      <p class="rc-ganador${g && g.dudosa ? ' dudosa' : ''}${espera ? ' espera' : ''}" aria-live="polite">${esc(txt)}</p>`;
  }
  // Para el historial: quién ganó, desde este teléfono
  function resumenHist(run) {
    const rc = run.race;
    if (!rc) return '';
    if (rc.anulada) return 'Race 1 vs 1, no contó (sin señal en la salida)';
    if (!rc.rival) return 'Race 1 vs 1, sin el otro carril';
    const g = rc.ganador || N.ganador(...lados(rc));
    if (!g || !g.ganador) return 'Race 1 vs 1, empate';
    return g.ganador === rc.carril ? 'Race 1 vs 1, ganaste' : 'Race 1 vs 1, perdiste';
  }

  // ---------------------------------------------------------------- rival simulado y auto simulado
  // El rival simulado contesta como otro teléfono: listo, confirma la salida y manda su resultado al llegar a la meta.
  function enlaceSimulado() {
    const oy = { estado: [], mensaje: [], reloj: [] };
    const decir = (m, ms = 40) => setTimeout(() => { if (E.estado === 'conectado') oy.mensaje.forEach((f) => f(m)); }, ms);
    const E = {
      estado: 'conectado', reloj: { listo: true, offset_ms: 0, error_ms: 0, rtt_ms: 0, n: 0 },
      on(ev, fn) { (oy[ev] = oy[ev] || []).push(fn); },
      aLocal: (t) => t, aOtro: (t) => t,
      cerrar() { E.estado = 'cerrado'; },
      enviar(m) {
        if (E.estado !== 'conectado') return false;
        if (m.tipo === 'hola') decir({ tipo: 'hola', app: A().version, rol: 'invitado' });
        else if (m.tipo === 'salida') decir({ tipo: 'salida_ok', ronda: m.ronda }, 20);
        else if (m.tipo === 'resultado') decir({ tipo: 'estado', ronda: m.ronda, listo: true, sensores: true, sinc: true }, 1800);
        else if (m.tipo === 'cancelar') decir({ tipo: 'estado', ronda: m.ronda, listo: true, sensores: true, sinc: true }, 900);
        return true;
      },
    };
    decir({ tipo: 'estado', ronda: 0, listo: true, sensores: true, sinc: true }, 900);
    return E;
  }
  function probarSimulado() {
    R.rol = 'anfitrion'; R.simulado = true; R.id = 'sim-' + Math.random().toString(36).slice(2, 8);
    R.E = enlaceSimulado();
    R.E.on('mensaje', alMensaje);
    R.otro.visto = true; R.otro.app = A().version;
    entrarSala();
  }
  const azarRT = () => (Math.random() < 0.08 ? -(0.01 + 0.05 * Math.random()) : 0.06 + 0.24 * Math.random());
  // Auto de este teléfono simulado: la sesión simulada se corre para que cruce el rollout a la verde + su reacción
  function correrSimulado(prog) {
    const C = window.DragCore;
    const sim = C.simularSesion({ gps_hz: 1, lag_gps: 0.3, acc_hz: 60, seed: Math.floor(Math.random() * 1e6) });
    const rt = window.__carreraRT !== undefined ? window.__carreraRT : azarRT();   // pruebas: reacción fija
    const off = (prog.tVerde / 1000 + rt) - sim.verdad.t_ro_abs;
    A().simularCarrera(sim, off);
  }
  // El rival simulado corre en el reloj de su sesión simulada; su resultado llega cuando "pasa la meta"
  function correrRival(prog) {
    const ronda = R.ronda, E = R.E, dist = R.cfg.dist;
    setTimeout(() => {
      const C = window.DragCore;
      const sim = C.simularSesion({ gps_hz: 1, lag_gps: 0.3, acc_hz: 60, seed: Math.floor(Math.random() * 1e6) });
      const rt = window.__rivalRT !== undefined ? window.__rivalRT : azarRT();
      const S = A().ajustes;
      let Rp;
      try { Rp = C.procesar(sim.gps, sim.acc, { distancia_final: dist, rollout_ft: S.rollout_ft, usar_acc: true, t_inicio_busqueda: sim.verdad.t_arranque - 1.5 }); }
      catch (e) { Rp = { ok: false, mensaje: 'Error del rival simulado' }; }
      const tVerdeSim = (sim.verdad.t_ro_abs - rt) * 1000;
      const res = N.resultadoPropio({ R: Rp, tVerde: tVerdeSim, tUltimoAmbar: tVerdeSim - (prog.arbol === 'full' ? 500 : 400), ajusteMs: 0, arbol: prog.arbol, dist });
      const llega = prog.tVerde + 1000 * (Math.max(0, rt) + (isFin(res.et) ? res.et : 8)) + 1500;
      setTimeout(() => { if (R.ronda === ronda && R.E === E) alMensaje({ tipo: 'resultado', ronda, res }); }, Math.max(0, llega - performance.now()));
    }, 50);
  }

  // ---------------------------------------------------------------- controles
  $('#atRace').addEventListener('click', abrir);
  $('#rcSalir').onclick = botonSalir;
  $('#rcVolverSala').onclick = volverASala;
  $('#rcCrearSala').onclick = crearSala;
  $('#rcUnirSala').onclick = unirSala;
  $('#rcEntrar').onclick = entrarConCodigo;
  // el código se escribe en mayúsculas y, con sus 5 letras, entra solo
  $('#rcCodIn').addEventListener('input', (ev) => {
    const i = ev.target, v = i.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    if (i.value !== v) i.value = v;
    if (v.length === 5 && DragSala.RE_CODIGO.test(v) && !$('#rcEntrar').disabled) entrarConCodigo();
  });
  $('#rcCodIn').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); entrarConCodigo(); } });
  $('#rcCopiarCodigo').onclick = async () => {
    const t = R.E && R.E.codigo;
    if (!t) return;
    try { await navigator.clipboard.writeText(t); $('#rcCopiarCodigo').textContent = 'Copiado'; } catch (e) { /* sin portapapeles: se dicta */ }
    setTimeout(() => { $('#rcCopiarCodigo').textContent = 'Copiar código'; }, 1500);
  };
  $('#rcCrear').onclick = crear;
  $('#rcUnirme').onclick = unirme;
  $('#rcSimulado').onclick = probarSimulado;
  $('#rcLeerResp').onclick = () => escanear('a', 'Paso 2 de 2', 'Ahora escanea el código del otro teléfono');
  $('#rcQrTexto').onclick = abrirTexto;
  $('#rcEscTexto').onclick = abrirTexto;
  $('#rcEscCancelar').onclick = () => { apagarCamara(); if (esAnfitrion() && R.codigoMio) { verPaso('rcQr'); $('#rcLeerResp').hidden = false; } else { R.fase = 'inicio'; verPaso('rcInicio'); } };
  $('#rcTextoVolver').onclick = () => { if (R.codigoMio) { verPaso('rcQr'); if (esAnfitrion()) $('#rcLeerResp').hidden = false; } else { R.fase = 'inicio'; verPaso('rcInicio'); } };
  $('#rcCopiar').onclick = async () => {
    const t = $('#rcCodMio').value;
    if (!t) return;
    try { await navigator.clipboard.writeText(t); $('#rcCopiar').textContent = 'Copiado'; }
    catch (e) { const ta = $('#rcCodMio'); ta.focus(); ta.select(); }
    setTimeout(() => { $('#rcCopiar').textContent = 'Copiar mi código'; }, 1500);
  };
  $('#rcConectarTexto').onclick = () => { const t = $('#rcCodOtro').value.trim(); if (t) usarCodigo(t); };
  $('#rcListo').onclick = alListo;
  $('#rcSensores').onclick = async () => { await A().activarSensores(); pintarSala(); enviarEstado(); };
  $('#rcCambiar').onclick = () => { if (!esAnfitrion()) return; R.carrilAnf = otroCarril(R.carrilAnf); enviarConfig(); pintarSala(); };
  $('#rcReemparejar').onclick = () => {
    const rol = R.rol;
    if (R.E) { try { R.E.cerrar(); } catch (e) { /* */ } }
    R.E = null; R.codigoMio = '';
    if (rol === 'anfitrion') crear(); else unirme();
  };
  $('#segRcArbol').querySelectorAll('button').forEach((b) => { b.onclick = () => cambiarCfg('arbol', b.dataset.v); });
  $('#segRcDist').querySelectorAll('button').forEach((b) => { b.onclick = () => cambiarCfg('dist', parseFloat(b.dataset.v)); });

  window.DragCarrera = { abrir, volver, activa: () => !!R.E && R.fase !== 'cerrado', htmlBoleta: (run) => htmlBoleta(run), resumenHist };
  window.__carrera = { R, usarCodigo, codigo: () => R.codigoMio, terminar, sala: () => (esSala() ? R.E.codigo : '') };   // para pruebas
})();
