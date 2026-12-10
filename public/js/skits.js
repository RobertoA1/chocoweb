// Los sucesos largos de /pantalla: pequeñas escenas con varios personajes que pasan mientras el contador avanza.
//
//   copa       Aparece la copa «Marcelino de Oro» y Claude se la lleva en alto.
//   fuerzitas  Claude y Codex echan un pulso; a uno se le quiebra el brazo y viene una ambulancia.
//   zancudo    Un zancudo persigue a Claude hasta que este consigue un matamoscas o un Raid y lo persigue de vuelta.
//   meet       Claude con un cartel «QUIERO MI MEET» y una fila de Claudes con el suyo cruzan la pantalla.
//   thanos     Un Claude morado cae del cielo con el guantelete, se come un hongo, crece y borra a la mitad.
//   noel       Papá Noel Claude cruza la pantalla en trineo, con un segundo trineo de regalos (solo en Navidad).
//   clase      Una profesora Claude da clase; los alumnos sacan un cartel «COMEDOR» y se van.
//
// Cada guion recibe un tramoyista (stagehand.js) que anota todo lo que crea: si la escena cambia a media
// función, `abort()` lo recoge. Lo que pasa aquí es decoración: nada decide un resultado.
// Las medidas están en u (1/192 del ancho del escenario); y cuenta hacia arriba desde el piso.

import { ABORT, createStagehand, STAGE_W, FLOOR } from './stagehand.js';
import { burst, pow, within } from './particles.js';
import { CLAUDE, GIFT } from './sprites.js';
import { ART } from './skit-art.js';

// Tamaño de los sucesos: un píxel de sprite mide K u (la mascota que cruza mide 0.7). Con 1.5 Claude ocupa 24u de ancho.
const K = 1.5;

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const lerp = (a, b, t) => a + (b - a) * t;

// Un punto de la capa en píxeles (para partículas), a partir de u y de la altura sobre el piso.
const px = (S, x, y) => ({ x: x * S.u, y: S.layer.getBoundingClientRect().height - (y + FLOOR) * S.u });

// Dónde queda el borde izquierdo de algo de ancho w cuyo centro está en xc, si el guion se espeja (dir = -1).
const left = (dir, xc, w) => (dir === 1 ? xc - w / 2 : STAGE_W - xc - w / 2);

function glints(S, el, n = 3) {
  const r = within(S.layer, el);
  const x = r.x + r.w * S.rand(0.1, 0.9);
  const y = r.y + r.h * S.rand(0.04, 0.9);
  burst(S.layer, x, y, { n, colors: ['p-goldl', 'p-ink', 'p-gold'], size: 0.8, power: 2.6, up: 0.2, gravity: 1.2, life: [300, 520] });
}

// Parpadea un objeto (aparece o se va): muestra y oculta en pasos.
async function blink(S, p, final, times = 3, ms = 70) {
  for (let i = 0; i < times * 2; i++) {
    p.show(i % 2 === (final ? 1 : 0));
    await S.sleep(ms);
  }
  p.show(final);
}

// ---------------------------------------------------------------------------------------------------------
// La copa
// ---------------------------------------------------------------------------------------------------------

