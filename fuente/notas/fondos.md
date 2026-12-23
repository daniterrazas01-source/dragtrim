# Fondos de pantalla y su brillo en Práctica

Son 8: los 6 fondos sticker bomb que Daniel hizo (+ "Gallos" desde 0.6.2 y "Rooster" desde 0.8.2) (`fuente/fondos/*.png`,
el build los convierte a WebP en `fondos/`). Con fondo, la app usa estilo sticker: paneles con
borde blanco, títulos como etiqueta chueca, color principal según el fondo (neón / rojo / blanco).
Ajustes: elegir fondo o "Sin fondo" y qué tanto se ve (velo). Por defecto: Combinado, nivel medio.
En una corrida el velo sube a 0.92. Las luces del semáforo de Práctica no cambian.
Ojo: los stickers tienen marcas reales (NOS, Holley, JEGS…); para tiendas de apps habría que cambiarlas.

## Gallos

**Fondo "Gallos"** (0.6.2, 25 oct; 7.º fondo, color principal rojo): el Blanco y negro original (que no cambia) + los
logos de Rooster Racing, el equipo de Daniel: **tres R rojas con flamas** (del logo 1, sin el texto; sticker con
borde blanco y orilla negra: izquierda arriba, izquierda a media pantalla, derecha a media pantalla) y el **logo RRG**
completo (sticker negro con borde blanco) arriba a la derecha, todos a los lados del árbol de Práctica. Los pega
`fuente/fondos/logos_rooster.py` (para moverlos: LUGAR) sobre `archivo/originales/fondo_marcas_blanco_negro_sin_rooster.png`
y deja su forma y su huella en `brillo/rooster-gallos*.png`; `hacer_mascaras.py` (PROPIOS, LOGOS['gallos'] = los del
Blanco y negro) prende esos logos en verde y en rojo y salta solos los que quedaron tapados (JEGS, STRANGE, cápsula
NOS). Brillo: verde 12.1 %, rojo 15.3 %.

**Más logos de Rooster en Gallos** (**publicado en la 0.8.3**, 8 nov; Daniel: "ponle que aparezca el sticker de RRG otras 3
veces y el de la R con flamas… otras 2 veces más, o sean 5"): **5 R y 4 RRG**, de pie (LUGAR: a la izquierda R, RRG, R,
RRG, R y a la derecha RRG, R, R, RRG, todos fuera de la columna del árbol) y acostado (LUGAR_ACOSTADO en acostados.py,
a los dos lados del árbol, sin tocar la orilla). Tapan más logos del Blanco y negro: `hacer_mascaras.py` ahora también
salta los que quedan tapados **en parte** por un logo propio (punto a ≤16 px de la huella que ya no se encuentra; p. ej.
NITROUS OUTLET bajo el RRG de abajo a la derecha). Brillo de pie: verde 14.2 %, rojo 17.1 %.

## Fondos acostados

