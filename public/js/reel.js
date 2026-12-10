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

const HALF = 'translateY(calc(var(--rh) * -0.5))';

/**
 * kind: 'game' | 'player'
 * target: { text, addr? }  fillers: [{ text, addr? }]
 * onRow(p): (opcional) se llama cada vez que una fila nueva pasa por la ventana mientras gira; p (0 a 1) es cuánto
 *      del giro va, para que el sonido suba de tono al frenar. Con movimiento reducido no se llama nunca.
 * tie: { a, b } (opcional) la ruleta se queda atascada entre dos nombres, a medio camino, hasta que `respin`
 *      la hace girar de nuevo (siempre hacia abajo) y se queda en el ganador.
 */
export function createReel({ kind, target, fillers, durationMs, travel = 28, data = {}, tie = null, onRow = null }) {
  const pick = sampler(fillers.length ? fillers : [target]);
  const items = tie ? [pick(), tie.a, tie.b, pick(), ...Array.from({ length: travel }, pick)] : [pick(), target, pick(), ...Array.from({ length: travel }, pick)];
  let tied = Boolean(tie);
  const el = document.createElement('div');
  el.className = `reel reel--${kind}`;
  el.dataset.state = 'idle';
  for (const [k, v] of Object.entries(data)) el.dataset[k] = v;
  el.innerHTML = `<div class="win"><div class="strip">${items.map((it, i) => cellHtml(kind, it, i === 1 || (tie && i === 2)).s).join('')}</div></div>`;
  const strip = el.querySelector('.strip');
  const shift = items.length - ROWS;
  let anim = null;

  // Cuenta las filas que van pasando según el avance real de la animación (ya con la curva de frenado), así que
  // los clics se espacian solos: rápidos al principio, lentos al final. Una pantalla que entra tarde no los
  // dispara de golpe: empieza a contar desde donde va.
  function watchRows(a, rows) {
    if (!onRow || motionReduced()) return;
    const at = () => Math.min(1, Math.max(0, a.effect?.getComputedTiming().progress ?? 0));
    let seen = Math.floor(at() * rows);
    const frame = () => {
      if (anim !== a || a.playState === 'finished' || a.playState === 'idle') return; // 'pending' en el primer cuadro: sigue
      const p = at();
      const n = Math.floor(p * rows);
      if (n > seen) {
        seen = n;
        onRow(p);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  function land() {
    anim?.cancel();
    anim = null;
    strip.style.transform = tied ? HALF : '';
    el.dataset.state = tied ? 'tied' : 'landed';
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
      anim = strip.animate([{ transform: from }, { transform: tied ? HALF : 'translateY(0)' }], {
        duration: durationMs,
        easing: EASE,
        fill: 'forwards',
      });
      anim.currentTime = Math.max(0, elapsed);
      watchRows(anim, tied ? shift - 0.5 : shift);
      return anim.finished.then(land, () => {});
    },
    land,
    // Después del duelo: gira otra vez, de arriba hacia abajo, y se queda en el ganador.
    respin(winner, ms = 1800) {
      anim?.cancel();
      anim = null;
      tied = false;
      const next = [pick(), winner, pick(), ...Array.from({ length: 10 }, pick)];
      strip.innerHTML = next.map((it, i) => cellHtml(kind, it, i === 1).s).join('');
      if (motionReduced() || ms <= 0) {
        land();
        return Promise.resolve();
      }
      el.dataset.state = 'spinning';
      const from = `translateY(calc(var(--rh) * ${-(next.length - ROWS)}))`;
      strip.style.transform = from;
      anim = strip.animate([{ transform: from }, { transform: 'translateY(0)' }], { duration: ms, easing: EASE, fill: 'forwards' });
      watchRows(anim, next.length - ROWS);
      return anim.finished.then(land, () => {});
    },
    destroy() {
      anim?.cancel();
      el.remove();
    },
  };
}

