# Race 1 vs 1

En la app desde la 0.7 (31 oct). Daniel: "programa esta sección, incluyendo la sala, la forma de vincular ambos teléfonos, de
la forma más sencilla que se pueda y visual"; él alinea los autos en la realidad, luego le dicen a la app "ya estamos
alineados" y la app pone pre-stage, stage y baja el árbol; al entrar se elige Full o Pro .400. Especificación de las
piezas: `archivo/ideas/race_1vs1_programa.md`; diseño de fondo: `race_1vs1.md`. Es la única parte
donde la app da la salida; al medir normal nunca lo hace.
- Entrada: el cuadro "Race 1 vs 1" del semáforo de Medir abre la pantalla completa `#rc` (carrera.js): **Crear sala /
  Unirme con código** (lo principal), Probar con rival simulado y, plegado, "¿Sin señal en la pista? Conectar con QR"
  (Crear carrera con QR / Unirme con QR: un teléfono prende su punto de acceso, sin internet).
- **Sala por internet** (31 oct, Daniel: "sin necesidad de un hotspot", idea de la plática "Race 1 vs 1 feature ideas",
  su nota quedó solo en la rama `ccr-707e6cb2-q2bcc4`; él eligió la opción B: sala en una cuenta suya): cada teléfono con sus datos; uno
  crea la sala y ve un código de 5 (sin I, O, 0, 1), el otro lo teclea y entra solo al completar las 5. `DragSala`
  (sala.js) se porta igual que el enlace WebRTC (estado, mensaje, reloj, enviar, aLocal/aOtro) y carrera.js usa
  cualquiera; estados extra: 'esperando' (dentro, falta el otro) y 'desconectado' (reintenta solo; un ping por segundo
  vigila la conexión: 4 s sin respuesta = muerta). Reloj: los dos contra la hora de la sala (Date.now del servidor);
  el programa del árbol va en hora de la sala (`aRef`/`deRef` en carrera.js) con 2.5 s de anticipación. La boleta no
  depende de la sincronía (cada carril contra su verde); la sincronía solo dice qué tan juntas se prenden las verdes.
  Servidor: `fuente/sala/` (Cloudflare Worker + Durable Object con SQLite, plan gratis; `nucleo.js` = la lógica;
  guarda el último hola/config/estado/resultado de cada teléfono para quien se reconecte; se borra al día sin uso;
  solo acepta la app publicada y localhost). **Publicada el 31 oct** en la cuenta de Cloudflare de Daniel (la creó con
  Claude en Chrome siguiendo `fuente/sala/PARA_EL_AGENTE.md`): `https://dragtree-sala.dani-terrazas01.workers.dev`
  (`SALA_PUBLICADA` en carrera.js). Secretos CLOUDFLARE_API_TOKEN y CLOUDFLARE_ACCOUNT_ID en GitHub;
  `.github/workflows/sala.yml` la vuelve a publicar con wrangler al cambiar `fuente/sala/` (en main o en la rama de
  trabajo) y luego corre `fuente/pruebas/sala_real_test.mjs` contra ella (desde el contenedor de Claude no se llega a
  workers.dev: revisar el resultado en el registro de Actions). Sin internet, "Crear sala" vuelve al inicio con lo del
  QR abierto. Pruebas: `?sala=ws://localhost:PUERTO` con `fuente/pruebas/sala_local.mjs` (misma lógica; `/cortar` y
  `/callar` simulan perder la señal); `?sala=` = como si no hubiera sala.
- Emparejar con dos QR (`DragQR`, qr.js + vendor/jsQR.js y vendor/qrcode.js, licencias en vendor/LICENCIAS.md): el que
  crea muestra su código (oferta WebRTC, "DT1o…"); el otro lo escanea y muestra el suyo ("DT1a…"); el primero lo escanea
  ("Ya lo escaneó: leer su código"). Respaldo: copiar y pegar el código en texto. Antes de armar cada código se pide la
  cámara: con ese permiso Chrome y Safari ponen la IP real (sin él, Chrome usa .local y Safari puede no dar candidatos).
- Enlace (`DragEnlace`, enlace.js): WebRTC sin servidores (iceServers vacío), canal 'ctl' (mensajes) y 'reloj' (pings
  tipo NTP en los dos sentidos; offset = reloj del otro − propio, con recta para la deriva).
