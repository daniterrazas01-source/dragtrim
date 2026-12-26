/* consejos.js — Qué pasó en una corrida (o en varias) y qué cambiar para la siguiente pasada, solo cuando los datos lo sostienen.
 *
 *   const { consejos, texto } = require('./consejos.js');
 *   const r = consejos(C, corridas);    // C = dragcore; corridas = [{ c, R, cfg, boleta }] en orden
 *   console.log(texto(r));
 *
 * r.corridas[i] = { sello, paso, cambiar, datos }; r.juntas.cambiar es lo que se hace para la SIGUIENTE pasada (lo de la última
 * corrida y el rollout de todas las boletas juntas); r.juntas.esperar es lo que todavía no se toca; r.juntas.comparar, cada
 * pasada contra la anterior. Sin dependencias. */
'use strict';
const K = require('./comun.js');
const { isFin, PIE } = K;

// ------------------------------------------------------------------ umbrales
const ERR_60_S = 0.02;          // error propio de la medición en el 60 ft (s)
const ROLL_MIN_BOLETAS = 3;     // con menos boletas el rollout no se mueve
const ROLL_ERRORES = 2;         // la diferencia debe pasar de tantos errores estándar
const ROLL_DIF_MIN_FT = 0.1;    // y de tantos pies (la app va de 0.1 en 0.1)
const ROLL_CASI_CERO_FT = 0.3;  // con menos que esto el reloj corre desde el primer movimiento, no como el de la pista
const ROLL_RAZONABLE = [0.4, 1.4];   // fuera de aquí probablemente no es rollout
const LEJOS_S = 0.05;           // lo que se debe separar el 1/8 o el 1/4 (ya sin rollout) para avisar
const CUADRA_60_S = 0.03;       // el 60 ft "cuadra" si difiere menos que esto
const GIRO_APRIETA_DEG = 5;     // el teléfono se movió en su soporte
const GIRO_MUCHO_DEG = 12;      // se movió mucho
const VIB_REPOSO = 0.35;        // m/s² de vibración antes de salir
const HACC_M = 8;               // precisión del GPS peor que esto es mala
const HUECO_GPS_VECES = 1.6;    // un hueco de GPS es más de tantas veces lo normal
const HUECO_ACC_S = 0.1;        // un hueco del acelerómetro dura más que esto
const PEGADO_DESDE_S = 1.2;     // desde estos s del primer movimiento el GPS ya debe marcar velocidad
const PEGADO_HASTA_S = 5;       // y hasta aquí se revisa si se quedó pegado
const PEGADO_V = 1.0;           // m/s: "casi en cero"
const BATERIA_BAJA = 20;        // %
const ACOSTADO_DEG = 30;        // inclinación de la pantalla menor a esto: acostado
const CON_GIRO_DESDE = [0, 8, 8];    // desde esta versión la app guarda el giroscopio
const OCTAVO_M = 201.168, CUARTO_M = 402.336;

// ------------------------------------------------------------------ utilidades
const mediana = (a) => { const s = a.filter(isFin).sort((x, y) => x - y), m = s.length >> 1; return !s.length ? NaN : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const desv = (a) => { if (a.length < 2) return 0; const mu = a.reduce((q, x) => q + x, 0) / a.length; return Math.sqrt(a.reduce((q, x) => q + (x - mu) ** 2, 0) / (a.length - 1)); };
const sg = (x, n = 3) => (x >= 0 ? '+' : '') + x.toFixed(n);
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const n = Math.hypot(...a); return n > 0 ? a.map((x) => x / n) : null; };
const plano = (a, up) => a.map((x, i) => x - punto(a, up) * up[i]);   // lo horizontal de un vector
const nombreDist = (D) => (Math.abs(D - CUARTO_M) < 1 ? '1/4 de milla' : Math.abs(D - OCTAVO_M) < 1 ? '1/8 de milla' : `${D.toFixed(0)} m`);
const cambio = (que, porque, seguridad) => ({ que, porque, seguridad });

