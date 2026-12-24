# Lo que pasa de verdad en la pista y no se ve en una prueba normal: señal que no carga, permiso negado, regresar a la app,
# historial lleno, un toque que el teléfono interrumpe. Los escenarios corren a la vez (~40 s).
#  1. abrir la app con señal mala (la red se queda colgada), con un error del servidor y sin red: abre con la copia guardada;
#     con buena red llega la versión nueva a la primera
#  2. permiso de ubicación negado: se explica, el botón regresa y al darlo funciona sin recargar
#  3. el GPS que deja de mandar al regresar a la app (iPhone) se vuelve a pedir solo
#  4. Medir con 150 corridas en el Historial: la última corrida sale rápido (teléfono 4 veces más lento que esta computadora)
#  5. Práctica: si el teléfono interrumpe el toque no es salida ni luz roja; la pantalla encendida se pide otra vez al volver
#  7. después de bloquear el teléfono, cada lectura del GPS conserva su hora (el reloj de la app se detiene al dormir)
#  8. permiso de movimiento cerrado sin contestar: se explica y se puede volver a dar sin cerrar la app
#  6. al estar calculando ya no se puede cancelar; Ajustes dice la versión del algoritmo; sin espacio, la corrida se avisa
# Uso: python3 resistencia_test.py [carpeta dist]  -> sale con código 1 si algo falla.
import asyncio, http.server, os, sys, threading, time
from playwright.async_api import async_playwright

AQUI = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(AQUI, '..', 'app', 'dist')
PUERTO, PUERTO_SW = 8821, 8822
fallas = []

def chk(ok, txt):
    print(('ok    ' if ok else 'FALLA ') + txt, flush=True)
    if not ok: fallas.append(txt)

class Red:   # lo que hace el servidor en el escenario 1
    modo, marca, colgadas = 'bien', '', 0

class Servidor(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=DIST, **k)
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def do_GET(self):
        if self.server.server_port == PUERTO_SW and not self.path.startswith('/sw.js'):
            if Red.modo == 'colgada':
                Red.colgadas += 1; time.sleep(9); Red.colgadas -= 1
            if Red.modo == 'error':
                self.send_response(503); self.end_headers(); self.wfile.write(b'<h1>503</h1>'); return
            if self.path in ('/', '/index.html') and Red.marca:
                d = open(os.path.join(DIST, 'index.html'), encoding='utf-8').read().replace('<body', f'<body data-marca="{Red.marca}"', 1).encode()
                self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(d))); self.end_headers(); self.wfile.write(d); return
        try: super().do_GET()
        except (BrokenPipeError, ConnectionResetError): pass

