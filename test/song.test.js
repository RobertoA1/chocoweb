import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  SONG_FADE, SONG_LOW, SONG_RATES, buildQueue, fadeInCurve, fadeOutCurve, formatTime, parseTime, planSync, quietSong, songGain,
  songGap, songNow, songPosition, songTitle, songUrl, wrapPosition,
} from '../public/js/song.js';
import { listTracks } from '../server/music.js';
import { Store } from '../server/store.js';
import { createApp } from '../server/index.js';
import { fixtureStore } from './fixtures.js';

const LIBRARY = ['Alegre.mp3', 'Calma.ogg', 'Tema_largo.wav'];

// Un reloj que se mueve a mano y un azar que elige siempre el primero de la lista.
function songStore(library = LIBRARY) {
  const clock = { t: 1_000_000 };
  const store = fixtureStore({ rng: () => 0, now: () => clock.t, library: () => library });
  return { store, clock, song: () => store.state.song };
}

function startActivity(store) {
  store.apply('settings.set', { duels: false });
  store.apply('draw.game', { gameId: 1 });
  store.apply('draw.players');
}

test('la posición avanza con la hora del servidor y la velocidad, y se detiene en pausa', () => {
  const song = { track: 'a.mp3', status: 'playing', pos: 10, at: 5000, rate: 1, seq: 1 };
  assert.equal(songPosition(song, 5000), 10);
  assert.equal(songPosition(song, 8000), 13);
  assert.equal(songPosition({ ...song, rate: 2 }, 8000), 16);
  assert.equal(songPosition({ ...song, rate: 0.5 }, 9000), 12);
  assert.equal(songPosition({ ...song, status: 'paused' }, 99999), 10);
  assert.equal(songPosition(song, 1000), 10, 'una hora anterior no retrocede la canción');
  assert.equal(songPosition(quietSong(), 123), 0);
  assert.equal(songPosition(null, 123), 0);
});

test('la canción da vueltas y la distancia entre dos puntos respeta la vuelta', () => {
  assert.equal(wrapPosition(75, 60), 15);
  assert.equal(wrapPosition(59.9, 60), 59.9);
  assert.equal(wrapPosition(5, NaN), 5, 'sin duración conocida no se recorta');
  assert.equal(wrapPosition(-3, 60), 0);
  assert.equal(songGap(1, 59, 60), 2);
  assert.equal(songGap(10, 14, 60), 4);
  assert.equal(songGap(10, 14, NaN), 4);
});

test('el tiempo se lee como m:ss y se escribe igual', () => {
  assert.equal(parseTime('1:30'), 90);
  assert.equal(parseTime('01:05'), 65);
  assert.equal(parseTime(' 2:00:03 '), 7203);
  assert.equal(parseTime('75'), 75);
  assert.equal(parseTime('1:75'), null);
  assert.equal(parseTime('abc'), null);
  assert.equal(parseTime(''), null);
  assert.equal(parseTime('1:2:3:4'), null);
  assert.equal(parseTime('99:99:99'), null);
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(3725), '1:02:05');
  assert.equal(formatTime(NaN), '0:00');
  assert.equal(songTitle('Villancico_de_prueba.mp3'), 'Villancico de prueba');
  assert.equal(songUrl('Mi canción #1.mp3'), '/musica-fondo/Mi%20canci%C3%B3n%20%231.mp3');
});

test('la copia del navegador quita lo que ya no está y baja lo nuevo o cambiado', () => {
  const cached = [{ name: 'a.mp3', version: '1' }, { name: 'b.mp3', version: '1' }, { name: 'c.mp3', version: '1' }];
  const listed = [{ name: 'b.mp3', version: '1' }, { name: 'c.mp3', version: '2' }, { name: 'd.mp3', version: '1' }];
  const plan = planSync(cached, listed);
  assert.deepEqual(plan.remove, ['a.mp3']);
  assert.deepEqual(plan.fetch.map((t) => t.name), ['c.mp3', 'd.mp3']);
  assert.deepEqual(plan.keep, ['b.mp3']);
  assert.deepEqual(planSync([], listed).fetch.length, 3);
  assert.deepEqual(planSync(cached, []).remove, ['a.mp3', 'b.mp3', 'c.mp3']);
});

