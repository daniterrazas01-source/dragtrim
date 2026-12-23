# Medir con el semáforo real (cámara)

**Guardado, fuera de la app desde la 0.6.2** (Daniel: "presentó uno que otro fallo"; 27 oct: "descártalo por ahora"). La idea y
el código se quedan; no se revisa ni se corren sus pruebas (grupo `semaforo` de `probar_todo.sh`) hasta que Daniel lo
retome. No se ve en Medir, Ajustes, resultados ni Historial (las corridas grabadas con la 0.6 guardan sus datos de cámara, no
se muestran), la cámara no se prende y `prueba/camara.html` no se publica (líneas comentadas en publicar.sh). Con
`index.html?camdev` (o localStorage `dragtrim.camDev = true`) vuelve todo. Especificación:
`archivo/ideas/semaforo_real/plan.md` (+ informes; prototipos en `fuente/pruebas/arbol_proto/`).

## Cómo funciona

(Publicado en la 0.6, el 25 oct; hoy detrás de `CAM_DEV`.) El teléfono va fijo en el carro y la cámara
trasera ve el árbol (como un "tree reader", pero solo mide). En Medir: interruptor "Medir con el semáforo real"
(beta), árbol **Pro .400 / Full .500** (Daniel quitó "Automático" el 25 oct: en los autódromos solo hay esos dos;
quien tenía "auto" toma el de Práctica), "Apuntar la cámara" (tocar los focos de tu carril; revisa luz, foco y
temblor; se ve bien en horizontal) y "Armar" carril izquierdo o derecho. **Sigue neutral, como toda la medición:** armada, la cámara graba
sin verse (video de 2×2 px, opacidad .01; nunca `display:none`, iOS deja de dar cuadros), no se analiza nada, no
hay luces ni vibración; se apaga sola al detectar el arranque (o a los 30 min). Al terminar: "Leyendo el
semáforo…" → reacción en boleta y desde la verde (el formato de Práctica manda cuál va primero), qué tan segura
es, roja, tira de cuadros, avisos, "Cambiar carril", recalcular y "Tu boleta oficial (para calibrar)".
- Archivos: `semaforo_vision.js` (cuadros → brillo de cada foco: estabiliza la imagen, ubica focos, ajusta
  flancos con modelo de LED/incandescente/exposición/PWM), `semaforo.js` (Anillo de cuadros YUV, reloj de
  cámara, flancos, Pro/Full, secuencia, K1, reacción, calibración, CSV), `semaforo_sim.js` (árbol y cámara
  simulados: pruebas y demo), `camara.js` + `camara.css` (DragCam: permiso, Lector con
  requestVideoFrameCallback, pantalla Apuntar). build.py los mete en index.html con los marcadores
  /\*SEMVISION\*/ /\*SEMAFORO\*/ /\*SEMSIM\*/ /\*CAMARA\*/.
- Cálculo: la salida es el apagado del foco de stage (haz a 1 ft); RT boleta = salida − último ámbar (se mide
  directo, el intervalo real puede ser .370/.350); RT verde = salida − verde vista (o ámbar + intervalo
  nominal si no se vio o si cae a más de 70 ms + 1.5 cuadros del nominal: aviso "verde_dudosa"). Roja = roja vista en tu
  columna o RT verde < 0. Si no se ve el stage: salida = tRo − δ (acelerómetro). δ = reloj de sensores −
  reloj de cámara: K1 lo mide en cada corrida con el cabeceo del arranque (cámara contra giroscopio); si
  no, el guardado por carril. La búsqueda se centra en el cruce de 1 ft de procesar() (`tHaz`), no en el
  rollout configurado. El árbol se ubica en la imagen sea Pro o Full; el tipo elegido decide qué secuencia se lee
  y, si con él no hay ninguna, se lee el otro con el aviso "otro_arbol" (un Pro necesita los ámbares juntos y un
  Full escalonados, así que uno no se lee como el otro). K2: sesgo del acelerómetro aprendido de corridas con el stage visto (≥3, MAD < 30 ms).
  K3: corrección con boletas oficiales (≥3) en Ajustes con botón "Usar". También mide el rollout real.
  Con PWM, el ajuste fino usa el rasgo por filas p solo si separa prendido de apagado (contraste ≥ 6; si no, la
  energía e) y su ancla es el primer cuadro prendido en los dos rasgos (un reflejo o el sol la movían ~190 ms).
  En simulación, a 60 fps con PWM la energía sola dio mejor ámbar (σ 3–6 contra 6–10 ms) pero a 30 fps peor:
  revisarlo con video real.
- Datos: IndexedDB 'dragtrim' **v2** con el store 'camdatos' (lo pesado, últimas 30 corridas); en 'runs' solo
  el resumen `run.cam` (~2 KB). El zip agrega `drag_raw_gyro`, `drag_raw_cam` (CSV de rasgos),
  `drag_raw_cam_meta`, `drag_cam_clip` (.bin) y `drag_cam_tira` (.jpg); el meta y el DRAGPACK traen la reacción.
- Página de prueba aparte: `prueba/camara.html` (de `prueba_camara.template.html` con `build_prueba.py`;
  publicar.sh la arma y la copia): cámara y sensores, "mueve el soporte" ×3 (K1), permiso, segundo plano,
  prueba larga (`?larga=N`) y resultados en JSON para compartir o descargar (archivo de diagnóstico).
- Resultados en simulación (aún **sin video real**): a 60 fps de día/sombra/noche/incandescente, ámbar y
  verde con σ ~2–5 ms; RT solo cámara 1.8 ± 5.6 ms; acelerómetro + K1 10 ± 12.5 ms (casi todo es el error
  del cruce de 1 ft de procesar(), que en 200 sesiones da +3.5 ± 12.4 ms; la parte del semáforo 0.9 ± 6.9);
  fusión con K2 de 5 corridas 3.0 ± 6.0; rojas 24/24, rojas falsas 0, carril equivocado 0/24.
  Límites conocidos: PWM (sobre todo 1000 Hz y a 30 fps: stage σ ~15–37 ms), 30 fps en general (RT σ ~8–26),
  sol de frente (a 60 fps lee 83–100 %; a 30 fps 67–92 %). Los criterios del plan que aún no se cumplen (73 al
  25 oct, casi todos de PWM, 30 fps y sol) están en `resultados_mc.txt`, la salida aceptada;
  `semaforo_mc.js --base` compara contra ella (si un cambio la mejora a propósito, se guarda la nueva).
- Falta de Daniel: abrir `prueba/camara.html` en su iPhone (Safari y la app instalada) y mandar el JSON;
  videos en cámara lenta (240 fps) del árbol desde el carro + foto de la boleta; luego ≥5 corridas con la
  cámara y boleta para calibrar (K3).
- Reglamento: los lectores del árbol ("tree readers") están prohibidos en eventos sancionados; la app no da
  la salida ni avisa nada en vivo, solo mide después. En un evento sancionado, avisar al director técnico.
- Pendiente al retomarlo: en el contenedor nuevo (25 oct) camara_test.py falló a ratos en A/D (la cámara falsa
  de lienzo pierde cuadros: RT ±50 ms, 1 vista distinta en la neutralidad); el resto y la parte I (sin ?camdev) bien.
