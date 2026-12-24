/* ticket_qr.js (DragTicket) en Node: que la corrida salga del QR igual a como entró y que el resultado sea el mismo.
   Corridas simuladas (iPhone, Android, GPS de 10 Hz, solo GPS, datos raros), repartir y juntar en desorden, partes que
   faltan o vienen dañadas, y que todo lo que se elige quepa de verdad en un QR.   node ticket_qr_test.js */
'use strict';
const path = require('path'), SRC = path.join(__dirname, '..', 'app', 'src');
const T = require(path.join(SRC, 'ticket_qr.js')), C = require(path.join(SRC, 'dragcore.js')), Q = require(path.join(SRC, 'qr.js'));
const matriz = (Q.DragQR || Q).matriz;
let fallas = 0; const ok = (c, m) => { if (!c) fallas++; console.log((c ? 'ok    ' : 'FALLA ') + m); };
const maxDif = (a, b) => Math.max(0, ...a.map((v, i) => (Number.isFinite(v) || Number.isFinite(b[i]) ? Math.abs(v - b[i]) : 0)));   // NaN contra número = NaN: falla
const corta = (o, t) => { const i = o.t.findIndex((x) => x >= t), r = {}; for (const k in o) r[k] = Array.from(o[k]).slice(i); return r; };

function corrida(o, redondea) {
  const s = C.simularSesion(Object.assign({ lag_gps: 0.3 }, o)), t0 = s.verdad.t_arranque, acc = corta(s.acc, t0 - 8);
  if (redondea) for (const k of ['ax', 'ay', 'az']) acc[k] = acc[k].map((x) => Math.round(x * 10) / 10);
  const cfg = Object.assign(C.defaultConfig(), { distancia_final: o.dist || 402.336, rollout_ft: 1, t_inicio_busqueda: t0 - 1.5 });
  return { app: '0.0.0', sello: '20261224_120000', demo: false, cfg, raw: { gps: corta(s.gps, t0 - 20), acc } };
}
const conResultado = (run) => { const R = C.procesar(run.raw.gps, run.raw.acc && run.raw.acc.t.length ? run.raw.acc : null, run.cfg); return Object.assign(run, { ok: R.ok, mensaje: R.mensaje, hitos: R.hitos, trampa_kmh: R.trampa_kmh, completo: R.completo }); };

for (const [nombre, o, red] of [['Android 60 Hz (redondea a 0.1)', { gps_hz: 1, acc_hz: 60, seed: 7 }, true], ['iPhone 60 Hz', { gps_hz: 1, acc_hz: 60, seed: 8 }, false],
  ['GPS 10 Hz y acel. 100 Hz', { gps_hz: 10, acc_hz: 100, seed: 9 }, false], ['1/8 de milla', { gps_hz: 1, acc_hz: 60, seed: 10, dist: 201.168 }, true]]) {
  const run = conResultado(corrida(o, red)), b = T.bytesDe(run, 'SM-S928B'), d = T.descomprimir(b), g = run.raw.gps, a = run.raw.acc;
  ok(maxDif(g.t, d.gps.t) <= 0.00051 && maxDif(g.v, d.gps.v) <= 0.00051 && maxDif(g.lat, d.gps.lat) <= 5.1e-8 && maxDif(g.lon, d.gps.lon) <= 5.1e-8 && maxDif(g.hacc, d.gps.hacc) <= 0.0051, `${nombre}: el GPS sale igual (${g.t.length} lecturas)`);
  ok(a.t.length === d.acc.t.length && Math.max(...['ax', 'ay', 'az'].map((k) => maxDif(a[k], d.acc[k]))) <= (red ? 1e-9 : 0.0251), `${nombre}: el acelerómetro sale ${red ? 'idéntico' : 'a ±0.025 m/s²'} (${a.t.length} lecturas, ${b.length} bytes)`);
  const R = C.procesar(d.gps, d.acc, Object.assign(C.defaultConfig(), { distancia_final: d.meta.D, rollout_ft: d.meta.r, t_inicio_busqueda: d.meta.b }));
  ok(run.ok && R.ok && maxDif(run.hitos.map((h) => h.t), R.hitos.map((h) => h.t)) < 0.0015, `${nombre}: recalculada desde el QR da los mismos tiempos (dif. máx. ${(1000 * maxDif(run.hitos.map((h) => h.t), R.hitos.map((h) => h.t))).toFixed(2)} ms)`);
}

