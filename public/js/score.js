// Partitura de /pantalla: qué notas suenan en cada paso. Son datos puros, sin WebAudio, para que se puedan
// probar con node (test/score.test.js). sound.js los convierte en osciladores.
//
// Tres músicas, de menos a más urgente:
//   calma  — la de espera: 76 BPM, Am F C G, bajo triangular, arpegio suave y una melodía suelta con eco.
//   tensa  — los últimos 5 minutos antes de empezar: arranca en 128 BPM y acelera hasta 172, bombo en cada
//            pulso, bajo de pulso entrecortado, arpegio en semicorcheas, alarma de segunda menor y, en los
//            últimos 15 segundos, un riser que sube. Am F G E (el mi mayor es la dominante: pide resolver).
//   fiesta — la del sorteo: do mayor, 132 BPM, saltarina como la de un juego de mesa con minijuegos.
//            Ocho compases (C Am F G | C Em F G), bajo que rebota, acordes a contratiempo, melodía de
//            pulso brillante y batería de ruido (bombo, caja y platillo). Gana la tensa si faltan 5 minutos.
//
// Un evento es { at, freq, to?, dur, gain, wave, width?, attack?, bus } con at y dur en segundos.
// La batería es { noise: true, hp?, from, to, at, dur, gain, bus }: ruido filtrado en vez de un tono.

export const TENSE_FROM = 300; // segundos: desde aquí la música se pone tensa y los segundos suenan
export const CALM_BPM = 76;
export const CALM_STEP = 60 / CALM_BPM / 2; // cada paso es una corchea

export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

export const isTense = (remaining) => Number.isFinite(remaining) && remaining > 0 && remaining <= TENSE_FROM;

// 0 en calma, y de casi 0 a 1 mientras corren los 5 minutos.
export const tension = (remaining) => (isTense(remaining) ? 1 - remaining / TENSE_FROM : 0);

export function tenseBpm(remaining) {
  const t = tension(remaining);
  return 128 + 18 * t + 26 * t ** 3;
}

// Duración de un paso (corchea) en segundos según lo que falta.
export const stepSeconds = (remaining) => (isTense(remaining) ? 60 / tenseBpm(remaining) / 2 : CALM_STEP);

// ---------- música en calma ----------

const CALM_BARS = [
  { root: 45, tones: [57, 60, 64, 67] },
  { root: 41, tones: [53, 57, 60, 64] },
  { root: 48, tones: [60, 64, 67, 71] },
  { root: 43, tones: [55, 59, 62, 64] },
];
const PENTA = [69, 72, 74, 76, 79, 81]; // la menor pentatónica

export function calmEvents(i, rand = Math.random) {
  const bar = CALM_BARS[Math.floor(i / 8) % CALM_BARS.length];
  const s = i % 8;
  const S = CALM_STEP;
  const out = [];
  if (s === 0) out.push({ at: 0, freq: hz(bar.root), dur: S * 3.6, gain: 0.2, wave: 'triangle', bus: 'music' });
  if (s === 4) out.push({ at: 0, freq: hz(bar.root + 7), dur: S * 2.6, gain: 0.13, wave: 'triangle', bus: 'music' });
  if (rand() > 0.14) {
    const tone = bar.tones[[0, 1, 2, 3, 2, 1, 2, 1][s]];
    out.push({ at: 0, freq: hz(tone), dur: S * 1.5, gain: s === 0 ? 0.075 : 0.045, wave: 'pulse', width: 0.25, bus: 'music' });
  }
  if ((s === 0 || s === 3 || s === 5) && rand() < 0.5) {
    const m = PENTA[Math.floor(rand() * PENTA.length)];
    out.push({ at: 0, freq: hz(m), dur: S * 3.2, gain: 0.05, wave: 'pulse', width: 0.125, attack: 0.02, bus: 'music' });
  }
  return out;
}

// ---------- música tensa ----------

const TENSE_BARS = [
  { root: 45, tones: [57, 60, 64, 69] }, // Am
  { root: 41, tones: [53, 57, 60, 65] }, // F
  { root: 43, tones: [55, 59, 62, 67] }, // G
  { root: 40, tones: [52, 56, 59, 64] }, // E, con sol sostenido
];
const BASS_LINE = [0, 0, 12, 0, 0, 12, 0, 7];
const ARP_LINE = [0, 1, 2, 3, 2, 3, 1, 2];

