# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Servidor Node propio (Express + WebSocket), sin build, con el estado guardado en un archivo JSON local. HTML, CSS y JavaScript de módulos en el navegador. Elegido por el usuario. Se ejecuta con `npm start` en una laptop o un VPS.

## Users

- **Operador** (una o dos personas del equipo organizador). Está en `/control`, con laptop o celular, durante el evento. Dirige lo que sale en la sala: itinerario, cuenta regresiva, sorteos, puntajes, premios. Necesita un panel que entienda de un vistazo, con acciones que no se puedan hacer por error frente al público.
- **Asistentes** de la Chocolatada de Sistemas (estudiantes y docentes). Ven `/pantalla` en un proyector o TV grande, en una sala a media luz, a varios metros de distancia. No tocan nada. Algunos de ellos son quienes salen sorteados para jugar.

## Product Purpose

Chocoweb conduce un evento de un solo día: itinerario, desarrollo y cierre. `/control` es un control remoto y `/pantalla` es el visor público. Todo lo que el operador hace en `/control` se refleja en `/pantalla` en vivo, sin recargar.

Éxito: el operador conduce el evento entero desde `/control` sin tocar `/pantalla`, y la sala entiende qué pasa en cada momento sin que nadie lo explique.

## Positioning

Es una herramienta a medida para un evento de Sistemas, hecha en código y con aspecto de código. No es un sistema de eventos genérico. Su mecanismo propio es el sorteo en dos pasos con ruleta tipo tragamonedas: primero sale el juego y después los jugadores, sin repetir jugadores dentro de una misma partida.

## Operating Context

- Un solo evento, un solo día. Los datos (participantes, itinerario, juegos, puntajes) se editan desde `/control` y se guardan en el servidor.
- `/pantalla` es pública y de solo lectura. `/control` exige iniciar sesión con una contraseña compartida definida por variable de entorno.
- Sala con proyector o TV, luz tenue, lectura a distancia.
- Juegos aleatorios: pueden ser todos contra todos o por equipos, cada uno con una cantidad fija de jugadores. Los equipos se arman al azar en cada juego, no hay equipos fijos.

## Capabilities and Constraints

Confirmado:
- `/control` permite: ver el itinerario, ver el contador hasta el inicio del evento, sortear personas al azar para un juego, ver el leaderboard en vivo y mostrar los "Premios Sistemas".
- Sorteo: la ruleta del juego sale primero y la de jugadores después. Las ruletas giran solo de arriba hacia abajo, como una tragamonedas. Un jugador no puede repetirse dentro de la misma partida.
- Leaderboard individual. En un juego por equipos, el operador marca el equipo ganador y cada integrante suma. En todos contra todos suma quien gana.
- Interfaz en español.

Sin definir (no inventar):
- Contenido y mecánica de los "Premios Sistemas". Se deja un espacio preparado hasta que el usuario lo defina.
- Fecha y hora reales del inicio, itinerario real, lista real de participantes y catálogo real de juegos. Hay datos de ejemplo, marcados como de ejemplo, que se reemplazan desde `/control`.
- Si quien ya jugó puede salir en otros juegos. Por defecto sí puede, con una opción para excluirlo.

## Brand Commitments

Nombre: Chocoweb. Estética pedida por el usuario: colores principalmente oscuros, alto contraste, texto preferiblemente blanco, estilo minimalista que se sienta como "programación". En una segunda ronda pidió además tipografía pixel (mezcla de juego retro y consola), transiciones de pixeles o tipo hacker entre escenas, un marco superior tipo git (`main/chocoweb`) y sonido 8-bit tranquilo, apagado por defecto. En una tercera ronda pidió música más rápida y tensa con los segundos sonando cuando faltan 5 minutos o menos, una mascota pixel con la figura de Claude que pase de vez en cuando, y música y efectos como controles separados.

## Evidence on Hand

No hay logo, marca, fotos ni datos reales del evento. Los nombres, horarios y juegos que aparezcan son de ejemplo y deben señalarse como tales.

## Product Principles

1. `/pantalla` nunca decide nada. Muestra el estado que fija `/control`.
2. Cada acción del operador tiene un efecto visible y reversible en la sala. Nada se dispara por accidente.
3. Se lee a distancia: pocas cosas a la vez, tamaño grande, contraste máximo.
4. El sorteo es el momento del evento. Es justo (sin repetidos, aleatoriedad real en el servidor) y se ve justo.
5. Si el operador se equivoca, deshace. Si la conexión se cae, `/pantalla` se reconecta sola y vuelve al estado actual.

## Accessibility & Inclusion

Contraste mínimo 4.5:1 en texto de lectura y 7:1 en lo que se proyecta. Respetar `prefers-reduced-motion` en `/control`. En `/pantalla` el giro de las ruletas es el contenido del evento, y con movimiento reducido pasa a una revelación sin giro; las transiciones entre escenas y los efectos de cambio del contador se reemplazan por un cambio simple. El sonido nunca arranca solo: música y efectos son dos canales y cada pantalla los activa por separado con sus botones (teclas `M` y `E`); `/control` puede silenciar cada uno para toda la sala. La mascota tampoco aparece con movimiento reducido.
