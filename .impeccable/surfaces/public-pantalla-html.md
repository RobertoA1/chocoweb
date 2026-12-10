---
version: 1
slug: "public-pantalla-html"
primary_target: "public/pantalla.html"
related_targets: ["public/control.html"]
---

# Surface brief: pantalla y control

## Scope

`/pantalla` (visor público, proyector, Experience) y `/control` (control remoto con login, Operate). Un solo mundo visual para las dos. Idioma: español.

## Mode

- `/pantalla`: Experience. La obra manda: el contenido del evento ocupa toda la escena y el marco casi no existe.
- `/control`: Operate. Controles estándar, densidad, estados completos. El mundo solo presta tipo, paleta, densidad y un gesto.

## Audience and job

- Sala a media luz, a varios metros del proyector, mirando `/pantalla`.
- Operador con laptop o celular que dirige la sala desde `/control`.

## Constraints (pinned by the user)

Colores principalmente oscuros, alto contraste, texto preferiblemente blanco, minimalista, que diga "programación". Evitar: hacker de película en la paleta (neón, matrix, brillos), diapositiva corporativa, difícil de leer de lejos, ruleta de casino. Las ruletas solo se mueven de arriba hacia abajo.

Segunda ronda (pedida por el usuario): transiciones aleatorias entre escenas "de píxeles o tipo hacker", tipografía pixel (mezcla de juego retro y consola), el contador como protagonista y más grande, animación retro al cambiar cada cifra y una más fuerte al cambiar minutos, horas o días, marco superior tipo git (`main/chocoweb`), botón de sonido apagado por defecto con música 8-bit tranquila de espera. Eso reabre el movimiento, la fuente y la voz de consola, no la paleta: cacao, blanco y ámbar.

## Direction contract

THESIS: Todo el evento es un volcado de memoria. Cada fila tiene una dirección a la izquierda y su contenido a la derecha, y lo que está activo es la fila que el cursor invierte a blanco. Rechaza el tema oscuro genérico de editor con sintaxis coloreada y el panel de dashboard con tarjetas.

OWN-WORLD: Negro cacao (casi negro con matiz marrón), superficies elevadas en marrón oscuro, texto blanco, cero radios, cero sombras, solo líneas finas de 1px. Dos voces pixel: Press Start 2P para lo que se juega (contador, títulos, nombres de juego, puntos) y VT323 para lo que se lee, las dos en peso 400. Tres colores con trabajo propio: blanco invertido = fila actual o seleccionada; ámbar = byte que cambió (puntaje que acaba de moverse); verde y rojo solo para estado de conexión y errores. Reconocible sin contenido: columna de direcciones `0x0000` en gris claro, filas separadas por hairlines, bloque blanco invertido a todo el ancho.

STORY: La sala entiende en un vistazo qué pasa ahora (la fila invertida) y qué viene. El operador ve en `/control` exactamente lo que ve la sala, y cada botón dice qué cambia en pantalla. En el sorteo, la sala ve que el juego y los jugadores salen de columnas de memoria que caen y se detienen en la fila marcada.

FIRST VIEWPORT: `/pantalla` abre en la escena de contador: sin título, cuatro cifras gigantes en Press Start 2P en una cuadrícula de 2×2 (días, horas, minutos, segundos) con la unidad abajo a la derecha de cada celda, y debajo una línea de dirección con el tiempo restante en hexadecimal. Arriba, el prompt `main/chocoweb # Chocolatada de Sistemas` y la hora. `/control` abre en En vivo: a la izquierda el monitor 16:9 con la sala en vivo y la barra de pestañas de paneles; a la derecha el panel activo con su botón "Mostrar en pantalla".

FORM: Volcado de memoria (hex dump), puesto 4 de 7 en mi lista de candidatos del marco pinneado (tabla de concurso, diff de git, diagnóstico de compilador, volcado de memoria, página man, molde de chocolate, listado de impresora). seed:6d6e2b14ddc39738. La asignación gobierna la topología (dirección + contenido en cada fila), el cursor invertido y las ruletas como columnas de bytes que caen. Señal propia: las direcciones son reales (índice del participante o hora del itinerario) y el tiempo restante se muestra también en hexadecimal.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Motion and sound (segunda ronda)

- Transición entre escenas: siete efectos (`polvo`, `escalera`, `lluvia`, `volcado`, `barras`, `consola`, `tubo`) elegidos al azar sin repetir el anterior. `?fx=<id>` fuerza uno.
- Contador: la cifra que cambia cae en pasos y pasa de ámbar a blanco; minutos, horas y días tienen tres niveles de efecto propio.
- Sonido: apagado por defecto. Música y efectos son dos canales con su propio botón en el marco inferior de `/pantalla` (teclas `M` y `E`), con WebAudio; `/control` permite o silencia cada uno para la sala.
- Cuenta final: con 5 minutos o menos la música se pone tensa (128 a 172 BPM) y cada segundo suena como efecto; al empezar, fanfarria y vuelve la calma.
- Mascota: un sprite pixel terracota cruza el pie de vez en cuando (más seguido y más rápido en la cuenta final). `?mascot=now` fuerza un cruce.
- Movimiento reducido: sin transiciones ni giro de ruletas animado, salvo `?motion=full`.

## Open decisions

- Contenido de "Premios Sistemas": lo define el usuario más adelante. La escena existe con estado vacío honesto.
- Fecha de inicio, itinerario, juegos y participantes reales: los carga el operador. Los datos de ejemplo se marcan como tales.
