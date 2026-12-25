#!/usr/bin/env node
/* calibrar.js — Busca el rollout y el largo de la pista que mejor empatan VARIAS corridas con sus boletas.
 *
 *   node calibrar.js <foto de los QR|zip|carpeta>... [--boletas boletas.json] [--hitos 60,201,402] [--cfg '{...}'] [--json]
 *
 * Cada corrida necesita su boleta: un boleta.txt (o .json) en la misma carpeta que su zip/CSV, o un archivo --boletas con
 * {"<sello>": "rt=0.622 60=2.650 201=9.339@132.4 402=14.043@181.7", ...}.
 * Prueba rollout 0.00–1.50 ft y pista de 0.970 a 1.020 de lo oficial (0.984 = medida con pies de 30 cm), y minimiza el RMS de
 * (app − boleta) en los tiempos; las velocidades no entran (la de 1/4 de esa pista no cuadra con el GPS).
 * Con 3 o más corridas valida "dejando una fuera": calibra sin esa corrida y mide el error en ella. También dice si el largo de
 * la pista hace falta de verdad o si basta el rollout, y qué corridas no cuadran con las demás.
 */
'use strict';
const fs = require('fs');
const K = require('./comun.js');
const { isFin, f3, sg, pad } = K;

const a = K.argumentos(process.argv.slice(2));
if (!a._.length) { console.error('Uso: node calibrar.js <foto|zip|carpeta>... [--boletas boletas.json] [--hitos 60,201,402] [--json]'); process.exit(1); }
const { C } = K.cargarCore();
const extra = a.cfg ? JSON.parse(a.cfg) : {};
const hitosUsar = a.hitos ? String(a.hitos).split(',').map((s) => { const b = K.parseBoleta(`${s.trim()}=1`); return b && Object.keys(b.t)[0]; }).filter(Boolean) : null;

let corridas = K.corridasDe(a._);
if (!corridas.length) { console.error('No encontré corridas. Las fotos se nombran una por una (carpeta/*.jpg), no solo la carpeta.'); process.exit(1); }
if (a.boletas) {
  const mapa = JSON.parse(fs.readFileSync(a.boletas, 'utf8'));
  for (const c of corridas) if (mapa[c.sello] != null) c.boleta = K.parseBoleta(typeof mapa[c.sello] === 'string' ? mapa[c.sello] : JSON.stringify(mapa[c.sello]));
}
const omite = (l, por) => { if (l.length) console.error(`${por} (se omiten):`, l.map((c) => c.sello).join(', ')); };
omite(corridas.filter((c) => !c.boleta), 'Sin boleta');
corridas = corridas.filter((c) => c.boleta);
for (const c of corridas) c.R = C.procesar(c.gps, c.acc, K.cfgDe(c, extra), c.gyr);
omite(corridas.filter((c) => !c.R.ok), 'No se pudieron calcular');
corridas = corridas.filter((c) => c.R.ok);
if (!corridas.length) { console.error('Ninguna corrida tiene boleta.'); process.exit(1); }

// El rollout y el largo de la pista no cambian la curva de distancia: cada corrida se calcula una vez y solo se leen otros cruces
const HITOS = K.HITOS.filter((h) => !hitosUsar || hitosUsar.includes(h.clave));
const ROS = []; for (let i = 0; i <= 60; i++) ROS.push(+(i * 0.025).toFixed(3));
const PISTAS = []; for (let i = 0; i <= 50; i++) PISTAS.push(+(0.97 + i * 0.001).toFixed(3));
const combos = []; for (const ro of ROS) for (const pista of PISTAS) combos.push({ ro, pista });
function difs(c, ro, pista) {
  const t0 = ro > 0 ? K.tCruce(C, c.R, ro * K.PIE) : c.R.t0, d = {};
  for (const h of HITOS) if (isFin(c.boleta.t[h.clave])) { const x = K.tCruce(C, c.R, h.m * pista) - t0 - c.boleta.t[h.clave]; if (isFin(x)) d[h.clave] = x; }
  return d;
}
const errores = corridas.map((c) => {
  const tr = ROS.map((ro) => (ro > 0 ? K.tCruce(C, c.R, ro * K.PIE) : c.R.t0)), th = PISTAS.map((p) => HITOS.map((h) => (isFin(c.boleta.t[h.clave]) ? K.tCruce(C, c.R, h.m * p) - c.boleta.t[h.clave] : NaN)));
  return combos.map((_, j) => th[j % PISTAS.length].map((x) => x - tr[Math.floor(j / PISTAS.length)]).filter(isFin));
});
const rmsDe = (ind, j) => { const v = ind.flatMap((i) => errores[i][j]); return v.length ? K.rms(v) : NaN; };
function mejorPara(ind, sirve) { let mj = -1, mr = Infinity; combos.forEach((x, j) => { if (sirve && !sirve(x)) return; const r = rmsDe(ind, j); if (r < mr) { mr = r; mj = j; } }); return Object.assign({ j: mj, rms: mr }, combos[mj]); }
const oficial = (x) => x.pista === 1;

