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

// ---- música de fiesta (el sorteo) ----

test('la música de fiesta es alegre: do mayor, más rápida que la calma y sin llegar a la tensión', async () => {
  const { partyEvents, partyIntro, PARTY_BPM, PARTY_STEP, PARTY_BARS, CALM_BPM, hz } = await import('../public/js/score.js');
  assert.ok(PARTY_BPM > CALM_BPM && PARTY_BPM <= 140);
  assert.ok(Math.abs(PARTY_STEP - 60 / PARTY_BPM / 2) < 1e-9);
  const major = new Set([0, 2, 4, 5, 7, 9, 11]);
  const pc = (f) => ((Math.round(12 * Math.log2(f / 440)) + 69) % 12 + 12) % 12;
  let notes = 0;
  for (let i = 0; i < PARTY_BARS * 8 * 2; i++) {
    const evs = partyEvents(i, PARTY_STEP);
    assert.ok(evs.length >= 2, 'siempre hay algo sonando');
    for (const e of evs) {
      assert.equal(e.bus, 'music');
      assert.ok(e.dur > 0 && e.dur < 1.5 && e.gain > 0 && e.gain <= 0.25, JSON.stringify(e));
      assert.ok(e.at >= 0 && e.at < PARTY_STEP);
      if (e.noise) {
        assert.ok(e.from > 0 && e.to > 0);
        continue;
      }
      assert.ok(Number.isFinite(e.freq) && e.freq > 30 && e.freq < 4000);
      if (e.wave === 'pulse' && e.width === 0.25 && e.gain === 0.055) {
        notes++;
        assert.ok(major.has(pc(e.freq)), `nota fuera de la escala de do mayor: ${e.freq}`);
      }
    }
  }
  assert.ok(notes >= 40, `la melodía tiene ${notes} notas en dos vueltas`);
  assert.equal(partyIntro().length, 5);
  assert.ok(hz(60) > 261 && hz(60) < 262);
});

test('la fiesta lleva bombo en el 1 y el 3 de cada compás, caja en el 2 y el 4, y se repite cada 8 compases', async () => {
  const { partyEvents, PARTY_STEP } = await import('../public/js/score.js');
  const kicks = (i) => partyEvents(i, PARTY_STEP).filter((e) => e.wave === 'sine' && e.to === 42).length;
  const snares = (i) => partyEvents(i, PARTY_STEP).filter((e) => e.noise && !e.hp && e.from === 5200 && e.dur === 0.12).length;
  for (let bar = 0; bar < 8; bar++) {
    assert.equal(kicks(bar * 8), 1);
    assert.equal(kicks(bar * 8 + 4), 1);
    assert.equal(snares(bar * 8 + 2), 1);
    assert.equal(snares(bar * 8 + 6), 1);
    assert.equal(kicks(bar * 8 + 1), 0);
  }
  assert.deepEqual(partyEvents(3, PARTY_STEP), partyEvents(3 + 64, PARTY_STEP));
});

// ---- duelos ----

test('los personajes de los duelos tienen el mismo tamaño en todas sus poses y solo usan colores conocidos', async () => {
  const { FIGHTERS, PIECES, stamp, compose } = await import('../public/js/duel-art.js');
  const allowed = new Set('.SNWLDRGY'.split(''));
  const dims = (rows) => ({ w: new Set(rows.map((r) => r.length)), h: rows.length });
  for (const [kind, f] of Object.entries(FIGHTERS)) {
    assert.ok(Object.keys(f.poses).length >= 2, kind);
    for (const [pose, rows] of Object.entries(f.poses)) {
      const d = dims(rows);
      assert.equal(d.w.size, 1, `${kind}/${pose}: filas de distinto ancho`);
      assert.equal([...d.w][0], f.w, `${kind}/${pose} ancho`);
      assert.equal(d.h, f.h, `${kind}/${pose} alto`);
      assert.ok(rows.join('').split('').every((c) => allowed.has(c)), `${kind}/${pose}: color desconocido`);
      assert.ok(rows.join('').includes('S'), `${kind}/${pose}: sin color de bando`);
    }
    assert.ok(f.head >= 0 && f.head <= f.w, `${kind}: la inicial cae dentro del dibujo`);
    if (f.hat) {
      assert.equal(f.hat.rows.length, f.h);
      assert.ok(f.hat.center[0] > 0 && f.hat.center[0] < f.w);
    }
  }
  // Una pose con arma estira el dibujo hacia el rival: más píxeles encendidos que la pose quieta.
  const lit = (rows) => rows.join('').replace(/\./g, '').length;
  assert.ok(lit(FIGHTERS.vaqueros.poses.fire) > lit(FIGHTERS.vaqueros.poses.draw));
  assert.ok(lit(FIGHTERS.vaqueros.poses.draw) > lit(FIGHTERS.vaqueros.poses.idle) - 2);
  for (const [k, rows] of Object.entries(PIECES)) assert.ok(rows.join('').split('').every((c) => allowed.has(c)), k);
  // stamp no se sale del lienzo ni pisa con transparencia
  const base = compose(4, 2, [[['AB', 'CD'], 3, 1]]);
  assert.deepEqual(base, ['....', '...A']);
  assert.deepEqual(stamp(['SS'], ['.W'], 0, 0), ['SW']);
});

test('un duelo dura lo que dice shared.js y el sorteo termina cuando acaba el último giro', async () => {
  const { DUELS, DUEL, DUEL_KINDS, playersSettleMs, playersSpinMs } = await import('../public/js/shared.js');
  assert.deepEqual(DUEL_KINDS.sort(), ['magos', 'nieve', 'samurai', 'sumo', 'tanques', 'vaqueros']);
  for (const k of DUEL_KINDS) assert.ok(DUELS[k].ms >= 8000 && DUELS[k].ms <= 12000 && DUELS[k].label, k);
  const players = Array.from({ length: 5 }, (_, i) => ({ slot: i }));
  assert.equal(playersSettleMs({ players, tie: null }), playersSpinMs(5));
  assert.equal(playersSettleMs({ players, tie: { duel: 'sumo' } }), playersSpinMs(5) + DUEL.beat + DUELS.sumo.ms + DUEL.respin);
});
