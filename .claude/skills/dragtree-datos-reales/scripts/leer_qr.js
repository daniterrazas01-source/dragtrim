#!/usr/bin/env node
/* leer_qr.js — Lee la corrida de una foto a la pantalla "Pasar a Claude con QR" de Drag Tree.
 *
 *   node leer_qr.js foto.jpg [otra.jpg ...] [--guardar carpeta]
 *
 * Da lo mismo cuántos QR haya, en qué orden, chuecos o repartidos en varias fotos: cada uno dice qué parte es y de qué
 * corrida. Dice cuál falta si alguno no se alcanzó a leer. --guardar deja los CSV y la meta como los del zip de la app.
 * analizar.js y calibrar.js también aceptan las fotos directo (comun.js usa este archivo).
 *
 * Abrir la foto necesita Python con Pillow (variable PYTHON si no es python3/python). Lo demás es solo Node.
 *
 * Cómo lee: jsQR solo no puede con QR tan llenos en una foto (cuadritos de 3 a 5 px). Aquí se buscan los tres ojos de cada
 * QR, se corrige la perspectiva con el patrón de alineación de la esquina y luego se ajusta con todos los demás (en estos
 * QR hay más de 30), lo que quita también la curva del lente. Con eso se toma cada cuadrito en su lugar, se dibuja un QR
 * limpio y jsQR corrige los que salieron mal. La suma de verificación confirma que la corrida quedó idéntica.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function delRepo(rel) {
  for (let d of [__dirname, process.cwd()]) for (let i = 0; i < 8; i++) {
    const f = path.join(d, 'fuente', 'app', 'src', rel);
    if (fs.existsSync(f)) return require(f);
    d = path.dirname(d);
  }
  throw new Error('No encontré fuente/app/src/' + rel + '. Corre desde el repo.');
}
const T = delRepo('ticket_qr.js'), jsQR = delRepo('vendor/jsQR.js');

// ------------------------------------------------------------------ abrir la foto → {g: grises, W, H}
const PY = `import sys
from PIL import Image, ImageOps
im = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert('L')
if max(im.size) > 5000: im.thumbnail((5000, 5000), Image.LANCZOS)
sys.stdout.buffer.write(b'%d %d\\n' % im.size + im.tobytes())`;
let pyBueno = null;
function abrirFoto(ruta) {
  if (!fs.existsSync(ruta)) throw new Error('No existe ' + ruta);
  const lista = pyBueno ? [pyBueno] : [process.env.PYTHON, path.join(__dirname, '../../../../../dragtrim-herramientas/Scripts/python.exe'), 'python3', 'python'].filter(Boolean);
  let error = '';
  for (const py of lista) {
    const r = spawnSync(py, ['-c', PY, path.resolve(ruta)], { maxBuffer: 64 * 1024 * 1024, windowsHide: true });
    if (r.status === 0 && r.stdout.length) {
      pyBueno = py;
      const k = r.stdout.indexOf(10), [W, H] = r.stdout.subarray(0, k).toString().split(' ').map(Number);
      return { g: new Uint8Array(r.stdout.subarray(k + 1)), W, H };
    }
    if (r.stderr && r.stderr.length) error = r.stderr.toString().trim().split('\n').pop();
  }
  throw new Error(`No pude abrir ${path.basename(ruta)}. Hace falta Python con Pillow. ${error}`);
}

// ------------------------------------------------------------------ imagen
/** Valor de la foto en (x, y) con decimales; el centro del píxel (0,0) es (0.5, 0.5). */
function punto(F, x, y) {
  x -= 0.5; y -= 0.5;
  const x0 = Math.min(F.W - 2, Math.max(0, Math.floor(x))), y0 = Math.min(F.H - 2, Math.max(0, Math.floor(y)));
  const a = Math.min(1, Math.max(0, x - x0)), b = Math.min(1, Math.max(0, y - y0)), i = y0 * F.W + x0;
  return (F.g[i] * (1 - a) + F.g[i + 1] * a) * (1 - b) + (F.g[i + F.W] * (1 - a) + F.g[i + F.W + 1] * a) * b;
}
/** 1 = oscuro, comparando con el promedio de los alrededores (aguanta reflejos y sombras). */
function binarizar(F, radio) {
  const { g, W, H } = F, S = new Float64Array((W + 1) * (H + 1)), b = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++) { s += g[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + s; } }
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - radio), y1 = Math.min(H, y + radio + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - radio), x1 = Math.min(W, x + radio + 1);
      const m = (S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]) / ((y1 - y0) * (x1 - x0));
      b[y * W + x] = g[y * W + x] < m - 4 ? 1 : 0;
    }
  }
  return b;
}

