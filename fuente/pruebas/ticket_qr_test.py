"""La corrida en QR del ticket, de punta a punta: la app en Chromium → la pantalla con los QR → fotos falsas (foto_falsa.py)
→ el lector (leer_qr.js) y analizar.js → los mismos tiempos.
Revisa: botón al pie del ticket (y en corridas sin resultado y del Historial), que los QR no se salgan en cinco teléfonos,
parado y acostado, en las tres carátulas; varias pantallas si la corrida es larga; cerrar con el botón y Escape; girar el
teléfono con los QR abiertos; y fotos chuecas, borrosas, con reflejo, achicadas y en JPEG malo. Las corridas llevan giroscopio,
como en un teléfono de verdad, y una es la real del 15 nov (datos/reales).
Uso: python3 ticket_qr_test.py   (~2 min; capturas y fotos en capturas/ticket_qr_*)"""
import functools, http.server, json, os, pathlib, shutil, socketserver, subprocess, sys, threading
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
import foto_falsa

AQUI = pathlib.Path(__file__).resolve().parent; RAIZ = AQUI.parent.parent; CAPT = AQUI / 'capturas'; CAPT.mkdir(exist_ok=True)
LEER = RAIZ / '.claude/skills/dragtree-datos-reales/scripts/leer_qr.js'; ENV = dict(os.environ, PYTHON=sys.executable)
fallas = []
def correr(*args): return subprocess.run(['node', *map(str, args)], capture_output=True, text=True, encoding='utf-8', env=ENV)
def ok(c, msg):
    print(('ok    ' if c else 'FALLA ') + msg, flush=True)
    if not c: fallas.append(msg)

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=str(AQUI.parent / 'app' / 'dist')))
srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://localhost:{srv.server_address[1]}/index.html'