function esIphone(meta) {
  if (meta.telefono) return /^iP(hone|ad|od)/i.test(meta.telefono);
  return /^(Safari|CriOS)/.test((meta.condiciones || {}).navegador || '');    // el zip no trae el modelo del teléfono
}
function desdeVersion(version, v) {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(version || '');
  if (!m) return false;
  for (let i = 0; i < 3; i++) if (Number(m[i + 1]) !== v[i]) return Number(m[i + 1]) > v[i];
  return true;
}
// Solo los tiempos que la pista sí midió (las que no, salen en 0.000)
function limpiaBoleta(b) {
  if (!b) return null;
  const t = {};
  for (const h of K.HITOS) if (b.t && isFin(b.t[h.clave]) && b.t[h.clave] > 0) t[h.clave] = b.t[h.clave];
  return Object.assign({}, b, { t });
}
// Los ajustes que usó la app (lo guardado en la corrida manda sobre lo que se haya forzado al recalcular)
function ajustesDe(C, c, cfg) {
  const meta = c.meta || {}, a = meta.ajustes || {}, def = Object.assign(C.defaultConfig(), cfg || {});
  const primero = (...v) => v.find((x) => isFin(x));
  return {
    rollout_ft: primero(a.rollout_ft, meta.rollout_ft, def.rollout_ft),
    distancia_final: primero(a.distancia_final, meta.distancia_final, def.distancia_final),
    usar_acc: a.usar_acc === false || meta.usar_acc === false ? false : a.usar_acc === true ? true : def.usar_acc !== false,
    v_confirma_kmh: primero(a.v_confirma_kmh, def.v_confirma * 3.6),
    t_confirma_s: primero(a.t_confirma_s, def.t_confirma),
  };
}

// ------------------------------------------------------------------ cómo iba el teléfono
/** ejes de dragcore (x derecha de la pantalla, y arriba del teléfono, z sale de la pantalla) dichos en palabras. */
function postura(R, meta) {
  const e = R && R.ejes;
  if (!e || !e.arriba || !e.adelante || ![...e.arriba, ...e.adelante].every(isFin)) return null;
  const signo = esIphone(meta) ? -1 : 1;      // iPhone entrega la gravedad (y todo) con el signo al revés
  const up = unit(e.arriba.map((x) => x * signo)), fr = up && unit(plano(e.adelante.map((x) => x * signo), up));
  if (!fr) return null;
  const der = [fr[1] * up[2] - fr[2] * up[1], fr[2] * up[0] - fr[0] * up[2], fr[0] * up[1] - fr[1] * up[0]];
  const hacia = (v) => {
    const h = plano(v, up);
    if (Math.hypot(...h) < 0.3) return null;
    const g = Math.atan2(punto(h, der), punto(h, fr)) * 180 / Math.PI;
    return { g, txt: Math.abs(g) <= 45 ? 'hacia adelante' : Math.abs(g) >= 135 ? 'hacia atrás (hacia ti)' : g > 0 ? 'hacia la derecha' : 'hacia la izquierda' };
  };
  const incl = Math.acos(Math.min(1, Math.abs(up[2]))) * 180 / Math.PI;
  const arriba = hacia([0, 1, 0]), mira = hacia([0, 0, 1]);
  let como, detalle;
  if (incl < ACOSTADO_DEG) {
    como = up[2] > 0 ? 'acostado boca arriba' : 'acostado boca abajo';
    detalle = arriba ? `la parte de arriba apuntaba ${arriba.txt}` : '';
  } else if (Math.abs(up[1]) >= Math.abs(up[0])) {
    como = up[1] > 0 ? 'parado' : 'parado de cabeza';
    detalle = mira ? `la pantalla miraba ${mira.txt}` : '';
  } else {
    como = 'de lado';
    detalle = [arriba && `la parte de arriba apuntaba ${arriba.txt}`, mira && `la pantalla miraba ${mira.txt}`].filter(Boolean).join(' y ');
  }
  return { como, incl, rumbo_arriba: arriba ? arriba.g : NaN,
    frase: `Teléfono ${como}${detalle ? `, ${detalle}` : ''}; pantalla inclinada ${incl.toFixed(0)}° (0 = plano, 90 = vertical).` };
}

