// Música de los duelos de desempate. Cada duelo tiene su propia partitura, compuesta contra el guion de duels.js:
// cuando arranca el duelo se programa entera de una vez (son datos puros, como score.js) y sound.js la toca en
// el canal de música, callando la de fiesta mientras dure.
//
// Todos siguen el mismo arco, con otro instrumento cada uno:
//   cortina    un barrido que sube
//   empate     un golpe grave cuando cae el cartel, y un zumbido debajo
//   cara a cara  el motivo del duelo entra de a poco, y un latido (el mismo del marco que pulsa en pantalla)
//   silencio   unos instantes sin nada, justo antes de la señal
//   señal      el golpe de arranque
//   pelea      el ritmo se acelera
//   golpe      un estallido, y medio segundo de silencio (el congelado del impacto)
//   cierre     una frase que resuelve cuando aparece el ganador, y se apaga con la cortina de salida
//
//   vaqueros  oeste: guitarra con vibrato, silbido, campanadas, caja que se acelera (mi menor, resuelve en mi mayor)
//   samurái   escala japonesa (la, si, do, mi, fa): koto, shakuhachi y redoble de taiko
//   tanques   marcha militar en re menor: caja, bombo, metales y timbal en cada cañonazo
//   magos     la menor armónica: arpa que se acelera, coro, pulsos que siguen los pasos de la esfera
//   nieve     cascabeles y un motivo de campanas en do menor que acaba en do mayor
//   sumo      taikos que se aceleran con el forcejeo, gritos de combate y un shakuhachi
//
// Un evento es el mismo de score.js; los tiempos (at, en segundos) cuentan desde que arranca el duelo, cortina
// incluida, y bus siempre es 'music'. Un tono puede llevar vib: { rate, depth } (depth es fracción de la frecuencia).
//
// Los momentos clave (CUES) están en milisegundos del guion de duels.js, sin el arranque dramático; si se mueve
// uno allá, se mueve aquí. test/score.test.js comprueba que caben en lo que dura cada duelo.

import { hz } from './score.js';
import { DUEL, DUELS } from './shared.js';

const M = 'music';
const CURTAIN = 0.7; // lo que tardan las barras de entrada en destapar
const INTRO = { title: 0, plates: 1500, vs: 2400, stare: 3400 }; // ms del guion, antes de sumar DUEL.lead

export const CUES = {
  vaqueros: { pre: [1700, 3200], go: 4700, hit: 5330, win: 6200 },
  samurai: { pre: [1700], go: 4300, cut: 5500, hit: 5850, win: 6800 },
  tanques: { pre: [1700], go: 3100, shots: [3100, 4200, 5300], hit: 5940, win: 6700 },
  magos: { pre: [1800], go: 2500, orb: [2800, 5550], hit: 5900, win: 6700 },
  nieve: { pre: [1700], go: 1800, shots: [1800, 3200, 4600], hit: 5740, win: 6700 },
  sumo: { pre: [1700], go: 2400, struggle: [3000, 5170], hit: 6120, win: 6900, shove: 5600 },
};

// Los momentos de un duelo en segundos desde que arranca (cortina incluida).
export function duelCues(kind) {
  const c = CUES[kind];
  const s = (ms) => CURTAIN + ms / 1000; // intro: sin lead
  const a = (ms) => CURTAIN + (ms + DUEL.lead) / 1000; // guion: con lead
  const out = {
    title: s(INTRO.title),
    plates: s(INTRO.plates),
    vs: s(INTRO.vs),
    stare: s(INTRO.stare),
    pre: c.pre.map(a),
    go: a(c.go),
    hit: a(c.hit),
    win: a(c.win),
    total: DUELS[kind].ms / 1000,
    beat: DUELS[kind].beat / 1000,
  };
  for (const k of ['cut', 'shove']) if (c[k] !== undefined) out[k] = a(c[k]);
  for (const k of ['shots', 'orb', 'struggle']) if (c[k]) out[k] = c[k].map(a);
  return out;
}

// ---------- los instrumentos ----------

