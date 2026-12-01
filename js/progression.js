// Doppia progressione: prima aumenti le ripetizioni fino al massimo del range, poi il carico.
import { getExercise } from './exercises.js';

const round05 = x => Math.round(x * 2) / 2;
// Arrotonda verso il basso a un carico realistico (dischi da 1,25 kg, manubri a passi di 1-2 kg).
const roundDown = (x, inc) => { const step = inc >= 2.5 ? 2.5 : inc >= 2 ? 2 : 1; return Math.floor(x / step) * step; };

function workSets(entry) {
  return (entry.sets || []).filter(s => Number(s.reps) > 0);
}

// Storico (dal più recente) delle esecuzioni di un esercizio, escluse le settimane di scarico.
export function historyFor(sessions, exId, { includeDeload = false } = {}) {
  const out = [];
  for (let i = sessions.length - 1; i >= 0; i--) {
    const s = sessions[i];
    if (s.deload && !includeDeload) continue;
    const e = s.entries.find(en => en.exId === exId);
    if (e && workSets(e).length) out.push({ date: s.date, sets: workSets(e) });
  }
  return out;
}

// Restituisce { kg, reps, note } per la prossima esecuzione.
export function suggest(sessions, exId, rx) {
  const ex = getExercise(exId);
  const hist = historyFor(sessions, exId);
  if (!hist.length) {
    return {
      kg: null,
      reps: rx.repMin,
      note: ex.bw
        ? `Prima volta: fai ${rx.repMin}–${rx.repMax} ripetizioni pulite, lasciandone circa ${rx.rir} di riserva.`
        : `Prima volta: scegli un carico con cui fai ${rx.repMin}–${rx.repMax} ripetizioni lasciandone circa ${rx.rir} di riserva. Meglio partire leggeri.`,
    };
  }
  const last = hist[0];
  const topKg = Math.max(...last.sets.map(s => Number(s.kg) || 0));
  const top = last.sets.filter(s => (Number(s.kg) || 0) === topKg);
  const reps = top.map(s => Number(s.reps));
  const minReps = Math.min(...reps);

  if (rx.deload) {
    return {
      kg: ex.inc ? roundDown(topKg * 0.9, ex.inc) : topKg,
      reps: rx.repMin,
      note: 'Settimana di scarico: meno serie, carico circa −10%, lontano dal cedimento. Serve a recuperare.',
    };
  }

  if (minReps >= rx.repMax) {
    if (!ex.inc) {
      return {
        kg: topKg,
        reps: rx.repMax,
        note: `Hai chiuso tutte le serie a ${rx.repMax}+: aggiungi un po' di carico (zaino) o rendi l'esercizio più difficile (più lento, pausa in basso).`,
      };
    }
    return {
      kg: round05(topKg + ex.inc),
      reps: rx.repMin,
      note: `Ottimo: tutte le serie a ${rx.repMax}+ ripetizioni. Aumenta di ${String(ex.inc).replace(".", ",")} kg e riparti da ${rx.repMin}.`,
    };
  }

  if (minReps < rx.repMin) {
    const prev = hist[1];
    const prevTop = prev ? Math.max(...prev.sets.map(s => Number(s.kg) || 0)) : null;
    const prevMin = prev ? Math.min(...prev.sets.filter(s => (Number(s.kg) || 0) === prevTop).map(s => Number(s.reps))) : null;
    if (prev && prevTop === topKg && prevMin < rx.repMin && ex.inc) {
      return {
        kg: roundDown(topKg * 0.9, ex.inc),
        reps: rx.repMin,
        note: `Due volte sotto le ${rx.repMin} ripetizioni con questo carico: scendi del 10% e ricostruisci.`,
      };
    }
    return {
      kg: topKg,
      reps: rx.repMin,
      note: `Stesso carico: l'obiettivo è arrivare ad almeno ${rx.repMin} ripetizioni in ogni serie.`,
    };
  }

  return {
    kg: topKg,
    reps: Math.min(rx.repMax, minReps + 1),
    note: `Stesso carico, prova a fare 1 ripetizione in più (verso ${rx.repMax}). Quando le fai in tutte le serie, aumenti il carico.`,
  };
}

// Massimale stimato (Epley) della serie migliore.
export function e1rm(sets) {
  let best = 0;
  for (const s of sets) {
    const kg = Number(s.kg) || 0, r = Number(s.reps) || 0;
    if (r <= 0) continue;
    const v = r === 1 ? kg : kg * (1 + r / 30);
    if (v > best) best = v;
  }
  return Math.round(best * 10) / 10;
}
