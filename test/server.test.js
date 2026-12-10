import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import WebSocket from 'ws';
import { createApp, attachSockets } from '../server/index.js';
import { Store } from '../server/store.js';

async function boot() {
  const store = new Store({ rng: () => 0 });
  const { app, isAuthed } = createApp({ password: 'cacao-123', store });
  const server = createServer(app);
  const wss = attachSockets(server, { store, isAuthed });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const close = () => {
    for (const c of wss.clients) c.terminate();
    wss.close();
    server.close();
  };
  return { base, store, close };
}

async function login(base, password) {
  const res = await fetch(`${base}/control/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password }),
    redirect: 'manual',
  });
  return { res, cookie: res.headers.get('set-cookie')?.split(';')[0] };
}

function open(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers });
    const inbox = [];
    const waiters = [];
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      inbox.push(m);
      waiters.splice(0).forEach((w) => w());
    });
    ws.on('open', () =>
      resolve({
        ws,
        inbox,
        next: async (pred, ms = 2000) => {
          const end = Date.now() + ms;
          for (;;) {
            const i = inbox.findIndex(pred);
            if (i >= 0) return inbox.splice(i, 1)[0];
            if (Date.now() > end) throw new Error('timeout esperando mensaje');
            await new Promise((r) => {
              waiters.push(r);
              setTimeout(r, 50);
            });
          }
        },
      }),
    );
    ws.on('error', reject);
    ws.on('unexpected-response', (_, res) => reject(new Error(`HTTP ${res.statusCode}`)));
  });
}

test('/pantalla es pública y /control muestra el login sin sesión', async () => {
  const { base, close } = await boot();
  try {
    assert.equal((await fetch(`${base}/pantalla`)).status, 200);
    const control = await fetch(`${base}/control`);
    assert.equal(control.status, 200);
    assert.match(await control.text(), /name="password"/);
    assert.equal((await fetch(`${base}/control/assets/control.js`)).status, 401);
  } finally {
    close();
  }
});

test('la contraseña incorrecta no abre sesión y la correcta sí', async () => {
  const { base, close } = await boot();
  try {
    const bad = await login(base, 'otra');
    assert.equal(bad.res.status, 302);
    assert.match(bad.res.headers.get('location'), /e=clave/);
    assert.equal(bad.cookie, undefined);

    const ok = await login(base, 'cacao-123');
    assert.ok(ok.cookie?.startsWith('chocoweb_session='));
    assert.match(ok.res.headers.get('set-cookie'), /HttpOnly/);
    const page = await fetch(`${base}/control`, { headers: { cookie: ok.cookie } });
    assert.match(await page.text(), /control\.js/);
  } finally {
    close();
  }
});

test('demasiados intentos fallidos se bloquean', async () => {
  const { base, close } = await boot();
  try {
    let last;
    for (let i = 0; i < 10; i++) last = await login(base, 'x');
    assert.match(last.res.headers.get('location'), /e=limite/);
    const ok = await login(base, 'cacao-123');
    assert.match(ok.res.headers.get('location') ?? '', /limite/);
  } finally {
    close();
  }
});

test('el socket de control exige sesión; la pantalla no', async () => {
  const { base, close } = await boot();
  try {
    const ws = base.replace('http', 'ws');
    await assert.rejects(open(`${ws}/ws?role=control`), /401|socket hang up|Unexpected server response/);
    const screen = await open(`${ws}/ws?role=screen`);
    const first = await screen.next((m) => m.type === 'state');
    assert.equal(first.state.log, undefined);
    screen.ws.close();
  } finally {
    close();
  }
});

test('lo que hace /control llega a /pantalla en vivo', async () => {
  const { base, close } = await boot();
  try {
    const { cookie } = await login(base, 'cacao-123');
    const ws = base.replace('http', 'ws');
    const screen = await open(`${ws}/ws?role=screen`);
    const control = await open(`${ws}/ws?role=control`, { cookie, origin: base });
    await screen.next((m) => m.type === 'state');

    control.ws.send(JSON.stringify({ type: 'cmd', id: 1, name: 'scene.set', payload: { scene: 'leaderboard' } }));
    const ack = await control.next((m) => m.type === 'ack' && m.id === 1);
    assert.equal(ack.ok, true);
    const seen = await screen.next((m) => m.type === 'state' && m.state.scene === 'leaderboard');
    assert.equal(seen.state.scene, 'leaderboard');

    control.ws.send(JSON.stringify({ type: 'cmd', id: 2, name: 'draw.game', payload: { gameId: 1 } }));
    await control.next((m) => m.type === 'ack' && m.id === 2 && m.ok);
    const draw = await screen.next((m) => m.type === 'state' && m.state.draw?.phase === 'game');
    assert.equal(draw.state.scene, 'sorteo');
    assert.equal(draw.state.draw.game.name, 'Mecanografía a contrarreloj');

    control.ws.send(JSON.stringify({ type: 'cmd', id: 3, name: 'draw.winner', payload: { type: 'player', participantId: 1 } }));
    const bad = await control.next((m) => m.type === 'ack' && m.id === 3);
    assert.equal(bad.ok, false);
    assert.match(bad.error, /jugadores/);
  } finally {
    close();
  }
});

test('un socket de pantalla no puede mandar comandos', async () => {
  const { base, store, close } = await boot();
  try {
    const screen = await open(`${base.replace('http', 'ws')}/ws?role=screen`);
    screen.ws.send(JSON.stringify({ type: 'cmd', id: 1, name: 'scene.set', payload: { scene: 'premios' } }));
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(store.state.scene, 'contador');
  } finally {
    close();
  }
});

test('un origen ajeno no puede abrir el control aunque tenga la cookie', async () => {
  const { base, close } = await boot();
  try {
    const { cookie } = await login(base, 'cacao-123');
    await assert.rejects(
      open(`${base.replace('http', 'ws')}/ws?role=control`, { cookie, origin: 'https://sitio-malo.example' }),
      /401|Unexpected server response|socket hang up/,
    );
  } finally {
    close();
  }
});