const tone = (at, midi, dur, gain, wave = 'triangle', o = {}) => ({ at, freq: hz(midi), dur, gain, wave, bus: M, ...o });
const slide = (at, m0, m1, dur, gain, wave = 'sine', o = {}) => ({ at, freq: hz(m0), to: hz(m1), dur, gain, wave, bus: M, ...o });
const hush = (at, from, to, dur, gain, hp = false) => ({ noise: true, hp, from, to, at, dur, gain, bus: M });
const kick = (at, gain = 0.26) => ({ at, freq: 140, to: 40, dur: 0.24, gain, wave: 'sine', attack: 0.002, bus: M });
const thump = (at, gain = 0.2) => ({ at, freq: 84, to: 46, dur: 0.24, gain, wave: 'sine', attack: 0.004, bus: M });
const snare = (at, gain = 0.1) => hush(at, 7000, 1800, 0.13, gain, true);
const boom = (at, gain = 0.34) => ({ at, freq: 72, to: 28, dur: 1.4, gain, wave: 'sine', attack: 0.004, bus: M });
const whistle = (at, m0, m1, dur, gain = 0.06) => slide(at, m0, m1, dur, gain, 'sine', { attack: 0.08, vib: { rate: 5.4, depth: 0.012 } });
const breath = (at, m0, m1, dur, gain = 0.05) => slide(at, m0, m1, dur, gain, 'triangle', { attack: 0.22, vib: { rate: 5, depth: 0.014 } });

function taiko(o, at, gain = 0.28) {
  o.push({ at, freq: 100, to: 36, dur: 0.6, gain, wave: 'sine', attack: 0.003, bus: M }, hush(at, 1100, 150, 0.2, gain * 0.8));
}
function crash(o, at, gain = 0.2) {
  o.push(hush(at, 9000, 2600, 0.55, gain, true), hush(at, 3000, 400, 0.55, gain * 0.8));
}
// Una campana: un tono y sus parciales, con la caída larga.
function bell(o, at, midi, gain = 0.07) {
  for (const [k, g, d] of [[1, 1, 2.2], [2.01, 0.5, 1.6], [2.76, 0.35, 1.2], [4.07, 0.2, 0.8]]) {
    o.push({ at, freq: hz(midi) * k, dur: d, gain: gain * g, wave: 'sine', attack: 0.003, bus: M });
  }
}
// Latido: dos golpes graves (lub-dub) cada `period` segundos. Va con el marco que pulsa en pantalla.
function heart(o, from, to, period, gain = 0.2) {
  for (let x = from; x < to - 0.3; x += period) o.push(thump(x, gain), thump(x + 0.19, gain * 0.55));
}
// Redoble que se acelera y sube de volumen: `hit(at, gain)` pone cada golpe.
function roll(o, from, to, i0, i1, g0, g1, hit) {
  for (let x = from, k = 0; x < to; k++) {
    const p = (x - from) / (to - from);
    hit(x, g0 + (g1 - g0) * p);
    x += i0 + (i1 - i0) * p;
  }
}
// Lo que suena en todos: el barrido de la cortina, el golpe grave del cartel y el golpe del VS.
function opening(o, c, root) {
  o.push(slide(0, root, root + 19, CURTAIN, 0.07, 'sawtooth', { attack: 0.05 }));
  o.push(hush(0.1, 600, 5200, 0.55, 0.05));
  o.push(tone(c.title, root - 12, 1.9, 0.12, 'sawtooth', { attack: 0.02 }), tone(c.title, root - 11, 1.9, 0.05, 'sawtooth', { attack: 0.02 }));
  o.push(tone(c.title, root, 1.5, 0.05, 'pulse', { width: 0.5, attack: 0.02 }), kick(c.title, 0.3), boom(c.title, 0.2));
  crash(o, c.title, 0.22);
  o.push(kick(c.vs, 0.3), tone(c.vs, root - 12, 0.9, 0.09, 'triangle'));
  crash(o, c.vs, 0.12);
}
// El golpe del impacto, seguido de un instante de silencio (el congelado).
function impact(o, at, gain = 0.34) {
  o.push(boom(at, gain), kick(at, 0.32));
  crash(o, at, 0.3);
  o.push(hush(at, 2400, 80, 0.55, 0.22));
}

// ---------- vaqueros ----------

