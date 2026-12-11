// Sonido de /pantalla. Todo se sintetiza con WebAudio: no hay archivos de audio.
//
// Hay dos canales que se encienden por separado: música (la de espera, y la tensa de los últimos 5
// minutos) y efectos (transiciones, cambios del contador, ruletas, tictac de los segundos, mascota).
// Pueden sonar los dos, uno solo o ninguno. Los dos empiezan apagados.
//
// El navegador solo deja sonar después de un gesto de la persona, así que los botones del pie de /pantalla
// (o las teclas M y E) son quienes lo encienden. La preferencia de cada canal se guarda en este dispositivo;
// si la pantalla se recarga con algo encendido, el primer toque o tecla lo retoma.
//
// /control puede silenciar cada canal para toda la sala (settings.music, settings.sfx): eso baja ese canal a
// cero sin tocar la preferencia local.
//
// Qué suena lo decide score.js. Aquí solo se convierten esas notas en osciladores y se reparte el tiempo.

import {
  CALM_STEP,
  PARTY_STEP,
  TENSE_FROM,
  isTense,
  stepSeconds,
  calmEvents,
  tenseEvents,
  partyEvents,
  partyIntro,
  alertEvents,
  tickPlan,
  startPlan,
  prizeDrumEvents,
  prizeVictoryEvents,
  hz,
} from './score.js';
import { duelScore } from './duel-score.js';
import { PRIZE_TIMING } from './shared.js';
import { SONG_FADE, SONG_LOWER, SONG_RAISE, fadeInCurve, fadeOutCurve, songGain } from './song.js';

const CHANNELS = ['music', 'sfx'];
const KEY = { music: 'chocoweb.music', sfx: 'chocoweb.sfx' };
const OLD_KEY = 'chocoweb.sound'; // versión anterior: un solo botón para todo
const LOOK = 0.5; // cuánto se programa por adelantado, en segundos
// Cuánto baja la música: mientras giran las ruletas (la fiesta casi no baja) y durante un duelo (para que se oigan los golpes).
const DUCK = { none: { party: 1, other: 1 }, spin: { party: 0.8, other: 0.32 }, duel: { party: 0.38, other: 0.3 } };
// La canción de fondo (ver song.js) baja con las ruletas y se calla en un duelo, que trae su propia música.
const SONG_DUCK = { none: 1, spin: 0.55, duel: 0 };
const TICK_LAG = 0.04; // el número se pinta unos milisegundos después de cruzar el segundo

let ctx = null;
let musicBus = null;
let musicOut = null;
let sfxBus = null;
let sfxOut = null;
let tone = null;
let delay = null;
let back = null; // retroalimentación del eco
let lastRow = -1; // último clic de ruleta (ctx.currentTime), para espaciarlos
let duelOut = null; // la música de un duelo no pasa por musicOut: la de fiesta se calla y esta suena entera
let duelRun = null; // { bus, tone, until }: el duelo que está sonando
let prizeRun = null;
let songSlots = null; // dos canales de la canción de fondo: [{ el, fade }]. Uno suena y el otro entra o sale en el fundido
let songOut = null; // el volumen de la canción: el nivel del operador, bajo al terminar una actividad, el hueco de las ruletas
let songLevel = { volume: 1, lowered: false }; // lo que dice el estado (song.volume, song.lowered)
let songTc = { seconds: 0.25, until: 0 }; // cuánto tarda en llegar a su nivel; bajar y subir al cerrar/empezar una actividad es lento
let songActive = false; // hay una canción de fondo en la sala (sonando o en pausa): la música 8-bit espera
let ducked = 'none'; // 'none' | 'spin' (giran las ruletas) | 'duel' (hay un duelo a pantalla completa)
let scene = null; // la escena que se ve; en el sorteo suena la música de fiesta
let timer = null;
const want = { music: false, sfx: false };
const room = { music: true, sfx: true }; // /control permite cada canal
const listeners = new Set();

// música
let step = 0;
let nextAt = 0;
let mode = 'calm';

// cuenta regresiva: { rem, at } con los segundos que faltaban cuando se avisó y performance.now() de ese momento
let countdown = null;
let lastK = Infinity; // último segundo entero ya programado

try {
  let any = false;
  for (const ch of CHANNELS) {
    const v = localStorage.getItem(KEY[ch]);
    if (v !== null) {
      want[ch] = v === '1';
      any = true;
    }
  }
  const old = localStorage.getItem(OLD_KEY);
  if (!any && old !== null) {
    want.music = want.sfx = old === '1';
    localStorage.setItem(KEY.music, old);
    localStorage.setItem(KEY.sfx, old);
  }
  localStorage.removeItem(OLD_KEY);
} catch {
  want.music = want.sfx = false;
}

const rand = (a, b) => a + Math.random() * (b - a);

function status(ch) {
  if (!want[ch]) return 'off';
  if (!ctx || ctx.state !== 'running') return 'wait';
  return room[ch] ? 'on' : 'muted';
}

function emit() {
  const st = { music: status('music'), sfx: status('sfx') };
  listeners.forEach((fn) => fn(st));
}

