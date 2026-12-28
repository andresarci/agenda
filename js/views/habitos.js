// Vista "Hábitos": gestión, cuadrícula semanal, estadísticas y racha.
import * as store from '../store.js';
import { iso, esc, addDays, weekDays, fmt, DOW, openModal, modalActions } from '../utils.js';
import { barChart } from '../charts.js';
import { empty } from './common.js';

export const habitsState = { week: 0 };
const shownWeek = () => weekDays(addDays(iso(), habitsState.week * 7));

/** Hábitos que ya existían en una fecha (o que tienen registro ese día). */
const activeOn = (date) => store.habits().filter((h) => !h.created || h.created <= date || store.isChecked(h.id, date));
const dayRate = (date) => {
  const list = activeOn(date);
  return list.length ? Math.round(list.filter((h) => store.isChecked(h.id, date)).length / list.length * 100) : 0;
};

/** Días seguidos cumpliendo TODOS los hábitos. Hoy incompleto no rompe la racha todavía. */
export function currentStreak() {
  const complete = (d) => { const l = activeOn(d); return l.length > 0 && l.every((h) => store.isChecked(h.id, d)); };
  let d = complete(iso()) ? iso() : addDays(iso(), -1);
  let n = 0;
  while (complete(d)) { n++; d = addDays(d, -1); }
  return n;
}
function habitStreak(id) {
  let d = store.isChecked(id, iso()) ? iso() : addDays(iso(), -1);
  let n = 0;
  while (store.isChecked(id, d)) { n++; d = addDays(d, -1); }
  return n;
}

export function renderHabitos(ctx) {
  const list = store.habits();
  const days = shownWeek();
  const stats = list.map((h) => {
    const count = days.filter((d) => store.isChecked(h.id, d)).length;
    const goal = Math.min(7, Math.max(1, Number(h.goal) || 7));
    return { h, count, goal, pct: Math.min(100, Math.round(count / goal * 100)) };
  });
  const average = stats.length ? Math.round(stats.reduce((s, x) => s + x.pct, 0) / stats.length) : 0;
  const streak = currentStreak();

  return `
  <section class="card lg:col-span-2">
    <div class="flex items-center justify-between gap-2">
      <h1 class="text-2xl font-semibold">Hábitos</h1>
      <button class="btn-primary" data-action="new-habit">＋ Hábito</button>
    </div>
    <div class="grid grid-cols-2 gap-3 mt-3">
      <div class="stat py-4"><b class="!text-5xl">🔥 ${streak}</b><span>racha: ${streak === 1 ? 'día seguido' : 'días seguidos'} al 100%</span></div>
      <div class="stat py-4"><b class="!text-5xl">${average}%</b><span>cumplimiento de la semana</span></div>
    </div>
    <div class="flex items-center justify-between mt-4 mb-2">
      <button class="icon-btn" data-action="habit-week" data-dir="-1" aria-label="Semana anterior">‹</button>
      <span class="font-medium">${fmt(days[0], { day: 'numeric', month: 'short' })} – ${fmt(days[6], { day: 'numeric', month: 'short' })}</span>
      <button class="icon-btn" data-action="habit-week" data-dir="1" aria-label="Semana siguiente" ${habitsState.week >= 0 ? 'disabled' : ''}>›</button>
    </div>
    <div class="space-y-3">
      ${stats.map(({ h, count, goal, pct }) => `
      <div class="row block">
        <div class="flex items-center gap-2">
          <span class="text-xl">${esc(h.icon)}</span>
          <div class="flex-1 min-w-0"><div class="font-medium break-words">${esc(h.name)}</div>
            <div class="text-xs muted">${count}/${goal} esta semana · racha ${habitStreak(h.id)}</div></div>
          <b class="tabular-nums text-lg">${pct}%</b>
          <button class="icon-btn" data-action="edit-habit" data-id="${esc(h.id)}" aria-label="Editar ${esc(h.name)}">✎</button>
          <button class="icon-btn" data-action="delete-habit" data-id="${esc(h.id)}" aria-label="Eliminar ${esc(h.name)}">🗑</button>
        </div>
        <div class="grid grid-cols-7 gap-1.5 mt-2">
          ${days.map((d, i) => {
    const on = store.isChecked(h.id, d);
    return `<button class="day-check ${on ? 'on' : ''} ${d === iso() ? 'today' : ''}" data-action="toggle-habit" data-id="${esc(h.id)}" data-date="${d}" ${d > iso() ? 'disabled' : ''} role="checkbox" aria-checked="${on}" aria-label="${esc(h.name)}, ${fmt(d, { weekday: 'long', day: 'numeric' })}">${on ? '✓' : DOW[i]}</button>`;
  }).join('')}
        </div>
        <div class="h-1.5 rounded-full bg-white/10 mt-2 overflow-hidden"><div class="h-full bg-blue-300" style="width:${pct}%"></div></div>
      </div>`).join('') || empty('Todavía no tienes hábitos.')}
    </div>
  </section>
  <section class="card lg:col-span-2">
    <h2 class="h2 mb-2">Rendimiento diario</h2>
    <div class="h-48"><canvas id="habit-chart" aria-label="Porcentaje de hábitos cumplidos por día"></canvas></div>
  </section>`;
}

export function drawHabitCharts() {
  barChart('habit-chart', DOW, shownWeek().map(dayRate), { max: 100, suffix: '%' });
}

export function editHabit(id) {
  const h = id ? store.get('habits', id) : null;
  const icons = ['💧', '📚', '🏋️', '🧘', '🏃', '😴', '🥗', '✍️', '🙏', '💊', '🧹', '💻'];
  const form = openModal(h ? 'Editar hábito' : 'Nuevo hábito', `
    <label class="field">Nombre *<input class="input" name="name" required maxlength="60" value="${esc(h?.name)}"></label>
    <label class="field">Ícono o emoji<input class="input" name="icon" maxlength="8" value="${esc(h?.icon || '✅')}"></label>
    <div class="flex flex-wrap gap-1.5">${icons.map((i) => `<button type="button" class="chip text-lg" data-emoji="${i}">${i}</button>`).join('')}</div>
    <label class="field">Meta semanal (días, opcional)<input class="input" type="number" name="goal" min="1" max="7" value="${esc(h?.goal ?? '')}" placeholder="7"></label>
    ${modalActions(h ? 'Listo' : 'Crear')}`,
  (f) => {
    if (!f.name.trim()) return false;
    store.upsert('habits', {
      id: h?.id, name: f.name.trim(), icon: f.icon || '✅', goal: f.goal ? +f.goal : 7,
      created: h?.created || iso(), order: h?.order ?? Date.now(),
    });
  });
  form.querySelectorAll('[data-emoji]').forEach((b) => (b.onclick = () => (form.icon.value = b.dataset.emoji)));
}

export function deleteHabit(id) {
  const h = store.get('habits', id);
  if (h && confirm(`¿Eliminar el hábito "${h.name}"?`)) store.remove('habits', id);
}