# Una corrida simulada (o la real, en o.real), armada como construirRun() de app.js. o: {gps_hz, acc_hz, seed, fino, mala}
PONER = """async (o) => {
  const s = o.real || DragCore.simularSesion(Object.assign({ lag_gps: 0.3, giro: true, incl_salto_deg: 12, incl_yaw_deg: 8, incl_dur_s: 0.3 }, o)), t0 = o.real ? o.real.cfg.t_inicio_busqueda + 1.5 : s.verdad.t_arranque;
  const corta = (b, t) => { const i = b.t.findIndex((x) => x >= t), r = {}; for (const k in b) r[k] = Array.from(b[k]).slice(i); return r; };
  const gps = corta(s.gps, t0 - 20), acc = corta(s.acc, t0 - 8), gyr = corta(s.gyr, t0 - 8);
  if (!o.fino) { for (const k of ['ax', 'ay', 'az']) acc[k] = acc[k].map((x) => Math.round(x * 10) / 10); for (const k of ['a', 'b', 'g']) gyr[k] = gyr[k].map((x) => Math.round(x * 10) / 10); }
  if (o.mala) gps.v = gps.v.map(() => 0);
  const cfg = Object.assign(DragCore.defaultConfig(), { distancia_final: 402.336, rollout_ft: 1, t_inicio_busqueda: t0 - 1.5 });
  const R = DragCore.procesar(gps, o.mala ? null : acc, cfg, gyr), f = new Date(2026, 11, 24, 12, 0, o.seed);
  const run = { id: +f, fecha: f.toISOString(), sello: '20261224_1200' + String(o.seed).padStart(2, '0'), demo: false, app: DragApp.version, cfg, ok: R.ok,
    mensaje: R.mensaje, avisos: R.avisos || [], raw: { gps, acc, gyr },
    con: { espera_s: 31.2, fin: 'meta', segundo_plano: false, pantalla_encendida: true, app_instalada: true, angulo_pantalla: 0, unidad: 'kmh', orientacion: 'no', navegador: 'Chrome 143',
      bateria_pct: 63, cargando: false, clima_temp_c: 28.4, clima_humedad_pct: 35, clima_presion_hpa: 851.2, clima_hace_min: 12 } };
  if (R.ok) {
    const z = { t: [], v: [], d: [], a: [] };
    for (let i = 0; i < R.t.length; i += 5) { z.t.push(R.t[i] - R.tRo); z.v.push(R.v[i] * 3.6); z.d.push(R.d[i]); z.a.push(R.a[i]); }
    Object.assign(run, { hitos: R.hitos, trampa_kmh: R.trampa_kmh, t_0_100: R.t_0_100, t_0_60mph: R.t_0_60mph, completo: R.completo, est: R.est, calidad: R.calidad,
      serie: z, t_rollout: R.tRo - R.t0, gpsPts: { t: R.gps.t.map((x) => x - R.tRo), v: R.gps.v.map((x) => x * 3.6) } });
  }
  await DragApp.guardar(run); await DragApp.mostrarResultado(run);
  return { ok: R.ok, hitos: R.ok ? R.hitos.map((h) => h.t) : null, giro: R.ok ? R.calidad.giro_max_deg : null };
}"""
# Cómo quedaron los QR: lo que sobra a la orilla (contando su letrero), si se enciman y el tamaño del cuadrito
MEDIR = """() => {
  const e = DragTicket.estado(), caja = (x) => x.getBoundingClientRect(), T = caja(document.querySelector('#tq')), a = caja(document.querySelector('.tq-top'));
  const f = [...document.querySelectorAll('#tqCodigos figure')].map(caja);
  const sobra = Math.min(...f.map((r) => Math.min(r.left - T.left, r.top - T.top, T.right - r.right, T.bottom - r.bottom)));
  const choca = (p, q) => p.left < q.right - 0.5 && q.left < p.right - 0.5 && p.top < q.bottom - 0.5 && q.top < p.bottom - 0.5;
  return { bytes: e.bytes.length, hojas: e.acomodo.hojas, n: e.acomodo.n, modulo: e.acomodo.modulo, sobra,
    encimados: f.some((r, i) => choca(r, a) || f.some((s, j) => j > i && choca(r, s))), girada: document.documentElement.classList.contains('girada'),
    textos: [...document.querySelectorAll('#tqCodigos figcaption')].map((x) => x.textContent), fondo: getComputedStyle(document.querySelector('#tq')).backgroundColor };
}"""
BOTON = """() => {
  const b = document.querySelector('#rQR'), s = b.closest('.slip'), r = b.getBoundingClientRect(), t = s.getBoundingClientRect();
  const L = (c) => { const f = c.match(/[0-9.]+/g).slice(0, 3).map((v) => { v = v / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const a = L(getComputedStyle(b).color), z = L(getComputedStyle(s).backgroundColor);
  return { alto: b.offsetHeight, dentro: r.left > t.left && r.right < t.right && r.bottom < t.bottom, contraste: (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05) };
}"""
ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1'
TELS = [('Samsung Ultra', 384, 784, 3.75, ANDROID), ('Samsung S25', 360, 732, 3, ANDROID), ('iPhone', 393, 852, 3, IPHONE),
        ('chico', 320, 568, 2, ANDROID), ('de lado', 832, 340, 3.75, ANDROID)]
errs, fotos = [], []