/** La foto con los bordes más marcados: en una borrosa, el anillo blanco de los ojos se pierde. */
function afilar(F, r) {
  const { g, W, H } = F, a = new Float32Array(W * H), out = new Uint8Array(W * H), k = 2 * r + 1, X = (x) => Math.min(W - 1, Math.max(0, x)), Y = (y) => Math.min(H - 1, Math.max(0, y));
  for (let y = 0; y < H; y++) { let s = 0; for (let i = -r; i <= r; i++) s += g[y * W + X(i)]; for (let x = 0; x < W; x++) { a[y * W + x] = s / k; s += g[y * W + X(x + r + 1)] - g[y * W + X(x - r)]; } }
  for (let x = 0; x < W; x++) { let s = 0; for (let i = -r; i <= r; i++) s += a[Y(i) * W + x]; for (let y = 0; y < H; y++) { const i = y * W + x; out[i] = Math.min(255, Math.max(0, 128 + (g[i] - s / k) * 3)); s += a[Y(y + r + 1) * W + x] - a[Y(y - r) * W + x]; } }
  return { g: out, W, H };
}

// ------------------------------------------------------------------ los ojos de los QR (1:1:3:1:1 a lo ancho y a lo alto)
function esOjo(c) {
  const s = c[0] + c[1] + c[2] + c[3] + c[4]; if (s < 10) return 0;
  const m = s / 7, d = Math.max(0.55 * m, 1.1);
  return Math.abs(c[0] - m) < d && Math.abs(c[1] - m) < d && Math.abs(c[2] - 3 * m) < 1.7 * d && Math.abs(c[3] - m) < d && Math.abs(c[4] - m) < d ? m : 0;
}
function buscarOjos(b, W, H) {
  // desde (x, y), en el centro negro, cuenta los cinco tramos hacia los dos lados
  function corte(x, y, dx, dy, tope) {
    const c = [0, 0, 0, 0, 0], v = (k) => { const X = x + dx * k, Y = y + dy * k; return X < 0 || Y < 0 || X >= W || Y >= H ? -1 : b[Y * W + X]; };
    let k = 0; while (v(-k) === 1 && k < tope) k++; const a0 = k; while (v(-k) === 0 && k < tope * 2) k++; const a1 = k; while (v(-k) === 1 && k < tope * 3) k++;
    c[1] = a1 - a0; c[0] = k - a1;
    let j = 1; while (v(j) === 1 && j < tope) j++; const b0 = j; while (v(j) === 0 && j < tope * 2) j++; const b1 = j; while (v(j) === 1 && j < tope * 3) j++;
    c[3] = b1 - b0; c[4] = j - b1; c[2] = a0 + b0 - 1;
    const m = esOjo(c); return m ? { m, centro: (b0 - a0 + 1) / 2 } : null;
  }
  const ojos = [];
  for (let y = 0; y < H; y += 1) {
    let c = [0, 0, 0, 0, 0], ini = 0, prev = 0, n = 0;
    const cierra = (x) => {        // acaba de terminar un tramo negro en x: ¿los últimos cinco forman un ojo?
      if (n < 5) return;
      const m = esOjo(c); if (!m) return;
      const cx = Math.floor(x - c[4] - c[3] - c[2] / 2), tope = Math.ceil(5 * m);
      const V = corte(cx, y, 0, 1, tope); if (!V || V.m > 1.7 * m || m > 1.7 * V.m) return;
      const cy = y + V.centro, Hh = corte(cx, Math.min(H - 1, Math.floor(cy)), 1, 0, tope); if (!Hh) return;
      const px = cx + Hh.centro, mm = (V.m + Hh.m) / 2, y0 = ojos.find((o) => Math.hypot(o.x - px, o.y - cy) < 2.5 * mm);
      if (y0) { const k = y0.n; y0.x = (y0.x * k + px) / (k + 1); y0.y = (y0.y * k + cy) / (k + 1); y0.m = (y0.m * k + mm) / (k + 1); y0.n++; } else ojos.push({ x: px, y: cy, m: mm, n: 1 });
    };
    for (let x = 0; x <= W; x++) {
      const v = x < W ? b[y * W + x] : 0;
      if (x === 0) { prev = v; ini = 0; continue; }
      if (v !== prev || x === W) {
        c = [c[1], c[2], c[3], c[4], x - ini]; n++;
        if (prev === 1) cierra(x);
        ini = x; prev = v;
      }
    }
  }
  return ojos.filter((o) => o.n >= 2);
}

