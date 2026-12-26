# Pruebas de Drag Tree

Todas juntas o por grupos: `bash .claude/skills/dragtree-publicar/scripts/probar_todo.sh` (qué grupo corresponde a cada
cambio, en la skill `dragtree-publicar`). Las de navegador usan Playwright de Python con el Chromium preinstalado y dejan
capturas en `capturas/` (ignorado por git).

```bash
cd fuente/pruebas
node mc.js          # Monte Carlo del algoritmo (detección en vivo + errores por hito)
node inicio.js '[{}]'   # precisión del punto inicial (acepta variantes de cfg en JSON)
node spike.js       # robustez ante saltos del GPS
node real.js        # condiciones "como en la pista" (velocidad GPS promediada, vibración, teléfono que se inclina, GPS pegado): con y sin giroscopio, contra modelo (v2.3)
bash octave/igual.sh  # la app contra drag_procesar.m con Octave, o con mini_matlab.js si no está instalado
python3 uitest.py demo   # app completa en Chromium headless (corrida simulada, historial, exportar, recalcular)
python3 uitest.py real   # igual, pero con GPS/acelerómetro falsos a través de las APIs del navegador
node ticket_qr_test.js   # la corrida en QR: que salga igual a como entró, repartir y juntar, partes que faltan o dañadas
node consejos_test.js    # qué pasó y qué cambiar (consejos.js): un problema por corrida, boletas fabricadas y la corrida real
python3 ticket_qr_test.py   # el QR del ticket de punta a punta: la app → fotos falsas (foto_falsa.py) → leer_qr.js → los mismos tiempos (~2 min)
python3 pt_test.py       # simulador de semáforo (tiempos, rojas, 1 vs 1)
python3 pt_tocar_test.py # Práctica con "Tocar": pre-stage, stage, salida (y que el árbol espere al 2.º toque)
node calc.js             # calculadora: hoja exacta vs LibreOffice (datos/rooster_vectores.json) + app
python3 calc_test.py     # pestaña Calcular en Chromium (GPS y clima falsos, sin internet)
python3 brillo_test.py   # Práctica: brillo verde/rojo por fondo y que no cambie durante el árbol
python3 instalar_test.py # guía de instalación por teléfono/navegador, iPad vertical/horizontal, contraste de pestañas
python3 deslizar_test.py # deslizar el dedo entre pestañas (toques reales por CDP): pasa, regresa, orillas, corrida, semáforo
python3 carga_test.py    # pantalla de carga: logo + "By" Rooster Racing, 2 s, se desvanece, sin "beta" (con ?carga)
python3 barra_test.py    # Android: color de la franja de la hora/cámara (theme-color) por fondo, velo, tema, corrida, Práctica, carga; pantallas de Samsung
python3 caratulas_test.py   # Ajustes General/Apariencia y las carátulas Original, 2026 y Tablero (cambio, se guarda, Medir, aguja, fondo)
python3 resistencia_test.py [dist]   # lo que pasa en la pista: señal que no carga, permiso negado, regresar a la app, teléfono dormido, sin espacio, toque interrumpido (~25 s)
python3 atajos_test.py   # Medir: Corrida simulada / Race 1 vs 1 / Antes de la pista como semáforo (3 cuadros a la izquierda); abren su explicación a la derecha, una a la vez
python3 horizontal_test.py  # teléfono acostado (iPhone, S24 Ultra, chico): riel, Medir, midiendo, resultado, Race 1 vs 1, Práctica, carga; vertical igual
python3 acostado_test.py    # fondos acostados: el de lado con stickers del tamaño de pie, Práctica, "No girar" y de pie con el vertical, Android, precarga
node carrera_nucleo_test.js; node qr_test.js; node enlace_test.js; node sala_nucleo_test.mjs   # Race 1 vs 1 sin navegador
python3 carrera_test.py  # Race 1 vs 1: rival simulado, roja, dos teléfonos por WebRTC (códigos en texto) y QR con la cámara
python3 sala_test.py     # Race 1 vs 1 por la sala en internet (sala_local.mjs): crear, unirse, carrera, errores, sin señal
python3 dos_telefonos_test.py [A F …]   # Race 1 vs 1 a fondo: 19 escenarios con dos teléfonos, varios con GPS y acelerómetro por las APIs del navegador (~3 min; solo algunos con sus letras)
python3 sincronia_test.py [rondas] [cortes]   # Race 1 vs 1 con señal mala (red_mala.mjs): qué tan juntas salen las verdes y que nunca baje en uno solo (~11 min)
python3 enlace_test.py; python3 qr_camara_test.py   # enlace WebRTC entre dos páginas; leer QR con cámara falsa
python3 mcheck.py ../matlab/*.m   # revisión estructural de MATLAB (para comparar números: octave/igual.sh)
node semaforo_sim_test.js   # simulador del árbol y la cámara
node reaccion.js            # semáforo punta a punta: sesión simulada + árbol + análisis (~75 s)
node semaforo_mc.js rapido --base ../../archivo/ideas/semaforo_real/resultados_mc.txt   # lectura en todas las
                            # condiciones (~7 min); sin --base revisa los criterios del plan (varios aún no se cumplen)
python3 camara_lector_test.py  # cámara en Chromium con video falso (.y4m): Lector y Apuntar
python3 camara_test.py      # semáforo en la app: neutralidad, demo, permiso negado, historial, zip, migración v1→v2
python3 prueba_camara_test.py  # página de prueba prueba/camara.html (antes: python3 ../app/tools/build_prueba.py)
```

`datos/reales/` tiene las corridas de la pista con su boleta (skill `dragtree-datos-reales`).
