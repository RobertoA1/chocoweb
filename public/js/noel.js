// Navidad en /pantalla: nieve que cae y una guirnalda de luces en el borde de arriba.
// Todo se dibuja en un canvas de 384×216 (2 píxeles por unidad) que se amplía sin suavizar, y se repinta
// 12 veces por segundo: la nieve avanza a saltos, las luces se prenden por turnos.
//
// La nieve queda detrás del contenido (el canvas va primero en el escenario y no recibe clics), así que
// nunca tapa un texto. La guirnalda vive en los primeros 3u de arriba, encima del marco, sin tocarlo.

const W = 384;
const H = 216;
const FPS = 12;
const rand = (a, b) => a + Math.random() * (b - a);

export function createNoel({ canvas }) {
  const ctx = canvas.getContext('2d');
  let timer = 0;
  let on = false;
  let still = false; // sin movimiento: solo la guirnalda quieta
  let storm = 0; // ventisca: hasta cuándo (performance.now)
  let flakes = [];
  let t0 = 0;
  const css = getComputedStyle(canvas);
  const color = (name, fallback) => css.getPropertyValue(name).trim() || fallback;

  const flake = (anywhere = true) => ({
    x: rand(0, W),
    y: anywhere ? rand(0, H) : rand(-10, 0),
    vy: rand(7, 18),
    vx: rand(-2, 2),
    s: Math.random() < 0.18 ? 2 : 1,
    a: [0.35, 0.55, 0.8][Math.floor(Math.random() * 3)],
  });

  function reset() {
    flakes = Array.from({ length: 80 }, () => flake());
  }

  // La guirnalda: cuatro arcos de lado a lado, con foco cada 11 píxeles.
  const bulbs = [];
  (function layout() {
    const arcs = 4;
    const x0 = 6;
    const x1 = W - 6;
    const per = (x1 - x0) / arcs;
    let i = 0;
    for (let a = 0; a < arcs; a++) {
      for (let k = 0; k <= 5; k++) {
        if (k === 5 && a < arcs - 1) continue; // el último de un arco es el primero del siguiente
        const t = k / 5;
        const x = Math.round(x0 + a * per + t * per);
        const y = Math.round(1 + 2 * Math.sin(Math.PI * t));
        bulbs.push({ x, y, i: i++ });
      }
    }
  })();

  function paintGarland(t) {
    const wire = color('--line-strong', '#777');
    const hues = [color('--noel-red', '#e0483a'), color('--noel-green', '#3fae6a'), color('--ink', '#faf8f3')];
    const dim = color('--ink-3', '#aaa');
    ctx.globalAlpha = 1;
    ctx.fillStyle = wire;
    // el cable: un píxel por columna siguiendo los arcos
    const arcs = 4;
    const per = (W - 12) / arcs;
    for (let x = 6; x <= W - 6; x++) {
      const t01 = ((x - 6) % per) / per;
      ctx.fillRect(x, Math.round(2 * Math.sin(Math.PI * t01)), 1, 1);
    }
    const phase = still ? 0 : Math.floor(t / 600);
    for (const b of bulbs) {
      const lit = (b.i + phase) % 3 !== 0;
      ctx.fillStyle = lit ? hues[b.i % 3] : dim;
      ctx.globalAlpha = lit ? 1 : 0.35;
      ctx.fillRect(b.x - 1, b.y + 1, 3, 3); // foco
      ctx.fillRect(b.x, b.y, 1, 1); // casquillo
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    ctx.clearRect(0, 0, W, H);
    const t = now - t0;
    const stormy = now < storm;
    ctx.fillStyle = color('--ink', '#faf8f3');
    if (!still) {
      const want = stormy ? 260 : 80;
      while (flakes.length < want) flakes.push(flake(false));
      const dt = 1 / FPS;
      for (const f of flakes) {
        f.y += f.vy * dt * (stormy ? 3.2 : 1);
        f.x += (f.vx + (stormy ? -26 : Math.sin(t / 900 + f.y / 30) * 3)) * dt;
        if (f.y > H || f.x < -4) {
          if (flakes.length > 80 && !stormy) f.dead = true;
          else {
            f.y = rand(-8, 0);
            f.x = stormy ? rand(0, W + 60) : rand(0, W);
          }
        }
        ctx.globalAlpha = f.a;
        ctx.fillRect(Math.floor(f.x), Math.floor(f.y), f.s, f.s);
      }
      if (!stormy && flakes.length > 80) flakes = flakes.filter((f) => !f.dead);
      ctx.globalAlpha = 1;
    }
    paintGarland(t);
  }

  function start() {
    if (timer) return;
    t0 = performance.now();
    reset();
    frame(t0);
    if (!still) timer = setInterval(() => frame(performance.now()), 1000 / FPS);
    else timer = -1;
  }

  function stop() {
    if (timer > 0) clearInterval(timer);
    timer = 0;
    ctx.clearRect(0, 0, W, H);
  }

  return {
    // on: ¿tema encendido? calm: con movimiento reducido solo queda la guirnalda quieta.
    set(next, { calm = false } = {}) {
      if (next === on && still === calm) return;
      on = next;
      still = calm;
      stop();
      canvas.hidden = !on;
      if (on) start();
    },
    // Ventisca por `ms` milisegundos.
    blizzard(ms) {
      if (!on || still) return;
      storm = performance.now() + ms;
    },
    get on() {
      return on;
    },
  };
}
