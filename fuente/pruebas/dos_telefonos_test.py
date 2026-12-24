# Prueba dura de punta a punta de Race 1 vs 1: dos "teléfonos" (dos contextos de Chromium) que corren uno contra otro por
# la sala de pruebas (sala_local.mjs). Busca defectos: cada comprobación dice lo que DEBE pasar.
#  A. sensores de verdad (GPS y acelerómetro falsos) en los dos, 1/4 y Pro: misma boleta, tiempos cerca de la verdad,
#     historial; segunda ronda con luz roja.
#  B. el otro no arranca ("No salió").          C. el otro niega el permiso de ubicación.
#  D. el otro no tiene señal de GPS.            E. se cambia la distancia cuando el otro ya tocó Listo.
#  F. el motivo de una salida cancelada se queda en pantalla.   G. el marcador es por persona, no por carril.
#  H. ir a Medir desde la carrera y correr una simulada.        I. la pantalla se congela durante el árbol.
#  J. el invitado recarga la app.               K. se corta la señal y uno sale antes de que el otro vuelva.
#  L. sensores de verdad: arrancar antes de que el otro toque Listo.
#  M. "Cancelar" justo después de la verde.     N. aguante: 10 rondas seguidas con cambios al azar.
#  O. uno se sale de la app con su Listo puesto o durante la cuenta.   P. a quien creó la sala se le cierra la app y vuelve.
#  R. un teléfono se duerme en la sala.         S. el resultado del otro llega cuando ya se cambió la siguiente carrera.
#  T. sin permiso de movimiento (acelerómetro).
# Uso: python3 dos_telefonos_test.py          (todos, en 4 filas a la vez: ~3 min)
#      python3 dos_telefonos_test.py A F      (solo esos)
# Sale con código 1 si algo falla. Puertos: 8811 a 8818 (web y sala de cada fila).
import json, os, random, re, subprocess, sys, time, traceback, urllib.request
from playwright.sync_api import sync_playwright
from carrera_test import (contexto, pagina, visible, boleta, rt_de, chk, fallas, SH, DIST, ARGS_MEDIOS, TARDE)

AQUI = os.path.dirname(os.path.abspath(__file__))
PUERTO = int(os.environ.get('DT_PUERTO', 8811)); PSALA = PUERTO + 1
URL = f'http://localhost:{PUERTO}/index.html'
SALA = f'ws://localhost:{PSALA}'
Q_SIM = f'?simsens&sala={SALA}'      # auto simulado por la app
Q_REAL = f'?sala={SALA}'             # la app usa sus sensores (aquí, falsos)
OCTAVO, CUARTO = 201.168, 402.336

EN_SALA = ("window.__carrera.R.fase === 'sala' && !document.getElementById('rcSala').hidden"
           " && !document.getElementById('rc').hidden")
CONECTADOS = "/^Sala [A-Z0-9]{5} · ±/.test(document.getElementById('rcChip').textContent)"
COMPLETA = ("window.__carrera.R.fase === 'boleta' && !!document.querySelector('.rc-slip')"
            " && !document.querySelector('.rc-ganador').classList.contains('espera')")
EN_ARBOL = "window.__carrera.R.fase === 'arbol' && !document.getElementById('rcArbol').hidden"
VERDE = "Number.isFinite(window.__carrera.R.tVerde)"

# ---------------------------------------------------------------- sensores falsos
# GPS y acelerómetro manejados por window.__auto = { modo, rt, seed }.
#   modo: 'corre' (arranca contra la verde + rt), 'reposo'/'quieto' (parado), 'sinpermiso', 'sinsenal', 'sale_ya'
MOCK = r"""
(() => {
  const A = window.__auto = Object.assign({ sim: null }, __CFG__);
  // el piloto concede el permiso de movimiento (este Chromium lo pide, como iPhone, y sin esto lo niega)
  if (window.DeviceMotionEvent) window.DeviceMotionEvent.requestPermission = async () => 'granted';
  let ok = null, activo = false, corrida = null, progVisto = null, tGps = 0, tAcc = 0, iRep = 0, rep = null;
  const ahora = () => performance.now() / 1000;
  function sim() {
    if (!A.sim) A.sim = window.DragCore.simularSesion({ gps_hz: 1, lag_gps: 0.3, acc_hz: 60, seed: A.seed, rapido: true });
    return A.sim;
  }
  function reposo() {
    if (rep) return rep;
    const s = sim();
    let i = 0; while (i + 1 < s.gps.t.length && s.gps.t[i + 1] < s.verdad.t_arranque) i++;
    let n = 0; while (s.acc.t[n] < 2.9) n++;
    return (rep = { i, n });
  }
  function gps(t, v, lat, lon, hacc) {
    ok({ coords: { latitude: lat, longitude: lon, accuracy: hacc, speed: v }, timestamp: performance.timeOrigin + t * 1000 });
  }
  function acc(t, x, y, z) {
    const e = new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x, y, z }, interval: 16 });
    Object.defineProperty(e, 'timeStamp', { value: t * 1000 });   // la hora de la muestra, no la de envío
    window.dispatchEvent(e);
  }
  function empezar(off, prog) {
    const s = sim(), t = ahora();
    let ig = 0, ia = 0;
    while (ig < s.gps.t.length && s.gps.t[ig] + off < t) ig++;
    while (ia < s.acc.t.length && s.acc.t[ia] + off < t) ia++;
    corrida = { off, ig, ia, prog };
  }
  A.parar = () => { corrida = null; };   // el auto regresa a la línea
  function tic() {
    const t = ahora(), R = window.__carrera && window.__carrera.R;
    if (R && R.prog && R.prog !== progVisto) {
      progVisto = R.prog;
      if (A.modo === 'corre') empezar(R.prog.tVerde / 1000 + A.rt - sim().verdad.t_ro_abs, R.prog);
    }
    // salida cancelada antes de la verde: el piloto no arranca
    if (corrida && corrida.prog && R && (R.fase === 'sala' || R.fase === 'cerrado') && t < corrida.prog.tVerde / 1000) corrida = null;
    if (!activo || A.modo === 'sinsenal') return;
    if (A.modo === 'sale_ya') { empezar(t + 0.5 - sim().verdad.t_arranque, null); A.modo = 'yasalio'; }
    const s = sim();
    if (corrida) {
      const c = corrida;
      while (c.ia < s.acc.t.length && s.acc.t[c.ia] + c.off <= t) { acc(s.acc.t[c.ia] + c.off, s.acc.ax[c.ia], s.acc.ay[c.ia], s.acc.az[c.ia]); c.ia++; }
      while (ok && c.ig < s.gps.t.length && s.gps.t[c.ig] + c.off <= t) {
        gps(s.gps.t[c.ig] + c.off, s.gps.v[c.ig], s.gps.lat[c.ig], s.gps.lon[c.ig], s.gps.hacc[c.ig]); c.ig++; tGps = t;
      }
      if (c.ig >= s.gps.t.length) corrida = null;
      tAcc = t;
    } else {
      const r = reposo();
      if (t - tAcc > 0.3) tAcc = t - 1 / 60;
      while (tAcc + 1 / 60 <= t) { tAcc += 1 / 60; const k = iRep++ % r.n; acc(tAcc, s.acc.ax[k], s.acc.ay[k], s.acc.az[k]); }
      if (ok && t - tGps >= 1) { tGps = t; gps(t, 0.1, s.gps.lat[r.i], s.gps.lon[r.i], 4); }
    }
  }
  const geo = {
    watchPosition(bien, err) {
      activo = true;
      if (A.modo === 'sinpermiso') setTimeout(() => err({ code: 1, message: 'User denied Geolocation' }), 150);
      else ok = bien;
      setInterval(tic, 15);
      return 1;
    },
    clearWatch() {}, getCurrentPosition() {},
  };
  Object.defineProperty(navigator, 'geolocation', { get: () => geo });
})();
"""

