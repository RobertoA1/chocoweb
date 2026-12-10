// Los dibujos de los sucesos al azar de /pantalla, en ASCII como los de sprites.js. Solo datos y funciones puras:
// no toca el DOM, así que se prueba con node.
//
// Letras nuevas (las de sprites.js siguen valiendo: B terracota, I y W blanco, R y G de Navidad):
//   O oro      H oro claro   K oro oscuro     (trofeo, guantelete, patines, llamas de Burpy)
//   P morado (Claude Thanos)   T gris (tinta 3)   X rojo de objeto (ambulancia, hongo)
// Las letras S, N, L, D e Y las usan los duelos con otros colores: aquí no se tocan.
//
// Los ojos y las caras son huecos: dejan ver el fondo.

import { CLAUDE, HAT, GIFT, giftTone } from './sprites.js';

// ---------- utilidades ----------

export const flipRows = (rows) => rows.map((r) => [...r].reverse().join(''));

export function canvas(w, h) {
  return Array.from({ length: h }, () => Array(w).fill('.'));
}
// Pega un sprite sobre un lienzo (lo que es '.' no borra nada).
export function stamp(cv, rows, x, y) {
  rows.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      if (ch !== '.' && cv[y + r]?.[x + c] !== undefined) cv[y + r][x + c] = ch;
    });
  });
  return cv;
}
export const rowsOf = (cv) => cv.map((r) => r.join(''));

// ---------- Claude con anteojos (la profesora) ----------
// Aros blancos alrededor de las dos ranuras de los ojos, unidos por el puente.

function glasses(rows) {
  const cv = rows.map((r) => [...r]);
  const ring = (c0) => {
    for (let c = c0; c < c0 + 3; c++) for (const r of [0, 3]) if (cv[r][c] === 'B') cv[r][c] = 'W';
    for (const r of [1, 2]) for (const c of [c0, c0 + 2]) if (cv[r][c] === 'B') cv[r][c] = 'W';
  };
  ring(4);
  ring(9);
  for (const c of [7, 8]) if (cv[1][c] === 'B') cv[1][c] = 'W';
  return rowsOf(cv);
}
export const TEACHER = Object.fromEntries(Object.entries(CLAUDE).map(([k, rows]) => [k, glasses(rows)]));

// ---------- Claude Papá Noel ----------
// El mismo Claude con una barba blanca en la parte baja de la cara; el gorro es el de siempre.

function beard(rows) {
  const cv = rows.map((r) => [...r]);
  for (let c = 3; c < 13; c++) if (cv[3][c] === 'B') cv[3][c] = 'W';
  for (let c = 4; c < 12; c++) if (cv[4][c] === 'B') cv[4][c] = 'W';
  for (let c = 5; c < 11; c++) if (cv[5][c] === 'B') cv[5][c] = 'W';
  return rowsOf(cv);
}
export const SANTA = Object.fromEntries(Object.entries(CLAUDE).map(([k, rows]) => [k, beard(rows)]));

// Brazos en alto para llevar algo sobre la cabeza: 16×4, se pone encima del cuerpo de Claude.
export const ARMS_UP = ['..BB........BB..', '..BB........BB..', '..BB........BB..', '..BB........BB..'];

// ---------- la copa: «Marcelino de Oro» ----------
// Una estatua dorada de un señor con anteojos y las manos en la cintura, sobre un pedestal. 15×28.

export const TROPHY = [
  '.....KKKKK.....',
  '....KKKKKKK....',
  '....KOOOOOK....',
  '....OKKOKKO....',
  '....OOOOOOO....',
  '....OOKKKOO....',
  '.....OOOOO.....',
  '......OOO......',
  '..OOOOOOOOOOO..',
  '.OOOOOHHHOOOOO.',
  'OOO.OOHOHOO.OOO',
  'OOO.OHOHOHO.OOK',
  '.OOOOHOHOHOOOK.',
  '....KKKKKKK....',
  '....OOOHOOO....',
  '....OOOHOOO....',
  '....OOOOOOO....',
  '....OOO.OOO....',
  '....OHO.OOK....',
  '....OHO.OOK....',
  '....OHO.OOK....',
  '....OOO.OKK....',
  '...OOOO.OOOO...',
  '...KKKK.KKKK...',
  '.KKKKKKKKKKKKK.',
  'KOOOOOOOOOOOOOK',
  'KOHHHHHHHHHHHOK',
  'KKKKKKKKKKKKKKK',
];

