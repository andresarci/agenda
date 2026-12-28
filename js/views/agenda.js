// Vista "Agenda": calendario diario / semanal / mensual con filtros y editor de eventos.
import * as store from '../store.js';
import { iso, esc, addDays, fromIso, weekDays, weekStart, fmt, cap, DOW, CATEGORIES, openModal, modalActions, toast } from '../utils.js';
import { eventRow, sortEvents, empty } from './common.js';

export const agendaState = { mode: 'semana', cursor: iso(), filter: 'Todas' };

export function shiftCursor(dir) {
  const { mode, cursor } = agendaState;
  if (mode === 'mes') {
    const d = fromIso(cursor);
    agendaState.cursor = iso(new Date(d.getFullYear(), d.getMonth() + dir, 1));
  } else agendaState.cursor = addDays(cursor, dir * (mode === 'semana' ? 7 : 1));
}

function visible() {
  return store.all('events')
    .filter((e) => agendaState.filter === 'Todas' || e.category === agendaState.filter)
    .sort(sortEvents);
}

function dayList(date, events) {
  const items = events.filter((e) => e.date === date);
  return items.length ? `<ul class="space-y-2">${items.map((e) => eventRow(e, { actions: true })).join('')}</ul>` : empty('Sin eventos');
}

function monthGrid(events) {
  const c = fromIso(agendaState.cursor);
  const first = iso(new Date(c.getFullYear(), c.getMonth(), 1));
  const start = weekStart(first);
  const daysInMonth = new Date(c.getFullYear(), c.getMonth() + 1, 0).getDate();
  const cells = Math.ceil(((fromIso(first).getDay() + 6) % 7 + daysInMonth) / 7) * 7;
  return `<div class="grid grid-cols-7 gap-1 text-center text-xs muted mb-1">${DOW.map((d) => `<div>${d}</div>`).join('')}</div>
  <div class="grid grid-cols-7 gap-1">${Array.from({ length: cells }, (_, i) => {
    const d = addDays(start, i);
    const items = events.filter((e) => e.date === d);
    const out = fromIso(d).getMonth() !== c.getMonth();
    return `<button class="month-cell ${out ? 'opacity-40' : ''} ${d === agendaState.cursor ? 'selected' : ''}" data-action="pick-day" data-date="${d}" aria-label="${fmt(d, { day: 'numeric', month: 'long' })}, ${items.length} eventos">
        <span class="${d === iso() ? 'today-dot' : ''}">${fromIso(d).getDate()}</span>
        <span class="hidden sm:block w-full">${items.slice(0, 2).map((e) => `<span class="month-ev ${e.done ? 'line-through opacity-60' : ''}" style="background:${CATEGORIES[e.category]?.color}">${esc(e.title)}</span>`).join('')}${items.length > 2 ? `<span class="muted">+${items.length - 2}</span>` : ''}</span>
        <span class="flex sm:hidden gap-0.5 justify-center">${items.slice(0, 3).map((e) => `<i class="dot" style="background:${CATEGORIES[e.category]?.color}"></i>`).join('')}</span>
      </button>`;
  }).join('')}</div>`;
}

