# AGENTS.md

Guía para quien trabaje en Chocoweb después, sea persona o agente. Es corta a propósito: apunta a los documentos que mandan y recoge lo que costó descubrir.

## Qué es

Chocoweb conduce un evento de un solo día (Premios Sistemas):

- `/pantalla` es pública y solo muestra. Va en un proyector, en una sala a media luz, vista desde lejos.
- `/control` pide contraseña y es el control remoto. Todo lo que se hace ahí aparece en `/pantalla` en vivo, sin recargar.
- `/jugador` permite consultar el saldo y apostar puntos con un correo institucional autenticado por Google. No registra a nadie: encuentra a la persona por su correo en la lista inicial de participantes que el operador carga en `/control`, y un correo que no está en la lista no entra.
- Hay contador hasta el inicio, itinerario, sorteo con ruletas de tragamonedas (primero el juego, luego los jugadores), leaderboard, "Premios Sistemas", mascotas, Navidad, sorpresas y duelos de desempate.

El idioma de la interfaz, los documentos y los commits es **español**.

## Léelo antes de tocar nada

| Archivo | Para qué |
|---|---|
| `README.md` | Cómo correrlo, cómo se usa en el evento, estructura. |
| `PRODUCT.md` | Quién lo usa, qué está confirmado y qué **no** está definido. |
| `DESIGN.md` | El sistema visual y sonoro, con reglas Do/Don't. Manda sobre el gusto personal. |
| `.impeccable/surfaces/public-pantalla-html.md` | Brief de la superficie y lo que se pidió ronda a ronda. |
| `.impeccable/design.json` | Sidecar de `DESIGN.md`. Se mantiene a la par. |
| `.claude/skills/` | `impeccable` (diseño) y `no-ai-slop` (prosa). |

## Cómo correrlo y comprobarlo

Node 20 o más nuevo, sin paso de build, módulos ES. Dependencias: `express` 5 y `ws`.

```bash
npm install
CONTROL_PASSWORD='clave' npm start        # http://localhost:3000/pantalla y /control
npm run dev                               # igual, reiniciando al editar el servidor
npm test                                  # node --test "test/*.test.js"; todas deben pasar
.claude/skills/impeccable/scripts/impeccable detect --json public   # debe imprimir []
```

Variables: `CONTROL_PASSWORD` (si falta, el servidor inventa una y la imprime), `PORT` (3000), `HOST`, `DATA_DIR` (`./data`, ahí vive `state.json`), `SESSION_SECRET`, `TRUST_PROXY`. `npm start`, `npm run dev` y los scripts de `scripts/` cargan un `.env` de la raíz si existe (`server/env.js`; una variable que ya venga del entorno gana, las pruebas y Vercel no lo leen). `data/`, `*.log` y `.impeccable/review|live|build` están en `.gitignore`.

Para Vercel, sigue la sección de despliegue del README. `api/chocoweb.js` atiende las tres vistas y `server/supabase.js` guarda el estado por versión. El navegador consulta el estado por HTTP en producción. Las fotos se guardan en el bucket privado de Supabase y el avance al Top 5 usa la hora guardada del cierre.

Para probar con un navegador, levanta una copia aparte con un `DATA_DIR` temporal y otro puerto (por ejemplo `CONTROL_PASSWORD=cacao-test PORT=3100 DATA_DIR=/tmp/chocoweb-test node server/index.js`). **Reinícala cada vez que cambies código del servidor** y apaga solo lo que tú levantaste.

## Mapa del código

