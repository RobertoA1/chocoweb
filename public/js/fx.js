// Transiciones entre escenas de /pantalla. Cada cambio sortea una distinta y nunca repite la anterior.
//
// Una transición tiene tres tiempos: tapa el escenario, cambia la escena mientras está tapado y destapa.
// Las cinco primeras dibujan en un lienzo de 128x72 píxeles escalado sin suavizar; la sexta (apagón de
// tubo) aplasta la propia escena. Ninguna pasa de un segundo.

const W = 128;
const H = 72;
const HEX = '0123456789ABCDEF';

// Número pseudoaleatorio estable por celda: la misma celda siempre da lo mismo dentro de una transición.
function hash(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const frames = (ms, fn) =>
  new Promise((done) => {
    const t0 = performance.now();
    const loop = (now) => {
      const p = clamp01((now - t0) / ms);
      fn(p);
      if (p < 1) requestAnimationFrame(loop);
      else done();
    };
    requestAnimationFrame(loop);
  });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createTransitions({ stage, host, canvas, boot, hooks = {} }) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const css = getComputedStyle(document.documentElement);
  const color = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  const GROUND = color('--ground', '#0d0907');
  const INK = color('--ink', '#fbfaf6');
  const INK3 = color('--ink-3', '#a8a39c');
  const LINE = color('--line', '#3a342f');
  const AMBER = color('--changed', '#f2b84b');

  let last = null;

  // Pinta una celda cubierta; `edge` es la franja que avanza y brilla en blanco.
  function paintCell(x, y, edge, seed) {
    ctx.fillStyle = edge ? (hash(x, y, seed + 7) < 0.18 ? AMBER : INK) : GROUND;
    ctx.fillRect(x, y, 1, 1);
  }

  // Efecto por orden: cada celda tiene un número entre 0 y 1 y se cubre cuando el avance lo pasa.
  function ordered(orderOf, edgeWidth = 0.06) {
    return (p, phase, seed) => {
      ctx.clearRect(0, 0, W, H);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const o = orderOf(x, y, seed);
          const covered = phase === 'cover' ? o < p : o >= p;
          if (!covered) continue;
          const edge = phase === 'cover' ? o > p - edgeWidth : o < p + edgeWidth;
          paintCell(x, y, edge && p > 0 && p < 1, seed);
        }
      }
    };
  }

  // Polvo de píxeles: cada celda se apaga en un instante al azar.
  const dissolve = ordered((x, y, seed) => hash(x, y, seed), 0.022);

  // Escalera: bloques de 8x8 que avanzan en diagonal, de arriba hacia abajo.
  const stairs = ordered((x, y, seed) => {
    const bx = Math.floor(x / 8);
    const by = Math.floor(y / 8);
    const flip = seed % 2 ? bx : 15 - bx;
    return (flip / 15) * 0.45 + (by / 8) * 0.55 - 0.001 * hash(bx, by, seed);
  }, 0.07);

  // Lluvia: columnas de píxeles que caen cada una a su ritmo.
  const rain = ordered((x, y, seed) => {
    const col = hash(Math.floor(x / 3), 0, seed);
    return clamp01((y / H) * 0.62 + col * 0.38);
  }, 0.08);

  // Volcado de memoria: filas de bytes en hexadecimal que se escriben de arriba hacia abajo.
  function dump(p, phase, seed) {
    ctx.clearRect(0, 0, W, H);
    const cols = 16;
    const rows = 8;
    ctx.font = '8px "Press Start 2P", monospace';
    ctx.textBaseline = 'top';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const o = (r * cols + c) / (rows * cols);
        const covered = phase === 'cover' ? o < p : o >= p;
        if (!covered) continue;
        const edge = phase === 'cover' ? o > p - 0.05 : o < p + 0.05;
        const x = c * 8;
        const y = r * 9;
        ctx.fillStyle = GROUND;
        ctx.fillRect(x, y, 8, 9);
        const ch = HEX[Math.floor(hash(c + Math.floor(p * 9), r, seed) * 16)];
        ctx.fillStyle = edge ? INK : hash(c, r, seed) < 0.25 ? INK3 : LINE;
        ctx.fillText(ch, x, y + 1);
      }
    }
    // Sobran 72 - 8 * 9 = 0 píxeles: el volcado cubre todo el lienzo.
  }

  // Barras: tiras horizontales que entran desde un lado, como una señal que se rompe.
  function bars(p, phase, seed) {
    ctx.clearRect(0, 0, W, H);
    let y = 0;
    let i = 0;
    while (y < H) {
      const h = 2 + Math.floor(hash(i, 1, seed) * 6);
      const delay = hash(i, 2, seed) * 0.5;
      const local = clamp01((p - delay) / 0.5);
      const fromRight = hash(i, 3, seed) < 0.5;
      const len = Math.round(local * W);
      let covered;
      if (phase === 'cover') covered = [0, len];
      else covered = [len, W - len];
      const [x0, w] = covered;
      if (w > 0) {
        const jitter = local > 0 && local < 1 && hash(i, Math.floor(p * 12), seed) < 0.3 ? Math.floor(hash(i, 9, seed) * 6) - 3 : 0;
        const xs = fromRight ? W - x0 - w : x0;
        ctx.fillStyle = GROUND;
        ctx.fillRect(xs + jitter, y, w, h);
        if (local > 0) {
          // Interferencia: rayas cortas apagadas dentro de la barra.
          ctx.fillStyle = LINE;
          for (let k = 0; k < 3; k++) {
            const dx = Math.floor(hash(i, 20 + k + Math.floor(p * 10), seed) * w);
            ctx.fillRect(xs + jitter + dx, y + Math.floor(h / 2), 3 + Math.floor(hash(i, 30 + k, seed) * 10), 1);
          }
        }
        if (local > 0 && local < 1) {
          ctx.fillStyle = hash(i, 5, seed) < 0.2 ? AMBER : INK;
          const edgeX = phase === 'cover' ? (fromRight ? xs : xs + w - 2) : fromRight ? xs + w - 2 : xs;
          ctx.fillRect(edgeX + jitter, y, 2, h);
        }
      }
      y += h;
      i += 1;
    }
  }

  // Consola: tapa con barras, escribe unas líneas de git y destapa con lluvia.
  async function consola(swap, seed) {
    hooks.cover?.();
    await frames(240, (p) => bars(p, 'cover', seed));
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, W, H);
    const next = typeof swap.name === 'function' ? swap.name() : swap.name;
    const lines = [
      ['$ git checkout ', next],
      ["Switched to branch '", next + "'"],
      ['[ ok ] 0x' + Math.floor(hash(1, 2, seed) * 0xffff).toString(16).toUpperCase().padStart(4, '0') + ' listo', ''],
    ];
    boot.classList.add('is-on');
    boot.textContent = '';
    let out = '';
    for (const [a, b] of lines) {
      const full = a + b;
      for (let k = 3; k < full.length + 3; k += 3) {
        const shown = full.slice(0, Math.min(k, full.length));
        boot.innerHTML = out + decorate(shown) + '<i class="cur"></i>';
        hooks.type?.();
        await wait(16);
      }
      out += decorate(full) + '\n';
    }
    await wait(120);
    swap.run();
    boot.classList.remove('is-on');
    boot.textContent = '';
    hooks.reveal?.();
    await frames(300, (p) => rain(p, 'reveal', seed));
  }

  // Cada línea se colorea después de escribirse: el comando en blanco, el estado en verde.
  function decorate(line) {
    const esc = line.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    if (esc.startsWith('[ ok ]')) return '<span class="ok">[ ok ]</span>' + esc.slice(6);
    if (esc.startsWith('Switched')) return '<span class="dim">' + esc + '</span>';
    return esc;
  }

  // Apagón de tubo: la escena se aplasta en una línea, se apaga y vuelve a encenderse.
  async function crt(swap) {
    hooks.cover?.();
    const off = host.animate(
      [
        { transform: 'scale(1, 1)', filter: 'brightness(1)' },
        { transform: 'scale(1, 0.02)', filter: 'brightness(3.2)', offset: 0.72 },
        { transform: 'scale(0.02, 0.02)', filter: 'brightness(4)' },
      ],
      { duration: 360, easing: 'steps(7, end)', fill: 'forwards' },
    );
    await off.finished;
    swap.run();
    hooks.reveal?.();
    const on = host.animate(
      [
        { transform: 'scale(0.02, 0.02)', filter: 'brightness(4)' },
        { transform: 'scale(1, 0.02)', filter: 'brightness(3.2)', offset: 0.28 },
        { transform: 'scale(1, 1)', filter: 'brightness(1)' },
      ],
      { duration: 400, easing: 'steps(7, end)', fill: 'forwards' },
    );
    await on.finished;
    off.cancel();
    on.cancel();
  }

  function canvasEffect(draw) {
    return async (swap, seed) => {
      hooks.cover?.();
      await frames(380, (p) => draw(p, 'cover', seed));
      swap.run();
      await wait(40);
      hooks.reveal?.();
      await frames(420, (p) => draw(p, 'reveal', seed));
      ctx.clearRect(0, 0, W, H);
    };
  }

  const EFFECTS = [
    { id: 'polvo', run: canvasEffect(dissolve) },
    { id: 'escalera', run: canvasEffect(stairs) },
    { id: 'lluvia', run: canvasEffect(rain) },
    { id: 'volcado', run: canvasEffect(dump) },
    { id: 'barras', run: canvasEffect(bars) },
    { id: 'consola', run: consola },
    { id: 'tubo', run: crt },
  ];

  return {
    names: EFFECTS.map((e) => e.id),
    // swap: función que cambia la escena; name: nombre de la escena que viene, para el texto de consola.
    async run(swap, name, forced) {
      let pool = EFFECTS.filter((e) => e.id !== last);
      if (forced) pool = EFFECTS.filter((e) => e.id === forced);
      const fx = pool[Math.floor(Math.random() * pool.length)];
      last = fx.id;
      stage.dataset.fx = fx.id;
      let done = false;
      const once = () => {
        if (done) return;
        done = true;
        swap();
      };
      const target = { run: once, name };
      try {
        await fx.run(target, Math.floor(Math.random() * 100000));
      } finally {
        once();
        ctx.clearRect(0, 0, W, H);
        boot.classList.remove('is-on');
        delete stage.dataset.fx;
      }
    },
  };
}
