#!/usr/bin/env bash
# ¿drag_procesar.m (MATLAB) da lo mismo que dragcore.js (la app)? Corre 27 sesiones en los dos y compara.
# Con Octave si está instalado; si no, con mini_matlab.js (entiende solo lo que usan estos archivos), que no necesita nada.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir "$T/m"
cp "$AQUI/../../matlab/drag_procesar.m" "$AQUI/../../matlab/drag_config.m" "$T/m/"
node "$AQUI/gen.js" "$T"
if command -v octave-cli >/dev/null; then
  # Octave 8 no acepta median(x, 'omitnan') (MATLAB sí): solo en esta copia se cambia por lo equivalente
  sed -i "s/median(hG(segG), 'omitnan')/median(hG(segG \& isfinite(hG)))/" "$T/m/drag_procesar.m"
  cp "$AQUI/correr.m" "$T/"
  ( cd "$T" && octave-cli --no-gui -q correr.m )
else
  echo "(sin Octave: con mini_matlab.js)"
  node "$AQUI/correr_mini.js" "$T"
fi
node "$AQUI/comparar.js" "$T"