**Fondos acostados** (**publicado en la 0.8.2**, 7 nov; Daniel: "cuando lo acuesta simplemente le hace zoom al fondo… que
se vea con el mismo zoom con el que se ve un fondo cuando está el teléfono en vertical… hazlo con todos los fondos"): con
la pantalla de lado (`@media (orientation: landscape)` sin `html.girada`; también tablets y computadora) cada fondo usa
su versión acostada `fondos/<id>_h.webp` (2260×1080) y en Práctica sus formas `fondos/<id>_h_brillo_<color>.webp`: los
stickers salen del tamaño que de pie (~4 % más grandes; antes ~2.2 veces). Variables `--fondo-url-h`, `--brillo-verde-h`
y `--brillo-rojo-h` (aplicarFondo; si faltan, el vertical); Android: `ARRIBA_H` (build.py) para la franja de la hora
(`fondoAcostado()` en pintarBarra); `precargarAcostado()` baja el acostado 2.6 s después de abrir (no parpadea al girar
y queda guardado para la pista sin señal), salvo con "No girar" en un teléfono (ahí nunca se ve). Los arma
`fuente/fondos/acostados.py` (2700×1290; solo numpy y PIL): a la izquierda las primeras 1290 filas del vertical, a la
derecha las últimas 1290 (las 216 de en medio no se ven) y la unión de 120 px tapada con 7–9 stickers completos del mismo
fondo, apilados con su sombra; las copias casi siempre en su **otra versión** (blanco↔negro; rojo↔verde; en Rojo
rojo↔negro; en Neón neón↔negro) para que no se note que se repiten; no prenden en Práctica. `RECETA` = qué sticker,
dónde, giro y versión; la buscó `acostados_buscar.py` (necesita scipy; 6 semillas por fondo, escogidas a ojo; `SIN` =
stickers que se separan mal). Botella NOS = Combinado rojo acostado + la botella en medio; Gallos = Blanco y negro
acostado + los logos de Rooster en `LUGAR_ACOSTADO` (dos R a la izquierda, R y RRG a la derecha). Si cambia un fondo
vertical o sus formas de Práctica, volver a correr acostados.py (y si cambian sus stickers, rehacer su receta).
acostado_test.py lo revisa. Vista previa: "Drag Tree en horizontal" con selector de fondo y "Nuevo / Antes".

## Rooster

**Fondo "Rooster"** (**publicado en la 0.8.2**, 7 nov; Daniel: "añadir un fondo más, que se llame Rooster… Ford y
Chevrolet… que aparezcan tres veces cada uno… y los logos de marcas que ya tenemos: NOS, AEM, Holley, Summit,
Arrancones, Two Step, Fueltech, Jex, MSD, Cuarto de Milla, la botellita de nitro, Moroso, el turbito y Aeromotive";

**"Jex" se tomó como JEGS**, el de cuadritos; si era ZEX, cambiarlo en STICKERS): 8.º fondo, color principal rojo
(`#ff3d2e`), colores blanco, negro y el rojo de Rooster Racing (los stickers de neón pasan a rojo o blanco) + el azul
de Ford y el dorado de Chevrolet. Lo arma `fuente/fondos/rooster.py`: saca completos los stickers de esas marcas de los
fondos de Daniel (STICKERS: fondo, un punto del contorno negro de cada pieza, borde blanco; las palabras HOLLEY, MOROSO,
2-STEP y AEROMOTIVE se juntan por sus letras y se cierran los huequitos del contorno), dibuja Ford (óvalo y "Ford" en

**Yellowtail**, Apache 2.0, `rooster/letras/`) y Chevrolet (el moño: una cruz inclinada, dorado en dos tonos) con
orilla negra, borde blanco y sombra; luego (Daniel: "agrégale que aparezca tres veces este logo, el de la R con flama,
como en el fondo de gallos") **3 R con flamas** de Rooster Racing, el mismo sticker de Gallos (`logos_rooster.py`).
Encima, completos y repartidos: las 3 R, 3 Ford (2 azules, 1 negro), 3 Chevrolet (2 dorados, 1 rojo) y uno de cada
marca (las R, Ford y Chevrolet lejos de la columna del árbol de Práctica); abajo, tapando todo, más de las mismas marcas
en sus dos versiones (VERSIONES), parejo entre marcas. De pie y acostado a la vez (los stickers del mismo tamaño).
Práctica: verde = las R, Ford, Chevrolet, AEM y JEGS de encima; rojo = las R, Ford, Chevrolet y lo rojo.
`rooster/receta.json` = el acomodo (`python3 rooster.py buscar N` busca otro, necesita scipy; `python3 rooster.py`
arma los PNG). Ojo: Ford y Chevrolet son marcas registradas, como los demás stickers (para tiendas de apps, cambiarlas).

## Práctica con fondo que responde

(Desde la 0.5.3.) **En cuanto ese carril sale** (con su tiempo ya medido;
nunca antes, para no dar pistas de la verde; transición 0.08 s) se encienden logos del fondo: verdes según qué tan cerca de la perfecta
(v = (1 − rt/0.200)^1.3; rt desde la verde, .000 = .400 Pro/.500 Full), rojos con luz roja o reacción
lenta (r = (rt − 0.250)/0.250). Se apaga al hacer stage otra vez. 1 vs 1: cada mitad con su carril.
Qué se prende: `fuente/fondos/brillo/<fondo>-<color>.png`, generados por `hacer_mascaras.py`:
los stickers que ya son de ese color (Combinado, Combinado rojo, Botella NOS y el rojo de Rojo) +
logos de marcas **elegidos a mano** en la lista LOGOS (Neón, Blanco y negro y el verde de Rojo: logos
sueltos, no todo el fondo; y en los 6 fondos **3 logos chicos + 2 grandes extra por color**, p. ej.
la botella de NOS completa en rojo). Para cambiar marcas: editar LOGOS y correr el script.
build.py los convierte en `fondos/<id>_brillo_{verde,rojo}.webp` (si falta el PNG, recorta solo
por color). Fuerza máxima por fondo = min(1, 0.20/cobertura), inyectada en app.js como BRILLO;
brillo_test revisa que cada color cubra 4–22 % de la pantalla y que brille 0.12 s después de soltar. Sin fondo: resplandor
detrás del árbol. Las luces del árbol siguen sin transición; pt_test da los mismos tiempos.
