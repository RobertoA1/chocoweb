// Los dibujos de los duelos de desempate, en ASCII como sprites.js. Cada letra es un píxel:
//   . vacío   S color del bando (blanco el A, terracota el B)   N color del fondo (cinturones y detalles)
//   W blanco   L gris   D gris oscuro
//   R rojo navideño   G verde navideño   Y ámbar (solo para destellos)
// Todos los personajes miran a la derecha; el bando B se voltea con CSS.
//
// Un personaje se arma apilando piezas (cuerpo, brazos, arma) en un lienzo fijo: así cada pose tiene
// exactamente el mismo tamaño y se puede cambiar de una a otra sin que nada se mueva. Este archivo
// solo tiene datos y funciones puras, sin DOM: se prueba con node.

const blank = (w, h) => Array.from({ length: h }, () => '.'.repeat(w));

// Pone `art` sobre `rows` en (x, y). Lo que es '.' no tapa nada; lo que se sale del lienzo se recorta.
export function stamp(rows, art, x, y) {
  const out = rows.map((r) => r.split(''));
  art.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      const yy = y + r;
      const xx = x + c;
      if (ch === '.' || yy < 0 || yy >= out.length || xx < 0 || xx >= out[0].length) continue;
      out[yy][xx] = ch;
    }
  });
  return out.map((r) => r.join(''));
}

export function compose(w, h, layers) {
  return layers.reduce((rows, [art, x, y]) => stamp(rows, art, x, y), blank(w, h));
}

// ---------- vaqueros ----------
// Lienzo 24×16. Cuerpo en (3,3), sombrero encima.

const COWBOY_HAT = ['....SSSS....', '....SSSS....', '.SSSSSSSSSS.'];
const COWBOY_BODY = [
  '...SSSSSS...',
  '...SSSS.S...',
  '...SSSSSS...',
  '....NNNN....',
  '.SSSSSSSSSS.',
  '....SSSS....',
  '....SSSS....',
  '....SSSS....',
  '....NNNN....',
  '...SS..SS...',
  '...SS..SS...',
  '...SS..SS...',
  '..SSS..SSS..',
];
const ARM = ['SS', 'SS', 'SS', 'SS'];
const GUN_ARM = ['SSSSWWWW', 'SSSSW...'];
const FLASH = ['.Y.', 'YYY', '.Y.'];

function cowboy(pose) {
  const layers = [[COWBOY_BODY, 3, 3], [ARM, 4, 8]];
  if (pose === 'idle') layers.push([ARM, 12, 8]);
  else layers.push([GUN_ARM, 12, 8]);
  if (pose === 'fire') layers.push([FLASH, 20, 7]);
  return compose(24, 16, layers);
}

// ---------- samuráis ----------
// Lienzo 24×16. Kimono ancho, katana de 8 píxeles.

const KASA = ['.....SS.....', '...SSSSSS...', '.SSSSSSSSSS.'];
const SAMURAI_BODY = [
  '...SSSSSS...',
  '...SSSS.S...',
  '...SSSSSS...',
  '....SSSS....',
  '.SSSSSSSSSS.',
  '....SSSS....',
  '....SSSS....',
  '....NNNN....',
  '....SSSS....',
  '.SSSSSSSSSS.',
  '.SSSSSSSSSS.',
  '.SSS....SSS.',
  '.SSS....SSS.',
];
const SHEATH = ['WW.LLLLLLLLL', 'SSWL........'];
const KATANA = ['SSSSLWWWWWWWW', 'SSSS.........'];
const KATANA_DOWN = ['SSSS.', 'SSSSW', '...WW', '....WW', '.....WW', '......WW', '.......WW'];

function samurai(pose) {
  const layers = [[SAMURAI_BODY, 3, 3], [ARM, 4, 8]];
  if (pose === 'idle') {
    layers.push([ARM, 12, 8]);
    layers.push([SHEATH, 11, 9]);
  } else if (pose === 'slash') {
    layers.push([KATANA, 11, 8]);
  } else {
    layers.push([KATANA_DOWN, 11, 8]);
  }
  return compose(24, 16, layers);
}