function applyLevels() {
  if (!ctx) return;
  const t = ctx.currentTime;
  musicOut.gain.cancelScheduledValues(t);
  // Mientras suena la música de un duelo, la de la sala se calla del todo.
  // Mientras hay una canción de fondo, la música 8-bit de la sala tampoco suena.
  const foregroundMusic = duelRun || prizeRun?.music || songActive;
  const level = foregroundMusic ? 0 : prizeRun ? 0.22 : DUCK[ducked][mode === 'party' ? 'party' : 'other'];
  musicOut.gain.setTargetAtTime(want.music && room.music ? level : 0, t, foregroundMusic ? 0.12 : 0.35);
  if (songOut) {
    const duck = duelRun || prizeRun?.music ? 0 : prizeRun ? 0.2 : SONG_DUCK[ducked];
    songOut.gain.cancelScheduledValues(t);
    songOut.gain.setTargetAtTime(want.music && room.music ? songGain(songLevel, duck) : 0, t, t < songTc.until ? songTc.seconds : 0.25);
  }
  duelOut.gain.cancelScheduledValues(t);
  duelOut.gain.setTargetAtTime(want.music && room.music ? 1 : 0, t, 0.08);
  sfxOut.gain.cancelScheduledValues(t);
  sfxOut.gain.setTargetAtTime(want.sfx && room.sfx ? 1 : 0, t, 0.08);
}

const sfxLive = () => ctx && ctx.state === 'running' && want.sfx && room.sfx;
const musicLive = () => ctx && ctx.state === 'running' && want.music && room.music;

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

function note({ freq, at, dur, gain, bus, wave = 'triangle', width = 0.5, attack = 0.008, to = null, vib = null }) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  if (wave === 'pulse') osc.setPeriodicWave(pulse(width));
  else osc.type = wave;
  osc.frequency.setValueAtTime(freq, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + dur);
  if (vib) {
    // vibrato: un oscilador lento que mueve la frecuencia (silbidos, flautas, coros)
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = vib.rate;
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(freq * vib.depth, at + Math.min(0.4, dur * 0.6));
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(at);
    lfo.stop(at + dur + 0.05);
  }
  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(gain, at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(env).connect(bus);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

// Ruido filtrado: golpes y explosiones. Un buffer de 0.6 s que se reutiliza.
let noiseBuf = null;
function noise({ at, dur, gain, bus, from = 4000, to = 300, hp = false }) {
  if (!noiseBuf) {
    const n = Math.floor(ctx.sampleRate * 0.6);
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = hp ? 'highpass' : 'lowpass';
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + Math.min(dur, 0.55));
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + Math.min(dur, 0.55));
  src.connect(f).connect(env).connect(bus);
  src.start(at);
  src.stop(at + Math.min(dur, 0.55) + 0.05);
}

function play(e, base) {
  const bus = e.bus === 'sfx' ? sfxBus : musicBus;
  if (e.noise) noise({ ...e, at: base + e.at, bus });
  else note({ ...e, at: base + e.at, bus });
}

// ---------- cuenta regresiva ----------

// Segundos que faltan, `ahead` segundos en el futuro. null si no hay hora de inicio.
function remainingAt(ahead = 0) {
  if (!countdown) return null;
  return countdown.rem - (performance.now() - countdown.at) / 1000 - ahead;
}

// ---------- música ----------

function pumpMusic(now) {
  if (duelRun || prizeRun?.music || songActive) {
    // Suena la música de un duelo o una canción de fondo: la de la sala espera y, al volver, empieza de nuevo desde su compás 1.
    nextAt = 0;
    step = 0;
    mode = 'calm';
    return;
  }
  if (nextAt < now) nextAt = now + 0.06;
  while (nextAt < now + LOOK) {
    const rem = remainingAt(nextAt - now);
    // La tensión de los últimos 5 minutos manda; después el sorteo; si no, la espera tranquila.
    const wanted = isTense(rem) ? 'tense' : scene === 'sorteo' ? 'party' : 'calm';
    if (wanted !== mode && step % 8 === 0) {
      mode = wanted;
      step = 0;
      if (mode === 'tense') alertEvents().forEach((e) => play(e, nextAt));
      if (mode === 'party') partyIntro().forEach((e) => play(e, nextAt));
      tone.frequency.setTargetAtTime(mode === 'tense' ? 3800 : mode === 'party' ? 4200 : 2400, nextAt, 0.1);
      back.gain.setTargetAtTime(mode === 'tense' ? 0.22 : mode === 'party' ? 0.16 : 0.36, nextAt, 0.1);
      applyLevels();
    }
    const dur = mode === 'tense' ? stepSeconds(rem) : mode === 'party' ? PARTY_STEP : CALM_STEP;
    delay.delayTime.setTargetAtTime(dur * 3, nextAt, 0.3);
    const events = mode === 'tense' ? tenseEvents(step, rem, dur) : mode === 'party' ? partyEvents(step, dur) : calmEvents(step);
    for (const e of events) play(e, nextAt);
    step += 1;
    nextAt += dur;
  }
}

// ---------- segundos ----------

// Cada vez que el contador cambia de segundo (mientras faltan 5 minutos o menos) suena un tic.
// Se programa con el reloj del audio para que el ritmo sea parejo aunque la pantalla se pinte a ratos.
function pumpTicks(now) {
  if (!countdown) return;
  const ra = remainingAt(0);
  if (ra > TENSE_FROM + LOOK || ra < -1) return;
  for (let k = Math.min(TENSE_FROM, Math.floor(ra)); k >= Math.ceil(ra - LOOK) && k >= 0; k--) {
    if (k >= lastK) continue;
    lastK = k;
    const at = now + (ra - k) + TICK_LAG;
    if (at < now) continue;
    const plan = k === 0 ? startPlan() : tickPlan(k - 1);
    plan.forEach((e) => play(e, at));
  }
}

