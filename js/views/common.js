// Componentes compartidos entre vistas.
import * as store from '../store.js';
import { esc, CATEGORIES, fmt } from '../utils.js';

export function eventRow(e, { showDate = false, actions = false } = {}) {
  const cat = CATEGORIES[e.category] || CATEGORIES.Personal;
  const when = [showDate && e.date ? fmt(e.date, { weekday: 'short', day: 'numeric', month: 'short' }) : '',
    e.time || (e.date ? 'Todo el día' : 'Sin fecha')].filter(Boolean).join(' · ');
  return `
  <li class="row ${e.done ? 'is-done' : ''}" style="border-left:4px solid ${cat.color}">
    <button class="check ${e.done ? 'on' : ''}" data-action="toggle-event" data-id="${esc(e.id)}" role="checkbox" aria-checked="${!!e.done}" aria-label="Completar ${esc(e.title)}">✓</button>
    <button class="flex-1 min-w-0 text-left" data-action="edit-event" data-id="${esc(e.id)}">
      <span class="title block font-medium break-words">${esc(e.title)}</span>
      ${actions && e.description ? `<span class="block text-sm muted break-words">${esc(e.description)}</span>` : ''}
      <span class="flex flex-wrap items-center gap-1.5 mt-1 text-xs muted">
        <span class="badge" style="background:${cat.color}">${esc(e.category)} · ${esc(e.sub)}</span>${esc(when)}
      </span>
    </button>
    ${actions ? `<button class="icon-btn" data-action="delete-event" data-id="${esc(e.id)}" aria-label="Eliminar">🗑</button>` : ''}
  </li>`;
}

export const sortEvents = (a, b) =>
  (a.date || '9999').localeCompare(b.date || '9999') || (a.time || '').localeCompare(b.time || '') || a.title.localeCompare(b.title);

export function habitRow(h, date, popped) {
  const on = store.isChecked(h.id, date);
  return `
  <li><button class="row w-full text-left ${on ? 'is-done' : ''}" data-action="toggle-habit" data-id="${esc(h.id)}" data-date="${date}" role="checkbox" aria-checked="${on}">
    <span class="text-xl w-7 text-center">${esc(h.icon)}</span>
    <span class="title flex-1 font-medium">${esc(h.name)}</span>
    <span class="check ${on ? 'on' : ''} ${popped === h.id ? 'pop' : ''}">✓</span>
  </button></li>`;
}

export const empty = (text) => `<p class="muted text-sm py-3 text-center">${text}</p>`;