// ------------------------------------------------------------------ geometría
function homografia(de, a) {       // 4 puntos → 4 puntos (eliminación gaussiana)
  const M = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = de[i], [u, v] = a[i];
    M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let i = 0; i < 8; i++) {
    let p = i; for (let k = i + 1; k < 8; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    [M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-12) return null;
    for (let k = 0; k < 8; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j < 9; j++) M[k][j] -= f * M[i][j]; }
  }
  const h = M.map((r, i) => r[8] / r[i]);
  return (x, y) => { const w = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
}
/** Centros de los patrones de alineación de una versión (los del estándar). */
function alineaciones(v) {
  if (v < 2) return [];
  const n = 17 + 4 * v, k = Math.floor(v / 7) + 2, paso = v === 32 ? 26 : Math.ceil((n - 13) / (2 * k - 2)) * 2, r = [6];
  for (let p = n - 7; r.length < k; p -= paso) r.splice(1, 0, p);
  return r;
}
const ALIN = []; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) ALIN.push([x, y, Math.max(Math.abs(x), Math.abs(y)) === 1 ? 1 : -1]);
const OJO = []; for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); OJO.push([x, y, d === 2 || d === 4 ? 1 : -1]); }
/** Qué tanto se parece la foto al patrón puesto en (px, py) con ejes ex, ey (un cuadrito): −1 a 1. */
function parecido(F, patron, px, py, ex, ey) {
  let s = 0, s2 = 0, sp = 0, p1 = 0; const n = patron.length;
  for (const [x, y, q] of patron) { const v = punto(F, px + x * ex[0] + y * ey[0], py + x * ex[1] + y * ey[1]); s += v; s2 += v * v; sp += v * q; p1 += q; }
  const vv = s2 - s * s / n, pp = n - p1 * p1 / n;
  return vv > 1 ? (sp - s * p1 / n) / Math.sqrt(vv * pp) : 0;
}
/** Busca el patrón a ±radio cuadritos del punto esperado; primero de medio en medio y luego fino. */
function ajustar(F, patron, map, mx, my, radio) {
  const [px, py] = map(mx, my), a = map(mx + 1, my), b = map(mx, my + 1), ex = [a[0] - px, a[1] - py], ey = [b[0] - px, b[1] - py];
  let mejor = { s: -1, i: 0, j: 0 };
  const ver = (i, j) => { const s = parecido(F, patron, px + i * ex[0] + j * ey[0], py + i * ex[1] + j * ey[1], ex, ey); if (s > mejor.s) mejor = { s, i, j }; };
  for (let j = -radio; j <= radio; j += 0.5) for (let i = -radio; i <= radio; i += 0.5) ver(i, j);
  for (const p of [0.25, 0.12, 0.06]) { const { i, j } = mejor; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (u || v) ver(i + u * p, j + v * p); }
  return { s: mejor.s, x: px + mejor.i * ex[0] + mejor.j * ey[0], y: py + mejor.i * ex[1] + mejor.j * ey[1], di: mejor.i, dj: mejor.j };
}

