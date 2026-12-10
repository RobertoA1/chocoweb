import { connect } from '/js/socket.js';
import { $, $$, html, mount, split, pad2, toLocalInput, esc } from '/js/dom.js';
import { SCENES, SCENE_LABEL, SPIN, DUELS, DUEL_KINDS, DUEL, hex, modeText, playersSettleMs, teamLetter } from '/js/shared.js';

const TABS = [
  ['contador', 'Contador'],
  ['itinerario', 'Itinerario'],
  ['sorteo', 'Sorteo'],
  ['leaderboard', 'Leaderboard'],
  ['premios', 'Premios Sistemas'],
  ['datos', 'Datos'],
];
const FORM_PANELS = new Set(['contador', 'premios', 'datos']);

let state = null;
let presence = { screens: 0, controls: 0 };
let link = 'connecting';
let lastRev = -1;
const ui = {
  tab: TABS.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : 'contador',
  dirty: false,
  gameSel: 'random',
  duelSel: 'random',
  filter: '',
  timer: null,
};

const panel = $('#panel');
const sock = connect({
  role: 'control',
  onStatus(s) {
    link = s;
    renderBar();
  },
  onState(msg) {
    state = msg.state;
    presence = msg.presence;
    const changed = state.rev !== lastRev;
    lastRev = state.rev;
    renderBar();
    if (!changed) return;
    renderRemote();
    renderTabs();
    if (FORM_PANELS.has(ui.tab) && ui.dirty) {
      say('Hay cambios guardados por otra sesión. Guarda o descarta lo tuyo para verlos.', false);
      return;
    }
    renderPanel();
  },
});

// ---------- avisos y comandos ----------

let sayTimer;
function say(text, error = false) {
  const el = $('#status');
  el.textContent = text;
  el.classList.toggle('is-error', error);
  el.classList.add('is-on');
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => el.classList.remove('is-on'), error ? 6000 : 3200);
}

async function run(name, payload, okText) {
  try {
    await sock.command(name, payload);
    if (okText) say(okText);
    return true;
  } catch (err) {
    say(err.message, true);
    return false;
  }
}

// ---------- barra, pestañas, remoto ----------

function renderBar() {
  const on = link === 'open';
  $('#conn-dot').dataset.on = on ? 'ok' : 'bad';
  const n = presence.screens;
  mount($('#conn-text'), on
    ? html`conectado<span class="conn-more"> · ${n} ${n === 1 ? 'pantalla' : 'pantallas'} en vivo</span>`
    : html`${link === 'connecting' ? 'conectando' : 'sin conexión, reintentando'}`);
}

function renderRemote() {
  const notice = $('#notice');
  if (state.meta.sample) {
    notice.hidden = false;
    mount(notice, html`<span>Estás viendo datos de ejemplo. Reemplaza participantes, itinerario y juegos antes del evento.</span><button class="btn btn-sm" data-act="tab" data-tab="datos">Ir a Datos</button>`);
  } else {
    notice.hidden = true;
  }
  mount($('#scenes'), html`${SCENES.map((s, i) => {
    const on = state.scene === s;
    return html`<button class="scene-row ${on ? 'is-cursor' : ''}" data-act="scene" data-scene="${s}" aria-pressed="${on}"><span class="addr">${i + 1}</span><span>${SCENE_LABEL[s]}</span><span class="tag">${on ? 'en pantalla' : ''}</span></button>`;
  })}`);
  const { music, sfx } = state.settings;
  const mb = $('#music');
  mb.setAttribute('aria-pressed', String(music));
  mb.textContent = music ? 'Música: permitida' : 'Música: en silencio';
  const eb = $('#sfx');
  eb.setAttribute('aria-pressed', String(sfx));
  eb.textContent = sfx ? 'Efectos: permitidos' : 'Efectos: en silencio';
  const nb = $('#noel');
  nb.setAttribute('aria-pressed', String(state.settings.noel));
  nb.textContent = state.settings.noel ? 'Navidad: activada' : 'Navidad: apagada';
  const sb = $('#surprises');
  sb.setAttribute('aria-pressed', String(state.settings.surprises));
  sb.textContent = state.settings.surprises ? 'Sorpresas: activadas' : 'Sorpresas: apagadas';
  for (const b of document.querySelectorAll('[data-act="theme"]')) b.setAttribute('aria-pressed', String(state.settings.theme === b.dataset.theme));
  for (const input of document.querySelectorAll('[data-night]')) {
    if (document.activeElement !== input) input.value = state.settings[input.dataset.night];
  }
  $('#theme-note').textContent = !state.settings.noel
    ? 'Navidad está apagada: la pantalla usa el negro cacao y estos ajustes esperan.'
    : state.settings.theme === 'auto'
      ? 'Auto: verde pino de tarde, azul de noche, con un cambio gradual entre las dos horas. Tarde y Noche lo fijan para toda la sala.'
      : `Fijado en ${state.settings.theme} para toda la sala. Auto vuelve a seguir la hora.`;
}

