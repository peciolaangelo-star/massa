// Stile grafico personalizzabile: i valori diventano variabili CSS su <html>.

export const THEME_DEFAULT = {
  accent: '#ffe500',
  hot: '#ff4d00',
  bw: 3,          // spessore bordi (px)
  sh: 6,          // ombra (px)
  radius: 0,      // angoli (px)
  fs: 1,          // grandezza testo
  font: 'system',
  upTitles: true,
  upButtons: true,
  upNav: true,
  mode: 'auto',   // auto | light | dark
};

export const FONTS = {
  system: { label: 'Normale', css: '-apple-system, "Helvetica Neue", Arial, sans-serif' },
  rounded: { label: 'Arrotondato', css: 'ui-rounded, "SF Pro Rounded", "Nunito", "Segoe UI", sans-serif' },
  condensed: { label: 'Stretto', css: '"Arial Narrow", "Helvetica Neue Condensed", "Roboto Condensed", sans-serif-condensed, sans-serif' },
  serif: { label: 'Con grazie', css: 'ui-serif, "New York", Georgia, "Times New Roman", serif' },
  mono: { label: 'Macchina', css: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace' },
};

export const ACCENTS = ['#ffe500', '#b6ff00', '#00e676', '#00c2ff', '#3d5afe', '#8b5cff', '#ff2e88', '#ff1f2d', '#ff6a00', '#ffffff'];
export const HOTS = ['#ff4d00', '#ff1f2d', '#ff2e88', '#8b5cff', '#3d5afe', '#00a86b', '#000000'];

// Testo nero o bianco a seconda di quanto è chiaro il colore di sfondo.
export function inkFor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.35 ? '#000000' : '#ffffff';
}

export function normalize(t) {
  return { ...THEME_DEFAULT, ...(t || {}) };
}

export function applyTheme(t) {
  t = normalize(t);
  const root = document.documentElement;
  const set = (k, v) => root.style.setProperty(k, v);
  set('--accent', t.accent);
  set('--accent-ink', inkFor(t.accent));
  set('--hot', t.hot);
  set('--hot-ink', inkFor(t.hot));
  set('--bw', t.bw + 'px');
  set('--sh', t.sh + 'px');
  set('--sh2', Math.round(t.sh * 0.66) + 'px');
  set('--radius', t.radius + 'px');
  set('--fs', String(t.fs));
  set('--font', (FONTS[t.font] || FONTS.system).css);
  set('--tt-title', t.upTitles ? 'uppercase' : 'none');
  set('--tt-btn', t.upButtons ? 'uppercase' : 'none');
  set('--tt-nav', t.upNav ? 'uppercase' : 'none');
  root.classList.toggle('theme-dark', t.mode === 'dark');
  root.classList.toggle('theme-light', t.mode === 'light');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.accent);
}
