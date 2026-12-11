// Música de fondo: las cuentas que comparten el servidor, /pantalla y /control. Son datos puros (sin audio ni
// archivos) para poder probarlas.
//
// La carpeta public/musica-fondo/ trae las canciones. Una vez que suena una, la música sigue sin parar: cuando una
// canción llega a su final empieza otra elegida al azar, con un fundido de SONG_FADE segundos (una sale mientras la
// otra entra). El servidor decide el orden una sola vez y lo guarda en el estado:
//   song = { track, tracks, queue, i, status: 'stopped' | 'playing' | 'paused', pos, at, rate, seq, volume, lowered }
//   tracks  las canciones de la carpeta en ese momento, con su duración en segundos ({ name, dur }, dur null si se ignora)
//   queue   el orden de reproducción: índices de `tracks`, varias vueltas mezcladas sin repetir una canción dos veces seguidas
//   i       qué lugar de la cola sonaba en el instante `at` (hora del servidor, en ms) y `pos` los segundos de esa canción
//   track   el nombre de esa canción (para mostrar y para las pruebas)
//   rate    la velocidad de reproducción
//   volume  el nivel que fija el operador (0 a 1); lowered, que bajó solo al cerrarse una actividad
// De ahí, y sin que el servidor mande nada más, cada pantalla calcula qué canción suena ahora, en qué segundo va y
// cuál sigue (songNow). Cuando el operador mueve algo (pausa, tiempo, velocidad, otra canción) el servidor vuelve a
// anclar el punto y sube `seq`: las pantallas saltan al punto exacto en vez de esperar a despegarse.

export const SONG_DIR = '/musica-fondo/';
export const SONG_LIST = SONG_DIR + 'lista.json';
export const SONG_EXTENSIONS = ['.mp3', '.ogg', '.oga', '.opus', '.m4a', '.aac', '.wav', '.flac', '.webm'];
export const SONG_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
export const SONG_RATE = { min: 0.5, max: 2 };
export const SONG_STATUSES = ['stopped', 'playing', 'paused'];
export const SONG_SEEK_MAX = 6 * 3600; // segundos; más allá no hay canción
export const SONG_DRIFT = 0.7; // cuánto se puede despegar una pantalla (segundos) antes de saltar al punto correcto
export const SONG_FADE = 2; // segundos del fundido entre dos canciones (en tiempo real, sin importar la velocidad)
export const SONG_LOW = 0.25; // cuánto queda la música (× su volumen) cuando una actividad termina
export const SONG_LOWER = 3; // constante de tiempo (s) al bajar: tarda unos 9 s en llegar casi hasta el fondo
export const SONG_RAISE = 1; // y al volver a subir, cuando empieza otra actividad
export const SONG_TRACKS_MAX = 200;
export const SONG_QUEUE_MIN = 48; // la cola da al menos estas canciones antes de volver a empezar

export const quietSong = () => ({ track: null, tracks: [], queue: [], i: 0, status: 'stopped', pos: 0, at: 0, rate: 1, seq: 0, volume: 1, lowered: false });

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

// En qué punto del recorrido de `song` se está a la hora `now`: qué canción suena, en qué segundo, cuál sigue y
// cuánto falta. Es una cuenta pura sobre el estado: todas las pantallas (y /control) obtienen lo mismo.
//
// Una canción cede su lugar a la siguiente SONG_FADE segundos antes de acabar: en ese instante la nueva empieza (en su
// segundo 0) y la vieja se apaga mientras termina de sonar. Una canción sin duración conocida no avanza sola: da vueltas.
const cutPoint = (dur, rate) => {
  const fade = SONG_FADE * rate;
  return Number.isFinite(dur) && dur - fade >= fade ? dur - fade : NaN; // la canción debe durar al menos dos fundidos
};

export function songNow(song, now) {
  if (!song?.track) return null;
  const { queue, tracks } = song;
  const pos = songPosition(song, now);
  if (!queue?.length || !tracks?.length) {
    return { index: 0, track: song.track, dur: null, pos, next: null, nextDur: null, toNext: null, fadeIn: 1 };
  }
  const n = queue.length;
  const rate = song.rate || 1;
  const dur = (at) => tracks[queue[at % n]]?.dur;
  let i = Math.max(0, song.i ?? 0);
  let p = pos;
  // Dar vueltas enteras a la cola de un golpe (una cola larga y un reloj de horas no deben costar un recorrido por pasos).
  let lap = 0;
  for (let k = 0; k < n; k++) {
    const cut = cutPoint(dur(k), rate);
    if (!(cut > 0)) { lap = 0; break; }
    lap += cut;
  }
  if (lap > 0 && p >= lap) {
    const laps = Math.floor(p / lap);
    p -= laps * lap;
    i += laps * n;
  }
  for (let step = 0; step <= n; step++) {
    const cut = cutPoint(dur(i), rate);
    if (!(cut > 0) || p < cut) break;
    p -= cut;
    i += 1;
  }
  const current = tracks[queue[i % n]];
  const following = tracks[queue[(i + 1) % n]];
  const cut = cutPoint(current.dur, rate);
  return {
    index: i,
    track: current.name,
    dur: current.dur ?? null,
    pos: p,
    next: following.name,
    nextDur: following.dur ?? null,
    toNext: cut > 0 ? Math.max(0, (cut - p) / rate) : null, // segundos reales hasta que empieza la siguiente
    fadeIn: Math.min(1, p / (SONG_FADE * rate)), // cuánto lleva entrando esta canción (0 = recién empieza, 1 = ya entró)
  };
}

// El orden de la cola: `count` canciones (índices 0..count-1), empezando por `first`, en varias vueltas mezcladas que
// no dejan dos iguales seguidas (salvo que solo haya una). `rng(n)` devuelve un entero de 0 a n-1.
export function buildQueue(count, first, rng) {
  if (!(count > 0)) return [];
  const shuffle = (list) => {
    const a = list.slice();
    for (let k = a.length - 1; k > 0; k--) {
      const j = rng(k + 1);
      [a[k], a[j]] = [a[j], a[k]];
    }
    return a;
  };
  const all = Array.from({ length: count }, (_, k) => k);
  const laps = Math.max(2, Math.ceil(SONG_QUEUE_MIN / count));
  const queue = [first, ...shuffle(all.filter((k) => k !== first))];
  for (let lap = 1; lap < laps; lap++) {
    const next = shuffle(all);
    if (count > 1 && next[0] === queue.at(-1)) next.push(next.shift()); // que la vuelta nueva no empiece como acabó la anterior
    queue.push(...next);
  }
  return queue;
}

// Ganancia del fundido, de potencia constante (la suma de los cuadrados de lo que sale y lo que entra es 1, así la
// mezcla no se hunde a la mitad). Va de la fracción `from` (0 a 1) hasta 1 en `steps + 1` puntos.
export const fadeInCurve = (from = 0, steps = 24) => Array.from({ length: steps + 1 }, (_, k) => Math.sin((Math.PI / 2) * (from + ((1 - from) * k) / steps)));
export const fadeOutCurve = (from = 0, steps = 24) => Array.from({ length: steps + 1 }, (_, k) => Math.cos((Math.PI / 2) * (from + ((1 - from) * k) / steps)));

// El nivel final de la canción: el volumen del operador, más bajo si la actividad terminó, por el hueco que dejan las
// ruletas o un duelo (`duck`, de 0 a 1).
export const songGain = (song, duck = 1) => Math.min(1, Math.max(0, Number.isFinite(song?.volume) ? song.volume : 1)) * (song?.lowered ? SONG_LOW : 1) * duck;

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