function renderTabs() {
  mount($('#tabs'), html`${TABS.map(([k, label]) => html`<button class="tab" role="tab" id="tab-${k}" aria-selected="${ui.tab === k}" data-act="tab" data-tab="${k}">${label}${state.scene === k ? html`<span class="live" title="En pantalla ahora"></span>` : ''}</button>`)}`);
}

function selectTab(tab) {
  if (!TABS.some(([k]) => k === tab)) return;
  ui.tab = tab;
  ui.dirty = false;
  history.replaceState(null, '', `#${tab}`);
  if (state) {
    renderTabs();
    renderPanel();
  }
}

// ---------- paneles ----------

const live = (scene) =>
  state.scene === scene
    ? html`<span class="badge"><span class="dot" data-on="ok"></span>En pantalla ahora</span>`
    : html`<span class="badge">La sala está viendo ${SCENE_LABEL[state.scene]}</span>`;

const head = (title, scene) => html`<header class="panel-head"><h2>${title}</h2>${scene ? live(scene) : ''}</header>`;

function renderPanel() {
  clearTimeout(ui.timer);
  const fn = PANELS[ui.tab];
  mount(panel, fn());
  panel.setAttribute('aria-labelledby', `tab-${ui.tab}`);
  ui.dirty = false;
  afterRender();
}

function afterRender() {
  updateReadout();
  if (ui.tab === 'sorteo') {
    const d = state.draw;
    if (d) {
      const end = Math.max(
        d.gameStartedAt + SPIN.game,
        d.players ? d.playersStartedAt + playersSettleMs(d) : 0,
      );
      const wait = end - sock.now();
      if (wait > 0) ui.timer = setTimeout(renderPanel, wait + 80);
    }
  }
}

// ---- contador ----

function updateReadout() {
  const el = $('[data-readout]');
  if (!el || !state) return;
  const startsAt = state.event.startsAt;
  if (!startsAt) {
    el.innerHTML = '--:--:--<small>Sin hora de inicio.</small>';
    return;
  }
  const t = split(Date.parse(startsAt) - sock.now());
  const hms = `${t.d ? `${t.d} d ` : ''}${pad2(t.h)}:${pad2(t.m)}:${pad2(t.s)}`;
  el.innerHTML = `${t.sign > 0 ? '' : '+'}${esc(hms)}<small>${t.sign > 0 ? 'Falta para el inicio' : 'Transcurrido desde el inicio'}</small>`;
}
setInterval(updateReadout, 500);

function panelContador() {
  const ev = state.event;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return html`${head('Contador', 'contador')}
    <div class="readout" data-readout></div>
    <form class="stack" data-form="event">
      <label>Nombre del evento<input type="text" name="name" value="${ev.name}" maxlength="80" required></label>
      <label>Hora de inicio<input type="datetime-local" name="startsAt" value="${toLocalInput(ev.startsAt)}"></label>
      <p class="help">Se interpreta en la zona de este equipo (${tz}). Cualquier pantalla ve la misma cuenta.</p>
      <div class="actions">
        <button class="btn btn-primary" type="submit">Guardar</button>
        <button class="btn" type="button" data-act="clear-start" ${ev.startsAt ? '' : 'disabled'}>Quitar hora de inicio</button>
      </div>
    </form>`;
}

// ---- itinerario ----