async function copa(S) {
  const dir = pick([1, -1]);
  const trophy = S.prop(ART.TROPHY, { px: K * 0.8 });
  const claude = S.actor('claude', { px: K });
  const cx = 90 + S.rand(-22, 22);
  trophy.at(cx - trophy.w / 2, 0).show(false);
  const label = S.text('MARCELINO\nDE ORO', { x: cx, y: trophy.h + 2.4, size: 2.4 });
  label.hidden = true;

  // aparece con un destello y una fanfarria
  await S.sleep(300);
  S.sfx('fanfare');
  await blink(S, trophy, true, 3, 70);
  label.hidden = false;
  const c = px(S, cx, trophy.h / 2);
  burst(S.layer, c.x, c.y, { n: 30, colors: ['p-gold', 'p-goldl', 'p-gold', 'p-ink'], size: 1, power: 13, up: 1.3, gravity: 8, life: [700, 1300] });
  const stopGlints = S.every(560, () => {
    glints(S, trophy.el);
    S.sfx('glint');
  });

  // Claude llega por un lado y se para justo debajo
  const cw = claude.w;
  claude.face(dir);
  claude.place(dir === 1 ? -cw - 2 : STAGE_W + 2);
  claude.visible(true);
  S.sfx('hello');
  await claude.walk(cx - cw / 2, { speed: 26 * K, stride: 140 });

  // se sorprende, la alza y se la lleva
  claude.hold = true;
  claude.show('jump');
  S.sfx('alert');
  await claude.hop(2.4 * K, 380);
  claude.show('stand');
  await S.sleep(280);
  S.sfx('lift');
  const armsH = 4 * K; // los brazos en alto miden 4 píxeles
  const rise = claude.h + armsH - 0.8 * K;
  const lifted = await S.anim(trophy.el, [{ transform: 'translateY(0)' }, { transform: `translateY(calc(var(--u) * ${-rise}))` }], { duration: 600, easing: 'steps(6, end)', fill: 'forwards' });
  const arms = S.prop(ART.ARMS_UP, { px: K });
  S.mount(claude, arms, { left: '0', bottom: '100%' });
  lifted.cancel();
  S.mount(claude, trophy, { left: `calc((100% - var(--u) * ${trophy.w}) / 2)`, bottom: `calc(100% + var(--u) * ${armsH - 0.8 * K})` });
  claude.mount(label, 'actor');
  label.style.left = '50%';
  label.style.bottom = `calc(100% + var(--u) * ${armsH - 0.8 * K + trophy.h + 1.4})`;
  const top = px(S, cx, rise + 6);
  burst(S.layer, top.x, top.y, { n: 22, colors: ['p-gold', 'p-goldl', 'p-ink'], size: 0.9, power: 9, up: 1.1, gravity: 6, life: [600, 1000] });
  claude.hold = false;
  claude.show('stand');
  for (let i = 0; i < 2; i++) {
    S.sfx('hop');
    claude.hold = true;
    claude.show('jump');
    await claude.hop(3 * K, 360);
    claude.hold = false;
    claude.show('stand');
    await S.sleep(120);
  }

  // se va con ella por el otro lado
  await claude.walk(dir === 1 ? STAGE_W + 4 : -claude.w - 4, { speed: 21 * K, stride: 150 });
  stopGlints();
}

// ---------------------------------------------------------------------------------------------------------
// Fuerzitas
// ---------------------------------------------------------------------------------------------------------

