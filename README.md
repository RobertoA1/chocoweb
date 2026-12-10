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

Abre `/pantalla` en el equipo del proyector y ponla a pantalla completa (F11). Si quieres sonido, enciende `música` y `efectos` en el pie de la pantalla (teclas `M` y `E`; se pueden usar por separado o juntos): el navegador no deja sonar nada sin un gesto, así que la preferencia se guarda pero hay que volver a tocar tras recargar. Si el equipo tiene desactivadas las animaciones del sistema, las ruletas no giran y no hay transiciones entre escenas. Para forzarlas abre `/pantalla?motion=full`.

## Durante el evento

En `/control`, a la izquierda ves lo que ve la sala y cinco botones para cambiar la escena. Las teclas `1` a `5` hacen lo mismo.

**Sorteo** (pestaña Sorteo), en tres pasos:

1. *Sortear juego*: gira la ruleta del juego, al azar o uno elegido a mano.
2. *Sortear jugadores*: giran las ruletas de los jugadores, una por puesto. Si el juego es por equipos, salen agrupadas por equipo. Nadie se repite dentro de la misma partida.
3. Cuando las ruletas se detienen, marca el ganador (o el equipo ganador). Los puntos suman al leaderboard.

**Desempate**: con un 10 % de probabilidad (y solo si hay más presentes que puestos), un puesto del sorteo de jugadores queda empatado entre dos participantes. La ruleta de ese puesto se detiene a media fila, entre los dos nombres, con un `vs`. Cuando todas las ruletas se han detenido, `/pantalla` pasa a pantalla completa y juega un duelo pixel (vaqueros, samurái, tanques, magos, bolas de nieve o sumo, al azar) con la inicial de cada nombre sobre la cabeza de los luchadores. Hay un solo ganador: entra a la partida y el otro queda fuera. El duelo dura unos 12 a 13 segundos: cae el cartel `EMPATE`, entran los dos con sus nombres, el `VS` golpea, la cámara se acerca mientras un marco late, y el golpe que decide se congela un instante con una palabra grande (`¡BANG!`, `¡CORTE!`…). Luego la ruleta gira otra vez y se detiene en el ganador. Los botones de ganador de la partida se habilitan cuando termina todo.

En `/control > Sorteo`, «Reglas del sorteo > Desempates» apaga o enciende los desempates al azar, y «Probar un desempate» fuerza uno (con el duelo que elijas o al azar) al sortear jugadores. Para ensayar un duelo sin sortear abre `/pantalla?duel=vaqueros&win=a&a=Ana&b=Beto` (también `samurai`, `tanques`, `magos`, `nieve`, `sumo`; `win=a|b`).

Se puede repetir el sorteo de jugadores mientras no haya ganador. *Deshacer* en la pestaña Leaderboard revierte el último movimiento de puntos, incluido un ganador de sorteo.

El azar sale del servidor (`crypto.randomInt`). Las pantallas solo animan el resultado que el servidor ya decidió.

**Sonido en sala** (panel de la izquierda): «Música» y «Efectos» permiten o silencian cada canal en todas las pantallas abiertas. No pueden encenderlos: cada `/pantalla` los activa con sus propios botones.

## Cómo se ve

