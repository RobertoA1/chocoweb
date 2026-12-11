---
name: Chocoweb
description: Marcador en vivo para un evento de un día. Una consola de juego retro con dos voces pixel, un prompt de git en el marco y una fila invertida que marca lo actual. De fondo, negro cacao; con Navidad, verde pino oscuro de tarde y azul oscuro de noche.
colors:
  ground: "oklch(14.5% 0.012 55)"
  ground-tarde: "oklch(23% 0.054 158)"
  ground-noche: "oklch(26% 0.1 262)"
  raise: "oklch(19.5% 0.018 52)"
  raise-2: "oklch(25% 0.022 50)"
  line: "oklch(34% 0.016 55)"
  line-strong: "oklch(52% 0.016 55)"
  ink: "oklch(98.5% 0.004 85)"
  ink-2: "oklch(86% 0.008 75)"
  ink-3: "oklch(72% 0.01 70)"
  cursor: "oklch(98.5% 0.004 85)"
  on-cursor: "oklch(14.5% 0.012 55)"
  on-cursor-2: "oklch(36% 0.014 55)"
  changed: "oklch(84% 0.15 78)"
  on-changed: "oklch(18% 0.03 60)"
  mascot: "oklch(70% 0.13 45)"
  noel-red: "oklch(62% 0.19 27)"
  noel-green: "oklch(68% 0.15 150)"
  gold: "oklch(80% 0.13 92)"
  gold-light: "oklch(92% 0.09 98)"
  gold-dark: "oklch(60% 0.11 80)"
  thanos: "oklch(60% 0.19 305)"
  prop-red: "oklch(62% 0.19 27)"
  ok: "oklch(82% 0.16 155)"
  bad: "oklch(76% 0.16 25)"
  activity-game: "#00e08a"
  activity-dynamic: "#ffb020"
  activity-challenge: "#ff3b30"
  leader-first: "#ffd54a"
  leader-second: "#c9ced6"
  leader-third: "#d68a4c"
  leader-first-on-cursor: "#806000"
typography:
  display:
    fontFamily: "Press Start 2P, VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "36u"
    fontWeight: 400
    lineHeight: 0.92
  title:
    fontFamily: "Press Start 2P, VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "4.8u"
    fontWeight: 400
    lineHeight: 1.3
  game-small:
    fontFamily: "Press Start 2P, VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "2.4u"
    fontWeight: 400
    lineHeight: 1.4
  lead:
    fontFamily: "VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "5.6u"
    fontWeight: 400
    lineHeight: 1.1
  body:
    fontFamily: "VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "4.4u"
    fontWeight: 400
    lineHeight: 1.15
  meta:
    fontFamily: "VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "3.2u"
    fontWeight: 400
    lineHeight: 1.2
  control-body:
    fontFamily: "VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.3
  control-lead:
    fontFamily: "VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "1.1rem"
    fontWeight: 400
    lineHeight: 1.3
  control-small:
    fontFamily: "VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "0.9rem"
    fontWeight: 400
    lineHeight: 1.4
  control-heading:
    fontFamily: "Press Start 2P, VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "0.8rem"
    fontWeight: 400
    lineHeight: 1.5
  control-title:
    fontFamily: "Press Start 2P, VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "1.2rem"
    fontWeight: 400
    lineHeight: 1.4
  player-body:
    fontFamily: "VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.3
  player-balance:
    fontFamily: "VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "1.6rem"
    fontWeight: 400
    lineHeight: 1.2
  player-title-small:
    fontFamily: "Press Start 2P, VT323, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "0.65rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  none: "0"
spacing:
  u: "1/192 del ancho del escenario (10px en 1920x1080)"
  stage-pad: "7u"
  row-pad: "1.5rem"
  control-gap: "1rem"
components:
  button:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "0.45rem 1rem"
    height: "2.5rem"
  button-primary:
    backgroundColor: "{colors.cursor}"
    textColor: "{colors.on-cursor}"
    rounded: "{rounded.none}"
    padding: "0.45rem 1rem"
    height: "2.5rem"
  row-cursor:
    backgroundColor: "{colors.cursor}"
    textColor: "{colors.on-cursor}"
    rounded: "{rounded.none}"
  row-changed:
    backgroundColor: "{colors.changed}"
    textColor: "{colors.on-changed}"
    rounded: "{rounded.none}"
---

# Design System: Chocoweb

## Overview

**Creative North Star: "La consola de la sala"**

Una sala a media luz, un proyector y una consola de juego que alguien dejó abierta en una terminal: un prompt de git arriba, datos en columnas en el medio y una fila invertida que marca dónde está el cursor. El fondo es oscuro y con un matiz: cacao en lo básico, verde pino por la tarde y azul cuando cae la noche. El blanco es el texto, y lo demás se resuelve con líneas de un píxel y letras hechas de cuadrados.

El sistema sale del direction contract de la superficie `/pantalla` (semilla `seed:6d6e2b14ddc39738`, puesto 4 de 7) y de lo que el usuario descartó: nada de diapositiva corporativa, nada difícil de leer de lejos, nada que parezca ruleta de casino. En la segunda ronda el usuario pidió explícitamente transiciones "de píxeles o tipo hacker", una tipografía pixel y sonido 8-bit. El mockup aprobado añade color por categoría y un podio al sorteo y al leaderboard; esos acentos quedan limitados a esas funciones. No cambia el resto de la paleta: sin degradados, sombras ni esquinas redondeadas, y las ruletas de jugadores siguen siendo columnas de texto que caen, sin luces ni dorados.