async function fuerzitas(S) {
  const cx = 96 + S.rand(-4, 4);
  const table = S.prop(ART.TABLE, { px: K });
  const arms = S.prop(ART.ARMS.mid, { px: K });
  const claude = S.actor('claude', { px: K });
  const codex = S.actor('codex', { px: K });
  const win = pick(['claude', 'codex']); // pura decoración: el pulso no decide nada
  const loser = win === 'claude' ? codex : claude;
  const loserSide = win === 'claude' ? 1 : -1; // de qué lado de la pantalla está el que pierde

  table.at(cx - table.w / 2, 0).show(false);
  arms.at(cx - arms.w / 2, table.h).show(false);
  const claudeX = cx - table.w / 2 - claude.w - 0.5;
  const codexX = cx + table.w / 2 + 0.5;

  // entran los dos y se plantan a cada lado de la mesa
  claude.face(1);
  codex.face(1); // el sprite de Codex ya viene mirando a la izquierda
  claude.place(-claude.w - 4);
  codex.place(STAGE_W + 4);
  claude.visible(true);
  codex.visible(true);
  S.sfx('hello');
  await Promise.all([claude.walk(claudeX, { speed: 40 }), S.sleep(500).then(() => codex.walk(codexX, { speed: 40 }))]);
  claude.show('stand');
  codex.show('stand');
  await S.sleep(250);
  table.show(true);
  S.sfx('drop');
  await S.sleep(350);
  arms.show(true);
  S.sfx('clasp');
  const title = S.text('¡FUERZITAS!', { x: cx, y: 44, size: 4 });
  await S.sleep(900);
  S.drop(title);

  // forcejeo: las manos van y vienen y los dos tiemblan
  const order = ['claude', 'codex', 'claude', 'mid', 'codex', 'codex', 'claude', 'mid', win, 'mid'];
  for (const frame of order) {
    arms.draw(ART.ARMS[frame]);
    S.sfx('strain');
    for (const a of [claude, codex]) a.place((a === claude ? claudeX : codexX) + (frame === 'mid' ? 0 : a === claude ? (frame === 'claude' ? 0.6 : -0.6) : frame === 'codex' ? -0.6 : 0.6));
    await S.sleep(frame === 'mid' ? 240 : 330);
  }
  claude.place(claudeX);
  codex.place(codexX);

  // el golpe contra la mesa: se quiebra
  arms.draw(win === 'claude' ? ART.ARMS.breakCodex : ART.ARMS.breakClaude);
  S.sfx('crack');
  S.shake(420, 1.2);
  const hit = px(S, cx + (win === 'claude' ? 5 : -5) * K, table.h + 2 * K);
  pow(S.layer, hit.x, hit.y, { colors: ['p-ink', 'p-claude'], size: 1.6 });
  burst(S.layer, hit.x, hit.y, { n: 14, colors: ['p-ink', 'p-ink2'], size: 0.9, power: 9, up: 1, gravity: 6 });
  const call = S.text('¡CRAC!', { x: cx, y: 44, size: 4.8 });
  loser.flash(240);
  if (loser === claude) claude.show('hurt');
  await S.sleep(750);
  S.drop(call);
  const ay = S.text('¡AAAH!', { x: loser.x + loser.w / 2, y: loser.h + 3, size: 6.4, font: 'text' });
  S.sfx('ouch');
  for (let i = 0; i < 6; i++) {
    loser.place(loser.x + (i % 2 ? 0.5 : -0.5));
    await S.sleep(110);
  }
  if (loser !== claude) loser.show('stand');
  claude.hold = true;
  await S.sleep(450);
  S.drop(ay);

  // el ganador festeja
  const celebrate = S.bg(async () => {
    for (let i = 0; i < 2; i++) {
      const w = win === 'claude' ? claude : codex;
      S.sfx('hop');
      if (w === claude) claude.show('jump');
      await w.hop(3.4 * K, 380);
      if (w === claude) claude.show('stand');
      await S.sleep(140);
    }
  });

  // llega la ambulancia por el lado del que perdió
  const amb = S.prop(ART.AMBULANCE.a, { px: K });
  const stopX = loserSide === -1 ? claudeX - 6 - amb.w : codexX + codex.w + 6;
  amb.at(stopX, 0);
  amb.face(loserSide === -1 ? 1 : -1);
  const away = loserSide === -1 ? -(stopX + amb.w + 3) : STAGE_W - stopX + 3;
  let lit = 'a';
  const flicker = S.every(170, () => {
    lit = lit === 'a' ? 'b' : 'a';
    amb.draw(ART.AMBULANCE[lit]);
  });
  const siren = S.every(1400, () => S.sfx('siren'));
  S.sfx('siren');
  await S.anim(amb.el, [{ transform: `translateX(calc(var(--u) * ${away}))` }, { transform: 'translateX(0)' }], { duration: 2300, easing: 'steps(18, end)', fill: 'forwards' });
  await celebrate;
  S.sfx('brake');
  await S.sleep(500);

  // el que perdió camina hasta ella y se sube por la puerta de atrás
  loser.hold = false;
  loser.face(-1); // Claude camina a la izquierda; Codex viene dibujado mirando a la izquierda, así que se voltea para ir a la derecha
  const into = loserSide === -1 ? stopX + 9 : stopX + amb.w - loser.w - 9;
  await loser.walk(into, { speed: 22, stride: 200 });
  loser.visible(false);
  S.sfx('door');
  await S.sleep(700);

  // da la vuelta (bocinazo) y se va con la sirena
  S.sfx('beep');
  amb.face(loserSide === -1 ? -1 : 1);
  await S.sleep(300);
  await S.anim(amb.el, [{ transform: 'translateX(0)' }, { transform: `translateX(calc(var(--u) * ${away}))` }], { duration: 2000, easing: 'steps(16, end)', fill: 'forwards' });
  flicker();
  siren();
  S.drop(amb.el);

  // el ganador recoge la mesa y se va
  await blink(S, arms, false, 2, 80);
  await blink(S, table, false, 2, 80);
  const winner = win === 'claude' ? claude : codex;
  if (winner === claude) {
    claude.hold = false;
    claude.face(-1);
    await claude.walk(-claude.w - 4, { speed: 34 });
  } else {
    codex.face(-1);
    await codex.walk(STAGE_W + 4, { speed: 34 });
  }
}

// ---------------------------------------------------------------------------------------------------------
// El zancudo
// ---------------------------------------------------------------------------------------------------------

