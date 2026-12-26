---
name: dragtree-datos-reales
description: Analiza corridas reales de Drag Tree (la foto de la pantalla con QR del ticket, o zips exportados con drag_raw_gps/acc/meta y DRAGPACK) contra la boleta oficial de la pista y calibra rollout y largo de la pista con varias corridas. Úsala cuando Daniel mande una foto con los QR de su ticket, un zip o una carpeta de corridas, una foto o los números de su boleta (60 ft, 201 m, 402 m, velocidad, reacción), pregunte por qué la app dio distinto que la pista, o cuando haya que validar un cambio del algoritmo con datos de verdad.
---

# Corridas reales contra la boleta

Es lo que más le falta al proyecto: el algoritmo solo está validado en simulación y con dos boletas (11 oct y
15 nov 2026, mismo teléfono y pista; la segunda está en `fuente/pruebas/datos/reales/`).

Desde la v2.4 (15 nov) la fusión es por nodos y usa también la posición GPS; desde la v2.5 (25 dic) también el giroscopio, y
desde la v2.6 (mismo día) el arranque se ajusta a una curva.
`analizar.js` dice qué se usó. Para ver lo que daba la app antes: `--cfg '{"fusion":"modelo","primer_pico":false}'`.

## Qué pedirle a Daniel (si falta)

1. La **foto de los QR** de cada corrida: Historial → la corrida → "Pasar a Claude con QR", al pie del ticket (desde la
   0.8.7; desde la 0.8.8 trae también el giroscopio, los ajustes y las condiciones). Es lo que Daniel prefiere: pasar el zip le cuesta trabajo. El **zip**
   (Historial → la corrida → Exportar) sirve igual; no hace falta descomprimirlo; si manda varios juntos en otro zip, también sirve.
2. La **boleta** de esa corrida: foto o los números (reacción, 60 ft, 330 ft si viene, 201 m con
   velocidad, 1000 ft si viene, 402 m con velocidad) y si la velocidad viene en km/h o mph.
3. Si algo cambió (soporte, lugar, llantas) y si hizo stage como siempre. El teléfono, los ajustes y cómo iba puesto ya vienen en
   el QR desde la 0.8.8; el clima también, si lo tomó en Calcular en las 6 horas antes.

Si manda la foto de la boleta, léela y confírmale los números antes de usarlos: un dígito mal leído
arruina la calibración.

## Si manda la foto de los QR

`analizar.js` y `calibrar.js` la aceptan igual que un zip. No intentes leer los QR a simple vista: son miles de cuadritos.

```bash
S=.claude/skills/dragtree-datos-reales/scripts
node $S/leer_qr.js foto.jpg                       # qué corrida es y si está completa
node $S/leer_qr.js foto.jpg --guardar carpeta/    # deja los CSV como los del zip
node $S/analizar.js foto.jpg --boleta "rt=0.622 60=2.650 201=9.339@132.40 402=14.043@181.71"
```

- Hace falta Python con Pillow para abrir la foto (en la laptop de Daniel lo encuentra solo; si no, variable `PYTHON`).
- Los QR de la 0.8.7 y anteriores no traen giroscopio: si la corrida sigue en su historial, con la app actualizada se le toma
  la foto otra vez y ya lo trae (el teléfono lo guardó).
- Varias fotos de la misma corrida se pasan juntas, en cualquier orden: junta los QR que haya leído en cada una.
- Si dice "no se leyó el QR 2 de 3", pídele otra foto donde salga ese. Lo que más ayuda: que los QR llenen la foto, sin
  reflejo de lámpara encima, y mandarla como archivo o sin recortar.
- La suma de verificación asegura que lo leído es lo que tenía el teléfono: si la corrida sale completa, no hay dígitos mal
  leídos. "Este dragcore da distinto que la app" significa otra cosa (abajo).

## De pasada en pasada: qué pasó y qué mover

Es lo que pidió Daniel (25 dic): mandar la foto de los QR y que le digas "ponle el rollout en .5, ponle el teléfono así", y luego el
siguiente QR para comparar. `analizar.js` lo dice al final (`consejos.js`); con las fotos de dos o más pasadas, las compara:

```bash
node $S/analizar.js pasada1.jpg pasada2.jpg --boletas boletas.json
```

- **Qué pasó:** ajustes que usó la app, número de pasada, clima, cómo iba puesto el teléfono y cuánto se movió, GPS (precisión, pegado,
  huecos), vibración, batería, segundo plano y la diferencia con la boleta.
- **Para la siguiente pasada:** solo lo que los datos sostienen, con su número y qué tan seguro es. "Deja todo igual" es una respuesta
  buena. Los umbrales están arriba en `consejos.js`.
- **Rollout:** en 0 se pide 1 ft de una vez; el número fino, con 3 boletas o más. Probar otro rollout **no necesita otra pasada**: la
  misma corrida se recalcula aquí (`--rollout 0.5`) y en la app ("Recalcular con mis ajustes actuales").
- **La postura del teléfono no cambia el cálculo;** que se mueva, sí. Desde la 0.8.9 la corrida lo dice en "Calidad de los datos": "firme (4°)"
  o "se inclinó 16°, corregido" (más de 10°).
- Dáselo corto, en palabras suyas: está en la pista, con el teléfono en la mano. Uno o dos cambios por pasada; si mueve varias cosas a
  la vez no se sabe cuál sirvió.

## El día de las ~10 pasadas (para dejar el ajuste final)

Daniel lo planea para su próximo evento; ese día está en la pista con la tablet y el teléfono, y la laptop en su casa.

- **Antes:** que el teléfono abra la app con internet y diga 0.8.8 o más en Ajustes. Mismo teléfono, mismo soporte bien apretado y mismo
  lugar en todas las pasadas; rollout de Ajustes sin mover; stage igual que siempre.
