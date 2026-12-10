import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ART, flipRows } from '../public/js/skit-art.js';
import { CLAUDE, pathsOf } from '../public/js/sprites.js';
import { SKITS } from '../public/js/skits.js';
import { planBounce, bounceAt, cornerOf, wallsAt, fold, SPEED, SPAN, WALLS } from '../public/js/bounce.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Recorre un dibujo o un conjunto de cuadros y entrega cada lista de filas con su nombre.
function* sprites(name, value) {
  if (Array.isArray(value)) yield [name, value];
  else for (const [key, inner] of Object.entries(value)) yield* sprites(`${name}.${key}`, inner);
}
const ALL = [...sprites('ART', ART)];
const dims = (rows) => ({ h: rows.length, w: rows[0].length });

// ---------- dibujos ----------

test('cada dibujo es un rectángulo: todas sus filas miden lo mismo', () => {
  for (const [name, rows] of ALL) {
    assert.ok(rows.length > 0, name);
    for (const row of rows) assert.equal(row.length, rows[0].length, `${name}: fila de ${row.length} en un dibujo de ${rows[0].length}`);
  }
});

test('los dibujos nuevos solo usan letras que la pantalla sabe pintar y que no chocan con los duelos', () => {
  const screen = new Set([...read('public/css/screen.css').matchAll(/\.px-([A-Z])\b/g)].map((m) => m[1]));
  const duel = new Set([...read('public/css/duel.css').matchAll(/\.px-([A-Z])\b/g)].map((m) => m[1]));
  const used = new Set(ALL.flatMap(([, rows]) => [...rows.join('')]).filter((ch) => ch !== '.'));
  for (const ch of used) {
    assert.ok(screen.has(ch), `la letra ${ch} no tiene color en screen.css`);
    // duel.css se carga después y pisaría el color; solo W (blanco) puede repetirse porque es el mismo.
    if (duel.has(ch)) assert.equal(ch, 'W', `la letra ${ch} también la pinta duel.css`);
  }
});

test('los cuadros de un mismo dibujo comparten medidas, para que no salte al animarse', () => {
  for (const key of Object.keys(CLAUDE)) {
    assert.deepEqual(dims(ART.TEACHER[key]), dims(CLAUDE[key]), `profesora.${key}`);
    assert.deepEqual(dims(ART.SANTA[key]), dims(CLAUDE[key]), `Papá Noel.${key}`);
  }
  const sets = { MOSQUITO: ART.MOSQUITO, AMBULANCE: ART.AMBULANCE, REINDEER: ART.REINDEER, ARMS: ART.ARMS, 'SLEIGHS.santa': ART.SLEIGHS.santa, 'SLEIGHS.regalos': ART.SLEIGHS.regalos };
  for (const [name, set] of Object.entries(sets)) {
    const [first, ...rest] = Object.values(set);
    for (const rows of rest) assert.deepEqual(dims(rows), dims(first), name);
  }
  assert.deepEqual(dims(ART.SLEIGHS.santa.a), dims(ART.SLEIGHS.regalos.a), 'los dos trineos miden igual');
});

test('las piezas que se montan unas sobre otras tienen las medidas que el guion supone', () => {
  assert.deepEqual(dims(ART.TROPHY), { h: 28, w: 15 });
  assert.deepEqual(dims(ART.BURPY), { h: 18, w: 16 }, 'fx.js dibuja a Burpy en un recuadro de 24u×31u: 16×18 píxeles de 1.5u y el nombre debajo');
  assert.deepEqual(dims(ART.ARMS.mid), { h: 8, w: 14 });
  assert.deepEqual(dims(ART.ARMS_UP), { h: 4, w: 16 }, 'los brazos en alto cubren el ancho de Claude');
  assert.deepEqual(dims(ART.SLEIGHS.santa.a), { h: 19, w: 52 });
  assert.equal(dims(ART.TEACHER.stand).w, 16);
});

test('un dibujo reflejado conserva sus píxeles', () => {
  const rows = ART.AMBULANCE.a;
  const flipped = flipRows(rows);
  assert.deepEqual(dims(flipped), dims(rows));
  assert.deepEqual(flipRows(flipped), rows);
  assert.equal(Object.values(pathsOf(flipped)).join('').length > 0, true);
});

test('los cuadros que se alternan sí se distinguen entre sí', () => {
  assert.notDeepEqual(ART.AMBULANCE.a, ART.AMBULANCE.b, 'la sirena parpadea');
  assert.notDeepEqual(ART.REINDEER.a, ART.REINDEER.b, 'los renos galopan');
  assert.notDeepEqual(ART.MOSQUITO.up, ART.MOSQUITO.down, 'el zancudo aletea');
  assert.notDeepEqual(ART.ARMS.claude, ART.ARMS.codex, 'el pulso se inclina a un lado y al otro');
  assert.notDeepEqual(ART.ARMS.breakClaude, ART.ARMS.breakCodex);
});

// ---------- el rebote ----------

// Generador determinista para repetir los mismos sorteos.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const BOX = { bw: 192 - 24, bh: 108 - 31 }; // escenario menos el recuadro de Burpy (24u x 31u)

