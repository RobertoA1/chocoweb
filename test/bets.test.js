import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureStore } from './fixtures.js';
import { PRIZE_TIMING, RESULT_TIMING } from '../public/js/shared.js';

test('una apuesta descuenta, reparte el pozo de perdedores y se revierte con el cierre', () => {
  const store = fixtureStore({ rng: () => 0 });
  const { state } = store;
  store.apply('settings.set', { duels: false });
  store.apply('draw.game', { gameId: 2 });
  store.apply('draw.players');
  store.apply('draw.confirm');
  store.apply('bets.open', { kind: 'game' });
  const market = state.markets[0];
  const place = (id, team, stake) => store.placeBet(id, { marketId: market.id, optionId: 't' + team, stake });
  const view = (id) => store.playerView(id);
  assert.equal(view(1).points, 1000);
  place(1, 0, 10);
  place(2, 0, 30);
  place(3, 1, 101);
  assert.throws(() => place(1, 0, 5), /Ya tienes/);
  assert.throws(() => place(4, 0, 1001), /saldo/);
  assert.equal(view(1).points, 990);
  assert.equal(view(1).markets[0].bets, undefined);
  assert.equal(store.view().markets, undefined);
  store.apply('bets.lock', { id: market.id });
  assert.throws(() => place(4, 1, 5), /cerrada/);
  store.apply('draw.close', { placements: [{ place: 1, team: 0 }, { place: 2, team: 1 }] });
  assert.equal(market.status, 'settled');
  assert.deepEqual(market.bets.map((bet) => bet.payout), [35, 106, 0]);
  assert.equal(store.view().participants.find((p) => p.id === 2).points, view(2).points);
  assert.ok(state.draw.players.filter((p) => p.team === 0).every((p) =>
    state.participants.find((person) => person.id === p.participantId).points === 100));
  assert.ok(state.draw.players.filter((p) => p.team === 1).every((p) =>
    state.participants.find((person) => person.id === p.participantId).points === 50));
  store.apply('draw.undoClose');
  assert.equal(market.status, 'locked');
  assert.equal(view(2).points, 970);
  assert.ok(state.participants.every((p) => p.points === 0 && !p.played));
  store.apply('draw.close', { placements: [{ place: 1, team: 1 }] });
  assert.deepEqual(market.bets.map((bet) => bet.payout), [0, 0, 141]);
});

test('los premios solo se revelan y no admiten apuestas', () => {
  let now = Date.now();
  const store = fixtureStore({ now: () => now });
  const [prize] = store.state.prizes;
  assert.throws(() => store.apply('prizes.reveal', { id: prize.id, revealed: true }), /Selecciona/);
  store.apply('prizes.select', { id: prize.id });
  assert.throws(() => store.apply('bets.open', { kind: 'prize' }), /Actividades/);
  assert.equal(store.view().prizes[0].display.name, undefined);
  store.apply('prizes.reveal', { id: prize.id, revealed: true });
  assert.equal(store.view().prizes[0].display.name, undefined, 'el nombre espera al redoble');
  assert.equal(store.playerView(1).points, 1000);
  now += PRIZE_TIMING.roll;
  assert.equal(store.advanceDuePresentation(), true);
  assert.equal(store.view().prizes[0].display.name, prize.winner);
});

test('cancelar devuelve los puntos y una apuesta fallida pierde lo apostado aunque nadie acierte', () => {
  for (const cancel of [true, false]) {
    const store = fixtureStore();
    store.apply('draw.game', { gameId: 2 });
    store.apply('draw.players');
    store.apply('draw.confirm');
    store.apply('bets.open', { kind: 'game' });
    const [market] = store.state.markets;
    store.placeBet(1, { marketId: market.id, optionId: 't1', stake: 25 });
    if (cancel) store.apply('bets.cancel', { id: market.id });
    else store.apply('draw.close', { placements: [{ place: 1, team: 0 }] });
    assert.equal(market.status, cancel ? 'refunded' : 'settled');
    assert.equal(store.playerView(1).markets[0].ticket.payout, cancel ? 25 : 0);
  }
});

test('al terminar el resultado el servidor cambia a Top 5 sin cambiar el límite manual', async () => {
  let now = Date.now();
  const store = fixtureStore({ now: () => now });
  store.apply('leaderboard.set', { top: 15 });
  store.apply('draw.game', { gameId: 1 });
  store.apply('draw.players');
  store.apply('draw.close', { placements: [{ place: 1, participantIds: [store.state.draw.players[0].participantId] }] });
  assert.equal(store.state.scene, 'sorteo');
  now += RESULT_TIMING.summary + RESULT_TIMING.victory;
  const changed = new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(false), 200);
    store.once('change', () => { clearTimeout(timeout); resolve(true); });
  });
  store.schedulePresentation();
  assert.equal(await changed, true);
  assert.equal(store.view().scene, 'leaderboard');
  assert.equal(store.view({ control: true }).leaderboard.fromResult, true);
  assert.equal(store.state.leaderboard.top, 15);
});

test('un reinicio conserva el vínculo, el boleto y el saldo descontado', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-apuestas-'));
  try {
    const original = fixtureStore({ dir });
    original.state.participants[0].email = 'evento@unitru.edu.pe';
    original.apply('draw.game', { gameId: 2 });
    original.apply('draw.players');
    original.apply('draw.confirm');
    original.apply('bets.open', { kind: 'game' });
    const [market] = original.state.markets;
    original.placeBet(1, { marketId: market.id, optionId: market.options[0].id, stake: 123 });
    original.flush();
    const reloaded = fixtureStore({ dir });
    assert.equal(reloaded.state.participants[0].email, 'evento@unitru.edu.pe');
    assert.equal(reloaded.playerView(1).points, 877);
    assert.equal(reloaded.playerView(1).markets[0].ticket.stake, 123);
    assert.throws(() => reloaded.placeBet(1, { marketId: market.id, optionId: market.options[0].id, stake: 100 }), /Ya tienes/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

