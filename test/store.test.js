import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store, CmdError } from '../server/store.js';

import { fixtureStore } from './fixtures.js';

const fresh = () => fixtureStore({ rng: (n) => 0 });

test('el estado inicial conserva el catálogo y empieza sin inscripciones ni horario de prueba', () => {
  const s = new Store();
  assert.equal(s.state.meta.sample, false);
  assert.equal(s.state.participants.length, 0);
  assert.equal(s.state.itinerary.items.length, 0);
  assert.equal(s.state.event.startsAt, null);
  assert.equal(s.state.scene, 'contador');
});

test('el estado inicial incluye 37 categorías de Premios Sistemas', () => {
  const prizes = fresh().state.prizes;
  assert.equal(prizes.length, 37);
  assert.ok(prizes.every((prize) => prize.winner && prize.runnerUp !== undefined));
  assert.equal(prizes.find((prize) => prize.title === 'A LA FRASE ICÓNICA DEL AÑO').runnerUp, '');
});

test('seleccionar una carta abre su enfrentamiento y guardar conserva el segundo puesto', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-'));
  const s = fixtureStore({ dir, rng: (n) => 0 });
  const prize = s.state.prizes[0];

  s.apply('prizes.select', { id: prize.id });
  assert.equal(s.state.scene, 'premios');
  assert.equal(s.state.selectedPrizeId, prize.id);
  assert.equal(s.state.selectedPrizeWinnerSide, 'left');

  s.apply('prizes.set', { items: s.state.prizes.map(({ id, title, winner }) => ({ id, title, winner })) });
  assert.equal(s.state.prizes[0].runnerUp, prize.runnerUp);
  s.flush();

  const reloaded = fixtureStore({ dir });
  assert.equal(reloaded.state.selectedPrizeId, prize.id);
  assert.equal(reloaded.state.selectedPrizeWinnerSide, 'left');
  assert.equal(reloaded.state.prizes[0].runnerUp, prize.runnerUp);
});

test('el lado del ganador se sortea, se conserva al repetir la carta y cambia al elegir otra', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-'));
  let draws = 0;
  const s = fixtureStore({
    dir,
    rng: (max) => {
      assert.equal(max, 2);
      return draws++ === 0 ? 0 : 1;
    },
  });
  const [first, second] = s.state.prizes;

  s.apply('prizes.select', { id: first.id });
  assert.equal(s.state.selectedPrizeWinnerSide, 'left');
  s.apply('prizes.select', { id: first.id });
  assert.equal(s.state.selectedPrizeWinnerSide, 'left');
  assert.equal(draws, 1);
  assert.equal(s.view().selectedPrizeWinnerSide, undefined);
  const publicFirst = s.view().prizes.find((p) => p.id === first.id);
  assert.equal(publicFirst.winner, undefined);
  assert.deepEqual(publicFirst.display.contenders.map(({ name }) => name), [first.winner, first.runnerUp]);
  assert.equal(publicFirst.display.revealed, false);
  assert.equal(publicFirst.display.winnerSide, undefined);
  assert.equal(s.view({ control: true }).selectedPrizeWinnerSide, 'left');

  s.apply('prizes.select', { id: second.id });
  assert.equal(s.state.selectedPrizeWinnerSide, 'right');
  assert.deepEqual(
    s.view().prizes.find((p) => p.id === second.id).display.contenders.map(({ name }) => name),
    [second.runnerUp, second.winner],
  );
  assert.equal(s.view({ control: true }).selectedPrizeWinnerSide, 'right');
  s.flush();

  const reloaded = fixtureStore({ dir, rng: () => 0 });
  assert.equal(reloaded.state.selectedPrizeWinnerSide, 'right');
  reloaded.apply('prizes.select', { id: second.id });
  assert.equal(reloaded.state.selectedPrizeWinnerSide, 'right');
});