# Auto simulado de la app (?simsens) repetible: mismo motor y semilla fija en cada teléfono (si no, el azar decide).
FIJAR_SIM = """(seed) => { const C = window.DragCore; if (!C.__orig) C.__orig = C.simularSesion;
    window.__seed = seed; C.simularSesion = (o) => C.__orig(Object.assign({}, o, { seed: window.__seed, rapido: true })); }"""

# ---------------------------------------------------------------- ayudantes
abiertos = []     # contextos del escenario en curso
paginas = []      # (nombre, página, errores)

def hasta(pg, expr, ms=15000):
    try:
        pg.wait_for_function(expr, timeout=ms, polling=50); return True
    except Exception:
        return False

def estado(pg):
    """Lo que hay de verdad en el teléfono (para saber por qué falló algo)."""
    try:
        return pg.evaluate("""(() => { const R = window.__carrera.R, t = (s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; };
          return { fase: R.fase, ronda: R.ronda, medicion: window.__dragtrim.ses.fase, chip: t('#rcChip'), msg: t('#rcMsg'), ganador: t('.rc-ganador'),
                   yo: R.resYo && (R.resYo.motivo || { rt: R.resYo.rt_boleta, et: R.resYo.et }), otro: R.resOtro && (R.resOtro.motivo || { rt: R.resOtro.rt_boleta, et: R.resOtro.et }),
                   marcador: t('#rcMarcador') }; })()""")
    except Exception as e:
        return str(e)[:100]

def ver(cond, txt):
    """chk, y si falla enseña el estado real de los dos teléfonos."""
    chk(bool(cond), txt)
    if not cond:
        for n, pg, _ in paginas:
            print(f'        {n}: {estado(pg)}', flush=True)
    return bool(cond)

def nota(txt):
    print('   nota: ' + txt, flush=True)

def abrir_tel(b, nombre, query, mock=None):
    ctx = contexto(b); abiertos.append(ctx)
    if mock is not None:
        ctx.add_init_script(MOCK.replace('__CFG__', json.dumps(mock)))
    pg, errs = pagina(ctx, URL + query)
    pg.on('dialog', lambda d: d.accept())
    paginas.append((nombre, pg, errs))
    return pg

def entrar(B, cod):
    B.click('#atRace'); B.click('#rcUnirSala')
    B.fill('#rcCodIn', ''); B.type('#rcCodIn', cod, delay=30)

def dos(b, q, mockA=None, mockB=None, dist=None, semillas=(11, 22)):
    """Abre los dos teléfonos, A crea la sala (izquierdo), B se une (derecho). Devuelve (A, B, código)."""
    A = abrir_tel(b, 'A', q, mockA); B = abrir_tel(b, 'B', q, mockB)
    if 'simsens' in q:
        A.evaluate(FIJAR_SIM, semillas[0]); B.evaluate(FIJAR_SIM, semillas[1])
    A.click('#atRace'); A.click('#rcCrearSala')
    if not hasta(A, "/^[A-HJ-NP-Z2-9]{5}$/.test(document.getElementById('rcCodigoTxt').textContent)", 8000):
        raise RuntimeError('no se creó la sala')
    cod = A.inner_text('#rcCodigoTxt').strip()
    entrar(B, cod)
    for n, pg in (('A', A), ('B', B)):
        if not hasta(pg, EN_SALA + ' && ' + CONECTADOS, 12000):
            raise RuntimeError(f'el teléfono {n} no llegó a la sala conectado: {estado(pg)}')
    if dist:
        A.click(f'#segRcDist button[data-v="{dist}"]')
        hasta(B, f'window.__carrera.R.cfg.dist === {dist}', 5000)
    return A, B, cod

def rt(pg, v):
    pg.evaluate(f'window.__carreraRT = {v}; if (window.__auto) window.__auto.rt = {v};')

def parar_autos(*pgs):
    for pg in pgs:
        pg.evaluate('window.__auto && window.__auto.parar()')

def listo(pg):
    if not pg.evaluate('window.__carrera.R.yo.listo'):
        pg.click('#rcListo', timeout=5000)

def bajar_arbol(A, B, ms=8000):
    listo(A); listo(B)
    return hasta(A, EN_ARBOL, ms) and hasta(B, EN_ARBOL, ms)

def correr(A, B, etiqueta, ms=50000):
    """Los dos tocan Listo y se espera la boleta completa en los dos."""
    ver(bajar_arbol(A, B), f'{etiqueta}: con los dos listos baja el árbol en los dos')
    ok = hasta(A, COMPLETA, ms)
    ok = hasta(B, COMPLETA, ms if ok else 5000) and ok
    ver(ok, f'{etiqueta}: la boleta sale completa en los dos')
    return boleta(A), boleta(B)

def a_la_sala(pg):
    fase = pg.evaluate('window.__carrera.R.fase')
    if fase == 'boleta': pg.click('#rcOtra', timeout=5000)
    elif fase == 'detalle': pg.click('#rVolverCarrera', timeout=5000)
    return hasta(pg, EN_SALA, 5000)

NUM = re.compile(r'^(ROJA )?[+-]?\d+(\.\d+)?$')

def filas_malas(bo, cuarto):
    """Lista de lo que le falta o sobra a una boleta de los dos carriles (vacía = completa y con números)."""
    if not bo: return ['no hay boleta']
    datos = bo['filas'][1:-1]
    malas = []
    if len(datos) != (8 if cuarto else 5):
        malas.append(f'{len(datos)} filas de tiempos (deben ser {8 if cuarto else 5})')
    malas += [f for f in datos if len(f) != 3 or not NUM.match(f[1]) or not NUM.match(f[2])]
    return malas

def iguales(bA, bB):
    return bool(bA and bB and bA['filas'][1:] == bB['filas'][1:] and bA['ganador'] == bB['ganador'])

def lado_ganador(bo):
    """'izq' / 'der' según la frase del ganador; None si nadie o si no hay frase."""
    m = re.findall(r'gana carril (izquierdo|derecho)', (bo or {}).get('ganador', '').lower())
    return None if not m else ('izq' if m[-1] == 'izquierdo' else 'der')

