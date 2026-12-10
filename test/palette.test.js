import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TARDE,
  NOCHE,
  TOKENS,
  INK,
  THEMES,
  DEFAULT_FROM,
  DEFAULT_TO,
  toMinutes,
  nightProgress,
  minuteOfDay,
  paletteAt,
  colorAt,
  contrast,
  inGamut,
  mix,
  css,
} from '../public/js/palette.js';

const STEPS = Array.from({ length: 21 }, (_, i) => i / 20);

test('toMinutes lee HH:MM y rechaza lo demás', () => {
  assert.equal(toMinutes('00:00'), 0);
  assert.equal(toMinutes('17:30'), 1050);
  assert.equal(toMinutes('23:59'), 1439);
  for (const bad of ['24:00', '7:30', '17:60', '1730', '', null, undefined, 1730]) assert.equal(toMinutes(bad), null, String(bad));
});

test('la noche sube en línea recta entre el inicio y el cierre', () => {
  const [from, to] = [toMinutes('17:30'), toMinutes('19:30')];
  assert.equal(nightProgress(toMinutes('12:00'), from, to), 0);
  assert.equal(nightProgress(from - 1, from, to), 0);
  assert.equal(nightProgress(from, from, to), 0);
  assert.equal(nightProgress(toMinutes('18:30'), from, to), 0.5);
  assert.equal(nightProgress(to, from, to), 1);
  assert.equal(nightProgress(toMinutes('23:00'), from, to), 1);
});

test('pasada la medianoche sigue siendo noche hasta el amanecer', () => {
  const [from, to] = [toMinutes('17:30'), toMinutes('19:30')];
  assert.equal(nightProgress(0, from, to), 1);
  assert.equal(nightProgress(toMinutes('04:59'), from, to), 1);
  assert.equal(nightProgress(toMinutes('05:00'), from, to), 0);
  assert.equal(nightProgress(toMinutes('09:00'), from, to), 0);
});

test('nightProgress nunca sale de 0 a 1, ni con horas absurdas', () => {
  for (const [from, to] of [[1050, 1170], [0, 1], [1200, 1200], [1300, 1000], [10, 400]]) {
    for (let m = 0; m < 1440; m += 7) {
      const p = nightProgress(m, from, to);
      assert.ok(p >= 0 && p <= 1 && Number.isFinite(p), `${from}-${to} ${m} → ${p}`);
    }
  }
});

test('minuteOfDay usa la zona del evento, no la del navegador', () => {
  const ms = Date.parse('2026-12-10T23:30:00Z'); // 18:30 en Lima (UTC-5)
  assert.equal(minuteOfDay(ms, 'America/Lima'), 18 * 60 + 30);
  assert.equal(minuteOfDay(ms, 'UTC'), 23 * 60 + 30);
  assert.equal(minuteOfDay(Date.parse('2026-12-10T05:00:00Z'), 'America/Lima'), 0, 'medianoche es 0, no 24:00');
  assert.ok(Number.isInteger(minuteOfDay(ms, 'No/Existe')), 'una zona rota no tumba la pantalla');
});

test('los extremos de paletteAt son las paletas de tarde y de noche', () => {
  assert.equal(paletteAt(0)['--ground'], css(TARDE.ground));
  assert.equal(paletteAt(1)['--ground'], css(NOCHE.ground));
  assert.equal(paletteAt(-3)['--ground'], paletteAt(0)['--ground'], 'recorta por debajo');
  assert.equal(paletteAt(9)['--ground'], paletteAt(1)['--ground'], 'recorta por encima');
  assert.equal(paletteAt(NaN)['--ground'], paletteAt(0)['--ground']);
  for (const t of STEPS) {
    const p = paletteAt(t);
    assert.equal(p['--on-cursor'], p['--ground'], 'el texto de la fila invertida es el fondo');
    for (const name of TOKENS) assert.match(p[`--${name}`], /^oklch\([\d.]+% [\d.]+ [\d.]+\)$/);
  }
});

test('las dos paletas tienen los mismos tokens y entran en sRGB', () => {
  assert.deepEqual(Object.keys(TARDE), Object.keys(NOCHE));
  for (const t of STEPS) for (const name of TOKENS) assert.ok(inGamut(colorAt(name, t)), `${name} en ${t}`);
});

test('la tinta pasa 7:1 sobre el fondo y sobre la superficie en todo el recorrido', () => {
  for (const t of STEPS) {
    const ground = colorAt('ground', t);
    const raise = colorAt('raise', t);
    assert.ok(contrast(INK, ground) >= 7, `tinta en ${t}`);
    assert.ok(contrast(colorAt('ink-2', t), ground) >= 7, `tinta 2 en ${t}`);
    assert.ok(contrast(colorAt('ink-3', t), ground) >= 7, `tinta 3 en ${t}`);
    assert.ok(contrast(colorAt('ink-3', t), raise) >= 7, `tinta 3 sobre superficie en ${t}`);
    assert.ok(contrast(colorAt('ink-3', t), colorAt('raise-2', t)) >= 4.5, `tinta 3 sobre superficie 2 en ${t}`);
  }
});

test('la fila invertida se lee y los bordes se ven en todo el recorrido', () => {
  for (const t of STEPS) {
    assert.ok(contrast(colorAt('ground', t), INK) >= 7, `texto de la fila invertida en ${t}`);
    assert.ok(contrast(colorAt('on-cursor-2', t), INK) >= 7, `texto 2 de la fila invertida en ${t}`);
    assert.ok(contrast(colorAt('line-strong', t), colorAt('ground', t)) >= 3, `borde fuerte en ${t}`);
    assert.ok(contrast(colorAt('line', t), colorAt('ground', t)) >= 1.5, `línea en ${t}`);
  }
});

test('el fondo de tarde es un verde oscuro y el de noche un azul oscuro, y ambos son oscuros', () => {
  const [Lt, , ht] = TARDE.ground;
  const [Ln, , hn] = NOCHE.ground;
  assert.ok(Lt <= 26 && Ln <= 30, 'oscuros para competir con la luz de la tarde');
  assert.ok(ht > 130 && ht < 180, 'verde');
  assert.ok(hn > 240 && hn < 290, 'azul');
  assert.ok(Ln > Lt, 'de noche el fondo sube de claridad para que se vea');
});

test('mix en OKLab: los extremos exactos y una claridad que no se sale', () => {
  const a = [20, 0.05, 158];
  const b = [25, 0.09, 22];
  const same = (x, y) => x.every((v, i) => Math.abs(v - y[i]) < 1e-6);
  assert.ok(same(mix(a, b, 0), a));
  assert.ok(same(mix(a, b, 1), b));
  const mid = mix(a, b, 0.5);
  assert.ok(mid[0] > 20 && mid[0] < 25);
  assert.ok(mid[1] < 0.05, 'el tono intermedio es más apagado que cualquiera de los dos, sin matiz sucio');
});

test('los valores de fábrica del servidor y de la pantalla coinciden', () => {
  assert.deepEqual(THEMES, ['auto', 'tarde', 'noche']);
  assert.ok(toMinutes(DEFAULT_FROM) < toMinutes(DEFAULT_TO));
});
