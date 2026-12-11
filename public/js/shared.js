// Constantes y utilidades que comparten el servidor y los dos clientes.

export const SCENES = ['contador', 'itinerario', 'sorteo', 'leaderboard', 'premios', 'confesiones', 'trivia'];

export const SCENE_LABEL = {
  contador: 'Contador',
  itinerario: 'Itinerario',
  sorteo: 'Sorteo',
  leaderboard: 'Leaderboard',
  premios: 'Premios Sistemas',
  confesiones: 'Confesiones',
  trivia: 'Trivia',
};

export function activityTypeKey(type) {
  if (type === 'dinamica' || type === 'dinámica') return 'dinamica';
  return ['juego', 'reto'].includes(type) ? type : 'juego';
}

export function activityTypeLabel(type) {
  return { juego: 'juego', dinamica: 'dinámica', reto: 'reto' }[activityTypeKey(type)];
}

// Duración de los giros en milisegundos. El servidor marca cuándo empieza cada giro;
// las pantallas animan hasta el resultado que el servidor ya decidió.
export const SPIN = {
  game: 4200,
  player: 3600,
  stagger: 520,
};

export const MAX_SLOTS = 16;
export const DEFAULT_POINTS_BY_PLACE = [100, 50, 25, 0];
export const STARTING_POINTS = 1000;
export const RESULT_TIMING = { impact: 780, victory: 4200, summary: 5800 };
export const PRIZE_TIMING = { roll: 5000, victory: 2400, entrance: 440, cueLag: 1200 };
export const CONFESSION_TIMING = { step: 80, pick: 800, react: 2160, toss: 3520, land: 4160, cycle: 4800 };
export const TRIVIA_TIMING = { defaultSec: 20, minSec: 10, maxSec: 60 };
export const TRIVIA_DURATION_BY_DIFFICULTY = { facil: 20, media: 30, dificil: 40 };
export const TRIVIA_POINTS = { min: 15, max: 30 };

export function triviaDurationFor(difficulty) {
  return TRIVIA_DURATION_BY_DIFFICULTY[difficulty] ?? TRIVIA_TIMING.defaultSec;
}

// Puntaje por respuesta correcta de Trivia según rapidez (determinista en servidor).
export function triviaPointsFor(elapsedMs, durationMs) {
  const dur = Math.max(1000, Number(durationMs) || TRIVIA_TIMING.defaultSec * 1000);
  const ratio = Math.min(1, Math.max(0, 1 - Math.max(0, Number(elapsedMs) || 0) / dur));
  return Math.round(TRIVIA_POINTS.min + (TRIVIA_POINTS.max - TRIVIA_POINTS.min) * ratio);
}

