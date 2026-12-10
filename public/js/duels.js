// Los duelos de desempate de /pantalla. Cuando dos candidatos se quedan con un solo cupo, el servidor decide
// quién gana (y qué duelo toca) y aquí se anima a pantalla completa, en pixeles, hasta que cae el ganador.
//
// Hay seis duelos: vaqueros, samurái, tanques, magos, bolas de nieve y sumo. Cada uno es un guion con
// tiempos fijos (ctx.at(ms)), así que todas las pantallas del salón llegan al mismo cuadro a la vez aunque
// una se haya abierto después. Las pantallas no eligen nada: el ganador viene del servidor.
//
// Un duelo dura exactamente DUELS[kind].ms (ver shared.js): cortina de entrada, el arranque dramático (cartel
// de empate, nombres, VS, y el cara a cara con la cámara acercándose y el marco latiendo), la pelea con su golpe
// final congelado un instante, el cartel del ganador y cortina de salida. Cada duelo tiene su música en
// duel-score.js, compuesta contra estos mismos tiempos.
//
// Los dibujos viven en duel-art.js.

import { FIGHTERS, PIECES } from './duel-art.js';
import { svgInner } from './sprites.js';
import { burst, rand, unitPx } from './particles.js';
import { DUEL, DUELS } from './shared.js';

const U = (n) => `calc(var(--u) * ${n})`;
const T = (x, y = 0, extra = '') => `translate(${U(x)}, ${U(y)})${extra ? ` ${extra}` : ''}`;
const GROUND = 82; // y de los pies, en u (el escenario mide 192×108)
const STAGE_W = 192;
const S = 1.6; // lado de un píxel de los personajes, en u
const CURTAIN = 700; // entrada y salida: 350 ms tapando y 350 ms destapando
const ABORT = Symbol('abort');
const SIDE_COLORS = { a: 'p-ink', b: 'p-claude' };

const settle = (anim) => anim.finished.catch(() => {});

// La inicial que va sobre la cabeza. Si los dos nombres empiezan igual, se agrega la inicial del apellido.
function initials(a, b) {
  const first = (n) => n.trim().charAt(0).toLocaleUpperCase('es');
  const second = (n) => (n.trim().split(/\s+/)[1] ?? '').charAt(0).toLocaleUpperCase('es');
  const la = first(a);
  const lb = first(b);
  if (la !== lb) return [la || '?', lb || '?'];
  return [la + (second(a) || a.trim().charAt(1).toLocaleUpperCase('es')), lb + (second(b) || b.trim().charAt(1).toLocaleUpperCase('es'))];
}

const firstName = (n) => n.trim().split(/\s+/)[0] || n;

// ---------- piezas ----------