**Key Characteristics:**
- Dos voces pixel: Press Start 2P para lo que se juega (contador, títulos, nombres de juego, puntos, marca) y VT323 para lo que se lee (filas, nombres, etiquetas, ayudas). Los dos solo existen en peso 400.
- Fondo oscuro con matiz y texto blanco. Con Navidad (lo normal) es verde pino de tarde y pasa a azul de noche; sin Navidad, negro cacao. Los dos grises de texto pasan 7:1 sobre el fondo en toda la transición.
- Cero radios, cero sombras. Las superficies se separan con líneas de 1px.
- Lo actual se invierte: la fila del cursor es blanca con texto oscuro.
- El marco superior es un prompt de git: `main/chocoweb # Premios Sistemas`. El evento es una rama.
- Los números llevan formato de dirección (`0x0004`, `rev 0x0013`) donde ordenan algo, no como adorno.
- Dos mascotas pixel cruzan el pie de vez en cuando: Claude (terracota) y Codex (una nube blanca con `>_`). A veces pelean. Son adorno que no sale de los datos.
- En diciembre el borde se viste de Navidad (nieve, una guirnalda, gorros, regalos) con dos colores que solo existen para eso.
- El contador se interrumpe de vez en cuando con pequeñas obras de teatro pixel (una copa, un pulso con ambulancia, un zancudo, una protesta, un Claude morado, Papá Noel, una clase). Los personajes tienen sus propios tintes, que solo existen dentro de sus dibujos.
- Un empate en el sorteo se resuelve en un duelo pixel a pantalla completa: dos luchadores con la inicial del nombre sobre la cabeza y un solo ganador.
- El sorteo de actividades usa un carrusel horizontal con acentos por tipo; el servidor ya eligió la tarjeta. El leaderboard remata los tres primeros con retratos y trofeos pixel.
- El contador es el protagonista de su escena: cuatro cifras gigantes en una cuadrícula de 2 por 2 y nada más.

## Colors

Un fondo oscuro con matiz navideño que se aclara y se enciende al caer la noche, blanco para casi todo y un solo ámbar con trabajo propio. El carrusel de actividades y el podio tienen acentos propios, siempre ligados a su categoría o puesto.

### Primary
- **Blanco cursor** (`oklch(98.5% 0.004 85)`): el texto principal y, invertido, la fila actual o seleccionada. En `/control` también es el relleno del botón primario.

### Secondary
- **Ámbar del byte cambiado** (`oklch(84% 0.15 78)`, token `changed`): solo el valor que acaba de cambiar (puntaje que se movió, premio recién revelado, dígito del contador que acaba de caer) y el aviso de datos de ejemplo. Nunca decora. El ámbar de categoría (`#ffb020`) identifica únicamente las dinámicas.

### Tertiary
- **Terracota de la mascota** (`oklch(70% 0.13 45)`): el sprite de la mascota de Claude y el bando B de los duelos de desempate. No se usa en texto, bordes, filas ni estados.
- **Tintes de personaje** (oro `oklch(80% 0.13 92)` con su claro `oklch(92% 0.09 98)` y su oscuro `oklch(60% 0.11 80)`, morado de Thanos `oklch(60% 0.19 305)`, rojo de objeto `oklch(62% 0.19 27)` y el gris de tinta 3): solo dentro de los dibujos de los sucesos y de Burpy (copa, guantelete, hongo, ambulancia, matamoscas, Claude morado, cuerpo de Burpy). El oro no es el ámbar: es más verde y más claro. El podio usa tonos distintos.
- **Rojo y verde de Navidad** (`oklch(62% 0.19 27)` y `oklch(68% 0.15 150)`): solo decoración navideña dibujada en pixeles (luces de la guirnalda, regalos, confeti, gorro, abetos y bufandas de los duelos). No se usan para categorías o estados, ni para decir "ok" o "error".
- **Categorías de actividad** (juego `#00e08a`, dinámica `#ffb020`, reto `#ff3b30`): solo chips y bordes de las tarjetas del carrusel, el resumen de `/control` y la actividad abierta publicada. El texto del chip siempre nombra la categoría; el color no es la única señal.
- **Podio** (oro `#ffd54a`, plata `#c9ced6`, bronce `#d68a4c`): solo puestos 1.º, 2.º y 3.º del leaderboard. Si la primera fila está invertida, el texto del puesto y el trofeo usan un tono oscuro legible sobre blanco.

### Neutral
- **Negro cacao** (`oklch(14.5% 0.012 55)`): el fondo de `/control`, del login y de `/pantalla` con la Navidad apagada.
- **Cacao elevado** (`oklch(19.5% 0.018 52)` y `oklch(25% 0.022 50)`): campos, fondos de grupo y hover en `/control`. En `/pantalla` casi no aparecen.
- **Línea** (`oklch(34% 0.016 55)`) y **línea fuerte** (`oklch(52% 0.016 55)`): separadores de 1px y bordes de controles.
- **Tinta 2** (`oklch(86% 0.008 75)`) y **tinta 3** (`oklch(72% 0.01 70)`): texto secundario y direcciones. Tinta 3 es el piso, no baja de ahí.
- **Verde pino** (`ground-tarde`, `oklch(23% 0.054 158)`): el fondo de `/pantalla` con Navidad mientras hay luz. Es oscuro a propósito: el proyector compite con la media tarde y un tono claro se lava hasta quedar gris. Su `raise`, `raise-2`, `line`, `line-strong`, `ink-2` e `ink-3` llevan el mismo matiz (en `public/js/palette.js`).
- **Azul noche** (`ground-noche`, `oklch(26% 0.1 262)`): el fondo de `/pantalla` con Navidad cuando ya es de noche. Sube de claridad y de croma frente al pino porque en una sala a oscuras es el que se ve; sigue siendo oscuro para que el blanco mande.
- **Azul petróleo de paso**: entre uno y otro la paleta se mezcla en OKLab, así que a mitad de camino queda un azul petróleo, `oklch(24.5% 0.051 231)`, sin ningún tono sucio. Es el cielo que se va cerrando.
- **Verde de estado** (`oklch(82% 0.16 155)`) y **rojo de error** (`oklch(76% 0.16 25)`): solo conexión, errores y el `[ ok ]` de la consola de transición. Pasan 6.6:1 o más sobre el pino y el azul y no se confunden con los acentos de categoría.

### Named Rules
**The Changed Byte Rule.** El token `changed` marca solo lo que acaba de cambiar. No se confunde con los acentos de categoría, aunque la dinámica use otro ámbar (`#ffb020`). La única extensión del token `changed` es la señal de un duelo (`¡FUEGO!`, el destello del disparo): es el instante en que el estado cambia.

**The Inverted Cursor Rule.** Una sola cosa por lista está invertida: la fila actual. Si hay dos filas blancas, ninguna indica nada.

**The Status Only Rule.** Los tokens `ok` y `bad` solo indican conexión y errores. Los acentos verde y rojo de actividad viven en sus chips y tarjetas; nunca indican estado.