// ---------- el zancudo ----------
// 16×10, mira a la derecha: cabeza con un ojo rojo y la trompa larga, tórax, abdomen rayado, tres pares de patas
// y las alas. Dos cuadros de aleteo y uno panza arriba para cuando lo aplastan.

function skeeter(wings) {
  const cv = canvas(16, 10);
  stamp(cv, ['.TTTTTT.', 'TTTWTWTT', '.TTTTTTT'], 0, 4); // abdomen rayado que se afina hacia atrás
  stamp(cv, ['.TTTT.', 'TTTTTT', 'TTTTTT'], 6, 3); // tórax
  stamp(cv, ['.TT', 'TTX', '.TT'], 11, 3); // cabeza con el ojo rojo
  stamp(cv, ['TTT'], 13, 6); // la trompa
  if (wings === 'up') stamp(cv, ['..WW....', '.WWWW...', '..WWW...', '...WW...'], 3, 0);
  else stamp(cv, ['WWWWWW..', '.WWWWW..'], 0, 2);
  // patas
  for (const [c, r, n] of [[7, 6, 4], [9, 6, 4], [11, 6, 3]]) for (let k = 0; k < n; k++) cv[r + k][c + (k > 1 ? 1 : 0)] = 'T';
  return rowsOf(cv);
}
export const MOSQUITO = {
  up: skeeter('up'),
  down: skeeter('down'),
  // aplastado: panza arriba y las patas al aire
  dead: [
    '................',
    '..T..T..T.T.....',
    '...T..T..T.T....',
    '..TTTTTTTTTTT...',
    '.TTTWTWTTTTTTX..',
    '.TTTTTTTTTTTTT..',
    '..TTTTTTTTTT.TT.',
    '................',
    '................',
    '................',
  ],
};

// ---------- matamoscas y Raid ----------

// 5×11: el mango rojo y la malla gris, en vertical. «down» es el mismo girado: 11×5.
export const SWATTER = {
  up: ['TTTTT', 'T.T.T', 'TTTTT', 'T.T.T', 'TTTTT', '..X..', '..X..', '..X..', '..X..', '..X..', '..X..'],
  down: ['......TTTTT', '......T.T.T', 'XXXXXXTTTTT', '......T.T.T', '......TTTTT'],
};

// 6×10: lata de insecticida con el pico hacia adelante (derecha).
export const RAID = [
  '..TT..',
  '..TTTT',
  '.WWWW.',
  '.WXXW.',
  '.WXXW.',
  '.WWWW.',
  '.WXXW.',
  '.WXXW.',
  '.WWWW.',
  '.TTTT.',
];

// ---------- la ambulancia ----------
// 30×13, mira a la derecha. Las dos luces del techo se alternan entre los cuadros a y b.

function ambulance(lit) {
  const cv = canvas(30, 13);
  // caja blanca
  for (let r = 2; r <= 10; r++) for (let c = 0; c <= 20; c++) cv[r][c] = 'W';
  // cabina
  for (let r = 4; r <= 10; r++) for (let c = 21; c <= 28; c++) cv[r][c] = 'W';
  for (let c = 21; c <= 24; c++) cv[4][c] = '.';
  cv[4][25] = 'W';
  // parabrisas y ventanilla (huecos)
  for (let r = 5; r <= 6; r++) for (let c = 24; c <= 27; c++) cv[r][c] = '.';
  // cruz y franja roja
  for (let r = 4; r <= 8; r++) cv[r][9] = cv[r][10] = cv[r][11] = 'X';
  for (let c = 7; c <= 13; c++) cv[6][c] = 'X';
  for (let c = 0; c <= 28; c++) if (cv[9][c] === 'W') cv[9][c] = 'X';
  // luces
  for (const c of [3, 4, 5]) cv[1][c] = lit === 'a' ? 'X' : 'T';
  for (const c of [15, 16, 17]) cv[1][c] = lit === 'a' ? 'T' : 'X';
  // ruedas
  for (const x of [4, 22]) {
    for (let r = 10; r <= 12; r++) for (let c = x; c <= x + 3; c++) cv[r][c] = 'T';
    cv[12][x] = cv[12][x + 3] = '.';
    cv[11][x + 1] = cv[11][x + 2] = '.';
  }
  return rowsOf(cv);
}
export const AMBULANCE = { a: ambulance('a'), b: ambulance('b') };