function piece(parent, rows, { x = 0, y = 0, px = 1, cls = '' } = {}) {
  const w = rows[0].length;
  const h = rows.length;
  const el = document.createElement('div');
  el.className = `dp ${cls}`.trim();
  el.style.width = U(w * px);
  el.style.height = U(h * px);
  el.style.transform = T(x, y);
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${svgInner(rows)}</svg>`;
  parent.append(el);
  return { el, x, y, w: w * px, h: h * px, rows };
}

// Mueve una pieza a (x, y) en pasos, como un sprite.
async function glide(p, x, y, ms, steps = 6) {
  const from = T(p.x, p.y);
  const to = T(x, y);
  const anim = p.el.animate([{ transform: from }, { transform: to }], { duration: ms, easing: `steps(${steps}, end)`, fill: 'forwards' });
  await settle(anim);
  p.x = x;
  p.y = y;
  p.el.style.transform = to;
  anim.cancel();
}

// Tiro parabólico en pasos (balas, proyectiles, sombreros).
async function arc(p, x, y, ms, lift = 0, steps = 12) {
  const frames = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    frames.push({ transform: T(p.x + (x - p.x) * t, p.y + (y - p.y) * t - lift * 4 * t * (1 - t)), offset: t, easing: 'step-end' });
  }
  const anim = p.el.animate(frames, { duration: ms, fill: 'forwards' });
  await settle(anim);
  p.x = x;
  p.y = y;
  p.el.style.transform = T(x, y);
  anim.cancel();
}

// ---------- personajes ----------

function makeFighter(arena, kind, side, name, letter, x) {
  const art = FIGHTERS[kind];
  const first = Object.keys(art.poses)[0];
  const el = document.createElement('div');
  el.className = `df side-${side} df-${kind}`;
  el.style.width = U(art.w * S);
  el.style.height = U(art.h * S);
  const view = `viewBox="0 0 ${art.w} ${art.h}"`;
  const hat = art.hat ? `<svg class="df-hat" ${view} aria-hidden="true">${svgInner(art.hat.rows)}</svg>` : '';
  const headX = side === 'a' ? art.head : art.w - art.head;
  el.innerHTML = `<div class="df-flip"><div class="df-fall"><svg class="df-body" ${view} aria-hidden="true">${svgInner(art.poses[first])}</svg></div>${hat}</div>
    <div class="df-tag ${letter.length > 1 ? 'is-two' : ''}" style="left:${U(headX * S)}"><b>${letter}</b><svg viewBox="0 0 5 3" aria-hidden="true"><path d="M0 0h5v1h-1v1h-1v1h-1v-1h-1v-1h-1z"/></svg></div>`;
  arena.append(el);
  const body = el.querySelector('.df-body');
  const fall = el.querySelector('.df-fall');
  const hatEl = el.querySelector('.df-hat');
  if (hatEl) hatEl.style.transformOrigin = `${(art.hat.center[0] / art.w) * 100}% ${(art.hat.center[1] / art.h) * 100}%`;
  const tag = el.querySelector('.df-tag');
  const y0 = GROUND - art.h * S;
  const f = {
    el,
    kind,
    side,
    name,
    letter,
    art,
    x,
    y: y0,
    y0,
    w: art.w * S,
    h: art.h * S,
    pose(n) {
      body.innerHTML = svgInner(art.poses[n]);
    },
    glide(nx, ny = f.y, ms = 400, steps = 6) {
      return glide(f, nx, ny, ms, steps);
    },
    // Parpadea: se ve que recibió algo.
    blink(times = 2, ms = 90) {
      const frames = [];
      for (let i = 0; i < times * 2; i++) frames.push({ opacity: i % 2 ? 1 : 0.15, offset: i / (times * 2), easing: 'step-end' });
      frames.push({ opacity: 1, offset: 1 });
      return settle(el.animate(frames, { duration: ms * times * 2 }));
    },
    // Cae hacia atrás (lejos de quien tiene enfrente) en cuatro cuadros.
    async tumble(dir = -90, ms = 480) {
      await settle(fall.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${dir}deg)` }], { duration: ms, easing: 'steps(4, end)', fill: 'forwards' }));
    },
    // El sombrero sale volando hacia atrás, dando vueltas de a 90 grados.
    hatFly() {
      if (!hatEl) return Promise.resolve();
      const frames = [];
      const path = [[0, 0], [-4, -8], [-9, -13], [-14, -14], [-19, -11], [-24, -5], [-28, 4], [-31, 16], [-33, 24]];
      path.forEach(([dx, dy], i) => frames.push({ transform: `translate(${U(dx)}, ${U(dy)}) rotate(${i * 90}deg)`, offset: i / (path.length - 1), easing: 'step-end' }));
      return settle(hatEl.animate(frames, { duration: 900, fill: 'forwards' }));
    },
    tagOff() {
      tag.classList.add('is-off');
    },
    tagWin() {
      tag.classList.add('is-win');
    },
    // Centro del pecho en u, para golpes y chispas.
    chest() {
      return { x: f.x + f.w / 2, y: f.y + f.h * 0.5 };
    },
    // Dónde sale la bala o el rayo: el extremo del arma, mirando hacia el rival.
    muzzle(dx, dy) {
      return { x: side === 'a' ? f.x + dx * S : f.x + f.w - dx * S, y: f.y + dy * S };
    },
  };
  el.style.transform = T(x, y0);
  return f;
}

// ---------- el contexto de un duelo ----------

