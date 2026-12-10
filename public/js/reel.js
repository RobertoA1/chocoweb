// Ruleta tipo tragamonedas. Solo se mueve en vertical y de arriba hacia abajo.
//
// La tira lleva: [relleno, RESULTADO, relleno, ...más relleno]. La ventana muestra 3 filas y el resultado
// queda en la del medio. La tira empieza desplazada hacia arriba y baja hasta 0, así que los nombres caen.

import { html, nameParts } from './dom.js';

const EASE = 'cubic-bezier(0.14, 0.82, 0.2, 1)';
const ROWS = 3;

export function motionReduced() {
  const forced = new URLSearchParams(location.search).get('motion') === 'full';
  return !forced && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function cellHtml(kind, item, hit) {
  const cls = hit ? 'cell is-target' : 'cell';
  if (kind === 'game') {
    return html`<div class="${cls}" style="--len:${Math.max(item.text.length, 12)}"><span class="addr">${item.addr}</span><span class="name">${item.text}</span></div>`;
  }
  const [first, last] = nameParts(item.text);
  return html`<div class="${cls}"><span class="name"><span class="first">${first}</span><span class="last">${last}</span></span>${item.addr ? html`<span class="addr">${item.addr}</span>` : ''}</div>`;
}

function sampler(pool) {
  let prev = -1;
  return () => {
    if (pool.length === 1) return pool[0];
    let i;
    do i = Math.floor(Math.random() * pool.length);
    while (i === prev);
    prev = i;
    return pool[i];
  };
}

/**
 * kind: 'game' | 'player'
 * target: { text, addr? }  fillers: [{ text, addr? }]
 */
export function createReel({ kind, target, fillers, durationMs, travel = 28, data = {} }) {
  const pick = sampler(fillers.length ? fillers : [target]);
  const items = [pick(), target, pick(), ...Array.from({ length: travel }, pick)];
  const el = document.createElement('div');
  el.className = `reel reel--${kind}`;
  el.dataset.state = 'idle';
  for (const [k, v] of Object.entries(data)) el.dataset[k] = v;
  el.innerHTML = `<div class="win"><div class="strip">${items.map((it, i) => cellHtml(kind, it, i === 1).s).join('')}</div></div>`;
  const strip = el.querySelector('.strip');
  const shift = items.length - ROWS;
  let anim = null;

  function land() {
    anim?.cancel();
    anim = null;
    strip.style.transform = '';
    el.dataset.state = 'landed';
  }

  return {
    el,
    durationMs,
    // elapsed: cuánto del giro ya pasó (para pantallas que entran tarde).
    play(elapsed = 0) {
      if (motionReduced() || elapsed >= durationMs) {
        land();
        return Promise.resolve();
      }
      el.dataset.state = 'spinning';
      const from = `translateY(calc(var(--rh) * ${-shift}))`;
      strip.style.transform = from;
      anim = strip.animate([{ transform: from }, { transform: 'translateY(0)' }], {
        duration: durationMs,
        easing: EASE,
        fill: 'forwards',
      });
      anim.currentTime = Math.max(0, elapsed);
      return anim.finished.then(land, () => {});
    },
    land,
    destroy() {
      anim?.cancel();
      el.remove();
    },
  };
}