def bien(m): return m['sobra'] >= 5 and not m['encimados'] and m['modulo'] >= 1.6 and m['fondo'] == 'rgb(255, 255, 255)'
with sync_playwright() as p:
    b = p.chromium.launch()
    def abrir(w, h, dpr, ua, ajustes=None):
        c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, is_mobile=True, has_touch=True, user_agent=ua, color_scheme='dark', locale='es-MX')
        pg = c.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        if ajustes: pg.add_init_script("localStorage.setItem('dragtrim.settings', %s)" % json.dumps(json.dumps(ajustes)))
        pg.goto(URL); pg.wait_for_timeout(250)
        return pg
    def qr(pg):
        pg.click('#rQR'); pg.wait_for_selector('#tqCodigos canvas'); return pg.evaluate(MEDIR)

    # A. cinco teléfonos
    for i, (nom, w, h, dpr, ua) in enumerate(TELS):
        pg = abrir(w, h, dpr, ua, {'orientacion': 'todo'} if nom == 'de lado' else None)
        r = pg.evaluate(PONER, {'gps_hz': 1, 'acc_hz': 60, 'seed': 20 + i, 'fino': ua == IPHONE}); pg.wait_for_timeout(200)
        ok(pg.locator('.slip #rQR').count() == 1, f'{nom}: el botón va dentro del ticket')
        m = qr(pg)
        ok(bien(m), f"{nom}: {m['n']} QR en {m['hojas']} pantalla(s), completos, cuadritos de {m['modulo']:.2f} px ({m['bytes']} bytes, sobran {m['sobra']:.0f} px)")
        capt = []
        for k in range(m['hojas']):
            if k: pg.click('#tqOtra'); pg.wait_for_timeout(100); ok(bien(pg.evaluate(MEDIR)), f'{nom}: la pantalla {k + 1} también cabe')
            f = CAPT / f'ticket_qr_{i}_{k}.png'; pg.screenshot(path=str(f)); capt.append(f)
        fotos.append((nom, capt, r['hitos']))
        if i == 0:
            dice = f"firme ({round(r['giro'])}°)" if r['giro'] <= 10 else f"se inclinó {round(r['giro'])}°"
            ok(r['giro'] and 2 < r['giro'] < 30 and dice in pg.inner_text('#vResultado'), f"la app usó el giroscopio y lo dice ({dice}; se inclinó {r['giro']:.0f}°)")
            pg.click('#tqCerrar'); ok(pg.is_hidden('#tq') and pg.evaluate("document.activeElement.id") == 'rQR', 'Cerrar regresa al ticket')
            qr(pg); pg.keyboard.press('Escape'); ok(pg.is_hidden('#tq') and not pg.evaluate("document.body.classList.contains('ticketqr')"), 'Escape también')
            qr(pg); pg.set_viewport_size({'width': 832, 'height': 340}); pg.wait_for_timeout(700); m = pg.evaluate(MEDIR)
            ok(bien(m), f"girar el teléfono con los QR abiertos los vuelve a acomodar ({m['n']} QR{', la app sigue derecha' if m['girada'] else ''})")
            pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(500); ok(bien(pg.evaluate(MEDIR)), 'y al regresar también'); pg.click('#tqCerrar')
            pg.click('.tabs button[data-view="vHistorial"]'); pg.wait_for_timeout(400); pg.click('#histList button'); pg.wait_for_selector('#rQR')
            ok(qr(pg)['n'] == 2, 'desde el Historial'); pg.click('#tqCerrar')
            z = pg.evaluate(PONER, {'gps_hz': 1, 'acc_hz': 60, 'seed': 30, 'mala': True}); m = qr(pg)
            ok(not z['ok'] and bien(m) and 'sin resultado' in pg.inner_text('#tqTitulo'), 'una corrida sin resultado también se puede pasar: ' + pg.inner_text('#tqTitulo'))
            f = CAPT / 'ticket_qr_mala.png'; pg.screenshot(path=str(f)); fotos.append(('sin resultado', [f], None))
        pg.context.close()

    # A2. la corrida real del 15 nov (S22 Ultra), con su giroscopio
    real = json.loads(correr('-e', f"const K=require({json.dumps(str(LEER.parent / 'comun.js'))});const c=K.corridasDe([{json.dumps(str(AQUI / 'datos/reales/dragtrim_20261115_154941'))}])[0];console.log(JSON.stringify({{gps:c.gps,acc:c.acc,gyr:c.gyr,cfg:K.cfgDe(c,{{}})}}))").stdout)
    pg = abrir(384, 784, 3.75, ANDROID); r = pg.evaluate(PONER, {'real': real, 'seed': 41}); pg.wait_for_timeout(200); pg.screenshot(path=str(CAPT / 'ticket_qr_real_resultado.png'), full_page=True)
    m = qr(pg); f = CAPT / 'ticket_qr_real.png'; pg.screenshot(path=str(f)); fotos.append(('real 15 nov', [f], r['hitos']))
    ok(r['giro'] and 13 < r['giro'] < 16 and bien(m) and m['hojas'] == 1, f"corrida real: {m['n']} QR en una pantalla, cuadritos de {m['modulo']:.2f} px ({m['bytes']} bytes); se inclinó {r['giro']:.0f}°"); pg.context.close()

    # B. corrida larga: varias pantallas
    pg = abrir(384, 784, 3.75, ANDROID); r = pg.evaluate(PONER, {'gps_hz': 10, 'acc_hz': 100, 'seed': 40, 'fino': True}); m = qr(pg); capt = []
    ok(m['hojas'] == 2 and bien(m) and pg.is_visible('#tqOtra') and 'una foto a cada una' in pg.inner_text('#tqAyuda'), f"corrida pesada ({m['bytes']} bytes): se reparte en {m['hojas']} pantallas y lo dice")
    for k in range(2):
        f = CAPT / f'ticket_qr_larga_{k}.png'; pg.screenshot(path=str(f)); capt.append(f); pg.click('#tqOtra'); pg.wait_for_timeout(100)
    ok(pg.evaluate(MEDIR)['textos'][0].startswith('1 de'), 'después de la última regresa a la primera'); fotos.append(('corrida pesada', capt, r['hitos'])); pg.context.close()

    # C. carátulas, de día y de noche
    for car in ('original', '2026', 'tablero'):
        for tema in ('light', 'dark'):
            pg = abrir(360, 732, 2, ANDROID, {'caratula': car, 'tema': tema}); pg.evaluate(PONER, {'gps_hz': 1, 'acc_hz': 60, 'seed': 50}); pg.wait_for_timeout(1300)
            c = pg.evaluate(BOTON); cual = pg.evaluate("document.documentElement.dataset.caratula || 'original'")
            pg.screenshot(path=str(CAPT / f'ticket_qr_boton_{car}_{tema}.png')); m = qr(pg)
            ok(cual == car and c['alto'] >= 44 and c['dentro'] and c['contraste'] >= 7 and bien(m), f"carátula {car}, {'de día' if tema == 'light' else 'de noche'}: botón de {c['alto']} px, contraste {c['contraste']:.1f}; la hoja sigue blanca")
            pg.context.close()
    b.close()
