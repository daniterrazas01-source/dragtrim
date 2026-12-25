# Valores de referencia de las pruebas del algoritmo

Salida de las pruebas con el algoritmo **v2.5** (25 dic 2026: giroscopio, dos pasadas y retraso fino). Las
semillas son fijas, así que deben salir **idénticas** mientras no cambie el algoritmo ni el simulador.
Si salen distintas sin que hayas tocado nada, algo cambió por accidente. (Los valores de la v2.4 y la v2.3
están en el historial de git de este archivo; con `{"fusion":"modelo","primer_pico":false}` el algoritmo de
la v2.3 se reproduce idéntico.)

## `node mc.js` (error medio / peor, en s; 40 sesiones por renglón)

```
GPS 1 Hz, retraso 0.25s: vivo OK 40/40, fusión 40/40, max err t0 0.04s
  60ft    fus 0.008/0.025   soloGPS 0.027/0.135
  330ft   fus 0.012/0.039   soloGPS 0.037/0.146
  1/8     fus 0.012/0.039   soloGPS 0.036/0.142
  1000ft  fus 0.012/0.035   soloGPS 0.038/0.148
  1/4     fus 0.011/0.033   soloGPS 0.038/0.142
GPS 1 Hz, retraso 0.6s: vivo OK 40/40, fusión 40/40, max err t0 0.04s
  60ft    fus 0.009/0.029   soloGPS 0.029/0.116
  330ft   fus 0.012/0.040   soloGPS 0.031/0.133
  1/8     fus 0.012/0.040   soloGPS 0.033/0.144
  1000ft  fus 0.011/0.035   soloGPS 0.033/0.149
  1/4     fus 0.011/0.033   soloGPS 0.033/0.158
GPS 10 Hz, retraso 0.3s: vivo OK 40/40, fusión 40/40, max err t0 0.03s
  60ft    fus 0.006/0.022   soloGPS 0.037/0.095
  330ft   fus 0.008/0.023   soloGPS 0.041/0.099
  1/8     fus 0.007/0.022   soloGPS 0.043/0.103
  1000ft  fus 0.007/0.020   soloGPS 0.043/0.106
  1/4     fus 0.007/0.021   soloGPS 0.043/0.106
```

## `node inicio.js '[{}]'` (60 sesiones)

```
GPS 1 Hz {}
  cruce 1 ft   sesgo   -1 ms | prom   7 | peor   19
  inicio mov.  sesgo    5 ms | prom   9 | peor   32
  60 ft        sesgo    7 ms | prom   9 | peor   26
  1/4 (ro)     sesgo    5 ms | prom  13 | peor   43
  1/4 sin ro   sesgo   -1 ms | prom  13 | peor   44
GPS 10 Hz {}
  cruce 1 ft   sesgo   -2 ms | prom   8 | peor   31
  inicio mov.  sesgo    6 ms | prom   9 | peor   25
  60 ft        sesgo    6 ms | prom   7 | peor   29
  1/4 (ro)     sesgo    4 ms | prom   9 | peor   31
  1/4 sin ro   sesgo   -4 ms | prom   9 | peor   30
```

## `node spike.js` (GPS con un salto falso de +14 km/h)

```
{"stage_min":0.8,"stage_max":3} vivo 40/40 | 1/4 con salto GPS: app (nodos) 11 / 40 ms (descartadas 41) | puntos 64 / 199 ms
{"stage_min":3,"stage_max":6} vivo 40/40 | 1/4 con salto GPS: app (nodos) 11 / 31 ms (descartadas 42) | puntos 60 / 210 ms
```
(Con el modelo de la v2.3 eran 24 / 97 y 21 / 64 ms.)

## `node real.js` (condiciones "como en la pista"; ms, promedio / peor, 40 sesiones)

```
error de cada tiempo en ms: promedio / peor   (40 sesiones por escenario)
teléfono firme
  v2.5          60 ft  19 /  71   1/8  18 /  58   1/4  18 /  48
  v2.5 sin giro 60 ft  20 /  63   1/8  19 /  65   1/4  20 /  66
  modelo (v2.3) 60 ft  45 / 137   1/8  79 / 225   1/4  76 / 213
teléfono que se inclina 12°
  v2.5          60 ft  19 /  59   1/8  19 /  75   1/4  20 /  76
  v2.5 sin giro 60 ft  21 /  62   1/8  45 / 139   1/4  41 / 125
  modelo (v2.3) 60 ft  41 /  91   1/8  72 / 222   1/4  67 / 170
auto rápido, teléfono firme
  v2.5          60 ft  12 /  39   1/8  13 /  47   1/4  12 /  31
  v2.5 sin giro 60 ft  15 /  43   1/8  17 /  60   1/4  16 /  46
  modelo (v2.3) 60 ft  33 / 115   1/8  60 / 186   1/4  61 / 191
auto rápido, se inclina 12°
  v2.5          60 ft  13 /  62   1/8  13 /  37   1/4  12 /  33
  v2.5 sin giro 60 ft  15 /  71   1/8  25 /  55   1/4  25 /  63
  modelo (v2.3) 60 ft  43 / 173   1/8  78 / 454   1/4  79 / 566
auto rápido, 12°, posición GPS mala
  v2.5          60 ft  13 /  64   1/8  16 /  58   1/4  16 /  48
  v2.5 sin giro 60 ft  15 /  76   1/8  27 /  75   1/4  28 /  60
  modelo (v2.3) 60 ft  43 / 173   1/8  78 / 454   1/4  79 / 566
GPS pegado al arrancar, teléfono firme
  v2.5          60 ft  21 /  71   1/8  20 /  54   1/4  20 /  53
  v2.5 sin giro 60 ft  23 /  73   1/8  21 /  60   1/4  21 /  62
  modelo (v2.3) 60 ft  72 / 534   1/8 158 / 1191   1/4 179 / 1376
auto rápido, 12°, GPS pegado
  v2.5          60 ft  14 /  65   1/8  18 /  70   1/4  17 /  62
  v2.5 sin giro 60 ft  16 /  91   1/8  27 /  87   1/4  23 /  79
  modelo (v2.3) 60 ft  54 / 230   1/8 135 / 703   1/4 159 / 833
GPS a 2 Hz, se inclina 8°
  v2.5          60 ft  20 /  94   1/8  25 / 158   1/4  27 / 164
  v2.5 sin giro 60 ft  25 /  87   1/8  38 / 160   1/4  39 / 172
  modelo (v2.3) 60 ft  38 / 103   1/8  68 / 194   1/4  60 / 165
FALLAS: 0
```

## `bash fuente/pruebas/octave/igual.sh` (la app contra MATLAB)

```
27 sesiones
(sin Octave: con mini_matlab.js)
54 resultados de la app, 54 de MATLAB; mayor diferencia 9.7e-12 s
FALLAS: 0
```

Para ver todo junto: `bash .claude/skills/dragtree-publicar/scripts/probar_todo.sh algoritmo`.
Si cambias el algoritmo a propósito, actualiza este archivo con los valores nuevos.
