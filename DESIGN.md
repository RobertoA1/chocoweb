---
name: Chocoweb
description: Marcador en vivo para un evento de un día. Un volcado de memoria en negro cacao, una sola familia monoespaciada y una fila invertida que marca lo actual.
colors:
  ground: "oklch(14.5% 0.012 55)"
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
  ok: "oklch(82% 0.16 155)"
  bad: "oklch(76% 0.16 25)"
typography:
  display:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "32u"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.02em"
  title:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "7.2u"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  lead:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "4u"
    fontWeight: 400
    lineHeight: 1.2
  body:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "3u"
    fontWeight: 400
    lineHeight: 1.2
  meta:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "2.2u"
    fontWeight: 400
    lineHeight: 1.2
  control-body:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  control-heading:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "1.5rem"
    fontWeight: 500
    lineHeight: 1.2
  control-lead:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "1.1rem"
    fontWeight: 400
    lineHeight: 1.3
  control-small:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "0.9rem"
    fontWeight: 400
    lineHeight: 1.4
  control-readout:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "2.2rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.03em"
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

**Creative North Star: "El volcado de memoria"**

Una sala a media luz, un proyector y un volcado de memoria: direcciones a la izquierda, contenido en el medio, y una fila invertida que marca dónde está el cursor. Todo se lee como datos que alguien dejó ordenados en columnas. El negro es cacao y no azul, el blanco es el texto, y lo demás se resuelve con líneas de un píxel.

El sistema sale del direction contract de la superficie `/pantalla` (semilla `seed:6d6e2b14ddc39738`, puesto 4 de 7) y de lo que el usuario descartó: nada de hacker de película, nada de diapositiva corporativa, nada difícil de leer de lejos, nada que parezca ruleta de casino. Por eso no hay verde fósforo, ni degradados, ni sombras, ni esquinas redondeadas, y la ruleta es una columna de texto que cae, sin luces ni dorados.

**Key Characteristics:**
- Una sola familia, JetBrains Mono, en pesos 400 a 700. La jerarquía sale del tamaño y del peso, no de cambiar de fuente.
- Fondo negro cacao y texto blanco. Los dos grises de texto siguen pasando 7:1 sobre el fondo.
- Cero radios, cero sombras. Las superficies se separan con líneas de 1px.
- Lo actual se invierte: la fila del cursor es blanca con texto oscuro.
- Los números llevan formato de dirección (`0x0004`, `rev 0x0013`) donde ordenan algo, no como adorno.

## Colors

Un negro con un grado de calor, blanco para casi todo y un solo ámbar con trabajo propio.

### Primary
- **Blanco cursor** (`oklch(98.5% 0.004 85)`): el texto principal y, invertido, la fila actual o seleccionada. En `/control` también es el relleno del botón primario.

### Secondary
- **Ámbar del byte cambiado** (`oklch(84% 0.15 78)`): solo el valor que acaba de cambiar (puntaje que se movió, premio recién revelado) y el aviso de datos de ejemplo. Nunca decora.

### Neutral
- **Negro cacao** (`oklch(14.5% 0.012 55)`): el fondo de todas las superficies.
- **Cacao elevado** (`oklch(19.5% 0.018 52)` y `oklch(25% 0.022 50)`): campos, fondos de grupo y hover en `/control`. En `/pantalla` casi no aparecen.
- **Línea** (`oklch(34% 0.016 55)`) y **línea fuerte** (`oklch(52% 0.016 55)`): separadores de 1px y bordes de controles.
- **Tinta 2** (`oklch(86% 0.008 75)`) y **tinta 3** (`oklch(72% 0.01 70)`): texto secundario y direcciones. Tinta 3 es el piso, no baja de ahí.
- **Verde de estado** (`oklch(82% 0.16 155)`) y **rojo de error** (`oklch(76% 0.16 25)`): solo conexión y errores o acciones destructivas.

### Named Rules
**The Changed Byte Rule.** El ámbar significa "esto cambió". Si un elemento ámbar no cambió, está mal usado.

**The Inverted Cursor Rule.** Una sola cosa por lista está invertida: la fila actual. Si hay dos filas blancas, ninguna indica nada.

**The Status Only Rule.** Verde y rojo no aparecen fuera de estado de conexión y errores.

## Typography

**Font:** JetBrains Mono (variable 400 a 700, autoalojada en `/fonts`), con `ui-monospace, SF Mono, Menlo, Consolas, monospace` de respaldo. Ligaduras apagadas y cero con punto activado (`zero`).

Es monoespaciada porque el mundo es un volcado: las columnas alinean solas, los contadores no bailan y el estilo dice programación sin disfrazarse.

### Hierarchy
- **Display** (700, 24u a 32u según cuántos dígitos tenga el primer número, interlineado 1, tracking -0.02em): el contador. Un solo uso por pantalla.
- **Title** (700, 7.2u, interlineado 1.1, tracking -0.02em): nombre del evento, del juego, de la escena.
- **Lead** (400, 4u): líneas de apoyo como la hora de inicio.
- **Body** (400 y 700, 3u): filas del itinerario, del leaderboard y de premios; nombres en las ruletas.
- **Meta** (400, 2.2u): marco superior e inferior, direcciones, `rev`, etiquetas de unidad.
- **Control** (en rem, escala con el navegador y no con el escenario): readout `2.2rem` en 700 para el reloj del contador, heading `1.5rem` en 500, lead `1.1rem` para puntajes y nombres, body `1rem` y small `0.9rem` para ayudas, etiquetas y botones chicos. No hay pasos intermedios.