function panelItinerario() {
  const { items, current } = state.itinerary;
  const rows = items.map((it, i) => {
    const on = i === current;
    return html`<li class="row has-ops ${on ? 'is-cursor' : ''}"><span class="addr">${it.time}</span><span class="what"><b>${it.title}</b>${it.note ? html`<small>${it.note}</small>` : ''}</span><span class="tag">${on ? 'ahora' : i === current + 1 && current >= 0 ? 'siguiente' : ''}</span><span class="ops"><button class="btn btn-sm" data-act="it-set" data-i="${i}" ${on ? 'disabled' : ''}>Marcar ahora</button></span></li>`;
  });
  return html`${head('Itinerario', 'itinerario')}
    <div class="toolbar">
      <button class="btn" data-act="it-prev" ${current <= 0 ? 'disabled' : ''}>Anterior</button>
      <button class="btn btn-primary" data-act="it-next" ${current >= items.length - 1 ? 'disabled' : ''}>${current < 0 ? 'Empezar' : 'Siguiente'}</button>
      <button class="btn btn-quiet" data-act="it-clear" ${current < 0 ? 'disabled' : ''}>Quitar marca</button>
    </div>
    ${items.length ? html`<ol class="dump">${rows}</ol>` : html`<p class="empty">No hay actividades. Agrégalas en Datos.</p>`}`;
}

// ---- sorteo ----