function makeContext(root, tie, kind, ctlRun) {
  const body = root.querySelector('.duel-body');
  const arena = root.querySelector('.duel-arena');
  const cam = root.querySelector('.duel-cam');
  const pulse = root.querySelector('.duel-pulse');
  const lead = DUEL.lead; // el arranque dramático corre todos los tiempos del guion
  let camAnim = null;
  const art = FIGHTERS[kind];
  const margin = { vaqueros: 34, samurai: 30, magos: 28, nieve: 30, sumo: 30, tanques: 12 }[kind];
  const [la, lb] = initials(tie.a.name, tie.b.name);
  const A = makeFighter(arena, kind, 'a', tie.a.name, la, margin);
  const B = makeFighter(arena, kind, 'b', tie.b.name, lb, STAGE_W - margin - art.w * S);
  const W = tie.winner === 'a' ? A : B;
  const L = tie.winner === 'a' ? B : A;
  const t0 = performance.now();
  const upx = () => unitPx(root);

  const ctx = {
    root,
    arena,
    A,
    B,
    W,
    L,
    kind,
    u: upx,
    sfx: (n) => ctlRun.sound?.fx.duel?.(n),
    // Espera hasta `ms` del guion de la pelea (el arranque dramático ya está sumado). Lanza ABORT si se canceló.
    async at(ms) {
      const wait = t0 + ms + lead - performance.now();
      if (wait > 0) await ctlRun.wait(wait);
      if (ctlRun.dead) throw ABORT;
    },
    // Lo mismo, pero contando desde que se destapa la pantalla (para el arranque dramático).
    async raw(ms) {
      const wait = t0 + ms - performance.now();
      if (wait > 0) await ctlRun.wait(wait);
      if (ctlRun.dead) throw ABORT;
    },
    wait: (ms) => ctlRun.wait(ms),
    // Corre algo aparte sin frenar el guion.
    go(fn) {
      Promise.resolve()
        .then(fn)
        .catch((e) => {
          if (e !== ABORT) console.error(e);
        });
    },
    piece: (rows, opts) => piece(arena, rows, opts),
    glide,
    arc,
    add(html, cls = '') {
      const el = document.createElement('div');
      el.className = cls;
      el.innerHTML = html;
      arena.append(el);
      return el;
    },
    burst(x, y, opts = {}) {
      const k = upx();
      return burst(root, x * k, y * k, { colors: ['p-ink', 'p-ink2'], size: 1.1, power: 9, gravity: 8, ...opts });
    },
    puff(x, y, n = 6) {
      // humo: cuadrados que suben
      const k = upx();
      return burst(root, x * k, y * k, { n, colors: ['p-ink2'], size: 1.2, power: 2.4, up: 1, gravity: -6, life: [700, 1100] });
    },
    shake(ms = 280, amp = 1.2, target = arena) {
      const frames = [];
      const n = Math.max(2, Math.round(ms / 45));
      for (let i = 0; i < n; i++) frames.push({ transform: T(rand(-amp, amp), rand(-amp, amp)), offset: i / n, easing: 'step-end' });
      frames.push({ transform: T(0, 0), offset: 1 });
      target.animate(frames, { duration: ms });
    },
    // Congela todo un instante (los golpes importantes): lo que ya está en movimiento se detiene y sigue.
    hitstop(ms = 150) {
      const frozen = root.getAnimations({ subtree: true }).filter((a) => a.playState !== 'finished' && a.playState !== 'idle' && !a.effect?.target?.closest?.('.duel-curtain, .duel-pulse'));
      frozen.forEach((a) => a.pause());
      ctlRun.wait(ms).then(
        () => frozen.forEach((a) => a.playState === 'paused' && a.play()),
        () => {},
      );
    },
    // El golpe que decide el duelo: destello, sacudida, un instante congelado y una palabra grande.
    // Se llama después de haber puesto en marcha lo que reacciona al golpe (así también queda congelado).
    impact({ ms = 150, word = null } = {}) {
      ctx.sfx('impact');
      ctx.flash(320);
      ctx.shake(560, 2.2);
      ctx.hitstop(ms);
      if (word) ctx.call(word, { ms: 1400, big: true });
    },
    // Cámara: se acerca en pasos mientras los dos se miran, y vuelve de golpe cuando empieza la pelea.
    zoom(to, ms) {
      camAnim?.cancel();
      camAnim = cam.animate([{ transform: 'scale(1)' }, { transform: `scale(${to})` }], { duration: ms, easing: 'steps(12, end)', fill: 'forwards' });
    },
    unzoom() {
      camAnim?.cancel();
      camAnim = null;
    },
    // El cara a cara: el marco late (con el mismo ritmo que la música) y la cámara se acerca hasta `until`
    // (tiempo del guion), cuando todo vuelve y empieza la pelea.
    stare(until, zoomTo = 1.1) {
      pulse.style.setProperty('--beat', `${DUELS[kind].beat}ms`);
      pulse.hidden = false;
      ctx.zoom(zoomTo, Math.max(300, t0 + until + lead - performance.now()));
      ctx.go(async () => {
        await ctx.at(until);
        pulse.hidden = true;
        ctx.unzoom();
      });
    },
    flash(ms = 220) {
      const el = document.createElement('div');
      el.className = 'duel-flash';
      body.append(el);
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'steps(3, end)', fill: 'forwards' }).finished.then(() => el.remove(), () => el.remove());
    },
    // Letrero grande al centro de arriba.
    call(text, { ms = 1200, amber = false, big = false } = {}) {
      const el = body.querySelector('.duel-call');
      el.textContent = text;
      el.classList.toggle('is-amber', amber);
      el.classList.toggle('is-big', big);
      el.hidden = false;
      el.getAnimations().forEach((a) => a.cancel());
      el.animate([{ transform: 'scale(1.6)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 260, easing: 'steps(4, end)' });
      setTimeout(() => {
        if (!ctlRun.dead && el.textContent === text) el.hidden = true;
      }, ms);
    },
    // Fondo: puntitos en el suelo, para que no se vea una raya sola.
    ground(x0 = 0, x1 = STAGE_W, y0 = GROUND + 1, y1 = 94) {
      const line = document.createElement('i');
      line.className = 'duel-ground';
      line.style.top = U(GROUND);
      arena.append(line);
      for (let i = 0; i < 46; i++) {
        const d = document.createElement('i');
        d.className = 'duel-dot';
        d.style.transform = T(rand(x0, x1), rand(y0 + 1, y1 - 4));
        arena.append(d);
      }
    },
  };

  // El arranque dramático (0 a 3400 ms, y la pelea sigue a los 1500 + DUEL.lead): cae el cartel de EMPATE sobre la
  // pantalla vacía, entran los dos con sus nombres y el VS golpea.
  ctx.intro = async () => {
    const title = body.querySelector('.duel-title');
    const plates = body.querySelector('.duel-plates');
    const vs = body.querySelector('.duel-vs');
    body.classList.add('is-title');
    title.hidden = false;
    ctx.sfx('slam');
    ctx.shake(460, 1.8, title);
    ctx.flash(180);
    await ctx.raw(1500);
    title.hidden = true;
    body.classList.remove('is-title');
    cam.classList.add('is-in');
    plates.hidden = false;
    A.el.classList.add('is-in');
    B.el.classList.add('is-in');
    ctx.sfx('plate');
    await ctx.raw(2400);
    vs.hidden = false;
    ctx.sfx('vs');
    ctx.shake(380, 1.8);
    await ctx.raw(3400);
    vs.hidden = true;
  };

  // Cartel final: gana fulano, confeti, la inicial del ganador se destaca.
  ctx.finish = async () => {
    const win = body.querySelector('.duel-win');
    win.querySelector('b').textContent = firstName(W.name).toLocaleUpperCase('es');
    win.querySelector('b').classList.toggle('is-long', firstName(W.name).length > 9);
    win.querySelector('span').textContent = W.name;
    body.querySelector('.duel-call').hidden = true; // la palabra del golpe cede el sitio al ganador
    win.hidden = false;
    W.tagWin();
    L.tagOff();
    ctx.sfx('win');
    const c = W.chest();
    ctx.burst(c.x, c.y - 10, { n: 26, colors: [SIDE_COLORS[W.side], 'p-ink', 'p-amber'], size: 1.3, power: 15, up: 1, gravity: 16, life: [900, 1500] });
  };

  return ctx;
}

// ---------- los guiones ----------
// Los tiempos cuentan desde que se destapa la pantalla (0 = fin de la cortina de entrada). El guion
// dura ms - 1400 y el cartel del ganador arranca 1900 ms antes del final.

const bounce = async (f, times = 3, rise = 3) => {
  for (let i = 0; i < times; i++) {
    await f.el.animate([{ transform: T(f.x, f.y) }, { transform: T(f.x, f.y - rise) }, { transform: T(f.x, f.y) }], { duration: 380, easing: 'steps(3, end)' }).finished.catch(() => {});
  }
};

const SCRIPTS = {
  // Cara a cara en el desierto. Suena una señal, los dos desenfundan y solo uno dispara a tiempo.
  async vaqueros(ctx) {
    const { W, L } = ctx;
    ctx.ground();
    for (const x of [2, 168]) ctx.piece(PIECES.cactus, { x, y: GROUND - 12 * 2.2, px: 2.2, cls: 'dim' });
    const weed = ctx.piece(PIECES.tumble, { x: 200, y: GROUND - 8 * 1.8, px: 1.8 });
    ctx.go(async () => {
      await ctx.at(2000);
      await ctx.arc(weed, -30, GROUND - 8 * 1.8, 3200, 8, 40);
    });
    await ctx.intro();
    ctx.stare(4700, 1.16);

    await ctx.at(1700);
    ctx.call('¿LISTOS?', { ms: 1300 });
    ctx.sfx('tick');
    await ctx.at(3200);
    ctx.call('...', { ms: 1200 });
    ctx.sfx('tick');
    await ctx.at(4700);
    ctx.call('¡FUEGO!', { ms: 900, amber: true });
    ctx.sfx('go');
    ctx.flash(180);

    // El ganador desenfunda primero.
    await ctx.at(4850);
    W.pose('draw');
    await ctx.at(5000);
    L.pose('draw');
    await ctx.at(5090);
    W.pose('fire');
    ctx.sfx('shot');
    const wm = W.muzzle(21, 8.5);
    const lm = L.muzzle(21, 8.5);
    const lc = L.chest();
    const bullet = ctx.piece(PIECES.bullet, { x: wm.x, y: wm.y - 1, px: 2.4 });
    ctx.go(async () => {
      await ctx.arc(bullet, lc.x, wm.y - 1, 230, 0, 6);
      bullet.el.remove();
    });
    await ctx.at(5240);
    L.pose('fire'); // tarde: dispara cuando ya le van a dar
    ctx.sfx('shot');
    const late = ctx.piece(PIECES.bullet, { x: lm.x, y: lm.y - 1, px: 2.4 });
    ctx.go(async () => {
      await ctx.arc(late, W.side === 'a' ? -10 : STAGE_W + 10, lm.y - 44, 760, 0, 12);
      late.el.remove();
    });

    await ctx.at(5330);
    ctx.burst(lc.x, lc.y, { n: 14, power: 12, size: 1.5 });
    L.pose('idle'); // suelta el arma
    L.blink(2, 60);
    L.hatFly();
    ctx.go(() => L.glide(L.x + (L.side === 'a' ? -7 : 7), L.y, 360, 4));
    const fell = L.tumble(-90, 440);
    ctx.impact({ word: '¡BANG!' });
    await fell;
    L.tagOff();
    await ctx.at(5800);
    W.pose('idle');
    ctx.puff(wm.x, wm.y, 8);
    await ctx.at(6200);
    await ctx.finish();
    ctx.go(() => bounce(W, 3, 3.5));
    await ctx.at(8100);
  },

  // Silencio, un gong, un destello y los dos ya pasaron de largo. Uno se queda en pie; el otro se parte en dos.
  async samurai(ctx) {
    const { A, B, W, L } = ctx;
    ctx.ground();
    ctx.piece(PIECES.orb, { x: 70, y: 12, px: 4.4, cls: 'moon' });
    for (let i = 0; i < 18; i++) {
      const p = ctx.piece(['W'], { x: rand(0, STAGE_W), y: -4, px: 1.1, cls: 'petal' });
      p.el.animate([{ transform: T(p.x, -4) }, { transform: T(p.x + rand(-28, 28), GROUND + 6) }], { duration: rand(4200, 7200), delay: rand(0, 4000), easing: 'steps(18, end)', iterations: Infinity });
    }
    await ctx.intro();
    ctx.stare(4300, 1.16);

    await ctx.at(1700);
    ctx.call('...', { ms: 2500 });
    await ctx.at(4300);
    ctx.sfx('gong');
    ctx.flash(260);
    const ax = A.x;
    const bx = B.x;
    // Se cruzan: cada uno termina donde estaba el otro, dándole la espalda.
    A.pose('slash');
    B.pose('slash');
    const line = ctx.add('', 'duel-slash');
    line.style.transform = T(ax + 14, A.y + 13.5);
    line.style.width = U(bx + B.w - ax - 28);
    line.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration: 700, easing: 'steps(4, end)', fill: 'forwards' });
    ctx.sfx('slash');
    ctx.go(async () => {
      await A.glide(bx, A.y, 170, 3);
      A.pose('after');
    });
    await B.glide(ax, B.y, 170, 3);
    B.pose('after');
    ctx.shake(200, 1.5);

    // Silencio. Los pétalos siguen cayendo.
    await ctx.at(5500);
    const lc = L.chest();
    const cut = ctx.add('', 'duel-cut');
    cut.style.transform = T(lc.x + 11, lc.y - 15, 'rotate(125deg)');
    cut.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'steps(2, end)', fill: 'forwards' });
    ctx.sfx('cut');
    await ctx.at(5850);
    // Se parte en diagonal: dos mitades que se separan.
    const flipBox = L.el.querySelector('.df-flip');
    const half = (cls) => {
      const w = document.createElement('div');
      w.className = `df-half ${cls}`;
      w.append(flipBox.cloneNode(true));
      return w;
    };
    const half1 = half('h1');
    const half2 = half('h2');
    flipBox.style.visibility = 'hidden';
    L.el.append(half1, half2);
    L.tagOff();
    cut.remove();
    ctx.burst(lc.x, lc.y, { n: 18, power: 14, size: 1.5 });
    half1.animate([{ transform: 'translate(0, 0) rotate(0deg)' }, { transform: `translate(${U(-6)}, ${U(-4)}) rotate(-8deg)` }], { duration: 400, easing: 'steps(3, end)', fill: 'forwards' });
    half2.animate([{ transform: 'translate(0, 0) rotate(0deg)' }, { transform: `translate(${U(6)}, ${U(4)}) rotate(8deg)` }], { duration: 400, easing: 'steps(3, end)', fill: 'forwards' });
    ctx.impact({ word: '¡CORTE!' });
    await ctx.at(6800);
    await ctx.finish();
    await ctx.at(7300);
    W.pose('idle');
    ctx.sfx('sheath');
    await ctx.at(8600);
  },

  // Artillería de costado: el primer tiro se queda corto, el del rival pasa de largo y el tercero da en el blanco.
  async tanques(ctx) {
    const { A, B, W, L } = ctx;
    ctx.ground();
    // Un muro en el medio: el primer tiro lo desmorona.
    const bricks = [];
    for (let i = 0; i < 4; i++) {
      const b = document.createElement('i');
      b.className = 'duel-brick';
      b.style.transform = T(90, GROUND - 7.5 * (i + 1));
      ctx.arena.append(b);
      bricks.push(b);
    }
    await ctx.intro();
    ctx.stare(1700, 1.05);

    const dir = (f) => (f.side === 'a' ? 1 : -1);
    await ctx.at(1700);
    ctx.sfx('motor');
    ctx.go(() => A.glide(A.x + 14, A.y, 800, 8));
    await B.glide(B.x - 14, B.y, 800, 8);
    await ctx.at(2600);
    A.pose('up');
    B.pose('up');
    ctx.sfx('servo');
    await ctx.at(3100);

    const fire = async (f, toX, toY, ms, lift, then) => {
      const m = f.muzzle(24, 2);
      f.pose('up');
      ctx.sfx('cannon');
      ctx.shake(180, 1);
      ctx.go(() => f.glide(f.x - dir(f) * 3, f.y, 120, 2).then(() => f.glide(f.x + dir(f) * 3, f.y, 220, 3)));
      ctx.puff(m.x, m.y, 6);
      const shell = ctx.piece(PIECES.shell, { x: m.x - 3, y: m.y - 3, px: 1.6 });
      await arc(shell, toX, toY, ms, lift, 14);
      shell.el.remove();
      then?.();
    };
    // Tiro 1: el ganador se queda corto y le pega al muro.
    ctx.go(() =>
      fire(W, 96, GROUND - 22, 650, 28, () => {
        ctx.sfx('boom');
        ctx.burst(96, GROUND - 22, { n: 20, power: 14, size: 1.5 });
        ctx.shake(240, 1.4);
        bricks[3].remove();
        bricks[2].remove();
      }),
    );
    await ctx.at(4200);
    // Tiro 2: el perdedor pasa de largo y cae detrás del ganador.
    const behind = W.side === 'a' ? W.x - 16 : W.x + W.w + 16;
    ctx.go(() =>
      fire(L, behind, GROUND - 2, 700, 40, () => {
        ctx.sfx('boom');
        ctx.burst(behind, GROUND - 2, { n: 18, power: 14, size: 1.5 });
        ctx.shake(220, 1.2);
      }),
    );
    await ctx.at(5300);
    // Tiro 3: pega en el tanque rival.
    const target = L.chest();
    ctx.go(() =>
      fire(W, target.x, target.y, 640, 30, async () => {
        ctx.burst(target.x, target.y, { n: 36, colors: ['p-ink', 'p-ink2', SIDE_COLORS[L.side], 'p-amber'], power: 18, gravity: 12, size: 1.8 });
        L.tagOff();
        L.blink(3, 50);
        ctx.impact({ word: '¡DIRECTO!' });
        await ctx.wait(370);
        // Queda un casco humeante.
        const wreck = FIGHTERS.tanques.poses.flat.slice(3).map((r) => r.replace(/[SWL]/g, 'D'));
        const bodyEl = L.el.querySelector('.df-body');
        bodyEl.innerHTML = svgInner(wreck);
        bodyEl.style.transform = T(0, 3 * S);
        ctx.puff(target.x, target.y - 3, 9);
      }),
    );
    await ctx.at(6000);
    ctx.puff(L.chest().x, L.chest().y - 2, 7);
    await ctx.at(6700);
    await ctx.finish();
    await ctx.at(7400);
    ctx.puff(L.chest().x, L.chest().y - 4, 7);
    await ctx.at(8600);
  },

  // Dos rayos se encuentran en el medio. La esfera de choque se va corriendo hacia el más débil.
  async magos(ctx) {
    const { A, B, W, L } = ctx;
    ctx.ground();
    await ctx.intro();
    ctx.stare(2500, 1.08);

    await ctx.at(1800);
    ctx.call('¡CONJURAN!', { ms: 900 });
    await ctx.at(2500);
    A.pose('cast');
    B.pose('cast');
    ctx.sfx('beam');
    const hy = A.y + 11 * S;
    const aTip = A.x + 22 * S;
    const bTip = B.x + 2 * S;
    const mkBeam = (side) => {
      const el = ctx.add('<i class="core"></i>', `duel-beam side-${side}`);
      el.style.top = U(hy - 2.25);
      return el;
    };
    const beamA = mkBeam('a');
    const beamB = mkBeam('b');
    const orb = ctx.piece(PIECES.orb, { x: 90, y: hy - 8.8, px: 1.6, cls: 'orb' });
    const setOrb = (cx) => {
      orb.el.style.transform = T(cx - 8.8, hy - 8.8);
      beamA.style.transform = T(aTip, 0);
      beamA.style.width = U(Math.max(0, cx - aTip));
      beamB.style.transform = T(cx, 0);
      beamB.style.width = U(Math.max(0, bTip - cx));
    };
    setOrb((aTip + bTip) / 2);
    // La esfera avanza hacia el perdedor, con idas y vueltas. 0 = centro, 1 = en las manos del perdedor.
    const toward = [0, -0.08, 0.1, -0.06, 0.2, 0.06, 0.32, 0.2, 0.46, 0.36, 0.62, 0.78];
    const mid = (aTip + bTip) / 2;
    const reach = (bTip - aTip) / 2 - 4;
    const sign = W.side === 'a' ? 1 : -1;
    for (let i = 0; i < toward.length; i++) {
      await ctx.at(2800 + i * 250);
      const cx = mid + sign * toward[i] * reach;
      setOrb(cx);
      orb.el.classList.toggle('is-big', i % 2 === 0);
      ctx.burst(cx, hy, { n: 6, colors: ['p-ink', SIDE_COLORS.a, SIDE_COLORS.b], size: 1.3, power: 11, gravity: 6 });
      if (i % 3 === 0) ctx.sfx('clash');
      ctx.shake(120, 0.7);
    }
    // El ganador remata: su rayo llega hasta el rival.
    await ctx.at(5900);
    setOrb(L.side === 'b' ? bTip : aTip);
    const lc = L.chest();
    ctx.burst(lc.x, lc.y, { n: 32, colors: ['p-ink', 'p-ink2', SIDE_COLORS[L.side], 'p-amber'], power: 18, size: 1.7 });
    orb.el.remove();
    (W.side === 'a' ? beamB : beamA).style.width = '0';
    L.blink(3, 50);
    L.hatFly();
    ctx.go(() => L.glide(L.x + (L.side === 'a' ? -3 : 3), L.y, 380, 4));
    const fell = L.tumble(-90, 420);
    ctx.impact({ word: '¡BOOM!' });
    await fell;
    L.tagOff();
    await ctx.at(6400);
    (W.side === 'a' ? beamA : beamB).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'steps(3, end)', fill: 'forwards' });
    W.pose('idle');
    await ctx.at(6700);
    await ctx.finish();
    await ctx.at(8600);
  },

  // Guerra de bolas de nieve detrás de dos muros. Los primeros tiros se pierden; el último da en la cabeza.
  async nieve(ctx) {
    const { A, B, W, L } = ctx;
    ctx.ground();
    for (const x of [2, 172]) ctx.piece(PIECES.fir, { x, y: GROUND - 13 * 1.9, px: 1.9, cls: 'dim' });
    const wallRows = ['..WWWWWWWW..', '.WWWWWWWWWW.', 'WWWWWWWWWWWW', 'WWWWWWWWWWWW'];
    const wallA = ctx.piece(wallRows, { x: A.x + A.w + 3, y: GROUND - 4 * 1.9, px: 1.9 });
    const wallB = ctx.piece(wallRows, { x: B.x - 3 - 12 * 1.9, y: GROUND - 4 * 1.9, px: 1.9 });
    // Nieve cayendo.
    for (let i = 0; i < 40; i++) {
      const p = ctx.piece(['W'], { x: rand(0, STAGE_W), y: -4, px: rand(0.7, 1.3), cls: 'petal' });
      p.el.animate([{ transform: T(p.x, -4) }, { transform: T(p.x + rand(-6, 6), GROUND + 2) }], { duration: rand(3500, 6500), delay: rand(0, 3500), easing: 'steps(20, end)', iterations: Infinity });
    }
    await ctx.intro();
    ctx.stare(1800, 1.06);

    const throwBall = async (f, toX, toY, ms, lift, then) => {
      f.pose('wind');
      ctx.sfx('wind');
      await ctx.wait(420);
      f.pose('throw');
      ctx.sfx('throw');
      const m = f.muzzle(16, 8);
      const ball = ctx.piece(PIECES.snowball, { x: m.x - 3, y: m.y - 3, px: 1.6 });
      ctx.go(async () => {
        await ctx.wait(160);
        f.pose('idle');
      });
      await arc(ball, toX, toY, ms, lift, 14);
      ball.el.remove();
      then?.();
    };
    const splat = (x, y, n = 16) => {
      ctx.sfx('splat');
      ctx.burst(x, y, { n, colors: ['p-ink', 'p-ink2'], power: 11, gravity: 8, size: 1.5 });
    };
    const wallOf = (f) => (f === A ? wallB : wallA);

    // 1: el ganador tira al muro rival.
    await ctx.at(1800);
    ctx.go(() => throwBall(W, wallOf(W).x + 12, GROUND - 6, 700, 26, () => splat(wallOf(W).x + 12, GROUND - 6)));
    await ctx.at(3200);
    // 2: el perdedor, al muro del ganador.
    ctx.go(() => throwBall(L, wallOf(L).x + 12, GROUND - 6, 700, 26, () => splat(wallOf(L).x + 12, GROUND - 6)));
    await ctx.at(4600);
    // 3: los dos a la vez. El del perdedor pasa por encima; el del ganador le da en la cabeza.
    const head = L.chest();
    ctx.go(() =>
      throwBall(W, head.x, L.y + 4 * S, 720, 30, () => {
        splat(head.x, L.y + 4 * S, 24);
        L.blink(2, 60);
        L.hatFly();
        L.tagOff();
        ctx.go(() => L.glide(L.x + (L.side === 'a' ? -7 : 7), L.y, 340, 4));
        L.tumble(-90, 420);
        ctx.impact({ ms: 120, word: '¡PLAF!' });
      }),
    );
    ctx.go(() => throwBall(L, W.x + W.w / 2, W.y - 36, 760, 40, () => ctx.sfx('whiff')));
    await ctx.at(5900);
    W.pose('idle');
    await ctx.at(6700);
    await ctx.finish();
    ctx.go(() => bounce(W, 3, 3.5));
    await ctx.at(8600);
  },

  // Dos luchadores de sumo se empujan dentro de un aro hasta que uno sale.
  async sumo(ctx) {
    const { A, B, W, L } = ctx;
    // El aro: dos balas de paja en los extremos y una raya en el suelo.
    const ring = ctx.add('', 'duel-ring');
    ring.style.top = U(GROUND);
    ring.style.left = U(40);
    ring.style.width = U(112);
    for (const x of [35.2, 152]) {
      const bale = ctx.add('', 'duel-bale');
      bale.style.transform = T(x, GROUND - 3.2);
    }
    await ctx.intro();
    ctx.stare(1700, 1.08);

    const CA = 66; // donde choca el luchador de la izquierda
    const CB = CA + 25.6; // y el de la derecha, un poco más allá
    await ctx.at(1700);
    ctx.call('¡YA!', { ms: 800 });
    ctx.sfx('go');
    await ctx.at(2400);
    // Embestida: chocan en el centro.
    ctx.go(() => A.glide(CA, A.y, 420, 5));
    await B.glide(CB, B.y, 420, 5);
    A.pose('push');
    B.pose('push');
    ctx.sfx('hit');
    ctx.shake(300, 1.5);
    ctx.burst(CA + 29, A.y + 14, { n: 12, power: 10, size: 1.5 });
    // Forcejeo: se mueven de a poco, el ganador gana terreno.
    const sign = W.side === 'a' ? 1 : -1;
    const moves = [0, -3, 4, -2, 6, 1, 7, 4];
    for (let i = 0; i < moves.length; i++) {
      await ctx.at(3000 + i * 310);
      const d = moves[i] * sign;
      A.x = CA + d;
      B.x = CB + d;
      A.el.style.transform = T(A.x, A.y);
      B.el.style.transform = T(B.x, B.y);
      ctx.shake(120, 0.8);
      if (i % 2) ctx.burst(CA + 29 + d, A.y + 2, { n: 5, power: 7, gravity: 4, size: 1.2 });
      if (i % 3 === 0) ctx.sfx('push');
    }
    await ctx.at(5600);
    // Empujón final: el perdedor sale volando del aro.
    ctx.sfx('go');
    const outX = L.side === 'a' ? 22 : 140;
    ctx.go(() => W.glide(W.x + sign * 34, W.y, 520, 6));
    await L.glide(outX, L.y, 520, 6);
    ctx.burst(L.x + L.w / 2, GROUND - 1, { n: 16, power: 10, gravity: 4, size: 1.4 });
    L.tagOff();
    const fell = L.tumble(-90, 420);
    ctx.impact({ word: '¡FUERA!' });
    await fell;
    await ctx.at(6900);
    W.pose('idle');
    await ctx.finish();
    ctx.go(() => bounce(W, 3, 4));
    await ctx.at(8600);
  },
};