export function renderAgenda() {
  const { mode, cursor, filter } = agendaState;
  const events = visible();
  const week = weekDays(cursor);
  const range = mode === 'dia' ? cap(fmt(cursor, { weekday: 'long', day: 'numeric', month: 'long' }))
    : mode === 'semana' ? `${fmt(week[0], { day: 'numeric', month: 'short' })} – ${fmt(week[6], { day: 'numeric', month: 'short', year: 'numeric' })}`
      : cap(fmt(cursor, { month: 'long', year: 'numeric' }));

  let body;
  if (mode === 'dia') body = dayList(cursor, events);
  else if (mode === 'semana') {
    body = week.map((d) => `<h3 class="day-label ${d === iso() ? 'text-blue-200' : ''}">${cap(fmt(d, { weekday: 'long', day: 'numeric' }))}</h3>${dayList(d, events)}`).join('');
  } else {
    body = `${monthGrid(events)}<h3 class="day-label mt-4">${cap(fmt(cursor, { weekday: 'long', day: 'numeric', month: 'long' }))}</h3>${dayList(cursor, events)}`;
  }
  const undated = events.filter((e) => !e.date);

  return `
  <section class="card lg:col-span-2">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Agenda</h1>
      <button class="btn-primary" data-action="new-event">＋ Evento</button>
    </div>
    <div class="segmented mt-3">${[['dia', 'Diario'], ['semana', 'Semanal'], ['mes', 'Mensual']].map(([k, l]) => `<button class="${mode === k ? 'on' : ''}" data-action="agenda-mode" data-mode="${k}">${l}</button>`).join('')}</div>
    <div class="flex flex-wrap gap-2 mt-3">${['Todas', ...Object.keys(CATEGORIES)].map((c) => `<button class="chip ${filter === c ? 'on' : ''}" data-action="agenda-filter" data-filter="${c}">${CATEGORIES[c] ? `<i class="dot" style="background:${CATEGORIES[c].color}"></i>` : ''}${c}</button>`).join('')}</div>
    <div class="flex items-center justify-between gap-2 mt-4 mb-3">
      <button class="icon-btn" data-action="agenda-shift" data-dir="-1" aria-label="Anterior">‹</button>
      <div class="text-center"><div class="font-medium">${range}</div><button class="text-xs text-blue-200" data-action="agenda-today">Ir a hoy</button></div>
      <button class="icon-btn" data-action="agenda-shift" data-dir="1" aria-label="Siguiente">›</button>
    </div>
    ${body}
    ${undated.length ? `<h3 class="day-label mt-4">Sin fecha</h3><ul class="space-y-2">${undated.map((e) => eventRow(e, { actions: true })).join('')}</ul>` : ''}
  </section>`;
}

export function deleteEvent(id) {
  const e = store.get('events', id);
  if (e && confirm(`¿Eliminar "${e.title}"?`)) { store.remove('events', id); return true; }
  return false;
}

export function editEvent(id, defaultDate) {
  const e = id ? store.get('events', id) : null;
  if (id && !e) return;
  const v = e || {
    title: '', description: '', date: defaultDate || iso(), time: '',
    category: CATEGORIES[agendaState.filter] ? agendaState.filter : 'Personal', sub: '',
  };
  const subOptions = (cat, sel) => CATEGORIES[cat].subs.map((s) => `<option ${s === sel ? 'selected' : ''}>${s}</option>`).join('');
  const form = openModal(e ? 'Editar evento' : 'Nuevo evento', `
    <label class="field">Título *<input class="input" name="title" required maxlength="120" value="${esc(v.title)}"></label>
    <label class="field">Descripción<textarea class="input" name="description" rows="2" maxlength="1000">${esc(v.description)}</textarea></label>
    <div class="grid grid-cols-2 gap-2">
      <label class="field">Fecha<input class="input" type="date" name="date" value="${esc(v.date)}"></label>
      <label class="field">Hora<input class="input" type="time" name="time" value="${esc(v.time)}"></label>
    </div>
    <div class="grid grid-cols-2 gap-2">
      <label class="field">Categoría<select class="input" name="category">${Object.keys(CATEGORIES).map((c) => `<option ${c === v.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="field">Subcategoría<select class="input" name="sub">${subOptions(v.category, v.sub || CATEGORIES[v.category].subs.at(e ? 0 : -1))}</select></label>
    </div>
    ${e ? '<button type="button" class="btn-danger w-full" id="del-event">Eliminar evento</button>' : ''}
    ${modalActions(e ? 'Listo' : 'Crear')}`,
  (f) => {
    if (!f.title.trim()) { toast('El título es obligatorio'); return false; }
    store.upsert('events', { ...f, title: f.title.trim(), id: e?.id, done: e?.done || false });
  });
  form.category.onchange = () => { form.sub.innerHTML = subOptions(form.category.value, CATEGORIES[form.category.value].subs.at(-1)); };
  form.querySelector('#del-event')?.addEventListener('click', () => { if (deleteEvent(e.id)) form.closest('dialog').close(); });
}
