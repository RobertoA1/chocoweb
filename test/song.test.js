import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SONG_RATES, formatTime, parseTime, planSync, quietSong, songGap, songPosition, songTitle, songUrl, wrapPosition } from '../public/js/song.js';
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

test('la canción se detiene al cerrar, cancelar o sortear otra actividad', () => {
  for (const finish of [
    (s) => s.apply('draw.winner', { type: 'player', participantId: s.state.draw.players[0].participantId }),
    (s) => s.apply('draw.close', { placements: [{ place: 1, participantIds: [s.state.draw.players[0].participantId] }] }),
    (s) => s.apply('draw.cancel'),
    (s) => s.apply('draw.redraw', { gameId: 2 }),
  ]) {
    const { store, song } = songStore();
    startActivity(store);
    store.apply('draw.confirm');
    assert.equal(song().status, 'playing');
    finish(store);
    assert.equal(song().status, 'stopped');
    assert.equal(song().pos, 0);
    assert.equal(song().track, 'Alegre.mp3', 'la pista queda para poder repetirla');
  }
});

test('cada actividad cambia de canción mientras haya otra, y sin canciones la sala sigue con su música', () => {
  let n = 0;
  const library = ['uno.mp3', 'dos.mp3'];
  const clock = { t: 5000 };
  const store = fixtureStore({ rng: (m) => n++ % m, now: () => clock.t, library: () => library });
  store.apply('settings.set', { duels: false });
  const heard = [];
  for (let round = 0; round < 4; round++) {
    store.apply('draw.game', { gameId: round + 1 });
    store.apply('draw.players');
    store.apply('draw.confirm');
    heard.push(store.state.song.track);
    store.apply('draw.cancel');
  }
  assert.ok(heard.every((track, i) => i === 0 || track !== heard[i - 1]), `sin repetir seguidas: ${heard}`);
  const { store: empty, song } = songStore([]);
  startActivity(empty);
  empty.apply('draw.confirm');
  assert.equal(song().status, 'stopped');
  assert.equal(empty.state.draw.phase, 'fighting', 'la actividad sigue aunque no haya canciones');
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

test('detener vuelve al inicio, y reproducir repite la misma canción', () => {
  const { store, clock, song } = songStore();
  store.apply('song.play', { track: 'Calma.ogg' });
  clock.t += 30_000;
  store.apply('song.stop');
  assert.deepEqual([song().status, song().pos, song().track], ['stopped', 0, 'Calma.ogg']);
  assert.throws(() => store.apply('song.stop'), /ya está detenida/);
  store.apply('song.play');
  assert.deepEqual([song().status, song().pos, song().track], ['playing', 0, 'Calma.ogg']);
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

test('cambiar de canción elige otra al azar o la pedida, y conserva la velocidad', () => {
  const { store, song } = songStore();
  store.apply('song.play');
  store.apply('song.rate', { rate: 1.5 });
  store.apply('song.change');
  assert.deepEqual([song().track, song().status, song().pos, song().rate], ['Calma.ogg', 'playing', 0, 1.5]);
  store.apply('song.change', { track: 'Tema_largo.wav' });
  assert.equal(song().track, 'Tema_largo.wav');
  assert.throws(() => store.apply('song.change', { track: 'no-existe.mp3' }), /no está en la carpeta/);
  assert.throws(() => store.apply('song.play', { track: '../../etc/passwd' }), /no está en la carpeta/);
  const { store: empty } = songStore([]);
  assert.throws(() => empty.apply('song.play'), /no tiene canciones/);
  assert.throws(() => empty.apply('song.change'), /no tiene canciones/);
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
