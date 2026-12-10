// El rebote del logo de DVD, con la esquina asegurada.
//
// Solo hay cuentas: nada de DOM ni de reloj, para probarlo con node. La idea es desdoblar las paredes.
// Un logo que rebota en una caja de ancho `bw` es lo mismo que un punto que avanza en línea recta por un
// eje que se pliega cada `bw`. Si el recorrido sin plegar termina justo en un múltiplo de `bw` en los dos
// ejes, el logo llega a una pared horizontal y a una vertical en el mismo instante: una esquina.
//
//   x(t) = pliega(ux0 + vx·t)      y(t) = pliega(uy0 + vy·t)
//   ux0 + vx·T = kx·bw             uy0 + vy·T = ky·bh      (kx y ky enteros)
//
// Las coordenadas son las de la esquina de arriba a la izquierda del logo, en u (1/192 del escenario).
// El rebote nunca usa `Math.random` para decidir nada que importe: solo elige un recorrido bonito.

// Velocidades que se ven bien en un proyector: ni se arrastra ni se pierde de vista.
export const SPEED = { x: [38, 66], y: [24, 50] };
// Duración del rebote, en ms. Con menos de 3.5 s casi no hay rebotes; con más de 6 s aburre.
export const SPAN = [3500, 6000];
// Paredes tocadas antes de la esquina (el golpe final no cuenta).
export const WALLS = [4, 9];

// Onda triangular: lleva una posición sin plegar a la caja [0, len].
export function fold(v, len) {
  const period = 2 * len;
  const m = ((v % period) + period) % period;
  return m <= len ? m : period - m;
}

const between = (rand, [a, b]) => a + rand() * (b - a);
const EPS = 1e-6;

// Arma un recorrido. `bw` y `bh` son el ancho y el alto del recorrido posible de la esquina del logo
// (escenario menos tamaño del logo). `rand` devuelve un número en [0, 1).
export function planBounce(bw, bh, rand = Math.random) {
  if (!(bw > 0 && bh > 0)) throw new RangeError('planBounce: la caja no tiene espacio');

  for (let tries = 0; tries < 400; tries++) {
    // Posición y sentido de salida. Si el sentido es "hacia la izquierda" se arranca en la mitad plegada.
    const x0 = rand() * bw;
    const y0 = rand() * bh;
    const ux0 = rand() < 0.5 ? x0 : 2 * bw - x0;
    const uy0 = rand() < 0.5 ? y0 : 2 * bh - y0;

    const vx = between(rand, SPEED.x);
    const kx = Math.max(Math.ceil((ux0 + vx * (SPAN[0] / 1000)) / bw), 1);
    // Con vx fijo, el tiempo hasta la primera esquina en x que quede dentro de la duración pedida:
    const T = (kx * bw - ux0) / vx;
    if (T * 1000 < SPAN[0] || T * 1000 > SPAN[1]) continue;

    // Con ese tiempo, ¿qué `ky` deja vy dentro del rango? Se elige al azar entre los que sirven.
    const options = [];
    for (let ky = 1; ky <= 40; ky++) {
      const vy = (ky * bh - uy0) / T;
      if (vy >= SPEED.y[0] && vy <= SPEED.y[1]) options.push({ ky, vy });
    }
    if (!options.length) continue;
    const { ky, vy } = options[Math.floor(rand() * options.length)];

    const plan = { bw, bh, ux0, uy0, vx, vy, kx, ky, ms: T * 1000 };
    const walls = wallsAt(plan, plan.ms - 1);
    const hits = walls.x + walls.y;
    if (hits < WALLS[0] || hits > WALLS[1]) continue;
    return plan;
  }
  return fallback(bw, bh);
}

// Un recorrido fijo y razonable por si ningún sorteo sirvió (cajas rarísimas, o una mala racha).
function fallback(bw, bh) {
  const T = 5;
  const vx = (3 * bw - bw * 0.25) / T;
  const vy = (2 * bh - bh * 0.4) / T;
  return { bw, bh, ux0: bw * 0.25, uy0: bh * 0.4, vx, vy, kx: 3, ky: 2, ms: T * 1000 };
}

// Cuántas paredes de cada eje se han tocado a los `ms` dados (la esquina final cuenta cuando `ms` llega al final).
export function wallsAt(plan, ms) {
  const t = Math.min(Math.max(ms, 0), plan.ms) / 1000;
  const nx = Math.floor((plan.ux0 + plan.vx * t) / plan.bw + EPS) - Math.floor(plan.ux0 / plan.bw);
  const ny = Math.floor((plan.uy0 + plan.vy * t) / plan.bh + EPS) - Math.floor(plan.uy0 / plan.bh);
  return { x: Math.max(nx, 0), y: Math.max(ny, 0) };
}

// Dónde está el logo a los `ms` dados. Al final cae exacto en la esquina, sin error de redondeo.
export function bounceAt(plan, ms) {
  if (ms >= plan.ms) return cornerOf(plan);
  const t = Math.max(ms, 0) / 1000;
  return {
    x: fold(plan.ux0 + plan.vx * t, plan.bw),
    y: fold(plan.uy0 + plan.vy * t, plan.bh),
  };
}

// La esquina donde termina: izquierda o derecha según la paridad de `kx`; arriba o abajo según la de `ky`.
export function cornerOf(plan) {
  return { x: plan.kx % 2 ? plan.bw : 0, y: plan.ky % 2 ? plan.bh : 0 };
}