- Sala: los dos carriles (quien crea = izquierdo, puede cambiar), sensores y "Listo"; el que crea elige árbol Pro/Full y
  distancia 1/8 o 1/4 (el otro lo ve). "Listo: ya estamos alineados" arma la medición de siempre en ese teléfono
  (`DragApp.armarCarrera`, con la distancia de la carrera). Con los dos listos y el reloj sincronizado, el que crea
  manda el programa con 1.5 s de anticipación por Wi-Fi o 2.5 s por la sala (`DragCarreraNucleo.programa`: pre-stage, stage +1 s, árbol +1–2.5 s al
  azar, verde según Pro/Full); el otro lo pasa a su reloj y confirma; si no confirma a tiempo se cancela en los dos.
  Cada salida gasta los dos "Listo" y el estado lleva la ronda (un "Listo" viejo que llega tarde no cuenta).
- Árbol en los dos carriles (mismas luces de Práctica); la verde y el último ámbar se toman del cuadro de rAF en que se
  pintaron; 1.2 s después de la verde el árbol se quita y queda la pantalla neutral de la medición. RT = cruce del
  rollout (R.tRo de procesar) − verde; roja si es negativa; boleta = RT + .400/.500. Sin arranque a los 25 s: "No salió".
  "Cancelar" antes de la verde cancela la salida de los dos; ya corriendo, solo ese carril queda sin terminar.
- Boleta de los dos carriles (`htmlBoleta`): R/T, 60', 330', 1/8, 1000', 1/4 y velocidades, WIN, texto del ganador con
  las reglas de Práctica (roja pierde; dos rojas pierde quien salió primero; si no, menor RT + ET) y "muy cerrada" si la
  diferencia es menor a 0.10 s; una roja por menos de 0.03 s también se avisa (0.8.6), sin cambiar quién gana. Se guarda en `run.race` (programa, verde, sincronía, los dos resultados); el Historial
  dice "Race 1 vs 1, ganaste/perdiste"; el zip trae `drag_race_meta_*.json`. "Otra carrera" vuelve a la sala con
  marcador (por persona, "tú 2 – 1 rival": entre carreras se puede cambiar de carril); si se perdió la conexión, "Volver a emparejar" (por QR) o se reconecta sola (por la sala) y los resultados
  se reenvían solos.
- Rival simulado: otro teléfono de mentira que contesta como el real (su resultado sale de una sesión simulada); si no
  hay sensores, el auto propio también es simulado. Pruebas: `?simsens` hace simulado el auto propio con rival real.
- **Confirmado por Daniel (31 oct):** los dos teléfonos tocan "Listo"; espera al azar de 1 a 2.5 s entre stage y el
  árbol (`tArbol = tStage + 1000 + 1500·azar`); "muy cerrada" si la diferencia es menor a 0.100 s (`margenDudoso`).
- Falta: probarlo con dos teléfonos reales (por la sala con datos, y
  por QR con hotspot de iPhone o Android, iPhone con Android); calibrar el retraso de pantalla de cada modelo (hoy 0 ms,
  `ajusteMs`).
