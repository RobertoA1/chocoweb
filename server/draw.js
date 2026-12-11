import { randomInt } from 'node:crypto';
import { slotsOf, DUEL_KINDS, DUEL } from '../public/js/shared.js';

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

// Las actividades pueden repetirse. Con `avoidId` (la última que se transmitió) se evita la inmediata anterior,
// salvo que sea la única que hay.
export function pickGame(games, { avoidId = null, rng = secureRng } = {}) {
  if (!games.length) throw new DrawError('No hay juegos cargados. Agrégalos en Datos.');
  const others = avoidId === null ? games : games.filter((g) => g.id !== avoidId);
  const pool = others.length ? others : games;
  return pool[rng(pool.length)];
}

// Elige jugadores distintos para una partida y, a veces, un desempate. Mezclar y cortar garantiza que nadie se repite.
//
// tie: false nunca, true siempre que se pueda (el operador lo pidió), o un número entre 0 y 1 con la probabilidad.
// En un desempate, un cupo lo disputan dos candidatos: el que ya iba a salir y uno de más, sacado de la misma
// mezcla (por eso nadie queda repetido en la partida). El servidor tira la moneda y elige el duelo; en el cupo
// queda el ganador y el perdedor no entra a la partida.
export function pickDraw(participants, game, { avoidPlayed = false, rng = secureRng, tie = false, duel = null } = {}) {
  const need = slotsOf(game);
  let pool = participants.filter((p) => p.present);
  if (avoidPlayed) pool = pool.filter((p) => !p.played);
  if (pool.length < need) {
    const qual = avoidPlayed ? 'presentes que no han jugado' : 'presentes';
    throw new DrawError(`Faltan participantes: hacen falta ${need} y hay ${pool.length} ${qual}.`);
  }
  const order = shuffle(pool, rng);
  const chosen = order.slice(0, need);
  const spare = order.length > need;

  const forced = tie === true;
  // La tirada es "sale si da 900 o más de 1000": con un generador fijo en 0 (las pruebas) nunca hay desempate.
  const rolled = typeof tie === 'number' && tie > 0 && rng(1000) >= Math.round(1000 * (1 - tie));
  if (forced && !spare) {
    const qual = avoidPlayed ? 'presente que no haya jugado' : 'presente';
    throw new DrawError(`Para un desempate hace falta un ${qual} de más: ${need} cupos y ${pool.length} candidatos.`);
  }

  let tieInfo = null;
  if ((forced || rolled) && spare) {
    const slot = rng(need);
    const incumbent = chosen[slot];
    const rival = order[need];
    const sides = rng(2) === 0 ? [incumbent, rival] : [rival, incumbent];
    const winner = rng(2) === 0 ? 'a' : 'b';
    const kind = DUEL_KINDS.includes(duel) ? duel : DUEL_KINDS[rng(DUEL_KINDS.length)];
    tieInfo = {
      slot,
      duel: kind,
      a: { participantId: sides[0].id, name: sides[0].name },
      b: { participantId: sides[1].id, name: sides[1].name },
      winner,
    };
    chosen[slot] = winner === 'a' ? sides[0] : sides[1];
  }

  const perTeam = game.mode === 'teams' ? game.perTeam : need;
  const players = chosen.map((p, i) => ({
    slot: i,
    team: game.mode === 'teams' ? Math.floor(i / perTeam) : null,
    participantId: p.id,
    name: p.name,
  }));
  return { players, tie: tieInfo };
}

export const pickPlayers = (participants, game, opts = {}) => pickDraw(participants, game, { ...opts, tie: false }).players;

export const DUEL_CHANCE = DUEL.chance;
