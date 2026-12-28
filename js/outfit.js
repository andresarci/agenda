// Recomendación de outfit según el clima y los eventos del día.
import * as store from './store.js';
import { getWeather } from './weather.js';
import { iso } from './utils.js';
import { sampleGarments } from './integrations.js';

export const TYPES = ['Superior', 'Inferior', 'Abrigo', 'Calzado', 'Accesorio'];
export const OCCASIONS = ['casual', 'universidad', 'examen', 'trabajo', 'presentación', 'gym'];

/** Deduce la ocasión principal a partir de la agenda. */
export function occasionFor(date = iso()) {
  const events = store.all('events').filter((e) => e.date === date && !e.done);
  const text = events.map((e) => `${e.title} ${e.description}`).join(' ').toLowerCase();
  if (/presentaci|entrevista|reuni|meeting|interview|cliente/.test(text)) return 'presentación';
  if (events.some((e) => e.category === 'USF' && e.sub !== 'HW')) return 'examen';
  if (events.some((e) => e.category === '4 Craft')) return 'trabajo';
  if (events.some((e) => e.category === 'USF')) return 'universidad';
  if (/gym|entren|workout|correr|run\b/.test(text)) return 'gym';
  return 'casual';
}

export const tagsOf = (g) => String(g.tags || '').toLowerCase().split(',').map((t) => t.trim()).filter(Boolean);

export function wardrobe() {
  const mine = store.all('garments');
  return mine.length ? mine : sampleGarments;
}

const fits = (item, tempF) => tempF === null || (tempF >= (+item.tmin || -100) && tempF <= (item.tmax === '' || item.tmax == null ? 150 : +item.tmax));

/**
 * Devuelve hasta 3 opciones: primero las combinaciones guardadas que encajan,
 * después combinaciones armadas con prendas sueltas.
 * Las temperaturas del armario se guardan en °F.
 */
export function suggestOutfits() {
  const w = getWeather();
  const tempF = w ? w.feels * 9 / 5 + 32 : null;
  const occasion = occasionFor();
  const items = wardrobe();
  const options = [];

  for (const o of store.all('outfits')) {
    const occ = tagsOf(o);
    if (fits(o, tempF) && (!occ.length || occ.includes(occasion))) {
      options.push({ name: o.name, pieces: String(o.pieces || '').split(',').map((p) => ({ name: p.trim() })).filter((p) => p.name), link: o.link, saved: true });
    }
  }

  // Ordena: coincide la ocasión > sirve para casual > resto.
  const score = (g) => (tagsOf(g).includes(occasion) ? 2 : tagsOf(g).includes('casual') ? 1 : 0);
  const byType = (type) => items.filter((g) => g.type === type && fits(g, tempF) && score(g) > 0).sort((a, b) => score(b) - score(a));
  const tops = byType('Superior'), bottoms = byType('Inferior'), coats = byType('Abrigo'), shoes = byType('Calzado'), extras = byType('Accesorio');
  const needsCoat = tempF !== null && tempF < 65;
  const day = new Date().getDate(); // rota las opciones cada día
  const at = (list, i) => {
    if (!list.length) return null;
    const best = list.filter((g) => score(g) === score(list[0]));
    return best[(day + i) % best.length];
  };
  const seen = new Set();
  for (let i = 0; i < 4 && options.length < 3; i++) {
    const pieces = [at(tops, i), at(bottoms, i), needsCoat ? at(coats, i) : null, at(shoes, i), at(extras, i)].filter(Boolean);
    const key = pieces.map((p) => p.id).join();
    if (!pieces.length || seen.has(key)) continue;
    seen.add(key);
    options.push({ name: `Opción ${options.length + 1}`, pieces, sample: pieces.some((p) => p.sample) });
  }

  const tips = [];
  if (w) {
    if (w.rain >= 45) tips.push('☔ Lleva paraguas o impermeable');
    if (tempF < 50) tips.push('🧣 Hace frío: usa capas');
    else if (tempF > 82) tips.push('🧢 Calor: telas ligeras y agua');
  } else tips.push('Activa la ubicación para ajustar al clima');

  return { occasion, options: options.slice(0, 3), tips };
}