def celda(bo, fila, col):
    f = next((f for f in (bo or {}).get('filas', []) if f and f[0] == fila), None)
    return f[col] if f and len(f) > col else None

def numero(txt):
    try: return float(str(txt).split()[-1])
    except Exception: return float('nan')

def numeros_marcador(pg):
    return [int(x) for x in re.findall(r'\d+', pg.evaluate("document.getElementById('rcMarcador').textContent"))]

def sin_senal(modo, cod, rol, ms):
    urllib.request.urlopen(f'http://localhost:{PSALA}/{modo}/{cod}/{rol}?ms={ms}').read()

def sensores(*pgs):
    for pg in pgs:
        pg.click('#rcSensores', timeout=5000)
    for pg in pgs:   # la prueba se asegura de que el acelerómetro falso sí esté llegando a la app
        if pg.evaluate("window.__auto.modo") != 'sinsenal' and not hasta(pg, 'window.__dragtrim.buf.acc.t.length > 30', 4000):
            raise RuntimeError('el acelerómetro falso no llega a la app (fallo de la prueba, no de la app)')

# ---------------------------------------------------------------- escenarios
def esc_A(b):
    A, B, cod = dos(b, Q_REAL, {'modo': 'corre', 'rt': 0.150, 'seed': 101}, {'modo': 'corre', 'rt': 0.300, 'seed': 202}, dist=CUARTO)
    sensores(A, B)
    A.wait_for_timeout(2500)
    bA, bB = correr(A, B, 'A ronda 1', 60000)
    print('   boleta A:', bA, flush=True); print('   boleta B:', bB, flush=True)
    ver(iguales(bA, bB), 'A: los dos teléfonos tienen las mismas filas de tiempos y el mismo ganador')
    ver(not filas_malas(bA, True) and not filas_malas(bB, True), f'A: boletas completas con números ({filas_malas(bA, True)} / {filas_malas(bB, True)})')
    total = {}
    for n, pg, col, r in (('izquierdo (A)', A, 1, 0.150), ('derecho (B)', B, 2, 0.300)):
        tarde = pg.evaluate(TARDE)
        medido = numero(rt_de(bA, col)) if bA else float('nan')
        verdad = r + 0.400 - tarde
        ver(abs(medido - verdad) < 0.06, f'A: reacción del carril {n} a menos de 0.06 s de la verdad (boleta {medido}, verdad {verdad:.3f})')
        et_v = pg.evaluate('window.__auto.sim.verdad.t_hitos[4]')
        et_m = numero(celda(bA, '1/4', col))
        ver(abs(et_m - et_v) < 0.15, f'A: 1/4 del carril {n} a menos de 0.15 s de la verdad (boleta {et_m}, verdad {et_v:.3f})')
        total[col] = r - tarde + et_v
    esperado = 'izq' if total[1] < total[2] else 'der'
    ver(lado_ganador(bA) == esperado and lado_ganador(bB) == esperado,
        f'A: gana el carril correcto ({esperado}, por {abs(total[1] - total[2]):.3f} s) → "{bA and bA["ganador"]}"')
    A.wait_for_timeout(800)
    for n, pg in (('A', A), ('B', B)):
        h = pg.evaluate("window.__dragtrim.DB.todos().then(rs => rs.map(r => ({ ronda: r.race && r.race.ronda, rival: !!(r.race && r.race.rival) })))")
        ver(h and h[0]['rival'], f'A: en el historial de {n} la corrida trae race.rival ({h[:2]})')
    a_la_sala(A); a_la_sala(B); parar_autos(A, B)
    rt(A, -0.080); rt(B, 0.300)
    A.wait_for_timeout(2500)
    bA, bB = correr(A, B, 'A ronda 2 (roja)', 60000)
    print('   boleta ronda 2:', bA, flush=True)
    ver(iguales(bA, bB), 'A ronda 2: la misma boleta en los dos')
    ver(bA and bB and 'ROJA' in str(rt_de(bA, 1)) and 'ROJA' in str(rt_de(bB, 1)), f'A ronda 2: el carril de A sale ROJA en los dos ({bA and rt_de(bA, 1)})')
    ver(lado_ganador(bA) == 'der' and lado_ganador(bB) == 'der', f'A ronda 2: gana B en los dos ("{bA and bA["ganador"]}" / "{bB and bB["ganador"]}")')

def esc_B(b):
    A, B, cod = dos(b, Q_REAL, {'modo': 'corre', 'rt': 0.200, 'seed': 303}, {'modo': 'quieto', 'rt': 0.200, 'seed': 404})
    sensores(A, B)
    A.wait_for_timeout(2500)
    ver(bajar_arbol(A, B), 'B: baja el árbol en los dos')
    ver(hasta(B, VERDE, 10000), 'B: el que no arranca ve la verde')
    ver(hasta(B, "window.__carrera.R.resYo && window.__carrera.R.resYo.motivo === 'No salió'", 35000), 'B: B queda como "No salió"')
    seg = B.evaluate('(performance.now() - window.__carrera.R.tVerde) / 1000')
    ver(23 < seg < 30, f'B: "No salió" a los ~25 s de la verde ({seg:.1f} s)')
    ok = hasta(A, COMPLETA, 15000) and hasta(B, COMPLETA, 15000)
    ver(ok, 'B: las dos boletas completas (ya no esperan al otro)')
    bA, bB = boleta(A), boleta(B)
    print('   boleta:', bA, flush=True)
    ver(iguales(bA, bB), 'B: las dos boletas iguales')
    ver(bA and rt_de(bA, 2) == 'No salió' and bB and rt_de(bB, 2) == 'No salió', f'B: la boleta dice "No salió" en el carril de B ({bA and rt_de(bA, 2)})')
    ver(lado_ganador(bA) == 'izq' and lado_ganador(bB) == 'izq', f'B: gana A en los dos ("{bA and bA["ganador"]}" / "{bB and bB["ganador"]}")')

def mi_tarjeta(pg, carril='der'):
    return pg.evaluate(f"[...document.querySelectorAll('#rcCarril_{carril} .rc-est li')].map(li => li.textContent)")

def puede_listo(pg):
    return visible(pg, '#rcListo') and pg.evaluate("!document.getElementById('rcListo').disabled")

