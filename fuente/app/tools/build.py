import base64
"""Arma dist/: index.html autocontenido + manifest + service worker + íconos."""
import json, os, pathlib
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageStat

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, DIST = ROOT / 'src', ROOT / 'dist'
DIST.mkdir(exist_ok=True)
VERSION = 'v-0.8.9'
_app = (SRC / 'app.js').read_text(encoding='utf-8')
assert f"APP_VERSION = '{VERSION[2:]}'" in _app, f'la versión de app.js y la de aquí ({VERSION}) no son la misma: el teléfono no se enteraría de la nueva'

html = (SRC / 'index.template.html').read_text(encoding='utf-8')
assert html.count('<!--LOGO-->') == 2
html = html.replace('<!--LOGO-->', (SRC / 'logo.svg').read_text(encoding='utf-8').strip())   # logo: barra de arriba y pantalla de carga
def _rooster():   # logo de Rooster Racing para la pantalla de carga: recortado, 440 px de ancho, WebP con transparencia
    import io
    im = Image.open(SRC / 'carga' / 'logo_rooster_racing.png').convert('RGBA')
    im = im.crop(im.getbbox()); im = im.resize((440, round(im.height * 440 / im.width)), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=86, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
assert html.count('ROOSTER_URL') == 1
html = html.replace('ROOSTER_URL', _rooster())
html = html.replace('/*CSS*/', (SRC / 'style.css').read_text(encoding='utf-8') + '\n' + (SRC / 'camara.css').read_text(encoding='utf-8'))
# letras dentro del index.html para que funcionen sin internet: Saira Black Italic (la de Rooster Racing) y, desde la
# carátula Tablero (1 nov), DSEG7 (números de 7 segmentos) y Michroma (leyendas de tablero). Licencias en src/fuentes/OFL-*.txt
import re as _re
_fuentes = sorted(set(_re.findall(r'url\("fuentes/([\w.-]+\.woff2)"\)', html)))
assert 'saira-black-italic.woff2' in _fuentes, _fuentes
for _f in _fuentes:
    html = html.replace(f'url("fuentes/{_f}")', 'url("data:font/woff2;base64,' + base64.b64encode((SRC / 'fuentes' / _f).read_bytes()).decode() + '")')
html = html.replace('/*CORE*/', (SRC / 'dragcore.js').read_text(encoding='utf-8'))
# Semáforo real: visión, núcleo, simulador (corrida simulada con cámara) y cámara
for marca, archivo in (('/*SEMVISION*/', 'semaforo_vision.js'), ('/*SEMAFORO*/', 'semaforo.js'),
                       ('/*SEMSIM*/', 'semaforo_sim.js'), ('/*CAMARA*/', 'camara.js')):
    assert marca in html, f'falta {marca} en la plantilla'
    html = html.replace(marca, (SRC / archivo).read_text(encoding='utf-8'))
html = html.replace('/*APP*/', (SRC / 'app.js').read_text(encoding='utf-8'))
html = html.replace('/*PRACTICA*/', (SRC / 'practica.js').read_text(encoding='utf-8'))
html = html.replace('/*ROOSTER*/', (SRC / 'rooster.js').read_text(encoding='utf-8'))
html = html.replace('/*CALC*/', (SRC / 'calculadora.js').read_text(encoding='utf-8'))
# Race 1 vs 1 (0.7): generador y lector de QR (vendor/, licencias en vendor/LICENCIAS.md), enlace WebRTC con sincronía de
# relojes, lógica de la carrera y sus pantallas. Todo adentro para que empareje y corra sin internet.
_qrlib = '\n'.join((SRC / 'vendor' / f).read_text(encoding='utf-8') for f in ('qrcode.js', 'jsQR.js'))
for marca, texto in (('/*QRLIB*/', _qrlib), ('/*QR*/', (SRC / 'qr.js').read_text(encoding='utf-8')),
                     ('/*TICKETQR*/', (SRC / 'ticket_qr.js').read_text(encoding='utf-8')),
                     ('/*ENLACE*/', (SRC / 'enlace.js').read_text(encoding='utf-8')),
                     ('/*SALA*/', (SRC / 'sala.js').read_text(encoding='utf-8')),
                     ('/*CARRERA_NUCLEO*/', (SRC / 'carrera_nucleo.js').read_text(encoding='utf-8')),
                     ('/*CARRERA*/', (SRC / 'carrera.js').read_text(encoding='utf-8'))):
    assert html.count(marca) == 1, f'falta {marca} en la plantilla'
    html = html.replace(marca, texto.replace('</script', '<\\/script'))

manifest = {
    "name": "Drag Tree", "short_name": "Drag Tree",
    "description": "Medidor de 1/8 y 1/4 de milla con GPS y acelerómetro.",
    "lang": "es", "start_url": "./", "scope": "./", "display": "standalone",
    # orientation any (0.7.2, Daniel): de lado en el soporte del carro. #141618 = la pantalla de carga: en Android la de arranque del sistema y la franja de la hora ya salen de ese color (0.6.7)
    "orientation": "any", "background_color": "#141618", "theme_color": "#141618",
    "icons": [
        {"src": "icon-192.png", "sizes": "192x192", "type": "image/png"},
        {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"},
        {"src": "icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
    ],
}
(DIST / 'manifest.webmanifest').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')

sw = f"""// Service worker: guarda la app para que abra sin internet en la pista.
const CACHE = 'dragtrim-{VERSION}';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', (e) => {{
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, {{ cache: 'reload' }})))).then(() => self.skipWaiting()));
}});
self.addEventListener('activate', (e) => {{
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
}});
// Red primero (para recibir actualizaciones). Sin conexión, la copia guardada; y también si la red no termina en ESPERA_MS
// (una rayita de señal en la pista: la petición no falla, se queda colgada y la app no abría) o contesta con un error. Lo que
// llegue tarde se guarda para la próxima vez.
const ESPERA_MS = 2500;
async function deRed(req) {{
  const r = await fetch(req);
  if (r.ok) {{ try {{ await (await caches.open(CACHE)).put(req, r.clone()); }} catch (x) {{ /* sin espacio: se usa igual */ }} }}
  return r;
}}
async function servir(red, req) {{
  const copia = await caches.match(req);
  if (!copia) return red.catch(async (x) => {{ const i = await caches.match('./index.html'); if (i) return i; throw x; }});
  const tarde = new Promise((ok) => setTimeout(() => ok(copia), ESPERA_MS));
  return Promise.race([red.then((r) => (r.ok ? r : copia), () => copia), tarde]);
}}
self.addEventListener('fetch', (e) => {{
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const red = deRed(e.request);
  e.waitUntil(red.catch(() => {{}}));   // que termine de guardarse aunque ya se haya abierto con la copia
  e.respondWith(servir(red, e.request));
}});
"""
(DIST / 'sw.js').write_text(sw, encoding='utf-8')

def icono(size, maskable=False):
    """Ícono de la app: el logo nuevo (archivo/logo_pendiente/v5/hacer_logo.py lo dibuja en src/icono/, 1024 px)."""
    im = Image.open(SRC / 'icono' / ('icono_maskable.png' if maskable else 'icono.png')).convert('RGB')
    return im.resize((size, size), Image.LANCZOS)

icono(180).save(DIST / 'icon-180.png')
icono(192).save(DIST / 'icon-192.png')
icono(512).save(DIST / 'icon-512.png')
icono(512, maskable=True).save(DIST / 'icon-maskable-512.png')

# Fondos de pantalla: WebP ligeros (el original PNG pesa ~1.7 MB) + miniatura para Ajustes
FONDOS_SRC = ROOT.parent / 'fondos'
BRILLO = {}
ARRIBA = {}
ARRIBA_H = {}
if FONDOS_SRC.exists():
    (DIST / 'fondos').mkdir(exist_ok=True)
    for png in sorted(FONDOS_SRC.glob('fondo_marcas_*.png')):
        fid = png.stem.replace('fondo_marcas_', '')
        im = Image.open(png).convert('RGB')
        im.resize((1080, round(im.height * 1080 / im.width)), Image.LANCZOS).save(DIST / 'fondos' / f'{fid}.webp', quality=72, method=6)
        im.resize((180, round(im.height * 180 / im.width)), Image.LANCZOS).save(DIST / 'fondos' / f'{fid}_mini.webp', quality=70, method=6)
        # Android (0.6.7): color promedio de lo de arriba del fondo (filas de 0.5 a 4 %, lo que queda pegado a la franja
        # de la hora y la cámara en un Samsung); app.js lo junta con el velo y pinta esa franja de ese color.
        ARRIBA[fid] = [round(c) for c in ImageStat.Stat(im.crop((0, round(im.height * 0.005), im.width, round(im.height * 0.04)))).mean]
        # Práctica: formas de los stickers verdes y rojos del fondo, para encenderlos según la reacción.
        # Fondos de un solo color (Neón, Blanco y negro, y el verde de Rojo): logos elegidos a mano en
        # fuente/fondos/brillo/. Los demás se recortan solos por color.
        chico = im.resize((540, round(im.height * 540 / im.width)), Image.LANCZOS)
        h, s, v = chico.convert('HSV').split()
        def banda(canal, lo, hi):
            return canal.point(lambda x: 255 if lo <= x <= hi else 0)
        def y(*ms):
            out = ms[0]
            for m in ms[1:]:
                out = ImageChops.multiply(out, m)
            return out
        color = y(banda(s, 115, 255), banda(v, 89, 255))             # saturación > 45 %, brillo > 35 %
        claros = y(banda(v, 204, 255), banda(s, 0, 51))               # blancos de los stickers
        verde = y(color, banda(h, 39, 120))                           # 55°–170°
        rojo = y(color, ImageChops.lighter(banda(h, 0, 13), banda(h, 241, 255)))   # ≤ 18° o ≥ 340°
        blanco = Image.new('L', chico.size, 255)
        for nombre, m in (('verde', verde), ('rojo', rojo)):
            elegida = FONDOS_SRC / 'brillo' / f'{fid}-{nombre}.png'   # logos elegidos a mano (fondos/brillo/hacer_mascaras.py)
            if elegida.exists():
                m = Image.open(elegida).convert('L').resize(chico.size, Image.NEAREST)
            elif ImageStat.Stat(m).mean[0] / 255 < 0.01:
                # sin ese color: los stickers blancos; y si tampoco hay blancos (Neón), todos los de color
                m = claros if ImageStat.Stat(claros).mean[0] / 255 >= 0.01 else color
            # entre más pantalla cubra la forma, menos brilla (si no, se pinta todo y no se lee el tiempo)
            cubre = ImageStat.Stat(m).mean[0] / 255
            BRILLO.setdefault(fid, {})[nombre] = round(min(1.0, 0.20 / max(cubre, 1e-6)), 2)
            m = m.filter(ImageFilter.GaussianBlur(0.8))
            Image.merge('RGBA', (blanco, blanco, blanco, m)).save(DIST / 'fondos' / f'{fid}_brillo_{nombre}.webp', quality=70, alpha_quality=60, method=6)
        # Teléfono acostado (7 nov 2026): el mismo fondo armado de lado con los stickers del tamaño de siempre
        # (fuente/fondos/acostados.py), sus formas de Práctica y el color de arriba para Android. Misma escala que el vertical.
        ac = FONDOS_SRC / 'acostados' / f'fondo_marcas_{fid}.png'
        if ac.exists():
            imh = Image.open(ac).convert('RGB')
            imh.resize((round(imh.width * 1080 / imh.height), 1080), Image.LANCZOS).save(DIST / 'fondos' / f'{fid}_h.webp', quality=72, method=6)
            ARRIBA_H[fid] = [round(c) for c in ImageStat.Stat(imh.crop((0, round(imh.height * 0.005), imh.width, round(imh.height * 0.04)))).mean]
            chico_h = (round(imh.width * 540 / imh.height), 540)
            blanco_h = Image.new('L', chico_h, 255)
            for nombre in ('verde', 'rojo'):
                m = Image.open(FONDOS_SRC / 'brillo' / 'acostados' / f'{fid}-{nombre}.png').convert('L').resize(chico_h, Image.NEAREST)
                m = m.filter(ImageFilter.GaussianBlur(0.8))
                Image.merge('RGBA', (blanco_h, blanco_h, blanco_h, m)).save(DIST / 'fondos' / f'{fid}_h_brillo_{nombre}.webp', quality=70, alpha_quality=60, method=6)
# Fuerza máxima del brillo de cada fondo en Práctica (la usa app.js)
html = html.replace('{"__BRILLO__": 1}', json.dumps(BRILLO, sort_keys=True))
assert '{"__ARRIBA__": 1}' in html, 'falta ARRIBA en app.js'
html = html.replace('{"__ARRIBA__": 1}', json.dumps(ARRIBA, sort_keys=True))
assert '{"__ARRIBA_H__": 1}' in html, 'falta ARRIBA_H en app.js'
html = html.replace('{"__ARRIBA_H__": 1}', json.dumps(ARRIBA_H, sort_keys=True))
(DIST / 'index.html').write_text(html, encoding='utf-8')
print('brillo por fondo:', BRILLO)
print('color de arriba por fondo:', ARRIBA)
print('fondos acostados:', sorted(ARRIBA_H))
print('ok', sorted(os.listdir(DIST)), len(html), 'bytes html')
