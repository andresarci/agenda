// Utilidades compartidas: DOM, fechas, colores de categoría, modales y avisos.

export const $ = (sel, root = document) => root.querySelector(sel);

/** Escapa texto del usuario antes de insertarlo como HTML. */
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Solo permite enlaces http(s). */
export const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');

// ---------- Fechas (siempre en hora local, formato AAAA-MM-DD) ----------
export const iso = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
/** Lunes de la semana que contiene la fecha. */
export const weekStart = (s = iso()) => addDays(s, -((fromIso(s).getDay() + 6) % 7));
export const weekDays = (s = iso()) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(s), i));
export const fmt = (s, opts) => fromIso(s).toLocaleDateString('es', opts);
export const DOW = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- Categorías de la agenda ----------
export const CATEGORIES = {
  'Personal': { color: '#6B7280', subs: ['Urgente', 'No urgente'] },
  '4 Craft':  { color: '#1E3A8A', subs: ['Urgente', 'No urgente'] },
  'USF':      { color: '#15803D', subs: ['HW', 'QUIZ', 'TEST'] },
};

// ---------- Modal ----------
export function openModal(title, html, onSubmit) {
  const dlg = $('#modal');
  dlg.innerHTML = `
    <form class="p-5 space-y-3" novalidate>
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-semibold">${esc(title)}</h2>
        <button type="button" class="icon-btn" data-close aria-label="Cerrar">✕</button>
      </div>
      ${html}
    </form>`;
  dlg.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => dlg.close()));
  const form = dlg.querySelector('form');
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    if (onSubmit?.(Object.fromEntries(new FormData(form)), form) !== false) dlg.close();
  };
  if (!dlg.open) dlg.showModal();
  return form;
}

/** Botones estándar al pie de un modal. */
export const modalActions = (label = 'Listo') => `
  <div class="flex gap-2 pt-2">
    <button type="button" class="btn flex-1" data-close>Cancelar</button>
    <button type="submit" class="btn-primary flex-1">${label}</button>
  </div>`;

let toastTimer;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}
