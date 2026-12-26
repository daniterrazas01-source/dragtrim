# Valores de referencia de las pruebas del algoritmo

Salida de las pruebas con el algoritmo **v2.6** (25 dic 2026: la v2.5 más la curva del arranque). Las
semillas son fijas, así que deben salir **idénticas** mientras no cambie el algoritmo ni el simulador.
Si salen distintas sin que hayas tocado nada, algo cambió por accidente. (Los valores de la v2.5, la v2.4 y la v2.3
están en el historial de git de este archivo; con `{"fusion":"modelo","primer_pico":false}` el algoritmo de
la v2.3 se reproduce idéntico.)

## `node mc.js` (error medio / peor, en s; 40 sesiones por renglón)

```
GPS 1 Hz, retraso 0.25s: vivo OK 40/40, fusión 40/40, max err t0 0.04s
  60ft    fus 0.008/0.025   soloGPS 0.027/0.135
  330ft   fus 0.013/0.035   soloGPS 0.037/0.146
  1/8     fus 0.013/0.036   soloGPS 0.036/0.142
  1000ft  fus 0.011/0.030   soloGPS 0.038/0.148
  1/4     fus 0.010/0.030   soloGPS 0.038/0.142
GPS 1 Hz, retraso 0.6s: vivo OK 40/40, fusión 40/40, max err t0 0.04s
  60ft    fus 0.009/0.029   soloGPS 0.029/0.116
  330ft   fus 0.013/0.042   soloGPS 0.031/0.133
  1/8     fus 0.013/0.041   soloGPS 0.033/0.144
  1000ft  fus 0.011/0.034   soloGPS 0.033/0.149
  1/4     fus 0.010/0.033   soloGPS 0.033/0.158
GPS 10 Hz, retraso 0.3s: vivo OK 40/40, fusión 40/40, max err t0 0.03s
  60ft    fus 0.005/0.011   soloGPS 0.037/0.095
  330ft   fus 0.005/0.021   soloGPS 0.041/0.099
  1/8     fus 0.005/0.020   soloGPS 0.043/0.103
  1000ft  fus 0.005/0.018   soloGPS 0.043/0.106
  1/4     fus 0.005/0.016   soloGPS 0.043/0.106
```

## `node inicio.js '[{}]'` (60 sesiones)

```
GPS 1 Hz {}
  cruce 1 ft   sesgo   -3 ms | prom   5 | peor   22
  inicio mov.  sesgo    5 ms | prom   9 | peor   32
  60 ft        sesgo    7 ms | prom   9 | peor   25
  1/4 (ro)     sesgo    6 ms | prom  12 | peor   50
  1/4 sin ro   sesgo   -2 ms | prom  13 | peor   45
GPS 10 Hz {}
  cruce 1 ft   sesgo   -3 ms | prom   5 | peor   38
  inicio mov.  sesgo    6 ms | prom   9 | peor   25
  60 ft        sesgo    6 ms | prom   6 | peor   25
  1/4 (ro)     sesgo    4 ms | prom   7 | peor   31
  1/4 sin ro   sesgo   -4 ms | prom  10 | peor   35
```

## `node spike.js` (GPS con un salto falso de +14 km/h)

```
{"stage_min":0.8,"stage_max":3} vivo 40/40 | 1/4 con salto GPS: app (nodos) 12 / 32 ms (descartadas 41) | puntos 63 / 203 ms
{"stage_min":3,"stage_max":6} vivo 40/40 | 1/4 con salto GPS: app (nodos) 11 / 43 ms (descartadas 42) | puntos 61 / 212 ms
```
(Con el modelo de la v2.3 eran 24 / 97 y 21 / 64 ms.)

## `node real.js` (condiciones "como en la pista"; ms, promedio / peor, 40 sesiones)

```
error de cada tiempo en ms: promedio / peor   (40 sesiones por escenario)
teléfono firme
  v2.6          60 ft  18 /  68   1/8  19 /  58   1/4  19 /  63
  v2.6 sin giro 60 ft  18 /  65   1/8  20 /  74   1/4  21 /  86
  modelo (v2.3) 60 ft  49 / 135   1/8  82 / 222   1/4  78 / 211
teléfono que se inclina 12°
  v2.6          60 ft  19 /  53   1/8  17 /  80   1/4  18 /  82
  v2.6 sin giro 60 ft  18 /  67   1/8  43 / 131   1/4  38 / 126
  modelo (v2.3) 60 ft  42 / 118   1/8  73 / 210   1/4  66 / 157
auto rápido, teléfono firme
  v2.6          60 ft  12 /  39   1/8  13 /  48   1/4  12 /  33
  v2.6 sin giro 60 ft  16 /  45   1/8  18 /  58   1/4  17 /  46
  modelo (v2.3) 60 ft  39 / 120   1/8  65 / 191   1/4  66 / 196
auto rápido, se inclina 12°
  v2.6          60 ft  10 /  46   1/8  12 /  33   1/4  12 /  30
  v2.6 sin giro 60 ft  11 /  54   1/8  25 /  84   1/4  23 /  55
  modelo (v2.3) 60 ft  43 / 134   1/8  83 / 387   1/4  86 / 492
auto rápido, 12°, posición GPS mala
  v2.6          60 ft  11 /  54   1/8  16 /  55   1/4  16 /  46
  v2.6 sin giro 60 ft  12 /  61   1/8  26 /  96   1/4  26 /  77
  modelo (v2.3) 60 ft  43 / 134   1/8  83 / 387   1/4  86 / 492
GPS pegado al arrancar, teléfono firme
  v2.6          60 ft  21 /  74   1/8  21 /  81   1/4  21 /  75
  v2.6 sin giro 60 ft  21 /  78   1/8  20 /  79   1/4  21 /  83
  modelo (v2.3) 60 ft  74 / 470   1/8 158 / 1111   1/4 178 / 1291
auto rápido, 12°, GPS pegado
  v2.6          60 ft  11 /  52   1/8  18 /  57   1/4  17 /  58
  v2.6 sin giro 60 ft  13 /  69   1/8  28 /  87   1/4  24 /  67
  modelo (v2.3) 60 ft  50 / 233   1/8 129 / 564   1/4 152 / 695
GPS a 2 Hz, se inclina 8°
  v2.6          60 ft  19 /  84   1/8  17 /  69   1/4  18 /  73
  v2.6 sin giro 60 ft  20 /  96   1/8  33 / 197   1/4  33 / 201
  modelo (v2.3) 60 ft  33 /  97   1/8  63 / 156   1/4  55 / 133
FALLAS: 0
```

## `bash fuente/pruebas/octave/igual.sh` (la app contra MATLAB)

```
27 sesiones
(sin Octave: con mini_matlab.js)
54 resultados de la app, 54 de MATLAB; mayor diferencia 9.5e-12 s
FALLAS: 0
```

Para ver todo junto: `bash .claude/skills/dragtree-publicar/scripts/probar_todo.sh algoritmo`.
Si cambias el algoritmo a propósito, actualiza este archivo con los valores nuevos.