// ---------- el escenario ----------

function scaffold(tie, slotLabel, kind) {
  const [la, lb] = initials(tie.a.name, tie.b.name);
  return `<div class="duel-body">
    <div class="duel-hud"><span>desempate</span><span class="hud-slot">${slotLabel}</span><span class="hud-kind">${DUELS[kind].label.toLocaleLowerCase('es')}</span></div>
    <div class="duel-cam"><div class="duel-arena"></div></div>
    <div class="duel-pulse" hidden></div>
    <div class="duel-title" hidden><i></i><b>EMPATE</b><span style="--n:${('duelo de ' + DUELS[kind].label.toLocaleLowerCase('es')).length}">duelo de ${DUELS[kind].label.toLocaleLowerCase('es')}</span><small>puesto ${slotLabel}</small><i></i></div>
    <p class="duel-call" hidden></p>
    <div class="duel-vs" hidden>VS</div>
    <div class="duel-plates" hidden>
      <p class="plate side-a"><b>${la}</b><span>${tie.a.name}</span></p>
      <p class="plate side-b"><b>${lb}</b><span>${tie.b.name}</span></p>
    </div>
    <div class="duel-win" hidden><small>gana</small><b></b><span></span></div>
  </div>
  <div class="duel-curtain" aria-hidden="true">${'<i></i>'.repeat(9)}</div>`;
}

