# Lo que dicen los datos reales y qué probar después

## Primera prueba real (11 oct 2026, zip `dragtrim_20261011_143244`, rollout en la app 0.5 ft)

| | 60 ft | 1/8 (201 m) | 1/4 (402 m) | Velocidad 1/4 |
|---|---|---|---|---|
| Boleta | 2.650 | 9.339 @132.40 | 14.043 | 181.71 km/h |
| App | 2.653 | 9.476 @135.1 | 14.205 | trampa 166.8 |
| App − boleta | +0.003 | +0.137 | +0.162 | −14.9 km/h |

RT 0.622. El zip no está en el repo; si Daniel lo vuelve a mandar, guárdalo (ver skill
`dragtree-datos-reales`).

**Hallazgos de ese análisis**

- La distancia integrada coincide con la posición GPS (±2 m en 400 m): la fusión no está "inventando"
  distancia.
- El retraso del GPS estimado fue 0.52 s, pero los parciales de la boleta sugieren ~0.9–1.0 s. El
  modelo deriva+escala absorbió parte con una escala de −0.29 (muy grande: en simulación anda cerca de 0).
- Rollout y retraso son casi intercambiables con una sola corrida:
  - rollout 1.0 + retraso automático → −0.089 / +0.045 / +0.070
  - retraso 0.9 + rollout 0 → −0.004 / +0.020 / +0.030
- Acelerómetro: ruido en reposo ~2 m/s² (el soporte vibra), resolución 0.1 m/s², pico de 1.8 g.
- Velocidad de 1/4: GPS Doppler y posición dicen ~166–169 km/h; la boleta 181.71. La de 1/8 sí
  coincide (±2 %). La boleta no es coherente consigo misma (ver skill `arrancones`,
  `pista-y-boleta.md` §4). No ajustar a esa velocidad.

## Segunda prueba real (15 nov 2026, zip `dragtrim_20261115_154941`, rollout en la app 0 ft, app 0.8.3)

Datos en `fuente/pruebas/datos/reales/dragtrim_20261115_154941/` (zip, foto de la boleta, `boleta.txt`).
Mismo teléfono que la primera (Samsung S22 Ultra, Chrome) y misma pista (Autódromo Francisco Villa,
Chihuahua; cronometraje RaceAmerica T-Link inalámbrico). El auto patinaba al salir (pista con poca
tracción ese día). Boleta confirmada por Daniel.

| | 60 ft | 1/8 (201 m) | 1/4 (402 m) | Velocidad 1/4 |
|---|---|---|---|---|
| Boleta | 1.606 | 7.337 @155.74 | 11.385 | 193.96 km/h |
| App 0.8.3 (v2.3, rollout 0) | 1.777 | 7.580 @158.1 | 11.689 | trampa 185.5 |
| App − boleta | +0.171 | +0.243 | +0.304 | −8.5 km/h |
| v2.3 con rollout 1 ft | −0.129 | −0.057 | +0.004 | |
| **v2.4 con rollout 1 ft** | −0.058 | +0.041 | +0.109 | trampa 184.9 |
| v2.4, pista con pies de 30 cm, rollout 0.20 m | −0.031 | +0.012 | +0.029 | |
| v2.4, pista con pies de 30 cm, rollout 0.25 m | −0.053 | −0.010 | +0.007 | |

RT 0.769 (carril izquierdo; el derecho dio roja).

**Lo que se encontró (y cómo comprobarlo otra vez)**

1. **El teléfono se movió al arrancar.** Iba suelto, sin soporte (lo confirmó Daniel; para la siguiente lo
   pondrá en uno). A 0.22 s del arranque hay un golpe (una muestra
   de 34 m/s²), el giroscopio marca ~12° (es inclinación, no giro sobre la vertical: ver 25 dic) y desde ahí el acelerómetro marca
   ~25 % menos empuje que el GPS: integrando solo el acelerómetro el auto llega a 139 km/h, y el GPS
   dice 185. La parte "vertical" sube +1 m/s² mientras el auto acelera: las dos cosas cuadran con el
   teléfono inclinado ~10° (la punta hacia abajo) entre 1 y 5 s, y ~4° después. El tamaño de la fuerza
   medida (√(a² + g²), que no depende de la inclinación) sí coincide con el GPS.