// i: número de paso (8 por compás), remaining: segundos que faltan, step: duración de este paso en segundos.
export function tenseEvents(i, remaining, step) {
  const bar = TENSE_BARS[Math.floor(i / 8) % TENSE_BARS.length];
  const barNo = Math.floor(i / 8);
  const s = i % 8;
  const t = tension(remaining);
  const out = [];

  // Bombo en cada pulso (cada dos corcheas).
  if (s % 2 === 0) out.push({ at: 0, freq: 150, to: 42, dur: 0.16, gain: 0.2 + 0.06 * t, wave: 'sine', attack: 0.002, bus: 'music' });

  // Bajo entrecortado.
  out.push({ at: 0, freq: hz(bar.root + BASS_LINE[s]), dur: step * 0.85, gain: 0.1 + 0.03 * t, wave: 'pulse', width: 0.25, bus: 'music' });

  // Arpegio en semicorcheas, una octava arriba.
  const a = bar.tones[ARP_LINE[s]] + 12;
  const b = bar.tones[ARP_LINE[(s + 1) % 8]] + 12;
  const ag = 0.04 + 0.025 * t;
  out.push({ at: 0, freq: hz(a), dur: step * 0.5, gain: ag, wave: 'pulse', width: 0.125, bus: 'music' });
  out.push({ at: step / 2, freq: hz(b), dur: step * 0.5, gain: ag * 0.8, wave: 'pulse', width: 0.125, bus: 'music' });

  // Acordes cortos a contratiempo.
  if (s === 2 || s === 6) {
    for (const m of bar.tones.slice(0, 3)) {
      out.push({ at: 0, freq: hz(m), dur: step * 0.7, gain: 0.03, wave: 'pulse', width: 0.5, bus: 'music' });
    }
  }

  // Alarma: nota aguda que en compases impares se arrima un semitono, como una sirena lejana.
  if (s === 0 || (t > 0.5 && s === 4)) {
    const m = bar.tones[3] + 12 + (barNo % 2 ? 1 : 0);
    out.push({ at: 0, freq: hz(m), dur: step * 1.8, gain: 0.03 + 0.05 * t, wave: 'pulse', width: 0.5, attack: 0.004, bus: 'music' });
  }

  // Riser: en los últimos 15 segundos, un barrido corto sube más en cada paso.
  if (remaining <= 15) {
    const base = 60 + (1 - remaining / 15) * 14;
    out.push({ at: 0, freq: hz(base), to: hz(base + 5), dur: step, gain: 0.04 + 0.03 * (1 - remaining / 15), wave: 'pulse', width: 0.25, bus: 'music' });
  }
  return out;
}

// ---------- música de fiesta (el sorteo) ----------

export const PARTY_BPM = 132;
export const PARTY_STEP = 60 / PARTY_BPM / 2; // una corchea
export const PARTY_BARS = 8;

// Cada compás: raíz del bajo (MIDI), las tres notas del acorde y la melodía en ocho corcheas (null = silencio).
const PARTY = [
  { root: 48, chord: [60, 64, 67], tune: [79, null, 76, 79, 84, null, 79, 76] }, // C
  { root: 45, chord: [57, 60, 64], tune: [76, null, 81, 84, 81, null, 76, 72] }, // Am
  { root: 41, chord: [57, 60, 65], tune: [77, null, 81, 84, 89, null, 84, 81] }, // F
  { root: 43, chord: [59, 62, 67], tune: [79, 81, 83, 86, 83, null, 79, null] }, // G
  { root: 48, chord: [60, 64, 67], tune: [84, null, 84, 86, 88, null, 84, 79] }, // C
  { root: 40, chord: [59, 64, 67], tune: [83, null, 79, 83, 88, null, 83, 79] }, // Em
  { root: 41, chord: [57, 60, 65], tune: [81, 84, 89, 84, 81, null, 77, null] }, // F
  { root: 43, chord: [59, 62, 67], tune: [79, 83, 86, 83, 91, 91, null, null] }, // G, remata hacia el do
];