**The Activity Category Rule.** Verde (`juego`), ámbar (`dinámica`) y rojo (`reto`) solo aparecen en etiquetas y bordes de actividades. Cada etiqueta incluye el nombre del tipo, así que el color no carga el significado por sí solo.

**The Podium Rule.** Oro, plata y bronce solo identifican los tres primeros puestos del leaderboard. La fila seleccionada sigue invertida; sus textos y su trofeo conservan contraste sobre el fondo blanco.

**The Mascot Only Rule.** La terracota existe para sprites: la mascota de Claude y el bando B de un duelo. Si aparece en un botón, un borde o un texto, está mal usada.

**The Character Ink Rule.** El oro de personaje, el morado y el rojo de objeto viven en la capa `.props` y en el recuadro de Burpy, solo como relleno de píxeles de un personaje o de una cosa. La única excepción de oro es el acento de puesto del leaderboard; usa otro token. Las letras `S`, `N`, `L`, `D` e `Y` son de los duelos (`duel.css` se carga después y las pisaría): no se reutilizan. Las gemas del guantelete llevan también los tintes de Navidad porque son piedras, no estado.

**The Decoration Only Rule.** El rojo y el verde de Navidad son decoración y se apagan con un interruptor (`Ambiente > Navidad`). No se reutilizan para categorías, datos o estados.

**The Dark Ground Rule.** El fondo de `/pantalla` es siempre oscuro, tanto de tarde (pino) como de noche (azul). Nada de verdes ni azules claros, ni de tonos de media luminosidad: con la luz de la tarde sobre el lienzo se lavan. Pasa de uno a otro por la hora y nunca lleva información: es el ambiente, no un estado. `--ground` se reemplaza solo en `/pantalla` y con la Navidad encendida; `/control` y el login no cambian.

**The Night Brighter Rule.** De noche el fondo sube de claridad y de croma, no baja: en una sala a oscuras el azul se ve más que un verde casi negro. Cada valor nuevo de `palette.js` debe pasar las pruebas de contraste (tinta 7:1, fila invertida, líneas).

## Typography

**Fonts:** Press Start 2P (la voz de juego) y VT323 (la voz de consola), ambas autoalojadas en `/fonts` con subconjuntos latin y latin-ext, y `ui-monospace, Menlo, Consolas, monospace` de respaldo. Las dos solo tienen peso 400, así que `font-synthesis: none` evita negritas falsas y la jerarquía sale del tamaño, del color y de la inversión.

Son monoespaciadas porque el mundo es un volcado: las columnas alinean solas, los contadores no bailan y el estilo dice programación y juego retro a la vez. Press Start 2P es nítida solo en múltiplos de 8px, por eso sus tamaños en `/pantalla` suben de 0.8u en 0.8u (8px a 1080p) y en `/control` usan `0.8rem` y `1.2rem` sobre una raíz de 20px.

### Hierarchy
- **Display** (Press Start 2P, 36u, interlineado 0.92): las cifras del contador. Un solo uso por pantalla, con la unidad (`d`, `h`, `m`, `s`) en VT323 abajo a la derecha de cada celda.
- **Title** (Press Start 2P, 4.8u): título de la escena.
- **Game small** (Press Start 2P, 2.4u): la marca `chocoweb` del marco superior, nombres de grupo en la ruleta, premios.
- **Lead** (VT323, 5.2u en las filas del itinerario y 5.6u en leaderboard y premios): títulos de bloque, filas y líneas de apoyo.
- **Body** (VT323, 4.4u): nombres en las ruletas de jugadores, textos de apoyo y la fecha del itinerario.
- **Meta** (VT323, 3.2u): marco superior e inferior, direcciones, `rev`, etiquetas.
- **Etiquetas de actividad** (VT323, 3.4u): chips del itinerario con el nombre de la actividad o `por sortear`.
- **Cuenta del siguiente bloque** (Press Start 2P, 4.8u): el tiempo hasta el próximo bloque; la etiqueta que lo acompaña va en VT323 4.4u.
- **Puntos y nombres de juego** (Press Start 2P, derivados de la altura de fila o de la longitud del nombre, nunca bajo 8px a 1080p): puntaje del leaderboard, nombre del juego en la ruleta.
- **Control** (en rem, escala con el navegador y no con el escenario): body `1rem`, lead `1.1rem`, small `0.9rem` para ayudas y etiquetas; heading `0.8rem` y title `1.2rem` en Press Start 2P para encabezados, logo y reloj. No hay pasos intermedios.

### Named Rules
**The Two Voices Rule.** Press Start 2P es para lo que se juega y se mira de lejos; VT323 es para lo que se lee. No hay tercera fuente. Si algo necesita énfasis, sube de tamaño, cambia de voz o se invierte, no se pone en negrita.

## Layout

`/pantalla` es un escenario 16:9 fijo, `192u × 108u`, donde `--u: min(100vw / 192, 100vh / 108)`. En un proyector 1920×1080 una unidad vale 10px. Si la ventana no es 16:9, el escenario queda centrado con barras (letterbox) en lugar de reflujar. Tres filas: marco superior de 10u, escena, marco inferior de 6u; padding lateral de 7u.

El marco superior es el prompt: `main` en tinta 2, una barra en tinta 3, `chocoweb` en Press Start 2P, y el nombre del evento tras un `#` en tinta 3. A la derecha va la hora. El marco inferior lleva el estado de conexión, el aviso de datos de ejemplo, el botón `sonido` y `rev`.

Cada escena es una columna alineada a la izquierda con la dirección o el rango a la izquierda y el contenido a su derecha. El contador es la excepción: sin título, una cuadrícula de 2×2 que llena la escena. Los nombres en las ruletas usan container queries (`cqw`) para ajustarse al ancho de su celda.

`/control` es una aplicación de dos columnas: a la izquierda el "control remoto" (vista previa en iframe de `/pantalla?preview=1`, lista de escenas con teclas 1 a 5 y el interruptor de música de la sala, pegajosa en escritorio), a la derecha pestañas con los paneles. Bajo `80rem` la columna izquierda baja a `23rem`, las pestañas se desplazan en horizontal y los formularios de juegos se apilan en dos columnas. Bajo `62rem` pasa a una sola columna y las escenas se vuelven fichas compactas. Bajo `48rem` las filas del itinerario se apilan en tres líneas (hora y bloque, etiqueta, botón). Bajo `30rem` el logo y los encabezados bajan a `0.8rem`. Sin desbordamiento horizontal a 390px.