2. **El modelo deriva + escala de la v2.3 no puede seguir eso** (un error que cambia a media corrida):
   dio escala +0.27 (en la primera prueba, −0.29; en simulación nunca pasa de 0.12), residuo 0.67 m/s y
   deformó la salida: por eso con rollout 0 "casi" empataba y con el rollout real quedaba 0.13 s corto
   en 60 ft. El retraso estimado (0.72 s) también salía inflado.
3. **Cómo mide el GPS del S22 Ultra** (Chrome): lecturas exactas cada 1.000 s. La **velocidad** es
   prácticamente la distancia entre dos posiciones seguidas (el promedio del último segundo), así que
   llega ~0.5–0.6 s atrasada. La **posición** llega a tiempo: en los primeros 2.5 s coincide con el
   acelerómetro corregido a ±0.03 s. Antes de moverse el GPS repite la misma posición exacta (se queda
   "pegado") y la primera lectura en movimiento no sigue la regla del promedio.
4. **Fusión por nodos (v2.4):** con una corrección lineal a tramos, la velocidad GPS sola, la posición
   GPS sola o las dos juntas dan la misma curva (retraso de la velocidad 0.58–0.64 s). El 60 ft cambia
   ±0.02 s según la separación de los nodos (1.5–4 s); 1/8 y 1/4 casi no cambian.
5. **Lo que sobra crece con la distancia** (60 ft ≈ 0, 1/8 +0.04, 1/4 +0.11 con rollout 1 ft): ningún
   rollout ni retraso lo quita, pero una **escala de distancia de ~0.984–0.99** sí. 0.984 = 30 / 30.48:
   como si la pista se hubiera medido con pies de 30 cm (60 ft = 18.0 m, 1/8 = 198 m, 1/4 = 396 m). Con
   eso y un rollout de 0.20–0.25 m (8–10 in, lo normal) los tres tiempos quedan en ±0.03 s. El GPS dice
   que al cruzar la meta de la boleta el auto iba en ~396 m. En la primera prueba el patrón era el
   mismo (+0.045 y +0.070 en 1/8 y 1/4 con rollout 1 ft). **Es una hipótesis con una corrida y media:**
   falta que Daniel pregunte o mida la pista (del haz de stage a la meta) y más boletas.
6. **La velocidad de 1/4 de la boleta (193.96) otra vez no cuadra:** el GPS marca 183–185.5 km/h durante
   2 s alrededor de la meta y el acelerómetro marca que el auto ya casi no acelera. La de 1/8 (155.74)
   coincide (app 155.0). Los sensores de trampa de esa pista se ponen a mano; no ajustar a esa velocidad.
7. El `primer_pico` (buscar el arranque en el primer empujón fuerte) salió de la simulación con
   vibración y auto rápido: el pico mayor podía caer después del primer cambio y el arranque quedaba
   1.4 s tarde. En esta corrida real no cambia nada.
8. MATLAB: `drag_procesar.m` tenía un error escondido desde la v2.3 (la variable `res` se usaba como
   vector y luego como estructura; en MATLAB eso truena en la rama 'modelo'). Se corrigió y por primera
   vez se comparó con Octave: da lo mismo que `dragcore.js` a 5e-10 s (`fuente/pruebas/octave/igual.sh`).

**Para repetir el análisis:** `node .claude/skills/dragtree-datos-reales/scripts/analizar.js
fuente/pruebas/datos/reales/dragtrim_20261115_154941/` (con `--cfg '{"fusion":"modelo","primer_pico":false}'`
sale lo de la 0.8.3) y `--cfg '{"rollout_ft":0.8}'` etc. Para probar otra escala de pista, cambiar
`hitos` y `distancia_final` en `--cfg`.

## La hora de cada lectura del GPS (24 dic 2026, 0.8.6)

La app pasa la hora de cada lectura (reloj del teléfono) a su propio reloj, y ese se detiene cuando el teléfono se duerme. Hasta la
0.8.5, después de bloquearlo cada lectura quedaba con la hora en que llegaba. En simulación (150 corridas, GPS a 1 Hz, error
típico): con su hora, 60 ft 15 ms y 1/4 28 ms; con la de llegada variando 0–250 ms, 44 y 102 ms. `origen()` en app.js lo corrige.
Cómo saber si una corrida vieja lo trae: en `drag_raw_gps` las lecturas deben ir separadas 1.000 s (±0.002); la del 15 nov está
bien. Si varían 0.05 s o más, esa corrida sirve menos para calibrar.

