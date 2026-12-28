// Clima actual con Open-Meteo (gratis, sin API key).
import { prefs, setPrefs } from './store.js';

const CACHE = 'vida.weather';
let current = JSON.parse(localStorage.getItem(CACHE) || 'null');
let inflight = null;
let lastError = '';
let onUpdate = () => {};
export const onWeather = (fn) => (onUpdate = fn);

const CODES = [
  [[0], 'Despejado', '☀️'], [[1, 2], 'Parcialmente nublado', '⛅'], [[3], 'Nublado', '☁️'],
  [[45, 48], 'Niebla', '🌫️'], [[51, 53, 55, 56, 57], 'Llovizna', '🌦️'],
  [[61, 63, 65, 66, 67, 80, 81, 82], 'Lluvia', '🌧️'], [[71, 73, 75, 77, 85, 86], 'Nieve', '❄️'],
  [[95, 96, 99], 'Tormenta', '⛈️'],
];
export const describe = (code) => {
  const hit = CODES.find(([list]) => list.includes(code));
  return hit ? { text: hit[1], icon: hit[2] } : { text: 'Variable', icon: '🌤️' };
};
export const toUnit = (celsius) => Math.round(prefs.unit === 'F' ? celsius * 9 / 5 + 32 : celsius);

/** Coordenadas vigentes: ubicación del dispositivo o ciudad elegida a mano. */
const coords = () => ((prefs.useLocation || prefs.city) ? prefs.coords : null);

export const getWeather = () => {
  const c = coords();
  if (!c || !current || current.key !== `${c.lat},${c.lon}`) return null;
  return Date.now() - current.at < 6 * 3600e3 ? current : null;
};
export const weatherError = () => lastError;

export async function refreshWeather(force = false) {
  const c = coords();
  if (!c) { onUpdate(); return; }
  const key = `${c.lat},${c.lon}`;
  if (!force && current?.key === key && Date.now() - current.at < 15 * 60e3) return;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}` +
        '&current=temperature_2m,apparent_temperature,weather_code' +
        '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1';
      const res = await fetch(url);
      if (!res.ok) throw new Error('Clima no disponible');
      const j = await res.json();
      current = {
        key, at: Date.now(),
        temp: j.current.temperature_2m, feels: j.current.apparent_temperature, code: j.current.weather_code,
        max: j.daily.temperature_2m_max[0], min: j.daily.temperature_2m_min[0],
        rain: j.daily.precipitation_probability_max[0] ?? 0,
      };
      localStorage.setItem(CACHE, JSON.stringify(current));
      lastError = '';
    } catch {
      lastError = 'No se pudo obtener el clima';
    } finally {
      inflight = null;
      onUpdate();
    }
  })();
  return inflight;
}

/** Pide permiso de ubicación (solo si el usuario la activa). */
export function enableLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Este navegador no tiene geolocalización.'));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Se redondea a ~1 km: suficiente para el clima y más privado.
        const c = { lat: +pos.coords.latitude.toFixed(2), lon: +pos.coords.longitude.toFixed(2) };
        setPrefs({ useLocation: true, coords: c, city: '' });
        refreshWeather(true);
        resolve(c);
      },
      () => reject(new Error('No se concedió el permiso de ubicación.')),
      { timeout: 10000, maximumAge: 600000 },
    );
  });
}

/** Alternativa sin GPS: buscar una ciudad. */
export async function useCity(name) {
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=es&name=${encodeURIComponent(name)}`);
  const hit = (await res.json()).results?.[0];
  if (!hit) throw new Error('No encontré esa ciudad.');
  setPrefs({ useLocation: false, coords: { lat: hit.latitude, lon: hit.longitude }, city: `${hit.name}, ${hit.admin1 || hit.country}` });
  await refreshWeather(true);
}
