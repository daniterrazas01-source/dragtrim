/* consejos.js (qué pasó en la corrida y qué cambiar) en Node: corridas simuladas con un problema cada una, boletas fabricadas
   para el rollout y el largo de la pista, y la corrida real de datos/reales.   node consejos_test.js */
'use strict';
const path = require('path'), SRC = path.join(__dirname, '..', 'app', 'src'), SC = path.join(__dirname, '..', '..', '.claude', 'skills', 'dragtree-datos-reales', 'scripts');
const C = require(path.join(SRC, 'dragcore.js')), K = require(path.join(SC, 'comun.js')), { consejos, texto } = require(path.join(SC, 'consejos.js'));
let fallas = 0; const ok = (c, m) => { if (!c) fallas++; console.log((c ? 'ok    ' : 'FALLA ') + m); };
const corta = (o, t) => { const i = o.t.findIndex((x) => x >= t), r = {}; for (const k in o) r[k] = Array.from(o[k]).slice(i); return r; };

const metaBuena = () => ({ version: 'app 0.8.8', telefono: 'SM-S908E',
  ajustes: { rollout_ft: 1, distancia_final: 402.336, usar_acc: true, v_confirma_kmh: 50, t_confirma_s: 8, unidad: 'kmh', orientacion: 'no' },
  condiciones: { pasada: 1, espera_s: 4, fin: 'meta', segundo_plano: false, pantalla_encendida: true, app_instalada: true, bateria_pct: 80, cargando: false, navegador: 'Chrome 143', clima_temp_c: 24, clima_humedad_pct: 30, clima_presion_hpa: 860, clima_hace_min: 20 } });
// una sesión simulada como la guarda la app: desde poco antes del arranque
function sim(seed) {
  const s = C.simularSesion({ seed, gps_hz: 1, acc_hz: 60, lag_gps: 0.3, giro: true, giro_ruido: 0.3 }), t0 = s.verdad.t_arranque;
  return { t0, gps: corta(s.gps, t0 - 20), acc: corta(s.acc, t0 - 8), gyr: corta(s.gyr, t0 - 8) };
}
// {c, R, cfg, boleta} como lo arma analizar.js; cambia(c) descompone lo que la prueba quiera
function caso(seed, cambia, boleta) {
  const s = sim(seed), c = { sello: '20261225_1200' + String(seed).padStart(2, '0'), gps: s.gps, acc: s.acc, gyr: s.gyr, meta: metaBuena() };
  c.meta.t_inicio_busqueda = s.t0 - 1.5;
  if (cambia) cambia(c, s.t0);
  const cfg = K.cfgDe(c), R = C.procesar(c.gps, c.acc, cfg, c.gyr);
  return { c, R, cfg, boleta: boleta || null };
}
const uno = (x) => consejos(C, [x]);
const hay = (r, re) => r.juntas.cambiar.some((x) => re.test(x.que));
const dice = (r, re) => r.corridas[0].paso.some((p) => re.test(p));
const igual = (r) => r.juntas.cambiar.length === 1 && r.juntas.cambiar[0].que === 'Deja todo igual';
const rolloCambiado = (r) => r.juntas.cambiar.find((x) => /rollout/i.test(x.que));