```
server/
  index.js    Express, rutas (/, /pantalla, /control, /control/login, /healthz) y WebSocket /ws
  auth.js     Cookie de sesión firmada (HMAC) y límite de intentos
  draw.js     Sorteo: sin repetidos, equipos, presentes, desempate (pickDraw)
  store.js    Estado, comandos (scene.set, draw.game, draw.players, draw.winner, ...) y persistencia
  roster.js   Lee la lista inicial de participantes (`participants.import`)
  music.js    Lee la carpeta `public/musica-fondo/` (nombre, versión y duración de cada canción)
  audio-duration.js  Lee la duración de un mp3/ogg/opus/m4a/wav/flac/aac de sus cabeceras (null si no puede)
  env.js      Carga `.env` (solo `npm start`, `npm run dev` y los scripts; las pruebas no lo leen)
public/
  pantalla.html, js/screen.js, css/screen.css   Orquesta /pantalla (escenas, reloj, sorteo)
  js/shared.js     Constantes y tiempos que usan el servidor Y las pantallas (SPIN, DUELS, DUEL, ...)
  js/reel.js       La ruleta (solo baja; puesto empatado y segundo giro)
  js/fx.js         Transiciones entre escenas
  js/sound.js      WebAudio: dos canales (música, efectos), ducking, música de duelo y el circuito de la canción de fondo
  js/song.js       Cuentas de la canción de fondo: `songNow` (cuál suena y cuál sigue), cola al azar, fundido, volumen, tiempo, qué bajar o quitar de la copia (datos puros)
  js/song-library.js  La copia de las canciones en IndexedDB y su puesta al día contra `/musica-fondo/lista.json`
  js/song-player.js   Pone a sonar `state.song` en dos canales (uno entra mientras el otro sale) y lo mantiene en su punto
  musica-fondo/    Las canciones (mp3, ogg, m4a, wav, opus, flac); la carpeta se lee al momento, sin reiniciar
  js/palette.js    Colores navideños de /pantalla: pino de tarde, azul de noche, hora de la noche y contraste (datos puros)
  js/score.js      Partituras de calma, tensa y fiesta (datos puros)
  js/duel-score.js Partitura dramática de cada duelo (datos puros)
  js/duels.js      Los seis duelos: guiones animados
  js/duel-art.js   Luchadores y objetos de los duelos, en ASCII
  js/mascot.js, sprites.js, noel.js, particles.js, socket.js, dom.js
  js/events.js       Director de sucesos al azar del contador (letra, explota, glitch, pelea, regalo, ventisca y los siete largos)
  js/skits.js        Los siete sucesos largos (copa, fuerzitas, zancudo, meet, thanos, noel, clase), un guion cada uno
  js/stagehand.js    El tramoyista de un suceso: actores, objetos, esperas, limpieza (ABORT)
  js/cast.js         Actores (Claude, Codex, profesora, Papá Noel) que caminan, saltan y llevan cosas
  js/skit-art.js     Dibujos de los sucesos y de Burpy, en ASCII (datos puros)
  js/bounce.js       El rebote de Burpy (transición `dvd`): cuentas puras que garantizan la esquina
  css/duel.css, base.css, login.css; fonts/ (Press Start 2P y VT323)
  control.html, control/assets/control.js y control.css   El panel de /control
test/         draw, store, server, score y skits (node:test)
```

## Invariantes (no los rompas sin hablarlo)

1. **El servidor decide todo lo aleatorio** (`crypto.randomInt`, generador inyectable en las pruebas) y el ganador de un duelo. `/pantalla` solo anima lo ya decidido. `Math.random` vale para decorar, nunca para decidir un resultado.
2. **Las pantallas se sincronizan por tiempos del servidor** (`sock.now()`, `playersStartedAt`...). Una pantalla que entra tarde salta al punto correcto o se salta lo largo (un duelo a mitad no se juega, la ruleta se resuelve a la hora compartida).
3. **Cada duración vive en `shared.js`.** El servidor, `/control` (cuándo se habilitan los botones de ganador) y las pantallas esperan lo mismo. Si cambias `SPIN`, `DUELS` o `DUEL`, cambia todo a la vez y corre `npm test`.
4. **El WebSocket de `/pantalla` es de solo lectura.** `/control` y su socket exigen la cookie y un origen válido.
5. **Un jugador no se repite dentro de una partida.** La regla vive en `server/draw.js`.
6. **Las ruletas de jugadores solo bajan.** El carrusel del sorteo de actividades avanza horizontalmente, pero muestra una actividad que el servidor ya eligió.
7. **Los ajustes de sala persisten** en `DATA_DIR/state.json` (`settings.music`, `sfx`, `duels`, `noel`, `surprises`, `theme`, `nightFrom`, `nightTo`, `avoidLastGame`, `avoidRepeatPlayers`), igual que `song` (la canción de fondo: cola, estado, posición, velocidad, volumen). Las actividades pueden repetirse; `avoidLastGame` (apagada) solo evita la última transmitida (`state.lastGameId`). Si una prueba los deja apagados, el siguiente script no oirá nada.
8. **Cada animación nueva tiene ruta de movimiento reducido** y no corre en la vista previa de `/control` (`?preview=1`).

