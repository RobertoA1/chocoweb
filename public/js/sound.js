// Sonido de /pantalla. Todo se sintetiza con WebAudio: no hay archivos de audio.
//
// Empieza apagado. El navegador solo deja sonar después de un gesto de la persona, así que el botón del pie
// de /pantalla (o la tecla S) es quien lo enciende. La preferencia se guarda en este dispositivo; si la
// pantalla se recarga con el sonido encendido, el primer toque o tecla lo retoma.
//
// /control puede silenciar la sala (settings.music): eso baja todo a cero sin tocar la preferencia local.

const KEY = 'chocoweb.sound';
const STEP_BPM = 76; // pulsos por minuto; cada paso es una corchea
const STEP = 60 / STEP_BPM / 2;

let ctx = null;
let master = null;
let music = null;
let sfx = null;
let wanted = false;
let roomOk = true; // /control permite música
let ducked = false;
let timer = null;
let step = 0;
let nextAt = 0;
const listeners = new Set();

try {
  wanted = localStorage.getItem(KEY) === '1';
} catch {
  wanted = false;
}

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const rand = (a, b) => a + Math.random() * (b - a);

function status() {
  if (!wanted) return 'off';
  if (!ctx || ctx.state !== 'running') return 'wait';
  return roomOk ? 'on' : 'muted';
}

function emit() {
  const st = status();
  listeners.forEach((fn) => fn(st));
}

function level() {
  return wanted && roomOk ? (ducked ? 0.32 : 1) : 0;
}

function applyLevel() {
  if (!master) return;
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setTargetAtTime(level(), ctx.currentTime, 0.35);
}

// ---------- notas ----------

const waves = {};

// Onda de pulso con un ancho dado: el timbre cuadrado de las consolas de 8 bits.
function pulse(width) {
  const key = String(width);
  if (!waves[key]) {
    const n = 48;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) imag[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * width);
    waves[key] = ctx.createPeriodicWave(real, imag);
  }
  return waves[key];
}

function note({ freq, at, dur, gain, bus, wave = 'triangle', width = 0.5, attack = 0.008, to = null }) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  if (wave === 'pulse') osc.setPeriodicWave(pulse(width));
  else osc.type = wave;
  osc.frequency.setValueAtTime(freq, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + dur);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(gain, at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(env).connect(bus);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

// ---------- música ----------
// Cuatro compases en la menor: Am, F, C, G. Bajo triangular, arpegio de pulso suave, y de vez en cuando
// una nota larga de melodía con eco. Sin percusión, para que quede de fondo.

const BARS = [
  { root: 45, tones: [57, 60, 64, 67] },
  { root: 41, tones: [53, 57, 60, 64] },
  { root: 48, tones: [60, 64, 67, 71] },
  { root: 43, tones: [55, 59, 62, 64] },
];
const PENTA = [69, 72, 74, 76, 79, 81]; // la menor pentatónica

function scheduleStep(i, at) {
  const bar = BARS[Math.floor(i / 8) % BARS.length];
  const s = i % 8;
  if (s === 0) note({ freq: hz(bar.root), at, dur: STEP * 3.6, gain: 0.2, bus: music, wave: 'triangle' });
  if (s === 4) note({ freq: hz(bar.root + 7), at, dur: STEP * 2.6, gain: 0.13, bus: music, wave: 'triangle' });
  if (Math.random() > 0.14) {
    const tone = bar.tones[[0, 1, 2, 3, 2, 1, 2, 1][s]];
    note({ freq: hz(tone), at, dur: STEP * 1.5, gain: s === 0 ? 0.075 : 0.045, bus: music, wave: 'pulse', width: 0.25 });
  }
  if ((s === 0 || s === 3 || s === 5) && Math.random() < 0.5) {
    const m = PENTA[Math.floor(Math.random() * PENTA.length)];
    note({ freq: hz(m), at, dur: STEP * 3.2, gain: 0.05, bus: music, wave: 'pulse', width: 0.125, attack: 0.02 });
  }
}

function pump() {
  if (!ctx || ctx.state !== 'running') return;
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.06;
  while (nextAt < ctx.currentTime + 0.5) {
    scheduleStep(step, nextAt);
    step += 1;
    nextAt += STEP;
  }
}

function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.gain.value = 0;
  const limiter = ctx.createDynamicsCompressor();
  master.connect(limiter).connect(ctx.destination);

  music = ctx.createGain();
  music.gain.value = 0.5;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2400;
  music.connect(tone);
  tone.connect(master);
  // Eco largo para que las notas sueltas queden flotando.
  const delay = ctx.createDelay(1.5);
  delay.delayTime.value = STEP * 3;
  const back = ctx.createGain();
  back.gain.value = 0.36;
  const dull = ctx.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 1500;
  tone.connect(delay);
  delay.connect(dull).connect(back).connect(delay);
  dull.connect(master);

  sfx = ctx.createGain();
  sfx.gain.value = 0.8;
  sfx.connect(master);
}

