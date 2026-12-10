import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import express from 'express';
import { WebSocketServer } from 'ws';
import { Store, CmdError } from './store.js';
import { COOKIE, createAuth, createLimiter, parseCookies } from './auth.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');

export function createApp({ password, dataDir, secret, store: injected, trustProxy = false } = {}) {
  const store = injected ?? new Store({ dir: dataDir });
  const auth = createAuth({ password, secret });
  const limiter = createLimiter();

  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', true);

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy':
        "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'",
    });
    next();
  });

  const isAuthed = (req) => auth.verify(parseCookies(req.headers.cookie)[COOKIE]);
  const requireAuth = (req, res, next) => (isAuthed(req) ? next() : res.status(401).send('No autorizado'));

  const asset = { maxAge: 0, etag: true, index: false };
  app.use('/css', express.static(join(pub, 'css'), asset));
  app.use('/js', express.static(join(pub, 'js'), asset));
  app.use('/fonts', express.static(join(pub, 'fonts'), { ...asset, maxAge: '7d' }));
  app.use('/control/assets', requireAuth, express.static(join(pub, 'control', 'assets'), asset));

  app.get('/', (req, res) => res.redirect('/pantalla'));
  app.get('/pantalla', (req, res) => res.sendFile(join(pub, 'pantalla.html')));
  app.get('/healthz', (req, res) => res.json({ ok: true, rev: store.state.rev }));

  app.get('/control', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(join(pub, isAuthed(req) ? 'control.html' : 'login.html'));
  });

  app.post('/control/login', express.urlencoded({ extended: false, limit: '2kb' }), (req, res) => {
    const gate = limiter.take(req.ip);
    if (!gate.ok) return res.redirect('/control?e=limite');
    if (!auth.checkPassword(req.body?.password)) return res.redirect('/control?e=clave');
    limiter.clear(req.ip);
    res.cookie(COOKIE, auth.issue(), {
      httpOnly: true,
      sameSite: 'lax',
      secure: req.secure,
      maxAge: auth.ttlMs,
      path: '/',
    });
    res.redirect('/control');
  });

  app.post('/control/logout', (req, res) => {
    res.clearCookie(COOKIE, { path: '/' });
    res.redirect('/control');
  });

  app.use((req, res) => res.status(404).type('text').send('No encontrado'));
  return { app, store, auth, isAuthed };
}

export function attachSockets(server, { store, isAuthed }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });
  const presence = () => {
    let screens = 0;
    let controls = 0;
    for (const c of wss.clients) {
      if (c.readyState !== 1) continue;
      if (c.role === 'control') controls++;
      else if (!c.preview) screens++;
    }
    return { screens, controls };
  };
  const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
  const snapshot = (ws) => ({
    type: 'state',
    t: Date.now(),
    state: store.view({ control: ws.role === 'control' }),
    presence: presence(),
  });
  const broadcast = () => {
    for (const c of wss.clients) send(c, snapshot(c));
  };
  store.on('change', broadcast);

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname !== '/ws') return socket.destroy();
    const role = url.searchParams.get('role') === 'control' ? 'control' : 'screen';
    if (role === 'control') {
      // Un sitio ajeno no puede abrir el control con tu cookie.
      const origin = req.headers.origin;
      const sameOrigin = !origin || new URL(origin).host === req.headers.host;
      if (!sameOrigin || !isAuthed(req)) {
        socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
        return socket.destroy();
      }
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.role = role;
      ws.preview = url.searchParams.get('preview') === '1';
      ws.alive = true;
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    send(ws, snapshot(ws));
    broadcast(); // actualiza el conteo de pantallas conectadas
    ws.on('pong', () => (ws.alive = true));
    ws.on('close', () => setImmediate(broadcast));
    ws.on('message', (data) => {
      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (msg?.type !== 'cmd' || ws.role !== 'control') return;
      try {
        store.apply(msg.name, msg.payload);
        send(ws, { type: 'ack', id: msg.id, ok: true });
      } catch (err) {
        if (!(err instanceof CmdError)) console.error('[chocoweb]', err);
        send(ws, {
          type: 'ack',
          id: msg.id,
          ok: false,
          error: err instanceof CmdError ? err.message : 'Error interno del servidor.',
        });
      }
    });
  });

  const beat = setInterval(() => {
    for (const c of wss.clients) {
      if (!c.alive) {
        c.terminate();
        continue;
      }
      c.alive = false;
      c.ping();
    }
  }, 25000);
  wss.on('close', () => clearInterval(beat));
  return wss;
}

export function start({ port = Number(process.env.PORT) || 3000, host = process.env.HOST || '0.0.0.0' } = {}) {
  let password = process.env.CONTROL_PASSWORD;
  if (!password) {
    password = randomBytes(6).toString('base64url');
    console.warn('[chocoweb] CONTROL_PASSWORD no está definida.');
    console.warn(`[chocoweb] Contraseña temporal para /control (cambia en cada arranque): ${password}`);
  }
  const dataDir = process.env.DATA_DIR || join(root, 'data');
  const { app, store, isAuthed } = createApp({
    password,
    dataDir,
    secret: process.env.SESSION_SECRET,
    trustProxy: process.env.TRUST_PROXY === '1',
  });
  const server = createServer(app);
  attachSockets(server, { store, isAuthed });
  server.listen(port, host, () => {
    console.log(`[chocoweb] pantalla  http://localhost:${port}/pantalla`);
    console.log(`[chocoweb] control   http://localhost:${port}/control`);
  });
  const bye = () => {
    store.flush();
    process.exit(0);
  };
  process.on('SIGINT', bye);
  process.on('SIGTERM', bye);
  return { server, store };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) start();
