import { randomInt } from 'node:crypto';
import { slotsOf } from '../public/js/shared.js';

export class DrawError extends Error {}

// El azar sale del servidor, con el generador criptográfico del sistema.
export const secureRng = (n) => randomInt(n);

// Fisher-Yates. Devuelve una copia mezclada.
export function shuffle(list, rng = secureRng) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pickGame(games, { avoidRepeat = true, rng = secureRng } = {}) {
  if (!games.length) throw new DrawError('No hay juegos cargados. Agrégalos en Datos.');
  const pool = avoidRepeat ? games.filter((g) => !g.played) : games;
  if (!pool.length) {
    throw new DrawError('Ya salieron todos los juegos. Elige uno a mano o reinicia los jugados.');
  }
  return pool[rng(pool.length)];
}

// Elige jugadores distintos para una partida. Mezclar y cortar garantiza que nadie se repite.
export function pickPlayers(participants, game, { avoidPlayed = false, rng = secureRng } = {}) {
  const need = slotsOf(game);
  let pool = participants.filter((p) => p.present);
  if (avoidPlayed) pool = pool.filter((p) => !p.played);
  if (pool.length < need) {
    const qual = avoidPlayed ? 'presentes que no han jugado' : 'presentes';
    throw new DrawError(`Faltan participantes: hacen falta ${need} y hay ${pool.length} ${qual}.`);
  }
  const chosen = shuffle(pool, rng).slice(0, need);
  const perTeam = game.mode === 'teams' ? game.perTeam : need;
  return chosen.map((p, i) => ({
    slot: i,
    team: game.mode === 'teams' ? Math.floor(i / perTeam) : null,
    participantId: p.id,
    name: p.name,
  }));
}
