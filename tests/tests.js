// Test della logica dell'app. Apri tests/index.html dal server locale (serve.ps1).
// I valori attesi sono calcolati a mano, non ricavati dal codice.
import { buildWeeks, generateProgram, prescription, nextCursor, isFinished } from '../js/program.js';
import { suggest, e1rm } from '../js/progression.js';
import { targets, trend, adjustmentAdvice } from '../js/nutrition.js';
import { validateImport, emptyState } from '../js/storage.js';
import { backupJSON } from '../js/backup.js';
import { getExercise, EQUIPMENT_PRESETS } from '../js/exercises.js';

const results = [];
function test(name, fn) {
  try { fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, msg: e.message }); }
}
function eq(actual, expected, label = '') {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${label} atteso ${b}, ottenuto ${a}`);
}
function near(actual, expected, tol, label = '') {
  if (Math.abs(actual - expected) > tol) throw new Error(`${label} atteso ~${expected}, ottenuto ${actual}`);
}
const code = weeks => weeks.map(w => (w.deload ? 'D' : w.phase[0].toUpperCase())).join('');

// ---------- Periodizzazione ----------

test('12 settimane, intermedio: due blocchi da 6 con scarico in settimana 6 e 12', () => {
  eq(code(buildWeeks(12, 'intermedio')), 'AAAAADIIIIID');
});
test('Principiante: il primo blocco è di adattamento', () => {
  eq(buildWeeks(12, 'principiante')[0].phase, 'adattamento');
  eq(buildWeeks(12, 'principiante')[6].phase, 'accumulo');
});
test('Ogni settimana del periodo esiste, numerata da 1', () => {
  for (const n of [4, 7, 8, 13, 26, 52]) {
    const w = buildWeeks(n, 'avanzato');
    eq(w.length, n, `${n} settimane:`);
    eq(w.map(x => x.n), Array.from({ length: n }, (_, i) => i + 1));
  }
});
test('Nessun blocco più corto di 4 settimane: ogni blocco ha il suo scarico', () => {
  for (const exp of ['principiante', 'intermedio', 'avanzato']) {
    for (let n = 4; n <= 52; n++) {
      const w = buildWeeks(n, exp);
      eq(w.at(-1).deload, true, `${exp} ${n} sett., ultima settimana di scarico:`);
      const sizes = code(w).split('D').filter(Boolean).map(s => s.length + 1);
      if (sizes.some(s => s < 4)) throw new Error(`${exp} ${n} sett.: blocchi ${sizes}`);
    }
  }
});
test('Ripetizioni di riserva: da 3 a 1 lungo il blocco, 4 nello scarico', () => {
  eq(buildWeeks(6, 'intermedio').map(w => w.rir), [3, 3, 2, 2, 1, 4]);
});

// ---------- Programma ----------

const fullGym = { days: 4, experience: 'intermedio', weeks: 12, equipment: EQUIPMENT_PRESETS.palestra };

test('Il programma ha tanti giorni quanti quelli scelti (2–6)', () => {
  for (const d of [2, 3, 4, 5, 6]) eq(generateProgram({ ...fullGym, days: d }).days.length, d);
});
test('Solo corpo libero: nessun esercizio che richiede attrezzatura', () => {
  const p = generateProgram({ ...fullGym, equipment: [] });
  const req = p.days.flatMap(d => d.slots.map(s => getExercise(s.exId).req)).flat();
  eq(req, []);
  if (p.days.some(d => d.slots.length < 3)) throw new Error('giornata con meno di 3 esercizi');
});
test('Nessun esercizio ripetuto nella stessa giornata', () => {
  for (const eqp of Object.values(EQUIPMENT_PRESETS)) for (const d of [2, 3, 4, 5, 6]) {
    for (const day of generateProgram({ ...fullGym, days: d, equipment: eqp }).days) {
      const ids = day.slots.map(s => s.exId);
      if (new Set(ids).size !== ids.length) throw new Error(`${day.name}: ${ids}`);
    }
  }
});
test('Prescrizione: +1 serie nella seconda metà del blocco, metà serie nello scarico', () => {
  const p = generateProgram(fullGym);
  const bench = p.days[0].slots[0]; // multiarticolare, 3 serie di base per un intermedio
  eq(bench.exId, 'bench');
  eq(prescription(p, 1, bench).sets, 3);
  eq(prescription(p, 4, bench).sets, 4);
  eq(prescription(p, 6, bench).sets, 2);
  eq([prescription(p, 1, bench).repMin, prescription(p, 1, bench).repMax], [8, 12]);
  eq([prescription(p, 7, bench).repMin, prescription(p, 7, bench).repMax], [6, 10]);
});
test('Il cursore passa al giorno dopo e poi alla settimana dopo', () => {
  const p = generateProgram({ ...fullGym, weeks: 4 });
  eq(nextCursor(p, { week: 1, day: 2 }), { week: 1, day: 3 });
  eq(nextCursor(p, { week: 1, day: 3 }), { week: 2, day: 0 });
  p.cursor = { week: 5, day: 0 };
  eq(isFinished(p), true);
});

// ---------- Suggerimento del carico ----------

const rx = { sets: 3, repMin: 8, repMax: 12, rir: 2, deload: false };
const session = (exId, kg, reps) => ({ date: '2026-11-01', entries: [{ exId, sets: reps.map(r => ({ kg, reps: r })) }] });

test('Prima volta: nessun carico suggerito', () => {
  eq(suggest([], 'bench', rx).kg, null);
});
test('Tutte le serie al massimo del range: +2,5 kg e si riparte dal minimo', () => {
  const s = suggest([session('bench', 60, [12, 12, 12])], 'bench', rx);
  eq([s.kg, s.reps], [62.5, 8]);
});
test('Manubri: l\'incremento è di 2 kg', () => {
  eq(suggest([session('db_bench', 20, [12, 12, 12])], 'db_bench', rx).kg, 22);
});
test('Dentro il range: stesso carico, una ripetizione in più', () => {
  const s = suggest([session('bench', 60, [10, 9, 9])], 'bench', rx);
  eq([s.kg, s.reps], [60, 10]);
});
test('Una volta sotto il minimo: stesso carico', () => {
  eq(suggest([session('bench', 60, [7, 6, 6])], 'bench', rx).kg, 60);
});
test('Due volte sotto il minimo con lo stesso carico: −10% arrotondato a un carico caricabile', () => {
  const s = suggest([session('bench', 60, [7, 6, 6]), session('bench', 60, [7, 7, 6])], 'bench', rx);
  eq(s.kg, 52.5); // 54 kg non si carica con dischi da 1,25: si scende a 52,5
});
test('Settimana di scarico: circa −10% del carico', () => {
  eq(suggest([session('bench', 60, [10, 10, 10])], 'bench', { ...rx, deload: true }).kg, 52.5);
  eq(suggest([session('db_bench', 20, [10, 10, 10])], 'db_bench', { ...rx, deload: true }).kg, 18);
});
test('Le sessioni di scarico non contano come riferimento', () => {
  const deload = { ...session('bench', 50, [8, 8]), deload: true };
  eq(suggest([session('bench', 60, [10, 10, 10]), deload], 'bench', rx).kg, 60);
});
test('Corpo libero al massimo: il carico non cambia, si consiglia di rendere più difficile', () => {
  const s = suggest([session('pushup', 0, [20, 20, 20])], 'pushup', { ...rx, repMax: 20 });
  eq(s.kg, 0);
  if (!/difficile/.test(s.note)) throw new Error(s.note);
});
test('Massimale stimato (Epley): 100 kg × 10 ≈ 133,3 kg', () => {
  eq(e1rm([{ kg: 100, reps: 10 }, { kg: 90, reps: 5 }]), 133.3);
});

// ---------- Nutrizione ----------

const prof = { sex: 'M', age: 25, height: 178, weight: 70, days: 4, lifestyle: 'moderato', experience: 'principiante' };
test('Calorie: Mifflin-St Jeor × attività + surplus (uomo 70 kg, 178 cm, 25 anni)', () => {
  // BMR = 700 + 1112,5 − 125 + 5 = 1692,5; × (1,4 + 4×0,025) = 2538,75; + 300 = 2838,75 → 2840
  const t = targets(prof, 70);
  eq([t.tdee, t.kcal, t.protein], [2539, 2840, 126]);
});
test('Donna: BMR con −161', () => {
  // 600 + 1037,5 − 150 − 161 = 1326,5; × (1,25 + 3×0,025) = 1757,6
  const t = targets({ sex: 'F', age: 30, height: 166, weight: 60, days: 3, lifestyle: 'sedentario', experience: 'intermedio' }, 60);
  eq(t.tdee, 1758);
});
test('I macronutrienti tornano con le calorie (±10 kcal)', () => {
  const t = targets(prof, 70);
  near(t.protein * 4 + t.carbs * 4 + t.fat * 9, t.kcal, 10);
});
test('Correzione manuale: +150 kcal', () => {
  eq(targets(prof, 70, 150).kcal - targets(prof, 70).kcal, 150);
});

function weights(days, perWeek) {
  return Array.from({ length: days }, (_, i) => ({
    date: new Date(2026, 9, 1 + i).toLocaleDateString('sv-SE'),
    kg: Math.round((70 + perWeek * i / 7) * 10) / 10,
  }));
}
test('Tendenza: meno di 2 settimane di dati → nessuna stima', () => {
  eq(trend(weights(10, 0.3)), null);
});
test('Tendenza: aumento costante di 0,3 kg/settimana', () => {
  near(trend(weights(28, 0.3)), 0.3, 0.03);
});
test('Consiglio calorie: troppo lento +150, troppo veloce −150, nel range 0', () => {
  const g = [0.18, 0.35];
  eq(adjustmentAdvice(0.05, g).delta, 150);
  eq(adjustmentAdvice(0.6, g).delta, -150);
  eq(adjustmentAdvice(0.25, g).delta, 0);
  eq(adjustmentAdvice(null, g).delta, 0);
});

// ---------- Backup ----------

test('Backup: esporta e reimporta gli stessi dati', () => {
  const st = { ...emptyState(), profile: prof, weights: [{ date: '2026-11-01', kg: 70 }], sessions: [session('bench', 60, [10])] };
  const back = validateImport(JSON.parse(backupJSON(st)));
  eq(back.weights, st.weights);
  eq(back.sessions, st.sessions);
  eq(back.profile, st.profile);
});
test('Backup: rifiuta un file che non è di questa app', () => {
  let msg = '';
  try { validateImport({ foo: 1 }); } catch (e) { msg = e.message; }
  if (!msg) throw new Error('nessun errore');
});

// ---------- Risultati ----------

const ko = results.filter(r => !r.ok);
document.getElementById('summary').innerHTML = ko.length
  ? `<span class="ko">${ko.length} test falliti su ${results.length}</span>`
  : `<span class="ok">Tutti i ${results.length} test superati ✓</span>`;
document.getElementById('results').innerHTML = results.map(r =>
  `<li class="${r.ok ? 'ok' : 'ko'}">${r.ok ? '✓' : '✗'} ${r.name}${r.ok ? '' : `<pre>${r.msg}</pre>`}</li>`).join('');
window.testResults = results;
