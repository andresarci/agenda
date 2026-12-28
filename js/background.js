// Fondo de pantalla: imagen propia o la incluida; si falla, queda el degradado.
import { prefs, setPrefs } from './store.js';

export function applyBackground() {
  const el = document.getElementById('bg');
  const url = prefs.bg || 'assets/bg.jpg';
  const img = new Image();
  img.onload = () => { el.style.backgroundImage = `url("${url.replace(/"/g, '%22')}")`; el.style.opacity = 1; };
  img.onerror = () => { el.style.backgroundImage = ''; el.style.opacity = 0; };
  img.src = url;
}

/** Reduce la foto antes de guardarla (localStorage tiene poco espacio). */
export async function saveBackgroundFile(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  setPrefs({ bg: canvas.toDataURL('image/jpeg', 0.72) });
  applyBackground();
}
