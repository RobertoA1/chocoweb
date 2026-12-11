import { connect } from './socket.js';
import { $, html, mount, clockText, dayText, startText, split, pad2, hex8, activityIcon } from './dom.js';
import { SPIN, RESULT_TIMING, PRIZE_TIMING, DUEL, DUELS, SCENE_LABEL, activityTypeKey, activityTypeLabel, hex, modeText, teamLetter, slotsOf, playersSpinMs, playersSettleMs, secondsUntil } from './shared.js';
import { TRIVIA_COURSES, TRIVIA_DIFFICULTY_LABEL, TRIVIA_OPTION_LETTERS } from './trivia-data.js';
import { createReel, motionReduced } from './reel.js';
import { createTransitions } from './fx.js';
import { createMascots } from './mascot.js';
import { createNoel } from './noel.js';
import { createDirector } from './events.js';
import { createDuels } from './duels.js';
import { createArena } from './arena.js';
import { createConfessionsScene } from './confessions.js';
import { prizeBackdrop, prizeTheme } from './prize-art.js';
import { TENSE_FROM } from './score.js';
import { paletteAt, nightProgress, minuteOfDay, toMinutes, DEFAULT_FROM, DEFAULT_TO } from './palette.js';
import sound from './sound.js';
import { createSongLibrary } from './song-library.js';
import { createSongPlayer } from './song-player.js';

const params = new URLSearchParams(location.search);
const preview = params.get('preview') === '1';
if (preview) document.documentElement.classList.add('is-preview');

const host = $('#scene');
let state = null;
let sock = null;
let current = { name: null, api: null };
let transitioning = false;
let mascots = null;
let noel = null;
let director = null;
const duels = createDuels({ root: $('#duel'), sound: preview ? null : sound });

if (motionReduced()) document.documentElement.classList.add('is-reduced');
document.fonts?.load('8px "Press Start 2P"');

const fx = createTransitions({
  stage: $('#stage'),
  host,
  canvas: $('#fx'),
  boot: $('#boot'),
  preview,
  hooks: {
    cover: () => !preview && sound.fx.cover(),
    reveal: () => !preview && sound.fx.reveal(),
    type: () => !preview && sound.fx.type(),
    bounce: (n) => !preview && sound.fx.bounce(n),
    corner: () => !preview && sound.fx.corner(),
  },
});

// Clic de tragamonedas cada vez que una fila pasa por la ventana de una ruleta (mientras gira).
const rowClick = (p) => {
  if (!preview) sound.fx.row(p);
};

// ---------- marco ----------

function setLink(status) {
  const dot = $('#link-dot');
  const text = $('#link-text');
  const on = status === 'open';
  dot.dataset.on = on ? 'ok' : 'bad';
  text.textContent = on ? 'en vivo' : status === 'connecting' ? 'conectando' : 'sin conexión, reintentando';
  $('#link').dataset.state = on ? 'open' : 'down';
}

function drawFrame() {
  $('#event-name').textContent = state.event.name;
  $('#rev').textContent = `rev ${hex(state.rev)}`;
  $('#sample').hidden = !state.meta.sample;
}

// ¿Siguen girando las ruletas, o hay un duelo? Mientras tanto, la música baja.
function spinning(now) {
  const d = state?.draw;
  if (!d || state.scene !== 'sorteo') return false;
  if (d.phase === 'game') return now - d.gameStartedAt < SPIN.game + 300;
  if (d.phase !== 'players' || !d.players) return false;
  return now - d.playersStartedAt < playersSettleMs(d) + 300;
}

// Cuánto baja la música: durante un duelo, mucho (se oyen los golpes); mientras giran las ruletas, un poco.
function duckLevel(now) {
  const d = state?.draw;
  if (d?.tie && d.phase !== 'game' && state.scene === 'sorteo') {
    const t = now - d.playersStartedAt - playersSpinMs(d.players.length) - DUEL.beat;
    if (t >= 0 && t < DUELS[d.tie.duel].ms) return 'duel';
  }
  return spinning(now) ? 'spin' : 'none';
}

// Segundos que faltan para empezar (negativo si ya empezó), o null si no hay hora de inicio.
function secondsToStart(now) {
  const startsAt = state?.event.startsAt;
  return startsAt ? (Date.parse(startsAt) - now) / 1000 : null;
}

let finalStretch = false;
let songPlayer = null; // la canción de fondo de la actividad (solo en la pantalla real, no en la vista previa)

function tickClock() {
  if (!sock) return;
  const now = sock.now();
  $('#clock').textContent = clockText(now, state?.event.tz);
  current.api?.tick?.(now);
  setTone(wantedTone());
  if (preview) return;
  sound.setScene(current.name);
  sound.duck(duckLevel(now));
  songPlayer?.update(state?.song, now);
  // Faltan 5 minutos o menos: la música se pone tensa, los segundos suenan y la mascota corre.
  const left = secondsToStart(now);
  sound.setCountdown(left);
  const final = left !== null && left > 0 && left <= TENSE_FROM;
  if (final !== finalStretch) {
    finalStretch = final;
    mascots?.setTense(final);
    schedule();
// Primer cuadro ya con el color navideño: sin esperar al primer estado ni dejar pasar un destello de cacao.
setTone(wantedTone());
  }
}

// El reloj late cada 200ms; en la cuenta final, cada 100ms para que el segundo y su tic no se despeguen.
let clockTimer = 0;
function schedule() {
  clearInterval(clockTimer);
  clockTimer = setInterval(tickClock, finalStretch ? 100 : 200);
}

function show(name) {
  if (current.name !== name) {
    if (name !== 'contador') director?.abort();
    current.api?.destroy?.();
    host.replaceChildren();
    host.dataset.scene = name;
    current = { name, api: SCENES[name](host) };
  }
  current.api.update(state);
}

// ---------- contador ----------
// Cuatro celdas (días, horas, minutos, segundos). Un dígito que cambia cae un escalón por vez.
// Cuando cambia un minuto, una hora o un día la celda entera hace algo más grande: cuanto mayor la unidad,
// más parpadeos, más mezcla de dígitos, más píxeles y un barrido de arriba hacia abajo.

