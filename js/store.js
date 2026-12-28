// Almacén local-first. Todo cambio se guarda al instante en localStorage.
// Cada registro lleva { id, updatedAt, deleted } para poder fusionar entre dispositivos
// (gana el cambio más reciente). Los borrados se guardan como "lápidas" (deleted: true).
import { iso, uid } from './utils.js';

export const COLLECTIONS = ['events', 'habits', 'checks', 'workouts', 'nutrition', 'garments', 'outfits', 'settings', 'health'];
const DATA_KEY = 'vida.data.v1';
const DIRTY_KEY = 'vida.dirty.v1';
const PREFS_KEY = 'vida.prefs.v1';

const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
let storageWarned = false;
const write = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch {
    if (!storageWarned) alert('No se pudo guardar: el almacenamiento del navegador está lleno o bloqueado.');
    storageWarned = true;
  }
};

const emptyData = () => Object.fromEntries(COLLECTIONS.map((c) => [c, {}]));
let data = { ...emptyData(), ...read(DATA_KEY, {}) };
let dirty = read(DIRTY_KEY, {});       // { "colección|id": updatedAt } pendiente de enviar
const listeners = new Set();

/** Preferencias propias de ESTE dispositivo (no se sincronizan). */
export const prefs = {
  scriptUrl: '', token: '', useLocation: false, coords: null, city: '', unit: 'F', bg: '',
  ...read(PREFS_KEY, {}),
};
export function setPrefs(patch) {
  Object.assign(prefs, patch);
  write(PREFS_KEY, prefs);
  emit('prefs');
}

export const subscribe = (fn) => listeners.add(fn);
const emit = (origin) => listeners.forEach((fn) => fn(origin));

function persist() { write(DATA_KEY, data); write(DIRTY_KEY, dirty); }

// ---------- Lectura ----------
export const all = (col) => Object.values(data[col]).filter((r) => !r.deleted);
export const get = (col, id) => { const r = data[col][id]; return r && !r.deleted ? r : null; };
export const setting = (key, fallback) => get('settings', key)?.value ?? fallback;
export const calorieGoal = () => Number(setting('calorieGoal', 2200)) || 2200;

// ---------- Escritura ----------
function put(col, record) {
  const prev = data[col][record.id];
  // updatedAt siempre crece, aunque el reloj del otro dispositivo vaya adelantado.
  const updatedAt = Math.max(Date.now(), (prev?.updatedAt || 0) + 1);
  data[col][record.id] = { ...prev, deleted: false, ...record, updatedAt };
  dirty[`${col}|${record.id}`] = updatedAt;
  return data[col][record.id];
}
export function upsert(col, record) {
  const saved = put(col, { ...record, id: record.id || uid() });
  persist(); emit('local');
  return saved;
}
export function upsertMany(col, records) {
  records.forEach((r) => put(col, { ...r, id: r.id || uid() }));
  persist(); emit('local');
}
export function remove(col, id) {
  if (!data[col][id]) return;
  put(col, { id, deleted: true });
  persist(); emit('local');
}
export const setSetting = (key, value) => upsert('settings', { id: key, value });

// ---------- Hábitos ----------
export const checkId = (habitId, date) => `${habitId}_${date}`;
export const isChecked = (habitId, date) => !!get('checks', checkId(habitId, date))?.done;
export const toggleHabit = (habitId, date) =>
  upsert('checks', { id: checkId(habitId, date), habitId, date, done: !isChecked(habitId, date) });
export const habits = () => all('habits').sort((a, b) => (a.order || 0) - (b.order || 0));

// ---------- Sincronización ----------
export const pendingCount = () => Object.keys(dirty).length;

/** Cambios pendientes, listos para enviar. */
export function pendingChanges() {
  const changes = {};
  const sent = { ...dirty };
  for (const key of Object.keys(sent)) {
    const cut = key.indexOf('|');
    const col = key.slice(0, cut);
    const record = data[col]?.[key.slice(cut + 1)];
    if (record) (changes[col] ||= []).push(record);
  }
  return { changes, sent };
}
/** Quita de pendientes lo confirmado (salvo que se haya vuelto a editar mientras viajaba). */
export function acknowledge(sent) {
  for (const [key, ts] of Object.entries(sent)) if (dirty[key] === ts) delete dirty[key];
  persist();
}
/** Fusiona datos remotos: gana el registro con updatedAt mayor. */
export function merge(remote, origin = 'remote') {
  let changed = false;
  for (const col of COLLECTIONS) {
    for (const r of remote?.[col] || []) {
      const mine = data[col][r.id];
      if (!mine || r.updatedAt > mine.updatedAt) { data[col][r.id] = r; delete dirty[`${col}|${r.id}`]; changed = true; }
    }
  }
  if (changed) { persist(); emit(origin); }
}
/** Marca todo como pendiente (primera conexión con Google Sheets o importación de respaldo). */
export function markAllDirty() {
  for (const col of COLLECTIONS)
    for (const r of Object.values(data[col])) dirty[`${col}|${r.id}`] = r.updatedAt;
  persist();
}

// ---------- Respaldo ----------
export const exportBackup = () => ({
  app: 'vida', version: 1, exportedAt: new Date().toISOString(),
  data: Object.fromEntries(COLLECTIONS.map((c) => [c, Object.values(data[c])])),
});
export function importBackup(json) {
  if (json?.app !== 'vida' || !json.data) throw new Error('El archivo no es un respaldo de esta app.');
  // El respaldo sobrescribe lo que coincide: se le asigna fecha actual para que también gane en la nube.
  for (const col of COLLECTIONS) {
    for (const r of json.data[col] || []) if (r?.id && !r.deleted) put(col, r);
  }
  persist(); emit('local');
}

// ---------- Hábitos iniciales (solo la primera vez) ----------
if (!localStorage.getItem(DATA_KEY)) {
  const created = iso();
  [['agua', '💧', 'Tomar 2 L de agua', 7], ['leer', '📚', 'Leer 20 minutos', 5], ['gym', '🏋️', 'Entrenar', 4]]
    .forEach(([id, icon, name, goal], order) => {
      // updatedAt = 1: cualquier dato que venga de la nube tiene prioridad.
      data.habits[`seed-${id}`] = { id: `seed-${id}`, icon, name, goal, order, created, updatedAt: 1, deleted: false };
    });
  persist();
}

// Cambios hechos en otra pestaña del mismo navegador.
window.addEventListener('storage', (e) => {
  if (e.key === DATA_KEY) { data = { ...emptyData(), ...read(DATA_KEY, {}) }; dirty = read(DIRTY_KEY, {}); emit('remote'); }
  if (e.key === PREFS_KEY) { Object.assign(prefs, read(PREFS_KEY, {})); emit('remote'); }
});
