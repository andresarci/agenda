// Vista "Personal": Gym (Lyfta), Nutrición (MyFitnessPal) y Ropa (ALTA).
import * as store from '../store.js';
import { iso, esc, fmt, cap, weekDays, DOW, safeUrl, openModal, modalActions, toast } from '../utils.js';
import { sampleWorkouts, Lyfta, MyFitnessPal } from '../integrations.js';
import { suggestOutfits, wardrobe, TYPES, OCCASIONS } from '../outfit.js';
import { barChart, ring } from '../charts.js';
import { empty } from './common.js';

export const personalState = { gymMetric: 'sessions' };

const workoutList = () => {
  const mine = store.all('workouts');
  return (mine.length ? mine : sampleWorkouts()).sort((a, b) => b.date.localeCompare(a.date));
};
const workoutRow = (w) => `
  <li class="row">
    <div class="flex-1 min-w-0">
      <div class="font-medium break-words">${esc(w.name)} ${w.sample ? '<span class="sample">MUESTRA</span>' : ''}</div>
      <div class="text-xs muted">${cap(fmt(w.date, { weekday: 'short', day: 'numeric', month: 'short' }))}${w.minutes ? ` · ${w.minutes} min` : ''}${w.volume ? ` · ${Number(w.volume).toLocaleString('es')} ${esc(w.unit || 'de volumen')}` : ''} · ${esc(w.source || 'Manual')}</div>
      ${w.notes ? `<div class="text-xs muted break-words">${esc(w.notes)}</div>` : ''}
    </div>
    ${w.sample ? '' : `<button class="icon-btn" data-action="delete-workout" data-id="${esc(w.id)}" aria-label="Eliminar">🗑</button>`}
  </li>`;

