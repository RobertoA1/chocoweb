// Pone a sonar la canción de fondo que dice el servidor (state.song, ver song.js) y la mantiene en su punto.
//
// El <audio> vive en sound.js (pasa por el mismo circuito y obedece el silencio de la sala). Aquí solo se decide qué
// cargar, en qué segundo debe ir y a qué velocidad. Se llama seguido (cada 200 ms); casi siempre no hay nada que hacer.
import { SONG_DRIFT, songGap, songPosition, wrapPosition } from './song.js';

const RETRY_MS = 10_000;
const SETTLE_MS = 1500; // tras arrancar, el navegador tarda unas décimas en sonar: durante este rato se ajusta fino
const SETTLE_DRIFT = 0.12;

export function createSongPlayer({ sound, library }) {
  let loaded = null; // canción cargada en el <audio>
  let loading = null; // canción que se está leyendo del almacén
  let source = null; // { url, revoke }
  let lastSeq = -1;
  let playAt = 0;
  let failedAt = 0;
  let settleUntil = 0;

  async function load(name, el) {
    loading = name;
    const next = await library.source(name);
    if (loading !== name) {
      if (next.revoke) URL.revokeObjectURL(next.url);
      return;
    }
    el.pause();
    if (source?.revoke) URL.revokeObjectURL(source.url);
    source = next;
    loaded = name;
    loading = null;
    failedAt = 0;
    el.src = next.url;
    el.load();
  }

  function update(song, now) {
    const el = sound.song.element();
    const wanted = song && song.status !== 'stopped' && song.track ? song : null;
    if (!el || !wanted) {
      if (el && !el.paused) el.pause();
      sound.song.setActive(false);
      return;
    }
    if (!sound.song.live()) {
      // La sala está en silencio o el navegador espera un toque: nada suena ni hace falta sincronizar.
      if (!el.paused) el.pause();
      return;
    }
    if (loaded !== wanted.track) {
      if (loading !== wanted.track) load(wanted.track, el);
      sound.song.setActive(false);
      return;
    }
    if (el.error) {
      // La canción no se pudo leer (ya no está, o el archivo está roto): la música 8-bit sigue y se reintenta más tarde.
      sound.song.setActive(false);
      failedAt ||= performance.now();
      if (performance.now() - failedAt > RETRY_MS) loaded = null;
      return;
    }
    if (el.readyState < 1) {
      sound.song.setActive(false);
      return;
    }
    sound.song.setActive(true);
    const duration = el.duration;
    const target = wrapPosition(songPosition(wanted, now), duration);
    if (el.playbackRate !== wanted.rate) el.playbackRate = wanted.rate;
    const jump = wanted.seq !== lastSeq;
    lastSeq = wanted.seq;
    if (wanted.status === 'paused') {
      if (!el.paused) el.pause();
      if (jump || songGap(el.currentTime, target, duration) > 0.2) el.currentTime = target;
      return;
    }
    const limit = performance.now() < settleUntil ? SETTLE_DRIFT : SONG_DRIFT;
    if (jump || songGap(el.currentTime, target, duration) > limit) el.currentTime = target;
    if (el.paused && performance.now() > playAt) {
      playAt = performance.now() + 1000;
      el.play().then(() => { settleUntil = performance.now() + SETTLE_MS; }, () => {});
    }
  }

  return { update };
}
