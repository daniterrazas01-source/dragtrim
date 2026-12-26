#!/usr/bin/env bash
# Corre todas las pruebas de Drag Tree y da un resumen corto. No publica nada (solo arma fuente/app/dist).
#
#   bash probar_todo.sh            todo
#   bash probar_todo.sh rapido     sin navegador (algoritmo, calculadora, MATLAB, semáforo sin el Monte Carlo, carrera)
#   bash probar_todo.sh <grupo>... algoritmo | calc | ui | practica | instalar | matlab | carrera | semaforo
#
# Los registros completos quedan en fuente/pruebas/capturas/registros/ (ignorado por git), junto a las capturas.
set -uo pipefail
RAIZ="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
P="$RAIZ/fuente/pruebas"
LOG="$P/capturas/registros"
mkdir -p "$LOG"

grupos="${*:-todo}"
quiere() { [[ " $grupos " == *" todo "* ]] || [[ " $grupos " == *" $1 "* ]] || { [[ " $grupos " == *" rapido "* ]] && [[ "$1" =~ ^(algoritmo|calc_node|matlab|semaforo_node|carrera_node)$ ]]; }; }

# Las pruebas de navegador usan Playwright de Python con el Chromium ya instalado (/opt/pw-browsers).
# Si falta, se instala la MISMA versión que la de Node (así encuentra ese Chromium). Nunca "playwright install".
necesita_navegador=0
for g in ui practica calc instalar carrera semaforo; do quiere "$g" && necesita_navegador=1; done
if [ "$necesita_navegador" = 1 ] && ! python3 -c "import playwright" 2>/dev/null; then
  V=$(node -e "console.log(require('playwright/package.json').version)" 2>/dev/null)
  echo "Instalando Playwright de Python $V (igual que el de Node)..."
  pip install -q --break-system-packages "playwright==$V" >/dev/null 2>&1 || echo "AVISO: no se pudo instalar Playwright de Python"
fi

# Cada prueba se apunta en una fila; las filas corren a la vez y dentro de una fila van de una en una (así no se estorban las
# que usan el mismo puerto). De ~23 min pasó a ~8 (24 dic 2026).
TMP="$(mktemp -d)"; orden=0
correr() {   # fila, nombre, patrón que debe salir en la salida (o vacío = basta el código de salida), comando...
  local fila="$1"; shift; orden=$((orden + 1))
  { printf '%q ' "$(printf %03d "$orden")" "$@"; echo; } >>"$TMP/fila_$fila"
}
una() {   # orden, nombre, patrón, comando...
  local n="$1" nombre="$2" patron="$3"; shift 3
  local f="$LOG/${nombre//[^a-zA-Z0-9_]/_}.txt" t0=$SECONDS
  ( cd "$P" && "$@" ) >"$f" 2>&1; local rc=$? ok=1
  [ $rc -ne 0 ] && ok=0
  if [ -n "$patron" ] && ! grep -qE "$patron" "$f"; then ok=0; fi
  if [ $ok = 1 ]; then echo "OK     $nombre ($((SECONDS - t0)) s)"; else echo "FALLA  $nombre (ver $f)"; fi >"$TMP/res_$n"
}
lanzar() {   # corre las filas apuntadas hasta aquí y espera a que terminen
  local f
  for f in "$TMP"/fila_*; do
    [ -e "$f" ] || continue
    ( while IFS= read -r l <&3; do eval "una $l"; done 3<"$f" ) &
  done
  wait
  for f in "$TMP"/fila_*; do [ -e "$f" ] && mv "$f" "${f/fila_/hecha_}"; done
}

echo "Armando fuente/app/dist (build.py)..."
if ! ( cd "$RAIZ" && python3 fuente/app/tools/build.py ) >"$LOG/build.txt" 2>&1; then
  echo "FALLA build.py:"; tail -20 "$LOG/build.txt"; exit 1
fi
if quiere semaforo && ! ( cd "$RAIZ" && python3 fuente/app/tools/build_prueba.py ) >"$LOG/build_prueba.txt" 2>&1; then
  echo "FALLA build_prueba.py:"; tail -20 "$LOG/build_prueba.txt"; exit 1
fi

if quiere algoritmo; then
  correr nodo "mc.js"      ''  node mc.js
  correr nodo "inicio.js"  ''  node inicio.js '[{}]'
  correr nodo "spike.js"   ''  node spike.js
  correr nodo3 "real.js"    'FALLAS: 0'  node real.js
fi
if quiere calc || quiere calc_node; then correr nodo "calc.js" ', 0 mal' node calc.js; fi
if quiere calc;      then correr e "calc_test.py"     'FALLAS: 0'           python3 calc_test.py; fi
if quiere ui;        then correr e "uitest.py demo"   'ERRORES: ninguno'    python3 uitest.py demo
                          correr e "uitest.py real"   'ERRORES: ninguno'    python3 uitest.py real; fi
if quiere practica;  then correr e "pt_test.py"       'errores: ninguno'    python3 pt_test.py
                          correr b "pt_tocar_test.py" 'FALLAS: 0'           python3 pt_tocar_test.py
                          correr b "brillo_test.py"   'FALLAS: 0'           python3 brillo_test.py; fi