// ---------- magos ----------
// Lienzo 24×18. Sombrero de punta, túnica hasta el suelo y un bastón con una esfera.

const MAGE_HAT = ['.....SS.....', '.....SS.....', '....SSSS....', '...SSSSSS...', '.SSSSSSSSSS.'];
const MAGE_BODY = [
  '...SSSSSS...',
  '...SSSS.S...',
  '...SSSSSS...',
  '....SSSS....',
  '..SSSSSSSS..',
  '..SSSSSSSS..',
  '..SSSSSSSS..',
  '..SSNNNNSS..',
  '.SSSSSSSSSS.',
  '.SSSSSSSSSS.',
  '.SSSSSSSSSS.',
  'SSSSSSSSSSSS',
  'SSSSSSSSSSSS',
];
const STAFF = ['.W.', 'WWW', '.W.', '.L.', '.L.', '.L.', '.L.', '.L.', '.L.', '.L.', '.L.', '.L.', '.L.', '.L.'];
const CAST_ARMS = ['SSSSS', 'SSSSS'];
const HAND_ORB = ['.W.', 'WWW', '.W.'];

function mage(pose) {
  const layers = [[MAGE_BODY, 3, 5]];
  if (pose === 'idle') {
    layers.push([STAFF, 0, 4]);
    layers.push([ARM, 12, 10]);
  } else {
    layers.push([CAST_ARMS, 12, 10]);
    layers.push([HAND_ORB, 17, 9]);
  }
  return compose(24, 18, layers);
}

// ---------- bolas de nieve ----------
// Lienzo 22×16. Gorro con pompón, bufanda roja o verde, abrigo redondo.

const BEANIE = ['.....WW.....', '..SSSSSSSS..', '..RRRRRRRR..'];
const KID_BODY = [
  '...SSSSSS...',
  '..SSSS.SSS..',
  '..SSSSSSSS..',
  '...RRRRRR...',
  '..SSSSSSSS..',
  '.SSSSSSSSSS.',
  '.SSSSSSSSSS.',
  '.SSSSSSSSSS.',
  '..SSSSSSSS..',
  '...SS..SS...',
  '...SS..SS...',
  '..SSS..SSS..',
];
const SNOWBALL = ['.WW.', 'WWWW', 'WWWW', '.WW.'];
const ARM_UP = ['SS', 'SS', 'SS', 'SS', 'SS'];
const ARM_FWD = ['SSSS', 'SSSS'];

function kid(pose) {
  const layers = [[KID_BODY, 3, 3], [ARM, 4, 8]];
  if (pose === 'idle') layers.push([ARM, 12, 8]);
  else if (pose === 'wind') {
    layers.push([ARM_UP, 12, 4]);
    layers.push([SNOWBALL, 11, 0]);
  } else layers.push([ARM_FWD, 12, 8]);
  return compose(22, 16, layers);
}

// ---------- sumo ----------
// Lienzo 24×16. Dos masas redondas, un nudo en la cabeza y un cinturón blanco.

const SUMO_BODY = [
  '......SS......',
  '......SS......',
  '.....SSSSS....',
  '.....SSS.S....',
  '.....SSSSS....',
  '..SSSSSSSSSS..',
  '.SSSSSSSSSSSS.',
  '.SSSSSSSSSSSS.',
  '.SSSSSSSSSSSS.',
  '.SSNNNNNNNNSS.',
  '.SSNNNNNNNNSS.',
  '..SSSSSSSSSS..',
  '...SSS..SSS...',
  '...SSS..SSS...',
  '..SSSS..SSSS..',
];
const SUMO_PUSH = ['SSSS', 'SSSS', 'SSSS'];

function sumo(pose) {
  const layers = [[SUMO_BODY, 2, 1]];
  if (pose === 'push') layers.push([SUMO_PUSH, 14, 7]);
  return compose(20, 16, layers);
}

// ---------- tanques ----------
// Vista de costado, como en los juegos de artillería. Lienzo 26×10. El cañón puede ir plano o levantado.