async function zancudo(S) {
  const dir = pick([1, -1]);
  const spray = Math.random() < 0.45;
  const L = (xc, w) => left(dir, xc, w);
  const claude = S.actor('claude', { px: K });
  const bug = S.prop(ART.MOSQUITO.up, { px: K * 0.9 });
  bug.show(false);
  bug.face(dir);
  const gear = S.prop(spray ? ART.RAID : ART.SWATTER.down, { px: K });
  const gearX = 150;
  gear.at(L(gearX, gear.w), 0);
  const cw = claude.w;

  // el objeto brilla un poco, a lo lejos
  const sparkle = S.every(700, () => {
    const r = within(S.layer, gear.el);
    burst(S.layer, r.x + r.w / 2, r.y, { n: 2, colors: ['p-ink', 'p-goldl'], size: 0.7, power: 2, up: 0.4, gravity: 1, life: [300, 500] });
  });

  // 1) Claude corre hacia el objeto con el zancudo detrás
  const t1 = 5.2;
  const v1 = (gearX + 12) / t1; // u por segundo (Claude corre)
  claude.face(dir);
  claude.place(L(-12, cw));
  claude.visible(true);
  const bugPts = [];
  const n1 = Math.round(t1 * 10);
  for (let i = 0; i <= n1; i++) {
    const t = (i / n1) * t1;
    const xc = -12 + v1 * t - 22 + 4 * Math.sin(t * 5);
    const y = 14 + 30 * Math.exp(-t * 1.3) + 5 * Math.sin(t * 3.4) + S.rand(-0.8, 0.8);
    bugPts.push({ x: L(xc, bug.w), y });
  }
  bug.show(true);
  S.sfx('buzz');
  let wingsUp = true;
  const flap = S.every(90, () => {
    wingsUp = !wingsUp;
    bug.draw(wingsUp ? ART.MOSQUITO.up : ART.MOSQUITO.down);
  });
  const buzz = S.every(540, () => S.sfx('buzz'));
  const panic = S.bg(async () => {
    for (const wait of [1200, 1500]) {
      await S.sleep(wait);
      claude.hold = true;
      claude.show('jump');
      S.sfx('hop');
      await claude.hop(3 * K, 360);
      claude.hold = false;
    }
  });
  await Promise.all([claude.walk(L(gearX, cw), { speed: v1, stride: 80 }), S.fly(bug, bugPts, t1 * 1000), panic]);
  sparkle();

  // 2) lo recoge sin soltar la carrera, el zancudo se frena
  claude.hold = true;
  claude.show('stand');
  gear.remove();
  S.sfx('pick');
  const item = spray ? S.prop(ART.RAID, { px: K * 0.8 }) : S.prop(ART.SWATTER.up, { px: K * 0.9 });
  S.mount(claude, item, { left: '78%', bottom: spray ? '8%' : '15%' });
  await S.sleep(350);
  const bang = S.text('¡!', { x: claude.x + cw / 2, y: claude.h + 6, size: 4 });
  S.sfx('alert');
  claude.face(-dir);
  await S.sleep(650);
  S.drop(bang);

  // 3) ahora lo persigue Claude, en sentido contrario
  const here = { x: bugPts[bugPts.length - 1].x };
  const bugXc = dir === 1 ? here.x + bug.w / 2 : STAGE_W - here.x - bug.w / 2;
  bug.face(-dir);
  const t2 = spray ? 3.1 : 2.6;
  const vb = spray ? 38 : 42;
  const chasePts = [];
  const n2 = Math.round(t2 * 10);
  let xb = bugXc;
  for (let i = 0; i <= n2; i++) {
    const t = (i / n2) * t2;
    const tired = i > n2 - 4; // al final el zancudo se cansa y se frena
    if (i > 0) xb -= vb * (t2 / n2) * (tired ? 0.35 : 1);
    chasePts.push({ x: L(xb, bug.w), y: 20 + 6 * Math.sin(t * 5.2) - (tired ? 7 : 0) + S.rand(-0.6, 0.6) });
  }
  // Claude llega a la vez, a un paso (matamoscas) o a un par de saltos (Raid) por detrás
  const startXc = gearX;
  const endXc = xb + (spray ? 28 : 10);
  const v2 = Math.abs(startXc - endXc) / t2;
  claude.hold = false;
  await Promise.all([claude.walk(L(endXc, cw), { speed: v2, stride: 70 }), S.fly(bug, chasePts, t2 * 1000)]);
  claude.hold = true;
  claude.show('stand');

  // 4) el remate
  const last = chasePts[chasePts.length - 1];
  const hitAt = { x: last.x + bug.w / 2, y: last.y + 2 };
  if (spray) {
    S.sfx('spray');
    const nozzle = within(S.layer, item.el);
    for (let k = 0; k < 16; k++) {
      const p = document.createElement('i');
      p.className = `spark ${k % 3 ? 'p-ink2' : 'p-ink'}`;
      const sz = S.rand(0.7, 1.4) * S.u;
      p.style.width = p.style.height = `${sz}px`;
      p.style.left = `${dir === 1 ? nozzle.x : nozzle.x + nozzle.w}px`;
      p.style.top = `${nozzle.y + nozzle.h * 0.1}px`;
      S.add(p);
      S.play(
        p,
        [
          { transform: 'translate(0, 0)', opacity: 1 },
          { transform: `translate(${-dir * S.rand(9, 18) * S.u}px, ${S.rand(-5, 2) * S.u}px)`, opacity: 0 },
        ],
        { duration: S.rand(420, 700), delay: k * 45, easing: 'steps(6, end)', fill: 'both' },
      );
    }
    await S.sleep(800);
    await S.anim(bug.el, [{ transform: `translate(calc(var(--u) * ${last.x}), calc(var(--u) * ${-last.y}))` }, { transform: `translate(calc(var(--u) * ${last.x + (-dir) * 1}), calc(var(--u) * -1))` }], {
      duration: 420,
      easing: 'steps(4, end)',
      fill: 'forwards',
    });
  } else {
    // salta y le da con el matamoscas
    S.sfx('hop');
    claude.show('jump');
    const jump = S.bg(() => claude.hop(7 * K, 520));
    await S.sleep(240);
    item.draw(ART.SWATTER.down);
    item.el.style.left = '88%';
    item.el.style.bottom = '55%';
    await S.sleep(120);
    S.sfx('swat');
    const hp = px(S, hitAt.x, hitAt.y);
    pow(S.layer, hp.x, hp.y, { colors: ['p-ink', 'p-claude'], size: 1.6 });
    await jump;
    claude.show('stand');
  }
  // cae aplastado
  bug.draw(ART.MOSQUITO.dead);
  S.sfx('squash');
  flap();
  buzz();
  const drop = last.y - 0;
  await S.anim(bug.el, [{ transform: `translate(calc(var(--u) * ${last.x}), calc(var(--u) * ${-last.y}))` }, { transform: `translate(calc(var(--u) * ${last.x}), 0)` }], {
    duration: 520,
    easing: 'steps(6, end)',
    fill: 'forwards',
  });
  void drop;
  const sp = px(S, last.x + bug.w / 2, 1);
  burst(S.layer, sp.x, sp.y, { n: 8, colors: ['p-ink2', 'p-ink'], size: 0.8, power: 5, up: 0.6, gravity: 3, life: [400, 700] });

  // victoria y a seguir la ruta
  claude.hold = false;
  for (let i = 0; i < 2; i++) {
    S.sfx('hop');
    claude.hold = true;
    claude.show('jump');
    await claude.hop(3.4 * K, 380);
    claude.hold = false;
    claude.show('stand');
  }
  S.play(bug.el, [{ opacity: 1 }, { opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 500, delay: 700, easing: 'steps(1, end)', fill: 'forwards' });
  await claude.walk(dir === 1 ? -claude.w - 4 : STAGE_W + 4, { speed: 34, stride: 110 });
}

// ---------------------------------------------------------------------------------------------------------
// La protesta
// ---------------------------------------------------------------------------------------------------------

async function meet(S) {
  const dir = pick([1, -1]);
  const speed = 30;
  const followers = 7;
  const cw = 16 * K;
  const from = dir === 1 ? -cw - 3 : STAGE_W + 3;
  const to = dir === 1 ? STAGE_W + 4 : -cw - 4;

  async function marcher(i) {
    const c = S.actor('claude', { px: K });
    c.face(dir);
    c.place(from);
    c.visible(true);
    const lead = i === 0;
    const sign = lead ? S.sign(['QUIERO', 'MI MEET'], { size: 4, stick: 4 }) : S.sign(['QUIERO', 'MI MEET'], { size: 2.4, stick: i % 2 ? 7 : 3 });
    c.mount(sign, 'actor');
    if (lead) c.onStep = (k) => (k % 2 ? S.sfx('step') : null);
    await c.walk(to, { speed, stride: 120 });
    c.visible(false);
  }

  const crowd = [];
  S.sfx('chant');
  crowd.push(S.bg(() => marcher(0)));
  // los demás entran uno tras otro a distancia pareja
  const gap = 33 / speed; // segundos entre uno y el siguiente (33u de distancia)
  for (let i = 1; i <= followers; i++) {
    await S.sleep(gap * 1000);
    crowd.push(S.bg(() => marcher(i)));
    if (i % 3 === 0) S.sfx('chant');
  }
  await Promise.all(crowd);
}

// ---------------------------------------------------------------------------------------------------------
// Claude Thanos
// ---------------------------------------------------------------------------------------------------------

async function thanos(S) {
  const dir = pick([1, -1]);
  const L = (xc, w) => left(dir, xc, w);
  const boss = S.actor('claude', { px: K });
  boss.el.classList.add('is-thanos');
  boss.face(-dir);
  const bossXc = 158;
  boss.place(L(bossXc, boss.w));

  // el guantelete, en la mano de adelante (porcentajes: crece con él)
  const glove = S.prop(ART.GAUNTLET, { px: K * 0.8 });
  S.mount(boss, glove, { left: '82%', bottom: '18%' });
  glove.el.style.width = '50%';

  // baja del cielo
  boss.visible(true);
  S.sfx('descend');
  await S.anim(boss.bob, [{ transform: 'translateY(calc(var(--u) * -115))' }, { transform: 'translateY(0)' }], { duration: 1100, easing: 'steps(14, end)' });
  S.sfx('stomp');
  S.shake(500, 1.4);
  const land = px(S, bossXc, 0.5);
  burst(S.layer, land.x, land.y, { n: 18, colors: ['p-purple', 'p-ink2', 'p-ink'], size: 1.1, power: 12, up: 0.6, gravity: 3, life: [600, 1000] });
  await S.sleep(600);

  // los Claudes llegan por el lado contrario y se quedan mirando
  const crowd = [];
  const spots = [10, 30, 50, 70, 90, 110]; // 20u entre centros: cada uno mide 18u y se le ve la silueta
  const arrivals = spots.map((xc, i) =>
    S.bg(async () => {
      await S.sleep(i * 260);
      const c = S.actor('claude', { px: K * 0.75 });
      crowd.push(c);
      c.face(dir);
      c.place(L(-14, c.w));
      c.visible(true);
      await c.walk(L(xc, c.w), { speed: S.rand(26, 36), stride: 110 });
      c.show('stand');
    }),
  );
  await Promise.all(arrivals);
  S.sfx('alert');
  for (const c of crowd) {
    c.hold = true;
    c.show('jump');
  }
  await S.sleep(450);
  for (const c of crowd) {
    c.hold = false;
    c.show('stand');
  }

  // cae un hongo entre ellos y Thanos
  const mushX = 134;
  const mush = S.prop(ART.MUSHROOM, { px: K * 0.9 });
  mush.at(L(mushX, mush.w), 0);
  S.sfx('fall');
  await S.anim(mush.el, [{ transform: 'translateY(calc(var(--u) * -100))' }, { transform: 'translateY(0)' }], { duration: 900, easing: 'steps(12, end)' });
  S.sfx('drop');
  await S.anim(mush.el, [{ transform: 'translateY(0)' }, { transform: 'translateY(calc(var(--u) * -4))' }, { transform: 'translateY(0)' }], { duration: 360, easing: 'steps(3, end)' });
  await S.sleep(450);

  // Thanos se lo come y crece
  boss.hold = false;
  await boss.walk(L(mushX + 3, boss.w), { speed: 16, stride: 200 });
  S.drop(mush.el);
  S.sfx('powerup');
  for (const k of [1.5, 2.1, 2.7]) {
    const old = boss.w;
    boss.flash(200);
    boss.resize(k);
    boss.place(boss.x - (boss.w - old) / 2);
    S.sfx('grow');
    S.shake(300, 0.8);
    await S.sleep(520);
  }
  await S.sleep(450);

  // alza el guantelete, chasquido y la mitad se hace polvo
  S.sfx('rise');
  await S.anim(glove.el, [{ transform: 'translateY(0)' }, { transform: 'translateY(-95%)' }], { duration: 480, easing: 'steps(4, end)', fill: 'forwards' });
  await S.sleep(350);
  S.sfx('snap');
  S.flash(520, 'ink');
  S.shake(600, 1.6);
  await S.sleep(250);
  const gone = [...crowd].sort(() => Math.random() - 0.5).slice(0, Math.floor(crowd.length / 2));
  const stay = crowd.filter((c) => !gone.includes(c));
  S.sfx('dust');
  gone.forEach((c) => S.dust(c, CLAUDE.stand, { cls: 'p-claude', wind: -dir }));
  await S.sleep(900);

  // los que quedan huyen y Thanos los persigue pisando fuerte
  S.sfx('panic');
  const exit = dir === 1 ? -boss.w - 4 : STAGE_W + 4;
  stay.forEach((c, i) =>
    S.bg(async () => {
      await S.sleep(i * 120);
      c.face(-dir);
      c.hold = true;
      c.show('jump');
      await c.hop(2.6 * K, 280);
      c.hold = false;
      await c.walk(dir === 1 ? -c.w - 4 : STAGE_W + 4, { speed: S.rand(56, 68), stride: 70 });
    }),
  );
  await S.sleep(500);
  boss.onStep = () => {
    S.sfx('stomp');
    S.shake(260, 1);
  };
  await boss.walk(exit, { speed: 26, stride: 300 });
}

// ---------------------------------------------------------------------------------------------------------
// Papá Noel Claude
// ---------------------------------------------------------------------------------------------------------

async function noel(S) {
  const rigs = [
    { p: S.prop(ART.SLEIGHS.santa.a, { px: K * 0.85 }), kind: 'santa', lag: 0 },
    { p: S.prop(ART.SLEIGHS.regalos.a, { px: K * 0.85 }), kind: 'regalos', lag: 1150 },
  ];
  rigs.forEach((r) => r.p.at(0, 0).show(false));
  const legs = [
    { from: { x: -80, y: 70 }, to: { x: 210, y: 56 }, dir: 1 },
    { from: { x: 210, y: 42 }, to: { x: -80, y: 24 }, dir: -1 },
    { from: { x: -80, y: 6 }, to: { x: 210, y: 64 }, dir: 1 },
  ];
  const trail = (leg) => {
    const pts = [];
    const n = 26;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push({ x: lerp(leg.from.x, leg.to.x, t), y: lerp(leg.from.y, leg.to.y, t) + 6 * Math.sin(t * Math.PI * 3.5) });
    }
    return pts;
  };

  // galope y cascabeles
  let step = 'a';
  S.every(170, () => {
    step = step === 'a' ? 'b' : 'a';
    for (const r of rigs) r.p.draw(ART.SLEIGHS[r.kind][step]);
  });
  S.every(800, () => S.sfx('bells'));
  S.sfx('hoho');

  // de vez en cuando suelta un regalo desde el trineo de Papá Noel
  const dropGift = () => {
    const r = S.rectU(rigs[0].p.el);
    if (r.x < 4 || r.x + r.w > STAGE_W - 4 || r.y < 8) return;
    S.bg(async () => {
      const rows = [...GIFT.lid, ...GIFT.box].map((row) => row.replaceAll('R', Math.random() < 0.5 ? 'R' : 'G'));
      const g = S.prop(rows, { px: K * 0.75 });
      g.at(r.x + r.w * 0.3, r.y);
      await S.anim(g.el, [{ transform: 'translateY(0)' }, { transform: `translateY(calc(var(--u) * ${r.y}))` }], { duration: 300 + r.y * 9, easing: 'steps(10, end)', fill: 'forwards' });
      const b = px(S, r.x + r.w * 0.3 + g.w / 2, 3);
      S.sfx('gift');
      burst(S.layer, b.x, b.y, { n: 22, colors: ['p-red', 'p-green', 'p-ink', 'p-red', 'p-green'], size: 1, power: 11, up: 1.5, gravity: 10, life: [700, 1200] });
      S.drop(g.el);
    });
  };
  S.every(1500, dropGift);

  const flight = async (r) => {
    await S.sleep(r.lag);
    for (const leg of legs) {
      r.p.face(leg.dir);
      r.p.show(true);
      await S.fly(r.p, trail(leg), 4400, { steps: 2 });
    }
    r.p.show(false);
  };
  await Promise.all(rigs.map((r) => S.bg(() => flight(r))));
}

