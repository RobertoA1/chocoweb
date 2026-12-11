import { connect } from '/js/socket.js';
import { prizeImageUrl } from '/js/prize-display.js';
import { $, $$, html, mount, dayText, split, pad2, toLocalInput, esc, activityIcon } from '/js/dom.js';
import { SONG_FADE, SONG_LIST, SONG_LOW, SONG_RATES, SONG_UPLOAD_LIMIT, SONG_UPLOAD_TYPES, formatTime, parseTime, songNow, songTitle, songUrl } from '/js/song.js';
import { SCENES, SCENE_LABEL, SPIN, DUELS, DUEL_KINDS, DUEL, FIGHT_STYLES, FIGHT_STYLE_KEYS, DEFAULT_POINTS_BY_PLACE, ACTIVITY_ICONS, ACTIVITY_ICON_KEYS, normalizeActivityIcon, activityTypeKey, activityTypeLabel, hex, modeText, playersSettleMs, teamLetter, secondsUntil, triviaDurationFor } from '/js/shared.js';
import { TRIVIA_COURSES, TRIVIA_DIFFICULTY_LABEL, TRIVIA_OPTION_LETTERS } from '/js/trivia-data.js';

const TABS = [
  ['contador', 'Contador'],
  ['itinerario', 'Itinerario'],
  ['sorteo', 'Actividades'],
  ['leaderboard', 'Leaderboard'],
  ['premios', 'Premios Sistemas'],
  ['confesiones', 'Confesiones'],
  ['trivia', 'Trivia'],
  ['musica', 'Música'],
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
  fightSel: 'random',
  transmitUntil: 0,
  filter: '',
  triviaCourse: 'all',
  timer: null,
  songs: { tracks: null, at: 0, uploading: false },
  lengths: new Map(), // duración de las canciones que el servidor no pudo medir, leída de sus metadatos
  scrubbing: false, // se está arrastrando la barra de tiempo
  holdUntil: 0, // hasta cuándo no se repinta el panel de música (se está moviendo una barra)
  liveTrack: null, // la canción que mostró el último repintado de música (cambia sola al pasar a la siguiente)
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
    const rev = state.controlRev ?? state.rev;
    const changed = rev !== lastRev;
    lastRev = rev;
    renderBar();
    if (!changed) {
      const pot = $('[data-pot]');
      if (pot && state.market) pot.textContent = state.market.total + ' puntos apostados';
      const prizePot = $('[data-prize-pot]');
      const prizeMarket = state.prizeMarkets?.find((market) => market.targetId === state.selectedPrizeId);
      if (prizePot && prizeMarket) prizePot.textContent = prizeMarket.total + ' puntos apostados';
      if (ui.tab === 'leaderboard' && !panel.contains(document.activeElement)) renderPanel();
      return;
    }
    renderRemote();
    renderTabs();
    if (FORM_PANELS.has(ui.tab) && ui.dirty) {
      if (ui.tab === 'premios') {
        mount($('#prize-current'), prizeSelection());
        for (const button of $$('[data-act="prize-select"]')) button.setAttribute('aria-pressed', String(Number(button.dataset.id) === state.selectedPrizeId));
      }
      say('Hay cambios guardados por otra sesión. Guarda o descarta lo tuyo para verlos.', false);
      return;
    }
    if (ui.tab === 'musica' && musicBusy()) {
      updateSongReadout(); // no se pisa lo que alguien está escribiendo o arrastrando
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
    const result = await sock.command(name, payload);
    if (okText) say(typeof okText === 'function' ? okText(result) : okText);
    return true;
  } catch (err) {
    say(err.message, true);
    return false;
  }
}

