"""Fotos falsas: una captura de la app como la vería la cámara de otro aparato (chueca, borrosa, con reflejo, con las franjas
de las pantallas, achicada y en JPEG). Para probar que se lean los QR del ticket: foto(captura, salida, **CASOS['chueca'])."""
import math, random
from PIL import Image, ImageFilter, ImageDraw, ImageChops, ImageEnhance
def coef(dst, src):   # Image.transform: de la foto a la pantalla
    M = []
    for (x, y), (u, v) in zip(dst, src): M += [[x, y, 1, 0, 0, 0, -u*x, -u*y, u], [0, 0, 0, x, y, 1, -v*x, -v*y, v]]
    for i in range(8):
        p = max(range(i, 8), key=lambda k: abs(M[k][i])); M[i], M[p] = M[p], M[i]
        for k in range(8):
            if k != i:
                f = M[k][i] / M[i][i]; M[k] = [a - f*b for a, b in zip(M[k], M[i])]
    return [M[i][8] / M[i][i] for i in range(8)]
def foto(cap, sal, alto=0.8, giro=0, inc_x=0, inc_y=0, borroso=1.0, reflejo=0, ruido=6, moire=0, lente=0, q=80, lado=2576, luz=1.0, mueve=0, semilla=1):
    """alto: qué tanto de la foto ocupa el teléfono; giro/inc: grados; borroso y mueve en px de la foto de 4000; lado: a cuánto la reduce la app"""
    rnd = random.Random(semilla); s = Image.open(cap).convert('L'); W, H = 2252, 4000
    b = int(s.width * 0.035); tel = Image.new('L', (s.width + 2*b, s.height + 2*b), 15); tel.paste(s, (b, b)); w, h = tel.size
    esc = alto * H / h; g = math.radians(giro); ix, iy = math.radians(inc_x), math.radians(inc_y); f = 3.2 * h
    P = []
    for x, y in [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)]:
        X, Y = x*math.cos(g) - y*math.sin(g), x*math.sin(g) + y*math.cos(g)
        z = X*math.sin(iy) + Y*math.sin(ix); k = f / (f + z); P.append((W/2 + X*math.cos(iy)*k*esc, H/2 + Y*math.cos(ix)*k*esc))
    if esc < 0.9: tel = tel.filter(ImageFilter.BoxBlur(max(0, (1/esc - 1) / 2)))
    im = Image.new('L', (W, H), 105)
    v = tel.transform((W, H), Image.PERSPECTIVE, coef(P, [(0, 0), (w, 0), (w, h), (0, h)]), Image.BICUBIC); m = Image.new('L', tel.size, 255).transform((W, H), Image.PERSPECTIVE, coef(P, [(0, 0), (w, 0), (w, h), (0, h)]))
    im.paste(v, (0, 0), m)
    if lente:    # curva del lente (barril), en malla
        def mov(x, y):
            dx, dy = (x - W/2) / (H/2), (y - H/2) / (H/2); r = dx*dx + dy*dy; return (W/2 + dx*(1 + lente*r)*H/2, H/2 + dy*(1 + lente*r)*H/2)
        N = 24; ma = []
        for j in range(N):
            for i in range(N):
                x0, x1, y0, y1 = W*i//N, W*(i+1)//N, H*j//N, H*(j+1)//N; q4 = [mov(x0, y0), mov(x0, y1), mov(x1, y1), mov(x1, y0)]; ma.append(((x0, y0, x1, y1), [c for p in q4 for c in p]))
        im = im.transform((W, H), Image.MESH, ma, Image.BICUBIC)
    im = im.point(lambda p: int(18 + p * 0.86 * luz))                       # la pantalla no da negro ni blanco puros
    if moire:    # franjas del choque entre los puntos de la pantalla y los de la cámara
        t = Image.new('L', (W//4, H//4)); a1, a2 = rnd.uniform(.05, .12), rnd.uniform(.02, .08)
        t.putdata([int(128 + 127*math.sin(a1*x + a2*y + 3*math.sin(y/130))) for y in range(H//4) for x in range(W//4)]); t = t.resize((W, H), Image.BICUBIC)
        im = ImageChops.multiply(im, t.point(lambda p: int(255 * (1 - moire * p / 255))))
    if reflejo:  # lámpara reflejada en el vidrio
        r = Image.new('L', (W//8, H//8), 0); dr = ImageDraw.Draw(r); cx, cy = W/8*.62, H/8*.36; dr.ellipse([cx-45, cy-70, cx+45, cy+70], fill=int(255*reflejo)); dr.line([(0, H/8*.8), (W/8, H/8*.55)], fill=int(150*reflejo), width=26)
        im = ImageChops.add(im, r.filter(ImageFilter.GaussianBlur(14)).resize((W, H), Image.BICUBIC))
    if mueve:
        ac = None; n = 7
        for i in range(n):
            o = ImageChops.offset(im, round((i/(n-1) - .5) * mueve), round((i/(n-1) - .5) * mueve * .6)); ac = o if ac is None else Image.blend(ac, o, 1/(i+1))
        im = ac
    if borroso: im = im.filter(ImageFilter.GaussianBlur(borroso))
    if ruido: im = ImageChops.add(im, Image.effect_noise((W, H), ruido), 1, -128)
    if lado < H: im = im.resize((round(W*lado/H), lado), Image.LANCZOS)
    im.convert('RGB').save(sal, quality=q); return sal
CASOS = {
 'normal':      dict(alto=.85, giro=2, inc_x=4, inc_y=-3, borroso=1.2, moire=.08, lente=.01),
 'chueca':      dict(alto=.8, giro=-8, inc_x=10, inc_y=12, borroso=1.3, moire=.08, lente=.02),
 'muy_chueca':  dict(alto=.8, giro=14, inc_x=-20, inc_y=18, borroso=1.3, lente=.02),
 'lejos':       dict(alto=.62, giro=3, inc_x=3, inc_y=5, borroso=1.2, lente=.01),
 'mas_lejos':   dict(alto=.5, giro=3, inc_x=3, inc_y=5, borroso=1.0, lente=.01),
 'borrosa':     dict(alto=.85, giro=2, inc_x=4, borroso=3.2, lente=.01),
 'movida':      dict(alto=.85, giro=2, inc_x=4, borroso=1.2, mueve=9, lente=.01),
 'reflejo':     dict(alto=.85, giro=3, inc_x=5, inc_y=4, borroso=1.3, reflejo=.45, lente=.01),
 'reflejo_fuerte': dict(alto=.85, giro=3, inc_x=5, borroso=1.3, reflejo=1.0, lente=.01),
 'franjas':     dict(alto=.85, giro=2, borroso=1.0, moire=.35, lente=.01),
 'oscura':      dict(alto=.85, giro=4, borroso=1.5, luz=.35, ruido=14),
 'acostada':    dict(alto=.5, giro=90, inc_x=5, borroso=1.0),
 'jpeg_malo':   dict(alto=.85, giro=2, inc_x=3, borroso=1.2, q=45),
 'chiquita':    dict(alto=.85, giro=2, inc_x=3, borroso=1.2, lado=1600),
}