// Desempates. A veces dos candidatos se quedan con un solo cupo y lo deciden en un duelo a pantalla completa.
// El servidor elige quién gana y qué duelo toca; /pantalla solo lo anima. `ms` es lo que dura el duelo entero
// (entrada y salida incluidas), igual en todas las pantallas para que sigan sincronizadas.
// Cada duelo es un arranque dramático (DUEL.lead: cartel de empate, presentación, cara a cara con el latido) y el guion
// de la pelea. ms es todo el duelo, con las dos cortinas; beat es el latido del cara a cara, en ms.
const LEAD = 2600;
export const DUELS = {
  vaqueros: { label: 'Vaqueros', ms: 9500 + LEAD, beat: 900 },
  samurai: { label: 'Samurái', ms: 10000 + LEAD, beat: 1100 },
  tanques: { label: 'Tanques', ms: 10000 + LEAD, beat: 650 },
  magos: { label: 'Magos', ms: 10000 + LEAD, beat: 800 },
  nieve: { label: 'Bolas de nieve', ms: 10000 + LEAD, beat: 600 },
  sumo: { label: 'Sumo', ms: 10000 + LEAD, beat: 860 },
};
export const DUEL_KINDS = Object.keys(DUELS);
export const FIGHT_STYLES = {
  espadas: 'Duelo de espadas',
  magia: 'Batalla mágica',
  nieve: 'Guerra de nieve',
  relampago: 'Asalto relámpago',
  super: 'Choque titánico',
  teclado: 'Mecanografía',
  codigo: 'Código en acción',
  dibujo: 'Dibujo a contrarreloj',
  redes: 'Conexión de redes',
  mimica: 'Mímica',
  regalos: 'Torre de regalos',
  trivia: 'Ronda de preguntas',
  dados: 'Desafío de dados',
};
export const FIGHT_STYLE_KEYS = Object.keys(FIGHT_STYLES);
const ACTIVITY_FIGHTS = {
  keyboard: 'teclado', bug: 'codigo', terminal: 'codigo', brush: 'dibujo',
  network: 'redes', mask: 'mimica', gift: 'regalos', bolt: 'relampago',
  joystick: 'trivia', dice: 'dados',
};
export function activityFightStyle(game) {
  const title = game?.name ?? '';
  if (/espadas?|esgrima/i.test(title)) return 'espadas';
  if (/magia|mágic|magos/i.test(title)) return 'magia';
  if (/nieve/i.test(title)) return 'nieve';
  if (/relámpago|rayos/i.test(title)) return 'relampago';
  if (/tit[aá]n/i.test(title)) return 'super';
  if (/atajos|mecanograf[ií]a/i.test(title)) return 'teclado';
  return ACTIVITY_FIGHTS[game?.icon] ?? 'espadas';
}
export const DUEL = {
  lead: LEAD, // lo que se agrega al guion de cada duelo para el arranque dramático
  chance: 0.1, // probabilidad de que un sorteo de jugadores traiga un desempate
  beat: 1400, // cuánto se ve la ruleta atascada entre los dos nombres antes del duelo
  respin: 1800, // la ruleta vuelve a girar y se queda en el ganador
};

export function slotsOf(game) {
  return game.mode === 'teams' ? game.teams * game.perTeam : game.players;
}

export function playersSpinMs(count) {
  return SPIN.player + SPIN.stagger * Math.max(0, count - 1);
}

// Desde que empieza el sorteo de jugadores hasta que todo queda quieto: giros, y si hay empate, el duelo y el giro final.
export function playersSettleMs(d) {
  if (Number.isInteger(d.rerollSlot)) return SPIN.player;
  const spin = playersSpinMs(d.players.length);
  return d.tie ? spin + DUEL.beat + (DUELS[d.tie.duel]?.ms ?? 0) + DUEL.respin : spin;
}

