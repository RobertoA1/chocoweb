import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const COOKIE = 'chocoweb_session';
const TTL_MS = 12 * 3600 * 1000;

export function createAuth({ password, secret }) {
  const key = createHash('sha256').update(`chocoweb:${secret ?? password}`).digest();
  const pwHash = createHash('sha256').update(password).digest();

  const mac = (body) => createHmac('sha256', key).update(body).digest('base64url');

  function checkPassword(candidate) {
    if (typeof candidate !== 'string' || candidate.length > 200) return false;
    const h = createHash('sha256').update(candidate).digest();
    return timingSafeEqual(h, pwHash);
  }

  function issue(now = Date.now()) {
    const body = `${now + TTL_MS}.${randomBytes(8).toString('base64url')}`;
    return `${body}.${mac(body)}`;
  }

  function verify(token, now = Date.now()) {
    if (typeof token !== 'string') return false;
    const i = token.lastIndexOf('.');
    if (i < 0) return false;
    const body = token.slice(0, i);
    const sig = Buffer.from(token.slice(i + 1));
    const good = Buffer.from(mac(body));
    if (sig.length !== good.length || !timingSafeEqual(sig, good)) return false;
    const exp = Number(body.split('.')[0]);
    return Number.isFinite(exp) && exp > now;
  }

  return { checkPassword, issue, verify, ttlMs: TTL_MS };
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k) out[k] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

// Límite de intentos de inicio de sesión: 8 cada 10 minutos por IP.
export function createLimiter({ max = 8, windowMs = 10 * 60 * 1000 } = {}) {
  const hits = new Map();
  return {
    take(ip, now = Date.now()) {
      const h = hits.get(ip);
      if (!h || h.reset <= now) {
        hits.set(ip, { n: 1, reset: now + windowMs });
        return { ok: true };
      }
      h.n += 1;
      return h.n > max ? { ok: false, retryMs: h.reset - now } : { ok: true };
    },
    clear(ip) {
      hits.delete(ip);
    },
  };
}
