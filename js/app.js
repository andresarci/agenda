// Punto de entrada: navegación, renderizado y acciones.
import * as store from './store.js';
import { $, iso } from './utils.js';
import { initSync, onStatus, syncNow, status } from './sync.js';
import { onWeather, refreshWeather, enableLocation } from './weather.js';
import { applyBackground } from './background.js';
import { destroyCharts } from './charts.js';
import { toast } from './utils.js';
import { renderInicio, greeting } from './views/inicio.js';
import { renderAgenda, agendaState, shiftCursor, editEvent, deleteEvent } from './views/agenda.js';
import * as personal from './views/personal.js';
import { healthState, drawHealthChart } from './views/salud.js';
import { renderHabitos, drawHabitCharts, habitsState, editHabit, deleteHabit } from './views/habitos.js';
import { openSettings } from './views/ajustes.js';

const VIEWS = {
  inicio: { render: renderInicio, after: drawHealthChart },
  agenda: { render: renderAgenda },
  personal: { render: personal.renderPersonal, after: personal.drawPersonalCharts },
  habitos: { render: renderHabitos, after: drawHabitCharts },
};
const ctx = { popped: null };
let view = 'inicio';
let renderedDay = iso();

/** Cada vista se dibuja desde el almacén, así todas reflejan los cambios al instante. */
function render() {
  const root = $('#view');
  const open = [...root.querySelectorAll('details[open]')].map((d) => d.dataset.key);
  destroyCharts();
  root.innerHTML = VIEWS[view].render(ctx);
  open.forEach((k) => root.querySelector(`details[data-key="${k}"]`)?.setAttribute('open', ''));
  VIEWS[view].after?.();
  document.querySelectorAll('[data-nav]').forEach((b) => {
    b.classList.toggle('on', b.dataset.nav === view);
    b.setAttribute('aria-current', b.dataset.nav === view ? 'page' : 'false');
  });
  tick();
  ctx.popped = null;
}

function go(name) {
  view = VIEWS[name] ? name : 'inicio';
  if (location.hash !== `#${view}`) history.replaceState(null, '', `#${view}`);
  render();
  window.scrollTo(0, 0);
}

function tick() {
  const clock = $('#clock');
  if (clock) {
    clock.textContent = new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    $('#greeting').textContent = greeting();
  }
}

const ACTIONS = {
  go: (d) => go(d.view),
  'toggle-habit': (d) => { ctx.popped = d.id; store.toggleHabit(d.id, d.date); },
  'toggle-event': (d) => { const e = store.get('events', d.id); if (e) store.upsert('events', { id: e.id, done: !e.done }); },
  'new-event': () => editEvent(null, view === 'agenda' ? agendaState.cursor : iso()),
  'edit-event': (d) => editEvent(d.id),
  'delete-event': (d) => deleteEvent(d.id),
  'agenda-mode': (d) => { agendaState.mode = d.mode; render(); },
  'agenda-filter': (d) => { agendaState.filter = d.filter; render(); },
  'agenda-shift': (d) => { shiftCursor(+d.dir); render(); },
  'agenda-today': () => { agendaState.cursor = iso(); render(); },
  'pick-day': (d) => { agendaState.cursor = d.date; render(); },
  'health-metric': (d) => { healthState.metric = d.metric; render(); },
  'gym-metric': (d) => { personal.personalState.gymMetric = d.metric; render(); },
  'add-workout': () => personal.addWorkout(),
  'delete-workout': (d) => { if (confirm('¿Eliminar este entrenamiento?')) store.remove('workouts', d.id); },
  import: (d) => personal.importFile(d.kind),
  'add-kcal': (d) => personal.addCalories(+d.n),
  'edit-kcal': () => personal.editCalories(),
  'edit-garment': (d) => personal.editGarment(d.id),
  'edit-outfit': (d) => personal.editOutfit(d.id),
  'new-habit': () => editHabit(),
  'edit-habit': (d) => editHabit(d.id),
  'delete-habit': (d) => deleteHabit(d.id),
  'habit-week': (d) => { habitsState.week = Math.min(0, habitsState.week + +d.dir); render(); },
  'enable-location': () => enableLocation().catch((e) => toast(`${e.message} También puedes elegir una ciudad en Configuración.`)),
};

document.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-nav]');
  if (nav) return go(nav.dataset.nav);
  const el = e.target.closest('[data-action]');
  if (el) ACTIONS[el.dataset.action]?.(el.dataset, el);
});
$('#settings-btn').onclick = openSettings;
$('#sync-btn').onclick = () => (store.prefs.scriptUrl ? syncNow() : openSettings());

const SYNC_LABEL = { local: 'Solo local', syncing: 'Sincronizando…', ok: 'Sincronizado', offline: 'Sin conexión', error: 'Error al sincronizar' };
onStatus(() => {
  $('#sync-label').textContent = SYNC_LABEL[status.state];
  $('#sync-btn').dataset.state = status.state;
  $('#sync-btn').title = status.message;
});

store.subscribe(render);
onWeather(render);
window.addEventListener('hashchange', () => go(location.hash.slice(1)));
setInterval(() => {
  if (iso() !== renderedDay) { renderedDay = iso(); render(); } // cambio de día
  tick();
}, 1000);
setInterval(() => refreshWeather(), 15 * 60e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshWeather(); render(); } });

applyBackground();
go(location.hash.slice(1));
initSync();
refreshWeather();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW no registrado', e));