// i: número de paso (8 por compás, 64 en la vuelta completa). step: duración de una corchea en segundos.
export function partyEvents(i, step = PARTY_STEP) {
  const n = i % (PARTY_BARS * 8);
  const bar = PARTY[Math.floor(n / 8)];
  const s = n % 8;
  const out = [];

  // Bajo que rebota: raíz, octava corta, quinta, octava corta.
  const bass = { 0: 0, 2: 12, 4: 7, 6: 12 }[s];
  if (bass !== undefined) out.push({ at: 0, freq: hz(bar.root + bass), dur: step * (s % 4 === 0 ? 1.7 : 0.8), gain: s % 4 === 0 ? 0.2 : 0.14, wave: 'triangle', bus: 'music' });

  // Acordes cortos a contratiempo.
  if (s % 2 === 1) for (const m of bar.chord) out.push({ at: 0, freq: hz(m), dur: step * 0.6, gain: 0.022, wave: 'pulse', width: 0.5, bus: 'music' });

  // Melodía.
  const m = bar.tune[s];
  if (m !== null) {
    const hold = bar.tune[(s + 1) % 8] === null ? 1.7 : 0.9;
    out.push({ at: 0, freq: hz(m), dur: step * hold, gain: 0.055, wave: 'pulse', width: 0.25, attack: 0.004, bus: 'music' });
    out.push({ at: 0.012, freq: hz(m) * 1.004, dur: step * hold, gain: 0.025, wave: 'pulse', width: 0.125, attack: 0.004, bus: 'music' });
  }

  // Arpegio chispeante en semicorcheas, una octava abajo de la melodía, solo en la segunda mitad de cada compás.
  if (s >= 4) {
    const a = bar.chord[(s - 4) % 3] + 12;
    out.push({ at: step / 2, freq: hz(a), dur: step * 0.4, gain: 0.018, wave: 'pulse', width: 0.125, bus: 'music' });
  }

  // Batería: bombo en 1 y 3 (y un contratiempo antes del compás siguiente), caja en 2 y 4, platillo en cada corchea.
  if (s === 0 || s === 4 || (s === 7 && n % 16 === 15)) out.push({ at: 0, freq: 150, to: 42, dur: 0.14, gain: 0.2, wave: 'sine', attack: 0.002, bus: 'music' });
  if (s === 2 || s === 6) out.push({ noise: true, at: 0, from: 5200, to: 900, dur: 0.12, gain: 0.07, bus: 'music' });
  out.push({ noise: true, hp: true, at: 0, from: 7000, to: 7000, dur: 0.03, gain: s % 2 ? 0.026 : 0.04, bus: 'music' });
  out.push({ noise: true, hp: true, at: step / 2, from: 7000, to: 7000, dur: 0.02, gain: 0.014, bus: 'music' });

  // Cada cuatro compases, un redoble de caja antes de volver a empezar.
  if (n >= 56 && s >= 4) out.push({ noise: true, at: step / 2, from: 5200, to: 1200, dur: 0.08, gain: 0.05, bus: 'music' });
  return out;
}

// Un arpegio que sube al entrar al sorteo.
export function partyIntro() {
  return [72, 76, 79, 84, 88].map((m, i) => ({ at: i * 0.07, freq: hz(m), dur: 0.16, gain: 0.05, wave: 'pulse', width: 0.25, bus: 'music' }));
}

// Barrido que marca el paso de la calma a la tensión.
export function alertEvents() {
  return [{ at: 0, freq: hz(57), to: hz(81), dur: 0.9, gain: 0.06, wave: 'pulse', width: 0.25, bus: 'music' }];
}

// ---------- los segundos ----------

// Qué suena cuando en pantalla aparece el número n (segundos que quedan, ya sin decimales).
//   n >= 60  tic suave, alternando tic y toc
//   10..59   tic más fuerte
//   4..9     tic y, medio segundo después, otro más suave
//   1..3     pitido
//   0        pitido más agudo y largo
export function tickPlan(n) {
  const alt = n % 2 === 0;
  if (n >= 60) return [{ at: 0, freq: alt ? 1040 : 780, dur: 0.035, gain: 0.06, wave: 'square', attack: 0.002, bus: 'sfx' }];
  if (n >= 10) return [{ at: 0, freq: alt ? 1320 : 990, dur: 0.04, gain: 0.08, wave: 'square', attack: 0.002, bus: 'sfx' }];
  if (n >= 4) {
    return [
      { at: 0, freq: alt ? 1320 : 990, dur: 0.045, gain: 0.09, wave: 'square', attack: 0.002, bus: 'sfx' },
      { at: 0.5, freq: 740, dur: 0.035, gain: 0.05, wave: 'square', attack: 0.002, bus: 'sfx' },
    ];
  }
  if (n >= 1) return [{ at: 0, freq: 880, dur: 0.16, gain: 0.09, wave: 'pulse', width: 0.5, bus: 'sfx' }];
  return [{ at: 0, freq: 1175, dur: 0.32, gain: 0.1, wave: 'pulse', width: 0.5, bus: 'sfx' }];
}

// Empezó el evento.
export function startPlan() {
  const notes = [72, 76, 79, 84, 79, 84, 88];
  const out = notes.map((m, i) => ({ at: i * 0.1, freq: hz(m), dur: 0.22, gain: 0.08, wave: 'pulse', width: 0.25, bus: 'sfx' }));
  out.push({ at: 0, freq: hz(48), dur: 1.1, gain: 0.16, wave: 'triangle', bus: 'sfx' });
  out.push({ at: 0.7, freq: hz(88), dur: 0.7, gain: 0.07, wave: 'pulse', width: 0.5, bus: 'sfx' });
  return out;
}
