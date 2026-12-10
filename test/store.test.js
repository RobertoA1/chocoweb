import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store, CmdError } from '../server/store.js';

const fresh = () => new Store({ rng: (n) => 0 });

test('arranca con datos de ejemplo marcados como tales', () => {
  const s = fresh();
  assert.equal(s.state.meta.sample, true);
  assert.ok(s.state.participants.length >= 20);
  assert.equal(s.state.scene, 'contador');
});

test('el flujo completo: juego, jugadores, ganador y deshacer', () => {
  const s = fresh();
  s.apply('draw.game', { gameId: 2 }); // Depura el código: 2 equipos de 3, 2 puntos
  assert.equal(s.state.draw.phase, 'game');
  assert.equal(s.state.scene, 'sorteo');

  s.apply('draw.players');
  const d = s.state.draw;
  assert.equal(d.phase, 'players');
  assert.equal(d.players.length, 6);
  assert.equal(new Set(d.players.map((p) => p.participantId)).size, 6);

  s.apply('draw.winner', { type: 'team', team: 1 });
  const winners = d.players.filter((p) => p.team === 1).map((p) => p.participantId);
  for (const p of s.state.participants) {
    assert.equal(p.points, winners.includes(p.id) ? 2 : 0);
    assert.equal(p.played, d.players.some((x) => x.participantId === p.id));
  }
  assert.equal(s.state.draw.phase, 'result');
  assert.equal(s.state.games.find((g) => g.id === 2).played, true);

  s.apply('points.undo');
  assert.ok(s.state.participants.every((p) => p.points === 0 && !p.played));
  assert.equal(s.state.games.find((g) => g.id === 2).played, false);
  assert.equal(s.state.draw.phase, 'players');
  assert.equal(s.state.draw.winner, null);
});

test('no se puede dar ganador antes de sortear jugadores', () => {
  const s = fresh();
  assert.throws(() => s.apply('draw.winner', { type: 'player', participantId: 1 }), CmdError);
  s.apply('draw.game', { gameId: 1 });
  assert.throws(() => s.apply('draw.winner', { type: 'player', participantId: 1 }), CmdError);
});

test('sortear de nuevo los jugadores incrementa seq y se puede repetir', () => {
  const s = fresh();
  s.apply('draw.game', { gameId: 1 });
  const seq1 = s.state.draw.seq;
  s.apply('draw.players');
  const seq2 = s.state.draw.seq;
  s.apply('draw.players');
  assert.ok(s.state.draw.seq > seq2 && seq2 > seq1);
});

test('exige juego y rechaza si no alcanzan los presentes', () => {
  const s = fresh();
  s.state.participants.forEach((p, i) => (p.present = i < 3));
  assert.throws(() => s.apply('draw.game', { gameId: 3 }), /necesita 5 jugadores y hay 3/);
  assert.throws(() => s.apply('draw.players'), /Primero sortea un juego/);
});

test('importar participantes limpia viñetas y duplicados', () => {
  const s = fresh();
  s.apply('participants.import', { mode: 'replace', text: '1. Ana Pérez\n- Luis Gómez\n\nana pérez\n  María  ' });
  assert.deepEqual(s.state.participants.map((p) => p.name), ['Ana Pérez', 'Luis Gómez', 'María']);
  s.apply('participants.import', { mode: 'append', text: 'Luis Gómez\nZoe' });
  assert.deepEqual(s.state.participants.map((p) => p.name), ['Ana Pérez', 'Luis Gómez', 'María', 'Zoe']);
  assert.equal(s.state.meta.sample, false);
});

test('el itinerario valida horas y conserva la actividad actual al reordenar', () => {
  const s = fresh();
  s.apply('itinerary.current', { index: 2 });
  const currentId = s.state.itinerary.items[2].id;
  const items = [...s.state.itinerary.items].reverse();
  s.apply('itinerary.set', { items });
  assert.equal(s.state.itinerary.items[s.state.itinerary.current].id, currentId);
  assert.throws(() => s.apply('itinerary.set', { items: [{ time: '25:00', title: 'X' }] }), /Usa HH:MM/);
});

