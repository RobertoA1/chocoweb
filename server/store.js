import { EventEmitter } from 'node:events';
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { SCENES, MAX_SLOTS, DUEL_KINDS, slotsOf } from '../public/js/shared.js';
import { THEMES, DEFAULT_FROM, DEFAULT_TO, toMinutes } from '../public/js/palette.js';
import { DrawError, pickGame, pickDraw, DUEL_CHANCE, secureRng } from './draw.js';

export class CmdError extends Error {}

const LIMITS = { participants: 500, itinerary: 60, games: 50, prizes: 40, log: 200 };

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

// `theme` y las horas mandan los colores navideños de /pantalla (ver public/js/palette.js).
const SETTING_DEFAULTS = {
  avoidRepeatGames: true,
  avoidRepeatPlayers: false,
  music: true,
  sfx: true,
  noel: true,
  surprises: true,
  theme: 'auto',
  nightFrom: DEFAULT_FROM,
  nightTo: DEFAULT_TO,
};

function seedState(now = Date.now()) {
  // Mañana a las 09:00 en Lima (UTC-5).
  const d = new Date(now + 24 * 3600 * 1000);
  const startsAt = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 14, 0, 0)).toISOString();
  const names = [
    'Lucía Quispe', 'Mateo Rojas', 'Camila Vera', 'Diego Salas', 'Valeria Huamán', 'Sebastián Cruz',
    'Andrea Paredes', 'Joaquín Torres', 'Daniela Mendoza', 'Rodrigo León', 'Fernanda Ríos', 'Gabriel Castro',
    'Mariana Soto', 'Adrián Flores', 'Sofía Alva', 'Bruno Chávez', 'Renata Ortiz', 'Thiago Medina',
    'Alejandra Núñez', 'Santiago Ponce', 'Paula Cabrera', 'Nicolás Vargas', 'Isabella Reyes', 'Emilio Navarro',
  ];
  const participants = names.map((name, i) => ({ id: i + 1, name, present: true, points: 0, played: false }));
  return {
    v: 1,
    rev: 0,
    nextId: 1000,
    meta: { sample: true },
    event: { name: 'Chocolatada de Sistemas', startsAt, tz: 'America/Lima' },
    scene: 'contador',
    itinerary: {
      current: -1,
      items: [
        { id: 1, time: '09:00', title: 'Registro y bienvenida', note: '' },
        { id: 2, time: '09:30', title: 'Apertura', note: '' },
        { id: 3, time: '10:00', title: 'Juegos, ronda 1', note: '' },
        { id: 4, time: '11:00', title: 'Chocolatada', note: '' },
        { id: 5, time: '11:30', title: 'Juegos, ronda 2', note: '' },
        { id: 6, time: '12:30', title: 'Premios Sistemas', note: '' },
        { id: 7, time: '13:00', title: 'Cierre', note: '' },
      ],
    },
    participants,
    games: [
      { id: 1, name: 'Mecanografía a contrarreloj', mode: 'ffa', players: 4, teams: 2, perTeam: 2, points: 3, played: false },
      { id: 2, name: 'Depura el código', mode: 'teams', players: 6, teams: 2, perTeam: 3, points: 2, played: false },
      { id: 3, name: 'Adivina el output', mode: 'ffa', players: 5, teams: 2, perTeam: 2, points: 2, played: false },
      { id: 4, name: 'Pictionary de tecnología', mode: 'teams', players: 6, teams: 3, perTeam: 2, points: 2, played: false },
      { id: 5, name: 'Preguntas de redes', mode: 'ffa', players: 3, teams: 2, perTeam: 2, points: 3, played: false },
    ],
    settings: { ...SETTING_DEFAULTS, duels: true },
    draw: null,
    leaderboard: { top: 10 },
    prizes: [],
    log: [],
  };
}

export class Store extends EventEmitter {
  constructor({ dir, rng = secureRng, now = () => Date.now() } = {}) {
    super();
    this.rng = rng;
    this.now = now;
    this.file = dir ? join(dir, 'state.json') : null;
    this.timer = null;
    this.state = this.#load() ?? seedState(now());
    this.#normalize();
  }