- Tipografía: Press Start 2P para lo que se juega (contador, títulos, puntos) y VT323 para lo que se lee. Van autoalojadas en `public/fonts`.
- El marco superior es un prompt de git: `main/chocoweb # <nombre del evento>`.
- El contador ocupa toda la escena con días, horas, minutos y segundos. Las cifras caen en pasos cuando cambian, y minutos, horas y días tienen un efecto más fuerte cada uno.
- Entre escenas hay una transición al azar (`polvo`, `escalera`, `lluvia`, `volcado`, `barras`, `consola`, `tubo`) que no repite la anterior. Para ensayar una abre `/pantalla?fx=consola`.
- El sonido es WebAudio sin archivos y tiene dos canales que se encienden por separado. **Música**: espera tranquila de 76 BPM, que baja mientras giran las ruletas. En la escena **Sorteo** suena música alegre de fiesta (132 BPM, do mayor, estilo juego de mesa de consola), que se calla durante un duelo, porque cada duelo trae su propia música dramática (vaqueros con guitarra y silbido, samurái con koto y taiko, tanques con marcha militar, magos con arpa y coro, bolas de nieve con cascabeles y campanas, sumo con taikos). Prioridad: cuenta final > fiesta > calma. **Efectos**: transiciones, cambios del contador, ruletas (un clic por cada fila que pasa, que sube de tono al frenar), mascota, duelos y el tictac de los segundos.
- **Cuenta final**: cuando faltan 5 minutos o menos para la hora de inicio, la música pasa a ser tensa y rápida (de 128 a 172 BPM) y cada segundo suena como efecto. Al llegar a cero suena una fanfarria y vuelve la calma. Para ensayarlo en `/control` pon la hora de inicio unos 5 minutos hacia adelante.
- **Mascota**: una criatura pixel naranja cruza el pie de la pantalla de vez en cuando (más seguido y corriendo en la cuenta final). A veces lleva gorro de Navidad. No sale con movimiento reducido. Para verla enseguida abre `/pantalla?mascot=now`.
- **Navidad**: nieve y una guirnalda de luces pixel en el borde de arriba, gorro en la mascota y regalos que caen. Se apaga con «Navidad» en `/control > Ambiente` (o `?noel=0`).
- **Sorpresas**: mientras corre el contador pasa algo al azar cada 35 a 75 segundos: una letra se suelta y se rompe, un dígito explota y se rearma, el contador se descompone, cae un regalo, nieva fuerte, o la mascota de Codex (una nube con `>_`) le pega a la de Claude. «Sorpresas» en `/control > Ambiente` las apaga junto con las mascotas. Para ensayar una abre `/pantalla?gag=letra` (también `explota`, `glitch`, `pelea`, `regalo`, `ventisca`).

## Estructura

```
server/        Express, WebSocket, sesión y reglas del sorteo
  draw.js      Elección de juego y jugadores (sin repetidos) y desempate
  store.js     Estado, comandos y persistencia
public/        Lo que se sirve al navegador, sin paso de build
  pantalla.html, js/screen.js, css/screen.css, css/duel.css
  js/fx.js      Transiciones de pixeles entre escenas
  js/sound.js   Música y efectos 8-bit (WebAudio)
  js/score.js   Partituras (calma, tensa, fiesta): qué suena en cada paso (se prueba con npm test)
  js/mascot.js  Las mascotas (Claude y Codex) y la pelea
  js/sprites.js Los dibujos pixel en ASCII
  js/events.js  Sucesos al azar del contador
  js/noel.js    Nieve y guirnalda
  js/duels.js   Los seis duelos de desempate (guiones animados)
  js/duel-art.js Luchadores y objetos de los duelos, en ASCII
  js/duel-score.js La música dramática de cada duelo (datos puros, se prueba con npm test)
  js/reel.js    La ruleta (con puesto empatado y segundo giro)
  js/particles.js Chispas y confeti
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

Cubren el sorteo (sin repetidos, equipos, presentes, reparto parejo, desempates), el flujo de ganador y deshacer, la autenticación, que lo que hace `/control` llegue a `/pantalla`, los ajustes de sonido y las partituras (cuenta final, fiesta y las seis de los duelos), el arte de los duelos y su duración.

## Seguridad

- `/control` y su socket exigen la cookie de sesión (HttpOnly, SameSite Lax, 12 horas). Un origen ajeno no puede abrir el socket de control.
- El login limita a 8 intentos cada 10 minutos por IP.
- El socket de `/pantalla` es de solo lectura: no acepta comandos.
- Si lo publicas en internet, ponlo detrás de HTTPS y define `TRUST_PROXY=1`.
