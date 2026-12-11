// La carpeta public/musica-fondo/: de ahí sale la canción de cada actividad.
// Se lee cada vez que hace falta (elegir una, pedir la lista), así que agregar o quitar archivos no pide reiniciar.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SONG_EXTENSIONS } from '../public/js/song.js';

export const MUSIC_DIR = fileURLToPath(new URL('../public/musica-fondo/', import.meta.url));

// Cada canción: nombre de archivo, tamaño y una versión. El navegador baja de nuevo una canción solo si su versión cambia.
// La versión normal es tamaño + fecha de modificación; con `hash` es el contenido (para el despliegue, donde la fecha
// cambia en cada build aunque el archivo sea el mismo).
export function listTracks(dir = MUSIC_DIR, { hash = false } = {}) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.') && SONG_EXTENSIONS.includes(extname(entry.name).toLowerCase()))
    .map(({ name }) => {
      const path = join(dir, name);
      const { size, mtimeMs } = statSync(path);
      const version = hash
        ? createHash('sha1').update(readFileSync(path)).digest('hex').slice(0, 16)
        : `${size}-${Math.floor(mtimeMs / 1000)}`;
      return { name, bytes: size, version };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export const trackNames = (dir = MUSIC_DIR) => listTracks(dir).map((track) => track.name);