const UNITS = ['d', 'h', 'm', 's'];
const UNIT_LABEL = { d: 'días', h: 'horas', m: 'min', s: 'seg' };
const UNIT_LEVEL = { s: 0, m: 1, h: 2, d: 3 };
const BIG = {
  1: { scramble: 420, flashes: 2, burst: 14, sweeps: 0 },
  2: { scramble: 650, flashes: 3, burst: 24, sweeps: 1 },
  3: { scramble: 900, flashes: 4, burst: 40, sweeps: 2 },
};
const rand = (a, b) => a + Math.random() * (b - a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function contador(root) {
  root.innerHTML = `<section class="sc sc-contador"><div class="digits" role="timer" aria-label="Cuenta regresiva">${UNITS.map(
    (u) => `<div class="cell" data-u="${u}"><span class="num"><i class="dg">-</i><i class="dg">-</i></span><em>${UNIT_LABEL[u]}</em></div>`,
  ).join('')}</div><p class="facts"><span class="when"></span><span class="hexline"></span></p></section>`;
  const grid = $('.digits', root);
  const when = $('.when', root);
  const hexline = $('.hexline', root);
  const cells = Object.fromEntries(UNITS.map((u) => [u, $(`[data-u="${u}"]`, root)]));
  const unit = Object.fromEntries(UNITS.map((u) => [u, { text: null, target: null, busy: false }]));
  let last = null;
  let alive = true;

  const digitsOf = (u) => [...cells[u].querySelectorAll('.dg')];

  function write(u, txt) {
    const cell = cells[u];
    const dg = digitsOf(u);
    if (dg.length !== txt.length) {
      $('.num', cell).innerHTML = [...txt].map((c) => `<i class="dg">${c}</i>`).join('');
      return;
    }
    dg.forEach((el, i) => {
      if (el.textContent !== txt[i]) el.textContent = txt[i];
    });
  }

  function drop(el) {
    el.classList.remove('is-drop');
    void el.offsetWidth;
    el.classList.add('is-drop');
  }

  async function flash(cell, n) {
    for (let i = 0; i < n && alive; i++) {
      cell.classList.add('is-flash');
      await sleep(95);
      cell.classList.remove('is-flash');
      await sleep(80);
    }
  }

  function burst(cell, n, level) {
    for (let i = 0; i < n; i++) {
      const px = document.createElement('i');
      px.className = `px${Math.random() < 0.3 ? ' is-amber' : ''}`;
      px.style.left = `${rand(6, 94)}%`;
      px.style.top = `${rand(25, 85)}%`;
      cell.append(px);
      const dx = rand(-7, 7);
      const dy = rand(5, 18 + level * 6);
      px
        .animate(
          [
            { transform: 'translate(0, 0)', opacity: 1 },
            { transform: `translate(calc(var(--u) * ${dx}), calc(var(--u) * ${dy}))`, opacity: 0 },
          ],
          { duration: rand(520, 940), delay: rand(0, 220), easing: 'steps(6, end)', fill: 'both' },
        )
        .finished.then(() => px.remove(), () => px.remove());
    }
  }

  function sweep(cell, delay) {
    const bar = document.createElement('i');
    bar.className = 'sweep';
    cell.append(bar);
    bar
      .animate([{ top: '-4%' }, { top: '100%' }], { duration: 520, delay, easing: 'steps(9, end)', fill: 'both' })
      .finished.then(() => bar.remove(), () => bar.remove());
  }

  // Cambio grande: parpadeo, mezcla de dígitos que se fijan de izquierda a derecha, píxeles que caen.
  async function big(u, level) {
    const cfg = BIG[level];
    const st = unit[u];
    const cell = cells[u];
    st.busy = true;
    sound.fx.unit(level);
    flash(cell, cfg.flashes);
    burst(cell, cfg.burst, level);
    for (let k = 0; k < cfg.sweeps; k++) sweep(cell, k * 420);
    if (level === 3) {
      grid.animate(
        [
          { transform: 'translate(0, 0)' },
          { transform: 'translate(calc(var(--u) * -0.8), 0)' },
          { transform: 'translate(calc(var(--u) * 0.8), calc(var(--u) * 0.4))' },
          { transform: 'translate(0, calc(var(--u) * -0.4))' },
          { transform: 'translate(0, 0)' },
        ],
        { duration: 360, easing: 'steps(5, end)' },
      );
    }
    const t0 = performance.now();
    const locked = new Set();
    while (alive) {
      const dt = performance.now() - t0;
      const dg = digitsOf(u);
      dg.forEach((el, i) => {
        if (locked.has(i)) return;
        if (dt >= (cfg.scramble * (i + 1)) / dg.length) {
          locked.add(i);
          el.textContent = st.target[i] ?? '';
          drop(el);
        } else {
          el.textContent = String(Math.floor(Math.random() * 10));
        }
      });
      if (locked.size >= dg.length) break;
      await sleep(55);
    }
    st.busy = false;
    st.text = st.target;
    if (alive) write(u, st.target);
  }

  function setUnit(u, txt) {
    const st = unit[u];
    st.target = txt;
    if (st.busy) return;
    if (st.text === txt) return;
    const old = st.text;
    st.text = txt;
    if (old === null || old === '--' || txt === '--') {
      write(u, txt);
      return;
    }
    if (motionReduced()) {
      write(u, txt);
      digitsOf(u).forEach(drop);
      return;
    }
    const level = UNIT_LEVEL[u];
    if (level === 0) {
      const dg = digitsOf(u);
      write(u, txt);
      digitsOf(u).forEach((el, i) => {
        if (dg.length !== txt.length || old[i] !== txt[i]) drop(el);
      });
    } else {
      st.text = old;
      big(u, level);
    }
  }

  const api = {
    update(st) {
      last = st;
      api.tick(sock?.now() ?? Date.now());
    },
    tick(now) {
      if (!last) return;
      const startsAt = last.event.startsAt;
      if (!startsAt) {
        for (const u of UNITS) setUnit(u, '--');
        when.textContent = 'Todavía no hay hora de inicio.';
        hexline.textContent = '';
        return;
      }
      const diff = Date.parse(startsAt) - now;
      const t = split(diff);
      for (const u of UNITS) setUnit(u, pad2(t[u]));
      if (diff < 0) {
        when.textContent = `El evento empezó a las ${startText(startsAt, last.event.tz).split(' · ')[0]}.`;
        hexline.textContent = `transcurrido ${hex8(t.total)} s`;
      } else {
        when.textContent = `Empieza a las ${startText(startsAt, last.event.tz)}`;
        hexline.textContent = `falta ${hex8(t.total)} s`;
      }
    },
    // El contador se descompone un momento: los dígitos se mezclan, las celdas parpadean y todo tiembla.
    // Al final cada cifra vuelve a su valor.
    async glitch() {
      if (!alive || UNITS.some((u) => unit[u].busy) || motionReduced()) return;
      grid.animate(
        [
          { transform: 'translate(0, 0)' },
          { transform: 'translate(calc(var(--u) * -1.2), 0)' },
          { transform: 'translate(calc(var(--u) * 1.6), calc(var(--u) * 0.3))' },
          { transform: 'translate(calc(var(--u) * -0.6), calc(var(--u) * -0.3))' },
          { transform: 'translate(calc(var(--u) * 0.9), 0)' },
          { transform: 'translate(0, 0)' },
        ],
        { duration: 460, easing: 'steps(1, end)' },
      );
      for (let i = 0; i < 8 && alive; i++) {
        for (const u of UNITS) {
          digitsOf(u).forEach((el) => {
            if (Math.random() < 0.7) el.textContent = String(Math.floor(Math.random() * 10));
          });
          cells[u].classList.toggle('is-flash', Math.random() < 0.3);
        }
        await sleep(58);
      }
      for (const u of UNITS) {
        cells[u].classList.remove('is-flash');
        if (unit[u].text !== null) write(u, unit[u].text);
      }
    },
    destroy() {
      alive = false;
    },
  };
  return api;
}

// ---------- itinerario ----------

function itinerario(root) {
  root.innerHTML = `<section class="sc sc-itinerario">
    <h1 class="title">Itinerario en vivo<small class="it-date" data-date></small></h1>
    <ol class="dump it-list"></ol>
    <div class="it-foot" data-foot>
      <p class="it-next"><span data-next-label>Siguiente bloque en</span> <b data-next>--:--:--</b></p>
      <p class="it-count" data-count></p>
    </div>
    <div class="it-progress" aria-hidden="true"><i data-bar></i></div>
  </section>`;
  const list = $('.dump', root);
  const dateEl = $('[data-date]', root);
  const foot = $('[data-foot]', root);
  const nextLabel = $('[data-next-label]', root);
  const nextEl = $('[data-next]', root);
  const countEl = $('[data-count]', root);
  const bar = $('[data-bar]', root);
  const progressEl = $('.it-progress', root);
  const WINDOW = 7;
  let st = null;

  const hms = (seconds) => {
    const t = split(Math.abs(seconds) * 1000);
    return `${t.d ? `${t.d} d ` : ""}${pad2(t.h)}:${pad2(t.m)}:${pad2(t.s)}`;
  };

  const activityChip = (it) => {
    const game = it.activityId ? st.games.find((g) => g.id === it.activityId) : null;
    if (game) return html`<span class="it-chip">${game.name}</span>`;
    if (it.activityPending) return html`<span class="it-chip is-pending">por sortear</span>`;
    return '';
  };

  // Icono del bloque: el de la actividad enlazada, o uno que cuadre con su título (bienvenida, juego, premios...).
  const BLOCK_ICON_RULES = [
    [/bienvenid|registro|acredit|recepc|saludo/i, 'saludo'],
    [/juego|juega|ronda|torneo|partida|trivia|competencia/i, 'joystick'],
    [/din[aá]mica|mímica|mimica/i, 'mask'],
    [/reto|desaf[ií]o|acertijo|adivina/i, 'bolt'],
    [/chocolatada|pausa|receso|refrigerio|descanso|merienda|comida/i, 'gift'],
    [/premio|entrega|reconocim|galard|trofeo|menci[oó]n/i, 'trophy'],
    [/apertura|inicio|intro|presentaci[oó]n|cierre|clausura|final|despedida|foto/i, 'star'],
  ];
  const blockIcon = (it) => {
    const game = it.activityId ? st.games.find((g) => g.id === it.activityId) : null;
    if (game) return activityIcon(game.icon, game.type);
    const title = String(it.title || '');
    const rule = BLOCK_ICON_RULES.find(([re]) => re.test(title));
    return activityIcon(rule ? rule[1] : 'star');
  };

  function paintNext(now) {
    if (!st) return;
    const { items, current: cur } = st.itinerary;
    foot.hidden = !items.length;
    progressEl.hidden = !items.length;
    if (!items.length) return;
    const idx = cur < 0 ? 0 : cur + 1;
    const item = items[idx];
    if (!item) {
      nextLabel.textContent = 'Último bloque';
      nextEl.textContent = '--:--:--';
      nextEl.classList.remove('is-late');
    } else {
      const diff = secondsUntil(item.time, st.event.tz, now, st.event.startsAt);
      const late = diff < 0;
      nextEl.classList.toggle('is-late', late);
      if (diff === null) {
        nextLabel.textContent = 'Fecha por definir';
        nextEl.textContent = '--:--:--';
      } else if (late) {
        // El bloque ya debería haber empezado: el evento va atrasado, no una cuenta enorme hacia atrás.
        nextLabel.textContent = 'En breve continuamos';
        nextEl.textContent = '00:00:00';
      } else {
        nextLabel.textContent = cur < 0 ? 'Primer bloque en' : 'Siguiente bloque en';
        nextEl.textContent = hms(diff);
      }
    }
    countEl.textContent = cur < 0 ? `sin bloque actual · ${items.length} bloques` : `bloque ${pad2(cur + 1)} / ${pad2(items.length)}`;
    const p = cur < 0 ? 0 : (cur + 1) / items.length;
    bar.style.transform = `scaleX(${p})`;
  }

  return {
    update(s) {
      st = s;
      const { items, current: cur } = s.itinerary;
      dateEl.textContent = dayText(s.event.startsAt, s.event.tz) || 'Fecha por definir';
      if (!items.length) {
        mount(list, html`<li class="empty">El itinerario todavía está vacío.</li>`);
        paintNext(sock?.now() ?? Date.now());
        return;
      }
      let start = 0;
      if (items.length > WINDOW) start = Math.max(0, Math.min(Math.max(cur, 0) - 2, items.length - WINDOW));
      const nextIndex = cur < 0 ? 0 : cur + 1;
      const rows = items.slice(start, start + WINDOW).map((it, k) => {
        const i = start + k;
        const cls = i === cur ? 'is-cursor' : cur >= 0 && i < cur ? 'is-past' : '';
        const tag = i === nextIndex ? 'siguiente' : '';
        return html`<li class="row ${cls}">
          <span class="addr">${it.time}</span>
          <span class="what">
            <span class="what-head">
              ${i === cur ? html`<span class="now-badge"><svg class="now-reindeer" viewBox="0 0 10 9" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="0" width="1" height="2" fill="var(--gold-dark)"/><rect x="1" y="0" width="1" height="1" fill="var(--gold-dark)"/><rect x="5" y="0" width="1" height="2" fill="var(--gold-dark)"/><rect x="6" y="0" width="1" height="1" fill="var(--gold-dark)"/><rect x="2" y="2" width="5" height="3" fill="var(--mascot)"/><rect x="6" y="3" width="3" height="2" fill="var(--mascot)"/><rect x="5" y="3" width="1" height="1" fill="var(--on-cursor)"/><rect class="reindeer-nose" x="9" y="3" width="1" height="1" fill="var(--noel-red)"/><rect x="2" y="5" width="4" height="1" fill="var(--noel-green)"/><rect x="1" y="6" width="5" height="2" fill="var(--mascot)"/><rect x="1" y="8" width="1" height="1" fill="var(--gold-dark)"/><rect x="5" y="8" width="1" height="1" fill="var(--gold-dark)"/></svg><span>ahora</span></span>` : ''}
              <span class="it-block-icon">${blockIcon(it)}</span>
              <b>${it.title}</b>
            </span>
            ${it.note ? html`<small>${it.note}</small>` : ''}
          </span>
          <span class="tail">${activityChip(it)}${tag ? html`<span class="tag">${tag}</span>` : ''}</span>
        </li>`;
      });
      mount(list, html`${rows}`);
      paintNext(sock?.now() ?? Date.now());
    },
    tick(now) {
      paintNext(now);
    },
  };
}

// ---------- leaderboard ----------

function leaderboard(root) {
  root.innerHTML = '<section class="sc sc-leader"><h1 class="title">Leaderboard<small class="leader-note">Puntajes individuales en vivo</small></h1><ol class="dump"></ol><p class="empty" hidden>Todavía no hay participantes.</p></section>';
  const note = $('.leader-note', root);
  const list = $('.dump', root);
  const empty = $('.empty', root);
  const rows = new Map(); // id -> { el, points }
  let first = true;
  const timers = new Map();
  const cupRows = [
    '.111111.',
    '11111111',
    '1.1111.1',
    '1.1111.1',
    '.111111.',
    '..1111..',
    '...11...',
    '..1111..',
    '.111111.',
  ];
  const cupColors = { 1: '#ffd54a', 2: '#c9ced6', 3: '#d68a4c' };

  function trophyIcon(rank) {
    const pixels = cupRows.flatMap((line, y) => [...line].flatMap((pixel, x) => (
      pixel === '1' ? [`<rect x="${x}" y="${y}" width="1" height="1"/>`] : []
    ))).join('');
    return `<svg class="trophy" viewBox="0 0 8 9" fill="${cupColors[rank]}" shape-rendering="crispEdges" aria-hidden="true">${pixels}</svg>`;
  }

  function portrait(participant) {
    let seed = 2166136261;
    for (const char of `${participant.id}:${participant.name}`) {
      seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
    }
    const backgrounds = ['#ff3b30', '#00b85c', '#ffb020', '#4a90e2', '#b04ae2'];
    const skins = ['#f1c9a0', '#d9a273', '#a8734a', '#f7dcc0'];
    const hair = ['#2b1a0e', '#0a0706', '#c9803c', '#eee'];
    const outfits = ['#f5f3ee', '#00b85c', '#4a90e2', '#ffb020'];
    const bg = backgrounds[seed % backgrounds.length];
    const skin = skins[(seed >>> 3) % skins.length];
    const hairColor = hair[(seed >>> 5) % hair.length];
    const outfit = outfits[(seed >>> 8) % outfits.length];
    return `<svg class="portrait-pixel" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true"><rect width="8" height="8" fill="${bg}"/><rect x="2" y="1" width="4" height="1" fill="${hairColor}"/><rect x="1" y="2" width="1" height="3" fill="${hairColor}"/><rect x="6" y="2" width="1" height="3" fill="${hairColor}"/><rect x="2" y="2" width="4" height="3" fill="${skin}"/><rect x="3" y="3" width="1" height="1" fill="#0a0706"/><rect x="5" y="3" width="1" height="1" fill="#0a0706"/><rect x="3" y="5" width="2" height="1" fill="#c0392b"/><rect x="1" y="6" width="6" height="2" fill="${outfit}"/></svg>`;
  }

  return {
    update(st) {
      const top = st.leaderboard.fromResult ? 5 : st.leaderboard.top;
      note.textContent = st.leaderboard.fromResult ? 'Top 5 individual' : 'Puntajes individuales en vivo';
      const ranked = [...st.participants]
        .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'es'))
        .slice(0, top);
      empty.hidden = ranked.length > 0;
      list.hidden = ranked.length === 0;
      root.style.setProperty('--n', String(Math.max(ranked.length, 1)));

      // FLIP: medir antes, reordenar, medir después, animar la diferencia.
      const before = new Map([...rows].map(([id, r]) => [id, r.el.getBoundingClientRect().top]));
      const keep = new Set(ranked.map((p) => p.id));
      for (const [id, r] of rows) {
        if (!keep.has(id)) {
          r.el.remove();
          rows.delete(id);
        }
      }
      let rank = 0;
      let prevPts = null;
      ranked.forEach((p, i) => {
        if (p.points !== prevPts) rank = i + 1;
        prevPts = p.points;
        let r = rows.get(p.id);
        if (!r) {
          const el = document.createElement('li');
          el.className = 'row';
          el.innerHTML = '<span class="addr"></span><span class="rank-icon" aria-hidden="true"></span><span class="portrait"></span><span class="what"><b></b></span><span class="pts"><span class="delta"></span><b class="num"></b></span>';
          $('.portrait', el).innerHTML = portrait(p);
          r = { el, points: p.points };
          rows.set(p.id, r);
        }
        const addrEl = $('.addr', r.el);
        const rankEl = $('.rank-icon', r.el);
        const whatEl = $('.what', r.el);
        const ptsEl = $('.pts', r.el);
        addrEl.textContent = String(rank).padStart(2, '0');
        r.el.dataset.rank = rank <= 3 ? String(rank) : 'other';
        rankEl.innerHTML = rank <= 3 ? trophyIcon(rank) : '';
        whatEl.firstChild.textContent = p.name;
        ptsEl.querySelector('.num').textContent = String(p.points);
        r.el.classList.toggle('is-cursor', i === 0);
        if (!first && p.points !== r.points) {
          const d = p.points - r.points;
          const delta = ptsEl.querySelector('.delta');
          delta.textContent = `${d > 0 ? '+' : ''}${d}`;
          r.el.classList.add('is-changed');
          clearTimeout(timers.get(p.id));
          timers.set(p.id, setTimeout(() => {
            r.el.classList.remove('is-changed');
            delta.textContent = '';
          }, 4000));
        }
        r.points = p.points;
        list.append(r.el); // append mueve el nodo y deja la lista en orden
      });
      if (!first && !motionReduced()) {
        for (const [id, r] of rows) {
          const was = before.get(id);
          if (was === undefined) continue;
          const dy = was - r.el.getBoundingClientRect().top;
          if (Math.abs(dy) > 1) {
            r.el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(0.16, 0.84, 0.24, 1)' });
          }
        }
      }
      first = false;
    },
    destroy() {
      timers.forEach(clearTimeout);
    },
  };
}