// ------------------------------------------------------------------ sensores
function gpsPegado(g, t0, tFin) {
  let ceros = 0, repetidas = 0;
  for (let i = 1; i < g.t.length; i++) {
    if (!(g.t[i] > t0 + PEGADO_DESDE_S && g.t[i] <= Math.min(t0 + PEGADO_HASTA_S, tFin))) continue;
    if (g.v[i] < PEGADO_V) ceros++;
    else if (g.v[i] === g.v[i - 1]) repetidas++;
  }
  return { ceros, repetidas, n: ceros + repetidas };
}
function huecos(t, desde, hasta, limite) {
  let n = 0, peor = 0;
  for (let i = 1; i < t.length; i++) {
    const d = t[i] - t[i - 1];
    if (d > limite && t[i] > desde && t[i - 1] < hasta) { n++; peor = Math.max(peor, d); }
  }
  return { n, peor };
}
// Sacudida rápida del acelerómetro (sin el empujón del auto): lo que se aparta de su promedio de 0.25 s
function sacudida(a, desde, hasta) {
  let s = 0, n = 0, i0 = 0, i1 = 0;
  const sum = [0, 0, 0], ejes = [a.ax, a.ay, a.az], ok = (i) => ejes.every((e) => isFin(e[i]));
  let m = 0;
  for (let i = 0; i < a.t.length; i++) {
    while (i1 < a.t.length && a.t[i1] <= a.t[i] + 0.125) { if (ok(i1)) { for (let k = 0; k < 3; k++) sum[k] += ejes[k][i1]; m++; } i1++; }
    while (a.t[i0] < a.t[i] - 0.125) { if (ok(i0)) { for (let k = 0; k < 3; k++) sum[k] -= ejes[k][i0]; m--; } i0++; }
    if (a.t[i] >= desde && a.t[i] <= hasta && ok(i) && m > 2) { for (let k = 0; k < 3; k++) s += (ejes[k][i] - sum[k] / m) ** 2; n++; }
  }
  return n > 10 ? Math.sqrt(s / n) : NaN;
}
// Cuánto se inclinó el teléfono hasta la meta (lo de después, p. ej. agarrarlo para pararlo, no cuenta)
function giroEnCorrida(C, c, R, cfg) {
  const todo = R.calidad.giro_max_deg;
  if (!(todo > GIRO_APRIETA_DEG) || !c.acc || !c.gyr) return todo;
  const corta = (o) => { const n = o.t.findIndex((x) => x > R.tFin + 0.3), r = {}; for (const k in o) r[k] = n < 0 ? o[k] : o[k].slice(0, n); return r; };
  const R2 = C.procesar(c.gps, corta(c.acc), cfg, corta(c.gyr));
  return R2.ok && isFin(R2.calidad.giro_max_deg) ? R2.calidad.giro_max_deg : todo;
}

// ------------------------------------------------------------------ rollout
/** Rollout (0 a 2 ft) con el que el 60 ft de esta corrida queda igual a la boleta, y su margen por el error de la medición.
 *  El rollout solo cambia desde dónde corre el cronómetro (tRo en dragcore): con R.t y R.d es lo mismo que procesar de nuevo. */
function rolloutQueCuadra(C, R, t60b) {
  const t60 = C.cruce(R.t, R.d, 18.288);
  const da = (ft) => t60 - (ft > 0 ? C.cruce(R.t, R.d, ft * PIE) : R.t0);
  let ft = 2, fuera = 'más de 2 ft';
  for (let i = 0, antes = NaN; i <= 40; i++) {
    const x = i * 0.05, y = da(x);
    if (y <= t60b) {
      if (i === 0) { ft = 0; fuera = y < t60b - 1e-6 ? 'menos de 0 ft' : ''; }
      else { ft = x - 0.05 + 0.05 * (antes - t60b) / (antes - y); fuera = ''; }
      break;
    }
    antes = y;
  }
  const m = Math.min(1.75, Math.max(0.25, ft)), sens = (da(m - 0.25) - da(m + 0.25)) / 0.5;   // s por pie
  return isFin(t60) && sens > 0 ? { ft, fuera, margen: ERR_60_S / sens } : null;
}

