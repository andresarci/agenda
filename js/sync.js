// Sincronización con Google Sheets a través de una Web App de Apps Script.
// - Al abrir: envía lo pendiente y recibe todos los datos.
// - Tras cada cambio: espera 800 ms (debounce) y envía en segundo plano.
// - Sin conexión: queda pendingSync = true y se reintenta al volver internet.
import * as store from './store.js';

const DEBOUNCE = 800;
let timer, retryTimer, running = false, again = false, failures = 0;

export const status = { state: 'local', message: '', last: Number(localStorage.getItem('vida.lastSync')) || 0 };
const listeners = new Set();
export const onStatus = (fn) => listeners.add(fn);
function setStatus(state, message = '') {
  status.state = state;
  status.message = message;
  localStorage.setItem('vida.pendingSync', String(store.pendingCount() > 0));
  listeners.forEach((fn) => fn(status));
}

/** Petición a Apps Script. Se envía como text/plain para evitar el "preflight" CORS. */
export async function callScript(action, payload = {}) {
  const { scriptUrl, token } = store.prefs;
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 45000);
  try {
    const res = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token, ...payload }),
      redirect: 'follow',
      signal: ctrl.signal,
    });
    let json;
    try { json = await res.json(); }
    catch { throw new Error('Respuesta no válida. Revisa la URL (/exec) y que el acceso sea "Cualquier persona".'); }
    if (!json.ok) throw new Error(json.error || 'Error en Apps Script');
    return json;
  } finally {
    clearTimeout(timeout);
  }
}

export async function syncNow() {
  clearTimeout(timer);
  clearTimeout(retryTimer);
  if (!store.prefs.scriptUrl) return setStatus('local');
  if (!navigator.onLine) return setStatus('offline');
  if (running) { again = true; return; }
  running = true;
  setStatus('syncing');
  try {
    const { changes, sent } = store.pendingChanges();
    const res = await callScript('sync', { changes });
    store.acknowledge(sent);
    store.merge(res.data);
    failures = 0;
    status.last = Date.now();
    localStorage.setItem('vida.lastSync', status.last);
    setStatus('ok');
  } catch (err) {
    failures += 1;
    setStatus('error', err.name === 'AbortError' ? 'Tiempo de espera agotado' : err.message);
    retryTimer = setTimeout(syncNow, Math.min(300000, 5000 * 2 ** failures));
  } finally {
    running = false;
    if (again) { again = false; schedule(); }
  }
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(syncNow, DEBOUNCE);
}

export function initSync() {
  store.subscribe((origin) => {
    if (origin !== 'local') return;
    if (!navigator.onLine && store.prefs.scriptUrl) setStatus('offline');
    else schedule();
  });
  window.addEventListener('online', syncNow);
  window.addEventListener('offline', () => setStatus(store.prefs.scriptUrl ? 'offline' : 'local'));
  // En iPhone la app se "congela" en segundo plano: al volver se refresca.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncNow();
    else if (store.pendingCount()) syncNow();
  });
  syncNow();
}