// ---------- premios ----------

function premioSeleccionado(display) {
  const still = preview || motionReduced();
  const theme = prizeTheme(display.title);
  const contender = ({ image, sticker, name }, revealed = false) => html`<figure class="prize-contender ${revealed ? 'is-revealed' : ''}">
    <div class="prize-contender__media">
      ${image || sticker ? html`<div class="prize-artwork ${image ? 'has-photo' : ''}">
        ${image ? html`<img class="prize-contender__image" data-prize-img src="${image}" alt="">` : ''}
        ${sticker ? html`<img class="prize-contender__sticker" data-prize-img src="${sticker}" alt="" ${still ? 'hidden' : ''}>
          ${still ? html`<canvas class="prize-contender__sticker" aria-hidden="true"></canvas>` : ''}` : ''}
      </div>` : ''}
    </div>
    <figcaption class="prize-contender__name" ${revealed ? html`role="status"` : ''}>${name}</figcaption>
  </figure>`;
  const pair = display.contenders ?? [];
  return html`<section class="sc sc-premios sc-premios--matchup ${display.revealed ? 'sc-premios--revealed' : ''}" data-prize-theme="${theme}">
    ${prizeBackdrop(theme)}
    <h1 class="title">${display.title}</h1>
    ${display.revealed ? html`<div class="prize-matchup">
      ${contender(display, true)}
    </div>` : html`<div class="prize-matchup prize-matchup--versus">
      ${contender(pair[0] ?? {})}
      <div class="prize-versus">
        <strong>VS</strong>
        ${display.revealAt ? html`<p class="prize-countdown" role="status" data-prize-clock>Revelando…</p>` : ''}
      </div>
      ${contender(pair[1] ?? {})}
    </div>`}
  </section>`;
}

