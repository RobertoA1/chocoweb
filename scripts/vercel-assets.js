import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { listTracks } from '../server/music.js';

const assets = new URL('../public/', import.meta.url);
const output = new URL('../vercel-public/', import.meta.url);
mkdirSync(output, { recursive: true });
for (const name of ['css', 'js', 'fonts']) {
  cpSync(new URL(name, assets), new URL(name, output), { recursive: true });
}

// Canciones de fondo: las sirve el CDN y la lista se escribe aquí, porque la función no atiende esa ruta.
// La versión de cada archivo es su contenido, no su fecha, para que un despliegue nuevo no obligue a bajar todo otra vez.
const music = new URL('musica-fondo/', assets);
const musicOut = new URL('musica-fondo/', output);
mkdirSync(musicOut, { recursive: true });
const tracks = listTracks(fileURLToPath(music), { hash: true });
for (const { name } of tracks) cpSync(new URL(name, music), new URL(name, musicOut));
writeFileSync(new URL('lista.json', musicOut), JSON.stringify({ tracks }));