// ------------------------------------------------------------------ una corrida
function una(C, x) {
  const { c, R, cfg } = x, meta = c.meta || {}, con = meta.condiciones || {}, boleta = limpiaBoleta(x.boleta);
  const paso = [], cambiar = [], aj = ajustesDe(C, c, cfg), g = c.gps, ok = !!(R && R.ok);
  const q = ok ? R.calidad : {}, datos = { ok, rollout_ft: aj.rollout_ft, distancia_final: aj.distancia_final, usar_acc: aj.usar_acc };
  const hayAcc = !!(c.acc && c.acc.t.length >= 20), iphone = esIphone(meta);

  paso.push(`Ajustes: rollout ${aj.rollout_ft} ft, ${nombreDist(aj.distancia_final)}, acelerómetro ${aj.usar_acc ? 'sí' : 'no'}, arranque válido al llegar a ${Math.round(aj.v_confirma_kmh)} km/h en menos de ${aj.t_confirma_s} s.`);
  if (con.recalculada_con) paso.push('Ojo: la app ya había recalculado esta corrida; los ajustes son los del recálculo, no necesariamente los de la pista.');
  const dia = [];
  if (isFin(con.pasada)) dia.push(`pasada ${con.pasada} del día`);
  if (isFin(con.clima_temp_c)) dia.push(`${con.clima_temp_c} °C`);
  if (isFin(con.clima_humedad_pct)) dia.push(`${con.clima_humedad_pct} % de humedad`);
  if (isFin(con.clima_presion_hpa)) dia.push(`${con.clima_presion_hpa} hPa`);
  if (dia.length) paso.push(`Condiciones: ${dia.join(', ')}${isFin(con.clima_hace_min) ? ` (clima tomado ${Math.round(con.clima_hace_min)} min antes)` : ''}.`);

  if (!ok) paso.push(`No salió resultado: ${(R && R.mensaje) || meta.mensaje || 'sin motivo'}`);
  else {
    const med = K.medir(C, R), dif = K.diferencias(med, boleta);
    datos.t = med.t; datos.dif = dif; datos.metodo = q.metodo;
    const ts = K.HITOS.filter((h) => isFin(med.t[h.clave])).map((h) => `${h.nombre} ${med.t[h.clave].toFixed(3)}`);
    if (ts.length) paso.push(`Tiempos: ${ts.join(' · ')} s (${q.metodo}).`);
    const ds = K.HITOS.filter((h) => isFin(dif[h.clave])).map((h) => `${h.nombre} ${sg(dif[h.clave])}`);
    if (ds.length) paso.push(`Contra la boleta (app − boleta, s): ${ds.join(' · ')}.`);
  }

  // cómo iba el teléfono y cuánto se movió
  const pos = ok ? postura(R, meta) : null, giro = ok ? giroEnCorrida(C, c, R, cfg) : NaN;
  if (pos) { paso.push(pos.frase); datos.postura = pos.como; datos.inclinacion_pantalla_deg = pos.incl; datos.rumbo_arriba_deg = pos.rumbo_arriba; }
  else if (ok) paso.push('No se sabe cómo iba puesto el teléfono (sin acelerómetro en el cálculo).');
  datos.giro_max_deg = giro;
  if (isFin(giro)) paso.push(`En el soporte se inclinó hasta ${giro.toFixed(0)}°${giro > GIRO_APRIETA_DEG ? ' (la app lo corrige con el giroscopio)' : ''}.`);
  else if (ok) paso.push('No se sabe si el teléfono se movió en el soporte (sin giroscopio útil).');

  // GPS y huecos
  const pasos = []; for (let i = 1; i < g.t.length; i++) pasos.push(g.t[i] - g.t[i - 1]);
  const normal = mediana(pasos), hz = ok ? q.gps_hz : 1 / normal, hacc = ok ? q.hacc_mediana_m : mediana(g.hacc || []);
  datos.gps_hz = hz; datos.hacc_m = hacc;
  if (isFin(hz)) paso.push(`GPS: ${hz.toFixed(1)} lecturas por segundo${isFin(hacc) ? `, precisión ±${hacc.toFixed(0)} m` : ''}.`);
  const desde = ok ? R.t0 : -Infinity, hasta = ok ? R.tFin : Infinity;
  if (ok) {
    const p = gpsPegado(g, R.t0, R.tFin); datos.gps_pegado = p.n;
    if (p.n) paso.push(`El GPS se quedó pegado al arrancar (${p.ceros} lecturas casi en cero y ${p.repetidas} repetidas); la app lo compensa con el acelerómetro.`);
  }
  const hg = huecos(g.t, desde, hasta, HUECO_GPS_VECES * normal);
  datos.hueco_gps_s = hg.peor;
  if (hg.n) paso.push(`Huecos de GPS durante la corrida: ${hg.n}, el mayor de ${hg.peor.toFixed(1)} s.`);
  if (hayAcc) {
    const ha = huecos(c.acc.t, ok ? R.t0 - 1 : -Infinity, hasta, HUECO_ACC_S);
    datos.hueco_acc_s = ha.peor;
    if (ha.n) paso.push(`Huecos del acelerómetro durante la corrida: ${ha.n}, el mayor de ${ha.peor.toFixed(2)} s.`);
  }
  if (con.fin === 'sin GPS') paso.push('La corrida se cortó porque el GPS dejó de llegar.');
  else if (con.fin === 'manual') paso.push('La corrida se terminó a mano.');
  else if (con.fin === 'tiempo') paso.push('La corrida se cortó por tiempo.');

  // vibración
  datos.vib_reposo = q.ruido_reposo;
  if (isFin(q.ruido_reposo)) {
    const quieto = sacudida(c.acc, R.t0 - 3, R.t0 - 0.5), marcha = sacudida(c.acc, R.t0 + 1, R.tFin), veces = marcha / quieto;
    datos.vib_marcha_veces = veces;
    paso.push(`Vibración antes de salir: ${q.ruido_reposo.toFixed(2)} m/s²${isFin(veces) ? `; en marcha, ${veces.toFixed(1)} veces la de antes de salir` : ''}.`);
  }

  // teléfono y app
  if (con.segundo_plano) paso.push('La app se fue a segundo plano (otra app o pantalla apagada) durante la sesión.');
  if (con.pantalla_encendida === false) paso.push('La app no tenía tomado el control para mantener la pantalla encendida.');
  const bateriaBaja = isFin(con.bateria_pct) && con.bateria_pct < BATERIA_BAJA;
  if (bateriaBaja) paso.push(`Batería baja: ${con.bateria_pct} %${con.cargando ? ' (cargando)' : ''}.`);
  const nIgn = isFin(con.movimientos_ignorados) ? con.movimientos_ignorados : q.mov_ignorados;
  const vIgn = isFin(con.v_max_ignorado_kmh) ? con.v_max_ignorado_kmh : q.v_max_ignorado_kmh;
  if (nIgn > 0) paso.push(`Antes de la salida la app ignoró ${nIgn} movimiento(s)${vIgn > 0 ? ` (hasta ${Math.round(vIgn)} km/h)` : ''}; no afectan.`);
  if (ok && R.avisos && R.avisos.length) paso.push(`La app avisó: ${R.avisos.join(' / ')}`);

  // ---- qué cambiar
  if (!aj.usar_acc) cambiar.push(cambio('Prende el acelerómetro en Ajustes', 'esta corrida se midió solo con GPS (~1 lectura por segundo)', 'alta'));
  else if (!hayAcc) cambiar.push(cambio('Da permiso de sensores de movimiento al navegador', 'no llegó ninguna lectura útil del acelerómetro', 'alta'));
  else if (!c.gyr && desdeVersion(meta.version, CON_GIRO_DESDE)) cambiar.push(cambio('Revisa el permiso de movimiento y orientación del navegador', 'no llegó el giroscopio: si el teléfono se inclina, no se puede corregir', 'media'));
  if (giro > GIRO_APRIETA_DEG) cambiar.push(cambio('Fija mejor el teléfono: en un soporte firme y apretado, no suelto', `se inclinó ${giro.toFixed(1)}° durante la corrida (tope ${GIRO_APRIETA_DEG}°)`, giro > GIRO_MUCHO_DEG ? 'alta' : 'media'));
  if (q.ruido_reposo > VIB_REPOSO) cambiar.push(cambio('Usa un apoyo más rígido para el teléfono', `vibraba ${q.ruido_reposo.toFixed(2)} m/s² antes de salir (tope ${VIB_REPOSO})`, 'media'));
  const malGps = [];
  if (hacc > HACC_M) malGps.push(`precisión de ±${hacc.toFixed(0)} m`);
  if (hg.n) malGps.push(`hueco de ${hg.peor.toFixed(1)} s sin lecturas`);
  if (con.fin === 'sin GPS') malGps.push('el GPS dejó de llegar');
  if (malGps.length) cambiar.push(cambio('Pon el teléfono más cerca del parabrisas, con vista al cielo', `GPS: ${malGps.join(', ')}`, 'media'));
  if (con.vel_de_posicion) {
    const chrome = /^(Chrome|CriOS)/.test(con.navegador || '');
    cambiar.push(cambio(chrome || iphone ? 'Revisa que el navegador tenga prendida la ubicación precisa' : 'Usa Chrome como navegador',
      `${con.navegador || 'el navegador'} no dio la velocidad del GPS y hubo que sacarla de la posición`, 'media'));
  }
  if (con.segundo_plano) cambiar.push(cambio('Deja la app al frente y la pantalla encendida durante toda la pasada', 'se fue a segundo plano', 'alta'));
  else if (con.pantalla_encendida === false) cambiar.push(cambio('Revisa que la pantalla no se apague (quita el ahorro de batería)', 'la app no logró mantener la pantalla encendida', 'media'));
  if (bateriaBaja && !con.cargando) cambiar.push(cambio('Carga el teléfono', `tenía ${con.bateria_pct} % de batería y no estaba cargando`, 'media'));
  if (boleta) {
    if (boleta.t['402'] && aj.distancia_final < 300) cambiar.push(cambio('Pon la distancia en 1/4 de milla', `la app estaba en ${nombreDist(aj.distancia_final)} y la boleta trae el 1/4`, 'alta'));
    else if (boleta.t['201'] && !boleta.t['305'] && !boleta.t['402'] && aj.distancia_final > 300) cambiar.push(cambio('Pon la distancia en 1/8 de milla', `la app estaba en ${nombreDist(aj.distancia_final)} y la boleta llega al 1/8`, 'media'));
  }
  if (!ok && !cambiar.length) cambiar.push(cambio('Toca "Armar medición" con el auto detenido y no toques el teléfono hasta que la app termine sola', (R && R.mensaje) || meta.mensaje || 'no salió resultado', 'media'));

  // para el rollout: solo boletas con 60 ft y corridas medidas con acelerómetro
  let rollo = null;
  if (ok && boleta && boleta.t['60'] && q.metodo !== 'Solo GPS') {
    rollo = rolloutQueCuadra(C, R, boleta.t['60']);
    if (rollo) { datos.rollout_que_cuadra = rollo.ft; datos.rollout_margen = rollo.margen; }
  }
  return { sello: c.sello, R: ok ? R : null, ajustes: Object.assign({}, aj, { unidad: undefined }), pasada: con.pasada, paso, cambiar, datos, rollo, hayBoleta: !!(boleta && Object.keys(boleta.t).length) };
}