def esc_C(b):
    A, B, cod = dos(b, Q_REAL, {'modo': 'corre', 'rt': 0.200, 'seed': 303}, {'modo': 'sinpermiso', 'rt': 0.200, 'seed': 404})
    sensores(A, B)
    B.wait_for_timeout(2500)
    tarjeta = mi_tarjeta(B)
    ver('Sensores listos' not in tarjeta, f'C: sin permiso de ubicación, la sala de B NO dice "Sensores listos" (dice {tarjeta})')
    ver('Sensores listos' not in mi_tarjeta(A), f'C: la sala de A tampoco da a B por listo de sensores (dice {mi_tarjeta(A)})')
    texto = B.inner_text('#rcSala')
    ver(re.search(r'permiso[^.]{0,60}ubicaci|ubicaci[^.]{0,60}(permiso|negad|bloquead)', texto, re.I),
        f'C: en la sala de B hay un texto visible sobre el permiso de ubicación (rcMsg="{B.inner_text("#rcMsg")}"; el aviso escondido en Medir dice "{B.evaluate("document.getElementById(\'idleMsg\').textContent")}")')
    deja = puede_listo(B)
    if deja:
        B.click('#rcListo'); B.wait_for_timeout(300)
        deja = B.evaluate('window.__carrera.R.yo.listo')
    ver(not deja, f'C: B NO puede ponerse Listo sin permiso (botón dice "{B.evaluate("document.getElementById(\'rcListo\').textContent")}")')
    if deja:
        listo(A)
        nota(f'con A también en Listo, ¿baja el árbol aunque B no tenga GPS? {hasta(B, EN_ARBOL, 7000)}')

def esc_D(b):
    A, B, cod = dos(b, Q_REAL, {'modo': 'corre', 'rt': 0.200, 'seed': 303}, {'modo': 'sinsenal', 'rt': 0.200, 'seed': 404})
    sensores(A, B)
    B.wait_for_timeout(3000)
    tarjeta, texto = mi_tarjeta(B), B.inner_text('#rcSala')
    ver('Sensores listos' not in tarjeta, f'D: sin señal de GPS, la sala de B NO dice "Sensores listos" (dice {tarjeta})')
    ver(re.search(r'(busc|esperando)[^.]{0,40}(GPS|ubicaci|sat)|GPS[^.]{0,40}busc', texto, re.I), f'D: la sala de B dice que está buscando el GPS (rcMsg="{B.inner_text("#rcMsg")}")')
    deja = puede_listo(B)
    if deja:
        B.click('#rcListo'); B.wait_for_timeout(300)
        deja = B.evaluate('window.__carrera.R.yo.listo')
        if deja: B.click('#rcListo')   # se quita para seguir la prueba limpia
    ver(not deja, 'D: B NO puede ponerse Listo mientras no hay GPS')
    B.evaluate("window.__auto.modo = 'reposo'")
    t0 = time.time()
    ok = hasta(B, "window.__dragtrim.sens.ultGps && !document.getElementById('rcListo').hidden && !document.getElementById('rcListo').disabled"
                  " && /Sensores listos/.test(document.querySelector('#rcCarril_der .rc-est').textContent)", 5000)
    ver(ok, f'D: al llegar el GPS queda listo para correr en menos de 5 s ({time.time() - t0:.1f} s)')
    B.evaluate("window.__auto.modo = 'corre'")
    A.wait_for_timeout(1500)
    ver(bajar_arbol(A, B), 'D: ya con GPS, los dos Listo y baja el árbol')

def esc_E(b):
    A, B, cod = dos(b, Q_SIM)
    ver(A.evaluate('window.__carrera.R.cfg.dist') == CUARTO and B.evaluate('window.__carrera.R.cfg.dist') == CUARTO, 'E: la carrera empieza en 1/4')
    rt(A, 0.150); rt(B, 0.250)
    listo(B)
    A.wait_for_timeout(500)
    boton = f'#segRcDist button[data-v="{OCTAVO}"]'
    if A.evaluate(f"!document.querySelector('{boton}').disabled"):
        A.click(boton)
        hasta(B, f'window.__carrera.R.cfg.dist === {OCTAVO}', 5000)
        nota('A pudo cambiar a 1/8 con B ya en Listo')
    else:
        nota('el botón de 1/8 está bloqueado para A con B en Listo')
    listo(A)
    if not hasta(A, "window.__carrera.R.fase !== 'sala'", 2500):
        listo(B)
    ver(hasta(A, EN_ARBOL, 8000) and hasta(B, EN_ARBOL, 8000), 'E: baja el árbol en los dos')
    dA = A.evaluate('({ med: window.__dragtrim.ses.distCarrera, cfg: window.__carrera.R.cfg.dist })')
    dB = B.evaluate('({ med: window.__dragtrim.ses.distCarrera, cfg: window.__carrera.R.cfg.dist })')
    ver(dA['med'] == dB['med'] == dA['cfg'] == dB['cfg'], f'E: los dos miden la misma distancia que dice la carrera (A mide {dA["med"]}, carrera {dA["cfg"]}; B mide {dB["med"]}, carrera {dB["cfg"]})')
    if hasta(A, COMPLETA, 45000) and hasta(B, COMPLETA, 45000):
        B.wait_for_timeout(800)
        g = [pg.evaluate("window.__dragtrim.DB.todos().then(rs => ({ guardada: rs[0].cfg.distancia_final, carrera: rs[0].race.dist }))") for pg in (A, B)]
        nota(f'corrida guardada en el historial: A {g[0]}, B {g[1]}; boletas iguales: {iguales(boleta(A), boleta(B))}')
    else:
        nota(f'la boleta no se completó: A {estado(A)} | B {estado(B)}')

def motivo_visible(pg):
    return pg.inner_text('#rcMsg').strip() if visible(pg, '#rcMsg') else ''

def esc_F(b):
    A, B, cod = dos(b, Q_SIM, dist=OCTAVO)
    rt(A, 0.150); rt(B, 0.250)
    # (1) cancelar con el árbol en pantalla, antes de la verde
    ver(bajar_arbol(A, B), 'F1: baja el árbol')
    hasta(A, 'performance.now() > window.__carrera.R.prog.tStage', 8000)
    ver(not A.evaluate(VERDE), 'F1: se cancela antes de la verde')
    A.click('#rcSalir')
    ok = hasta(A, EN_SALA, 5000) and hasta(B, EN_SALA, 5000)
    ver(ok, 'F1: los dos vuelven a la sala')
    A.wait_for_timeout(200)
    print(f'   recién vueltos: A "{motivo_visible(A)}" | B "{motivo_visible(B)}"', flush=True)
    A.wait_for_timeout(3800)
    for n, pg in (('A', A), ('B', B)):
        m = motivo_visible(pg)
        ver(re.search('cancel', m, re.I), f'F1: 4 s después, {n} todavía ve en la sala por qué se canceló (rcMsg="{m}")')
    # (2) B se queda mudo justo al bajar el árbol
    ver(bajar_arbol(A, B), 'F2: baja el árbol otra vez')
    sin_senal('callar', cod, 'invitado', 7000)
    vuelta = {}
    t0 = time.time()
    while time.time() - t0 < 12 and len(vuelta) < 2:
        for n, pg in (('A', A), ('B', B)):
            if n not in vuelta and pg.evaluate("window.__carrera.R.fase === 'sala'"):
                vuelta[n] = (time.time(), motivo_visible(pg))
        A.wait_for_timeout(100)
    ver(len(vuelta) == 2 and not A.evaluate(VERDE) and not B.evaluate(VERDE), f'F2: se cancela en los dos sin que prenda la verde (volvieron: {list(vuelta)})')
    for n, v in vuelta.items():
        print(f'   recién vuelto {n}: "{v[1]}"', flush=True)
    if len(vuelta) == 2:
        A.wait_for_timeout(max(0, int((max(v[0] for v in vuelta.values()) + 4 - time.time()) * 1000)))
        for n, pg in (('A', A), ('B', B)):
            m = motivo_visible(pg)
            ver(re.search(r'antes del árbol|no bajó|no respondió|cancel', m, re.I), f'F2: 4 s después del regreso, {n} todavía ve el motivo (rcMsg="{m}")')

