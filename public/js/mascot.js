// Las mascotas de /pantalla.
//
//   Claude: una criatura pixel terracota, de cuerpo rectangular, brazos cortos y ojos de ranura. Cruza el pie de
//           la pantalla de vez en cuando, con algún salto y un parpadeo. A veces lleva un gorro de Navidad.
//   Codex:  una nube blanca con la cara de un prompt (>_), dibujada mirando a la izquierda. Solo sale cuando le
//           toca pelear con Claude.
//
// Los sprites viven en sprites.js y el actor que camina, salta y lleva cosas en cast.js (lo comparten los
// sucesos largos de skits.js). Aquí está el comportamiento: cuándo salen, cómo caminan y la pelea.
// Todo ocurre en una capa transparente que cubre el escenario, no recibe clics y recorta lo que se sale.
// En la cuenta final (faltan 5 minutos o menos) Claude pasa más seguido y corre.

import { makeActor, HAT_INNER, DIM, PX, tx, lift, settle } from './cast.js';
import { burst, pow, within, unitPx, rand, sleep } from './particles.js';

// opts.layer: capa del escenario. opts.canGo(): ¿es buen momento? opts.hat(): ¿esta vez lleva gorro?
// opts.fx: { appear, hop, hit, boom } efectos de sonido. opts.first: segundos hasta el primer cruce.
export function createMascots({ layer, canGo, hat = () => false, fx = {}, first = [28, 48] }) {
  const claude = makeActor(layer, 'claude');
  const codex = makeActor(layer, 'codex');
  let tense = false;
  let enabled = true;
  let alive = true;
  let busy = false;
  let timer = 0;
  let dueAt = 0; // cuándo toca el próximo cruce

  // ---------- cruce ----------

  async function pass() {
    busy = true;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const speed = tense ? 40 : 22; // unidades por segundo
    const stride = tense ? 90 : 150; // ms entre cuadros de la caminata
    const from = dir === 1 ? -14 : 194;
    const to = dir === 1 ? 194 : -14;
    const ms = (Math.abs(to - from) / speed) * 1000;
    claude.face(dir);
    claude.wear(hat());
    claude.place(from);
    claude.visible(true);
    fx.appear?.();

    // Saltos y parpadeo caen en momentos al azar del cruce.
    const timers = [];
    const hops = Math.random() < 0.6 ? (tense ? 1 : 1 + Math.floor(Math.random() * 2)) : 0;
    for (let i = 0; i < hops; i++) {
      timers.push(
        setTimeout(async () => {
          if (claude.hold) return;
          claude.hold = true;
          fx.hop?.();
          claude.show('jump');
          await claude.hop(tense ? 2.6 : 3.4);
          claude.hold = false;
        }, rand(0.2, 0.8) * ms),
      );
    }
    timers.push(
      setTimeout(async () => {
        if (claude.hold) return;
        claude.hold = true;
        claude.show('blink');
        await sleep(220);
        claude.hold = false;
      }, rand(0.15, 0.85) * ms),
    );

    await claude.walk(to, { speed, stride });
    timers.forEach(clearTimeout);
    claude.hold = false;
    claude.visible(false);
    busy = false;
  }

  // ---------- pelea ----------
  // Claude entra por la izquierda y Codex por la derecha. Codex le pega dos o tres veces (Claude sale
  // despedido, y si llevaba gorro se le vuela). Claude se enoja, lo embiste y lo manda fuera de la pantalla.

  async function fight() {
    busy = true;
    const u = unitPx(layer);
    const cw = DIM.claude.w * PX; // ancho de Claude en u
    const cx = 64; // dónde se planta Claude
    const dx = cx + cw - 0.4; // Codex, de modo que el brazo estirado roce a Claude
    const blows = Math.random() < 0.5 ? 2 : 3;

    claude.face(1);
    claude.wear(hat());
    claude.place(-16);
    claude.visible(true);
    codex.place(196);
    codex.visible(true);
    fx.appear?.();

    await Promise.all([claude.walk(cx, { speed: 30 }), sleep(900).then(() => codex.walk(dx, { speed: 32 }))]);
    claude.show('stand');
    codex.show('stand');
    await sleep(450);

    for (let i = 0; i < blows; i++) {
      codex.show('punch');
      await sleep(150);
      // el golpe
      fx.hit?.();
      claude.show('hurt');
      claude.flash(160);
      const r = within(layer, claude.el);
      pow(layer, r.x + r.w * 0.92, r.y + r.h * 0.55);
      if (i === 0 && claude.wearing) flyOffHat();
      const back = i === blows - 1 ? 9 : 4.5;
      await claude.slide(cx - back, 230, 3);
      codex.show('stand');
      await sleep(260);
      claude.show('stand');
      await claude.slide(cx, 300, 3);
      await sleep(i === blows - 1 ? 150 : 380);
    }

    // Claude se enoja: tiembla, embiste y Codex sale volando.
    claude.hold = true;
    claude.show('blink');
    for (let k = 0; k < 5; k++) {
      claude.el.style.transform = tx(cx + (k % 2 ? 0.5 : -0.5));
      await sleep(70);
    }
    claude.place(cx);
    claude.show('jump');
    await claude.slide(dx - cw + 1.4, 190, 3);
    fx.boom?.();
    const r2 = within(layer, codex.el);
    pow(layer, r2.x + r2.w * 0.2, r2.y + r2.h * 0.5, { colors: ['p-ink', 'p-claude', 'p-ink'], size: 1.8 });
    burst(layer, r2.x + r2.w * 0.4, r2.y + r2.h * 0.5, { n: 14, colors: ['p-ink', 'p-claude'], size: 1.2, power: 10, up: 0.8, gravity: 9 });
    const fly = codex.el.animate([{ transform: tx(dx) }, { transform: `${tx(dx + 8)} ${lift(9)}`, offset: 0.25 }, { transform: `${tx(214)} ${lift(2)}` }], {
      duration: 900,
      easing: 'steps(10, end)',
      fill: 'forwards',
    });
    await sleep(350);
    claude.show('stand');
    claude.hold = false;
    // un brinco de victoria, dos veces
    for (let k = 0; k < 2; k++) {
      fx.hop?.();
      claude.hold = true;
      claude.show('jump');
      await claude.hop(3.4, 380);
      claude.hold = false;
      claude.show('stand');
    }
    await settle(fly);
    fly.cancel();
    codex.visible(false);
    codex.place(196);

    // se va caminando hacia la izquierda
    claude.face(-1);
    await claude.walk(-16, { speed: 30 });
    claude.visible(false);
    claude.face(1);
    busy = false;
  }

  // El gorro de Claude se desprende y cae al suelo.
  function flyOffHat() {
    const r = within(layer, claude.hatEl);
    const h = document.createElement('div');
    h.className = 'hat-fly';
    h.style.left = `${r.x}px`;
    h.style.top = `${r.y}px`;
    h.style.width = `${r.w}px`;
    h.innerHTML = `<svg viewBox="0 0 ${DIM.hat.w} ${DIM.hat.h}">${HAT_INNER}</svg>`;
    layer.append(h);
    claude.wear(false);
    const u = unitPx(layer);
    const floor = layer.getBoundingClientRect().height - r.h - 0.2 * u - r.y;
    h.animate(
      [
        { transform: 'translate(0, 0)', offset: 0 },
        { transform: `translate(${-5 * u}px, ${-9 * u}px)`, offset: 0.4 },
        { transform: `translate(${-12 * u}px, ${floor}px)`, offset: 1 },
      ],
      { duration: 900, easing: 'steps(9, end)', fill: 'forwards' },
    );
    setTimeout(() => h.animate([{ opacity: 1 }, { opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 500, easing: 'steps(1, end)', fill: 'forwards' }).finished.then(() => h.remove(), () => h.remove()), 5200);
  }

  // ---------- horario ----------

  function next(range) {
    clearTimeout(timer);
    if (!alive) return;
    const wait = rand(range[0], range[1]) * 1000;
    dueAt = Date.now() + wait;
    timer = setTimeout(async () => {
      if (!alive) return;
      if (!enabled || busy || document.hidden || !canGo()) {
        next([4, 9]); // reintenta en unos segundos
        return;
      }
      await pass();
      next(tense ? [22, 45] : [70, 150]);
    }, wait);
  }

  next(first);

  return {
    get busy() {
      return busy;
    },
    // En la cuenta final pasa más seguido: si faltaba mucho para el próximo, lo adelanta.
    setTense(on) {
      if (on === tense) return;
      tense = on;
      if (on && !busy && dueAt - Date.now() > 20000) next([8, 20]);
    },
    // Las sorpresas se pueden apagar desde /control.
    setEnabled(on) {
      enabled = on;
    },
    fight() {
      if (busy) return Promise.resolve(false);
      return fight().then(() => true);
    },
    destroy() {
      alive = false;
      clearTimeout(timer);
      for (const a of [claude, codex]) {
        a.el.getAnimations?.().forEach((x) => x.cancel());
        a.el.remove();
      }
    },
  };
}
