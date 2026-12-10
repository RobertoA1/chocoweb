import { connect } from './socket.js';
import { $, html, mount, clockText, startText, split, pad2, hex8 } from './dom.js';
import { SPIN, hex, modeText, teamLetter, slotsOf } from './shared.js';
import { createReel, motionReduced } from './reel.js';

const params = new URLSearchParams(location.search);
const preview = params.get('preview') === '1';
if (preview) document.documentElement.classList.add('is-preview');

const host = $('#scene');
let state = null;
let sock = null;
let current = { name: null, api: null };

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

function tickClock() {
  if (!sock) return;
  $('#clock').textContent = clockText(sock.now(), state?.event.tz);
  current.api?.tick?.(sock.now());
}

function show(name) {
  if (current.name !== name) {
    current.api?.destroy?.();
    host.replaceChildren();
    host.dataset.scene = name;
    current = { name, api: SCENES[name](host) };
  }
  current.api.update(state);
}

// ---------- contador ----------

function contador(root) {
  root.innerHTML = '<section class="sc sc-contador"><h1 class="title"></h1><div class="digits" role="timer"></div><p class="facts"><span class="when"></span><span class="hexline"></span></p></section>';
  const title = $('.title', root);
  const digits = $('.digits', root);
  const when = $('.when', root);
  const hexline = $('.hexline', root);
  let shape = '';
  let last = null;

  function build(units, negative) {
    const labels = { d: 'días', h: 'horas', m: 'min', s: 'seg' };
    const body = units.map((u, i) => html`${i ? html`<i class="colon">:</i>` : ''}<span class="unit"><b data-u="${u}">00</b><em>${labels[u]}</em></span>`);
    mount(digits, html`${negative ? html`<i class="plus">+</i>` : ''}${body}`);
    digits.dataset.n = String(units.length);
    digits.dataset.sign = negative ? '+' : '-';
  }

  const api = {
    update(st) {
      last = st;
      title.textContent = st.event.name;
      api.tick(sock?.now() ?? Date.now());
    },
    tick(now) {
      if (!last) return;
      const startsAt = last.event.startsAt;
      if (!startsAt) {
        if (shape !== 'none') {
          shape = 'none';
          mount(digits, html`<span class="unit"><b>--:--:--</b></span>`);
          digits.dataset.n = '3';
        }
        when.textContent = 'Todavía no hay hora de inicio.';
        hexline.textContent = '';
        return;
      }
      const diff = Date.parse(startsAt) - now;
      const t = split(diff);
      const units = t.d > 0 ? ['d', 'h', 'm', 's'] : ['h', 'm', 's'];
      const key = units.join('') + (diff < 0 ? '+' : '-');
      if (shape !== key) {
        shape = key;
        build(units, diff < 0);
      }
      for (const u of units) {
        const el = digits.querySelector(`[data-u="${u}"]`);
        const txt = pad2(t[u]);
        if (el && el.textContent !== txt) el.textContent = txt;
      }
      if (diff < 0) {
        when.textContent = `El evento empezó a las ${startText(startsAt, last.event.tz).split(' · ')[0]}.`;
        hexline.textContent = `transcurrido ${hex8(t.total)} s`;
      } else {
        when.textContent = `Empieza a las ${startText(startsAt, last.event.tz)}`;
        hexline.textContent = `falta ${hex8(t.total)} s`;
      }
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

  const clear = () => {
    reels.forEach((r) => r.destroy());
    reels = [];
  };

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
    const reel = createReel({ kind: 'game', target: { text: d.game.name, addr: hex(d.game.id) }, fillers, durationMs: SPIN.game });
    reels.push(reel);
    $('.slot', body).append(reel.el);
    const meta = $('.game-meta', body);
    meta.textContent = `${modeText(d.game)} · ${d.game.points} ${d.game.points === 1 ? 'punto' : 'puntos'}`;
    const elapsed = sock.now() - d.gameStartedAt;
    reel.play(elapsed).then(() => {
      if (!cancelled) meta.hidden = false;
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
        const reel = createReel({
          kind: 'player',
          target: { text: p.name, addr: hex(p.participantId) },
          fillers,
          durationMs: SPIN.player + SPIN.stagger * p.slot,
          data: { pid: p.participantId, team: p.team ?? '' },
        });
        reels.push(reel);
        const wrap = document.createElement('div');
        wrap.className = 'reel-col';
        if (g.mode !== 'teams') wrap.insertAdjacentHTML('afterbegin', `<span class="slot-label">J${p.slot + 1}</span>`);
        else wrap.insertAdjacentHTML('afterbegin', `<span class="slot-label">${teamLetter(gi)}${(p.slot % g.perTeam) + 1}</span>`);
        wrap.append(reel.el);
        wrap.insertAdjacentHTML('beforeend', '<span class="award" hidden></span>');
        row.append(wrap);
        reel.play(base);
      }
    }
  }

  function markResult(d) {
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

// ---------- arranque ----------

sock = connect({
  role: 'screen',
  preview,
  onStatus: setLink,
  onState(msg) {
    state = msg.state;
    drawFrame();
    show(state.scene);
    tickClock();
  },
});
setInterval(tickClock, 200);