def esc_G(b):
    A, B, cod = dos(b, Q_SIM, dist=OCTAVO, semillas=(77, 77))   # el mismo auto en los dos: decide la reacción
    rt(A, 0.05); rt(B, 0.60)
    bA, bB = correr(A, B, 'G ronda 1')
    ver(lado_ganador(bA) == 'izq', f'G: la ronda 1 la gana A, en el izquierdo ("{bA and bA["ganador"]}")')
    a_la_sala(A); a_la_sala(B)
    A.click('#rcCambiar')
    ver(hasta(B, "window.__carrera.R.carrilAnf === 'der'", 5000), 'G: A cambia de carril y B se entera')
    bA, bB = correr(A, B, 'G ronda 2')
    ver(lado_ganador(bA) == 'der', f'G: la ronda 2 la gana A, ahora en el derecho ("{bA and bA["ganador"]}")')
    a_la_sala(A); a_la_sala(B)
    A.wait_for_timeout(500)
    for n, pg, esp in (('A', A, [2, 0]), ('B', B, [0, 2])):
        txt = pg.inner_text('#rcMarcador')
        ver(numeros_marcador(pg) == esp, f'G: en {n} el marcador es por persona, mío y rival = {esp} (dice "{txt}")')

def esc_H(b):
    A, B, cod = dos(b, Q_SIM, dist=OCTAVO)
    rt(A, 0.150); rt(B, 0.250)
    correr(A, B, 'H')
    A.wait_for_timeout(800)
    A.click('#rcVerMia')
    A.wait_for_timeout(500)
    A.click('.tabs button[data-view="vMedir"]')
    A.wait_for_timeout(400)
    s = A.evaluate("(() => { const s = window.__dragtrim.ses; return { fase: s.fase, carrera: s.carrera ? 'sigue puesta' : null, dist: s.distCarrera }; })()")
    ver(s['fase'] == 'idle' and s['carrera'] is None and s['dist'] is None, f'H: en Medir la medición queda suelta de la carrera ({s})')
    antes_A = A.evaluate('JSON.stringify(window.__carrera.R.resYo)')
    antes_B = B.evaluate('JSON.stringify(window.__carrera.R.resOtro)')
    A.click('#btnDemo', timeout=5000)
    hasta(A, "!!document.querySelector('#rNueva') || (window.__dragtrim.ses.fase === 'resultado' && !document.getElementById('vResultado').hidden && !!document.querySelector('#rcOtra'))", 45000)
    A.wait_for_timeout(2000)
    boton = A.evaluate("[...document.querySelectorAll('#vResultado button')].map(b => b.textContent.trim())")
    ver(A.evaluate("!!document.querySelector('#rNueva')"), f'H: la "Corrida simulada" termina con el resultado normal (botones que salen: {boton})')
    desp_A = A.evaluate('JSON.stringify(window.__carrera.R.resYo)')
    desp_B = B.evaluate('JSON.stringify(window.__carrera.R.resOtro)')
    ver(desp_A == antes_A, f'H: la simulada no cambia el resultado de A en la carrera (antes {antes_A[:70]}… después {desp_A[:70]}…)')
    ver(desp_B == antes_B, f'H: la simulada de A no cambia lo que B tiene de su rival (antes {antes_B[:70]}… después {desp_B[:70]}…)')

# Mientras la pantalla está "apagada" los cuadros pedidos se quedan esperando y salen al volver (como en un teléfono).
CONGELAR = """(() => { const p = window.__carrera.R.prog, real = window.requestAnimationFrame.bind(window); let cola = [];
    window.__hielo = { desde: null, hasta: null };
    setTimeout(() => { window.__hielo.desde = performance.now() - p.tArbol; window.requestAnimationFrame = (f) => { cola.push(f); return 0; }; },
      Math.max(0, p.tArbol - 200 - performance.now()));
    setTimeout(() => { window.__hielo.hasta = performance.now() - p.tFin; window.requestAnimationFrame = real; cola.forEach((f) => real(f)); cola = []; },
      Math.max(0, p.tFin + 500 - performance.now())); })()"""

def esc_I(b):
    A, B, cod = dos(b, Q_SIM, dist=OCTAVO)
    rt(A, 0.150); rt(B, 0.250)
    ver(bajar_arbol(A, B), 'I: baja el árbol')
    A.evaluate(CONGELAR)
    ok = hasta(A, COMPLETA, 50000)
    ok = hasta(B, COMPLETA, 20000) and ok
    ver(ok, 'I: la boleta sale en los dos')
    h = A.evaluate('window.__hielo')
    nota(f'cuadros congelados desde {h["desde"]:.0f} ms (respecto a los ámbar) hasta {h["hasta"]:+.0f} ms (respecto al fin del árbol); A.tVerde = {A.evaluate("String(window.__carrera.R.tVerde)")}')
    bA, bB = boleta(A), boleta(B)
    print('   boleta A:', bA, flush=True); print('   boleta B:', bB, flush=True)
    ver(bA and NUM.match(str(rt_de(bA, 1))), f'I: A tiene reacción con número (R/T = {bA and rt_de(bA, 1)!r})')
    ver(not filas_malas(bB, False), f'I: en B la boleta trae todas sus filas con números (mal: {filas_malas(bB, False)}; filas: {bB and bB["filas"]})')

def esc_J(b):
    A, B, cod = dos(b, Q_SIM, dist=OCTAVO)
    rt(A, 0.150); rt(B, 0.250)
    correr(A, B, 'J ronda 1')
    a_la_sala(A)
    B.reload(); B.wait_for_timeout(600)
    B.evaluate(FIJAR_SIM, 22); rt(B, 0.250)
    entrar(B, cod)
    ok = hasta(B, EN_SALA + ' && ' + CONECTADOS, 12000) and hasta(A, EN_SALA + ' && ' + CONECTADOS, 12000)
    ver(ok, 'J: tras recargar, B vuelve a entrar con el código y los dos quedan en la sala conectados')
    bA, bB = correr(A, B, 'J ronda 2')
    ver(iguales(bA, bB) and not filas_malas(bA, False), f'J: la segunda carrera termina con la misma boleta completa (A: {bA and bA["filas"][1]} "{bA and bA["ganador"]}" | B: {bB and bB["filas"][1]} "{bB and bB["ganador"]}")')
    a_la_sala(A); a_la_sala(B); A.wait_for_timeout(500)
    nota(f'marcador después de dos carreras: A "{A.inner_text("#rcMarcador")}" | B "{B.inner_text("#rcMarcador")}"')