// ------------------------------------------------------------------ todas juntas
const OTRA_PASADA = 'Probar otro rollout no necesita otra pasada: la misma corrida se recalcula.';

function deRollout(lista, cambiar, esperar) {
  const rs = lista.map((u) => u.rollo).filter(Boolean), n = rs.length, puesto = lista[lista.length - 1].datos.rollout_ft;
  if (n < ROLL_MIN_BOLETAS && puesto < ROLL_CASI_CERO_FT) {   // esto no lo decide una boleta: es cómo mide la pista
    cambiar.push(Object.assign(cambio(`Pon el rollout en 1 ft (tienes ${puesto})`, `con ${puesto} el reloj corre desde el primer movimiento, y el de la pista arranca ~1 ft después; así tus tiempos salen más largos que la boleta. ${OTRA_PASADA}`, 'alta'), { rollout_ft: 1 }));
    if (n) esperar.push(`Rollout fino: con ${n} boleta${n > 1 ? 's' : ''} daría ${mediana(rs.map((r) => r.ft)).toFixed(2)} ft; con ${ROLL_MIN_BOLETAS} o más te digo si va en otro número.`);
    return;
  }
  if (!n) {
    if (lista.some((u) => u.hayBoleta)) esperar.push('Rollout: no lo puedo revisar (hace falta una boleta con 60 ft de una corrida medida con acelerómetro).');
    else if (lista.some((u) => u.datos.ok)) esperar.push('Rollout: sin boleta no se puede revisar; mándame foto de la boleta oficial.');
    return;
  }
  const actual = lista[lista.length - 1].datos.rollout_ft;
  const med = mediana(rs.map((r) => r.ft)), margen = mediana(rs.map((r) => r.margen));
  const se = Math.max(margen, desv(rs.map((r) => r.ft))) / Math.sqrt(n);
  const rango = (e) => `${Math.max(0, med - e).toFixed(2)} a ${(med + e).toFixed(2)} ft`;
  const extremo = rs.find((r) => r.fuera);
  const raro = med < ROLL_RAZONABLE[0] || med > ROLL_RAZONABLE[1];
  const aviso = (raro ? ` Sale fuera de ${ROLL_RAZONABLE[0]}–${ROLL_RAZONABLE[1]} ft: probablemente es otra cosa.` : '') + (extremo ? ` (Alguna boleta pide ${extremo.fuera}.)` : '');
  if (n < ROLL_MIN_BOLETAS) {
    const faltan = ROLL_MIN_BOLETAS - n;
    esperar.push(`Rollout: con ${n} boleta${n > 1 ? 's' : ''} daría ${med.toFixed(2)} ft (${rango(n > 1 ? se : margen)}); tienes ${actual}. No lo muevas todavía: falta${faltan > 1 ? 'n' : ''} ${faltan} boleta${faltan > 1 ? 's' : ''}.${aviso} ${OTRA_PASADA}`);
    return;
  }
  const nuevo = Math.min(2, Math.max(0, Math.round(med * 10) / 10)), dif = Math.abs(med - actual);
  if (dif > ROLL_ERRORES * se && dif >= ROLL_DIF_MIN_FT - 1e-9 && Math.abs(nuevo - actual) >= ROLL_DIF_MIN_FT - 1e-9) {
    cambiar.push(Object.assign(cambio(`Pon el rollout en ${nuevo.toFixed(1)} ft (tienes ${actual})`,
      `el 60 ft de ${n} boletas cuadra con ${med.toFixed(2)} ft (${rango(se)}).${aviso} ${OTRA_PASADA}`,
      raro ? 'baja' : n >= 5 && dif > 3 * se ? 'alta' : 'media'), { rollout_ft: nuevo }));
  } else esperar.push(`Rollout: con ${n} boletas da ${med.toFixed(2)} ft (${rango(se)}); la diferencia con tu ${actual} no alcanza para moverlo.${aviso}`);
}

