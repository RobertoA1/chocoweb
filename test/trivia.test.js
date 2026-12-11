import test from 'node:test';
import assert from 'node:assert/strict';
import { Store, CmdError } from '../server/store.js';
import { TRIVIA_COURSES, TRIVIA_QUESTIONS } from '../public/js/trivia-data.js';
import { TRIVIA_POINTS, triviaPointsFor } from '../public/js/shared.js';

function makeStore(clock = { t: 1_000_000 }) {
  const store = new Store({ timers: false, now: () => clock.t });
  store.apply('participants.import', {
    text: 'Ana Torres, ana@unitru.edu.pe\nBeto Ruiz, beto@unitru.edu.pe\nCarla Diaz, carla@unitru.edu.pe',
  });
  return { store, clock };
}

test('el banco de Trivia tiene 24 preguntas: 8 cursos con 3 preguntas (fácil, media, difícil) cada uno', () => {
  assert.equal(TRIVIA_COURSES.length, 8);
  assert.equal(TRIVIA_QUESTIONS.length, 24);
  const byCourse = new Map();
  const answerCounts = [0, 0, 0, 0];
  for (const q of TRIVIA_QUESTIONS) {
    assert.ok(TRIVIA_COURSES.includes(q.course), `curso desconocido: ${q.course}`);
    assert.equal(q.options.length, 4);
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3);
    answerCounts[q.answer] += 1;
    const list = byCourse.get(q.course) ?? [];
    list.push(q.difficulty);
    byCourse.set(q.course, list);
  }
  for (const course of TRIVIA_COURSES) {
    assert.deepEqual(byCourse.get(course)?.sort(), ['dificil', 'facil', 'media']);
  }
  assert.equal(answerCounts.reduce((a, b) => a + b, 0), 24);
});

test('Trivia asigna 20s a fáciles, 30s a medias y 40s a difíciles en modo automático', () => {
  const { store, clock } = makeStore();
  // Preguntas 4 (fácil), 5 (media), 6 (difícil) son índices 3, 4, 5
  store.apply('trivia.start', { index: 3 });
  assert.equal(store.state.trivia.endsAt - clock.t, 20_000);
  store.apply('trivia.reveal', {});

  store.apply('trivia.start', { index: 4 });
  assert.equal(store.state.trivia.endsAt - clock.t, 30_000);
  store.apply('trivia.reveal', {});

  store.apply('trivia.start', { index: 5 });
  assert.equal(store.state.trivia.endsAt - clock.t, 40_000);
});

test('triviaPointsFor premia la rapidez dentro del rango configurado', () => {
  assert.equal(triviaPointsFor(0, 20_000), TRIVIA_POINTS.max);
  assert.equal(triviaPointsFor(20_000, 20_000), TRIVIA_POINTS.min);
  assert.equal(triviaPointsFor(30_000, 20_000), TRIVIA_POINTS.min);
  assert.ok(triviaPointsFor(3_000, 20_000) > triviaPointsFor(12_000, 20_000));
});

test('Trivia oculta la respuesta mientras está abierta y acredita puntos al revelar', () => {
  const { store, clock } = makeStore();
  const [ana, beto, carla] = store.state.participants;
  const q0 = TRIVIA_QUESTIONS[0];
  const wrong = (q0.answer + 1) % 4;

  store.apply('trivia.config', { durationSec: 20 });
  store.apply('trivia.start', { index: 0 });
  assert.equal(store.state.scene, 'trivia');

  // Pantalla pública y jugador no ven la respuesta correcta todavía
  const pubOpen = store.view({ control: false });
  assert.equal(pubOpen.trivia.phase, 'question');
  assert.equal(pubOpen.trivia.question.answer, undefined);
  assert.equal(store.playerView(ana.id).trivia.question.answer, undefined);
  // El operador sí la ve en /control
  assert.equal(store.view({ control: true }).trivia.question.answer, q0.answer);

  // Ana responde rápido y bien; Beto responde más lento y bien; Carla falla
  clock.t += 2_000;
  store.answerTrivia(ana.id, { choice: q0.answer });
  assert.throws(() => store.answerTrivia(ana.id, { choice: wrong }), CmdError);

  clock.t += 10_000;
  store.answerTrivia(beto.id, { choice: q0.answer });
  store.answerTrivia(carla.id, { choice: wrong });

  assert.equal(store.view({ control: false }).trivia.answeredCount, 3);

  store.apply('trivia.reveal', {});
  const pubRev = store.view({ control: false });
  assert.equal(pubRev.trivia.phase, 'revealed');
  assert.equal(pubRev.trivia.question.answer, q0.answer);
  assert.equal(pubRev.trivia.lastResult.correctCount, 2);
  assert.equal(pubRev.trivia.lastResult.total, 3);

  const anaPts = store.playerView(ana.id).trivia.myAnswer.earned;
  const betoPts = store.playerView(beto.id).trivia.myAnswer.earned;
  assert.ok(anaPts > betoPts && betoPts >= TRIVIA_POINTS.min && anaPts <= TRIVIA_POINTS.max);
  assert.equal(store.playerView(carla.id).trivia.myAnswer.earned, 0);
  assert.equal(ana.points, anaPts);
  assert.equal(beto.points, betoPts);
  assert.equal(carla.points, 0);
  assert.equal(store.playerView(ana.id).points, 1000 + anaPts);
  assert.equal(store.playerView(beto.id).points, 1000 + betoPts);
  assert.equal(store.playerView(carla.id).points, 1000);
});

test('Trivia cierra y revela automáticamente al vencer el reloj', () => {
  const { store, clock } = makeStore();
  const [ana] = store.state.participants;
  const q1 = TRIVIA_QUESTIONS[1];

  store.apply('trivia.config', { durationSec: 15 });
  store.apply('trivia.start', { index: 1 });
  clock.t += 5_000;
  store.answerTrivia(ana.id, { choice: q1.answer });

  // Antes de vencer no cierra
  assert.equal(store.advanceDueTrivia(), false);
  // Al vencer cierra y acredita puntos
  clock.t += 10_000;
  assert.equal(store.advanceDueTrivia(), true);
  assert.equal(store.state.trivia.phase, 'revealed');
  assert.ok(ana.points > 0);
  assert.equal(store.playerView(ana.id).points, 1000 + ana.points);

  // Ya no admite respuestas tras el cierre
  assert.throws(() => store.answerTrivia(ana.id, { choice: q1.answer }), CmdError);
});

test('Trivia soporta ranking, lobby y reinicio conservando duración', () => {
  const { store } = makeStore();
  store.apply('trivia.config', { durationSec: 30 });
  store.apply('trivia.start', { index: 0 });
  store.apply('trivia.podium', {});
  assert.equal(store.state.trivia.phase, 'podium');
  assert.deepEqual(store.state.trivia.played, [0]);

  store.apply('trivia.idle', {});
  assert.equal(store.state.trivia.phase, 'idle');

  store.apply('trivia.reset', {});
  assert.equal(store.state.trivia.phase, 'idle');
  assert.equal(store.state.trivia.durationSec, 30);
  assert.deepEqual(store.state.trivia.played, []);
});