## Elevation & Depth

No hay sombras en ninguna superficie. La profundidad es de dos tonos de cacao (`raise`, `raise-2`) y de la línea de 1px. Lo que está "arriba" lo está porque se invirtió, no porque proyecte sombra.

### Named Rules
**The No Shadow Rule.** Ningún `box-shadow`, ningún `backdrop-filter`. Si algo necesita destacarse, se invierte o se subraya con una línea.

## Shapes

Esquinas rectas (radio 0) en todo: botones, campos, filas, celdas de la ruleta, avisos. Bordes de 1px en `line` o `line-strong`. La barra de un premio sin revelar es un rectángulo, no un glifo. Las partículas del contador son cuadrados de 2.4u.

## Components

### Buttons
Contornos de 1px en `line-strong`, fondo transparente, 2.5rem de alto, padding `0.45rem 1rem`, sin radio. Hover sube a `raise-2` y el borde a `ink-2`. El **primario** invierte: fondo blanco, texto cacao; hover baja a `ink-2`. El **destructivo** usa `bad` en texto y borde y pide un segundo clic para confirmar. Deshabilitado: opacidad 0.45. Un primario puede latir suavemente cuando pide una acción (el bloque por sortear); no baja de 0.72 de opacidad para no parecer deshabilitado.

### Rows (itinerario, leaderboard, premios, listas de /control)
En `/pantalla`, tres columnas: dirección en tinta 3, contenido, etiqueta o puntaje a la derecha. Separadas por línea de 1px. La fila actual o seleccionada se invierte (`cursor` / `on-cursor`). Las filas pasadas bajan a tinta 3; en el itinerario además se tachan. Cuando cambia un valor, esa celda pasa a ámbar un momento. El leaderboard marca los tres primeros con acentos de podio y trofeos; la primera fila conserva la inversión y el contraste. En `/control`, las filas con acciones agregan una columna de botones; bajo `48rem` el itinerario se apila en tres líneas.

### Itinerario en vivo
Título en Press Start 2P y fecha en VT323. Cada fila lleva hora, bloque y una etiqueta con la actividad vinculada o `por sortear`. El bloque actual se invierte y lleva una placa `ahora` en la esquina superior derecha; los pasados se tachan. Al pie, la cuenta al siguiente bloque (Press Start 2P) y una barra de progreso de 1.2u con borde de 1px que avanza en pasos. La etiqueta `por sortear` es un chip de borde discontinuo que late; con movimiento reducido no late. El estado pendiente no usa ámbar: el ámbar sigue siendo solo para lo que cambió. En `/control`, **Iniciar actividad** es primario y late suavemente cuando el bloque está por sortear.

### Actividades y resultados
El borrador de una actividad vive solo en `/control`. Al transmitirlo, un carrusel horizontal centra la tarjeta que eligió el servidor. Los tipos se distinguen con chips y acentos de color, y las ruletas de jugadores bajan en vertical. Volver a sortear un cupo mueve solo su columna. El formulario muestra las cantidades de equipo únicamente cuando se elige ese formato.

La arena mantiene los sprites de píxel, con herramientas y movimientos según el nombre o el icono de la actividad. En la victoria, los demás personajes salen despedidos y los ganadores ocupan el centro. Cada integrante de un equipo aparece con su nombre y sus puntos en ámbar. Una tabla breve de puestos precede al Top 5 individual. El servidor marca los tiempos y el cambio de escena. La vista previa y el movimiento reducido muestran el resultado sin animación.

En Vercel, el proyector y la vista previa leen por HTTP la misma versión del evento y las mismas marcas de tiempo. Si se abre una pantalla después de la animación de victoria, el servidor puede llevarla directamente al Top 5.

Al enviar el acceso de `/control`, el navegador vuelve al panel por `GET`. Si hay un error de acceso o la base de datos no responde, el aviso aparece en el mismo formulario.

### Jugador

`/jugador` usa las mismas líneas rectas y tipografías del panel. Con Navidad sigue la paleta verde pino de tarde y azul de noche de la sala, con guirnalda y nieve pixeladas; el movimiento reducido deja el marco quieto. La vista principal muestra el saldo y enlaza a las apuestas de actividades. En Apuestas, el aviso «Por ahora no hay apuestas abiertas» aparece si no hay una ronda en curso.

Antes de iniciar sesión, el botón primario «Iniciar sesión con Google» se lee en VT323 (es texto que se lee, no que se juega), con «Entra con tu correo institucional» debajo. Un correo que no está en la lista de participantes ve un aviso en rojo de estado con el correo y qué hacer; el nombre de quien sí está aparece bajo «Mi saldo». El botón se muestra desde la primera carga, aunque los datos del evento tarden en llegar.

### Leaderboard
La pantalla pública muestra las posiciones configuradas por el operador, con puntos en Press Start 2P y nombres en VT323. Los tres primeros llevan retratos y trofeos pixel, con bordes de oro, plata y bronce; el primero queda invertido, con tinta oscura legible. En `/control`, la lista permite buscar, desplegar el historial individual, ajustar puntos con un motivo y deshacer movimientos. Las correcciones permanecen en el historial.

### Cartas de Premios Sistemas
En `/control`, cada categoría se muestra en una carta seleccionable: espacio de imagen vacío sobre el nombre. Usa fondo cacao elevado, una línea de 1px y VT323; al seleccionarla, la carta activa se invierte como el cursor. El formulario existente conserva la edición de categoría, ganador y revelar.

### Enfrentamiento de Premios Sistemas
El título queda centrado sobre el versus. Al elegir la categoría aparecen ambas fotos con sus nombres debajo, sin etiquetas de puesto. El servidor sortea y conserva qué lado ocupa cada participante; `/pantalla` y la vista previa muestran el mismo orden. Revelar reemplaza el versus por la foto del ganador y su nombre en ámbar. El recuadro conserva las esquinas rectas y la foto completa.