// Lo que queda en las marcas lejanas después de cuadrar el 60 ft: el rollout mueve todos los tiempos igual, así que no es eso
function deLejos(lista, esperar) {
  const con60 = lista.filter((u) => u.datos.dif && isFin(u.datos.dif['60']));
  const resto = (k) => mediana(con60.filter((u) => isFin(u.datos.dif[k])).map((u) => u.datos.dif[k] - u.datos.dif['60']));
  const r8 = resto('201'), r4 = resto('402');
  if (!(Math.abs(r8) > LEJOS_S || Math.abs(r4) > LEJOS_S)) return;
  const cuadra = con60.every((u) => Math.abs(u.datos.dif['60']) <= CUADRA_60_S);
  const crece = isFin(r8) && isFin(r4) && r8 * r4 > 0 && Math.abs(r4) >= Math.abs(r8);
  const cuales = [isFin(r8) && `el 1/8 ${sg(r8)} s`, isFin(r4) && `el 1/4 ${sg(r4)} s`].filter(Boolean).join(' y ');
  esperar.push(`${cuadra ? 'El 60 ft cuadra, pero' : 'Aun cuadrando el 60 ft,'} contra la boleta queda ${cuales}${crece ? ' (crece con la distancia)' : ''}: no es rollout; puede ser el largo de la pista o el GPS. Eso lo ajusto yo con varias boletas, tú no muevas nada.`);
}