def esc_K(b):
    A, B, cod = dos(b, Q_SIM, dist=OCTAVO)
    rt(A, 0.150); rt(B, 0.250)
    ver(bajar_arbol(A, B), 'K: baja el árbol')
    ver(hasta(A, VERDE, 10000) and hasta(B, VERDE, 10000), 'K: los dos ven la verde')
    t0 = time.time()
    sin_senal('cortar', cod, 'anfitrion', 13000)
    sin_senal('cortar', cod, 'invitado', 24000)
    ver(hasta(A, "!!document.querySelector('.rc-slip') && window.__carrera.R.fase === 'boleta'", 30000), 'K: A termina su corrida')
    ver(A.evaluate("window.__carrera.R.E.estado") not in ('conectado', 'esperando'), f'K: A terminó sin señal ({A.evaluate("window.__carrera.R.E.estado")}, a los {time.time() - t0:.1f} s del corte)')
    a_la_sala(A)
    ver(hasta(A, "['conectado','esperando'].includes(window.__carrera.R.E.estado)", 30000), f'K: A recupera la señal ({time.time() - t0:.1f} s)')
    ver(B.evaluate("window.__carrera.R.E.estado") not in ('conectado', 'esperando'), 'K: B todavía no tiene señal cuando A sale')
    A.wait_for_timeout(300)
    A.click('#rcSalir'); A.wait_for_timeout(300)
    ver(not visible(A, '#rc'), 'K: A salió de la carrera')
    ver(hasta(B, "['conectado','esperando'].includes(window.__carrera.R.E.estado)", 30000), f'K: B recupera la señal ({time.time() - t0:.1f} s)')
    ok = hasta(B, COMPLETA, 15000)
    bB = boleta(B)
    ver(ok and not filas_malas(bB, False), f'K: B recibe el resultado de A y su boleta queda completa (R/T izq={bB and rt_de(bB, 1)!r}, texto "{bB and bB["ganador"]}")')

def esc_L(b):
    A, B, cod = dos(b, Q_REAL, {'modo': 'reposo', 'rt': 0.200, 'seed': 101}, {'modo': 'corre', 'rt': 0.300, 'seed': 202})
    sensores(A, B)
    A.wait_for_timeout(2500)
    listo(A)
    A.wait_for_timeout(1500)
    A.evaluate("window.__auto.modo = 'sale_ya'")
    arranco = hasta(A, "window.__dragtrim.ses.fase !== 'espera'", 8000)
    nota(f'A arranca solo (B sin tocar Listo); la app de A lo detectó como arranque: {arranco}')
    hasta(A, "window.__carrera.R.fase === 'boleta'", 30000)
    A.wait_for_timeout(1500)
    fase = A.evaluate('window.__carrera.R.fase')
    bA = boleta(A) if fase == 'boleta' else None
    ver(fase != 'boleta', f'L: A NO termina en una boleta de carrera (fase {fase}; boleta: {bA and bA["filas"][1:3]} "{bA and bA["ganador"]}")')
    ver(B.evaluate('window.__carrera.R.resOtro') is None, f'L: en B no hay resultado del otro ({str(B.evaluate("window.__carrera.R.resOtro"))[:120]})')
    for n, pg in (('A', A), ('B', B)):
        m = pg.evaluate('window.__carrera.R.marcador')
        ver(m == {'yo': 0, 'otro': 0}, f'L: el marcador de {n} no se mueve ({m})')
    a_la_sala(A); parar_autos(A, B)
    A.evaluate("window.__auto.modo = 'corre'")
    A.wait_for_timeout(2500)
    bA, bB = correr(A, B, 'L después', 60000)
    ver(iguales(bA, bB) and not filas_malas(bA, True), f'L: después corren normal, misma boleta completa (A "{bA and bA["ganador"]}" {filas_malas(bA, True)})')

def esc_M(b):
    A, B, cod = dos(b, Q_SIM, dist=OCTAVO)
    rt(A, 0.700); rt(B, 0.200)
    ver(bajar_arbol(A, B), 'M: baja el árbol')
    ver(hasta(A, VERDE + ' && performance.now() >= window.__carrera.R.tVerde + 300', 10000), 'M: A ve la verde')
    ver(visible(A, '#rcArbol') and visible(A, '#rcSalir'), 'M: el árbol sigue en pantalla con "Cancelar"')
    seg = A.evaluate('performance.now() - window.__carrera.R.tVerde')
    A.click('#rcSalir')
    nota(f'A tocó Cancelar {seg:.0f} ms después de la verde')
    hasta(B, COMPLETA, 45000)
    A.wait_for_timeout(1500)
    bB = boleta(B)
    txt = bB['ganador'] if bB else ''
    ver('no cuenta' not in txt, f'M: en B la carrera NO se anula (dice "{txt}")')
    ver(lado_ganador(bB) == 'der', f'M: en B gana B (dice "{txt}")')
    fA = A.evaluate('window.__carrera.R.fase')
    bA = boleta(A) if fA == 'boleta' else None
    mA = A.evaluate('window.__carrera.R.marcador'); mB = B.evaluate('window.__carrera.R.marcador')
    ver((bA and lado_ganador(bA) == 'der') or (fA == 'sala' and mA['otro'] == 1), f'M: en A cuenta como que canceló su corrida y gana B (fase {fA}, rcMsg "{motivo_visible(A)}", marcador {mA})')
    ver(mA == {'yo': 0, 'otro': 1} and mB == {'yo': 1, 'otro': 0}, f'M: el marcador de los dos le da la carrera a B (A {mA}, B {mB})')