// ------------------------------------------------------------------ un QR a partir de sus tres ojos
/** Malla: desplazamiento medido en cada patrón, repartido entre los cuadritos de en medio. */
function malla(H, pos, desv) {
  const K = pos.length, celda = (t) => { let i = 0; while (i < K - 2 && t > pos[i + 1]) i++; return i; };
  return (x, y) => {
    const i = celda(x), j = celda(y), u = (x - pos[i]) / (pos[i + 1] - pos[i]), v = (y - pos[j]) / (pos[j + 1] - pos[j]);
    const m = (k) => (desv[j][i][k] * (1 - u) + desv[j][i + 1][k] * u) * (1 - v) + (desv[j + 1][i][k] * (1 - u) + desv[j + 1][i + 1][k] * u) * v;
    const [px, py] = H(x, y); return [px + m(0), py + m(1)];
  };
}
const plano = ([A, B, C], n) => (x, y) => {               // centros de los ojos: 3 y n−4 (contando cuadritos desde 0)
  const p = (x - 3) / (n - 7), q = (y - 3) / (n - 7); return [A.x + p * (B.x - A.x) + q * (C.x - A.x), A.y + p * (B.y - A.y) + q * (C.y - A.y)];
};
// Los QR de versión 7 o más la traen escrita (18 bits con su propia corrección) junto a dos de los ojos
const VERSIONES = []; for (let v = 7; v <= 40; v++) { let d = v << 12; for (let i = 17; i >= 12; i--) if ((d >> i) & 1) d ^= 0x1f25 << (i - 12); VERSIONES[v] = (v << 12) | d; }
/** ¿Dice ahí que es la versión v? Parecido de −1 a 1 (el mejor de los dos letreros). */
function letrero(F, ojos, v) {
  const n = 17 + 4 * v, map = plano(ojos, n), pat = [[], []];
  for (let i = 0; i < 18; i++) { const a = Math.floor(i / 3), b = n - 11 + i % 3, q = (VERSIONES[v] >> i) & 1 ? -1 : 1; pat[0].push([...map(b, a), q]); pat[1].push([...map(a, b), q]); }
  return Math.max(...pat.map((p) => parecido(F, p, 0, 0, [1, 0], [0, 1])));
}
function leerUno(F, tres, v) {
  const [A, B, C] = tres, n = 17 + 4 * v, e = n - 4, afin = plano(tres, n);
  const pos = alineaciones(v);
  if (!pos.length) return null;
  // la perspectiva mueve la cuarta esquina varios cuadritos: se busca lejos, y más mientras más grande es el QR
  const esq = ajustar(F, ALIN, afin, n - 7, n - 7, Math.min(16, 3 + n * 0.08));
  if (esq.s < 0.55) return null;
  let H = homografia([[3, 3], [e, 3], [3, e], [n - 7, n - 7]], [[A.x, A.y], [B.x, B.y], [C.x, C.y], [esq.x, esq.y]]);
  if (!H) return null;
  const ojos = [ajustar(F, OJO, H, 3, 3, 1), ajustar(F, OJO, H, e, 3, 1), ajustar(F, OJO, H, 3, e, 1)];
  H = homografia([[3, 3], [e, 3], [3, e], [n - 7, n - 7]], [...ojos.map((o) => [o.x, o.y]), [esq.x, esq.y]]) || H;
  // los demás patrones, uno por uno, partiendo de lo que ya se corrigió en los vecinos
  const K = pos.length, desv = pos.map(() => pos.map(() => null)), hay = pos.map(() => pos.map(() => false)); let suma = 0, cuenta = 0;
  for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
    if ((i === 0 && j === 0) || (i === K - 1 && j === 0) || (i === 0 && j === K - 1)) continue;   // ahí van los ojos
    const veci = []; for (const [a, b] of [[j - 1, i], [j, i - 1], [j - 1, i - 1], [j - 1, i + 1]]) if (hay[a] && hay[a][b]) veci.push(desv[a][b]);
    const dx = veci.length ? veci.reduce((s, d) => s + d[0], 0) / veci.length : 0, dy = veci.length ? veci.reduce((s, d) => s + d[1], 0) / veci.length : 0;
    const r = ajustar(F, ALIN, (x, y) => { const p = H(x, y); return [p[0] + dx, p[1] + dy]; }, pos[i], pos[j], 1.5);
    suma += r.s; cuenta++;
    if (r.s > 0.6) { const p = H(pos[i], pos[j]); desv[j][i] = [r.x - p[0], r.y - p[1]]; hay[j][i] = true; }
  }
  // donde no hay patrón, o no se vio, el promedio de los que sí (los más cercanos pesan más)
  for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) if (!hay[j][i]) {
    let w = 0.02, sx = 0, sy = 0;                        // con 0.02 tira a "sin corrección" si no hay nada cerca
    for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) if (hay[b][a]) { const q = 1 / ((a - i) ** 2 + (b - j) ** 2) ** 2; w += q; sx += q * desv[b][a][0]; sy += q * desv[b][a][1]; }
    desv[j][i] = [sx / w, sy / w];
  }
  const M = K >= 2 ? malla(H, pos, desv) : H;
  // cada cuadrito: promedio de 5 puntos alrededor de su centro
  const val = new Float32Array(n * n), D = [[0, 0], [0.22, 0.22], [-0.22, 0.22], [0.22, -0.22], [-0.22, -0.22]];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (const [a, b] of D) { const p = M(x + a, y + b); s += punto(F, p[0], p[1]); } val[y * n + x] = s / D.length; }
  return { v, n, pos, val, parecido: suma / Math.max(1, cuenta) };
}
/** Los cuadritos en negro o blanco: contra los de alrededor, quitando lo que la foto borrosa mezcló de los vecinos. */
function bits(Q, nitidez, radio) {
  const { n, val } = Q, N = new Float32Array(n * n), out = new Uint8Array(n * n), en = (x, y) => val[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) N[y * n + x] = en(x, y) + nitidez * (en(x, y) - (en(x - 1, y) + en(x + 1, y) + en(x, y - 1) + en(x, y + 1)) / 4);
  const S = new Float64Array((n + 1) * (n + 1));
  for (let y = 0; y < n; y++) { let s = 0; for (let x = 0; x < n; x++) { s += N[y * n + x]; S[(y + 1) * (n + 1) + x + 1] = S[y * (n + 1) + x + 1] + s; } }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const x0 = Math.max(0, x - radio), x1 = Math.min(n, x + radio + 1), y0 = Math.max(0, y - radio), y1 = Math.min(n, y + radio + 1);
    out[y * n + x] = N[y * n + x] < (S[y1 * (n + 1) + x1] - S[y0 * (n + 1) + x1] - S[y1 * (n + 1) + x0] + S[y0 * (n + 1) + x0]) / ((y1 - y0) * (x1 - x0)) ? 1 : 0;
  }
  return out;
}
/** Dibuja el QR limpio (con ojos, líneas de cuenta y alineaciones perfectos: se sabe cómo son) y lo decodifica jsQR. */
function decodificar(Q, b) {
  const { n, pos } = Q, m = Uint8Array.from(b), pon = (x, y, o) => { if (x >= 0 && y >= 0 && x < n && y < n) m[y * n + x] = o ? 1 : 0; };
  for (let i = 0; i < n; i++) { pon(i, 6, i % 2 === 0); pon(6, i, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (const [x, y, q] of OJO) pon(cx + x, cy + y, q < 0);
  const u = pos.length - 1;
  pos.forEach((cy, j) => pos.forEach((cx, i) => { if (!((i === 0 && j === 0) || (i === u && j === 0) || (i === 0 && j === u))) for (const [x, y, q] of ALIN) pon(cx + x, cy + y, q < 0); }));
  const L = 4, M = 4, W = (n + 2 * M) * L, d = new Uint8ClampedArray(W * W * 4).fill(255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y * n + x]) for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) { const k = (((y + M) * L + j) * W + (x + M) * L + i) * 4; d[k] = d[k + 1] = d[k + 2] = 0; }
  let r = null; try { r = jsQR(d, W, W, { inversionAttempts: 'dontInvert' }); } catch (e) { /* no se pudo */ }
  return r && r.binaryData && r.binaryData.length ? Uint8Array.from(r.binaryData) : null;
}