// Cada pasada contra la anterior, las dos con el rollout de la nueva (si no, se compararían relojes distintos)
const NOMBRES = { rollout_ft: ['rollout', ' ft'], distancia_final: ['distancia', ' m'], usar_acc: ['acelerómetro', ''], v_confirma_kmh: ['velocidad de arranque válido', ' km/h'], t_confirma_s: ['tiempo de arranque válido', ' s'] };
function comparar(C, lista) {
  const l = [], v = (x) => (x === true ? 'sí' : x === false ? 'no' : isFin(x) ? String(Math.round(x * 100) / 100) : '—');
  for (let i = 1; i < lista.length; i++) {
    const a = lista[i - 1], b = lista[i];
    if (isFin(a.pasada) && isFin(b.pasada) && b.pasada > a.pasada + 1 && a.sello.slice(0, 8) === b.sello.slice(0, 8)) l.push(`Entre la pasada ${a.pasada} y la ${b.pasada} me falta${b.pasada > a.pasada + 2 ? 'n' : ''} ${b.pasada - a.pasada - 1}: mándame también esos QR.`);
    const camb = Object.keys(NOMBRES).filter((k) => a.ajustes[k] !== b.ajustes[k] && !(Math.abs(a.ajustes[k] - b.ajustes[k]) < 0.01)).map((k) => `${NOMBRES[k][0]} ${v(a.ajustes[k])} → ${v(b.ajustes[k])}${NOMBRES[k][1]}`);
    const ro = b.ajustes.rollout_ft, t = (u, m) => (u.R ? C.cruce(u.R.t, u.R.d, m) - (ro > 0 ? C.cruce(u.R.t, u.R.d, ro * PIE) : u.R.t0) : NaN);
    const dif = K.HITOS.filter((h) => ['60', '201', '402'].includes(h.clave) && h.m <= Math.min(a.ajustes.distancia_final, b.ajustes.distancia_final) + 0.01).map((h) => [h.nombre, t(b, h.m) - t(a, h.m)]).filter((x) => isFin(x[1]));
    l.push(`${b.sello} contra ${a.sello}: ${dif.length ? dif.map((x) => `${x[0]} ${sg(x[1])}`).join(' · ') + ` s (las dos con rollout ${ro} ft; con − mejoró)` : 'sin tiempos para comparar'}. Ajustes: ${camb.length ? camb.join(', ') : 'los mismos'}.`);
  }
  return l;
}

