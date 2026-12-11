import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createApp } from '../server/index.js';
import { createPlayerAuth, PLAYER_COOKIE } from '../server/player-auth.js';
import { createSupabase } from '../server/supabase.js';
import { fakeSupabase } from './supabase-fixture.js';
import { fixtureStore } from './fixtures.js';

const secret = 'secreto-pruebas-supabase';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aQ3kAAAAASUVORK5CYII=', 'base64');

async function boot(t, fixture, { fetcher, playerOAuth } = {}) {
  const remote = createSupabase({ url: fixture.url, key: 'sb_secret_pruebas', fetcher });
  const { app, auth } = createApp({ password: 'control-pruebas', secret, supabase: remote, playerOAuth });
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const cookie = 'chocoweb_session=' + auth.issue();
  const get = (path, session) => fetch(base + path, { headers: session ? { Cookie: session } : {} });
  const post = (path, value, session) => fetch(base + path, {
    method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json', ...(session ? { Cookie: session } : {}) },
    body: JSON.stringify(value),
  });
  return { base, get, post, command: (name, payload) => post('/control/comando', { name, payload }, cookie), cookie };
}

test('Supabase rechaza claves públicas y envía la credencial de servidor según su tipo', async () => {
  const url = 'https://chocoweb-pruebas.supabase.co';
  const jwt = (role) => 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.firma';
  const fetcher = async (_url, { headers }) => Response.json([{ data: headers }]);
  assert.throws(() => createSupabase({ url, key: 'sb_publishable_pruebas' }), /clave sb_secret_ de servidor/);
  assert.throws(() => createSupabase({ url, key: jwt('anon') }), /clave sb_secret_ de servidor/);
  assert.deepEqual((await createSupabase({ url, key: 'sb_secret_pruebas', fetcher }).read()).data, { apikey: 'sb_secret_pruebas' });
  const legacy = jwt('service_role');
  assert.deepEqual((await createSupabase({ url, key: legacy, fetcher }).read()).data, { apikey: legacy, Authorization: 'Bearer ' + legacy });
});

test('la lista inicial se carga desde el control y otra instancia le da su saldo a quien inicia sesión', async (t) => {
  const fixture = await fakeSupabase();
  t.after(fixture.close);
  const first = await boot(t, fixture);
  const second = await boot(t, fixture);
  const auth = createPlayerAuth({ secret });
  const session = (email) => PLAYER_COOKIE + '=' + auth.issue({ sub: 'sub-' + email, email });
  assert.equal(fixture.row, null);
  const unlisted = await (await first.get('/jugador/estado', session('prueba@unitru.edu.pe'))).json();
  assert.deepEqual({ unlisted: unlisted.unlisted, email: unlisted.email, name: unlisted.name }, { unlisted: true, email: 'prueba@unitru.edu.pe', name: undefined });
  assert.deepEqual(fixture.row.data.participants, []);
  assert.equal((await first.post('/jugador/nombre', { name: 'Ana María Ramos Pérez' }, session('prueba@unitru.edu.pe'))).status, 404);
  const loaded = await first.command('participants.import', { text: 'Ana María Ramos Pérez, prueba@unitru.edu.pe\nBeto Ruiz, beto@unitru.edu.pe' });
  assert.equal(loaded.status, 200);
  assert.deepEqual((await loaded.json()).result, { added: 2, renamed: 0, same: 0 });
  const returning = await (await second.get('/jugador/estado?vista=apuestas', session('prueba@unitru.edu.pe'))).json();
  assert.deepEqual({ unlisted: returning.unlisted, name: returning.name, points: returning.points, markets: returning.markets }, {
    unlisted: undefined, name: 'Ana María Ramos Pérez', points: 1000, markets: [],
  });
  assert.equal((await (await second.get('/jugador/estado', session('otra@unitru.edu.pe'))).json()).unlisted, true);
  assert.equal(fixture.row.data.participants.length, 2);
});

