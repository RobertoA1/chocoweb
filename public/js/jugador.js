import { $, html, mount } from './dom.js';
import { createNoel } from './noel.js';
import { paletteAt, nightProgress, minuteOfDay } from './palette.js';

const betsPage = location.pathname === '/jugador/apuestas';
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
let pending = false;
let retryIn = 2500;
let lastRender = '';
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
    const stake = $('[name="stake"]', markets);
    if (stake) stake.max = Math.max(0, state.points);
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

async function refresh() {
  if (pending) return;
  try {
    const params = new URLSearchParams(betsPage ? { vista: 'apuestas' } : {});
    if (version !== null) params.set('version', version);
    const response = await fetch('/jugador/estado?' + params);
    if (pending) return;
    if (!response.ok) throw new Error('No se pudo consultar el perfil.');
    retryIn = 2500;
    if (response.status === 204) {
      const now = Number(response.headers.get('X-Chocoweb-Time'));
      if (lastLook && now > 0) theme({ ...lastLook, now });
      if (status.dataset.network) { delete status.dataset.network; say(); }
      return;
    }
    const data = await response.json();
    if (data.unavailable) retryIn = 12000;
    version = response.headers.get('X-Chocoweb-Version');
    theme(data.look);
    $('#login').hidden = data.authenticated;
    $('#logout').hidden = !data.authenticated;
    const ready = data.authenticated && !data.unlisted;
    const first = $('#balance').hidden;
    $('#balance').hidden = !ready;
    $('#player-nav').hidden = !ready;
    if (!data.authenticated) {
      markets.replaceChildren();
      lastRender = '';
      say(errors[errorCode] ?? (data.google ? '' : errors.config), Boolean(errors[errorCode] || !data.google));
    } else if (ready) {
      $('#points').textContent = data.points.toLocaleString('es-PE');
      if (data.name) $('#player-name').textContent = data.name;
      $('#open-bets').hidden = betsPage;
      $('#back-balance').hidden = !betsPage;
      if (betsPage) render(data);
      if (first || status.dataset.network) say();
    } else if (data.unlisted) {
      markets.replaceChildren();
      lastRender = '';
      say(`${data.email} no está en la lista de participantes. Avisa a quien organiza el evento para que te agregue.`, true);
    } else if (status.textContent === 'Consultando tu perfil…' || status.dataset.network) say();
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

async function poll() {
  await refresh();
  setTimeout(poll, retryIn);
}
poll();