// ---------- el hongo ----------
// 11×10, con la cara de ranuras. Gorro rojo con lunares y pie blanco.

export const MUSHROOM = [
  '...XXXXX...',
  '..XXWWWXX..',
  '.XXWWWWWXX.',
  'XXXWWWWWXXX',
  'XWWXXXXXWWX',
  'XWWXXXXXWWX',
  'XXXXXXXXXXX',
  '..WWWWWWW..',
  '..W.W.W.W..',
  '..WWWWWWW..',
  '...WWWWW...',
];

// ---------- el guantelete ----------
// 10×11: una mano dorada con seis gemas en el dorso (morada, naranja, roja, verde, amarilla y blanca).

export const GAUNTLET = [
  '..O.O.O.O.',
  '.OOOOOOOOO',
  '.OHOHOHOHO',
  'OOOOOOOOOO',
  'OHPBXGHWOK',
  'OOOOOOOOOK',
  '.OOOOOOOKK',
  '..OOOOOOK.',
  '.KKKKKKKK.',
  '.KOOOOOOK.',
  '.KKKKKKKK.',
];

// ---------- muebles ----------

// Pupitre 12×4 (el alumno se ve de la mitad para arriba).
export const DESK = ['TTTTTTTTTTTT', 'TTTTTTTTTTTT', '.T........T.', '.T........T.'];
// Mesa de las fuerzitas 16×4.
export const TABLE = ['TTTTTTTTTTTTTTTT', 'TTTTTTTTTTTTTTTT', '.TT..........TT.', '.TT..........TT.'];

// ---------- fuerzitas ----------
// 12×7: los dos antebrazos juntos sobre la mesa. Claude (terracota) a la izquierda y Codex (blanco) a la derecha.
// «mid» está parejo, «claude» y «codex» son cuando uno empuja al otro, «break» es el brazo quebrado.

export const ARMS = {
  mid: [
    '......BI......',
    '.....BBII.....',
    '....BBBIII....',
    '....BBBIII....',
    '...BBB..III...',
    '...BBB..III...',
    '..BBB....III..',
    '.BBBB....IIII.',
  ],
  // Claude empuja: las manos bajan hacia el lado de Codex
  claude: [
    '..............',
    '........BI....',
    '.......BBII...',
    '......BBBIII..',
    '.....BBB..III.',
    '....BBB....II.',
    '...BBB.....II.',
    '.BBBB.....IIII',
  ],
  // Codex empuja: las manos bajan hacia el lado de Claude
  codex: [
    '..............',
    '....BI........',
    '...BBII.......',
    '..BBBIII......',
    '.BBB..III.....',
    '.BB....III....',
    '.BB.....III...',
    'BBBB.....IIII.',
  ],
};
// el brazo que perdió, doblado hacia donde no se dobla
ARMS.breakCodex = [
  '..............',
  '..............',
  '...BBBIII.....',
  '..BB..I.I.....',
  '.BB..II..II...',
  'BB..II....II..',
  'B..II.....III.',
  'BB.......IIII.',
];
ARMS.breakClaude = flipRows(ARMS.breakCodex).map((r) => [...r].map((ch) => (ch === 'B' ? 'I' : ch === 'I' ? 'B' : ch)).join(''));

// ---------- renos y trineo ----------

