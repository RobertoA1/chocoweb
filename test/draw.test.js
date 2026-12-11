import test from 'node:test';
import assert from 'node:assert/strict';
import { pickGame, pickPlayers, shuffle, DrawError } from '../server/draw.js';

const people = (n, extra = {}) =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}`, present: true, played: false, ...extra }));

const ffa = { id: 1, name: 'Ffa', mode: 'ffa', players: 5, teams: 2, perTeam: 2, points: 1 };
const teams = { id: 2, name: 'Eq', mode: 'teams', players: 6, teams: 3, perTeam: 2, points: 1 };

test('shuffle conserva los elementos', () => {
  const a = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(shuffle(a).sort(), a);
});

test('pickPlayers nunca repite jugadores, en 2000 sorteos', () => {
  const ps = people(10);
  for (let i = 0; i < 2000; i++) {
    const out = pickPlayers(ps, ffa);
    assert.equal(out.length, 5);
    assert.equal(new Set(out.map((x) => x.participantId)).size, 5);
  }
});

test('pickPlayers arma equipos del tamaño pedido', () => {
  const out = pickPlayers(people(12), teams);
  assert.equal(out.length, 6);
  for (const t of [0, 1, 2]) assert.equal(out.filter((x) => x.team === t).length, 2);
  assert.ok(out.every((x) => x.team !== null));
});

test('todos contra todos no asigna equipo', () => {
  assert.ok(pickPlayers(people(8), ffa).every((x) => x.team === null));
});

test('ignora a quienes no están presentes', () => {
  const ps = people(8);
  ps[0].present = false;
  ps[1].present = false;
  for (let i = 0; i < 300; i++) {
    const ids = pickPlayers(ps, ffa).map((x) => x.participantId);
    assert.ok(!ids.includes(1) && !ids.includes(2));
  }
});

test('con avoidPlayed excluye a quienes ya jugaron', () => {
  const ps = people(9);
  ps.slice(0, 4).forEach((p) => (p.played = true));
  for (let i = 0; i < 300; i++) {
    const ids = pickPlayers(ps, ffa, { avoidPlayed: true }).map((x) => x.participantId);
    assert.ok(ids.every((id) => id > 4));
  }
});

test('avisa cuando faltan participantes', () => {
  assert.throws(() => pickPlayers(people(4), ffa), (e) => e instanceof DrawError && /hacen falta 5 y hay 4/.test(e.message));
  const ps = people(6);
  ps.slice(0, 3).forEach((p) => (p.played = true));
  assert.throws(() => pickPlayers(ps, ffa, { avoidPlayed: true }), DrawError);
});

test('el azar se reparte: cada persona sale en una fracción razonable', () => {
  const ps = people(10);
  const hits = new Array(11).fill(0);
  const runs = 6000;
  for (let i = 0; i < runs; i++) pickPlayers(ps, ffa).forEach((x) => hits[x.participantId]++);
  for (let id = 1; id <= 10; id++) {
    const p = hits[id] / runs; // esperado 0.5
    assert.ok(p > 0.45 && p < 0.55, `persona ${id}: ${p}`);
  }
});

test('pickGame deja repetir actividades y, si se pide, evita solo la inmediata anterior', () => {
  const games = [
    { id: 1, played: true },
    { id: 2, played: true },
    { id: 3, played: true },
  ];
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(pickGame(games).id);
  assert.deepEqual([...seen].sort(), [1, 2, 3], 'haber jugado una actividad no la quita del azar');
  for (let i = 0; i < 200; i++) assert.notEqual(pickGame(games, { avoidId: 2 }).id, 2);
  assert.equal(pickGame([{ id: 7 }], { avoidId: 7 }).id, 7, 'si es la única, se repite');
  assert.throws(() => pickGame([]), DrawError);
});

// ---- desempates ----

const { pickDraw } = await import('../server/draw.js');
const { DUEL_KINDS } = await import('../public/js/shared.js');

test('un desempate deja un solo ganador en el cupo y nadie se repite, en 2000 sorteos', () => {
  const ps = people(9);
  for (let i = 0; i < 2000; i++) {
    const { players, tie } = pickDraw(ps, ffa, { tie: true });
    assert.ok(tie, 'tie: true siempre da desempate si sobran candidatos');
    assert.equal(players.length, 5);
    assert.equal(new Set(players.map((x) => x.participantId)).size, 5);
    assert.ok(tie.slot >= 0 && tie.slot < 5);
    assert.notEqual(tie.a.participantId, tie.b.participantId);
    assert.ok(DUEL_KINDS.includes(tie.duel));
    const winner = tie[tie.winner];
    const loser = tie[tie.winner === 'a' ? 'b' : 'a'];
    assert.equal(players[tie.slot].participantId, winner.participantId);
    assert.ok(!players.some((x) => x.participantId === loser.participantId), 'el perdedor no entra a la partida');
  }
});

test('un desempate no pasa si no sobra nadie, y pedirlo avisa', () => {
  assert.equal(pickDraw(people(5), ffa, { tie: 1 }).tie, null);
  assert.throws(() => pickDraw(people(5), ffa, { tie: true }), (e) => e instanceof DrawError && /desempate/.test(e.message));
});

test('sin tie no hay desempate, y con un generador en cero tampoco', () => {
  assert.equal(pickDraw(people(9), ffa).tie, null);
  assert.equal(pickDraw(people(9), ffa, { tie: 0.1, rng: () => 0 }).tie, null);
  assert.ok(pickDraw(people(9), ffa, { tie: 0.1, rng: (n) => n - 1 }).tie);
});

test('la probabilidad del desempate es la pedida', () => {
  const ps = people(9);
  let n = 0;
  const runs = 20000;
  for (let i = 0; i < runs; i++) if (pickDraw(ps, ffa, { tie: 0.1 }).tie) n++;
  assert.ok(n / runs > 0.08 && n / runs < 0.12, `salió ${n / runs}`);
});

test('el duelo se puede elegir por nombre y en equipos el cupo conserva su equipo', () => {
  const { players, tie } = pickDraw(people(12), teams, { tie: true, duel: 'tanques' });
  assert.equal(tie.duel, 'tanques');
  assert.equal(players[tie.slot].team, Math.floor(tie.slot / teams.perTeam));
});
