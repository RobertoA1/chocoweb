// Colores de /pantalla en Navidad: verde pino oscuro de tarde, azul oscuro de noche.
// Datos y cuentas puras (sin DOM) para poder probarlas con node:test.
//
// Por qué oscuros: la proyección compite con la luz de media tarde y un tono claro se lava hasta
// quedar gris. Por qué cambia: al caer la noche el proyector manda y un verde casi negro se pierde;
// el azul es más claro y más saturado, y se lee bien en una sala a oscuras.

// Cada color es [claridad %, croma, matiz°] en OKLCH, igual que los tokens de base.css.
export const TARDE = {
  ground: [23, 0.054, 158],
  raise: [28, 0.062, 156],
  'raise-2': [33, 0.066, 155],
  line: [41, 0.072, 154],
  'line-strong': [58, 0.088, 152],
  'ink-2': [90, 0.02, 150],
  'ink-3': [80, 0.03, 150],
  'on-cursor-2': [36, 0.045, 155],
};

export const NOCHE = {
  ground: [26, 0.1, 262],
  raise: [31, 0.105, 262],
  'raise-2': [36, 0.11, 262],
  line: [46, 0.12, 262],
  'line-strong': [64, 0.125, 260],
  'ink-2': [91, 0.025, 255],
  'ink-3': [82, 0.04, 255],
  'on-cursor-2': [36, 0.07, 262],
};

// Los tokens de CSS que se reemplazan. `--on-cursor` es el fondo mismo (texto de la fila invertida).
export const TOKENS = Object.keys(TARDE);

// Antes de esta hora (minutos desde las 00:00) todavía es de noche; de ahí a `from` es de día.
export const DAWN = 5 * 60;
export const THEMES = ['auto', 'tarde', 'noche'];
export const DEFAULT_FROM = '17:30';
export const DEFAULT_TO = '19:30';

const RAD = Math.PI / 180;

// ---------- hora ----------

// "17:30" → 1050. Devuelve null si no es una hora válida.
export function toMinutes(hhmm) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm ?? ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

// Cuánto de la noche ya llegó, de 0 (tarde) a 1 (noche cerrada).
// Sube en línea recta entre `from` y `to`; pasada la medianoche sigue siendo noche hasta el amanecer (DAWN).
export function nightProgress(minute, from, to) {
  if (!(to > from)) return minute >= from ? 1 : 0;
  if (minute >= to) return 1;
  if (minute >= from) return (minute - from) / (to - from);
  return minute < DAWN ? 1 : 0;
}

// Minutos desde las 00:00 en la zona del evento (la misma del reloj de la pantalla).
export function minuteOfDay(ms, tz) {
  let parts;
  try {
    parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz }).formatToParts(ms);
  } catch {
    parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms);
  }
  const get = (type) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

// ---------- color ----------

const toLab = ([L, C, h]) => [L / 100, C * Math.cos(h * RAD), C * Math.sin(h * RAD)];
const fromLab = ([L, a, b]) => {
  const C = Math.hypot(a, b);
  let h = Math.atan2(b, a) / RAD;
  if (h < 0) h += 360;
  return [L * 100, C, h];
};

// Mezcla en OKLab: la claridad se mueve sin saltos y el tono intermedio no se ensucia con un matiz de más.
export function mix(a, b, t) {
  const A = toLab(a);
  const B = toLab(b);
  return fromLab(A.map((v, i) => v + (B[i] - v) * t));
}

const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
export const css = ([L, C, h]) => `oklch(${round(L, 2)}% ${round(C, 4)} ${round(h, 1)})`;

// Los valores de CSS para un momento de la noche `t` (0 a 1).
export function paletteAt(t) {
  const k = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0));
  const out = {};
  for (const name of TOKENS) out[`--${name}`] = css(mix(TARDE[name], NOCHE[name], k));
  out['--on-cursor'] = out['--ground'];
  return out;
}

// ---------- contraste (WCAG) ----------

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

// OKLCH → sRGB lineal sin recortar, para medir luminancia.
export function linearRgb(color) {
  const [L, a, b] = toLab(color);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export const inGamut = (color) => linearRgb(color).every((v) => v >= -0.0005 && v <= 1.0005);

const luminance = (color) => {
  const [r, g, b] = linearRgb(color).map((v) => Math.min(1, Math.max(0, v)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// La tinta fija de base.css (la blanca de los números y la de la fila invertida).
export const INK = [98.5, 0.004, 85];

// El color de un token a mitad de camino, como arreglo (para las pruebas de contraste).
export const colorAt = (name, t) => mix(TARDE[name], NOCHE[name], t);