### Contador
Cuatro celdas (`d`, `h`, `m`, `s`) con borde de 1px, cifras en Press Start 2P a 36u y la unidad en VT323 abajo a la derecha. Cuando cambia un segundo, solo las cifras que cambiaron caen un cuarto de su altura en cuatro pasos (`steps(4)`) y pasan de ámbar a blanco. Minutos, horas y días tienen un efecto propio y más fuerte, con tres niveles:
- **Minuto:** la celda se invierte dos veces, las cifras se mezclan 420ms y se fijan de izquierda a derecha, y 14 cuadrados caen.
- **Hora:** tres inversiones, 650ms de mezcla, 24 cuadrados y una barra ámbar que cruza la celda.
- **Día:** cuatro inversiones, 900ms de mezcla, 40 cuadrados, dos barras y un temblor de la cuadrícula.

Con movimiento reducido todo esto se reemplaza por un cambio de color suave.

### Reel (ruleta)
Signature component. Una ventana de tres filas con una tira de nombres que solo baja, de arriba hacia abajo, y frena con `cubic-bezier(0.14, 0.82, 0.2, 1)`. La celda que cae en el medio se invierte a blanco y deja una dirección hexadecimal en la esquina (`0x0004`). La ruleta del juego va primero y las de los jugadores después, escalonadas; las de jugadores se reparten en grupos de equipo con letra y número (`A1`, `B3`).

### Transición entre escenas
Ocho efectos de pixel y consola, elegidos al azar sin repetir el anterior: `polvo` (disolución), `escalera` (bloques en diagonal), `lluvia` (columnas que caen), `volcado` (filas de hexadecimal), `barras` (glitch), `consola` (se escribe `$ git checkout <escena>`), `tubo` (se apaga como un monitor CRT) y `dvd`. Los siete primeros cubren la pantalla en unos 380ms, cambian la escena y la revelan en unos 420ms, sobre un lienzo de 128×72 píxeles ampliado sin suavizado y con la paleta del sistema. No se usan con movimiento reducido. En `?fx=<id>` se fuerza uno para pruebas.

**`dvd`** es la excepción larga (7 a 8 segundos) y por eso pesa 0.6 frente a 1: no sale antes de la escena Sorteo ni en la vista previa de `/control`. Un polvo de píxeles deja el escenario con el fondo del momento (cacao, pino o azul) y Burpy (16×18 píxeles de 1.5u: cuerpo naranja, dos antenas de punta amarilla, llama en la frente, ojos grandes y brillantes (cuadrados negros con un punto blanco, sin cejas: con blanco o rojo en los ojos asusta), aletas y llama crema en la barriga; con su nombre en Press Start 2P debajo) rebota por él a 38 a 66u por segundo, en pasos de medio píxel. En cada pared cambia el color del cuerpo (terracota, morado, rojo de objeto, gris), la pared destella 220ms y el contador `rebotes 0x04` sube. El recorrido se calcula con `bounce.js`: se desdoblan las paredes y se elige un tiempo en el que los dos ejes llegan a un extremo a la vez, así que **siempre termina en una esquina** (no hay probabilidad de fallar). En la esquina suena un jingle de logro de 8 bits, un destello suave de 400ms, confeti pixel y una placa con `LOGRO DESBLOQUEADO` en Press Start 2P y `esquina perfecta · 0x04 rebotes` en VT323, todo en blanco: el ámbar sigue siendo solo para lo que cambió. Un segundo y medio después cambia la escena y se destapa con otro polvo de píxeles.

### Inputs
Fondo `raise`, borde de 1px en `line-strong`, sin radio, `1rem`. Etiqueta arriba en tinta 2. Los paneles con formulario marcan cambios sin guardar. Enfoque: contorno blanco visible de 2px.

### Navigation
Pestañas de texto en `/control`, la activa subrayada con una línea blanca de 2px y un cuadro verde si es la escena en pantalla. Sin iconos: el texto es la etiqueta.

### Botones de sonido
Dos textos subrayados en el marco inferior de `/pantalla`, uno para la música y otro para los efectos: `música: off` y `efectos: off` por defecto, `on` en blanco, `toca aquí` en ámbar cuando la preferencia está guardada pero el navegador aún pide un gesto, y `en silencio` cuando `/control` silenció ese canal. Responden a las teclas `M` y `E`. Ocultos en la vista previa de `/control`.

### Música de fondo en /control
Pestaña «Música», en la misma gramática de filas del panel. «Ahora» es una fila (invertida mientras suena) con el título, la posición y la velocidad en VT323; debajo, en una línea, «Siguiente: nombre · en 1:12», y los botones Pausar o Reanudar, «Pasar a la siguiente» y Detener. «Volumen» y «Mover a un tiempo» usan la **barra de nivel**: una caja de 1px en línea fuerte y altura de 2.2rem, un relleno liso en `line` que llega hasta el tirador (un `<i>` detrás del control, nunca un degradado) y un tirador cuadrado blanco de 0.9rem, sin radio ni sombra. La del volumen manda la orden mientras se arrastra (como mucho cuatro veces por segundo) y otra al soltar; «Bajar ahora» o «Subir al nivel normal» y una etiqueta `bajada al 25 %` dicen si la música está en su nivel bajo. La de tiempo avanza sola con la canción, se detiene mientras se arrastra y manda la orden al soltar; el campo `m:ss` (con Intro) queda debajo para un tiempo exacto. Si el servidor no pudo leer la duración, la barra se desactiva y el campo sigue sirviendo. «Velocidad» es una fila segmentada de seis (0,5× a 2×) donde la elegida se invierte, igual que el color de la pantalla. Debajo, las canciones de la carpeta, una fila por archivo, con «Reproducir» o «Desde el inicio». En el panel Actividades, mientras corre una, una línea de ayuda dice qué suena y enlaza a esta pestaña.

### Mascota
Un sprite de 16×8 píxeles (cuerpo rectangular, brazos cortos, ojos de ranura, cuatro patas) en terracota, de 11.2u de ancho. Camina de un lado al otro del pie de `/pantalla`, con un salto o un parpadeo al azar, cada 70 a 150 segundos (22 a 45 en la cuenta final, donde además corre casi al doble de velocidad). A veces lleva un gorro de Navidad. Vive en un carril transparente sobre el pie que recorta lo que se sale, no recibe clics y está oculta a los lectores de pantalla (`aria-hidden`). No cruza durante una transición ni mientras giran las ruletas. No aparece con movimiento reducido ni en la vista previa de `/control`. Con `?mascot=now` cruza a los 1 o 2 segundos, para ensayar.