if quiere instalar;  then correr f "instalar_test.py" 'FALLAS: 0'           python3 instalar_test.py; fi
if quiere instalar;  then correr f "deslizar_test.py" 'FALLAS: 0'           python3 deslizar_test.py; fi
if quiere instalar;  then correr a "carga_test.py"    'FALLAS: 0'           python3 carga_test.py; fi
if quiere instalar;  then correr d "barra_test.py"    'FALLAS: 0'           python3 barra_test.py; fi
if quiere ui;        then correr d "atajos_test.py"   'FALLAS: 0'           python3 atajos_test.py; fi
if quiere ui;        then correr e "caratulas_test.py" 'FALLAS: 0'          python3 caratulas_test.py; fi
if quiere ui;        then correr a "horizontal_test.py" 'FALLAS: 0'         python3 horizontal_test.py; fi
if quiere ui;        then correr f "acostado_test.py" 'TODO BIEN'           python3 acostado_test.py; fi
if quiere ui || quiere practica || quiere instalar; then correr f "resistencia_test.py" 'FALLAS: 0' python3 resistencia_test.py; fi
if quiere ui || quiere carrera || quiere carrera_node; then correr nodo "ticket_qr_test.js" 'FALLAS: 0' node ticket_qr_test.js; fi
if quiere ui || quiere algoritmo; then correr nodo2 "consejos_test.js" 'FALLAS: 0' node consejos_test.js; fi
# Race 1 vs 1: reglas, QR, enlace WebRTC, sala por internet (con la sala de pruebas sala_local.mjs) y la carrera en la app
if quiere carrera || quiere carrera_node; then
  correr nodo "carrera_nucleo_test.js" 'FALLAS: 0' node carrera_nucleo_test.js
  correr nodo "qr_test.js"             'FALLAS: 0' node qr_test.js
  correr nodo "enlace_test.js"         'FALLAS: 0' node enlace_test.js
  correr nodo "sala_nucleo_test.mjs"   'FALLAS: 0' node sala_nucleo_test.mjs
fi
if quiere carrera; then
  correr f "enlace_test.py"         'FALLAS: 0' python3 enlace_test.py
  correr z "qr_camara_test.py"      'FALLAS: 0' python3 qr_camara_test.py
  correr c "carrera_test.py"        'FALLAS: 0' python3 carrera_test.py
  correr d "sala_test.py"           'FALLAS: 0' python3 sala_test.py
fi
# Semáforo real (cámara). El Monte Carlo se compara contra la salida guardada (varios criterios del plan todavía no se
# cumplen: PWM, 30 fps, sol); si un cambio lo mejora a propósito, guarda la salida nueva en resultados_mc.txt.
if quiere semaforo || quiere semaforo_node; then
  correr nodo "semaforo_sim_test.js" ''            node semaforo_sim_test.js
  correr nodo "reaccion.js"          'Todo cumple' node reaccion.js
fi
if quiere semaforo; then
  correr z "semaforo_mc.js rapido" 'Sin retrocesos' node semaforo_mc.js rapido --base "$RAIZ/archivo/ideas/semaforo_real/resultados_mc.txt"
  correr c "camara_lector_test.py" 'FALLAS: 0' python3 camara_lector_test.py
  correr c "camara_test.py"        'FALLAS: 0' python3 camara_test.py
  correr c "prueba_camara_test.py" 'FALLAS: 0' python3 prueba_camara_test.py
fi
if quiere matlab; then
  correr nodo "mcheck.py" '' bash -c 'python3 mcheck.py ../matlab/*.m | tee /dev/stderr | grep -v "OK" && exit 1 || exit 0'
  correr nodo2 "app igual que MATLAB" 'FALLAS: 0' bash octave/igual.sh
  correr nodo "Drag_tree_v2_unico.m al día" 'al día' python3 "$RAIZ/.claude/skills/dragtree-medicion/scripts/unir_matlab.py" --revisar
fi

lanzar
# al final, solas: esta abre 8 navegadores a la vez
if quiere carrera; then correr dos "dos_telefonos_test.py" 'FALLAS: 0' python3 dos_telefonos_test.py; lanzar; fi
# y esta arma muchas fotos falsas de 9 megapíxeles: junto a las otras, les descompone los tiempos
if quiere ui; then correr tres "ticket_qr_test.py" 'FALLAS: 0' python3 ticket_qr_test.py; lanzar; fi

echo
cat "$TMP"/res_*
if quiere algoritmo; then
  echo; echo "--- Algoritmo (compara contra los valores de referencia de la skill dragtree-medicion) ---"
  grep -E "^GPS|^ +(60|1\/4|cruce)|^\{" "$LOG/mc_js.txt" "$LOG/inicio_js.txt" "$LOG/spike_js.txt" 2>/dev/null | sed "s|$LOG/||" | head -40
fi
echo; echo "Capturas para revisar: $P/capturas/"
grep -qh '^FALLA' "$TMP"/res_* && exit 1 || exit 0
