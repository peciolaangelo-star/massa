// Export / import dei dati.
import { getExercise } from './exercises.js';
import { APP_VERSION } from './version.js';

const today = () => new Date().toLocaleDateString('sv-SE');

async function shareOrDownload(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const file = new File([blob], filename, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}

export function backupJSON(state) {
  return JSON.stringify({ app: 'palestra', version: APP_VERSION, exportedAt: new Date().toISOString(), data: state }, null, 1);
}

export function exportBackup(state) {
  return shareOrDownload(`palestra-backup-${today()}.json`, backupJSON(state), 'application/json');
}

const csvCell = v => {
  const s = String(v ?? '');
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function exportCSV(state) {
  const rows = [['data', 'settimana', 'giorno', 'esercizio', 'serie', 'kg', 'ripetizioni']];
  for (const s of state.sessions) {
    for (const e of s.entries) {
      e.sets.forEach((set, i) => {
        if (!(Number(set.reps) > 0)) return;
        rows.push([s.date, s.week, s.dayName, getExercise(e.exId).name, i + 1, String(set.kg ?? '').replace('.', ','), set.reps]);
      });
    }
  }
  rows.push([]);
  rows.push(['data', 'peso corporeo kg']);
  for (const w of [...state.weights].sort((a, b) => a.date.localeCompare(b.date))) rows.push([w.date, String(w.kg).replace('.', ',')]);
  // Punto e virgola + BOM: si apre bene in Excel italiano.
  const text = '﻿' + rows.map(r => r.map(csvCell).join(';')).join('\r\n');
  return shareOrDownload(`palestra-dati-${today()}.csv`, text, 'text/csv');
}

export function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      try { resolve(JSON.parse(r.result)); } catch { reject(new Error('Il file non è un JSON valido.')); }
    };
    r.onerror = () => reject(new Error('Impossibile leggere il file.'));
    r.readAsText(file);
  });
}