// ---- una corrida
const limpio = caso(5);
{
  const r = uno(limpio);
  ok(limpio.R.ok && igual(r) && !r.corridas[0].cambiar.length && /Deja todo igual/.test(texto(r)), 'corrida limpia: "Deja todo igual"');
  ok(dice(r, /rollout 1 ft, 1\/4 de milla, acelerómetro sí/) && dice(r, /pasada 1 del día, 24 °C/) && dice(r, /Teléfono .*pantalla inclinada/) && dice(r, /1\.0 lecturas por segundo/), 'dice los ajustes, el clima, cómo iba el teléfono y el GPS');
}
{
  const x = caso(4, (c) => { const s = C.simularSesion({ seed: 4, gps_hz: 1, acc_hz: 60, lag_gps: 0.3, giro: true, giro_ruido: 0.3, incl_salto_deg: 12 }), t0 = s.verdad.t_arranque; c.gps = corta(s.gps, t0 - 20); c.acc = corta(s.acc, t0 - 8); c.gyr = corta(s.gyr, t0 - 8); });
  const r = uno(x), g = r.corridas[0].datos.giro_max_deg;
  ok(g > 10 && hay(r, /Fija mejor el teléfono/), `teléfono que se inclina (${g.toFixed(1)}°): apretar`);
}
{
  const x = caso(5, (c, t0) => { c.gps.v = c.gps.v.map((v, i) => (c.gps.t[i] > t0 + 1.2 && c.gps.t[i] < t0 + 2.8 ? 0.2 : v)); });
  const r = uno(x);
  ok(x.R.ok && r.corridas[0].datos.gps_pegado > 0 && dice(r, /pegado al arrancar/) && igual(r), 'GPS pegado al arrancar: lo cuenta, no pide cambios');
}
{
  const x = caso(5, (c, t0) => { const q = c.gps.t.map((t) => !(t > t0 + 4 && t < t0 + 6)); for (const k in c.gps) c.gps[k] = c.gps[k].filter((_, i) => q[i]); });
  const r = uno(x);
  ok(r.corridas[0].datos.hueco_gps_s > 2.5 && dice(r, /Huecos de GPS/) && hay(r, /parabrisas/), 'hueco de GPS: lo dice y pide vista al cielo');
}
{
  const r = uno(caso(5, (c, t0) => { const q = c.acc.t.map((t) => !(t > t0 + 5 && t < t0 + 5.4)); for (const k in c.acc) c.acc[k] = c.acc[k].filter((_, i) => q[i]); }));
  ok(dice(r, /Huecos del acelerómetro/), 'hueco del acelerómetro: lo dice');
}
{
  const r = uno(caso(5, (c) => { c.meta.ajustes.usar_acc = false; c.meta.usar_acc = false; }));
  ok(dice(r, /acelerómetro no/) && r.juntas.cambiar.some((x) => /Prende el acelerómetro/.test(x.que) && x.seguridad === 'alta') && !hay(r, /giroscopio|movimiento/), 'acelerómetro apagado: prenderlo (seguridad alta)');
}
{
  const r = uno(caso(5, (c) => { Object.assign(c.meta.condiciones, { segundo_plano: true, pantalla_encendida: false, bateria_pct: 12, movimientos_ignorados: 2, v_max_ignorado_kmh: 18 }); }));
  ok(hay(r, /app al frente/) && hay(r, /Carga el teléfono/) && dice(r, /segundo plano/) && dice(r, /ignoró 2 movimiento/), 'segundo plano y batería baja');
}
{
  const r = uno(caso(5, (c) => { c.gyr = null; }));
  ok(hay(r, /permiso de movimiento/), 'sin giroscopio en la 0.8.8: avisa');
  const v = uno(caso(5, (c) => { c.gyr = null; c.meta.version = 'app 0.8.7'; }));
  ok(!hay(v, /permiso de movimiento/), 'sin giroscopio en la 0.8.7: normal');
}
{
  const x = caso(5, (c) => { c.gps.v = c.gps.v.map(() => 0); });
  const r = uno(x);
  ok(!x.R.ok && dice(r, /No salió resultado/) && r.juntas.cambiar.length && !igual(r) && texto(r).length > 0, 'corrida sin resultado: no truena y dice por qué');
}
{
  let r = null, v = null;
  try { r = uno(caso(5, (c, t0) => { c.meta = { t_inicio_busqueda: t0 - 1.5 }; })); const x = caso(5, (c) => { c.meta = {}; }); delete x.cfg; delete x.boleta; v = uno(x); } catch (e) { console.log(e); }
  ok(r && v && igual(r) && dice(r, /rollout 1 ft/) && texto(v).length > 0, 'meta vieja sin ajustes ni condiciones');
}
{
  const a = uno(limpio).corridas[0].datos;
  const x = caso(5, (c) => { c.meta.telefono = 'iPhone'; for (const k of ['ax', 'ay', 'az']) c.acc[k] = c.acc[k].map((q) => -q); });
  const b = uno(x).corridas[0].datos;
  ok(a.postura && a.postura === b.postura && Math.abs(a.inclinacion_pantalla_deg - b.inclinacion_pantalla_deg) < 0.5 && Math.abs(a.rumbo_arriba_deg - b.rumbo_arriba_deg) < 1, `iPhone con los signos volteados: misma postura (${b.postura}, ${b.inclinacion_pantalla_deg.toFixed(0)}°)`);
}
{
  // teléfono de frente, parado y con la pantalla hacia el piloto
  const p = uno({ c: limpio.c, cfg: limpio.cfg, R: Object.assign({}, limpio.R, { ejes: { arriba: [0, 1, 0], adelante: [0, 0, -1] } }) });
  const d = uno({ c: limpio.c, cfg: limpio.cfg, R: Object.assign({}, limpio.R, { ejes: { arriba: [1, 0, 0], adelante: [0, 0, -1] } }) });
  const n = uno({ c: limpio.c, cfg: limpio.cfg, R: Object.assign({}, limpio.R, { ejes: { arriba: [NaN, NaN, NaN], adelante: [NaN, NaN, NaN] } }) });
  ok(dice(p, /Teléfono parado, la pantalla miraba hacia atrás/) && dice(d, /Teléfono de lado, la parte de arriba apuntaba hacia la izquierda/) && dice(n, /No se sabe cómo iba/), 'parado, de lado y sin ejes');
}

