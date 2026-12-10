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
import { CLAUDE, HAT, CODEX, GIFT, giftTone, pathsOf, svgInner, size } from '../public/js/sprites.js';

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

test('los sprites tienen las medidas y los colores que usa la pantalla', () => {
  for (const [name, rows] of Object.entries(CLAUDE)) {
    assert.deepEqual(size(rows), { w: 16, h: 8 }, `claude ${name}`);
    assert.deepEqual(Object.keys(pathsOf(rows)), ['B'], `claude ${name} es de un solo color`);
  }
  assert.deepEqual(size(HAT), { w: 16, h: 5 });
  assert.deepEqual(Object.keys(pathsOf(HAT)).sort(), ['R', 'W'], 'el gorro es rojo y blanco');
  for (const [name, rows] of Object.entries(CODEX)) {
    assert.deepEqual(size(rows), { w: 20, h: 8 }, `codex ${name}`);
    assert.deepEqual(Object.keys(pathsOf(rows)), ['I'], `codex ${name} es blanco`);
  }
  assert.notEqual(svgInner(CLAUDE.stand), svgInner(CLAUDE.stepB), 'la caminata alterna las patas');
  assert.notEqual(svgInner(CLAUDE.stand), svgInner(CLAUDE.blink), 'al parpadear cambian los ojos');
  assert.notEqual(svgInner(CODEX.stand), svgInner(CODEX.punch), 'al pegar el brazo se estira');
  const lit = (rows) => rows.join('').replaceAll('.', '').length;
  assert.equal(lit(CODEX.punch) - lit(CODEX.stand), 4, 'el brazo gana dos columnas en dos filas');
});

test('el gorro cabe sobre la cabeza de Claude', () => {
  // el cuerpo ocupa las columnas 2 a 13; el gorro no se sale de ellas ni un píxel por abajo
  const brim = HAT[HAT.length - 1];
  assert.equal(brim.indexOf('W'), 2);
  assert.equal(brim.lastIndexOf('W'), 13);
  for (const row of HAT) assert.equal(row.length, 16);
});

test('el regalo tiene tapa y caja, y se puede pintar de verde', () => {
  assert.deepEqual(size(GIFT.lid), { w: 11, h: 4 });
  assert.deepEqual(size(GIFT.box), { w: 11, h: 4 });
  assert.deepEqual(Object.keys(pathsOf(giftTone(GIFT.lid, 'R'))).sort(), ['R', 'W']);
  assert.deepEqual(Object.keys(pathsOf(giftTone(GIFT.lid, 'G'))).sort(), ['G', 'W']);
});

test('pathsOf une los píxeles contiguos del mismo color en un solo rectángulo', () => {
  assert.deepEqual(pathsOf(['BB.B']), { B: 'M0 0h2v1h-2zM3 0h1v1h-1z' });
  assert.deepEqual(pathsOf(['..', 'RW']), { R: 'M0 1h1v1h-1z', W: 'M1 1h1v1h-1z' });
});
