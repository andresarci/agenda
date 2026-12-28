/**
 * Vida · Backend en Google Apps Script
 * Pegar en: Google Sheets > Extensiones > Apps Script.
 *
 * 1) Cambia SECRET por una clave larga e inventada por ti.
 * 2) Ejecuta una vez la función "setup" (crea las pestañas y columnas).
 * 3) Implementar > Nueva implementación > Aplicación web
 *    Ejecutar como: Yo  ·  Quién tiene acceso: Cualquier persona
 */
const SECRET = 'CAMBIA-ESTA-CLAVE';

// Pestaña -> columnas propias. Todas empiezan por id, updatedAt, deleted.
// Tipos: s = texto, n = número, b = verdadero/falso, j = JSON.
const SCHEMA = {
  events:    { title: 's', description: 's', date: 's', time: 's', category: 's', sub: 's', done: 'b' },
  habits:    { name: 's', icon: 's', goal: 'n', created: 's', order: 'n' },
  checks:    { habitId: 's', date: 's', done: 'b' },
  workouts:  { date: 's', name: 's', minutes: 'n', volume: 'n', unit: 's', notes: 's', source: 's' },
  nutrition: { date: 's', calories: 'n' },
  garments:  { name: 's', type: 's', tmin: 's', tmax: 's', tags: 's', link: 's', notes: 's' },
  outfits:   { name: 's', pieces: 's', tmin: 's', tmax: 's', tags: 's', link: 's', notes: 's' },
  settings:  { value: 'j' },
};

const columns_ = (name) => ['id', 'updatedAt', 'deleted'].concat(Object.keys(SCHEMA[name]));

function setup() {
  Object.keys(SCHEMA).forEach(sheet_);
}

function sheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    const cols = columns_(name);
    // Todo como texto plano: Sheets no convierte fechas ni ejecuta fórmulas.
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function doGet() {
  return json_({ ok: true, message: 'Vida funcionando. La app se comunica por POST.' });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (SECRET === 'CAMBIA-ESTA-CLAVE') return json_({ ok: false, error: 'Define tu clave SECRET en Code.gs y vuelve a implementar.' });
    if (body.token !== SECRET) return json_({ ok: false, error: 'Clave secreta incorrecta.' });
    if (body.action === 'ping') return json_({ ok: true });
    if (body.action === 'lyfta') return json_(lyfta_());
    if (body.action === 'sync') return json_(sync_(body.changes || {}));
    return json_({ ok: false, error: 'Acción desconocida.' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

/** Fusiona los cambios (gana el más reciente) y devuelve todos los datos. */
function sync_(changes) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const data = {};
    Object.keys(SCHEMA).forEach((name) => {
      const sh = sheet_(name);
      const cols = columns_(name);
      const last = sh.getLastRow();
      const rows = last > 1 ? sh.getRange(2, 1, last - 1, cols.length).getDisplayValues() : [];
      const map = new Map();
      rows.forEach((r) => { if (r[0]) map.set(r[0], decode_(name, cols, r)); });

      let changed = false;
      (changes[name] || []).forEach((rec) => {
        const id = String(rec.id || '');
        if (!id) return;
        const old = map.get(id);
        if (!old || Number(rec.updatedAt) > old.updatedAt) {
          map.set(id, decode_(name, cols, encode_(name, cols, rec)));
          changed = true;
        }
      });

      if (changed) {
        const values = Array.from(map.values()).map((rec) => encode_(name, cols, rec));
        const extra = values.length + 1 - sh.getMaxRows();
        if (extra > 0) sh.insertRowsAfter(sh.getMaxRows(), extra);
        const range = sh.getRange(2, 1, values.length, cols.length);
        range.setNumberFormat('@');
        range.setValues(values);
      }
      data[name] = Array.from(map.values());
    });
    SpreadsheetApp.flush();
    return { ok: true, data: data };
  } finally {
    lock.releaseLock();
  }
}

function encode_(name, cols, rec) {
  return cols.map((c) => {
    const v = rec[c];
    if (SCHEMA[name][c] === 'j') return v === undefined ? '' : JSON.stringify(v);
    return v === undefined || v === null ? '' : String(v);
  });
}

function decode_(name, cols, row) {
  const rec = {};
  cols.forEach((c, i) => {
    const raw = row[i];
    const type = c === 'updatedAt' ? 'n' : c === 'deleted' ? 'b' : SCHEMA[name][c] || 's';
    if (type === 'n') rec[c] = Number(raw) || 0;
    else if (type === 'b') rec[c] = String(raw).toLowerCase() === 'true';
    else if (type === 'j') rec[c] = raw === '' ? null : JSON.parse(raw);
    else rec[c] = raw;
  });
  return rec;
}

/**
 * Lyfta (opcional). Genera tu clave en https://my.lyfta.app/community/api y guárdala en:
 * Apps Script > Configuración del proyecto > Propiedades del script > LYFTA_API_KEY
 */
function lyfta_() {
  const key = PropertiesService.getScriptProperties().getProperty('LYFTA_API_KEY');
  if (!key) return { ok: false, error: 'Falta la propiedad LYFTA_API_KEY en Apps Script.' };
  const res = UrlFetchApp.fetch('https://my.lyfta.app/api/v1/workouts?limit=100&page=1', {
    headers: { Authorization: 'Bearer ' + key },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) return { ok: false, error: 'Lyfta respondió ' + res.getResponseCode() };
  const list = JSON.parse(res.getContentText()).workouts || [];
  return {
    ok: true,
    workouts: list.map((w) => ({
      id: w.id, title: w.title, date: w.workout_perform_date, duration: w.workout_duration,
      volume: w.total_volume || w.totalLiftedWeight, unit: w.weight_unit,
    })),
  };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
