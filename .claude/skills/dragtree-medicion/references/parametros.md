# Parámetros del algoritmo (`defaultConfig()` en dragcore.js = `drag_config.m`)

Unidades: s, m/s, m, m/s². Lo que el usuario cambia en Ajustes está marcado con ★ (`cfgActual()` en
`app.js`); lo demás solo se cambia en código.

| Parámetro | Valor | Qué controla | Si lo subes / bajas |
|---|---|---|---|
| ★ `rollout_ft` | 1.0 (Ajustes: 0–2 en décimas) | Pies que rueda antes de que corra el reloj | Más rollout = todos los tiempos más cortos (~0.1 s por medio pie en el simulador) |
| ★ `distancia_final` | 402.336 o 201.168 | Meta | — |
| `hitos` | 60, 330, 1/8, 1000, 1/4 ft | Parciales | No agregar sin revisar `app.js` (exportar usa estos nombres) |
| `dist_trampa_m` | 20.1168 (66 ft) | Zona de velocidad de trampa | Igual que la pista; no cambiar |
| `v_baja` | 1.0 | "Casi detenido" para el arranque | Más alto: confunde la alineación con arranque |
| ★ `v_confirma` | 50 km/h | Velocidad que confirma un arranque | Más bajo: un burnout largo podría contar |
| ★ `t_confirma` | 8 s | Tiempo máximo para llegar a `v_confirma` | — |
| `v_corrida` | 3.0 | Referencia interna para ubicar el arranque y contar movimientos previos | — |
| `v_quieto`, `t_parada_s` | 0.5, 5 | Fin por detenido (en vivo) | — |
| `umbral_mov` | 0.35 | Aceleración mínima para ver el arranque | Con soporte que vibra (ruido ~2) manda `4·ruido` |
| ★ `usar_acc` | true | Fusión con acelerómetro | false = solo GPS (décimas de error) |
| `fs` | 100 | Rejilla de cálculo (Hz) | — |
| `suavizado_s` | 0.10 | Promedio móvil del acelerómetro | Más = menos ruido pero inicio más borroso |
| `ventana_fwd_s` | 1.5 | Ventana para hallar el eje adelante (detección básica) | — |
| `refinar_inicio` | true | Inicio por la recta del frente de subida | false = detección básica (peor) |
| `reposo_s` | 0.7 | Reposo en stage para medir la gravedad | Si el stage es más corto, usa lo que haya |
| `pre_integracion_s` | 0.2 | Integra desde un poco antes del inicio | — |
| `primer_pico` | true | El arranque se busca en el primer empujón fuerte (≥ 50 % del pico), no en el pico mayor | false = como la v2.3: con vibración fuerte puede tomar un pico después del primer cambio |
| `busca_antes_s` | 2.5 | Si el reposo de siempre (3 a 1 s antes de la última lectura quieta del GPS) trae movimiento, busca el reposo hasta estos s antes y el arranque desde ahí | 1 = como la v2.4: con el GPS pegado falla hasta 0.45 s en 60 ft |
| `curva_arranque` | true | Ajusta el empujón del arranque a una curva que solo sube (v2.6) | false = como la v2.5 |
| `curva_vent_s`, `curva_paso_s` | 0.8, 0.1 | Cuánto del arranque se ajusta y cada cuánto puede cambiar de pendiente | 0.4 s da un poco peor; 0.6 y 0.8, casi igual |
| `curva_suave` | 1 | Castigo a los cambios bruscos de pendiente | De 0.2 a 4 cambia menos de 2 ms |
| `curva_cola` | 0.10 | Lo que sube antes de esta parte del empujón no cuenta como primer movimiento | 0 = el primer movimiento puede salir hasta 0.4 s antes |
| `curva_ruido` | 0.7 | Si el teléfono vibra menos que esto (m/s²), el primer movimiento lo da la recta del frente | Con más, los arranques en dos escalones salen hasta 0.07 s antes |
| `usar_giro` | true | Endereza el acelerómetro con el giroscopio, si viene y si el GPS queda explicado igual o mejor | false = como sin giroscopio |
| `fusion` | 'nodos' (v2.4) | Corrección lineal a tramos ajustada a la velocidad GPS (con retraso) y a la posición GPS | 'modelo' = v2.3 (deriva + escala + 50 % del residuo; falla si el teléfono se mueve en el soporte); 'puntos' pasa por cada lectura |
| `nodo_s` | 3.0 | 'nodos': cada cuánto puede cambiar la pendiente de la corrección | Menos = sigue cambios más rápidos pero mete más ruido del GPS (en la corrida real, 1.5–4 mueve el 60 ft ±0.02 s) |
| `suave_nodos` | 2.0 | 'nodos': qué tanto se castigan los quiebres de la corrección | — |
| `sigma_v`, `sigma_p` | 0.3 m/s, 1.5 m | 'nodos': error típico de la velocidad y de la posición GPS (pesos) | `sigma_p` enorme = no usar la posición |
| `sigma_b` | 2.0 m | 'nodos': cuánto puede estar corrida la posición de reposo | — |
| `t_min_v`, `t_min_p` | 0.3, 0.2 s | 'nodos': desde cuándo cuentan las lecturas después del arranque | — |
| `gps_firme_s` | 3.0 | 'nodos': las lecturas de los primeros s (GPS pegado) no entran a la primera pasada | 0 = todas de una vez, como la v2.4 |
| `lim_ini_v`, `lim_ini_p` | 1.5 m/s, 3 m | 'nodos': cuánto se pueden apartar esas lecturas para contar en la segunda | — |
| `latencia_pos_s` | 0 | Retraso de la posición GPS | En el S22 Ultra la posición llega a tiempo; sin probar en iPhone |
| `lateral_max_m` | 15 | Si el recorrido se sale más de eso de una recta, no se usa la posición | — |
| `peso_residuo` | 0.5 | Solo 'modelo': cuánto se cree al residuo de cada lectura GPS | 0 = solo el modelo suave; 1 = cada lectura |
| `latencia_gps_s` | NaN (estimar) | Retraso de la **velocidad** GPS | Un número lo fija. Se busca de 0.02 en 0.02 y se afina con una parábola |
| `latencia_max_s` | 1.0 | Hasta dónde busca el retraso | En el S22 Ultra sale ~0.6 s (la velocidad es el promedio del último segundo) |
| `margen_final_m` | 15 | Metros extra tras la meta antes de cortar (en vivo) | — |
| `t_max_corrida` | 60 | Corte de seguridad (en vivo) | — |
| `t_inicio_busqueda` | −∞ | La app pone el arranque en vivo − 0.5 s | Evita confundir movimientos anteriores |