// ------------------------------------------------------------------ una foto → los QR que traiga
function leerImagen(F, vistos) {
  const halladas = [], ya = vistos || new Set();
  const lado = Math.max(F.W, F.H);
  for (const [radio, afila] of [[Math.round(lado / 90), 0], [Math.round(lado / 45), 0], [Math.round(lado / 90), 4], [Math.round(lado / 90), 7]]) {
    const ojos = buscarOjos(binarizar(afila ? afilar(F, afila) : F, radio), F.W, F.H).sort((a, b) => b.n - a.n).slice(0, 80);
    // tríos en escuadra y de lados parecidos: posibles QR
    const trios = [];
    for (const A of ojos) for (const B of ojos) if (B !== A) for (const C of ojos) if (C !== A && C !== B) {
      const bx = B.x - A.x, by = B.y - A.y, cx = C.x - A.x, cy = C.y - A.y, lb = Math.hypot(bx, by), lc = Math.hypot(cx, cy);
      if (bx * cy - by * cx <= 0 || lb / lc > 1.5 || lc / lb > 1.5) continue;
      const m = (A.m + B.m + C.m) / 3, cos = Math.abs(bx * cx + by * cy) / (lb * lc);
      if (cos > 0.35 || Math.max(A.m, B.m, C.m) > 1.7 * Math.min(A.m, B.m, C.m)) continue;
      const n = (lb + lc) / 2 / m + 7; if (n < 20 || n > 190) continue;
      trios.push({ p: [A, B, C], n, peor: cos + Math.abs(Math.log(lb / lc)) });
    }
    trios.sort((a, b) => a.n - b.n || a.peor - b.peor);       // los chicos primero: los de ojos de dos QR vecinos salen más grandes
    for (const t of trios) {
      if (t.p.some((o) => o.usado)) continue;
      const v0 = Math.round((t.n - 17) / 4), cand = [];
      const margen = Math.max(2, Math.ceil(v0 * 0.16));        // el tamaño del ojo se mide con error de ~10 %
      for (let v = Math.max(2, v0 - margen); v <= Math.min(40, v0 + margen); v++) if (v < 7 || letrero(F, t.p, v) > 0.55) { const q = leerUno(F, t.p, v); if (q && q.parecido > 0.6) cand.push(q); }
      cand.sort((a, b) => b.parecido - a.parecido);
      let datos = null;
      for (const q of cand.slice(0, 2)) {
        for (const [nit, r] of [[0.5, 7], [0, 7], [1, 7], [0.5, 3], [1.5, 5], [0.5, 15]]) if ((datos = decodificar(q, bits(q, nit, r)))) break;
        if (datos) break;
      }
      if (datos) {
        t.p.forEach((o) => { o.usado = true; });
        const k = Buffer.from(datos).toString('latin1');
        if (!ya.has(k)) { ya.add(k); halladas.push(datos); }
      }
    }
    if (completas(halladas)) break;
  }
  return halladas;
}
const completas = (l) => { const j = T.juntar(l); return j.length > 0 && j.every((c) => c.bytes); };