// 14×10, miran a la derecha: cuernos blancos y nariz roja. Dos cuadros de galope.
const DEER_TOP = [
  '..........W.W.',
  '..........WWW.',
  '.........BBBB.',
  '.........BBBBX',
  '........BBB...',
  'BBBBBBBBBB....',
  '.BBBBBBBBB....',
  '.BBBBBBBBB....',
];
export const REINDEER = {
  a: [...DEER_TOP, '.B..B...B..B..', 'B....B.B...B..'],
  b: [...DEER_TOP, '..B.B...B.B...', '..B..B...B.B..'],
};

const SLEIGH_BODY = [
  'RR......................',
  'RRR.....................',
  'RRRR..................RR',
  'RRRRRRRRRRRRRRRRRRRRRRRR',
  '.RRRRRRRRRRRRRRRRRRRRRR.',
  '.RROOOOOOOOOOOOOOOOOORR.',
  '..RRRRRRRRRRRRRRRRRRRR..',
  '..O..................O..',
  'OOOOOOOOOOOOOOOOOOOOOOOO',
];

// El trineo entero: Claude con gorro y barba (o una pila de regalos), el trineo y dos renos al frente.
// 52×19. «who» es 'santa' o 'regalos'. Dos cuadros (a, b) alternan el galope.
function sleigh(who, step) {
  const W = 52;
  const cv = canvas(W, 19);
  if (who === 'santa') {
    stamp(cv, SANTA.stand, 4, 5);
    stamp(cv, HAT, 4, 0);
  } else {
    stamp(cv, giftTone(GIFT.lid, 'G'), 2, 7);
    stamp(cv, giftTone(GIFT.box, 'G'), 2, 11);
    stamp(cv, GIFT.lid.map((r) => r.replaceAll('R', 'O')), 11, 9);
    stamp(cv, GIFT.box.map((r) => r.replaceAll('R', 'O')), 11, 13);
  }
  stamp(cv, SLEIGH_BODY, 0, 10);
  // riendas
  cv[13][24] = 'T';
  stamp(cv, REINDEER[step], 26, 10);
  cv[13][25] = 'T';
  cv[13][39] = 'T';
  stamp(cv, REINDEER[step === 'a' ? 'b' : 'a'], 38, 10);
  return rowsOf(cv);
}
export const SLEIGHS = {
  santa: { a: sleigh('santa', 'a'), b: sleigh('santa', 'b') },
  regalos: { a: sleigh('regalos', 'a'), b: sleigh('regalos', 'b') },
};

// ---------- Burpy, el logo que rebota ----------
// Burpy, la babosa de fuego de Bajoterra: cuerpo naranja y alto, dos antenas largas de punta amarilla, una llama
// en la frente, ojos grandes y brillantes (cuadrados negros con un punto blanco: son huecos que dejan ver el
// fondo), una sonrisa chica, aletas a los lados y la llama crema en la barriga. 16×18. La B es el cuerpo:
// fx.js la tiñe en cada rebote. Probado: con blanco, iris rojo o cejas inclinadas asusta; y si se redondea solo una esquina de abajo, los
// ojos se inclinan y vuelve a verse furiosa. Cuadrados enteros, con el brillo arriba a la izquierda.

export const BURPY = [
  '..H..........H..',
  '...B........B...',
  '....B......B....',
  '....BBBBBBBB....',
  '...BBBBOOBBBB...',
  '..BBBBOHHOBBBB..',
  '..BW..BOOBW..B..',
  '..B...BBBB...B..',
  '..B...BBBB...B..',
  '..BBBBBBBBBBBB..',
  '..BBBB.BB.BBBB..',
  '...BBBB..BBBB...',
  '...BBBBOOBBBB...',
  '.B.BBBOHHOBBB.B.',
  '.BBBBOHHHHOBBBB.',
  '..BBOHHHHHHOBB..',
  '..BBOHHHHHHOBB..',
  '..BBOHHHHHHOBB..',
];

export const ART = { TEACHER, SANTA, ARMS_UP, TROPHY, MOSQUITO, SWATTER, RAID, AMBULANCE, MUSHROOM, GAUNTLET, DESK, TABLE, ARMS, REINDEER, SLEIGHS, BURPY };
