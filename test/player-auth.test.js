import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createApp } from '../server/index.js';

test('Google solo inicia sesión en quien ya está en la lista y las apuestas usan su correo institucional', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const kid = 'prueba';
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid, use: 'sig' };
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const clientId = 'chocoweb-prueba';
  let claims;
  const fetcher = async (url, options = {}) => {
    if (url.endsWith('certs')) return Response.json({ keys: [jwk] });
    assert.ok(options.body.get('code_verifier'));
    const token = encode({ alg: 'RS256', kid }) + '.' + encode(claims);
    return Response.json({ id_token: token + '.' + sign('sha256', Buffer.from(token), privateKey).toString('base64url') });
  };
  const { app, store } = createApp({
    password: 'control-pruebas',
    playerOAuth: { clientId, clientSecret: 'cliente-pruebas', redirectUri: 'http://localhost/jugador/google/retorno', fetcher },
  });
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const get = (path, cookie) => fetch(base + path, { redirect: 'manual', headers: cookie ? { Cookie: cookie } : {} });
  try {
    const login = async (email, hd) => {
      const start = await get('/jugador/google');
      const flow = start.headers.get('set-cookie').split(';')[0];
      const url = new URL(start.headers.get('location'));
      assert.equal(url.searchParams.get('hd'), 'unitru.edu.pe');
      assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
      claims = {
        iss: 'https://accounts.google.com', aud: clientId, exp: Math.floor(Date.now() / 1000) + 500,
        sub: 'google-prueba', email, email_verified: true, hd, nonce: url.searchParams.get('nonce'),
      };
      return get('/jugador/google/retorno?code=prueba&state=' + url.searchParams.get('state'), flow);
    };
    assert.equal((await login('jugador@unitru.edu.pe', 'otro.edu.pe')).headers.get('location'), '/jugador?e=correo');
    const success = await login('jugador@unitru.edu.pe', 'unitru.edu.pe');
    const cookie = (response) => response.headers.getSetCookie().find((value) => value.startsWith('chocoweb_player=')).split(';')[0];
    const session = cookie(success);
    const post = (path, value, token = session) => fetch(base + path, {
      method: 'POST', redirect: 'manual',
      headers: { Cookie: token, Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify(value),
    });
    // Un correo que no está en la lista no entra: no hay registro de nombres.
    const unlisted = await (await get('/jugador/estado', session)).json();
    assert.deepEqual({ authenticated: unlisted.authenticated, unlisted: unlisted.unlisted, email: unlisted.email, points: unlisted.points }, {
      authenticated: true, unlisted: true, email: 'jugador@unitru.edu.pe', points: undefined,
    });
    assert.equal(store.state.participants.length, 0);
    assert.equal((await post('/jugador/nombre', { name: 'Lucía Pérez' })).status, 404);
    assert.equal((await post('/jugador/apuesta', { marketId: 1, optionId: 'p1', stake: 5 })).status, 401);
    // Con la lista cargada, el mismo inicio de sesión encuentra su perfil por el correo y trae sus puntos.
    store.apply('participants.import', { text: 'Lucía Pérez Díaz, Jugador@Unitru.edu.pe\nMario Campos, alguien@unitru.edu.pe' });
    const person = store.state.participants[0];
    person.points = 250;
    const balance0 = await (await get('/jugador/estado', session)).json();
    assert.deepEqual({ unlisted: balance0.unlisted, name: balance0.name, points: balance0.points }, { unlisted: undefined, name: 'Lucía Pérez Díaz', points: 1250 });
    assert.equal(store.state.participants.length, 2);
    assert.equal(store.view().participants[0].email, undefined);
    assert.equal(store.view().participants[0].googleSub, undefined);
    const loggedOut = await post('/jugador/salir', {});
    assert.equal(loggedOut.status, 303);
    assert.equal(loggedOut.headers.get('location'), '/jugador');
    assert.match(loggedOut.headers.get('set-cookie'), /^chocoweb_player=;/);
    assert.equal((await (await get('/jugador/estado')).json()).authenticated, false);
    const next = cookie(await login('jugador@unitru.edu.pe', 'unitru.edu.pe'));
    const balance = await (await get('/jugador/estado', next)).json();
    assert.equal(balance.unlisted, undefined);
    assert.equal(balance.points, 1250);
    assert.equal(balance.markets, undefined);
    assert.equal(balance.look.noel, true);
    assert.equal(store.state.participants.length, 2);

    const second = store.state.participants[1];
    store.apply('settings.set', { duels: false });
    store.apply('draw.prepare', { gameId: 5, players: 2 });
    store.apply('scene.set', { scene: 'sorteo' });
    store.apply('draw.players');
    store.apply('draw.confirm');
    store.apply('bets.open', { kind: 'game' });
    const [market] = store.state.markets;
    const response = await post('/jugador/apuesta', { marketId: market.id, optionId: market.options[0].id, stake: 75, participantId: second.id }, next);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).points, 1175);
    assert.equal(store.playerView(second.id).points, 1000);
    const wagers = await (await get('/jugador/estado?vista=apuestas', next)).json();
    assert.equal(wagers.markets[0].ticket.stake, 75);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

