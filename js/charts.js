// Envoltorio mínimo de Chart.js (cargado como global desde vendor/).
const charts = new Map();

export function barChart(id, labels, values, { color = 'rgba(147,197,253,0.85)', goal, max, suffix = '' } = {}) {
  const canvas = document.getElementById(id);
  charts.get(id)?.destroy();
  if (!canvas || !window.Chart) return;
  const datasets = [{ data: values, backgroundColor: color, borderRadius: 8, maxBarThickness: 28 }];
  if (goal) datasets.push({ type: 'line', data: labels.map(() => goal), borderColor: 'rgba(255,255,255,.55)', borderDash: [5, 5], borderWidth: 1.5, pointRadius: 0 });
  charts.set(id, new window.Chart(canvas, {
    type: 'bar',
    data: { labels, datasets },
    options: {
      maintainAspectRatio: false, animation: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.parsed.y.toLocaleString('es')}${suffix}` } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: 'rgba(255,255,255,.68)' } },
        y: { beginAtZero: true, max, border: { display: false }, grid: { color: 'rgba(255,255,255,.08)' }, ticks: { color: 'rgba(255,255,255,.5)', maxTicksLimit: 5 } },
      },
    },
  }));
}
export function destroyCharts() { charts.forEach((c) => c.destroy()); charts.clear(); }

/** Anillo de progreso en SVG. */
export function ring(pct, big, small, color = '#93c5fd') {
  const r = 52, len = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct || 0));
  return `
  <div class="relative w-32 h-32 shrink-0" role="img" aria-label="${big} ${small}">
    <svg viewBox="0 0 120 120" class="w-full h-full -rotate-90">
      <circle cx="60" cy="60" r="${r}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="9"/>
      <circle cx="60" cy="60" r="${r}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round"
        stroke-dasharray="${len}" stroke-dashoffset="${len * (1 - p)}" opacity="${p ? 1 : 0}"/>
    </svg>
    <div class="absolute inset-0 grid place-content-center text-center">
      <div class="text-3xl font-semibold tabular-nums leading-none">${big}</div>
      <div class="text-[11px] muted mt-1">${small}</div>
    </div>
  </div>`;
}