export function renderPersonal() {
  const today = iso();
  const days = weekDays();
  const workouts = workoutList();
  const todays = workouts.filter((w) => w.date === today);
  const week = workouts.filter((w) => days.includes(w.date));
  const goal = store.calorieGoal();
  const kcal = Number(store.get('nutrition', today)?.calories) || 0;
  const weekKcal = days.map((d) => Number(store.get('nutrition', d)?.calories) || 0);
  const logged = weekKcal.filter(Boolean);
  const outfit = suggestOutfits();
  const clothes = wardrobe();
  const combos = store.all('outfits');

  return `
  <section class="card self-start">
    <div class="flex items-center justify-between"><h2 class="h2">🏋️ Gym</h2><span class="text-xs muted">Lyfta</span></div>
    <div class="grid grid-cols-3 gap-2 my-3 text-center">
      <div class="stat"><b>${week.length}</b><span>sesiones</span></div>
      <div class="stat"><b>${week.reduce((s, w) => s + (+w.minutes || 0), 0)}</b><span>minutos</span></div>
      <div class="stat"><b>${Math.round(week.reduce((s, w) => s + (+w.volume || 0), 0) / 100) / 10}k</b><span>volumen</span></div>
    </div>
    <div class="segmented mb-2">${[['sessions', 'Sesiones'], ['volume', 'Volumen']].map(([k, l]) => `<button class="${personalState.gymMetric === k ? 'on' : ''}" data-action="gym-metric" data-metric="${k}">${l}</button>`).join('')}</div>
    <div class="h-40"><canvas id="gym-chart" aria-label="Gym por día de la semana"></canvas></div>
    <h3 class="day-label">Hoy</h3>
    <ul class="space-y-2">${todays.map(workoutRow).join('') || empty('Sin rutina registrada hoy')}</ul>
    <h3 class="day-label">Historial reciente</h3>
    <ul class="space-y-2">${workouts.filter((w) => w.date !== today).slice(0, 5).map(workoutRow).join('') || empty('Sin historial')}</ul>
    <div class="flex flex-wrap gap-2 mt-3">
      <button class="btn-primary" data-action="add-workout">＋ Registrar</button>
      <button class="btn" data-action="import" data-kind="lyfta">Importar CSV/JSON</button>
      <button class="btn" data-action="lyfta-api">↻ Traer de Lyfta</button>
    </div>
  </section>

  <div class="space-y-4">
    <section class="card">
      <div class="flex items-center justify-between"><h2 class="h2">🍎 Nutrición</h2><span class="text-xs muted">MyFitnessPal</span></div>
      <div class="flex items-center gap-4 my-3">
        ${ring(kcal / goal, kcal.toLocaleString('es'), `de ${goal.toLocaleString('es')} kcal`, kcal > goal ? '#fca5a5' : '#86efac')}
        <div class="flex-1">
          <p class="text-2xl font-semibold tabular-nums">${Math.abs(goal - kcal).toLocaleString('es')}</p>
          <p class="text-sm muted mb-2">${kcal > goal ? 'kcal sobre la meta' : 'kcal restantes'}</p>
          <div class="flex flex-wrap gap-1.5">${[100, 250, 500].map((n) => `<button class="chip" data-action="add-kcal" data-n="${n}">+${n}</button>`).join('')}<button class="chip on" data-action="edit-kcal">Editar</button></div>
        </div>
      </div>
      <div class="h-40"><canvas id="kcal-chart" aria-label="Calorías por día de la semana"></canvas></div>
      <p class="text-xs muted mt-2">Promedio de días registrados: ${logged.length ? Math.round(logged.reduce((a, b) => a + b, 0) / logged.length).toLocaleString('es') : '—'} kcal</p>
      <button class="btn mt-3" data-action="import" data-kind="mfp">Importar CSV</button>
    </section>

    <section class="card">
      <div class="flex items-center justify-between"><h2 class="h2">👕 Ropa</h2><span class="text-xs muted">ALTA</span></div>
      <p class="text-sm muted my-2">Para hoy · <b class="text-white">${cap(outfit.occasion)}</b><br>${outfit.tips.join(' · ')}</p>
      <ul class="space-y-2">${outfit.options.map((o) => `
        <li class="row block">
          <div class="text-xs muted">${esc(o.name)} ${o.saved ? '· guardada' : ''} ${o.sample ? '<span class="sample">MUESTRA</span>' : ''}</div>
          <div class="font-medium">${o.pieces.map((p) => (safeUrl(p.link) ? `<a class="underline" href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.name)}</a>` : esc(p.name))).join(' + ')}</div>
          ${safeUrl(o.link) ? `<a class="text-xs text-blue-200 underline" href="${esc(o.link)}" target="_blank" rel="noopener">Abrir enlace</a>` : ''}
        </li>`).join('') || empty('Nada encaja con este clima todavía.')}</ul>

      <details class="mt-3" data-key="armario"><summary class="cursor-pointer font-medium">Armario (${clothes.length})</summary>
        <ul class="space-y-2 mt-2">${clothes.map((g) => `
          <li class="row">
            <div class="flex-1 min-w-0"><div class="font-medium break-words">${esc(g.name)} ${g.sample ? '<span class="sample">MUESTRA</span>' : ''}</div>
              <div class="text-xs muted break-words">${esc(g.type)} · ${esc(g.tmin)}–${esc(g.tmax)} °F · ${esc(g.tags)}${g.notes ? ' · ' + esc(g.notes) : ''}</div></div>
            ${safeUrl(g.link) ? `<a class="icon-btn" href="${esc(g.link)}" target="_blank" rel="noopener" aria-label="Abrir enlace">↗</a>` : ''}
            ${g.sample ? '' : `<button class="icon-btn" data-action="edit-garment" data-id="${esc(g.id)}" aria-label="Editar">✎</button>`}
          </li>`).join('')}</ul>
      </details>
      <details class="mt-2" data-key="combos"><summary class="cursor-pointer font-medium">Combinaciones guardadas (${combos.length})</summary>
        <ul class="space-y-2 mt-2">${combos.map((o) => `
          <li class="row"><div class="flex-1 min-w-0"><div class="font-medium">${esc(o.name)}</div><div class="text-xs muted break-words">${esc(o.pieces)}</div></div>
          <button class="icon-btn" data-action="edit-outfit" data-id="${esc(o.id)}" aria-label="Editar">✎</button></li>`).join('') || empty('Aún no guardas combinaciones')}</ul>
      </details>
      <div class="flex flex-wrap gap-2 mt-3">
        <button class="btn-primary" data-action="edit-garment">＋ Prenda</button>
        <button class="btn" data-action="edit-outfit">＋ Combinación</button>
      </div>
    </section>
  </div>`;
}

export function drawPersonalCharts() {
  const days = weekDays();
  const workouts = workoutList();
  const bySessions = personalState.gymMetric === 'sessions';
  barChart('gym-chart', DOW, days.map((d) => {
    const list = workouts.filter((w) => w.date === d);
    return bySessions ? list.length : list.reduce((s, w) => s + (+w.volume || 0), 0);
  }), { suffix: bySessions ? ' sesiones' : ' de volumen' });
  barChart('kcal-chart', DOW, days.map((d) => Number(store.get('nutrition', d)?.calories) || 0),
    { goal: store.calorieGoal(), color: 'rgba(134,239,172,0.8)', suffix: ' kcal' });
}

