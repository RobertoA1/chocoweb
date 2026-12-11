import { connectHttp } from './http-state.js';

// Cliente WebSocket con reconexión. Sirve a /pantalla (solo lee) y a /control (lee y manda comandos).

export function connect({ role, preview = false, onState, onStatus }) {
  if (document.documentElement.dataset.transporte === 'http') return connectHttp({ role, preview, onState, onStatus });
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const url = `${proto}://${location.host}/ws?role=${role}${preview ? '&preview=1' : ''}`;
  let ws;
  let delay = 400;
  let timer;
  let offset = 0;
  let nextId = 1;
  let closed = false;
  const pending = new Map();

  const open = () => {
    onStatus?.('connecting');
    ws = new WebSocket(url);
    ws.onopen = () => {
      delay = 400;
      onStatus?.('open');
    };
    ws.onmessage = (e) => {
      let msg;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      if (msg.type === 'state') {
        offset = msg.t - Date.now();
        onState?.(msg);
      } else if (msg.type === 'ack') {
        const p = pending.get(msg.id);
        if (!p) return;
        pending.delete(msg.id);
        clearTimeout(p.timer);
        msg.ok ? p.resolve(msg.result) : p.reject(new Error(msg.error || 'No se pudo completar la acción.'));
      }
    };
    ws.onclose = () => {
      onStatus?.('closed');
      for (const p of pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error('Se perdió la conexión con el servidor.'));
      }
      pending.clear();
      if (closed) return;
      timer = setTimeout(open, delay);
      delay = Math.min(delay * 1.6, 5000);
    };
    ws.onerror = () => ws.close();
  };

  open();

  // Si la pestaña estuvo dormida, no esperar el siguiente intento.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ws.readyState > 1 && !closed) {
      clearTimeout(timer);
      open();
    }
  });

  return {
    now: () => Date.now() + offset,
    command(name, payload = {}) {
      return new Promise((resolve, reject) => {
        if (ws.readyState !== 1) return reject(new Error('Sin conexión con el servidor.'));
        const id = nextId++;
        const t = setTimeout(() => {
          pending.delete(id);
          reject(new Error('El servidor no respondió.'));
        }, 6000);
        pending.set(id, { resolve, reject, timer: t });
        ws.send(JSON.stringify({ type: 'cmd', id, name, payload }));
      });
    },
    close() {
      closed = true;
      clearTimeout(timer);
      ws.close();
    },
  };
}
