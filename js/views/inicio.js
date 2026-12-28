// Vista "Inicio": saludo, clima, outfit, hábitos de hoy y tareas de la semana.
import * as store from '../store.js';
import { iso, esc, weekDays, fmt, cap } from '../utils.js';
import { getWeather, describe, toUnit, weatherError } from '../weather.js';
import { suggestOutfits } from '../outfit.js';
import { ring } from '../charts.js';
import { renderHealth } from './salud.js';
import { eventRow, habitRow, sortEvents, empty } from './common.js';

export const greeting = (h = new Date().getHours()) => (h >= 5 && h < 12 ? 'Buenos días' : h >= 12 && h < 19 ? 'Buenas tardes' : 'Buenas noches');

function weatherWidget() {
  const w = getWeather();
  if (w) {
    const d = describe(w.code);
    return `<div class="text-right ml-auto">
      <div class="text-4xl font-light tabular-nums">${d.icon} ${toUnit(w.temp)}°</div>
      <div class="text-sm muted">${d.text}${store.prefs.city ? ' · ' + esc(store.prefs.city) : ''}</div>
      <div class="text-xs muted">↑${toUnit(w.max)}° ↓${toUnit(w.min)}° · lluvia ${w.rain}%</div>
    </div>`;
  }
  const configured = (store.prefs.useLocation || store.prefs.city) && store.prefs.coords;
  if (configured) return `<div class="text-right text-sm muted">🌤️ ${weatherError() || 'Cargando clima…'}</div>`;
  return `<button class="btn text-sm" data-action="enable-location">📍 Activar clima</button>`;
}

export function renderInicio(ctx) {
  const today = iso();
  const list = store.habits();
  const done = list.filter((h) => store.isChecked(h.id, today)).length;
  const outfit = suggestOutfits();
  const first = outfit.options[0];
  const days = weekDays();
  const events = store.all('events').filter((e) => days.includes(e.date)).sort(sortEvents);
  const undated = store.all('events').filter((e) => !e.date && !e.done).sort(sortEvents);

  return `
  <header class="card flex flex-wrap items-end justify-between gap-4 lg:col-span-2">
    <div>
      <p class="muted">${cap(fmt(today, { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
      <h1 class="text-3xl sm:text-4xl font-semibold tracking-tight" id="greeting">${greeting()}</h1>
      <p class="text-6xl font-extralight tabular-nums mt-1" id="clock"></p>
    </div>
    ${weatherWidget()}
  </header>

  ${renderHealth()}

  <div class="space-y-4">
    <section class="card">
      <div class="flex items-center justify-between mb-2">
        <h2 class="h2">Ropa del día</h2>
        <button class="chip" data-action="go" data-view="personal">Ver armario</button>
      </div>
      <p class="text-sm muted mb-2">Ocasión: <b class="text-white">${cap(outfit.occasion)}</b></p>
      ${first ? `<p class="font-medium">${first.pieces.map((p) => esc(p.name)).join(' + ')}</p>` : empty('No hay prendas para este clima. Añade algunas en Personal.')}
      <p class="text-xs muted mt-2">${outfit.tips.join(' · ')} ${first?.sample ? '<span class="sample">MUESTRA</span>' : ''}</p>
    </section>

    <section class="card">
      <h2 class="h2 mb-3">Hábitos de hoy</h2>
      <div class="flex justify-center mb-3">
        ${ring(list.length ? done / list.length : 0, `${list.length ? Math.round(done / list.length * 100) : 0}%`, `${done} de ${list.length}`)}
      </div>
      <ul class="space-y-2">${list.map((h) => habitRow(h, today, ctx.popped)).join('') || empty('Crea tu primer hábito en la pestaña Hábitos.')}</ul>
    </section>
  </div>

  <section class="card self-start">
    <div class="flex items-center justify-between mb-2">
      <h2 class="h2">Tu semana</h2>
      <button class="chip on" data-action="new-event">＋ Nuevo</button>
    </div>
    ${days.map((d) => {
    const items = events.filter((e) => e.date === d);
    if (!items.length) return '';
    return `<h3 class="day-label ${d === today ? 'text-blue-200' : ''}">${d === today ? 'Hoy · ' : ''}${cap(fmt(d, { weekday: 'long', day: 'numeric' }))}</h3>
        <ul class="space-y-2">${items.map((e) => eventRow(e)).join('')}</ul>`;
  }).join('')}
    ${undated.length ? `<h3 class="day-label">Sin fecha</h3><ul class="space-y-2">${undated.map((e) => eventRow(e)).join('')}</ul>` : ''}
    ${!events.length && !undated.length ? empty('Nada pendiente esta semana ✨') : ''}
  </section>`;
}
