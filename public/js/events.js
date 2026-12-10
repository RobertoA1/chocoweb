// Sucesos al azar de /pantalla mientras el contador avanza. Cada tanto pasa algo chico en la escena del
// contador: una letra se suelta y se rompe, un dígito explota y se rearma, el contador se descompone un
// momento, la mascota de Codex le pega a la de Claude. En modo Navidad también cae un regalo que se abre y
// a veces nieva fuerte.
//
// Además hay siete sucesos largos con varios personajes (skits.js): la copa «Marcelino de Oro», un pulso de
// fuerzas con ambulancia, un zancudo, la protesta «quiero mi meet», Claude Thanos, el trineo de Papá Noel
// (solo en Navidad) y una clase que se va al comedor.
//
// El director elige uno con pesos, nunca el mismo dos veces seguidas, deja descansar la pelea y espera a que
// no haya otra cosa en pantalla (transición, ruleta girando, mascota cruzando). No corre en los últimos 30
// segundos antes de empezar: ahí la cuenta manda. Si la escena deja de ser el contador a media función, el
// suceso largo se recoge (abort).

import { burst, within, unitPx, rand, sleep } from './particles.js';
import { svgInner, GIFT, giftTone } from './sprites.js';
import { createSkits } from './skits.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Caída con aceleración, en pasos: posición t² en 12 cuadros.
function fallFrames(dist, n = 12) {
  return Array.from({ length: n + 1 }, (_, i) => ({ transform: `translateY(${((i / n) ** 2) * dist}px)`, easing: 'steps(1, end)' }));
}

// Qué píxeles de una fuente de 8×8 enciende un carácter. Se saca dibujándolo en un canvas diminuto.
let glyphCtx = null;
export function glyphPixels(ch) {
  if (!glyphCtx) {
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    glyphCtx = c.getContext('2d', { willReadFrequently: true });
  }
  glyphCtx.clearRect(0, 0, 8, 8);
  glyphCtx.font = '8px "Press Start 2P"';
  glyphCtx.textBaseline = 'top';
  glyphCtx.fillStyle = '#fff';
  glyphCtx.fillText(ch, 0, 0);
  const data = glyphCtx.getImageData(0, 0, 8, 8).data;
  const out = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (data[(y * 8 + x) * 4 + 3] > 110) out.push([x, y]);
  return out;
}

