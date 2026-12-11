import { EventEmitter } from 'node:events';
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { SCENES, MAX_SLOTS, DUEL_KINDS, FIGHT_STYLE_KEYS, DEFAULT_POINTS_BY_PLACE, RESULT_TIMING, PRIZE_TIMING, activityFightStyle, slotsOf, normalizeActivityIcon, triviaDurationFor } from '../public/js/shared.js';
import { THEMES, DEFAULT_FROM, DEFAULT_TO, toMinutes } from '../public/js/palette.js';
import { DrawError, pickGame, pickDraw, DUEL_CHANCE, secureRng } from './draw.js';
import { PRIZE_MEDIA_FIELDS, prizeDisplay } from '../public/js/prize-display.js';
import { activeMarket, finishMarket, gameOptions, isActiveMarket, marketSummary, normalizeEmail, optionId, prizeBetEligible, restoreMarket, totalPoints, unitruEmail } from './bets.js';
import { parseRoster } from './roster.js';
import { listTracks, uniqueTrackName } from './music.js';
import { SONG_RATE, SONG_SEEK_MAX, SONG_STATUSES, SONG_TRACKS_MAX, buildQueue, formatTime, quietSong, songNow } from '../public/js/song.js';
import { TRIVIA_QUESTIONS } from '../public/js/trivia-data.js';
import { clampDuration, initialTrivia, nextUnplayedIndex, normalizeTrivia, scoreTriviaQuestion, triviaPlayerView, triviaPublicView } from './trivia.js';

export class CmdError extends Error {}

const LIMITS = { participants: 500, itinerary: 60, games: 50, prizes: 60, log: 200 };

const INITIAL_PRIZES = [
  { title: 'AL PAVO/A DEL AÑO', winner: 'Quezada Rodríguez, Roberto Enrique', runnerUp: 'Villa Valdiviezo, Favian Enrique' },
  { title: 'AL ROSCÓN QUE SIEMPRE BORRA LOS MENSAJES', winner: 'Sanchez Vasquez, Anthony Rafael', runnerUp: 'Chavez Vidal, Felix Andree' },
  { title: 'AL PATA QUE SOLO REENVÍA MENSAJES', winner: 'Velasquez García, Ricardo Bernardo', runnerUp: 'Chavez Vidal, Felix Andree' },
  { title: 'A LOS QUE SOLO HACEN GOGO A SUS INGES', winner: 'Robles Romero, Ronaldo Carlos', runnerUp: 'Herrera Rodríguez, Anghela Tatiana' },
  { title: 'AL QUE TUVO DENGUE', winner: 'Paz Romero, Alvaro Joseph', runnerUp: 'Villanueva Rosales, Estefany Lucía' },
  { title: 'AL MACHISTA DEL AÑO', winner: 'Aranda Siccha, José Fernando', runnerUp: 'Lucano Nieves, David Adrian' },
  { title: 'LA QUE MÁS ARRASA CON LOS DE SISTEMAS', winner: 'Herrera Rodríguez, Anghela Tatiana', runnerUp: 'Rojas Villegas, Geraldine Daniela' },
  { title: 'AL MÁS SOBÓN/A', winner: 'Robles Romero, Ronaldo Carlos', runnerUp: 'Polonio Ramos, Franco Imanol' },
  { title: 'AL MÁS CHALÓN', winner: 'Hermenegildo Pacheco, Marck Alessandro', runnerUp: 'Castro Reyes, Arturo Joel' },
  { title: 'AL MÁS IMBÉCIL', winner: 'Polonio Ramos, Franco Imanol', runnerUp: 'Robles Romero, Ronaldo Carlos' },
  { title: 'AL MÁS ODIADO/A', winner: 'Robles Romero, Ronaldo Carlos', runnerUp: 'Polonio Ramos, Franco Imanol' },
  { title: 'AL MÁS DORMILÓN/A', winner: 'Bustos Vega, Ronaldo', runnerUp: 'Lopez Malca, Stiven Adrian' },
  { title: 'AL MÁS TARDÓN/A', winner: 'Lopez Malca, Stiven Adrian', runnerUp: 'Herrera Rodríguez, Anghela Tatiana' },
  { title: 'AL FRIASO/A DEL AÑO', winner: 'Aranda Siccha, José Fernando', runnerUp: 'Robles Romero, Ronaldo Carlos' },
  { title: 'LA MÁS PODEROSA', winner: 'Rivas Calderón, Zaleth Valentina', runnerUp: 'Villanueva Rosales, Estefany Lucía' },
  { title: 'EL MÁS ROSCA DEL AÑO', winner: 'Aranda Siccha, José Fernando', runnerUp: 'Polonio Ramos, Franco Imanol' },
  { title: 'AL QUE LO DA TODO', winner: 'Gonzales Esquivel, Jeanfranco Jefferson', runnerUp: 'Chavez Vidal, Felix Andree' },
  { title: 'AL CACHUDO/A DEL AÑO', winner: 'Cuba Moya, Diego Joel', runnerUp: 'Arteaga Nevado, Manuel' },
  { title: 'AL INFIEL DEL AÑO', winner: 'Polonio Ramos, Franco Imanol', runnerUp: 'Villa Valdiviezo, Favian Enrique' },
  { title: 'AL BORRACHO DEL AÑO', winner: 'Sanchez Enriquez, Cristhian Alexis', runnerUp: 'Herrera Rodríguez, Anghela Tatiana' },
  { title: 'A LOS AMIGOS CON DERECHO', winner: 'Imanol y Robles', runnerUp: 'Diego y Estefany' },
  { title: 'AL QUE MÁS FARMEA AURA', winner: 'Hermenegildo Pacheco, Marck Alessandro', runnerUp: 'Cuba Moya, Diego Joel' },
  { title: 'AL PROFE MÁS KGON DEL AÑO', winner: 'MENDOZA DE LOS SANTOS, ALBERTO CARLOS', runnerUp: 'MENDOZA RIVERA, RICARDO DARIO' },
  { title: 'AL MEJOR DELEGADO', winner: 'Sanchez Enriquez, Cristhian Alexis', runnerUp: 'Herrera Rodríguez, Anghela Tatiana' },
  { title: 'AL STICKER DEL AÑO', winner: '20 + 20 + 20 + 7 = 67', runnerUp: 'Imasex' },
  { title: 'AL PROFE DEL AÑO', winner: 'ARELLANO SALAZAR, CÉSAR', runnerUp: 'MENDOZA DE LOS SANTOS, ALBERTO CARLOS' },
  { title: 'AL APODO DEL AÑO', winner: 'Imongol → Imanol', runnerUp: 'Chiste → Roberto' },
  { title: 'AL PELOTERO/A DEL AÑO', winner: 'Sanchez Enriquez, Cristhian Alexis', runnerUp: 'Velasquez Diaz, Takeshy Jesus' },
  { title: 'A LOS BESTIES DEL AÑO', winner: 'Imanol y Robles', runnerUp: 'Diego y Anghela' },
  { title: 'A LA PAREJA DEL AÑO', winner: 'Igor y Meet', runnerUp: 'Harry y Tania' },
  { title: 'A LA FRASE ICÓNICA DEL AÑO', winner: '«Quiero mi meet» (frase ganadora)', runnerUp: '' },
  { title: 'AL INGENIERO EN GPT', winner: 'Moreno Aguilar, D\'Alessandro Zahit', runnerUp: 'Novoa Arce, Bilton Junior' },
  { title: 'AL QUE MÁS PIDIÓ MEET', winner: 'Paredes Ilquimiche, Joseph Igor', runnerUp: 'Chavez Vidal, Felix Andree' },
  { title: 'AL MÁS MIGAJERO/A', winner: 'Herrera Rodríguez, Anghela Tatiana', runnerUp: 'Arteaga Nevado, Manuel' },
  { title: 'MISS SISTEMAS 2026', winner: 'Tello Fuentes, Melanie Celeste', runnerUp: 'Rivas Calderón, Zaleth Valentina' },
  { title: 'MISTER SISTEMAS 2026', winner: 'Villa Valdiviezo, Favian Enrique', runnerUp: 'Quezada Rodríguez, Roberto Enrique' },
  { title: 'AL ALUMNO DEL AÑO', winner: 'Gonzales Esquivel, Jeanfranco Jefferson', runnerUp: 'Lucano Nieves, David Adrian' },
];

const initialPrizes = () => INITIAL_PRIZES.map((prize, i) => ({ id: i + 1000, ...prize, revealed: false }));

