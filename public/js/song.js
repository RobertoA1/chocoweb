// Música de fondo: las cuentas que comparten el servidor, /pantalla y /control. Son datos puros (sin audio ni
// archivos) para poder probarlas.
//
// La carpeta public/musica-fondo/ trae las canciones. El servidor elige cuál suena y la guarda en el estado:
//   song = { track, status: 'stopped' | 'playing' | 'paused', pos, at, rate, seq }
// `pos` son los segundos de la canción en el instante `at` (hora del servidor, en ms) y `rate` la velocidad.
// Con eso cada pantalla sabe en qué punto va sin que el servidor mande nada más: pos + (ahora - at) × rate.
// La canción da vueltas: si termina antes que la actividad, vuelve a empezar.

export const SONG_DIR = '/musica-fondo/';
export const SONG_LIST = SONG_DIR + 'lista.json';
export const SONG_EXTENSIONS = ['.mp3', '.ogg', '.oga', '.opus', '.m4a', '.aac', '.wav', '.flac', '.webm'];
export const SONG_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
export const SONG_RATE = { min: 0.5, max: 2 };
export const SONG_STATUSES = ['stopped', 'playing', 'paused'];
export const SONG_SEEK_MAX = 6 * 3600; // segundos; más allá no hay canción
export const SONG_DRIFT = 0.7; // cuánto se puede despegar una pantalla (segundos) antes de saltar al punto correcto

export const quietSong = () => ({ track: null, status: 'stopped', pos: 0, at: 0, rate: 1, seq: 0 });

export const songUrl = (name) => SONG_DIR + encodeURIComponent(name);

// «Villancico_de_prueba.mp3» -> «Villancico de prueba»
export const songTitle = (name) => String(name ?? '')
  .replace(/\.[^.]+$/u, '')
  .replace(/[_]+/gu, ' ')
  .replace(/\s+/gu, ' ')
  .trim();

// Segundos de la canción (sin dar la vuelta todavía) a la hora `now` del servidor.
export function songPosition(song, now) {
  if (!song) return 0;
  if (song.status !== 'playing') return song.pos ?? 0;
  return (song.pos ?? 0) + (Math.max(0, now - song.at) / 1000) * (song.rate ?? 1);
}

// La canción da vueltas: pasa una posición cualquiera al rango [0, duración).
export function wrapPosition(pos, duration) {
  if (!Number.isFinite(pos) || pos < 0) return 0;
  if (!Number.isFinite(duration) || duration <= 0) return pos;
  return pos % duration;
}

// Distancia entre dos puntos de una canción que da vueltas (nunca más de la mitad de su duración).
export function songGap(a, b, duration) {
  const gap = Math.abs(a - b);
  return Number.isFinite(duration) && duration > 0 ? Math.min(gap, duration - gap) : gap;
}

// «1:05», «01:05», «1:02:03», «65» (segundos) -> segundos, o null si no se entiende.
export function parseTime(text) {
  const parts = String(text ?? '').trim().split(':');
  if (parts.length > 3 || parts.some((part) => !/^\d{1,5}(?:\.\d+)?$/u.test(part.trim()))) return null;
  const nums = parts.map((part) => Number(part));
  if (nums.length > 1 && nums.slice(1).some((n) => n >= 60)) return null;
  const seconds = nums.reduce((total, n) => total * 60 + n, 0);
  return seconds <= SONG_SEEK_MAX ? seconds : null;
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

// Qué hacer con las canciones guardadas en el navegador frente a la lista de la carpeta: quitar las que ya no
// están y bajar las nuevas o las que cambiaron (otra versión). Lo demás se conserva.
export function planSync(cached, listed) {
  const have = new Map(cached.map((item) => [item.name, item.version]));
  const names = new Set(listed.map((item) => item.name));
  return {
    remove: cached.filter((item) => !names.has(item.name)).map((item) => item.name),
    fetch: listed.filter((item) => have.get(item.name) !== item.version),
    keep: listed.filter((item) => have.get(item.name) === item.version).map((item) => item.name),
  };
}
