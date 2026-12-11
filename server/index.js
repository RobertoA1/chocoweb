import { createServer } from 'node:http';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import express from 'express';
import { WebSocketServer } from 'ws';
import { Store, CmdError } from './store.js';
import { createCloudStore, MUSIC_BUCKET, PHOTO_TYPES, PHOTO_LIMIT, PHOTO_KEY } from './supabase.js';
import { COOKIE, createAuth, createLimiter, parseCookies } from './auth.js';
import { createPlayerAuth, GOOGLE_FLOW_COOKIE, googleRedirect, PLAYER_COOKIE, PLAYER_TTL } from './player-auth.js';
import { MUSIC_DIR, listTracks, trackHeader, uniqueTrackName, uploadTrackName } from './music.js';
import { SONG_SEEK_MAX, SONG_UPLOAD_LIMIT, SONG_UPLOAD_TYPES } from '../public/js/song.js';
import { PRIZE_MEDIA_FIELDS } from '../public/js/prize-display.js';
import { loadEnv } from './env.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');

export function createApp({ password, dataDir, secret, store: injected, trustProxy = false, playerOAuth = {}, supabase, musicDir = MUSIC_DIR } = {}) {
  const cloud = supabase ? createCloudStore(supabase) : null;
  if (cloud && !secret) throw new Error('Configura SESSION_SECRET para usar Supabase.');
  const store = cloud ? null : injected ?? new Store({ dir: dataDir, library: () => listTracks(musicDir) });
  const access = cloud?.access ?? (async (select) => ({ value: select(store) }));
  const auth = createAuth({ password, secret });
  const playerAuth = createPlayerAuth({ secret: secret || password, ...playerOAuth });
  const limiter = createLimiter();
  const prizeDir = !cloud && (dataDir || store.file) ? resolve(dataDir || dirname(store.file), 'premios-img') : null;

  const app = express();
  const page = (res, file, prepare) => {
    if (!cloud && !prepare) return res.sendFile(join(pub, file));
    let html = readFileSync(join(pub, file), 'utf8');
    if (cloud) html = html.replace('<html lang="es">', '<html lang="es" data-transporte="http">');
    return res.set('Cache-Control', 'no-store').type('html').send(prepare ? prepare(html) : html);
  };
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', true);

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy':
        `default-src 'self'; connect-src 'self' ws: wss:${supabase ? ' ' + supabase.origin : ''}; img-src 'self' data:${supabase ? ' ' + supabase.origin : ''}; media-src 'self' blob:${supabase ? ' ' + supabase.origin : ''}; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'`,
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
  app.get('/musica-fondo/lista.json', async (_req, res) => {
    const bundled = listTracks(musicDir, { hash: Boolean(cloud) });
    const uploaded = cloud ? (await access((active) => active.state.uploadedTracks ?? [])).value : [];
    const tracks = [...bundled, ...uploaded.map(({ key, ...track }) => track)].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    res.set('Cache-Control', 'no-cache').json({ tracks });
  });
  app.use('/musica-fondo', express.static(musicDir, { ...asset, acceptRanges: true }));
  if (cloud) {
    app.get('/musica-fondo/:name', async (req, res) => {
      const { name } = req.params;
      if (!/^[a-z0-9_]{1,120}\.(mp3|ogg|m4a|wav)$/i.test(name)) return res.sendStatus(404);
      const { value: track } = await access((active) => active.state.uploadedTracks?.find((entry) => entry.name === name));
      const url = track && await supabase.photoUrl(track.key, MUSIC_BUCKET, 3600);
      if (!url) return res.sendStatus(404);
      return res.set('Cache-Control', 'no-store').redirect(url);
    });
  }

  app.get('/', (req, res) => res.redirect('/pantalla'));
  app.get('/pantalla', (req, res) => page(res, 'pantalla.html'));
  app.get('/healthz', async (_req, res) => {
    const { value: rev } = await access((active) => active.state.rev);
    res.set('Cache-Control', 'no-store').json({ ok: true, rev });
  });

  const playerCookie = (req) => ({ httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/jugador' });
  const identityFor = (req) => playerAuth.session(parseCookies(req.headers.cookie)[PLAYER_COOKIE]);
  const sameSitePost = (req, res, next) => {
    if (req.get('origin') !== `${req.protocol}://${req.get('host')}`) return res.status(403).json({ error: 'Origen no válido.' });
    next();
  };

  const musicUpload = '/control/musica/subir';
  const audioBody = express.raw({ type: Object.values(SONG_UPLOAD_TYPES), limit: SONG_UPLOAD_LIMIT });
  if (cloud) {
    const signTrack = (nonce, name, size) => createHmac('sha256', secret).update(`audio:${nonce}:${name}:${size}`).digest('hex').slice(0, 32);
    app.post(musicUpload + '/preparar', requireAuth, sameSitePost, express.json({ limit: '2kb' }), async (req, res) => {
      const { name, size, extension } = checkTrackUpload(req.body);
      const nonce = randomBytes(16).toString('hex');
      const key = nonce + signTrack(nonce, name, size) + '.' + extension;
      return res.json({ key, url: await supabase.uploadUrl(key, MUSIC_BUCKET), type: SONG_UPLOAD_TYPES[extension] });
    });
    app.post(musicUpload + '/confirmar', requireAuth, sameSitePost, express.json({ limit: '2kb' }), async (req, res) => {
      const { name, size, extension } = checkTrackUpload(req.body);
      const { key, duration } = req.body;
      if (typeof key !== 'string' || !/^[a-f0-9]{64}\.(mp3|ogg|m4a|wav)$/.test(key) || !key.endsWith('.' + extension)) {
        throw new CmdError('Archivo de audio no válido.');
      }
      if (!timingSafeEqual(Buffer.from(signTrack(key.slice(0, 32), name, size)), Buffer.from(key.slice(32, 64)))) {
        throw new CmdError('La subida no corresponde a este archivo.');
      }
      const uploaded = await supabase.download(key, 'bytes=0-31', MUSIC_BUCKET);
      if (!uploaded) throw new CmdError('No se encontró el archivo subido.');
      const actualSize = Number(uploaded.headers.get('content-range')?.split('/').at(-1)
        ?? (uploaded.status === 200 ? uploaded.headers.get('content-length') : NaN));
      const header = [];
      let read = 0;
      for await (const chunk of uploaded.body ?? []) {
        const part = chunk.subarray(0, 32 - read);
        header.push(part);
        read += part.length;
        if (read >= 32) break;
      }
      if (actualSize !== size || !trackHeader(Buffer.concat(header), extension)) {
        throw new CmdError('El archivo subido no es un audio válido.');
      }
      const length = Number.isFinite(duration) && duration > 0 && duration <= SONG_SEEK_MAX ? duration : null;
      const { value } = await access((active) => active.addUploadedTrack({ name, bytes: size, duration: length, key }), { write: true });
      return res.json({ name: value.name });
    });
  } else {
    app.post(musicUpload, requireAuth, sameSitePost, audioBody, (req, res) => {
      const { name, extension } = checkTrackUpload({ name: req.query.nombre, size: req.body?.length });
      if (!Buffer.isBuffer(req.body) || !trackHeader(req.body, extension)) throw new CmdError('El archivo subido no es un audio válido.');
      const saved = uniqueTrackName(name, listTracks(musicDir));
      mkdirSync(musicDir, { recursive: true });
      writeFileSync(join(musicDir, saved), req.body, { flag: 'wx' });
      return res.status(201).json({ name: saved });
    });
  }
  app.use('/jugador', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.get(['/jugador', '/jugador/apuestas', '/jugador/trivia'], (req, res) => page(res, 'jugador.html', (html) => {
    if (!playerAuth.enabled) html = html.replace('id="google" href="/jugador/google"', 'id="google" role="link" aria-disabled="true"');
    if (identityFor(req)) {
      return html.replace('<section id="login"', '<section id="login" hidden')
        .replace('id="logout" hidden', 'id="logout"')
        .replace('role="status"></p>', 'role="status">Consultando tu perfil…</p>');
    }
    if (!playerAuth.enabled) {
      return html.replace('role="status"></p>', 'role="status" data-error>El acceso con Google todavía está por configurar.</p>');
    }
    return html;
  }));
  app.get('/jugador/google', (req, res) => {
    if (!playerAuth.enabled) return res.redirect('/jugador?e=config');
    const flow = playerAuth.begin();
    res.cookie(GOOGLE_FLOW_COOKIE, flow.cookie, { ...playerCookie(req), maxAge: flow.ttlMs });
    return res.redirect(flow.url);
  });
  app.get('/jugador/google/retorno', async (req, res) => {
    const flow = parseCookies(req.headers.cookie)[GOOGLE_FLOW_COOKIE];
    res.clearCookie(GOOGLE_FLOW_COOKIE, playerCookie(req));
    if (!playerAuth.enabled) return res.redirect('/jugador?e=config');
    if (req.query.error) return res.redirect('/jugador?e=sesion');
    try {
      const identity = await playerAuth.finish(flow, req.query.state, req.query.code);
      if (!identity) return res.redirect('/jugador?e=correo');
      res.cookie(PLAYER_COOKIE, playerAuth.issue(identity), { ...playerCookie(req), maxAge: PLAYER_TTL });
      return res.redirect('/jugador');
    } catch {
      return res.redirect('/jugador?e=sesion');
    }
  });

  app.get('/jugador/estado', async (req, res) => {
    const identity = identityFor(req);
    const knownVersion = readVersion(req.query.version);
    const select = (active, register = false) => {
      const { noel, theme, nightFrom, nightTo } = active.state.settings;
      const look = { noel, theme, nightFrom, nightTo, tz: active.state.event.tz, now: Date.now() };
      if (!identity?.sub) return { authenticated: false, google: playerAuth.enabled, look };
      const person = register ? active.registerInstitutionalPlayer(identity) : active.institutionalPlayer(identity);
      if (!register && (!person?.googleSub || (person.nameFromEmail && identity.name))) return null;
      const player = active.playerView(person.id);
      if (req.query.vista === 'apuestas' || req.query.vista === 'trivia') return { authenticated: true, ...player, look };
      return {
        authenticated: true, name: player.name, points: player.points, look,
        hasBets: player.markets.some((market) => market.status === 'open' || market.status === 'locked'),
        triviaPhase: active.state.trivia?.phase ?? 'idle',
      };
    };
    let reading = await access(select, { knownVersion: identity?.sub ? knownVersion : undefined }).catch((error) => {
      if (!cloud || identity) throw error;
      console.error('[chocoweb]', error.message);
      return { value: { authenticated: false, google: playerAuth.enabled, unavailable: true } };
    });
    if (reading && reading.value === null) {
      reading = await access((active) => select(active, true), { write: true });
    }
    if (!reading) return res.set('X-Chocoweb-Time', String(Date.now())).sendStatus(204);
    if (reading.version !== undefined) res.set('X-Chocoweb-Version', String(reading.version));
    return res.json(reading.value);
  });
  app.post('/jugador/apuesta', sameSitePost, express.json({ limit: '2kb' }), async (req, res) => {
    const identity = identityFor(req);
    const { value } = await access((active) => {
      const person = active.institutionalPlayer(identity);
      return person ? active.placeBet(person.id, req.body) : null;
    }, { write: Boolean(identity?.sub) });
    if (!value) return res.status(401).json({ error: 'Vuelve a iniciar sesión con Google.' });
    return res.json(value);
  });
  app.post('/jugador/trivia', sameSitePost, express.json({ limit: '2kb' }), async (req, res) => {
    const identity = identityFor(req);
    const { value } = await access((active) => {
      const person = findPlayer(active, identity);
      return person ? active.answerTrivia(person.id, req.body) : null;
    }, { write: Boolean(identity?.sub) });
    if (!value) return res.status(401).json({ error: 'Vuelve a iniciar sesión con Google.' });
    return res.json(value);
  });
  app.post('/jugador/salir', sameSitePost, (req, res) => {
    res.clearCookie(PLAYER_COOKIE, playerCookie(req));
    res.redirect(303, '/jugador');
  });

  if (cloud) {
    const fingerprint = (ip) => createHmac('sha256', secret).update(ip ?? 'sin-ip').digest('hex');
    const ticket = (id, position, nonce, extension) => createHmac('sha256', secret)
      .update(`foto:${id}:${position}:${nonce}:${extension}`).digest('hex').slice(0, 32);

    const snapshot = (role) => async (req, res) => {
      res.set({ 'Cache-Control': 'no-store', 'X-Chocoweb-Time': String(Date.now()) });
      const { cliente, preview } = req.query;
      if (typeof cliente === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(cliente) && preview !== '1') {
        const presence = await supabase.heartbeat(cliente, role);
        res.set('X-Chocoweb-Pantallas', String(presence.screens));
        res.set('X-Chocoweb-Controles', String(presence.controls));
      }
      const reading = await access((active) => active.view({ control: role === 'control' }), { knownVersion: readVersion(req.query.version) });
      const t = Date.now();
      res.set('X-Chocoweb-Time', String(t));
      return reading ? res.json({ type: 'state', t, version: reading.version, state: reading.value }) : res.sendStatus(204);
    };
    app.get('/estado/pantalla', snapshot('screen'));
    app.get('/control/estado', requireAuth, snapshot('control'));
    app.post('/control/comando', requireAuth, sameSitePost, express.json({ limit: '512kb' }), async (req, res) => {
      const { name, payload } = req.body ?? {};
      if (typeof name !== 'string' || name === 'prizes.photo') throw new CmdError('Comando no válido.');
      const { value: result } = await access((active) => active.apply(name, payload), { write: true });
      res.json({ ok: true, ...(result ? { result } : {}) });
    });

    const photoRoute = '/control/premios/:id/foto/:position';
    app.post(photoRoute + '/preparar', requireAuth, sameSitePost, express.json({ limit: '2kb' }), async (req, res) => {
      const id = Number(req.params.id);
      const { position } = req.params;
      const { type, size } = req.body ?? {};
      checkPhotoPosition(position);
      const extension = prizeMediaType(position, type) ? PHOTO_TYPES[type] : null;
      if (!extension || !Number.isInteger(size) || size < 16 || size > PHOTO_LIMIT) throw new CmdError('Usa una foto o un sticker en uno de los formatos indicados, hasta 8 MB.');
      const { value: exists } = await access((active) => active.state.prizes.some((prize) => prize.id === id));
      if (!exists) throw new CmdError('Categoría no encontrada.');
      const nonce = randomBytes(16).toString('hex');
      const key = nonce + ticket(id, position, nonce, extension) + '.' + extension;
      return res.json({ key, url: await supabase.uploadUrl(key) });
    });
    app.post(photoRoute + '/confirmar', requireAuth, sameSitePost, express.json({ limit: '2kb' }), async (req, res) => {
      const id = Number(req.params.id);
      const { position } = req.params;
      const { key } = req.body ?? {};
      checkPhotoPosition(position);
      if (typeof key !== 'string' || !PHOTO_KEY.test(key)) throw new CmdError('Imagen no válida.');
      const [hex, extension] = key.split('.');
      const signature = ticket(id, position, hex.slice(0, 32), extension);
      if (!timingSafeEqual(Buffer.from(signature), Buffer.from(hex.slice(32)))) throw new CmdError('Imagen no válida para este puesto.');
      const uploaded = await supabase.download(key, 'bytes=0-31');
      const format = uploaded && photoFormat(Buffer.from(await uploaded.arrayBuffer()));
      if (!format || format.extension !== extension || !prizeMediaType(position, format.type)) {
        throw new CmdError('El archivo subido no es una imagen válida.');
      }
      await access((active) => active.apply('prizes.photo', { id, position, key }), { write: true });
      return res.json({ key });
    });
    app.get('/premios/imagen/:key', async (req, res) => {
      const { key } = req.params;
      if (!PHOTO_KEY.test(key)) return res.sendStatus(404);
      const { value: readable } = await access((active) => isAuthed(req)
        ? active.state.prizes.some((prize) => Object.values(PRIZE_MEDIA_FIELDS).some((field) => prize[field] === key))
        : active.view().prizes.some(({ display }) => {
          const url = '/premios/imagen/' + key;
          const includes = (media) => media.image === url || media.sticker === url;
          return display && (includes(display) || display.contenders?.some(includes));
        }));
      if (!readable) return res.sendStatus(404);
      const url = await supabase.photoUrl(key);
      if (!url) return res.sendStatus(404);
      return res.set('Cache-Control', 'no-store').redirect(url);
    });
    limiter.take = async (ip) => ({ ok: await supabase.loginHit(fingerprint(ip)) });
    limiter.clear = (ip) => supabase.loginHit(fingerprint(ip), true);
  }

  if (prizeDir) {
    app.get('/premios/imagen/:key', (req, res) => {
      if (!PHOTO_KEY.test(req.params.key)) return res.sendStatus(404);
      res.sendFile(join(prizeDir, req.params.key), { maxAge: '7d', immutable: true });
    });
  }
  const photoBody = express.raw({ type: Object.keys(PHOTO_TYPES), limit: PHOTO_LIMIT });
  app.post('/control/premios/:id/foto/:position', requireAuth, sameSitePost, (req, res, next) => {
    photoBody(req, res, (error) => {
      if (error?.status === 413) return res.status(413).json({ error: 'La imagen supera 8 MB.' });
      next(error);
    });
  }, (req, res) => {
    if (!prizeDir) return res.status(503).json({ error: 'El servidor necesita una carpeta de datos para guardar fotos.' });
    const id = Number(req.params.id);
    const { position } = req.params;
    if (!store.state.prizes.some((prize) => prize.id === id)) return res.status(404).json({ error: 'Categoría no encontrada.' });
    checkPhotoPosition(position);
    const bytes = req.body;
    const mimetype = req.is(Object.keys(PHOTO_TYPES));
    const format = photoFormat(bytes);
    if (!format || format.type !== mimetype || !prizeMediaType(position, mimetype)) {
      return res.status(415).json({ error: 'Elige una imagen en uno de los formatos indicados.' });
    }
    const key = createHash('sha256').update(bytes).digest('hex') + '.' + format.extension;
    mkdirSync(prizeDir, { recursive: true });
    try {
      writeFileSync(join(prizeDir, key), bytes, { flag: 'wx' });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    store.apply('prizes.photo', { id, position, key });
    return res.json({ key });
  });

  app.get('/control', (req, res) => {
    res.set('Cache-Control', 'no-store');
    page(res, isAuthed(req) ? 'control.html' : 'login.html');
  });

  app.post('/control/login', express.urlencoded({ extended: false, limit: '2kb' }), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const gate = await limiter.take(req.ip);
      if (!gate.ok) return res.redirect(303, '/control?e=limite');
      if (!auth.checkPassword(req.body?.password)) return res.redirect(303, '/control?e=clave');
      await limiter.clear(req.ip);
    } catch (error) {
      console.error('[chocoweb]', error.message);
      return res.redirect(303, '/control?e=servicio');
    }
    res.cookie(COOKIE, auth.issue(), {
      httpOnly: true,
      sameSite: 'lax',
      secure: req.secure,
      maxAge: auth.ttlMs,
      path: '/',
    });
    res.redirect(303, '/control');
  });

  app.post('/control/logout', (req, res) => {
    res.clearCookie(COOKIE, { path: '/' });
    res.redirect(303, '/control');
  });

  app.use((req, res) => res.status(404).type('text').send('No encontrado'));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof CmdError) return res.status(400).json({ error: error.message });
    if (error.status && error.status < 500) return res.status(error.status).json({ error: 'Solicitud no válida.' });
    console.error('[chocoweb]', error.message);
    return res.status(503).json({ error: 'El servidor no está disponible. Vuelve a intentar.' });
  });
  return { app, store, auth, isAuthed };
}