function vaqueros(o, c) {
  opening(o, c, 40);
  o.push(tone(c.title, 28, c.go - c.title - 0.5, 0.11, 'triangle', { attack: 0.5 }));
  // La guitarra: cuatro notas que se repiten y suben de volumen. Cada nota entra desafinada y se acomoda.
  const e = 60 / 66 / 2;
  const A = [52, null, 52, null, 52, 55, 57, null];
  const B = [52, null, 52, null, 59, 57, 55, null];
  const stop = c.go - 0.45;
  for (let i = 0, x = c.plates; x < stop; i++, x += e) {
    const m = (Math.floor(i / 8) % 2 ? B : A)[i % 8];
    if (m === null) continue;
    const g = 0.05 + 0.05 * Math.min(1, (x - c.plates) / (stop - c.plates));
    o.push({ at: x, freq: hz(m + 0.7), to: hz(m), dur: 0.38, gain: g, wave: 'pulse', width: 0.25, attack: 0.003, bus: M });
    if (i % 8 === 0) o.push(tone(x, m - 24, 0.8, 0.1));
  }
  o.push(whistle(c.stare + 0.2, 76, 79, 1.9), whistle(c.stare + 2.2, 81, 79, 1.3, 0.05));
  for (const x of [...c.pre, c.go]) bell(o, x, 64, 0.075);
  heart(o, c.stare, c.go - 0.4, c.beat, 0.2);
  // La caja se acelera y, justo antes de la señal, no suena nada.
  roll(o, c.go - 1.7, c.go - 0.45, 0.16, 0.05, 0.03, 0.09, (x, g) => o.push(snare(x, g)));
  // Señal.
  for (const m of [52, 59, 64, 67]) o.push(tone(c.go, m, 0.6, 0.055, 'pulse', { width: 0.5, attack: 0.004 }));
  o.push(kick(c.go, 0.3), hush(c.go, 800, 6000, 0.3, 0.1, true));
  crash(o, c.go, 0.15);
  for (let x = c.go + 0.15; x < c.hit - 0.05; x += 0.1) o.push(snare(x, 0.05));
  o.push(kick(c.go + 0.25, 0.22), kick(c.go + 0.45, 0.22));
  // Disparo, silencio, y la campana grave con el silbido que cae.
  impact(o, c.hit);
  bell(o, c.hit + 0.4, 52, 0.09);
  o.push(whistle(c.hit + 0.55, 79, 64, 1.7, 0.055));
  // Gana: el acorde mayor que faltaba, con la guitarra en arpegio.
  for (const m of [52, 59, 64, 68]) o.push(tone(c.win, m, 2.2, 0.065, 'triangle', { attack: 0.02 }), tone(c.win, m + 12, 2, 0.025, 'pulse', { width: 0.25, attack: 0.02 }));
  [52, 59, 64, 68, 71, 76].forEach((m, i) => o.push({ at: c.win + 0.1 + i * 0.2, freq: hz(m + 0.5), to: hz(m), dur: 0.5, gain: 0.07, wave: 'pulse', width: 0.25, attack: 0.003, bus: M }));
}

// ---------- samurái ----------

function samurai(o, c) {
  opening(o, c, 45);
  const e = 60 / 54;
  o.push(tone(c.title, 33, c.go - c.title - 0.3, 0.12, 'triangle', { attack: 0.5 }), tone(c.title + 0.2, 40, c.go - c.title - 0.6, 0.06, 'triangle', { attack: 0.5 }));
  // Koto: notas sueltas de la escala japonesa, con mucho aire entre ellas.
  const koto = [[0, 69], [1.5, 72], [3, 64], [4, 65], [5.5, 60], [7, 64], [8.5, 57], [10, 60]];
  for (const [b, m] of koto) {
    const x = c.plates + b * e;
    if (x < c.go - 0.5) o.push(tone(x, m, 0.8, 0.09, 'pulse', { width: 0.125, attack: 0.002 }), tone(x + 0.012, m + 12, 0.5, 0.025, 'pulse', { width: 0.125, attack: 0.002 }));
  }
  o.push(hush(c.stare + 0.15, 6000, 5000, 0.5, 0.014, true), breath(c.stare + 0.2, 72, 72, 2.4), breath(c.stare + 2.9, 69, 65, 1.3, 0.045));
  // Un taiko lento como latido, y un redoble que se acelera hasta el gong.
  for (let x = c.stare; x < c.go - 2.7; x += c.beat) {
    taiko(o, x, 0.2);
    o.push(hush(x + 0.55, 3000, 1200, 0.05, 0.05, true));
  }
  roll(o, c.go - 2.6, c.go - 0.35, 0.55, 0.1, 0.12, 0.3, (x, g) => taiko(o, x, g));
  // Señal: el taiko más grande, y detrás solo el viento y los pétalos.
  taiko(o, c.go, 0.38);
  crash(o, c.go, 0.2);
  for (let x = c.go + 0.4; x < c.cut - 0.3; x += 0.7) o.push(hush(x, 1400, 300, 0.5, 0.028));
  o.push(tone(c.cut, 77, 1.1, 0.1, 'pulse', { width: 0.125, attack: 0.002 }));
  // Corte.
  taiko(o, c.hit, 0.4);
  impact(o, c.hit, 0.3);
  [57, 64, 69, 72, 76].forEach((m, i) => o.push(tone(c.hit + 0.55 + i * 0.28, m, 1, 0.07, 'pulse', { width: 0.125, attack: 0.002 })));
  o.push(breath(c.hit + 0.6, 76, 72, 2.2, 0.05));
  for (const m of [33, 40, 45]) o.push(tone(c.win, m, 2.4, 0.08, 'triangle', { attack: 0.05 }));
}