function pump() {
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (prizeRun && now >= prizeRun.until) prizeStop();
  if (musicLive()) pumpMusic(now);
  if (sfxLive()) pumpTicks(now);
}

// ---------- circuito ----------

function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const limiter = ctx.createDynamicsCompressor();
  limiter.connect(ctx.destination);

  musicOut = ctx.createGain();
  musicOut.gain.value = 0;
  musicOut.connect(limiter);
  sfxOut = ctx.createGain();
  sfxOut.gain.value = 0;
  sfxOut.connect(limiter);
  duelOut = ctx.createGain();
  duelOut.gain.value = 0;
  duelOut.connect(limiter);
  // La canción de fondo es un archivo: el <audio> entra al mismo circuito para obedecer el silencio de la sala.
  songOut = ctx.createGain();
  songOut.gain.value = 0;
  songOut.connect(limiter);
  // Cada canal tiene su <audio> y su ganancia: así una canción puede salir mientras la siguiente entra (song-player.js).
  songSlots = [0, 1].map(() => {
    const el = new Audio();
    el.preload = 'auto';
    const fade = ctx.createGain();
    fade.gain.value = 0;
    ctx.createMediaElementSource(el).connect(fade);
    fade.connect(songOut);
    return { el, fade };
  });

  musicBus = ctx.createGain();
  musicBus.gain.value = 0.5;
  tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2400;
  musicBus.connect(tone);
  tone.connect(musicOut);
  // Eco largo para que las notas sueltas queden flotando.
  delay = ctx.createDelay(1.5);
  delay.delayTime.value = CALM_STEP * 3;
  back = ctx.createGain();
  back.gain.value = 0.36;
  const dull = ctx.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 1500;
  tone.connect(delay);
  delay.connect(dull).connect(back).connect(delay);
  dull.connect(musicOut);

  sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.8;
  sfxBus.connect(sfxOut);
}

function startLoop() {
  if (timer) return;
  timer = setInterval(pump, 100);
  pump();
}

function stopLoopIfIdle() {
  if (want.music || want.sfx) return;
  clearInterval(timer);
  timer = null;
}

function save(ch) {
  try {
    localStorage.setItem(KEY[ch], want[ch] ? '1' : '0');
  } catch {}
}

// ---------- API ----------

async function enable(ch) {
  want[ch] = true;
  save(ch);
  if (!ctx) build();
  try {
    await ctx.resume();
  } catch {}
  if (ch === 'music') {
    nextAt = 0;
    step = 0;
    mode = 'calm';
  }
  startLoop();
  applyLevels();
  emit();
}

function disable(ch) {
  want[ch] = false;
  save(ch);
  applyLevels();
  setTimeout(stopLoopIfIdle, 1500);
  emit();
}

// Primer gesto después de recargar con algo encendido: retoma sin pedir nada más.
async function unlock() {
  if (!(want.music || want.sfx) || (ctx && ctx.state === 'running')) return;
  if (!ctx) build();
  try {
    await ctx.resume();
  } catch {}
  nextAt = 0;
  step = 0;
  mode = 'calm';
  startLoop();
  applyLevels();
  emit();
}

// ---------- música de un duelo ----------

// Programa la partitura entera del duelo (ver duel-score.js) con el reloj del audio. Solo suena si el canal de
// música está encendido; los efectos del duelo van aparte y no dependen de esto.
function duelStart(kind) {
  duelStop(true);
  if (!ctx || !duelScore) return;
  const score = duelScore(kind);
  if (!score) return;
  if (!musicLive()) return;
  const t0 = ctx.currentTime + 0.05;
  const bus = ctx.createGain();
  bus.gain.value = 0.62;
  const warm = ctx.createBiquadFilter();
  warm.type = 'lowpass';
  warm.frequency.value = 5200;
  // Un eco corto para que los golpes y las campanas queden flotando.
  const echo = ctx.createDelay(1);
  echo.delayTime.value = 0.28;
  const fb = ctx.createGain();
  fb.gain.value = 0.22;
  const dull = ctx.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 1800;
  bus.connect(warm);
  warm.connect(duelOut);
  warm.connect(echo);
  echo.connect(dull).connect(fb).connect(echo);
  dull.connect(duelOut);
  for (const e of score.events) {
    if (e.noise) noise({ ...e, at: t0 + e.at, bus });
    else note({ ...e, at: t0 + e.at, bus });
  }
  // Se apaga con la cortina de salida.
  bus.gain.setValueAtTime(0.62, t0 + score.seconds - 0.75);
  bus.gain.linearRampToValueAtTime(0, t0 + score.seconds - 0.05);
  duelRun = { bus, warm, echo, dull, fb, until: t0 + score.seconds };
  applyLevels();
}