async function requestScene(scene) {
  if (scene === 'sorteo' && state.draft) {
    if (ui.transmitUntil < Date.now()) {
      ui.transmitUntil = Date.now() + 4000;
      say('Hay un sorteo preparado. Vuelve a pulsar Actividades / Sorteo en 4 segundos para transmitirlo.');
      return false;
    }
  }
  ui.transmitUntil = 0;
  const transmitting = scene === 'sorteo' && Boolean(state.draft);
  selectTab(scene);
  return run('scene.set', { scene }, transmitting ? 'Sorteo transmitido a la sala.' : `En pantalla: ${SCENE_LABEL[scene]}.`);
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
    mount(notice, html`<span>Este respaldo contiene datos de ejemplo. Revisa el estado antes del evento.</span><button class="btn btn-sm" data-act="tab" data-tab="datos">Ir a Datos</button>`);
  } else {
    notice.hidden = true;
  }
  mount($('#scenes'), html`${SCENES.map((s, i) => {
    const on = state.scene === s;
    const prepared = s === 'sorteo' && state.draft;
    return html`<button class="scene-row ${on ? 'is-cursor' : ''}" data-act="scene" data-scene="${s}" aria-pressed="${on}"><span class="addr">${i + 1}</span><span>${s === 'sorteo' ? 'Actividades / Sorteo' : SCENE_LABEL[s]}</span><span class="tag">${prepared ? 'transmitir borrador' : on ? 'en pantalla' : ''}</span></button>`;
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
  panel.dataset.panel = ui.tab;
  const kept = document.activeElement?.closest?.('[data-keep]')?.dataset.keep;
  mount(panel, fn());
  if (kept) $(`[data-keep="${kept}"]`, panel)?.focus({ preventScroll: true });
  panel.setAttribute('aria-labelledby', `tab-${ui.tab}`);
  ui.dirty = false;
  afterRender();
}

function afterRender() {
  updateReadout();
  if (ui.tab === 'musica') paintMusicMeters();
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
  const trClock = $('[data-trivia-clock]');
  if (trClock && state?.trivia?.phase === 'question' && state.trivia.endsAt) {
    const left = Math.max(0, Math.ceil((state.trivia.endsAt - sock.now()) / 1000));
    trClock.textContent = `${left}s`;
  }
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
setInterval(() => {
  updateReadout();
  updateItineraryReadout();
}, 500);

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

function itActivityChip(it) {
  const game = it.activityId ? state.games.find((g) => g.id === it.activityId) : null;
  if (game) return html`<span class="it-chip">${game.name}</span>`;
  if (it.activityPending) return html`<span class="it-chip is-pending">por sortear</span>`;
  return '';
}

function panelItinerario() {
  const { items, current } = state.itinerary;
  const date = dayText(state.event.startsAt, state.event.tz) || 'Fecha por definir';
  const cur = items[current];
  const linked = cur?.activityId ? state.games.find((g) => g.id === cur.activityId) : null;
  const canStart = !!cur && (!!linked || cur.activityPending);
  const startLabel = !cur ? 'Sin bloque actual' : canStart ? 'Iniciar actividad' : 'Sin actividad';
  const startAria = linked ? `Iniciar actividad: ${linked.name}` : cur?.activityPending ? 'Iniciar la actividad de este bloque' : '';
  const nextIndex = current < 0 ? 0 : current + 1;
  const nextItem = items[nextIndex];
  const diff = nextItem ? secondsUntil(nextItem.time, state.event.tz, sock.now(), state.event.startsAt) : null;
  const late = diff !== null && diff < 0;
  const eta = diff === null ? null : split(Math.abs(diff) * 1000);
  const etaText = eta ? `${eta.d ? `${eta.d} d ` : ""}${pad2(eta.h)}:${pad2(eta.m)}:${pad2(eta.s)}` : '--:--:--';
  const etaLabel = !nextItem ? 'Último bloque' : diff === null ? 'Fecha por definir' : late ? (current < 0 ? 'Primer bloque' : 'Siguiente bloque') : current < 0 ? 'Primer bloque en' : 'Siguiente bloque en';
  const progress = items.length && current >= 0 ? (current + 1) / items.length : 0;
  const rows = items.map((it, i) => {
    const on = i === current;
    const tag = on ? 'ahora' : i === nextIndex ? 'siguiente' : '';
    return html`<li class="row has-ops it-row ${on ? 'is-cursor' : ''}">
      <span class="addr">${it.time}</span>
      <span class="what"><b>${it.title}</b>${it.note ? html`<small>${it.note}</small>` : ''}${itActivityChip(it)}</span>
      <span class="tag">${tag}</span>
      <span class="ops"><button class="btn btn-sm" data-act="it-set" data-i="${i}" ${on ? 'disabled' : ''}>Marcar ahora</button></span>
    </li>`;
  });
  return html`${head('Itinerario en vivo', 'itinerario')}
    <div class="it-meta"><span>${date}</span><span>${items.length ? (current < 0 ? `sin bloque actual · ${items.length} bloques` : `bloque ${pad2(current + 1)} / ${pad2(items.length)}`) : 'sin bloques'}</span></div>
    <div class="toolbar">
      <button class="btn" data-act="it-prev" ${current <= 0 ? 'disabled' : ''}>Anterior</button>
      <button class="btn ${current < 0 ? 'btn-primary' : ''}" data-act="it-next" ${current >= items.length - 1 ? 'disabled' : ''}>${current < 0 ? 'Empezar' : 'Siguiente'}</button>
      <button class="btn ${canStart ? 'btn-primary' : 'btn-quiet'} ${cur?.activityPending && !linked ? 'is-pulse' : ''}" data-act="it-start" ${canStart ? '' : 'disabled'} ${startAria ? html`title="${startAria}" aria-label="${startAria}"` : ''}>${startLabel}</button>
      <button class="btn btn-quiet" data-act="it-clear" ${current < 0 ? 'disabled' : ''}>Quitar marca</button>
    </div>
    <div class="it-eta"><span data-it-eta-label>${etaLabel}</span> <b data-it-eta class="${late ? 'is-late' : ''}">${etaText}</b></div>
    <div class="it-progress" aria-hidden="true"><i style="transform:scaleX(${progress})"></i></div>
    ${items.length ? html`<ol class="dump">${rows}</ol>` : html`<p class="empty">No hay bloques. Agrégalos en Datos.</p>`}`;
}

function updateItineraryReadout() {
  if (!state || ui.tab !== 'itinerario') return;
  const eta = $('[data-it-eta]');
  if (!eta) return;
  const { items, current } = state.itinerary;
  const item = items[current < 0 ? 0 : current + 1];
  const label = $('[data-it-eta-label]');
  if (!item) {
    if (label) label.textContent = 'Último bloque';
    eta.textContent = '--:--:--';
    eta.classList.remove('is-late');
    return;
  }
  const diff = secondsUntil(item.time, state.event.tz, sock.now(), state.event.startsAt);
  if (diff === null) {
    if (label) label.textContent = 'Fecha por definir';
    eta.textContent = '--:--:--';
    eta.classList.remove('is-late');
    return;
  }
  const late = diff < 0;
  const t = split(Math.abs(diff) * 1000);
  if (label) label.textContent = late ? (current < 0 ? 'Primer bloque' : 'Siguiente bloque') : current < 0 ? 'Primer bloque en' : 'Siguiente bloque en';
  eta.textContent = `${t.d ? `${t.d} d ` : ""}${pad2(t.h)}:${pad2(t.m)}:${pad2(t.s)}`;
  eta.classList.toggle('is-late', late);
}

// ---- sorteo ----

const placementLimit = (d) => d.game.format === 'draw' && d.game.mode === 'teams'
  ? Math.min(5, d.game.teams)
  : 5;

const placementField = (d, candidates, place) => d.game.format === 'draw' && d.game.mode === 'teams'
  ? html`<label class="field" data-place-row><span>${place}.º puesto (equipo)</span><select data-place-team="${place}" ${place === 1 ? 'required' : ''}><option value="">Sin registrar</option>${Array.from({ length: d.game.teams }, (_, team) => html`<option value="${team}">Equipo ${teamLetter(team)}</option>`)}</select></label>`
  : html`<label class="field" data-place-row><span>${place}.º puesto${place > 1 ? ' (opcional)' : ''}</span><select data-place="${place}" multiple ${place === 1 ? 'required' : ''}>${candidates.map((p) => html`<option value="${p.participantId ?? p.id}">${p.name}</option>`)}</select><small class="help">Puedes elegir varias personas para empates o grupos.</small></label>`;

function syncPlacementFields(form, count) {
  const d = state.draw;
  if (!form || !d) return;
  const max = Number(form.dataset.maxPlaces);
  const desired = Math.max(1, Math.min(max, Number(count) || 1));
  const candidates = d.game.format === 'draw'
    ? d.players ?? []
    : state.participants.filter((p) => p.present && (!d.openParticipantIds || d.openParticipantIds.includes(p.id)));
  const grid = $('.placement-grid', form);
  let fields = $$('[data-place-row]', grid);
  while (fields.length < desired) {
    grid.insertAdjacentHTML('beforeend', placementField(d, candidates, fields.length + 1).s);
    fields = $$('[data-place-row]', grid);
  }
  while (fields.length > desired) {
    fields.at(-1).remove();
    fields = $$('[data-place-row]', grid);
  }
  $('[data-act="place-add"]', form).hidden = fields.length >= max;
  $('[data-act="place-remove"]', form).hidden = fields.length <= 1;
}

function marketControls() {
  const market = state.market;
  const ready = ['fighting', 'published'].includes(state.draw?.phase);
  const link = html`<a class="textlink" href="/jugador/apuestas" target="_blank" rel="noopener">Abrir apuestas de jugador</a>`;
  if (!ready && !market) return '';
  return html`<section class="section market-control"><h3>Apuestas de puntos</h3>
    ${market ? html`<p>${market.title} · ${market.status === 'open' ? 'Abierta' : 'Cerrada'}</p>
      <p class="help" data-pot>${market.total} puntos apostados</p>
      <div class="toolbar">${market.status === 'open' ? html`<button class="btn" data-act="bet-lock" data-id="${market.id}">Cerrar apuestas</button>` : ''}
        <button class="btn btn-quiet" data-act="bet-cancel" data-id="${market.id}" data-confirm="Devolver las apuestas">Cancelar y devolver puntos</button>
        ${link}</div>` : html`<div class="toolbar"><button class="btn" data-act="bet-open">Abrir apuestas</button>${link}</div>`}
  </section>`;
}

function panelSorteo() {
  const { games, participants, settings, draw: d, draft } = state;
  const present = participants.filter((p) => p.present);
  const gamesLeft = games.filter((g) => !g.played).length;
  const selected = games.find((g) => String(g.id) === String(ui.gameSel));
  const activity = d?.game ?? (draft ? games.find((g) => g.id === draft.gameId) : null);
  const now = sock.now();
  const gameLanded = d && d.phase === 'game' && now >= d.gameStartedAt + SPIN.game;
  const playersLanded = d?.players && now >= d.playersStartedAt + playersSettleMs(d);

  const opts = html`<option value="random" ${ui.gameSel === 'random' ? 'selected' : ''}>Al azar (${gamesLeft} sin jugar)</option>${games.map(
    (g) => html`<option value="${g.id}" ${String(ui.gameSel) === String(g.id) ? 'selected' : ''}>${g.name} · ${activityTypeLabel(g.type)} · ${g.format === 'open' ? 'abierta' : modeText(g)}${g.played ? ' · ya salió' : ''}</option>`,
  )}`;
  const summary = activity
    ? html`<ol class="dump activity-summary"><li class="row is-cursor" data-type="${activityTypeKey(activity.type)}"><span class="addr">${hex(activity.id)}</span><span class="what"><b>${activity.name}</b><small><span class="activity-kind" data-type="${activityTypeKey(activity.type)}">${activityTypeLabel(activity.type)}</span> · ${activity.format === 'open' ? 'participación abierta' : modeText(activity)} · 100, 50 y 25 puntos por los tres primeros puestos</small>${activity.desc ? html`<small>${activity.desc}</small>` : ''}</span><span class="tag">${draft ? 'borrador privado' : d?.phase === 'game' ? gameLanded ? 'salió' : 'girando' : d?.phase === 'published' ? 'publicada' : d?.phase === 'result' ? 'resultado' : 'en curso'}</span></li></ol>`
    : '';

  const placeLimit = d ? placementLimit(d) : 1;
  const placeCount = Math.max(1, Math.min(placeLimit, activity?.pointsByPlace?.length ?? 1));
  const candidates = d?.game.format === 'draw'
    ? d.players ?? []
    : present.filter((p) => !d?.openParticipantIds || d.openParticipantIds.includes(p.id));
  const placementFields = d
    ? Array.from({ length: placeCount }, (_, i) => placementField(d, candidates, i + 1))
    : [];

  const participantList = d?.game.format === 'open'
    ? html`<div class="section"><h3>Participantes</h3><div class="choices">${candidates.map((p) => html`<label class="check"><input type="checkbox" data-open-participant="${p.id}" checked>${p.name}</label>`)}</div></div>`
    : '';
  const winnerSummary = d?.result
    ? html`<ol class="dump">${d.result.placements.map((p) => html`<li class="row"><span class="addr">${p.place}.º</span><span class="what"><b>${p.team === null ? p.participantIds.map((id) => participants.find((person) => person.id === id)?.name).filter(Boolean).join(', ') : `Equipo ${teamLetter(p.team)}`}</b></span><span class="tag">+${d.result.pointsByPlace[p.place - 1] ?? 0}</span></li>`)}</ol><p class="help">${d.result.participationPoints ? `+${d.result.participationPoints} por participación.` : ''} Se actualizaron los puntajes del Leaderboard.</p>`
    : '';

  return html`${head('Actividades', 'sorteo')}
    <p class="pool activity-stats"><span>${present.length} presentes</span><span>${participants.filter((p) => p.played).length} ya participaron</span><span>${games.length} actividades · ${gamesLeft} sin jugar</span></p>
    <div class="section activity-preparation">
      <h3>Preparar sorteo</h3>
      <div class="pick">
        <select data-pick="game" aria-label="Actividad a preparar">${opts}</select>
        <button class="btn btn-primary" data-act="draw-prepare" ${draft || (d && d.phase !== 'result') ? 'disabled' : ''}>Preparar en privado</button>
      </div>
      ${selected ? html`<div class="prepare-options" data-format="${selected.format}" data-mode="${selected.mode}">
        <label class="field"><span>Participación</span><select data-prepare="format"><option value="draw" ${selected.format !== 'open' ? 'selected' : ''}>Sortear jugadores</option><option value="open" ${selected.format === 'open' ? 'selected' : ''}>Abierta</option></select></label>
        <label class="field"><span>Formato</span><select data-prepare="mode"><option value="ffa" ${selected.mode !== 'teams' ? 'selected' : ''}>Individual</option><option value="teams" ${selected.mode === 'teams' ? 'selected' : ''}>Equipos</option></select></label>
        <label class="field prepare-teams"><span>Equipos</span><input type="number" data-prepare="teams" min="2" max="8" value="${selected.teams}"></label>
        <label class="field prepare-teams"><span>Por equipo</span><input type="number" data-prepare="perTeam" min="1" max="8" value="${selected.perTeam}"></label>
      </div>` : ''}
      ${d && d.phase !== 'result' ? songBrief() : ''}
      ${draft ? html`<p class="notice-inline">Preparado: ${activity.name}. La sala sigue viendo ${SCENE_LABEL[state.scene]}.</p><p id="transmit-help" class="help">Para transmitirlo, pulsa dos veces Actividades / Sorteo en “Mostrar en pantalla”.</p><button class="btn btn-quiet" data-act="draw-cancel">Descartar borrador</button>` : ''}
      ${summary}
    </div>
    ${d ? html`<div class="section activity-current">
      <h3>${d.game.format === 'open' ? 'Actividad publicada' : 'Participación y resultado'}</h3>
      ${d.game.format === 'open'
        ? d.phase === 'game'
          ? html`<p class="help">Marca quiénes participarán y publica las instrucciones.</p><details class="section"><summary>Participantes de la actividad</summary><div class="choices">${present.map((p) => html`<label class="check"><input type="checkbox" data-open-roster="${p.id}" checked>${p.name}</label>`)}</div></details><button class="btn btn-primary" data-act="draw-publish">Publicar actividad</button>`
          : html`<p class="help">La actividad ya está publicada en la sala. Marca quiénes participaron y registra sus puestos al cerrar.</p>`
        : d.phase === 'game'
          ? html`<p class="help">${gameLanded ? 'La actividad ya salió en la sala.' : 'La ruleta de actividad sigue girando.'}</p><button class="btn btn-primary" data-act="draw-players" ${gameLanded ? '' : 'disabled'}>Sortear y transmitir jugadores</button>`
          : html`${d.phase === 'players' ? html`<div class="toolbar">
              <button class="btn" data-act="draw-players" ${playersLanded ? '' : 'disabled'}>Sortear jugadores de nuevo</button>
              <select data-pick="fightStyle" aria-label="Estilo de lucha" ${playersLanded ? '' : 'disabled'}>
                <option value="random" ${ui.fightSel === 'random' ? 'selected' : ''}>Lucha según la actividad</option>
                ${FIGHT_STYLE_KEYS.map((k) => html`<option value="${k}" ${ui.fightSel === k ? 'selected' : ''}>${FIGHT_STYLES[k]}</option>`)}
              </select>
              <button class="btn btn-primary" data-act="draw-confirm" ${playersLanded ? '' : 'disabled'}>Confirmar participantes e iniciar lucha</button>
            </div>` : d.phase === 'fighting' ? html`<p class="notice-inline">Participantes confirmados · ${FIGHT_STYLES[d.fightStyle] ?? 'Lucha en pantalla'}.</p>` : ''}
            <ol class="dump">${(d.players ?? []).map((p) => html`<li class="row has-ops"><span class="addr">${hex(p.participantId)}</span><span class="what"><b>${p.name}</b></span><span class="tag">${d.game.mode === 'teams' ? `Equipo ${teamLetter(p.team)}` : ''}</span>${d.phase === 'players' ? html`<span class="ops"><button class="btn btn-sm" type="button" data-act="draw-reroll-player" data-slot="${p.slot}" ${playersLanded ? '' : 'disabled'}>Volver a sortear</button></span>` : ''}</li>`)}</ol>`}
      ${marketControls()}
      ${d.phase === 'result' ? winnerSummary : d.game.format === 'open' && d.phase === 'game' ? '' : html`<form data-form="close" class="section" data-max-places="${placeLimit}">
        ${participantList}
        <h3>Registrar puestos y puntajes</h3>
        <div class="placement-grid">${placementFields}</div>
        <div class="toolbar">
          <button class="btn btn-sm" type="button" data-act="place-add" ${placeCount >= placeLimit ? 'hidden' : ''}>Agregar puesto</button>
          <button class="btn btn-sm btn-quiet" type="button" data-act="place-remove" ${placeCount <= 1 ? 'hidden' : ''}>Quitar último puesto</button>
        </div>
        <p class="help">1.º +100 · 2.º +50 · 3.º +25 · 4.º en adelante +0 puntos por persona.</p>
        <button class="btn btn-primary" type="submit" ${d.phase === 'game' || (d.game.format === 'draw' && !d.players) || (d.players && !playersLanded) ? 'disabled' : ''}>Terminar actividad y dar puntos</button>
      </form>`}
      ${d.phase === 'result' ? html`<div class="toolbar"><button class="btn" data-act="draw-undo-close">Deshacer cierre</button><button class="btn btn-primary" data-act="draw-redraw">Sortear otra</button></div>` : ''}
      ${d.phase !== 'result' ? html`<div class="toolbar"><button class="btn" data-act="draw-redraw">Sortear otra</button><button class="btn btn-quiet" data-act="draw-cancel">Cancelar actividad</button></div>` : ''}
    </div>` : ''}
    <div class="section activity-rules">
      <h3>Reglas del sorteo</h3>
      <label class="check"><input type="checkbox" data-setting="avoidLastGame" ${settings.avoidLastGame ? 'checked' : ''}>Al azar, no repetir la actividad inmediata anterior</label>
      <label class="check"><input type="checkbox" data-setting="avoidRepeatPlayers" ${settings.avoidRepeatPlayers ? 'checked' : ''}>No repetir participantes que ya jugaron en otra actividad</label>
      <label class="check"><input type="checkbox" data-setting="duels" ${settings.duels !== false ? 'checked' : ''}>Desempates: a veces (${Math.round(DUEL.chance * 100)} %) dos candidatos se disputan un cupo en un duelo</label>
      <p class="help">Las actividades pueden salir más de una vez; la regla de arriba solo evita que salga dos veces seguidas. Dentro de una misma actividad sorteada nadie se repite. En un desempate el perdedor no participa.</p>
      ${d?.game.format === 'draw' && d.phase === 'players' ? html`<div class="pick"><select data-pick="duel" aria-label="Duelo">${html`<option value="random" ${ui.duelSel === 'random' ? 'selected' : ''}>Duelo al azar</option>${DUEL_KINDS.map((k) => html`<option value="${k}" ${ui.duelSel === k ? 'selected' : ''}>${DUELS[k].label}</option>`)}`}</select><button class="btn" data-act="draw-tie" ${playersLanded ? '' : 'disabled'}>Sortear otra vez con desempate</button></div>` : ''}
    </div>`;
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
  const date = (ts) => new Date(ts).toLocaleString('es-PE', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: state.event.tz,
  });
  const history = (person) => {
    const entries = state.log.filter((entry) => entry.changes.some((change) => change.participantId === person.id)).reverse();
    if (!entries.length) return html`<p class="help">Todavía no hay movimientos.</p>`;
    return html`<ol class="history-list">${entries.map((entry) => {
      const related = entry.closeId ? state.log.filter((item) => item.closeId === entry.closeId) : [entry];
      const own = entry.changes.find((change) => change.participantId === person.id);
      return html`<li><time>${date(entry.ts)}</time><b>${entry.label}</b><span>${own.delta > 0 ? '+' : ''}${own.delta}</span>
        ${entry.closeId ? html`<ul>${related.map((item) => html`<li>${item.label}: ${item.changes.map((change) => `${change.name} ${change.delta > 0 ? '+' : ''}${change.delta}`).join(', ')}</li>`)}</ul>` : ''}</li>`;
    })}</ol>`;
  };
  return html`${head('Leaderboard', 'leaderboard')}
    <div class="toolbar">
      <label class="field" style="min-width:12rem"><span>En pantalla se muestran</span>
        <select data-top aria-label="Cantidad de posiciones en pantalla">${[3, 5, 8, 10, 12, 15].map((n) => html`<option value="${n}" ${state.leaderboard.top === n ? 'selected' : ''}>los primeros ${n}</option>`)}</select>
      </label>
      <label class="field" style="flex:1;min-width:12rem"><span>Buscar participante</span>
        <input type="search" data-filter value="${ui.filter}" placeholder="Nombre" autocomplete="off"></label>
    </div>
    <ol class="dump">${rows.map(({ p, rank: r }) => html`<li class="row has-ops history-row leaderboard-row ${p.present ? '' : 'is-dim'}" data-rank="${r <= 3 ? r : 'other'}">
      <span class="addr">${String(r).padStart(2, '0')}</span><span class="what"><b>${p.name}</b>${p.present ? '' : html`<small>ausente</small>`}</span><span class="pts">${p.points}</span>
      <span class="ops"><button class="btn btn-sm" data-act="pts" data-id="${p.id}" data-d="-1" aria-label="Restar 1 a ${p.name}">−1</button><button class="btn btn-sm" data-act="pts" data-id="${p.id}" data-d="1" aria-label="Sumar 1 a ${p.name}">+1</button><button class="btn btn-sm" data-act="pts" data-id="${p.id}" data-d="5" aria-label="Sumar 5 a ${p.name}">+5</button></span>
      <details class="history"><summary>Historial y ajuste</summary>${history(p)}
        <div class="manual-adjust"><label class="field"><span>Ajuste (-100 a 100)</span><input type="number" data-adjust-delta min="-100" max="100" required></label><label class="field"><span>Motivo (obligatorio)</span><input type="text" data-adjust-note maxlength="120" required></label><button class="btn btn-sm" data-act="points-adjust" data-id="${p.id}">Guardar ajuste</button></div>
      </details>
    </li>`)}</ol>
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
  <label class="field"><span>Segundo puesto</span><input type="text" name="runnerUp" value="${p.runnerUp ?? ''}" maxlength="60" placeholder="Nombre"></label>
  <button class="btn btn-sm btn-quiet" type="button" data-act="row-remove">Quitar</button>
</div>`;

function prizeSelection() {
  const current = state.prizes.find((p) => p.id === state.selectedPrizeId);
  if (!current) return html`<button class="btn btn-primary" type="button" disabled>Revelar en pantalla</button>`;
  const photo = (position, title) => {
    const stickerPosition = position + 'Sticker';
    const key = current[position + 'Image'];
    const sticker = current[stickerPosition];
    return html`<div class="prize-photo-group">
      <label class="field prize-photo">
        <span>Foto ${title}</span>
        ${key ? html`<img class="prize-photo__thumb" src="${prizeImageUrl(key)}" alt="">` : ''}
        <input type="file" accept="image/png,image/jpeg,image/webp" data-photo="${position}" data-id="${current.id}">
      </label>
      <label class="field prize-photo">
        <span>Sticker ${title}</span>
        <input type="file" accept=".png,.webp,.gif" data-photo="${stickerPosition}" data-id="${current.id}">
      </label>
      ${sticker ? html`<button class="btn btn-sm btn-quiet" type="button" data-act="prize-sticker-remove"
        data-id="${current.id}" data-position="${stickerPosition}" aria-label="Quitar sticker ${title}">Quitar sticker</button>` : ''}
    </div>`;
  };
  const pending = Boolean(state.prizeRevealAt);
  const action = pending ? 'Cancelar revelación' : current.revealed ? 'Ocultar en pantalla' : 'Revelar en pantalla';
  const market = state.prizeMarkets?.find((entry) => entry.targetId === current.id);
  const betting = current.betEligible && html`<div class="toolbar">
    ${market ? html`<span data-prize-pot>${market.total} puntos apostados</span>
      ${market.status === 'open' ? html`<button class="btn" type="button" data-act="bet-lock" data-id="${market.id}">Cerrar apuestas</button>`
        : html`<span>Apuestas cerradas</span>`}
      <button class="btn" type="button" data-act="bet-cancel" data-id="${market.id}" data-confirm="Devolver las apuestas">Cancelar y devolver puntos</button>`
    : html`<button class="btn" type="button" data-act="prize-bet-open" data-id="${current.id}" ${pending || current.revealed || current.announced || !current.winner || !current.runnerUp ? 'disabled' : ''}>Abrir apuestas</button>`}
  </div>`;
  return html`<div class="toolbar"><strong>${current.title}</strong>
    <button class="btn btn-primary" type="button" data-act="prize-reveal" data-id="${current.id}" data-revealed="${pending || current.revealed ? 0 : 1}" ${!current.winner && !current.revealed && !pending ? 'disabled' : ''}>${action}</button>
  </div>${betting}<div class="prize-photos">
    ${photo('winner', 'del ganador')}
    ${photo('runnerUp', 'del segundo puesto')}
  </div><p class="help">Fotos en PNG, JPG o WebP. Stickers en PNG, WebP o GIF. Hasta 8 MB por archivo.</p>`;
}

async function uploadResponse(response, fallback = 'No se pudo guardar la foto.') {
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.error ?? fallback);
  return body;
}

async function postUpload(path, data, fallback) {
  return uploadResponse(await fetch(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  }), fallback);
}

async function uploadPrizePhoto(input) {
  const file = input.files[0];
  if (!file) return;
  input.disabled = true;
  const sticker = input.dataset.photo.endsWith('Sticker');
  const fallback = sticker ? 'No se pudo guardar el sticker.' : 'No se pudo guardar la foto.';
  try {
    const path = `/control/premios/${input.dataset.id}/foto/${input.dataset.photo}`;
    if (document.documentElement.dataset.transporte === 'http') {
      const { url, key } = await postUpload(path + '/preparar', { type: file.type, size: file.size }, fallback);
      const stored = await fetch(url, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
      if (!stored.ok) throw new Error(fallback);
      await postUpload(path + '/confirmar', { key }, fallback);
    } else {
      const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
      await uploadResponse(response, fallback);
    }
    say(sticker ? 'Sticker guardado.' : 'Foto guardada.');
  } catch (error) {
    say(error.message, true);
  } finally {
    input.disabled = false;
    input.value = '';
  }
}

function panelPremios() {
  return html`${head('Premios Sistemas', 'premios')}
    <p class="help">Selecciona una categoría para proyectar las dos fotos. Pulsa «Revelar en pantalla» para iniciar el redoble.</p>
    <div id="prize-current">${prizeSelection()}</div>
    <section class="section prize-menu" aria-labelledby="prize-categories-heading">
      <h3 id="prize-categories-heading">Categorías</h3>
      <ul class="prize-grid">${state.prizes.map((p) => html`<li><button class="prize-card" type="button" data-act="prize-select" data-id="${p.id}" aria-pressed="${state.selectedPrizeId === p.id ? 'true' : 'false'}" aria-label="Mostrar ${p.title} en pantalla">
        <div class="prize-card__image" aria-hidden="true">${p.winnerImage || p.runnerUpImage ? html`<img src="${prizeImageUrl(p.winnerImage || p.runnerUpImage)}" alt="" loading="lazy">` : ''}</div>
        <h4>${p.title}</h4>
      </button></li>`)}</ul>
    </section>
    <form data-form="prizes" class="section">
      <div class="elist" data-rows>${state.prizes.map(prizeRow)}</div>
      <div class="actions">
        <button class="btn" type="button" data-act="prize-add">Agregar premio</button>
        <button class="btn btn-primary" type="submit">Guardar premios</button>
      </div>
    </form>`;
}

function panelConfesiones() {
  const onScreen = state.scene === 'confesiones';
  return html`${head('Confesiones', 'confesiones')}
    <p class="help">Proyecta a Claude leyendo y tirando papelitos. Las confesiones se leen en persona.</p>
    <button class="btn btn-primary" type="button" data-act="scene" data-scene="confesiones" ${onScreen ? 'disabled' : ''}>Mostrar en pantalla</button>`;
}

// ---- datos ----

const itRow = (it = {}) => {
  const activity = it.activityId ? String(it.activityId) : it.activityPending ? 'pending' : '';
  return html`<div class="erow erow--it" ${it.id ? `data-id="${it.id}"` : ''}>
  <label class="field"><span>Hora</span><input type="time" name="time" value="${it.time ?? ''}" required></label>
  <label class="field"><span>Bloque</span><input type="text" name="title" value="${it.title ?? ''}" maxlength="80" required></label>
  <label class="field"><span>Nota (opcional)</span><input type="text" name="note" value="${it.note ?? ''}" maxlength="120"></label>
  <label class="field"><span>Actividad</span><select name="activity">
    <option value="">Sin actividad</option>
    <option value="pending" ${activity === 'pending' ? 'selected' : ''}>Por sortear</option>
    ${state.games.map((g) => html`<option value="${g.id}" ${activity === String(g.id) ? 'selected' : ''}>${g.name}</option>`)}
  </select></label>
  <button class="btn btn-sm btn-quiet" type="button" data-act="row-remove">Quitar</button>
</div>`;
};

const gameRow = (g = { type: 'juego', icon: 'joystick', format: 'draw', mode: 'ffa', players: 4, teams: 2, perTeam: 2, points: 100, pointsByPlace: [...DEFAULT_POINTS_BY_PLACE], participationPoints: 0 }) => {
  const icon = normalizeActivityIcon(g.icon, g.type);
  return html`<div class="erow erow--game" data-mode="${g.mode}" data-format="${g.format ?? 'draw'}" ${g.id ? `data-id="${g.id}"` : ''}>
  <label class="field"><span>Actividad</span><input type="text" name="name" value="${g.name ?? ''}" maxlength="60" required></label>
  <label class="field"><span>Tipo</span><select name="type"><option value="juego" ${g.type === 'juego' ? 'selected' : ''}>Juego</option><option value="dinamica" ${g.type === 'dinamica' ? 'selected' : ''}>Dinámica</option><option value="reto" ${g.type === 'reto' ? 'selected' : ''}>Reto</option></select></label>
  <label class="field field--icon"><span>Icono</span><span class="icon-select-wrap"><span class="icon-preview" data-icon-preview>${activityIcon(icon, g.type)}</span><select name="icon" data-icon-select>${ACTIVITY_ICON_KEYS.map((key) => html`<option value="${key}" ${icon === key ? 'selected' : ''}>${ACTIVITY_ICONS[key].label}</option>`)}</select></span></label>
  <label class="field"><span>Descripción</span><input type="text" name="desc" value="${g.desc ?? ''}" maxlength="240"></label>
  <label class="field"><span>Participación</span><select name="format" data-format-select><option value="draw" ${(g.format ?? 'draw') === 'draw' ? 'selected' : ''}>Sortea personas</option><option value="open" ${g.format === 'open' ? 'selected' : ''}>Abierta</option></select></label>
  <label class="field only-draw"><span>Formato</span><select name="mode" data-mode-select><option value="ffa" ${g.mode === 'ffa' ? 'selected' : ''}>Individual</option><option value="teams" ${g.mode === 'teams' ? 'selected' : ''}>Por equipos</option></select></label>
  <label class="field only-draw only-ffa"><span>Jugadores</span><input type="number" name="players" min="1" max="16" value="${g.players ?? 4}"></label>
  <label class="field only-draw only-teams"><span>Equipos</span><input type="number" name="teams" min="2" max="8" value="${g.teams ?? 2}"></label>
  <label class="field only-draw only-teams"><span>Por equipo</span><input type="number" name="perTeam" min="1" max="8" value="${g.perTeam ?? 2}"></label>
  <label class="field"><span>Duración (minutos)</span><input type="number" name="durationMin" min="0" max="1440" value="${g.durationMin ?? 0}"></label>
  <label class="field"><span>Materiales</span><input type="text" name="materials" value="${g.materials ?? ''}" maxlength="240"></label>
  <button class="btn btn-sm btn-quiet" type="button" data-act="row-remove">Quitar</button>
</div>`;
};

function panelDatos() {
  const { participants, itinerary, games } = state;
  return html`${head('Datos')}
    <section class="section">
      <h3>Participantes (${participants.length})</h3>
      <p class="help">Todos los de la lista participan, entren o no a /jugador. Al iniciar sesión con Google, cada persona encuentra su perfil por el correo y ve los puntos que ya tiene.</p>
      <form data-form="roster" class="stack">
        <label for="roster-text">Lista inicial: una persona por línea, con su correo @unitru.edu.pe</label>
        <textarea id="roster-text" name="text" rows="6" spellcheck="false" autocomplete="off" placeholder="Ana Pérez Ríos, aperez@unitru.edu.pe&#10;Quezada Rodríguez, Roberto Enrique, rquezada@unitru.edu.pe"></textarea>
        <p class="help">Cargar la lista otra vez no borra a nadie: quien repite su correo conserva sus puntos y solo cambia de nombre. Una línea con error cancela toda la carga.</p>
        <div class="actions"><button class="btn btn-primary" type="submit">Cargar lista</button></div>
      </form>
      ${participants.length ? html`<ol class="dump">${participants.map((p) => html`<li class="row ${p.present ? '' : 'is-dim'}">
        <span class="addr">${hex(p.id)}</span><span class="what"><b>${p.name}</b>${p.email ? html`<small>${p.email}</small>` : ''}</span>
        <label class="check"><input type="checkbox" data-present="${p.id}" ${p.present ? 'checked' : ''}>Presente</label>
      </li>`)}</ol>` : html`<p class="empty">Todavía no hay participantes.</p>`}
      <div class="actions"><button class="btn" data-act="reset-played" ${participants.some((p) => p.played) ? '' : 'disabled'}>Marcar a todos como no jugados</button></div>
    </section>
    <section class="section">
      <h3>Itinerario</h3>
      <p class="help">Cada bloque puede vincular una actividad o quedar por sortear. El botón “Iniciar actividad” del panel Itinerario deja la actividad seleccionada para prepararla.</p>
      <form data-form="itinerary" class="section">
        <div class="elist" data-rows>${itinerary.items.map(itRow)}</div>
        <div class="actions"><button class="btn" type="button" data-act="it-add">Agregar bloque</button><button class="btn btn-primary" type="submit">Guardar itinerario</button></div>
      </form>
    </section>
    <section class="section">
      <h3>Catálogo de actividades</h3>
      <form data-form="games" class="section">
        <div class="elist" data-rows>${games.map(gameRow)}</div>
        <div class="actions"><button class="btn" type="button" data-act="game-add">Agregar actividad</button><button class="btn btn-primary" type="submit">Guardar actividades</button><button class="btn btn-quiet" type="button" data-act="reset-games" ${games.some((g) => g.played) ? '' : 'disabled'}>Marcar todas como no jugadas</button></div>
      </form>
    </section>`;
}

// ---- música de fondo ----

const SONG_WORD = { playing: 'Sonando', paused: 'En pausa', stopped: 'Detenida' };

// La lista de la carpeta no viene en el estado: se pide aquí, sin tocar el audio de la sala.
async function loadSongs(force = false) {
  if (!force && Date.now() - ui.songs.at < 8000) return;
  ui.songs.at = Date.now();
  try {
    const reply = await fetch(SONG_LIST, { cache: 'no-cache' });
    if (!reply.ok) throw new Error('No se pudo cargar la biblioteca de música.');
    const { tracks } = await reply.json();
    const before = JSON.stringify(ui.songs.tracks);
    ui.songs.tracks = Array.isArray(tracks) ? tracks : [];
    if (before !== JSON.stringify(ui.songs.tracks) && ui.tab === 'musica' && !musicBusy()) renderPanel();
  } catch {
    ui.songs.tracks ??= [];
  }
}

function uploadedDuration(file) {
  return new Promise((resolve) => {
    const audio = new Audio();
    const url = URL.createObjectURL(file);
    const finish = () => {
      clearTimeout(timer);
      const duration = Number.isFinite(audio.duration) ? audio.duration : null;
      audio.removeEventListener('loadedmetadata', finish);
      audio.removeEventListener('error', finish);
      audio.removeAttribute('src');
      audio.load();
      URL.revokeObjectURL(url);
      resolve(duration);
    };
    const timer = setTimeout(finish, 2500);
    audio.preload = 'metadata';
    audio.addEventListener('loadedmetadata', finish, { once: true });
    audio.addEventListener('error', finish, { once: true });
    audio.src = url;
  });
}

async function uploadSongs(input) {
  const files = [...input.files];
  if (!files.length || ui.songs.uploading) return;
  ui.songs.uploading = input.disabled = true;
  const failures = [];
  let saved = 0;
  for (const file of files) {
    const extension = file.name.toLowerCase().split('.').at(-1);
    const type = Object.hasOwn(SONG_UPLOAD_TYPES, extension) && SONG_UPLOAD_TYPES[extension];
    try {
      if (!type || file.size > SONG_UPLOAD_LIMIT || file.size < 16) throw new Error('Usa MP3, OGG, M4A o WAV de hasta 50 MB.');
      say(`Subiendo ${file.name}…`);
      const path = '/control/musica/subir';
      if (document.documentElement.dataset.transporte === 'http') {
        const metadata = { name: file.name, size: file.size };
        const { key, url } = await postUpload(path + '/preparar', metadata, 'No se pudo preparar la subida de audio.');
        const [stored, duration] = await Promise.all([
          fetch(url, { method: 'PUT', headers: { 'Content-Type': type }, body: file }),
          uploadedDuration(file),
        ]);
        if (!stored.ok) throw new Error('Supabase rechazó la subida de audio.');
        await postUpload(path + '/confirmar', { ...metadata, duration, key }, 'No se pudo guardar la canción.');
      } else {
        const query = new URLSearchParams({ nombre: file.name });
        await uploadResponse(await fetch(path + '?' + query, { method: 'POST', headers: { 'Content-Type': type }, body: file }), 'No se pudo guardar la canción.');
      }
      saved += 1;
    } catch (error) {
      failures.push(`${file.name}: ${error.message}`);
    }
  }
  ui.songs.uploading = input.disabled = false;
  input.value = '';
  await loadSongs(true);
  const summary = saved === 1 ? '1 canción guardada.' : `${saved} canciones guardadas.`;
  say([summary, ...failures].join(' '), Boolean(failures.length));
}

// Cuando el servidor no pudo medir una canción, se le pregunta al navegador (solo sus metadatos).
function probeLength(name) {
  if (!name || ui.lengths.has(name)) return;
  ui.lengths.set(name, null);
  const probe = new Audio();
  probe.preload = 'metadata';
  probe.addEventListener('loadedmetadata', () => {
    ui.lengths.set(name, Number.isFinite(probe.duration) ? probe.duration : null);
    probe.removeAttribute('src');
    updateSongReadout();
  });
  probe.addEventListener('error', () => ui.lengths.delete(name));
  probe.src = songUrl(name);
}

// Lo que suena ahora, calculado como lo hacen las pantallas (songNow). null si no hay canción o está detenida.
function liveSong() {
  const { song } = state;
  const live = song.status === 'stopped' ? null : songNow(song, sock.now());
  if (live && live.dur === null) probeLength(live.track);
  return live;
}

const lengthOf = (live) => live?.dur ?? ui.lengths.get(live?.track) ?? null;
const rateText = (rate) => String(rate).replace('.', ',');
const percent = (value) => `${Math.round(value * 100)} %`;

// ¿Alguien está moviendo una barra o escribiendo un tiempo? Entonces el panel no se repinta debajo de su mano.
function musicBusy() {
  return ui.songs.uploading || ui.scrubbing || Date.now() < ui.holdUntil || Boolean(document.activeElement?.matches?.('[data-seek]'));
}

function songReadout() {
  const { song } = state;
  if (!song.track) return 'Todavía no sonó ninguna canción.';
  const live = liveSong();
  if (!live) return `Última: ${songTitle(song.track)}`;
  const length = lengthOf(live);
  return `${formatTime(live.pos)}${length ? ` de ${formatTime(length)}` : ''} · velocidad ${rateText(song.rate)}×`;
}

function nextReadout() {
  const live = liveSong();
  if (!live) return '';
  if (live.toNext === null) return 'No se conoce lo que dura esta canción: da vueltas hasta que pases a otra.';
  return `Siguiente: ${songTitle(live.next)} · en ${formatTime(live.toNext)}`;
}

// El relleno de una barra (un <i> detrás del control, para no usar degradados).
function paintMeter(meter, fraction) {
  meter.style.setProperty('--p', `${Math.round(Math.min(1, Math.max(0, fraction)) * 1000) / 10}%`);
}

// Lo que cambia solo con el reloj: el tiempo, el siguiente, las barras y el título al pasar a otra canción.
function updateSongReadout() {
  if (!state) return;
  const live = liveSong();
  if (ui.tab === 'musica' && (live?.track ?? null) !== ui.liveTrack && !musicBusy()) {
    renderPanel(); // pasó a la siguiente canción: el título, el cursor de la lista y el largo de la barra cambian
    return;
  }
  const pos = $('[data-song-pos]');
  if (pos) pos.textContent = songReadout();
  const next = $('[data-song-next]');
  if (next) next.textContent = nextReadout();
  for (const title of $$('[data-song-title]')) title.textContent = live ? songTitle(live.track) : state.song.track ? songTitle(state.song.track) : 'Sin canción';
  const bar = $('[data-seek-range]');
  if (bar && live && !ui.scrubbing) {
    const length = lengthOf(live);
    if (length && Number(bar.max) !== Math.floor(length)) bar.max = String(Math.floor(length));
    const at = Math.min(live.pos, length ?? live.pos);
    bar.value = String(Math.floor(at));
    bar.setAttribute('aria-valuetext', `${formatTime(at)}${length ? ` de ${formatTime(length)}` : ''}`);
    paintMeter(bar.parentElement, length ? at / length : 0);
    const label = $('[data-seek-time]');
    if (label) label.textContent = `${formatTime(at)} / ${length ? formatTime(length) : '—'}`;
  }
}
setInterval(updateSongReadout, 500);

function songBrief() {
  const { song } = state;
  return song.track
    ? html`<p class="help">Música de fondo: <b data-song-title>${songTitle(liveSong()?.track ?? song.track)}</b> · ${SONG_WORD[song.status].toLowerCase()}${song.lowered && song.status !== 'stopped' ? ', con el volumen bajo' : ''}. <button class="btn btn-sm btn-quiet" type="button" data-act="tab" data-tab="musica">Controles de música</button></p>`
    : '';
}

function panelMusica() {
  const { song } = state;
  loadSongs();
  const live = liveSong();
  ui.liveTrack = live?.track ?? null;
  const tracks = ui.songs.tracks;
  const stopped = song.status === 'stopped';
  const length = lengthOf(live);
  const lowered = song.lowered && !stopped;
  const lowPercent = Math.round(SONG_LOW * 100);
  return html`${head('Música de fondo')}
    <section class="section">
      <h3>Ahora</h3>
      <ol class="dump"><li class="row ${song.status === 'playing' ? 'is-cursor' : ''}"><span class="addr">ahora</span><span class="what"><b data-song-title>${live ? songTitle(live.track) : song.track ? songTitle(song.track) : 'Sin canción'}</b><small data-song-pos>${songReadout()}</small></span><span class="tag">${SONG_WORD[song.status]}</span></li></ol>
      <p class="song-next" data-song-next>${nextReadout()}</p>
      <div class="toolbar">
        <button class="btn btn-primary" type="button" data-act="song-toggle">${song.status === 'playing' ? 'Pausar' : song.status === 'paused' ? 'Reanudar' : 'Reproducir'}</button>
        <button class="btn" type="button" data-act="song-change" ${tracks?.length || song.queue.length ? '' : 'disabled'}>${stopped ? 'Empezar con otra al azar' : 'Pasar a la siguiente'}</button>
        <button class="btn" type="button" data-act="song-stop" ${stopped ? 'disabled' : ''}>Detener</button>
      </div>
      <p class="help">Una vez que empieza, la música sigue sola: cuando una canción termina entra otra al azar, con un fundido de ${SONG_FADE} segundos (una sale mientras la otra entra). Al terminar una actividad baja de volumen, despacio, y sube cuando empieza la siguiente. Solo «Detener» la apaga. La música 8-bit de la sala espera mientras haya una canción, sonando o en pausa. La música y los efectos se silencian desde el menú de la izquierda.</p>
    </section>
    <section class="section">
      <h3>Volumen</h3>
      <label class="field"><span>Nivel de la música de fondo: <b data-vol-text>${percent(song.volume)}</b></span>
        <span class="meter"><i class="meter-fill" aria-hidden="true"></i><input class="meter-input" type="range" min="0" max="100" step="1" value="${Math.round(song.volume * 100)}" data-volume data-keep="volume" aria-label="Volumen de la música de fondo"></span>
      </label>
      <div class="toolbar">
        <button class="btn" type="button" data-act="song-level" ${stopped ? 'disabled' : ''}>${lowered ? 'Subir al nivel normal' : 'Bajar ahora'}</button>
        <span class="tag" data-song-low ${lowered ? '' : 'hidden'}>bajada al ${lowPercent} %</span>
      </div>
      <p class="help">Al cerrar o cancelar una actividad la música baja sola al ${lowPercent} % de este nivel, y vuelve a su nivel cuando empieza otra. Con esos botones lo haces a mano.</p>
    </section>
    <section class="section">
      <h3>Mover a un tiempo</h3>
      <label class="field"><span>Posición de la canción: <b data-seek-time>${live ? `${formatTime(live.pos)} / ${length ? formatTime(length) : '—'}` : '0:00 / —'}</b></span>
        <span class="meter"><i class="meter-fill" aria-hidden="true"></i><input class="meter-input" type="range" min="0" max="${Math.floor(length ?? 0)}" step="1" value="${Math.floor(live?.pos ?? 0)}" data-seek-range data-keep="seekbar" aria-label="Posición de la canción" ${stopped || !length ? 'disabled' : ''}></span>
      </label>
      <div class="pick">
        <label class="field"><span>Tiempo exacto, en minutos y segundos (por ejemplo 1:30)</span><input type="text" data-seek inputmode="numeric" autocomplete="off" placeholder="0:00" ${stopped ? 'disabled' : ''}></label>
        <button class="btn" type="button" data-act="song-seek" ${stopped ? 'disabled' : ''}>Ir</button>
      </div>
    </section>
    <section class="section">
      <h3>Velocidad</h3>
      <div class="seg seg--rate" role="group" aria-label="Velocidad de la canción">${SONG_RATES.map((rate) => html`<button class="btn" type="button" data-act="song-rate" data-rate="${rate}" aria-pressed="${song.rate === rate}" ${stopped ? 'disabled' : ''}>${rateText(rate)}×</button>`)}</div>
    </section>
    <section class="section">
      <h3>Biblioteca de música${tracks ? ` (${tracks.length})` : ''}</h3>
      <label class="field"><span>Subir canciones</span><input type="file" accept=".mp3,.ogg,.m4a,.wav" multiple data-song-upload ${ui.songs.uploading ? 'disabled' : ''}></label>
      <p class="help">MP3, OGG, M4A o WAV, hasta 50 MB por canción.</p>
      ${tracks === null ? html`<p class="help">Cargando biblioteca…</p>`
        : tracks.length ? html`<ol class="dump">${tracks.map((t, i) => html`<li class="row has-ops is-song ${live?.track === t.name ? 'is-cursor' : ''}"><span class="addr">${hex(i + 1)}</span><span class="what"><b>${songTitle(t.name)}</b><small>${t.name}${t.duration ? ` · ${formatTime(t.duration)}` : ''}</small></span><span class="ops"><button class="btn btn-sm" type="button" data-act="song-track" data-track="${t.name}">${live?.track === t.name ? 'Desde el inicio' : 'Reproducir'}</button></span></li>`)}</ol>`
          : html`<p class="empty">Todavía no hay canciones guardadas.</p>`}
    </section>`;
}

// Las barras se pintan después de montar el panel: su relleno es una propiedad de CSS que se calcula aquí.
function paintMusicMeters() {
  const volume = $('[data-volume]');
  if (volume) paintMeter(volume.parentElement, Number(volume.value) / 100);
  updateSongReadout();
}

// ---- trivia ----

function panelTrivia() {
  const tr = state.trivia;
  const questions = tr.questions ?? [];
  const playedSet = new Set(tr.played ?? []);
  const q = tr.question;
  const phaseLabel = {
    idle: 'En espera (lobby)',
    question: 'Pregunta abierta',
    revealed: 'Respuesta revelada',
    podium: 'Ranking de Trivia',
  }[tr.phase] ?? tr.phase;
  const leftSec = tr.phase === 'question' && tr.endsAt ? Math.max(0, Math.ceil((tr.endsAt - sock.now()) / 1000)) : null;
  const filtered = ui.triviaCourse === 'all' ? questions : questions.filter((item) => item.course === ui.triviaCourse);
  const nextPending = questions.findIndex((_, idx) => !playedSet.has(idx));

  return html`
    ${head('Trivia (24 preguntas · 8 cursos)', 'trivia')}
    <section class="group">
      <div class="trivia-bar">
        <p class="trivia-state">
          <b>${phaseLabel}</b>
          <span>${playedSet.size}/${tr.totalQuestions} jugadas</span>
          ${tr.phase === 'question' ? html`<span class="trivia-clock" data-trivia-clock>${leftSec}s</span><span>${tr.answeredCount} ${tr.answeredCount === 1 ? 'respuesta' : 'respuestas'}</span>` : ''}
          ${tr.phase === 'revealed' && tr.lastResult ? html`<span>${tr.lastResult.correctCount}/${tr.lastResult.total} aciertos</span>` : ''}
        </p>
        <div class="actions">
          ${state.scene !== 'trivia' ? html`<button class="btn" data-act="scene" data-scene="trivia">Mostrar Trivia en pantalla</button>` : ''}
          ${tr.phase === 'question'
            ? html`<button class="btn btn-primary" data-act="trivia-reveal">Revelar respuesta ahora</button>`
            : html`<button class="btn btn-primary" data-act="trivia-next" ${nextPending < 0 ? 'disabled' : ''}>${playedSet.size === 0 ? 'Lanzar pregunta 1' : 'Siguiente pregunta'}</button>`}
          <button class="btn" data-act="trivia-podium" ${tr.phase === 'podium' ? 'aria-pressed="true"' : ''}>Ver ranking</button>
          <button class="btn" data-act="trivia-idle" ${tr.phase === 'idle' ? 'aria-pressed="true"' : ''}>Pantalla de espera</button>
          <button class="btn btn-danger" data-act="trivia-reset">Reiniciar trivia</button>
        </div>
      </div>
      <div class="trivia-config">
        <label class="field">
          <span>Tiempo por pregunta</span>
          <select data-trivia-duration>
            <option value="auto" ${tr.durationMode !== 'fixed' ? 'selected' : ''}>Según dificultad (20s / 30s / 40s)</option>
            ${[15, 20, 30, 40, 45].map((sec) => html`<option value="${sec}" ${tr.durationMode === 'fixed' && tr.durationSec === sec ? 'selected' : ''}>Fijo: ${sec} segundos</option>`)}
          </select>
        </label>
        <p class="help">Fáciles: 20s · Medias: 30s · Difíciles: 40s. Cada acierto suma de 15 a 30 puntos según rapidez.</p>
      </div>
    </section>

    ${q && (tr.phase === 'question' || tr.phase === 'revealed') ? html`
      <section class="group trivia-live">
        <div class="group-head">
          <h3>Pregunta ${tr.questionIndex + 1}/${tr.totalQuestions} · ${q.course} (${TRIVIA_DIFFICULTY_LABEL[q.difficulty] ?? q.difficulty})</h3>
        </div>
        <p class="trivia-prompt">${q.prompt}</p>
        <div class="trivia-opts">
          ${q.options.map((opt, idx) => {
            const isCorrect = idx === q.answer;
            const count = tr.lastResult ? tr.lastResult.counts[idx] : null;
            return html`<div class="trivia-opt ${isCorrect ? 'is-correct' : ''}">
              <span class="addr">${TRIVIA_OPTION_LETTERS[idx]}</span>
              <span>${opt}</span>
              <span class="tag">${isCorrect ? 'correcta' : ''}${count !== null ? ` · ${count}` : ''}</span>
            </div>`;
          })}
        </div>
      </section>` : ''}

    ${tr.ranking.length ? html`
      <section class="group">
        <div class="group-head"><h3>Ranking de esta Trivia (${tr.ranking.length})</h3></div>
        <div class="list">
          ${tr.ranking.slice(0, 10).map((row, idx) => html`
            <div class="row ${idx === 0 ? 'is-cursor' : ''}">
              <span class="addr">${hex(idx + 1, 2)}</span>
              <span class="row-main"><b>${row.name}</b><small>${row.correct} aciertos de ${row.answered}</small></span>
              <span class="pts">+${row.points}</span>
            </div>`)}
        </div>
      </section>` : ''}

    <section class="group">
      <div class="group-head">
        <h3>Banco de preguntas (${filtered.length})</h3>
        <select data-trivia-course aria-label="Filtrar por curso">
          <option value="all" ${ui.triviaCourse === 'all' ? 'selected' : ''}>Todos los cursos (8)</option>
          ${TRIVIA_COURSES.map((course) => html`<option value="${course}" ${ui.triviaCourse === course ? 'selected' : ''}>${course}</option>`)}
        </select>
      </div>
      <div class="list">
        ${filtered.map((item) => {
          const idx = item.id - 1;
          const active = tr.questionIndex === idx && (tr.phase === 'question' || tr.phase === 'revealed');
          const done = playedSet.has(idx);
          return html`<div class="row has-ops is-song ${active ? 'is-cursor' : ''}">
            <span class="addr">${pad2(item.id)}</span>
            <span class="row-main">
              <b>${item.prompt}</b>
              <small>${item.course} · ${TRIVIA_DIFFICULTY_LABEL[item.difficulty] ?? item.difficulty} (${triviaDurationFor(item.difficulty)}s) · Resp: ${TRIVIA_OPTION_LETTERS[item.answer]}${done ? ' · jugada' : ''}</small>
            </span>
            <span class="ops">
              <button class="btn btn-sm" data-act="trivia-start" data-index="${idx}" ${tr.phase === 'question' ? 'disabled' : ''}>${done ? 'Relanzar' : 'Lanzar'}</button>
            </span>
          </div>`;
        })}
      </div>
    </section>`;
}

const PANELS = {
  contador: panelContador,
  itinerario: panelItinerario,
  sorteo: panelSorteo,
  leaderboard: panelLeaderboard,
  premios: panelPremios,
  confesiones: panelConfesiones,
  trivia: panelTrivia,
  musica: panelMusica,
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
    const items = $$('.erow', form).map((r) => {
      const activity = val(r, 'activity');
      return {
        id: rowId(r),
        time: val(r, 'time'),
        title: val(r, 'title'),
        note: val(r, 'note'),
        activityId: activity && activity !== 'pending' ? Number(activity) : null,
        activityPending: activity === 'pending',
      };
    });
    ok = await run('itinerary.set', { items }, 'Itinerario guardado.');
  } else if (kind === 'games') {
    const rows = $$('.erow', form);
    const games = [];
    for (const r of rows) {
      games.push({
        id: rowId(r),
        name: val(r, 'name'),
        type: val(r, 'type'),
        icon: val(r, 'icon'),
        desc: val(r, 'desc'),
        format: val(r, 'format'),
        mode: val(r, 'mode'),
        players: Number(val(r, 'players')),
        teams: Number(val(r, 'teams')),
        perTeam: Number(val(r, 'perTeam')),
        durationMin: Number(val(r, 'durationMin')),
        materials: val(r, 'materials'),
      });
    }
    ok = await run('games.set', { games }, 'Juegos guardados.');
  } else if (kind === 'close') {
    const d = state.draw;
    const placements = [];
    form.querySelectorAll('[data-place]').forEach((select) => {
      const participantIds = [...select.selectedOptions].map((option) => Number(option.value));
      if (participantIds.length) placements.push({ place: Number(select.dataset.place), participantIds });
    });
    form.querySelectorAll('[data-place-team]').forEach((select) => {
      if (select.value !== '') placements.push({ place: Number(select.dataset.placeTeam), team: Number(select.value) });
    });
    const participantIds = $$('[data-open-participant]:checked', form).map((input) => Number(input.dataset.openParticipant));
    ok = await run('draw.close', {
      placements,
      participantIds: d.game.format === 'open' ? participantIds : undefined,
    }, 'Actividad cerrada y puntos sumados.');
  } else if (kind === 'roster') {
    ok = await run('participants.import', { text: $('[name="text"]', form).value }, ({ added, renamed, same } = {}) =>
      `Lista cargada: ${added} nuevos, ${renamed} con otro nombre, ${same} sin cambios.`);
  } else if (kind === 'prizes') {
    const items = $$('.erow', form).map((r) => ({ id: rowId(r), title: val(r, 'title'), winner: val(r, 'winner'), runnerUp: val(r, 'runnerUp') }));
    ok = await run('prizes.set', { items }, 'Premios guardados.');
  }
  if (ok) {
    ui.dirty = false;
    renderPanel();
  }
}

async function seekSong() {
  const input = $('[data-seek]');
  const seconds = parseTime(input?.value);
  if (seconds === null) return say('Escribe el tiempo como minutos:segundos, por ejemplo 1:30.', true);
  if (await run('song.seek', { seconds }, `Canción en ${formatTime(seconds)}.`)) input.value = '';
}

// El volumen se manda mientras se arrastra (como mucho cuatro veces por segundo) y una última vez al soltar.
let volumeTimer = 0;
let volumeSentAt = 0;
let volumePending = null;
function sendVolume(value, final = false) {
  volumePending = value;
  const fire = () => {
    volumeTimer = 0;
    volumeSentAt = Date.now();
    run('song.volume', { value: volumePending });
  };
  if (final) {
    clearTimeout(volumeTimer);
    fire();
  } else if (!volumeTimer) {
    volumeTimer = setTimeout(fire, Math.max(0, 250 - (Date.now() - volumeSentAt)));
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
    case 'bet-open': return void (await run('bets.open', { kind: 'game' }, 'Apuesta abierta.'));
    case 'prize-bet-open': return void (await run('bets.open', { kind: 'prize', targetId: id }, 'Apuesta de premio abierta.'));
    case 'prize-sticker-remove': return void (await run('prizes.sticker.remove', { id, position: b.dataset.position }, 'Sticker quitado.'));
    case 'bet-lock': return void (await run('bets.lock', { id }, 'Apuesta cerrada.'));
    case 'bet-cancel': return void (await run('bets.cancel', { id }, 'Apuesta cancelada. Se devolvieron los puntos.'));
    case 'song-toggle': return void (await run(state.song.status === 'playing' ? 'song.pause' : 'song.play', {}));
    case 'song-stop': return void (await run('song.stop', {}, 'Canción detenida.'));
    case 'song-change': return void (await run('song.change', {}, 'Pasó a la siguiente canción.'));
    case 'song-level': return void (await run('song.volume', { lowered: !state.song.lowered }));
    case 'song-track': return void (await run('song.play', { track: b.dataset.track }, `Suena ${songTitle(b.dataset.track)}.`));
    case 'song-rate': return void (await run('song.rate', { rate: Number(b.dataset.rate) }));
    case 'song-seek': return void (await seekSong());
    case 'tab': return selectTab(b.dataset.tab);
    case 'scene': return void (await requestScene(b.dataset.scene));
    case 'clear-start': return void (await run('event.set', { startsAt: null }, 'Hora de inicio quitada.'));
    case 'it-set': return void (await run('itinerary.current', { index: Number(b.dataset.i) }, 'Bloque actual cambiado.'));
    case 'it-next': return void (await run('itinerary.current', { index: state.itinerary.current + 1 }));
    case 'it-prev': return void (await run('itinerary.current', { index: state.itinerary.current - 1 }));
    case 'it-clear': return void (await run('itinerary.current', { index: -1 }, 'Sin bloque marcado.'));
    case 'it-start': {
      const it = state.itinerary.items[state.itinerary.current];
      if (!it) return;
      const game = it.activityId ? state.games.find((g) => g.id === it.activityId) : null;
      if (game) {
        ui.gameSel = String(game.id);
        selectTab('sorteo');
        say(`Actividad preparada: ${game.name}. Sortéala para transmitirla.`);
      } else if (it.activityPending) {
        ui.gameSel = 'random';
        selectTab('sorteo');
        say('Elige la actividad de este bloque y sortéala.');
      }
      requestAnimationFrame(() => $('[data-pick="game"]')?.focus());
      return;
    }
    case 'draw-prepare': {
      const selectedId = ui.gameSel === 'random' ? null : Number(ui.gameSel);
      const payload = { gameId: selectedId };
      const format = $('[data-prepare="format"]');
      const mode = $('[data-prepare="mode"]');
      const players = $('[data-prepare="players"]');
      const teams = $('[data-prepare="teams"]');
      const perTeam = $('[data-prepare="perTeam"]');
      if (format) payload.format = format.value;
      if (mode) payload.mode = mode.value;
      if (players) payload.players = Number(players.value);
      if (teams) payload.teams = Number(teams.value);
      if (perTeam) payload.perTeam = Number(perTeam.value);
      return void (await run('draw.prepare', payload, 'Sorteo preparado en privado. La sala no cambió.'));
    }
    case 'draw-game': {
      const sel = ui.gameSel === 'random' ? null : Number(ui.gameSel);
      return void (await run('draw.game', { gameId: sel }, 'Sorteando juego en la sala.'));
    }
    case 'draw-players': return void (await run('draw.players', {}, 'Sorteando jugadores en la sala.'));
    case 'draw-reroll-player': return void (await run('draw.rerollPlayer', { slot: Number(b.dataset.slot) }, 'Cupo sorteado de nuevo.'));
    case 'draw-confirm': return void (await run('draw.confirm', { style: ui.fightSel === 'random' ? undefined : ui.fightSel }, 'Participantes confirmados. Lucha en pantalla.'));
    case 'draw-publish': {
      const participantIds = $$('[data-open-roster]:checked', panel).map((input) => Number(input.dataset.openRoster));
      return void (await run('draw.publish', { participantIds }, 'Actividad publicada en la sala.'));
    }
    case 'place-add': {
      const form = b.closest('form[data-form="close"]');
      const count = $$('[data-place-row]', form).length;
      syncPlacementFields(form, count + 1);
      return;
    }
    case 'place-remove': {
      const form = b.closest('form[data-form="close"]');
      const count = $$('[data-place-row]', form).length;
      if (count <= 1) return;
      syncPlacementFields(form, count - 1);
      return;
    }
    case 'draw-tie': return void (await run('draw.players', { tie: true, duel: ui.duelSel === 'random' ? undefined : ui.duelSel }, 'Sorteando jugadores con desempate en la sala.'));
    case 'draw-close': return void (await run('draw.close', {}, 'Sorteo cerrado.'));
    case 'draw-cancel': return void (await run('draw.cancel', {}, 'Actividad cancelada.'));
    case 'draw-redraw': {
      const gameId = ui.gameSel === 'random' ? null : Number(ui.gameSel);
      return void (await run('draw.redraw', { gameId }, 'Nueva actividad preparada en privado.'));
    }
    case 'draw-undo-close': return void (await run('draw.undoClose', {}, 'Cierre deshecho; la actividad está lista para corregirse.'));
    case 'win-team': return void (await run('draw.winner', { type: 'team', team: Number(b.dataset.team) }, 'Ganador registrado.'));
    case 'win-player': return void (await run('draw.winner', { type: 'player', participantId: id }, 'Ganador registrado.'));
    case 'pts': return void (await run('points.adjust', { id, delta: Number(b.dataset.d), note: 'Ajuste rápido' }));
    case 'points-adjust': {
      const row = b.closest('.history-row');
      return void (await run('points.adjust', {
        id,
        delta: Number($('[data-adjust-delta]', row).value),
        note: $('[data-adjust-note]', row).value,
      }, 'Ajuste manual guardado.'));
    }
    case 'music': return void (await run('settings.set', { music: !state.settings.music }, state.settings.music ? 'Música en silencio en la sala.' : 'Música permitida en la sala.'));
    case 'noel': return void (await run('settings.set', { noel: !state.settings.noel }, state.settings.noel ? 'Navidad apagada.' : 'Navidad activada.'));
    case 'surprises': return void (await run('settings.set', { surprises: !state.settings.surprises }, state.settings.surprises ? 'Sorpresas apagadas.' : 'Sorpresas activadas.'));
    case 'theme': return void (await run('settings.set', { theme: b.dataset.theme }, `Color de la pantalla: ${b.textContent.toLowerCase()}.`));
    case 'sfx': return void (await run('settings.set', { sfx: !state.settings.sfx }, state.settings.sfx ? 'Efectos en silencio en la sala.' : 'Efectos permitidos en la sala.'));
    case 'undo': return void (await run('points.undo', {}, 'Movimiento deshecho.'));
    case 'reset-points': return void (await run('leaderboard.reset', {}, 'Puntajes reiniciados.'));
    case 'reset-played': return void (await run('participants.resetPlayed', {}, 'Participantes marcados como no jugados.'));
    case 'reset-games': return void (await run('games.resetPlayed', {}, 'Juegos marcados como no jugados.'));
    case 'prize-select': return void (await run('prizes.select', { id }, 'Categoría en pantalla.'));
    case 'prize-reveal': return void (await run('prizes.reveal', { id, revealed: b.dataset.revealed === '1' }, b.dataset.revealed === '1' ? 'Redoble iniciado.' : 'Versus en pantalla.'));
    case 'trivia-next': return void (await run('trivia.start', {}, 'Pregunta lanzada en la sala.'));
    case 'trivia-start': return void (await run('trivia.start', { index: Number(b.dataset.index) }, 'Pregunta lanzada en la sala.'));
    case 'trivia-reveal': return void (await run('trivia.reveal', {}, 'Respuesta revelada y puntos acreditados.'));
    case 'trivia-podium': return void (await run('trivia.podium', {}, 'Ranking de Trivia en pantalla.'));
    case 'trivia-idle': return void (await run('trivia.idle', {}, 'Trivia en pantalla de espera.'));
    case 'trivia-reset': return void (await run('trivia.reset', {}, 'Sesión de Trivia reiniciada.'));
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

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('[data-seek]')) {
    e.preventDefault();
    seekSong();
  }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.matches('[data-volume]')) {
    ui.holdUntil = Date.now() + 1200;
    paintMeter(t.parentElement, Number(t.value) / 100);
    $('[data-vol-text]').textContent = percent(Number(t.value) / 100);
    sendVolume(Number(t.value) / 100);
    return;
  }
  if (t.matches('[data-seek-range]')) {
    ui.scrubbing = true;
    ui.holdUntil = Date.now() + 1200;
    const length = Number(t.max);
    paintMeter(t.parentElement, length ? Number(t.value) / length : 0);
    $('[data-seek-time]').textContent = `${formatTime(Number(t.value))} / ${formatTime(length)}`;
    return;
  }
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

// Soltar la barra de tiempo (aunque no haya cambiado de lugar) devuelve el panel a su ritmo normal.
document.addEventListener('pointerup', () => setTimeout(() => { ui.scrubbing = false; }, 80));
document.addEventListener('focusout', (e) => {
  if (e.target.matches?.('[data-seek-range]')) ui.scrubbing = false;
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches('[data-volume]')) {
    sendVolume(Number(t.value) / 100, true);
    return;
  }
  if (t.matches('[data-seek-range]')) {
    const seconds = Number(t.value);
    ui.holdUntil = Date.now() + 1200;
    run('song.seek', { seconds }, `Canción en ${formatTime(seconds)}.`).finally(() => { ui.scrubbing = false; });
    return;
  }
  if (t.matches('[data-photo]')) {
    uploadPrizePhoto(t);
    return;
  }
  if (t.matches('[data-song-upload]')) {
    uploadSongs(t);
    return;
  }
  if (t.matches('[data-pick="game"]')) {
    ui.gameSel = t.value;
    renderPanel();
  }
  else if (t.matches('[data-pick="duel"]')) ui.duelSel = t.value;
  else if (t.matches('[data-pick="fightStyle"]')) ui.fightSel = t.value;
  else if (t.matches('[data-trivia-duration]')) run('trivia.config', { durationSec: t.value === 'auto' ? 'auto' : Number(t.value) }, t.value === 'auto' ? 'Tiempo según dificultad: 20s / 30s / 40s.' : `Tiempo fijo por pregunta: ${t.value}s.`);
  else if (t.matches('[data-trivia-course]')) {
    ui.triviaCourse = t.value;
    renderPanel();
  }
  else if (t.matches('[data-top]')) run('leaderboard.set', { top: Number(t.value) }, 'Posiciones en pantalla actualizadas.');
  else if (t.matches('[data-night]')) run('settings.set', { [t.dataset.night]: t.value }, 'Horas de la noche guardadas.').then((ok) => ok || renderRemote());
  else if (t.matches('[data-setting]')) run('settings.set', { [t.dataset.setting]: t.checked });
  else if (t.matches('[data-present]')) run('participants.present', { id: Number(t.dataset.present), present: t.checked });
  else if (t.matches('[data-mode-select]')) t.closest('.erow').dataset.mode = t.value;
  else if (t.matches('[data-icon-select]')) {
    const row = t.closest('.erow');
    const preview = $('[data-icon-preview]', row);
    const type = $('[name="type"]', row)?.value;
    if (preview) mount(preview, activityIcon(t.value, type));
  }
  else if (t.matches('[data-format-select]')) {
    t.closest('.erow').dataset.format = t.value;
    t.closest('.prepare-options')?.setAttribute('data-format', t.value);
  } else if (t.matches('[data-prepare="format"]')) t.closest('.prepare-options').dataset.format = t.value;
  else if (t.matches('[data-prepare="mode"]')) t.closest('.prepare-options').dataset.mode = t.value;
});

// Las teclas numéricas cambian la escena si no se está escribiendo.
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, [contenteditable]')) return;
  const n = Number(e.key);
  if (n >= 1 && n <= SCENES.length) {
    const s = SCENES[n - 1];
    requestScene(s);
  }
});

window.addEventListener('hashchange', () => {
  const t = location.hash.slice(1);
  if (t !== ui.tab) selectTab(t);
});