// ---------- Formularios ----------
export function addWorkout() {
  openModal('Registrar entrenamiento', `
    <label class="field">Rutina *<input class="input" name="name" required maxlength="80" placeholder="Ej. Piernas"></label>
    <label class="field">Fecha<input class="input" type="date" name="date" value="${iso()}" required></label>
    <div class="grid grid-cols-2 gap-2">
      <label class="field">Minutos<input class="input" type="number" name="minutes" min="0" inputmode="numeric"></label>
      <label class="field">Volumen total<input class="input" type="number" name="volume" min="0" step="any" inputmode="decimal"></label>
    </div>
    <label class="field">Notas<input class="input" name="notes" maxlength="300"></label>
    ${modalActions('Registrar')}`,
  (f) => { store.upsert('workouts', { ...f, minutes: +f.minutes || 0, volume: +f.volume || 0, source: 'Manual' }); });
}

export function addCalories(n) {
  const d = iso();
  store.upsert('nutrition', { id: d, date: d, calories: (Number(store.get('nutrition', d)?.calories) || 0) + n });
}

export function editCalories() {
  openModal('Calorías', `
    <label class="field">Fecha<input class="input" type="date" name="date" value="${iso()}" max="${iso()}" required></label>
    <label class="field">Total del día (kcal)<input class="input" type="number" name="calories" min="0" max="20000" required inputmode="numeric" value="${store.get('nutrition', iso())?.calories ?? ''}"></label>
    ${modalActions('Listo')}`,
  (f) => { store.upsert('nutrition', { id: f.date, date: f.date, calories: +f.calories }); });
}

export function importFile(kind) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.csv,.json,text/csv,application/json';
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      const adapter = kind === 'lyfta' ? Lyfta : MyFitnessPal;
      const n = adapter.importFile(await file.text(), file.name);
      toast(kind === 'lyfta' ? `Sesiones importadas: ${n}` : `Días importados: ${n}`);
    } catch (err) { toast(err.message); }
  };
  input.click();
}

export async function lyftaApi() {
  toast('Consultando Lyfta…');
  try { const n = await Lyfta.fetchFromApi(); toast(n ? `${n} sesiones actualizadas` : 'Ya estaba al día'); }
  catch (err) { toast(err.message); }
}

function clothingForm(col, id, title, extra) {
  const g = id ? store.get(col, id) : null;
  const v = g || { name: '', tmin: 50, tmax: 95, tags: 'casual', link: '', notes: '', type: 'Superior', pieces: '' };
  const form = openModal(`${g ? 'Editar' : 'Nueva'} ${title}`, `
    <label class="field">Nombre *<input class="input" name="name" required maxlength="80" value="${esc(v.name)}"></label>
    ${extra(v)}
    <div class="grid grid-cols-2 gap-2">
      <label class="field">Mínima °F<input class="input" type="number" name="tmin" value="${esc(v.tmin)}"></label>
      <label class="field">Máxima °F<input class="input" type="number" name="tmax" value="${esc(v.tmax)}"></label>
    </div>
    <label class="field">Ocasiones (separadas por coma)<input class="input" name="tags" value="${esc(v.tags)}" placeholder="${OCCASIONS.join(', ')}"></label>
    <p class="text-xs muted">Opciones: ${OCCASIONS.join(', ')}</p>
    <label class="field">Enlace (ALTA, tienda, foto)<input class="input" type="url" name="link" value="${esc(v.link)}" placeholder="https://"></label>
    <label class="field">Notas<input class="input" name="notes" maxlength="300" value="${esc(v.notes)}"></label>
    ${g ? '<button type="button" class="btn-danger w-full" id="del-item">Eliminar</button>' : ''}
    ${modalActions(g ? 'Listo' : 'Añadir')}`,
  (f) => { store.upsert(col, { ...f, id: g?.id }); });
  form.querySelector('#del-item')?.addEventListener('click', () => {
    if (confirm(`¿Eliminar "${g.name}"?`)) { store.remove(col, g.id); form.closest('dialog').close(); }
  });
}
export const editGarment = (id) => clothingForm('garments', id, 'prenda', (v) =>
  `<label class="field">Tipo<select class="input" name="type">${TYPES.map((t) => `<option ${t === v.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`);
export const editOutfit = (id) => clothingForm('outfits', id, 'combinación', (v) =>
  `<label class="field">Prendas (separadas por coma) *<textarea class="input" name="pieces" rows="2" required>${esc(v.pieces)}</textarea></label>`);