La segunda mascota es Codex: una nube pixel blanca con `>_` en la cara, dibujada en el mismo estilo y del mismo tamaño. Aparece solo en la pelea.

### Color de la sala (Navidad)
Con la Navidad encendida el fondo y los grises de `/pantalla` salen de `public/js/palette.js`: verde pino de tarde, azul de noche, y entre medias una mezcla en OKLab que sube en línea recta entre dos horas (por defecto 17:30 y 19:30, en la zona del evento, la misma del reloj). Pasada la medianoche sigue siendo noche hasta las 05:00. Con `Navidad: apagada` vuelve el negro cacao. `Auto` sigue la hora; `Tarde` y `Noche` (en `/control > Color de la pantalla`) lo fijan para toda la sala, y las dos horas se editan ahí mismo. Cuando alguien fuerza otro momento el cambio va en 8 pasos de 110 ms (sin curvas, como el resto); con movimiento reducido o en la vista previa, de una vez. El paso automático repinta cada 0.5 % de avance (unos 36 segundos con las horas por defecto) y no se nota. Las transiciones de `fx.js` leen el color al empezar, así que cubren con el fondo del momento. Para ensayar: `?theme=tarde|noche|auto|<0 a 1>`.

### Navidad
Nieve en un lienzo de 384×216 píxeles ampliado sin suavizar, detrás del contenido para que nunca tape un texto, una guirnalda de cuatro arcos con luces cuadradas rojas, verdes y blancas que se prenden por turnos en los 3u de arriba, un gorro en la mascota y regalos pixel que caen al pie. Todo con `aria-hidden` y sin recibir clics. Se apaga con `Ambiente > Navidad` en `/control` (o `?noel=0`; `?noel=1` la fuerza).

### Sorpresas del contador
Mientras la escena del contador está en pantalla pasa algo al azar cada 35 a 75 segundos, nunca mientras cruza una mascota ni en los últimos 30 segundos: una letra del título se suelta y se rompe (`letra`), un dígito explota en cuadrados y se rearma (`explota`), el contador se descompone en franjas (`glitch`), Codex le pega a Claude (`pelea`), cae un regalo (`regalo`) o nieva fuerte (`ventisca`). Además hay siete sucesos largos con personajes, que duran entre 10 y 22 segundos (ver más abajo). `Ambiente > Sorpresas` las apaga junto con las mascotas. `?gag=<id>` fuerza una.

### Sucesos largos
Pequeñas obras de teatro en la capa `.props`, a un tamaño legible desde lejos (los actores miden 24u de ancho, 1.5u por píxel, el doble de la mascota). Cada una tiene su guion en `skits.js` y entra y sale por un lado al azar, con el dibujo reflejado si hace falta. Si cambia la escena, todo se corta y se limpia. Los textos que llevan van sobre una placa de cacao con filete de 1px, para que se lean sobre las cifras blancas.
- `copa`: una copa dorada con la placa `MARCELINO DE ORO` aparece con fanfarria y destellos; Claude la levanta con los dos brazos y se va con ella.
- `fuerzitas`: Claude y Codex echan un pulso sobre una mesa; uno se rompe el brazo (`¡CRAC!`, `¡AAAH!`), llega una ambulancia con la sirena parpadeando y se lo lleva. El ganador festeja y se va.
- `zancudo`: un zancudo persigue a Claude, que corre hasta un matamoscas o un Raid; con él en la mano lo persigue de vuelta, en sentido contrario, y lo aplasta o lo fumiga.
- `meet`: Claude cruza con un cartel `QUIERO MI MEET`, y siete Claudes más lo siguen con el suyo, con espacio entre cada uno. Entra por un lado y sale por el otro.
- `thanos`: un Claude morado cae del cielo con el guantelete; una multitud de Claudes llega por el otro lado; se come un hongo y crece tres veces con él y con el guantelete; chasquea y la mitad se hace polvo; los que quedan huyen y él los persigue pisando fuerte.
- `noel`: un Claude de Papá Noel cruza tres veces en trineo con dos renos, y un segundo trineo de regalos lo sigue; de vez en cuando cae un regalo. Solo sale con la Navidad encendida.
- `clase`: una profesora Claude escribe en la pizarra y explica; los cuatro alumnos asienten, suena la campana, sacan un cartel `COMEDOR` y se van uno tras otro. Ella los mira, suspira y se va.

### Ruleta empatada
Cuando el servidor decide un desempate, la ruleta de ese puesto gira como las demás pero se detiene a media fila, entre dos nombres, con un `vs` en la ventana y una etiqueta `empate` junto al puesto. Cuando termina el duelo la ruleta gira otra vez, hacia abajo, y se detiene en el ganador; la etiqueta pasa a `venció a <nombre>`. El perdedor no entra a la partida. La etiqueta del puesto (`B2`, `empate`, `venció a <nombre>`) es siempre una sola línea de alto fijo; si el texto no cabe en una columna angosta pasa a `vs <nombre>` y, si aún no cabe, se corta con puntos suspensivos, para que nunca empuje ni desalinee las ruletas de al lado.

