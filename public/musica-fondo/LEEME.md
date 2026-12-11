# Música de fondo

Deja aquí las canciones que sonarán mientras se juega (mp3, ogg, m4a, wav, opus o flac).

- Cuando una actividad empieza a jugarse y no suena nada, el servidor elige una canción al azar de esta carpeta.
  Desde ahí la música sigue sola: al terminar una canción entra otra al azar, sin repetir la anterior, con un
  fundido de 2 segundos. Solo «Detener» en `/control > Música` la apaga; al terminar una actividad solo baja de volumen.
- El servidor lee cuánto dura cada archivo de sus cabeceras. Si no puede (un archivo dañado, un webm), esa canción
  da vueltas y no pasa sola a la siguiente.
- Basta con copiar o borrar archivos: no hay que reiniciar. Cada `/pantalla` abierta se pone al día sola:
  baja las nuevas y borra de su memoria las que quitaste. La cola que ya está sonando no cambia hasta que se
  arranque otra.
- El repositorio no trae ninguna canción. Pon solo música que tengas derecho a usar en el evento.
- En Vercel las canciones se despliegan con el repositorio, así que tienen que estar en esta carpeta al subir
  los cambios. Con unos 100 MB en total basta.