/** Fotos → {corridas: [{sello, gps, acc, meta, app, carpeta}], avisos: [texto]} */
function deFotos(rutas) {
  const partes = [], avisos = [], de = new Map(); let raros = 0;
  for (const r of rutas) {
    let l = [];
    try { l = leerImagen(abrirFoto(r)); } catch (e) { avisos.push(e.message); continue; }
    if (!l.length) avisos.push(`${path.basename(r)}: no encontré ningún QR que se pueda leer.`);
    for (const p of l) { const [c] = T.juntar([p]); if (!c) { raros++; continue; } partes.push(p); if (!de.has(c.id)) de.set(c.id, path.dirname(path.resolve(r))); }
  }
  if (raros) avisos.push(`${raros} QR que no son de Drag Tree.`);
  const corridas = [];
  for (const c of T.juntar(partes)) {
    if (c.formato < 1 || c.formato > T.FORMATO) { avisos.push(`La app de la foto usa el formato ${c.formato} y este lector el ${T.FORMATO}: actualiza el repo.`); continue; }
    if (c.faltan.length) { avisos.push(`Faltan partes de una corrida: no se leyó el QR ${c.faltan.join(', ')} de ${c.n}. Con otra foto donde salga ese, basta.`); continue; }
    if (!c.bytes) { avisos.push('Un QR se leyó mal (no cuadra la suma de verificación): hace falta otra foto.'); continue; }
    corridas.push(aCorrida(T.descomprimir(c.bytes, c.formato), de.get(c.id)));
  }
  return { corridas, avisos };
}
/** Lo que trae el QR, con la misma forma que lo que sale del zip (comun.js). */
function aCorrida({ meta: m, gps, acc, gyr }, carpeta) {
  const meta = { version: 'app ' + m.a, distancia_final: m.D, t_inicio_busqueda: Number.isFinite(m.b) ? m.b : undefined, rollout_ft: m.r, simulada: !!m.d, de_qr: true };
  Object.assign(meta, T.contexto(m));                    // ajustes y condiciones, con sus nombres completos
  if (m.g) meta.usar_acc = false;
  if (m.m) meta.telefono = m.m;
  if (m.e) meta.mensaje = m.e;
  if (m.c) meta.semaforo = m.c;
  if (m.o) meta.boleta_en_app = m.o;
  let app = null;
  if (m.h) {
    const r = { rollout_ft: m.r, trampa_kmh: m.x || 0 };
    [['t_60ft', 'v_60ft'], ['t_101m', 'v_101m'], ['t_201m', 'v_201m'], ['t_305m', 'v_305m'], ['t_1_4mi', 'v_1_4mi']].forEach(([t, v], i) => { const h = m.h[i]; r[t] = (h && h[0]) || 0; r[v] = (h && h[1]) || 0; });
    app = { tipo: 'drag_trim', version: 'app ' + m.a, completo: !m.i, resultados: r };
  }
  return { sello: m.s, carpeta, gps, acc: acc && acc.t.length ? acc : null, gyr: gyr && gyr.t.length ? gyr : null, meta, app, race: m.q || null };
}

