/* ticket_qr.js — La corrida completa en uno o varios QR, para pasarla con una foto y sin internet (window.DragTicket).
 *
 * Lleva lo que usa el cálculo (GPS, acelerómetro y giroscopio crudos, y los ajustes con que se midió) y los tiempos que dio la
 * app, para comprobar al leerla que salen los mismos. De los sensores, solo desde unos segundos antes del arranque.
 *
 * Cómo se comprime: cada número se predice con los anteriores (mínimos cuadrados recursivos) y solo se guarda la diferencia,
 * con un codificador aritmético. Quien lee repite las mismas predicciones, así que el teléfono y la computadora tienen que
 * dar exactamente los mismos decimales: aquí solo se usan + − × ÷ y Math.sqrt (iguales en todos los navegadores), nunca
 * Math.exp, pow, log ni trigonometría. Un cambio en las cuentas de este archivo necesita otro número de FORMATO.
 */
(function (root) {
  'use strict';
  const FORMATO = 2;
  const isFin = Number.isFinite;
  const BITS = 16, TOTAL = 65536;

  // ------------------------------------------------------------------ codificador aritmético (rango de 32 bits, con acarreo)
  function Codificador() {
    const out = [];
    let low = 0, range = 0xFFFFFFFF, cache = 0, n = 1;
    function correr() {
      if (low < 0xFF000000 || low > 0xFFFFFFFF) {
        const c = low > 0xFFFFFFFF ? 1 : 0;
        do { out.push((cache + c) & 255); cache = 255; } while (--n);
        cache = Math.floor(low / 0x1000000) & 255;
      }
      n++;
      low = (low % 0x1000000) * 256;
    }
    return {
      poner(ini, frec) {           // el símbolo ocupa [ini, ini + frec) de TOTAL
        const r = Math.floor(range / TOTAL);
        low += r * ini; range = r * frec;
        while (range < 0x1000000) { range *= 256; correr(); }
      },
      terminar() {
        for (let i = 0; i < 5; i++) correr();
        let k = out.length; while (k > 1 && out[k - 1] === 0) k--;   // los ceros del final los pone el lector
        return Uint8Array.from(out.slice(1, k));
      },
    };
  }
  function Decodificador(b) {
    let p = 0, code = 0, range = 0xFFFFFFFF;
    const byte = () => (p < b.length ? b[p++] : 0);
    for (let i = 0; i < 4; i++) code = code * 256 + byte();
    return {
      ver() { return Math.min(TOTAL - 1, Math.floor(code / Math.floor(range / TOTAL))); },
      quitar(ini, frec) {
        const r = Math.floor(range / TOTAL);
        code -= r * ini; range = r * frec;
        while (range < 0x1000000) { range *= 256; code = code * 256 + byte(); }
      },
    };
  }

  // ------------------------------------------------------------------ probabilidades
  // 1 / (1 + e^-x) con puras multiplicaciones: e^-x ≈ (1 − x/1024)^1024
  function logistica(x) {
    if (x > 16) x = 16; else if (x < -16) x = -16;
    let y = 1 - (x < 0 ? -x : x) / 1024;
    for (let i = 0; i < 10; i++) y *= y;
    return x < 0 ? y / (1 + y) : 1 / (1 + y);
  }
  // Un entero en [lo, hi] que se espera cerca de mu con escala s
  const acum = (x, lo, hi, mu, s) => (x <= lo ? 0 : x > hi ? TOTAL : Math.floor(logistica((x - 0.5 - mu) / s) * (TOTAL - (hi - lo + 1))) + (x - lo));
  function Escritor() {
    const c = Codificador();
    return {
      entero(x, lo, hi, mu, s) { const a = acum(x, lo, hi, mu, s); c.poner(a, acum(x + 1, lo, hi, mu, s) - a); return x; },
      parejo(x, n) { const a = Math.floor(x * TOTAL / n); c.poner(a, Math.floor((x + 1) * TOTAL / n) - a); return x; },
      terminar: () => c.terminar(),
    };
  }
  function Lector(b) {
    const d = Decodificador(b);
    return {
      entero(_, lo, hi, mu, s) {
        const v = d.ver(); let a = lo, z = hi;
        while (a < z) { const m = Math.floor((a + z + 1) / 2); if (acum(m, lo, hi, mu, s) <= v) a = m; else z = m - 1; }
        const i = acum(a, lo, hi, mu, s); d.quitar(i, acum(a + 1, lo, hi, mu, s) - i); return a;
      },
      parejo(_, n) {
        const v = d.ver(); let x = Math.floor(v * n / TOTAL);
        while (Math.floor((x + 1) * TOTAL / n) <= v) x++;
        while (Math.floor(x * TOTAL / n) > v) x--;
        const a = Math.floor(x * TOTAL / n); d.quitar(a, Math.floor((x + 1) * TOTAL / n) - a); return x;
      },
    };
  }
  // Enteros sin límite conocido (hasta 2^48), por bytes: para extremos, cantidades y el texto
  function numero(io, x) {
    let neg = io.parejo(x < 0 ? 1 : 0, 2), a = Math.abs(x || 0), n = 0;
    for (let t = a; t >= 1; t = Math.floor(t / 256)) n++;
    n = io.parejo(n, 8);
    let r = 0, f = 1;
    for (let i = 0; i < n; i++) { r += io.parejo(Math.floor(a / f) % 256, 256) * f; f *= 256; }
    return neg ? -r : r;
  }

  // ------------------------------------------------------------------ predicción: mínimos cuadrados recursivos
  function Predictor(n, olvido) {
    const w = new Float64Array(n), P = new Float64Array(n * n), k = new Float64Array(n);
    for (let i = 0; i < n; i++) P[i * n + i] = 1;
    return {
      predecir(x) { let y = 0; for (let i = 0; i < n; i++) y += w[i] * x[i]; return y; },
      aprender(x, e) {
        let den = olvido;
        for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s += P[i * n + j] * x[j]; k[i] = s; den += s * x[i]; }
        for (let i = 0; i < n; i++) w[i] += k[i] / den * e;
        for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { const v = (P[i * n + j] - k[i] * k[j] / den) / olvido; P[i * n + j] = v; P[j * n + i] = v; }
      },
    };
  }
  // Escala del error: promedio de |error| reciente y uno más largo
  function Escala(ini, minimo) {
    let a = ini, b = ini, n = 0;
    return {
      get s() { const m = 0.5 * (a + b) * 0.72; return m > minimo ? m : minimo; },
      ver(e) { e = e < 0 ? -e : e; n++; const g = 1 / n, ga = g > 0.06 ? g : 0.06, gb = g > 0.012 ? g : 0.012; a += (e - a) * ga; b += (e - b) * gb; },
    };
  }

  // ------------------------------------------------------------------ una columna de números (con posibles vacíos)
  function extremos(q) { let lo = Infinity, hi = -Infinity; for (const x of q) if (x !== null) { if (x < lo) lo = x; if (x > hi) hi = x; } return lo <= hi ? [lo, hi] : [0, 0]; }
  // Series lentas (tiempo, posición, velocidad): se guarda la diferencia contra el paso anterior
  function serie(io, q, n, orden) {
    const hay = io.parejo(q && q.some((x) => x !== null) ? 1 : 0, 2), out = new Array(n).fill(null);
    if (!hay) return out;
    const vacios = io.parejo(q && q.some((x) => x === null) ? 1 : 0, 2);
    let previo = 0, paso = 0, primero = true, pasoAnt = 0;
    // rango de las diferencias, para acotar los símbolos
    let lo = 0, hi = 0;
    if (q) { let a = null, b = 0; for (const x of q) if (x !== null) { if (a !== null) { const d = x - a, e = orden === 2 ? d - b : d; if (e < lo) lo = e; if (e > hi) hi = e; b = d; } a = x; } }
    lo = numero(io, lo); hi = numero(io, hi);
    const ancho = hi - lo, chico = ancho < 30000, esc = Escala(ancho / 8 + 0.3, 0.12);
    let media = 0, k = 0;
    for (let i = 0; i < n; i++) {
      if (vacios && io.parejo(q && q[i] === null ? 1 : 0, 2)) continue;
      if (primero) { previo = numero(io, q ? q[i] : 0); primero = false; out[i] = previo; continue; }
      const real = q ? q[i] - previo - (orden === 2 ? pasoAnt : 0) : 0;
      paso = chico ? io.entero(real, lo, hi, media, esc.s) : numero(io, real);
      esc.ver(paso - media); k++; media += (paso - media) * (orden === 2 ? 0 : (1 / k > 0.1 ? 1 / k : 0.1));
      const d = paso + (orden === 2 ? pasoAnt : 0);
      previo += d; pasoAnt = d; out[i] = previo;
    }
    return out;
  }
  // Acelerómetro: los tres ejes juntos, cada uno predicho con sus últimas lecturas y las de los otros dos
  const ATRAS = 3;
  function ejes(io, Q, n) {
    const out = [[], [], []], lim = [], med = [], pred = [], esc = [];
    for (let e = 0; e < 3; e++) {
      const [a, b] = Q ? extremos(Q[e]) : [0, 0];
      lim.push([numero(io, a), numero(io, b)]);
      med.push(0); pred.push(Predictor(3 * ATRAS + 1 + e, 0.9985)); esc.push(Escala((lim[e][1] - lim[e][0]) / 12 + 0.3, 0.12));
    }
    const hist = new Float64Array(3 * ATRAS), x = [0, 1, 2].map((e) => new Float64Array(3 * ATRAS + 1 + e));
    for (let i = 0; i < n; i++) {
      const cen = [0, 0, 0];
      for (let e = 0; e < 3; e++) {
        const v = x[e];
        for (let j = 0; j < 3 * ATRAS; j++) v[j] = hist[j] / 16;
        v[3 * ATRAS] = 1;
        for (let j = 0; j < e; j++) v[3 * ATRAS + 1 + j] = cen[j] / 16;
        const y = pred[e].predecir(v), mu = med[e] + y;
        const q = io.entero(Q ? Q[e][i] : 0, lim[e][0], lim[e][1], mu, esc[e].s);
        const err = q - mu;
        esc[e].ver(err); pred[e].aprender(v, err);
        cen[e] = q - med[e]; out[e].push(q);
        if (i === 0) { med[e] = q; cen[e] = 0; }
      }
      for (let e = 0; e < 3; e++) { for (let j = ATRAS - 1; j > 0; j--) hist[e * ATRAS + j] = hist[e * ATRAS + j - 1]; hist[e * ATRAS] = cen[e]; }
    }
    return out;
  }

  // ------------------------------------------------------------------ la corrida
  const cuant = (a, u) => a.map((x) => (isFin(x) ? Math.round(x * u) : null));
  // Giroscopio: lo que cuenta es el ángulo, que es la suma. Lo que se redondea en una lectura se le pasa a la siguiente: así
  // aguanta un redondeo grueso (ocupa la mitad) y el ángulo sale igual
  const suma = (a) => { let e = 0; return a.map((x) => { const y = Math.max(-2500, Math.min(2500, x)) * UW + e, q = Math.round(y); e = y - q; return q; }); };
  const real = (q, u) => q.map((x) => (x === null ? NaN : x / u));
  // Android manda el acelerómetro redondeado a 0.1 m/s²; si viene más fino (iPhone) se guarda a 0.05, diez veces menos que lo que vibra
  function finura(acc) {
    for (const k of ['ax', 'ay', 'az']) for (const x of acc[k]) if (isFin(x) && Math.abs(x * 10 - Math.round(x * 10)) > 1e-4) return 20;
    return 10;
  }
  const ANTES = 5.7;               // s de los sensores antes de m.b (t_inicio_busqueda): el cálculo no usa nada de más atrás
  const UW = 0.25, UT = 1000, ULL = 1e7, UV = 1000, UH = 100;   // tiempo a 1 ms, posición a 1 cm, velocidad a 1 mm/s, precisión a 1 cm, giroscopio a 4 °/s (ver suma)

  // formato 1 (app 0.8.5 a 0.8.7): sin giroscopio. Formato 2: igual y al final el giroscopio
  function pasar(io, meta, gps, acc, gyr, formato) {
    // texto con los ajustes y los resultados
    const txt = meta ? Array.from(new TextEncoder().encode(JSON.stringify(meta))) : null;
    const nt = numero(io, txt ? txt.length : 0), t = [];
    let p = 80;
    for (let i = 0; i < nt; i++) { p = io.entero(txt ? txt[i] : 0, 0, 255, p > 90 ? 105 : 52, 9); t.push(p); }
    const m = JSON.parse(new TextDecoder().decode(Uint8Array.from(t)));
    // GPS
    const ng = numero(io, gps ? gps.t.length : 0), G = {};
    G.t = real(serie(io, gps && cuant(gps.t, UT), ng, 1), UT);
    G.lat = real(serie(io, gps && cuant(gps.lat, ULL), ng, 2), ULL);
    G.lon = real(serie(io, gps && cuant(gps.lon, ULL), ng, 2), ULL);
    G.v = real(serie(io, gps && cuant(gps.v, UV), ng, 1), UV);
    G.hacc = real(serie(io, gps && cuant(gps.hacc, UH), ng, 1), UH);
    const de = isFin(m.b) ? m.b - ANTES : -Infinity;
    // acelerómetro (las lecturas con un vacío se quitan: el cálculo tampoco las usa)
    let A = null;
    if (acc) { A = { t: [], ax: [], ay: [], az: [] }; for (let i = 0; i < acc.t.length; i++) if (acc.t[i] >= de && isFin(acc.ax[i]) && isFin(acc.ay[i]) && isFin(acc.az[i])) for (const k of Object.keys(A)) A[k].push(acc[k][i]); }
    const na = numero(io, A ? A.t.length : 0), u = io.parejo(A && finura(A) === 20 ? 1 : 0, 2) ? 20 : 10;
    const ta = real(serie(io, A && cuant(A.t, UT), na, 1), UT);
    const E = ejes(io, A && [cuant(A.ax, u), cuant(A.ay, u), cuant(A.az, u)], na);
    const s = { meta: m, gps: G, acc: { t: ta, ax: real(E[0], u), ay: real(E[1], u), az: real(E[2], u) } };
    if (formato < 2) return s;
    // giroscopio, desde poco antes del arranque. Llega junto con el acelerómetro: si las horas son las mismas no se repiten
    let W = null;
    if (gyr) { W = { t: [], a: [], b: [], g: [] }; for (let i = 0; i < gyr.t.length; i++) if (gyr.t[i] >= de && isFin(gyr.a[i]) && isFin(gyr.b[i]) && isFin(gyr.g[i])) for (const k of Object.keys(W)) W[k].push(gyr[k][i]); }
    const nw = numero(io, W ? W.t.length : 0); if (!nw) return s;
    const qt = W && cuant(W.t, UT), qa = W && cuant(A ? A.t : [], UT), j = W ? qa.indexOf(qt[0]) : 0;
    const juntas = io.parejo(W && j >= 0 && qt.every((x, i) => x === qa[j + i]) ? 1 : 0, 2);
    let tw; if (juntas) { const i0 = numero(io, j); tw = ta.slice(i0, i0 + nw); } else tw = real(serie(io, qt, nw, 1), UT);
    const V = ejes(io, W && [suma(W.a), suma(W.b), suma(W.g)], nw);
    s.gyr = { t: tw, a: real(V[0], UW), b: real(V[1], UW), g: real(V[2], UW) };
    return s;
  }
  function comprimir(meta, gps, acc, gyr) { const io = Escritor(); pasar(io, meta, gps, acc, gyr, FORMATO); return io.terminar(); }
  function descomprimir(bytes, formato = FORMATO) { return pasar(Lector(bytes), null, null, null, null, formato); }

  // ------------------------------------------------------------------ de la corrida de la app a los bytes, y de regreso
  const r3 = (x) => (isFin(x) ? Math.round(x * 1000) / 1000 : null);
  function redondo(o) {          // números a milésimas (para lo de Race 1 vs 1)
    if (typeof o === 'number') return r3(o);
    if (Array.isArray(o)) return o.map(redondo);
    if (o && typeof o === 'object') { const s = {}; for (const k of Object.keys(o)) if (o[k] !== null && o[k] !== undefined) s[k] = redondo(o[k]); return s; }
    return o;
  }
  // Los ajustes y cómo estaba el teléfono al medir (app.js lo guarda en run.con): en el QR van con nombres de una letra
  const CON = { n: 'pasada', w: 'espera_s', f: 'fin', o: 'segundo_plano', x: 'vel_de_posicion', p: 'pantalla_encendida', i: 'app_instalada', l: 'angulo_pantalla',
    b: 'bateria_pct', c: 'cargando', a: 'navegador', u: 'unidad', g: 'orientacion', t: 'clima_temp_c', h: 'clima_humedad_pct', q: 'clima_presion_hpa', e: 'clima_hace_min' };
  const LARGO = (k) => { const o = {}; for (const x of Object.keys(k || {})) if (CON[x]) o[CON[x]] = k[x]; return o; };
  function conDe(run) {
    const k = {}, con = run.con || {};
    for (const x of Object.keys(CON)) { const v = con[CON[x]]; if (v !== undefined && v !== null) k[x] = typeof v === 'number' ? Math.round(v * 10) / 10 : v === true ? 1 : v === false ? 0 : v; }
    return k;
  }
  /** Los ajustes y las condiciones de una corrida, ya con sus nombres completos: de la meta del QR (también para el zip). */
  function contexto(m) {
    const k = LARGO(m.k), [vc, tc] = m.j || [], a = { rollout_ft: m.r, distancia_final: m.D, usar_acc: !m.g };
    if (isFin(vc)) a.v_confirma_kmh = vc;
    if (isFin(tc)) a.t_confirma_s = tc;
    for (const x of ['unidad', 'orientacion']) { if (k[x] !== undefined) a[x] = k[x]; delete k[x]; }
    if (m.w) { k.movimientos_ignorados = m.w[0]; k.v_max_ignorado_kmh = m.w[1]; }
    for (const x of ['segundo_plano', 'vel_de_posicion', 'pantalla_encendida', 'app_instalada', 'cargando']) if (k[x] !== undefined) k[x] = !!k[x];
    if (m.R) k.recalculada_con = m.R;
    return { ajustes: a, condiciones: k };
  }
  function metaDe(run, telefono) {
    const c = run.cfg || {}, m = { a: run.app, s: run.sello, D: c.distancia_final, r: c.rollout_ft, b: r3(c.t_inicio_busqueda) };
    if (c.usar_acc === false) m.g = 1;                      // se midió solo con GPS
    if (run.demo) m.d = 1;
    if (telefono) m.m = telefono;
    if (isFin(c.v_confirma) && isFin(c.t_confirma)) m.j = [Math.round(c.v_confirma * 36) / 10, c.t_confirma];
    const k = conDe(run); if (Object.keys(k).length) m.k = k;
    if (run.calidad && run.calidad.mov_ignorados > 0) m.w = [run.calidad.mov_ignorados, Math.round(run.calidad.v_max_ignorado_kmh)];
    if (run.recalculada) m.R = run.recalculada_app || 'si';   // los tiempos ya no son los que dio al medir
    if (run.ok) {
      m.h = run.hitos.map((h) => [r3(h.t), isFin(h.v_kmh) ? Math.round(h.v_kmh * 100) / 100 : null]);
      if (isFin(run.trampa_kmh)) m.x = Math.round(run.trampa_kmh * 100) / 100;
      if (!run.completo) m.i = 1;
    } else m.e = String(run.mensaje || '').slice(0, 120);    // sin resultado: por qué
    const rt = run.cam && run.cam.rt;                        // la reacción que leyó la cámara y la boleta oficial que apuntó
    if (rt && rt.ok) m.c = redondo({ rt_boleta: rt.rt_boleta, rt_verde: rt.rt_verde, tipo: rt.tipo, roja: rt.roja, metodo: rt.metodo, nivel: rt.nivel });
    if (run.boleta) m.o = redondo(run.boleta);
    if (run.race) { const q = Object.assign({}, run.race); for (const k of ['v', 'id', 'prog', 'ganador']) delete q[k]; m.q = redondo(q); }
    return m;
  }
  const bytesDe = (run, telefono) => comprimir(metaDe(run, telefono), run.raw.gps, run.raw.acc && run.raw.acc.t && run.raw.acc.t.length ? run.raw.acc : null,
    run.raw.gyr && run.raw.gyr.t && run.raw.gyr.t.length ? run.raw.gyr : null);

  // ------------------------------------------------------------------ repartir en varios QR
  // Cada QR: 'DTK', formato, número (1…n), cuántos son, CRC-32 de todo junto (dice a qué corrida pertenece y si llegó bien)
  const CAB = 10;
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; } return (c ^ 0xFFFFFFFF) >>> 0; }
  function partir(b, n) {
    const crc = crc32(b), corte = (i) => Math.floor(i * b.length / n), out = [];
    for (let i = 0; i < n; i++) {
      const d = b.subarray(corte(i), corte(i + 1)), p = new Uint8Array(CAB + d.length);
      p.set([0x44, 0x54, 0x4B, FORMATO, i + 1, n, crc >>> 24, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255]); p.set(d, CAB); out.push(p);
    }
    return out;
  }
  // Lista de lo leído (en cualquier orden, repetido o de otra cosa) → [{id, n, faltan: [2], bytes | null}], una por corrida.
  // La misma corrida puede venir repartida distinto (una foto con el teléfono parado y otra acostado): esas no se mezclan
  function juntar(lista) {
    const por = new Map();
    for (const p of lista) {
      if (!p || p.length <= CAB || p[0] !== 0x44 || p[1] !== 0x54 || p[2] !== 0x4B) continue;
      const id = ((p[6] << 24) | (p[7] << 16) | (p[8] << 8) | p[9]) >>> 0;
      const cual = id + '/' + p[5];
      if (!por.has(cual)) por.set(cual, { id, formato: p[3], n: p[5], partes: new Map() });
      por.get(cual).partes.set(p[4], p.subarray(CAB));
    }
    const todas = [...por.values()].map((c) => {
      const faltan = []; for (let i = 1; i <= c.n; i++) if (!c.partes.has(i)) faltan.push(i);
      let bytes = null;
      if (!faltan.length) {
        const ps = []; for (let i = 1; i <= c.n; i++) ps.push(c.partes.get(i));
        bytes = new Uint8Array(ps.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of ps) { bytes.set(x, o); o += x.length; }
        if (crc32(bytes) !== c.id) bytes = null;
      }
      return { id: c.id, formato: c.formato, n: c.n, faltan, bytes };
    });
    // una por corrida: la completa, o a la que menos le falte
    const mejor = new Map();
    for (const c of todas) { const o = mejor.get(c.id); if (!o || (c.bytes ? !o.bytes : !o.bytes && c.faltan.length / c.n < o.faltan.length / o.n)) mejor.set(c.id, c); }
    return [...mejor.values()];
  }

  // ------------------------------------------------------------------ cuántos QR y de qué tamaño
  // Bytes que le caben a cada versión (1 a 40). M aguanta 15 % de daño (un reflejo, un dedo); L, 7 %
  const CABEN = {
    L: [17, 32, 53, 78, 106, 134, 154, 192, 230, 271, 321, 367, 425, 458, 520, 586, 644, 718, 792, 858, 929, 1003, 1091, 1171, 1273, 1367, 1465, 1528, 1628, 1732, 1840, 1952, 2068, 2188, 2303, 2431, 2563, 2699, 2809, 2953],
    M: [14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 251, 287, 331, 362, 412, 450, 504, 560, 624, 666, 711, 779, 857, 911, 997, 1059, 1125, 1190, 1264, 1370, 1452, 1538, 1628, 1722, 1809, 1911, 1989, 2099, 2213, 2331],
  };
  const HUECO = 16, ROTULO = 18;   // px entre un QR y otro (es también su zona blanca: la hoja es blanca) y para "1 de 2"
  const MODULO_MIN = 1.6;          // px de la página: con cuadritos más chicos las fotos ya no se leen (medido con fotos falsas)
  const MODULO_M = 2;              // si con M quedan así de grandes, M; si no, L (cuadritos más grandes)
  // El arreglo con los cuadritos más grandes, que es lo que decide si la foto se lee; hojas: pantallas en que se reparte
  function acomodo(bytes, ancho, alto, ecc, hojas) {
    let mejor = null;
    for (let col = 1; col <= 4; col++) for (let ren = 1; ren <= 4; ren++) {
      const n = col * ren * hojas, version = CABEN[ecc].findIndex((c) => c >= Math.ceil(bytes / n) + CAB) + 1;
      if (!version) continue;
      const lado = Math.min((ancho - HUECO * (col - 1)) / col, (alto - HUECO * (ren - 1)) / ren - ROTULO), modulo = lado / (4 * version + 17);
      if (modulo > 0 && (!mejor || modulo > mejor.modulo * 1.03)) mejor = { col, ren, hojas, n, version, ecc, modulo, lado };   // 1.03: por casi nada no vale la pena otro QR
    }
    return mejor;
  }
  function elegir(bytes, ancho, alto, hojas) {     // null: en esas pantallas no cabe legible
    const m = acomodo(bytes, ancho, alto, 'M', hojas); if (m && m.modulo >= MODULO_M) return m;
    const l = acomodo(bytes, ancho, alto, 'L', hojas); return l && l.modulo >= MODULO_MIN ? l : null;
  }

  const api = { FORMATO, comprimir, descomprimir, metaDe, contexto, bytesDe, partir, juntar, elegir };
  root.DragTicket = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined' || !document.getElementById('tq')) return;

  // ------------------------------------------------------------------ la pantalla
  const $ = (s) => document.querySelector(s);
  let abierto = null, foco = null, telefono = null;
  async function cualTelefono() {   // el retraso del GPS depende del teléfono: así no hay que preguntarlo
    if (telefono !== null) return telefono;
    telefono = /iPhone|iPad/.test(navigator.userAgent) ? RegExp.lastMatch : '';
    try { const u = navigator.userAgentData && await navigator.userAgentData.getHighEntropyValues(['model']); if (u && u.model) telefono = String(u.model).slice(0, 40); } catch (e) { /* no lo dice */ }
    return telefono;
  }
  // Cada cuadrito a la fracción de píxel que le toca: así llenan la pantalla (uno un píxel más ancho que otro no estorba)
  function dibujar(c, datos, ecc, lado, dpr) {
    const M = DragQR.matriz(datos, ecc), W = Math.round(lado * dpr), x = c.getContext('2d'), en = (i) => Math.round(i * W / M.n);
    c.width = c.height = W; c.style.width = c.style.height = W / dpr + 'px';
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, W); x.fillStyle = '#000';
    for (let f = 0; f < M.n; f++) for (let k = 0; k < M.n; k++) if (M.oscuro(f, k)) x.fillRect(en(k), en(f), en(k + 1) - en(k), en(f + 1) - en(f));
  }
  function pintar() {
    if (!abierto) return;
    const caja = $('#tqCodigos'), dpr = window.devicePixelRatio || 1; let A = null;
    caja.innerHTML = '';
    // el texto y el botón de arriba van antes de medir: cambian lo que queda libre para los QR
    for (let hojas = 1; hojas <= 6 && !A; hojas++) {
      const h = Math.min(abierto.hoja, hojas - 1);
      $('#tqAyuda').textContent = hojas < 2 ? 'Tómale una foto a toda la pantalla y mándasela a Claude.' : `Son ${hojas} pantallas: una foto a cada una. Esta es la ${h + 1}.`;
      $('#tqOtra').hidden = hojas < 2; $('#tqOtra').textContent = h < hojas - 1 ? 'Siguiente' : 'Ver la 1';
      A = elegir(abierto.bytes.length, caja.clientWidth, caja.clientHeight, hojas);
    }
    abierto.acomodo = A;
    if (!A) { $('#tqAyuda').textContent = ''; $('#tqOtra').hidden = true; caja.textContent = 'Esta corrida es muy larga para pasarla con QR. Usa "Exportar datos".'; return; }
    const porHoja = A.col * A.ren; abierto.hoja = Math.min(abierto.hoja, A.hojas - 1);
    caja.style.gridTemplateColumns = `repeat(${A.col}, ${A.lado}px)`;
    partir(abierto.bytes, A.n).slice(abierto.hoja * porHoja, (abierto.hoja + 1) * porHoja).forEach((p) => {
      const f = document.createElement('figure'), c = document.createElement('canvas'), r = document.createElement('figcaption');
      r.textContent = `${p[4]} de ${A.n}`; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Código QR ${p[4]} de ${A.n}`);
      dibujar(c, p, A.ecc, A.lado, dpr); f.append(c, r); caja.append(f);
    });
  }
  async function mostrar(run, titulo) {
    foco = document.activeElement;
    const bytes = bytesDe(run, await cualTelefono());
    abierto = { run, bytes, hoja: 0 };
    $('#tqTitulo').textContent = titulo;
    $('#tq').hidden = false; document.body.classList.add('ticketqr');
    pintar(); $('#tqCerrar').focus({ preventScroll: true });
  }
  function cerrar() {
    if (!abierto) return;
    abierto = null; $('#tq').hidden = true; $('#tqCodigos').innerHTML = ''; document.body.classList.remove('ticketqr');
    if (foco && foco.isConnected) foco.focus({ preventScroll: true });
  }
  $('#tqCerrar').onclick = cerrar;
  $('#tqOtra').onclick = () => { abierto.hoja = (abierto.hoja + 1) % abierto.acomodo.hojas; pintar(); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); });
  window.addEventListener('resize', () => { clearTimeout(pintar.h); pintar.h = setTimeout(pintar, 150); });
  api.mostrar = mostrar;
  api.telefono = cualTelefono;
  api.estado = () => abierto;        // para pruebas
})(typeof window !== 'undefined' ? window : globalThis);
