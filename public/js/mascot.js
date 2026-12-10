// La mascota: una criatura pixel naranja, de cuerpo rectangular, brazos cortos y ojos de ranura, que cruza
// el pie de /pantalla de vez en cuando. Camina de un lado al otro, da algún salto y a veces parpadea.
// En la cuenta final (faltan 5 minutos o menos) pasa más seguido y corre.
//
// El sprite es un SVG de 16×8 píxeles armado con rectángulos, así que escala sin suavizar. No ocupa lugar
// en la escena: vive en un carril transparente sobre el pie y no recibe clics. No aparece en la vista previa
// de /control ni cuando el equipo pide menos movimiento.

const W = 16;
const H = 8;

// Genera un cuadro: patas, brazos y ojos.
function frame({ legs, arms = 'down', eyes = 'open' }) {
  const g = Array.from({ length: H }, () => Array(W).fill(false));
  const fill = (r, c0, c1) => {
    for (let c = c0; c <= c1; c++) g[r][c] = true;
  };
  for (let r = 0; r < 6; r++) fill(r, 2, 13);
  // brazos
  const ar = arms === 'up' ? [1, 2] : [3, 4];
  for (const r of ar) {
    fill(r, 0, 1);
    fill(r, 14, 15);
  }
  // ojos: ranuras de una columna por dos filas
  if (eyes === 'open') {
    for (const c of [5, 10]) for (const r of [1, 2]) g[r][c] = false;
  } else if (eyes === 'shut') {
    for (const c of [5, 10]) g[2][c] = false;
  }
  // patas
  for (const c of legs) for (const r of [6, 7]) g[r][c] = true;
  return g;
}

const FRAMES = {
  stand: frame({ legs: [3, 5, 10, 12] }),
  stepA: frame({ legs: [3, 5, 10, 12] }),
  stepB: frame({ legs: [4, 6, 9, 11] }),
  blink: frame({ legs: [3, 5, 10, 12], eyes: 'shut' }),
  jump: frame({ legs: [4, 5, 10, 11], arms: 'up' }),
};

// Un solo <path> con todos los píxeles encendidos.
export function pathOf(g) {
  let d = '';
  for (let r = 0; r < g.length; r++) {
    let c = 0;
    while (c < W) {
      if (!g[r][c]) {
        c++;
        continue;
      }
      let n = 1;
      while (c + n < W && g[r][c + n]) n++;
      d += `M${c} ${r}h${n}v1h-${n}z`;
      c += n;
    }
  }
  return d;
}

export const SPRITE = { W, H, frames: Object.fromEntries(Object.entries(FRAMES).map(([k, g]) => [k, pathOf(g)])) };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);

// opts.lane: contenedor donde se monta. opts.canGo(): ¿es buen momento? opts.onAppear / onHop: efectos de sonido.
export function createMascot({ lane, canGo, onAppear, onHop, first = [28, 48] }) {
  lane.innerHTML = `<div class="mascot" hidden><svg viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false"><path d=""/></svg></div>`;
  const el = lane.firstElementChild;
  const svg = el.firstElementChild;
  const path = svg.firstElementChild;
  let tense = false;
  let alive = true;
  let busy = false;
  let timer = 0;
  let dueAt = 0; // cuándo toca el próximo cruce

  const show = (name) => path.setAttribute('d', SPRITE.frames[name]);

  async function cross() {
    busy = true;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const speed = tense ? 40 : 22; // unidades por segundo
    const stride = tense ? 90 : 150; // ms entre cuadros de la caminata
    const span = 192 + 24;
    const ms = (span / speed) * 1000;
    const steps = Math.max(2, Math.round(ms / stride));
    svg.style.transform = dir === 1 ? '' : 'scaleX(-1)';
    el.hidden = false;
    show('stepA');
    onAppear?.();

    const x0 = dir === 1 ? -14 : 190 + 2;
    const x1 = dir === 1 ? 192 + 2 : -14;
    const move = el.animate(
      [{ transform: `translateX(calc(var(--u) * ${x0}))` }, { transform: `translateX(calc(var(--u) * ${x1}))` }],
      { duration: ms, easing: `steps(${steps}, end)`, fill: 'both' },
    );

    // Los saltos y el parpadeo caen en momentos al azar del cruce.
    const hops = Math.random() < 0.6 ? (tense ? 1 : 1 + Math.floor(Math.random() * 2)) : 0;
    const hopAt = Array.from({ length: hops }, () => rand(0.2, 0.8) * ms).sort((a, b) => a - b);
    const blinkAt = rand(0.15, 0.85) * ms;

    const t0 = performance.now();
    let k = 0;
    let hopped = 0;
    let blinked = false;
    let jumping = false;
    while (alive && performance.now() - t0 < ms) {
      const dt = performance.now() - t0;
      if (hopped < hopAt.length && dt >= hopAt[hopped] && !jumping) {
        hopped++;
        jumping = true;
        onHop?.();
        show('jump');
        const rise = tense ? 2.6 : 3.4;
        svg
          .animate(
            [
              { transform: `${svg.style.transform} translateY(0)` },
              { transform: `${svg.style.transform} translateY(calc(var(--u) * ${-rise}))` },
              { transform: `${svg.style.transform} translateY(0)` },
            ],
            { duration: 420, easing: 'steps(4, end)' },
          )
          .finished.then(() => {
            jumping = false;
          }, () => {
            jumping = false;
          });
      } else if (!jumping) {
        if (!blinked && dt >= blinkAt) {
          blinked = true;
          show('blink');
        } else {
          show(k % 2 ? 'stepB' : 'stepA');
        }
      }
      k++;
      await sleep(stride);
    }
    move.cancel();
    el.hidden = true;
    busy = false;
  }

  function next(range) {
    clearTimeout(timer);
    if (!alive) return;
    const wait = rand(range[0], range[1]) * 1000;
    dueAt = Date.now() + wait;
    timer = setTimeout(async () => {
      if (!alive) return;
      if (busy || document.hidden || !canGo()) {
        next([4, 9]); // reintenta en unos segundos
        return;
      }
      await cross();
      next(tense ? [22, 45] : [70, 150]);
    }, wait);
  }

  next(first);

  return {
    // En la cuenta final pasa más seguido: si faltaba mucho para el próximo, lo adelanta.
    setTense(on) {
      if (on === tense) return;
      tense = on;
      if (on && !busy && dueAt - Date.now() > 20000) next([8, 20]);
    },
    destroy() {
      alive = false;
      clearTimeout(timer);
      el.getAnimations?.().forEach((a) => a.cancel());
      lane.replaceChildren();
    },
  };
}