function guardar(c, base) {
  const d = path.join(base, c.sello), num = (x) => (Number.isFinite(x) ? String(+x.toFixed(7)) : 'NaN');
  const csv = (cab, cols) => [cab.join(','), ...cols[0].map((_, i) => cols.map((k) => num(k[i])).join(','))].join('\n') + '\n';
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, `drag_raw_gps_${c.sello}.csv`), csv(['t_s', 'lat', 'lon', 'v_mps', 'hacc_m'], [c.gps.t, c.gps.lat, c.gps.lon, c.gps.v, c.gps.hacc]));
  if (c.acc) fs.writeFileSync(path.join(d, `drag_raw_acc_${c.sello}.csv`), csv(['t_s', 'ax', 'ay', 'az'], [c.acc.t, c.acc.ax, c.acc.ay, c.acc.az]));
  if (c.gyr) fs.writeFileSync(path.join(d, `drag_raw_gyro_${c.sello}.csv`), csv(['t_s', 'alpha_dps', 'beta_dps', 'gamma_dps'], [c.gyr.t, c.gyr.a, c.gyr.b, c.gyr.g]));
  fs.writeFileSync(path.join(d, `drag_raw_meta_${c.sello}.json`), JSON.stringify(c.meta));
  if (c.app) fs.writeFileSync(path.join(d, `DRAGPACK_${c.sello}.txt`), `DRAGPACK|${Buffer.from(JSON.stringify(c.app)).toString('base64')}|END\n`);
  if (c.race) fs.writeFileSync(path.join(d, `drag_race_meta_${c.sello}.json`), JSON.stringify(c.race));
  return d;
}

module.exports = { deFotos, abrirFoto, leerImagen, guardar, aCorrida };

if (require.main === module) {
  const a = process.argv.slice(2), k = a.indexOf('--guardar'), base = k >= 0 ? a.splice(k, 2)[1] : null;
  if (!a.length || (k >= 0 && !base)) { console.error('Uso: node leer_qr.js foto.jpg [otra.jpg ...] [--guardar carpeta]'); process.exit(1); }
  const { corridas, avisos } = deFotos(a);
  for (const c of corridas) {
    const r = c.app && c.app.resultados;
    console.log(`Corrida ${c.sello}: ${c.gps.t.length} lecturas de GPS y ${c.acc ? c.acc.t.length : 0} del acelerómetro${c.meta.telefono ? `, ${c.meta.telefono}` : ''}, ${c.meta.version}.` +
      (r ? ` La app dio 60 ft ${r.t_60ft}, 1/8 ${r.t_201m}${r.t_1_4mi ? `, 1/4 ${r.t_1_4mi}` : ''}, trampa ${r.trampa_kmh} km/h.` : ` Sin resultado: ${c.meta.mensaje || ''}`));
    if (base) console.log('Guardada en ' + guardar(c, base));
  }
  for (const x of avisos) console.log('Aviso: ' + x);
  process.exit(corridas.length ? 0 : 2);
}
