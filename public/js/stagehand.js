// El tramoyista de los sucesos al azar: lo que necesita un guion para poner actores y objetos en la capa de
// /pantalla, esperar, moverlos y recogerlo todo.
//
// Cada suceso recibe un tramoyista propio (`S`). Todo lo que crea queda anotado, así que `S.abort()` lo
// quita de golpe: cancela las animaciones, apaga las esperas y borra los elementos. Las esperas y animaciones
// de `S` lanzan ABORT cuando eso pasa; el suceso termina solo y `run()` se traga ese error.
//
// Medidas: u es la unidad de la pantalla (1/192 del ancho del escenario); y se cuenta hacia arriba desde el piso.

import { makeActor, PX } from './cast.js';
import { svgInner, size } from './sprites.js';
import { unitPx, within, rand } from './particles.js';

export const ABORT = Symbol('abort');
export const FLOOR = 0.2; // donde pisan los actores, en u sobre el borde de abajo
export const STAGE_W = 192;
export const STAGE_H = 108;

export function createStagehand(layer, { fx = {} } = {}) {
  let dead = false;
  const nodes = new Set();
  const wakers = new Set();

  const track = (node) => {
    nodes.add(node);
    return node;
  };

  const S = {
    layer,
    get dead() {
      return dead;
    },
    get u() {
      return unitPx(layer);
    },
    // efectos de sonido del suceso: S.sfx('bells')
    sfx(name) {
      if (!dead) fx.skit?.(name);
    },
    rand,

    // ---------- tiempo ----------

    sleep(ms) {
      return new Promise((resolve, reject) => {
        if (dead) return reject(ABORT);
        const wake = () => {
          clearTimeout(t);
          wakers.delete(wake);
          reject(ABORT);
        };
        const t = setTimeout(() => {
          wakers.delete(wake);
          resolve();
        }, ms);
        wakers.add(wake);
      });
    },
    // Una animación que se espera. Devuelve la animación (para cancelarla si dejó `fill: forwards`).
    async anim(el, frames, opts) {
      if (dead) throw ABORT;
      const a = el.animate(frames, opts);
      await a.finished.catch(() => {});
      if (dead) throw ABORT;
      return a;
    },
    // Una animación que no se espera.
    play(el, frames, opts) {
      if (dead) return null;
      return el.animate(frames, opts);
    },
    // Corre algo en paralelo. Si se aborta, el error se pierde en silencio; si no, se espera con `await`.
    async bg(fn) {
      try {
        await fn();
      } catch (e) {
        if (e !== ABORT) console.warn('suceso', e);
      }
    },
    // Repite fn cada `ms` hasta que se aborte o fn devuelva false. Devuelve una función que lo detiene.
    every(ms, fn) {
      const id = setInterval(() => {
        if (dead || fn() === false) clearInterval(id);
      }, ms);
      wakers.add(() => clearInterval(id));
      return () => clearInterval(id);
    },

    // ---------- elementos ----------

    add(node, parent = layer) {
      parent.append(node);
      return track(node);
    },
    // Un actor (Claude, Codex, la profesora...). Sus esperas lanzan ABORT si se aborta mientras caminaba.
    actor(kind, opts) {
      const a = makeActor(layer, kind, opts);
      track(a.el);
      for (const m of ['walk', 'slide', 'hop']) {
        const f = a[m];
        a[m] = async (...args) => {
          if (dead) throw ABORT;
          await f(...args);
          if (dead) throw ABORT;
        };
      }
      return a;
    },
    // Un objeto dibujado con una rejilla de caracteres. x e y son la esquina de abajo a la izquierda, en u;
    // y cuenta desde el piso.
    prop(rows, { px = PX, x = 0, y = 0, cls = '', parent = layer } = {}) {
      const d = size(rows);
      const el = document.createElement('div');
      el.className = `prop ${cls}`.trim();
      el.innerHTML = `<svg viewBox="0 0 ${d.w} ${d.h}">${svgInner(rows)}</svg>`;
      const svg = el.firstElementChild;
      const p = {
        el,
        w: d.w * px,
        h: d.h * px,
        px,
        // pone la esquina inferior izquierda en (x, y)
        at(nx, ny = p.y) {
          p.x = nx;
          p.y = ny;
          el.style.left = `calc(var(--u) * ${nx})`;
          el.style.bottom = `calc(var(--u) * ${ny + FLOOR})`;
          return p;
        },
        // cambia de dibujo; si cambia la medida (el matamoscas girado), el ancho se ajusta
        draw(next) {
          const nd = size(next);
          svg.setAttribute('viewBox', `0 0 ${nd.w} ${nd.h}`);
          svg.innerHTML = svgInner(next);
          p.w = nd.w * px;
          p.h = nd.h * px;
          if (el.style.width.endsWith('%')) return; // montado en un actor: el ancho es un porcentaje
          el.style.width = `calc(var(--u) * ${p.w})`;
        },
        // mira a la derecha (1) o a la izquierda (-1): el dibujo se voltea, la caja no
        face(dir) {
          svg.style.transform = dir === 1 ? '' : 'scaleX(-1)';
        },
        show(on = true) {
          el.hidden = !on;
          return p;
        },
        remove() {
          nodes.delete(el);
          el.remove();
        },
      };
      el.style.width = `calc(var(--u) * ${p.w})`;
      p.at(x, y);
      parent.append(el);
      track(el);
      return p;
    },
    // Texto suelto. size en u; font: 'game' (Press Start 2P, múltiplos de 0.8u) o 'text' (VT323).
    // Lleva una placa oscura detrás para leerse sobre las cifras blancas del contador.
    text(str, { x = 0, y = 0, size: sz = 2.4, font = 'game', center = true, cls = '' } = {}) {
      const el = document.createElement('div');
      el.className = `cast-text is-${font} has-plate ${cls}`.trim();
      el.textContent = str;
      el.style.fontSize = `calc(var(--u) * ${sz})`;
      el.style.left = `calc(var(--u) * ${x})`;
      el.style.bottom = `calc(var(--u) * ${y + FLOOR})`;
      if (center) el.style.transform = 'translateX(-50%)';
      layer.append(el);
      track(el);
      return el;
    },
    // Un cartelito de protesta: tablero blanco con letras oscuras y un palo. lines: ['QUIERO', 'MI MEET'].
    sign(lines, { size: sz = 1.6, stick = 2.4 } = {}) {
      const el = document.createElement('div');
      el.className = 'sign';
      el.innerHTML = `<div class="sign-in"><b style="font-size:calc(var(--u) * ${sz})">${lines.map((l) => `<span>${l}</span>`).join('')}</b><i style="height:calc(var(--u) * ${stick})"></i></div>`;
      track(el);
      return el;
    },
    // Pone un objeto sobre un actor (en la mano, sobre la cabeza). left y bottom son medidas de CSS relativas al
    // actor: `calc(100% + var(--u) * 3)`. space: 'bob' (se voltea y salta con él) o 'actor' (no se voltea).
    mount(actor, thing, { left = '0', bottom = '0', space = 'bob' } = {}) {
      const node = thing.el ?? thing;
      node.style.left = left;
      node.style.bottom = bottom;
      actor.mount(node, space);
      return thing;
    },
    // Dónde está un elemento ahora, en u de la capa (y cuenta hacia arriba desde el piso).
    rectU(el) {
      const r = within(layer, el);
      const u = unitPx(layer);
      const h = layer.getBoundingClientRect().height;
      return { x: r.x / u, y: (h - r.y - r.h) / u - FLOOR, w: r.w / u, h: r.h / u };
    },
    // Quita un elemento antes de tiempo.
    drop(node) {
      nodes.delete(node);
      node.remove();
    },

    // ---------- efectos de escena ----------

    // El suelo tiembla: sacude todo el escenario (no solo la capa).
    shake(ms = 420, amp = 0.9) {
      const stage = layer.parentElement;
      const u = unitPx(layer);
      const n = Math.max(3, Math.round(ms / 60));
      const frames = Array.from({ length: n + 1 }, (_, i) => ({
        transform: i === n ? 'translate(0, 0)' : `translate(${(i % 2 ? 1 : -1) * amp * u * (1 - i / n)}px, ${(i % 3 ? 0.5 : -0.5) * amp * u * (1 - i / n)}px)`,
      }));
      stage.animate(frames, { duration: ms, easing: 'steps(1, end)' });
    },
    // Un fogonazo de pantalla completa (el chasquido, el golpe del hongo).
    flash(ms = 360, tone = 'ink') {
      const el = document.createElement('div');
      el.className = `cast-flash is-${tone}`;
      layer.append(el);
      track(el);
      // Dos destellos como mucho en el tiempo que dura (menos de tres por segundo) y el primero no llega a blanco pleno.
      const a = el.animate([{ opacity: 0.8 }, { opacity: 0 }, { opacity: 0.35 }, { opacity: 0 }], { duration: ms, easing: 'steps(1, end)', fill: 'forwards' });
      a.finished.then(() => S.drop(el), () => S.drop(el));
    },
    // Convierte a un actor en polvo: un cuadrado por cada píxel de su dibujo, que se lleva el viento.
    dust(actor, rows, { cls = 'p-claude', wind = 1 } = {}) {
      const r = within(layer, actor.el);
      const u = unitPx(layer);
      const w = rows[0].length;
      const px = r.w / w;
      actor.visible(false);
      rows.forEach((row, ry) => {
        [...row].forEach((ch, cx) => {
          if (ch === '.') return;
          const c = document.createElement('i');
          c.className = `chunk ${cls}`;
          // el dibujo ya viene volteado si el actor mira a la izquierda
          const gx = actor.dir === 1 ? cx : w - 1 - cx;
          Object.assign(c.style, { left: `${r.x + gx * px}px`, top: `${r.y + ry * px}px`, width: `${px}px`, height: `${px}px` });
          layer.append(c);
          const delay = (gx / w) * 520 * (wind === 1 ? 1 : -1) + rand(0, 120);
          c.animate(
            [
              { transform: 'translate(0, 0)', opacity: 1, offset: 0 },
              { transform: `translate(${wind * rand(2, 6) * u}px, ${-rand(0.5, 3) * u}px)`, opacity: 1, offset: 0.45 },
              { transform: `translate(${wind * rand(9, 20) * u}px, ${-rand(4, 12) * u}px)`, opacity: 0, offset: 1 },
            ],
            { duration: rand(1000, 1700), delay: Math.max(0, delay), easing: 'steps(9, end)', fill: 'both' },
          ).finished.then(() => c.remove(), () => c.remove());
        });
      });
    },

    // ---------- trayectos ----------

    // Mueve un objeto (puesto con .at(0, 0) o con transform libre) por una lista de puntos {x, y}, en u. Cada tramo
    // se corta en dos pasos para que vuele a saltos, como un sprite. ms es el total.
    async fly(p, pts, ms, { steps = 2 } = {}) {
      const at = (q) => `translate(calc(var(--u) * ${q.x}), calc(var(--u) * ${-q.y}))`;
      const frames = pts.map((q, i) => ({ transform: at(q), offset: i / (pts.length - 1), easing: `steps(${steps}, end)` }));
      const a = await S.anim(p.el, frames, { duration: ms, fill: 'forwards' });
      return a;
    },

    // ---------- cierre ----------

    abort() {
      if (dead) return;
      dead = true;
      wakers.forEach((w) => w());
      wakers.clear();
      for (const n of nodes) {
        n.getAnimations?.({ subtree: true }).forEach((a) => a.cancel());
        n.remove();
      }
      nodes.clear();
    },
    // Recoge lo que quedó (el suceso terminó solo).
    cleanup() {
      S.abort();
    },
  };
  return S;
}
