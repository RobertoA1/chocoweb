const EMPTY_PRESENCE = { screens: 0, controls: 0 };
const HEARTBEAT_MS = 10000;

export function connectHttp({ role, preview, onState, onStatus }) {
  const path = role === 'control' ? '/control/estado' : '/estado/pantalla';
  const id = !preview ? crypto.randomUUID() : null;
  let phase;
  let version = -1;
  let offset = 0;
  let timer;
  let lastBeat = 0;
  let closed = false;
  let presence = EMPTY_PRESENCE;
  let snapshot;
  let polling = false;
  let next = Promise.resolve();

  const setStatus = (status) => {
    if (phase === status) return;
    phase = status;
    onStatus?.(status);
  };

  async function refresh() {
    const beat = id && Date.now() - lastBeat >= HEARTBEAT_MS;
    const query = new URLSearchParams();
    if (version >= 0) query.set('version', String(version));
    if (preview) query.set('preview', '1');
    if (beat) query.set('cliente', id);
    const response = await fetch(path + '?' + query, { signal: AbortSignal.timeout(5500), cache: 'no-store' });
    if (closed) return;
    if (response.status === 401 && role === 'control') {
      closed = true;
      location.replace('/control');
      throw new Error('Vuelve a iniciar sesión en el control.');
    }
    if (!response.ok) throw new Error('No se pudo actualizar el estado.');
    const received = Number(response.headers.get('X-Chocoweb-Time'));
    if (received > 0) offset = received - Date.now();
    if (beat) {
      lastBeat = Date.now();
      presence = { screens: Number(response.headers.get('X-Chocoweb-Pantallas') ?? 0), controls: Number(response.headers.get('X-Chocoweb-Controles') ?? 0) };
    }
    setStatus('open');
    if (response.status !== 204) {
      const data = await response.json();
      if (closed || data.version <= version) return;
      version = data.version;
      snapshot = data;
      onState?.({ ...data, presence });
    } else if (beat && snapshot && role === 'control') {
      onState?.({ ...snapshot, presence });
    }
  }

  async function tick() {
    if (polling || closed) return;
    polling = true;
    try { await refresh(); } catch { setStatus('closed'); } finally { polling = false; }
    if (!closed) timer = setTimeout(tick, phase === 'closed' ? 1500 : document.hidden ? 1500 : preview ? 700 : 450);
  }

  function wake() {
    if (!polling && !closed && document.visibilityState === 'visible') {
      clearTimeout(timer);
      timer = setTimeout(tick, 0);
    }
  }
  document.addEventListener('visibilitychange', wake);
  setStatus('connecting');
  tick();

  return {
    now: () => Date.now() + offset,
    command(name, payload = {}) {
      const send = async () => {
        if (role !== 'control' || closed) throw new Error('Control sin sesión.');
        const result = await fetch('/control/comando', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, payload }), signal: AbortSignal.timeout(12000),
        });
        if (!result.ok) {
          const reply = await result.json().catch(() => null);
          throw new Error(reply?.error ?? 'No se pudo confirmar la acción.');
        }
        const reply = await result.json().catch(() => null);
        await refresh().catch(() => setStatus('closed'));
        return reply?.result;
      };
      const job = next.then(send);
      next = job.catch(() => {});
      return job;
    },
    close() {
      closed = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    },
  };
}