async def hoja(b, init=None, puerto=PUERTO, abrir=True, **k):
    c = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, color_scheme='dark', locale='es-MX', **k)
    if init: await c.add_init_script(init)
    pg = await c.new_page(); pg.errores = []
    pg.on('pageerror', lambda e: pg.errores.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    if abrir: await pg.goto(f'http://localhost:{puerto}/index.html'); await pg.wait_for_timeout(300)
    return pg

GEO = r"""(() => {
  window.__g = { pedidos: 0, modo: 'MODO', ok: null, err: null };
  const n = window.__g;
  const geo = { watchPosition(ok, err) { n.pedidos++; n.ok = ok; n.err = err; if (n.modo === 'negado') setTimeout(() => err({ code: 1 }), 50); else n.vivo = true; return n.pedidos; }, clearWatch() { n.vivo = false; }, getCurrentPosition() {} };
  setInterval(() => { if (n.vivo && n.modo === 'bien') n.ok({ coords: { latitude: 28.6, longitude: -106.1, accuracy: 5, speed: 0 }, timestamp: Date.now() }); }, 500);
  Object.defineProperty(navigator, 'geolocation', { get: () => geo });
  // la app se tapa y regresa
  window.__ver = (v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (v ? 'visible' : 'hidden') }); document.dispatchEvent(new Event('visibilitychange')); };
})();"""

async def mala_señal(b):
    pg = await hoja(b, puerto=PUERTO_SW)
    await pg.evaluate("navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)")
    await pg.wait_for_function('!!navigator.serviceWorker.controller', timeout=8000)
    await pg.reload(); await pg.wait_for_timeout(400)
    async def abrir():
        t = time.time()
        try: await pg.goto(f'http://localhost:{PUERTO_SW}/index.html', wait_until='commit', timeout=8000)
        except Exception: return 99, False
        ok = False
        try: await pg.wait_for_selector('#btnSensores', state='attached', timeout=2000); ok = True
        except Exception: pass
        return time.time() - t, ok
    Red.modo = 'colgada'
    s, ok = await abrir()
    chk(ok and s < 5, f'1. con la señal colgada la app abre con la copia guardada ({s:.1f} s)')
    while Red.colgadas: await pg.wait_for_timeout(200)   # el navegador hace fila con lo que quedó colgado de la misma página
    Red.modo = 'error'
    s, ok = await abrir()
    chk(ok, f'1. si el servidor contesta con error, abre la copia buena y no la página de error ({s:.1f} s)')
    await pg.context.set_offline(True)
    s, ok = await abrir()
    chk(ok, f'1. después, sin red, sigue abriendo la app ({s:.1f} s)')
    await pg.context.set_offline(False)
    Red.modo, Red.marca = 'bien', 'nueva'
    s, ok = await abrir()
    chk(ok and await pg.evaluate("document.body.dataset.marca") == 'nueva', f'1. con buena red llega la versión nueva a la primera ({s:.1f} s)')
    await pg.context.close()

async def permiso(b):
    pg = await hoja(b, GEO.replace('MODO', 'negado'))
    await pg.click('#btnSensores'); await pg.wait_for_timeout(900)
    msg = await pg.inner_text('#idleMsg')
    chk('permiso de ubicación' in msg and await pg.is_visible('#btnSensores') and not await pg.is_visible('#btnArmar'),
        f'2. permiso negado: se explica y "Activar sensores" regresa ({msg[:60]}…)')
    await pg.evaluate("window.__g.modo = 'bien'")
    if await pg.is_visible('#btnSensores'): await pg.click('#btnSensores')
    await pg.wait_for_timeout(1500)
    chk('±5 m' in await pg.inner_text('#sPrec') and await pg.is_visible('#btnArmar'), '2. al dar el permiso y volver a tocarlo, llega el GPS sin recargar la app')
    chk(not pg.errores, '2. sin errores: ' + '; '.join(pg.errores)); await pg.context.close()

async def regresar(b):
    pg = await hoja(b, GEO.replace('MODO', 'bien'))
    await pg.click('#btnSensores'); await pg.wait_for_timeout(1200)
    await pg.evaluate("() => { window.__ver(false); window.__g.vivo = false; }")   # el teléfono mata la vigilancia
    await pg.wait_for_timeout(500); await pg.evaluate("window.__ver(true)"); await pg.wait_for_timeout(6800)
    n = await pg.evaluate("window.__g.pedidos"); vivo = await pg.evaluate("performance.now() / 1000 - window.__dragtrim.sens.ultGpsRec < 2")
    chk(n == 2 and vivo, f'3. al regresar sin lecturas, el GPS se pide otra vez y vuelve (pedidos: {n})')
    await pg.evaluate("() => { window.__ver(false); window.__ver(true); }"); await pg.wait_for_timeout(5600)
    chk(await pg.evaluate("window.__g.pedidos") == 2, '3. si el GPS sigue vivo no se toca')
    chk(not pg.errores, '3. sin errores: ' + '; '.join(pg.errores)); await pg.context.close()

LLENAR = """async () => {
  const D = window.__dragtrim, sim = DragCore.simularSesion({ gps_hz: 1, lag_gps: 0.3, acc_hz: 60, seed: 7 });
  const R = DragCore.procesar(sim.gps, sim.acc, { distancia_final: 402.336, rollout_ft: 1, usar_acc: true, t_inicio_busqueda: sim.verdad.t_arranque - 1.5 });
  const g = { t: sim.acc.t, a: sim.acc.ax, b: sim.acc.ay, g: sim.acc.az };
  for (let i = 0; i < 150; i++) await D.DB.put({ id: 1700000000000 + i * 1000, fecha: new Date(1700000000000 + i * 1000).toISOString(), sello: 'x' + i, demo: false, app: 't', cfg: { distancia_final: 402.336, rollout_ft: 1 },
    ok: i !== 149, mensaje: '', avisos: [], raw: { gps: sim.gps, acc: sim.acc, gyr: g }, hitos: R.hitos, trampa_kmh: R.trampa_kmh, t_0_100: 5, t_0_60mph: 5, completo: true, est: R.est, calidad: R.calidad, serie: { t: [0, 1], v: [0, 1], d: [0, 1], a: [0, 1] }, gpsPts: { t: [0], v: [0] } });
}"""
async def historial(b):
    pg = await hoja(b)
    await pg.evaluate(LLENAR)
    cdp = await pg.context.new_cdp_session(pg); await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    ms = await pg.evaluate("""async () => { document.querySelector('.tabs button[data-view="vAjustes"]').click(); const c = document.getElementById('ultCorrida'); await new Promise((r) => setTimeout(r, 300)); c.innerHTML = '';
      const t = performance.now(); document.querySelector('.tabs button[data-view="vMedir"]').click(); while (!c.innerHTML) await new Promise((r) => setTimeout(r, 4)); return performance.now() - t; }""")
    chk(ms < 400, f'4. con 150 corridas guardadas, la última sale en Medir en {ms:.0f} ms')
    id_ = await pg.evaluate("window.__dragtrim.DB.ultima ? window.__dragtrim.DB.ultima().then((r) => r.id) : 0")
    chk(id_ == 1700000148000, '4. es la más reciente con resultado (la última quedó sin resultado)')
    t = time.time(); await pg.click('.tabs button[data-view="vHistorial"]'); await pg.wait_for_function("document.querySelectorAll('#histList li').length === 150", timeout=20000)
    print(f'      (Historial con 150: {time.time() - t:.1f} s en un teléfono 4 veces más lento)')
    chk(not pg.errores, '4. sin errores: ' + '; '.join(pg.errores)); await pg.context.close()

async def practica(b):
    pg = await hoja(b, GEO.replace('MODO', 'bien') + "Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__wl = (window.__wl || 0) + 1; return { release() {}, addEventListener() {} }; } } });")
    await pg.click('.tabs button[data-view="vPractica"]'); await pg.click('#segPSalida button[data-v="soltar"]'); await pg.click('#segPModo button[data-v="solo"]'); await pg.click('#btnPractica')
    ev = "(t) => { const z = document.getElementById('ptZona_l'); z.dispatchEvent(new PointerEvent(t, { pointerId: 5, bubbles: true, cancelable: true, isPrimary: true, pointerType: 'touch' })); }"
    await pg.evaluate(ev, 'pointerdown')
    await pg.wait_for_function("window.__practica.st.c.l.staged && (window.__practica.st.fase === 'espera' || window.__practica.st.fase === 'arbol')", timeout=6000)
    await pg.evaluate(ev, 'pointercancel'); await pg.wait_for_timeout(300)
    e = await pg.evaluate("({ rojo: window.__practica.st.c.l.rojo, fase: window.__practica.st.fase, n: window.__practica.hist().length, msg: document.getElementById('ptMsg').textContent })")
    chk(not e['rojo'] and e['fase'] == 'idle' and e['n'] == 0 and 'interrumpió' in e['msg'], f'5. un toque que el teléfono interrumpe no es salida ni luz roja ({e})')
    await pg.evaluate(ev, 'pointerdown'); await pg.wait_for_function("window.__practica.st.fase === 'arbol' && Number.isFinite(window.__practica.st.tVerde)", timeout=9000)
    await pg.evaluate(ev, 'pointerup'); await pg.wait_for_timeout(1800)
    h = await pg.evaluate("window.__practica.hist()")
    chk(len(h) == 1 and not h[0]['rojo'] and h[0]['rt'] < 1, f'5. y la siguiente salida sí cuenta ({h})')
    n = await pg.evaluate("window.__wl"); await pg.evaluate("() => { window.__ver(false); window.__ver(true); }"); await pg.wait_for_timeout(300)
    chk(await pg.evaluate("window.__wl") == n + 1, '5. al regresar a la app, la pantalla encendida se pide otra vez')
    chk(not pg.errores, '5. sin errores: ' + '; '.join(pg.errores)); await pg.context.close()

async def calculando(b):
    pg = await hoja(b)
    v = await pg.evaluate("[document.getElementById('verText').textContent, DragCore.defaultConfig().version]")
    alg = v[1].split('algoritmo ')[-1].rstrip(')')
    chk(alg in v[0], f'6. Ajustes dice el algoritmo que sí usa ({alg}): "{v[0]}"')
    await pg.evaluate("() => { const D = window.__dragtrim.DB, tx = D.tx.bind(D); D.tx = (m, f, s) => (m === 'readwrite' ? Promise.resolve(null) : tx(m, f, s)); }")   # teléfono sin espacio
    await pg.click('#btnDemo')
    await pg.wait_for_function("window.__dragtrim.ses.fase === 'corrida'", timeout=30000, polling=20)
    await pg.click('#btnCancelar')
    chk(await pg.evaluate("window.__dragtrim.ses.fase") == 'corrida' and 'otra vez' in await pg.inner_text('#btnCancelar'), f'6. a media corrida, un toque a "Cancelar" no la borra ("{await pg.inner_text("#btnCancelar")}")')
    await pg.wait_for_function("window.__dragtrim.ses.fase === 'procesando'", timeout=30000, polling=20)
    chk(not await pg.is_visible('#btnCancelar') and not await pg.is_visible('#btnTerminar'), '6. mientras calcula ya no se puede cancelar lo que ya se midió')
    await pg.wait_for_selector('.slip', timeout=15000)
    chk('No se pudo guardar' in await pg.inner_text('#vResultado'), '6. sin espacio en el teléfono, avisa que la corrida no se guardó')
    await pg.click('#rSalir'); await pg.click('#btnDemo'); await pg.click('#btnCancelar'); await pg.wait_for_timeout(200)
    chk(await pg.evaluate("window.__dragtrim.ses.fase") == 'idle', '6. esperando el arranque, "Cancelar" sale con un toque, como siempre')
    await pg.click('#btnDemo'); await pg.wait_for_function("window.__dragtrim.ses.fase === 'corrida'", timeout=30000, polling=20)
    await pg.click('#btnCancelar'); await pg.click('#btnCancelar'); await pg.wait_for_timeout(200)
    chk(await pg.evaluate("window.__dragtrim.ses.fase") == 'idle' and await pg.inner_text('#btnSensores') == 'Activar sensores', '6. y a media corrida, con dos')
    await pg.click('.tabs button[data-view="vHistorial"]'); await pg.wait_for_timeout(300)
    chk(await pg.evaluate("document.querySelectorAll('#histList li').length") == 1, '6. y se puede ver y exportar del Historial mientras no se cierre')
    chk(not pg.errores, '6. sin errores: ' + '; '.join(pg.errores)); await pg.context.close()

async def dormido(b):
    # 40 s dormido: performance.now() no avanza y Date.now() sí; las lecturas traen su hora, 0.3 s antes de llegar
    pg = await hoja(b, GEO.replace('MODO', 'nada') + "(() => { const real = performance.now.bind(performance); let atraso = 0; performance.now = () => real() - atraso; window.__dormir = (ms) => { atraso += ms; }; })();")
    await pg.click('#btnSensores'); await pg.wait_for_timeout(300)
    lee = "() => { window.__g.ok({ coords: { latitude: 28.6, longitude: -106.1, accuracy: 5, speed: 0 }, timestamp: Date.now() - 300 }); return performance.now() / 1000 - window.__dragtrim.sens.ultGps.t; }"
    antes = await pg.evaluate(lee); await pg.wait_for_timeout(600)
    await pg.evaluate("window.__dormir(40000)"); await pg.evaluate("window.__dragtrim.sens.ultGps = null; window.__dragtrim.buf.gps.t.length = 0")
    desp = await pg.evaluate(lee)
    chk(abs(antes - .3) < .03 and abs(desp - .3) < .03, f'7. la lectura del GPS conserva su hora después de dormirse el teléfono (0.300 s antes de llegar: {antes:.3f} despierto, {desp:.3f} después)')
    chk(not pg.errores, '7. sin errores: ' + '; '.join(pg.errores)); await pg.context.close()

async def movimiento(b):
    pg = await hoja(b, GEO.replace('MODO', 'bien') + "DeviceMotionEvent.requestPermission = async () => window.__mov || 'prompt';")
    await pg.click('#btnSensores'); await pg.wait_for_timeout(900)
    m, t = await pg.inner_text('#idleMsg'), await pg.inner_text('#btnSensores')
    chk('permiso de movimiento' in m and t == 'Dar permiso de movimiento' and await pg.is_visible('#btnArmar'), f'8. sin permiso de movimiento se explica y se puede volver a dar ("{t}")')
    await pg.evaluate("window.__mov = 'granted'"); await pg.click('#btnSensores'); await pg.wait_for_timeout(300)
    chk(not await pg.is_visible('#btnSensores') and not await pg.inner_text('#idleMsg'), '8. al darlo, el botón y el aviso se quitan')
    chk(not pg.errores, '8. sin errores: ' + '; '.join(pg.errores)); await pg.context.close()

async def main():
    for p in (PUERTO, PUERTO_SW):
        s = http.server.ThreadingHTTPServer(('localhost', p), Servidor); s.daemon_threads = True
        threading.Thread(target=s.serve_forever, daemon=True).start()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        async def corre(f):
            try: await f(b)
            except Exception as e: chk(False, f'{f.__name__}: se detuvo ({str(e).splitlines()[0]})')
        await asyncio.gather(*(corre(f) for f in (mala_señal, permiso, regresar, historial, practica, calculando, dormido, movimiento)))
        await b.close()
    print('FALLAS:', len(fallas))
    os._exit(1 if fallas else 0)
asyncio.run(main())
