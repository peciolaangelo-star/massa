// Generatore del programma di ipertrofia: periodizzazione a blocchi con settimane di scarico.
import { availableForPattern, getExercise } from './exercises.js';

// Schemi di giornata. alt = schema di riserva se non c'è attrezzatura per quello principale.
const D = {
  fbA: { name: 'Total body A', slots: [['squat'], ['hpush'], ['hpull'], ['ham', 'glute'], ['lateral'], ['biceps']] },
  fbB: { name: 'Total body B', slots: [['hinge'], ['vpush'], ['vpull', 'hpull'], ['lunge'], ['triceps'], ['calf']] },
  fbC: { name: 'Total body C', slots: [['glute', 'lunge'], ['ipush', 'hpush'], ['vpull', 'hpull'], ['quad'], ['biceps'], ['triceps']] },
  upA: { name: 'Parte alta A', slots: [['hpush'], ['hpull'], ['vpush'], ['vpull', 'hpull'], ['biceps'], ['triceps']] },
  loA: { name: 'Parte bassa A', slots: [['squat'], ['hinge'], ['quad', 'lunge'], ['ham', 'glute'], ['calf']] },
  upB: { name: 'Parte alta B', slots: [['ipush', 'hpush'], ['vpull', 'hpull'], ['hpull'], ['lateral'], ['fly'], ['biceps']] },
  loB: { name: 'Parte bassa B', slots: [['hinge'], ['lunge'], ['glute'], ['ham', 'quad'], ['calf'], ['core']] },
  push: { name: 'Spinta', slots: [['ipush', 'hpush'], ['vpush'], ['fly'], ['lateral'], ['triceps']] },
  pull: { name: 'Tirata', slots: [['vpull', 'hpull'], ['hpull'], ['lateral'], ['biceps'], ['core']] },
  legs: { name: 'Gambe', slots: [['hinge'], ['lunge'], ['quad'], ['ham', 'glute'], ['calf']] },
  pushA: { name: 'Spinta A', slots: [['hpush'], ['vpush'], ['ipush'], ['lateral'], ['triceps']] },
  pullA: { name: 'Tirata A', slots: [['vpull', 'hpull'], ['hpull'], ['biceps'], ['lateral'], ['core']] },
  legsA: { name: 'Gambe A', slots: [['squat'], ['ham', 'glute'], ['quad'], ['calf'], ['core']] },
  pushB: { name: 'Spinta B', slots: [['ipush', 'hpush'], ['vpush'], ['fly'], ['lateral'], ['triceps']] },
  pullB: { name: 'Tirata B', slots: [['hpull'], ['vpull', 'hpull'], ['biceps'], ['lateral']] },
  legsB: { name: 'Gambe B', slots: [['hinge'], ['lunge'], ['glute'], ['calf']] },
};

const SPLITS = {
  2: { name: 'Total body 2 giorni', days: ['fbA', 'fbB'] },
  3: { name: 'Total body 3 giorni', days: ['fbA', 'fbB', 'fbC'] },
  4: { name: 'Parte alta / parte bassa', days: ['upA', 'loA', 'upB', 'loB'] },
  5: { name: 'Alta / bassa + spinta / tirata / gambe', days: ['upA', 'loA', 'push', 'pull', 'legs'] },
  6: { name: 'Spinta / tirata / gambe ×2', days: ['pushA', 'pullA', 'legsA', 'pushB', 'pullB', 'legsB'] },
};

const BLOCK_LEN = { principiante: 6, intermedio: 5, avanzato: 4 };
const BASE_SETS = {
  principiante: { C: 3, I: 2 },
  intermedio: { C: 3, I: 3 },
  avanzato: { C: 4, I: 3 },
};

export const PHASES = {
  adattamento: { label: 'Adattamento', desc: 'Impari la tecnica, carichi moderati, lontano dal cedimento.' },
  accumulo: { label: 'Accumulo', desc: 'Ripetizioni medio-alte e volume che cresce settimana dopo settimana.' },
  intensificazione: { label: 'Intensificazione', desc: 'Ripetizioni un po\' più basse, carichi più alti.' },
};