test('instancias distintas comparten las escenas, el resultado y el Top 5', async (t) => {
  const fixture = await fakeSupabase({ data: fixtureStore().state });
  t.after(fixture.close);
  const a = await boot(t, fixture);
  const b = await boot(t, fixture);
  const page = await (await b.get('/pantalla')).text();
  assert.match(page, /data-transporte="http"/);
  assert.equal((await b.get('/control/estado')).status, 401);
  const seen = await (await b.get('/estado/pantalla?cliente=' + randomUUID())).json();
  assert.equal((await b.get('/estado/pantalla?version=' + seen.version)).status, 204);
  assert.equal((await a.command('draw.game', { gameId: 2 })).status, 200);
  assert.equal((await a.command('draw.players')).status, 200);
  assert.equal((await a.command('draw.close', { placements: [{ place: 1, team: 0 }] })).status, 200);
  const result = await (await b.get('/estado/pantalla?version=' + seen.version)).json();
  assert.equal(result.state.draw.phase, 'result');
  assert.equal(result.state.draw.result.individualAwards.filter((p) => p.delta === 100).length, 3);
  assert.equal(result.state.log, undefined);
  fixture.row.data.draw.result.advanceAt = Date.now() - 1;
  const leaderboard = await (await b.get('/estado/pantalla?version=' + result.version)).json();
  assert.equal(leaderboard.state.scene, 'leaderboard');
  const control = await a.get('/control/estado?cliente=' + randomUUID(), a.cookie);
  assert.equal(control.headers.get('x-chocoweb-pantallas'), '1');
  assert.equal((await control.json()).state.scene, 'leaderboard');
});

test('los formularios de control vuelven a la página por GET con el ayudante de Vercel', async (t) => {
  const fixture = await fakeSupabase();
  t.after(fixture.close);
  const supabase = createSupabase({ url: fixture.url, key: 'sb_secret_pruebas' });
  const password = 'control-pruebas';
  const { app } = createApp({ password, secret, supabase });
  const server = createServer((req, res) => {
    res.redirect = (status, location) => {
      if (location === undefined) [status, location] = [307, status];
      return res.writeHead(status, { Location: location }).end();
    };
    app(req, res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const login = (entry, redirect) => fetch(base + '/control/login', {
    method: 'POST', body: new URLSearchParams({ password: entry }), redirect,
  });
  const denied = await login('incorrecta', 'follow');
  assert.equal(denied.status, 200);
  assert.equal(denied.url, base + '/control?e=clave');
  assert.match(await denied.text(), /name="password"/);

  const accepted = await login(password, 'manual');
  assert.equal(accepted.status, 303);
  assert.equal(accepted.headers.get('location'), '/control');
  const cookie = accepted.headers.get('set-cookie').split(';')[0];
  const panel = await fetch(base + '/control', { headers: { Cookie: cookie } });
  assert.match(await panel.text(), /control\.js/);

  const logout = await fetch(base + '/control/logout', {
    method: 'POST', headers: { Cookie: cookie }, redirect: 'manual',
  });
  assert.equal(logout.status, 303);
  assert.equal(logout.headers.get('location'), '/control');
  assert.match(logout.headers.get('set-cookie'), /^chocoweb_session=;/);
});

test('durante una caída de Supabase se muestra Google y control conserva el formulario', async (t) => {
  const fixture = await fakeSupabase();
  t.after(fixture.close);
  const log = t.mock.method(console, 'error', () => {});
  let unavailable = true;
  const redirectUri = 'https://chocoweb-eta.vercel.app/jugador/google/retorno';
  const { base, get } = await boot(t, fixture, {
    fetcher: (url, options) => unavailable
      ? Response.json({ code: 'PGRST205', message: 'detalle privado' }, { status: 404 })
      : fetch(url, options),
    playerOAuth: { clientId: 'pruebas', clientSecret: 'pruebas', redirectUri },
  });
  const page = await (await get('/jugador')).text();
  assert.match(page, /<section id="login" class="player-section">/);
  assert.match(page, /href="\/jugador\/google"[\s\S]*<span>Iniciar sesión con Google<\/span>\s*<\/a>\s*<p[^>]+>Entra con tu correo institucional\./);
  const state = await get('/jugador/estado');
  assert.equal(state.status, 200);
  assert.deepEqual(await state.json(), { authenticated: false, google: true, unavailable: true });
  const google = await fetch(base + '/jugador/google', { redirect: 'manual' });
  assert.equal(new URL(google.headers.get('location')).searchParams.get('redirect_uri'), redirectUri);

  const session = PLAYER_COOKIE + '=' + createPlayerAuth({ secret }).issue({ sub: 'prueba', email: 'prueba@unitru.edu.pe' });
  assert.match(await (await get('/jugador', session)).text(), /<section id="login" hidden/);
  assert.equal((await get('/jugador/estado', session)).status, 503);
  assert.equal((await get('/healthz')).status, 503);
  const enter = () => fetch(base + '/control/login', {
    method: 'POST', body: new URLSearchParams({ password: 'control-pruebas' }), redirect: 'manual',
  });
  const blocked = await enter();
  assert.equal(blocked.status, 303);
  assert.equal(blocked.headers.get('location'), '/control?e=servicio');
  assert.equal(blocked.headers.get('set-cookie'), null);
  assert.match(log.mock.calls.at(-1).arguments[1], /404 \(PGRST205\) en POST \/rest\/v1\/rpc\/chocoweb_login_hit/);
  assert.doesNotMatch(log.mock.calls.at(-1).arguments[1], /detalle privado/);

  unavailable = false;
  assert.equal((await get('/healthz')).status, 200);
  assert.match((await enter()).headers.get('set-cookie'), /^chocoweb_session=/);
});

test('dos operaciones concurrentes de jugador y control no se pisan', async (t) => {
  const start = fixtureStore();
  start.apply('draw.game', { gameId: 2 });
  start.apply('draw.players');
  start.apply('draw.confirm');
  start.apply('bets.open', { kind: 'game' });
  const fixture = await fakeSupabase({ data: start.state, delayWrites: true });
  t.after(fixture.close);
  const a = await boot(t, fixture);
  const b = await boot(t, fixture);
  const identity = { sub: 'google-test', email: 'prueba@unitru.edu.pe' };
  const player = PLAYER_COOKIE + '=' + createPlayerAuth({ secret }).issue(identity);
  const enrollment = await a.command('participants.import', { text: 'Ana Ramos, prueba@unitru.edu.pe' });
  assert.equal(enrollment.status, 200);
  const [market] = start.state.markets;
  const { points } = await (await b.get('/jugador/estado', player)).json();
  assert.equal(points, 1000);
  const [command, bet] = await Promise.all([
    a.command('scene.set', { scene: 'itinerario' }),
    b.post('/jugador/apuesta', { marketId: market.id, optionId: market.options[0].id, stake: 70 }, player),
  ]);
  assert.equal(command.status, 200);
  assert.equal(bet.status, 200);
  assert.ok(fixture.conflicts > 0);
  assert.equal(fixture.row.data.scene, 'itinerario');
  const balance = await (await a.get('/jugador/estado?vista=apuestas', player)).json();
  assert.equal(balance.points, 930);
  assert.equal(balance.markets[0].ticket.stake, 70);
  const publicState = await (await b.get('/estado/pantalla')).json();
  assert.equal(publicState.state.participants.at(-1).email, undefined);
});

test('Storage acepta una foto con URL firmada y solo la publica al proyectarla', async (t) => {
  const fixture = await fakeSupabase();
  t.after(fixture.close);
  const { get, post, command, cookie } = await boot(t, fixture);
  await get('/healthz');
  const prize = fixture.row.data.prizes[0];
  const path = '/control/premios/' + prize.id + '/foto/winner';
  assert.equal((await post(path + '/preparar', { type: 'image/png', size: png.length })).status, 401);
  assert.equal((await post(path + '/preparar', { type: 'image/png', size: 8388609 }, cookie)).status, 400);
  const signed = await (await post(path + '/preparar', { type: 'image/png', size: png.length }, cookie)).json();
  const sent = await fetch(signed.url, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: png });
  assert.equal(sent.status, 200);
  const confirm = await post(path + '/confirmar', { key: signed.key }, cookie);
  assert.equal(confirm.status, 200);
  const img = '/premios/imagen/' + signed.key;
  assert.equal((await get(img)).status, 404);
  await command('prizes.select', { id: prize.id });
  const photo = await get(img);
  assert.equal(photo.headers.get('Content-Type'), 'image/png');
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), png);
});