Sin acelerómetro ("Solo GPS") el retraso del GPS no se puede medir: el cruce del rollout sale ~0.3 s tarde (la reacción en Race
1 vs 1), aunque el 1/4 falla poco (22–41 ms típico).

## El giroscopio y el GPS pegado (25 dic 2026, algoritmo v2.5)

Daniel mandó las fotos de los QR de las tres corridas del 15 nov (los QR funcionan con fotos de verdad, y se leen aun
achicadas al 60 %). Dos no estaban en el proyecto y no tienen boleta:

| Corrida | Datos | App ese día | v2.4, rollout 1 | **v2.5, rollout 1** | v2.6, rollout 1 | Boleta |
|---|---|---|---|---|---|---|
| 1:25 p.m. (`20261115_132548`) | QR, sin giroscopio | 11.384 | 1.619 / 7.224 / 11.313 | 1.640 / 7.331 / 11.432 | 1.647 / 7.335 / 11.436 | — |
| 3:49 p.m. (`20261115_154941`) | zip, con giroscopio | 11.562 | 1.548 / 7.378 / 11.494 | 1.579 / 7.369 / 11.499 | 1.590 / 7.374 / 11.502 | 1.606 / 7.337 / 11.385 |
| 5:19 p.m. (`20261115_171925`) | QR, sin giroscopio | 11.473 | 1.565 / 7.213 / 11.395 | 1.578 / 7.308 / 11.489 | 1.558 / 7.282 / 11.463 | — |

1. **El GPS se queda pegado 1–3 s al arrancar** y luego brinca (en la de 5:19, 2.7 s y un brinco de ~40 m), distinto en cada
   corrida. Era la causa principal de que la app variara: esas lecturas jalaban el ajuste. La v2.5 ajusta primero sin ellas y
   después acepta las que cuadran. También retrasaba la búsqueda del arranque (hasta 0.45 s de error en 60 ft, en simulación).
2. **El giroscopio sí sirve para medir.** `alpha, beta, gamma` de `rotationRate` son los giros sobre x, y, z (la nota de noviembre
   los tomó por giro sobre la vertical). En la de 3:49, sin mirar la boleta: integrando solo el acelerómetro hasta los 5 s, la
   velocidad queda a ≤5 km/h del GPS, y la velocidad vertical, que debe ser 0, baja de 27 a ~1 km/h.
   El ajuste con el GPS mejora de 1.13 a 0.19.
3. **Precisión de la hora:** en las tres, las lecturas vienen cada 1.000 s (±5 ms); la hora del GPS no es el problema en el S22.
4. Las dos correcciones se eligieron con simulación y con el GPS, no con la boleta. **Con una sola boleta con giroscopio, la
   mejora real está vista, no demostrada.** El +0.11 del 1/4 no lo quita: sigue apuntando al largo de la pista.
5. El retraso del GPS se buscaba a saltos de 0.02 s, y un redondeo mínimo movía el resultado hasta 8 ms; ahora se afina.

### Las tres con giroscopio (fotos de los QR de la 0.8.8, misma noche; las tres se leyeron completas)

Rollout 1 ft, 60 ft / 1/8 / 1/4 y trampa del 1/4:

| Corrida | Con giroscopio (lo que da la app) | Sin giroscopio | Inclinación del teléfono | Retraso GPS |
|---|---|---|---|---|
| 1:25 p.m. | 1.747 / 7.365 / 11.447 @ 194.8 | 1.647 / 7.335 / 11.436 | 16° | 0.00 s |
| 3:49 p.m. | 1.590 / 7.374 / 11.503 @ 184.7 | 1.564 / 7.391 / 11.505 | 14° | 0.57 s |
| 5:19 p.m. | 1.587 / 7.286 / 11.470 @ 187.5 | 1.558 / 7.282 / 11.463 | 21° | 0.77 s |

- **El teléfono se fue hacia atrás en las tres**, en el primer segundo y medio, y se quedó así casi toda la corrida: iba suelto en la
  guantera (Daniel, 25 dic). En la de 1:25 iba además de lado (la parte de arriba hacia la izquierda).
