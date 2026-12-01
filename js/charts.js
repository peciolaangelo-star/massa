// Grafici SVG leggeri, senza librerie (funzionano offline).

const fmtDate = t => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
const fmtNum = v => v.toLocaleString('it-IT', { maximumFractionDigits: 1 });

// series: [{ points: [{t, y}], cls, dots, label }]
export function lineChart(series, { height = 200, unit = '' } = {}) {
  const all = series.flatMap(s => s.points);
  if (all.length < 2) return '<p class="muted small">Servono almeno 2 registrazioni per il grafico.</p>';
  const W = 340, H = height, L = 40, R = 10, T = 12, B = 26;
  let tMin = Math.min(...all.map(p => p.t)), tMax = Math.max(...all.map(p => p.t));
  if (tMax === tMin) tMax = tMin + 86400000;
  let yMin = Math.min(...all.map(p => p.y)), yMax = Math.max(...all.map(p => p.y));
  const pad = Math.max((yMax - yMin) * 0.12, 0.5);
  yMin -= pad; yMax += pad;
  const x = t => L + (t - tMin) / (tMax - tMin) * (W - L - R);
  const y = v => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - B);

  let grid = '';
  for (let i = 0; i <= 3; i++) {
    const v = yMin + (yMax - yMin) * i / 3;
    grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/>`;
    grid += `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="axis">${fmtNum(v)}</text>`;
  }
  grid += `<text x="${L}" y="${H - 6}" class="axis">${fmtDate(tMin)}</text>`;
  grid += `<text x="${W - R}" y="${H - 6}" text-anchor="end" class="axis">${fmtDate(tMax)}</text>`;

  const lines = series.map(s => {
    if (!s.points.length) return '';
    const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.y).toFixed(1)}`).join('');
    const dots = s.dots ? s.points.map(p => `<circle cx="${x(p.t).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="3" class="${s.cls}-dot"/>`).join('') : '';
    return `<path d="${d}" class="${s.cls}" fill="none"/>${dots}`;
  }).join('');

  const legend = series.filter(s => s.label).map(s => `<span class="lg ${s.cls}-lg">${s.label}</span>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Grafico${unit ? ' in ' + unit : ''}">${grid}${lines}</svg><div class="legend">${legend}</div>`;
}

export function barChart(bars, { height = 160 } = {}) {
  if (!bars.length) return '<p class="muted small">Nessun dato ancora.</p>';
  const W = 340, H = height, L = 28, R = 6, T = 10, B = 22;
  const max = Math.max(...bars.map(b => b.v), 1);
  const bw = (W - L - R) / bars.length;
  const y = v => T + (1 - v / max) * (H - T - B);
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Grafico a barre">` +
    `<text x="${L - 4}" y="${T + 8}" text-anchor="end" class="axis">${max}</text>` +
    bars.map((b, i) => {
      const bx = L + i * bw + bw * 0.15, h = H - B - y(b.v);
      return `<rect x="${bx.toFixed(1)}" y="${y(b.v).toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${h.toFixed(1)}" rx="3" class="${b.cls || 'bar'}"/>` +
        (bars.length <= 16 || i % 2 === 0 ? `<text x="${(bx + bw * 0.35).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="axis">${b.label}</text>` : '');
    }).join('') + '</svg>';
}