test('la carpeta se lee al momento: solo audio, sin archivos ocultos y ordenada', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-musica-'));
  try {
    assert.deepEqual(listTracks(join(dir, 'no-existe')), []);
    for (const name of ['zeta.mp3', 'Alfa.OGG', 'LEEME.md', '.gitkeep', 'foto.png', '.oculta.mp3']) writeFileSync(join(dir, name), 'datos');
    mkdirSync(join(dir, 'carpeta.mp3'));
    assert.deepEqual(listTracks(dir).map((t) => t.name), ['Alfa.OGG', 'zeta.mp3']);
    const [first] = listTracks(dir);
    assert.equal(first.bytes, 5);
    assert.match(first.version, /^5-\d+$/);
    assert.match(listTracks(dir, { hash: true })[0].version, /^[a-f0-9]{16}$/);
    assert.equal(listTracks(dir, { hash: true })[0].version, listTracks(dir, { hash: true })[0].version);
    writeFileSync(join(dir, 'nueva.wav'), 'x');
    assert.equal(listTracks(dir).length, 3, 'una canción nueva aparece sin reiniciar');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('al confirmar la lucha suena una canción al azar a velocidad normal', () => {
  const { store, clock, song } = songStore();
  assert.equal(song().status, 'stopped');
  startActivity(store);
  assert.equal(song().status, 'stopped', 'mientras giran las ruletas todavía no suena');
  clock.t += 5000;
  store.apply('draw.confirm');
  assert.deepEqual({ track: song().track, status: song().status, pos: song().pos, at: song().at, rate: song().rate }, {
    track: 'Alegre.mp3', status: 'playing', pos: 0, at: clock.t, rate: 1,
  });
  assert.ok(store.view().song, 'la pantalla pública recibe la canción');
  assert.ok(store.view({ control: true }).song);
});

test('una actividad abierta empieza a sonar al publicarla', () => {
  const { store, song } = songStore();
  store.apply('draw.game', { gameId: 6 });
  assert.equal(song().status, 'stopped');
  store.apply('draw.publish');
  assert.equal(song().status, 'playing');
  assert.ok(LIBRARY.includes(song().track));
});

const FINISHES = {
  'dar un ganador': (s) => s.apply('draw.winner', { type: 'player', participantId: s.state.draw.players[0].participantId }),
  'cerrar con puestos': (s) => s.apply('draw.close', { placements: [{ place: 1, participantIds: [s.state.draw.players[0].participantId] }] }),
  'cancelar': (s) => s.apply('draw.cancel'),
  'sortear otra': (s) => s.apply('draw.redraw', { gameId: 2 }),
};

test('al terminar una actividad la música no se detiene: solo baja su volumen', () => {
  for (const [what, finish] of Object.entries(FINISHES)) {
    const { store, clock, song } = songStore();
    startActivity(store);
    store.apply('draw.confirm');
    clock.t += 20_000;
    const before = { ...song() };
    assert.equal(before.lowered, false);
    finish(store);
    assert.equal(song().status, 'playing', `${what}: sigue sonando`);
    assert.equal(song().lowered, true, `${what}: baja de volumen`);
    assert.deepEqual([song().track, song().pos, song().at, song().seq], [before.track, before.pos, before.at, before.seq], `${what}: no se mueve ni salta`);
  }
});

test('la actividad que sigue sube la música a su nivel sin cambiar de canción; si no sonaba, empieza una', () => {
  const { store, clock, song } = songStore();
  startActivity(store);
  store.apply('draw.confirm');
  const first = { track: song().track, at: song().at, seq: song().seq };
  FINISHES.cancelar(store);
  assert.equal(song().lowered, true);
  clock.t += 8000;
  startActivity(store);
  store.apply('draw.confirm');
  assert.equal(song().lowered, false, 'sube al nivel del operador');
  assert.deepEqual({ track: song().track, at: song().at, seq: song().seq }, first, 'la misma canción, sin reiniciarla');
  // detenida a mano: la siguiente actividad la pone a sonar otra vez
  FINISHES.cancelar(store);
  store.apply('song.stop');
  assert.equal(song().lowered, false, 'detenida no queda «baja»');
  startActivity(store);
  store.apply('draw.confirm');
  assert.equal(song().status, 'playing');
  assert.equal(song().lowered, false);
});

test('en pausa también baja y sube, pero la actividad no la reanuda', () => {
  const { store, song } = songStore();
  startActivity(store);
  store.apply('draw.confirm');
  store.apply('song.pause');
  FINISHES.cancelar(store);
  assert.deepEqual([song().status, song().lowered], ['paused', true]);
  startActivity(store);
  store.apply('draw.confirm');
  assert.deepEqual([song().status, song().lowered], ['paused', false], 'el operador la pausó: sigue en pausa');
});

test('deshacer un cierre devuelve la música a su nivel, sin arrancar una detenida', () => {
  const { store, song } = songStore();
  startActivity(store);
  store.apply('draw.confirm');
  FINISHES['cerrar con puestos'](store);
  assert.equal(song().lowered, true);
  store.apply('draw.undoClose');
  assert.equal(song().lowered, false);
  assert.equal(song().status, 'playing');
  store.apply('song.stop');
  FINISHES['cerrar con puestos'](store);
  store.apply('draw.undoClose');
  assert.equal(song().status, 'stopped', 'deshacer no pone música si estaba detenida');
});

test('si la carpeta está vacía la actividad sigue con la música 8-bit de la sala', () => {
  const { store: empty, song } = songStore([]);
  startActivity(empty);
  empty.apply('draw.confirm');
  assert.equal(song().status, 'stopped');
  assert.equal(empty.state.draw.phase, 'fighting', 'la actividad sigue aunque no haya canciones');
  empty.apply('draw.cancel');
  assert.equal(song().lowered, false, 'sin música no hay nada que bajar');
});

test('cada vez que empieza la música, la cola nueva no arranca con la última que sonó', () => {
  let n = 0;
  const library = ['uno.mp3', 'dos.mp3', 'tres.mp3'];
  const clock = { t: 5000 };
  const store = fixtureStore({ rng: (m) => n++ % m, now: () => clock.t, library: () => library });
  const firsts = [];
  for (let round = 0; round < 6; round++) {
    store.apply('song.play');
    firsts.push(store.state.song.track);
    store.apply('song.stop');
  }
  assert.ok(firsts.every((track, i) => i === 0 || track !== firsts[i - 1]), `sin repetir la anterior: ${firsts}`);
});

test('pausar guarda el punto y reanudar sigue desde ahí', () => {
  const { store, clock, song } = songStore();
  store.apply('song.play');
  assert.deepEqual([song().track, song().status], ['Alegre.mp3', 'playing']);
  clock.t += 12_500;
  store.apply('song.pause');
  assert.deepEqual([song().status, song().pos], ['paused', 12.5]);
  clock.t += 60_000;
  assert.equal(songPosition(song(), clock.t), 12.5, 'en pausa no avanza');
  store.apply('song.play');
  assert.deepEqual([song().status, song().pos, song().at], ['playing', 12.5, clock.t]);
  clock.t += 2000;
  assert.equal(songPosition(song(), clock.t), 14.5);
  store.apply('song.pause');
  assert.throws(() => store.apply('song.pause'), /No hay una canción sonando/);
});

test('detener vuelve al inicio, y reproducir empieza una cola nueva al azar', () => {
  const { store, clock, song } = songStore();
  store.apply('song.play', { track: 'Calma.ogg' });
  assert.equal(song().track, 'Calma.ogg');
  clock.t += 30_000;
  store.apply('song.stop');
  assert.deepEqual([song().status, song().pos, song().track], ['stopped', 0, 'Calma.ogg']);
  assert.throws(() => store.apply('song.stop'), /ya está detenida/);
  store.apply('song.play');
  assert.deepEqual([song().status, song().pos], ['playing', 0]);
  assert.notEqual(song().track, 'Calma.ogg', 'no repite la que acaba de sonar');
});

test('mover a un tiempo reinicia la cuenta desde ahí y exige una canción', () => {
  const { store, clock, song } = songStore();
  assert.throws(() => store.apply('song.seek', { seconds: 10 }), /Reproduce una canción/);
  store.apply('song.play');
  clock.t += 5000;
  store.apply('song.seek', { seconds: 90 });
  assert.deepEqual([song().pos, song().at], [90, clock.t]);
  clock.t += 1000;
  assert.equal(songPosition(song(), clock.t), 91);
  store.apply('song.pause');
  store.apply('song.seek', { seconds: 20 });
  assert.deepEqual([song().status, song().pos], ['paused', 20]);
  for (const bad of [-1, 'x', NaN, 9 * 3600, undefined]) assert.throws(() => store.apply('song.seek', { seconds: bad }), /tiempo válido/);
});

test('cambiar la velocidad conserva el punto en que va la canción', () => {
  const { store, clock, song } = songStore();
  store.apply('song.play');
  clock.t += 10_000;
  store.apply('song.rate', { rate: 2 });
  assert.deepEqual([song().pos, song().rate, song().at], [10, 2, clock.t]);
  clock.t += 5000;
  assert.equal(songPosition(song(), clock.t), 20);
  store.apply('song.rate', { rate: 0.5 });
  assert.equal(song().pos, 20);
  for (const bad of [0.2, 3, 'rápido', NaN]) assert.throws(() => store.apply('song.rate', { rate: bad }), /velocidad va de/);
  assert.ok(SONG_RATES.every((rate) => rate >= 0.5 && rate <= 2));
});

test('cambiar de canción pasa a la que anuncia «Siguiente», o a la pedida, y conserva la velocidad', () => {
  const { store, clock, song } = songStore();
  store.apply('song.play');
  store.apply('song.rate', { rate: 1.5 });
  clock.t += 3000;
  const announced = songNow(song(), clock.t).next;
  store.apply('song.change');
  assert.deepEqual([song().track, song().status, song().pos, song().rate], [announced, 'playing', 0, 1.5]);
  store.apply('song.change', { track: 'Tema_largo.wav' });
  assert.equal(song().track, 'Tema_largo.wav');
  assert.throws(() => store.apply('song.change', { track: 'no-existe.mp3' }), /no está en la carpeta/);
  assert.throws(() => store.apply('song.play', { track: '../../etc/passwd' }), /no está en la carpeta/);
  const { store: empty } = songStore([]);
  assert.throws(() => empty.apply('song.play'), /no tiene canciones/);
  assert.throws(() => empty.apply('song.change'), /no tiene canciones/);
  const { store: idle, song: idleSong } = songStore();
  idle.apply('song.change');
  assert.equal(idleSong().status, 'playing', 'sin música, cambiar empieza una');
});

test('cada cambio sube seq para que las pantallas salten al punto exacto', () => {
  const { store, song } = songStore();
  const seen = [song().seq];
  for (const [name, payload] of [['song.play'], ['song.pause'], ['song.play'], ['song.seek', { seconds: 3 }], ['song.rate', { rate: 1.25 }], ['song.change'], ['song.stop']]) {
    store.apply(name, payload);
    seen.push(song().seq);
  }
  assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('la canción sobrevive a un reinicio y un estado viejo o dañado se corrige', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-'));
  try {
    const { store } = songStore();
    const saved = new Store({ dir, library: () => LIBRARY });
    saved.apply('song.play', { track: 'Calma.ogg' });
    saved.apply('song.rate', { rate: 1.25 });
    saved.flush();
    const back = new Store({ dir, library: () => LIBRARY });
    assert.deepEqual([back.state.song.track, back.state.song.status, back.state.song.rate], ['Calma.ogg', 'playing', 1.25]);
    assert.ok(store);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const old = new Store({ initialState: { ...new Store().state, song: undefined } });
  assert.deepEqual(old.state.song, quietSong());
  const broken = new Store({ initialState: { ...new Store().state, song: { track: 7, status: 'volando', pos: -4, at: 'x', rate: 99, seq: -1 } } });
  assert.deepEqual(broken.state.song, { ...quietSong(), rate: 2 }, 'lo dañado vuelve a valores válidos');
  const noTrack = new Store({ initialState: { ...new Store().state, song: { track: null, status: 'playing', pos: 5, at: 0, rate: 1, seq: 2 } } });
  assert.equal(noTrack.state.song.status, 'stopped');
  const wild = new Store({ initialState: { ...new Store().state, song: { track: 'a.mp3', status: 'paused', pos: 12, at: 40, rate: 99, seq: 3 } } });
  assert.equal(wild.state.song.rate, 2);
});

test('/musica-fondo sirve la lista y las canciones, y las agrega sin reiniciar', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chocoweb-musica-'));
  writeFileSync(join(dir, 'Alegre.mp3'), Buffer.alloc(4096, 1));
  const { app } = createApp({ password: 'control-pruebas', musicDir: dir });
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const list = await fetch(base + '/musica-fondo/lista.json');
    assert.equal(list.status, 200);
    assert.match(list.headers.get('cache-control'), /no-cache/);
    assert.match(list.headers.get('content-security-policy'), /media-src 'self' blob:/);
    const { tracks } = await list.json();
    assert.deepEqual(tracks.map((t) => [t.name, t.bytes]), [['Alegre.mp3', 4096]]);
    assert.equal(tracks[0].duration, null, 'sin cabeceras legibles la duración queda en null');
    const file = await fetch(base + '/musica-fondo/Alegre.mp3', { headers: { Range: 'bytes=0-99' } });
    assert.equal(file.status, 206, 'el audio se puede pedir por tramos');
    assert.equal((await file.arrayBuffer()).byteLength, 100);
    assert.equal((await fetch(base + '/musica-fondo/.gitkeep')).status, 404);
    writeFileSync(join(dir, 'Otra canción.ogg'), Buffer.alloc(10));
    assert.equal((await (await fetch(base + '/musica-fondo/lista.json')).json()).tracks.length, 2);
    assert.equal((await fetch(base + '/musica-fondo/' + encodeURIComponent('Otra canción.ogg'))).status, 200);
    assert.equal((await fetch(base + '/musica-fondo/..%2fpackage.json')).status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- la cola, el fundido y el siguiente ----

const queued = (patch = {}) => ({
  track: 'a.mp3', status: 'playing', pos: 0, at: 0, rate: 1, seq: 1, i: 0, volume: 1, lowered: false,
  tracks: [{ name: 'a.mp3', dur: 100 }, { name: 'b.mp3', dur: 60 }, { name: 'c.mp3', dur: 80 }],
  queue: [0, 1, 2],
  ...patch,
});
const at = (seconds) => seconds * 1000;
const view = (song, seconds) => {
  const now = songNow(song, at(seconds));
  return [now.track, Math.round(now.pos * 1000) / 1000, now.index, now.next];
};

test('la siguiente canción entra %s segundos antes de que acabe la actual, y la vuelta se repite'.replace('%s', SONG_FADE), () => {
  const song = queued();
  assert.deepEqual(view(song, 0), ['a.mp3', 0, 0, 'b.mp3']);
  assert.deepEqual(view(song, 97), ['a.mp3', 97, 0, 'b.mp3']);
  assert.deepEqual(view(song, 98), ['b.mp3', 0, 1, 'c.mp3'], 'a 2 s del final de a.mp3 empieza b.mp3');
  assert.deepEqual(view(song, 99.5), ['b.mp3', 1.5, 1, 'c.mp3']);
  assert.deepEqual(view(song, 98 + 58), ['c.mp3', 0, 2, 'a.mp3']);
  assert.deepEqual(view(song, 234), ['a.mp3', 0, 3, 'b.mp3'], 'tras la última vuelve a la primera de la cola');
  assert.deepEqual(view(song, 234 * 5 + 10), ['a.mp3', 10, 15, 'b.mp3'], 'muchas vueltas de golpe');
  assert.deepEqual(view(song, 234 * 1000 + 98 + 5), ['b.mp3', 5, 3001, 'c.mp3'], 'horas después sigue siendo una cuenta, no un recorrido');
});

test('el fundido dura lo mismo con cualquier velocidad, y en pausa nada avanza', () => {
  const fast = queued({ rate: 2 });
  assert.equal(songNow(fast, at(47)).track, 'a.mp3');
  assert.equal(songNow(fast, at(48)).track, 'b.mp3', 'a 2× la canción cede a los 48 s reales (96 s de canción)');
  const now = songNow(queued({ rate: 2, pos: 10, at: 0 }), at(10));
  assert.equal(now.pos, 30);
  assert.equal(Math.round(now.toNext * 1000) / 1000, 33, '(96 − 30) / 2 s reales');
  const slow = queued({ rate: 0.5 });
  assert.equal(songNow(slow, at(197.9)).track, 'a.mp3');
  assert.equal(songNow(slow, at(198)).track, 'b.mp3', 'a 0,5× la canción dura 200 s reales y cede 2 s antes');
  const paused = queued({ status: 'paused', pos: 99, at: 0 });
  assert.deepEqual(view(paused, 5000), ['b.mp3', 1, 1, 'c.mp3'], 'en pausa se queda donde estaba, ya en la siguiente');
});

test('cuánto lleva entrando la canción nueva y cuánto falta para la siguiente', () => {
  const song = queued();
  assert.equal(songNow(song, at(0)).fadeIn, 1 === 1 ? 0 : 1, 'una canción recién empezada: fundido en 0');
  assert.equal(songNow(song, at(50)).fadeIn, 1);
  assert.equal(songNow(song, at(99)).fadeIn, 0.5);
  assert.equal(songNow(song, at(100)).fadeIn, 1);
  assert.equal(songNow(song, at(90)).toNext, 8);
  assert.equal(songNow(song, at(98)).toNext, 58, 'ya en b.mp3');
});

test('una canción sin duración conocida, o demasiado corta, no avanza sola', () => {
  const unknown = queued({ tracks: [{ name: 'a.mp3', dur: null }, { name: 'b.mp3', dur: 60 }, { name: 'c.mp3', dur: 80 }] });
  const now = songNow(unknown, at(100_000));
  assert.deepEqual([now.track, now.pos, now.toNext], ['a.mp3', 100_000, null]);
  const short = queued({ tracks: [{ name: 'a.mp3', dur: 3 }, { name: 'b.mp3', dur: 60 }, { name: 'c.mp3', dur: 80 }] });
  assert.equal(songNow(short, at(500)).track, 'a.mp3', 'no cabe un fundido de entrada y otro de salida');
  const solo = queued({ tracks: [{ name: 'a.mp3', dur: 30 }], queue: [0, 0] });
  assert.deepEqual(view(solo, 28), ['a.mp3', 0, 1, 'a.mp3'], 'con una sola canción la siguiente es ella misma');
  assert.equal(songNow(quietSong(), 5), null);
  const legacy = songNow({ track: 'x.mp3', status: 'playing', pos: 3, at: 0, rate: 1 }, at(2));
  assert.deepEqual([legacy.track, legacy.pos, legacy.next], ['x.mp3', 5, null], 'un estado sin cola sigue funcionando');
});

test('la cola mezcla en vueltas, empieza por la elegida y no repite una canción seguida', () => {
  let seed = 12345;
  const rng = (n) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % n;
  };
  for (const count of [1, 2, 3, 5, 11, 40]) {
    for (let first = 0; first < Math.min(count, 3); first++) {
      const queue = buildQueue(count, first, rng);
      assert.equal(queue[0], first);
      assert.ok(queue.length >= 48 && queue.length % count === 0, `${count} canciones: ${queue.length} lugares`);
      for (let lap = 0; lap < queue.length / count; lap++) {
        assert.deepEqual(queue.slice(lap * count, (lap + 1) * count).sort((a, b) => a - b), Array.from({ length: count }, (_, k) => k), 'cada vuelta trae todas una vez');
      }
      if (count > 1) assert.ok(queue.every((track, i) => i === 0 || track !== queue[i - 1]), `${count} canciones: sin repetir seguidas`);
    }
  }
  assert.deepEqual(buildQueue(0, 0, rng), []);
});

test('el fundido es de potencia constante: lo que sale y lo que entra suman 1', () => {
  const inn = fadeInCurve(0, 24);
  const out = fadeOutCurve(0, 24);
  assert.equal(inn.length, 25);
  assert.equal(Math.round(inn[0] * 1e6) / 1e6, 0);
  assert.equal(Math.round(inn.at(-1) * 1e6) / 1e6, 1);
  assert.equal(Math.round(out[0] * 1e6) / 1e6, 1);
  assert.equal(Math.round(out.at(-1) * 1e6) / 1e6, 0);
  inn.forEach((v, k) => assert.ok(Math.abs(v * v + out[k] * out[k] - 1) < 1e-9));
  assert.ok(inn.every((v, k) => k === 0 || v >= inn[k - 1]) && out.every((v, k) => k === 0 || v <= out[k - 1]));
  const half = fadeInCurve(0.5, 8);
  assert.ok(Math.abs(half[0] - Math.SQRT1_2) < 1e-9, 'una pantalla que llega a mitad del fundido entra desde ahí');
});

test('el nivel final: volumen del operador, bajo al terminar una actividad, y el hueco de las ruletas', () => {
  assert.equal(songGain({ volume: 0.8, lowered: false }), 0.8);
  assert.equal(songGain({ volume: 0.8, lowered: true }), 0.8 * SONG_LOW);
  assert.equal(songGain({ volume: 0.8, lowered: false }, 0.5), 0.4);
  assert.equal(songGain({ volume: 0, lowered: false }), 0);
  assert.equal(songGain({}), 1, 'sin dato: nivel completo');
  assert.equal(songGain({ volume: 7 }), 1, 'nunca pasa de 1');
  assert.equal(songGain({ volume: -3 }), 0);
});

// ---- lo que hace el servidor con la cola ----

const TIMED = [{ name: 'Alegre.mp3', duration: 100 }, { name: 'Calma.ogg', duration: 60 }, { name: 'Tema_largo.wav', duration: 80 }];

test('al empezar, el servidor guarda la cola con las duraciones de la carpeta y las pantallas la reciben', () => {
  const { store, song } = songStore(TIMED);
  store.apply('song.play');
  assert.deepEqual(song().tracks, [{ name: 'Alegre.mp3', dur: 100 }, { name: 'Calma.ogg', dur: 60 }, { name: 'Tema_largo.wav', dur: 80 }]);
  assert.equal(song().queue[0], 0);
  assert.ok(song().queue.length >= 48);
  assert.equal(song().track, 'Alegre.mp3');
  assert.deepEqual(store.view().song.queue, song().queue, 'las pantallas públicas ven la cola');
  const { store: named } = songStore();
  named.apply('song.play');
  assert.deepEqual(named.state.song.tracks.map((t) => t.dur), [null, null, null], 'una biblioteca de nombres sueltos no trae duración');
});

test('pausar, mover y cambiar la velocidad vuelven a anclar el punto aunque la cola ya haya avanzado sola', () => {
  const { store, clock, song } = songStore(TIMED);
  store.apply('song.play', { track: 'Alegre.mp3' });
  const order = song().queue.map((k) => song().tracks[k].name);
  clock.t += 98_000 + 5_000; // pasaron los 98 s de la primera y van 5 s de la segunda
  assert.equal(song().track, 'Alegre.mp3', 'el estado no cambia solo');
  store.apply('song.pause');
  assert.deepEqual([song().track, song().i, song().status], [order[1], 1, 'paused']);
  assert.ok(Math.abs(song().pos - 5) < 1e-9);
  assert.equal(songNow(song(), clock.t + 99_000).track, order[1], 'en pausa se queda en la segunda');
  store.apply('song.play');
  clock.t += 10_000;
  store.apply('song.rate', { rate: 2 });
  assert.deepEqual([song().track, song().i], [order[1], 1]);
  assert.ok(Math.abs(song().pos - 15) < 1e-9);
  store.apply('song.seek', { seconds: 20 });
  assert.deepEqual([song().track, song().i, song().pos], [order[1], 1, 20]);
});

test('mover a un tiempo no pasa de lo que dura la canción', () => {
  const { store, song } = songStore(TIMED);
  store.apply('song.play', { track: 'Calma.ogg' });
  assert.throws(() => store.apply('song.seek', { seconds: 61 }), /dura 1:00/);
  store.apply('song.seek', { seconds: 60 });
  assert.equal(song().pos, 60);
  const { store: unknown } = songStore();
  unknown.apply('song.play');
  unknown.apply('song.seek', { seconds: 5000 });
  assert.equal(unknown.state.song.pos, 5000, 'sin duración conocida se acepta');
});

test('«Siguiente» salta justo a lo que la pantalla anunciaba, también tras varias canciones', () => {
  const { store, clock, song } = songStore(TIMED);
  store.apply('song.play');
  for (let step = 0; step < 6; step++) {
    clock.t += 30_000;
    const live = songNow(song(), clock.t);
    store.apply('song.change');
    assert.equal(song().track, live.next, `paso ${step}`);
    assert.equal(song().pos, 0);
    assert.equal(song().i, (live.index + 1) % song().queue.length);
  }
});

test('el volumen se fija de 0 a 1 sin mover la canción, y se puede subir o bajar a mano', () => {
  const { store, song } = songStore(TIMED);
  store.apply('song.play');
  const seq = song().seq;
  store.apply('song.volume', { value: 0.35 });
  assert.equal(song().volume, 0.35);
  store.apply('song.volume', { value: 0.333333 });
  assert.equal(song().volume, 0.33, 'a centésimas');
  store.apply('song.volume', { lowered: true });
  assert.deepEqual([song().volume, song().lowered], [0.33, true]);
  store.apply('song.volume', { value: 1, lowered: false });
  assert.deepEqual([song().volume, song().lowered], [1, false]);
  assert.equal(song().seq, seq, 'el volumen no hace saltar a nadie de punto');
  for (const bad of [-0.1, 1.2, 'fuerte', NaN]) assert.throws(() => store.apply('song.volume', { value: bad }), /0 a 100 %/);
  assert.throws(() => store.apply('song.volume', {}), /Indica el volumen/);
  store.apply('song.stop');
  store.apply('song.volume', { value: 0.5 });
  assert.equal(song().volume, 0.5, 'también detenida');
});

test('un estado de antes de la cola o dañado se corrige y la canción sigue sola', () => {
  const base = new Store().state;
  const before = new Store({ initialState: { ...base, song: { track: 'vieja.mp3', status: 'playing', pos: 12, at: 40, rate: 1, seq: 4 } } });
  const old = before.state.song;
  assert.deepEqual([old.tracks, old.queue, old.i, old.volume, old.lowered], [[{ name: 'vieja.mp3', dur: null }], [0], 0, 1, false]);
  assert.equal(songNow(old, 40_000).track, 'vieja.mp3');
  const good = queued();
  const kept = new Store({ initialState: { ...base, song: { ...good, i: 7, volume: 0.4, lowered: true } } }).state.song;
  assert.deepEqual([kept.i, kept.track, kept.volume, kept.lowered], [1, 'b.mp3', 0.4, true], 'i da vueltas por la cola y track sigue a i');
  for (const wrong of [
    { queue: [0, 9] },
    { queue: [0, 'x'] },
    { tracks: [{ name: 5 }] },
    { tracks: 'no' },
    { queue: [] },
  ]) {
    const fixed = new Store({ initialState: { ...base, song: { ...good, ...wrong } } }).state.song;
    assert.deepEqual([fixed.tracks, fixed.queue], [[{ name: 'a.mp3', dur: null }], [0]], JSON.stringify(wrong));
  }
  const loud = new Store({ initialState: { ...base, song: { ...good, volume: 9 } } }).state.song;
  assert.equal(loud.volume, 1);
});
