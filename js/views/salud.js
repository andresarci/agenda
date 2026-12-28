// Tarjeta "Apple Health": datos que envía el Atajo del iPhone.
import * as store from '../store.js';
import { iso, esc, weekDays, fmt, cap, DOW } from '../utils.js';
import { barChart } from '../charts.js';
import { empty } from './common.js';

export const healthState = { metric: 'steps' };

// clave -> [nombre, unidad]. Una clave que no esté aquí se muestra con su propio nombre.
const METRICS = {
  steps: ['Pasos', ''], distance: ['Distancia', ''], activeEnergy: ['Energía activa', 'kcal'],
  restingEnergy: ['Energía en reposo', 'kcal'], exerciseMinutes: ['Ejercicio', 'min'],
  heartRate: ['Ritmo cardiaco medio', 'lpm'], restingHeartRate: ['Ritmo en reposo', 'lpm'], hrv: ['Variabilidad (HRV)', 'ms'],
  calories: ['Calorías consumidas', 'kcal'], protein: ['Proteína', 'g'], carbs: ['Carbohidratos', 'g'], fat: ['Grasas', 'g'],
  water: ['Agua', ''], weight: ['Peso', ''],
};
const label = (k) => METRICS[k]?.[0] || k;
const unit = (k) => METRICS[k]?.[1] || '';
const metricsOf = (date) => store.get('health', date)?.metrics || {};

/** Claves con datos en la semana, en el orden del catálogo. */
function weekKeys() {
  const found = new Set(weekDays().flatMap((d) => Object.keys(metricsOf(d))));
  const known = Object.keys(METRICS).filter((k) => found.has(k));
  return [...known, ...[...found].filter((k) => !METRICS[k])];
}

export function renderHealth() {
  const keys = weekKeys();
  if (!keys.includes(healthState.metric)) healthState.metric = keys[0] || 'steps';
  // Se muestra hoy o, si aún no llegó nada, el último día recibido.
  const latest = store.all('health').map((r) => r.date).filter((d) => d <= iso()).sort().pop();
  const data = latest ? metricsOf(latest) : {};

  return `
  <section class="card lg:col-span-2">
    <div class="flex items-center justify-between gap-2">
      <h2 class="h2">❤️ Apple Health</h2>
      <span class="text-xs muted">${latest ? (latest === iso() ? 'Hoy' : cap(fmt(latest, { weekday: 'short', day: 'numeric', month: 'short' }))) : 'Sin datos'}</span>
    </div>
    ${latest ? `<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">${Object.entries(data).map(([k, v]) => `
      <div class="stat"><b>${Number(v).toLocaleString('es')}</b><span>${esc(label(k))} ${unit(k)}</span></div>`).join('')}</div>`
    : empty('Aún no llegan datos. Ejecuta el Atajo en tu iPhone.')}
    ${keys.length ? `
    <div class="flex flex-wrap gap-1.5 mt-3 mb-2">${keys.map((k) => `<button class="chip ${healthState.metric === k ? 'on' : ''}" data-action="health-metric" data-metric="${esc(k)}">${esc(label(k))}</button>`).join('')}</div>
    <div class="h-40"><canvas id="health-chart" aria-label="${esc(label(healthState.metric))} esta semana"></canvas></div>` : ''}
  </section>`;
}

export function drawHealthChart() {
  barChart('health-chart', DOW, weekDays().map((d) => Number(metricsOf(d)[healthState.metric]) || 0),
    { color: 'rgba(252,165,165,0.85)', suffix: ` ${unit(healthState.metric)}` });
}
