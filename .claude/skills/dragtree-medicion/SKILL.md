---
name: dragtree-medicion
description: Cómo mide Drag Tree los tiempos de arrancones (dragcore.js y su gemelo drag_procesar.m) y cómo cambiar el algoritmo sin perder precisión. Úsala antes de tocar dragcore.js, drag_procesar.m, la detección del arranque, el rollout, la fusión GPS + acelerómetro, el retraso del GPS, la velocidad de trampa o el simulador; también cuando Daniel pregunte por qué la app da distinto que la boleta, qué tan precisa es, o pida ideas para medir mejor (calibrar con boleta, GNSS externo, otro teléfono).
---

# Medición en Drag Tree

El algoritmo vive en dos lugares que dan lo mismo: `fuente/app/src/dragcore.js` (la app) y
`fuente/matlab/drag_procesar.m` (MATLAB Mobile). Versión del algoritmo: **v2.6** (25 dic 2026: curva del
arranque; la v2.5, del mismo día y sin publicar aparte: giroscopio, fusión en dos pasadas para el GPS pegado y retraso fino; la fusión por nodos es de la v2.4, 15 nov 2026; la v2.3 sigue
disponible con `fusion: 'modelo', primer_pico: false`).

## Cómo mide, paso a paso (`procesar(gps, acc, cfg, gyr)`)

| Paso | Función (JS) | Qué hace | Por qué |
|---|---|---|---|
| 1 | limpieza | Ordena el GPS, quita lecturas inválidas (iOS manda −1) y repetidas | — |
| 2 | `buscarArranque` | Arranque real = salir de ≤1 m/s y llegar a 50 km/h en ≤8 s | Ignora burnout, salida del burnout, alineación y stage; se puede armar antes del burnout |
| 2b | `enderezar` | Con el giroscopio pone cada lectura del acelerómetro en la postura que el teléfono tenía en el stage. Se calcula con y sin él, y se usa si el GPS queda explicado igual o mejor | El teléfono se inclina 12–14° al arrancar y la gravedad se cuela como aceleración |
| 3 | gravedad + `refinarInicio` | Gravedad = mediana del reposo justo antes (0.7 s en stage); eje "adelante" = dirección media de la aceleración; inicio = cruce en cero de la recta del frente de subida (20–80 % del pico) | El teléfono va en cualquier posición; el inicio sale con ~10 ms de error en simulación. Si el GPS se pega y avisa tarde, el reposo y el arranque se buscan más atrás (`busca_antes_s`) |
| 3b | `curvaArranque` | El empujón de los primeros 0.8 s se ajusta por mínimos cuadrados a las lecturas crudas con una curva a tramos que solo sube (pesos de Huber) y reemplaza a la aceleración ruidosa. También da el primer movimiento, salvo que el teléfono vibre poco (`curva_ruido`): ahí la recta del paso 3 es más fina | Cerca de la mitad del error que quedaba nacía en el primer pie, donde el ruido del sensor pesa más que nada y el GPS no ayuda |
| 4 | integración | Integra la aceleración longitudinal desde 0.2 s antes del inicio | Resolución fina (60 Hz) que el GPS de 1 Hz no tiene |
| 5 | `fusionNodos` | Corrige la velocidad integrada con una curva lineal a tramos (nodo cada 3 s, 0 en el arranque) ajustada por mínimos cuadrados a la **velocidad GPS** (con su retraso, que se busca en 0–1 s) y a la **posición GPS** a lo largo de la pista (a tiempo). Primero solo con las lecturas de después de 3 s; las del principio entran si cuadran, y se descartan saltos | El error del acelerómetro cambia a media corrida cuando el teléfono se mueve (corrida real del 15 nov: 10° de inclinación al arrancar); el modelo deriva + escala de la v2.3 no lo sigue |
| 6 | `cumtrapz` | Distancia = integral de la velocidad ya corregida | La posición GPS sola, a 1 Hz, no da el instante exacto; entra al ajuste del paso 5 |
| 7 | `cruce` | Instante exacto de cada hito por interpolación; tiempos desde el cruce del rollout | Como la pista: el ET arranca al destapar el stage |

Sin acelerómetro usable cae a "Solo GPS" (PCHIP sobre el GPS): errores de décimas.
`DetectorVivo` aplica la misma regla del paso 2 lectura por lectura (pantalla de medición en vivo);
si cambias una, cambia la otra.

Parámetros, valores y efecto de cada uno: `references/parametros.md`.

## Qué tan preciso es (lo que sabemos)

- **Simulación clásica** (`mc.js`, `inicio.js`): inicio ~10 ms, 60 ft ~8 ms, 1/4 ~11–14 ms (peor ~45 ms).
- **Simulación "como en la pista"** (`real.js`: velocidad GPS promediada, vibración, teléfono que se
  inclina): 60 ft 10–21 ms, 1/4 12–21 ms (peor 30–82) con giroscopio; sin él, 1/4 17–38 ms. Antes de la v2.5, con el GPS pegado el
  peor caso pasaba de 400 ms en 60 ft.
  Valores de referencia exactos: `references/referencia-pruebas.md`.