// Range di ripetizioni per fase e tipo di esercizio (C = multiarticolare, I = isolamento, B = corpo libero).
const REPS = {
  adattamento: { C: [10, 12], I: [12, 15], B: [8, 15] },
  accumulo: { C: [8, 12], I: [10, 15], B: [8, 20] },
  intensificazione: { C: [6, 10], I: [8, 12], B: [6, 15] },
};

// Divide il periodo in blocchi; ogni blocco termina con una settimana di scarico.
export function buildWeeks(totalWeeks, experience) {
  const len = BLOCK_LEN[experience] || 5;
  // Blocchi di lunghezza simile (almeno 4 settimane, così ognuno ha il suo scarico).
  const n = Math.max(1, Math.min(Math.round(totalWeeks / len), Math.floor(totalWeeks / 4)));
  const blocks = Array.from({ length: n }, (_, i) => Math.floor(totalWeeks / n) + (i < totalWeeks % n ? 1 : 0));
  const weeks = [];
  blocks.forEach((size, b) => {
    let phase;
    if (b === 0 && experience === 'principiante') phase = 'adattamento';
    else phase = (b % 2 === (experience === 'principiante' ? 1 : 0)) ? 'accumulo' : 'intensificazione';
    const hasDeload = size >= 4;
    const loading = hasDeload ? size - 1 : size;
    for (let i = 0; i < size; i++) {
      const deload = hasDeload && i === size - 1;
      const t = loading > 1 ? i / (loading - 1) : 1; // 0 → 1 lungo il blocco
      weeks.push({
        n: weeks.length + 1,
        block: b + 1,
        phase,
        deload,
        rir: deload ? 4 : Math.round(3 - 2 * t), // da 3 a 1 ripetizioni di riserva
        extraSets: deload ? 0 : (t >= 0.5 ? 1 : 0),
      });
    }
  });
  return weeks;
}

function pickExercise(patterns, equipment, used) {
  for (const p of patterns) {
    const ex = availableForPattern(p, equipment).find(e => !used.has(e.id));
    if (ex) return ex;
  }
  return null;
}

export function generateProgram(profile) {
  const days = Math.min(6, Math.max(2, Number(profile.days) || 3));
  const split = SPLITS[days];
  const base = BASE_SETS[profile.experience] || BASE_SETS.intermedio;
  const programDays = split.days.map(key => {
    const tpl = D[key];
    const used = new Set();
    const slots = [];
    for (const patterns of tpl.slots) {
      const ex = pickExercise(patterns, profile.equipment, used);
      if (!ex) continue;
      used.add(ex.id);
      slots.push({ exId: ex.id, pattern: ex.pattern, baseSets: base[ex.type] });
    }
    return { name: tpl.name, slots };
  });
  return {
    createdAt: new Date().toISOString(),
    splitName: split.name,
    weeks: buildWeeks(Number(profile.weeks), profile.experience),
    days: programDays,
    cursor: { week: 1, day: 0 },
  };
}

// Prescrizione per un esercizio in una certa settimana.
export function prescription(program, weekN, slot) {
  const week = program.weeks[weekN - 1] || program.weeks[program.weeks.length - 1];
  const ex = getExercise(slot.exId);
  const kind = ex.bw ? 'B' : ex.type;
  const [repMin, repMax] = REPS[week.phase][kind];
  let sets = Math.min(5, slot.baseSets + week.extraSets);
  if (week.deload) sets = Math.max(1, Math.ceil(slot.baseSets / 2));
  return { sets, repMin, repMax, rir: week.rir, deload: week.deload, phase: week.phase };
}

export function nextCursor(program, cursor) {
  let { week, day } = cursor;
  day += 1;
  if (day >= program.days.length) { day = 0; week += 1; }
  return { week, day };
}

export function isFinished(program) {
  return program.cursor.week > program.weeks.length;
}