- **La corrección está comprobada sin GPS ni boleta:** el carro no vuela, así que la velocidad vertical integrada del acelerómetro debe
  dar ~0. A los 3 s, sin giroscopio daba 11 / 10 / 19 km/h; con él, −0.3 / −2.9 / −0.9. Por eso, de los dos 60 ft de la de 1:25 el creíble
  es 1.747, no 1.647.
- **El 1/4 casi no depende del giroscopio (≤ 0.011 s); el 60 ft sí:** 0.03 s en dos corridas y 0.10 s en la de 1:25. No hay boleta de esa para
  confirmarlo.
- **El retraso del GPS cambia de una corrida a otra en el mismo teléfono y el mismo día** (0 a 0.77 s). El 0 de la de 1:25 es real: con
  0.2 s o más el ajuste con el GPS se dispara (de 0.6 a más de 3). No se puede calibrar una vez y dejarlo fijo; hay que estimarlo en cada una.
- `giro_max_deg` contaba también lo que gira sobre la vertical (24° en la de 1:25, cuando se inclinó 16°). Desde la 0.8.9 es solo lo que se
  aparta la vertical, del arranque a la meta. No entra al cálculo: los tiempos no cambian.
- **Decisión de Daniel (25 dic):** no afinar el cálculo para un teléfono suelto; de ahora en adelante irá fijo. Idea guardada para revisar
  con las ~10 pasadas: usar "velocidad vertical = 0" para corregir lo que le falte al giroscopio (en la de 3:49 sobran ~2°).

### Las dos corridas con boleta juntas (25 dic 2026)

Daniel recuperó de su historial la del 11 de octubre (QR de la 0.8.8; sin giroscopio, el teléfono parado y vibrando 2 m/s² en reposo).
Con el rollout de 0.5 de ese día, la app de entonces (beta 0.4) daba +0.003 / +0.137 / +0.162 s contra la boleta; la de hoy, +0.018 / +0.062 / +0.076.

| Rollout | 11 oct (60 ft / 1/8 / 1/4) | 15 nov 3:49 | RMS 60 ft | RMS todo |
|---|---|---|---|---|
| 0.5 | +0.018 / +0.062 / +0.076 | +0.062 / +0.115 / +0.195 | 0.046 | 0.104 |
| 0.7 | −0.031 / +0.012 / +0.027 | +0.027 / +0.080 / +0.160 | 0.029 | 0.076 |
| 1.0 | −0.094 / −0.050 / −0.035 | −0.016 / +0.037 / +0.118 | 0.067 | 0.068 |

- El 60 ft pide 0.57 ft en una y 0.88 en la otra. **Recomendación a Daniel: 0.7 mientras tanto** (antes se le dijo 1, con una sola boleta).
- En las dos, después de cuadrar el 60 ft, el error crece con la distancia (1/4: +0.058 y +0.133). `calibrar.js` con las dos: lo mejor es rollout
  0.53 y pista de 395.9 m (RMS 0.046 s contra 0.066 con la pista oficial). Apoya lo de los pies de 30 cm, pero con 2 corridas no se
  puede validar: no se cambia nada en la app.

## Métodos numéricos: qué ayudó y qué no (25 dic 2026, algoritmo v2.6)

Daniel, que lleva métodos numéricos en la carrera, preguntó qué tanto de eso servía aquí. Se probó en una copia aparte: 12
escenarios de pista × 70 corridas nuevas (con arranques en dos escalones y en S, como los reales, para no comprobar el método con
un simulador hecho a su medida) y las tres corridas del 15 nov.