  #load() {
    if (!this.file || !existsSync(this.file)) return null;
    try {
      return JSON.parse(readFileSync(this.file, 'utf8'));
    } catch (err) {
      console.error('[chocoweb] state.json ilegible, arranco con datos de ejemplo:', err.message);
      return null;
    }
  }

  #normalize() {
    const s = this.state;
    s.rev ||= 0;
    s.log ||= [];
    s.prizes ||= [];
    s.settings = { ...SETTING_DEFAULTS, ...s.settings };
    if (!THEMES.includes(s.settings.theme)) s.settings.theme = SETTING_DEFAULTS.theme;
    const from = toMinutes(s.settings.nightFrom);
    const to = toMinutes(s.settings.nightTo);
    if (from === null || to === null || from >= to) {
      s.settings.nightFrom = DEFAULT_FROM;
      s.settings.nightTo = DEFAULT_TO;
    }
    s.leaderboard ||= { top: 10 };
    if (!SCENES.includes(s.scene)) s.scene = 'contador';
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

  #changed() {
    this.state.rev += 1;
    this.emit('change');
    if (!this.file) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 250);
  }

  #id() {
    return this.state.nextId++;
  }

  // Vista que se manda por el socket. La pantalla pública no recibe el historial de puntos.
  view({ control = false } = {}) {
    const { log, nextId, ...rest } = this.state;
    return control ? { ...rest, log } : rest;
  }

  apply(name, p = {}) {
    const fn = COMMANDS[name];
    if (!fn) throw new CmdError(`Comando desconocido: ${name}`);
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

  undoLast() {
    const entry = this.state.log.pop();
    if (!entry) throw new CmdError('No hay nada que deshacer.');
    for (const c of entry.changes) {
      const person = this.state.participants.find((x) => x.id === c.participantId);
      if (person) person.points -= c.delta;
    }
    if (entry.kind === 'draw' && entry.restore) {
      const { gameId, playerIds } = entry.restore;
      const game = this.state.games.find((g) => g.id === gameId);
      if (game) game.played = entry.restore.gamePlayed;
      for (const id of playerIds) {
        const person = this.state.participants.find((x) => x.id === id);
        if (person) person.played = false;
      }
      if (this.state.draw?.winner?.entryId === entry.id) {
        this.state.draw.phase = 'players';
        this.state.draw.winner = null;
      }
    }
    return entry.label;
  }
}