### Named Rules
**The One Family Rule.** No se agrega una segunda fuente. Si algo necesita énfasis, sube de peso o de tamaño.

## Layout

`/pantalla` es un escenario 16:9 fijo, `192u × 108u`, donde `--u: min(100vw / 192, 100vh / 108)`. En un proyector 1920×1080 una unidad vale 10px. Si la ventana no es 16:9, el escenario queda centrado con barras (letterbox) en lugar de reflujar. Tres filas: marco superior de 10u, escena, marco inferior de 6u; padding lateral de 7u.

Cada escena es una columna alineada a la izquierda con la dirección o el rango a la izquierda y el contenido a su derecha. Los nombres en las ruletas usan container queries (`cqw`) para ajustarse al ancho de su celda.

`/control` es una aplicación de dos columnas: a la izquierda el "control remoto" (vista previa en iframe de `/pantalla?preview=1` y la lista de escenas con teclas 1 a 5, pegajosa en escritorio), a la derecha pestañas con los paneles. Bajo `62rem` pasa a una sola columna y las escenas se vuelven fichas compactas. Sin desbordamiento horizontal a 390px.

## Elevation & Depth

No hay sombras en ninguna superficie. La profundidad es de dos tonos de cacao (`raise`, `raise-2`) y de la línea de 1px. Lo que está "arriba" lo está porque se invirtió, no porque proyecte sombra.

### Named Rules
**The No Shadow Rule.** Ningún `box-shadow`, ningún `backdrop-filter`. Si algo necesita destacarse, se invierte o se subraya con una línea.

## Shapes

Esquinas rectas (radio 0) en todo: botones, campos, filas, celdas de la ruleta, avisos. Bordes de 1px en `line` o `line-strong`. La barra de un premio sin revelar es un rectángulo, no un glifo.

## Components

### Buttons
Contornos de 1px en `line-strong`, fondo transparente, 2.5rem de alto, padding `0.45rem 1rem`, sin radio. Hover sube a `raise-2` y el borde a `ink-2`. El **primario** invierte: fondo blanco, texto cacao, peso 700; hover baja a `ink-2`. El **destructivo** usa `bad` en texto y borde y pide un segundo clic para confirmar. Deshabilitado: opacidad 0.45.

### Rows (itinerario, leaderboard, premios, listas de /control)
Tres columnas: dirección en tinta 3, contenido, etiqueta o puntaje a la derecha. Separadas por línea de 1px. La fila actual o seleccionada se invierte (`cursor` / `on-cursor`). Las filas pasadas bajan a tinta 3 con peso 400. Cuando cambia un valor, esa celda pasa a ámbar un momento.

### Reel (ruleta)
Signature component. Una ventana de tres filas con una tira de nombres que solo baja, de arriba hacia abajo, y frena con `cubic-bezier(0.14, 0.82, 0.2, 1)`. La celda que cae en el medio se invierte a blanco y deja una dirección hexadecimal en la esquina (`0x0004`). La ruleta del juego va primero y las de los jugadores después, escalonadas; las de jugadores se reparten en grupos de equipo con letra y número (`A1`, `B3`).

### Inputs
Fondo `raise`, borde de 1px en `line-strong`, sin radio, `1rem`. Etiqueta arriba en tinta 2. Los paneles con formulario marcan cambios sin guardar. Enfoque: contorno blanco visible de 2px.

### Navigation
Pestañas de texto en `/control`, la activa subrayada con una línea blanca de 2px y un cuadro verde si es la escena en pantalla. Sin iconos: el texto es la etiqueta.

### Notice
Línea ámbar de 1px bajo la barra y texto ámbar sobre cacao, con un botón de contorno ámbar. Solo para datos de ejemplo; el mismo estado aparece como `datos de ejemplo` en el marco inferior de `/pantalla`.

## Do's and Don'ts

### Do:
- **Do** usar JetBrains Mono en todo, con `font-feature-settings: "zero"` y ligaduras apagadas.
- **Do** invertir la fila actual con `cursor` y `on-cursor`, una por lista.
- **Do** mostrar direcciones hexadecimales (`0x0004`) solo donde identifican un elemento real, y `rev` en el marco inferior.
- **Do** mantener tinta 3 como el gris más claro bajo: `oklch(72% 0.01 70)` sobre `oklch(14.5% 0.012 55)` pasa 7:1.
- **Do** probar cualquier escena nueva a 1920×1080 y a 1280×1024 antes de dársela al operador.

### Don't:
- **Don't** usar sombras, degradados, texto con degradado, vidrio ni radios mayores que 0.
- **Don't** pintar en ámbar nada que no haya cambiado.
- **Don't** usar verde fósforo, matriz de lluvia de caracteres ni otro adorno de película de hackers.
- **Don't** poner luces, marcos dorados ni destellos en la ruleta: se mueve de arriba hacia abajo y frena.
- **Don't** usar glifos o iconos Unicode como decoración, ni etiquetas pequeñas sobre los títulos (kickers).
- **Don't** mostrar la dirección en la ruleta de jugadores cuando hay más de una fila de equipos: no cabe a una distancia que se lea.
- **Don't** repetir un jugador dentro de la misma partida; la regla vive en el servidor y la pantalla solo anima el resultado.