- **Realidad** (dos corridas con boleta, mismo S22 Ultra, Autódromo Francisco Villa): con la v2.6 y
  rollout 1 ft, la del 15 nov da 60 ft −0.02, 1/8 +0.04, 1/4 +0.12 s (v2.4: −0.06 / +0.04 / +0.11). Lo que sobra crece con la
  distancia como si la pista estuviera medida con pies de 30 cm (1/4 = 396 m); con eso y rollout
  0.2–0.25 m queda en ±0.03 s. Es **una** corrida: pista, no ajuste. Todo en
  `references/hallazgos-reales.md`; léelo antes de proponer cambios al algoritmo.

## Cambiar el algoritmo

- **Mide antes y después.** En `fuente/pruebas/`: `node mc.js`, `node inicio.js '[{}]'`, `node spike.js` y `node real.js`,
  contra `references/referencia-pruebas.md`. `inicio.js` acepta variantes de cfg para comparar ideas sin tocar código:
  `node inicio.js '[{}, {"peso_residuo": 0.3}]'`. Si algo empeora más de ~2 ms en promedio o ~10 ms en el peor caso, tiene
  que haber una razón que lo valga.
- **Las boletas mandan sobre la simulación** (skill `dragtree-datos-reales`): un cambio que mejora la simulación y empeora
  las corridas reales no sirve.
- **JS y MATLAB iguales.** El mismo cambio en `dragcore.js` y `drag_procesar.m` (y `drag_config.m` si es un parámetro);
  luego regenera el archivo único con
  `python3 .claude/skills/dragtree-medicion/scripts/unir_matlab.py` (con `--revisar` solo comprueba), revisa la estructura
  con `python3 fuente/pruebas/mcheck.py fuente/matlab/*.m` y compara los números con `bash fuente/pruebas/octave/igual.sh`
  (27 sesiones, deben coincidir a menos de 1e-6 s). Usa Octave si está; si no, `mini_matlab.js`, que no necesita instalar nada.
- **Si el simulador no tiene la condición que buscas,** agrégala a `simularSesion` como opción apagada; si cambias lo que
  da por defecto, los números de referencia dejan de servir. Ya existen (las usa `real.js`): `gps_vel_media_s`,
  `pos_ruido_m`, `pos_deriva_m`, `incl_salto_deg`, `incl_yaw_deg`, `vib_corrida`, `cuant`, `rapido`, `giro`, `incl_dur_s`, `gps_pegado_s`, `pista`. Lo que se agregue debe usar
  su propio azar (como `gps_pegado_s`), o cambian las sesiones de siempre.
- **El historial de Daniel guarda los datos crudos** y "Recalcular" los procesa con el algoritmo nuevo: los campos de `R` y
  `run` que usa `app.js` (hitos, calidad, trampa_kmh, t_rollout, serie, gpsPts) tienen que seguir existiendo.
- Lo que se aprenda va en `references/hallazgos-reales.md`; si cambian las pruebas a propósito, también en
  `referencia-pruebas.md`.

## Ideas para medir mejor (en orden de lo que más promete)

Detalles y cómo probar cada una en `references/hallazgos-reales.md`.

1. **Largo real de la pista** (hipótesis del 15 nov): si se confirma que el Autódromo Francisco Villa
   está medido con pies de 30 cm, un ajuste "pista" (escala de distancias 0.984) quita +0.03/+0.10 s.
   Falta que Daniel lo confirme (preguntar en la pista o medir) y más boletas.
2. **Calibrar con boleta** (ya acordado): rollout y largo de la pista con 3+ corridas. `calibrar.js` ya lo hace fuera de la
   app; Daniel piensa dar ~10 pasadas con boleta en su próximo evento (dicho el 25 dic 2026).
3. **Inclinación del teléfono con el propio acelerómetro** (solo serviría sin giroscopio; con él ya está resuelta): mientras el auto empuja fuerte, el tamaño
   de la fuerza medida (√(a² + g²)) no depende de la inclinación. Probado el 15 nov: mejora la salida
   cuando el teléfono se movió, pero mete ruido cuando no; quedó fuera (la fusión por nodos ya lo corrige).
4. **Montaje del teléfono**: ruido en reposo ~2 m/s² por vibración del soporte; un soporte firme
   mejora la gravedad medida y el inicio.
5. **GNSS externo 10–25 Hz por Bluetooth** (como Dragy/RaceBox): con Web Bluetooth funciona en Android
   Chrome; en iPhone Safari no existe Web Bluetooth (haría falta la app nativa con Capacitor).

## Caminos ya descartados

- **Buscar también el retraso de la posición GPS** (por si la hora del GPS viene corrida, como permite Android): en simulación
  salva los teléfonos con la hora mal, pero con el GPS pegado del S22 empeora el 1/4 de 28 a 43–69 ms. En las tres corridas
  del S22 la hora viene bien (±5 ms). Solo si aparece un teléfono que la traiga mal.
- Tratar la velocidad GPS como el promedio del último segundo dentro del ajuste: no mejora nada medible. Nodos más juntos,
  más separados o más rígidos: igual o peor.
- Ajustar el algoritmo para empatar **una** boleta: rollout, retraso y largo de la pista se compensan entre sí.
- Ajustar a la velocidad de 1/4 de las boletas (181.7 y 193.96 km/h): en las dos corridas sale 5–9 % arriba del GPS, que
  marca que el auto ya casi no acelera en la meta; la de 1/8 sí coincide.
- Volver al modelo deriva + escala como principal: con el teléfono inclinándose 10° dio escala 0.27 (antes −0.29) y movió
  el 60 ft más de una décima.
