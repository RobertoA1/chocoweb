import { $, html, mount, pad2 } from './dom.js';
import { createNoel } from './noel.js';
import { paletteAt, nightProgress, minuteOfDay } from './palette.js';
import { TRIVIA_DIFFICULTY_LABEL, TRIVIA_OPTION_LETTERS } from './trivia-data.js';

const betsPage = location.pathname === '/jugador/apuestas';
const triviaPage = location.pathname === '/jugador/trivia';
const canvas = $('#player-noel');
canvas.width = matchMedia('(max-width: 600px)').matches ? 216 : 384;
const noel = createNoel({ canvas });
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const sizeNoel = () => noel.resize(Math.max(24, Math.round(canvas.width * innerHeight / innerWidth)));
sizeNoel();
addEventListener('resize', sizeNoel);
let lastLook;
let version = null;
function theme(look) {
  if (!look) return;
  lastLook = look;
  const progress = look.theme === 'tarde' ? 0 : look.theme === 'noche' ? 1
    : nightProgress(minuteOfDay(look.now, look.tz), look.nightFrom, look.nightTo);
  const root = document.documentElement.style;
  for (const [name, value] of Object.entries(paletteAt(progress))) {
    if (look.noel) root.setProperty(name, value);
    else root.removeProperty(name);
  }
  noel.set(look.noel, { calm: reduced.matches });
}
reduced.addEventListener('change', () => theme(lastLook));

const status = $('#status');
const markets = $('#markets');
const triviaBox = $('#trivia-box');
let pending = false;
let retryIn = triviaPage ? 1200 : 2500;
let lastRender = '';
let lastTriviaRender = '';
let lastTrivia = null;
let serverOffset = 0;
const errorCode = new URLSearchParams(location.search).get('e');
const errors = {
  config: 'El acceso con Google todavía está por configurar.',
  correo: 'Inicia sesión con una cuenta institucional @unitru.edu.pe.',
  sesion: 'Google no completó el inicio de sesión. Vuelve a intentarlo.',
};
const say = (message = '', error = false) => {
  status.textContent = message;
  status.toggleAttribute('data-error', error);
};

function render(state) {
  $('#points').textContent = state.points.toLocaleString('es-PE');
  const key = JSON.stringify([state.points > 0, state.markets.map(({ id, status: phase, ticket }) => [id, phase, ticket])]);
  if (lastRender === key) {
    for (const market of state.markets) {
      const pot = markets.querySelector(`[data-total="${market.id}"]`);
      if (pot) pot.textContent = `${market.total} puntos apostados`;
    }
    for (const stake of markets.querySelectorAll('[name="stake"]')) stake.max = Math.max(0, state.points);
    return;
  }
  lastRender = key;
  const hasRound = state.markets.some((market) => market.status === 'open' || market.status === 'locked');
  mount(markets, html`${!hasRound && html`<p class="muted">Por ahora no hay apuestas abiertas.</p>`}
  ${state.markets.map((m) => {
    const open = m.status === 'open';
    const ticket = m.ticket;
    const name = ticket && m.options.find((o) => o.id === ticket.optionId)?.label;
    return html`<section class="player-section"><h2>${m.title}</h2>
      ${m.kind === 'prize' ? html`<p class="muted">Premios Sistemas</p>` : ''}
      <p class="muted" data-total="${m.id}">${m.total} puntos apostados</p>
      ${ticket ? html`<p>Apostaste ${ticket.stake} puntos a ${name}.</p>
        <p>${ticket.payout === undefined ? m.status === 'locked' ? 'Apuestas cerradas. Resultado pendiente.' : 'Apuesta registrada.'
          : m.status === 'refunded' ? `Se devolvieron ${ticket.payout} puntos.`
            : ticket.payout ? `Recibiste ${ticket.payout} puntos (${ticket.stake} de tu apuesta y ${ticket.payout - ticket.stake} del pozo).` : 'Tu opción perdió.'}</p>`
        : open && state.points > 0 ? html`<form class="player-form" data-market="${m.id}"><fieldset><legend>¿Quién gana?</legend>
          ${m.options.map((o) => html`<label><input type="radio" name="option" value="${o.id}" required>${o.label}</label>`)}</fieldset>
          <label>Puntos a apostar<input type="number" min="1" max="${state.points}" step="1" name="stake" required inputmode="numeric"></label>
          <button>Apostar puntos</button></form>` : html`<p>${open ? 'Saldo insuficiente para apostar.' : 'Apuestas cerradas.'}</p>`}
    </section>`;
  })}`);
}