function panelSorteo() {
  const { games, participants, settings, draw: d } = state;
  const now = sock.now();
  const present = participants.filter((p) => p.present).length;
  const played = participants.filter((p) => p.played).length;
  const gamesLeft = games.filter((g) => !g.played).length;
  const gameLanded = d && now >= d.gameStartedAt + SPIN.game;
  const playersLanded = d?.players && now >= d.playersStartedAt + playersSettleMs(d);
  const tie = d?.tie ?? null;

  const opts = html`<option value="random" ${ui.gameSel === 'random' ? 'selected' : ''}>Al azar (${gamesLeft} sin jugar)</option>${games.map(
    (g) => html`<option value="${g.id}" ${String(ui.gameSel) === String(g.id) ? 'selected' : ''}>${g.name} · ${modeText(g)}${g.played ? ' · jugado' : ''}</option>`,
  )}`;

  let summary = '';
  if (d) {
    const g = d.game;
    summary = html`<ol class="dump"><li class="row is-cursor"><span class="addr">${hex(g.id)}</span><span class="what"><b>${g.name}</b><small>${modeText(g)} · ${g.points} ${g.points === 1 ? 'punto' : 'puntos'}</small></span><span class="tag">${d.phase === 'game' ? (gameLanded ? 'salió' : 'girando') : 'juego'}</span></li></ol>`;
  }

  const tieOpen = Boolean(tie) && !playersLanded;
  let playersBlock = '';
  if (d?.players) {
    let groups;
    if (d.game.mode === 'teams') {
      groups = Array.from({ length: d.game.teams }, (_, t) => {
        const members = d.players.filter((p) => p.team === t);
        const won = d.winner?.type === 'team' && d.winner.team === t;
        return html`<section class="team"><div class="team-head"><b>Equipo ${teamLetter(t)}</b>${d.phase === 'players' ? html`<button class="btn btn-sm btn-primary" data-act="win-team" data-team="${t}" ${playersLanded ? '' : 'disabled'}>Ganó el equipo ${teamLetter(t)}</button>` : won ? html`<span class="award">+${d.winner.points} c/u</span>` : ''}</div><ul>${members.map((p) => html`<li class="row"><span class="addr">${hex(p.participantId)}</span><span class="what"><b>${tieOpen && tie.slot === p.slot ? `${tie.a.name} vs ${tie.b.name}` : p.name}</b></span><span class="tag">${tie?.slot === p.slot ? (tieOpen ? 'duelo' : 'ganó el duelo') : ''}</span></li>`)}</ul></section>`;
      });
    } else {
      groups = html`<ol class="dump">${d.players.map((p) => {
        const won = d.winner?.participantIds.includes(p.participantId);
        const dueling = tieOpen && tie.slot === p.slot;
        return html`<li class="row has-ops ${won ? 'is-cursor' : ''}"><span class="addr">${dueling ? '' : hex(p.participantId)}</span><span class="what"><b>${dueling ? `${tie.a.name} vs ${tie.b.name}` : p.name}</b>${tie?.slot === p.slot ? html`<small>${dueling ? `Desempate: ${DUELS[tie.duel].label.toLowerCase()}` : `Ganó el duelo a ${tie[tie.winner === 'a' ? 'b' : 'a'].name}`}</small>` : ''}</span><span class="tag">${won ? `+${d.winner.points}` : ''}</span><span class="ops">${d.phase === 'players' ? html`<button class="btn btn-sm" data-act="win-player" data-id="${p.participantId}" ${playersLanded ? '' : 'disabled'}>Ganó</button>` : ''}</span></li>`;
      })}</ol>`;
    }
    playersBlock = html`${groups}${d.phase === 'result' ? html`<p class="help">${state.log.at(-1)?.label ?? 'Ganador registrado.'} Ya sumó en el Leaderboard.</p>` : ''}`;
  }

  return html`${head('Sorteo', 'sorteo')}
    <p class="pool"><span>${present} presentes</span><span>${played} ya jugaron</span><span>${games.length} juegos, ${gamesLeft} sin jugar</span></p>
    <div class="section">
      <h3>Juego</h3>
      <div class="pick">
        <select data-pick="game" aria-label="Juego a sortear">${opts}</select>
        <button class="btn btn-primary" data-act="draw-game">${d ? 'Sortear otro juego' : 'Sortear juego'}</button>
      </div>
      ${summary}
    </div>
    ${d ? html`<div class="section">
      <h3>Jugadores</h3>
      <div class="toolbar">
        ${d.phase === 'result'
          ? html`<button class="btn btn-primary" data-act="draw-close">Cerrar sorteo</button>`
          : html`<button class="btn btn-primary" data-act="draw-players" ${gameLanded ? '' : 'disabled'}>${d.players ? 'Repetir jugadores' : 'Sortear jugadores'}</button><button class="btn btn-quiet" data-act="draw-close">Cerrar sin ganador</button>`}
      </div>
      ${!gameLanded ? html`<p class="help">La ruleta del juego sigue girando en la sala.</p>` : d.players && !playersLanded ? html`<p class="help">${tie ? 'Hay un desempate: cuando terminen las ruletas, sale el duelo a pantalla completa y después se decide el cupo. ' : 'Las ruletas siguen girando en la sala. '}Los botones de ganador se activan cuando todo se detiene.</p>` : ''}
      ${playersBlock}
    </div>` : ''}
    <div class="section">
      <h3>Reglas del sorteo</h3>
      <label class="check"><input type="checkbox" data-setting="avoidRepeatGames" ${settings.avoidRepeatGames ? 'checked' : ''}>Al azar, no repetir juegos que ya salieron</label>
      <label class="check"><input type="checkbox" data-setting="avoidRepeatPlayers" ${settings.avoidRepeatPlayers ? 'checked' : ''}>No repetir jugadores que ya jugaron en otro juego</label>
      <label class="check"><input type="checkbox" data-setting="duels" ${settings.duels !== false ? 'checked' : ''}>Desempates: a veces (${Math.round(DUEL.chance * 100)} %) dos candidatos se disputan un cupo en un duelo</label>
      <p class="help">Dentro de una misma partida nadie se repite nunca. En un desempate el perdedor no entra a la partida.</p>
    </div>
    ${d && d.phase !== 'result' ? html`<div class="section">
      <h3>Probar un desempate</h3>
      <div class="pick">
        <select data-pick="duel" aria-label="Duelo">${html`<option value="random" ${ui.duelSel === 'random' ? 'selected' : ''}>Duelo al azar</option>${DUEL_KINDS.map((k) => html`<option value="${k}" ${ui.duelSel === k ? 'selected' : ''}>${DUELS[k].label}</option>`)}`}</select>
        <button class="btn" data-act="draw-tie" ${gameLanded ? '' : 'disabled'}>Sortear jugadores con desempate</button>
      </div>
      <p class="help">Fuerza un desempate ahora, sin esperar al azar. Hacen falta más participantes presentes que cupos.</p>
    </div>` : ''}`;
}

// ---- leaderboard ----