// ---------- tanques ----------

function tanques(o, c) {
  opening(o, c, 38);
  const e = 60 / 92;
  const bass = [38, 38, 41, 36];
  // La marcha: bombo y caja, un bajo de pulso y los metales llamando.
  for (let i = 0, x = c.plates; x < c.hit - 0.2; i++, x += e) {
    const p = Math.min(1, (x - c.plates) / (c.hit - c.plates));
    if (i % 2 === 0) o.push(kick(x, 0.16 + 0.1 * p));
    else o.push(snare(x, 0.05 + 0.06 * p));
    if (i % 4 === 3) o.push(snare(x + e / 2, 0.04 + 0.04 * p));
    o.push(tone(x, bass[i % 4], 0.3, 0.07 + 0.04 * p, 'pulse', { width: 0.5, attack: 0.004 }));
  }
  for (const [d, m, len] of [[0, 62, 0.28], [0.4, 62, 0.28], [0.8, 65, 0.28], [1.2, 69, 0.9]]) o.push(tone(c.stare + 0.1 + d, m, len, 0.06, 'pulse', { width: 0.25, attack: 0.01 }));
  // Las cuerdas tiemblan en semicorcheas y suben hasta el último cañonazo.
  for (let x = c.stare; x < c.hit - 0.2; x += e / 4) {
    const p = (x - c.stare) / (c.hit - c.stare);
    o.push(tone(x, 45, 0.14, 0.02 + 0.05 * p, 'triangle', { attack: 0.004 }));
  }
  // Cada cañonazo: timbal y los metales.
  c.shots.forEach((x, i) => {
    taiko(o, x, 0.3);
    for (const m of [50, 57, 62]) o.push(tone(x, m, 0.5, 0.05 + 0.01 * i, 'pulse', { width: 0.5, attack: 0.006 }));
    crash(o, x, 0.1 + 0.03 * i);
  });
  // Impacto en el tanque rival y las ruinas.
  impact(o, c.hit, 0.36);
  for (const m of [38, 45, 50, 53]) o.push(tone(c.hit + 0.5, m, 2.2, 0.07, 'pulse', { width: 0.25, attack: 0.1 }));
  for (let k = 0; k < 5; k++) o.push(snare(c.hit + 0.6 + k * (0.18 + k * 0.05), 0.05 - k * 0.007));
  // Gana: fanfarria de metales en re mayor.
  [62, 66, 69, 74, 69, 74].forEach((m, i) => o.push(tone(c.win + i * 0.17, m, i < 5 ? 0.2 : 1.2, 0.07, 'pulse', { width: 0.25, attack: 0.006 })));
  taiko(o, c.win, 0.3);
  o.push(tone(c.win, 38, 2, 0.1, 'triangle'));
}

// ---------- magos ----------

const AHM = [57, 59, 60, 62, 64, 65, 68, 69, 71, 72, 74, 76, 77, 80, 81]; // la menor armónica, dos octavas

