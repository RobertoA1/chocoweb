// Plantillas que escapan todo por defecto. Lo único que entra sin escapar es lo que sale de html``.

class Raw {
  constructor(s) {
    this.s = s;
  }
  toString() {
    return this.s;
  }
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

const part = (v) => {
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  if (v === null || v === undefined || v === false) return '';
  return esc(v);
};

export const html = (strings, ...vals) =>
  new Raw(strings.reduce((out, s, i) => out + s + (i < vals.length ? part(vals[i]) : ''), ''));

export const mount = (el, tpl) => {
  el.innerHTML = tpl.s;
};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const pad2 = (n) => String(Math.trunc(n)).padStart(2, '0');

const fmtCache = new Map();
function dtf(key, opts, tz) {
  const k = `${key}|${tz}`;
  if (!fmtCache.has(k)) {
    let f;
    try {
      f = new Intl.DateTimeFormat('es-PE', { ...opts, timeZone: tz });
    } catch {
      f = new Intl.DateTimeFormat('es-PE', opts);
    }
    fmtCache.set(k, f);
  }
  return fmtCache.get(k);
}

export function clockText(ms, tz) {
  return dtf('clock', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }, tz).format(ms);
}

export function startText(iso, tz) {
  if (!iso) return '';
  const t = Date.parse(iso);
  const time = dtf('hm', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, tz).format(t);
  const day = dtf('day', { weekday: 'long', day: 'numeric', month: 'long' }, tz).format(t);
  return `${time} · ${day}`;
}

// Parte una diferencia en milisegundos en días, horas, minutos y segundos.
export function split(ms) {
  const sign = ms < 0 ? -1 : 1;
  const total = Math.floor(Math.abs(ms) / 1000);
  return {
    sign,
    total,
    d: Math.floor(total / 86400),
    h: Math.floor((total % 86400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
  };
}

export const hex8 = (n) => '0x' + Math.max(0, n).toString(16).toUpperCase().padStart(8, '0');

// Nombre en dos líneas: el primer nombre arriba, el resto abajo.
export function nameParts(name) {
  const i = name.indexOf(' ');
  return i < 0 ? [name, ''] : [name.slice(0, i), name.slice(i + 1)];
}

// Devuelve el valor para <input type="datetime-local"> en la zona del navegador.
export function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