// Representa la fecha y hora locales como UTC para calcular el desfase de la zona.
const dayFormats = new Map();
function localEpoch(ms, tz) {
  let fmt = dayFormats.get(tz);
  if (!fmt) {
    const opts = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' };
    try {
      fmt = new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: tz });
    } catch {
      fmt = new Intl.DateTimeFormat('en-GB', opts);
    }
    dayFormats.set(tz, fmt);
  }
  const parts = Object.fromEntries(fmt.formatToParts(ms).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

// Los bloques pertenecen al día local de inicio del evento.
export function secondsUntil(time, tz, now, startsAt) {
  const [h, m] = String(time).split(':').map(Number);
  const start = Date.parse(startsAt);
  if (!Number.isFinite(start) || !Number.isFinite(h) || !Number.isFinite(m)) return null;
  const day = new Date(localEpoch(start, tz));
  day.setUTCHours(h, m, 0, 0);
  const local = +day;
  const estimated = local - (localEpoch(start, tz) - Math.floor(start / 1000) * 1000);
  const target = local - (localEpoch(estimated, tz) - estimated);
  return Math.ceil((target - now) / 1000);
}

// Dirección en hexadecimal de un participante o de un juego: 0x0007.
export function hex(n, width = 4) {
  return '0x' + Math.max(0, n | 0).toString(16).toUpperCase().padStart(width, '0');
}

export function teamLetter(i) {
  return String.fromCharCode(65 + (i % 26));
}

export function modeText(game) {
  if (game.mode === 'teams') {
    return `por equipos · ${game.teams} equipos de ${game.perTeam}`;
  }
  return `todos contra todos · ${game.players} jugadores`;
}

// Iconos pixel art de 8x8 para actividades (datos puros).
export const ACTIVITY_ICONS = {
  joystick: {
    label: 'Mando',
    rows: [
      '...##...',
      '...##...',
      '.######.',
      '########',
      '##.##.##',
      '########',
      '.######.',
      '..#..#..',
    ],
  },
  keyboard: {
    label: 'Teclado',
    rows: [
      '........',
      '########',
      '#.#.#.#.',
      '########',
      '#.#.#.#.',
      '#..###.#',
      '########',
      '........',
    ],
  },
  bug: {
    label: 'Bug',
    rows: [
      '..#..#..',
      '...##...',
      '.######.',
      '#.####.#',
      '.######.',
      '#..##..#',
      '.######.',
      '..#..#..',
    ],
  },
  terminal: {
    label: 'Terminal',
    rows: [
      '########',
      '#......#',
      '#.#....#',
      '#..#...#',
      '#.#....#',
      '#..###.#',
      '#......#',
      '########',
    ],
  },
  brush: {
    label: 'Pincel',
    rows: [
      '......##',
      '.....###',
      '....###.',
      '...##...',
      '..##....',
      '.###....',
      '###.....',
      '##......',
    ],
  },
  network: {
    label: 'Red',
    rows: [
      '...##...',
      '...##...',
      '...##...',
      '.######.',
      '.#....#.',
      '##....##',
      '##....##',
      '........',
    ],
  },
  mask: {
    label: 'Máscara',
    rows: [
      '.######.',
      '########',
      '#.#..#.#',
      '########',
      '###..###',
      '.######.',
      '..####..',
      '........',
    ],
  },
  gift: {
    label: 'Regalo',
    rows: [
      '..#..#..',
      '.######.',
      '########',
      '###..###',
      '###..###',
      '########',
      '########',
      '........',
    ],
  },
  trophy: {
    label: 'Trofeo',
    rows: [
      '.######.',
      '########',
      '#.####.#',
      '#.####.#',
      '.######.',
      '..####..',
      '...##...',
      '.######.',
    ],
  },
  bolt: {
    label: 'Rayo',
    rows: [
      '....###.',
      '...###..',
      '..###...',
      '.######.',
      '...###..',
      '..###...',
      '.###....',
      '.#......',
    ],
  },
  star: {
    label: 'Estrella',
    rows: [
      '...##...',
      '...##...',
      '########',
      '.######.',
      '..####..',
      '.##..##.',
      '##....##',
      '........',
    ],
  },
  dice: {
    label: 'Dado',
    rows: [
      '########',
      '#......#',
      '#.#..#.#',
      '#......#',
      '#..##..#',
      '#......#',
      '#.#..#.#',
      '########',
    ],
  },
  saludo: {
    label: 'Saludo',
    rows: [
      '..##.##.',
      '..##.##.',
      '..##.##.',
      '..#####.',
      '.#######',
      '.######.',
      '..####..',
      '...#....',
    ],
  },
};

export const ACTIVITY_ICON_KEYS = Object.keys(ACTIVITY_ICONS);

export function defaultActivityIcon(type) {
  const key = activityTypeKey(type);
  if (key === 'dinamica') return 'mask';
  if (key === 'reto') return 'bolt';
  return 'joystick';
}

export function normalizeActivityIcon(icon, type) {
  const key = String(icon ?? '').trim();
  return Object.hasOwn(ACTIVITY_ICONS, key) ? key : defaultActivityIcon(type);
}