| Método | Resultado | Decisión |
|---|---|---|
| Curva del arranque (mínimos cuadrados, solo sube, Huber) | Cruce de 1 ft 28 → 20 ms, 60 ft y 1/4 −12 % (RMS); en ningún escenario empeora de forma clara. Corrida con boleta: 60 ft de −0.028 a −0.016 s; 1/8 y 1/4 casi igual | Puesta (v2.6) |
| Fusión tipo Kalman con suavizado (covarianzas) en vez de nodos | Con GPS pegado, 1/4 de 39 a 16 ms; sin giroscopio empeora 60 ft, y movió la corrida de 5:19 más de 0.1 s con mal ajuste (2.7) | Volver a verla con las ~10 boletas |
| Matriz de covarianza al calibrar (los errores de 1/8 y 1/4 van juntos: correlación 0.93; 60 ft y 1/8: 0.69) | Largo de la pista a ±0.3 m con 10 pasadas, contra ±0.5 m sin ella | Usarla ese día si hace falta |
| Cálculo 4 veces más fino; eje "adelante" con vectores propios | Menos de 1 ms de mejora | No |
| "±" de cada corrida quitando una lectura del GPS a la vez | No distingue las buenas de las malas en 60 ft | No |

- **Primer movimiento** (rollout 0 y 0–100): con la vibración de la pista la curva lo da mejor (los peores casos bajan de
  130–320 a 60–160 ms; con arranque en S siguen en ~240), pero con un teléfono que casi no vibra la recta del frente gana (10 contra 23 ms). Por eso `curva_ruido` = 0.7 m/s²
  decide; en las tres corridas reales el teléfono vibró 1.0–1.3.
- **El último paso de la búsqueda se afina con una parábola.** Sin eso, los redondeos del QR brincaban el inicio un paso entero (0.01 s) y
  movían los tiempos más de 2 ms en 24 de 480 casos; con ella, 8 de 480 (la v2.5, 9 de 480).

## Qué falta

- Confirmar el largo de la pista (del haz de stage a la meta) y juntar más boletas; si mide 396 m, un ajuste de "pista" en
  la app.
- Las ~10 pasadas con boleta que Daniel piensa dar en su próximo evento: con eso `calibrar.js` decide rollout y largo de la pista.
- A Daniel se le recomendó rollout 0.7 (25 dic, con dos boletas) y el teléfono fijo.

## Calibrar con boleta (función acordada para la app)

Diseño propuesto (pedir visto bueno a Daniel antes de hacerlo):

- En el historial, en cada corrida: "Agregar boleta" (60 ft, 1/8, 1/4 y velocidades; reacción opcional).
- Con 3+ corridas con boleta del mismo teléfono: "Calibrar" busca el rollout (0–1.5 ft) y la escala de
  la pista que minimizan el RMS de los tiempos, como `calibrar.js`, y muestra el error
  antes/después y la validación dejando una fuera.
- Guarda el resultado en Ajustes y permite volver a lo de fábrica.
- Las velocidades no entran a la calibración (ver arriba).
- Guardar las boletas dentro de cada corrida en IndexedDB (campo nuevo, opcional) para no romper el
  historial existente; incluirlas en el zip exportado (`boleta_*.json`).

## Otras ideas

- **Trampa**: la app calcula la trampa con la velocidad integrada; compararla siempre con el GPS
  Doppler cerca de la meta (`analizar.js` lo muestra). Si difieren más de ~3 %, avisar en la corrida.
- **Soporte del teléfono**: pedir a Daniel que lo ponga firme (o en el piso/consola) y siempre en el
  mismo lugar; el ruido de 2 m/s² empeora la gravedad medida y el inicio.
- **GNSS externo** 10–25 Hz: con 10 Hz el error "solo GPS" baja mucho y la fusión mejora (ver
  `mc.js` con 10 Hz). Web Bluetooth solo en Android Chrome; iPhone necesita app nativa.
- **Más lecturas del GPS del teléfono** (Daniel, 28 oct: a ratos marca 2 Hz; ¿se puede fijar en 2–3?): desde la web
  no se puede pedir más (ya va `enableHighAccuracy: true, maximumAge: 0`; el navegador decide). En simulación casi no
  ayuda: 1/4 con acelerómetro, prom/peor en ms, retraso 0.6 s: 1 Hz 13/36, 2 Hz 12/28, 3 Hz 13/39, 5 Hz 11/38,
  10 Hz 9/39 (60 sesiones, semillas 5000+). Lo que pesa en la realidad es el retraso/filtro del GPS del teléfono y el
  rollout (+0.14/+0.16 s), no las lecturas por segundo; un GNSS externo ayuda sobre todo porque no trae ese retraso.
- **Dos teléfonos en el mismo auto**: promediar o comparar ayuda a separar errores del teléfono de
  errores de la boleta.
