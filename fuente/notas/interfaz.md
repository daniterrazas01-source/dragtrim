# Interfaz de la app

Decisiones de Daniel sobre cómo se ve y se toca la app, y cómo está hecho cada cosa. Al cambiar algo, revisarlo en las
tres carátulas, de día y de noche, con y sin fondo. Los fondos tienen su nota: `fondos.md`.

## Práctica

- Un toque que el teléfono interrumpe (notificación, llamada, gesto) no es salida ni luz roja: se repite (24 dic, 0.8.6).

Simulador de árbol Pro .4 / Full .5, solo y 1 vs 1 en el
mismo teléfono (multitáctil), salida "soltar" (transbrake) o "tocar", luz roja (incluye salir
antes de que baje el árbol), reglas de pista en 1 vs 1 (roja pierde; dos rojas: pierde quien
salió primero), "retraso de tu auto", estadísticas por tipo de árbol.
Con **"Tocar"** (0.6.6, Daniel): como alinearse en pista, 1.er toque pre-stage, 2.º stage (ahí baja el árbol solo) y
3.º la salida; después de una salida, un toque solo vuelve a pre-stage. "Soltar" no cambió.
Reacción en **dos formatos** (0.3.1): **boleta** (desde el último ámbar, perfecta .400 Pro /
.500 Full, como el ticket de pista) y **desde la verde** (perfecta .000).

## Logo