function sizePrizeImage(image) {
  const artwork = image.parentElement;
  const isPhoto = image.classList.contains('prize-contender__image');
  const still = !isPhoto && artwork.querySelector('canvas');
  const ready = () => {
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height || image.parentElement !== artwork) return;
    if (isPhoto || !artwork.classList.contains('has-photo')) artwork.style.setProperty('--prize-ratio', width / height);
    if (still) {
      const scale = Math.min(1, 768 / Math.max(width, height));
      still.width = Math.max(1, Math.round(width * scale));
      still.height = Math.max(1, Math.round(height * scale));
      still.getContext('2d')?.drawImage(image, 0, 0, still.width, still.height);
    }
  };
  if (image.complete) ready();
  else image.addEventListener('load', ready, { once: true });
}

function premios(root) {
  const seen = new Map();
  let displayKey;
  let selectedId;
  let revealAt;
  let showingWinner = false;
  let rollStarted = false;

  function tick(now) {
    if (!revealAt || state.scene !== 'premios') return;
    const clock = $('[data-prize-clock]', root);
    const left = revealAt - now;
    const next = left > 0 ? `Revelando en ${Math.ceil(left / 1000)} s` : 'Revelando…';
    if (clock && clock.textContent !== next) clock.textContent = next;
    if (!preview && !rollStarted && left > 0) {
      rollStarted = sound.prizeCue('roll', Math.max(0, PRIZE_TIMING.roll - left));
    }
  }

  return {
    update(st) {
      const selected = st.prizes.find((prize) => prize.id === st.selectedPrizeId);
      const display = selected?.display;
      if (display) {
        const key = JSON.stringify([selected.id, display]);
        if (key === displayKey) return;
        const fresh = revealAt && display.revealed && display.revealedAt === revealAt && selected.id === selectedId &&
          Math.abs(sock.now() - revealAt) <= PRIZE_TIMING.cueLag;
        if (display.revealAt !== revealAt || selected.id !== selectedId || (showingWinner && !display.revealed)) {
          if (!preview) sound.prizeStop();
          revealAt = display.revealAt;
          rollStarted = false;
        }
        displayKey = key;
        selectedId = selected.id;
        showingWinner = display.revealed;
        const previous = [...root.querySelectorAll('[data-prize-img]')];
        mount(root, premioSeleccionado(display));
        for (const image of root.querySelectorAll('[data-prize-img]')) {
          const index = previous.findIndex((old) => old.className === image.className && old.getAttribute('src') === image.getAttribute('src'));
          if (index < 0) {
            sizePrizeImage(image);
          } else {
            const [saved] = previous.splice(index, 1);
            saved.hidden = image.hidden;
            image.replaceWith(saved);
            sizePrizeImage(saved);
          }
        }
        if (fresh && !preview) {
          sound.prizeCue('victory');
          if (!motionReduced()) {
            $('.is-revealed', root).animate(
              [{ clipPath: 'inset(0 42%)' }, { clipPath: 'inset(0 0%)' }],
              { duration: PRIZE_TIMING.entrance, easing: 'steps(6, end)' },
            );
          }
        }
        tick(sock.now());
        return;
      }

      if (!preview) sound.prizeStop();
      displayKey = selectedId = revealAt = undefined;
      showingWinner = false;
      rollStarted = false;
      if (!st.prizes.length) {
        mount(root, html`<section class="sc sc-premios"><h1 class="title">Premios Sistemas</h1><ol class="dump"><li class="pending"><b>Por definir</b><span>Los premios se anuncian más adelante.</span></li></ol></section>`);
        return;
      }
      const rows = st.prizes.map((p, i) => {
        const fresh = p.revealed && seen.get(p.id) === false;
        seen.set(p.id, p.revealed);
        return html`<li class="row ${p.revealed ? '' : 'is-hidden'} ${fresh ? 'is-changed' : ''}"><span class="addr">${hex(i + 1, 2)}</span><span class="what"><b>${p.title}</b></span><span class="winner">${p.revealed ? p.winner : html`<span class="sr-only">sin revelar</span>`}</span></li>`;
      });
      mount(root, html`<section class="sc sc-premios"><h1 class="title">Premios Sistemas</h1><ol class="dump">${rows}</ol></section>`);
    },
    tick,
    destroy() {
      if (!preview) sound.prizeStop();
    },
  };
}