export function createDirector({ layer, host, scene, mascots, noel, fx, canRun, noelOn, remaining, force = null }) {
  let enabled = true;
  let running = false;
  let alive = true;
  let timer = 0;
  let last = null;
  let lastFight = 0;
  const skits = createSkits({ layer, fx });

  const foot = () => layer.parentElement.querySelector('.foot');
  const floorY = () => within(layer, foot()).y; // la línea del pie, en píxeles de la capa

  // ---------- una letra se suelta y se rompe ----------

  async function letra() {
    const labels = [...host.querySelectorAll('.cell em')];
    if (!labels.length) return false;
    const em = pick(labels);
    const text = em.textContent;
    const at = Math.floor(rand(0, text.length));
    em.innerHTML = [...text].map((c, i) => `<span data-i="${i}">${c}</span>`).join('');
    const ch = em.querySelector(`[data-i="${at}"]`);
    const r = within(layer, ch);
    const cs = getComputedStyle(ch);
    const loose = document.createElement('i');
    loose.className = 'loose';
    loose.textContent = text[at];
    Object.assign(loose.style, { left: `${r.x}px`, top: `${r.y}px`, fontSize: cs.fontSize, lineHeight: cs.lineHeight, color: cs.color });
    layer.append(loose);
    ch.style.visibility = 'hidden';
    const u = unitPx(layer);

    // se afloja
    await loose.animate(
      [{ transform: 'translateX(0)' }, { transform: `translateX(${-0.4 * u}px)` }, { transform: `translateX(${0.4 * u}px)` }, { transform: `translateX(${-0.3 * u}px)` }, { transform: 'translateX(0)' }],
      { duration: 520, easing: 'steps(1, end)' },
    ).finished.catch(() => {});
    // cae
    const dist = Math.max(0, floorY() - r.y - r.h * 0.9);
    fx.fall?.();
    await loose.animate(fallFrames(dist), { duration: 520 + (dist / u) * 6, fill: 'forwards' }).finished.catch(() => {});
    fx.crack?.();
    burst(layer, r.x + r.w / 2, r.y + dist + r.h * 0.8, { n: 9, colors: ['p-ink2', 'p-ink'], size: 0.8, power: 5, up: 0.9, gravity: 3 });
    loose.remove();
    await sleep(1700);
    // vuelve a su lugar, parpadeando
    em.textContent = text;
    await em.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }, { opacity: 1 }], { duration: 480, easing: 'steps(1, end)' }).finished.catch(() => {});
    return true;
  }

  // ---------- un dígito explota ----------

  async function explota() {
    const digits = [...host.querySelectorAll('.dg')];
    if (!digits.length) return false;
    const el = pick(digits);
    const ch = el.textContent.trim() || '0';
    // parpadea en ámbar, como un byte que cambió
    for (let i = 0; i < 4; i++) {
      el.classList.toggle('is-armed', i % 2 === 0);
      await sleep(110);
    }
    el.classList.remove('is-armed');
    const r = within(layer, el);
    const lit = glyphPixels(ch);
    // la fuente es de 8×8 y el dígito mide 1em de ancho: los pedazos son cuadrados del 1/8 de ese ancho
    const pw = r.w / 8;
    const ph = pw;
    const y0 = r.y + (r.h - r.w) / 2;
    const u = unitPx(layer);
    el.classList.add('is-gone');
    fx.boom?.();
    lit.forEach(([gx, gy]) => {
      const c = document.createElement('i');
      c.className = `chunk ${Math.random() < 0.22 ? 'p-amber' : 'p-ink'}`;
      Object.assign(c.style, { left: `${r.x + gx * pw}px`, top: `${y0 + gy * ph}px`, width: `${pw}px`, height: `${ph}px` });
      layer.append(c);
      const dx = (gx - 3.5) * rand(1.2, 3.2) * u + rand(-3, 3) * u;
      const up = -rand(4, 15) * u;
      const down = rand(6, 26) * u;
      c.animate(
        [
          { transform: 'translate(0, 0)', opacity: 1, offset: 0 },
          { transform: `translate(${dx * 0.5}px, ${up}px)`, opacity: 1, offset: 0.4 },
          { transform: `translate(${dx}px, ${down}px)`, opacity: 0, offset: 1 },
        ],
        { duration: rand(900, 1500), easing: 'steps(10, end)', fill: 'forwards' },
      ).finished.then(() => c.remove(), () => c.remove());
    });
    const grid = host.querySelector('.digits');
    grid?.animate(
      [{ transform: 'translate(0, 0)' }, { transform: `translate(${-0.9 * u}px, ${0.4 * u}px)` }, { transform: `translate(${0.9 * u}px, ${-0.4 * u}px)` }, { transform: `translate(${-0.5 * u}px, 0)` }, { transform: 'translate(0, 0)' }],
      { duration: 380, easing: 'steps(1, end)' },
    );
    await sleep(1700);
    el.classList.remove('is-gone');
    await el.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }, { opacity: 1 }], { duration: 480, easing: 'steps(1, end)' }).finished.catch(() => {});
    return true;
  }

  // ---------- el contador se descompone ----------

  async function glitch() {
    const api = scene().api;
    if (!api?.glitch) return false;
    fx.glitch?.();
    await api.glitch();
    return true;
  }

  // ---------- Codex le pega a Claude ----------

  async function pelea() {
    lastFight = Date.now();
    return mascots.fight();
  }

  // ---------- Navidad ----------

  async function regalo() {
    const u = unitPx(layer);
    const tone = Math.random() < 0.5 ? 'R' : 'G';
    const g = document.createElement('div');
    g.className = 'gift';
    g.dataset.tone = tone;
    const x = rand(18, 165) * u;
    const h = 5.6 * u;
    const top = floorY() - h;
    Object.assign(g.style, { left: `${x}px`, top: `${-h - 2 * u}px`, width: `${7.7 * u}px` });
    g.innerHTML = '<div class="lid"></div><div class="box"></div>';
    g.querySelector('.lid').innerHTML = `<svg viewBox="0 0 11 4">${svgInner(giftTone(GIFT.lid, tone))}</svg>`;
    g.querySelector('.box').innerHTML = `<svg viewBox="0 0 11 4">${svgInner(giftTone(GIFT.box, tone))}</svg>`;
    layer.append(g);
    fx.fall?.();
    await g.animate(fallFrames(top + h + 2 * u, 14), { duration: 1300, fill: 'forwards' }).finished.catch(() => {});
    g.style.top = `${top}px`;
    g.getAnimations().forEach((a) => a.cancel());
    await sleep(500);
    // se abre: la tapa sale volando y salta el confeti
    fx.gift?.();
    const lid = g.querySelector('.lid');
    lid.animate([{ transform: 'translate(0, 0)', opacity: 1 }, { transform: `translate(${3 * u}px, ${-8 * u}px)`, opacity: 1, offset: 0.6 }, { transform: `translate(${6 * u}px, ${-4 * u}px)`, opacity: 0 }], {
      duration: 700,
      easing: 'steps(7, end)',
      fill: 'forwards',
    });
    burst(layer, x + 3.85 * u, top + 1.2 * u, { n: 34, colors: ['p-red', 'p-green', 'p-ink', 'p-red', 'p-green'], size: 1.1, power: 13, up: 1.6, gravity: 12, life: [900, 1500] });
    await sleep(1700);
    await g.animate([{ opacity: 1 }, { opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 500, easing: 'steps(1, end)', fill: 'forwards' }).finished.catch(() => {});
    g.remove();
    return true;
  }

  async function ventisca() {
    noel?.blizzard(7000);
    await sleep(7500);
    return true;
  }

  const GAGS = {
    letra: { weight: 3, run: letra },
    explota: { weight: 3, run: explota },
    glitch: { weight: 2, run: glitch },
    pelea: { weight: 2, run: pelea },
    regalo: { weight: 3, noel: true, run: regalo },
    ventisca: { weight: 2, noel: true, run: ventisca },
    // sucesos largos (skits.js)
    copa: { weight: 2, run: () => skits.run('copa') },
    fuerzitas: { weight: 2, run: () => skits.run('fuerzitas') },
    zancudo: { weight: 2, run: () => skits.run('zancudo') },
    meet: { weight: 2, run: () => skits.run('meet') },
    thanos: { weight: 2, run: () => skits.run('thanos') },
    clase: { weight: 2, run: () => skits.run('clase') },
    noel: { weight: 2, noel: true, run: () => skits.run('noel') },
  };

  // ---------- horario ----------

  function choose() {
    const pool = Object.entries(GAGS).filter(([name, g]) => name !== last && (!g.noel || noelOn()) && !(name === 'pelea' && Date.now() - lastFight < 180000));
    const total = pool.reduce((n, [, g]) => n + g.weight, 0);
    let roll = Math.random() * total;
    for (const [name, g] of pool) {
      roll -= g.weight;
      if (roll <= 0) return name;
    }
    return pool[0]?.[0] ?? null;
  }

  function ready() {
    const left = remaining();
    const finale = left !== null && left > 0 && left <= 30;
    return enabled && !running && !mascots.busy && canRun() && scene().name === 'contador' && !document.hidden && !finale;
  }

  async function fire(name) {
    running = true;
    last = name;
    try {
      await GAGS[name].run();
    } catch (e) {
      console.warn('suceso', name, e);
    } finally {
      running = false;
    }
  }

  function next(range, name = null) {
    clearTimeout(timer);
    if (!alive) return;
    timer = setTimeout(async () => {
      if (!alive) return;
      if (!ready()) {
        next([4, 8], name);
        return;
      }
      const pickName = name ?? choose();
      if (pickName) await fire(pickName);
      next([35, 75]);
    }, rand(range[0], range[1]) * 1000);
  }

  next(force && GAGS[force] ? [2, 3] : [20, 35], force && GAGS[force] ? force : null);

  return {
    names: Object.keys(GAGS),
    get running() {
      return running;
    },
    setEnabled(on) {
      enabled = on;
      if (!on) skits.abort();
    },
    // La escena dejó de ser el contador: recoge el suceso largo que estuviera en curso.
    abort() {
      skits.abort();
    },
    destroy() {
      alive = false;
      clearTimeout(timer);
      skits.abort();
    },
  };
}