test('la importación conserva el catálogo, los resultados y sus fotos sin reemplazar un evento', async (t) => {
  const fixture = await fakeSupabase();
  t.after(fixture.close);
  const dir = await mkdtemp(join(tmpdir(), 'chocoweb-importar-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const source = join(dir, 'state.json');
  const data = fixtureStore().state;
  data.participants = [];
  const photo = 'a'.repeat(64) + '.png';
  data.prizes[0].winnerImage = photo;
  await mkdir(join(dir, 'premios-img'));
  await writeFile(join(dir, 'premios-img', photo), png);
  await writeFile(source, JSON.stringify(data));
  const run = () => promisify(execFile)(process.execPath, ['scripts/supabase.js', 'importar', source], {
    env: { ...process.env, SUPABASE_URL: fixture.url, SUPABASE_SECRET_KEY: 'sb_secret_pruebas' },
  });
  assert.match((await run()).stdout, /0 participantes/);
  assert.deepEqual(fixture.row.data.games, data.games);
  assert.deepEqual(fixture.row.data.prizes, data.prizes);
  const storage = createSupabase({ url: fixture.url, key: 'sb_secret_pruebas' });
  assert.deepEqual(Buffer.from(await (await fetch(await storage.photoUrl(photo))).arrayBuffer()), png);
  await assert.rejects(run(), /Supabase ya tiene un evento/);
});