const TANK_BODY = [
  '........SSSSSS..........',
  '.......SSSSSSSS.........',
  '.......SSSSSSSS.........',
  '..SSSSSSSSSSSSSSSSSS....',
  '..SSSSSSSSSSSSSSSSSS....',
  '..DLLLLLLLLLLLLLLLLD....',
  '.DLLDLLDLLDLLDLLDLLD....',
  '..DLLLLLLLLLLLLLLLLD....',
];
const BARREL = ['WWWWWWWWW'];
const BARREL_UP = ['......WWW', '...WWW...', 'WWW......'];

function tank(pose) {
  const layers = [[TANK_BODY, 0, 2]];
  if (pose === 'up') layers.push([BARREL_UP, 15, 1]);
  else layers.push([BARREL, 15, 4]);
  return compose(26, 10, layers);
}

// ---------- piezas sueltas ----------

export const PIECES = {
  cowboyHat: COWBOY_HAT,
  kasa: KASA,
  mageHat: MAGE_HAT,
  beanie: BEANIE,
  snowball: SNOWBALL,
  bullet: ['WW'],
  shell: ['.WW.', 'WWWW', 'WWWW', '.WW.'],
  orb: [
    '...WWWWW...',
    '.WWWWWWWWW.',
    '.WWWWWWWWW.',
    'WWWWWWWWWWW',
    'WWWWWWWWWWW',
    'WWWWWWWWWWW',
    'WWWWWWWWWWW',
    'WWWWWWWWWWW',
    '.WWWWWWWWW.',
    '.WWWWWWWWW.',
    '...WWWWW...',
  ],
  cactus: [
    '....LL....',
    '....LL....',
    '.L..LL....',
    '.L..LL..L.',
    '.LL.LL..L.',
    '..LLLL.LL.',
    '..LLLLLL..',
    '....LL....',
    '....LL....',
    '....LL....',
    '....LL....',
    '....LL....',
  ],
  fir: [
    '.....G.....',
    '....GGG....',
    '...GGRGG...',
    '....GGG....',
    '...GGGGG...',
    '..GGGGRGG..',
    '...GGGGG...',
    '..GGGGGGG..',
    '.GGRGGGGGG.',
    '..GGGGGGG..',
    '.GGGGGGGGG.',
    '....DD.....',
    '....DD.....',
  ],
  tumble: [
    '..LLLL..',
    '.L.LL.L.',
    'LLL..LLL',
    'L.LLLL.L',
    'LLL..LLL',
    '.L.LL.L.',
    '..LLLL..',
  ],
};

// Cada personaje: lienzo, poses, pieza que se le puede volar (sombrero) y dónde va la inicial.
//   head: columna del centro de la cabeza, para poner la inicial encima.
const fighter = (w, h, poseNames, build, hat, head, hatAt = [3, 0]) => ({
  w,
  h,
  head,
  hat: hat
    ? { rows: compose(w, h, [[hat, hatAt[0], hatAt[1]]]), at: hatAt, center: [hatAt[0] + hat[0].length / 2, hatAt[1] + hat.length / 2] }
    : null,
  poses: Object.fromEntries(poseNames.map((p) => [p, build(p)])),
});

export const FIGHTERS = {
  vaqueros: fighter(24, 16, ['idle', 'draw', 'fire'], cowboy, COWBOY_HAT, 9),
  samurai: fighter(24, 16, ['idle', 'slash', 'after'], samurai, KASA, 9),
  magos: fighter(24, 18, ['idle', 'cast'], mage, MAGE_HAT, 9),
  nieve: fighter(22, 16, ['idle', 'wind', 'throw'], kid, BEANIE, 9),
  sumo: fighter(20, 16, ['idle', 'push'], sumo, null, 9),
  tanques: fighter(26, 10, ['flat', 'up'], tank, null, 10),
};

// Dibujos de la escena que no son personajes, ya compuestos.
export const SCENERY = {
  cactus: PIECES.cactus,
  fir: PIECES.fir,
  tumble: PIECES.tumble,
};
