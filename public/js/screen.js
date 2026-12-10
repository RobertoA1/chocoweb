import { connect } from './socket.js';
import { $, html, mount, clockText, startText, split, pad2, hex8 } from './dom.js';
import { SPIN, DUEL, DUELS, SCENE_LABEL, hex, modeText, teamLetter, slotsOf, playersSpinMs, playersSettleMs } from './shared.js';
import { createReel, motionReduced } from './reel.js';
import { createTransitions } from './fx.js';
import { createMascots } from './mascot.js';
import { createNoel } from './noel.js';
import { createDirector } from './events.js';
import { createDuels } from './duels.js';
import { TENSE_FROM } from './score.js';
import { paletteAt, nightProgress, minuteOfDay, toMinutes, DEFAULT_FROM, DEFAULT_TO } from './palette.js';
import sound from './sound.js';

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

function tickClock() {
  if (!sock) return;
  const now = sock.now();
  $('#clock').textContent = clockText(now, state?.event.tz);
  current.api?.tick?.(now);
  setTone(wantedTone());
  if (preview) return;
  sound.setScene(current.name);
  sound.duck(duckLevel(now));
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
  root.innerHTML = '<section class="sc sc-itinerario"><h1 class="title">Itinerario</h1><ol class="dump"></ol></section>';
  const list = $('.dump', root);
  const WINDOW = 9;
  return {
    update(st) {
      const { items, current: cur } = st.itinerary;
      if (!items.length) {
        mount(list, html`<li class="empty">El itinerario todavía está vacío.</li>`);
        return;
      }
      let start = 0;
      if (items.length > WINDOW) start = Math.max(0, Math.min(Math.max(cur, 0) - 2, items.length - WINDOW));
      const rows = items.slice(start, start + WINDOW).map((it, k) => {
        const i = start + k;
        const cls = i === cur ? 'is-cursor' : cur >= 0 && i < cur ? 'is-past' : '';
        const tag = i === cur ? 'ahora' : i === cur + 1 && cur >= 0 ? 'siguiente' : '';
        return html`<li class="row ${cls}"><span class="addr">${it.time}</span><span class="what"><b>${it.title}</b>${it.note ? html`<small>${it.note}</small>` : ''}</span><span class="tag">${tag}</span></li>`;
      });
      mount(list, html`${rows}`);
    },
  };
}

// ---------- leaderboard ----------