## Lo que devuelve `procesar()`

`R.ok`, `R.mensaje`, `R.avisos[]`, series `t v d a`, `t0` (inicio del movimiento), `tRo` (cruce del
rollout), `tFin`, `hitos[{nombre, dist_m, t, v_kmh}]` (t desde el rollout, v instantánea en la línea),
`trampa_kmh` (solo para la meta elegida), `t_0_100`, `t_0_60mph`, `est`, `calidad` (`metodo`,
`gps_hz`, `acc_hz`, `hacc_mediana_m`, `ruido_reposo`, `g_medida`, `latencia_gps_s`, `fusion` ('nodos' /
'modelo' / 'puntos'), `pos_gps_usadas`, `desfase_pos_m`, `gps_descartadas`, `ajuste_gps` (qué tan bien cuadra con el GPS: ~1 o menos, bien),
`giro_max_deg` (lo más que se inclinó el teléfono; NaN si no se usó el giroscopio),
`mov_ignorados`, `dist_pos_m`, `dist_integrada_m`), `gps` (puntos GPS ya corridos por el retraso).

## Lo que guarda la app de cada corrida (IndexedDB 'dragtrim')

`raw.gps` (desde 20 s antes del arranque), `raw.acc` y `raw.gyr` (desde 8 s antes), `cfg`, resultados y
`calidad`. "Recalcular" corre `procesar()` otra vez sobre `raw` con los ajustes actuales.
Exportar arma el zip: `drag_raw_gps_*.csv` (t_s, lat, lon, v_mps, hacc_m), `drag_raw_acc_*.csv`
(t_s, ax, ay, az, con gravedad, m/s²), `drag_raw_gyro_*.csv` (t_s, alpha_dps, beta_dps, gamma_dps = giro sobre x, y, z), `drag_raw_meta_*.json` (distancia_final, t_inicio_busqueda,
rollout_ft), `drag_trim_result_*.csv` y `DRAGPACK_*.txt` (resultado en base64). Los tiempos `t_s` son
segundos del reloj interno del navegador, no hora del día.
