/* dragcore.js — Algoritmo del medidor Drag Tree (gemelo de drag_procesar.m v2.6)
 * Funciona en navegador (window.DragCore) y en Node (module.exports).
 * Unidades: tiempo [s], velocidad [m/s], distancia [m], aceleración [m/s^2].
 */
(function (root) {
  'use strict';

  const G0 = 9.80665;

  function defaultConfig() {
    return {
      version: 'beta 0.2 (algoritmo v2.6)',
      rollout_ft: 1.0,
      distancia_final: 402.336,
      hitos: [
        ['60 ft', 18.288],
        ['330 ft', 100.584],
        ['1/8 mi', 201.168],
        ['1000 ft', 304.8],
        ['1/4 mi', 402.336],
      ],
      dist_trampa_m: 20.1168,
      v_baja: 1.0,
      v_confirma: 50 / 3.6,
      t_confirma: 8.0,
      v_corrida: 3.0,
      v_quieto: 0.5,
      umbral_mov: 0.35,
      t_inicio_busqueda: -Infinity,
      usar_acc: true,
      fs: 100,
      suavizado_s: 0.10,
      ventana_fwd_s: 1.5,
      refinar_inicio: true,  // inicio por tangente + gravedad del reposo justo antes
      reposo_s: 0.7,         // s de reposo (en stage) usados para medir la gravedad
      pre_integracion_s: 0.2, // s antes del inicio desde donde se integra (auto aún quieto)
      primer_pico: true,     // el arranque se busca en el primer empujón fuerte (no en el mayor de todos)
      curva_arranque: true,  // el empujón del arranque se ajusta a una curva que solo sube; quita el ruido del sensor en el primer pie
      curva_vent_s: 0.8,     // s de arranque que se ajustan
      curva_paso_s: 0.1,     // la curva puede cambiar de pendiente cada tantos s
      curva_suave: 1,        // castigo a los cambios bruscos de pendiente
      curva_cola: 0.10,      // lo que sube antes de esta parte del empujón no cuenta como primer movimiento
      curva_ruido: 0.7,      // m/s²: si el teléfono vibra menos que esto, el primer movimiento lo da la recta del frente (ahí es más fina)
      busca_antes_s: 2.5,    // si el GPS se pega y avisa tarde, el arranque se busca hasta estos s antes de su última lectura quieta
      usar_giro: true,       // enderezar el acelerómetro con el giroscopio (si el teléfono se inclina en su soporte)
      // Fusión con el GPS (v2.4). 'nodos': corrección lineal a tramos ajustada a la velocidad GPS (con su
      // retraso) y a la posición GPS (a tiempo); aguanta que el teléfono se mueva en su soporte.
      // 'modelo' (v2.3): deriva + escala; 'puntos': pasa por cada lectura.
      fusion: 'nodos',
      nodo_s: 3.0,           // 'nodos': separación de los nodos de la corrección
      suave_nodos: 2.0,      // 'nodos': qué tanto se pide que la corrección sea suave
      sigma_v: 0.3,          // 'nodos': error típico de la velocidad GPS (m/s)
      sigma_p: 1.5,          // 'nodos': error típico de la posición GPS a lo largo de la pista (m)
      sigma_b: 2.0,          // 'nodos': cuánto puede estar corrida la posición de reposo (m)
      t_min_v: 0.3,          // 'nodos': s después del arranque desde donde cuenta la velocidad GPS
      t_min_p: 0.2,          // 'nodos': lo mismo para la posición
      gps_firme_s: 3.0,      // 'nodos': en los primeros s el GPS se puede quedar pegado; esas lecturas cuentan solo si cuadran con las demás:
      lim_ini_v: 1.5,        //          velocidad a menos de esto (m/s)
      lim_ini_p: 3.0,        //          y posición a menos de esto (m)
      latencia_pos_s: 0,     // retraso de la posición GPS (en el S22 Ultra llega a tiempo)
      lateral_max_m: 15,     // si el recorrido se sale más que esto de una recta, no se usa la posición
      peso_residuo: 0.5,     // en 'modelo', cuánto del residuo de cada lectura GPS se agrega
      latencia_gps_s: NaN,   // NaN = estimar
      latencia_max_s: 1.0,   // el navegador agrega algo de retraso al GPS
      t_parada_s: 5,
      margen_final_m: 15,
      t_max_corrida: 60,
    };
  }

  // ---------------------------------------------------------------- utilidades
  const isFin = Number.isFinite;

  function cruce(t, y, Y) {
    for (let k = 0; k < y.length; k++) {
      if (y[k] >= Y) {
        if (k === 0) return t[0];
        return t[k - 1] + (Y - y[k - 1]) / (y[k] - y[k - 1]) * (t[k] - t[k - 1]);
      }
    }
    return NaN;
  }

  // Interpolación lineal de (xs, ys) en x; fuera de rango -> extremo (hold)
  function interp1(xs, ys, x) {
    const n = xs.length;
    if (n === 0) return NaN;
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
    const f = (x - xs[lo]) / (xs[hi] - xs[lo]);
    return ys[lo] + f * (ys[hi] - ys[lo]);
  }

  // Interpolación de muchos puntos ordenados (más rápido)
  function interpMany(xs, ys, xq) {
    const out = new Float64Array(xq.length);
    const n = xs.length;
    let j = 0;
    for (let i = 0; i < xq.length; i++) {
      const x = xq[i];
      if (x <= xs[0]) { out[i] = ys[0]; continue; }
      if (x >= xs[n - 1]) { out[i] = ys[n - 1]; continue; }
      while (j < n - 2 && xs[j + 1] <= x) j++;
      while (j > 0 && xs[j] > x) j--;
      const f = (x - xs[j]) / (xs[j + 1] - xs[j]);
      out[i] = ys[j] + f * (ys[j + 1] - ys[j]);
    }
    return out;
  }

  function cumtrapz(t, y) {
    const out = new Float64Array(t.length);
    for (let i = 1; i < t.length; i++) out[i] = out[i - 1] + (y[i] + y[i - 1]) / 2 * (t[i] - t[i - 1]);
    return out;
  }

  function median(arr) {
    const a = Array.from(arr).filter(isFin).sort((p, q) => p - q);
    if (!a.length) return NaN;
    const m = a.length >> 1;
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }

  function stdev(arr) {
    const n = arr.length;
    if (n < 2) return 0;
    let s = 0; for (const x of arr) s += x;
    const mu = s / n; let q = 0;
    for (const x of arr) q += (x - mu) * (x - mu);
    return Math.sqrt(q / (n - 1));
  }

  // movmean de MATLAB (ventana centrada; k par: k/2 atrás, k/2-1 adelante)
  function movmean(y, k) {
    const n = y.length, out = new Float64Array(n);
    const b = Math.floor(k / 2), f = (k % 2) ? Math.floor(k / 2) : k - b - 1;
    const cs = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) cs[i + 1] = cs[i] + y[i];
    for (let i = 0; i < n; i++) {
      const lo = Math.max(0, i - b), hi = Math.min(n, i + f + 1);
      out[i] = (cs[hi] - cs[lo]) / (hi - lo);
    }
    return out;
  }

  // PCHIP (igual que MATLAB / scipy PchipInterpolator)
  function pchip(x, y, xq) {
    const n = x.length;
    const out = new Float64Array(xq.length);
    if (n < 2) { out.fill(y[0]); return out; }
    if (n === 2) return interpMany(x, y, xq);
    const h = [], m = [];
    for (let i = 0; i < n - 1; i++) { h.push(x[i + 1] - x[i]); m.push((y[i + 1] - y[i]) / h[i]); }
    const d = new Float64Array(n);
    for (let k = 1; k < n - 1; k++) {
      if (m[k - 1] * m[k] <= 0) d[k] = 0;
      else {
        const w1 = 2 * h[k] + h[k - 1], w2 = h[k] + 2 * h[k - 1];
        d[k] = (w1 + w2) / (w1 / m[k - 1] + w2 / m[k]);
      }
    }
    const edge = (h0, h1, m0, m1) => {
      let dd = ((2 * h0 + h1) * m0 - h0 * m1) / (h0 + h1);
      if (Math.sign(dd) !== Math.sign(m0)) dd = 0;
      else if (Math.sign(m0) !== Math.sign(m1) && Math.abs(dd) > Math.abs(3 * m0)) dd = 3 * m0;
      return dd;
    };
    d[0] = edge(h[0], h[1], m[0], m[1]);
    d[n - 1] = edge(h[n - 2], h[n - 3], m[n - 2], m[n - 3]);
    let j = 0;
    for (let i = 0; i < xq.length; i++) {
      const xv = xq[i];
      while (j < n - 2 && x[j + 1] <= xv) j++;
      const hh = h[j], s = (xv - x[j]) / hh;
      const h00 = (1 + 2 * s) * (1 - s) * (1 - s), h10 = s * (1 - s) * (1 - s);
      const h01 = s * s * (3 - 2 * s), h11 = s * s * (s - 1);
      out[i] = h00 * y[j] + h10 * hh * d[j] + h01 * y[j + 1] + h11 * hh * d[j + 1];
    }
    return out;
  }

  function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371000, r = Math.PI / 180;
    const p1 = lat1 * r, p2 = lat2 * r, dp = (lat2 - lat1) * r, dl = (lon2 - lon1) * r;
    const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function range(a, b, dt) {
    const n = Math.floor((b - a) / dt + 1e-9) + 1;
    const out = new Float64Array(Math.max(n, 0));
    for (let i = 0; i < n; i++) out[i] = a + i * dt;
    return out;
  }

  // ------------------------------------------------------------ detección
  function buscarArranque(tG, vG, cfg) {
    for (let kc = 0; kc < vG.length; kc++) {
      if (!(vG[kc] >= cfg.v_confirma && tG[kc] >= cfg.t_inicio_busqueda)) continue;
      let kb = -1;
      for (let i = kc; i >= 0; i--) if (vG[i] <= cfg.v_baja) { kb = i; break; }
      if (kb < 0 || tG[kb] < cfg.t_inicio_busqueda) continue;
      if (tG[kc] - tG[kb] <= cfg.t_confirma) {
        let iRun = kc;
        for (let i = kb + 1; i <= kc; i++) if (vG[i] >= cfg.v_corrida) { iRun = i; break; }
        return { iRun, iQ: kb };
      }
    }
    return null;
  }

  function movimientosPrevios(tG, vG, iQ, cfg) {
    let n = 0, vmax = 0, enMov = false, vm = 0;
    for (let i = 0; i <= iQ; i++) {
      if (tG[i] < cfg.t_inicio_busqueda) continue;
      const mov = vG[i] > cfg.v_baja;
      if (mov) { vm = enMov ? Math.max(vm, vG[i]) : vG[i]; enMov = true; }
      if ((!mov || i === iQ) && enMov) {
        if (vm >= cfg.v_corrida) { n++; vmax = Math.max(vmax, vm); }
        enMov = false; vm = 0;
      }
    }
    return { n, vmax };
  }

  function t0PorGps(tG, vG, iQ, iRun) {
    let i1 = (iQ == null) ? iRun : iQ + 1;
    i1 = Math.min(i1, tG.length - 2);
    const t1 = tG[i1], v1 = vG[i1];
    const acc = (vG[i1 + 1] - v1) / (tG[i1 + 1] - t1);
    let t0 = acc > 0.5 ? t1 - v1 / acc : t1 - 0.5;
    if (iQ != null) t0 = Math.max(t0, tG[iQ]);
    return Math.min(t0, t1);
  }

  // Afina el instante de arranque:
  //  - eje "adelante" alrededor del pico de aceleración
  //  - inicio = donde la recta del frente de subida (20%-80% del pico) cruza cero
  //  - gravedad = mediana del reposo justo antes de ese inicio (auto en stage)
  // Se repite para que gravedad e inicio se ajusten entre sí.
  function refinarInicio(tq, Af, g0, kPk, cfg) {
    const fs = cfg.fs, n = tq.length;
    let g = g0.slice(), tOn = NaN, u = null, aL = null;
    for (let it = 0; it < 3; it++) {
      const Dyn = [0, 1, 2].map(c => Af[c].map(x => x - g[c]));
      const s = [0, 0, 0];
      for (let i = Math.max(0, kPk - Math.round(0.2 * fs)); i <= Math.min(n - 1, kPk + fs); i++) { s[0] += Dyn[0][i]; s[1] += Dyn[1][i]; s[2] += Dyn[2][i]; }
      const ns = Math.hypot(...s); if (!(ns > 0)) return null;
      u = s.map(x => x / ns);
      aL = new Float64Array(n);
      for (let i = 0; i < n; i++) aL[i] = Dyn[0][i] * u[0] + Dyn[1][i] * u[1] + Dyn[2][i] * u[2];
      let pk = -Infinity, kp = kPk;
      for (let i = Math.max(0, kPk - Math.round(0.3 * fs)); i <= Math.min(n - 1, kPk + Math.round(0.3 * fs)); i++) if (aL[i] > pk) { pk = aL[i]; kp = i; }
      if (!(pk > cfg.umbral_mov)) return null;
      let k50 = -1;
      for (let i = kp; i > 0; i--) if (aL[i - 1] < 0.5 * pk) { k50 = i; break; }
      if (k50 < 0) return null;
      let k20 = k50; while (k20 > 0 && aL[k20] >= 0.2 * pk) k20--;
      let k80 = k50; while (k80 < kp && aL[k80] < 0.8 * pk) k80++;
      let sx = 0, sy = 0, sxx = 0, sxy = 0, m = 0;
      for (let i = k20; i <= k80; i++) { const x = tq[i] - tq[k50]; sx += x; sy += aL[i]; sxx += x * x; sxy += x * aL[i]; m++; }
      const den = m * sxx - sx * sx;
      const p1 = den > 0 ? (m * sxy - sx * sy) / den : 0, p0 = (sy - p1 * sx) / m;
      tOn = p1 > 0 ? tq[k50] - p0 / p1 : tq[k20];
      tOn = Math.min(Math.max(tOn, tq[k20] - 0.2), tq[k50]);
      if (it === 2) break;
      const w = [];
      for (let i = 0; i < n; i++) if (tq[i] >= tOn - cfg.reposo_s && tq[i] <= tOn - 0.1) w.push(i);
      if (w.length < 10) break;
      g = [0, 1, 2].map(c => median(w.map(i => Af[c][i])));
    }
    return { t0: tOn, gvec: g, u, aL };
  }

  /* Curva del arranque (v2.6). En el primer pie el ruido del acelerómetro pesa más que nada y el GPS todavía no ayuda, así que el
   * empujón se ajusta por mínimos cuadrados a las lecturas crudas con una curva a tramos rectos que arranca en s y nunca baja:
   *   y(t) = h0 + h1·r1(t) + … + hJ·rJ(t),   rj = rampa de 0 a 1 en el tramo j,   h1..hJ ≥ 0
   * Para cada s lo demás es lineal; s se busca. Pesos de Huber: un golpe suelto cuenta menos.
   * Devuelve { s: primer movimiento, ruido: lo que vibra, fin, a(t) } o null si no hay lecturas suficientes. */
  function curvaArranque(tA, A, g, u, t0, cfg) {
    const x = [], y = [], paso = cfg.curva_paso_s, J = Math.round(cfg.curva_vent_s / paso), P = J + 1;
    for (let i = 0; i < tA.length; i++) if (tA[i] >= t0 - 0.6 && tA[i] <= t0 + cfg.curva_vent_s + 0.05) {
      x.push(tA[i] - t0); y.push((A[0][i] - g[0]) * u[0] + (A[1][i] - g[1]) * u[1] + (A[2][i] - g[2]) * u[2]);
    }
    const n = x.length; if (n < 30) return null;
    let w = new Array(n).fill(1);
    const rampa = (s, j, q) => Math.min(1, Math.max(0, (q - s - (j - 1) * paso) / paso));   // j = 1..J
    const ajusta = (s) => {
      const F = x.map(q => { const f = [1]; for (let j = 1; j <= J; j++) f.push(rampa(s, j, q)); return f; });
      const N = Array.from({ length: P }, () => new Array(P).fill(0)), b = new Array(P).fill(0);
      for (let i = 0; i < n; i++) for (let p = 0; p < P; p++) { b[p] += w[i] * F[i][p] * y[i]; for (let q = 0; q < P; q++) N[p][q] += w[i] * F[i][p] * F[i][q]; }
      N[0][0] += 20;                                             // la gravedad ya se midió en reposo: h0 casi 0
      for (let j = 1; j < J; j++) { N[j][j] += cfg.curva_suave; N[j + 1][j + 1] += cfg.curva_suave; N[j][j + 1] -= cfg.curva_suave; N[j + 1][j] -= cfg.curva_suave; }
      let usa = []; for (let p = 0; p < P; p++) usa.push(p);
      let h;
      for (;;) {                                                 // el tramo que quiera bajar se queda plano y se ajusta otra vez
        const z = resolver(usa.map(p => usa.map(q => N[p][q])), usa.map(p => b[p])); if (!z) return null;
        h = new Array(P).fill(0); usa.forEach((p, k) => { h[p] = z[k]; });
        let peor = 0; for (let p = 1; p < P; p++) if (h[p] < 0 && (!peor || h[p] < h[peor])) peor = p;
        if (!peor) break;
        usa = usa.filter(p => p !== peor);
      }
      let sse = 20 * h[0] * h[0]; for (let j = 1; j < J; j++) sse += cfg.curva_suave * (h[j + 1] - h[j]) ** 2;
      const e = F.map((f, i) => { let q = y[i]; for (let p = 0; p < P; p++) q -= f[p] * h[p]; sse += w[i] * q * q; return q; });
      return { s, h, sse, e };
    };
    const busca = (c, k, ps) => { let m = null; for (let i = -k; i <= k; i++) { const q = ajusta(c + i * ps); if (q && (!m || q.sse < m.sse)) m = q; } return m; };
    let m = busca(0, 10, 0.02);
    for (const [k, ps] of [[3, 0.02], [6, 0.01]]) {
      if (!m) return null;
      const lim = 1.5 * Math.max(0.3, 1.4826 * median(m.e.map(Math.abs)));
      w = m.e.map(q => Math.min(1, lim / Math.max(1e-9, Math.abs(q))));
      m = busca(m.s, k, ps);
    }
    if (!m) return null;
    // el mínimo entre los pasos de 0.01 s (parábola): sin esto, un redondeo de los datos lo brinca un paso entero
    const m1 = ajusta(m.s - 0.01), m2 = ajusta(m.s + 0.01), cur = m1 && m2 ? m1.sse - 2 * m.sse + m2.sse : 0;
    if (cur > 0) m = ajusta(m.s + Math.max(-0.005, Math.min(0.005, 0.005 * (m1.sse - m2.sse) / cur))) || m;
    // los primeros tramos casi planos (menos de cfg.curva_cola del empujón) no cuentan como movimiento
    const total = m.h.slice(1).reduce((q, x) => q + x, 0); let j0 = 0;
    for (let q = 0; j0 < J - 1; j0++) { q += m.h[j0 + 1]; if (q >= cfg.curva_cola * total) break; }
    return { s: t0 + m.s + j0 * paso, ruido: 1.4826 * median(m.e.map(Math.abs)), fin: t0 + cfg.curva_vent_s, a: (q) => { let r = 0; for (let j = 1; j <= J; j++) r += m.h[j] * rampa(m.s, j, q - t0); return r; } };
  }

  // Mínimos cuadrados sin término independiente: e ≈ p0*x1 + p1*x2
  function mc2(x1, x2, e) {
    let a = 0, b = 0, c = 0, d = 0, f = 0;
    for (let i = 0; i < e.length; i++) { a += x1[i] * x1[i]; b += x1[i] * x2[i]; c += x2[i] * x2[i]; d += x1[i] * e[i]; f += x2[i] * e[i]; }
    const det = a * c - b * b;
    if (Math.abs(det) < 1e-12) return [a > 0 ? d / a : 0, 0];
    return [(d * c - b * f) / det, (a * f - b * d) / det];
  }

  // Metros por grado de latitud y de longitud (elipsoide WGS84) a la latitud dada
  function mPorGrado(latDeg) {
    const f = latDeg * Math.PI / 180;
    return [111132.954 - 559.822 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f),
      111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f) + 0.118 * Math.cos(5 * f)];
  }

  // Sistema lineal chico (Gauss con pivoteo parcial); null si no tiene solución única
  function resolver(Ain, bin) {
    const n = bin.length, A = Ain.map(r => r.slice()), b = bin.slice();
    for (let i = 0; i < n; i++) {
      let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      if (Math.abs(A[p][i]) < 1e-12) return null;
      const ta = A[i]; A[i] = A[p]; A[p] = ta; const tb = b[i]; b[i] = b[p]; b[p] = tb;
      for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
    }
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) { let q = b[i]; for (let c = i + 1; c < n; c++) q -= A[i][c] * x[c]; x[i] = q / A[i][i]; }
    return x;
  }

  /* Fusión por nodos (v2.4; en dos pasadas desde la v2.5). La velocidad del acelerómetro se corrige con c(t): lineal a tramos, 0 en el
   * arranque y un nodo cada cfg.nodo_s. Los nodos y el desfase b de la posición salen de mínimos cuadrados con
   *   velocidad GPS:  vG_k = vAcc(t_k − L) + c(t_k − L)          (L = retraso de la velocidad GPS, se busca)
   *   posición GPS:   pG_k = b + ∫ (vAcc + c) hasta t_k − Lp      (a lo largo de la pista; Lp = latencia_pos_s)
   * más dos condiciones suaves (b cerca de 0, c sin quiebres). A diferencia de 'modelo' (deriva + escala),
   * sigue un error que cambia a media corrida: p. ej. el teléfono que se inclina en su soporte al arrancar.
   * Al arrancar, el GPS del teléfono a veces se queda pegado 1-3 s y luego brinca, distinto en cada corrida: primero se
   * ajusta solo con las lecturas de después de cfg.gps_firme_s, y las del principio entran si cuadran con ese ajuste. */
  function fusionNodos(t, vAcc, t0, tG, vG, pG, cfg) {
    const Tn = cfg.nodo_s, n = t.length, tEnd = t[n - 1], dt = t[1] - t[0];
    const en = (y, x) => { const q = (x - t[0]) / dt, k = Math.min(Math.max(Math.floor(q), 0), n - 2); return y[k] + (q - k) * (y[k + 1] - y[k]); };   // y en x (t es pareja)
    const dAcc = cumtrapz(t, vAcc);
    const tUlt = Math.min(tEnd, tG[tG.length - 1]);
    const J = Math.max(1, Math.ceil((tUlt - t0) / Tn - 1e-9));
    const hat = (j, x) => {            // nodo j = 1..J; después del último nodo la corrección queda constante
      const a = t0 + (j - 1) * Tn, b = a + Tn;
      if (x <= a) return 0;
      if (x <= b) return (x - a) / Tn;
      if (j === J) return 1;
      return x < b + Tn ? (b + Tn - x) / Tn : 0;
    };
    const ihat = (j, x) => {           // integral de hat desde t0
      const a = t0 + (j - 1) * Tn, b = a + Tn;
      if (x <= a) return 0;
      if (x <= b) return (x - a) * (x - a) / (2 * Tn);
      if (j === J) return Tn / 2 + (x - b);
      if (x < b + Tn) return Tn / 2 + (x - b) - (x - b) * (x - b) / (2 * Tn);
      return Tn;
    };
    const conPos = !!pG && pG.some(isFin);
    const nP = J + 1;                  // incógnitas: nodos 1..J y b
    const wv = 1 / cfg.sigma_v, wp = 1 / cfg.sigma_p, Lp = cfg.latencia_pos_s;
    function ajustar(L, okV, okP) {
      const N = []; for (let a = 0; a < nP; a++) N.push(new Array(nP).fill(0));
      const y = new Array(nP).fill(0), filas = [];
      const agrega = (f, rhs, w, gps) => {
        for (let a = 0; a < nP; a++) {
          if (!f[a]) continue;
          y[a] += w * w * f[a] * rhs;
          for (let b = 0; b < nP; b++) if (f[b]) N[a][b] += w * w * f[a] * f[b];
        }
        if (gps) filas.push({ f, rhs, w });
      };
      let nv = 0, np = 0;
      for (let k = 0; k < tG.length; k++) {
        const x = tG[k] - L;
        if (x > t0 + cfg.t_min_v && x < tEnd && okV[k]) {
          const f = new Array(nP).fill(0); for (let j = 1; j <= J; j++) f[j - 1] = hat(j, x);
          agrega(f, vG[k] - en(vAcc, x), wv, true); nv++;
        }
        const xp = tG[k] - Lp;
        if (conPos && isFin(pG[k]) && xp > t0 + cfg.t_min_p && xp < tEnd && okP[k]) {
          const f = new Array(nP).fill(0); for (let j = 1; j <= J; j++) f[j - 1] = ihat(j, xp);
          f[J] = 1;
          agrega(f, pG[k] - en(dAcc, xp), wp, true); np++;
        }
      }
      if (nv < 3) return null;
      { const f = new Array(nP).fill(0); f[J] = 1; agrega(f, 0, 1 / cfg.sigma_b, false); }
      for (let j = 1; j <= J; j++) {   // segunda diferencia de los nodos (el nodo 0 vale 0; el último, pendiente 0)
        const f = new Array(nP).fill(0);
        if (j > 1) f[j - 2] = 1;
        if (j < J) { f[j - 1] = -2; f[j] = 1; } else f[j - 1] = -1;
        agrega(f, 0, cfg.suave_nodos, false);
      }
      const th = resolver(N, y); if (!th) return null;
      let sse = 0;
      for (const q of filas) { let e = q.rhs; for (let a = 0; a < nP; a++) e -= q.f[a] * th[a]; sse += (q.w * e) * (q.w * e); }
      return { th, costo: sse / filas.length, nv, np, L };
    }
    function buscar(okV, okP) {
      if (isFin(cfg.latencia_gps_s)) return ajustar(cfg.latencia_gps_s, okV, okP);
      const rs = []; let k = -1;
      for (let i = 0; i * 0.02 <= cfg.latencia_max_s + 1e-9; i++) {
        const r = ajustar(Math.round(i * 2) / 100, okV, okP); rs.push(r);
        if (r && (k < 0 || r.costo < rs[k].costo)) k = i;
      }
      if (k < 0) return null;
      // el mínimo entre un paso y otro (parábola): sin esto, un redondeo cambia de paso y el tiempo brinca hasta 8 ms
      const a = rs[k - 1], b = rs[k], c = rs[k + 1];
      if (!a || !c || a.nv !== b.nv || c.nv !== b.nv) return b;
      const cur = a.costo - 2 * b.costo + c.costo;
      const f = cur > 0 ? ajustar(b.L + 0.01 * (a.costo - c.costo) / cur, okV, okP) : null;
      return f && f.costo <= b.costo ? f : b;
    }
    // lo que le falta al ajuste m para llegar a la lectura k (NaN si esa lectura no toca)
    const residuo = (m, tipo, k) => {
      const x = tG[k] - (tipo === 'v' ? m.L : Lp);
      if (!(x > t0 + (tipo === 'v' ? cfg.t_min_v : cfg.t_min_p) && x < tEnd) || (tipo === 'p' && !(conPos && isFin(pG[k])))) return NaN;
      let r = tipo === 'v' ? vG[k] - en(vAcc, x) : pG[k] - en(dAcc, x) - m.th[J];
      for (let j = 1; j <= J; j++) r -= m.th[j - 1] * (tipo === 'v' ? hat(j, x) : ihat(j, x));
      return r;
    };
    const tarde = tG.map(x => x >= t0 + cfg.gps_firme_s);
    const dos = tG.filter((x, k) => tarde[k] && x < tEnd).length >= 6;     // sin lecturas suficientes después, todas de una vez
    const firme = tG.map((_, k) => !dos || tarde[k]);
    let m = buscar(firme, firme);
    if (!m) return null;
    // lecturas atípicas (GPS pegado, saltos): se quitan y se vuelve a ajustar
    let desc = 0;
    for (let vuelta = 0; vuelta < (dos ? 2 : 1); vuelta++) {
      const ok = {}; let nd = 0;
      for (const tipo of ['v', 'p']) {
        const r = tG.map((_, k) => Math.abs(residuo(m, tipo, k))), rf = r.filter((x, k) => firme[k] && isFin(x));
        const lim = rf.length < 5 ? Infinity : Math.max(tipo === 'v' ? 0.5 : 3.0, 4 * 1.4826 * median(rf));
        const limIni = Math.max(lim, tipo === 'v' ? cfg.lim_ini_v : cfg.lim_ini_p);
        ok[tipo] = r.map((x, k) => !(x > (firme[k] ? lim : limIni)));
        nd += ok[tipo].filter(q => !q).length;
      }
      const m2 = buscar(ok.v, ok.p); if (!m2) break;
      m = m2; desc = nd;
    }
    const c = new Float64Array(t.length);
    for (let i = 0; i < t.length; i++) { let q = 0; for (let j = 1; j <= J; j++) q += m.th[j - 1] * hat(j, t[i]); c[i] = q; }
    return { c, lag: m.L, nodos: m.th.slice(0, J), b: m.th[J], costo: m.costo, descartadas: desc, nv: m.nv, np: m.np };
  }

  function estimarLatencia(tG, vG, t, vAcc, t0, tLim, lmax, modelo) {
    let lag = 0, mejor = Infinity;
    const tEnd = Math.min(t[t.length - 1], tLim);
    for (let L = 0; L <= lmax + 1e-9; L += 0.02) {
      if (modelo) {
        const x1 = [], x2 = [], e = [];
        for (let i = 0; i < tG.length; i++) {
          const tg = tG[i] - L;
          if (tg > t0 + 1e-3 && tg < tEnd) { const va = interp1(t, vAcc, tg); x1.push(tg - t0); x2.push(va); e.push(vG[i] - va); }
        }
        if (e.length < 4) continue;
        const p = mc2(x1, x2, e);
        let r = 0; for (let i = 0; i < e.length; i++) r += (e[i] - p[0] * x1[i] - p[1] * x2[i]) ** 2;
        r /= e.length;
        if (r < mejor) { mejor = r; lag = Math.round(L * 100) / 100; }
        continue;
      }
      const tc = [0], ec = [0];
      for (let i = 0; i < tG.length; i++) {
        const tg = tG[i] - L;
        if (tg > t[0] + 1e-3 && tg < tEnd) { tc.push(tg - t[0]); ec.push(vG[i] - interp1(t, vAcc, tg)); }
      }
      if (tc.length < 5) continue;
      // recta por mínimos cuadrados
      const n = tc.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let i = 0; i < n; i++) { sx += tc[i]; sy += ec[i]; sxx += tc[i] * tc[i]; sxy += tc[i] * ec[i]; }
      const den = n * sxx - sx * sx;
      const p1 = den ? (n * sxy - sx * sy) / den : 0, p0 = (sy - p1 * sx) / n;
      let r = 0; for (let i = 0; i < n; i++) r += (ec[i] - p0 - p1 * tc[i]) ** 2;
      if (r < mejor) { mejor = r; lag = Math.round(L * 100) / 100; }
    }
    return lag;
  }

  /* Con el giroscopio, cada lectura del acelerómetro se pone en la postura que el teléfono tenía en el stage: si se
   * inclina en su soporte (12° se vieron en la pista), la gravedad ya no se cuela como aceleración.
   * gyr: {t, a, b, g} = rotationRate alpha, beta, gamma del navegador = giro sobre los ejes x, y, z, en °/s.
   * Devuelve { A, q } (q: el giro acumulado de cada lectura, parte vectorial del cuaternión) o null si el giroscopio no alcanza. */
  function enderezar(tA, A, gyr, tQ) {
    const ig = []; for (let i = 0; i < gyr.t.length; i++) if (isFin(gyr.t[i]) && isFin(gyr.a[i]) && isFin(gyr.b[i]) && isFin(gyr.g[i])) ig.push(i);
    const n = tA.length, tW = ig.map(i => gyr.t[i]);
    if (tW.length < 50 || tW[0] > tQ - 1.5 || tW[tW.length - 1] < tA[n - 1] - 0.5) return null;
    // lo que marca estando quieto (su error de cero), para restarlo
    const rep = []; tW.forEach((x, i) => { if (x >= tQ - 5 && x <= tQ - 2.25) rep.push(i); });
    if (rep.length < 30) return null;
    const W = ['a', 'b', 'g'].map(k => ig.map(i => gyr[k][i] * Math.PI / 180));
    const cero = W.map(w => rep.reduce((s, i) => s + w[i], 0) / rep.length);
    if (Math.hypot(...cero) > 3 * Math.PI / 180) return null;      // se estaba moviendo
    const Wi = W.map((w, c) => interpMany(tW, w.map(x => x - cero[c]), tA));
    const out = [new Array(n), new Array(n), new Array(n)], Q = new Array(n);
    let q0 = 1, q1 = 0, q2 = 0, q3 = 0;                            // giro acumulado (cuaternión)
    for (let i = 0; i < n; i++) {
      if (i > 0 && tA[i] > tQ - 2.75) {
        const h = Math.min(tA[i] - tA[i - 1], 0.25) / 2;
        const wx = (Wi[0][i] + Wi[0][i - 1]) * h, wy = (Wi[1][i] + Wi[1][i - 1]) * h, wz = (Wi[2][i] + Wi[2][i - 1]) * h;
        const th = Math.hypot(wx, wy, wz), s = th > 1e-9 ? Math.sin(th / 2) / th : 0.5, c = Math.cos(th / 2);
        const x = wx * s, y = wy * s, z = wz * s;
        [q0, q1, q2, q3] = [q0 * c - q1 * x - q2 * y - q3 * z, q0 * x + q1 * c + q2 * z - q3 * y, q0 * y - q1 * z + q2 * c + q3 * x, q0 * z + q1 * y - q2 * x + q3 * c];
      }
      const x = A[0][i], y = A[1][i], z = A[2][i];
      out[0][i] = (1 - 2 * (q2 * q2 + q3 * q3)) * x + 2 * (q1 * q2 - q0 * q3) * y + 2 * (q1 * q3 + q0 * q2) * z;
      out[1][i] = 2 * (q1 * q2 + q0 * q3) * x + (1 - 2 * (q1 * q1 + q3 * q3)) * y + 2 * (q2 * q3 - q0 * q1) * z;
      out[2][i] = 2 * (q1 * q3 - q0 * q2) * x + 2 * (q2 * q3 + q0 * q1) * y + (1 - 2 * (q1 * q1 + q2 * q2)) * z;
      Q[i] = [q1, q2, q3];
    }
    return { A: out, q: Q };
  }

  // ------------------------------------------------------------ procesar
  /**
   * gps: {t:[], v:[], hacc?:[], lat?:[], lon?:[]}
   * acc: {t:[], ax:[], ay:[], az:[]} o null
   * gyr: {t:[], a:[], b:[], g:[]} (°/s) u omitido: corrige lo que se incline el teléfono en su soporte
   */
  function procesar(gps, acc, cfgIn, gyr) {
    const cfg = Object.assign(defaultConfig(), cfgIn || {});
    const R = calcular(gps, acc, cfg, null);
    if (!cfg.usar_giro || !gyr || !gyr.t || gyr.t.length < 50 || !R.ok) return R;
    // El giroscopio se usa si el GPS queda explicado igual o mejor; así un sensor con los ejes cambiados no echa a perder nada
    const Rg = calcular(gps, acc, cfg, gyr);
    return Rg.ok && isFin(Rg.calidad.giro_max_deg) && !(Rg.calidad.ajuste_gps > Math.max(1.5 * R.calidad.ajuste_gps, 1)) ? Rg : R;
  }

  function calcular(gps, acc, cfg, gyr) {
    const avisos = [];
    const R = { ok: false, mensaje: '', avisos, cfg };
    const dt = 1 / cfg.fs;

    // 1) GPS: limpiar y ordenar
    let idx = [];
    for (let i = 0; i < gps.t.length; i++) if (isFin(gps.t[i]) && isFin(gps.v[i]) && gps.v[i] >= 0) idx.push(i);
    idx.sort((a, b) => gps.t[a] - gps.t[b] || a - b);
    idx = idx.filter((k, j) => j === 0 || gps.t[k] !== gps.t[idx[j - 1]]);
    const pick = (arr) => idx.map(i => (arr && isFin(arr[i])) ? arr[i] : NaN);
    const tG = idx.map(i => gps.t[i]), vG = idx.map(i => gps.v[i]);
    const hG = pick(gps.hacc), latG = pick(gps.lat), lonG = pick(gps.lon);
    if (tG.length < 3) { R.mensaje = 'Muy pocos datos de GPS.'; return R; }

    const arr = buscarArranque(tG, vG, cfg);
    if (!arr) {
      let vm = 0; for (let i = 0; i < tG.length; i++) if (tG[i] >= cfg.t_inicio_busqueda) vm = Math.max(vm, vG[i]);
      R.mensaje = `No se detectó un arranque: ningún movimiento llegó a ${Math.round(cfg.v_confirma * 3.6)} km/h ` +
        `en menos de ${cfg.t_confirma} s desde detenido (vel. máxima registrada ${Math.round(vm * 3.6)} km/h).`;
      return R;
    }
    const { iRun, iQ } = arr;
    const tRun = tG[iRun], tQ = tG[iQ];
    const prev = movimientosPrevios(tG, vG, iQ, cfg);
    const t0g = t0PorGps(tG, vG, iQ, iRun);

    // 2-4) Acelerómetro
    let usarAcc = !!(cfg.usar_acc && acc && acc.t && acc.t.length >= 20);
    let giroQ = null, ruido = NaN, gvec = [NaN, NaN, NaN], u = [NaN, NaN, NaN], accHz = NaN;
    let tq, aL, t0, tIni;
    if (usarAcc) {
      let ia = [];
      for (let i = 0; i < acc.t.length; i++)
        if (isFin(acc.t[i]) && isFin(acc.ax[i]) && isFin(acc.ay[i]) && isFin(acc.az[i])) ia.push(i);
      ia.sort((a, b) => acc.t[a] - acc.t[b] || a - b);
      ia = ia.filter((k, j) => j === 0 || acc.t[k] !== acc.t[ia[j - 1]]);
      var tA = ia.map(i => acc.t[i]);
      var A = [ia.map(i => acc.ax[i]), ia.map(i => acc.ay[i]), ia.map(i => acc.az[i])];
      if (tA.length > 1) {
        const d = []; for (let i = 1; i < tA.length; i++) d.push(tA[i] - tA[i - 1]);
        accHz = 1 / median(d);
      }
      if (tA.length < 20 || tA[0] > tQ - 0.5 || tA[tA.length - 1] < tRun + 1.0) {
        usarAcc = false; avisos.push('El acelerómetro no cubre el arranque; se usó solo GPS.');
      }
    }
    let win, tBusca = tQ - 1;          // desde cuándo se busca el arranque
    if (usarAcc) {
      // ¿reporta en g?
      const pre = []; for (let i = 0; i < tA.length; i++) if (tA[i] <= tQ) pre.push(i);
      const gm = Math.hypot(median(pre.map(i => A[0][i])), median(pre.map(i => A[1][i])), median(pre.map(i => A[2][i])));
      if (gm < 3) {
        for (let c = 0; c < 3; c++) A[c] = A[c].map(x => x * G0);
        avisos.push('El acelerómetro reportaba en g; se convirtió a m/s².');
      }
      const E = gyr ? enderezar(tA, A, gyr, tQ) : null;
      if (E) { A = E.A; giroQ = E.q; }
      tq = range(Math.max(tA[0], tQ - 5), tA[tA.length - 1], dt);
      const k = Math.max(1, Math.round(cfg.suavizado_s * cfg.fs));
      var Af = [0, 1, 2].map(c => movmean(interpMany(tA, A[c], tq), k));
      win = []; for (let i = 0; i < tq.length; i++) if (tq[i] >= tQ - 3 && tq[i] <= tQ - 1) win.push(i);
      if (win.length < 0.3 * cfg.fs) { win = []; for (let i = 0; i < tq.length; i++) if (tq[i] <= tQ - 0.5) win.push(i); }
      // GPS pegado: si en ese "reposo" el auto ya iba arrancando, el reposo es el tramo más quieto de antes, y el arranque va después
      const quieto = (a, b) => {
        const w = []; for (let i = 0; i < tq.length; i++) if (tq[i] >= a && tq[i] <= b) w.push(i);
        if (w.length < 0.9 * (b - a) * cfg.fs) return null;
        const g = [0, 1, 2].map(c => median(w.map(i => Af[c][i])));
        return { w, b, s: Math.sqrt(w.reduce((q, i) => q + (Af[0][i] - g[0]) ** 2 + (Af[1][i] - g[1]) ** 2 + (Af[2][i] - g[2]) ** 2, 0) / w.length) };
      };
      const hoy = quieto(tQ - 3, tQ - 1);
      if (hoy && hoy.s > 1.2) {
        let mejor = null;
        for (let j = 0; 1.25 + j * 0.25 <= cfg.busca_antes_s + 1e-9; j++) { const b = tQ - 1.25 - j * 0.25, q = quieto(b - 1.25, b); if (q && (!mejor || q.s < mejor.s)) mejor = q; }
        if (mejor && hoy.s > 2.5 * mejor.s) { win = mejor.w; tBusca = mejor.b; }
      }
      if (win.length < 10) { usarAcc = false; avisos.push('No hubo reposo suficiente para calibrar la gravedad; se usó solo GPS.'); }
    }
    if (usarAcc) {
      gvec = [0, 1, 2].map(c => median(win.map(i => Af[c][i])));
      const Dyn = [0, 1, 2].map(c => Af[c].map(x => x - gvec[c]));
      const dmag = new Float64Array(tq.length);
      for (let i = 0; i < tq.length; i++) dmag[i] = Math.hypot(Dyn[0][i], Dyn[1][i], Dyn[2][i]);
      ruido = stdev(win.map(i => dmag[i]));
      const gn = Math.hypot(...gvec);
      if (Math.abs(gn - 9.81) > 1.0) avisos.push(`Gravedad medida rara (${gn.toFixed(2)} m/s²): ¿se movió el teléfono?`);
      const umbral = Math.max(cfg.umbral_mov, 4 * ruido);
      let kPk = -1, pk = -Infinity;
      for (let i = 0; i < tq.length; i++) if (tq[i] >= tBusca && tq[i] <= tRun && dmag[i] > pk) { pk = dmag[i]; kPk = i; }
      // el primer empujón fuerte: después del primer cambio puede haber un pico más alto (vibración, golpe)
      if (cfg.primer_pico && kPk >= 0) for (let i = 0; i < kPk; i++) if (tq[i] >= tBusca && dmag[i] >= 0.5 * pk) { kPk = i; break; }
      if (kPk < 0 || pk < umbral) {
        usarAcc = false; avisos.push('No se distinguió el arranque en el acelerómetro; se usó solo GPS.');
      } else {
        let k0 = kPk;
        for (let i = kPk; i >= 0; i--) if (dmag[i] < umbral / 2) { k0 = i; break; }
        t0 = tq[k0];
        const s = [0, 0, 0]; let nf = 0;
        for (let i = 0; i < tq.length; i++) if (tq[i] >= t0 && tq[i] <= t0 + cfg.ventana_fwd_s) { s[0] += Dyn[0][i]; s[1] += Dyn[1][i]; s[2] += Dyn[2][i]; nf++; }
        const nu = Math.hypot(...s); u = s.map(x => x / nu);
        aL = new Float64Array(tq.length);
        for (let i = 0; i < tq.length; i++) aL[i] = Dyn[0][i] * u[0] + Dyn[1][i] * u[1] + Dyn[2][i] * u[2];
        tIni = t0;
        if (cfg.refinar_inicio) {
          const ref = refinarInicio(tq, Af, gvec, kPk, cfg);
          if (ref) {
            t0 = ref.t0; gvec = ref.gvec; u = ref.u; aL = ref.aL; tIni = Math.max(tq[0], t0 - cfg.pre_integracion_s);
            const cu = cfg.curva_arranque ? curvaArranque(tA, A, gvec, u, t0, cfg) : null;
            if (cu) {
              for (let i = 0; i < tq.length; i++) if (tq[i] <= cu.fin) aL[i] = cu.a(tq[i]);
              if (cu.ruido >= cfg.curva_ruido) t0 = cu.s;
              tIni = Math.max(tq[0], t0 - cfg.pre_integracion_s);
            }
          }
          else avisos.push('No se pudo afinar el instante de arranque; se usó la detección básica.');
        }
        if (Math.abs(t0 - t0g) > 1.5) avisos.push(`El arranque del acelerómetro y el del GPS difieren ${(t0 - t0g).toFixed(1)} s.`);
      }
    }

    // 5) Velocidad
    let t, v, a, lag, metodo, descartadasGps = 0, fusionUsada = '', posUsadas = 0, desfasePos = NaN, ajusteGps = NaN;
    if (usarAcc) {
      let i0 = 0; while (tq[i0] < tIni) i0++;
      t = tq.slice(i0); a = aL.slice(i0);
      const vAcc = cumtrapz(t, a);
      let fn = null;
      if (cfg.fusion === 'nodos') {
        // posición GPS a lo largo de la pista: metros desde el reposo en stage, sobre la recta del recorrido
        let pG = null;
        if (latG.some(isFin)) {
          let la0 = 0, lo0 = 0, m0 = 0;
          let iR = iQ;
          while (iR >= 0 && tG[iR] >= t0 - 6 && vG[iR] > cfg.v_quieto) iR--;      // lecturas que ya traen movimiento
          for (; iR >= 0 && tG[iR] >= t0 - 6 && vG[iR] <= cfg.v_quieto; iR--)       // reposo en stage (máx. 6 s)
            if (tG[iR] <= t0 && isFin(latG[iR]) && isFin(lonG[iR])) { la0 += latG[iR]; lo0 += lonG[iR]; m0++; }
          if (!m0 && isFin(latG[iQ]) && isFin(lonG[iQ])) { la0 = latG[iQ]; lo0 = lonG[iQ]; m0 = 1; }
          if (m0) {
            la0 /= m0; lo0 /= m0;
            const mg = mPorGrado(la0), tFinA = t[t.length - 1];
            const ex = lonG.map(x => (x - lo0) * mg[1]), ny = latG.map(x => (x - la0) * mg[0]);
            let sx = 0, sy = 0;
            for (let i = 0; i < tG.length; i++) if (tG[i] > t0 && tG[i] < tFinA && isFin(ex[i]) && isFin(ny[i])) { sx += ex[i]; sy += ny[i]; }
            const nn = Math.hypot(sx, sy);
            if (nn > 20) {
              let latMax = 0;
              for (let i = 0; i < tG.length; i++) if (tG[i] > t0 && tG[i] < tFinA && isFin(ex[i]) && isFin(ny[i])) latMax = Math.max(latMax, Math.abs(ny[i] * sx - ex[i] * sy) / nn);
              if (latMax <= cfg.lateral_max_m) {
                pG = ex.map((x, i) => (x * sx + ny[i] * sy) / nn);
                // la posición debe contar la misma historia que la velocidad GPS (±20 %); si no, no se usa
                let k1 = -1, kL = -1, dV = 0;
                for (let i = 0; i < tG.length; i++) if (tG[i] > t0 && tG[i] < tFinA && isFin(pG[i])) {
                  if (k1 < 0) k1 = i; else dV += (vG[i] + vG[kL]) / 2 * (tG[i] - tG[kL]);
                  kL = i;
                }
                if (k1 < 0 || kL === k1 || Math.abs((pG[kL] - pG[k1]) - dV) > 0.2 * Math.max(dV, 30)) pG = null;
              }
            }
          }
        }
        fn = fusionNodos(t, vAcc, t0, tG, vG, pG, cfg);
      }
      const modelo = cfg.fusion === 'modelo' || (cfg.fusion === 'nodos' && !fn);
      const tc = [t[0]], ec = [0];
      if (!fn) {
        lag = isFin(cfg.latencia_gps_s) ? cfg.latencia_gps_s
          : estimarLatencia(tG, vG, t, vAcc, t0, t0 + 20, cfg.latencia_max_s, modelo);
        for (let i = 0; i < tG.length; i++) {
          const tg = tG[i] - lag;
          if (tg > t0 + 1e-3 && tg < t[t.length - 1]) { tc.push(tg); ec.push(vG[i] - interp1(t, vAcc, tg)); }
        }
      }
      let c, tcM;
      if (fn) {
        c = fn.c; lag = fn.lag; descartadasGps = fn.descartadas;
        fusionUsada = 'nodos'; posUsadas = fn.np; desfasePos = fn.b; ajusteGps = fn.costo;
      } else if (modelo && tc.length >= 4) {
        fusionUsada = 'modelo';
        // error = deriva lineal + error de escala (inclinación del auto, eje no perfecto)
        let vc = tc.map(x => interp1(t, vAcc, x));
        let x1 = tc.map(x => Math.max(x - t0, 0));
        let p = mc2(x1, vc, ec);
        // descartar lecturas GPS atípicas (saltos) y volver a ajustar
        const r0 = ec.map((e, i) => e - p[0] * x1[i] - p[1] * vc[i]);
        const lim = Math.max(0.5, 4 * 1.4826 * median(r0.map(Math.abs)));
        const ok = r0.map((r, i) => i === 0 || Math.abs(r) <= lim);
        const nOk = ok.filter(Boolean).length;
        if (nOk >= 4 && nOk < ok.length) {
          descartadasGps = ok.length - nOk;
          const f = (arr) => arr.filter((_, i) => ok[i]);
          tcM = f(tc); x1 = f(x1); vc = f(vc); const ecM = f(ec);
          p = mc2(x1, vc, ecM);
          ec.length = 0; ec.push(...ecM);
        } else tcM = tc;
        const res = ec.map((e, i) => (e - p[0] * x1[i] - p[1] * vc[i]) * cfg.peso_residuo);
        res[0] = 0;
        const r = interpMany(tcM, res, t);
        c = new Float64Array(t.length);
        for (let i = 0; i < t.length; i++) c[i] = p[0] * Math.max(t[i] - t0, 0) + p[1] * vAcc[i] + r[i];
      } else {
        fusionUsada = 'puntos';
        c = interpMany(tc, ec, t);
      }
      v = new Float64Array(t.length);
      for (let i = 0; i < t.length; i++) v[i] = Math.max(vAcc[i] + c[i], 0);
      metodo = 'GPS + acelerómetro';
    } else {
      t0 = t0g;
      const tc = [t0], vc = [0];
      for (let i = 0; i < tG.length; i++) if (tG[i] > t0 + 1e-3) { tc.push(tG[i]); vc.push(vG[i]); }
      t = range(t0, tc[tc.length - 1], dt);
      v = pchip(tc, vc, t).map(x => Math.max(x, 0));
      a = new Float64Array(t.length);
      for (let i = 0; i < t.length; i++) {
        if (i === 0) a[i] = (v[1] - v[0]) / dt;
        else if (i === t.length - 1) a[i] = (v[i] - v[i - 1]) / dt;
        else a[i] = (v[i + 1] - v[i - 1]) / (2 * dt);
      }
      lag = 0;
      metodo = 'Solo GPS';
    }

    // 6) Distancia y rollout
    const d = cumtrapz(t, v);
    const ro = cfg.rollout_ft * 0.3048;
    const tRo = ro > 0 ? cruce(t, d, ro) : t0;
    if (!isFin(tRo)) { R.mensaje = 'El vehículo no avanzó ni el rollout.'; return R; }

    // 7) Hitos
    const hitos = cfg.hitos.map(([nombre, D]) => {
      const tk = cruce(t, d, D);
      return isFin(tk) ? { nombre, dist_m: D, t: tk - tRo, v_kmh: interp1(t, v, tk) * 3.6 }
        : { nombre, dist_m: D, t: NaN, v_kmh: NaN };
    });
    const t_0_100 = cruce(t, v, 100 / 3.6) - t0;
    const t_0_60mph = cruce(t, v, 26.8224) - t0;
    const Df = cfg.distancia_final;
    const tF1 = cruce(t, d, Df - cfg.dist_trampa_m);
    let tFin = cruce(t, d, Df);
    const trampa = cfg.dist_trampa_m / (tFin - tF1) * 3.6;
    const completo = isFin(tFin);
    if (!completo) tFin = t[t.length - 1];

    // Lo más que se inclinó el teléfono del arranque a la meta: cuánto se apartó la vertical (dar vuelta no cuenta, solo cabecear o ladearse)
    let giroMax = giroQ ? 0 : NaN;
    if (giroQ) {
      const n = Math.hypot(...gvec), w = gvec.map(x => x / n);
      for (let i = 0; i < tA.length; i++) if (tA[i] >= t0 && tA[i] <= tFin) {
        const [x, y, z] = giroQ[i], p = x * w[0] + y * w[1] + z * w[2], g = Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (x * x + y * y + z * z - p * p)))) * 180 / Math.PI;
        if (g > giroMax) giroMax = g;
      }
    }

    // Estadísticas
    let amax = -Infinity, asum = 0, an = 0, vmax = 0;
    for (let i = 0; i < t.length; i++) {
      vmax = Math.max(vmax, v[i]);
      if (t[i] <= tFin) { amax = Math.max(amax, a[i]); asum += a[i]; an++; }
    }
    const est = {
      tiempo_total: tFin - tRo,
      distancia_total: d[d.length - 1],
      v_max_kmh: vmax * 3.6,
      a_max_g: amax / G0,
      a_prom_g: an ? asum / an / G0 : NaN,
    };

    const dG = []; for (let i = 1; i < tG.length; i++) dG.push(tG[i] - tG[i - 1]);
    const segH = []; let nSeg = 0;
    for (let i = 0; i < tG.length; i++) if (tG[i] >= t0 && tG[i] <= tFin) { nSeg++; segH.push(hG[i]); }
    const cal = {
      metodo,
      gps_hz: 1 / median(dG),
      acc_hz: accHz,
      n_gps_corrida: nSeg,
      hacc_mediana_m: median(segH),
      ruido_reposo: ruido,
      g_medida: Math.hypot(...gvec),
      latencia_gps_s: lag,
      fusion: fusionUsada,
      pos_gps_usadas: posUsadas,
      desfase_pos_m: desfasePos,
      gps_descartadas: descartadasGps,
      ajuste_gps: ajusteGps,       // qué tan bien cuadra el resultado con el GPS (~1 o menos: bien)
      giro_max_deg: giroMax,       // lo más que se inclinó el teléfono durante la corrida (NaN: sin giroscopio)
      mov_ignorados: prev.n,
      v_max_ignorado_kmh: prev.vmax * 3.6,
      dist_pos_m: NaN,
      dist_integrada_m: interp1(t, d, tFin),
    };
    if (latG.some(isFin)) {
      const ok = []; for (let i = 0; i < tG.length; i++) if (isFin(latG[i]) && isFin(lonG[i])) ok.push(i);
      const tt = ok.map(i => tG[i]), la = ok.map(i => latG[i]), lo = ok.map(i => lonG[i]);
      if (tt.length > 1) cal.dist_pos_m = haversine(interp1(tt, la, t0), interp1(tt, lo, t0), interp1(tt, la, tFin), interp1(tt, lo, tFin));
    }
    if (cal.gps_hz < 2 && !usarAcc) avisos.push('GPS a ~1 Hz sin acelerómetro: los tiempos son solo aproximados.');
    if (descartadasGps) avisos.push(`Se descartaron ${descartadasGps} lecturas GPS atípicas.`);
    if (cal.hacc_mediana_m > 10) avisos.push(`Precisión GPS baja (${Math.round(cal.hacc_mediana_m)} m).`);

    Object.assign(R, {
      ok: true, mensaje: 'OK',
      t: Array.from(t), v: Array.from(v), d: Array.from(d), a: Array.from(a),
      ejes: { arriba: gvec.map((x) => x / Math.hypot(...gvec)), adelante: Array.from(u) },   // en los ejes del teléfono: cómo iba puesto
      t0, tRo, tFin, tQ, hitos, t_0_100, t_0_60mph, trampa_kmh: trampa, completo, est, calidad: cal,
      gps: { t: tG.map(x => x - lag), v: vG.slice() },
    });
    return R;
  }

  // ------------------------------------------------------------ detección en vivo
  // Misma regla que buscarArranque, lectura por lectura.
  class DetectorVivo {
    constructor(cfg) {
      this.cfg = Object.assign(defaultConfig(), cfg || {});
      this.fase = 'espera';
      this.tPrev = NaN; this.vPrev = 0;
      this.tBajo = NaN; this.dSeg = 0; this.vMaxSeg = 0;
      this.dVivo = 0; this.tQuieto = 0; this.tConf = NaN; this.tArr = NaN;
      this.hitosVivo = [];
    }
    // Devuelve una lista de eventos
    feed(tN, vN) {
      const c = this.cfg, ev = [];
      if (!(tN > this.tPrev) && isFin(this.tPrev)) return ev;
      vN = Math.max(vN, 0);
      const dtg = isFin(this.tPrev) ? tN - this.tPrev : 0;
      const paso = (vN + this.vPrev) / 2 * dtg;
      if (this.fase === 'espera') {
        if (vN <= c.v_baja) {
          if (this.vMaxSeg >= c.v_corrida) ev.push({ tipo: 'ignorado', vmax: this.vMaxSeg, dist: this.dSeg });
          this.tBajo = tN; this.dSeg = 0; this.vMaxSeg = 0;
        } else if (isFin(this.tBajo)) {
          this.dSeg += paso; this.vMaxSeg = Math.max(this.vMaxSeg, vN);
          if (vN >= c.v_confirma && tN - this.tBajo <= c.t_confirma) {
            this.fase = 'corrida'; this.dVivo = this.dSeg; this.tConf = tN; this.tArr = this.tBajo;
            ev.push({ tipo: 'arranque', v: vN, dt: tN - this.tBajo, tBajo: this.tBajo });
          }
        }
      } else if (this.fase === 'corrida') {
        this.dVivo += paso;
        for (const [nombre, D] of c.hitos) {
          if (D <= c.distancia_final + 0.01 && this.dVivo >= D && !this.hitosVivo.includes(nombre)) {
            this.hitosVivo.push(nombre); ev.push({ tipo: 'hito', nombre });
          }
        }
        ev.push({ tipo: 'progreso', d: this.dVivo, v: vN });
        if (this.dVivo >= c.distancia_final + c.margen_final_m) { this.fase = 'fin'; ev.push({ tipo: 'fin', motivo: 'meta' }); }
        else {
          this.tQuieto = vN <= c.v_quieto ? this.tQuieto + dtg : 0;
          if (this.tQuieto >= c.t_parada_s) { this.fase = 'fin'; ev.push({ tipo: 'fin', motivo: 'detenido' }); }
          else if (tN - this.tConf > c.t_max_corrida) { this.fase = 'fin'; ev.push({ tipo: 'fin', motivo: 'tiempo' }); }
        }
      }
      this.tPrev = tN; this.vPrev = vN;
      return ev;
    }
  }

  // ------------------------------------------------------------ simulador
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /** Sesión completa: reposo, burnout, salida, alineación, stage y arranque. */
  function simularSesion(opts) {
    // Opciones "como en la pista" (apagadas por defecto; las prende fuente/pruebas/real.js):
    //   gps_vel_media_s: la velocidad GPS es el promedio de ese último tramo (S22 Ultra: 1 s)
    //   pos_ruido_m / pos_deriva_m: ruido de la posición GPS (suelto y que camina)
    //   incl_salto_deg / incl_yaw_deg: el teléfono se inclina y gira en su soporte al arrancar (con golpe)
    //   vib_corrida: vibración extra del acelerómetro durante la corrida; cuant: resolución del sensor
    //   rapido: auto de arrancones (60 ft en ~1.6 s)
    //   giro: entrega también el giroscopio (y el auto cabecea con inercia, no de golpe); incl_dur_s: lo que tarda el teléfono en inclinarse
    //   pista: largo real de la pista entre el oficial (0.984 = medida con pies de 30 cm); mueve los tiempos verdaderos
    //   gps_pegado_s: hasta cuántos s se queda pegado el GPS al arrancar (S22 Ultra: 1-3 s) antes de brincar
    const o = Object.assign({ gps_hz: 1, lag_gps: 0.25, seed: Date.now() & 0xffff, acc_hz: 60, stage_min: 0.8, stage_max: 3.0,
      gps_vel_media_s: 0, pos_ruido_m: 1.5, pos_deriva_m: 0, incl_salto_deg: 0, incl_yaw_deg: 0, vib_corrida: 0, cuant: 0, rapido: false,
      giro: false, giro_ruido: 1.5, giro_sesgo: 0.08, giro_escala: 0.01, incl_dur_s: 0.05, gps_pegado_s: 0, pista: 1 }, opts || {});
    const rnd = mulberry32(o.seed);
    const normal = (r) => () => { let u = 0, w = 0; while (!u) u = r(); w = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    const randn = normal(rnd);        // lo agregado después usa su propio azar, para que las sesiones de antes salgan iguales
    const dtS = 0.002, tMax = 90;
    let aT = 4.5 + 2.5 * rnd(), Pm = 90 + 90 * rnd(); const k = 3.5e-4, cr = 0.15;
    if (o.rapido) { aT = 9 + 4 * (aT - 4.5) / 2.5; Pm = 170 + 130 * (Pm - 90) / 90; }
    const vC = [14, 26, 38, 50].map(x => x * (0.9 + 0.2 * rnd()));
    const tB0 = 3, tB1 = tB0 + 3 + 2 * rnd(), vPull = (10 + 20 * rnd()) / 3.6;
    // En pista: del stage al arranque pasan ~0.8-3 s (encendido del árbol + reacción)
    const tStage = o.stage_min + (o.stage_max - o.stage_min) * rnd();
    const tRampa = 0.05 + 0.25 * rnd();          // qué tan brusco aplica la tracción
    const pitch = (0.1 + 0.5 * rnd()) * Math.PI / 180;   // "sentada" del auto por m/s^2
    const ts = [0], xs = [0], vs = [0], as = [0];
    let corte = -1, iC = 0, fase = 1, tF = 0, tPre = NaN, tStg0 = NaN, vi = 0, x = 0;
    for (let tt = dtS; tt <= tMax; tt += dtS) {
      let ai = 0;
      switch (fase) {
        case 1: ai = 0; if (tt >= tB1) fase = 2; break;
        case 2: ai = 3; if (vi >= vPull) fase = 3; break;
        case 3: ai = -4; if (vi <= 0) { fase = 4; tF = tt; } break;
        case 4: ai = 0; if (tt >= tF + 2) fase = 5; break;
        case 5: ai = 0.6; if (vi >= 0.8) { fase = 6; tF = tt; } break;
        case 6: ai = 0; if (tt >= tF + 1.5) fase = 7; break;
        case 7: ai = -0.8; if (vi <= 0) { fase = 8; tF = tt; } break;
        case 8: ai = 0; if (tt >= tF + 1) fase = 9; break;
        case 9: ai = 0.5; if (vi >= 0.5) { fase = 10; tF = tt; } break;
        case 10: ai = 0; if (tt >= tF + 0.6) fase = 11; break;
        case 11: ai = -0.8; if (vi <= 0) { fase = 12; tF = tt; tStg0 = tt; } break;
        case 12: ai = 0; if (tt >= tF + tStage) { fase = 13; tPre = tt; } break;
        default:
          if (iC < 4 && vi >= vC[iC]) { corte = tt + 0.25; iC++; }
          ai = tt < corte ? -cr - k * vi * vi : Math.min(aT * Math.min(1, (tt - tPre) / tRampa), Pm / Math.max(vi, 1)) - cr - k * vi * vi;
      }
      if (vi <= 0 && ai < 0) ai = 0;
      const vn = Math.max(vi + ai * dtS, 0);
      x += (vi + vn) / 2 * dtS; vi = vn;
      ts.push(tt); xs.push(x); vs.push(vi); as.push(ai);
      if (isFin(tPre) && tt > tPre + 30) break;
    }
    const T = ts[ts.length - 1];
    const xL = interp1(ts, xs, tPre);
    const xr = xs.map(q => q - xL);
    const ro = 0.3048, tRo = cruce(ts, xr, ro);
    const D = defaultConfig().hitos.map(h => h[1] * o.pista);
    const verdad = { t_arranque: tPre, t_ro_abs: tRo, t_hitos: D.map(Dj => cruce(ts, xr, Dj) - tRo), t_hitos_sin_ro: D.map(Dj => cruce(ts, xr, Dj) - tPre) };

    // GPS
    const gps = { t: [], v: [], hacc: [], lat: [], lon: [] };
    const rumbo = 2 * Math.PI * rnd(), lat0 = 28.6, lon0 = -106.1, mG = mPorGrado(lat0), derP = [0, 0];
    const rP2 = mulberry32(o.seed + 424242), pega = o.gps_pegado_s * rP2(), pV = 0.15 + 0.35 * rP2(), pP = 0.2 + 0.4 * rP2(), pAtras = 3 * rP2();
    for (let tg = 1 + rnd() / o.gps_hz; tg < T; tg += 1 / o.gps_hz) {
      const vt = o.gps_vel_media_s > 0
        ? (interp1(ts, xs, tg - o.lag_gps) - interp1(ts, xs, tg - o.lag_gps - o.gps_vel_media_s)) / o.gps_vel_media_s
        : interp1(ts, vs, tg - o.lag_gps);
      let vg = vt < 0.05 ? 0.15 * Math.abs(randn()) : Math.max(vt + 0.12 * randn(), 0);
      let xg = interp1(ts, xs, tg);
      if (pega > 0 && tg > tPre) {
        if (tg - tPre < pega) { vg *= pV; xg = xL + (xg - xL) * pP; }
        else { const q = Math.exp(-(tg - tPre - pega) / 0.8); vg *= 1 - 0.15 * q; xg -= pAtras * q; }
      }
      gps.t.push(tg); gps.v.push(vg); gps.hacc.push(4);
      const rP = [o.pos_ruido_m * randn(), o.pos_ruido_m * randn()];
      if (o.pos_deriva_m > 0) for (let i = 0; i < 2; i++) derP[i] += o.pos_deriva_m * Math.sqrt(1 / o.gps_hz) * randn();
      gps.lat.push(lat0 + (xg * Math.cos(rumbo) + rP[0] + derP[0]) / mG[0]);
      gps.lon.push(lon0 + (xg * Math.sin(rumbo) + rP[1] + derP[1]) / mG[1]);
    }
    // Acelerómetro en marco del teléfono (ángulo aleatorio)
    const ang = [(rnd() - 0.5) * 2 * Math.PI, (rnd() - 0.5) * Math.PI / 2, (rnd() - 0.5) * Math.PI / 2];
    const rz = q => [[Math.cos(q), -Math.sin(q), 0], [Math.sin(q), Math.cos(q), 0], [0, 0, 1]];
    const ry = q => [[Math.cos(q), 0, Math.sin(q)], [0, 1, 0], [-Math.sin(q), 0, Math.cos(q)]];
    const rx = q => [[1, 0, 0], [0, Math.cos(q), -Math.sin(q)], [0, Math.sin(q), Math.cos(q)]];
    const mm = (P, Q) => P.map((r, i) => Q[0].map((_, j) => r.reduce((s, _, kk) => s + P[i][kk] * Q[kk][j], 0)));
    const Rm = mm(mm(rz(ang[0]), ry(ang[1])), rx(ang[2]));
    const bias = [0.15 * randn(), 0.15 * randn(), 0.15 * randn()];
    const pend = (rnd() - 0.5) * 0.02 * G0;          // pendiente de la pista (±1%)
    const bw = [0, 0, 0];                             // deriva lenta del sensor
    const vib = [rnd(), rnd(), rnd()], ph = 2 * Math.PI * rnd();
    const acc = { t: [], ax: [], ay: [], az: [] };
    // El teléfono se mueve en su soporte al arrancar (opcional): cabecea, gira y luego cede en parte
    let slip = null;
    if (o.incl_salto_deg > 0 || o.incl_yaw_deg > 0) {
      slip = { p: (0.3 + 0.7 * rnd()) * o.incl_salto_deg * Math.PI / 180 * (rnd() < 0.8 ? 1 : -1), y: (rnd() - 0.5) * 2 * o.incl_yaw_deg * Math.PI / 180,
        t1: tPre + 0.1 + 0.2 * rnd(), t2: tPre + 3 + 5 * rnd(), queda: 0.6 * rnd() };
    }
    const cuantoSlip = (ta) => [Math.min(1, (ta - slip.t1) / o.incl_dur_s), ta > slip.t2 ? 1 - (1 - slip.queda) * Math.min(1, (ta - slip.t2) / 1.5) : 1];
    let aCab = as, gyr = null, giroEn = null;
    if (o.giro) {
      aCab = new Float64Array(as.length); const wn = 2 * Math.PI * 1.6;        // suspensión: 1.6 Hz, amortiguada a la mitad
      for (let i = 1, p = 0, q = 0; i < as.length; i++) { q += (wn * wn * (as[i] - p) - wn * q) * dtS; p += q * dtS; aCab[i] = p; }
      gyr = { t: [], a: [], b: [], g: [] };
      const rn = normal(mulberry32(o.seed + 777777)), ses = [0, 1, 2].map(() => o.giro_sesgo * rn()), esc = [0, 1, 2].map(() => 1 + o.giro_escala * rn());
      const cabeceo = (q) => [[Math.cos(q), 0, -Math.sin(q)], [0, 1, 0], [Math.sin(q), 0, Math.cos(q)]];
      const postura = (ta) => {                // del nivel del piso a los ejes del teléfono (los mismos giros que f, abajo)
        let fp = 0, fy = 0; if (slip && ta > slip.t1) { const [sube, cede] = cuantoSlip(ta); fp = slip.p * sube * cede; fy = slip.y * sube; }
        return mm(Rm, mm(cabeceo(fp), mm([[Math.cos(fy), Math.sin(fy), 0], [-Math.sin(fy), Math.cos(fy), 0], [0, 0, 1]], cabeceo(pitch * interp1(ts, aCab, ta)))));
      };
      giroEn = (ta) => {
        const M2 = postura(ta + 0.002), D = mm(postura(ta - 0.002), M2[0].map((_, j) => M2.map(r => r[j]))), k = 180 / Math.PI / 0.008;
        return [D[2][1] - D[1][2], D[0][2] - D[2][0], D[1][0] - D[0][1]].map((x, i) => Math.round((x * k * esc[i] + ses[i] + o.giro_ruido * (ta >= tPre ? 2 : 1) * rn()) * 10) / 10);
      };
    }
    for (let ta = 0; ta <= T; ta += 1 / o.acc_hz) {
      if (gyr) { const w = giroEn(ta); gyr.t.push(ta); gyr.a.push(w[0]); gyr.b.push(w[1]); gyr.g.push(w[2]); }
      const aLv = interp1(ts, as, ta), th = pitch * (o.giro ? interp1(ts, aCab, ta) : aLv);
      let f = [(o.giro ? aLv * Math.cos(th) : aLv) - G0 * Math.sin(th) + (ta >= tPre ? pend : 0), 0.15 * randn(), G0 * Math.cos(th) + (o.giro ? aLv * Math.sin(th) : 0)];
      if (slip && ta > slip.t1) {
        const [sube, cede] = cuantoSlip(ta);
        const fp = slip.p * sube * cede, fy = slip.y * sube;
        const x1 = f[0] * Math.cos(fy) + f[1] * Math.sin(fy), y1 = -f[0] * Math.sin(fy) + f[1] * Math.cos(fy);
        f = [x1 * Math.cos(fp) - f[2] * Math.sin(fp), y1, x1 * Math.sin(fp) + f[2] * Math.cos(fp)];
        if (ta - slip.t1 < 1.5 / o.acc_hz) { f[0] += 15 * randn(); f[1] += 15 * randn(); f[2] += 8 * randn(); }   // el golpe
      }
      for (let i = 0; i < 3; i++) bw[i] += 0.01 * Math.sqrt(1 / o.acc_hz) * randn();
      let extra = 0.25;
      if (ta >= tB0 && ta <= tB1) extra = 1.5;
      else if (ta >= tStg0 && ta < tPre) extra = 0.6;
      const s = 0.3 * Math.sin(2 * Math.PI * 31 * ta + ph);
      if (o.vib_corrida > 0 && ta >= tPre) extra = Math.max(extra, o.vib_corrida);
      const out = [0, 1, 2].map(i => Rm[i][0] * f[0] + Rm[i][1] * f[1] + Rm[i][2] * f[2] + bias[i] + bw[i] + 0.25 * randn() + (extra > 0.25 ? extra * randn() : 0) + s * vib[i]);
      if (o.cuant > 0) for (let i = 0; i < 3; i++) out[i] = Math.round(out[i] / o.cuant) * o.cuant;
      acc.t.push(ta); acc.ax.push(out[0]); acc.ay.push(out[1]); acc.az.push(out[2]);
    }
    return { gps, acc, gyr, verdad };
  }

  const api = { defaultConfig, procesar, DetectorVivo, simularSesion, cruce, interp1, haversine, G0 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DragCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