def esc_N(b):
    azar = random.Random(2024)
    A, B, cod = dos(b, Q_SIM, dist=OCTAVO)
    gano = {'A': 0, 'B': 0}
    for i in range(1, 11):
        que = azar.choice(['nada', 'carril', 'arbol', 'cancela A', 'cancela B']) if i > 1 else 'nada'
        print(f'   ronda {i} (antes: {que})', flush=True)
        a_la_sala(A); a_la_sala(B)
        A.wait_for_timeout(400)
        if que == 'carril':
            antes = A.evaluate('window.__carrera.R.carrilAnf')
            A.click('#rcCambiar', timeout=5000)
            ver(hasta(B, f"window.__carrera.R.carrilAnf !== '{antes}'", 5000), f'N ronda {i}: el cambio de carril llega a B')
        elif que == 'arbol':
            nuevo = 'full' if A.evaluate('window.__carrera.R.cfg.arbol') == 'pro' else 'pro'
            A.click(f'#segRcArbol button[data-v="{nuevo}"]', timeout=5000)
            ver(hasta(B, f"window.__carrera.R.cfg.arbol === '{nuevo}'", 5000), f'N ronda {i}: el árbol {nuevo} llega a B')
        elif que.startswith('cancela'):
            quien = A if que.endswith('A') else B
            if ver(bajar_arbol(A, B), f'N ronda {i}: baja el árbol antes de cancelar'):
                quien.wait_for_timeout(azar.randint(100, 1500))
                quien.click('#rcSalir', timeout=5000)
                ver(hasta(A, EN_SALA, 5000) and hasta(B, EN_SALA, 5000), f'N ronda {i}: al cancelar, los dos vuelven a la sala')
                A.wait_for_timeout(500)
        ra, rb = (round(azar.uniform(-0.03, 0.45), 3) for _ in range(2))
        rt(A, ra); rt(B, rb)
        # un auto distinto en cada ronda y teléfono, siempre los mismos entre una corrida de la prueba y otra
        A.evaluate(f'window.__seed = {1000 + i}'); B.evaluate(f'window.__seed = {2000 + i}')
        carrilA = A.evaluate('window.__carrera.R.carrilAnf')
        bA, bB = correr(A, B, f'N ronda {i}', 45000)
        ver(iguales(bA, bB) and not filas_malas(bA, False) and not filas_malas(bB, False),
            f'N ronda {i} (RT {ra} / {rb}): las dos boletas iguales y completas ({filas_malas(bA, False)} / {filas_malas(bB, False)})')
        g = lado_ganador(bA)
        if g: gano['A' if g == carrilA else 'B'] += 1
    a_la_sala(A); a_la_sala(B); A.wait_for_timeout(600)
    nA, nB = numeros_marcador(A), numeros_marcador(B)
    tA, tB = A.inner_text('#rcMarcador'), B.inner_text('#rcMarcador')
    mA, mB = A.evaluate('window.__carrera.R.marcador'), B.evaluate('window.__carrera.R.marcador')
    total = gano['A'] + gano['B']
    ver(mA['yo'] == mB['otro'] and mA['otro'] == mB['yo'] and sum(mA.values()) == total, f'N: los dos teléfonos cuentan las mismas {total} rondas con ganador (A {mA}, B {mB})')
    ver(len(nA) == 2 and len(nB) == 2 and nA == nB[::-1], f'N: el mío de uno es el del rival en el otro (A "{tA}" | B "{tB}")')
    ver(nA == [gano['A'], gano['B']] and nB == [gano['B'], gano['A']], f'N: cada quien ve primero sus victorias (A ganó {gano["A"]}, B ganó {gano["B"]}; A "{tA}" | B "{tB}")')

# La app se tapa (otra app, pantalla apagada) y regresa
TAPAR = """(v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (v ? 'visible' : 'hidden') });
    document.dispatchEvent(new Event('visibilitychange')); }"""

def esc_O(b):
    A, B, cod = dos(b, Q_SIM, dist=OCTAVO)
    rt(A, 0.150); rt(B, 0.250)
    # (1) B toca Listo y se sale de la app: ya no está listo y A no baja el árbol solo
    listo(B); B.evaluate(TAPAR, False)
    ver(hasta(A, '!window.__carrera.R.otro.listo', 3000), 'O1: B se sale de la app con su Listo puesto y en A deja de estar listo')
    listo(A); A.wait_for_timeout(1500)
    ver(not A.evaluate(EN_ARBOL), 'O1: A toca Listo y el árbol no baja')
    B.evaluate(TAPAR, True)
    ver(re.search('Saliste de la app', motivo_visible(B)), f'O1: al regresar, B lee qué pasó (rcMsg="{motivo_visible(B)}")')
    # (2) durante la cuenta, B se sale: no baja en ninguno
    ver(bajar_arbol(A, B), 'O2: baja el árbol')
    B.evaluate(TAPAR, False)
    ver(hasta(A, EN_SALA, 3000) and hasta(B, 'window.__carrera.R.fase === "sala"', 3000), 'O2: B se sale antes de los ámbar y se cancela en los dos')
    A.wait_for_timeout(5000)
    ver(not A.evaluate(VERDE) and not B.evaluate(VERDE), 'O2: ninguna verde prendió (nadie corre solo)')
    ver(re.search('tapó la app', motivo_visible(A)), f'O2: A lee por qué (rcMsg="{motivo_visible(A)}")')
    B.evaluate(TAPAR, True)
    bA, bB = correr(A, B, 'O3: después corren normal')
    ver(iguales(bA, bB) and not filas_malas(bA, False), 'O3: misma boleta completa')

def esc_P(b):
    """Quien creó la sala recarga la app (se la cerró el teléfono) y vuelve con "Volver a la sala"; luego, a media corrida."""
    A, B, cod = dos(b, Q_SIM, dist=OCTAVO)
    rt(A, 0.100); rt(B, 0.400)
    correr(A, B, 'P ronda 1'); a_la_sala(A); a_la_sala(B)
    def recargar(pg, seed):
        pg.reload(); pg.wait_for_timeout(500); pg.evaluate(FIJAR_SIM, seed)
        pg.click('#atRace')
        ver(visible(pg, '#rcVolverSala') and cod in pg.inner_text('#rcVolverSala'), f'P: al abrir la app ofrece "{pg.inner_text("#rcVolverSala")}"')
        pg.click('#rcVolverSala')
        return hasta(pg, EN_SALA + ' && ' + CONECTADOS, 12000)
    ver(recargar(A, 11) and hasta(B, CONECTADOS, 12000), 'P: quien creó la sala vuelve a entrar como anfitrión')
    ver(A.evaluate("window.__carrera.R.rol") == 'anfitrion' and numeros_marcador(A) == [1, 0], f'P: con su lugar y su marcador ({A.inner_text("#rcMarcador")})')
    ver(A.evaluate('window.__carrera.R.cfg.dist') == OCTAVO, 'P: y con la distancia de la carrera')
    rt(A, 0.100)
    bA, bB = correr(A, B, 'P ronda 2')
    ver(iguales(bA, bB), 'P ronda 2: misma boleta en los dos'); a_la_sala(A); a_la_sala(B)
    ver(numeros_marcador(A) == [2, 0] and numeros_marcador(B) == [0, 2], f'P: el marcador sigue ("{A.inner_text("#rcMarcador")}" / "{B.inner_text("#rcMarcador")}")')
    # a media corrida: esa medición se pierde, pero B no se queda esperando
    ver(bajar_arbol(A, B) and hasta(A, "window.__carrera.R.fase === 'corriendo'", 12000), 'P ronda 3: los dos salen')
    ver(recargar(A, 11), 'P ronda 3: a A se le cierra la app a media corrida y vuelve a la sala')
    ver(hasta(B, COMPLETA, 40000) and lado_ganador(boleta(B)) == 'der', f'P ronda 3: B recibe que A no terminó y gana ("{(boleta(B) or {}).get("ganador")}")')