const str = (v, max, fallback = '') => {
  if (typeof v !== 'string') return fallback;
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
};
const int = (v, min, max, fallback) => {
  const n = Math.trunc(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};
const bool = (v) => v === true;

function cancelGameMarket(state, roundId) {
  finishMarket(state, activeMarket(state, 'game', roundId));
}

// ---- música de fondo (ver public/js/song.js) ----
// El servidor decide el orden una sola vez (la cola) y cada pantalla calcula el resto con songNow. Cada cambio que
// hace alguien (empezar, pausar, mover, cambiar) vuelve a anclar el punto y sube `seq`: las pantallas saltan al
// punto exacto en vez de esperar a despegarse. Que una canción pase a la siguiente por sí sola no toca el estado.

// Las canciones de la carpeta ahora mismo, como las guarda el estado: { name, dur }. La biblioteca puede dar
// nombres sueltos o { name, duration }.
function libraryOf(store) {
  const out = [];
  const seen = new Set();
  for (const item of [...(store.library() ?? []), ...(store.state.uploadedTracks ?? [])]) {
    const name = typeof item === 'string' ? item : item?.name;
    if (typeof name !== 'string' || !name || name.length > 200 || seen.has(name)) continue;
    seen.add(name);
    const dur = Number(typeof item === 'string' ? NaN : item.duration);
    out.push({ name, dur: Number.isFinite(dur) && dur > 0 ? dur : null });
    if (out.length >= SONG_TRACKS_MAX) break;
  }
  return out;
}

// Empieza una cola nueva: por `first` si está en la carpeta o, si no, por una al azar que no sea `avoid` (la que
// sonó antes) mientras haya otra. Devuelve false si la carpeta está vacía.
function startSong(store, { first = null, avoid = null, rate } = {}) {
  const tracks = libraryOf(store);
  if (!tracks.length) return false;
  let start = first === null ? -1 : tracks.findIndex((t) => t.name === first);
  if (start < 0) {
    const all = tracks.map((_, k) => k);
    const pool = all.filter((k) => tracks[k].name !== avoid);
    const from = pool.length ? pool : all;
    start = from[store.rng(from.length)];
  }
  const song = store.state.song;
  Object.assign(song, {
    track: tracks[start].name, tracks, queue: buildQueue(tracks.length, start, (n) => store.rng(n)), i: 0,
    status: 'playing', pos: 0, at: store.now(), rate: rate ?? song.rate, seq: song.seq + 1, lowered: false,
  });
  return true;
}

// Fija dónde va la canción ahora (en qué lugar de la cola y en qué segundo) y aplica lo que cambia el operador.
function anchorSong(store, patch = {}) {
  const song = store.state.song;
  const now = store.now();
  const live = songNow(song, now);
  if (live && song.queue.length) Object.assign(song, { i: live.index % song.queue.length, track: live.track, pos: live.pos, at: now });
  Object.assign(song, patch, { seq: song.seq + 1 });
  return live;
}

function stopSong(store) {
  const song = store.state.song;
  if (song.status === 'stopped') return;
  Object.assign(song, { status: 'stopped', pos: 0, at: store.now(), seq: song.seq + 1, lowered: false });
}

// Cuando una actividad empieza a jugarse (lucha confirmada o actividad abierta publicada) la música sube a su nivel;
// si no sonaba ninguna, empieza una al azar. Si la carpeta está vacía, la sala sigue con su música de espera.
function startActivitySong(store) {
  const song = store.state.song;
  song.lowered = false;
  if (song.status === 'stopped') startSong(store, { avoid: song.track, rate: 1 });
}

// La actividad vuelve a estar en juego sin empezar otra (deshacer un cierre): la música solo recupera su nivel.
function raiseSong(store) {
  store.state.song.lowered = false;
}

// Cuando una actividad termina (se cierra, se cancela o se sortea otra) la música no se detiene: baja de volumen.
function lowerSong(store) {
  const song = store.state.song;
  if (song.status !== 'stopped') song.lowered = true;
}

function normalizeSong(raw) {
  const base = quietSong();
  if (!raw || typeof raw !== 'object') return base;
  const rate = Number(raw.rate);
  const volume = Number(raw.volume);
  let tracks = Array.isArray(raw.tracks) && raw.tracks.length <= SONG_TRACKS_MAX && raw.tracks.every((t) => t && typeof t.name === 'string' && t.name && t.name.length <= 200)
    ? raw.tracks.map((t) => ({ name: t.name, dur: Number.isFinite(t.dur) && t.dur > 0 ? t.dur : null }))
    : [];
  let queue = tracks.length && Array.isArray(raw.queue) && raw.queue.length <= 2000 && raw.queue.every((k) => Number.isInteger(k) && k >= 0 && k < tracks.length)
    ? raw.queue.slice()
    : [];
  let track = typeof raw.track === 'string' && raw.track ? raw.track.slice(0, 200) : null;
  if (!queue.length) {
    // Un estado de antes de la cola (una sola canción) o dañado: queda esa canción sola, que da vueltas.
    tracks = track ? [{ name: track, dur: null }] : [];
    queue = track ? [0] : [];
  }
  const i = queue.length && Number.isInteger(raw.i) && raw.i >= 0 ? raw.i % queue.length : 0;
  if (queue.length) track = tracks[queue[i]].name;
  const song = {
    track, tracks, queue, i,
    status: SONG_STATUSES.includes(raw.status) ? raw.status : 'stopped',
    pos: Number.isFinite(raw.pos) && raw.pos >= 0 ? Math.min(raw.pos, SONG_SEEK_MAX) : 0,
    at: Number.isFinite(raw.at) ? Math.trunc(raw.at) : 0,
    rate: Number.isFinite(rate) ? Math.min(SONG_RATE.max, Math.max(SONG_RATE.min, rate)) : 1,
    seq: Number.isInteger(raw.seq) && raw.seq >= 0 ? raw.seq : 0,
    volume: Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1,
    lowered: raw.lowered === true,
  };
  if (!song.track) song.status = 'stopped';
  return song;
}

// `theme` y las horas mandan los colores navideños de /pantalla (ver public/js/palette.js).
const SETTING_DEFAULTS = {
  avoidLastGame: false,
  avoidRepeatPlayers: false,
  music: true,
  sfx: true,
  noel: true,
  surprises: true,
  theme: 'auto',
  nightFrom: DEFAULT_FROM,
  nightTo: DEFAULT_TO,
};

function seedState() {
  return {
    v: 4,
    rev: 0,
    nextId: 1000 + INITIAL_PRIZES.length,
    meta: { sample: false },
    event: { name: 'Premios Sistemas', startsAt: null, tz: 'America/Lima' },
    scene: 'contador',
    itinerary: { current: -1, items: [] },
    participants: [],
    games: [
      { id: 1, name: 'Mecanografía a contrarreloj', type: 'juego', icon: 'keyboard', desc: 'Escribe el fragmento sin errores antes que los demás.', format: 'draw', mode: 'ffa', players: 4, teams: 2, perTeam: 2, points: 100, pointsByPlace: [...DEFAULT_POINTS_BY_PLACE], participationPoints: 0, durationMin: 10, materials: '', played: false },
      { id: 2, name: 'Depura el código', type: 'juego', icon: 'bug', desc: 'Encuentra y corrige los errores en el código.', format: 'draw', mode: 'teams', players: 6, teams: 2, perTeam: 3, points: 100, pointsByPlace: [...DEFAULT_POINTS_BY_PLACE], participationPoints: 0, durationMin: 15, materials: '', played: false },
      { id: 3, name: 'Adivina el output', type: 'reto', icon: 'terminal', desc: 'Predice qué imprime el programa sin ejecutarlo.', format: 'draw', mode: 'ffa', players: 5, teams: 2, perTeam: 2, points: 100, pointsByPlace: [...DEFAULT_POINTS_BY_PLACE], participationPoints: 0, durationMin: 12, materials: '', played: false },
      { id: 4, name: 'Pictionary de tecnología', type: 'juego', icon: 'brush', desc: 'Dibuja conceptos de sistemas en la pizarra.', format: 'draw', mode: 'teams', players: 6, teams: 3, perTeam: 2, points: 100, pointsByPlace: [...DEFAULT_POINTS_BY_PLACE], participationPoints: 0, durationMin: 15, materials: 'Pizarra y plumones', played: false },
      { id: 5, name: 'Preguntas de redes', type: 'reto', icon: 'network', desc: 'Responde rápido sobre protocolos, puertos y rutas.', format: 'draw', mode: 'ffa', players: 3, teams: 2, perTeam: 2, points: 100, pointsByPlace: [...DEFAULT_POINTS_BY_PLACE], participationPoints: 0, durationMin: 10, materials: '', played: false },
      { id: 6, name: 'Mímica Tech', type: 'dinamica', icon: 'mask', desc: 'Actúa un término de TI sin hablar.', format: 'open', mode: 'ffa', players: 4, teams: 2, perTeam: 2, points: 100, pointsByPlace: [...DEFAULT_POINTS_BY_PLACE], participationPoints: 1, durationMin: 12, materials: '', played: false },
      { id: 7, name: 'Torre de Regalos', type: 'juego', icon: 'gift', desc: 'Equipos apilan la torre más alta sin que caiga.', format: 'draw', mode: 'teams', players: 6, teams: 2, perTeam: 3, points: 100, pointsByPlace: [...DEFAULT_POINTS_BY_PLACE], participationPoints: 0, durationMin: 15, materials: 'Cajas navideñas', played: false },
      { id: 8, name: 'Speedrun de Atajos', type: 'reto', icon: 'bolt', desc: 'Resuelve tareas usando solo el teclado.', format: 'draw', mode: 'ffa', players: 4, teams: 2, perTeam: 2, points: 100, pointsByPlace: [...DEFAULT_POINTS_BY_PLACE], participationPoints: 0, durationMin: 10, materials: '', played: false },
      { id: 9, name: 'Trivia Pixel', type: 'juego', icon: 'joystick', desc: 'Preguntas rápidas de cultura geek y videojuegos.', format: 'draw', mode: 'ffa', players: 6, teams: 2, perTeam: 3, points: 100, pointsByPlace: [...DEFAULT_POINTS_BY_PLACE], participationPoints: 0, durationMin: 15, materials: '', played: false },
      { id: 10, name: 'Desafío del Dado', type: 'dinamica', icon: 'dice', desc: 'Cada cara del dado asigna un mini reto sorpresa.', format: 'draw', mode: 'ffa', players: 4, teams: 2, perTeam: 2, points: 100, pointsByPlace: [...DEFAULT_POINTS_BY_PLACE], participationPoints: 0, durationMin: 10, materials: 'Dado gigante', played: false },
    ],
    settings: { ...SETTING_DEFAULTS, duels: true },
    draw: null,
    draft: null,
    lastGameId: null,
    song: quietSong(),
    trivia: initialTrivia(),
    leaderboard: { top: 5 },
    prizes: initialPrizes(),
    selectedPrizeId: null,
    selectedPrizeWinnerSide: null,
    log: [],
  };
}

export class Store extends EventEmitter {
  constructor({ dir, initialState, timers = true, rng = secureRng, now = () => Date.now(), library = listTracks } = {}) {
    super();
    this.rng = rng;
    this.library = library;
    this.now = now;
    this.file = dir ? join(dir, 'state.json') : null;
    this.timer = null;
    this.presentationTimer = null;
    this.timers = timers;
    this.state = this.#load() ?? initialState ?? seedState();
    this.#normalize();
    this.schedulePresentation();
  }

  #load() {
    if (!this.file || !existsSync(this.file)) return null;
    try {
      return JSON.parse(readFileSync(this.file, 'utf8'));
    } catch (err) {
      console.error('[chocoweb] state.json ilegible, arranco con el catálogo inicial:', err.message);
      return null;
    }
  }

  #normalize() {
    const s = this.state;
    let migratedPrizeSide = false;
    if (s.v === 1) {
      if (s.meta?.sample && (!Array.isArray(s.prizes) || s.prizes.length === 0)) {
        s.prizes = initialPrizes();
      }
      s.v = 2;
    }
    if (s.v === 2) {
      const defaults = new Map(INITIAL_PRIZES.map((prize) => [prize.title, prize]));
      let nextId = Number.isInteger(s.nextId) ? s.nextId : 1000;
      s.prizes = (Array.isArray(s.prizes) ? s.prizes : []).map((prize) => {
        const initial = defaults.get(prize.title);
        const id = Number.isInteger(prize.id) ? prize.id : nextId++;
        return {
          ...prize,
          id,
          winner: prize.winner || (s.meta?.sample ? initial?.winner : '') || '',
          runnerUp: prize.runnerUp ?? initial?.runnerUp ?? '',
          revealed: prize.revealed === true,
        };
      });
      nextId = Math.max(nextId, ...s.prizes.map((prize) => prize.id + 1), 1000);
      s.nextId = nextId;
      s.selectedPrizeId ??= null;
      s.v = 3;
    }
    if (s.v === 3) {
      s.selectedPrizeWinnerSide = Array.isArray(s.prizes) && s.prizes.some((prize) => prize.id === s.selectedPrizeId)
        ? (this.rng(2) === 0 ? 'left' : 'right')
        : null;
      s.v = 4;
      migratedPrizeSide = true;
    }
    s.rev ||= 0;
    s.controlRev ??= s.rev;
    s.log ||= [];
    s.prizes ||= [];
    s.settings = { ...SETTING_DEFAULTS, ...s.settings };
    delete s.settings.avoidRepeatGames; // la regla de no repetir actividades ya jugadas se quitó: ver avoidLastGame
    s.lastGameId ??= null;
    if (!THEMES.includes(s.settings.theme)) s.settings.theme = SETTING_DEFAULTS.theme;
    const from = toMinutes(s.settings.nightFrom);
    const to = toMinutes(s.settings.nightTo);
    if (from === null || to === null || from >= to) {
      s.settings.nightFrom = DEFAULT_FROM;
      s.settings.nightTo = DEFAULT_TO;
    }
    if (!s.prizes.some((prize) => prize.id === s.selectedPrizeId)) {
      s.selectedPrizeId = null;
      s.selectedPrizeWinnerSide = null;
    } else if (!['left', 'right'].includes(s.selectedPrizeWinnerSide)) {
      s.selectedPrizeWinnerSide = this.rng(2) === 0 ? 'left' : 'right';
    }
    s.song = normalizeSong(s.song);
    s.trivia = normalizeTrivia(s.trivia);
    s.leaderboard ||= { top: 10 };
    s.games ||= [];
    s.draft ??= null;
    s.markets ??= [];
    for (const market of s.markets) {
      if (market.kind === 'prize' && !market.prizeWinnerOption) finishMarket(s, market);
    }
    if (s.draw && !s.draw.roundId) s.draw.roundId = s.nextId++;
    s.itinerary ||= { current: -1, items: [] };
    s.itinerary.items ||= [];
    s.games = s.games.map((g) => {
      const pointsByPlace = Array.isArray(g.pointsByPlace)
        ? g.pointsByPlace.slice(0, 5).map((n) => int(n, 0, 100, 0))
        : [int(g.points, 0, 100, 0)];
      const type = ['juego', 'dinamica', 'reto'].includes(g.type) ? g.type : 'juego';
      return {
        ...g,
        type,
        icon: normalizeActivityIcon(g.icon, type),
        desc: str(g.desc, 240),
        format: g.format === 'open' ? 'open' : 'draw',
        pointsByPlace: pointsByPlace.length ? pointsByPlace : [int(g.points, 0, 100, 0)],
        participationPoints: int(g.participationPoints, 0, 100, 0),
        durationMin: int(g.durationMin, 0, 1440, 0),
        materials: str(g.materials, 240),
      };
    });
    for (const it of s.itinerary.items) {
      if (!Number.isInteger(it.activityId) || !s.games.some((g) => g.id === it.activityId)) it.activityId = null;
      it.activityPending = !it.activityId && bool(it.activityPending);
    }
    if (!SCENES.includes(s.scene)) s.scene = 'contador';
    if (s.scene !== 'premios' || s.selectedPrizeId === null || !Number.isSafeInteger(s.prizeRevealAt)) delete s.prizeRevealAt;
    if (migratedPrizeSide) this.flush();
  }

  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.file) return;
    mkdirSync(join(this.file, '..'), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state));
    renameSync(tmp, this.file);
  }

  #changed({ wager = false } = {}) {
    if (this.state.scene !== 'premios') delete this.state.prizeRevealAt;
    this.state.rev += 1;
    if (!wager) this.state.controlRev += 1;
    this.emit('change');
    this.schedulePresentation();
    if (!this.file) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 250);
  }

  schedulePresentation() {
    if (!this.timers) return;
    clearTimeout(this.presentationTimer);
    const { scene, draw, prizeRevealAt, trivia } = this.state;
    const due = trivia?.phase === 'question' && trivia.endsAt ? trivia.endsAt
      : scene === 'premios' ? prizeRevealAt
      : scene === 'sorteo' && draw?.phase === 'result' ? draw.result?.advanceAt : null;
    if (!due) return;
    this.presentationTimer = setTimeout(() => {
      if (!this.advanceDuePresentation()) this.schedulePresentation();
    }, Math.max(0, due - this.now()));
    this.presentationTimer.unref();
  }

  advanceDuePresentation() {
    if (this.advanceDueTrivia()) return true;
    const { scene, prizeRevealAt, selectedPrizeId } = this.state;
    if (scene !== 'premios') return this.advanceDueResult();
    if (!prizeRevealAt || prizeRevealAt > this.now()) return false;
    const prize = this.state.prizes.find((item) => item.id === selectedPrizeId);
    delete this.state.prizeRevealAt;
    if (prize?.winner) {
      prize.revealed = true;
      prize.announced = true;
      prize.revealedAt = prizeRevealAt;
      const market = activeMarket(this.state, 'prize', prize.id);
      if (market?.prizeWinnerOption) finishMarket(this.state, market, [market.prizeWinnerOption]);
    }
    this.#changed();
    return true;
  }

  advanceDueTrivia() {
    const trivia = this.state.trivia;
    if (!trivia || trivia.phase !== 'question' || !trivia.endsAt || trivia.endsAt > this.now()) return false;
    this.revealTrivia();
    this.#changed();
    return true;
  }

  revealTrivia() {
    const trivia = this.state.trivia;
    if (!trivia || trivia.phase !== 'question') return false;
    const { grants, question } = scoreTriviaQuestion(trivia, this.state.participants, this.now());
    if (grants.length && question) {
      this.award(grants, `Trivia P${trivia.questionIndex + 1}: ${question.course}`, 'trivia', { questionId: question.id });
    }
    return true;
  }

  advanceDueResult() {
    const { scene, draw } = this.state;
    const due = draw?.phase === 'result' && draw.result?.advanceAt;
    if (scene !== 'sorteo' || !due || due > this.now()) return false;
    this.state.scene = 'leaderboard';
    this.state.leaderboard.fromResult = true;
    this.#changed();
    return true;
  }

  #id() {
    return this.state.nextId++;
  }

  // Vista que se manda por el socket. La pantalla pública no recibe el historial de puntos.
  view({ control = false } = {}) {
    const { log, nextId, markets, participants, selectedPrizeWinnerSide, prizeRevealAt, controlRev, uploadedTracks, trivia, ...rest } = this.state;
    const people = participants.map(({ email, googleSub, nameFromEmail, betDelta, ...person }) => ({
      ...person, points: totalPoints({ ...person, betDelta }), ...(control ? { email } : {}),
    }));
    const market = activeMarket(this.state, 'game');
    const triviaView = triviaPublicView(trivia, participants, { control });
    if (control) return {
      ...rest, trivia: triviaView, participants: people, controlRev, selectedPrizeWinnerSide, ...(prizeRevealAt ? { prizeRevealAt } : {}),
      prizes: rest.prizes.map((prize) => ({ ...prize, betEligible: prizeBetEligible(prize.title) })),
      log: log.map(({ restoreMarket: saved, ...entry }) => entry), market: market ? marketSummary(market) : null,
      prizeMarkets: markets.filter((m) => m.kind === 'prize' && isActiveMarket(m)).map(marketSummary),
    };
    const { draft, ...publicState } = rest;
    publicState.trivia = triviaView;
    publicState.participants = people;
    publicState.prizes = rest.prizes.map((prize) => ({
      id: prize.id, title: prize.title, revealed: prize.revealed,
      ...(prize.revealed ? { winner: prize.winner } : {}),
      ...(prize.id === rest.selectedPrizeId ? {
        display: prizeDisplay(prize, selectedPrizeWinnerSide, prizeRevealAt),
      } : {}),
    }));
    if (publicState.draw) {
      if (publicState.draw.game.format === 'open' && !['published', 'result'].includes(publicState.draw.phase)) {
        publicState.draw = null;
        return publicState;
      }
      const { chosenBy, ...publicDraw } = publicState.draw;
      publicState.draw = publicDraw;
    }
    return publicState;
  }

  addUploadedTrack(track) {
    const tracks = this.state.uploadedTracks ??= [];
    const existing = tracks.find((file) => file.key === track.key);
    if (existing) return existing;
    const bundled = (this.library() ?? []).map((file) => typeof file === 'string' ? { name: file } : file);
    if (bundled.length + tracks.length >= SONG_TRACKS_MAX) throw new CmdError(`La biblioteca admite hasta ${SONG_TRACKS_MAX} canciones.`);
    const name = uniqueTrackName(track.name, [...tracks, ...bundled]);
    const saved = { ...track, name, version: track.key.slice(0, 32) };
    tracks.push(saved);
    this.#changed();
    return saved;
  }

  institutionalPlayer({ sub, email } = {}) {
    const address = normalizeEmail(email);
    if (!sub || !unitruEmail(address)) return null;
    return this.state.participants.find((p) => p.googleSub === sub)
      ?? this.state.participants.find((p) => !p.googleSub && normalizeEmail(p.email) === address)
      ?? null;
  }

  registerInstitutionalPlayer(identity) {
    const email = normalizeEmail(identity?.email);
    if (!identity?.sub || !unitruEmail(email)) throw new CmdError('Usa un correo institucional.');
    const name = str(identity.name, 60);
    const existing = this.institutionalPlayer(identity);
    if (existing) {
      if (!existing.googleSub || (existing.nameFromEmail && name)) {
        existing.googleSub = identity.sub;
        if (existing.nameFromEmail && name) {
          existing.name = name;
          delete existing.nameFromEmail;
        }
        this.#changed();
      }
      return existing;
    }
    if (this.state.participants.length >= LIMITS.participants) throw new CmdError('Se alcanzó el límite de participantes.');
    const person = {
      id: this.#id(), name: name || email, email, googleSub: identity.sub, present: true, points: 0, played: false,
      ...(!name ? { nameFromEmail: true } : {}),
    };
    this.state.participants.push(person);
    this.#changed();
    return person;
  }

  playerView(participantId) {
    const person = this.state.participants.find((p) => p.id === participantId);
    if (!person) return null;
    const active = this.state.markets.filter(isActiveMarket).reverse();
    const history = this.state.markets.filter((market) => !isActiveMarket(market) && market.bets.some((bet) => bet.participantId === participantId)).slice(-20).reverse();
    return {
      name: person.name,
      points: totalPoints(person),
      trivia: triviaPlayerView(this.state.trivia, participantId, this.state.participants),
      markets: [...active, ...history].map((market) => {
        const ticket = market.bets.find((bet) => bet.participantId === participantId);
        const summary = marketSummary(market);
        return { ...summary, ticket: ticket ? { optionId: ticket.optionId, stake: ticket.stake, payout: ticket.payout } : null };
      }),
    };
  }

  answerTrivia(participantId, { choice } = {}) {
    this.advanceDueTrivia();
    const person = this.state.participants.find((p) => p.id === participantId);
    const trivia = this.state.trivia;
    if (!person) throw new CmdError('Vuelve a iniciar sesión con Google.');
    if (!trivia || trivia.phase !== 'question') throw new CmdError('No hay una pregunta abierta en este momento.');
    if (!Number.isInteger(choice) || choice < 0 || choice > 3) throw new CmdError('Elige una alternativa válida (A, B, C o D).');
    const key = String(participantId);
    if (trivia.answers[key]) throw new CmdError('Ya enviaste tu respuesta para esta pregunta.');
    trivia.answers[key] = { choice, at: this.now() };
    this.#changed();
    return this.playerView(participantId);
  }

  placeBet(participantId, { marketId, optionId: choice, stake } = {}) {
    const person = this.state.participants.find((p) => p.id === participantId);
    const market = this.state.markets.find((entry) => entry.id === marketId);
    if (!person || !market || market.status !== 'open') throw new CmdError('La apuesta está cerrada.');
    if (!market.options.some((option) => option.id === choice)) throw new CmdError('Elige un candidato de la apuesta.');
    if (!Number.isSafeInteger(stake) || stake < 1 || stake > totalPoints(person)) throw new CmdError('Ingresa una cantidad entera dentro de tu saldo.');
    if (market.bets.some((bet) => bet.participantId === participantId)) throw new CmdError('Ya tienes una apuesta en esta ronda.');
    market.bets.push({ participantId, optionId: choice, stake });
    person.betDelta = (person.betDelta ?? 0) - stake;
    this.#changed({ wager: true });
    return this.playerView(participantId);
  }

  transmitDraft() {
    const draft = this.state.draft;
    if (!draft) return false;
    const previousDraw = this.state.draw;
    const returnScene = this.state.scene === 'sorteo' && previousDraw?.phase === 'result'
      ? previousDraw.returnScene
      : this.state.scene;
    const game = this.state.games.find((g) => g.id === draft.gameId);
    if (!game) throw new CmdError('La actividad preparada ya no existe.');
    const snapshot = { ...game, ...draft, id: game.id, name: game.name };
    const seq = (this.state.draw?.seq ?? 0) + 1;
    this.state.draw = {
      roundId: this.state.nextId++,
      seq,
      phase: 'game',
      chosenBy: draft.chosenBy,
      returnScene,
      gameStartedAt: this.now(),
      playersStartedAt: null,
      game: snapshot,
      players: null,
      tie: null,
      winner: null,
      result: null,
    };
    this.state.draft = null;
    this.state.lastGameId = game.id;
    this.state.scene = 'sorteo';
    return true;
  }

  apply(name, p = {}) {
    if (!Object.hasOwn(COMMANDS, name)) throw new CmdError(`Comando desconocido: ${name}`);
    const fn = COMMANDS[name];
    try {
      const out = fn.call(this, p ?? {}) ?? null;
      this.#changed();
      return out;
    } catch (err) {
      if (err instanceof DrawError) throw new CmdError(err.message);
      throw err;
    }
  }

  // ---- puntos e historial ----
  award(changes, label, kind = 'points', extra = {}) {
    const real = [];
    for (const c of changes) {
      const person = this.state.participants.find((x) => x.id === c.participantId);
      if (!person || !c.delta) continue;
      person.points += c.delta;
      real.push({ participantId: person.id, name: person.name, delta: c.delta });
    }
    if (!real.length) return null;
    const entry = { id: this.#id(), ts: this.now(), kind, label, changes: real, ...extra };
    this.state.log.push(entry);
    if (this.state.log.length > LIMITS.log) this.state.log.shift();
    return entry;
  }

  reverseEntries(entries) {
    if (!entries.length) return;
    const last = entries.at(-1);
    const savedMarket = entries.findLast((entry) => entry.restoreMarket)?.restoreMarket;
    const currentMarket = savedMarket && activeMarket(this.state, savedMarket.kind);
    if (savedMarket?.status === 'locked' && currentMarket && currentMarket.id !== savedMarket.id) {
      throw new CmdError('Liquida o cancela la apuesta actual antes de deshacer este cierre.');
    }
    const previousMarket = savedMarket ? restoreMarket(this.state, savedMarket) : null;
    const undoPlayed = entries.findLast((entry) => entry.restorePlayed)?.restorePlayed;
    let restorePlayed;
    if (undoPlayed) {
      const game = this.state.games.find((g) => g.id === undoPlayed.gameId);
      const people = new Map(this.state.participants.map((p) => [p.id, p]));
      restorePlayed = {
        gameId: undoPlayed.gameId,
        gamePlayed: game?.played ?? false,
        people: undoPlayed.people.map(([id]) => [id, people.get(id)?.played ?? false]),
      };
      if (game) game.played = undoPlayed.gamePlayed;
      for (const [id, played] of undoPlayed.people) {
        const person = people.get(id);
        if (person) person.played = played;
      }
    }
    for (const entry of entries) {
      for (const change of entry.changes) {
        const person = this.state.participants.find((x) => x.id === change.participantId);
        if (person) person.points -= change.delta;
      }
    }

    for (const entry of entries) {
      if (entry.kind !== 'draw' || !entry.restore) continue;
      const { gameId, playerIds } = entry.restore;
      const game = this.state.games.find((g) => g.id === gameId);
      if (game) game.played = entry.restore.gamePlayed;
      for (const id of playerIds) {
        const person = this.state.participants.find((p) => p.id === id);
        if (person) person.played = false;
      }
      if (this.state.draw?.winner?.entryId === entry.id) {
        this.state.draw.phase = 'players';
        this.state.draw.winner = null;
      }
    }

    const draw = this.state.draw;
    const isActiveClose = draw?.result?.closeId && entries.some((entry) => entry.closeId === draw.result.closeId);
    const canRestoreDraw = last.restoreDrawState && draw && draw.roundId === last.restoreDrawState.roundId && draw.phase !== 'result';
    const drawSnapshot = isActiveClose || canRestoreDraw
      ? { roundId: draw.roundId, phase: draw.phase, winner: structuredClone(draw.winner), result: structuredClone(draw.result) }
      : null;
    if (isActiveClose) {
      draw.phase = draw.result.previousPhase ?? (draw.game.format === 'open' ? 'published' : draw.fightingStartedAt ? 'fighting' : 'players');
      draw.winner = null;
      draw.result = null;
      this.state.scene = 'sorteo';
    } else if (canRestoreDraw) {
      draw.phase = last.restoreDrawState.phase;
      draw.winner = structuredClone(last.restoreDrawState.winner);
      draw.result = structuredClone(last.restoreDrawState.result);
      this.state.scene = 'sorteo';
    }

    const correctionGroup = entries.some((entry) => entry.closeId) ? this.#id() : null;
    for (const entry of entries) {
      this.state.log.push({
        id: this.#id(),
        ts: this.now(),
        kind: 'correction',
        label: `Corrección: ${entry.label}`,
        changes: entry.changes.map((change) => ({ ...change, delta: -change.delta })),
        closeId: correctionGroup,
        undoOf: entry.id,
        ...(entry.closeId ? { undoOfCloseId: entry.closeId } : {}),
      });
    }
    if ((drawSnapshot || restorePlayed || previousMarket) && correctionGroup) {
      const correction = this.state.log.at(-1);
      correction.restoreDrawState = drawSnapshot;
      if (restorePlayed) correction.restorePlayed = restorePlayed;
      if (previousMarket) correction.restoreMarket = previousMarket;
    }
    if (this.state.log.length > LIMITS.log) this.state.log.splice(0, this.state.log.length - LIMITS.log);
    return last.label;
  }

  undoLast() {
    const entry = this.state.log.at(-1);
    if (!entry) throw new CmdError('No hay nada que deshacer.');
    const entries = entry.closeId
      ? this.state.log.filter((item) => item.closeId === entry.closeId)
      : [entry];
    return this.reverseEntries(entries);
  }
}