test('puntos manuales y límites', () => {
  const s = fresh();
  s.apply('participants.points', { id: 1, delta: 5 });
  s.apply('participants.points', { id: 1, delta: -2 });
  assert.equal(s.state.participants[0].points, 3);
  assert.throws(() => s.apply('participants.points', { id: 999, delta: 1 }), CmdError);
  assert.throws(() => s.apply('participants.points', { id: 1, delta: 0 }), CmdError);
  s.apply('points.undo');
  assert.equal(s.state.participants[0].points, 5);
});

test('premios: no se revela uno sin ganador', () => {
  const s = fresh();
  s.apply('prizes.set', { items: [{ title: 'Mejor proyecto', winner: '' }] });
  const id = s.state.prizes[0].id;
  assert.throws(() => s.apply('prizes.reveal', { id, revealed: true }), /sin ganador|no tiene ganador/);
  s.apply('prizes.set', { items: [{ id, title: 'Mejor proyecto', winner: 'Equipo X' }] });
  s.apply('prizes.reveal', { id, revealed: true });
  assert.equal(s.state.prizes[0].revealed, true);
});

test('la vista pública no incluye el historial ni contadores internos', () => {
  const s = fresh();
  s.apply('participants.points', { id: 1, delta: 1 });
  assert.equal(s.view().log, undefined);
  assert.equal(s.view().nextId, undefined);
  assert.equal(s.view({ control: true }).log.length, 1);
});

test('se guarda en disco y se recupera', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-'));
  const a = new Store({ dir });
  a.apply('participants.points', { id: 2, delta: 7 });
  a.flush();
  assert.ok(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).participants[1].points === 7);
  const b = new Store({ dir });
  assert.equal(b.state.participants[1].points, 7);
});

test('la música de la sala está permitida por defecto y se puede silenciar desde /control', () => {
  const s = fresh();
  assert.equal(s.state.settings.music, true);
  s.apply('settings.set', { music: false });
  assert.equal(s.state.settings.music, false);
  assert.equal(s.view({ control: false }).settings.music, false, 'las pantallas también reciben el ajuste');
  s.apply('settings.set', { music: 'true' });
  assert.equal(s.state.settings.music, false, 'solo un booleano verdadero la activa');
  s.apply('settings.set', { music: true });
  assert.equal(s.state.settings.music, true);
});

test('los efectos de la sala se permiten o silencian aparte de la música', () => {
  const s = fresh();
  assert.equal(s.state.settings.sfx, true);
  s.apply('settings.set', { sfx: false });
  assert.equal(s.state.settings.sfx, false);
  assert.equal(s.state.settings.music, true, 'silenciar los efectos no toca la música');
  assert.equal(s.view({ control: false }).settings.sfx, false);
  s.apply('settings.set', { music: false });
  s.apply('settings.set', { sfx: true });
  assert.equal(s.state.settings.sfx, true);
  assert.equal(s.state.settings.music, false, 'silenciar la música no toca los efectos');
  s.apply('settings.set', { sfx: 'true' });
  assert.equal(s.state.settings.sfx, false, 'solo un booleano verdadero lo activa');
});

test('la Navidad y las sorpresas de la pantalla se encienden por defecto y se apagan desde /control', () => {
  const s = fresh();
  assert.equal(s.state.settings.noel, true);
  assert.equal(s.state.settings.surprises, true);
  s.apply('settings.set', { noel: false });
  assert.equal(s.state.settings.noel, false);
  assert.equal(s.state.settings.surprises, true, 'apagar la Navidad no apaga las sorpresas');
  assert.equal(s.view({ control: false }).settings.noel, false, 'las pantallas reciben el ajuste');
  s.apply('settings.set', { surprises: false });
  assert.equal(s.view({ control: false }).settings.surprises, false);
  s.apply('settings.set', { noel: 'true', surprises: 1 });
  assert.equal(s.state.settings.noel, false, 'solo un booleano verdadero lo activa');
  assert.equal(s.state.settings.surprises, false);
  s.apply('settings.set', { noel: true, surprises: true });
  assert.equal(s.state.settings.noel && s.state.settings.surprises, true);
});

