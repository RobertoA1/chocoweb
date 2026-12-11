# Chocoweb

Control remoto y pantalla en vivo para un evento de un solo día.

- `/pantalla` es pública. Se abre en el proyector o la TV y solo muestra.
- `/control` pide contraseña. Desde ahí se maneja todo lo que sale en `/pantalla`, en vivo y sin recargar.
- `/jugador` muestra el saldo después de ingresar con Google mediante un correo institucional.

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
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Credenciales del cliente OAuth **Aplicación web** para `/jugador`. | Acceso de jugador desactivado. |
| `PUBLIC_URL` | Dirección HTTPS pública, compartida con los jugadores. | `http://localhost:<PORT>` para ensayo local. |
| `GOOGLE_REDIRECT_URI` | URL de retorno registrada en Google si se necesita especificar. | `/jugador/google/retorno` en `PUBLIC_URL`. |

`npm start` y `npm run dev` leen también el archivo `.env` de la raíz (copia [`.env.example`](.env.example) y rellénalo; Git lo ignora). Una variable que ya venga del entorno, por ejemplo la de la línea de arriba, gana sobre el archivo, y una `NOMBRE=` en blanco cuenta como sin definir. Al arrancar, la consola dice qué nombres cargó, nunca sus valores. Las pruebas no lo leen. En Vercel no se usa: allí mandan las variables del proyecto. Las de Supabase (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`) solo importan en Vercel y en el script de importación; el servidor local guarda en `data/state.json`.

En local, el estado se guarda en `data/state.json` y el servidor sincroniza el proyector por WebSocket. Usa el [script de limpieza](#limpiar-y-restaurar-datos-de-prueba) para empezar de cero con respaldo.

## Desplegar en Supabase y Vercel

Vercel sirve `/pantalla`, `/control` y `/jugador` desde el mismo dominio. La raíz `/` abre `/pantalla`. Supabase guarda los datos del evento en PostgreSQL y las fotos de los premios en un bucket privado. La pantalla y el panel consultan el estado compartido por HTTP. El servidor sigue marcando el inicio de los sorteos y el paso al Top 5.

1. **Supabase.** Crea un proyecto con **Data API** habilitada. Abre **SQL Editor > New query**, pega el contenido de la [migración SQL](supabase/migrations/20261211000000_chocoweb.sql) y pulsa **Run**. Copia la URL del proyecto y crea una clave secreta de servidor en **Settings > API Keys**.
2. **Importación opcional.** Si quieres publicar el catálogo y los resultados que ya tienes en local, pon `SUPABASE_URL` y `SUPABASE_SECRET_KEY` en tu `.env` local y ejecuta el comando siguiente antes de abrir el sitio publicado por primera vez. Importa el estado y sus fotos, si las tiene. Usa el archivo limpio actual para evitar cargar participantes de un ensayo. Si omites el paso, la primera visita que consulta el estado inicializa el catálogo y los 37 premios de base, con la lista de participantes vacía.

   ```powershell
   node scripts/supabase.js importar
   ```

   Puedes añadir la ruta de otro `state.json` al final del comando. El script solo importa en un proyecto que aún no tiene un evento.
3. **GitHub y Vercel.** Sube el código a GitHub e importa el repositorio con **Add New > Project** en Vercel. Deja la raíz del repositorio y la configuración de [`vercel.json`](vercel.json). Añade las variables en el entorno **Production**.

   | Variable | Valor |
   |---|---|
   | `SUPABASE_URL` | URL del proyecto, como `https://tu-proyecto.supabase.co`. |
   | `SUPABASE_SECRET_KEY` | Clave de Supabase que empieza por `sb_secret_`. Si usas la clave heredada `service_role`, guárdala como `SUPABASE_SERVICE_ROLE_KEY`. |
   | `CONTROL_PASSWORD` | Contraseña nueva de `/control`. |
   | `SESSION_SECRET` | Cadena aleatoria para firmar sesiones. Puedes generarla con el comando de abajo. |
   | `PUBLIC_URL` | Dirección HTTPS de producción, como `https://chocoweb-eta.vercel.app`. |
   | `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` | Credenciales del cliente OAuth web. Activa el inicio de sesión en `/jugador`. |
   | `GOOGLE_REDIRECT_URI` | Opcional. Por defecto se toma `/jugador/google/retorno` de `PUBLIC_URL`. |

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Los valores de ejemplo están en [`.env.example`](.env.example). Guarda las claves reales en Vercel y en tu `.env` local, que Git ignora.
4. **Google.** Abre **Google Auth Platform > Clients** y edita el cliente **Aplicación web**. En **URI de redireccionamiento autorizados**, añade `https://chocoweb-eta.vercel.app/jugador/google/retorno` con tu dominio de producción. Si rellenas **Orígenes de JavaScript autorizados**, usa solo el origen `https://chocoweb-eta.vercel.app`. Chocoweb usa el retorno de Google solo para `/jugador`. En **Audience**, permite las cuentas del evento. **Internal** solo está disponible para un proyecto de la organización de Google Workspace. Si usas **External** en modo de prueba, agrega las cuentas de prueba. Chocoweb verifica que el correo pertenezca a `@unitru.edu.pe`. Guarda las credenciales en Vercel y vuelve a desplegar si cambiaste alguna variable. [Google OAuth para aplicaciones web](https://developers.google.com/identity/protocols/oauth2/web-server)
5. **Prueba desde dos equipos.** Abre `/pantalla` en el proyector, inicia sesión en `/control` y cambia de escena. Abre `/jugador` desde un móvil e ingresa con Google. El enlace que comparte `/control` usa la dirección del sitio desde el que lo abriste.

El formulario de `/control` envía la contraseña a `POST /control/login`. El servidor responde con `303` para que el navegador vuelva a abrir `/control` por `GET`, tanto si la contraseña es correcta como si debe mostrar un aviso.

Si `/healthz` devuelve `503`, abre **Logs** en el proyecto de Vercel y busca el error de Supabase de esa petición. Un `401` o `403` pide revisar que la clave secreta de **Production** pertenezca al mismo proyecto que `SUPABASE_URL`. Si aparece `PGRST202` o `PGRST205`, confirma que la Data API está habilitada y ejecuta la migración SQL en ese proyecto. Si hay un error de conexión, comprueba la URL y que el proyecto de Supabase esté activo. Cuando `/healthz` responda `{"ok":true,...}`, prueba el formulario de control. [Códigos de la API de Supabase](https://supabase.com/docs/guides/api/rest/postgrest-error-codes)

Si los logs muestran `401 (42501)`, copia la clave **Secret** (`sb_secret_…`) de **Supabase → Project Settings → API Keys** en `SUPABASE_SECRET_KEY` de **Vercel → Production**. Vuelve a desplegar para aplicar el cambio. En el SQL Editor puedes ejecutar [la comprobación de permisos](supabase/verificar-permisos.sql). Si faltan permisos u objetos, vuelve a ejecutar la [migración](supabase/migrations/20261211000000_chocoweb.sql) en ese proyecto. El servidor prepara el estado inicial en una base vacía y guarda los perfiles en `chocoweb_state`.

La página de `/jugador` muestra el botón **Iniciar sesión con Google** con la indicación «Entra con tu correo institucional» debajo. Puedes abrir el acceso con Google mientras se recupera la conexión con los datos del evento. Para cargar el perfil y el saldo, Supabase tiene que estar disponible. Google no crea participantes: solo entra quien ya está en la lista inicial (ver «Antes del evento»).

[Importar un repositorio a Vercel](https://vercel.com/docs/git/vercel-for-github) · [Claves de API en Supabase](https://supabase.com/docs/guides/api/api-keys)

## Antes del evento

Una instalación nueva conserva el catálogo inicial y arranca sin participantes, fecha ni itinerario. Configura el evento desde el panel:

1. **Contador**: nombre del evento y hora de inicio.
2. **Datos > Participantes**: pega la lista inicial, una persona por línea con su correo `@unitru.edu.pe` (`Ana Pérez Ríos, aperez@unitru.edu.pe`; el orden y el separador dan igual, el correo es lo que ancla la línea). Todos los de la lista participan, entren o no a `/jugador`. Si una línea falla (sin correo, correo de otro dominio, sin nombre), no entra ninguna y el aviso dice cuál. Cargar otra lista no borra a nadie: quien repite su correo conserva sus puntos y solo cambia de nombre. Aquí también marcas las ausencias.
3. **Datos > Itinerario**: horas, bloques y la actividad vinculada (o «por sortear»).
4. **Datos > Actividades**: nombre, tipo, instrucciones, participación abierta o por sorteo, formato individual o por equipos y cantidad de jugadores.
5. **Premios Sistemas**: elige una categoría y carga una foto para cada finalista en la parte superior. Guarda una categoría nueva antes de subir sus fotos.
6. **Música de fondo**: copia las canciones en `public/musica-fondo/` (mp3, ogg, m4a, wav, opus o flac). El repositorio no trae ninguna; pon solo música que puedas usar en el evento. Abre `/pantalla` con unos minutos de margen: cada pantalla baja todas las canciones una vez y las guarda en el navegador (el pie muestra `canciones 3/8` mientras avanza). Después una recarga ya no las pide.

Abre `/pantalla` en el equipo del proyector y ponla a pantalla completa (F11). Si quieres sonido, enciende `música` y `efectos` en el pie de la pantalla (teclas `M` y `E`; se pueden usar por separado o juntos): el navegador no deja sonar nada sin un gesto, así que la preferencia se guarda pero hay que volver a tocar tras recargar. Si el equipo tiene desactivadas las animaciones del sistema, las ruletas no giran y no hay transiciones entre escenas. Para forzarlas abre `/pantalla?motion=full`.

## Durante el evento

En `/control`, a la izquierda ves lo que ve la sala y cinco botones para cambiar la escena. Las teclas `1` a `5` hacen lo mismo.

**Itinerario** (pestaña Itinerario): el bloque actual se mueve a mano con **Anterior**, **Siguiente** o **Marcar ahora**. La sala ve la fecha, los bloques pasados tachados, el bloque actual invertido con la placa `ahora`, el siguiente, la cuenta hasta ese siguiente bloque y una barra de progreso. Cada bloque puede llevar una actividad vinculada o quedar como `por sortear`. **Iniciar actividad** abre la pestaña Sorteo con esa actividad ya elegida (o con «Al azar» si el bloque está por sortear); el operador decide cuándo sortearla.

**Actividades** (pestaña Actividades): prepara el sorteo en privado; la sala no cambia hasta que confirmes **Mostrar en pantalla > Actividades / Sorteo**. Para una actividad por sorteo, la pantalla recorre un carrusel horizontal y centra la actividad que ya eligió el servidor; después giran hacia abajo las ruletas de jugadores. Si es por equipos, salen agrupados; nadie se repite dentro de la partida. Para una actividad abierta no hay ruleta de personas: pulsa **Publicar actividad** cuando quieras mostrar sus instrucciones.

Al terminar, registra los puestos y pulsa **Terminar actividad y dar puntos**. El primer puesto suma 100 puntos, el segundo 50 y el tercero 25. Desde el cuarto puesto se suman 0 puntos. En equipos, cada integrante recibe el puntaje íntegro del puesto. En la victoria y el resumen cada integrante aparece por nombre con su puntaje. Después ambas pantallas pasan al Top 5 individual. **Deshacer cierre** restaura los puntos, las marcas de quién ya jugó, la fase anterior y la liquidación de apuestas de esa partida.

Una vez que paran las ruletas, cada cupo tiene **Volver a sortear**. Solo ese cupo cambia y se respetan las reglas de repetición. Al confirmar el reparto, la arena sigue la actividad por defecto o admite el estilo explícito del selector.

**Leaderboard**: la pestaña permite buscar participantes, consultar su historial, ajustar puntos con un motivo y deshacer movimientos o un cierre completo. El operador elige cuántas posiciones aparecen al abrir esta escena manualmente. Tras cada partida se muestran las cinco primeras personas.

**Desempate**: con un 10 % de probabilidad (y solo si hay más presentes que puestos), un puesto del sorteo de jugadores queda empatado entre dos participantes. La ruleta de ese puesto se detiene a media fila, entre los dos nombres, con un `vs`. Cuando todas las ruletas se han detenido, `/pantalla` pasa a pantalla completa y juega un duelo pixel (vaqueros, samurái, tanques, magos, bolas de nieve o sumo, al azar) con la inicial de cada nombre sobre la cabeza de los luchadores. Hay un solo ganador: entra a la partida y el otro queda fuera. El duelo dura unos 12 a 13 segundos: cae el cartel `EMPATE`, entran los dos con sus nombres, el `VS` golpea, la cámara se acerca mientras un marco late, y el golpe que decide se congela un instante con una palabra grande (`¡BANG!`, `¡CORTE!`…). Luego la ruleta gira otra vez y se detiene en el ganador. Los botones de ganador de la partida se habilitan cuando termina todo.

Las actividades pueden salir más de una vez: haberla jugado no la saca del sorteo al azar. En `/control > Sorteo`, «Reglas del sorteo > Al azar, no repetir la actividad inmediata anterior» (apagada por defecto) evita solo que salga dos veces seguidas la última que se transmitió, también al pulsar «Sortear otra»; elegir una a mano siempre se puede. «Desempates» apaga o enciende los desempates al azar, y «Probar un desempate» fuerza uno (con el duelo que elijas o al azar) al sortear jugadores. Para ensayar un duelo sin sortear abre `/pantalla?duel=vaqueros&win=a&a=Ana&b=Beto` (también `samurai`, `tanques`, `magos`, `nieve`, `sumo`; `win=a|b`).

Se puede volver a sortear jugadores mientras la actividad no esté cerrada. *Deshacer* revierte el último movimiento o todo el cierre asociado; el historial conserva las correcciones.

El azar sale del servidor (`crypto.randomInt`). Las pantallas solo animan el resultado que el servidor ya decidió.

**Sonido en sala** (panel de la izquierda): «Música» y «Efectos» permiten o silencian cada canal en todas las pantallas abiertas. No pueden encenderlos: cada `/pantalla` los activa con sus propios botones.

**Música de fondo** (pestaña Música): cuando una actividad empieza a jugarse (al confirmar a los participantes o al publicar una actividad abierta) y no suena nada, el servidor elige una canción al azar de `public/musica-fondo/`, sin empezar por la que sonó antes, y suena en todas las pantallas en el mismo punto. Desde ahí la música sigue sola: cuando una canción llega a su final entra otra al azar, sin repetir la anterior, con un fundido de 2 segundos (una sale mientras la otra entra). El servidor lee cuánto dura cada archivo de sus cabeceras (mp3, ogg, opus, m4a, wav, flac y aac); una canción cuya duración no se puede leer da vueltas y no avanza sola. La pestaña muestra «Siguiente: nombre · en 1:12». Al cerrar, cancelar o sortear otra actividad la música no se detiene: baja despacio al 25 % de su volumen y vuelve a su nivel cuando empieza la siguiente actividad. Solo «Detener» la apaga. Desde la pestaña puedes pausar y reanudar, detener, pasar a la siguiente, fijar el volumen (0 a 100 %), subir o bajar el nivel a mano, mover la canción con una barra que avanza sola o escribiendo el tiempo exacto (`1:30`), cambiar la velocidad (0,5× a 2×) o elegir una canción de la lista (desde ahí sigue al azar). Mientras haya una canción, sonando o en pausa, la música 8-bit de la sala espera; los efectos siguen. La canción usa el canal «Música»: si está apagado o en silencio, no suena. Si agregas o quitas archivos de la carpeta no hace falta reiniciar: la cola que ya está sonando no cambia, la siguiente que arranques usa la lista nueva, y cada `/pantalla` abierta se pone al día sola en un par de minutos (baja las nuevas y borra de su memoria las que quitaste). En Vercel las canciones se despliegan con el repositorio, así que cambiarlas pide subir los cambios; con unos 100 MB en total basta.

**Premios Sistemas**: al seleccionar una carta se muestran las dos fotos con sus nombres debajo, en orden aleatorio y sin indicar los puestos. Pulsa **Revelar en pantalla**, arriba de las categorías, para iniciar el redoble sincronizado y mostrar la foto y el nombre del ganador. Las categorías, ganadores y segundos puestos se editan en el formulario de abajo.

**Color de la pantalla** (panel de la izquierda): «Auto» sigue la hora, «Tarde» y «Noche» fijan el color de toda la sala, y las dos horas («Empieza a oscurecer» y «Ya es de noche») marcan entre qué momentos pasa de uno a otro (17:30 y 19:30 por defecto, en la zona horaria del evento). Solo se ve con «Navidad» encendida.

## Acceso de Google en local

1. En Google Cloud, crea o elige un proyecto y configura **Google Auth Platform**. En **Clients**, crea un cliente OAuth de tipo **Aplicación web**.
2. En **URI de redireccionamiento autorizados**, registra `http://localhost:3000/jugador/google/retorno`. Usa el mismo host y puerto al abrir el sitio.
3. Pon las variables en tu `.env` (o en la terminal) y arranca el servidor:

   ```
   GOOGLE_CLIENT_ID=tu-id-de-cliente
   GOOGLE_CLIENT_SECRET=tu-secreto-de-cliente
   GOOGLE_REDIRECT_URI=http://localhost:3000/jugador/google/retorno
   ```

   Al arrancar, el servidor imprime la dirección de retorno que le manda a Google y de qué variable sale (`[chocoweb] Google    retorno ...`). Esa línea debe estar copiada tal cual en **URI de redireccionamiento autorizados**: mismo `http` o `https`, mismo host (`localhost` no es `127.0.0.1`), mismo puerto y la ruta `/jugador/google/retorno` sin barra final. Si Google responde `Error 400: redirect_uri_mismatch`, la causa es que esa línea y la lista de Google no coinciden.

   Si en el `.env` hay un `PUBLIC_URL` de producción (o el de ejemplo, `tu-proyecto.vercel.app`) y no pones `GOOGLE_REDIRECT_URI`, la dirección sale de `PUBLIC_URL` y Google te devolvería al sitio publicado en vez de a tu computadora. Para ensayar en local, define `GOOGLE_REDIRECT_URI` con `localhost` o comenta `PUBLIC_URL`.

4. Abre `http://localhost:3000/jugador` e inicia sesión con una cuenta `@unitru.edu.pe`. En el primer ingreso el jugador escribe sus nombres y apellidos. El perfil queda vinculado al identificador de Google y conserva el nombre entre sesiones.

Este ensayo corre en la misma computadora, sin desplegar la aplicación. Para compartir el enlace con otros dispositivos, usa una URL HTTPS accesible desde ellos, configura `PUBLIC_URL` y registra su ruta `/jugador/google/retorno` en Google. La audiencia del cliente y las políticas de Google Workspace deben permitir las cuentas institucionales del evento.

## Saldo y apuestas

`/jugador` busca a quien inició sesión por su correo en la lista de participantes y muestra su nombre, su saldo y el enlace **Apuestas de actividades**. Si el correo no está en la lista, avisa que hay que pedir que lo agreguen. En esa vista puedes apostar cuando hay una ronda abierta. Si no la hay, aparece un aviso y puedes consultar tus apuestas anteriores. Cada persona empieza con 1.000 puntos y puede hacer una apuesta por ronda. Después de confirmar a los participantes o publicar una actividad abierta, usa **Abrir apuestas** desde `/control`. Al cerrar la actividad se devuelve la apuesta a quienes acertaron y se distribuye el pozo de los perdedores en proporción al monto apostado. Cancelar la apuesta devuelve los puntos.

## Limpiar y restaurar datos de prueba

Con el servidor apagado, `node scripts/datos-locales.js limpiar` crea un respaldo completo de `state.json` en `DATA_DIR/respaldos`. Después retira participantes, puntajes, rondas e itinerario y deja el contador sin fecha. Conserva el catálogo de actividades, los premios y las fotos guardadas. `node scripts/datos-locales.js restaurar estado-….json` repone el estado de un respaldo por su nombre. Las fotos se guardan en `DATA_DIR/premios-img` y la limpieza las conserva.

## Cómo se ve

- Tipografía: Press Start 2P para lo que se juega (contador, títulos, puntos) y VT323 para lo que se lee. Van autoalojadas en `public/fonts`.
- El marco superior es un prompt de git: `main/chocoweb # <nombre del evento>`.
- En el sorteo, las tarjetas avanzan en horizontal y usan un color por tipo de actividad. El leaderboard destaca los tres primeros con retratos y trofeos pixel.
- El contador ocupa toda la escena con días, horas, minutos y segundos. Las cifras caen en pasos cuando cambian, y minutos, horas y días tienen un efecto más fuerte cada uno.
- Entre escenas hay una transición al azar (`polvo`, `escalera`, `lluvia`, `volcado`, `barras`, `consola`, `tubo` y `dvd`) que no repite la anterior. Para ensayar una abre `/pantalla?fx=consola`.
- **`dvd`**: Burpy, la babosa de fuego de Bajoterra (naranja, con antenas, ojos grandes y brillantes y una llama en la barriga), rebota por la pantalla como el logo de un reproductor. Cambia de color en cada pared y el contador de rebotes sube en hexadecimal. Termina siempre en una esquina (el recorrido se calcula para que llegue, nunca es suerte), suena un jingle de logro de 8 bits, aparece «LOGRO DESBLOQUEADO» y recién ahí cambia la escena. Dura entre 7 y 8 segundos, por eso es rara (pesa 0,6 frente a 1 de las otras), no se sortea cuando la escena que viene es el **Sorteo** y no corre en la vista previa de `/control`. Para verla abre `/pantalla?fx=dvd` y cambia de escena.
- El sonido es WebAudio sin archivos y tiene dos canales que se encienden por separado. **Música**: espera tranquila de 76 BPM, que baja mientras giran las ruletas. En la escena **Sorteo** suena música alegre de fiesta (132 BPM, do mayor, estilo juego de mesa de consola), que se calla durante un duelo, porque cada duelo trae su propia música dramática (vaqueros con guitarra y silbido, samurái con koto y taiko, tanques con marcha militar, magos con arpa y coro, bolas de nieve con cascabeles y campanas, sumo con taikos). Prioridad: cuenta final > fiesta > calma. **Efectos**: transiciones, cambios del contador, ruletas (un clic por cada fila que pasa, que sube de tono al frenar), mascota, duelos y el tictac de los segundos.
- **Canción de fondo**: archivos de `public/musica-fondo/`, no síntesis. Pasa por el mismo circuito que lo demás (el canal «Música», el silencio de la sala y el límite de volumen). Su volumen es el que fija el operador; baja casi a la mitad mientras giran las ruletas, se calla en un duelo y baja sola, despacio (unos 9 segundos), al terminar una actividad. Cada pantalla usa dos canales de audio para el fundido de 2 segundos entre canciones. No suena en la vista previa de `/control`.
- **Cuenta final**: cuando faltan 5 minutos o menos para la hora de inicio, la música pasa a ser tensa y rápida (de 128 a 172 BPM) y cada segundo suena como efecto. Al llegar a cero suena una fanfarria y vuelve la calma. Para ensayarlo en `/control` pon la hora de inicio unos 5 minutos hacia adelante.
- **Mascota**: una criatura pixel naranja cruza el pie de la pantalla de vez en cuando (más seguido y corriendo en la cuenta final). A veces lleva gorro de Navidad. No sale con movimiento reducido. Para verla enseguida abre `/pantalla?mascot=now`.
- **Navidad**: nieve y una guirnalda de luces pixel en el borde de arriba, gorro en la mascota y regalos que caen. Se apaga con «Navidad» en `/control > Ambiente` (o `?noel=0`).
- **Color navideño**: con la Navidad encendida el fondo deja de ser negro. De tarde es verde pino oscuro, porque la proyección compite con la luz y un tono claro se lava. Al caer la noche pasa poco a poco a un azul más claro y más vivo, que se ve en una sala a oscuras (a mitad de camino queda un azul petróleo). Con «Navidad» apagada vuelve el negro cacao. `/control` y el login no cambian. Para ensayarlo abre `/pantalla?theme=tarde`, `?theme=noche` o `?theme=0.5`.
- **Sorpresas**: mientras corre el contador pasa algo al azar cada 35 a 75 segundos. Cortas: una letra se suelta y se rompe (`letra`), un dígito explota y se rearma (`explota`), el contador se descompone (`glitch`), cae un regalo (`regalo`), nieva fuerte (`ventisca`) o la mascota de Codex (una nube con `>_`) le pega a la de Claude (`pelea`). Largas, con varios personajes (ver abajo): `copa`, `fuerzitas`, `zancudo`, `meet`, `thanos`, `clase` y `noel`. «Sorpresas» en `/control > Ambiente` las apaga junto con las mascotas. Para ensayar una abre `/pantalla?gag=<nombre>`.
- **Sucesos largos** (duran entre 10 y 22 segundos, solo en el contador, se cortan si cambia la escena y nunca se pisan con una mascota):
  - `copa`: aparece una copa dorada («MARCELINO DE ORO») y Claude la levanta con los dos brazos y se la lleva.
  - `fuerzitas`: Claude y Codex echan un pulso; uno se rompe el brazo (quién pierde se sortea en el navegador y no cuenta para nada), llega una ambulancia con la sirena y se lo lleva.
  - `zancudo`: un zancudo persigue a Claude por toda la pantalla hasta que este encuentra un matamoscas o un Raid y lo persigue de vuelta.
  - `meet`: Claude cruza la pantalla con un cartel «QUIERO MI MEET» y siete Claudes más lo siguen con el suyo.
  - `thanos`: un Claude morado baja del cielo con el guantelete; se come un hongo, crece, chasquea y la mitad de los Claudes se hace polvo. Los demás huyen y él los persigue.
  - `noel`: un Claude de Papá Noel cruza volando en trineo, con renos y otro trineo de regalos, y deja caer regalos. Solo sale con la Navidad encendida.
  - `clase`: una profesora Claude da clase; los alumnos sacan un cartel «COMEDOR» y se van del aula. Ella los mira irse y se va.

## Estructura

```
server/        Express, sesiones y reglas del sorteo
  draw.js      Elección de juego y jugadores (sin repetidos) y desempate
  roster.js    Lee la lista inicial de participantes (nombre y correo UNITRU por línea)
  music.js     Lee la carpeta public/musica-fondo/ (lista, versión y duración de cada canción)
  audio-duration.js  Lee la duración de un mp3, ogg, opus, m4a, wav, flac o aac de sus cabeceras
  env.js       Carga el archivo .env (npm start y los scripts)
  store.js     Estado, comandos y persistencia
  supabase.js  Estado compartido y fotos privadas en producción
api/           Función que atiende las rutas de Vercel
supabase/      Migración de PostgreSQL y Storage
public/        Lo que se sirve al navegador, sin paso de build
  pantalla.html, js/screen.js, css/screen.css, css/duel.css
  js/fx.js      Transiciones de pixeles entre escenas
  js/sound.js   Música y efectos 8-bit (WebAudio) y el circuito de la canción de fondo
  js/song.js    Cuentas de la canción de fondo (cola al azar, cuál suena y cuál sigue, fundido, volumen, tiempo, qué bajar o quitar); datos puros, se prueban con npm test
  js/song-library.js La copia de las canciones en el navegador (IndexedDB) y su puesta al día
  js/song-player.js  Pone a sonar la canción que dice el servidor y la mantiene en su punto
  musica-fondo/ Las canciones (las pones tú; ver LEEME.md)
  js/score.js   Partituras (calma, tensa, fiesta): qué suena en cada paso (se prueba con npm test)
  js/mascot.js  Las mascotas (Claude y Codex) y la pelea
  js/sprites.js Los dibujos pixel en ASCII
  js/events.js  Director de sucesos al azar del contador
  js/skits.js   Los siete sucesos largos (guiones)
  js/stagehand.js El tramoyista de cada suceso: actores, objetos, esperas y limpieza
  js/cast.js    Actores (Claude, Codex, profesora, Papá Noel) que caminan, saltan y llevan cosas
  js/skit-art.js Dibujos de los sucesos y de Burpy, en ASCII
  js/bounce.js  El rebote de Burpy: cuentas puras que garantizan la esquina
  js/noel.js    Nieve y guirnalda
  js/palette.js Colores navideños (pino de tarde, azul de noche): datos y cuentas puras, se prueban con npm test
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

Cubren la lista inicial de participantes, el acceso con Google por correo, la canción de fondo (la cola al azar y el paso de una canción a otra, el fundido, el volumen, la posición, la pausa, la velocidad, cuándo empieza y cuándo solo baja, la carpeta, su lista y la duración de cada archivo), la carga de `.env` y el sorteo (sin repetidos, equipos, presentes, reparto parejo y desempates), los borradores, el cierre por puestos, las reversiones, el itinerario, el Top 5, el reparto de apuestas y el acceso con Google mediante un proveedor simulado. También prueban la sincronización, los ajustes de sonido, las partituras, los duelos y sucesos, el rebote de Burpy y la paleta navideña. Dos instancias del servidor conectadas a un Supabase simulado ejercitan el cierre, las actualizaciones concurrentes y la publicación de fotos.

## Seguridad

- `/control` y sus comandos exigen la cookie de sesión (HttpOnly, SameSite Lax, 12 horas). El servidor verifica el origen en los comandos, por HTTP en Vercel y por WebSocket en local.
- El login limita a 8 intentos cada 10 minutos por IP.
- El socket de `/pantalla` es de solo lectura: no acepta comandos.
- Vercel pone el sitio detrás de HTTPS. Si usas un servidor propio con un proxy HTTPS, define `TRUST_PROXY=1`.
