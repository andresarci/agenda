// Modal de Configuración.
import * as store from '../store.js';
import { esc, openModal, toast, iso } from '../utils.js';
import { syncNow, status, callScript } from '../sync.js';
import { enableLocation, useCity, refreshWeather } from '../weather.js';
import { applyBackground, saveBackgroundFile } from '../background.js';

export function openSettings() {
  const p = store.prefs;
  const form = openModal('Configuración', `
    <h3 class="day-label !mt-0">Google Sheets</h3>
    <label class="field">URL de la Web App (termina en /exec)<input class="input" type="url" name="scriptUrl" value="${esc(p.scriptUrl)}" placeholder="https://script.google.com/macros/s/…/exec"></label>
    <label class="field">Clave secreta (la misma de Code.gs)<input class="input" type="password" name="token" value="${esc(p.token)}" autocomplete="off"></label>
    <button type="button" class="btn-primary w-full" id="connect">Conectar y sincronizar</button>
    <p class="text-xs muted" id="sync-info">${p.scriptUrl ? `Pendientes: ${store.pendingCount()} · Última: ${status.last ? new Date(status.last).toLocaleString('es') : 'nunca'}${status.message ? ' · ' + esc(status.message) : ''}` : 'Sin conectar: los datos solo están en este dispositivo.'}</p>

    <h3 class="day-label">Nutrición</h3>
    <label class="field">Meta diaria de calorías<input class="input" type="number" name="goal" min="500" max="10000" value="${store.calorieGoal()}"></label>

    <h3 class="day-label">Clima</h3>
    <label class="flex items-center justify-between gap-3"><span>Usar mi ubicación</span><input type="checkbox" class="switch" name="useLocation" ${p.useLocation ? 'checked' : ''}></label>
    <label class="field">O escribe una ciudad<span class="flex gap-2"><input class="input" name="city" value="${esc(p.city)}" placeholder="Ej. Tampa"><button type="button" class="btn" id="city-btn">Usar</button></span></label>
    <label class="field">Unidad<select class="input" name="unit"><option value="F" ${p.unit === 'F' ? 'selected' : ''}>°F</option><option value="C" ${p.unit === 'C' ? 'selected' : ''}>°C</option></select></label>

    <h3 class="day-label">Fondo de pantalla</h3>
    <label class="field">URL de imagen<input class="input" type="url" name="bg" value="${p.bg.startsWith('data:') ? '' : esc(p.bg)}" placeholder="https://…"></label>
    <label class="field">O elige una foto<input class="input" type="file" accept="image/*" id="bg-file"></label>
    <button type="button" class="btn w-full" id="bg-reset">Restaurar fondo original</button>

    <h3 class="day-label">Respaldo manual</h3>
    <div class="grid grid-cols-2 gap-2">
      <button type="button" class="btn" id="export">Exportar .json</button>
      <label class="btn text-center cursor-pointer">Importar .json<input type="file" accept=".json,application/json" id="import" class="sr-only"></label>
    </div>
    <button type="submit" class="btn-primary w-full !mt-5">Listo</button>`,
  (f) => {
    saveFields(f);
    syncNow();
  });

  function saveFields(f) {
    const goal = Number(f.goal);
    if (goal >= 500 && goal !== store.calorieGoal()) store.setSetting('calorieGoal', goal);
    const bgChanged = f.bg !== (p.bg.startsWith('data:') ? '' : p.bg);
    connectPrefs(f.scriptUrl.trim(), f.token.trim());
    store.setPrefs({ unit: f.unit, ...(bgChanged ? { bg: f.bg.trim() } : {}) });
    if (bgChanged) applyBackground();
  }
  function connectPrefs(scriptUrl, token) {
    if (scriptUrl && !/^https:\/\//.test(scriptUrl)) return toast('La URL debe empezar por https://');
    // Al conectar una hoja nueva se sube todo lo que ya tenías en este dispositivo.
    if (scriptUrl && scriptUrl !== store.prefs.scriptUrl) store.markAllDirty();
    store.setPrefs({ scriptUrl, token });
  }

  const info = form.querySelector('#sync-info');
  form.querySelector('#connect').onclick = async () => {
    connectPrefs(form.scriptUrl.value.trim(), form.token.value.trim());
    if (!store.prefs.scriptUrl) return toast('Pega primero la URL');
    info.textContent = 'Probando conexión…';
    try {
      await callScript('ping');
      await syncNow();
      info.textContent = status.state === 'ok' ? '✅ Conectado y sincronizado' : `⚠️ ${status.message || 'Sin conexión'}`;
    } catch (err) { info.textContent = `⚠️ ${err.message}`; }
  };
  form.useLocation.onchange = async () => {
    if (!form.useLocation.checked) { store.setPrefs({ useLocation: false, coords: store.prefs.city ? store.prefs.coords : null }); refreshWeather(); return; }
    try { await enableLocation(); form.city.value = ''; toast('Ubicación activada'); }
    catch (err) { form.useLocation.checked = false; toast(err.message); }
  };
  form.querySelector('#city-btn').onclick = async () => {
    try { await useCity(form.city.value.trim()); form.city.value = store.prefs.city; form.useLocation.checked = false; toast(`Clima de ${store.prefs.city}`); }
    catch (err) { toast(err.message); }
  };
  form.querySelector('#bg-file').onchange = async (e) => {
    try { await saveBackgroundFile(e.target.files[0]); toast('Fondo actualizado'); }
    catch { toast('No se pudo usar esa imagen'); }
  };
  form.querySelector('#bg-reset').onclick = () => { store.setPrefs({ bg: '' }); form.bg.value = ''; applyBackground(); };
  form.querySelector('#export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(store.exportBackup(), null, 2)], { type: 'application/json' }));
    a.download = `respaldo-vida-${iso()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  form.querySelector('#import').onchange = async (e) => {
    try {
      store.importBackup(JSON.parse(await e.target.files[0].text()));
      form.goal.value = store.calorieGoal();
      toast('Respaldo importado');
    } catch (err) { toast(err.message); }
  };
}