### Duelos de desempate

- `server/draw.js` elige quién gana y qué duelo toca (10 %, solo si hay más presentes que puestos). `duels.js` solo lo cuenta.
- Cada duelo = arranque dramático (`DUEL.lead`, 2600 ms) + guion. Dentro de un guion `ctx.at(ms)` ya suma el `lead`; `ctx.raw(ms)` no (se usa solo en el arranque).
- `CUES` en `duel-score.js` repite los momentos clave de cada guion (señal, golpe, ganador). **Si mueves uno, mueve el otro** y corre `npm test`: hay pruebas de orden, de silencios y de que todo cabe en `DUELS[kind].ms`.
- `ctx.impact()` se llama **después** de lanzar lo que reacciona al golpe: el congelado solo detiene las animaciones que ya están corriendo.
- Ensayo sin sortear: `/pantalla?duel=<vaqueros|samurai|tanques|magos|nieve|sumo>&win=a|b&a=Ana&b=Beto`.

### Sucesos largos y la transición `dvd`

- Cada suceso largo es un guion en `skits.js` que recibe un tramoyista `S` (`stagehand.js`). **Nada de `setTimeout` ni `animate` sueltos:** usa `S.sleep`, `S.anim`, `S.bg`, `S.every`, los métodos de los actores y `S.add`/`S.prop`. Así `S.abort()` (cambio de escena, «Sorpresas» apagadas) lo corta todo y no queda ni un nodo en `.props`.
- Los actores de un suceso miden 1.5u por píxel (`K` en `skits.js`); la multitud necesita 20 a 26u entre centros o los Claudes se funden en una barra naranja. Mira cada suceso en sus dos sentidos (`dir` es al azar).
- Letras de color del arte en `skit-art.js`: `B` terracota, `I`/`W` blanco, `R`/`G` Navidad, `O`/`H`/`K` oro, `P` morado, `T` gris, `X` rojo de objeto. **`S`, `N`, `L`, `D` e `Y` son de `duel.css`** (se carga después y pisa): no las uses. `test/skits.test.js` lo comprueba.
- Cada nombre que un guion pasa a `S.sfx()` debe existir en `fx.skit()` de `sound.js` (hay una prueba). Los destellos de pantalla completa no pasan de dos por segundo.
- `dvd` (en `fx.js`) es la única transición larga: `bounce.js` calcula un recorrido que termina siempre en una esquina. Si tocas velocidades, duración o el tamaño del recuadro de Burpy (`LOGO` en `fx.js`: 24u×31u), corre `npm test` (comprueba esquina exacta, límites y rango de duración). Se salta cuando la escena que viene es `sorteo` y en la vista previa.

### Color de la sala (Navidad)

- Con `settings.noel` encendido, `/pantalla` reemplaza en `document.documentElement.style` los tokens de superficie y tinta que da `paletteAt(t)` (`palette.js`): pino de tarde (`t=0`), azul de noche (`t=1`), mezcla en OKLab entre las dos. Con Navidad apagada se quitan y vuelve el cacao de `base.css`. `/control` y el login no lo aplican (la vista previa de `/pantalla` sí).
- `t` sale de `nightProgress(minuto, nightFrom, nightTo)`, con la hora de la zona del evento (`minuteOfDay(sock.now(), event.tz)`); antes de las 05:00 sigue siendo noche. `settings.theme` (`auto|tarde|noche`) lo fija. El servidor valida `theme` y que `nightFrom < nightTo` (`HH:MM`).
- **Los colores de lienzo se leen al usarse**: `fx.js` llama a `readColors()` al empezar cada transición, y `noel.js` lee los tokens en cada cuadro. Si agregas un lienzo, no guardes `--ground` al crearlo.
- **Un color nuevo de la paleta** entra en gama sRGB y pasa `test/palette.test.js` (tinta 7:1 sobre el fondo en todo el recorrido, fila invertida 7:1, línea fuerte 3:1). El fondo siempre oscuro: la tarde se proyecta con luz.
- El croma del fondo de tarde (0.054) es lo máximo que cabe en sRGB a esa claridad; más y el navegador lo recorta a su manera.