function startLoop() {
  if (timer) return;
  nextAt = 0;
  timer = setInterval(pump, 120);
  pump();
}

function stopLoop() {
  clearInterval(timer);
  timer = null;
}

// ---------- API ----------

async function enable() {
  wanted = true;
  try {
    localStorage.setItem(KEY, '1');
  } catch {}
  if (!ctx) build();
  try {
    await ctx.resume();
  } catch {}
  startLoop();
  applyLevel();
  emit();
}

function disable() {
  wanted = false;
  try {
    localStorage.setItem(KEY, '0');
  } catch {}
  applyLevel();
  setTimeout(() => {
    if (!wanted) stopLoop();
  }, 1500);
  emit();
}

// Primer gesto después de recargar con el sonido encendido: retoma sin pedir nada más.
function unlock() {
  if (wanted && (!ctx || ctx.state !== 'running')) enable();
}

const live = () => ctx && ctx.state === 'running' && wanted && roomOk;

const sound = {
  get status() {
    return status();
  },
  onChange(fn) {
    listeners.add(fn);
    fn(status());
  },
  toggle() {
    return wanted ? disable() : enable();
  },
  unlock,
  // /control permite o silencia la sala.
  setRoom(ok) {
    if (roomOk === ok) return;
    roomOk = ok;
    applyLevel();
    emit();
  },
  // Baja la música mientras giran las ruletas.
  duck(on) {
    if (ducked === on) return;
    ducked = on;
    applyLevel();
  },
  fx: {
    // Barrido al taparse la pantalla y al destaparse.
    cover() {
      if (!live()) return;
      const t = ctx.currentTime;
      note({ freq: 160, to: 760, at: t, dur: 0.34, gain: 0.07, bus: sfx, wave: 'pulse', width: 0.25 });
    },
    reveal() {
      if (!live()) return;
      const t = ctx.currentTime;
      note({ freq: 820, to: 240, at: t, dur: 0.38, gain: 0.07, bus: sfx, wave: 'pulse', width: 0.25 });
    },
    type() {
      if (!live()) return;
      note({ freq: rand(1100, 1500), at: ctx.currentTime, dur: 0.03, gain: 0.04, bus: sfx, wave: 'square', attack: 0.002 });
    },
    // Un minuto (1), una hora (2) o un día (3) cambió. Cuanto más grande, más notas.
    unit(lv) {
      if (!live()) return;
      const t = ctx.currentTime + 0.02;
      const notes = lv === 1 ? [76, 81] : lv === 2 ? [69, 72, 76, 81] : [69, 76, 81, 84, 88];
      notes.forEach((m, i) => note({ freq: hz(m), at: t + i * 0.075, dur: 0.22, gain: 0.07, bus: sfx, wave: 'pulse', width: 0.25 }));
      if (lv >= 2) note({ freq: hz(45), at: t, dur: 0.7, gain: 0.16, bus: sfx, wave: 'triangle' });
    },
    land() {
      if (!live()) return;
      const t = ctx.currentTime;
      note({ freq: hz(72), at: t, dur: 0.12, gain: 0.08, bus: sfx, wave: 'pulse', width: 0.5 });
      note({ freq: hz(79), at: t + 0.07, dur: 0.18, gain: 0.08, bus: sfx, wave: 'pulse', width: 0.5 });
    },
    win() {
      if (!live()) return;
      const t = ctx.currentTime + 0.05;
      [72, 76, 79, 84, 79, 84].forEach((m, i) => note({ freq: hz(m), at: t + i * 0.09, dur: 0.2, gain: 0.07, bus: sfx, wave: 'pulse', width: 0.25 }));
    },
  },
};

export default sound;