// ---------------------------------------------------------------------------------------------------------
// La clase
// ---------------------------------------------------------------------------------------------------------

async function clase(S) {
  const dir = pick([1, -1]);
  const L = (xc, w) => left(dir, xc, w);
  const lines = ['clase 07: ciclos', 'mientras (hambre)', '  ir_al_comedor();'];

  const board = document.createElement('div');
  board.className = 'board';
  board.hidden = true;
  const bw = 50;
  board.style.width = `calc(var(--u) * ${bw})`;
  board.style.left = `calc(var(--u) * ${L(30, bw)})`;
  board.style.bottom = `calc(var(--u) * ${14 + FLOOR})`;
  S.add(board);

  const teacher = S.actor('teacher', { px: K });
  const students = [];
  const spots = [100, 126, 152, 178]; // 26u entre centros: caben el pupitre y el cartel de cada uno
  const desks = [];
  for (const xc of spots) {
    const stu = S.actor('claude', { px: K });
    stu.face(-dir);
    stu.place(L(xc, stu.w));
    stu.visible(false);
    students.push(stu);
    const desk = S.prop(ART.DESK, { px: K });
    desk.at(L(xc, desk.w), 0).show(false);
    desks.push(desk);
  }

  // el aula aparece: pizarra, pupitres y alumnos
  await S.sleep(250);
  S.sfx('classroom');
  board.hidden = false;
  for (let i = 0; i < spots.length; i++) {
    students[i].visible(true);
    desks[i].show(true);
    await S.sleep(170);
  }

  // llega la profesora y va a la pizarra
  const tx0 = 68;
  teacher.face(-dir);
  teacher.place(dir === 1 ? -teacher.w - 3 : STAGE_W + 3);
  teacher.visible(true);
  await teacher.walk(L(tx0, teacher.w), { speed: 30, stride: 140 });
  teacher.show('stand');
  await S.sleep(300);

  // escribe tres líneas con tiza
  let text = '';
  for (const line of lines) {
    for (let i = 0; i < line.length; i++) {
      text += line[i];
      board.textContent = text;
      if (i % 2 === 0) S.sfx('chalk');
      await S.sleep(48);
    }
    text += '\n';
    await S.sleep(260);
  }
  await S.sleep(400);

  // se da vuelta a explicar y los alumnos asienten de a uno
  teacher.face(dir);
  S.sfx('hello');
  for (const stu of students) {
    S.bg(() => stu.hop(1.6 * K, 320));
    S.sfx('nod');
    await S.sleep(260);
  }
  await S.sleep(500);

  // suena la campana: todos sacan el cartel «COMEDOR» y se van
  S.sfx('bell');
  await S.sleep(600);
  for (const stu of students) {
    const sign = S.sign(['COMEDOR'], { size: 2.4, stick: 3 });
    stu.mount(sign, 'actor');
  }
  S.sfx('chair');
  await S.sleep(900);
  const exit = dir === 1 ? STAGE_W + 4 : -16 * K - 4;
  const leaving = students.map((stu, i) =>
    S.bg(async () => {
      await S.sleep(i * 780); // 26u de distancia a 32u/s: salen sin pisarse
      stu.el.style.zIndex = '2'; // se levanta: pasa por delante de su pupitre
      stu.face(dir);
      await stu.walk(exit, { speed: 32, stride: 120 });
      stu.visible(false);
    }),
  );
  S.sfx('stampede');
  await Promise.all(leaving);

  // la profesora los mira irse
  teacher.hold = true;
  teacher.show('blink');
  await S.sleep(700);
  teacher.show('stand');
  const dots = S.text('...', { x: teacher.x + teacher.w / 2, y: teacher.h + 3, size: 6.4, font: 'text' });
  S.sfx('sigh');
  await S.sleep(1700);
  S.drop(dots);
  teacher.hold = false;
  teacher.face(-dir);
  for (const d of desks) d.show(false);
  board.hidden = true;
  await teacher.walk(dir === 1 ? -teacher.w - 4 : STAGE_W + 4, { speed: 28, stride: 140 });
}

// ---------------------------------------------------------------------------------------------------------

export const SKITS = { copa, fuerzitas, zancudo, meet, thanos, noel, clase };

// El director de sucesos pide uno por nombre; aquí solo se corre y se recoge.
export function createSkits({ layer, fx = {} }) {
  let current = null;
  return {
    names: Object.keys(SKITS),
    get running() {
      return Boolean(current);
    },
    async run(name) {
      if (current || !SKITS[name]) return false;
      const S = createStagehand(layer, { fx });
      current = S;
      try {
        await SKITS[name](S);
      } catch (e) {
        if (e !== ABORT) throw e;
      } finally {
        S.cleanup();
        if (current === S) current = null;
      }
      return true;
    },
    abort() {
      current?.abort();
    },
  };
}