### Duelo de desempate
Ocurre con baja probabilidad (10 %) y solo cuando hay más presentes que puestos, y empieza cuando todas las ruletas se han detenido. Una cortina de nueve barras horizontales cubre la escena a pantalla completa, y sobre el fondo cacao se juega un duelo pixel de unos 12 a 13 segundos con seis variantes al azar: `vaqueros` (desenfundar y disparar), `samurai` (cruzar y cortar), `tanques` (artillería de lado), `magos` (rayos que chocan), `nieve` (bolas de nieve entre fuertes) y `sumo` (empujar fuera del ring). Reglas del duelo:
- Dos bandos: A en blanco, B en terracota. Los luchadores miran al centro; el B es el espejo del A.
- Sobre la cabeza de cada luchador (o sobre la torreta, en los tanques) va la inicial del nombre en Press Start 2P; si las dos iniciales coinciden, se añade la inicial del apellido. Los nombres completos van en dos placas abajo y un `VS` abre el duelo.
- Los sprites se dibujan con rejillas de caracteres (`duel-art.js`) a 1.6u por píxel, el mismo recurso de la mascota; los detalles que se pierden contra el cuerpo usan el color del fondo.
- La señal es ámbar y única (`¡FUEGO!`, destello, flash del gong). El ganador no depende de la animación: lo fijó el servidor y la secuencia solo lo cuenta.
- Arranque dramático (los primeros 3.4 s, igual en los seis): la pantalla queda vacía y cae el cartel `EMPATE` en Press Start 2P a 16u, con el nombre del duelo escribiéndose debajo (`duelo de vaqueros`) y el puesto (`puesto J3`) entre dos líneas de 1px; un golpe de sacudida y un destello. Después entran los dos luchadores con sus placas y, a los 2.4 s, el `VS` golpea.
- Cara a cara: mientras se miran (hasta que empieza la pelea) la cámara se acerca en pasos (`scale` de 1.05 a 1.16 según el duelo) y un marco de 0.6u pulsa lub-dub con el mismo ritmo que el latido de la música (`DUELS[kind].beat`). Cuando empieza la pelea el marco se apaga y la cámara vuelve de golpe.
- Impacto: el golpe que decide el duelo dispara un destello blanco que se queda congelado ~150 ms (se detienen todas las animaciones a la vez: es el cuadro de impacto), una sacudida fuerte y una palabra grande en la mitad de arriba (`¡BANG!`, `¡CORTE!`, `¡DIRECTO!`, `¡BOOM!`, `¡PLAF!`, `¡FUERA!`) que cede el sitio al cartel del ganador.
- Cierre: banner `gana <nombre>`, confeti de cuadrados y la cortina se abre.
- No se juega con movimiento reducido ni en la vista previa de `/control`; una pantalla que entra a mitad del duelo no lo ve y resuelve la ruleta a la hora compartida. `?duel=<tipo>&win=a|b&a=<Nombre>&b=<Nombre>` ensaya uno.

### Notice
Línea ámbar de 1px bajo la barra y texto ámbar sobre cacao, con un botón de contorno ámbar. Solo para datos de ejemplo; el mismo estado aparece como `datos de ejemplo` en el marco inferior de `/pantalla`.

## Motion and Sound

**The Steps Rule.** El movimiento de interfaz se corta en pasos (`steps()`), como un sprite. La ruleta vertical de jugadores y el carrusel horizontal de actividades son excepciones: ambos se desplazan hasta un resultado que ya fijó el servidor.

**The Top-Down Rule.** Las ruletas de jugadores bajan; nunca suben. Las cifras del contador también caen. El carrusel horizontal de actividades solo muestra la elección que hizo el servidor.

**The Silent By Default Rule.** El sonido empieza apagado en cada pantalla porque el navegador pide un gesto y porque una sala no debe sonar sin que alguien lo quiera.

**The Two Channels Rule.** Música y efectos se encienden por separado: puede sonar uno, los dos o ninguno. Cada pantalla los activa con sus botones y recuerda la elección; `/control` solo permite o silencia cada canal para toda la sala. El tictac de los segundos es un efecto, así que no suena si los efectos están apagados.

**The Party Rule.** En la escena Sorteo la música pasa a ser de fiesta: 132 BPM en do mayor (C Am F G, C Em F G, ocho compases), bajo rebotado, acordes en el contrapulso, melodía de pulso con doble desafinado, bombo y caja, y un arpegio de semicorcheas en la segunda mitad de cada compás. Es la música de un juego de mesa en consola, no de casino: sin campanas, sin monedas. Al entrar suena una entradilla corta y al salir vuelve la calma.

**The Reel Click Rule.** Cada fila que pasa por la ventana de una ruleta suena como un clic corto de tragamonedas (efecto, no música): empieza rápido, frena con la ruleta y sube de tono al final. Varias ruletas a la vez se espacian a un clic cada 50 ms como máximo para que no ametrallen. Vale para las ruletas de jugadores y el segundo giro tras un duelo; el carrusel de actividades no es una ruleta ni decide el resultado.

**The Music Priority Rule.** Si coinciden, manda la cuenta final: tensa > fiesta > calma. Mientras giran las ruletas la música baja (la de fiesta a 0.8, las demás a 0.32). Durante un duelo manda la música del duelo (ver abajo) y la de la sala se calla; si ese canal está apagado en esa pantalla, la de la sala solo baja (fiesta a 0.38, las demás a 0.3) para que se oigan los efectos del duelo, que tienen su propio juego de sonidos (disparos, gong, cortes, motores, cañonazos, rayos, empujones) y una fanfarria al final.

**The Song Rule.** Cuando una actividad empieza a jugarse y no suena nada, empieza una canción de `public/musica-fondo/`, no una síntesis; desde ahí no se detiene sola. Reemplaza a la música 8-bit de la sala mientras exista (sonando o en pausa): la 8-bit se calla y, al volver, empieza otra vez desde su compás 1. Los efectos siguen. Pasa por el canal «Música»: si una pantalla o la sala lo silencia, la canción no suena. Su nivel es el volumen que fija el operador; baja a 0.55 mientras giran las ruletas y se calla en un duelo, y al terminar una actividad baja despacio (constante de 3 s) al 25 % de su volumen, sin detenerse, y vuelve en 1 s cuando empieza otra. Cuando una canción llega a su final, la siguiente (al azar, nunca la misma dos veces seguidas) entra 2 segundos antes con un fundido de potencia constante: una sale mientras la otra entra. Todas las pantallas la oyen en el mismo punto y cambian de canción a la vez: la cola se decide una vez en el servidor y cada pantalla calcula cuál suena y en qué segundo con la hora del servidor y la velocidad; la corrigen si se despegan más de 0.7 s. Si no se puede leer (borrada, rota), la 8-bit sigue. Cada pantalla guarda todas las canciones en el navegador para que no haya espera ni red al sonar.

**The Duel Score Rule.** Cada duelo tiene su propia música dramática, compuesta contra los tiempos de su guion y programada entera cuando arranca el duelo (`duel-score.js`, datos puros como `score.js`). Todas siguen el mismo arco: barrido de cortina, un golpe grave cuando cae el cartel, el motivo del duelo entrando de a poco, el latido del cara a cara, un instante sin nada antes de la señal (vaqueros y samurái), el golpe de arranque, la pelea acelerándose, el estallido del impacto seguido de un silencio de ~0.3 s (el congelado), una frase que resuelve cuando aparece el ganador, y un fundido con la cortina de salida. Cada una usa su idioma: `vaqueros` guitarra con vibrato, silbido, campanadas y caja que se acelera en mi menor que resuelve en mi mayor; `samurai` escala japonesa (la, si, do, mi, fa) con koto, shakuhachi y redoble de taiko; `tanques` marcha militar en re menor con timbal en cada cañonazo y metales; `magos` la menor armónica con arpa que se duplica de velocidad, coro y un pulso por cada paso de la esfera; `nieve` cascabeles y un motivo de campanas en do menor que acaba en do mayor; `sumo` taikos que se aceleran con el forcejeo y gritos de combate. Sale por el canal de música: con ese canal apagado, el duelo solo tiene efectos.

