# Chocoweb

Control remoto y pantalla en vivo para un evento de un solo día.

- `/pantalla` es pública. Se abre en el proyector o la TV y solo muestra.
- `/control` pide contraseña. Desde ahí se maneja todo lo que sale en `/pantalla`, en vivo y sin recargar.

Lo que se ve en `/pantalla` depende de lo que se haga en `/control`: contador hasta el inicio, itinerario, sorteo con ruleta, leaderboard y Premios Sistemas.

## Cómo correrlo

Necesita Node 20 o más nuevo.

```bash
npm install
CONTROL_PASSWORD='una-clave-larga' npm start
```

Abre `http://localhost:3000/pantalla` y `http://localhost:3000/control`.

| Variable | Para qué sirve | Por defecto |
|---|---|---|
| `CONTROL_PASSWORD` | Contraseña de `/control`. | Si falta, el servidor inventa una en cada arranque y la imprime en la consola. |
| `PORT` | Puerto. | `3000` |
| `HOST` | Interfaz donde escucha. | `0.0.0.0` |
| `DATA_DIR` | Carpeta donde se guarda `state.json`. | `./data` |
| `SESSION_SECRET` | Firma de la cookie de sesión. | Se deriva de la contraseña. |
| `TRUST_PROXY` | Pon `1` detrás de un proxy con HTTPS para que la cookie salga como `Secure`. | apagado |

Todo el estado (participantes, puntos, itinerario, juegos, premios) se guarda en `data/state.json` y sobrevive a un reinicio. Para empezar de cero, borra ese archivo con el servidor apagado.

## Antes del evento

La primera vez, el servidor arranca con datos de ejemplo y `/control` muestra un aviso ámbar y `/pantalla` dice «datos de ejemplo» abajo. Reemplázalos en la pestaña **Datos**:

1. **Contador**: nombre del evento y hora de inicio.
2. **Datos > Participantes**: pega los nombres, uno por línea.
3. **Datos > Itinerario**: horas y actividades.
4. **Datos > Juegos**: nombre, modo (todos contra todos o por equipos), cuántos jugadores y cuántos puntos reparte.
5. **Premios Sistemas**: queda como "Por definir" hasta que cargues las categorías.

Abre `/pantalla` en el equipo del proyector y ponla a pantalla completa (F11). Si quieres música, pulsa una vez `sonido` en el pie de la pantalla (o la tecla `S`): el navegador no deja sonar nada sin un gesto, así que esa preferencia se guarda pero hay que volver a tocar tras recargar. Si el equipo tiene desactivadas las animaciones del sistema, las ruletas no giran y no hay transiciones entre escenas. Para forzarlas abre `/pantalla?motion=full`.

## Durante el evento

En `/control`, a la izquierda ves lo que ve la sala y cinco botones para cambiar la escena. Las teclas `1` a `5` hacen lo mismo.

**Sorteo** (pestaña Sorteo), en tres pasos:

1. *Sortear juego*: gira la ruleta del juego, al azar o uno elegido a mano.
2. *Sortear jugadores*: giran las ruletas de los jugadores, una por puesto. Si el juego es por equipos, salen agrupadas por equipo. Nadie se repite dentro de la misma partida.
3. Cuando las ruletas se detienen, marca el ganador (o el equipo ganador). Los puntos suman al leaderboard.

Se puede repetir el sorteo de jugadores mientras no haya ganador. *Deshacer* en la pestaña Leaderboard revierte el último movimiento de puntos, incluido un ganador de sorteo.

El azar sale del servidor (`crypto.randomInt`). Las pantallas solo animan el resultado que el servidor ya decidió.

**Sonido en sala** (panel de la izquierda): el botón «Música» permite o silencia la música de espera en todas las pantallas abiertas. No puede encenderla: cada `/pantalla` la activa con su propio botón.

## Cómo se ve

- Tipografía: Press Start 2P para lo que se juega (contador, títulos, puntos) y VT323 para lo que se lee. Van autoalojadas en `public/fonts`.
- El marco superior es un prompt de git: `main/chocoweb # <nombre del evento>`.
- El contador ocupa toda la escena con días, horas, minutos y segundos. Las cifras caen en pasos cuando cambian, y minutos, horas y días tienen un efecto más fuerte cada uno.
- Entre escenas hay una transición al azar (`polvo`, `escalera`, `lluvia`, `volcado`, `barras`, `consola`, `tubo`) que no repite la anterior. Para ensayar una abre `/pantalla?fx=consola`.
- El sonido es WebAudio sin archivos: música de espera de 76 BPM y efectos cortos. Baja mientras giran las ruletas.

## Estructura

```
server/        Express, WebSocket, sesión y reglas del sorteo
  draw.js      Elección de juego y jugadores (sin repetidos)
  store.js     Estado, comandos y persistencia
public/        Lo que se sirve al navegador, sin paso de build
  pantalla.html, js/screen.js, css/screen.css
  js/fx.js      Transiciones de pixeles entre escenas
  js/sound.js   Música y efectos 8-bit (WebAudio)
  fonts/        Press Start 2P y VT323
  control.html, control/assets/control.js, control/assets/control.css
test/          npm test
PRODUCT.md     Qué es el producto y para quién
.impeccable/   Brief y decisiones de diseño
```

## Pruebas

```bash
npm test
```

Cubren el sorteo (sin repetidos, equipos, presentes, reparto parejo), el flujo de ganador y deshacer, la autenticación y que lo que hace `/control` llegue a `/pantalla`.

## Seguridad

- `/control` y su socket exigen la cookie de sesión (HttpOnly, SameSite Lax, 12 horas). Un origen ajeno no puede abrir el socket de control.
- El login limita a 8 intentos cada 10 minutos por IP.
- El socket de `/pantalla` es de solo lectura: no acepta comandos.
- Si lo publicas en internet, ponlo detrás de HTTPS y define `TRUST_PROXY=1`.