function renderTrivia(state) {
  $('#points').textContent = state.points.toLocaleString('es-PE');
  const tr = state.trivia;
  lastTrivia = tr;
  if (!tr) return;
  const key = JSON.stringify([
    tr.phase,
    tr.questionIndex,
    tr.endsAt,
    tr.myAnswer,
    tr.myScore,
    tr.lastResult,
    tr.ranking,
  ]);
  if (lastTriviaRender === key) {
    updateTriviaClock();
    return;
  }
  lastTriviaRender = key;

  const q = tr.question;
  const scoreLine = tr.myScore?.answered
    ? `Tu trivia: +${tr.myScore.points} pts · ${tr.myScore.correct}/${tr.myScore.answered} aciertos${tr.myScore.rank ? ` · puesto #${tr.myScore.rank}` : ''}`
    : 'Responde rápido para sumar de 15 a 30 puntos por acierto.';

  if (tr.phase === 'idle') {
    mount(triviaBox, html`
      <section class="player-section">
        <h2>Trivia Sistemas</h2>
        <p class="muted">${scoreLine}</p>
        <p>Esperando que el operador lance la siguiente pregunta. Esta pantalla se actualiza sola.</p>
      </section>`);
    return;
  }

  if (tr.phase === 'podium') {
    mount(triviaBox, html`
      <section class="player-section">
        <h2>Ranking de Trivia</h2>
        <p class="muted">${scoreLine}</p>
        ${tr.ranking?.length ? html`
          <ol class="trivia-rank-list">
            ${tr.ranking.map((row, idx) => html`
              <li class="${idx === 0 ? 'is-first' : ''}">
                <span>#${idx + 1} ${row.name}</span>
                <strong>+${row.points} pts</strong>
              </li>`)}
          </ol>` : html`<p class="muted">Todavía no hay puntajes en esta Trivia.</p>`}
      </section>`);
    return;
  }

  if (!q) return;
  const open = tr.phase === 'question';
  const revealed = tr.phase === 'revealed';
  const my = tr.myAnswer;
  const canAnswer = open && !my;
  const leftSec = open && tr.endsAt ? Math.max(0, Math.ceil((tr.endsAt - (Date.now() + serverOffset)) / 1000)) : 0;

  let feedback = '';
  if (open && my) {
    feedback = `Elegiste ${TRIVIA_OPTION_LETTERS[my.choice]}. Esperando el cierre del tiempo…`;
  } else if (revealed) {
    const rightLetter = TRIVIA_OPTION_LETTERS[q.answer];
    if (my?.correct) feedback = `¡Correcto! Sumaste +${my.earned} puntos a tu saldo.`;
    else if (my) feedback = `Incorrecto. Elegiste ${TRIVIA_OPTION_LETTERS[my.choice]}; la respuesta era ${rightLetter}.`;
    else feedback = `Tiempo agotado. La respuesta correcta era ${rightLetter}.`;
  }

  mount(triviaBox, html`
    <section class="player-section trivia-card">
      <div class="trivia-card-head">
        <h2>Pregunta ${pad2(tr.questionIndex + 1)}/${pad2(tr.totalQuestions)}</h2>
        <span class="trivia-timer" data-player-timer>${open ? `${leftSec}s` : 'FIN'}</span>
      </div>
      <p class="muted">${q.course} · ${TRIVIA_DIFFICULTY_LABEL[q.difficulty] ?? q.difficulty}</p>
      <p class="trivia-card-prompt">${q.prompt}</p>
      <div class="trivia-choices">
        ${q.options.map((opt, idx) => {
          const isMine = my?.choice === idx;
          const isCorrect = revealed && idx === q.answer;
          const cls = [
            'trivia-choice',
            isCorrect ? 'is-correct' : '',
            isMine ? 'is-mine' : '',
          ].filter(Boolean).join(' ');
          return html`<button type="button" class="${cls}" data-choice="${idx}" ${canAnswer ? '' : 'disabled'}>
            <span class="trivia-choice-letter">${TRIVIA_OPTION_LETTERS[idx]}</span>
            <span class="trivia-choice-text">${opt}</span>
          </button>`;
        })}
      </div>
      ${feedback ? html`<p class="trivia-feedback ${revealed && my?.correct ? 'is-ok' : ''}">${feedback}</p>` : ''}
      <p class="muted">${scoreLine}</p>
    </section>`);
}

