// Adaptadores para Lyfta (gym) y MyFitnessPal (nutrición) + datos de muestra.
import * as store from './store.js';
import { callScript } from './sync.js';
import { iso, addDays } from './utils.js';

/** Lector CSV (admite comillas, comas/punto y coma/tabulador y BOM). */
export function parseCSV(text) {
  text = text.replace(/^\uFEFF/, '');
  const head = text.split(/\r?\n/, 1)[0];
  const sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const headers = (rows.shift() || []).map((h) => h.trim().toLowerCase());
  return rows.filter((r) => r.some((x) => x.trim())).map((r) =>
    Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/** Busca la primera columna que exista entre varios nombres posibles. */
const pick = (row, names) => {
  for (const n of names) if (row[n] !== undefined && row[n] !== '') return row[n];
  return '';
};
const num = (v) => {
  let s = String(v ?? '').trim();
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, ''); // 1,850
  else s = s.replace(',', '.');
  return parseFloat(s) || 0;
};
/** Acepta AAAA-MM-DD, MM/DD/AAAA o texto tipo "12 Dec 2026". */
export function toIsoDate(v) {
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) {
    let [, a, b, y] = m;
    if (+a > 12) [a, b] = [b, a]; // DD/MM
    return `${y}-${a.padStart(2, '0')}-${b.padStart(2, '0')}`;
  }
  const d = new Date(s);
  return s && !isNaN(d) ? iso(d) : '';
}
const readRows = (text, name) => {
  if (!/\.json$/i.test(name)) return parseCSV(text);
  const json = JSON.parse(text);
  const list = Array.isArray(json) ? json : json.workouts || json.data || [];
  return list.map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v])));
};

const durationMin = (v) => {
  const p = String(v).split(':').map(Number);
  if (p.length === 3) return Math.round(p[0] * 60 + p[1] + p[2] / 60);
  const h = /(\d+)\s*h/i.exec(v), m = /(\d+)\s*m/i.exec(v);
  return h || m ? (h ? h[1] * 60 : 0) + (m ? +m[1] : 0) : Math.round(num(v));
};

export const Lyfta = {
  /** Importa un CSV/JSON exportado: agrupa las series en sesiones (fecha + nombre). */
  importFile(text, filename) {
    const sessions = {};
    for (const r of readRows(text, filename)) {
      const date = toIsoDate(pick(r, ['date', 'workout_perform_date', 'start_time', 'start time', 'fecha', 'workout date']));
      if (!date) continue;
      const name = pick(r, ['title', 'workout name', 'workout', 'workout_name', 'name', 'nombre']) || 'Entrenamiento';
      const id = `lyfta-file-${date}-${name}`.replace(/[^\wáéíóúñ-]+/gi, '_');
      const s = (sessions[id] ||= { id, date, name, minutes: 0, volume: 0, source: 'Lyfta (archivo)', fromSets: 0, total: 0 });
      s.minutes = Math.max(s.minutes, durationMin(pick(r, ['duration', 'workout_duration', 'workout duration', 'duración'])));
      s.total = Math.max(s.total, num(pick(r, ['total_volume', 'volume', 'totalliftedweight', 'volumen'])));
      s.fromSets += num(pick(r, ['weight', 'weight (kg)', 'weight (lbs)', 'weight (lb)', 'weight_kg', 'peso'])) * num(pick(r, ['reps', 'repetitions', 'repeticiones']));
    }
    const list = Object.values(sessions).map(({ fromSets, total, ...s }) => ({ ...s, volume: Math.round(total || fromSets) }));
    if (!list.length) throw new Error('No encontré columnas de fecha reconocibles en el archivo.');
    store.upsertMany('workouts', list);
    return list.length;
  },
  /** Trae las sesiones recientes desde la API oficial (la clave vive en Apps Script). */
  async fetchFromApi() {
    if (!store.prefs.scriptUrl) throw new Error('Primero conecta Google Apps Script en Configuración.');
    const res = await callScript('lyfta');
    const list = (res.workouts || []).map((w) => ({
      id: `lyfta-${w.id}`, date: toIsoDate(w.date), name: w.title || 'Entrenamiento',
      minutes: durationMin(w.duration || ''), volume: Math.round(num(w.volume)), unit: w.unit || '', source: 'Lyfta',
    })).filter((w) => w.date);
    // Solo escribe lo nuevo o modificado, para no reenviar todo cada vez.
    const changed = list.filter((w) => {
      const old = store.get('workouts', w.id);
      return !old || ['date', 'name', 'minutes', 'volume', 'unit'].some((k) => old[k] !== w[k]);
    });
    if (changed.length) store.upsertMany('workouts', changed);
    return changed.length;
  },
};

export const MyFitnessPal = {
  /** Importa el CSV de nutrición: suma las calorías de todas las comidas por día. */
  importFile(text, filename) {
    const totals = {};
    for (const r of readRows(text, filename)) {
      const date = toIsoDate(pick(r, ['date', 'fecha']));
      const kcal = num(pick(r, ['calories', 'calorías', 'calorias', 'energy (kcal)', 'kcal']));
      if (date && kcal) totals[date] = (totals[date] || 0) + kcal;
    }
    const list = Object.entries(totals).map(([date, c]) => ({ id: date, date, calories: Math.round(c) }));
    if (!list.length) throw new Error('No encontré columnas "Date" y "Calories" en el archivo.');
    store.upsertMany('nutrition', list);
    return list.length;
  },
};

// ---------- Datos de muestra (nunca se guardan ni se sincronizan) ----------
export function sampleWorkouts() {
  return [[0, 'Push · Pecho y tríceps', 62, 9800], [2, 'Pull · Espalda y bíceps', 58, 10400],
    [4, 'Piernas', 70, 14200], [7, 'Push · Hombros', 55, 8600], [9, 'Pull', 60, 9900]]
    .map(([ago, name, minutes, volume]) => ({
      id: `sample-${ago}`, date: addDays(iso(), -ago), name, minutes, volume, source: 'Muestra', sample: true,
    }));
}
export const sampleGarments = [
  ['Camiseta blanca', 'Superior', 68, 110, 'casual, universidad, gym'],
  ['Camisa oxford azul', 'Superior', 55, 85, 'trabajo, presentación'],
  ['Hoodie gris', 'Superior', 40, 68, 'casual, universidad, examen'],
  ['Jeans oscuros', 'Inferior', 40, 82, 'casual, universidad, trabajo, examen'],
  ['Chinos beige', 'Inferior', 55, 90, 'trabajo, presentación'],
  ['Shorts deportivos', 'Inferior', 68, 110, 'gym, casual'],
  ['Chaqueta ligera', 'Abrigo', 45, 65, 'casual, trabajo, universidad, examen'],
  ['Abrigo grueso', 'Abrigo', -20, 45, 'casual, trabajo, universidad'],
  ['Tenis blancos', 'Calzado', 30, 110, 'casual, universidad, trabajo, examen'],
  ['Tenis de entrenamiento', 'Calzado', 30, 110, 'gym'],
  ['Zapatos de cuero', 'Calzado', 30, 95, 'presentación, trabajo'],
].map(([name, type, tmin, tmax, tags], i) => ({ id: `sample-g${i}`, name, type, tmin, tmax, tags, sample: true }));