- **Prueba dura con dos teléfonos (24 dic, 0.8.6; Daniel: "el uno contra uno no lo he probado… a ver qué le puedes sacar de
  defectos").** `dos_telefonos_test.py`: 19 escenarios (A–T) de punta a punta, con GPS y acelerómetro falsos entrando por
  donde entran los de verdad. Con la 0.8.5 fallaban 29 comprobaciones; con la 0.8.6, ninguna. Lo que se corrigió, y las
  reglas que quedan:
  - **Sin GPS no hay "Listo".** La sala decía "Sensores listos" con el permiso negado o sin señal, y la carrera se perdía con
    un "No salió". Ahora cada carril dice cómo está (`estadoGps` en app.js) y se revisa cada segundo.
  - **Sin acelerómetro se avisa** en los dos teléfonos y en la boleta ("Con reserva"): Chrome ya pregunta por el movimiento,
    como iPhone; si se cierra la pregunta se mide "Solo GPS" y la reacción sale ~0.3 s mal (con acelerómetro, < 0.02).
  - **"Listo" vale para lo que se veía.** Si la carrera cambia, si se sale de la app o si arranca antes de la salida, se quita
    solo y se dice por qué. El árbol, la distancia y los carriles no se cambian con alguien ya listo (antes uno medía 1/4 y el
    otro 1/8).
  - **El motivo de una cancelación se queda** en la sala hasta volver a tocar Listo (`R.motivo`); antes se borraba al segundo.
  - **Nadie corre solo, también si la app se tapa** durante la cuenta (se cancela en los dos) o si el teléfono se durmió en la
    sala: su reloj interno se detiene y la hora de la sala quedaba atrasada lo que durmió; `revisarReloj` (sala.js y
    enlace.js) lo nota al tocar Listo y al recibir la salida, y vuelve a sincronizar.
  - **La carrera se guarda como se corrió** (`R.salida`: carril, árbol, distancia, sincronía), aunque el resultado del otro
    llegue cuando en la sala ya se cambió la siguiente.
  - **"Ver los detalles de mi corrida" cierra la medición de la carrera.** Antes la siguiente corrida normal seguía siendo de
    la carrera: usaba su distancia y le mandaba al rival otro resultado, que volteaba al ganador.
  - **El resultado llega aunque los dos hayan perdido la señal** y uno ya se haya salido (`presentarse` también con la sala
    vacía). La boleta que espera dice de quién es la falta de señal.
  - **La boleta aguanta una reacción vacía** (pantalla congelada en la verde): cuenta la hora programada. Antes al rival le
    salía la boleta sin ninguna fila.
  - "Cancelar" con la verde ya encendida cuenta como corrida no terminada (antes anulaba la carrera).
  - **"Volver a la sala XXXXX"** en el inicio: si el teléfono cierra la app, regresa con su lugar (también quien la creó), ronda
    y marcador (`dragtrim.carrera.sala`, 12 h). Si fue a media corrida, el rival recibe "Se cerró la app".
- **¿Las dos verdes salen juntas con señal mala?** (31 oct, Daniel: "que aunque esté baja la señal, ambos celulares suelten
  el semáforo al mismo tiempo… que algún celular salga antes"). `sincronia_test.py` (dos teléfonos por la sala local, cada
  uno detrás de `red_mala.mjs`: retraso, variación, picos y cortes por dirección, como red celular; mide con el reloj de la
  computadora cuándo programó y pintó cada uno su verde). Resultados (4 carreras por escenario): Wi-Fi bueno 0.2–1.0 ms
  (la app decía ±15), 4G 0.6–1.0 (±61–71), señal baja 0.7–4.3 (±176–191), uno Wi-Fi y otro señal baja 15–21 (±101), muy
  mala 1–1.3 (±469; 1 de 4 se canceló sola por tardanza), **señal desigual** (a uno le sube lento y al otro le baja lento,
  140 contra 15 ms: el peor caso, ningún reloj por red lo detecta) ~125 ms (±158). Siempre dentro del ± que muestra la app
  (es una cota dura: rtt mínimo/2 de cada teléfono). La señal solo afecta el reloj; la salida se acuerda 2.5 s antes y cada
  teléfono la cuenta con su propio reloj, así que un pico de señal en el momento del árbol no la mueve. Además, en
  pantalla: un cuadro (8–17 ms) y el retraso de la pantalla de cada modelo (sin calibrar, `ajusteMs`). La boleta es justa
  igual (cada quien contra su verde).
  **Fallo encontrado y corregido en la 0.7.4 (publicada el 31 oct, Daniel: "Sí, publica la 0.7.4"):** con un corte total de señal de ~6 s justo al
  mandar la salida, el árbol bajaba en un solo teléfono (el invitado; su "sí" o el "cancela" del anfitrión se quedaban
  atorados). Ahora, durante la cuenta, cada teléfono manda un `latido` cada 250 ms (`LATIDO_MS`) y 1 s antes de los ámbar
  (`REVISION_MS`) revisa que oyó al otro en los últimos 1.5 s (`SILENCIO_MS`); si no, cancela en los dos (el aviso llega
  antes de los ámbar). Solo si el otro dijo en su `hola` que late (`late: true`, 0.7.4+). Si aun así el árbol bajó en uno
  y luego llega el "cancela" del otro, esa carrera queda **anulada** (`R.anulada`, `run.race.anulada`): "esta carrera no
  cuenta", sin WIN ni marcador. Con 0.7.3 los 3 cortes de 6 s daban árbol en uno solo; con 0.7.4, ninguno.
  La sala (Cloudflare) no cambió: pasa cualquier tipo de mensaje.
- **Falla conocida de las pruebas:** qr_camara_test.py falla en el caso extremo "QR lejos y de lado" (lo lee, pero a veces en más de 5 s;
  en la máquina de la mañana pasaba y su código no cambió): depende de la velocidad de la máquina. Si molesta en
  teléfonos reales, hacer más seguido en el ciclo de qr.js los intentos ampliados. (7 nov, con la 0.8.2: en el
  contenedor de ese día no lo leyó en ninguno de los 3 intentos, dos corridas; qr.js y la prueba siguen sin cambios.)