// root: el <div id="duel">. sound: el módulo de sonido (para los efectos).
export function createDuels({ root, sound }) {
  let run = null;

  function abort() {
    if (!run) return;
    run.dead = true;
    for (const p of run.pending) {
      clearTimeout(p.t);
      p.rej(ABORT);
    }
    run.pending.clear();
    cleanup();
  }

  function cleanup() {
    sound?.duelStop?.();
    root.hidden = true;
    root.className = 'duel';
    root.innerHTML = '';
    run = null;
  }

  // Tapa o destapa con barras que crecen en pasos. dir 'in' (cubre) o 'out' (destapa).
  async function curtain(dir) {
    const bars = [...root.querySelectorAll('.duel-curtain i')];
    const cover = dir === 'cover';
    bars.forEach((b) => (b.style.transformOrigin = cover ? 'top' : 'bottom'));
    await Promise.all(
      bars.map((b, i) =>
        b.animate(
          [{ transform: cover ? 'scaleY(0)' : 'scaleY(1)' }, { transform: cover ? 'scaleY(1)' : 'scaleY(0)' }],
          { duration: 280, delay: i * 8, easing: 'steps(5, end)', fill: 'forwards' },
        ).finished.catch(() => {}),
      ),
    );
  }

  // tie: { duel, a:{name}, b:{name}, winner: 'a'|'b' }. slotLabel: 'J3' o 'A2'. Termina cuando acaba el duelo.
  async function play(tie, slotLabel) {
    abort();
    const kind = tie.duel;
    const script = SCRIPTS[kind];
    if (!script) return;
    const me = {
      dead: false,
      pending: new Set(),
      sound,
      wait(ms) {
        return new Promise((res, rej) => {
          const p = { t: 0, rej };
          p.t = setTimeout(() => {
            me.pending.delete(p);
            res();
          }, ms);
          me.pending.add(p);
        });
      },
    };
    run = me;
    root.className = `duel is-${kind}`;
    root.innerHTML = scaffold(tie, slotLabel, kind);
    root.hidden = false;
    try {
      sound?.fx.duel?.('curtain');
      sound?.duelStart?.(kind);
      await curtain('cover');
      if (me.dead) return;
      root.classList.add('is-on');
      await curtain('reveal');
      if (me.dead) return;
      const ctx = makeContext(root, tie, kind, me);
      const end = DUELS[kind].ms - CURTAIN * 2;
      const started = performance.now();
      await script(ctx);
      // Si el guion terminó antes, espera; los duelos duran siempre lo mismo.
      const left = started + end - performance.now();
      if (left > 0) await me.wait(left);
      sound?.fx.duel?.('curtain');
      await curtain('cover');
      root.classList.remove('is-on');
      await curtain('reveal');
    } catch (e) {
      if (e !== ABORT) console.error(e);
    } finally {
      if (run === me) cleanup();
    }
  }

  return {
    play,
    abort,
    get busy() {
      return Boolean(run);
    },
    kinds: Object.keys(SCRIPTS),
  };
}