function checkTrackUpload({ name: filename, size } = {}) {
  const name = uploadTrackName(filename);
  if (!name || !Number.isInteger(size) || size < 16 || size > SONG_UPLOAD_LIMIT) {
    throw new CmdError('Elige un archivo MP3, OGG, M4A o WAV de hasta 50 MB.');
  }
  return { name, size, extension: name.split('.').at(-1) };
}

function readVersion(value) {
  if (typeof value !== 'string' || !/^\d{1,15}$/.test(value)) return undefined;
  return Number(value);
}

function checkPhotoPosition(position) {
  if (!Object.hasOwn(PRIZE_MEDIA_FIELDS, position)) throw new CmdError('Puesto no válido.');
}

function prizeMediaType(position, type) {
  return Object.hasOwn(PHOTO_TYPES, type) && (position.endsWith('Sticker') ? type !== 'image/jpeg' : type !== 'image/gif');
}

function photoFormat(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 16) return null;
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' && bytes.toString('ascii', 12, 16) === 'IHDR') {
    return { type: 'image/png', extension: 'png' };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { type: 'image/jpeg', extension: 'jpg' };
  }
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    return { type: 'image/webp', extension: 'webp' };
  }
  if (['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) return { type: 'image/gif', extension: 'gif' };
  return null;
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
        const result = store.apply(msg.name, msg.payload);
        send(ws, { type: 'ack', id: msg.id, ok: true, ...(result ? { result } : {}) });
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
  const google = googleRedirect(process.env, port);
  const { app, store, isAuthed } = createApp({
    password,
    dataDir,
    secret: process.env.SESSION_SECRET,
    trustProxy: process.env.TRUST_PROXY === '1',
    playerOAuth: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      redirectUri: google.uri,
    },
  });
  const server = createServer(app);
  attachSockets(server, { store, isAuthed });
  server.listen(port, host, () => {
    console.log(`[chocoweb] pantalla  http://localhost:${port}/pantalla`);
    console.log(`[chocoweb] control   http://localhost:${port}/control`);
    if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
      console.log(`[chocoweb] Google    retorno ${google.uri} (de ${google.source}); debe estar tal cual en «URI de redireccionamiento autorizados»`);
      if (/tu-proyecto/u.test(google.uri)) console.warn('[chocoweb] Google: la dirección de retorno todavía es la de ejemplo. Corrige PUBLIC_URL o GOOGLE_REDIRECT_URI en .env.');
    }
  });
  const bye = () => {
    store.flush();
    process.exit(0);
  };
  process.on('SIGINT', bye);
  process.on('SIGTERM', bye);
  return { server, store };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const loaded = loadEnv();
  if (loaded.length) console.log(`[chocoweb] .env cargado: ${loaded.join(', ')}`); // solo los nombres, nunca los valores
  start();
}