function panelLeaderboard() {
  const q = ui.filter.trim().toLocaleLowerCase('es');
  const ranked = [...state.participants].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'es'));
  let rank = 0;
  let prev = null;
  const rows = ranked.map((p, i) => {
    if (p.points !== prev) rank = i + 1;
    prev = p.points;
    return { p, rank };
  }).filter(({ p }) => !q || p.name.toLocaleLowerCase('es').includes(q));
  const last = state.log.at(-1);
  return html`${head('Leaderboard', 'leaderboard')}
    <div class="toolbar">
      <label class="field" style="min-width:12rem"><span>En pantalla se muestran</span>
        <select data-top aria-label="Cantidad de posiciones en pantalla">${[5, 8, 10, 12, 15].map((n) => html`<option value="${n}" ${state.leaderboard.top === n ? 'selected' : ''}>los primeros ${n}</option>`)}</select>
      </label>
      <label class="field" style="flex:1;min-width:12rem"><span>Buscar participante</span>
        <input type="search" data-filter value="${ui.filter}" placeholder="Nombre" autocomplete="off"></label>
    </div>
    <ol class="dump">${rows.map(({ p, rank: r }) => html`<li class="row has-ops ${p.present ? '' : 'is-dim'}"><span class="addr">${String(r).padStart(2, '0')}</span><span class="what"><b>${p.name}</b>${p.present ? '' : html`<small>ausente</small>`}</span><span class="pts">${p.points}</span><span class="ops"><button class="btn btn-sm" data-act="pts" data-id="${p.id}" data-d="-1" aria-label="Restar 1 a ${p.name}">−1</button><button class="btn btn-sm" data-act="pts" data-id="${p.id}" data-d="1" aria-label="Sumar 1 a ${p.name}">+1</button><button class="btn btn-sm" data-act="pts" data-id="${p.id}" data-d="5" aria-label="Sumar 5 a ${p.name}">+5</button></span></li>`)}</ol>
    ${rows.length ? '' : html`<p class="empty">Nadie coincide con la búsqueda.</p>`}
    <div class="toolbar">
      <button class="btn" data-act="undo" ${last ? '' : 'disabled'}>${last ? `Deshacer: ${last.label}` : 'Nada que deshacer'}</button>
      <button class="btn btn-danger" data-act="reset-points" data-confirm="Borrar todos los puntos">Reiniciar puntajes</button>
    </div>`;
}

// ---- premios ----

const prizeRow = (p = {}) => html`<div class="erow erow--prize" ${p.id ? `data-id="${p.id}"` : ''}>
  <label class="field"><span>Categoría</span><input type="text" name="title" value="${p.title ?? ''}" maxlength="60" placeholder="Por definir"></label>
  <label class="field"><span>Ganador</span><input type="text" name="winner" value="${p.winner ?? ''}" maxlength="60" placeholder="Nombre"></label>
  ${p.id ? html`<button class="btn btn-sm" type="button" data-act="prize-reveal" data-id="${p.id}" data-revealed="${p.revealed ? 0 : 1}">${p.revealed ? 'Ocultar en pantalla' : 'Revelar en pantalla'}</button>` : html`<span></span>`}
  <button class="btn btn-sm btn-quiet" type="button" data-act="row-remove">Quitar</button>
</div>`;

function panelPremios() {
  return html`${head('Premios Sistemas', 'premios')}
    <p class="help" style="margin:0;max-width:40rem">Los premios están por definir. Agrega categorías cuando las tengas. En pantalla cada ganador aparece tapado hasta que lo reveles. Para revelar, guarda primero.</p>
    <form data-form="prizes" class="section">
      <div class="elist" data-rows>${state.prizes.map(prizeRow)}</div>
      <div class="actions">
        <button class="btn" type="button" data-act="prize-add">Agregar premio</button>
        <button class="btn btn-primary" type="submit">Guardar premios</button>
      </div>
    </form>`;
}

// ---- datos ----