test('migra estados de ejemplo anteriores con premios vacíos', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-'));
  const old = fresh();
  old.state.meta.sample = true;
  old.state.v = 1;
  old.state.prizes = [];
  old.flush();

  const migrated = fixtureStore({ dir });
  assert.equal(migrated.state.prizes.length, 37);
  assert.equal(migrated.state.prizes[0].title, 'AL PAVO/A DEL AÑO');

  migrated.apply('prizes.set', { items: [] });
  migrated.flush();
  assert.equal(fixtureStore({ dir }).state.prizes.length, 0);
});

test('migra categorías guardadas en v2 con los resultados iniciales', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-'));
  const old = fresh();
  old.state.meta.sample = true;
  old.state.v = 2;
  old.state.prizes = old.state.prizes.map(({ title }) => ({ title, winner: '', revealed: false }));
  old.state.nextId = 1000;
  old.flush();

  const migrated = fixtureStore({ dir });
  assert.equal(migrated.state.v, 4);
  assert.equal(migrated.state.prizes[0].winner, 'Quezada Rodríguez, Roberto Enrique');
  assert.equal(migrated.state.prizes[0].runnerUp, 'Villa Valdiviezo, Favian Enrique');
  assert.equal(migrated.state.nextId, 1037);
});

test('migra la categoría seleccionada de v3 y persiste el lado sorteado', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-'));
  const old = fixtureStore({ dir, rng: () => 0 });
  old.state.v = 3;
  old.state.selectedPrizeId = old.state.prizes[0].id;
  old.flush();

  const migrated = fixtureStore({ dir, rng: () => 1 });
  assert.equal(migrated.state.v, 4);
  assert.equal(migrated.state.selectedPrizeWinnerSide, 'right');

  const reloaded = fixtureStore({ dir, rng: () => 0 });
  assert.equal(reloaded.state.selectedPrizeWinnerSide, 'right');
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
    assert.equal(p.points, winners.includes(p.id) ? 100 : 0);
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

test('la lista inicial crea a todos presentes, con su correo y sin puntos propios', () => {
  const s = new Store();
  const out = s.apply('participants.import', {
    text: 'nombre, correo\nAna Pérez Ríos, APEREZ@unitru.edu.pe\nQuezada Rodríguez, Roberto Enrique, rquezada@unitru.edu.pe\n\nluis@unitru.edu.pe\tLuis Soto',
  });
  assert.deepEqual(out, { added: 3, renamed: 0, same: 0 });
  assert.deepEqual(s.state.participants.map((p) => [p.name, p.email, p.present, p.points, p.played]), [
    ['Ana Pérez Ríos', 'aperez@unitru.edu.pe', true, 0, false],
    ['Quezada Rodríguez, Roberto Enrique', 'rquezada@unitru.edu.pe', true, 0, false],
    ['Luis Soto', 'luis@unitru.edu.pe', true, 0, false],
  ]);
  assert.equal(new Set(s.state.participants.map((p) => p.id)).size, 3);
  assert.equal(s.view().participants[0].email, undefined);
  assert.equal(s.view({ control: true }).participants[0].email, 'aperez@unitru.edu.pe');
});

test('cargar la lista otra vez conserva puntos y apuestas, y solo cambia el nombre de quien repite su correo', () => {
  const s = new Store();
  s.apply('participants.import', { text: 'Ana Pérez, ana@unitru.edu.pe\nBeto Ruiz, beto@unitru.edu.pe' });
  const [ana] = s.state.participants;
  ana.points = 150;
  ana.betDelta = -40;
  const out = s.apply('participants.import', { text: 'Ana María Pérez, Ana@UNITRU.edu.pe\nBeto Ruiz, beto@unitru.edu.pe\nCleo Díaz, cleo@unitru.edu.pe' });
  assert.deepEqual(out, { added: 1, renamed: 1, same: 1 });
  assert.equal(s.state.participants.length, 3);
  assert.equal(s.state.participants[0].id, ana.id);
  assert.equal(s.state.participants[0].name, 'Ana María Pérez');
  assert.equal(s.state.participants[0].points, 150);
  assert.equal(s.state.participants[0].betDelta, -40);
});

test('una línea con error cancela toda la carga y dice cuál es', () => {
  const s = new Store();
  const bad = (text, pattern) => {
    assert.throws(() => s.apply('participants.import', { text }), pattern);
    assert.equal(s.state.participants.length, 0);
  };
  bad('Ana Pérez, ana@unitru.edu.pe\nBeto Ruiz, beto@gmail.com', /Línea 2: beto@gmail\.com no es un correo @unitru\.edu\.pe/);
  bad('Ana Pérez, ana@unitru.edu.pe\nBeto Ruiz', /Línea 2: falta el correo/);
  bad('ana@unitru.edu.pe', /Línea 1: falta el nombre/);
  bad('Ana, ana@unitru.edu.pe, otra@unitru.edu.pe', /Línea 1: hay más de un correo/);
  bad('   \n  ', /Pega la lista/);
  bad(undefined, /Pega la lista/);
});

test('la lista respeta el límite de participantes y no repite dentro de la misma carga', () => {
  const s = new Store();
  const lines = Array.from({ length: 501 }, (_, i) => `Persona ${i + 1}, p${i + 1}@unitru.edu.pe`);
  assert.throws(() => s.apply('participants.import', { text: lines.join('\n') }), /límite de 500/);
  s.apply('participants.import', { text: 'Ana, ana@unitru.edu.pe\nAna Pérez, ana@unitru.edu.pe' });
  assert.deepEqual(s.state.participants.map((p) => p.name), ['Ana Pérez']);
});

test('el operador puede quitar a alguien de la lista', () => {
  const s = fresh();
  const id = s.state.participants[0].id;
  s.apply('participants.remove', { id });
  assert.ok(!s.state.participants.some((p) => p.id === id));
  assert.throws(() => s.apply('participants.remove', { id }), /no encontrado/);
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

test('el itinerario guarda la actividad vinculada y el bloque por sortear', () => {
  const s = fresh();
  s.apply('itinerary.set', {
    items: [
      { time: '09:00', title: 'Con actividad', activityId: 2, activityPending: false },
      { time: '10:00', title: 'Por sortear', activityId: null, activityPending: true },
      { time: '11:00', title: 'Actividad inexistente', activityId: 999, activityPending: false },
    ],
  });
  assert.equal(s.state.itinerary.items[0].activityId, 2);
  assert.equal(s.state.itinerary.items[0].activityPending, false);
  assert.equal(s.state.itinerary.items[1].activityId, null);
  assert.equal(s.state.itinerary.items[1].activityPending, true);
  assert.equal(s.state.itinerary.items[2].activityId, null);
  assert.equal(s.state.itinerary.items[2].activityPending, false);
});

test('preparar un sorteo no cambia la escena ni lo que recibe la pantalla', () => {
  const s = fresh();
  s.apply('scene.set', { scene: 'itinerario' });
  s.apply('draw.prepare', { gameId: 1 });
  assert.equal(s.state.scene, 'itinerario');
  assert.equal(s.state.draw, null);
  assert.equal(s.view().draft, undefined);
  assert.equal(s.view({ control: true }).draft.chosenBy, 'manual');

  s.apply('scene.set', { scene: 'sorteo' });
  assert.equal(s.state.scene, 'sorteo');
  assert.equal(s.state.draw.phase, 'game');
  assert.equal(s.state.draw.returnScene, 'itinerario');
  assert.equal(s.state.draw.chosenBy, 'manual');
  assert.equal(s.view().draw.chosenBy, undefined);
});

test('transmitir sin borrador solo cambia la escena y cancelar un borrador no la mueve', () => {
  const s = fresh();
  s.apply('scene.set', { scene: 'leaderboard' });
  s.apply('scene.set', { scene: 'sorteo' });
  assert.equal(s.state.draw, null);
  s.apply('draw.prepare', { gameId: 1 });
  s.apply('draw.cancel');
  assert.equal(s.state.scene, 'sorteo');
  assert.equal(s.state.draft, null);
});

test('el cierre da puntos fijos y deshacer recupera las marcas anteriores', () => {
  const s = fresh();
  s.apply('games.set', {
    games: [{ id: 1, name: 'Reto', format: 'draw', mode: 'ffa', players: 4, pointsByPlace: [10, 5, 2], participationPoints: 1 }],
  });
  s.apply('draw.prepare', { gameId: 1 });
  s.apply('scene.set', { scene: 'sorteo' });
  s.apply('draw.players');
  const ids = s.state.draw.players.map((p) => p.participantId);
  s.apply('draw.confirm');
  s.state.participants.find((p) => p.id === ids[0]).played = true;
  s.apply('draw.close', {
    placements: [{ place: 1, participantIds: [ids[0]] }, { place: 2, participantIds: [ids[1]] }],
  });
  assert.equal(s.state.participants.find((p) => p.id === ids[0]).points, 100);
  assert.equal(s.state.participants.find((p) => p.id === ids[1]).points, 50);
  assert.equal(s.state.participants.find((p) => p.id === ids[2]).points, 0);
  const { closeId } = s.state.draw.result;
  assert.equal(s.state.log.length, 2);
  assert.ok(s.state.log.every((entry) => entry.closeId === closeId));
  assert.equal(s.state.draw.phase, 'result');

  s.apply('points.undo');
  assert.equal(s.state.participants.find((p) => p.id === ids[0]).points, 0);
  assert.equal(s.state.participants.find((p) => p.id === ids[1]).points, 0);
  assert.equal(s.state.participants.find((p) => p.id === ids[2]).points, 0);
  assert.equal(s.state.draw.phase, 'fighting');
  assert.equal(s.state.draw.winner, null);
  assert.equal(s.state.games[0].played, false);
  assert.equal(s.state.participants.find((p) => p.id === ids[0]).played, true);
  assert.equal(s.state.participants.find((p) => p.id === ids[1]).played, false);
});

test('una actividad abierta espera publicación explícita y registra solo participantes elegidos', () => {
  const s = fresh();
  s.apply('games.set', {
    games: [{ id: 1, name: 'Trivia', type: 'reto', format: 'open', pointsByPlace: [10, 5], participationPoints: 2 }],
  });
  s.apply('draw.prepare', { gameId: 1 });
  s.apply('scene.set', { scene: 'sorteo' });
  assert.equal(s.state.draw.phase, 'game');
  assert.equal(s.view().draw, null);
  assert.throws(() => s.apply('draw.close', { participantIds: [1], placements: [{ place: 1, participantIds: [1] }] }), /todavía no está lista/);
  s.apply('draw.publish');
  assert.equal(s.state.draw.phase, 'published');
  assert.equal(s.state.draw.players, null);
  assert.throws(() => s.apply('draw.players'), /abiertas no sortean/);
  const ids = [1, 2, 3];
  s.apply('draw.close', {
    participantIds: ids,
    placements: [
      { place: 1, participantIds: [1, 2] },
      { place: 2, participantIds: [3] },
    ],
  });
  assert.equal(s.state.participants[0].points, 100);
  assert.equal(s.state.participants[1].points, 100);
  assert.equal(s.state.participants[2].points, 50);
  assert.equal(s.state.participants[3].points, 0);
});

test('los ajustes manuales requieren motivo y quedan identificados en el historial', () => {
  const s = fresh();
  assert.throws(() => s.apply('points.adjust', { id: 1, delta: 1 }), /motivo/);
  s.apply('points.adjust', { id: 1, delta: -3, note: 'Corrección de resultado' });
  assert.equal(s.state.participants[0].points, -3);
  assert.equal(s.state.log.at(-1).kind, 'manual');
  assert.equal(s.state.log.at(-1).note, 'Corrección de resultado');
  s.apply('points.undo');
  assert.equal(s.state.participants[0].points, 0);
});

test('los juegos antiguos se normalizan a actividades compatibles', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-legacy-'));
  const a = fixtureStore({ dir, rng: () => 0 });
  a.state.games = [{ id: 1, name: 'Juego viejo', mode: 'ffa', players: 2, points: 7, played: false }];
  a.flush();
  const b = fixtureStore({ dir, rng: () => 0 });
  assert.equal(b.state.games[0].type, 'juego');
  assert.equal(b.state.games[0].format, 'draw');
  assert.deepEqual(b.state.games[0].pointsByPlace, [7]);
  assert.equal(b.state.games[0].participationPoints, 0);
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
  let now = Date.now();
  const s = fixtureStore({ rng: () => 0, now: () => now });
  s.apply('prizes.set', { items: [{ title: 'Mejor proyecto', winner: '' }] });
  const id = s.state.prizes[0].id;
  s.apply('prizes.select', { id });
  assert.throws(() => s.apply('prizes.reveal', { id, revealed: true }), /sin ganador|no tiene ganador/);
  s.apply('prizes.set', { items: [{ id, title: 'Mejor proyecto', winner: 'Equipo X' }] });
  s.apply('prizes.reveal', { id, revealed: true });
  assert.equal(s.state.prizes[0].revealed, false, 'se revela cuando termina el redoble');
  now += 5000;
  assert.equal(s.advanceDuePresentation(), true);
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
  const a = fixtureStore({ dir });
  a.apply('participants.points', { id: 2, delta: 7 });
  a.flush();
  assert.ok(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).participants[1].points === 7);
  const b = fixtureStore({ dir });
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
  const a = fixtureStore({ dir, rng: () => 0 });
  a.state.settings = { music: false, theme: 'verde', nightFrom: 'x', nightTo: '19:30' };
  a.apply('settings.set', { music: false });
  a.flush();
  const b = fixtureStore({ dir, rng: () => 0 });
  assert.equal(b.state.settings.theme, 'auto');
  assert.deepEqual([b.state.settings.nightFrom, b.state.settings.nightTo], ['17:30', '19:30']);
  assert.equal(b.state.settings.music, false, 'lo demás se conserva');
});

test('draw.players con tie: true guarda el desempate y el ganador ocupa el cupo', () => {
  const s = fixtureStore();
  s.apply('draw.game', { gameId: 1 }); // 4 jugadores
  assert.equal(s.state.draw.tie, null);
  s.apply('draw.players', { tie: true, duel: 'vaqueros' });
  const { tie, players } = s.state.draw;
  assert.equal(tie.duel, 'vaqueros');
  assert.equal(players.length, 4);
  assert.equal(players[tie.slot].participantId, tie[tie.winner].participantId);
  // sortear otra vez sin pedir nada borra el desempate anterior (con rng en 0 no sale ninguno)
  const s2 = fixtureStore({ rng: () => 0 });
  s2.apply('draw.game', { gameId: 1 });
  s2.apply('draw.players', { tie: true });
  assert.ok(s2.state.draw.tie);
  s2.apply('draw.players');
  assert.equal(s2.state.draw.tie, null);
});

test('el desempate se puede apagar y el ganador del duelo es quien puntúa', () => {
  const s = fixtureStore({ rng: (n) => n - 1 }); // la tirada siempre da el máximo: con duels activo, siempre hay desempate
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
  assert.equal(s.state.participants.find((p) => p.id === w.participantId).points, 100);
  const loser = tie[tie.winner === 'a' ? 'b' : 'a'];
  assert.equal(s.state.participants.find((p) => p.id === loser.participantId).played, false);
});

test('los juegos iniciales usan 100, 50, 25, 0 y draw.close registra puntajes individuales', () => {
  const s = fresh();
  assert.deepEqual(s.state.games[0].pointsByPlace, [100, 50, 25, 0]);
  s.apply('draw.game', { gameId: 4 }); // Pictionary de tecnología: 3 equipos de 2
  s.apply('draw.players');
  s.apply('draw.close', {
    placements: [
      { place: 1, team: 0 },
      { place: 2, team: 1 },
      { place: 3, team: 2 },
    ],
  });
  const awards = s.state.draw.result.individualAwards;
  assert.equal(awards.length, 6);
  assert.equal(awards.filter((a) => a.place === 1 && a.delta === 100).length, 2);
  assert.equal(awards.filter((a) => a.place === 2 && a.delta === 50).length, 2);
  assert.equal(awards.filter((a) => a.place === 3 && a.delta === 25).length, 2);
});

test('draw.rerollPlayer cambia solo un cupo sin repetir y draw.confirm pasa a fighting', () => {
  const s = fresh();
  s.apply('draw.game', { gameId: 1 });
  s.apply('draw.players');
  const before = s.state.draw.players.map((p) => p.participantId);
  s.apply('draw.rerollPlayer', { slot: 1 });
  const after = s.state.draw.players.map((p) => p.participantId);
  assert.equal(after[0], before[0]);
  assert.equal(after[2], before[2]);
  assert.notEqual(after[1], before[1]);
  assert.equal(new Set(after).size, after.length);

  s.apply('draw.confirm');
  assert.equal(s.state.draw.phase, 'fighting');
  s.apply('draw.close', { placements: [{ place: 1, participantIds: [after[0]] }] });
  assert.equal(s.state.draw.phase, 'result');
});

test('las actividades pueden repetirse: haberla jugado no la saca del azar', () => {
  const s = fresh();
  s.state.games.forEach((g) => (g.played = true));
  s.apply('draw.game', { gameId: 'random' });
  assert.equal(s.state.draw.game.id, 1, 'con todo jugado igual sale una actividad');
  s.apply('draw.cancel');
  s.apply('draw.game', { gameId: 'random' });
  assert.equal(s.state.draw.game.id, 1, 'y puede salir la misma otra vez');
});

test('la regla opcional evita solo la inmediata anterior, al sortear y al preparar', () => {
  const s = fresh();
  s.apply('settings.set', { avoidLastGame: true });
  s.apply('draw.game', { gameId: 'random' });
  const first = s.state.draw.game.id;
  assert.equal(s.state.lastGameId, first);
  s.apply('draw.cancel');
  s.apply('draw.game', { gameId: 'random' });
  assert.notEqual(s.state.draw.game.id, first, 'no repite la anterior');
  assert.equal(s.state.lastGameId, s.state.draw.game.id);
  s.apply('draw.cancel');
  s.apply('draw.prepare', { gameId: 'random' });
  assert.notEqual(s.state.draft.gameId, s.state.lastGameId, 'preparar también la evita');
  s.apply('draw.game', { gameId: first }); // a mano sí se puede elegir cualquiera
  assert.equal(s.state.draw.game.id, first);
  s.apply('leaderboard.reset');
  assert.equal(s.state.lastGameId, null, 'reiniciar los puntajes olvida la última');
});

test('un estado viejo con la regla de no repetir jugadas se limpia sin cambiar el azar', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-'));
  const saved = fixtureStore({ dir, rng: () => 0 });
  saved.state.settings.avoidRepeatGames = true;
  saved.flush();
  const back = fixtureStore({ dir, rng: () => 0 });
  assert.equal('avoidRepeatGames' in back.state.settings, false);
  assert.equal(back.state.settings.avoidLastGame, false, 'sin regla: pueden repetirse, hasta seguidas');
  assert.equal(back.state.lastGameId, null);
});
