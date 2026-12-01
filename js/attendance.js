// Presenze e assenze: confronta i giorni in cui avevi previsto di allenarti con gli allenamenti registrati.
// Le date sono stringhe locali "AAAA-MM-GG". I giorni della settimana seguono Date.getDay(): 0 = domenica … 6 = sabato.

export const WEEKDAYS = [
  [1, 'Lun'], [2, 'Mar'], [3, 'Mer'], [4, 'Gio'], [5, 'Ven'], [6, 'Sab'], [0, 'Dom'],
];

const DEFAULT_DAYS = {
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 4, 5],
  6: [1, 2, 3, 4, 5, 6],
};

// Giorni previsti: quelli scelti nel profilo, altrimenti una distribuzione standard.
export function plannedWeekdays(profile) {
  if (Array.isArray(profile?.weekdays) && profile.weekdays.length) return profile.weekdays.map(Number);
  return DEFAULT_DAYS[profile?.days] || DEFAULT_DAYS[3];
}

export const toKey = d => d.toLocaleDateString('sv-SE');
const fromKey = k => new Date(k + 'T12:00:00');

// Stato di un giorno:
// 'fatto'   allenamento registrato (o segnato a mano come fatto)
// 'assente' giorno previsto, passato, senza allenamento
// 'giustificato' assenza segnata come giustificata (malattia, viaggio…)
// 'oggi'    giorno previsto oggi, ancora da fare
// 'previsto' giorno previsto nel futuro
// 'riposo'  giorno non previsto, senza allenamento
// 'fuori'   prima dell'inizio del programma
export function dayStatus(key, ctx) {
  const { trainedDays, marks, planned, startKey, todayKey } = ctx;
  if (trainedDays.has(key) || marks[key] === 'fatto') return 'fatto';
  if (key < startKey) return 'fuori';
  const isPlanned = planned.includes(fromKey(key).getDay());
  if (marks[key] === 'giustificato') return 'giustificato';
  if (marks[key] === 'assente') return key > todayKey ? 'previsto' : 'assente';
  if (!isPlanned) return 'riposo';
  if (key === todayKey) return 'oggi';
  if (key > todayKey) return 'previsto';
  return 'assente';
}

export function buildContext(state, today = new Date()) {
  const trainedDays = new Set(state.sessions.map(s => s.date));
  const startKey = (state.program?.createdAt || toKey(today)).slice(0, 10);
  return {
    trainedDays,
    marks: state.attendance || {},
    planned: plannedWeekdays(state.profile),
    startKey,
    todayKey: toKey(today),
  };
}

// Griglia del mese: settimane da lunedì a domenica; null = casella vuota.
export function monthGrid(year, month) {
  const first = new Date(year, month, 1, 12);
  const days = new Date(year, month + 1, 0, 12).getDate();
  const lead = (first.getDay() + 6) % 7; // lunedì = 0
  const cells = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(toKey(new Date(year, month, d, 12)));
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// Statistiche dall'inizio del programma fino a oggi.
export function attendanceStats(ctx) {
  let presenze = 0, assenze = 0, giustificate = 0;
  const statuses = [];
  const d = fromKey(ctx.startKey);
  const end = fromKey(ctx.todayKey);
  while (d <= end) {
    const key = toKey(d);
    const st = dayStatus(key, ctx);
    if (st === 'fatto') presenze++;
    else if (st === 'assente') assenze++;
    else if (st === 'giustificato') giustificate++;
    statuses.push(st);
    d.setDate(d.getDate() + 1);
  }
  const dovute = presenze + assenze;
  // Serie: allenamenti consecutivi senza assenze (riposi, giustificati e "oggi" non la interrompono).
  let serie = 0;
  for (let i = statuses.length - 1; i >= 0; i--) {
    if (statuses[i] === 'fatto') serie++;
    else if (statuses[i] === 'assente') break;
  }
  return { presenze, assenze, giustificate, costanza: dovute ? Math.round(presenze / dovute * 100) : 100, serie };
}

export function monthStats(ctx, grid) {
  let presenze = 0, assenze = 0;
  for (const key of grid.flat()) {
    if (!key) continue;
    const st = dayStatus(key, ctx);
    if (st === 'fatto') presenze++;
    if (st === 'assente') assenze++;
  }
  return { presenze, assenze };
}