// ---- boletas fabricadas: los tiempos que habría dado la pista con un rollout real
const tiempos = (R) => { const t = {}; for (const h of K.HITOS) { const q = R.hitos.find((y) => Math.abs(y.dist_m - h.m) < 0.01); if (q && Number.isFinite(q.t)) t[h.clave] = q.t; } return t; };
const RUIDO = [0.008, -0.006, 0.004, -0.009];
const base = [21, 22, 23, 24].map((s) => caso(s));
function conBoletas(real, corto) {
  return base.map((x, i) => {
    const t = tiempos(C.procesar(x.c.gps, x.c.acc, Object.assign({}, x.cfg, { rollout_ft: real }), x.c.gyr));
    for (const k in t) t[k] += RUIDO[i] - ((corto || {})[k] || 0);
    return Object.assign({}, x, { boleta: { rt: 0.5, t, v: {} } });
  });
}
{
  const r = consejos(C, conBoletas(0.6).slice(0, 1));
  ok(!rolloCambiado(r) && r.juntas.esperar.some((e) => /Rollout: con 1 boleta daría 0\.[567]/.test(e) && /no necesita otra pasada/.test(e)), 'una boleta con el 60 ft corrido: no mueve el rollout, solo espera');
  const dos = consejos(C, conBoletas(0.6).slice(0, 2));
  ok(!rolloCambiado(dos) && dos.juntas.esperar.some((e) => /con 2 boletas/.test(e)), 'dos boletas: todavía no');
}
{
  const xs = conBoletas(0.6), r = consejos(C, xs), m = rolloCambiado(r);
  ok(m && Math.abs(m.rollout_ft - 0.6) < 0.11 && m.seguridad !== 'baja' && /no necesita otra pasada/.test(m.porque), `4 boletas con rollout real 0.6 y la app en 1: recomienda ${m ? m.rollout_ft : 'nada'}`);
  const d = r.corridas[0].datos, t = tiempos(C.procesar(xs[0].c.gps, xs[0].c.acc, Object.assign({}, xs[0].cfg, { rollout_ft: d.rollout_que_cuadra }), xs[0].c.gyr));
  ok(Math.abs(t['60'] - xs[0].boleta.t['60']) < 0.002, `con el rollout que dice (${d.rollout_que_cuadra.toFixed(2)} ft) procesar de nuevo da el 60 ft de la boleta`);
}
{
  const r = consejos(C, conBoletas(1));
  ok(!rolloCambiado(r) && igual(r) && r.juntas.esperar.some((e) => /no alcanza para moverlo/.test(e)), '4 boletas que ya cuadran: no recomienda nada');
  const c = consejos(C, conBoletas(1, { '201': 0.07, '305': 0.095, '402': 0.12 }));
  ok(!rolloCambiado(c) && igual(c) && c.juntas.esperar.some((e) => /El 60 ft cuadra, pero/.test(e) && /crece con la distancia/.test(e) && /tú no muevas nada/.test(e)), 'pista corta con el 60 ft bien: no toca el rollout');
  const f = consejos(C, conBoletas(1.7)), m = rolloCambiado(f);
  ok(m && m.seguridad === 'baja' && /otra cosa/.test(m.porque), 'rollout fuera de 0.4–1.4: seguridad baja y lo dice');
}
{
  const x = conBoletas(1)[0]; x.boleta.t['101'] = 0; x.boleta.t['305'] = 0;
  const y = caso(21, (c) => { c.meta.ajustes.distancia_final = c.meta.distancia_final = 201.168; }, x.boleta), r = uno(y);
  ok(hay(r, /distancia en 1\/4/) && !/1000 ft \+/.test(texto(r)), 'app en 1/8 y boleta de 1/4: lo dice (y los 0.000 de la boleta no cuentan)');
}