const itRow = (it = {}) => html`<div class="erow" ${it.id ? `data-id="${it.id}"` : ''}>
  <label class="field"><span>Hora</span><input type="time" name="time" value="${it.time ?? ''}" required></label>
  <label class="field"><span>Actividad</span><input type="text" name="title" value="${it.title ?? ''}" maxlength="80" required></label>
  <label class="field"><span>Nota (opcional)</span><input type="text" name="note" value="${it.note ?? ''}" maxlength="120"></label>
  <button class="btn btn-sm btn-quiet" type="button" data-act="row-remove">Quitar</button>
</div>`;

const gameRow = (g = { mode: 'ffa', players: 4, teams: 2, perTeam: 2, points: 1 }) => html`<div class="erow erow--game" data-mode="${g.mode}" ${g.id ? `data-id="${g.id}"` : ''}>
  <label class="field"><span>Juego</span><input type="text" name="name" value="${g.name ?? ''}" maxlength="60" required></label>
  <label class="field"><span>Modo</span><select name="mode" data-mode-select><option value="ffa" ${g.mode === 'ffa' ? 'selected' : ''}>Todos contra todos</option><option value="teams" ${g.mode === 'teams' ? 'selected' : ''}>Por equipos</option></select></label>
  <label class="field only-ffa"><span>Jugadores</span><input type="number" name="players" min="1" max="16" value="${g.players}"></label>
  <label class="field only-teams"><span>Equipos</span><input type="number" name="teams" min="2" max="8" value="${g.teams}"></label>
  <label class="field only-teams"><span>Por equipo</span><input type="number" name="perTeam" min="1" max="8" value="${g.perTeam}"></label>
  <label class="field"><span>Puntos</span><input type="number" name="points" min="1" max="100" value="${g.points}"></label>
  <button class="btn btn-sm btn-quiet" type="button" data-act="row-remove">Quitar</button>
</div>`;

function panelDatos() {
  const { participants, itinerary, games } = state;
  return html`${head('Datos')}
    <section class="section">
      <h3>Participantes (${participants.length})</h3>
      <form class="stack" data-form="people" style="max-width:40rem">
        <label>Pega los nombres, uno por línea<textarea name="text" placeholder="Lucía Quispe&#10;Mateo Rojas" spellcheck="false"></textarea></label>
        <div class="choices">
          <label class="check"><input type="radio" name="mode" value="replace" ${state.meta.sample ? 'checked' : ''}>Reemplazar la lista (borra puntos)</label>
          <label class="check"><input type="radio" name="mode" value="append" ${state.meta.sample ? '' : 'checked'}>Agregar a la lista</label>
        </div>
        <div class="actions"><button class="btn btn-primary" type="submit">Importar</button></div>
      </form>
      <ol class="dump">${participants.map((p) => html`<li class="row has-ops ${p.present ? '' : 'is-dim'}"><span class="addr">${hex(p.id)}</span><span class="what"><b>${p.name}</b></span><label class="check"><input type="checkbox" data-present="${p.id}" ${p.present ? 'checked' : ''}>Presente</label><span class="ops"><button class="btn btn-sm btn-quiet" data-act="person-remove" data-id="${p.id}" data-confirm="Quitar" aria-label="Quitar a ${p.name}">Quitar</button></span></li>`)}</ol>
      <div class="actions"><button class="btn" data-act="reset-played" ${participants.some((p) => p.played) ? '' : 'disabled'}>Marcar a todos como no jugados</button></div>
    </section>
    <section class="section">
      <h3>Itinerario</h3>
      <form data-form="itinerary" class="section">
        <div class="elist" data-rows>${itinerary.items.map(itRow)}</div>
        <div class="actions"><button class="btn" type="button" data-act="it-add">Agregar actividad</button><button class="btn btn-primary" type="submit">Guardar itinerario</button></div>
      </form>
    </section>
    <section class="section">
      <h3>Juegos</h3>
      <form data-form="games" class="section">
        <div class="elist" data-rows>${games.map(gameRow)}</div>
        <div class="actions"><button class="btn" type="button" data-act="game-add">Agregar juego</button><button class="btn btn-primary" type="submit">Guardar juegos</button><button class="btn btn-quiet" type="button" data-act="reset-games" ${games.some((g) => g.played) ? '' : 'disabled'}>Marcar todos como no jugados</button></div>
      </form>
    </section>`;
}

