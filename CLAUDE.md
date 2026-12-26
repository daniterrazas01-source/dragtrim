# Drag Tree

App web instalable (PWA) que mide arrancones de 1/8 y 1/4 de milla con el GPS y el acelerómetro del teléfono. Trae también
un simulador de semáforo (Práctica), una calculadora (Calcular) y carreras entre dos teléfonos (Race 1 vs 1). Daniel, el
dueño, corre en autódromo con semáforo profesional y la usa en la pista.

App publicada: https://daniterrazas01-source.github.io/dragtrim/ (GitHub Pages sirve la raíz de la rama `gh-pages`). La
versión está en `APP_VERSION` (`fuente/app/src/app.js`); qué trajo cada una, en `archivo/LEEME.md`.

## Con Daniel

- Habla con él en español claro, sin jerga. También en español lo que ve mientras trabajas: la descripción de cada comando
  y las tareas.
- Al entregar algo, dile qué tan seguro estás y qué no se pudo probar (por ejemplo, en un teléfono real).
- Publicar la app (subir a `main` y `gh-pages`) solo cuando él lo pide. Lo demás, en la rama de trabajo, sin preguntar.
- Ayudantes (subagentes): cuidan su límite de uso, así que van siempre con `model` puesto, Haiku o como máximo Sonnet con
  esfuerzo alto; nunca Opus ni Fable. Convienen para lo largo y mecánico (correr toda la batería de pruebas, revisar muchas
  capturas); el diseño, el algoritmo y lo que se publica los hace la sesión. Avísale cuando un ayudante termine.

## Límites, y por qué

- **Nunca pedirle desinstalar ni reinstalar la app:** borraría su historial de corridas. Las actualizaciones llegan solas al
  abrirla con internet. Por lo mismo no cambian la URL ni el repo `dragtrim`, las claves `dragtrim.*` de localStorage, la
  base IndexedDB `dragtrim`, los nombres de los zips exportados ni `apple-mobile-web-app-status-bar-style` (iOS lo lee solo
  al instalar).
- **Al medir, la app no da la salida ni parece semáforo:** pantalla neutral, sin luces ni vibración (lo pidió Daniel). La
  excepción es Race 1 vs 1.
- **`dragcore.js` y `drag_procesar.m` dan lo mismo:** un cambio de algoritmo va en los dos.
- **El repo es público y todo lo de `main` y `gh-pages` se ve:** nada de llaves o tokens (van en los secretos de GitHub), y
  las corridas traen coordenadas de la pista, así que se suben solo si Daniel dice que sí.
- **`fuente/sala/`:** cualquier cambio ahí, aunque sea en una nota, vuelve a publicar la sala de Race 1 vs 1 en su cuenta de
  Cloudflare (`.github/workflows/sala.yml`).
- Los stickers de los fondos llevan marcas reales; para una tienda de apps habría que cambiarlos.

## Dónde está cada cosa

| Para… | Está en |
|---|---|
| Cambiar cómo mide, o explicar su precisión | skill `dragtree-medicion` |
| Analizar la foto de los QR de un ticket, un zip o una boleta de la pista | skill `dragtree-datos-reales` |
| Probar, versionar y publicar | skill `dragtree-publicar`; qué hace cada prueba: `fuente/pruebas/LEEME.md` |
| Saber de arrancones (pista, árbol, boleta, física, clima) | skill `arrancones` |
| Pantallas, carátulas, logo, letra, teléfono acostado, deslizar, instalar | `fuente/notas/interfaz.md` |
| Fondos y lo que se prende en Práctica | `fuente/notas/fondos.md` |
| Race 1 vs 1, la sala por internet y los QR | `fuente/notas/carrera_1vs1.md` |
| Calculadora Rooster Racing | `fuente/notas/calculadora.md` |
| Medir con la cámara el semáforo real (guardado) | `fuente/notas/semaforo_camara.md` |

Esas notas guardan las decisiones de Daniel y sus razones; lee la del tema antes de cambiarlo y anota ahí lo nuevo que se
decida (aquí, solo lo que toda sesión necesita). Mandan sobre las skills de diseño de otros autores (impeccable,
ui-ux-pro-max, apple-design, mobile-native, no-ui-slop), que son un apoyo para trabajos grandes de diseño o cuando Daniel las
nombra; para un cambio chico bastan las notas. Graphify, solo si la pide.

```
index.html, sw.js, manifest.webmanifest, icon-*.png, fondos/   lo publicado: lo genera fuente/publicar.sh, no se edita a mano
fuente/app/src/            código de la app: app.js (interfaz, sensores, historial), dragcore.js (algoritmo), practica.js,
                           ticket_qr.js (la corrida en QR), calculadora.js + rooster.js, carrera*.js + sala.js +
                           enlace.js + qr.js (Race 1 vs 1),
                           semaforo*.js + camara.* (cámara), index.template.html, style.css
fuente/app/tools/build.py  junta todo en un index.html autocontenido
fuente/matlab/             el mismo algoritmo para MATLAB Mobile; Drag_tree_v2_unico.m se genera
fuente/fondos/             fondos originales y los scripts que arman sus versiones
fuente/sala/               la sala de Race 1 vs 1 (Cloudflare Worker)
fuente/pruebas/            pruebas y datos reales
archivo/                   originales de Daniel, cada versión publicada, ideas estudiadas, logo, QR de instalación
.claude/hooks/             aviso a la Oficina: publica qué hace la sesión en la rama pública claude/oficina-estado
.claude/settings.json      ese aviso, y enableWorkflows (Daniel lo quiere prendido para usar /effort ultracode)
```

## Pendiente

- **Validar con más boletas.** Van dos corridas reales; con la v2.6 y rollout 1 ft la última queda a −0.02 / +0.04 / +0.12 s
  (60 ft, 1/8, 1/4). En su próximo evento Daniel piensa dar ~10 pasadas con boleta: foto de los QR y de la boleta de cada una, y
  `calibrar.js` dice el rollout y si el Autódromo Francisco Villa mide 396 m en vez de 402 (si es así, agregar un ajuste de pista).
- **Race 1 vs 1:** probarlo con dos teléfonos reales y calibrar el retraso de pantalla de cada modelo.
- Ideas guardadas, para cuando Daniel las pida: correr solo con semáforo (como Race 1 vs 1 pero de un auto), calibrar con
  boleta dentro de la app, pantalla completa en Android, app nativa (Capacitor), GPS externo de 10–25 Hz.