**The Final Stretch Rule.** Con 5 minutos o menos para empezar, la música pasa de la calma (76 BPM, Am F C G, bajo triangular, arpegio suave, eco) a la tensa: arranca en 128 BPM y acelera hasta 172, con bombo en cada pulso, bajo entrecortado, arpegio en semicorcheas, alarma de segunda menor y, en los últimos 15 segundos, un riser. Cada segundo que cambia suena un tic (alterna tic y toc; en los últimos 10 suena también a medio segundo; en 3, 2 y 1, pitido; en 0, un pitido agudo y una fanfarria). Al empezar vuelve la calma. Es WebAudio sin archivos; la partitura vive en `score.js` como datos y se prueba con `npm test`. La música baja mientras giran las ruletas; los efectos no.

## Do's and Don'ts

### Do:
- **Do** mantener cada luchador de un duelo a un tamaño que se lea a diez metros (24 píxeles de arte a 1.6u) y poner la inicial del nombre sobre su cabeza.
- **Do** que el servidor decida el ganador y el duelo solo lo cuente: la animación no puede cambiar el resultado.
- **Do** usar Press Start 2P para lo que se juega y VT323 para lo que se lee, y nada más, siempre en peso 400.
- **Do** mantener los tamaños de Press Start 2P en múltiplos de 8px a 1080p (pasos de 0.8u).
- **Do** invertir la fila actual con `cursor` y `on-cursor`, una por lista.
- **Do** mostrar direcciones hexadecimales (`0x0004`) solo donde identifican un elemento real, y `rev` en el marco inferior.
- **Do** mantener tinta 3 como el gris más claro bajo: `oklch(72% 0.01 70)` sobre `oklch(14.5% 0.012 55)` pasa 7:1, y en la paleta navideña cada tinta pasa 7:1 sobre su fondo en todo el recorrido de la noche (mínimos medidos: tinta 15.1, tinta 2 12.1, tinta 3 9.0).
- **Do** que cualquier color nuevo de la paleta navideña entre en gama sRGB y pase las pruebas de `test/palette.test.js` (tinta 7:1, fila invertida 7:1, línea fuerte 3:1).
- **Do** dar una ruta de movimiento reducido a cada animación nueva.
- **Do** que la música de fondo nunca se corte en seco al terminar una actividad: baja de volumen, despacio, y entre dos canciones hay un fundido de 2 segundos.
- **Do** mantener la mascota pequeña, en el pie y fuera de las transiciones y de las ruletas.
- **Do** que un suceso largo solo ocurra en el contador, que se corte si cambia la escena y que deje la capa `.props` como la encontró.
- **Do** dar a cada personaje de un suceso el espacio de su silueta (la multitud a 20 o 26u entre centros): si dos Claudes se tocan, se funden en una barra naranja y no se entienden.
- **Do** que el rebote de Burpy se calcule (`bounce.js`) y termine en una esquina exacta; la esquina no se deja a la suerte.
- **Do** probar cualquier escena nueva a 1920×1080 y a 1280×1024 antes de dársela al operador.

### Don't:
- **Don't** usar rojo o verde de Navidad para estado, datos o texto.
- **Don't** mostrar un duelo si hay sorteo en curso: se espera a que todas las ruletas se hayan detenido.
- **Don't** reproducir el duelo con movimiento reducido ni en la vista previa de `/control`.
- **Don't** poner campanas, monedas ni destellos de casino en la música de fiesta.
- **Don't** dejar sonar la música de fiesta debajo de la de un duelo, ni arrancar una nota nueva justo antes de la señal de un duelo de cara a cara: el silencio es parte de la tensión.
- **Don't** usar sombras, degradados, texto con degradado, vidrio ni radios mayores que 0.
- **Don't** pintar en ámbar nada que no haya cambiado.
- **Don't** usar verde fósforo, lluvia de caracteres de matriz ni neón. Las transiciones pueden verse a hacker, pero con la paleta del momento (fondo oscuro, blanco y ámbar). El pino es un verde oscuro de superficie, no el verde brillante de una terminal.
- **Don't** aclarar el fondo de la tarde para "que se vea más": se pierde justo con la luz que quiere ganarle. Si hace falta más presencia, sube el croma, no la claridad.
- **Don't** extender los acentos verdes, rojos o ámbar de las categorías fuera de sus etiquetas y tarjetas, ni usar el ámbar `changed` como decoración. Sin lluvia de caracteres de matriz ni neón; las transiciones conservan cacao, blanco y ámbar.
- **Don't** poner luces, marcos dorados ni destellos en la ruleta: se mueve de arriba hacia abajo y frena.
- **Don't** usar glifos o iconos Unicode como decoración, ni etiquetas pequeñas sobre los títulos (kickers).
- **Don't** poner negritas ni cursivas: las dos fuentes no las tienen y se verían falsas.
- **Don't** mostrar la dirección en la ruleta de jugadores cuando hay más de una fila de equipos: no cabe a una distancia que se lea.
- **Don't** repetir un jugador dentro de la misma partida; la regla vive en el servidor y la pantalla solo anima el resultado.
- **Don't** encender sonido sin un gesto del usuario ni repetir la misma transición dos veces seguidas.
- **Don't** hacer que un canal de sonido dependa del otro: el tictac es un efecto y la música es música.
- **Don't** usar la terracota fuera de los sprites (mascota y bando B de un duelo).
- **Don't** usar el oro de personaje, el morado ni el rojo de objeto fuera de un dibujo de personaje o de cosa. El oro del podio usa un token distinto y solo marca los tres primeros.
- **Don't** meter más de dos destellos de pantalla completa por segundo ni dejar uno cerca del blanco pleno: la sala está a media luz.
- **Don't** sortear `dvd` ante el sorteo ni en la vista previa de `/control`: dura demasiado.
