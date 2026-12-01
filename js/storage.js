// Archiviazione locale sul telefono. Tutto passa da qui: per passare in futuro a IndexedDB
// o a un backend basta cambiare questo modulo.

const KEY = 'palestra.data';
export const SCHEMA = 1;

export function emptyState() {
  return {
    schema: SCHEMA,
    profile: null,
    program: null,
    sessions: [],
    weights: [],
    attendance: {},
    draft: null,
    settings: { kcalAdjust: 0, restC: 150, restI: 90, lastBackup: null },
  };
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState();
    return migrate(JSON.parse(raw));
  } catch (e) {
    console.error(e);
    return emptyState();
  }
}

let warned = false;
export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.error(e);
    if (!warned) { warned = true; alert('Non riesco a salvare i dati sul telefono (memoria piena o navigazione privata). Fai subito un backup.'); }
  }
}

export function migrate(data) {
  const base = emptyState();
  const out = { ...base, ...data, settings: { ...base.settings, ...(data.settings || {}) } };
  out.sessions = Array.isArray(out.sessions) ? out.sessions : [];
  out.weights = Array.isArray(out.weights) ? out.weights : [];
  out.attendance = out.attendance && typeof out.attendance === 'object' ? out.attendance : {};
  out.schema = SCHEMA;
  return out;
}

export function validateImport(data) {
  if (!data || typeof data !== 'object') throw new Error('File non valido.');
  if (data.app !== 'palestra' || !data.data) throw new Error('Questo file non è un backup di questa app.');
  return migrate(data.data);
}

export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) await navigator.storage.persist();
  } catch { /* non supportato */ }
}
