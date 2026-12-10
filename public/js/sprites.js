// Los dibujos de /pantalla, en ASCII para poder retocarlos a ojo. Cada letra es un píxel:
//   . vacío   B terracota (Claude)   I blanco (Codex)   R rojo navideño   G verde navideño   W blanco
// Los ojos y la cara son huecos: dejan ver el fondo.
//
// Este archivo solo tiene datos y una función que los vuelve rectángulos de SVG; no toca el DOM, así que
// se prueba con node.

// Un <path> por color, con una rectángulo por tramo horizontal de píxeles iguales.
export function pathsOf(rows) {
  const out = {};
  rows.forEach((row, r) => {
    let c = 0;
    while (c < row.length) {
      const ch = row[c];
      if (ch === '.') {
        c++;
        continue;
      }
      let n = 1;
      while (c + n < row.length && row[c + n] === ch) n++;
      out[ch] = (out[ch] ?? '') + `M${c} ${r}h${n}v1h-${n}z`;
      c += n;
    }
  });
  return out;
}

// Marcado de un sprite: un <path class="px-X"> por color.
export function svgInner(rows) {
  return Object.entries(pathsOf(rows))
    .map(([k, d]) => `<path class="px-${k}" d="${d}"/>`)
    .join('');
}

export const size = (rows) => ({ w: Math.max(...rows.map((r) => r.length)), h: rows.length });

// ---------- Claude ----------
// 16×8. Cuerpo rectangular, brazos cortos, ojos de ranura, cuatro patas.

export const CLAUDE = {
  stand: [
    '..BBBBBBBBBBBB..',
    '..BBB.BBBB.BBB..',
    '..BBB.BBBB.BBB..',
    'BBBBBBBBBBBBBBBB',
    'BBBBBBBBBBBBBBBB',
    '..BBBBBBBBBBBB..',
    '...B.B....B.B...',
    '...B.B....B.B...',
  ],
  stepB: [
    '..BBBBBBBBBBBB..',
    '..BBB.BBBB.BBB..',
    '..BBB.BBBB.BBB..',
    'BBBBBBBBBBBBBBBB',
    'BBBBBBBBBBBBBBBB',
    '..BBBBBBBBBBBB..',
    '....B.B..B.B....',
    '....B.B..B.B....',
  ],
  blink: [
    '..BBBBBBBBBBBB..',
    '..BBBBBBBBBBBB..',
    '..BBB.BBBB.BBB..',
    'BBBBBBBBBBBBBBBB',
    'BBBBBBBBBBBBBBBB',
    '..BBBBBBBBBBBB..',
    '...B.B....B.B...',
    '...B.B....B.B...',
  ],
  jump: [
    '..BBBBBBBBBBBB..',
    'BBBBB.BBBB.BBBBB',
    'BBBBB.BBBB.BBBBB',
    '..BBBBBBBBBBBB..',
    '..BBBBBBBBBBBB..',
    '..BBBBBBBBBBBB..',
    '....BB....BB....',
    '....BB....BB....',
  ],
  // Le pegaron: ojos en X y brazos arriba.
  hurt: [
    '..BBBBBBBBBBBB..',
    'BBBB.B.BB.B.BBBB',
    'BBBBB.BBBB.BBBBB',
    '..B.B.BBBB.B.B..',
    '..BBBBBBBBBBBB..',
    '..BBBBBBBBBBBB..',
    '....BB....BB....',
    '....BB....BB....',
  ],
};
CLAUDE.stepA = CLAUDE.stand;

// ---------- gorro de Navidad ----------
// 16×5, encima de la cabeza: el cuerpo ocupa las columnas 2 a 13.

export const HAT = [
  '..........WW....',
  '........RRRRWW..',
  '.....RRRRRRRR...',
  '....RRRRRRRRRR..',
  '..WWWWWWWWWWWW..',
];

// ---------- Codex ----------
// 20×8. Una nube blanca con la cara de un prompt: >_ . Ya viene dibujada mirando a la izquierda, porque sale por
// la derecha a pelear con Claude, y así el >_ no se ve al revés. El brazo de adelante (columnas 0 a 3) puede
// estirarse para pegar.

const CODEX_BODY = [
  '......IIII..IIII....',
  '....IIIIIIIIIIIIII..',
  '....III..IIIIIIIII..',
  '....IIII..IIIIIIII..',
  '....III..II....III..',
  '.....IIIIIIIIIIII...',
];
const legsA = ['......II......II....', '......II......II....'];
const legsB = ['.......II....II.....', '.......II....II.....'];
// Agrega los brazos en las filas 3 y 4: un muñón corto atrás (columnas 18 y 19) y el de adelante, que mide
// `len` columnas y termina en la 3.
const withArm = (body, len) =>
  body.map((row, r) => {
    if (r !== 3 && r !== 4) return row;
    const cells = [...row];
    cells[18] = cells[19] = 'I';
    for (let c = 4 - len; c < 4; c++) cells[c] = 'I';
    return cells.join('');
  });

export const CODEX = {
  stand: [...withArm(CODEX_BODY, 2), ...legsA],
  stepA: [...withArm(CODEX_BODY, 2), ...legsA],
  stepB: [...withArm(CODEX_BODY, 2), ...legsB],
  punch: [...withArm(CODEX_BODY, 4), ...legsA],
};

// ---------- regalo ----------
// 11×8, dividido en tapa (arriba) y caja (abajo) para que la tapa pueda salir volando.

export const GIFT = {
  lid: ['...WW.WW...', '....WWW....', 'RRRRWWWRRRR', 'RRRRWWWRRRR'],
  box: ['.RRRWWWRRR.', '.RRRWWWRRR.', '.RRRWWWRRR.', '.RRRWWWRRR.'],
};
// Una versión verde: mismas formas, otro color.
export const giftTone = (rows, tone) => rows.map((r) => (tone === 'G' ? r.replaceAll('R', 'G') : r));