test('el rebote siempre termina en una esquina exacta', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const plan = planBounce(BOX.bw, BOX.bh, seeded(seed));
    const end = bounceAt(plan, plan.ms);
    const corner = cornerOf(plan);
    assert.ok([0, BOX.bw].includes(end.x) && [0, BOX.bh].includes(end.y), `semilla ${seed}: (${end.x}, ${end.y}) no es esquina`);
    assert.deepEqual(end, corner);
    // y la cuenta sin plegar de verdad llega ahí, sin redondeos que la desvíen
    const t = plan.ms / 1000;
    assert.ok(Math.abs(fold(plan.ux0 + plan.vx * t, plan.bw) - end.x) < 1e-6, `semilla ${seed}: x`);
    assert.ok(Math.abs(fold(plan.uy0 + plan.vy * t, plan.bh) - end.y) < 1e-6, `semilla ${seed}: y`);
  }
});

test('el logo no se sale de la caja ni toca una esquina antes de tiempo', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const plan = planBounce(BOX.bw, BOX.bh, seeded(seed * 7));
    for (let ms = 0; ms < plan.ms; ms += 8) {
      const { x, y } = bounceAt(plan, ms);
      assert.ok(x >= -1e-9 && x <= BOX.bw + 1e-9 && y >= -1e-9 && y <= BOX.bh + 1e-9, `semilla ${seed} a ${ms} ms: (${x}, ${y})`);
      if (ms < plan.ms - 60) {
        const onX = x < 1e-6 || x > BOX.bw - 1e-6;
        const onY = y < 1e-6 || y > BOX.bh - 1e-6;
        assert.equal(onX && onY, false, `semilla ${seed}: esquina falsa a ${ms} ms`);
      }
    }
  }
});

test('el rebote dura, corre y rebota dentro de lo que se ve bien', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 400; seed++) {
    const plan = planBounce(BOX.bw, BOX.bh, seeded(seed * 13));
    assert.ok(plan.ms >= SPAN[0] && plan.ms <= SPAN[1], `semilla ${seed}: ${plan.ms} ms`);
    assert.ok(plan.vx >= SPEED.x[0] - 1e-9 && plan.vx <= SPEED.x[1] + 1e-9, `vx ${plan.vx}`);
    assert.ok(plan.vy >= SPEED.y[0] - 1e-9 && plan.vy <= SPEED.y[1] + 1e-9, `vy ${plan.vy}`);
    const before = wallsAt(plan, plan.ms - 1);
    const hits = before.x + before.y;
    assert.ok(hits >= WALLS[0] && hits <= WALLS[1], `semilla ${seed}: ${hits} paredes`);
    const c = cornerOf(plan);
    seen.add(`${c.x ? 'der' : 'izq'}-${c.y ? 'abajo' : 'arriba'}`);
  }
  assert.equal(seen.size, 4, 'cae en las cuatro esquinas, no siempre en la misma');
});

test('con la misma semilla el recorrido es el mismo, y sin semilla no se rompe', () => {
  assert.deepEqual(planBounce(BOX.bw, BOX.bh, seeded(5)), planBounce(BOX.bw, BOX.bh, seeded(5)));
  const plan = planBounce(BOX.bw, BOX.bh);
  assert.ok(Number.isFinite(plan.ms) && plan.ms > 0);
  assert.throws(() => planBounce(0, 10), RangeError);
});

test('un recorrido de ensayo termina en esquina aunque la caja sea muy distinta', () => {
  for (const [bw, bh] of [[100, 100], [168, 80], [40, 200], [300, 30]]) {
    const plan = planBounce(bw, bh, seeded(bw + bh));
    const end = bounceAt(plan, plan.ms);
    assert.ok([0, bw].includes(end.x) && [0, bh].includes(end.y), `${bw}x${bh}`);
  }
});

test('el pliegue refleja en las paredes', () => {
  assert.equal(fold(0, 10), 0);
  assert.equal(fold(10, 10), 10);
  assert.equal(fold(12, 10), 8);
  assert.equal(fold(20, 10), 0);
  assert.equal(fold(-3, 10), 3);
  assert.equal(fold(25, 10), 5);
});

// ---------- los sucesos ----------

test('el director lanza cada suceso por un nombre que existe, y ninguno queda sin lanzarse', () => {
  const asked = [...read('public/js/events.js').matchAll(/skits\.run\('([a-z]+)'\)/g)].map((m) => m[1]);
  assert.deepEqual([...asked].sort(), Object.keys(SKITS).sort());
  assert.equal(typeof Object.values(SKITS)[0], 'function');
});

test('cada sonido que pide un guion existe en sound.js', () => {
  const asked = new Set([...read('public/js/skits.js').matchAll(/S\.sfx\('([a-z]+)'\)/g)].map((m) => m[1]));
  const sound = read('public/js/sound.js');
  const block = sound.slice(sound.indexOf('skit(kind)'));
  const known = new Set([...block.matchAll(/case '([a-z]+)':/g)].map((m) => m[1]));
  assert.ok(asked.size >= 20, 'el guion pide sonidos');
  for (const name of asked) assert.ok(known.has(name), `sound.js no tiene el sonido «${name}»`);
});

test('el sorteo no se interrumpe con la transición larga', () => {
  const src = read('public/js/fx.js');
  assert.match(src, /name === 'sorteo'/);
  assert.match(src, /preview/);
  assert.match(src, /long: true/);
});