def esc_R(b):
    """El teléfono de B se duerme 40 s en la sala (su reloj interno se detiene): al despertar no usa la hora vieja."""
    A, B, cod = dos(b, Q_SIM, dist=OCTAVO)
    rt(A, 0.100); rt(B, 0.200)
    B.evaluate("""() => { const real = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window); let atraso = 0;
        performance.now = () => real() - atraso; window.requestAnimationFrame = (f) => raf((t) => f(t - atraso)); window.__dormir = (ms) => { atraso += ms; }; window.__real = real; }""")
    listo(A)
    B.evaluate("window.__dormir(40000)"); B.click('#rcListo')   # despierta y lo primero que hace es tocar Listo
    ver(hasta(A, EN_ARBOL, 12000) and hasta(B, EN_ARBOL, 12000), 'R: baja el árbol en los dos')
    ver(hasta(A, VERDE, 12000) and hasta(B, VERDE, 12000), 'R: los dos ven la verde')
    gA = A.evaluate('performance.timeOrigin + window.__carrera.R.tVerde')
    gB = B.evaluate('performance.timeOrigin + window.__carrera.R.tVerde + (window.__real() - performance.now())')
    ver(abs(gA - gB) < 60, f'R: las dos verdes salen juntas ({gA - gB:+.0f} ms)')

def esc_S(b):
    """El resultado del otro llega cuando este ya está en la sala cambiando la siguiente carrera."""
    A, B, cod = dos(b, Q_SIM, dist=OCTAVO)
    rt(A, 0.050); rt(B, 0.300)
    ver(bajar_arbol(A, B) and hasta(B, VERDE, 12000), 'S: los dos ven la verde')
    sin_senal('cortar', cod, 'invitado', 15000)
    ver(hasta(A, "window.__carrera.R.fase === 'boleta'", 30000), 'S: A termina')
    A.wait_for_timeout(1500); txt = A.inner_text('.rc-ganador')
    ver('sin señal' in txt, f'S: la boleta de A dice por qué falta el otro ("{txt}")')
    ver(hasta(B, "window.__carrera.R.fase === 'boleta'", 30000) and 'Este teléfono está sin señal' in B.inner_text('.rc-ganador'), f'S: y la de B que es él quien no tiene ("{B.inner_text(".rc-ganador")}")')
    a_la_sala(A); A.click('#rcCambiar'); A.click(f'#segRcDist button[data-v="{CUARTO}"]')
    ver(hasta(A, '!!window.__carrera.R.resOtro', 30000), 'S: ya en la sala, a A le llega el resultado de B')
    A.wait_for_timeout(600)
    r = A.evaluate("window.__dragtrim.DB.todos().then((x) => ({ carril: x[0].race.carril, dist: x[0].race.dist, gana: x[0].race.ganador && x[0].race.ganador.ganador }))")
    ver(r == {'carril': 'izq', 'dist': OCTAVO, 'gana': 'izq'}, f'S: la carrera guardada conserva el carril y la distancia con que se corrió ({r})')
    ver(numeros_marcador(A) == [1, 0], f'S: y se cuenta ({A.inner_text("#rcMarcador")})')

def esc_T(b):
    """Sin permiso de movimiento (Chrome y iPhone lo preguntan): se avisa en los dos y se puede volver a dar."""
    A, B, cod = dos(b, Q_REAL, {'modo': 'corre', 'rt': 0.1, 'seed': 101}, {'modo': 'corre', 'rt': 0.2, 'seed': 202}, dist=OCTAVO)
    B.evaluate("DeviceMotionEvent.requestPermission = async () => 'prompt'")   # cerró la pregunta
    A.click('#rcSensores'); B.click('#rcSensores')
    ver(hasta(B, "/acelerómetro/.test(document.getElementById('rcMsg').textContent)", 6000), f'T: B avisa que su reacción no es de fiar ("{motivo_visible(B)[:90]}…")')
    ver(hasta(A, "/sin acelerómetro/.test(document.getElementById('rcCarril_der').textContent)", 4000), 'T: y A lo ve en el carril de B')
    ver(visible(B, '#rcSensores') and 'movimiento' in B.inner_text('#rcSensores'), f'T: B puede volver a darlo ("{B.inner_text("#rcSensores")}")')
    B.evaluate("DeviceMotionEvent.requestPermission = async () => 'granted'"); B.click('#rcSensores')
    ver(hasta(B, "!document.getElementById('rcMsg').textContent && document.getElementById('rcSensores').hidden", 5000), 'T: al darlo queda con sensores completos')

ESCENARIOS = {k[4:]: v for k, v in globals().items() if k.startswith('esc_')}

FILAS = ['N', 'A B L T', 'P S H I J', 'O K G F E M R C D']   # parecidas en tiempo

def todos():
    ver_todos = sorted(sum((x.split() for x in FILAS), []))
    assert ver_todos == sorted(ESCENARIOS), f'faltan escenarios en FILAS: {set(ESCENARIOS) ^ set(ver_todos)}'
    hijos = [subprocess.Popen([sys.executable, '-u', __file__, *x.split()], env=dict(os.environ, DT_PUERTO=str(8811 + 2 * i)),
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for i, x in enumerate(FILAS)]
    malas = []
    for h in hijos:
        sal = h.communicate()[0]
        print(sal, flush=True)
        malas += [l[6:] for l in sal.splitlines() if l.startswith('FALLA ')] or ([f'una fila se detuvo (código {h.returncode})'] if h.returncode else [])
    print('=== TODAS ===\nFALLAS:', len(malas))
    for m in malas: print('  -', m)
    sys.exit(1 if malas else 0)

def main():
    pedidos = [a.upper() for a in sys.argv[1:]]
    if not pedidos: todos()
    web = subprocess.Popen([sys.executable, '-m', 'http.server', str(PUERTO), '-d', DIST], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    sala = subprocess.Popen(['node', os.path.join(AQUI, 'sala_local.mjs'), str(PSALA)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    inicio = time.time()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=ARGS_MEDIOS)
            for n in pedidos:
                print(f'\n=== Escenario {n} ===', flush=True)
                t0 = time.time()
                try:
                    ESCENARIOS[n](b)
                except Exception as e:
                    ver(False, f'{n}: el escenario se detuvo con una excepción: {type(e).__name__}: {str(e)[:400]}')
                    traceback.print_exc()
                errores = [f'{nom}: {x}' for nom, _, errs in paginas for x in errs if x.startswith('pageerror')]
                chk(not errores, f'{n}: sin errores de página en los teléfonos ' + '; '.join(errores))
                for c in abiertos:
                    try: c.close()
                    except Exception: pass
                abiertos.clear(); paginas.clear()
                print(f'   ({n} tardó {time.time() - t0:.0f} s)', flush=True)
            b.close()
    finally:
        web.terminate(); sala.terminate()
    print(f'\nTiempo total: {time.time() - inicio:.0f} s')
    print('FALLAS:', len(fallas))
    for f in fallas: print('  -', f)
    sys.exit(1 if fallas else 0)

if __name__ == '__main__':
    main()
