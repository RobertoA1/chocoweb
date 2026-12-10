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

export function slotsOf(game) {
  return game.mode === 'teams' ? game.teams * game.perTeam : game.players;
}

export function playersSpinMs(count) {
  return SPIN.player + SPIN.stagger * Math.max(0, count - 1);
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