function leaderboard(root) {
  root.innerHTML = '<section class="sc sc-leader"><h1 class="title">Leaderboard</h1><ol class="dump"></ol><p class="empty" hidden>Todavía nadie tiene puntos.</p></section>';
  const list = $('.dump', root);
  const empty = $('.empty', root);
  const rows = new Map(); // id -> { el, points }
  let first = true;
  const timers = new Map();

  return {
    update(st) {
      const top = st.leaderboard.top;
      const ranked = st.participants
        .filter((p) => p.points !== 0)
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
          el.innerHTML = '<span class="addr"></span><span class="what"><b></b></span><span class="pts"><span class="delta"></span><b class="num"></b></span>';
          r = { el, points: p.points };
          rows.set(p.id, r);
        }
        const [addrEl, whatEl, ptsEl] = r.el.children;
        addrEl.textContent = String(rank).padStart(2, '0');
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

function premios(root) {
  root.innerHTML = '<section class="sc sc-premios"><h1 class="title">Premios Sistemas</h1><ol class="dump"></ol></section>';
  const list = $('.dump', root);
  const seen = new Map();
  return {
    update(st) {
      if (!st.prizes.length) {
        mount(list, html`<li class="pending"><b>Por definir</b><span>Los premios se anuncian más adelante.</span></li>`);
        return;
      }
      const rows = st.prizes.map((p, i) => {
        const fresh = p.revealed && seen.get(p.id) === false;
        seen.set(p.id, p.revealed);
        return html`<li class="row ${p.revealed ? '' : 'is-hidden'} ${fresh ? 'is-changed' : ''}"><span class="addr">${hex(i + 1, 2)}</span><span class="what"><b>${p.title}</b></span><span class="winner">${p.revealed ? p.winner : html`<span class="sr-only">sin revelar</span>`}</span></li>`;
      });
      mount(list, html`${rows}`);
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

function sorteo(root) {
  root.innerHTML = '<section class="sc sc-sorteo"><div class="head"></div><div class="body"></div></section>';
  const head = $('.head', root);
  const body = $('.body', root);
  const sc = $('.sc-sorteo', root);
  let shown = null;
  let reels = [];
  let cancelled = false;
  let resultSeq; // undefined hasta la primera actualización: no suena nada al entrar tarde
  let timers = [];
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
    mount(body, html`<div class="idle"><p class="prompt">Esperando sorteo<span class="caret"></span></p><p class="meta">${ready} participantes presentes · ${st.games.length} juegos</p></div>`);
  }

  function renderGame(d, st) {
    clear();
    sc.dataset.phase = 'game';
    mount(head, html``);
    mount(body, html`<div class="game-stage"><div class="reel-head"><span>dir</span><span>juego</span></div><div class="slot"></div><p class="game-meta" hidden></p></div>`);
    const fillers = st.games.map((g) => ({ text: g.name, addr: hex(g.id) }));
    const reel = createReel({ kind: 'game', target: { text: d.game.name, addr: hex(d.game.id) }, fillers, durationMs: SPIN.game, onRow: rowClick });
    reels.push(reel);
    $('.slot', body).append(reel.el);
    const meta = $('.game-meta', body);
    meta.textContent = `${modeText(d.game)} · ${d.game.points} ${d.game.points === 1 ? 'punto' : 'puntos'}`;
    const elapsed = sock.now() - d.gameStartedAt;
    reel.play(elapsed).then(() => {
      if (cancelled) return;
      meta.hidden = false;
      if (elapsed < SPIN.game - 200 && !preview) sound.fx.land();
    });
  }

  function renderPlayers(d, st) {
    clear();
    sc.dataset.phase = 'players';
    const g = d.game;
    mount(head, html`<h1 class="game-name ${g.name.length > 26 ? 'is-long' : ''}">${g.name}</h1><p class="game-meta">${modeText(g)} · ${g.points} ${g.points === 1 ? 'punto' : 'puntos'}</p>`);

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
        const reel = createReel({
          kind: 'player',
          target: { text: p.name, addr: hex(p.participantId) },
          fillers,
          durationMs: SPIN.player + SPIN.stagger * p.slot,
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
        const dur = SPIN.player + SPIN.stagger * p.slot;
        reel.play(base).then(() => {
          if (!cancelled && base < dur - 200 && !preview) sound.fx.land();
        });
      }
    }
  }

  function markResult(d) {
    if (d.phase === 'result') {
      if (resultSeq !== undefined && resultSeq !== d.seq && !preview) sound.fx.win();
      resultSeq = d.seq;
    } else if (resultSeq === undefined) {
      resultSeq = null;
    }
    for (const col of body.querySelectorAll('.reel-col')) {
      const pid = Number(col.querySelector('.reel').dataset.pid);
      const win = d.phase === 'result' && d.winner?.participantIds.includes(pid);
      col.classList.toggle('is-win', Boolean(win));
      col.classList.toggle('is-lose', d.phase === 'result' && !win);
      const award = col.querySelector('.award');
      award.hidden = !win;
      if (win) award.textContent = `+${d.winner.points}`;
    }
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
      if (d.phase === 'game') {
        const key = `g${d.seq}`;
        if (shown !== key) {
          shown = key;
          renderGame(d, st);
        }
        return;
      }
      const key = `p${d.seq}`;
      if (shown !== key) {
        shown = key;
        renderPlayers(d, st);
      }
      markResult(d);
    },
    destroy() {
      cancelled = true;
      clear();
    },
  };
}

const SCENES = { contador, itinerario, sorteo, leaderboard, premios };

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
    if (transitioning) {
      // La escena nueva se pinta a mitad de la transición con el estado más reciente.
      current.api?.update(state);
    } else if (current.name && state.scene !== current.name && !motionReduced()) {
      transitioning = true;
      fx.run(() => show(state.scene), SCENE_LABEL[state.scene].toLowerCase().replace(/\s+/g, '-'), params.get('fx')).finally(() => {
        transitioning = false;
        if (state.scene !== current.name) show(state.scene);
      });
    } else {
      show(state.scene);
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
    const busyNow = () => transitioning || spinning(sock?.now() ?? Date.now());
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