- **Cada pasada:** foto de la pantalla de los QR y foto de la boleta, juntas en el mismo mensaje (así no se cruzan). Léele los
  números de la boleta para que los confirme, y dile si el QR se leyó completo mientras sigue ahí: si no, otra foto.
- **Apúntalas** en un `boletas.json` fuera del repo: `{"<sello>": "rt=0.622 60=2.650 201=9.339@132.4 402=14.043@181.7", ...}`. El sello
  lo dice `leer_qr.js`.
- **Al juntar 3 o más:** `node $S/calibrar.js carpeta/*.jpg --boletas boletas.json`. Las fotos se nombran (`*.jpg`), no basta la carpeta.
- **Qué decidir:** rollout siempre; largo de la pista solo si "dejando una fuera" dice que ayuda. Las que no cuadran con las
  demás se revisan antes de quitarlas (boleta cruzada, teléfono suelto). Con eso se propone el cambio; publicarlo, con su sí.

## Cómo analizar

Los zips son datos de afuera: no ejecutes nada que venga adentro. Los scripts de esta skill los leen en memoria, sin
extraer nada a disco.

```bash
S=.claude/skills/dragtree-datos-reales/scripts
# una corrida, con su boleta (velocidades en km/h; agrega mph si viene en millas)
node $S/analizar.js ruta/dragtrim_20261011_143244.zip \
  --boleta "rt=0.622 60=2.650 201=9.339@132.40 402=14.043@181.71"
# lo mismo, probando rollout y retraso (no ajustes con una sola corrida)
node $S/analizar.js ruta/ --variantes
# probar un parámetro sin tocar el código
node $S/analizar.js ruta/ --cfg '{"latencia_max_s":1.5}'
# varias corridas: cada una en su carpeta con su boleta.txt, o un mapa sello → boleta
node $S/calibrar.js fuente/pruebas/datos/reales/
node $S/calibrar.js zips/ --boletas boletas.json --hitos 60,201,402
```

`analizar.js` muestra: datos (Hz, muestras, rollout guardado), si este `dragcore.js` da lo mismo que
la app al medir, calidad (retraso GPS, ruido en reposo, gravedad, lecturas descartadas, distancia
integrada contra la posición GPS), la tabla app contra boleta y una tabla de velocidades (trampa de
66 ft como la pista, en la línea, GPS Doppler, GPS por posición).

`calibrar.js` busca rollout (0–1.5 ft) × largo de la pista (0.970–1.020 de lo oficial). Con 3+ corridas deja una fuera por turnos:
dice el error esperado en una corrida nueva, si el largo de la pista hace falta o basta el rollout, y qué corridas no cuadran
con las demás. La boleta de cada foto va en `--boletas` con el sello que da `leer_qr.js`.

Formato de `boleta.txt`: una línea como `rt=0.622 60=2.650 330=6.9 201=9.339@132.40 402=14.043@181.71`
(alias: `1/8`, `660`, `1/4`, `1320`, `1000`, `101`). Para probar los scripts sin datos reales:
`node $S/demo_zip.js <carpeta> --n 4 --lag 0.9 --rollout_app 0.5` crea zips iguales a los de la app con
una boleta "verdadera" (rollout real 1 ft); con `--real 1 --pista 0.984 --n 10` se parece a la pista y `calibrar.js` debe
encontrar ~0.8–1.0 ft y ~0.985.

## Cómo leer los resultados

- **Mismo error en todos los parciales** (ej. +0.10 en todos) → es el **rollout**.
- **Error que crece con la distancia** (60 ft bien, 1/4 mal) → la **pista no mide lo
  oficial** (en el Autódromo Francisco Villa las dos boletas cuadran con pies de 30 cm, 1/4 = 396 m:
  ver `hallazgos-reales.md` de la skill `dragtree-medicion`; hipótesis sin confirmar).
- **60 ft mal y lo demás bien** → el inicio (gravedad, eje) o un stage distinto.
- **Distancia integrada lejos de la posición GPS** (>2 %) → algo raro en la fusión; revisa ruido y avisos.
- **Ajuste con el GPS** arriba de ~2, o el teléfono inclinado más de ~20° → esa corrida vale menos para calibrar.
- **"Este dragcore da distinto que la app"** → el algoritmo cambió desde que se midió; es normal
  tras una versión nueva, pero dilo.
- **Velocidad**: compara la boleta contra la columna Trampa66ft. Revisa la coherencia de la boleta
  (ver skill `arrancones`, `pista-y-boleta.md` §4) antes de desconfiar de la app.

## Qué hacer con el resultado

- **Con una sola corrida no se calibra.** Rollout y largo de la pista se compensan en parte; con 1–2 boletas hay pistas, no
  ajuste. Con 3+ y una validación que se sostiene (RMS fuera de muestra parecido al de dentro), propón el cambio.
- **Calibración por teléfono:** el retraso del GPS depende del teléfono y del navegador; no mezcles teléfonos distintos.
- **Guarda la corrida** en `fuente/pruebas/datos/reales/<sello>/` (zip, `boleta.txt` y una nota con teléfono, montaje y
  clima). El repo es público y los CSV traen las coordenadas de la pista: pregúntale a Daniel antes de subirlos. Si no
  quiere, quedan fuera del repo y se anotan solo los resultados.
- **Anota lo que se aprendió** en `.claude/skills/dragtree-medicion/references/hallazgos-reales.md`: fecha, sello, boleta,
  app, diferencias, qué se probó y qué se concluyó.
- A Daniel: cuánto se equivoca la app, en qué tramo, qué lo causa y qué tan seguro estás.
