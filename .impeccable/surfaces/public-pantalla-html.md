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

- Transición entre escenas: ocho efectos (`polvo`, `escalera`, `lluvia`, `volcado`, `barras`, `consola`, `tubo`, `dvd`) elegidos al azar sin repetir el anterior. `?fx=<id>` fuerza uno. `dvd` (séptima ronda) es la larga: ver más abajo.
- Contador: la cifra que cambia cae en pasos y pasa de ámbar a blanco; minutos, horas y días tienen tres niveles de efecto propio.
- Sonido: apagado por defecto. Música y efectos son dos canales con su propio botón en el marco inferior de `/pantalla` (teclas `M` y `E`), con WebAudio; `/control` permite o silencia cada uno para la sala.
- Cuenta final: con 5 minutos o menos la música se pone tensa (128 a 172 BPM) y cada segundo suena como efecto; al empezar, fanfarria y vuelve la calma.
- Mascota: un sprite pixel terracota cruza el pie de vez en cuando (más seguido y más rápido en la cuenta final). `?mascot=now` fuerza un cruce.
- Movimiento reducido: sin transiciones ni giro de ruletas animado, salvo `?motion=full`.

## Rondas 4 y 5 (pedidas por el usuario)

- Navidad: nieve y guirnalda en el borde de arriba, gorro en la mascota, regalos. Rojo y verde de Navidad (`noel-red`, `noel-green`) son solo decoración y se apagan en `/control > Ambiente`. `?noel=0|1` fuerza.
- Sorpresas del contador cada 35 a 75 s: `letra`, `explota`, `glitch`, `pelea` (Codex contra Claude), `regalo`, `ventisca`. `?gag=<id>` fuerza una.
- Desempate: con 10 % de probabilidad un puesto del sorteo de jugadores queda entre dos nombres (ruleta detenida a media fila con un `vs`). Cuando todas las ruletas se detuvieron se juega un duelo pixel a pantalla completa (`vaqueros`, `samurai`, `tanques`, `magos`, `nieve`, `sumo`), con la inicial del nombre sobre la cabeza de cada luchador, bando A blanco y bando B terracota, señal ámbar, cortina de nueve barras, banner `gana <nombre>` y confeti. Luego la ruleta gira hacia abajo y se detiene en el ganador. El servidor decide ganador y tipo de duelo; la pantalla solo anima. Sin duelo con movimiento reducido, en la vista previa de `/control` ni para una pantalla que entra a mitad. `?duel=<tipo>&win=a|b&a=<Nombre>&b=<Nombre>` ensaya uno.
- Drama del duelo (sexta ronda): cada duelo empieza con un cartel `EMPATE` sobre la pantalla vacía, entran los dos, el `VS` golpea, y en el cara a cara la cámara se acerca en pasos con un marco que late al ritmo de la música. El golpe decisivo congela un instante (destello + todo detenido ~150 ms) y trae una palabra grande. Cada duelo dura 2.6 s más (12 a 13 s en total). Cada uno tiene su propia música dramática (`duel-score.js`) que calla la de fiesta mientras dura.
- Música de fiesta en la escena Sorteo (132 BPM, do mayor, estilo juego de mesa de consola). Prioridad: cuenta final > fiesta > calma. La música baja mientras giran las ruletas y más durante un duelo.

## Ronda 7 (pedida por el usuario)

- Siete sucesos largos en el contador, con personajes a 1.5u por píxel y sus propios tintes (oro, morado, rojo de objeto; solo en sprites): `copa`, `fuerzitas` (pulso, brazo roto, ambulancia), `zancudo` (persecución en dos tiempos con matamoscas o Raid), `meet` (protesta con carteles «QUIERO MI MEET»), `thanos` (Claude morado, hongo, guantelete, chasquido), `noel` (trineos, solo con Navidad) y `clase` (carteles «COMEDOR»). Duran 10 a 22 s, se cortan si cambia la escena y no se pisan con una mascota. `?gag=<id>` fuerza uno.
- Transición `dvd`: Burpy (babosa de fuego de Bajoterra, en lugar del logo del reproductor) rebota por un escenario negro, cambia de color en cada pared y termina siempre en una esquina (cálculo en `bounce.js`); suena un jingle de logro de 8 bits, aparece «LOGRO DESBLOQUEADO» y recién entonces cambia la escena. 7 a 8 s, peso 0.6, nunca antes del Sorteo ni en la vista previa. `?fx=dvd` la fuerza.
- Sonido: `fx.skit(<nombre>)` cubre los momentos de los sucesos; `fx.corner()` y `fx.bounce(n)` son de la transición. Medidos con un analizador (ningún pico pasa de 0.37, el jingle de esquina y la fanfarria de la copa rondan 0.04 de RMS); no se han escuchado.

## Ronda 8 (pedida por el usuario)

Pedido: «los colores principales sean los de navidad. Pero que sean oscuros» porque se proyecta con luz de media tarde y un color claro no se aprecia; «cambiemos el negro por algo más navideño característico»; y «conforme la noche va avanzando, el color vaya cambiando a algo que se vea en la noche. Esto podría forzarse desde /control».

- De tarde, verde pino oscuro (`oklch(23% 0.054 158)`); de noche, azul (`oklch(26% 0.1 262)`), más claro y más saturado porque de noche manda el proyector. Entre los dos, mezcla en OKLab: a mitad de camino sale un azul petróleo. La primera versión de la noche era vino; el usuario pidió que por defecto fuera verde de tarde y azul de noche, y el vino se quitó.
- Solo reemplaza `--ground`, `--raise`, `--raise-2`, `--line`, `--line-strong`, `--ink-2`, `--ink-3` y los dos tokens de la fila invertida (`--on-cursor`, `--on-cursor-2`). La tinta blanca, el ámbar, la terracota, el oro, el morado, los rojos y verdes decorativos y los de estado no cambian. Se mide que cada tinta pase 7:1 en todo el recorrido.
- Va atado a «Navidad» (si está apagada, vuelve el negro cacao) y vive solo en `/pantalla`; `/control` y el login siguen en cacao y su vista previa muestra la pantalla con su color. Decisión mía, avisada en la entrega: el pedido dice «los colores principales», y el interruptor de Navidad es la salida si se quiere el negro de antes.
- `/control > Color de la pantalla`: `Auto` (sigue la hora, por defecto 17:30 a 19:30 en la zona del evento, noche hasta las 05:00), `Tarde`, `Noche`, y las dos horas editables. Ajustes de sala persistentes: `theme`, `nightFrom`, `nightTo`.
- Forzar un momento distinto cambia el color en 8 pasos de 110 ms; con movimiento reducido o en la vista previa, de una vez. `?theme=tarde|noche|auto|<0 a 1>` ensaya sin tocar `/control`.
- Las transiciones (`fx.js`) leen los colores al empezar cada una, para cubrir con el fondo del momento.

## Open decisions

- Contenido de "Premios Sistemas": lo define el usuario más adelante. La escena existe con estado vacío honesto.
- Fecha de inicio, itinerario, juegos y participantes reales: los carga el operador. Los datos de ejemplo se marcan como tales.
- Referencia «combate de pureya»: no se conoce; se interpretó como un desempate por duelo pixel. Pendiente de confirmar con el usuario.