### Sonido

- Dos canales independientes (música y efectos), apagados por defecto; el navegador exige un gesto. `/control` solo permite o silencia cada canal.
- Música: cuenta final (tensa) > escena Sorteo (fiesta) > calma. Mientras suena la música de un duelo, la de la sala se calla.
- Las partituras son datos puros (sin WebAudio) para poder probarlas; `sound.js` las convierte en osciladores.

### Participantes y canción de fondo

- **Los participantes llegan por lista, no por Google.** `participants.import` (texto `nombre, correo` por línea, ver `server/roster.js`) crea o renombra por correo y es todo o nada. `/jugador` busca por el correo del Google verificado (`findPlayer` en `server/index.js`); no hay registro de nombres. Un perfil viejo con `googleSub` se encuentra igual, porque guardó su correo.
- **El servidor decide el orden una sola vez y las pantallas lo calculan.** `song = { track, tracks, queue, i, status, pos, at, rate, seq, volume, lowered }`: `tracks` es la carpeta en ese momento con la duración de cada una (`dur`), `queue` el orden al azar (varias vueltas mezcladas, nunca la misma dos veces seguidas; `buildQueue`) y `i`/`pos`/`at` dónde iba en un instante. `songNow(song, sock.now())` (en `public/js/song.js`) dice cuál suena, en qué segundo y cuál sigue, y pasa a la siguiente 2 s (`SONG_FADE`) antes de que acabe la actual: que una canción pase a otra no cambia el estado ni sube `seq`. Los comandos que mueven algo (`song.pause|seek|rate|change|play`) vuelven a anclar el punto con `anchorSong` y suben `seq`; `song.volume` (`value` 0 a 1 y `lowered`) no sube `seq`. **Las duraciones salen del servidor** (`audio-duration.js`) para que todas las pantallas corten a la vez; una canción sin duración da vueltas y no avanza sola.
- **La música no se detiene al terminar una actividad: baja.** `draw.confirm` y `draw.publish` suben el nivel (`lowered=false`) y, solo si no sonaba nada, empiezan una canción al azar (distinta de la anterior); `draw.close`, `draw.cancel` y `draw.redraw` ponen `lowered=true` (`SONG_LOW` = 25 % del volumen; baja con constante de 3 s y sube con 1 s, en `sound.js`); `draw.undoClose` solo sube el nivel. Solo `song.stop` la apaga. Una canción en pausa sigue en pausa aunque cambie la actividad.
- **La posición no se manda, se calcula:** `songNow(song, sock.now())` en `public/js/song.js`. No agregues un reloj propio de la canción en la pantalla. El fundido son dos `<audio>` con su ganancia (`sound.song.slots()`, `fadeIn`, `fadeOut`, curvas de potencia constante `fadeInCurve`/`fadeOutCurve`); el reproductor carga la siguiente en el canal libre 12 s antes.
- **Mientras `song.status` sea `playing` o `paused` y el archivo se pueda leer, la música 8-bit calla** (`sound.song.setActive`). Si el archivo falla, vuelve sola. La canción pasa por el canal «Música»: `settings.music` y el gesto del navegador la gobiernan.
- **Las canciones viven en `public/musica-fondo/`; el repositorio no trae ninguna** (las pone el organizador, que decide si las commitea para Vercel). `lista.json` se arma al pedirlo (en Vercel, en el build: `scripts/vercel-assets.js`). Cada pantalla las guarda en IndexedDB y se pone al día con `planSync`.

## Diseño en tres líneas

Negro cacao en lo básico (verde pino de tarde y azul de noche con Navidad, ver arriba), texto blanco, dos voces pixel (Press Start 2P para lo que se juega, VT323 para lo que se lee, solo peso 400). Cero sombras, degradados, radios, vidrio, kickers ni iconos Unicode; pasos (`steps()`) salvo las ruletas y el carrusel de actividades. El ámbar `changed` significa "esto cambió"; los acentos de actividad (`juego`, `dinámica`, `reto`) y del podio se limitan a esos elementos. La terracota es solo de sprites (igual que el oro, el morado de Thanos y el rojo de objeto de los sucesos); el rojo y el verde de Navidad son decoración; verde y rojo de estado solo indican estado. Todo está explicado en `DESIGN.md`: léelo antes de cambiar un color, una fuente o una animación.