function magos(o, c) {
  opening(o, c, 45);
  // Un colchón de acordes lentos: la, fa, mi mayor (con el sol sostenido que pide resolver), la.
  const pad = [[45, 57, 60, 64], [41, 53, 57, 60], [40, 52, 56, 59], [45, 57, 60, 64]];
  pad.forEach((ch, i) => {
    const x = c.title + i * 3;
    for (const m of ch) o.push(tone(x, m, i === 3 ? 2.6 : 3.1, 0.04, 'triangle', { attack: 0.5 }));
    o.push(tone(x + 0.2, ch[3] + 12, i === 3 ? 2.2 : 2.6, 0.02, 'pulse', { width: 0.5, attack: 0.4, vib: { rate: 4.5, depth: 0.006 } }));
  });
  // El arpa: arpegios que suben un grado cada compás, y que se duplican de velocidad cuando conjuran.
  const shape = [0, 2, 4, 7, 9, 11, 9, 7];
  const slow = 60 / 80 / 4;
  const clashEnd = c.orb[1] + 0.3;
  for (let i = 0, x = c.plates; x < clashEnd; i++) {
    const fast = x >= c.go;
    const shift = Math.min(4, Math.floor(i / 8));
    const idx = Math.min(AHM.length - 1, shape[i % 8] + shift);
    const p = Math.min(1, (x - c.plates) / (clashEnd - c.plates));
    o.push(tone(x, AHM[idx], fast ? 0.2 : 0.4, 0.035 + 0.035 * p, fast ? 'pulse' : 'triangle', fast ? { width: 0.125, attack: 0.002 } : { attack: 0.004 }));
    x += fast ? slow / 2 : slow;
  }
  // Coro cuando conjuran.
  for (const m of [57, 60, 64, 69]) o.push(tone(c.go, m, 3, 0.03, 'pulse', { width: 0.5, attack: 0.3, vib: { rate: 5, depth: 0.01 } }));
  o.push(slide(c.go - 1, 57, 81, 1, 0.05, 'triangle', { attack: 0.5 }));
  // Los pulsos de la esfera: uno por cada paso que da, igual que en pantalla.
  for (let x = c.orb[0], k = 0; x <= c.orb[1] + 0.01; x += 0.25, k++) {
    const p = (x - c.orb[0]) / (c.orb[1] - c.orb[0]);
    o.push(tone(x, k % 2 ? 33 : 45, 0.22, 0.07 + 0.06 * p, 'pulse', { width: 0.25, attack: 0.004 }));
    if (k % 2 === 0) o.push(kick(x, 0.14 + 0.1 * p));
    if (k % 4 === 0) o.push(hush(x, 4000, 800, 0.2, 0.04 + 0.04 * p));
  }
  // El rayo llega.
  impact(o, c.hit, 0.36);
  [81, 76, 72, 69, 64, 60, 57].forEach((m, i) => o.push(tone(c.hit + 0.5 + i * 0.17, m, 0.8, 0.05, 'triangle', { attack: 0.004 })));
  for (const m of [45, 57, 60, 64]) o.push(tone(c.hit + 0.5, m, 2.4, 0.04, 'triangle', { attack: 0.3 }));
  // Gana: la mayor, con campanillas.
  for (const m of [57, 61, 64, 69]) o.push(tone(c.win, m, 2, 0.055, 'pulse', { width: 0.25, attack: 0.02 }));
  [81, 85, 88, 93].forEach((m, i) => o.push(tone(c.win + 0.1 + i * 0.12, m, 0.9, 0.035, 'sine', { attack: 0.004 })));
}

// ---------- bolas de nieve ----------

function nieve(o, c) {
  opening(o, c, 36);
  const e = 60 / 100 / 2; // corchea
  o.push(tone(c.title, 24, c.hit - c.title, 0.09, 'triangle', { attack: 0.6 }));
  const cell = [79, 75, 77, 72]; // el motivo de campanas, en do menor
  // Cascabeles (corcheas, y semicorcheas cuando empiezan los tiros) y el motivo, que gana una octava debajo al llegar el cara a cara.
  for (let x = c.plates, i = 0; x < c.hit; i++) {
    const fast = x >= c.go;
    const p = Math.min(1, (x - c.plates) / (c.hit - c.plates));
    o.push(hush(x, 9500, 7000, 0.05, 0.022 + 0.02 * p, true));
    if (!fast || i % 2 === 0) {
      const m = cell[i % 4];
      o.push(tone(x, m, 0.5, 0.04 + 0.03 * p, 'triangle', { attack: 0.003 }));
      if (x >= c.stare) o.push(tone(x, m - 12, 0.4, 0.03 + 0.02 * p, 'sine', { attack: 0.003 }));
    }
    x += fast ? e / 2 : e;
  }
  for (let x = c.stare; x < c.hit; x += e * 8) taiko(o, x, 0.22);
  for (let x = c.title + 1; x < c.hit - 0.5; x += 1.3) o.push(hush(x, 1400, 300, 0.5, 0.03));
  heart(o, c.stare, c.go - 0.2, c.beat, 0.14);
  // Cada tiro: timbal y acorde de do menor.
  c.shots.forEach((x, i) => {
    taiko(o, x, 0.26);
    for (const m of [48, 51, 55]) o.push(tone(x, m, 0.5, 0.045 + 0.01 * i, 'pulse', { width: 0.5, attack: 0.006 }));
  });
  impact(o, c.hit, 0.32);
  // Gana: las campanas resuelven en do mayor.
  [72, 76, 79, 84].forEach((m, i) => o.push(tone(c.hit + 0.5 + i * 0.2, m, 1.4, 0.06, 'sine', { attack: 0.003 }), tone(c.hit + 0.5 + i * 0.2, m + 12, 0.8, 0.02, 'sine', { attack: 0.003 })));
  for (const m of [48, 52, 55, 60]) o.push(tone(c.win, m, 2.2, 0.06, 'triangle', { attack: 0.03 }));
  for (const m of [72, 76, 79, 84]) o.push(tone(c.win, m, 1.8, 0.04, 'sine', { attack: 0.003 }));
  o.push(hush(c.win, 9500, 7000, 0.4, 0.04, true));
}