const PANELS = {
  contador: panelContador,
  itinerario: panelItinerario,
  sorteo: panelSorteo,
  leaderboard: panelLeaderboard,
  premios: panelPremios,
  datos: panelDatos,
};

// ---------- lectura de formularios ----------

const val = (row, name) => row.querySelector(`[name="${name}"]`)?.value ?? '';
const rowId = (row) => (row.dataset.id ? Number(row.dataset.id) : undefined);

async function submitForm(form) {
  const kind = form.dataset.form;
  let ok;
  if (kind === 'event') {
    const raw = form.elements.startsAt.value;
    ok = await run('event.set', {
      name: form.elements.name.value,
      startsAt: raw ? new Date(raw).toISOString() : null,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }, 'Evento guardado.');
  } else if (kind === 'itinerary') {
    const items = $$('.erow', form).map((r) => ({ id: rowId(r), time: val(r, 'time'), title: val(r, 'title'), note: val(r, 'note') }));
    ok = await run('itinerary.set', { items }, 'Itinerario guardado.');
  } else if (kind === 'games') {
    const games = $$('.erow', form).map((r) => ({
      id: rowId(r),
      name: val(r, 'name'),
      mode: val(r, 'mode'),
      players: Number(val(r, 'players')),
      teams: Number(val(r, 'teams')),
      perTeam: Number(val(r, 'perTeam')),
      points: Number(val(r, 'points')),
    }));
    ok = await run('games.set', { games }, 'Juegos guardados.');
  } else if (kind === 'prizes') {
    const items = $$('.erow', form).map((r) => ({ id: rowId(r), title: val(r, 'title'), winner: val(r, 'winner') }));
    ok = await run('prizes.set', { items }, 'Premios guardados.');
  } else if (kind === 'people') {
    const mode = form.elements.mode.value;
    ok = await run('participants.import', { text: form.elements.text.value, mode }, mode === 'replace' ? 'Lista reemplazada.' : 'Nombres agregados.');
    if (ok) form.elements.text.value = '';
  }
  if (ok) {
    ui.dirty = false;
    renderPanel();
  }
}

// ---------- eventos ----------

document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  submitForm(form);
});