Cosas que muerden:

- El fondo es `var(--ground)`, **no** `--bg`.
- El escenario de `/pantalla` mide 192u × 108u (`--u`, 10 px en 1080p). Press Start 2P solo se ve nítida en múltiplos de 8 px (pasos de 0.8u).
- `<svg>` no tiene la propiedad `hidden`: usa `toggleAttribute('hidden')`.
- Una animación WAAPI sobre `transform` pisa el `transform` de CSS. Envuelve lo que se anima y lo que se refleja (por eso existen `.df-flip`, `.df-half` y `.duel-cam`).
- `noise()` en `sound.js` corta cada golpe a 0.55 s.

## Cómo verificar un cambio

- **Siempre:** `npm test`, el detector de impeccable (`[]`) y cero errores en la consola.
- **Visual:** Playwright ya está instalado (no lo reinstales). Mira `/pantalla` a 1920×1080 y 1280×1024 (y 1280×720), `/control` también a 390 px sin desbordar. Captura a 2× si alguien lo va a ver.
- **Parámetros de ensayo de `/pantalla`:** `?fx=<polvo|escalera|lluvia|volcado|barras|consola|tubo|dvd>`, `?gag=<letra|explota|glitch|pelea|regalo|ventisca|copa|fuerzitas|zancudo|meet|thanos|noel|clase>` (`noel` solo sale sola con la Navidad, pero `?gag=noel` la fuerza), `?noel=0|1`, `?theme=<tarde|noche|auto|0 a 1>`, `?mascot=now`, `?duel=...`, `?motion=full` (ignora el movimiento reducido), `?preview=1`.
- **Mandar órdenes sin tocar `/control`:** `POST /control/login` con `password=...` devuelve la cookie; abre `ws://.../ws?role=control` con esa cookie y un `origin` igual al del servidor; cada orden es `{type:'cmd', id, name, payload}` y la respuesta es `{type:'ack', id, ...}`. Un script con `ws` no termina solo: acaba con `process.exit(0)`.
- **Audio:** un agente no puede escucharlo. Se mide (un `AnalyserNode` colgado del compresor, contar osciladores) y se avisa en la entrega de que no se auditó.

## Cómo trabajar

- Las skills viven en `.claude/skills/`. Para cualquier cambio de interfaz usa `impeccable` (corre su comando `context` una vez y lee `reference/craft-floor.md` antes de editar UI). Para redactar textos que lee una persona (README, avisos, copy) usa `no-ai-slop`.
- Los hooks de `.claude/settings.json` corren el detector de impeccable tras editar UI y al parar. Si reporta algo, corrígelo; no lo silencies.
- Cuando cambie el comportamiento, actualiza en el mismo commit: `README.md`, `DESIGN.md` (y `.impeccable/design.json`), el brief de la superficie y `PRODUCT.md` si cambia lo pedido.
- Commits en español: una línea de asunto y un cuerpo que explique el porqué. Cierra con las líneas de atribución que pida la sesión.
- No abras un PR salvo que te lo pidan, y empuja solo a la rama que te asignaron.

## Abierto (no inventes)

- **Premios Sistemas:** se conservan las categorías y los resultados del Excel. Se suben las fotos del ganador y del segundo puesto en `/control`. Al elegir una categoría se proyecta una foto. El botón superior revela el nombre y la foto del ganador. Las apuestas son solo para actividades.
- **Datos reales:** el operador carga la fecha, el itinerario y la lista de participantes (nombre y correo UNITRU por línea) desde `/control`. Las canciones de fondo las pone el organizador en `public/musica-fondo/`. El catálogo de actividades se conserva. Para limpiar o restaurar un ensayo con respaldo, usa `scripts/datos-locales.js`.
- **Quien ya jugó, ¿puede salir en otros juegos?** Por defecto sí; hay una opción para excluirlo.
- **«El combate de pureya»:** el usuario pidió un desempate "tipo el combate de pureya entre números". No se conoce la referencia; se interpretó como un duelo pixel entre los dos candidatos. Si era otra cosa, hay que preguntar.