// lo que acompaña a la corrida
{
  const run = conResultado(corrida({ gps_hz: 1, acc_hz: 60, seed: 11 }, true));
  run.race = { v: 1, id: 'x', ronda: 2, carril: 'izq', arbol: 'pro', prog: { tVerde: 5 }, propio: { rt: 0.4123456 }, rival: null, ganador: { x: 1 } };
  run.boleta = { rt: 0.622, t60: 2.65 }; run.cam = { rt: { ok: true, rt_boleta: 0.5123456, tipo: 'pro', roja: false } };
  const m = T.descomprimir(T.bytesDe(run, '')).meta;
  ok(m.a === '0.0.0' && m.s === run.sello && m.h.length === run.hitos.length && !('m' in m), 'versión, sello y tiempos; sin modelo de teléfono si no se sabe');
  ok(m.q.carril === 'izq' && m.q.propio.rt === 0.412 && !('prog' in m.q) && m.o.rt === 0.622 && m.c.rt_boleta === 0.512, 'Race 1 vs 1, boleta oficial apuntada y reacción de la cámara');
}
// corridas que salieron mal
{
  const run = conResultado(corrida({ gps_hz: 1, acc_hz: 60, seed: 12 }, true)); run.raw.acc = { t: [], ax: [], ay: [], az: [] };
  let d = T.descomprimir(T.bytesDe(run, '')); ok((!d.acc || !d.acc.t.length) && d.gps.t.length === run.raw.gps.t.length, 'sin acelerómetro (solo GPS)');
  const raro = { app: '0', sello: '1', cfg: { distancia_final: 402.336, rollout_ft: 1, t_inicio_busqueda: -Infinity }, ok: false, mensaje: 'No se detectó el arranque', avisos: [],
    raw: { gps: { t: [1, 2, 3, 63], lat: [NaN, 20, 20.5, -33.4], lon: [NaN, -100, -100, 151.2], v: [NaN, 0, NaN, 88], hacc: [NaN, 5, 1200.5, 3] }, acc: { t: [1, 1.016, 1.5, 9], ax: [0, NaN, 300, -300], ay: [0, 0, 0, 0], az: [9.8, 9.8, 9.8, 9.8] } } };
  d = T.descomprimir(T.bytesDe(raro, ''));
  const igual = (x, y, e) => x.every((v, i) => (Number.isNaN(v) ? !Number.isFinite(y[i]) : Math.abs(v - y[i]) <= e));
  ok(d.meta.e === raro.mensaje && d.meta.b === null && igual(raro.raw.gps.v, d.gps.v, 0.001) && igual(raro.raw.gps.lat, d.gps.lat, 1e-7) && d.acc.ax.join() === '0,300,-300' && d.acc.t.join() === '1,1.5,9', 'sin resultado, con huecos, brincos y números enormes (la lectura vacía se quita)');
  {
    const h = conResultado(corrida({ gps_hz: 1, acc_hz: 60, seed: 15 }, true)); for (let i = 40; i < h.raw.acc.t.length; i += 97) h.raw.acc.ay[i] = NaN;
    conResultado(h); d = T.descomprimir(T.bytesDe(h, '')); const R = C.procesar(d.gps, d.acc, h.cfg), m = maxDif(h.hitos.map((x) => x.t), R.hitos.map((x) => x.t));
    ok(m < 0.0015, `con lecturas vacías del acelerómetro el cálculo tampoco cambia (${(1000 * m).toFixed(2)} ms)`);
  }
  raro.raw = { gps: { t: [], lat: [], lon: [], v: [], hacc: [] }, acc: { t: [], ax: [], ay: [], az: [] } };
  ok(T.descomprimir(T.bytesDe(raro, '')).gps.t.length === 0, 'corrida vacía');
}
// repartir y juntar
{
  const b = T.bytesDe(conResultado(corrida({ gps_hz: 1, acc_hz: 60, seed: 13 }, true)), ''), otra = T.bytesDe(conResultado(corrida({ gps_hz: 1, acc_hz: 60, seed: 14 }, true)), '');
  const p = T.partir(b, 5), o = T.partir(otra, 2), igual = (x) => x && Buffer.compare(Buffer.from(x), Buffer.from(b)) === 0;
  ok(igual(T.juntar([p[3], p[0], p[4], p[0], p[2], p[1]])[0].bytes), 'en desorden y con uno repetido');
  const f = T.juntar([p[0], p[2], p[4]])[0]; ok(!f.bytes && f.faltan.join() === '2,4' && f.n === 5, 'dice cuáles faltan');
  const dos = T.juntar([o[1], p[0], o[0], Uint8Array.from([68, 84, 49, 111, 1, 2, 3, 4, 5, 6, 7, 8]), p[1], p[2], p[3], p[4], new Uint8Array(0)]);
  ok(dos.length === 2 && dos.every((c) => c.bytes), 'dos corridas revueltas, y un QR de otra cosa no estorba');
  const q = T.partir(b, 3), mezcla = T.juntar([q[0], q[1], ...p]); ok(mezcla.length === 1 && igual(mezcla[0].bytes), 'una foto parado y otra acostado (repartida distinto) no se mezclan');
  const m2 = T.juntar([p[0], q[0], q[1]]); ok(m2.length === 1 && m2[0].n === 3 && m2[0].faltan.join() === '3', 'si ninguna está completa, avisa de la que menos le falta');
  const mal = p.map((x) => Uint8Array.from(x)); mal[2][40] ^= 4; ok(T.juntar(mal)[0].bytes === null, 'un dato cambiado se nota');
  for (const n of [1, 2, 7, 40, 96]) if (!igual(T.juntar(T.partir(b, n))[0].bytes)) ok(false, `partir en ${n}`);
  ok(true, 'partir en 1, 2, 7, 40 y 96');
}
// lo que se elige cabe de verdad, y con cuadritos que una foto alcanza a ver
{
  let mal = 0, sin = 0;
  for (const [w, h] of [[332, 700], [365, 760], [332, 640], [292, 470], [730, 320]]) for (const bytes of [300, 1500, 3700, 5000, 9000, 16000]) {
    let A = null; for (let k = 1; k <= 6 && !A; k++) A = T.elegir(bytes, w, h, k);
    if (!A) { sin++; continue; }
    const p = T.partir(new Uint8Array(bytes).map((_, i) => (i * 7919) >> 3), A.n), M = matriz(p[A.n - 1], A.ecc);
    if (M.version > A.version || A.modulo < 1.6 || A.lado * A.col > w || (A.lado + 18) * A.ren > h) { mal++; console.log(w, h, bytes, A, M.version); }
  }
  ok(mal === 0 && sin === 0, 'en cinco pantallas y seis tamaños de corrida, los QR caben y se alcanzan a ver');
}
console.log(`\nFALLAS: ${fallas}`); process.exit(fallas ? 1 : 0);