// ---------- sumo ----------

function sumo(o, c) {
  opening(o, c, 38);
  const end = c.shove + 0.5;
  o.push(tone(c.title, 26, end - c.title, 0.1, 'triangle', { attack: 0.5 }), tone(c.title, 33, end - c.title, 0.05, 'triangle', { attack: 0.5 }));
  o.push(breath(c.plates, 62, 62, 2.2, 0.05));
  // Taikos lentos mientras se miran, y el grito de ¡YA!.
  for (let x = c.stare; x < c.go - 0.3; x += c.beat) {
    taiko(o, x, 0.26);
    o.push(hush(x + 0.43, 3000, 1200, 0.05, 0.05, true));
  }
  o.push(slide(c.pre[0], 62, 38, 0.3, 0.07, 'sawtooth', { attack: 0.01 }), hush(c.pre[0], 3000, 500, 0.25, 0.06));
  taiko(o, c.go, 0.34);
  taiko(o, c.go + 0.12, 0.26);
  crash(o, c.go, 0.2);
  // Forcejeo: un golpe por cada paso, con las notas graves de la pentatónica.
  for (let x = c.struggle[0], k = 0; x <= c.struggle[1] + 0.01; x += 0.31, k++) {
    const p = (x - c.struggle[0]) / (c.struggle[1] - c.struggle[0]);
    taiko(o, x, 0.18 + 0.1 * p);
    if (k % 2) o.push(hush(x + 0.15, 3000, 1200, 0.05, 0.06, true));
    o.push(tone(x, k % 2 ? 41 : 38, 0.28, 0.07 + 0.04 * p, 'pulse', { width: 0.25, attack: 0.004 }));
    if (k % 3 === 2) o.push(slide(x, 58, 36, 0.2, 0.04, 'sawtooth'), hush(x, 2500, 400, 0.18, 0.035));
  }
  // El empujón final: redoble, grito, y el golpe contra el suelo.
  roll(o, c.struggle[1] + 0.35, c.shove, 0.12, 0.04, 0.1, 0.3, (x, g) => taiko(o, x, g));
  taiko(o, c.shove, 0.4);
  o.push(slide(c.shove, 64, 34, 0.35, 0.08, 'sawtooth', { attack: 0.01 }));
  crash(o, c.shove, 0.24);
  impact(o, c.hit, 0.34);
  [0.9, 1.9].forEach((d) => taiko(o, c.hit + d, 0.2));
  o.push(breath(c.hit + 0.5, 62, 57, 2, 0.05));
  for (const m of [38, 45, 50]) o.push(tone(c.win, m, 2.2, 0.08, 'triangle', { attack: 0.05 }));
}

const COMPOSE = { vaqueros, samurai, tanques, magos, nieve, sumo };

// La partitura completa de un duelo: { seconds, cues, events } con los eventos ordenados.
export function duelScore(kind) {
  const compose = COMPOSE[kind];
  if (!compose) return null;
  const c = duelCues(kind);
  const events = [];
  compose(events, c);
  events.sort((a, b) => a.at - b.at);
  return { seconds: c.total, cues: c, events };
}