Es el C13 (en la app desde la 0.6.3) de `archivo/logo_pendiente/v5/` (historia de cada cambio
en su LEEME). DRAG en letra de bloque dibujada a mano (forma de "Full Pack 2025") inclinada hacia atrás y creciendo de
la G a la D; TREE = el árbol como T (una barra con 4 foquitos de stage, 3 ámbar, verde, rojo; girado 42° sobre su
poste, paralelo a la R) + R, E, E cuadradas a lo alto (forma de "Platinum Sign Over"); TREE negro con contorno
blanco; todo inclinado 8° hacia arriba; abajo "On the mark" en cursiva (Mr Dafoe, OFL; la calcomanía decía "On your
mark"). Esas dos letras de dafont son solo de uso personal: **no usar sus archivos**, las letras están dibujadas en
`hacer_logo.py`. Para cambiar el logo: editar `hacer_logo.py` y correrlo (regenera `fuente/app/src/logo.svg` y
`fuente/app/src/icono/*.png`), luego build. En la app: barra de arriba (80 px de alto; desde 0.6.4 con "On the mark" abajo, un poco más grande, y sin la etiqueta
"beta": Daniel la quitó y la versión ya no dice "beta"), colores por tema
(`--logo-drag/-tree/-borde`, `.lg-*`), las luces se prenden al abrir (`.lz-0…5`); ícono = el logo en fondo #24282c
(build.py lo toma de `src/icono/`). En iPhone el ícono ya instalado no cambia (iOS lo guarda al instalar; no pedir
reinstalar); las instalaciones nuevas sí lo traen.

## Letra

**Letra tipo Rooster Racing** (25 oct, con todos los fondos y sin fondo): **Saira Black Italic** (OFL, la más parecida
a la letra del logo; `fuente/app/src/fuentes/`; build.py la mete en index.html como data URI) en lo que Daniel marcó:
títulos de cada pantalla (`h2`), etiquetas (`.lab`: Modo, Árbol, Peso…), todos los selectores (`.seg button`), botones
principales (`.primary`) y pestañas, en todas las pantallas. Las letras chiquitas (ayudas, descripciones, datos,
tarjetas) no. `font-synthesis: none` para que no se incline doble. Si manda el archivo de la letra original, cambiarla.

## Franja del notch / isla del iPhone

**Franja del notch / isla del iPhone** (0.6.2, 25 oct): es pantalla activa, como pidió Daniel: el fondo (fijo) se ve
detrás de la hora y la batería y lo que se desliza hacia arriba pasa visible por ahí (se probó una franja `.notch` que lo
tapaba y Daniel pidió quitarla). El contenido empieza bajo la hora (`padding-top: env(safe-area-inset-top)`). Ahí no
caben GPS/Acel/Pantalla: iOS pone la hora y la batería a los lados de la isla. **No cambiar
`apple-mobile-web-app-status-bar-style`** (black-translucent desde 0.2): iOS lo lee al instalar y cambiarlo exigiría
reinstalar. Desde iOS 26.1 el sistema pone un degradado oscuro sobre la hora (no se puede quitar). La vista previa
"Drag Trim en iPhone" lo simula (iframe a pantalla completa 393×852 con las zonas seguras puestas a 59/34 px).

## Franja de la hora y la cámara en Android

**Franja de la hora y la cámara en Android** (0.6.7, 27 oct, Daniel: "optimízalo para el notch de Samsung", trae un
S22 Ultra y un S25): en Android la app instalada **no se puede dibujar detrás de la hora** (Chrome todavía no lo deja en
apps instaladas; lo están arreglando; abajo, en la barra de gestos, sí llega desde Android 15). Esa franja, donde va el
hoyito de la cámara, la pinta el sistema del color de `<meta name="theme-color">`: `pintarBarra()` en app.js le pone el
color que queda arriba (lo de arriba del fondo con su velo, `ARRIBA` que calcula build.py con las filas 0.5–4 % de cada
fondo; sin fondo, el color de la app; corrida = velo 0.92; Práctica, cámara y carga encima) y cambia sola
(MutationObserver + cambio de modo oscuro del teléfono). Manifiesto: background_color y theme_color #141618 (la carga).
Cuando Chrome lo arregle, el CSS de iPhone (`env(safe-area-inset-*)`) ya lo deja como en iPhone (barra_test.py H lo
simula). En iPhone no cambia nada. Vistas previas (31 oct, Daniel: "solamente pon 3"; con la 0.7.3): "Drag Tree en iPhone"
(claude.ai/artifact/EPUsRwc3cSm8D5yLnrHyJ6, app.html con zonas 59/34), "Drag Tree en S24 Ultra" (6k6KfEsENGHLae9LgfQwLo,
384×832, tres modos: hoy 0/24, pantalla completa 30/0, como iPhone 30/24) y "Drag Tree en horizontal"
(8vrsZy1nkJkpPkSGACnCLT: teléfono acostado, iPhone 852×393 con zonas 0/59/21/59 o Samsung 832×360 bajo la barra de
arriba, y los botones de Ajustes → Orientación que se tocan dentro de la app; sus app_h_*.html empiezan en 'todo').
Cada una lleva index.html con `env(safe-area-inset-*)` cambiado por esos px; para actualizarlas, rearmar esas copias. Daniel pidió lo mismo que en iPhone (fondo detrás y pantalla activa):
hoy solo se acerca **pantalla completa** (`display: fullscreen` o la API de pantalla completa + viewport-fit=cover: el
fondo llega a la cámara y se toca, pero Android esconde la hora y la batería; sin probar en teléfono) o la **app nativa**
(APK con Capacitor: ahí sí como iPhone). Daniel no ha elegido.

## Medir: sensores y cancelar

De la revisión del 24 dic (0.8.6); `resistencia_test.py` lo cuida.
- Permiso de ubicación negado: se explica y "Activar sensores" regresa, para volver a intentar sin cerrar la app. Sin permiso de
  movimiento se puede medir (solo GPS), y el botón se queda como "Dar permiso de movimiento".
- Al regresar a la app, si en 5 s no llega GPS se pide otra vez (`revivirGps`; en iPhone a veces se queda muerto).
- A media corrida, "Cancelar" pide un segundo toque ("Toca otra vez: se pierde esta corrida"); no es un `confirm()` porque
  detiene la app mientras contestan y se perderían lecturas. Esperando el arranque sale con uno. Mientras calcula no hay botones.
- Si el teléfono no tiene espacio, la corrida se queda en el Historial hasta cerrar la app y se pide exportarla.
- La app abre con la copia guardada si la red no termina en 2.5 s (sw.js en build.py): con una rayita de señal se quedaba colgada.
  Una página de error del servidor ya no reemplaza esa copia.

## Pasar la corrida con QR

0.8.7, 24 dic. Daniel: "en cada código poner una opción abajo en el mismo ticket… con un QR para escanearlo, que ese lo
escanees tú", en vez de exportar el zip y batallar para pasarlo; "si no cabe en un solo QR, que la misma aplicación te dé
varios y yo te paso la foto de la pantalla de mi teléfono… que no pierda detalles de la corrida". Él le toma la foto con su
tablet y se la manda a Claude; para leerla, skill `dragtree-datos-reales`.

- **"Pasar a Claude con QR"** (`#rQR`, `.slip-qr`) al pie del ticket; en una corrida sin resultado, entre los botones; en la
  boleta de Race 1 vs 1, `#rcPasarQR`. Abre `#tq` (`ticket_qr.js`, `DragTicket`): hoja blanca siempre, en las tres carátulas y
  de noche, porque es para una cámara.
- **Qué lleva:** GPS, acelerómetro y giroscopio crudos (los sensores, desde ~6 s antes del arranque), los ajustes con que se midió, los tiempos que dio la app, modelo del teléfono, las condiciones (abajo) y si
  hay, la reacción de la cámara, la boleta oficial apuntada y lo de Race 1 vs 1. El giroscopio va
  desde la 0.8.8 (Daniel, 25 dic: "incluye también los de giroscopio para no complicarnos la vida en enviarnos los datos"). No
  lleva los datos de la cámara (el cálculo de la corrida no los usa): esos, en el zip.
- **Ajustes y condiciones** (0.8.8; Daniel, 25 dic: "que sepa los ajustes que estoy usando, rollout y todo ese tipo de cosas… conocer
  todo lo que pasó en la corrida y me digas tú… modifica estos para la siguiente"): rollout, distancia, acelerómetro, arranque válido,
  unidades y orientación; número de pasada del día, cuánto esperó, por qué terminó, segundo plano, pantalla, batería, navegador, si es
  la app instalada, movimientos ignorados, si se recalculó después, y el clima de Calcular si se tomó en las últimas 6 horas. Se
  guardan al medir en `run.con` (`condiciones()` en app.js), ocupan ~150 bytes (no agregan QR) y van igual en la meta del zip. Un dato
  nuevo se agrega en `CON` de `ticket_qr.js` y no cambia el `FORMATO`. Para qué sirven: skill `dragtree-datos-reales`, "De pasada en pasada".
- **Tamaño:** de 78 KB del zip a 4.9–6.3 KB (sin giroscopio eran 3.7–4.9). Recalculada desde el QR da los mismos tiempos (±0.001 s). El iPhone da el
  acelerómetro con más decimales y se redondea a 0.05 m/s².
- **Cuántos QR:** `elegir()` busca el acomodo con los cuadritos más grandes; lo normal son 2 en una pantalla (con datos de iPhone,
  hasta 8 chicos, también en una). Con menos de
  1.6 px por cuadrito las fotos ya no se leen, y entonces reparte en varias pantallas ("Siguiente"): pasa en teléfonos muy
  chicos o con GPS de 10 Hz.
- El texto y los botones de arriba se ponen **antes** de medir el espacio: al revés, el segundo QR se salía de la pantalla.
- Cambiar cualquier cuenta de `ticket_qr.js` (predicción, redondeos, orden) exige subir `FORMATO`, y que el lector siga
  sabiendo leer el anterior: puede haber teléfonos con la versión vieja.
- Probado con fotos simuladas (`foto_falsa.py`) y con las primeras 3 fotos de Daniel (25 dic, formato 1): se leyeron completas.
  La primera foto real con giroscopio (formato 2, 0.8.8, corrida de 5:19) también se leyó completa: de noche, cuarto oscuro, a la primera.
- **Teléfono firme o suelto** (0.8.9): el renglón "Teléfono" de "Calidad de los datos" dice "firme (4°)" o "se inclinó 16°, corregido". El
  límite es 10°: fijo, el puro cabeceo del carro da 4–5° en simulación; suelto en la guantera dio 14, 16 y 21° de verdad.
- Un renglón nuevo en "Calidad de los datos" va con valor corto: si es largo, apachurra la columna de los nombres.

## Atajos de Medir

**Atajos de Medir** (0.6.8, 30 oct, Daniel: "que los botones sean más chicos… para que se vea más el fondo", luego
"ponlos de manera vertical" y al final "más cuadrados, que parezcan como semáforos en vertical"): "Corrida simulada"
(`#btnDemo`), "Race 1 vs 1" y "Antes de la pista" son tres botones cuadrados de 72 px (ícono arriba, nombre abajo), uno
encima de otro a la izquierda, dentro de una caja oscura como el árbol de Práctica (`.atajos-arbol`, 88 px de ancho;
con fondo, borde blanco de sticker). A la derecha queda libre y se ve el fondo. Antes de salir a la pista (`#antesPista`, con
`#howtoCam` adentro) ya no es `<details>`: su botón (`aria-expanded`/`aria-controls`) se prende con el color del fondo
(sin fondo, ámbar) y abre su explicación a la derecha del semáforo (código junto a `#btnDemo` en app.js). Race 1 vs 1
(`#atRace`) abre su pantalla completa (`carrera_1vs1.md`). Antes se probaron una fila horizontal y botones largos delgados.

## Teléfono acostado

**Teléfono acostado** (0.7.2, 31 oct, Daniel: "en el soporte para celulares la mayor parte de las veces lo ponemos de forma
horizontal"; pidió Medir y Race 1 vs 1, y lo demás "como tú la veas"): manifiesto `orientation: any` (en Android la app
instalada lo toma cuando Chrome la actualiza, puede tardar ~1 día; en iPhone gira ya, sin el candado de rotación). Solo
con `(orientation: landscape) and (max-height: 500px)` (teléfonos de lado; vertical y tablets no cambian), al final de
style.css: logo, indicadores y pestañas en un **riel a la izquierda** (`--riel`; .top fijo arriba del riel, .tabs de
arriba abajo con su indicador vertical); Medir en dos lados (el semáforo de atajos a la izquierda; distancia, los 4
sensores en fila y el botón a la derecha; "Antes de la pista" ocupa ese lado mientras está abierto); midiendo: texto a la
izquierda, velocidad y botones a la derecha; resultado: la boleta flota a la izquierda; Race 1 vs 1: cada pantalla en dos
lados con `.rc-lado` (en vertical `display: contents`, no cambia nada), árbol más grande, boleta de los dos carriles a la
izquierda y quién ganó + botones a la derecha; Práctica: zonas para los pulgares a los lados del árbol (solo: a la
derecha); carga más chica. Respeta las zonas seguras (isla del iPhone a un lado). `horizontal_test.py` (iPhone 852×393
con zonas 59/59/21, S24 Ultra 915×412, chico 667×375, S25 con la barra de arriba 780×336).

## Práctica acostada, árbol de arriba a abajo

**Práctica acostada, árbol de arriba a abajo** (**publicado en la 0.8.2**, 7 nov; Daniel: "el semáforo se ve muy chiquito y
el botón está muy grande… que el semáforo abarque toda la pantalla verticalmente y el botón que sea una tercera parte
más chico"): el árbol al centro mide todo el alto (`--pt-alto`; focos `--pt-foco` ≈ 49 px en iPhone, antes 30); a la
izquierda "Cerrar", el tipo de árbol, la reacción del carril izquierdo y su zona; a la derecha el marcador, quién ganó,
la reacción del derecho y su zona (solo: la reacción a la izquierda y la zona a la derecha). Las zonas miden 2/3 de lo
de antes (`--pt-zona-alto`; ancho 70 %, en solo 78 % de su lado) y van abajo pegadas a la orilla. `.pt-top`, `.pt-res`
y `.pt-zones` son `display: contents` y sus piezas se acomodan sueltas en la cuadrícula. horizontal_test D lo revisa
(también que con los textos más largos nada se encime). Race 1 vs 1 no cambió.

## Ajustes → Orientación

**Ajustes → Orientación** (0.7.2, Daniel: "si no lo activas, la aplicación no se acuesta"): `S.orientacion` = 'no'
(de inicio: "No girar"), 'medir' ("Solo Medir": Medir, midiendo y su resultado, y Race 1 vs 1; no Práctica, Calcular,
Historial ni Ajustes) o 'todo' ("Toda la app"). `aplicarOrientacion()` al principio de app.js (al girar, al cambiar de
pestaña y con la clase de body): si se permite y el teléfono está de lado, `html.acostada` (el diseño de lado del bloque
`@media (orientation: landscape) and (max-height: 500px)` solo aplica con `:root.acostada`). Si no se permite: con la app
instalada en Android intenta `screen.orientation.lock('portrait-primary')` (fija de verdad); si no se puede (iPhone no
deja; pestaña del navegador), `html.girada` gira la app al revés con CSS y queda derecha respecto al teléfono, como si
estuviera fijada (body fijo, rotado ±90° según `window.orientation`/`screen.orientation.angle`: 90 → rotate(−90deg),
270 → `.girada-270`, rotate(90deg); `#marco` = envoltura de encabezado, contenido y pestañas: en vertical `display:
contents`, girada es lo que se desplaza y las pestañas van `sticky` abajo; zonas seguras `--sa-t/r/b/l`, alto `--alto` y
unidad `--u` (1vh) se cambian a las del teléfono; `subir()` en vez de `window.scrollTo(0, 0)`; sin deslizar entre
pestañas). Las ventanas encima (Práctica, Race 1 vs 1, carga) se giran con la app. Al girar, iPhone anima su giro y la app
se compensa al terminar.

## Carátula 2026 (la 2, la de inicio)

Daniel (31 oct y 1 nov): rediseño **con los fondos y sus colores** (el color principal de cada fondo, `--acento`; sin fondo,
el de la app) y **sin cambiar la letra** ("esa sí no la quiero que se mueva": Saira Black Italic donde está hoy, p. ej. "1/8
de milla", "1/4 de milla", "Armar medición"; nada de Barlow). Maqueta de origen: claude.ai/artifact/KvvibEKpijqMBP73b4xhFF.
Vista previa: artefacto "Drag Tree 2026" (claude.ai/artifact/5RKtcktzFLSDrs6MRpKeJR; app.html = dist/index.html con las
zonas seguras en 59/34 px, como "Drag Tree en iPhone").

Sin fondo, negro OLED (#050607); losas grafito (`--surface` #101317, orilla `--raya`, radio `--r-losa` 20 px) en vez de
paneles con borde; cristal (`--glass`, blur 22 px) solo en la barra de pestañas, la píldora de sensores, los selectores
y los botones secundarios; botones principales de 56 px con brillo; pestañas **flotantes** de cristal con íconos
(`--tabs-h` 62 px, a `--tabs-b` = máx(12 px, zona segura − 4) del borde: arriba de la rayita del iPhone) y una
pastilla que se desliza (los botones van encima: `position: relative; z-index: 1`, si no la pastilla se queda con el
toque). Medir: GPS a lo ancho con precisión, frecuencia y **rayitas de señal** (`#sBarras`, `#sGpsTxt` en
tickEstado) y la **última corrida** con sus tramos (`#ultCorrida`, `pintarUltima()` al mostrar Medir; se toca y abre
su boleta; desde la 0.8.1 trae una **tacha** arriba a la derecha, `#ultQuitar` dentro de `#ultCaja`, que la quita hasta la
siguiente corrida: guarda su id en `dragtrim.ultOculta`; 1 nov, Daniel: "un botón de tacha para poder quitar esa parte
cuando no la quieras ver"). Con fondo: el color del fondo en botones, selector y pestaña elegida; las losas son oscuras sobre el fondo
(sin el borde blanco de sticker); se quedan los títulos como etiqueta chueca y la boleta pegada. Árbol (Práctica y
Race): caja con orilla y focos con brillo (mismos colores; prenden al instante). De lado: el riel es una tarjeta de
cristal. Se quedaron a propósito: la letra, el logo, la boleta, la medición neutral y el **semáforo vertical de
atajos** de la 0.6.8 (la maqueta los ponía en fila; Daniel los pidió verticales).

### Detalles de pulido (0.7.3, valen para todas)

Avisos `.msg`/`.avisos` como recuadro con tinte (sin la raya gruesa a la izquierda), `--ease-pop` sin rebote, `.stat` con el
valor abajo (de lado "Frecuencia GPS" ocupaba dos renglones), boletas sin cortes ("1/4&nbsp;MI", "PRO&nbsp;.400", "RACE 1
VS 1"; de lado la boleta de la carrera más ancha), `::selection`/caret/deslizadores con el color de la app.
Los recuadros de la boleta (`.kpis > div`) dejan el valor abajo aunque el nombre ocupe dos renglones.
Detector de impeccable: `IMPECCABLE_BROWSER` = un envoltorio de `/opt/pw-browsers/chromium` con `--no-sandbox` (como root no
abre sin eso); las sombras duras que marca son del estilo sticker (a propósito) y lo de la carátula Original no se toca
(Daniel: "esa ya está correcta").

## Carátulas

Son tres (Original, 2026 y Tablero): se eligen en **Ajustes → Apariencia** (`S.caratula`
'original' | '2026' | 'tablero', de inicio '2026'; `aplicarCaratula()` en app.js pone `<html data-caratula>`). `style.css` es la
Original (la de la 0.7.4) y junto a cada regla que la 2026 cambia va su versión con `:where(:root[data-caratula="2026"])`
(no cambia la especificidad ni el orden); las reglas que la 2026 quita llevan `:where(:not([data-caratula="2026"]))`.
Se armó con `fuente/app/tools/fusionar_caratula.py` (compara las dos hojas completas regla por regla). Comprobado píxel a
píxel (4 fondos × claro/oscuro × 9 pantallas, sin Ajustes): la Original = la 0.7.4 (0 diferencias) y la 2026 = el
rediseño (1 píxel de orilla del logo en claro sin fondo, mismo tamaño y estilos: ruido). Lo que cambia de marcado: el
bloque de sensores de Medir sale de una plantilla por carátula (`tplStatusOriginal` / `tplStatus2026` / `tplStatusTablero` en
index.template.html; tickEstado y pintarUltima aguantan que falten `#sBarras`, `#sGpsTxt` y `#ultCorrida`) y las
pestañas traen ícono (`.tabs button svg`, oculto en la Original).

## Ajustes en dos pestañas

**Ajustes en dos pestañas** (1 nov, Daniel: "orientación, tema y fondo de pantalla… en una sola pestaña… y tipo de
carátula"): `#segAjustes` (role tablist, flechas/Inicio/Fin) con **General** (rollout, unidades, arranque válido,
acelerómetro, cámara, instalar, borrar historial) y **Apariencia** (carátula, fondo y qué tanto se ve, tema,
orientación, animaciones). Los botones de carátula dicen **1, 2 y 3** (= Original, 2026, Tablero; por dentro se guardan
con su nombre) y **sin explicación** (1 nov, Daniel: "en vez de que se llamen original, 2026 y tablero solo ponles 1, 2
y 3, además quita la explicación"; 0.8.1). Los `.seg` aceptan `aria-selected` además de `aria-checked`.
caratulas_test.py lo revisa; barra, calc y horizontal tocan antes `#ajTabApariencia`.

## Carátula Tablero (la 3)

**Carátula Tablero** (1 nov, Daniel: "inspírate en los tableros de los autos de los 80s y 90s… entre digitales y
analógicos… y esencia de los 2000s… utiliza la skill de UI/UX"; UI/UX Pro Max: Skeuomorphism + Retro-Futurism sin
"glitch" + Y2K, su `--design-system` salió fuera de tema y se buscó por estilo/letra): `S.caratula = 'tablero'`. Se arma
**sobre la 2026**: todas las reglas de la 2026 llevan `:where(:root:is([data-caratula="2026"], [data-caratula="tablero"]))`
(y sus guardas `:not(... , ...)`) y al final de style.css va el bloque "CARÁTULA TABLERO" con
`:where(:root[data-caratula="tablero"])`, que le gana por ir después (al tocar una regla de la 2026, revisar el Tablero).
De noche: fibra de carbono (`--carbono`), cápsulas con bisel de cromo, ventanas de pantalla VFD que brillan
(`--vfd` #3ff0d2; `--brillo` usa currentColor), números de 7 segmentos **DSEG7 Classic Bold Italic** (OFL, de npm
`dseg` 0.46.0; `unicode-range` solo dígitos . : - para que las letras y unidades salgan en otra letra; se carga al haber
dígitos) y leyendas **Michroma** (OFL, Google Fonts); botones como teclas iluminadas, consola fija abajo con un foquito
en la tecla elegida (`.tabs::before`), selectores como interruptores con foquito (`.seg button…::after`). De día (tema
claro): medidores de cara blanca de los 2000 y ventanas LCD (`--ventana` #c4d0b3, números oscuros sin brillo), aluminio
cepillado. Con fondo: brilla el color del fondo (`--vfd`, `--boton`, `--led` = `--acento`; en Gallos/rojos parece LED
rojo). Lo analógico: velocímetro con aguja en Medir (`tplStatusTablero`: `.tb-dial` + `.tb-aguja`, `--vel` en `#sStatus`
desde tickEstado) y al medir (`#liveMain` es un velocímetro: arco, rayitas y zona roja con `::before`, aguja con
`::after`; `--vel` en `#medirSesion` = velocidad/240 km/h en espera y corriendo; en el centro, la velocidad o ya
corriendo la distancia, como el odómetro dentro del velocímetro). La Saira no cambia (títulos con cromo, selectores,
botones, pestañas). Práctica y Race 1 vs 1 siempre de noche (`.rc` redefine los colores). build.py mete en index.html
todas las `url("fuentes/*.woff2")` (licencias en `src/fuentes/OFL-*.txt`). Comprobado: con el Tablero agregado, la
Original y la 2026 siguen igual píxel a píxel (0 diferencias); caratulas_test.py (E) revisa el Tablero.
Vista previa: el mismo artefacto "Drag Tree 2026" (abajo, botones Original / 2026 / Tablero que tocan los de Ajustes
→ Apariencia dentro de la app; se guarda como si se tocara ahí).
Daniel pidió (1 nov) que en el Tablero la precisión y la frecuencia del GPS fueran barras curvas como un tablero
digital de los 80 (foto de un Corvette) y luego lo descartó: "deja la carátula de tablero como anteriormente estaba"
(se hizo y se deshizo, commits d2abd1f y 51c9271). No retomarlo salvo que lo pida.

## Deslizar entre pestañas

**Deslizar entre pestañas** (0.6.2, 25 oct, Daniel lo pidió "como nativa de iPhone"): con el dedo a la izquierda/derecha
se pasa a la pestaña de al lado. Al tomar el dedo de lado, las pestañas de los lados ya se pintan (`prepararVista`,
`data-entra` = sin la cascada de entrada) a ±ancho y se mueven pegadas a la actual; cada una se pone a la altura donde
quedará al pasar (si la actual está bajada, la nueva empieza arriba, bajo la hora; `sN`), así al soltar no hay brinco.
Pasa con más de 1/3 del ancho o rápido (> 0.3 px/ms y > 24 px, sin regresar el dedo); si el dedo se detuvo > 80 ms
antes de soltar, no cuenta la velocidad. Termina con la curva de iOS cubic-bezier(.25, 1, .5, 1) en 240–420 ms según
la velocidad del dedo; la pestaña de abajo se marca al soltar. En la primera y la última, orilla elástica. Mientras
termina (`ocupado`) no se toman toques, deslizadas ni clics. **0.8.5** (16 nov): `:root.desliza-tab { overflow-anchor:
none }` en style.css: Chrome (Android) movía la página solo ("scroll anchoring") al asomar una pestaña alta como
Práctica y la vecina salía ~877 px arriba (deslizar_test L, que fallaba en todas las versiones); lo encontró el ayudante. No se usa sin pestañas (corrida, resultado de corrida,
semáforo de Práctica, cámara), desde la orilla (24 px: gesto de "atrás" de iPhone y Android), en un campo con el
cursor, en un deslizador ni en algo que se recorre de lado (tablas de Calcular). Bloquea el clic del dedo 400 ms
después de soltar. Sin animaciones: cambia al soltar, sin seguir al dedo. Código al final de la navegación en app.js.

## Pantalla de carga

**Pantalla de carga** (0.6.4, 26 oct, Daniel): al abrir la app, 2 s en fondo #141618 con el logo mediano (con "On the
mark"; las luces se prenden en orden) y abajo "By" a la izquierda del logo de Rooster Racing (desde 0.6.5; `fuente/app/src/carga/`, copia de
`archivo/originales/logo_rooster_racing.png`; build.py lo recorta y lo mete como WebP). Se desvanece 0.3 s al final
(sin animaciones solo se quita). `#carga` en index.template.html, `.carga` en style.css, el reloj al inicio de app.js.

**En las pruebas automáticas no sale** (`navigator.webdriver`) salvo con `?carga` (carga_test.py), así las demás pruebas
no esperan los 2 s.

## Selectores

La marca de los `.seg` que se desliza va a la posición y al ancho del botón elegido
  (`marcaSeg` en app.js pone `--seg-x`/`--seg-w`). Antes suponía botones iguales y con textos largos
  ("Atmosférico", "Automático" a 320 px) quedaba corrida; camara_test.py (H) lo revisa en todas las pestañas.

## Nombre

"Drag Tree" desde la 0.5.1 (antes "Drag Trim"). Solo cambió lo que se ve (título, logo, boleta, manifest, Ajustes).
A propósito NO cambiaron: la URL/repo `dragtrim` (cambiarla perdería la app instalada y su
historial), las claves de almacenamiento `dragtrim.*`, la base IndexedDB 'dragtrim' ni los nombres
de los zips exportados. En iPhone el nombre bajo el ícono queda como se instaló ("Drag Trim"):
**no pedirle reinstalar** para cambiarlo (borraría el historial).
Daniel decidió (13 oct) dejar así los íconos de sus dos dispositivos ("Drag Trim"); no proponer
respaldar/reinstalar para cambiarlo. Instalaciones nuevas ya salen como "Drag Tree".

## Instalar

Guía de instalación en Medir (solo en teléfono, si no está instalada;
"Ahora no" la oculta: `dragtrim.guiaOculta`) y en Ajustes ("Instalar la app"). **Sin botón de
compartir, a propósito**: Daniel quiere pasar el enlace él mismo para tener control. Detecta iPhone/iPad Safari (Compartir → Agregar a inicio; iPad: arriba a la derecha),
Chrome/Edge en iOS, navegadores dentro de Instagram/Facebook/TikTok (pide "Abrir en el navegador"),
Android Chrome (botón Instalar con beforeinstallprompt, o menú ⋮) y Samsung Internet. En iOS los
datos de Safari y los del ícono son distintos: por eso la guía dice usar siempre el ícono.
Se corrigió la barra de pestañas ilegible con el teléfono en modo claro y tema Automático (venía de 0.4).