function updateTriviaClock() {
  if (!triviaPage || !lastTrivia || lastTrivia.phase !== 'question' || !lastTrivia.endsAt) return;
  const el = $('[data-player-timer]', triviaBox);
  if (!el) return;
  const left = Math.max(0, Math.ceil((lastTrivia.endsAt - (Date.now() + serverOffset)) / 1000));
  el.textContent = `${left}s`;
  el.classList.toggle('is-urgent', left <= 5 && left > 0);
}
if (triviaPage) setInterval(updateTriviaClock, 250);

async function refresh() {
  if (pending) return;
  try {
    const params = new URLSearchParams(betsPage ? { vista: 'apuestas' } : triviaPage ? { vista: 'trivia' } : {});
    if (version !== null) params.set('version', version);
    const response = await fetch('/jugador/estado?' + params);
    if (pending) return;
    if (!response.ok) throw new Error('No se pudo consultar el perfil.');
    retryIn = triviaPage ? 1200 : 2500;
    if (response.status === 204) {
      const now = Number(response.headers.get('X-Chocoweb-Time'));
      if (now > 0) serverOffset = now - Date.now();
      if (lastLook && now > 0) theme({ ...lastLook, now });
      if (status.dataset.network) { delete status.dataset.network; say(); }
      return;
    }
    const data = await response.json();
    if (data.look?.now > 0) serverOffset = data.look.now - Date.now();
    if (data.unavailable) retryIn = 12000;
    version = response.headers.get('X-Chocoweb-Version');
    theme(data.look);
    $('#login').hidden = data.authenticated;
    $('#logout').hidden = !data.authenticated;
    const ready = data.authenticated;
    const first = $('#balance').hidden;
    $('#balance').hidden = !ready;
    $('#player-nav').hidden = !ready;
    if (!data.authenticated) {
      markets.replaceChildren();
      triviaBox.replaceChildren();
      lastRender = '';
      lastTriviaRender = '';
      say(errors[errorCode] ?? (data.google ? '' : errors.config), Boolean(errors[errorCode] || !data.google));
    } else {
      $('#points').textContent = data.points.toLocaleString('es-PE');
      if (data.name) $('#player-name').textContent = data.name;
      $('#open-bets').hidden = betsPage;
      $('#open-trivia').hidden = triviaPage;
      $('#open-trivia').textContent = data.triviaPhase === 'question' ? 'Trivia en vivo (pregunta abierta)' : 'Trivia en vivo';
      $('#back-balance').hidden = !betsPage && !triviaPage;
      if (betsPage) render(data);
      if (triviaPage) renderTrivia(data);
      if (first || status.dataset.network) say();
    }
    delete status.dataset.network;
  } catch {
    retryIn = 12000;
    status.dataset.network = '1';
    say('No pudimos cargar tus datos. Volveremos a intentarlo.', true);
  }
}

markets.addEventListener('submit', async (event) => {
  const form = event.target;
  event.preventDefault();
  if (pending) return;
  const values = new FormData(form);
  pending = true;
  const button = $('button', form);
  button.disabled = true;
  try {
    const response = await fetch('/jugador/apuesta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ marketId: Number(form.dataset.market), optionId: values.get('option'), stake: Number(values.get('stake')) }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? 'No se registró la apuesta.');
    render(data);
    say('Apuesta registrada.');
  } catch (error) {
    say(error.message, true);
  } finally {
    pending = false;
    button.disabled = false;
  }
});

triviaBox.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-choice]');
  if (!button || button.disabled || pending) return;
  pending = true;
  for (const btn of triviaBox.querySelectorAll('button[data-choice]')) btn.disabled = true;
  try {
    const response = await fetch('/jugador/trivia', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ choice: Number(button.dataset.choice) }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? 'No se registró tu respuesta.');
    renderTrivia(data);
    say('Respuesta enviada.');
  } catch (error) {
    say(error.message, true);
    lastTriviaRender = '';
    refresh();
  } finally {
    pending = false;
  }
});

async function poll() {
  await refresh();
  setTimeout(poll, retryIn);
}
poll();
