import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TENSE_FROM,
  CALM_STEP,
  isTense,
  tension,
  tenseBpm,
  stepSeconds,
  calmEvents,
  tenseEvents,
  tickPlan,
  startPlan,
} from '../public/js/score.js';
import { SPRITE, pathOf } from '../public/js/mascot.js';

const valid = (e) =>
  Number.isFinite(e.freq) && e.freq > 20 && e.freq < 12000 && e.dur > 0 && e.gain > 0 && e.gain < 0.5 && e.at >= 0 && ['music', 'sfx'].includes(e.bus);

test('la música se pone tensa solo con 5 minutos o menos y antes de empezar', () => {
  assert.equal(isTense(null), false);
  assert.equal(isTense(NaN), false);
  assert.equal(isTense(TENSE_FROM + 1), false);
  assert.equal(isTense(TENSE_FROM), true);
  assert.equal(isTense(120), true);
  assert.equal(isTense(0.2), true);
  assert.equal(isTense(0), false, 'cuando llega a cero ya empezó');
  assert.equal(isTense(-30), false);
});

test('la tensión sube de 0 a 1 mientras corren los 5 minutos', () => {
  assert.equal(tension(600), 0);
  assert.ok(tension(299) > 0 && tension(299) < 0.01);
  assert.ok(tension(150) > tension(250));
  assert.ok(Math.abs(tension(0.001) - 1) < 0.001);
});

test('en la cuenta final la música es más rápida que en calma y sigue acelerando', () => {
  assert.equal(stepSeconds(600), CALM_STEP);
  assert.equal(stepSeconds(null), CALM_STEP);
  assert.ok(stepSeconds(TENSE_FROM) < CALM_STEP * 0.65, 'ya al entrar es bastante más rápida');
  let prev = Infinity;
  for (let r = TENSE_FROM; r > 0; r -= 5) {
    const s = stepSeconds(r);
    assert.ok(s <= prev + 1e-12, `no desacelera a ${r}s`);
    prev = s;
  }
  assert.ok(tenseBpm(300) >= 128 && tenseBpm(0.01) <= 172.5);
});

test('cada paso de la música tensa y de la calma produce notas válidas', () => {
  for (const r of [300, 240, 120, 60, 14, 5, 1, 0.1]) {
    const step = stepSeconds(r);
    for (let i = 0; i < 64; i++) {
      const ev = tenseEvents(i, r, step);
      assert.ok(ev.length >= 3, 'bombo, bajo y arpegio como mínimo');
      assert.ok(ev.every(valid), `notas inválidas en paso ${i} a ${r}s`);
      assert.ok(ev.every((e) => e.at < step), 'ninguna nota empieza fuera de su paso');
    }
  }
  for (let i = 0; i < 64; i++) assert.ok(calmEvents(i).every(valid));
});

test('la música tensa tiene bombo en cada pulso y riser solo al final', () => {
  const kicks = (i, r) => tenseEvents(i, r, 0.2).filter((e) => e.wave === 'sine').length;
  assert.equal(kicks(0, 200), 1);
  assert.equal(kicks(1, 200), 0);
  assert.equal(kicks(2, 200), 1);
  const risers = (r) => tenseEvents(0, r, 0.2).filter((e) => e.to && e.wave === 'pulse').length;
  assert.equal(risers(100), 0);
  assert.equal(risers(10), 1);
});

test('los segundos suenan distinto según cuánto falta', () => {
  assert.equal(tickPlan(200).length, 1);
  assert.equal(tickPlan(30).length, 1);
  assert.ok(tickPlan(30)[0].gain > tickPlan(200)[0].gain, 'más fuerte cerca del final');
  assert.equal(tickPlan(7).length, 2, 'en los últimos 10 segundos suena también a medio segundo');
  assert.ok(tickPlan(7)[1].at === 0.5);
  for (const n of [3, 2, 1]) assert.ok(tickPlan(n)[0].dur >= 0.15, `pitido en ${n}`);
  assert.ok(tickPlan(0)[0].freq > tickPlan(1)[0].freq, 'el último pitido es más agudo');
  assert.notEqual(tickPlan(100)[0].freq, tickPlan(101)[0].freq, 'alterna tic y toc');
  for (let n = 0; n <= TENSE_FROM; n++) assert.ok(tickPlan(n).every(valid), `tic ${n}`);
  assert.ok(tickPlan(10).every((e) => e.bus === 'sfx'), 'el tictac es un efecto, no música');
});

test('al empezar suena una fanfarria de efectos', () => {
  const plan = startPlan();
  assert.ok(plan.length >= 6 && plan.every(valid));
  assert.ok(plan.every((e) => e.bus === 'sfx'));
});

test('el sprite de la mascota tiene 16×8 píxeles y todos sus cuadros dibujan algo', () => {
  assert.equal(SPRITE.W, 16);
  assert.equal(SPRITE.H, 8);
  const names = Object.keys(SPRITE.frames);
  assert.deepEqual(names.sort(), ['blink', 'jump', 'stand', 'stepA', 'stepB']);
  for (const n of names) assert.match(SPRITE.frames[n], /^M\d+ \d+h\d+v1h-\d+z/, n);
  assert.notEqual(SPRITE.frames.stepA, SPRITE.frames.stepB, 'la caminata alterna las patas');
  assert.notEqual(SPRITE.frames.stand, SPRITE.frames.blink, 'al parpadear cambian los ojos');
  const g = Array.from({ length: 8 }, (_, r) => Array.from({ length: 16 }, (_, c) => r === 0 && c < 3));
  assert.equal(pathOf(g), 'M0 0h3v1h-3z');
});