const COMMANDS = {
  'scene.set'({ scene }) {
    if (!SCENES.includes(scene)) throw new CmdError('Escena no válida.');
    if (scene === 'confesiones' && (this.state.scene !== scene || !this.state.confessions)) {
      this.state.confessions = { startedAt: this.now(), seed: this.rng(0x80000000) };
    }
    if (scene === 'sorteo') this.transmitDraft();
    if (scene !== 'sorteo' && this.state.draw?.result) this.state.draw.result.advanceAt = null;
    this.state.leaderboard.fromResult = false;
    this.state.scene = scene;
  },

  'event.set'({ name, startsAt, tz }) {
    const ev = this.state.event;
    if (tz !== undefined) {
      try {
        new Intl.DateTimeFormat('es-PE', { timeZone: tz });
        ev.tz = tz;
      } catch {
        throw new CmdError('Zona horaria no válida.');
      }
    }
    if (name !== undefined) ev.name = str(name, 80, ev.name) || ev.name;
    if (startsAt !== undefined) {
      if (startsAt === null || startsAt === '') ev.startsAt = null;
      else {
        const t = Date.parse(startsAt);
        if (Number.isNaN(t)) throw new CmdError('La fecha de inicio no es válida.');
        ev.startsAt = new Date(t).toISOString();
      }
    }
    this.state.meta.sample = false;
  },

  'itinerary.set'({ items }) {
    if (!Array.isArray(items)) throw new CmdError('Itinerario no válido.');
    if (items.length > LIMITS.itinerary) throw new CmdError(`Máximo ${LIMITS.itinerary} actividades.`);
    const prev = this.state.itinerary;
    const currentId = prev.items[prev.current]?.id;
    const gameIds = new Set(this.state.games.map((g) => g.id));
    const next = items
      .map((it) => {
        const activityId = Number.isInteger(it.activityId) && gameIds.has(it.activityId) ? it.activityId : null;
        return {
          id: Number.isInteger(it.id) ? it.id : this.state.nextId++,
          time: str(it.time, 5),
          title: str(it.title, 80),
          note: str(it.note, 120),
          activityId,
          activityPending: !activityId && bool(it.activityPending),
        };
      })
      .filter((it) => it.title);
    for (const it of next) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(it.time)) throw new CmdError(`Hora no válida en "${it.title}". Usa HH:MM.`);
    }
    next.sort((a, b) => a.time.localeCompare(b.time));
    prev.items = next;
    const idx = next.findIndex((it) => it.id === currentId);
    prev.current = idx;
    this.state.meta.sample = false;
  },

  'itinerary.current'({ index }) {
    const n = this.state.itinerary.items.length;
    this.state.itinerary.current = int(index, -1, n - 1, -1);
  },

  'participants.present'({ id, present }) {
    const p = this.state.participants.find((x) => x.id === id);
    if (!p) throw new CmdError('Participante no encontrado.');
    p.present = bool(present);
  },

  // La lista inicial: una línea por persona con su correo UNITRU. Quien ya está (mismo correo) conserva sus
  // puntos y solo cambia de nombre; nadie se quita desde aquí. Todo o nada: si una línea falla, no entra ninguna.
  'participants.import'({ text } = {}) {
    if (typeof text !== 'string' || !text.trim()) throw new CmdError('Pega la lista: un nombre y un correo UNITRU por línea.');
    if (text.length > 200_000) throw new CmdError('La lista es demasiado larga.');
    const { people, errors } = parseRoster(text);
    if (errors.length) {
      const shown = errors.slice(0, 4).join(' ');
      throw new CmdError(errors.length > 4 ? `${shown} Y ${errors.length - 4} más.` : shown);
    }
    if (!people.length) throw new CmdError('No encontré ningún correo @unitru.edu.pe en la lista.');
    const known = new Map(this.state.participants.map((p) => [normalizeEmail(p.email), p]));
    const fresh = people.filter((person) => !known.has(person.email));
    if (this.state.participants.length + fresh.length > LIMITS.participants) {
      throw new CmdError(`La lista pasa el límite de ${LIMITS.participants} participantes.`);
    }
    let renamed = 0;
    for (const person of people) {
      const current = known.get(person.email);
      if (!current) continue;
      if (current.name !== person.name) {
        current.name = person.name;
        renamed += 1;
      }
    }
    for (const person of fresh) {
      this.state.participants.push({ id: this.state.nextId++, name: person.name, email: person.email, present: true, points: 0, played: false });
    }
    return { added: fresh.length, renamed, same: people.length - fresh.length - renamed };
  },

  'participants.remove'({ id }) {
    if (activeMarket(this.state)) throw new CmdError('Cancela o liquida la apuesta antes de quitar participantes.');
    const i = this.state.participants.findIndex((x) => x.id === id);
    if (i < 0) throw new CmdError('Participante no encontrado.');
    this.state.participants.splice(i, 1);
  },

  'participants.points'({ id, delta }) {
    const d = int(delta, -100, 100, 0);
    if (!d) throw new CmdError('El ajuste es 0.');
    const p = this.state.participants.find((x) => x.id === id);
    if (!p) throw new CmdError('Participante no encontrado.');
    this.award([{ participantId: id, delta: d }], `${d > 0 ? '+' : ''}${d} a ${p.name}`);
  },

  'participants.resetPlayed'() {
    this.state.participants.forEach((p) => (p.played = false));
  },

  'games.set'({ games }) {
    if (!Array.isArray(games)) throw new CmdError('Juegos no válidos.');
    if (games.length > LIMITS.games) throw new CmdError(`Máximo ${LIMITS.games} juegos.`);
    const old = new Map(this.state.games.map((g) => [g.id, g]));
    const next = [];
    for (const g of games) {
      const name = str(g.name, 60);
      if (!name) continue;
      const mode = g.mode === 'teams' ? 'teams' : 'ffa';
      const pointsByPlace = Array.isArray(g.pointsByPlace)
        ? g.pointsByPlace.slice(0, 5).map((n) => int(n, 0, 100, 0))
        : [int(g.points, 0, 100, 1)];
      const type = ['juego', 'dinamica', 'reto'].includes(g.type) ? g.type : 'juego';
      const game = {
        id: Number.isInteger(g.id) ? g.id : this.state.nextId++,
        name,
        type,
        icon: normalizeActivityIcon(g.icon, type),
        desc: str(g.desc, 240),
        format: g.format === 'open' ? 'open' : 'draw',
        mode,
        players: int(g.players, 1, MAX_SLOTS, 4),
        teams: int(g.teams, 2, 8, 2),
        perTeam: int(g.perTeam, 1, 8, 2),
        points: pointsByPlace[0] ?? 0,
        pointsByPlace: pointsByPlace.length ? pointsByPlace : [0],
        participationPoints: int(g.participationPoints, 0, 100, 0),
        durationMin: int(g.durationMin, 0, 1440, 0),
        materials: str(g.materials, 240),
        played: old.get(g.id)?.played ?? false,
      };
      if (game.format === 'draw' && slotsOf(game) > MAX_SLOTS) throw new CmdError(`"${name}" necesita más de ${MAX_SLOTS} jugadores.`);
      next.push(game);
    }
    this.state.games = next;
    // Si se quita una actividad del catálogo, el bloque del itinerario deja de apuntar a ella.
    const ids = new Set(next.map((g) => g.id));
    for (const it of this.state.itinerary.items) {
      if (it.activityId && !ids.has(it.activityId)) it.activityId = null;
    }
    this.state.meta.sample = false;
  },

  'games.resetPlayed'() {
    this.state.games.forEach((g) => (g.played = false));
  },

  'settings.set'(p) {
    const s = this.state.settings;
    if (p.avoidLastGame !== undefined) s.avoidLastGame = bool(p.avoidLastGame);
    if (p.avoidRepeatPlayers !== undefined) s.avoidRepeatPlayers = bool(p.avoidRepeatPlayers);
    if (p.music !== undefined) s.music = bool(p.music);
    if (p.sfx !== undefined) s.sfx = bool(p.sfx);
    if (p.noel !== undefined) s.noel = bool(p.noel);
    if (p.surprises !== undefined) s.surprises = bool(p.surprises);
    if (p.duels !== undefined) s.duels = bool(p.duels);
    if (p.theme !== undefined) {
      if (!THEMES.includes(p.theme)) throw new CmdError('El tema debe ser auto, tarde o noche.');
      s.theme = p.theme;
    }
    if (p.nightFrom !== undefined || p.nightTo !== undefined) {
      const from = p.nightFrom ?? s.nightFrom;
      const to = p.nightTo ?? s.nightTo;
      if (toMinutes(from) === null || toMinutes(to) === null) throw new CmdError('Las horas de la noche van como HH:MM (por ejemplo 18:00).');
      if (!(toMinutes(from) < toMinutes(to))) throw new CmdError('La noche debe empezar antes de la hora en que queda cerrada.');
      s.nightFrom = from;
      s.nightTo = to;
    }
  },

  // Paso 1: sale la ruleta del juego.
  'draw.prepare'({ gameId, mode, format, players, teams, perTeam } = {}) {
    const { games, settings, participants } = this.state;
    if (this.state.draw && this.state.draw.phase !== 'result') {
      throw new CmdError('Ya hay una actividad transmitida. Ciérrala o cancélala antes de preparar otra.');
    }
    let game;
    let chosenBy;
    if (gameId === null || gameId === undefined || gameId === 'random') {
      game = pickGame(games, { avoidId: settings.avoidLastGame ? this.state.lastGameId : null, rng: this.rng });
      chosenBy = 'random';
    } else {
      game = games.find((g) => g.id === Number(gameId));
      if (!game) throw new CmdError('Actividad no encontrada.');
      chosenBy = 'manual';
    }
    const selectedFormat = format === 'open' ? 'open' : format === 'draw' ? 'draw' : game.format;
    const selected = {
      format: selectedFormat,
      mode: mode === 'teams' ? 'teams' : mode === 'ffa' ? 'ffa' : game.mode,
      players: int(players, 1, MAX_SLOTS, game.players),
      teams: int(teams, 2, 8, game.teams),
      perTeam: int(perTeam, 1, 8, game.perTeam),
    };
    const activity = { ...game, ...selected };
    if (selectedFormat === 'draw') {
      const need = slotsOf(activity);
      const present = participants.filter((p) => p.present).length;
      if (present < need) throw new CmdError(`"${game.name}" necesita ${need} jugadores y hay ${present} presentes.`);
      if (need > MAX_SLOTS) throw new CmdError(`"${game.name}" necesita más de ${MAX_SLOTS} jugadores.`);
    }
    this.state.draft = {
      gameId: game.id,
      chosenBy,
      ...selected,
      preparedAt: this.now(),
    };
  },

  'draw.game'({ gameId }) {
    const { games, settings } = this.state;
    let game;
    if (gameId === null || gameId === undefined || gameId === 'random') {
      game = pickGame(games, { avoidId: settings.avoidLastGame ? this.state.lastGameId : null, rng: this.rng });
    } else {
      game = games.find((g) => g.id === gameId);
      if (!game) throw new CmdError('Juego no encontrado.');
    }
    const pool = this.state.participants.filter((p) => p.present).length;
    if (pool < slotsOf(game)) {
      throw new CmdError(`"${game.name}" necesita ${slotsOf(game)} jugadores y hay ${pool} presentes.`);
    }
    const seq = (this.state.draw?.seq ?? 0) + 1;
    cancelGameMarket(this.state, this.state.draw?.roundId);
    this.state.draw = {
      roundId: this.state.nextId++,
      seq,
      phase: 'game',
      chosenBy: gameId === null || gameId === undefined || gameId === 'random' ? 'random' : 'manual',
      returnScene: this.state.scene,
      gameStartedAt: this.now(),
      playersStartedAt: null,
      game: { ...game },
      players: null,
      tie: null,
      winner: null,
      result: null,
    };
    this.state.lastGameId = game.id;
    this.state.scene = 'sorteo';
  },

  // Paso 2: salen las ruletas de jugadores. Se puede repetir mientras no haya ganador.
  // Con `tie: true` (o un `duel` con nombre) el operador pide un desempate; si no, sale solo con baja probabilidad.
  'draw.players'({ tie, duel } = {}) {
    const d = this.state.draw;
    if (!d || d.phase === 'result') throw new CmdError('Primero sortea un juego.');
    if (d.game.format === 'open') throw new CmdError('Las actividades abiertas no sortean jugadores.');
    if (activeMarket(this.state, 'game', d.roundId)) throw new CmdError('Cancela la apuesta antes de volver a sortear.');
    const asked = tie === true || DUEL_KINDS.includes(duel);
    const { players, tie: found } = pickDraw(this.state.participants, d.game, {
      avoidPlayed: this.state.settings.avoidRepeatPlayers,
      rng: this.rng,
      tie: asked ? true : this.state.settings.duels ? DUEL_CHANCE : false,
      duel,
    });
    d.players = players;
    d.tie = found;
    d.rerollSlot = null;
    d.phase = 'players';
    d.seq += 1;
    d.playersStartedAt = this.now();
    this.state.scene = 'sorteo';
  },

  // Re-sortea un solo cupo sin cambiar los demás participantes elegidos.
  'draw.rerollPlayer'({ slot } = {}) {
    const d = this.state.draw;
    if (!d || d.phase !== 'players' || !d.players?.length) {
      throw new CmdError('Primero sortea los jugadores.');
    }
    const idx = d.players.findIndex((p) => p.slot === Number(slot));
    if (idx < 0) throw new CmdError('Cupo no válido.');
    const used = new Set(d.players.map((p) => p.participantId));
    const pool = this.state.participants.filter(
      (p) => p.present && !used.has(p.id) && (!this.state.settings.avoidRepeatPlayers || !p.played),
    );
    if (!pool.length) throw new CmdError('No hay otro participante disponible para reemplazar.');
    const pick = pool[this.rng(pool.length)];
    d.players[idx] = { ...d.players[idx], participantId: pick.id, name: pick.name };
    d.tie = null;
    d.rerollSlot = d.players[idx].slot;
    d.seq += 1;
    d.playersStartedAt = this.now();
    this.state.scene = 'sorteo';
  },

  // Confirma a los participantes y pasa la pantalla a la escena de lucha.
  'draw.confirm'({ style } = {}) {
    const d = this.state.draw;
    if (!d || d.phase !== 'players' || !d.players?.length) {
      throw new CmdError('Primero sortea los jugadores.');
    }
    const fightStyle = FIGHT_STYLE_KEYS.includes(style)
      ? style
      : activityFightStyle(d.game);
    d.phase = 'fighting';
    d.fightStyle = fightStyle;
    d.fightingStartedAt = this.now();
    d.seq += 1;
    this.state.scene = 'sorteo';
    startActivitySong(this);
  },

  'draw.publish'({ participantIds } = {}) {
    const d = this.state.draw;
    if (!d || d.game.format !== 'open' || d.phase !== 'game') {
      throw new CmdError('Primero transmite una actividad abierta.');
    }
    if (participantIds !== undefined && !Array.isArray(participantIds)) throw new CmdError('Selecciona participantes válidos.');
    const selected = this.state.participants.filter((p) => p.present && (!participantIds || participantIds.includes(p.id)));
    if (participantIds && !selected.length) throw new CmdError('Selecciona quiénes participan antes de publicar.');
    d.openParticipantIds = selected.map((p) => p.id);
    d.phase = 'published';
    d.fightStyle = activityFightStyle(d.game);
    d.publishedAt = this.now();
    this.state.scene = 'sorteo';
    startActivitySong(this);
  },

  'draw.cancel'() {
    const d = this.state.draw;
    if (!this.state.draft && !d) throw new CmdError('No hay actividad que cancelar.');
    const returnScene = d?.returnScene;
    const hadPublicDraw = Boolean(d);
    this.state.draft = null;
    if (hadPublicDraw) {
      lowerSong(this);
      cancelGameMarket(this.state, d.roundId);
      this.state.draw = null;
      this.state.scene = returnScene && SCENES.includes(returnScene) ? returnScene : 'contador';
    }
  },

  'draw.redraw'({ gameId } = {}) {
    const previousDraw = this.state.draw;
    const previousDraft = this.state.draft;
    this.state.draw = null;
    this.state.draft = null;
    try {
      COMMANDS['draw.prepare'].call(this, { gameId });
      cancelGameMarket(this.state, previousDraw?.roundId);
      lowerSong(this);
    } catch (err) {
      this.state.draw = previousDraw;
      this.state.draft = previousDraft;
      throw err;
    }
  },

  'draw.close'({ placements, participantIds } = {}) {
    const d = this.state.draw;
    if (!d || !['players', 'fighting', 'published'].includes(d.phase)) throw new CmdError('La actividad todavía no está lista para cerrar.');
    if (!Array.isArray(placements) || !placements.some((p) => Number(p.place) === 1)) {
      throw new CmdError('Registra al menos un primer puesto antes de cerrar.');
    }
    if (d.phase === 'players' && !d.players?.length) throw new CmdError('No hay participantes sorteados.');
    const table = [...DEFAULT_POINTS_BY_PLACE];
    const allowed = new Set(d.game.format === 'draw'
      ? d.players.filter((p) => this.state.participants.some((person) => person.id === p.participantId)).map((p) => p.participantId)
      : (Array.isArray(participantIds) ? participantIds : d.openParticipantIds ?? [])
        .filter((id) => (!d.openParticipantIds || d.openParticipantIds.includes(id)) && this.state.participants.some((p) => p.id === id && p.present)));
    if (!allowed.size) throw new CmdError('Selecciona quiénes participaron en la actividad.');
    const resolved = [];
    const occupied = new Map();
    for (const raw of placements) {
      const place = Number(raw.place);
      if (!Number.isInteger(place) || place < 1 || place > 5) throw new CmdError('Puesto no válido.');
      let ids = [];
      let team = null;
      if (d.game.mode === 'teams' && d.game.format === 'draw') {
        team = raw.team;
        if (!Number.isInteger(team) || team < 0 || team >= d.game.teams) throw new CmdError('Equipo no válido.');
        ids = d.players.filter((p) => p.team === team).map((p) => p.participantId);
      } else {
        ids = Array.isArray(raw.participantIds) ? raw.participantIds : [];
      }
      if (!ids.length || ids.some((id) => !allowed.has(id))) throw new CmdError('El puesto incluye a alguien que no participó.');
      for (const id of ids) {
        const prior = occupied.get(id);
        if (prior !== undefined && prior !== place) throw new CmdError('Una persona no puede ocupar dos puestos distintos.');
        occupied.set(id, place);
      }
      resolved.push({ place, participantIds: [...new Set(ids)], team });
    }
    const uniqueByPlace = new Map();
    for (const placement of resolved) {
      const existing = uniqueByPlace.get(placement.place);
      if (existing) {
        if (placement.team !== existing.team) throw new CmdError('Ya hay un equipo en ese puesto.');
        existing.participantIds = [...new Set([...existing.participantIds, ...placement.participantIds])];
      } else {
        uniqueByPlace.set(placement.place, { ...placement });
      }
    }
    resolved.splice(0, resolved.length, ...uniqueByPlace.values());
    const first = resolved.find((p) => p.place === 1);
    const previousPhase = d.phase;
    const closeId = this.state.nextId++;
    const entryParticipants = [...allowed];
    const game = this.state.games.find((g) => g.id === d.game.id);
    const restorePlayed = {
      gameId: d.game.id,
      gamePlayed: game?.played ?? false,
      people: this.state.participants.filter((p) => allowed.has(p.id)).map((p) => [p.id, p.played]),
    };
    const closeLabel = d.game.name;
    const placeNames = ['1.º', '2.º', '3.º', '4.º', '5.º'];
    for (const placement of resolved) {
      const points = table[placement.place - 1] ?? 0;
      if (!points) continue;
      const changes = placement.participantIds.map((participantId) => ({ participantId, delta: points }));
      this.award(changes, `${closeLabel} · ${placeNames[placement.place - 1]}`, 'game', {
        gameId: d.game.id, closeId, place: placement.place,
      });
    }
    this.state.log.at(-1).restorePlayed = restorePlayed;
    const market = activeMarket(this.state, 'game', d.roundId);
    if (market) {
      const saved = { ...structuredClone(market), status: 'locked' };
      this.state.log.at(-1).restoreMarket = saved;
      const winners = first.participantIds.map((id) => optionId(id, first.team));
      finishMarket(this.state, market, [...new Set(winners)]);
    }
    for (const id of entryParticipants) {
      const person = this.state.participants.find((p) => p.id === id);
      if (person) person.played = true;
    }
    if (game) game.played = true;
    d.phase = 'result';
    lowerSong(this);
    d.winner = {
      type: first.team === null ? 'player' : 'team',
      team: first.team,
      participantIds: first.participantIds,
      points: table[0] ?? 0,
      entryId: this.state.log.findLast?.((e) => e.closeId === closeId)?.id ?? null,
    };
    const individualAwards = entryParticipants
      .map((id) => {
        const person = this.state.participants.find((p) => p.id === id);
        if (!person) return null;
        const place = occupied.get(id) ?? null;
        const team = d.players?.find((p) => p.participantId === id)?.team ?? null;
        const delta = place ? table[place - 1] ?? 0 : 0;
        return { participantId: id, name: person.name, team, place, delta, totalPoints: totalPoints(person) };
      })
      .filter(Boolean)
      .sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || b.totalPoints - a.totalPoints || a.name.localeCompare(b.name, 'es'));

    d.result = {
      placements: resolved,
      participantIds: entryParticipants,
      pointsByPlace: table,
      participationPoints: 0,
      individualAwards,
      closeId,
      closedAt: this.now(),
      previousPhase,
      advanceAt: this.now() + RESULT_TIMING.victory + RESULT_TIMING.summary,
    };
    this.state.scene = 'sorteo';
  },

  'draw.undoClose'() {
    const closeId = this.state.draw?.result?.closeId;
    if (!closeId) throw new CmdError('No hay un cierre que deshacer.');
    const entries = this.state.log.filter((e) => e.closeId === closeId);
    const label = this.reverseEntries(entries);
    const d = this.state.draw;
    if (!entries.length) {
      d.phase = d.game.format === 'open' ? 'published' : d.fightingStartedAt ? 'fighting' : 'players';
      d.winner = null;
      d.result = { ...d.result, closeId: null, closedAt: null };
    }
    this.state.scene = 'sorteo';
    raiseSong(this);
    return label;
  },

  'draw.winner'({ type, participantId, team }) {
    const d = this.state.draw;
    if (!d || !['players', 'fighting'].includes(d.phase) || !d.players) throw new CmdError('Todavía no hay jugadores sorteados.');
    if ((type === 'team') !== (d.game.mode === 'teams')) throw new CmdError('El ganador debe coincidir con el formato de la actividad.');
    const winner = type === 'team' ? { team } : { participantIds: [participantId] };
    COMMANDS['draw.close'].call(this, { placements: [{ place: 1, ...winner }] });
  },

  // ---- música de fondo: lo que hace el operador desde /control ----

  // Sin pista: reanuda si está en pausa o, si estaba detenida, empieza una cola nueva al azar (sin empezar por la
  // última que sonó). Con pista: empieza por esa y sigue al azar.
  'song.play'({ track } = {}) {
    const song = this.state.song;
    if (track !== undefined && track !== null) {
      if (!libraryOf(this).some((t) => t.name === track)) throw new CmdError('Esa canción no está en la biblioteca.');
      startSong(this, { first: track });
      return;
    }
    if (song.status === 'playing') return;
    if (song.status === 'paused') {
      Object.assign(song, { status: 'playing', at: this.now(), seq: song.seq + 1 });
      return;
    }
    if (!startSong(this, { avoid: song.track })) throw new CmdError('La biblioteca no tiene canciones.');
  },

  'song.pause'() {
    if (this.state.song.status !== 'playing') throw new CmdError('No hay una canción sonando.');
    anchorSong(this, { status: 'paused' });
  },

  // Detenerla es lo único que apaga la música: terminar una actividad solo baja el volumen.
  'song.stop'() {
    if (this.state.song.status === 'stopped') throw new CmdError('La canción ya está detenida.');
    stopSong(this);
  },

  // Mueve la canción que suena a un segundo de ella (no más allá de su final).
  'song.seek'({ seconds } = {}) {
    const song = this.state.song;
    if (song.status === 'stopped') throw new CmdError('Reproduce una canción antes de moverla.');
    const to = Number(seconds);
    if (!Number.isFinite(to) || to < 0 || to > SONG_SEEK_MAX) throw new CmdError('Escribe un tiempo válido, por ejemplo 1:30.');
    const live = songNow(song, this.now());
    if (live?.dur && to > live.dur) throw new CmdError(`Esa canción dura ${formatTime(live.dur)}.`);
    anchorSong(this, { pos: to });
  },

  'song.rate'({ rate } = {}) {
    const next = Number(rate);
    if (!Number.isFinite(next) || next < SONG_RATE.min || next > SONG_RATE.max) {
      throw new CmdError(`La velocidad va de ${SONG_RATE.min}× a ${SONG_RATE.max}×.`);
    }
    anchorSong(this, { rate: next });
  },

  // Pasa a otra canción con el fundido de siempre: la pedida o, sin pedir ninguna, la que anuncia «Siguiente».
  // Si no sonaba nada, empieza una cola al azar.
  'song.change'({ track } = {}) {
    const song = this.state.song;
    if (track !== undefined && track !== null) {
      if (!libraryOf(this).some((t) => t.name === track)) throw new CmdError('Esa canción no está en la biblioteca.');
      startSong(this, { first: track });
      return;
    }
    if (song.status === 'stopped' || !song.queue.length) {
      if (!startSong(this, { avoid: song.track })) throw new CmdError('La carpeta musica-fondo no tiene canciones.');
      return;
    }
    const live = songNow(song, this.now());
    const to = (live.index + 1) % song.queue.length;
    Object.assign(song, { i: to, track: song.tracks[song.queue[to]].name, pos: 0, at: this.now(), status: 'playing', seq: song.seq + 1 });
  },

  // El nivel de la música: `value` de 0 a 1 es el que fija el operador y `lowered` dice si está en su nivel bajo
  // (donde queda sola al terminar una actividad) o en el normal. No mueve la canción.
  'song.volume'({ value, lowered } = {}) {
    const song = this.state.song;
    if (value === undefined && lowered === undefined) throw new CmdError('Indica el volumen.');
    if (value !== undefined) {
      const level = Number(value);
      if (!Number.isFinite(level) || level < 0 || level > 1) throw new CmdError('El volumen va de 0 a 100 %.');
      song.volume = Math.round(level * 100) / 100;
    }
    if (lowered !== undefined) song.lowered = bool(lowered);
  },

  'leaderboard.set'({ top }) {
    this.state.leaderboard.top = int(top, 3, 15, 10);
    this.state.leaderboard.fromResult = false;
  },

  'leaderboard.reset'() {
    if (activeMarket(this.state)) throw new CmdError('Cancela o liquida la apuesta antes de reiniciar los puntajes.');
    this.state.participants.forEach((p) => {
      p.points = 0;
      p.played = false;
    });
    this.state.games.forEach((g) => (g.played = false));
    this.state.log = [];
    this.state.draw = null;
    this.state.lastGameId = null;
  },

  'points.undo'() {
    this.undoLast();
  },

  'points.adjust'({ id, delta, note } = {}) {
    const d = int(delta, -100, 100, 0);
    if (!d) throw new CmdError('El ajuste debe ser distinto de 0 y estar entre -100 y 100.');
    const reason = str(note, 120);
    if (!reason) throw new CmdError('Escribe el motivo del ajuste.');
    const person = this.state.participants.find((p) => p.id === id);
    if (!person) throw new CmdError('Participante no encontrado.');
    this.award([{ participantId: id, delta: d }], `Ajuste manual: ${reason}`, 'manual', { note: reason });
  },

  'prizes.set'({ items }) {
    if (!Array.isArray(items)) throw new CmdError('Premios no válidos.');
    if (items.length > LIMITS.prizes) throw new CmdError(`Máximo ${LIMITS.prizes} premios.`);
    const old = new Map(this.state.prizes.map((p) => [p.id, p]));
    let nextId = this.state.nextId;
    const next = items
      .map((it) => ({
        id: Number.isInteger(it.id) ? it.id : nextId++,
        title: str(it.title, 60),
        winner: str(it.winner, 60),
        runnerUp: it.runnerUp === undefined ? old.get(it.id)?.runnerUp ?? '' : str(it.runnerUp, 60),
        winnerImage: old.get(it.id)?.winnerImage ?? null,
        runnerUpImage: old.get(it.id)?.runnerUpImage ?? null,
        winnerSticker: old.get(it.id)?.winnerSticker,
        runnerUpSticker: old.get(it.id)?.runnerUpSticker,
        revealed: old.get(it.id)?.revealed ?? false,
        revealedAt: old.get(it.id)?.revealedAt,
        announced: old.get(it.id)?.announced,
      }))
      .filter((it) => it.title);
    for (const market of this.state.markets.filter((m) => m.kind === 'prize' && isActiveMarket(m))) {
      const before = old.get(market.targetId);
      const after = next.find((p) => p.id === market.targetId);
      if (!before || !after || before.title !== after.title || before.winner !== after.winner || before.runnerUp !== after.runnerUp) {
        throw new CmdError('Cancela o liquida la apuesta de la categoría antes de cambiarla.');
      }
    }
    this.state.nextId = nextId;
    this.state.prizes = next;
    const selected = next.find((prize) => prize.id === this.state.selectedPrizeId);
    if (!selected) {
      this.state.selectedPrizeId = null;
      this.state.selectedPrizeWinnerSide = null;
      delete this.state.prizeRevealAt;
    } else if (!selected.winner) {
      delete this.state.prizeRevealAt;
    }
  },

  'prizes.select'({ id }) {
    const prize = this.state.prizes.find((item) => item.id === id);
    if (!prize) throw new CmdError('Premio no encontrado.');
    if (this.state.selectedPrizeId !== prize.id) {
      this.state.selectedPrizeWinnerSide = this.rng(2) === 0 ? 'left' : 'right';
      delete this.state.prizeRevealAt;
    }
    this.state.selectedPrizeId = prize.id;
    this.state.scene = 'premios';
  },

  'prizes.reveal'({ id, revealed }) {
    const p = this.state.prizes.find((item) => item.id === this.state.selectedPrizeId);
    if (!p || p.id !== id) throw new CmdError('Selecciona la categoría que quieres revelar.');
    if (revealed && !p.winner) throw new CmdError('Ese premio no tiene ganador escrito todavía.');
    if (revealed === true) {
      if (!p.revealed) {
        this.state.prizeRevealAt ??= this.now() + PRIZE_TIMING.roll;
        const market = activeMarket(this.state, 'prize', id);
        if (market) market.status = 'locked';
      }
    } else {
      delete this.state.prizeRevealAt;
      delete p.revealedAt;
      if (p.revealed) p.announced = true;
      p.revealed = false;
    }
    this.state.scene = 'premios';
  },

  'prizes.photo'({ id, position, key }) {
    const prize = this.state.prizes.find((item) => item.id === id);
    if (!prize) throw new CmdError('Premio no encontrado.');
    if (!Object.hasOwn(PRIZE_MEDIA_FIELDS, position) || !/^[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(key)) {
      throw new CmdError('Imagen no válida.');
    }
    prize[PRIZE_MEDIA_FIELDS[position]] = key;
    this.flush();
  },

  'prizes.sticker.remove'({ id, position }) {
    const prize = this.state.prizes.find((item) => item.id === id);
    if (!prize || !['winnerSticker', 'runnerUpSticker'].includes(position)) throw new CmdError('Sticker no válido.');
    delete prize[position];
  },

  'bets.open'({ kind, targetId }) {
    if (kind === 'prize') {
      const prize = this.state.prizes.find((p) => p.id === targetId);
      if (!prize || !prizeBetEligible(prize.title)) throw new CmdError('Esta categoría no admite apuestas.');
      if (prize.revealed || prize.announced || (this.state.selectedPrizeId === prize.id && this.state.prizeRevealAt)) {
        throw new CmdError('La revelación de esta categoría ya empezó.');
      }
      if (activeMarket(this.state, 'prize', targetId)) throw new CmdError('Ya hay una apuesta para esta categoría.');
      if (!prize.winner || !prize.runnerUp || prize.winner.toLowerCase() === prize.runnerUp.toLowerCase()) {
        throw new CmdError('Guarda dos finalistas distintos antes de abrir las apuestas.');
      }
      const winningIndex = this.rng(2);
      const names = winningIndex === 0 ? [prize.winner, prize.runnerUp] : [prize.runnerUp, prize.winner];
      const options = names.map((label, index) => ({ id: `f${index + 1}`, label }));
      this.state.markets.push({
        id: this.state.nextId++, kind, targetId, title: prize.title, options,
        prizeWinnerOption: options[winningIndex].id, status: 'open', bets: [],
      });
      return;
    }
    if (kind !== 'game') throw new CmdError('Tipo de apuesta no válido.');
    if (activeMarket(this.state, 'game')) throw new CmdError('Ya hay una apuesta de actividad en curso.');
    const draw = this.state.draw;
    if (!draw || !['fighting', 'published'].includes(draw.phase)) throw new CmdError('Primero confirma los participantes o publica la actividad.');
    const options = gameOptions(draw, this.state.participants);
    if (options.length < 2) throw new CmdError('Se necesitan dos o más opciones para abrir una apuesta.');
    this.state.markets.push({ id: this.state.nextId++, kind, targetId: draw.roundId, title: draw.game.name, options, status: 'open', bets: [] });
  },

  'bets.lock'({ id }) {
    const market = this.state.markets.find((entry) => entry.id === id);
    if (!market || market.status !== 'open') throw new CmdError('La apuesta ya está cerrada.');
    market.status = 'locked';
  },

  'bets.cancel'({ id }) {
    const market = this.state.markets.find((entry) => entry.id === id);
    if (!market || !isActiveMarket(market)) throw new CmdError('La apuesta ya terminó.');
    finishMarket(this.state, market);
  },

  'trivia.config'({ durationSec } = {}) {
    if (durationSec === 'auto' || durationSec === null || durationSec === 0) {
      this.state.trivia.durationMode = 'auto';
      return;
    }
    this.state.trivia.durationMode = 'fixed';
    this.state.trivia.durationSec = clampDuration(durationSec);
  },

  'trivia.start'({ index } = {}) {
    const trivia = this.state.trivia;
    if (trivia.phase === 'question') {
      throw new CmdError('Primero revela o cierra la pregunta en curso.');
    }
    const target = index === undefined || index === null ? nextUnplayedIndex(trivia) : Math.trunc(Number(index));
    if (!Number.isInteger(target) || target < 0 || target >= TRIVIA_QUESTIONS.length) {
      throw new CmdError('No quedan preguntas pendientes. Puedes elegir una o reiniciar la Trivia.');
    }
    const q = TRIVIA_QUESTIONS[target];
    const sec = trivia.durationMode === 'fixed' ? trivia.durationSec : triviaDurationFor(q.difficulty);
    const now = this.now();
    trivia.questionIndex = target;
    trivia.phase = 'question';
    trivia.startedAt = now;
    trivia.endsAt = now + sec * 1000;
    trivia.answers = {};
    trivia.lastResult = null;
    this.state.scene = 'trivia';
  },

  'trivia.reveal'() {
    if (this.state.trivia.phase !== 'question') throw new CmdError('No hay una pregunta activa para revelar.');
    this.revealTrivia();
    this.state.scene = 'trivia';
  },

  'trivia.podium'() {
    if (this.state.trivia.phase === 'question') this.revealTrivia();
    this.state.trivia.phase = 'podium';
    this.state.trivia.startedAt = null;
    this.state.trivia.endsAt = null;
    this.state.scene = 'trivia';
  },

  'trivia.idle'() {
    if (this.state.trivia.phase === 'question') this.revealTrivia();
    this.state.trivia.phase = 'idle';
    this.state.trivia.startedAt = null;
    this.state.trivia.endsAt = null;
    this.state.scene = 'trivia';
  },

  'trivia.reset'() {
    const { durationSec, durationMode } = this.state.trivia;
    this.state.trivia = initialTrivia(durationSec, durationMode);
  },
};