{
  // el rollout en 0 no espera boletas: la pista no mide así
  const x = caso(5, (c) => { c.meta.ajustes.rollout_ft = c.meta.rollout_ft = 0; }), m = rolloCambiado(uno(x));
  ok(m && m.rollout_ft === 1 && m.seguridad === 'alta', 'rollout en 0: pide 1 ft aunque no haya boletas');
  const xs = conBoletas(0.6).map((q) => Object.assign({}, q, { c: Object.assign({}, q.c, { meta: Object.assign({}, q.c.meta, { ajustes: Object.assign({}, q.c.meta.ajustes, { rollout_ft: 0 }) }) }) })), n = rolloCambiado(consejos(C, xs));
  ok(n && Math.abs(n.rollout_ft - 0.6) < 0.11, 'rollout en 0 con 4 boletas: mandan las boletas');
  // dos pasadas con distinto rollout: se comparan con el mismo reloj
  const a = caso(21), b = caso(21, (c) => { c.sello = '20261225_130000'; c.meta.ajustes.rollout_ft = c.meta.rollout_ft = 0.5; c.meta.condiciones.pasada = 3; }), r = consejos(C, [a, b]);
  ok(/60 ft [+-]0\.000 .*1\/4 mi [+-]0\.000/.test(r.juntas.comparar[1]) && /rollout 1 → 0\.5 ft/.test(r.juntas.comparar[1]) && /me falta 1/.test(r.juntas.comparar[0]), 'dos pasadas: ' + r.juntas.comparar.join(' '));
}

{
  // la inclinación es cuánto se aparta la vertical: dar vuelta en el soporte (o el carro que cambia de rumbo) no cuenta
  const inc = (o) => { const s = C.simularSesion(Object.assign({ seed: 4242, gps_hz: 1, acc_hz: 60, giro: true, incl_dur_s: 0.3 }, o)); return C.procesar(s.gps, s.acc, { rollout_ft: 1 }, s.gyr).calidad.giro_max_deg; };
  const fijo = inc({}), vuelta = inc({ incl_yaw_deg: 60 }), cabeceo = inc({ incl_salto_deg: 30 });
  ok(fijo < 10 && Math.abs(vuelta - fijo) < 2 && cabeceo > 10, `inclinación: fijo ${fijo.toFixed(1)}°, dando vuelta ${vuelta.toFixed(1)}°, cabeceando ${cabeceo.toFixed(1)}°`);
}

// ---- la corrida real
{
  const cs = K.corridasDe([path.join(__dirname, 'datos', 'reales')]), c = cs[0];
  const cfg = K.cfgDe(c), R = C.procesar(c.gps, c.acc, cfg, c.gyr), r = consejos(C, [{ c, R, cfg, boleta: c.boleta }]);
  ok(c.boleta && c.boleta.t['60'] === 1.606 && R.ok && r.corridas[0].datos.rollout_que_cuadra > 0.4 && r.corridas[0].datos.rollout_que_cuadra < 1.4, 'corrida real: se lee con su boleta y saca un rollout creíble');
  ok(rolloCambiado(r).rollout_ft === 1 && hay(r, /soporte/) && r.juntas.esperar.some((e) => /con 1 boleta/.test(e)) && r.juntas.esperar.some((e) => /no es rollout/.test(e)), 'corrida real: rollout de 0 a 1, el teléfono iba suelto y la pista todavía no se toca');
  console.log('\n' + texto(r));
}
console.log(`\nFALLAS: ${fallas}`); process.exit(fallas ? 1 : 0);