ok(not errs, 'sin errores en la app' + (': ' + ' | '.join(errs[:3]) if errs else ''))

# D. las fotos
DE_LADO = dict(giro=92, alto=.35)      # la pantalla de lado, a lo largo de la foto
def leer(trabajo):
    nom, capt, hitos, caso = trabajo
    dst = CAPT / f"ticket_qr_foto_{nom.replace(' ', '_')}_{caso}"; shutil.rmtree(dst, ignore_errors=True); dst.mkdir()
    archivos = [foto_falsa.foto(c, str(dst / f'foto{k}.jpg'), **{**foto_falsa.CASOS[caso], 'semilla': k + 1, **(DE_LADO if nom == 'de lado' else {})}) for k, c in enumerate(capt)]
    r = correr(LEER, *archivos, '--guardar', dst / 'leida')
    if r.returncode or hitos is None: return nom, caso, r.returncode == 0 and 'Sin resultado' in r.stdout, (r.stdout + r.stderr).strip()[:160]
    c = json.loads(correr(LEER.parent / 'analizar.js', dst / 'leida', '--json').stdout)['corridas'][0]
    dif = max(abs(c['med']['t'][k] - h) for k, h in zip(('60', '330', '201', '305', '402'), hitos))
    giro = c['calidad'].get('giro_max_deg')
    return nom, caso, dif < 0.002 and giro is not None, f'se leyó; diferencia máxima {dif * 1000:.2f} ms, se inclinó {giro or 0:.0f}°'
def casos(nom):
    if nom in ('Samsung Ultra', 'real 15 nov'): return list(foto_falsa.CASOS)
    return ['normal'] if nom in ('sin resultado', 'de lado') else ['normal', 'chueca', 'borrosa', 'chiquita']
with ThreadPoolExecutor(max(2, min(6, (os.cpu_count() or 4) // 2))) as ex:
    for nom, caso, si, txt in ex.map(leer, [(n, c, h, caso) for n, c, h in fotos for caso in casos(n)]):
        # el reflejo fuerte tapa parte de un QR: puede no leerse, pero entonces tiene que decir cuál falta
        ok(si or (caso == 'reflejo_fuerte' and 'no se leyó el QR' in txt), f'foto {caso}, {nom}: {txt}')

# E. solo una de las dos fotos: dice qué falta
capt = next(c for n, c, _ in fotos if n == 'corrida pesada')
r = correr(LEER, foto_falsa.foto(capt[0], str(CAPT / 'ticket_qr_una.jpg'), **foto_falsa.CASOS['normal']))
ok(r.returncode == 2 and 'no se leyó el QR 3, 4 de 4' in r.stdout, 'con una de las dos fotos: ' + r.stdout.strip())
print(f'\nFALLAS: {len(fallas)}'); sys.exit(1 if fallas else 0)