test('el tema de la noche arranca en auto, de 17:30 a 19:30, y solo acepta valores válidos', () => {
  const s = fresh();
  assert.deepEqual(
    [s.state.settings.theme, s.state.settings.nightFrom, s.state.settings.nightTo],
    ['auto', '17:30', '19:30'],
  );
  s.apply('settings.set', { theme: 'noche' });
  assert.equal(s.view({ control: false }).settings.theme, 'noche', 'las pantallas reciben el tema');
  assert.throws(() => s.apply('settings.set', { theme: 'rojo' }), CmdError);
  assert.equal(s.state.settings.theme, 'noche', 'un tema inválido no cambia nada');
  s.apply('settings.set', { nightFrom: '18:00', nightTo: '20:15' });
  assert.deepEqual([s.state.settings.nightFrom, s.state.settings.nightTo], ['18:00', '20:15']);
  s.apply('settings.set', { nightTo: '21:00' });
  assert.equal(s.state.settings.nightFrom, '18:00', 'se puede cambiar una sola hora');
});

test('las horas de la noche van como HH:MM y la de inicio antes que la de cierre', () => {
  const s = fresh();
  for (const bad of [{ nightFrom: '6pm' }, { nightTo: '25:00' }, { nightFrom: '' }, { nightFrom: '19:30' }, { nightFrom: '20:00' }, { nightTo: '17:30' }]) {
    assert.throws(() => s.apply('settings.set', bad), CmdError, JSON.stringify(bad));
  }
  assert.deepEqual([s.state.settings.nightFrom, s.state.settings.nightTo], ['17:30', '19:30'], 'lo rechazado no se guarda');
});

test('un state.json de antes (sin tema) o con horas rotas vuelve a los valores de fábrica', () => {
  const dir = mkdtempSync(join(tmpdir(), 'choco-theme-'));
  const a = new Store({ dir, rng: () => 0 });
  a.state.settings = { music: false, theme: 'verde', nightFrom: 'x', nightTo: '19:30' };
  a.apply('settings.set', { music: false });
  a.flush();
  const b = new Store({ dir, rng: () => 0 });
  assert.equal(b.state.settings.theme, 'auto');
  assert.deepEqual([b.state.settings.nightFrom, b.state.settings.nightTo], ['17:30', '19:30']);
  assert.equal(b.state.settings.music, false, 'lo demás se conserva');
});

test('draw.players con tie: true guarda el desempate y el ganador ocupa el cupo', () => {
  const s = new Store();
  s.apply('draw.game', { gameId: 1 }); // 4 jugadores
  assert.equal(s.state.draw.tie, null);
  s.apply('draw.players', { tie: true, duel: 'vaqueros' });
  const { tie, players } = s.state.draw;
  assert.equal(tie.duel, 'vaqueros');
  assert.equal(players.length, 4);
  assert.equal(players[tie.slot].participantId, tie[tie.winner].participantId);
  // sortear otra vez sin pedir nada borra el desempate anterior (con rng en 0 no sale ninguno)
  const s2 = new Store({ rng: () => 0 });
  s2.apply('draw.game', { gameId: 1 });
  s2.apply('draw.players', { tie: true });
  assert.ok(s2.state.draw.tie);
  s2.apply('draw.players');
  assert.equal(s2.state.draw.tie, null);
});

test('el desempate se puede apagar y el ganador del duelo es quien puntúa', () => {
  const s = new Store({ rng: (n) => n - 1 }); // la tirada siempre da el máximo: con duels activo, siempre hay desempate
  s.apply('draw.game', { gameId: 1 });
  s.apply('draw.players');
  assert.ok(s.state.draw.tie, 'activo por defecto');
  s.apply('settings.set', { duels: false });
  assert.equal(s.state.settings.duels, false);
  s.apply('draw.players');
  assert.equal(s.state.draw.tie, null);
  s.apply('settings.set', { duels: true });
  s.apply('draw.players');
  const { tie, players } = s.state.draw;
  const w = players[tie.slot];
  s.apply('draw.winner', { type: 'player', participantId: w.participantId });
  assert.equal(s.state.participants.find((p) => p.id === w.participantId).points, 3);
  const loser = tie[tie.winner === 'a' ? 'b' : 'a'];
  assert.equal(s.state.participants.find((p) => p.id === loser.participantId).played, false);
});
