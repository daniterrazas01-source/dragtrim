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
  const s = C.simularSesion(Object.assign({ lag_gps: 0.3 }, o)), t0 = s.verdad.t_arranque, acc = corta(s.acc, t0 - 8), gyr = s.gyr && corta(s.gyr, t0 - 8);
  if (redondea) for (const k of ['ax', 'ay', 'az']) acc[k] = acc[k].map((x) => Math.round(x * 10) / 10);
  const cfg = Object.assign(C.defaultConfig(), { distancia_final: o.dist || 402.336, rollout_ft: 1, t_inicio_busqueda: t0 - 1.5 });
  return { app: '0.0.0', sello: '20261224_120000', demo: false, cfg, raw: { gps: corta(s.gps, t0 - 20), acc, gyr } };
}
const conResultado = (run) => { const R = C.procesar(run.raw.gps, run.raw.acc && run.raw.acc.t.length ? run.raw.acc : null, run.cfg, run.raw.gyr); return Object.assign(run, { ok: R.ok, mensaje: R.mensaje, hitos: R.hitos, trampa_kmh: R.trampa_kmh, completo: R.completo, calidad: R.calidad }); };

for (const [nombre, o, red] of [['Android 60 Hz (redondea a 0.1)', { gps_hz: 1, acc_hz: 60, seed: 7 }, true], ['iPhone 60 Hz', { gps_hz: 1, acc_hz: 60, seed: 8 }, false],
  ['GPS 10 Hz y acel. 100 Hz', { gps_hz: 10, acc_hz: 100, seed: 9 }, false], ['1/8 de milla', { gps_hz: 1, acc_hz: 60, seed: 10, dist: 201.168 }, true],
  ['con giroscopio, el teléfono se inclina', { gps_hz: 1, acc_hz: 60, seed: 16, giro: true, incl_salto_deg: 12, incl_yaw_deg: 12, vib_corrida: 1.8, giro_ruido: 3 }, true]]) {
  const run = conResultado(corrida(o, red)), b = T.bytesDe(run, 'SM-S928B'), d = T.descomprimir(b), g = run.raw.gps, a = corta(run.raw.acc, d.meta.b - 5.7);   // de más atrás no se guarda: el cálculo no lo usa
  ok(maxDif(g.t, d.gps.t) <= 0.00051 && maxDif(g.v, d.gps.v) <= 0.00051 && maxDif(g.lat, d.gps.lat) <= 5.1e-8 && maxDif(g.lon, d.gps.lon) <= 5.1e-8 && maxDif(g.hacc, d.gps.hacc) <= 0.0051, `${nombre}: el GPS sale igual (${g.t.length} lecturas)`);
  ok(a.t.length === d.acc.t.length && Math.max(...['ax', 'ay', 'az'].map((k) => maxDif(a[k], d.acc[k]))) <= (red ? 1e-9 : 0.0251), `${nombre}: el acelerómetro sale ${red ? 'idéntico' : 'a ±0.025 m/s²'} (${a.t.length} lecturas, ${b.length} bytes)`);
  if (o.giro) {   // redondeado grueso, pero el ángulo (la suma) no se separa nunca más de una centésima de grado o dos
    const w = corta(run.raw.gyr, d.meta.b - 5.7); let e = 0, peor = 0;
    for (const k of ['a', 'b', 'g']) { e = 0; w[k].forEach((x, i) => { e += (x - d.gyr[k][i]) / 60; peor = Math.max(peor, Math.abs(e)); }); }
    ok(d.gyr.t.length === w.t.length && maxDif(w.t, d.gyr.t) <= 0.00051 && peor < 0.04 && run.calidad.giro_max_deg > 3, `${nombre}: el giroscopio sale con el mismo ángulo (±${peor.toFixed(3)}°, ${w.t.length} lecturas)`);
  } else ok(!d.gyr, `${nombre}: sin giroscopio no se inventa`);
  const R = C.procesar(d.gps, d.acc, Object.assign(C.defaultConfig(), { distancia_final: d.meta.D, rollout_ft: d.meta.r, t_inicio_busqueda: d.meta.b }), d.gyr);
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
// los ajustes que usó la app y cómo estaba el teléfono, con sus nombres completos al leerlo
{
  const run = conResultado(corrida({ gps_hz: 1, acc_hz: 60, seed: 18 }, true)), antes = T.bytesDe(run, 'SM-S908E').length;
  Object.assign(run.cfg, { rollout_ft: 0.6, v_confirma: 45 / 3.6, t_confirma: 7 }); run.calidad = Object.assign({}, run.calidad, { mov_ignorados: 2, v_max_ignorado_kmh: 38.4 });
  run.con = { pasada: 3, espera_s: 41.26, fin: 'meta', segundo_plano: false, pantalla_encendida: true, app_instalada: true, angulo_pantalla: 0, bateria_pct: 63, cargando: false, navegador: 'Chrome 143',
    unidad: 'mph', orientacion: 'medir', clima_temp_c: 28.4, clima_humedad_pct: 35, clima_presion_hpa: 851.2, clima_hace_min: 12, otra_cosa: 'no va' };
  const b = T.bytesDe(run, 'SM-S908E'), { ajustes: a, condiciones: c } = T.contexto(T.descomprimir(b).meta);
  ok(a.rollout_ft === 0.6 && a.distancia_final === 402.336 && a.v_confirma_kmh === 45 && a.t_confirma_s === 7 && a.usar_acc === true && a.unidad === 'mph' && a.orientacion === 'medir', 'los ajustes llegan completos: ' + JSON.stringify(a));
  ok(c.pasada === 3 && c.espera_s === 41.3 && c.fin === 'meta' && c.segundo_plano === false && c.pantalla_encendida === true && c.bateria_pct === 63 && c.cargando === false && c.navegador === 'Chrome 143' && c.clima_temp_c === 28.4
    && c.clima_presion_hpa === 851.2 && c.movimientos_ignorados === 2 && c.v_max_ignorado_kmh === 38 && !('otra_cosa' in c) && !('unidad' in c), 'y las condiciones: ' + JSON.stringify(c));
  ok(b.length - antes < 220, `todo eso ocupa ${b.length - antes} bytes más`);
  run.recalculada = 'x'; run.recalculada_app = '0.8.9'; run.cfg.usar_acc = false;
  const d = T.contexto(T.metaDe(run, '')); ok(d.condiciones.recalculada_con === '0.8.9' && d.ajustes.usar_acc === false, 'dice si se recalculó después y si se midió solo con GPS');
  const v = T.contexto({ a: '0.8.7', D: 201.168, r: 1 }); ok(v.ajustes.rollout_ft === 1 && !('v_confirma_kmh' in v.ajustes) && Object.keys(v.condiciones).length === 0, 'los QR de antes, sin eso, no truenan');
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
// los QR de la app 0.8.7 y anteriores (formato 1, sin giroscopio) se siguen leyendo: muestra hecha con aquel programa
{
  const d = T.descomprimir(Uint8Array.from(Buffer.from('Fd94EK38qDG2YxZCKVaCcvAVfR/0dbmmpjRHsSobyTxf+F62pnu5c7NsQSxvvADqyGjM0OtG5X13EXTZfPG/IFeIVJlE0fJBMaG9pyg0xdUktlEEMW5hlU5Goi9X//0dFqlmrxpCblSIPc8GXNro+g5+jCwsOYZ4rR6FybitCDwVY0HJ98L9/AZRxpSfzUCkTMl/3310EYs8M1oCLEKk1tOnMnh9i1qwsdicICivMu3sa8q68MOS0YhodvnZRLH/dlE1LE10PZozFr1WGxxvy2N9X91BFWdav/rlmnm/BgQCI56WPTvsACsjcYQ+2YYjtaav1Zq8spb6OzGCiKFA54Q/dXmqTlmU3y7x4oV839vj0AzYPX63hgT8Vc91ZPmm3k0UJyHEf73/liBkUIqRCAk3lrx5H1MtgbP+qBg1HZ2rbCYDCkrxAZSJG5at6e/cYc8e8fkeFGRe4KACQf4yzENFyB+qKPqfPIhkzQttO7JgAyMP380wkR788hF4GsuKdicjcwp3ZTqK6+PUpjhCVrO3N9dT93UmzwEphfVRWxdk3U3RbfsorCELebrM9IkV0ICucI9+OvpRORTrEwhvFeZGcUoOReMsuaHow7DIIScX4m7Q7NlJjr5JEY3nbMyy1eBzlIHABVOFc9fEWGYM3vu4S3MNZAUQxrfkLUB6SKbltt43tAjKCdkGLCdnTUHkFYdsn69d88RBAd6M7YApqZ7DvgpW+uPFWBWcct4C5DkjAM9pwLKP', 'base64')), 1), suma = (a) => a.reduce((q, x) => q + x, 0).toFixed(3);
  ok(d.meta.a === '0.8.7' && d.gps.t.length === 16 && d.acc.t.length === 150 && suma(d.gps.v) === '289.924' && suma(d.acc.ax) === '-499.300' && suma(d.acc.az) === '1399.000' && !d.gyr, 'QR de la 0.8.7 (formato 1)');
  // giroscopio con horas propias (no llegó junto con el acelerómetro) y con huecos
  const s = C.simularSesion({ seed: 17, giro: true, acc_hz: 60 }), t0 = s.verdad.t_arranque, w = corta(s.gyr, t0 - 3); w.t = w.t.map((x) => x + 0.004); w.b[50] = NaN;
  const r = { app: '0', sello: '1', cfg: { distancia_final: 402.336, rollout_ft: 1, t_inicio_busqueda: t0 - 1 }, ok: false, mensaje: '', raw: { gps: corta(s.gps, t0 - 20), acc: corta(s.acc, t0 - 3), gyr: w } }, e = T.descomprimir(T.bytesDe(r, ''));
  ok(e.gyr.t.length === w.t.length - 1 && Math.abs(e.gyr.t[0] - w.t[0]) < 0.0006 && Math.abs(e.gyr.t[100] - w.t[101]) < 0.0006, 'giroscopio con horas distintas a las del acelerómetro y una lectura vacía');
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