const todas = corridas.map((_, i) => i), mejor = mejorPara(todas), soloRo = mejorPara(todas, oficial);
// combinaciones casi igual de buenas: qué tan "plano" es el mínimo (rollout y pista se compensan en parte)
const casi = combos.filter((_, j) => rmsDe(todas, j) <= mejor.rms + Math.max(0.003, 0.1 * mejor.rms));
const rango = (k, n) => { const v = casi.map((x) => x[k]); return `${Math.min(...v).toFixed(n)}–${Math.max(...v).toFixed(n)}`; };
const fuera = (sirve) => (corridas.length < 3 ? null : corridas.map((c, i) => { const m = mejorPara(todas.filter((x) => x !== i), sirve); return { sello: c.sello, ro: m.ro, pista: m.pista, d: difs(c, m.ro, m.pista), rms: K.rms(errores[i][m.j]) }; }));
const loo = fuera(), looRo = fuera(oficial), rmsF = (l) => K.rms(l.flatMap((x) => Object.values(x.d)));
const media = (d) => { const v = Object.values(d); return v.reduce((s, x) => s + x, 0) / v.length; };

if (a.json) {
  console.log(JSON.stringify({ n: corridas.length, mejor: { ro: mejor.ro, pista: mejor.pista, rms: mejor.rms }, solo_rollout: { ro: soloRo.ro, rms: soloRo.rms },
    casi_igual: { rollout: rango('ro', 2), pista: rango('pista', 3), n: casi.length }, fuera_de_muestra: loo && { con_pista: rmsF(loo), solo_rollout: rmsF(looRo) }, loo }, null, 1));
  process.exit(0);
}

const tabla = (titulo, m) => {
  console.log(`\n${titulo}`);
  console.log('corrida           ' + HITOS.map((h) => h.nombre.padStart(8)).join('') + '     RMS   ajuste GPS  se inclinó');
  corridas.forEach((c, i) => {
    const d = difs(c, m.ro, m.pista), q = c.R.calidad;
    console.log(`${c.sello}  ${HITOS.map((x) => pad(sg(d[x.clave]), 8)).join('')}  ${f3(K.rms(errores[i][m.j]))}  ${pad(isFin(q.ajuste_gps) ? q.ajuste_gps.toFixed(2) : '—', 9)}  ${pad(isFin(q.giro_max_deg) ? q.giro_max_deg.toFixed(0) + '°' : 'sin giro', 9)}`);
  });
};
const metros = (p) => `${(402.336 * p).toFixed(1)} m el 1/4`;
console.log(`Corridas con boleta: ${corridas.length}`);
if (hitosUsar) console.log('Hitos usados:', HITOS.map((h) => h.nombre).join(', '));
console.log(`\nLo que mejor empata:       rollout ${mejor.ro.toFixed(2)} ft y pista ${mejor.pista.toFixed(3)} (${metros(mejor.pista)})   RMS ${f3(mejor.rms)} s`);
console.log(`Con la pista oficial:      rollout ${soloRo.ro.toFixed(2)} ft   RMS ${f3(soloRo.rms)} s`);
console.log(`Casi igual de buenas:      rollout ${rango('ro', 2)} ft, pista ${rango('pista', 3)}`);
tabla('Por corrida (app − boleta), con lo que mejor empata:', mejor);
{
  const u = combos.findIndex((x) => x.ro === 1 && oficial(x));
  tabla('Con lo de fábrica (rollout 1 ft, pista oficial):', Object.assign({ j: u }, combos[u]));
}
if (loo) {
  console.log('\nDejando una fuera (se calibra con las demás y se mide el error en esa):');
  for (const x of loo) console.log(`  ${x.sello}: rollout ${x.ro.toFixed(2)}, pista ${x.pista.toFixed(3)} → RMS ${f3(x.rms)} s`);
  const A = rmsF(loo), B = rmsF(looRo);
  console.log(`  Error esperado en una corrida nueva: ${f3(A)} s calibrando rollout y pista; ${f3(B)} s solo el rollout.`);
  console.log(A < 0.9 * B ? '  El largo de la pista sí hace falta: ayuda también en corridas que no se usaron para calibrar.' : '  El largo de la pista no se justifica con estas corridas: basta el rollout.');
  // corridas que se apartan de las demás: el error parejo de cada una contra el del grupo
  const m = corridas.map((c) => media(difs(c, mejor.ro, mejor.pista))), ord = m.slice().sort((x, y) => x - y), md = ord[ord.length >> 1];
  const mad = m.map((x) => Math.abs(x - md)).sort((x, y) => x - y)[m.length >> 1] * 1.4826, raras = corridas.filter((_, i) => Math.abs(m[i] - md) > Math.max(0.05, 3 * mad));
  if (raras.length) console.log(`  OJO: no cuadran con las demás: ${raras.map((c) => c.sello).join(', ')}. Revisa que su boleta sea la suya y si el teléfono se movió; prueba sin ellas.`);
} else {
  console.log('\nCon menos de 3 corridas no se puede validar: toma el resultado como pista, no como ajuste final.');
}