const COMMANDS = {
  'scene.set'({ scene }) {
    if (!SCENES.includes(scene)) throw new CmdError('Escena no válida.');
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
    const next = items
      .map((it) => ({
        id: Number.isInteger(it.id) ? it.id : this.state.nextId++,
        time: str(it.time, 5),
        title: str(it.title, 80),
        note: str(it.note, 120),
      }))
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

  'participants.import'({ text, mode }) {
    if (typeof text !== 'string') throw new CmdError('Texto no válido.');
    const seen = new Set();
    const names = [];
    for (const raw of text.split(/\r?\n/)) {
      const n = str(raw.replace(/^[\s\-*•\d.)]+(?=\p{L})/u, ''), 60);
      const key = n.toLocaleLowerCase('es');
      if (n && !seen.has(key)) {
        seen.add(key);
        names.push(n);
      }
    }
    if (!names.length) throw new CmdError('No encontré nombres en el texto.');
    let list = mode === 'replace' ? [] : this.state.participants;
    if (mode === 'replace') {
      this.state.draw = null;
      this.state.log = [];
    }
    const existing = new Set(list.map((p) => p.name.toLocaleLowerCase('es')));
    for (const n of names) {
      if (existing.has(n.toLocaleLowerCase('es'))) continue;
      list.push({ id: this.state.nextId++, name: n, present: true, points: 0, played: false });
    }
    if (list.length > LIMITS.participants) throw new CmdError(`Máximo ${LIMITS.participants} participantes.`);
    this.state.participants = list;
    this.state.meta.sample = false;
  },

  'participants.present'({ id, present }) {
    const p = this.state.participants.find((x) => x.id === id);
    if (!p) throw new CmdError('Participante no encontrado.');
    p.present = bool(present);
  },

  'participants.remove'({ id }) {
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
      const game = {
        id: Number.isInteger(g.id) ? g.id : this.state.nextId++,
        name,
        mode,
        players: int(g.players, 1, MAX_SLOTS, 4),
        teams: int(g.teams, 2, 8, 2),
        perTeam: int(g.perTeam, 1, 8, 2),
        points: int(g.points, 1, 100, 1),
        played: old.get(g.id)?.played ?? false,
      };
      if (slotsOf(game) > MAX_SLOTS) throw new CmdError(`"${name}" necesita más de ${MAX_SLOTS} jugadores.`);
      next.push(game);
    }
    this.state.games = next;
    this.state.meta.sample = false;
  },

  'games.resetPlayed'() {
    this.state.games.forEach((g) => (g.played = false));
  },

  'settings.set'(p) {
    const s = this.state.settings;
    if (p.avoidRepeatGames !== undefined) s.avoidRepeatGames = bool(p.avoidRepeatGames);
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
  'draw.game'({ gameId }) {
    const { games, settings } = this.state;
    let game;
    if (gameId === null || gameId === undefined || gameId === 'random') {
      game = pickGame(games, { avoidRepeat: settings.avoidRepeatGames, rng: this.rng });
    } else {
      game = games.find((g) => g.id === gameId);
      if (!game) throw new CmdError('Juego no encontrado.');
    }
    const pool = this.state.participants.filter((p) => p.present).length;
    if (pool < slotsOf(game)) {
      throw new CmdError(`"${game.name}" necesita ${slotsOf(game)} jugadores y hay ${pool} presentes.`);
    }
    const seq = (this.state.draw?.seq ?? 0) + 1;
    this.state.draw = {
      seq,
      phase: 'game',
      gameStartedAt: this.now(),
      playersStartedAt: null,
      game: { ...game },
      players: null,
      tie: null,
      winner: null,
    };
    this.state.scene = 'sorteo';
  },

  // Paso 2: salen las ruletas de jugadores. Se puede repetir mientras no haya ganador.
  // Con `tie: true` (o un `duel` con nombre) el operador pide un desempate; si no, sale solo con baja probabilidad.
  'draw.players'({ tie, duel } = {}) {
    const d = this.state.draw;
    if (!d || d.phase === 'result') throw new CmdError('Primero sortea un juego.');
    const asked = tie === true || DUEL_KINDS.includes(duel);
    const { players, tie: found } = pickDraw(this.state.participants, d.game, {
      avoidPlayed: this.state.settings.avoidRepeatPlayers,
      rng: this.rng,
      tie: asked ? true : this.state.settings.duels ? DUEL_CHANCE : false,
      duel,
    });
    d.players = players;
    d.tie = found;
    d.phase = 'players';
    d.seq += 1;
    d.playersStartedAt = this.now();
    this.state.scene = 'sorteo';
  },

  'draw.winner'({ type, participantId, team }) {
    const d = this.state.draw;
    if (!d || d.phase !== 'players' || !d.players) throw new CmdError('Todavía no hay jugadores sorteados.');
    let ids;
    let label;
    if (type === 'team') {
      if (d.game.mode !== 'teams') throw new CmdError('Este juego no es por equipos.');
      ids = d.players.filter((x) => x.team === team).map((x) => x.participantId);
      if (!ids.length) throw new CmdError('Equipo no encontrado.');
      label = `${d.game.name}: ganó el equipo ${String.fromCharCode(65 + team)}`;
    } else {
      const w = d.players.find((x) => x.participantId === participantId);
      if (!w) throw new CmdError('Ese jugador no está en la partida.');
      ids = [w.participantId];
      label = `${d.game.name}: ganó ${w.name}`;
    }
    const game = this.state.games.find((g) => g.id === d.game.id);
    const restore = {
      gameId: d.game.id,
      gamePlayed: game?.played ?? false,
      playerIds: d.players.map((x) => x.participantId).filter((id) => !this.state.participants.find((p) => p.id === id)?.played),
    };
    const entry = this.award(ids.map((participantId) => ({ participantId, delta: d.game.points })), label, 'draw', { restore });
    if (game) game.played = true;
    for (const x of d.players) {
      const person = this.state.participants.find((p) => p.id === x.participantId);
      if (person) person.played = true;
    }
    d.phase = 'result';
    d.winner = {
      type: type === 'team' ? 'team' : 'player',
      team: type === 'team' ? team : null,
      participantIds: ids,
      points: d.game.points,
      entryId: entry?.id ?? null,
    };
  },

  'draw.close'() {
    this.state.draw = null;
  },

  'leaderboard.set'({ top }) {
    this.state.leaderboard.top = int(top, 3, 15, 10);
  },

  'leaderboard.reset'() {
    this.state.participants.forEach((p) => {
      p.points = 0;
      p.played = false;
    });
    this.state.games.forEach((g) => (g.played = false));
    this.state.log = [];
    this.state.draw = null;
  },

  'points.undo'() {
    this.undoLast();
  },

  'prizes.set'({ items }) {
    if (!Array.isArray(items)) throw new CmdError('Premios no válidos.');
    if (items.length > LIMITS.prizes) throw new CmdError(`Máximo ${LIMITS.prizes} premios.`);
    const old = new Map(this.state.prizes.map((p) => [p.id, p]));
    this.state.prizes = items
      .map((it) => ({
        id: Number.isInteger(it.id) ? it.id : this.state.nextId++,
        title: str(it.title, 60),
        winner: str(it.winner, 60),
        revealed: old.get(it.id)?.revealed ?? false,
      }))
      .filter((it) => it.title);
  },

  'prizes.reveal'({ id, revealed }) {
    const p = this.state.prizes.find((x) => x.id === id);
    if (!p) throw new CmdError('Premio no encontrado.');
    if (revealed && !p.winner) throw new CmdError('Ese premio no tiene ganador escrito todavía.');
    p.revealed = bool(revealed);
  },
};