function consejos(C, corridas) {
  const lista = (corridas || []).map((x) => una(C, x));
  const cambiar = [], esperar = [];
  if (lista.length) {
    cambiar.push(...lista[lista.length - 1].cambiar);   // lo de antes que ya se corrigió no se repite
    deRollout(lista, cambiar, esperar);
    deLejos(lista, esperar);
    if (!cambiar.length) cambiar.push(cambio('Deja todo igual', 'los datos no sostienen ningún cambio', 'alta'));
  }
  return { corridas: lista.map(({ sello, paso, cambiar: cb, datos }) => ({ sello, paso, cambiar: cb, datos })), juntas: { cambiar, esperar, comparar: comparar(C, lista) } };
}

function texto(r) {
  const l = [];
  for (const u of r.corridas) l.push(`Corrida ${u.sello} — qué pasó`, ...u.paso.map((p) => `  · ${p}`));
  if (r.juntas.comparar.length) l.push('Cada pasada contra la anterior', ...r.juntas.comparar.map((e) => `  · ${e}`));
  if (r.juntas.cambiar.length) l.push('Para la siguiente pasada', ...r.juntas.cambiar.map((x, i) => `  ${i + 1}. ${x.que} — ${x.porque} [seguridad ${x.seguridad}]`));
  if (r.juntas.esperar.length) l.push('Todavía sin mover', ...r.juntas.esperar.map((e) => `  · ${e}`));
  return l.join('\n');
}

module.exports = { consejos, texto };