// ---------- sorteo ----------

function layoutFor(game) {
  const total = slotsOf(game);
  if (game.mode === 'teams') {
    if (total <= 8) return { groups: game.teams, gcols: game.teams, rows: 1 };
    if (game.teams <= 2) return { groups: game.teams, gcols: 1, rows: game.teams };
    return { groups: game.teams, gcols: 2, rows: Math.ceil(game.teams / 2) };
  }
  const rows = total <= 6 ? 1 : total <= 12 ? 2 : 3;
  return { groups: 1, gcols: 1, rows };
}

function createActivityCarousel(games, target, durationMs, onCard) {
  const options = games.some((game) => game.id === target.id) ? games : [...games, target];
  const targetOffset = options.findIndex((game) => game.id === target.id);
  const loops = 5;
  const targetIndex = options.length * 2 + targetOffset;
  const repeated = Array.from({ length: loops }, () => options).flat();
  const el = document.createElement('div');
  el.className = 'activity-carousel';
  el.dataset.state = 'idle';
  el.setAttribute('aria-hidden', 'true');
  const track = document.createElement('div');
  track.className = 'activity-carousel__track';
  track.innerHTML = html`${repeated.map((game) => html`<div class="activity-card" data-type="${activityTypeKey(game.type)}">
    <span class="activity-card__icon">${activityIcon(game.icon, game.type)}</span>
    <span class="activity-card__name">${game.name}</span>
  </div>`)}`.s;
  const marker = document.createElement('span');
  marker.className = 'activity-carousel__marker';
  marker.setAttribute('aria-hidden', 'true');
  el.append(track, marker);

  const cards = [...track.children];
  const targetCard = cards[targetIndex];
  let animation = null;
  let targetX = 0;

  const measure = () => {
    targetX = el.clientWidth / 2 - (targetCard.offsetLeft + targetCard.offsetWidth / 2);
  };

  function land() {
    animation?.cancel();
    animation = null;
    cards.forEach((card, i) => {
      card.classList.toggle('is-target', i === targetIndex);
      card.classList.toggle('is-dim', i !== targetIndex);
    });
    // La tarjeta elegida se ensancha: hay que recentrar con su ancho ya aplicado.
    measure();
    track.style.transform = `translateX(${targetX}px)`;
    el.dataset.state = 'landed';
  }

  function watchRows(a) {
    let seen = Math.floor((a.effect?.getComputedTiming().progress ?? 0) * (targetIndex + 1));
    const frame = () => {
      if (animation !== a || a.playState === 'finished' || a.playState === 'idle') return;
      const progress = a.effect?.getComputedTiming().progress ?? 0;
      const passed = Math.floor(progress * (targetIndex + 1));
      if (passed > seen) {
        seen = passed;
        onCard(progress);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  return {
    el,
    play(elapsed = 0) {
      measure();
      if (motionReduced() || elapsed >= durationMs) {
        land();
        return Promise.resolve();
      }
      const from = el.clientWidth;
      track.style.transform = `translateX(${from}px)`;
      el.dataset.state = 'spinning';
      animation = track.animate(
        [{ transform: `translateX(${from}px)` }, { transform: `translateX(${targetX}px)` }],
        { duration: durationMs, easing: 'cubic-bezier(.08, .6, .12, 1)', fill: 'forwards' },
      );
      animation.currentTime = Math.max(0, elapsed);
      watchRows(animation);
      return animation.finished.then(land, () => {});
    },
    destroy() {
      animation?.cancel();
      animation = null;
      el.remove();
    },
  };
}

function sorteo(root) {
  root.innerHTML = '<section class="sc sc-sorteo"><div class="head"></div><div class="body"></div></section>';
  const head = $('.head', root);
  const body = $('.body', root);
  const sc = $('.sc-sorteo', root);
  let shown = null;
  let reels = [];
  let cancelled = false;
  let timers = [];
  let arena = null;
  // Para lectores de pantalla: lo que pasa en el duelo, dicho en palabras.
  const live = document.createElement('p');
  live.className = 'sr-only';
  live.setAttribute('role', 'status');
  sc.append(live);

  const clear = () => {
    reels.forEach((r) => r.destroy());
    reels = [];
    timers.forEach(clearTimeout);
    timers = [];
    arena?.destroy();
    arena = null;
    duels.abort();
  };

  // Desempate: la ruleta del cupo queda entre dos nombres, y cuando todas pararon sale el duelo a pantalla completa.
  // Todo sale del reloj del servidor (base = cuánto lleva el sorteo), así que todas las pantallas coinciden.
  function scheduleTie(d, tie, reel, label, flagHost, base) {
    const beginAt = playersSpinMs(d.players.length) + DUEL.beat;
    const endAt = beginAt + DUELS[tie.duel].ms;
    const winner = tie[tie.winner];
    const loser = tie[tie.winner === 'a' ? 'b' : 'a'];
    const target = { text: winner.name, addr: hex(winner.participantId) };
    const later = (ms, fn) => timers.push(setTimeout(() => !cancelled && fn(), Math.max(0, ms)));
    const flag = flagHost.querySelector('.tie-flag');
    const resolve = (ms) => {
      const rival = loser.name.split(/\s+/)[0];
      flag.classList.add('is-done');
      // La etiqueta es de una línea y de alto fijo: si "venció a …" no cabe en una columna angosta, se acorta.
      flag.textContent = `venció a ${rival}`;
      const fit = () => {
        if (flag.scrollWidth > flag.clientWidth) flag.textContent = `vs ${rival}`;
      };
      fit();
      requestAnimationFrame(fit); // si la columna todavía no está en la página, mide en el cuadro siguiente
      live.textContent = `Ganó ${winner.name}.`;
      return reel.respin(target, ms);
    };
    live.textContent = `Desempate por el cupo ${label}: ${tie.a.name} contra ${tie.b.name}.`;
    if (base >= endAt + DUEL.respin) {
      resolve(0);
      return;
    }
    if (base >= endAt) {
      resolve(Math.max(300, endAt + DUEL.respin - base));
      return;
    }
    const canPlay = !preview && !motionReduced() && base < beginAt + 600;
    if (canPlay) later(beginAt - base, () => duels.play(tie, label));
    later(endAt - base, () => resolve(DUEL.respin));
  }

  function renderIdle(st) {
    clear();
    const ready = st.participants.filter((p) => p.present).length;
    sc.dataset.phase = 'idle';
    mount(head, html``);
      mount(body, html`<div class="idle"><p class="prompt">Esperando actividad<span class="caret"></span></p><p class="meta">${ready} participantes presentes · ${st.games.length} actividades</p></div>`);
  }

  function renderGame(d, st) {
    clear();
    sc.dataset.phase = 'game';
    mount(head, html`<div class="game-heading"><h1 class="game-name">Sorteo de actividades</h1><p class="game-meta">El servidor ya eligió; mira qué actividad sale.</p></div>`);
    mount(body, html`<div class="game-stage"><div class="activity-carousel"></div><div class="game-info" role="status" hidden><p class="game-meta">${activityTypeLabel(d.game.type)} · ${modeText(d.game)}</p>${d.game.desc ? html`<p class="game-desc">${d.game.desc}</p>` : ''}</div></div>`);
    const carousel = createActivityCarousel(st.games, d.game, SPIN.game, rowClick);
    reels.push(carousel);
    $('.activity-carousel', body).replaceWith(carousel.el);
    const info = $('.game-info', body);
    const elapsed = sock.now() - d.gameStartedAt;
    carousel.play(elapsed).then(() => {
      if (cancelled) return;
      info.hidden = false;
      if (elapsed < SPIN.game - 200 && !preview) sound.fx.land();
    });
  }

  function renderPlayers(d, st) {
    clear();
    sc.dataset.phase = 'players';
    const g = d.game;
    mount(head, html`<div class="game-heading"><h1 class="game-name ${g.name.length > 26 ? 'is-long' : ''}">${g.name}</h1><p class="game-meta">${activityTypeLabel(g.type)} · ${modeText(g)}</p></div>`);

    const lay = layoutFor(g);
    const chosen = new Set(d.players.map((p) => p.participantId));
    const asItem = (p) => ({ text: p.name, addr: hex(p.id) });
    if (d.tie) {
      chosen.add(d.tie.a.participantId);
      chosen.add(d.tie.b.participantId);
    }
    let fillers = st.participants.filter((p) => p.present && !chosen.has(p.id)).map(asItem);
    if (fillers.length < 4) fillers = st.participants.filter((p) => p.present).map(asItem);

    body.style.setProperty('--gcols', String(lay.gcols));
    body.style.setProperty('--rows', String(lay.rows));
    mount(body, html`<div class="groups"></div>`);
    const groups = $('.groups', body);
    groups.dataset.rows = String(lay.rows);

    const perGroup = g.mode === 'teams' ? g.perTeam : d.players.length;
    const perRow = g.mode === 'teams' ? perGroup : Math.ceil(d.players.length / lay.rows);
    const base = sock.now() - d.playersStartedAt;

    const spinPromises = [];
    for (let gi = 0; gi < lay.groups; gi++) {
      const grp = document.createElement('section');
      grp.className = 'group';
      grp.style.setProperty('--cols', String(perRow));
      if (g.mode === 'teams') {
        grp.innerHTML = `<h2 class="group-name">Equipo ${teamLetter(gi)}</h2>`;
      }
      const row = document.createElement('div');
      row.className = 'reels';
      grp.append(row);
      groups.append(grp);
      const members = d.players.filter((p) => (g.mode === 'teams' ? p.team === gi : true));
      for (const p of members) {
        const isTie = d.tie && d.tie.slot === p.slot;
        const reroll = Number.isInteger(d.rerollSlot);
        const duration = SPIN.player + (reroll ? 0 : SPIN.stagger * p.slot);
        const elapsed = reroll && p.slot !== d.rerollSlot ? duration : base;
        const reel = createReel({
          kind: 'player',
          target: { text: p.name, addr: hex(p.participantId) },
          fillers,
          durationMs: duration,
          onRow: rowClick,
          data: { pid: p.participantId, team: p.team ?? '' },
          tie: isTie ? { a: asItem({ id: d.tie.a.participantId, name: d.tie.a.name }), b: asItem({ id: d.tie.b.participantId, name: d.tie.b.name }) } : null,
        });
        reels.push(reel);
        const wrap = document.createElement('div');
        wrap.className = 'reel-col';
        const label = g.mode !== 'teams' ? `J${p.slot + 1}` : `${teamLetter(gi)}${(p.slot % g.perTeam) + 1}`;
        wrap.insertAdjacentHTML('afterbegin', `<span class="slot-label">${label}${isTie ? '<em class="tie-flag">empate</em>' : ''}</span>`);
        if (isTie) scheduleTie(d, d.tie, reel, label, wrap, base);
        wrap.append(reel.el);
        wrap.insertAdjacentHTML('beforeend', '<span class="award" hidden></span>');
        row.append(wrap);
        spinPromises.push(
          reel.play(elapsed).then(() => {
            if (!cancelled && elapsed < duration - 200 && !preview) sound.fx.land();
          }),
        );
      }
    }
    body.insertAdjacentHTML('beforeend', '<div class="post-game" hidden></div>');
  }

  function renderFighting(d) {
    clear();
    sc.dataset.phase = 'fighting';
    const g = d.game;
    mount(head, html`<div class="game-heading"><h1 class="game-name ${g.name.length > 26 ? 'is-long' : ''}">${g.name}</h1><p class="game-meta">${activityTypeLabel(g.type)} · ${modeText(g)} · en juego</p></div>`);
    mount(body, html`<div class="arena-slot is-fullscreen"></div><div class="post-game" hidden></div>`);
    arena = createArena({ game: g, players: d.players, style: d.fightStyle, preview });
    arena.el.classList.add('is-fullscreen');
    $('.arena-slot', body).append(arena.el);
    arena.startFight();
  }

  function renderResult(d) {
    clear();
    const { game, result } = d;
    const elapsed = sock.now() - (result.closedAt ?? 0);
    const first = result.placements.find((p) => p.place === 1);
    const awards = new Map((result.individualAwards ?? []).map((p) => [p.participantId, p]));
    const winners = first.participantIds.map((id) => awards.get(id)?.name).filter(Boolean);
    const points = result.pointsByPlace[0];
    const team = first.team != null;
    const winner = team ? 'Ganadores' : (winners.join(', ') || 'Primer puesto');
    const perPerson = team ? ' por persona' : '';
    sc.dataset.phase = 'result';
    live.textContent = `${winners.join(', ')}. Más ${points} puntos${perPerson}.`;
    mount(head, html`<div class="game-heading"><h1 class="game-name ${game.name.length > 26 ? 'is-long' : ''}">${game.name}</h1><p class="game-meta">Resultado de la actividad</p></div>`);
    mount(body, html`<div class="arena-slot is-fullscreen"></div><div class="post-game" hidden></div>`);
    const slot = $('.arena-slot', body);
    const summary = $('.post-game', body);
    const showSummary = () => {
      slot.hidden = true;
      arena?.destroy();
      arena = null;
      summary.hidden = false;
      const rows = result.placements.flatMap((place) => {
        const names = place.participantIds.map((id) => awards.get(id)?.name).filter(Boolean);
        const members = team ? names : [names.join(', ')];
        return members.map((name) => ({ place: place.place, name, points: result.pointsByPlace[place.place - 1] ?? 0 }));
      });
      mount(summary, html`<div class="post-col result-final">
        <h2>${winner}</h2>
        ${team ? '' : html`<p class="result-points">+${points} puntos</p>`}
        <ol class="result-board ${rows.length > 8 ? 'result-board--columns' : ''}">${rows.map((row) => html`<li class="row ${row.place === 1 ? 'is-cursor' : ''}">
          <span class="addr">${row.place}.º</span><span class="what">${row.name}</span>
          <span class="pts">+${row.points}</span>
        </li>`)}</ol>
      </div>`);
    };
    if (preview || motionReduced() || elapsed >= RESULT_TIMING.victory) {
      showSummary();
      return;
    }
    arena = createArena({ game, players: d.players ?? result.individualAwards, style: d.fightStyle, preview });
    arena.el.classList.add("is-fullscreen");
    slot.append(arena.el);
    if (elapsed < 900) sound.fx.win();
    arena.playVictory(result, winners, elapsed);
    timers.push(setTimeout(showSummary, Math.max(0, RESULT_TIMING.victory - elapsed)));
  }

  function renderOpen(d) {
    clear();
    sc.dataset.phase = d.phase === 'result' ? 'result' : 'published';
    mount(head, html`<div class="game-heading"><h1 class="game-name ${d.game.name.length > 26 ? 'is-long' : ''}">${d.game.name}</h1><p class="game-meta">${activityTypeLabel(d.game.type)} · participación abierta</p></div>`);
    mount(body, html`<div class="activity-stage" data-type="${activityTypeKey(d.game.type)}"><div class="activity-stage__head"><span class="activity-stage__icon">${activityIcon(d.game.icon, d.game.type)}</span><p class="activity-type">${activityTypeLabel(d.game.type)} · abierta</p></div><p class="activity-desc">${d.game.desc || 'La actividad está en curso.'}</p>${d.game.durationMin ? html`<p class="activity-meta">Duración aproximada: ${d.game.durationMin} min</p>` : ''}${d.game.materials ? html`<p class="activity-meta">Materiales: ${d.game.materials}</p>` : ''}<div class="arena-slot"></div></div>`);
    const openPlayers = state.participants.filter((p) => p.present && (!d.openParticipantIds || d.openParticipantIds.includes(p.id))).map((p) => ({ participantId: p.id, name: p.name, team: null }));
    arena = createArena({ game: d.game, players: openPlayers, style: d.fightStyle, preview });
    $('.arena-slot', body).append(arena.el);
    arena.startFight();
  }

  return {
    update(st) {
      const d = st.draw;
      if (!d) {
        if (shown !== 'idle') {
          shown = 'idle';
          renderIdle(st);
        }
        return;
      }
      if (d.phase === 'result' && d.result) {
        const key = 'r' + (d.result.closeId ?? d.result.closedAt);
        if (shown !== key) {
          shown = key;
          renderResult(d);
        }
        return;
      }
      if (d.game.format === 'open' && d.phase === 'published') {
        const key = 'o' + d.seq;
        if (shown !== key) {
          shown = key;
          renderOpen(d);
        }
        return;
      }
      if (d.phase === 'game') {
        const key = `g${d.seq}`;
        if (shown !== key) {
          shown = key;
          renderGame(d, st);
        }
        return;
      }
      if (d.phase === 'fighting') {
        const key = `f${d.seq}`;
        if (shown !== key) {
          shown = key;
          renderFighting(d);
        }
        return;
      }
      const key = `p${d.seq}`;
      if (shown !== key) {
        shown = key;
        renderPlayers(d, st);
      }
    },
    destroy() {
      cancelled = true;
      clear();
    },
  };
}

// ---------- trivia ----------

function trivia(root) {
  root.innerHTML = `<section class="sc sc-trivia"></section>`;
  const box = $('.sc-trivia', root);
  let lastKey = '';
  let lastPhase = null;
  let lastTickSec = null;

  function render(st) {
    const tr = st.trivia;
    if (!tr) return;
    if (!preview && lastPhase === 'question' && tr.phase === 'revealed') {
      sound.fx.reveal();
    }
    lastPhase = tr.phase;

    const key = JSON.stringify([
      tr.phase,
      tr.questionIndex,
      tr.answeredCount,
      tr.played?.length ?? 0,
      tr.lastResult?.revealedAt ?? null,
      tr.ranking?.map((r) => [r.id, r.points, r.correct]) ?? [],
    ]);
    if (key === lastKey) return;
    lastKey = key;

    if (tr.phase === 'idle') {
      box.classList.remove('is-long');
      mount(box, html`
        <header class="tr-head">
          <h1 class="sc-title">TRIVIA SISTEMAS</h1>
          <p class="tr-meta">${tr.totalQuestions} preguntas · ${TRIVIA_COURSES.length} cursos · ${tr.durationMode === 'fixed' ? `${tr.durationSec}s` : '20s / 30s / 40s'}</p>
        </header>
        <div class="tr-courses">
          ${TRIVIA_COURSES.map((course, idx) => html`
            <div class="tr-course">
              <span class="addr">${hex(idx + 1, 2)}</span>
              <span>${course}</span>
            </div>`)}
        </div>
        <p class="tr-join">Entra en <b>/jugador/trivia</b> con tu correo institucional para responder y sumar puntos</p>
      `);
      return;
    }

    if (tr.phase === 'podium') {
      const rows = (tr.ranking ?? []).slice(0, 8);
      mount(box, html`
        <header class="tr-head">
          <h1 class="sc-title">RANKING TRIVIA</h1>
          <p class="tr-meta">${tr.played?.length ?? 0}/${tr.totalQuestions} preguntas jugadas</p>
        </header>
        ${rows.length ? html`
          <ol class="tr-rank">
            ${rows.map((row, idx) => html`
              <li class="tr-rank-row ${idx === 0 ? 'is-cursor' : ''}">
                <span class="addr">${hex(idx + 1, 2)}</span>
                <span class="tr-rank-name">${row.name}</span>
                <span class="tr-rank-hits">${row.correct}/${row.answered} aciertos</span>
                <span class="tr-rank-pts">+${row.points}</span>
              </li>`)}
          </ol>` : html`<p class="tr-empty">Todavía no hay puntajes registrados en esta Trivia.</p>`}
      `);
      return;
    }

    const q = tr.question;
    if (!q) return;
    const revealed = tr.phase === 'revealed';
    const res = tr.lastResult;
    const totalVotes = res?.total ?? 0;
    const longCopy = q.prompt.length > 125 || q.options.some((opt) => opt.length > 85);
    box.classList.toggle('is-long', longCopy);

    mount(box, html`
      <div class="tr-top">
        <div class="tr-tags">
          <span class="tr-num">${pad2(tr.questionIndex + 1)}/${pad2(tr.totalQuestions)}</span>
          <span class="tr-course-tag">${q.course}</span>
          <span class="tr-diff">${TRIVIA_DIFFICULTY_LABEL[q.difficulty] ?? q.difficulty}</span>
        </div>
        <div class="tr-status">
          <span class="tr-count">${revealed ? `${res?.correctCount ?? 0}/${totalVotes} aciertos` : `${tr.answeredCount} ${tr.answeredCount === 1 ? 'respuesta' : 'respuestas'}`}</span>
          <span class="tr-clock" data-tr-clock>${revealed ? 'FIN' : `${tr.activeDurationSec ?? tr.durationSec}s`}</span>
        </div>
      </div>
      <div class="tr-bar" aria-hidden="true"><div class="tr-bar-fill" data-tr-bar></div></div>
      <p class="tr-prompt">${q.prompt}</p>
      <div class="tr-grid">
        ${q.options.map((opt, idx) => {
          const isCorrect = revealed && idx === q.answer;
          const isWrong = revealed && idx !== q.answer;
          const votes = res ? res.counts[idx] : null;
          return html`
            <div class="tr-opt ${isCorrect ? 'is-correct' : ''} ${isWrong ? 'is-dim' : ''}">
              <span class="tr-letter">${TRIVIA_OPTION_LETTERS[idx]}</span>
              <span class="tr-opt-text">${opt}</span>
              ${revealed ? html`<span class="tr-opt-votes">${isCorrect ? 'OK · ' : ''}${votes}</span>` : ''}
            </div>`;
        })}
      </div>
      ${revealed ? html`
        <div class="tr-foot">
          ${res?.top?.length
            ? html`<span class="tr-foot-label">Más rápidos:</span> ${res.top.slice(0, 3).map((w) => html`<span class="tr-winner">${w.name} <b>+${w.points}</b></span>`)}`
            : html`<span class="tr-foot-label">Nadie acertó esta pregunta.</span>`}
        </div>` : html`
        <div class="tr-foot">
          <span class="tr-foot-label">Responde ahora en /jugador/trivia</span>
        </div>`}
    `);
  }

  function tick(now) {
    const tr = state?.trivia;
    if (!tr || tr.phase !== 'question' || !tr.endsAt || !tr.startedAt) {
      lastTickSec = null;
      return;
    }
    const total = Math.max(1000, tr.endsAt - tr.startedAt);
    const leftMs = Math.max(0, tr.endsAt - now);
    const leftSec = Math.ceil(leftMs / 1000);
    const pct = Math.min(100, Math.max(0, (leftMs / total) * 100));
    const clockEl = $('[data-tr-clock]', box);
    if (clockEl) {
      clockEl.textContent = `${leftSec}s`;
      clockEl.classList.toggle('is-urgent', leftSec <= 5 && leftSec > 0);
    }
    const barEl = $('[data-tr-bar]', box);
    if (barEl) {
      barEl.style.width = `${pct.toFixed(1)}%`;
      barEl.classList.toggle('is-urgent', leftSec <= 5 && leftSec > 0);
    }
    if (!preview && leftSec > 0 && leftSec <= 5 && leftSec !== lastTickSec) {
      lastTickSec = leftSec;
      sound.fx.type();
    }
  }

  return {
    update(st) {
      render(st);
      tick(sock?.now() ?? Date.now());
    },
    tick,
  };
}

const SCENES = {
  contador, itinerario, sorteo, leaderboard, premios,
  confesiones: (root) => createConfessionsScene(root, { now: () => sock.now(), still: () => preview || motionReduced() }),
  trivia,
};

// Navidad y sorpresas se cambian desde /control (o con ?noel=0 / ?noel=1 para ensayar).
const noelActive = () => document.documentElement.classList.contains('is-noel');

// ---------- colores navideños: pino de tarde, azul de noche ----------

// Con la Navidad encendida el fondo deja de ser negro cacao. `null` es el cacao de siempre; un número de
// 0 (tarde) a 1 (noche) es la paleta de public/js/palette.js. Solo cambian los tokens de superficie y tinta.
// Con ?theme=tarde|noche|auto (o un número de 0 a 1) se ensaya sin tocar /control.
function wantedTone() {
  const s = state?.settings ?? {};
  const forced = params.get('noel');
  if (!(forced === '1' || (forced !== '0' && s.noel !== false))) return null;
  const mode = params.get('theme') ?? s.theme ?? 'auto';
  if (mode === 'tarde') return 0;
  if (mode === 'noche') return 1;
  if (mode !== 'auto' && Number.isFinite(Number(mode))) return Math.min(1, Math.max(0, Number(mode)));
  const from = toMinutes(s.nightFrom) ?? toMinutes(DEFAULT_FROM);
  const to = toMinutes(s.nightTo) ?? toMinutes(DEFAULT_TO);
  return nightProgress(minuteOfDay(sock?.now() ?? Date.now(), state?.event.tz), from, to);
}

const TONE_TOKENS = Object.keys(paletteAt(0));
const TONE_STEPS = 8;
let toneNow;
let toneGoal;
let toneTimer = 0;

function paintTone(t) {
  toneNow = t;
  const root = document.documentElement.style;
  if (t === null) for (const name of TONE_TOKENS) root.removeProperty(name);
  else for (const [name, value] of Object.entries(paletteAt(t))) root.setProperty(name, value);
}

// El paso de la tarde a la noche es lento (un 0.5 % cada vez, no se nota). Cuando alguien fuerza otro
// momento desde /control el cambio va en 8 pasos y no a golpe; sin animación, de una vez.
function setTone(goal) {
  const next = goal === null ? null : Math.round(goal * 200) / 200;
  if (next === toneGoal) return;
  toneGoal = next;
  clearInterval(toneTimer);
  const from = toneNow;
  const far = typeof from === 'number' && typeof next === 'number' && Math.abs(next - from) > 0.05;
  if (!far || preview || motionReduced()) {
    paintTone(next);
    return;
  }
  let step = 0;
  toneTimer = setInterval(() => {
    step += 1;
    paintTone(step >= TONE_STEPS ? next : from + ((next - from) * step) / TONE_STEPS);
    if (step >= TONE_STEPS) clearInterval(toneTimer);
  }, 110);
}

function applyLook() {
  const s = state.settings;
  const forced = params.get('noel');
  const noelOn = forced === '1' || (forced !== '0' && s.noel !== false);
  document.documentElement.classList.toggle('is-noel', noelOn);
  noel?.set(noelOn, { calm: motionReduced() });
  const surprises = s.surprises !== false;
  mascots?.setEnabled(surprises);
  director?.setEnabled(surprises);
}

// ---------- arranque ----------

sock = connect({
  role: 'screen',
  preview,
  onStatus: setLink,
  onState(msg) {
    state = msg.state;
    setTone(wantedTone());
    drawFrame();
    if (!preview) {
      sound.setRoom({ music: state.settings.music !== false, sfx: state.settings.sfx !== false });
      applyLook();
    }
    const targetScene = state.scene;
    if (!preview && targetScene !== 'premios') sound.prizeStop();
    if (transitioning) {
      if (current.name === targetScene) current.api.update(state);
    } else if (current.name && targetScene !== current.name && !preview && !motionReduced() &&
      targetScene !== 'confesiones' && !(targetScene === 'premios' && state.selectedPrizeId) &&
      !(targetScene === 'sorteo' && state.draw?.phase === 'result') &&
      !(targetScene === 'leaderboard' && state.leaderboard.fromResult)) {
      transitioning = true;
      fx.run(() => show(state.scene), SCENE_LABEL[targetScene].toLowerCase().replace(/\s+/g, '-'), params.get('fx')).finally(() => {
        transitioning = false;
        show(state.scene);
      });
    } else {
      show(targetScene);
    }
    tickClock();
  },
});
schedule();

// ---------- sonido, mascota y cursor ----------

if (!preview) {
  // Música y efectos se encienden por separado. Teclas: M y E.
  const CH = {
    music: { btn: $('#music'), name: 'música', key: 'm' },
    sfx: { btn: $('#sfx'), name: 'efectos', key: 'e' },
  };
  const word = { off: 'off', on: 'on', wait: 'toca aquí', muted: 'en silencio' };
  sound.onChange((st) => {
    for (const [ch, { btn, name }] of Object.entries(CH)) {
      btn.dataset.state = st[ch];
      btn.textContent = `${name}: ${word[st[ch]]}`;
      btn.setAttribute('aria-pressed', String(st[ch] !== 'off'));
    }
  });
  // Canciones de fondo: se bajan una vez, se guardan en este navegador y se ponen al día solas. El pie cuenta cuántas van.
  const songsNote = $('#songs');
  const library = createSongLibrary({
    onChange({ total, have }) {
      songsNote.hidden = !total || have >= total;
      songsNote.textContent = `canciones ${have}/${total}`;
    },
  });
  songPlayer = createSongPlayer({ sound, library });
  library.start();
  const flip = (ch) => (sound.status(ch) === 'wait' ? sound.unlock() : sound.toggle(ch));
  for (const [ch, { btn }] of Object.entries(CH)) btn.addEventListener('click', () => flip(ch));
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const hit = Object.entries(CH).find(([, c]) => c.key === e.key.toLowerCase());
    if (hit) flip(hit[0]);
  });
  // Si la página se recargó con algo encendido, el primer toque o tecla lo retoma.
  const gesture = (e) => {
    const own = e.target.closest?.('#music, #sfx') || (e.type === 'keydown' && ['m', 'e'].includes(e.key.toLowerCase()));
    if (!own) sound.unlock();
  };
  addEventListener('pointerdown', gesture, true);
  addEventListener('keydown', gesture, true);

  // Navidad (nieve y guirnalda), mascotas y sucesos al azar. Con movimiento reducido solo queda la guirnalda quieta.
  noel = createNoel({ canvas: $('#noel') });
  if (!motionReduced()) {
    const busyNow = () => transitioning || current.name === 'confesiones' || spinning(sock?.now() ?? Date.now());
    mascots = createMascots({
      layer: $('#props'),
      first: params.get('mascot') === 'now' ? [1, 2] : [28, 48],
      canGo: () => !busyNow() && !director?.running,
      hat: () => noelActive() && Math.random() < 0.55,
      fx: { appear: () => sound.fx.mascot(0), hop: () => sound.fx.mascot(1), hit: () => sound.fx.hit(), boom: () => sound.fx.boom() },
    });
    mascots.setTense(finalStretch);
    director = createDirector({
      layer: $('#props'),
      host,
      scene: () => current,
      mascots,
      noel,
      fx: sound.fx,
      canRun: () => !busyNow(),
      noelOn: noelActive,
      remaining: () => secondsToStart(sock?.now() ?? Date.now()),
      force: params.get('gag'),
    });
  }

  // Ensayo de un duelo sin sortear nada: /pantalla?duel=vaqueros&win=b&a=Ana&b=Beto
  const rehearse = params.get('duel');
  if (rehearse && duels.kinds.includes(rehearse)) {
    const who = (key, fallback) => ({ name: params.get(key) || fallback });
    setTimeout(() => duels.play({ duel: rehearse, a: who('a', 'Ana Pérez'), b: who('b', 'Beto Ruiz'), winner: params.get('win') === 'b' ? 'b' : 'a' }, 'J1'), 1500);
  }
}

// El puntero aparece al moverlo y se esconde a los segundos: el proyector no muestra cursor.
let idle = 0;
addEventListener('pointermove', () => {
  document.body.classList.add('is-active');
  clearTimeout(idle);
  idle = setTimeout(() => document.body.classList.remove('is-active'), 2500);
});