const armed = new WeakMap();
function confirmed(btn) {
  if (!btn.dataset.confirm) return true;
  if (btn.dataset.armed === '1') {
    clearTimeout(armed.get(btn));
    return true;
  }
  const label = btn.textContent;
  btn.dataset.armed = '1';
  btn.textContent = `¿Seguro? ${btn.dataset.confirm}`;
  armed.set(btn, setTimeout(() => {
    btn.dataset.armed = '';
    btn.textContent = label;
  }, 3500));
  return false;
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const act = b.dataset.act;
  if (!confirmed(b)) return;
  const id = Number(b.dataset.id);
  switch (act) {
    case 'tab': return selectTab(b.dataset.tab);
    case 'scene': {
      const s = b.dataset.scene;
      selectTab(s);
      return void (await run('scene.set', { scene: s }, `En pantalla: ${SCENE_LABEL[s]}.`));
    }
    case 'clear-start': return void (await run('event.set', { startsAt: null }, 'Hora de inicio quitada.'));
    case 'it-set': return void (await run('itinerary.current', { index: Number(b.dataset.i) }, 'Actividad actual cambiada.'));
    case 'it-next': return void (await run('itinerary.current', { index: state.itinerary.current + 1 }));
    case 'it-prev': return void (await run('itinerary.current', { index: state.itinerary.current - 1 }));
    case 'it-clear': return void (await run('itinerary.current', { index: -1 }, 'Sin actividad marcada.'));
    case 'draw-game': {
      const sel = ui.gameSel === 'random' ? null : Number(ui.gameSel);
      return void (await run('draw.game', { gameId: sel }, 'Sorteando juego en la sala.'));
    }
    case 'draw-players': return void (await run('draw.players', {}, 'Sorteando jugadores en la sala.'));
    case 'draw-tie': return void (await run('draw.players', { tie: true, duel: ui.duelSel === 'random' ? undefined : ui.duelSel }, 'Sorteando jugadores con desempate en la sala.'));
    case 'draw-close': return void (await run('draw.close', {}, 'Sorteo cerrado.'));
    case 'win-team': return void (await run('draw.winner', { type: 'team', team: Number(b.dataset.team) }, 'Ganador registrado.'));
    case 'win-player': return void (await run('draw.winner', { type: 'player', participantId: id }, 'Ganador registrado.'));
    case 'pts': return void (await run('participants.points', { id, delta: Number(b.dataset.d) }));
    case 'music': return void (await run('settings.set', { music: !state.settings.music }, state.settings.music ? 'Música en silencio en la sala.' : 'Música permitida en la sala.'));
    case 'noel': return void (await run('settings.set', { noel: !state.settings.noel }, state.settings.noel ? 'Navidad apagada.' : 'Navidad activada.'));
    case 'surprises': return void (await run('settings.set', { surprises: !state.settings.surprises }, state.settings.surprises ? 'Sorpresas apagadas.' : 'Sorpresas activadas.'));
    case 'theme': return void (await run('settings.set', { theme: b.dataset.theme }, `Color de la pantalla: ${b.textContent.toLowerCase()}.`));
    case 'sfx': return void (await run('settings.set', { sfx: !state.settings.sfx }, state.settings.sfx ? 'Efectos en silencio en la sala.' : 'Efectos permitidos en la sala.'));
    case 'undo': return void (await run('points.undo', {}, 'Movimiento deshecho.'));
    case 'reset-points': return void (await run('leaderboard.reset', {}, 'Puntajes reiniciados.'));
    case 'reset-played': return void (await run('participants.resetPlayed', {}, 'Participantes marcados como no jugados.'));
    case 'reset-games': return void (await run('games.resetPlayed', {}, 'Juegos marcados como no jugados.'));
    case 'person-remove': return void (await run('participants.remove', { id }, 'Participante quitado.'));
    case 'prize-reveal': return void (await run('prizes.reveal', { id, revealed: b.dataset.revealed === '1' }, b.dataset.revealed === '1' ? 'Premio revelado en pantalla.' : 'Premio oculto.'));
    case 'row-remove': b.closest('.erow').remove(); ui.dirty = true; return;
    case 'it-add': return addRow('itinerary', itRow());
    case 'game-add': return addRow('games', gameRow());
    case 'prize-add': return addRow('prizes', prizeRow());
    default:
  }
});

function addRow(kind, tpl) {
  const list = $(`form[data-form="${kind}"] [data-rows]`);
  list.insertAdjacentHTML('beforeend', tpl.s);
  list.lastElementChild.querySelector('input')?.focus();
  ui.dirty = true;
}

document.addEventListener('input', (e) => {
  if (e.target.closest('form[data-form]')) ui.dirty = true;
  if (e.target.matches('[data-filter]')) {
    ui.filter = e.target.value;
    const pos = e.target.selectionStart;
    renderPanel();
    const f = $('[data-filter]');
    f?.focus();
    f?.setSelectionRange(pos, pos);
  }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches('[data-pick="game"]')) ui.gameSel = t.value;
  else if (t.matches('[data-pick="duel"]')) ui.duelSel = t.value;
  else if (t.matches('[data-top]')) run('leaderboard.set', { top: Number(t.value) }, 'Posiciones en pantalla actualizadas.');
  else if (t.matches('[data-night]')) run('settings.set', { [t.dataset.night]: t.value }, 'Horas de la noche guardadas.').then((ok) => ok || renderRemote());
  else if (t.matches('[data-setting]')) run('settings.set', { [t.dataset.setting]: t.checked });
  else if (t.matches('[data-present]')) run('participants.present', { id: Number(t.dataset.present), present: t.checked });
  else if (t.matches('[data-mode-select]')) t.closest('.erow').dataset.mode = t.value;
});

// Teclas 1 a 5 cambian la escena si no se está escribiendo.
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, [contenteditable]')) return;
  const n = Number(e.key);
  if (n >= 1 && n <= SCENES.length) {
    const s = SCENES[n - 1];
    selectTab(s);
    run('scene.set', { scene: s }, `En pantalla: ${SCENE_LABEL[s]}.`);
  }
});

window.addEventListener('hashchange', () => {
  const t = location.hash.slice(1);
  if (t !== ui.tab) selectTab(t);
});
