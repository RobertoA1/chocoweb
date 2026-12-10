// El elenco de /pantalla: cada personaje es un «actor» que camina, salta, se voltea y puede llevar cosas.
// Lo usan las mascotas que cruzan el pie de la pantalla (mascot.js) y los sucesos al azar (skits.js).
//
// Un actor es un <div class="actor"> con tres capas: .flip (lo voltea cuando mira a la izquierda), .bob (lo que
// salta) y el <svg> del cuadro actual. Un objeto que lleva en la mano va dentro de .bob (se voltea y salta con
// él); lo que no debe verse al revés (un cartel con texto) va directo en el actor.

import { CLAUDE, HAT, CODEX, svgInner, size } from './sprites.js';
import { TEACHER, SANTA } from './skit-art.js';

export const PX = 0.7; // lado de un píxel del sprite, en unidades de pantalla

const frames = (set) => Object.fromEntries(Object.entries(set).map(([k, rows]) => [k, svgInner(rows)]));
const SETS = { claude: CLAUDE, codex: CODEX, teacher: TEACHER, santa: SANTA };
export const FRAMES = Object.fromEntries(Object.entries(SETS).map(([k, set]) => [k, frames(set)]));
export const HAT_INNER = svgInner(HAT);
export const DIM = { ...Object.fromEntries(Object.entries(SETS).map(([k, set]) => [k, size(set.stand)])), hat: size(HAT) };

export const tx = (x) => `translateX(calc(var(--u) * ${x}))`;
export const lift = (y) => `translateY(calc(var(--u) * ${-y}))`;
export const settle = (anim) => anim.finished.catch(() => {});

// kind: 'claude', 'codex', 'teacher' (Claude con anteojos) o 'santa' (Claude con barba). px: lado de un píxel en u.
export function makeActor(layer, kind, { px = PX } = {}) {
  const set = FRAMES[kind];
  const d = DIM[kind];
  const el = document.createElement('div');
  el.className = `actor ${kind}`;
  el.hidden = true;
  el.style.width = `calc(var(--u) * ${d.w * px})`;
  const hatSvg = kind === 'codex' ? '' : `<svg class="hat" viewBox="0 0 ${DIM.hat.w} ${DIM.hat.h}" hidden>${HAT_INNER}</svg>`;
  el.innerHTML = `<div class="flip"><div class="bob">${hatSvg}<svg class="body" viewBox="0 0 ${d.w} ${d.h}">${set.stand}</svg></div></div>`;
  layer.append(el);
  const body = el.querySelector('.body');
  const hatEl = el.querySelector('.hat');
  const flip = el.querySelector('.flip');
  const bob = el.querySelector('.bob');
  const a = {
    el,
    bob,
    hatEl,
    px,
    w: d.w * px, // ancho en u
    h: d.h * px, // alto del cuerpo en u
    x: -40,
    dir: 1,
    hold: false, // mientras es true, la caminata no cambia el cuadro
    show(name) {
      body.innerHTML = set[name];
    },
    place(x) {
      a.x = x;
      el.style.transform = tx(x);
    },
    face(dir) {
      a.dir = dir;
      flip.style.transform = dir === 1 ? '' : 'scaleX(-1)';
    },
    wear(on) {
      // un <svg> no tiene la propiedad `hidden`: hay que usar el atributo
      if (hatEl) hatEl.toggleAttribute('hidden', !on);
    },
    get wearing() {
      return Boolean(hatEl) && !hatEl.hasAttribute('hidden');
    },
    visible(on) {
      el.hidden = !on;
    },
    // Cambia de tamaño sin tocar el dibujo: el <svg> se estira con el ancho. k = 1 es el normal.
    resize(k) {
      a.w = d.w * px * k;
      a.h = d.h * px * k;
      el.style.width = `calc(var(--u) * ${a.w})`;
    },
    // Pone un objeto sobre el actor. 'bob' (por defecto): se voltea y salta con él. 'actor': no se voltea.
    mount(node, space = 'bob') {
      (space === 'bob' ? bob : el).append(node);
      return node;
    },
    // Camina hasta x (en u) alternando los dos cuadros de la caminata.
    async walk(to, { speed = 22, stride = 150 } = {}) {
      const from = a.x;
      const ms = (Math.abs(to - from) / speed) * 1000;
      const n = Math.max(2, Math.round(ms / stride));
      const anim = el.animate([{ transform: tx(from) }, { transform: tx(to) }], { duration: ms, easing: `steps(${n}, end)`, fill: 'forwards' });
      let k = 0;
      a.show('stepA');
      const t = setInterval(() => {
        k++;
        if (!a.hold) a.show(k % 2 ? 'stepB' : 'stepA');
        a.onStep?.(k);
      }, stride);
      await settle(anim);
      clearInterval(t);
      a.place(to);
      anim.cancel();
    },
    // Se desliza hasta x sin caminar (golpes, embestidas).
    async slide(to, ms, steps = 4) {
      const from = a.x;
      const anim = el.animate([{ transform: tx(from) }, { transform: tx(to) }], { duration: ms, easing: `steps(${steps}, end)`, fill: 'forwards' });
      await settle(anim);
      a.place(to);
      anim.cancel();
    },
    async hop(rise = 3.4, ms = 420) {
      await settle(bob.animate([{ transform: 'translateY(0)' }, { transform: lift(rise) }, { transform: 'translateY(0)' }], { duration: ms, easing: 'steps(4, end)' }));
    },
    flash(ms = 150) {
      el.classList.add('is-hit');
      setTimeout(() => el.classList.remove('is-hit'), ms);
    },
  };
  return a;
}
