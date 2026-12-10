# AGENTS.md

Guía para quien trabaje en Chocoweb después, sea persona o agente. Es corta a propósito: apunta a los documentos que mandan y recoge lo que costó descubrir.

## Qué es

Chocoweb conduce un evento de un solo día (la Chocolatada de Sistemas):

- `/pantalla` es pública y solo muestra. Va en un proyector, en una sala a media luz, vista desde lejos.
- `/control` pide contraseña y es el control remoto. Todo lo que se hace ahí aparece en `/pantalla` en vivo, sin recargar.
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

Variables: `CONTROL_PASSWORD` (si falta, el servidor inventa una y la imprime), `PORT` (3000), `HOST`, `DATA_DIR` (`./data`, ahí vive `state.json`), `SESSION_SECRET`, `TRUST_PROXY`. `data/`, `*.log` y `.impeccable/review|live|build` están en `.gitignore`.

Para probar con un navegador, levanta una copia aparte con un `DATA_DIR` temporal y otro puerto (por ejemplo `CONTROL_PASSWORD=cacao-test PORT=3100 DATA_DIR=/tmp/chocoweb-test node server/index.js`). **Reinícala cada vez que cambies código del servidor** y apaga solo lo que tú levantaste.

## Mapa del código

```
server/
  index.js    Express, rutas (/, /pantalla, /control, /control/login, /healthz) y WebSocket /ws
  auth.js     Cookie de sesión firmada (HMAC) y límite de intentos
  draw.js     Sorteo: sin repetidos, equipos, presentes, desempate (pickDraw)
  store.js    Estado, comandos (scene.set, draw.game, draw.players, draw.winner, ...) y persistencia
public/
  pantalla.html, js/screen.js, css/screen.css   Orquesta /pantalla (escenas, reloj, sorteo)
  js/shared.js     Constantes y tiempos que usan el servidor Y las pantallas (SPIN, DUELS, DUEL, ...)
  js/reel.js       La ruleta (solo baja; puesto empatado y segundo giro)
  js/fx.js         Transiciones entre escenas
  js/sound.js      WebAudio: dos canales (música, efectos), ducking, música de duelo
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
6. **Las ruletas solo se mueven de arriba hacia abajo.**
7. **Los ajustes de sala persisten** en `DATA_DIR/state.json` (`settings.music`, `sfx`, `duels`, `noel`, `surprises`, `theme`, `nightFrom`, `nightTo`, `avoidRepeatGames`, `avoidRepeatPlayers`). Si una prueba los deja apagados, el siguiente script no oirá nada.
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

## Diseño en tres líneas

Negro cacao en lo básico (verde pino de tarde y azul de noche con Navidad, ver arriba), texto blanco, dos voces pixel (Press Start 2P para lo que se juega, VT323 para lo que se lee, solo peso 400). Cero sombras, degradados, radios, vidrio, kickers ni iconos Unicode; pasos (`steps()`) en lugar de curvas, salvo la ruleta. El ámbar significa "esto cambió"; la terracota es solo de sprites (igual que el oro, el morado de Thanos y el rojo de objeto de los sucesos); el rojo y el verde de Navidad son solo decoración; verde y rojo de estado, solo para estado. Todo está explicado en `DESIGN.md`: léelo antes de cambiar un color, una fuente o una animación.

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

- **Premios Sistemas:** el contenido y la mecánica los define el usuario más adelante. La escena existe con un estado vacío honesto.
- **Datos reales:** fecha de inicio, itinerario, participantes y catálogo de juegos los carga el operador desde `/control`. Los de ejemplo se marcan como tales.
- **Quien ya jugó, ¿puede salir en otros juegos?** Por defecto sí; hay una opción para excluirlo.
- **«El combate de pureya»:** el usuario pidió un desempate "tipo el combate de pureya entre números". No se conoce la referencia; se interpretó como un duelo pixel entre los dos candidatos. Si era otra cosa, hay que preguntar.
