// Constantes y utilidades que comparten el servidor y los dos clientes.

export const SCENES = ['contador', 'itinerario', 'sorteo', 'leaderboard', 'premios'];

export const SCENE_LABEL = {
  contador: 'Contador',
  itinerario: 'Itinerario',
  sorteo: 'Sorteo',
  leaderboard: 'Leaderboard',
  premios: 'Premios Sistemas',
};

// Duración de los giros en milisegundos. El servidor marca cuándo empieza cada giro;
// las pantallas animan hasta el resultado que el servidor ya decidió.
export const SPIN = {
  game: 4200,
  player: 3600,
  stagger: 520,
};

export const MAX_SLOTS = 16;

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
  const spin = playersSpinMs(d.players.length);
  return d.tie ? spin + DUEL.beat + (DUELS[d.tie.duel]?.ms ?? 0) + DUEL.respin : spin;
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