function duelStop(quick = false) {
  if (!duelRun) return;
  const run = duelRun;
  duelRun = null;
  if (ctx) {
    const t = ctx.currentTime;
    run.bus.gain.cancelScheduledValues(t);
    run.bus.gain.setTargetAtTime(0, t, quick ? 0.02 : 0.08);
    setTimeout(() => {
      for (const n of [run.bus, run.warm, run.echo, run.dull, run.fb]) n.disconnect();
    }, 1500);
    applyLevels();
  }
}

function prizeStop() {
  if (!prizeRun) return;
  const { bus } = prizeRun;
  prizeRun = null;
  bus.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
  setTimeout(() => bus.disconnect(), 90);
  applyLevels();
}

function prizeCue(kind, elapsed = 0) {
  prizeStop();
  const roll = kind === 'roll';
  if (!(roll ? sfxLive() : musicLive())) return false;
  const base = ctx.currentTime + 0.012 - elapsed / 1000;
  const until = base + (roll ? PRIZE_TIMING.roll : PRIZE_TIMING.victory) / 1000;
  if (until <= ctx.currentTime) return false;
  const bus = ctx.createGain();
  bus.connect(roll ? sfxBus : duelOut);
  const events = roll ? prizeDrumEvents() : prizeVictoryEvents();
  for (const event of events) {
    const at = base + event.at;
    if (at < ctx.currentTime) continue;
    if (event.noise) noise({ ...event, at, bus });
    else note({ ...event, at, bus });
  }
  prizeRun = { bus, until, music: !roll };
  applyLevels();
  return true;
}

