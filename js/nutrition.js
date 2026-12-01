// Stime nutrizionali generali (non mediche) per un aumento di massa graduale.

const LIFESTYLE = { sedentario: 1.25, moderato: 1.4, attivo: 1.55 };
const SURPLUS = { principiante: 300, intermedio: 250, avanzato: 150 };
// Aumento di peso settimanale indicativo, in % del peso corporeo.
const RATE = { principiante: [0.25, 0.5], intermedio: [0.15, 0.35], avanzato: [0.1, 0.25] };

export function bmr(p) {
  const base = 10 * p.weight + 6.25 * p.height - 5 * p.age;
  return p.sex === 'F' ? base - 161 : base + 5;
}

export function targets(profile, weightNow, kcalAdjust = 0) {
  const w = weightNow || profile.weight;
  const p = { ...profile, weight: w };
  const factor = (LIFESTYLE[profile.lifestyle] || 1.4) + 0.025 * Number(profile.days);
  const tdee = bmr(p) * factor;
  const kcal = Math.round((tdee + (SURPLUS[profile.experience] || 250) + kcalAdjust) / 10) * 10;
  const protein = Math.round(w * 1.8);
  const fat = Math.max(Math.round(w * 0.8), Math.round(kcal * 0.25 / 9)); // ~25% delle calorie
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const [lo, hi] = RATE[profile.experience] || RATE.intermedio;
  return {
    tdee: Math.round(tdee),
    kcal,
    protein,
    proteinRange: [Math.round(w * 1.6), Math.round(w * 2.2)],
    fat,
    carbs,
    weeklyGain: [round2(w * lo / 100), round2(w * hi / 100)],
  };
}

const round2 = x => Math.round(x * 100) / 100;
const DAY = 86400000;

// Media mobile a 7 giorni.
export function movingAverage(weights) {
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map(w => {
    const t = Date.parse(w.date);
    const win = sorted.filter(o => { const d = Date.parse(o.date); return d <= t && d > t - 7 * DAY; });
    return { date: w.date, kg: w.kg, avg: win.reduce((s, o) => s + o.kg, 0) / win.length };
  });
}

// Velocità di aumento (kg/settimana) confrontando la media dell'ultima settimana con quella di 2 settimane prima.
export function trend(weights) {
  if (weights.length < 4) return null;
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  const last = Date.parse(sorted[sorted.length - 1].date);
  const first = Date.parse(sorted[0].date);
  if (last - first < 13 * DAY) return null;
  const win = (from, to) => {
    const xs = sorted.filter(w => { const d = Date.parse(w.date); return d > from && d <= to; });
    if (!xs.length) return null;
    return {
      kg: xs.reduce((s, w) => s + w.kg, 0) / xs.length,
      t: xs.reduce((s, w) => s + Date.parse(w.date), 0) / xs.length,
    };
  };
  const recent = win(last - 7 * DAY, last);
  let before = win(last - 21 * DAY, last - 14 * DAY);
  if (!before) before = win(first - 1, first + 6 * DAY);
  if (!recent || !before) return null;
  const weeks = (recent.t - before.t) / (7 * DAY);
  if (weeks < 1) return null;
  return round2((recent.kg - before.kg) / weeks);
}

export function adjustmentAdvice(rate, weeklyGain) {
  if (rate == null) return { delta: 0, text: 'Pesati almeno 3–4 volte a settimana per 2 settimane: poi ti dirò se aggiustare le calorie.' };
  const [lo, hi] = weeklyGain;
  if (rate < lo * 0.5) return { delta: 150, text: `Stai aumentando circa ${fmt(rate)} kg/settimana, meno del previsto (${fmt(lo)}–${fmt(hi)}). Puoi aggiungere circa 150 kcal al giorno.` };
  if (rate > hi * 1.5) return { delta: -150, text: `Stai aumentando circa ${fmt(rate)} kg/settimana, più del previsto (${fmt(lo)}–${fmt(hi)}): rischi di accumulare soprattutto grasso. Puoi togliere circa 150 kcal al giorno.` };
  return { delta: 0, text: `Stai aumentando circa ${fmt(rate)} kg/settimana: sei nel range previsto (${fmt(lo)}–${fmt(hi)}). Continua così.` };
}

const fmt = x => x.toLocaleString('it-IT', { maximumFractionDigits: 2 });
