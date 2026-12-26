---
name: dragtree-publicar
description: Cómo probar, versionar y publicar Drag Tree en GitHub Pages sin romper la app instalada de Daniel ni su historial. Úsala antes de hacer commit de un cambio en la app (fuente/app, fuente/fondos, index.html, sw.js), cuando Daniel diga "publícalo", "súbelo", "ya quedó", o para saber qué pruebas correr según lo que se cambió.
---

# Probar y publicar Drag Tree

Lo publicado le llega solo al teléfono de Daniel, que la usa en la pista: un error no tiene filtro intermedio. Lo que no
puede cambiar (URL, claves, base de datos, zips) está en CLAUDE.md, "Límites".

## Pruebas

`bash .claude/skills/dragtree-publicar/scripts/probar_todo.sh <grupos>` arma `fuente/app/dist`, da un resumen OK/FALLA y
deja los registros en `fuente/pruebas/capturas/registros/`. Mientras trabajas, corre los grupos de lo que tocaste; antes de
publicar, todos:

```bash
bash .claude/skills/dragtree-publicar/scripts/probar_todo.sh algoritmo calc matlab ui practica instalar carrera
```

Tarda unos 8 min (corre varias a la vez), casi el límite de un comando normal: en segundo plano o un grupo a la vez.

| Cambiaste… | Grupos |
|---|---|
| `dragcore.js`, `drag_*.m` | `algoritmo matlab ui` (`matlab` ya compara la app contra MATLAB) |
| `practica.js`, fondos, brillo | `practica ui` |
| `rooster.js`, `calculadora.js` | `calc` |
| `carrera*.js`, `sala.js`, `enlace.js`, `qr.js`, `fuente/sala/` | `carrera`; si tocaste el reloj o la salida, también `python3 fuente/pruebas/sincronia_test.py 3` (señal mala, ~8 min) |
| `app.js`, `style.css`, `index.template.html` | `ui practica instalar` |
| `ticket_qr.js`, `leer_qr.js`, `consejos.js` | `ui` |
| Solo textos, notas o skills | `rapido` (sin navegador) |

- El grupo `semaforo` (cámara) no se corre mientras esa función esté guardada fuera de la app.
- En la laptop de Daniel, si se duerme a media prueba `dos_telefonos_test.py` da fallas falsas (se nota en "tardó 9840 s"): repítela. El
  escenario M falló 2 veces el 25 dic porque la prueba miró la pantalla tarde; repetido, pasó siempre.
- Falla conocida, que no es de tu cambio: `qr_camara_test.py`, solo el caso "QR lejos y de lado".
- El algoritmo se compara contra `.claude/skills/dragtree-medicion/references/referencia-pruebas.md`.
- Las pruebas no ven lo feo: mira las capturas (`fuente/pruebas/capturas/*.png`) de las pantallas que cambiaste, de día y de
  noche, por textos cortados y contraste sobre el fondo.
- Una función nueva se prueba también cuando sale mal (permiso negado, sin señal, salirse de la app, dos veces seguidas): así
  salieron las fallas del 24 dic que la batería normal no veía. `resistencia_test.py` y `dos_telefonos_test.py` son el modelo.

## Versión

Va en dos lugares, con el mismo número:
- `APP_VERSION` en `fuente/app/src/app.js` (`'0.8.9'`; se ve en Ajustes).
- `VERSION` en `fuente/app/tools/build.py` (`'v-0.8.9'`; `build.py` no arma si no coinciden; nombre de la caché del service worker: si no cambia, el teléfono no
  se entera de la versión nueva).

## Publicar (cuando Daniel lo pide)

1. `git fetch origin` e integra lo nuevo de `main`: puede haber otra sesión trabajando en la app.
2. `bash fuente/publicar.sh` (build y copia a la raíz) y commit.
3. Copia al archivo: `git show <commit>:index.html > archivo/versiones/drag_X.Y.Z.html` y su renglón en la tabla de
   `archivo/LEEME.md` (versión, commit, qué trajo). Commit.
4. `git push origin HEAD:<rama de la sesión>`, `HEAD:main` y `HEAD:gh-pages`. Si alguno no es fast-forward, no lo fuerces:
   integra lo que falta y vuelve a probar.
5. Confirma que GitHub Pages lo desplegó (desde el contenedor no se llega a github.io):

   ```bash
   gh api "repos/daniterrazas01-source/dragtrim/actions/runs?branch=gh-pages&per_page=1" \
     --jq '.workflow_runs[] | [.status, .conclusion, .head_sha[0:7]] | @tsv'
   ```

Daniel normalmente solo tiene que abrir la app con internet; si no ve la versión nueva en Ajustes, cerrarla del todo y
abrirla otra vez.
