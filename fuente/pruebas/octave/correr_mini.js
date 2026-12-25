// Lo mismo que correr.m pero sin Octave (mini_matlab.js): corre ./m/drag_procesar.m con las sesiones de gen.js y escribe oct.txt
'use strict';
const fs = require('fs'), path = require('path'), I = require('./mini_matlab.js');
const T = process.argv[2], lee = (f) => fs.readFileSync(path.join(T, f), 'utf8');
const llama = I.cargar([lee('m/drag_config.m'), lee('m/drag_procesar.m')]);
const tabla = (f) => { const L = lee(f).trim().split('\n').map((l) => l.split(',').map(Number)); return L[0].map((_, k) => L.map((x) => x[k])); };
const col = (a) => I.M(a.length, 1, a), st = (o) => ({ t: 'st', r: 1, c: 1, d: [o] }), tres = (q) => I.M(q[0].length, 3, [...q[1], ...q[2], ...q[3]]);
const out = [];
for (const nom of lee('casos.txt').trim().split('\n')) {
  const g = tabla(nom + '_gps.csv'), a = tabla(nom + '_acc.csv'), w = fs.existsSync(path.join(T, nom + '_gyr.csv')) ? tabla(nom + '_gyr.csv') : null;
  const gps = st({ t: col(g[0]), v: col(g[1]), hacc: col(g[2]), lat: col(g[3]), lon: col(g[4]) }), accd = st({ t: col(a[0]), a: tres(a) });
  const gyr = w ? st({ t: col(w[0]), w: tres(w) }) : I.M(0, 0, []);
  for (const modo of ['nodos', 'modelo']) {
    const cfg = llama('drag_config', [], 1)[0]; cfg.d[0].fusion = I.str(modo);
    const R = llama('drag_procesar', [gps, accd, cfg, gyr], 1)[0].d[0], q = R.calidad.d[0], v = (x) => x.d[0];
    out.push([nom, modo, v(R.t0), v(R.tRo), v(q.latencia_gps_s), v(q.gps_descartadas), v(q.giro_max_deg), ...R.hitos.d.map((h) => v(h.t)), v(R.trampa_kmh)].join(' '));
  }
}
fs.writeFileSync(path.join(T, 'oct.txt'), out.join('\n') + '\n');
