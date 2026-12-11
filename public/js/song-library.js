// Las canciones de fondo en este navegador.
//
// /pantalla baja todas las canciones de la carpeta musica-fondo una sola vez y las guarda en IndexedDB, así que una
// recarga no las vuelve a pedir y la canción suena sin esperar la red. En cada arranque (y cada pocos minutos) compara
// su copia con lista.json: quita las canciones que ya no están y baja las nuevas o cambiadas (ver planSync en song.js).
// Se usa IndexedDB y no la Cache API porque esta última exige HTTPS, y la sala puede abrirse por http en la red local.

import { SONG_LIST, planSync, songUrl } from './song.js';

const DB_NAME = 'chocoweb-musica';
const TABLE = 'canciones';
const EVERY = 120_000; // cada cuánto se revisa la carpeta
const PARALLEL = 2;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(TABLE, { keyPath: 'name' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const wrap = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

export function createSongLibrary({ onChange } = {}) {
  let db = null;
  let listed = [];
  let have = new Set();
  let busy = false;
  let again = false;
  let timer = 0;
  let persisted = false;
  const status = () => ({ total: listed.length, have: listed.filter((track) => have.has(track.name)).length, busy });
  const tell = () => onChange?.(status());

  async function table(mode) {
    db ??= await openDb();
    return db.transaction(TABLE, mode).objectStore(TABLE);
  }

  async function cachedEntries() {
    const all = await wrap((await table('readonly')).getAll());
    return all.map(({ name, version }) => ({ name, version }));
  }

  async function download(track) {
    const response = await fetch(songUrl(track.name), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`${response.status}`);
    const blob = await response.blob();
    if (track.bytes && blob.size !== track.bytes) throw new Error('tamaño distinto al de la lista');
    await wrap((await table('readwrite')).put({ name: track.name, version: track.version, bytes: blob.size, blob }));
    have.add(track.name);
    tell();
  }

  async function run() {
    let manifest;
    try {
      const response = await fetch(SONG_LIST, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`${response.status}`);
      manifest = (await response.json()).tracks;
      if (!Array.isArray(manifest)) throw new Error('lista no válida');
    } catch {
      // Sin red o sin carpeta: se sigue con lo que ya hay guardado.
      const kept = await cachedEntries().catch(() => []);
      have = new Set(kept.map((item) => item.name));
      listed = kept;
      tell();
      return;
    }
    listed = manifest.filter((track) => track && typeof track.name === 'string');
    const plan = planSync(await cachedEntries(), listed);
    have = new Set(plan.keep);
    tell();
    if (plan.remove.length) {
      const store = await table('readwrite');
      await Promise.all(plan.remove.map((name) => wrap(store.delete(name))));
    }
    const queue = [...plan.fetch];
    await Promise.all(Array.from({ length: PARALLEL }, async () => {
      while (queue.length) {
        const track = queue.shift();
        try {
          await download(track);
        } catch {
          // Se reintenta en la próxima revisión.
        }
      }
    }));
  }

  async function sync() {
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    tell();
    try {
      if (!persisted) {
        persisted = true;
        navigator.storage?.persist?.().catch(() => {});
      }
      await run();
    } catch {
      // IndexedDB no disponible (navegación privada, por ejemplo): las canciones se piden por la red al sonar.
    } finally {
      busy = false;
      tell();
      if (again) {
        again = false;
        sync();
      }
    }
  }

  return {
    sync,
    status,
    start() {
      sync();
      clearInterval(timer);
      timer = setInterval(sync, EVERY);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') sync();
      });
    },
    // La dirección desde donde reproducir: la copia guardada o, si no está, la carpeta del servidor.
    async source(name) {
      try {
        const row = await wrap((await table('readonly')).get(name));
        if (row?.blob) return { url: URL.createObjectURL(row.blob), revoke: true };
      } catch {}
      return { url: songUrl(name), revoke: false };
    },
  };
}
