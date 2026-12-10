// Píxeles sueltos para los sucesos de /pantalla: chispas, confeti, pedazos de un dígito que explota.
// Cada partícula es un cuadrado que sale despedido y cae en pasos, como un sprite.

const rand = (a, b) => a + Math.random() * (b - a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export { rand, sleep };

// Posición de un elemento dentro de la capa, en píxeles de la capa.
export function within(layer, el) {
  const a = layer.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  return { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height };
}

// Unidad de la pantalla en píxeles (1u = 1/192 del ancho del escenario).
export const unitPx = (layer) => layer.getBoundingClientRect().width / 192;

// Lanza `n` cuadrados desde (x, y), en píxeles de la capa.
//   colors: lista de clases de color (p-ink, p-red, ...). size: lado en u.
//   power: velocidad inicial en u. up: cuánto sube antes de caer (0 a 1). gravity: caída total en u.
export function burst(layer, x, y, { n = 16, colors = ['p-ink'], size = 1.2, power = 8, up = 0.5, gravity = 14, life = [600, 1000] } = {}) {
  const u = unitPx(layer);
  const done = [];
  for (let i = 0; i < n; i++) {
    const el = document.createElement('i');
    el.className = `spark ${colors[Math.floor(Math.random() * colors.length)]}`;
    const s = size * rand(0.6, 1.2);
    el.style.width = el.style.height = `${s * u}px`;
    el.style.left = `${x - (s * u) / 2}px`;
    el.style.top = `${y - (s * u) / 2}px`;
    layer.append(el);
    const ang = rand(0, Math.PI * 2);
    const sp = rand(0.25, 1) * power;
    const dx = Math.cos(ang) * sp * u;
    const lift = -Math.abs(Math.sin(ang)) * sp * up * u;
    const dy = (Math.sin(ang) * sp * 0.4 + gravity * rand(0.5, 1)) * u;
    const a = el.animate(
      [
        { transform: 'translate(0, 0)', opacity: 1, offset: 0 },
        { transform: `translate(${dx * 0.55}px, ${lift}px)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${dx}px, ${dy}px)`, opacity: 0, offset: 1 },
      ],
      { duration: rand(life[0], life[1]), delay: rand(0, 90), easing: 'steps(8, end)', fill: 'both' },
    );
    done.push(a.finished.then(() => el.remove(), () => el.remove()));
  }
  return Promise.all(done);
}

// Un destello de cuatro rayitas (+) para los golpes.
export function pow(layer, x, y, { colors = ['p-ink', 'p-claude'], size = 1.4 } = {}) {
  const u = unitPx(layer);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [0.7, 0.7],
    [-0.7, 0.7],
    [0.7, -0.7],
    [-0.7, -0.7],
  ];
  return Promise.all(
    dirs.map(([dx, dy], i) => {
      const el = document.createElement('i');
      el.className = `spark ${colors[i % colors.length]}`;
      const s = size * u;
      el.style.width = el.style.height = `${s}px`;
      el.style.left = `${x - s / 2}px`;
      el.style.top = `${y - s / 2}px`;
      layer.append(el);
      return el
        .animate(
          [
            { transform: 'translate(0, 0)', opacity: 1 },
            { transform: `translate(${dx * 5 * u}px, ${dy * 5 * u}px)`, opacity: 0 },
          ],
          { duration: 360, easing: 'steps(4, end)', fill: 'both' },
        )
        .finished.then(() => el.remove(), () => el.remove());
    }),
  );
}