const sound = {
  status,
  duelStart,
  duelStop,
  prizeCue,
  prizeStop,
  onChange(fn) {
    listeners.add(fn);
    fn({ music: status('music'), sfx: status('sfx') });
  },
  toggle(ch) {
    return want[ch] ? disable(ch) : enable(ch);
  },
  unlock,
  // /control permite o silencia cada canal de la sala.
  setRoom(next) {
    let changed = false;
    for (const ch of CHANNELS) {
      if (next[ch] !== undefined && room[ch] !== next[ch]) {
        room[ch] = next[ch];
        changed = true;
      }
    }
    if (!changed) return;
    applyLevels();
    emit();
  },
  // Baja la música (no los efectos): 'spin' mientras giran las ruletas, 'duel' durante un duelo, 'none' si no.
  duck(level = 'none') {
    const next = level === true ? 'spin' : level || 'none';
    if (ducked === next) return;
    ducked = next;
    applyLevels();
  },
  // La canción de fondo (song-player.js). Los canales son null hasta que el navegador deja sonar.
  song: {
    slots: () => songSlots,
    live: () => Boolean(songSlots) && musicLive(),
    // true mientras la sala tiene una canción (sonando o en pausa): la música 8-bit se queda callada.
    setActive(on) {
      if (songActive === on) return;
      songActive = on;
      applyLevels();
    },
    // El nivel del estado. Bajar (terminó la actividad) y subir (empezó otra) son lentos; mover el volumen, no.
    setLevel({ volume = 1, lowered = false } = {}) {
      if (songLevel.volume === volume && songLevel.lowered === lowered) return;
      const flipped = songLevel.lowered !== lowered;
      songLevel = { volume, lowered };
      if (flipped && ctx) songTc = { seconds: lowered ? SONG_LOWER : SONG_RAISE, until: ctx.currentTime + 4 * (lowered ? SONG_LOWER : SONG_RAISE) };
      applyLevels();
    },
    // El canal `index` entra: de la fracción `from` del fundido (0 recién empieza, 1 ya entró) hasta el final.
    fadeIn(index, from = 0) {
      const { fade } = songSlots[index];
      const t = ctx.currentTime;
      fade.gain.cancelScheduledValues(t);
      const seconds = SONG_FADE * (1 - from);
      if (seconds < 0.05) {
        fade.gain.setValueAtTime(1, t);
        return;
      }
      fade.gain.setValueAtTime(Math.sin((Math.PI / 2) * from), t);
      fade.gain.setValueCurveAtTime(Float32Array.from(fadeInCurve(from)), t, seconds);
    },
    // El canal `index` sale desde el nivel en que esté (por si entraba todavía) hasta callar.
    fadeOut(index) {
      const { fade } = songSlots[index];
      const t = ctx.currentTime;
      const level = Math.min(1, Math.max(0, fade.gain.value));
      fade.gain.cancelScheduledValues(t);
      const from = (2 / Math.PI) * Math.acos(level); // en qué punto de la curva de salida está ese nivel
      const seconds = SONG_FADE * (1 - from);
      fade.gain.setValueAtTime(level, t);
      if (seconds >= 0.05) fade.gain.setValueCurveAtTime(Float32Array.from(fadeOutCurve(from)), t, seconds);
      else fade.gain.setValueAtTime(0, t);
    },
    mute(index) {
      const { fade } = songSlots[index];
      fade.gain.cancelScheduledValues(ctx.currentTime);
      fade.gain.setValueAtTime(0, ctx.currentTime);
    },
    // Para medir sin oír: la ganancia de cada canal y la del conjunto.
    levels: () => (songSlots ? { out: songOut.gain.value, slots: songSlots.map((slot) => slot.fade.gain.value) } : null),
  },
  // Qué escena se ve. En el sorteo suena la música de fiesta (la tensión de los últimos 5 minutos la supera).
  setScene(name) {
    scene = name ?? null;
  },
  // Segundos que faltan para empezar (null si no hay hora). Se llama seguido; la música y el tictac
  // se ajustan solos.
  setCountdown(rem) {
    if (rem === null || !Number.isFinite(rem)) {
      countdown = null;
      lastK = Infinity;
      return;
    }
    const expected = remainingAt(0);
    if (expected === null || Math.abs(expected - rem) > 1.5) lastK = Infinity; // se cambió la hora de inicio
    countdown = { rem, at: performance.now() };
  },
  fx: {
    // Barrido al taparse la pantalla y al destaparse.
    cover() {
      if (!sfxLive()) return;
      const t = ctx.currentTime;
      note({ freq: 160, to: 760, at: t, dur: 0.34, gain: 0.07, bus: sfxBus, wave: 'pulse', width: 0.25 });
    },
    reveal() {
      if (!sfxLive()) return;
      const t = ctx.currentTime;
      note({ freq: 820, to: 240, at: t, dur: 0.38, gain: 0.07, bus: sfxBus, wave: 'pulse', width: 0.25 });
    },
    type() {
      if (!sfxLive()) return;
      note({ freq: rand(1100, 1500), at: ctx.currentTime, dur: 0.03, gain: 0.04, bus: sfxBus, wave: 'square', attack: 0.002 });
    },
    // Un minuto (1), una hora (2) o un día (3) cambió. Cuanto más grande, más notas.
    unit(lv) {
      if (!sfxLive()) return;
      const t = ctx.currentTime + 0.02;
      const notes = lv === 1 ? [76, 81] : lv === 2 ? [69, 72, 76, 81] : [69, 76, 81, 84, 88];
      notes.forEach((m, i) => note({ freq: hz(m), at: t + i * 0.075, dur: 0.22, gain: 0.07, bus: sfxBus, wave: 'pulse', width: 0.25 }));
      if (lv >= 2) note({ freq: hz(45), at: t, dur: 0.7, gain: 0.16, bus: sfxBus, wave: 'triangle' });
    },
    // Una fila de una ruleta pasa por la ventana: un clic de tragamonedas. p (0 a 1) es el avance del giro, así
    // que sube de tono mientras frena. Varias ruletas giran a la vez, por eso se espacian (nunca ametralla).
    row(p = 0) {
      if (!sfxLive()) return;
      const t = ctx.currentTime;
      if (t - lastRow < 0.05) return;
      lastRow = t;
      const f = 520 + 520 * Math.min(1, Math.max(0, p));
      note({ freq: f, at: t, dur: 0.04, gain: 0.05, bus: sfxBus, wave: 'pulse', width: 0.25, attack: 0.002 });
    },
    land() {
      if (!sfxLive()) return;
      const t = ctx.currentTime;
      note({ freq: hz(72), at: t, dur: 0.12, gain: 0.08, bus: sfxBus, wave: 'pulse', width: 0.5 });
      note({ freq: hz(79), at: t + 0.07, dur: 0.18, gain: 0.08, bus: sfxBus, wave: 'pulse', width: 0.5 });
    },
    win() {
      if (!sfxLive()) return;
      const t = ctx.currentTime + 0.05;
      [72, 76, 79, 84, 79, 84].forEach((m, i) => note({ freq: hz(m), at: t + i * 0.09, dur: 0.2, gain: 0.07, bus: sfxBus, wave: 'pulse', width: 0.25 }));
    },
    // Un golpe: la mascota de Codex le pega a la de Claude.
    hit() {
      if (!sfxLive()) return;
      const t = ctx.currentTime;
      note({ freq: 170, to: 48, at: t, dur: 0.16, gain: 0.22, bus: sfxBus, wave: 'sine', attack: 0.002 });
      noise({ at: t, dur: 0.1, gain: 0.12, bus: sfxBus, from: 3000, to: 400 });
      note({ freq: 1100, to: 300, at: t, dur: 0.08, gain: 0.05, bus: sfxBus, wave: 'pulse', width: 0.25 });
    },
    // Explosión de un dígito.
    boom() {
      if (!sfxLive()) return;
      const t = ctx.currentTime;
      noise({ at: t, dur: 0.55, gain: 0.26, bus: sfxBus, from: 3200, to: 120 });
      note({ freq: 120, to: 34, at: t, dur: 0.45, gain: 0.24, bus: sfxBus, wave: 'sine', attack: 0.003 });
    },
    // Una letra o un regalo cae: silbido que baja.
    fall() {
      if (!sfxLive()) return;
      const t = ctx.currentTime;
      note({ freq: 1500, to: 280, at: t, dur: 0.7, gain: 0.045, bus: sfxBus, wave: 'pulse', width: 0.25 });
    },
    // Se rompe contra el suelo.
    crack() {
      if (!sfxLive()) return;
      const t = ctx.currentTime;
      noise({ at: t, dur: 0.12, gain: 0.14, bus: sfxBus, from: 5000, to: 800 });
      note({ freq: 520, to: 140, at: t, dur: 0.12, gain: 0.07, bus: sfxBus, wave: 'square', attack: 0.002 });
    },
    // Se abre un regalo.
    gift() {
      if (!sfxLive()) return;
      const t = ctx.currentTime + 0.02;
      [76, 79, 83, 88, 91].forEach((m, i) => note({ freq: hz(m), at: t + i * 0.07, dur: 0.18, gain: 0.06, bus: sfxBus, wave: 'pulse', width: 0.25 }));
    },
    // El contador se descompone un momento.
    glitch() {
      if (!sfxLive()) return;
      const t = ctx.currentTime;
      for (let i = 0; i < 5; i++) note({ freq: rand(180, 1600), at: t + i * 0.055, dur: 0.045, gain: 0.05, bus: sfxBus, wave: 'square', attack: 0.002 });
      noise({ at: t, dur: 0.22, gain: 0.07, bus: sfxBus, from: 6000, to: 900 });
    },
    // Los duelos de desempate: cada nombre es un momento del guion (ver duels.js).
    duel(kind) {
      if (!sfxLive()) return;
      const t = ctx.currentTime;
      const tone = (freq, at, dur, gain = 0.07, wave = 'pulse', to = null) =>
        note({ freq, to, at: t + at, dur, gain, bus: sfxBus, wave, width: 0.25, attack: 0.004 });
      switch (kind) {
        case 'curtain': // las barras tapan o destapan
          for (let i = 0; i < 5; i++) tone(hz(60 + i * 3), i * 0.05, 0.07, 0.04, 'square');
          break;
        case 'plate': // entran los nombres
          tone(hz(64), 0, 0.09);
          tone(hz(71), 0.09, 0.14);
          break;
        case 'slam': // cae el cartel del empate
          tone(120, 0, 0.5, 0.3, 'sine', 34);
          noise({ at: t, dur: 0.4, gain: 0.18, bus: sfxBus, from: 2400, to: 160 });
          break;
        case 'impact': // el golpe que decide el duelo: un estallido y, enseguida, el congelado
          tone(150, 0, 0.7, 0.34, 'sine', 30);
          noise({ at: t, dur: 0.5, gain: 0.3, bus: sfxBus, from: 6000, to: 120 });
          tone(hz(36), 0, 0.5, 0.12, 'square');
          break;
        case 'vs': // golpe de VS
          tone(180, 0, 0.3, 0.2, 'sine', 40);
          noise({ at: t, dur: 0.25, gain: 0.12, bus: sfxBus, from: 3000, to: 200 });
          tone(hz(48), 0.02, 0.5, 0.1, 'square');
          break;
        case 'tick': // un pulso de espera
          tone(hz(69), 0, 0.12, 0.08);
          break;
        case 'go': // la señal
          tone(hz(81), 0, 0.09, 0.1);
          tone(hz(88), 0.09, 0.22, 0.1);
          break;
        case 'shot': // un disparo
          noise({ at: t, dur: 0.22, gain: 0.2, bus: sfxBus, from: 7000, to: 500 });
          tone(900, 0, 0.14, 0.09, 'square', 90);
          break;
        case 'hit': // un golpe que da en el blanco
          tone(170, 0, 0.16, 0.22, 'sine', 48);
          noise({ at: t, dur: 0.1, gain: 0.12, bus: sfxBus, from: 3000, to: 400 });
          break;
        case 'gong': // el gong antes del cruce
          tone(hz(43), 0, 1.4, 0.14, 'triangle');
          tone(hz(50), 0, 1.1, 0.07, 'triangle');
          tone(hz(55), 0, 0.9, 0.04, 'sine');
          break;
        case 'slash': // cruce de espadas: un silbido que sube
          noise({ at: t, dur: 0.3, gain: 0.14, bus: sfxBus, from: 500, to: 7000 });
          tone(400, 0, 0.18, 0.05, 'square', 2400);
          break;
        case 'cut': // la línea del corte
          tone(2200, 0, 0.05, 0.05, 'square');
          tone(3000, 0.06, 0.04, 0.04, 'square');
          break;
        case 'sheath': // la espada vuelve a la funda
          tone(1500, 0, 0.03, 0.06, 'square');
          tone(1000, 0.05, 0.04, 0.06, 'square');
          break;
        case 'motor': // los tanques avanzan
          for (let i = 0; i < 8; i++) tone(62 + (i % 2) * 8, i * 0.1, 0.09, 0.07, 'square');
          break;
        case 'servo': // el cañón sube
          tone(200, 0, 0.45, 0.04, 'square', 520);
          break;
        case 'cannon': // un cañonazo
          noise({ at: t, dur: 0.4, gain: 0.26, bus: sfxBus, from: 2500, to: 100 });
          tone(130, 0, 0.3, 0.22, 'sine', 36);
          break;
        case 'beam': // los rayos nacen
          tone(180, 0, 0.7, 0.07, 'pulse', 900);
          tone(184, 0, 0.7, 0.05, 'square', 905);
          break;
        case 'clash': // chispa de choque
          tone(rand(900, 1500), 0, 0.06, 0.05, 'square');
          noise({ at: t, dur: 0.08, gain: 0.05, bus: sfxBus, from: 6000, to: 1500 });
          break;
        case 'wind': // se toma impulso
          tone(300, 0, 0.3, 0.03, 'triangle', 520);
          break;
        case 'throw': // sale la bola
          noise({ at: t, dur: 0.14, gain: 0.08, bus: sfxBus, from: 800, to: 3500 });
          break;
        case 'splat': // la bola revienta
          noise({ at: t, dur: 0.18, gain: 0.16, bus: sfxBus, from: 2800, to: 300 });
          tone(220, 0, 0.1, 0.1, 'sine', 80);
          break;
        case 'whiff': // pasa de largo
          tone(900, 0, 0.35, 0.03, 'pulse', 260);
          break;
        case 'push': // forcejeo
          tone(rand(90, 130), 0, 0.14, 0.12, 'square');
          break;
        case 'thud': // cae
          tone(90, 0, 0.25, 0.22, 'sine', 40);
          noise({ at: t, dur: 0.12, gain: 0.1, bus: sfxBus, from: 1500, to: 200 });
          break;
        case 'win': // gana
          [72, 76, 79, 84, 79, 84, 88].forEach((m, i) => tone(hz(m), i * 0.1, 0.22, 0.08));
          tone(hz(48), 0, 0.9, 0.14, 'triangle');
          break;
        default:
      }
    },
    // La esquina del logo que rebota: un logro de 8 bits (arpegio que sube, acorde sostenido y destellos).
    corner() {
      if (!sfxLive()) return;
      const t = ctx.currentTime + 0.02;
      // Es el momento grande de la transición, pero a la altura de los demás jingles (medido con un analizador).
      const tone = (m, at, dur, gain = 0.035, wave = 'pulse') => note({ freq: hz(m), at: t + at, dur, gain, bus: sfxBus, wave, width: 0.25, attack: 0.004 });
      [72, 76, 79, 84, 88].forEach((m, i) => tone(m, i * 0.075, 0.12));
      [84, 88, 91].forEach((m) => tone(m, 0.4, 0.9, 0.03));
      tone(48, 0.4, 0.9, 0.07, 'triangle');
      tone(60, 0, 0.35, 0.04, 'triangle');
      [100, 103, 107, 112].forEach((m, i) => tone(m, 0.55 + i * 0.09, 0.1, 0.015, 'square'));
    },
    // El logo toca una pared: un tic corto que cambia de tono con cada rebote.
    bounce(n = 0) {
      if (!sfxLive()) return;
      note({ freq: hz(64 + (n % 5) * 2), at: ctx.currentTime, dur: 0.06, gain: 0.06, bus: sfxBus, wave: 'pulse', width: 0.5, attack: 0.002 });
    },
    // Los sucesos largos de /pantalla (skits.js): cada nombre es un momento del guion.
    skit(kind) {
      if (!sfxLive()) return;
      const t = ctx.currentTime;
      const tone = (freq, at, dur, gain = 0.06, wave = 'pulse', to = null, extra = {}) =>
        note({ freq, to, at: t + at, dur, gain, bus: sfxBus, wave, width: 0.25, attack: 0.004, ...extra });
      const hiss = (at, dur, gain, from, to, hp = false) => noise({ at: t + at, dur, gain, bus: sfxBus, from, to, hp });
      switch (kind) {
        case 'hello': // entra un personaje
          tone(hz(84), 0, 0.08, 0.045);
          tone(hz(88), 0.08, 0.1, 0.045);
          break;
        case 'hop':
          tone(hz(76), 0, 0.15, 0.05, 'pulse', hz(88));
          break;
        case 'alert': // un sobresalto
          tone(hz(88), 0, 0.07, 0.07, 'square');
          tone(hz(95), 0.08, 0.1, 0.07, 'square');
          break;
        case 'fanfare': // tan-tan-tán: aparece la copa
          [79, 79, 79, 84].forEach((m, i) => tone(hz(m), i === 3 ? 0.42 : i * 0.14, i === 3 ? 0.55 : 0.12, 0.04));
          tone(hz(48), 0.42, 0.6, 0.07, 'triangle');
          break;
        case 'glint': // un destello dorado
          tone(hz(100), 0, 0.05, 0.03, 'square');
          tone(hz(107), 0.05, 0.08, 0.03, 'square');
          break;
        case 'lift': // la alza
          [72, 76, 79, 84, 88].forEach((m, i) => tone(hz(m), i * 0.07, 0.14, 0.06));
          break;
        case 'clasp': // se agarran las manos
          tone(hz(55), 0, 0.06, 0.08, 'square');
          hiss(0, 0.06, 0.06, 2500, 500);
          break;
        case 'strain': // forcejeo
          tone(rand(90, 130), 0, 0.14, 0.1, 'square');
          break;
        case 'drop': // algo pesado cae
          tone(90, 0, 0.25, 0.2, 'sine', 40);
          hiss(0, 0.12, 0.1, 1500, 200);
          break;
        case 'crack': // se quiebra el hueso
          hiss(0, 0.1, 0.25, 6000, 900, true);
          tone(260, 0, 0.1, 0.12, 'square', 60);
          tone(130, 0.02, 0.2, 0.2, 'sine', 40);
          break;
        case 'ouch': // el grito del que perdió
          tone(hz(84), 0, 0.4, 0.07, 'pulse', hz(58), { vib: { rate: 22, depth: 0.03 } });
          break;
        case 'siren': // dos vueltas de la sirena
          [0, 1, 2, 3].forEach((i) => tone(i % 2 ? 700 : 930, i * 0.35, 0.33, 0.045, 'square'));
          break;
        case 'brake': // frena la ambulancia
          hiss(0, 0.35, 0.07, 3000, 400);
          tone(520, 0, 0.3, 0.03, 'square', 200);
          break;
        case 'door': // portazo
          tone(120, 0, 0.12, 0.12, 'square', 60);
          tone(1800, 0.1, 0.03, 0.05, 'square');
          break;
        case 'beep': // bocina
          tone(440, 0, 0.12, 0.06, 'square');
          tone(440, 0.2, 0.12, 0.06, 'square');
          break;
        case 'buzz': // el zancudo
          tone(320, 0, 0.5, 0.03, 'sawtooth', 350, { vib: { rate: 32, depth: 0.06 } });
          break;
        case 'pick': // recoge algo
          tone(hz(79), 0, 0.07, 0.07);
          tone(hz(86), 0.07, 0.12, 0.07);
          break;
        case 'swat': // matamoscas
          hiss(0, 0.08, 0.2, 5000, 600);
          tone(180, 0, 0.1, 0.18, 'sine', 60);
          break;
        case 'spray': // Raid
          hiss(0, 0.5, 0.12, 9000, 3000, true);
          hiss(0.45, 0.4, 0.1, 9000, 3000, true);
          break;
        case 'squash': // cae aplastado
          tone(220, 0, 0.14, 0.12, 'sine', 60);
          hiss(0, 0.12, 0.12, 2500, 300);
          break;
        case 'step': // un paso de la marcha
          tone(hz(45), 0, 0.05, 0.06, 'square');
          break;
        case 'chant': // «qui-e-ro mi meet»
          [62, 62, 62, 67, 69].forEach((m, i) => tone(hz(m), [0, 0.16, 0.32, 0.56, 0.72][i], 0.11, 0.055, 'square'));
          break;
        case 'descend': // baja del cielo
          tone(1600, 0, 1, 0.05, 'pulse', 200);
          break;
        case 'stomp': // pisada enorme
          tone(70, 0, 0.3, 0.28, 'sine', 32);
          hiss(0, 0.2, 0.14, 1200, 120);
          break;
        case 'fall':
          tone(1500, 0, 0.7, 0.045, 'pulse', 280);
          break;
        case 'powerup': // el hongo
          [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => tone(hz(m), i * 0.055, 0.09, 0.06));
          tone(hz(84), 0.4, 0.25, 0.06, 'pulse', hz(91));
          break;
        case 'grow': // crece
          tone(hz(48), 0, 0.45, 0.1, 'triangle', hz(60));
          tone(300, 0, 0.4, 0.05, 'pulse', 900);
          break;
        case 'rise': // alza el guantelete
          tone(150, 0, 0.55, 0.06, 'sawtooth', 900);
          break;
        case 'snap': // el chasquido
          hiss(0, 0.05, 0.3, 9000, 3000, true);
          tone(60, 0.06, 0.7, 0.3, 'sine', 28);
          hiss(0.06, 0.5, 0.2, 2000, 100);
          break;
        case 'dust': // se hacen polvo
          hiss(0, 0.55, 0.1, 500, 5000);
          break;
        case 'panic': // huyen chillando
          [0, 0.06, 0.12, 0.18].forEach((at, i) => tone(900 + i * 150, at, 0.05, 0.04, 'square'));
          break;
        case 'hoho': // jo jo jo
          [0, 0.28, 0.56].forEach((at) => tone(hz(52), at, 0.2, 0.09, 'square', hz(48)));
          break;
        case 'bells': // cascabeles
          [88, 91, 88, 95, 91, 88].forEach((m, i) => tone(hz(m), i * 0.06, 0.1, 0.035, 'sine'));
          break;
        case 'gift': // se abre un regalo
          [76, 79, 83, 88, 91].forEach((m, i) => tone(hz(m), i * 0.07, 0.18, 0.06));
          break;
        case 'classroom': // empieza la clase
          tone(hz(72), 0, 0.12, 0.05);
          tone(hz(79), 0.12, 0.18, 0.05);
          break;
        case 'chalk': // tiza
          hiss(0, 0.04, 0.05, 7000, 3000, true);
          break;
        case 'nod': // asienten
          tone(hz(70), 0, 0.06, 0.04);
          break;
        case 'bell': // la campana de la escuela
          for (let i = 0; i < 8; i++) tone(i % 2 ? 2637 : 2093, i * 0.07, 0.06, 0.06, 'square');
          break;
        case 'chair': // se levantan
          hiss(0, 0.3, 0.1, 1200, 300);
          break;
        case 'stampede': // salen corriendo
          for (let i = 0; i < 8; i++) tone(hz(45 + (i % 2) * 5), i * 0.1, 0.05, 0.06, 'square');
          break;
        case 'sigh': // la profesora suspira
          tone(hz(70), 0, 0.6, 0.05, 'triangle', hz(58));
          break;
        default:
      }
    },
    // La mascota entra en pantalla (0) o salta (1).
    mascot(kind = 0) {
      if (!sfxLive()) return;
      const t = ctx.currentTime;
      if (kind === 1) {
        note({ freq: hz(76), to: hz(88), at: t, dur: 0.16, gain: 0.05, bus: sfxBus, wave: 'pulse', width: 0.25 });
      } else {
        [84, 88].forEach((m, i) => note({ freq: hz(m), at: t + i * 0.08, dur: 0.1, gain: 0.045, bus: sfxBus, wave: 'pulse', width: 0.25 }));
      }
    },
  },
};

export default sound;
