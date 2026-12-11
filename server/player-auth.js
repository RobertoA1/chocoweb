import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from 'node:crypto';
import { normalizeEmail, UNITRU_DOMAIN, unitruEmail } from './bets.js';

const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const KEYS = 'https://www.googleapis.com/oauth2/v3/certs';
const LOGIN_MS = 10 * 60_000;
export const PLAYER_TTL = 12 * 3600_000;
export const PLAYER_COOKIE = 'chocoweb_player';
export const GOOGLE_FLOW_COOKIE = 'chocoweb_google_flow';
const random = () => randomBytes(32).toString('base64url');
const decode = (value) => JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));

// La dirección de retorno que se le manda a Google: `GOOGLE_REDIRECT_URI` si está, si no `/jugador/google/retorno` sobre
// `PUBLIC_URL`, y si tampoco, sobre `http://localhost:<puerto>`. Google la compara letra por letra con las registradas
// (esquema, host, puerto y ruta), así que `source` dice de dónde salió para poder corregirla.
export function googleRedirect(env, port) {
  const explicit = env.GOOGLE_REDIRECT_URI;
  if (explicit) return { uri: explicit, source: 'GOOGLE_REDIRECT_URI' };
  if (env.PUBLIC_URL) return { uri: new URL('/jugador/google/retorno', env.PUBLIC_URL).href, source: 'PUBLIC_URL' };
  return { uri: new URL('/jugador/google/retorno', `http://localhost:${port}`).href, source: 'localhost' };
}

export function createPlayerAuth({ secret, clientId, clientSecret, redirectUri, fetcher = fetch }) {
  const sign = (body) => createHmac('sha256', secret).update('jugador:').update(body).digest();
  const seal = (kind, value, ttl) => {
    const body = Buffer.from(JSON.stringify({ kind, value, exp: Date.now() + ttl })).toString('base64url');
    return body + '.' + sign(body).toString('base64url');
  };
  function read(cookie, kind) {
    if (!cookie) return null;
    const [body, signature, extra] = cookie.split('.');
    if (!signature || extra !== undefined) return null;
    const actual = Buffer.from(signature, 'base64url');
    const expected = sign(body);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const data = decode(body);
    return data.kind === kind && data.exp > Date.now() ? data.value : null;
  }

  let keys = [];
  let expires = 0;
  async function loadKey(kid) {
    if (Date.now() >= expires || !keys.some((key) => key.kid === kid)) {
      const response = await fetcher(KEYS, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('No se pudieron consultar las claves de Google.');
      keys = (await response.json()).keys;
      const age = Number(/max-age=(\d+)/i.exec(response.headers.get('cache-control') ?? '')?.[1] ?? 300);
      expires = Date.now() + age * 1000;
    }
    const jwk = keys.find((key) => key.kid === kid && key.kty === 'RSA' && key.use === 'sig');
    return jwk && createPublicKey({ key: jwk, format: 'jwk' });
  }

  const enabled = Boolean(clientId && clientSecret && redirectUri);
  return {
    enabled,
    begin() {
      const flow = { state: random(), verifier: random(), nonce: random() };
      const challenge = createHash('sha256').update(flow.verifier).digest('base64url');
      const url = new URL(AUTHORIZE);
      url.search = new URLSearchParams({
        client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'openid email',
        hd: UNITRU_DOMAIN, state: flow.state, nonce: flow.nonce, code_challenge: challenge, code_challenge_method: 'S256',
        prompt: 'select_account',
      });
      return { url: url.href, cookie: seal('flow', flow, LOGIN_MS), ttlMs: LOGIN_MS };
    },
    async finish(cookie, state, code) {
      const flow = read(cookie, 'flow');
      if (typeof code !== 'string' || !code || !flow || state !== flow.state) return null;
      const response = await fetcher(TOKEN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code', client_id: clientId, client_secret: clientSecret,
          redirect_uri: redirectUri, code, code_verifier: flow.verifier,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return null;
      const { id_token: token } = await response.json();
      if (typeof token !== 'string') return null;
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      const [header, payload, signature] = parts;
      const { alg, kid } = decode(header);
      if (alg !== 'RS256' || typeof kid !== 'string') return null;
      const key = await loadKey(kid);
      if (!key || !verify('sha256', Buffer.from(header + '.' + payload), key, Buffer.from(signature, 'base64url'))) return null;
      const claims = decode(payload);
      const now = Date.now() / 1000;
      if (!['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss) ||
          claims.aud !== clientId || (claims.azp && claims.azp !== clientId) || !claims.sub ||
          !Number.isFinite(claims.exp) || claims.exp <= now || claims.nonce !== flow.nonce) return null;
      const email = normalizeEmail(claims.email);
      return claims.hd === UNITRU_DOMAIN && claims.email_verified === true && unitruEmail(email) && typeof claims.sub === 'string'
        ? { sub: claims.sub, email } : null;
    },
    issue(identity) {
      return seal('session', identity, PLAYER_TTL);
    },
    session(cookie) {
      return read(cookie, 'session');
    },
  };
}

