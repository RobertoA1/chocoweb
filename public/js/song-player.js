// Pone a sonar la canción de fondo que dice el servidor (state.song, ver song.js) y la mantiene en su punto.
//
// Los <audio> viven en sound.js (pasan por el mismo circuito y obedecen el silencio de la sala): hay dos canales. En
// cada momento uno lleva la canción que toca ahora (`main`) y, durante el fundido de 2 s entre dos canciones, el otro
// lleva la que se va (`out`) y baja mientras la nueva sube. Aquí solo se decide qué cargar en cada canal, en qué
// segundo debe ir y cuándo empieza el fundido. Se llama seguido (cada 200 ms); casi siempre no hay nada que hacer.
//
// Qué canción toca ahora y en qué punto va lo da songNow(): una cuenta sobre el estado que todas las pantallas
// comparten, así que dos pantallas cambian de canción a la vez sin hablar entre ellas.
import { SONG_DRIFT, SONG_FADE, songGap, songNow, wrapPosition } from './song.js';

const RETRY_MS = 10_000;
const SETTLE_MS = 1500; // tras arrancar, el navegador tarda unas décimas en sonar: durante este rato se ajusta fino
const SETTLE_DRIFT = 0.12;
const PRELOAD_S = 12; // la siguiente canción se carga en el canal libre con este margen, para que el fundido no espere

export function createSongPlayer({ sound, library }) {
  const lane = (index) => ({ index, role: 'idle', track: null, ready: false, source: null, token: 0, needsSeek: false, needsFade: false, fadeEnd: 0, playAt: 0, failedAt: 0, settleUntil: 0 });
  const lanes = [lane(0), lane(1)];
  let main = 0; // qué canal lleva la canción de ahora
  let lastSeq = -1;

  const elOf = (l) => sound.song.slots()[l.index].el;

  // Carga `name` en el canal. Si mientras tanto el canal se reasigna, lo que llegue tarde se descarta.
  async function assign(l, name) {
    const token = ++l.token;
    const el = elOf(l);
    el.pause();
    l.track = name;
    l.ready = false;
    l.failedAt = 0;
    const next = await library.source(name);
    if (l.token !== token) {
      if (next.revoke) URL.revokeObjectURL(next.url);
      return;
    }
    if (l.source?.revoke) URL.revokeObjectURL(l.source.url);
    l.source = next;
    el.src = next.url;
    el.load();
    l.ready = true;
  }

  // Deja el canal en silencio. Conserva lo cargado: si es lo que toca después, ya está listo.
  function release(l) {
    l.role = 'idle';
    l.needsFade = false;
    elOf(l).pause();
    sound.song.mute(l.index);
  }

  function silence() {
    const slots = sound.song.slots();
    if (slots) for (const l of lanes) if (l.role !== 'idle' || !slots[l.index].el.paused) release(l);
    sound.song.setActive(false);
  }

  // Cambió la canción que toca: la que sonaba se apaga mientras la nueva entra, cada una en su canal.
  function transition(live, now) {
    const current = lanes[main];
    const other = lanes[1 - main];
    const audible = sound.song.live() && current.role === 'main' && current.ready && !elOf(current).paused && !elOf(current).error;
    let target = current;
    if (audible) {
      if (other.role !== 'idle') release(other); // un fundido anterior sin terminar se corta
      current.role = 'out';
      current.fadeEnd = performance.now() + SONG_FADE * 1000;
      current.needsFade = false;
      sound.song.fadeOut(current.index);
      target = other;
    } else if (other.role !== 'idle') {
      release(other);
    }
    main = target.index;
    target.role = 'main';
    target.needsSeek = true;
    target.needsFade = true;
    target.playAt = 0;
    sound.song.mute(target.index);
    if (target.track !== live.track) assign(target, live.track);
  }

  function update(song, now) {
    const slots = sound.song.slots();
    const live = song && song.status !== 'stopped' ? songNow(song, now) : null;
    if (!slots || !live) {
      silence();
      return;
    }
    sound.song.setLevel({ volume: song.volume, lowered: song.lowered });
    if (!sound.song.live()) {
      // La sala está en silencio o el navegador espera un toque: nada suena ni hace falta sincronizar.
      for (const l of lanes) if (!elOf(l).paused) release(l);
      return;
    }

    let current = lanes[main];
    if (current.role !== 'main' || current.track !== live.track) {
      transition(live, now);
      current = lanes[main];
    }

    // El canal que se va: baja solo (sound.song.fadeOut) y se apaga cuando termina el fundido.
    for (const l of lanes) {
      if (l.role === 'out' && (performance.now() >= l.fadeEnd || elOf(l).paused || elOf(l).ended)) release(l);
    }

    // La siguiente canción se carga con tiempo en el canal libre.
    const idle = lanes.find((l) => l.role === 'idle');
    if (idle && song.status === 'playing' && live.toNext !== null && live.toNext < PRELOAD_S && idle.track !== live.next) assign(idle, live.next);

    const el = elOf(current);
    if (!current.ready) {
      // Mientras la canción nueva carga, la que se va aún suena: la música 8-bit no debe asomar entre las dos.
      if (!lanes.some((l) => l.role === 'out')) sound.song.setActive(false);
      return;
    }
    if (el.error) {
      // La canción no se pudo leer (ya no está, o el archivo está roto): la música 8-bit sigue y se reintenta más tarde.
      sound.song.setActive(false);
      current.failedAt ||= performance.now();
      if (performance.now() - current.failedAt > RETRY_MS) current.track = null;
      return;
    }
    if (el.readyState < 1) {
      sound.song.setActive(false);
      return;
    }
    sound.song.setActive(true);
    const duration = el.duration;
    // Una canción sin duración conocida da vueltas; con ella, la cuenta de songNow ya la mantiene dentro de su largo.
    const target = Math.min(live.dur === null ? wrapPosition(live.pos, duration) : live.pos, Number.isFinite(duration) ? Math.max(0, duration - 0.05) : Infinity);
    if (el.playbackRate !== song.rate) el.playbackRate = song.rate;
    const jump = song.seq !== lastSeq || current.needsSeek;
    lastSeq = song.seq;
    current.needsSeek = false;
    if (song.status === 'paused') {
      if (!el.paused) el.pause();
      if (jump || songGap(el.currentTime, target, duration) > 0.2) el.currentTime = target;
      return;
    }
    const limit = performance.now() < current.settleUntil ? SETTLE_DRIFT : SONG_DRIFT;
    if (jump || songGap(el.currentTime, target, duration) > limit) el.currentTime = target;
    if (el.paused && performance.now() > current.playAt) {
      current.playAt = performance.now() + 1000;
      el.play().then(() => { current.settleUntil = performance.now() + SETTLE_MS; }, () => {});
    }
    // Entra cuando de verdad suena, no cuando se pide: así el fundido no se pierde mientras el navegador arranca.
    if (current.needsFade && !el.paused && el.readyState >= 3) {
      current.needsFade = false;
      sound.song.fadeIn(current.index, live.fadeIn);
    }
  }

  return { update };
}
