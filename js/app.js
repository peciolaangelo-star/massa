import { load, save, emptyState, validateImport, requestPersistence } from './storage.js';
import { EQUIPMENT, EQUIPMENT_PRESETS, getExercise, availableForPattern } from './exercises.js';
import { generateProgram, prescription, nextCursor, isFinished, PHASES } from './program.js';
import { suggest, historyFor, e1rm } from './progression.js';
import { targets, movingAverage, trend, adjustmentAdvice } from './nutrition.js';
import { lineChart, barChart } from './charts.js';
import { exportBackup, exportCSV, readFile } from './backup.js';
import { APP_VERSION } from './version.js';
import { WEEKDAYS, plannedWeekdays, buildContext, dayStatus, monthGrid, attendanceStats, monthStats, toKey } from './attendance.js';
import * as cloud from './cloud.js';
import { THEME_DEFAULT, FONTS, ACCENTS, HOTS, applyTheme, normalize } from './theme.js';

let state = load();
let tab = 'oggi';
let editingProfile = false;
let editingTheme = false;
let historyOpen = null;
let progressEx = null;
let calMonth = null; // { y, m } mese mostrato nel calendario
let calSel = null;   // giorno selezionato (AAAA-MM-GG)
let updateReady = null; // service worker in attesa
let reloadOnUpdate = false;
let rest = null; // { endAt, total }
let restInterval = null;

const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const todayStr = () => new Date().toLocaleDateString('sv-SE');
const fmt = (v, d = 1) => Number(v).toLocaleString('it-IT', { maximumFractionDigits: d });
const fmtDate = s => new Date(s + (s.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };

function persist() { save(state); scheduleCloudSync(); }
function commit() { persist(); render(); }

// Dopo ogni modifica, se sei collegato al cloud, salva una copia online (con un piccolo ritardo).
let cloudTimer = null;
function scheduleCloudSync() {
  if (!cloud.cloudUser() || !state.profile) return;
  clearTimeout(cloudTimer);
  cloudTimer = setTimeout(() => {
    if (navigator.onLine === false) return;
    cloud.upload(state, APP_VERSION).catch(err => console.warn('Backup cloud non riuscito:', err.message));
  }, 5000);
}

function currentWeight() {
  if (!state.weights.length) return state.profile?.weight;
  return [...state.weights].sort((a, b) => a.date.localeCompare(b.date)).at(-1).kg;
}

// ---------- Rendering ----------

function render() {
  applyTheme(state.settings.theme);
  if (!state.profile || !state.program) {
    $app.innerHTML = header('Benvenuto') + `<main>${profileForm(null)}</main>`;
    return;
  }
  const views = { oggi: viewToday, calendario: viewCalendar, programma: viewProgram, progressi: viewProgress, nutrizione: viewNutrition, altro: viewMore };
  const titles = { oggi: 'Allenamento', calendario: 'Presenze', programma: 'Programma', progressi: 'Progressi', nutrizione: 'Nutrizione e peso', altro: editingTheme ? 'Il tuo stile' : 'Altro' };
  // Animazione di entrata solo quando cambia schermata (non a ogni serie segnata).
  const viewKey = [tab, editingProfile, editingTheme, !!state.draft, programWeekView].join('|');
  const enter = viewKey !== lastViewKey;
  lastViewKey = viewKey;
  $app.innerHTML = header(titles[tab]) + `<main class="${enter ? 'enter' : ''}">${views[tab]()}</main>` + restBar() + nav();
  fx = {}; // gli effetti "una tantum" valgono per un solo disegno
  // Le barre partono dal valore precedente e "crescono" fino al nuovo.
  const bars = $app.querySelectorAll('[data-grow]');
  if (bars.length) requestAnimationFrame(() => requestAnimationFrame(() => bars.forEach(b => { b.style.width = b.dataset.grow + '%'; })));
  lastWorkoutPct = state.draft ? Number($app.querySelector('.workout-head [data-grow]')?.dataset.grow ?? 0) : null;
}
let lastViewKey = '';
let lastWorkoutPct = null;
let fx = {}; // effetti una tantum: { ticked: 'e-s', restFresh: true, exDone: e }

function header(title) {
  const upd = updateReady ? `<div class="banner info">È disponibile una nuova versione. <button class="btn small" data-action="apply-update">Aggiorna</button></div>` : '';
  return `<header class="top"><h1>${esc(title)}</h1></header>${upd}`;
}

function nav() {
  const items = [
    ['oggi', 'Oggi', '<path d="M4 10h3v4H4zM17 10h3v4h-3zM7 8h2v8H7zM15 8h2v8h-2zM9 11h6v2H9z"/>'],
    ['calendario', 'Presenze', '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 13h3v3H7z"/>'],
    ['programma', 'Programma', '<path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" fill="none" stroke="currentColor" stroke-width="2"/>'],
    ['progressi', 'Progressi', '<path d="M4 18l5-6 4 3 7-9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'],
    ['nutrizione', 'Nutrizione', '<path d="M12 21c-4 0-7-3-7-7 0-4 3-7 7-7s7 3 7 7c0 4-3 7-7 7zM12 7c0-2 1-4 3-4" fill="none" stroke="currentColor" stroke-width="2"/>'],
    ['altro', 'Altro', '<circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/>'],
  ];
  return `<nav class="tabs">${items.map(([id, label, icon]) =>
    `<button data-action="tab" data-tab="${id}" class="${tab === id ? 'active' : ''}" aria-label="${label}"><svg viewBox="0 0 24 24" fill="currentColor">${icon}</svg><span>${label}</span></button>`).join('')}</nav>`;
}

// ---------- Profilo / configurazione ----------

function profileForm(p) {
  const v = p || { sex: 'M', age: '', height: '', weight: '', experience: 'principiante', days: 3, equipment: EQUIPMENT_PRESETS.palestra, weeks: 12, lifestyle: 'moderato' };
  const opt = (val, cur, label) => `<option value="${val}" ${String(val) === String(cur) ? 'selected' : ''}>${label}</option>`;
  const weekPresets = [8, 12, 16, 26, 52];
  return `
  <form class="card" id="profile-form">
    ${p ? '<h2>Modifica profilo</h2>' : `<h2>Configuriamo il tuo programma</h2>
    <p class="muted">Ti servono 2 minuti. I dati restano solo su questo telefono.</p>`}
    <div class="grid2">
      <label>Sesso <small>(per la stima calorie)</small>
        <select name="sex">${opt('M', v.sex, 'Uomo')}${opt('F', v.sex, 'Donna')}</select></label>
      <label>Età<input name="age" type="number" inputmode="numeric" min="14" max="90" required value="${esc(v.age)}"></label>
      <label>Altezza (cm)<input name="height" type="number" inputmode="numeric" min="120" max="230" required value="${esc(v.height)}"></label>
      <label>Peso (kg)<input name="weight" type="number" inputmode="decimal" step="0.1" min="35" max="250" required value="${esc(v.weight)}"></label>
    </div>
    <label>Esperienza
      <select name="experience">
        ${opt('principiante', v.experience, 'Principiante (meno di 1 anno costante)')}
        ${opt('intermedio', v.experience, 'Intermedio (1–3 anni)')}
        ${opt('avanzato', v.experience, 'Avanzato (più di 3 anni)')}
      </select></label>
    <label>Giorni di allenamento a settimana
      <select name="days">${[2, 3, 4, 5, 6].map(d => opt(d, v.days, d + ' giorni')).join('')}</select></label>
    <fieldset>
      <legend>In quali giorni ti alleni? <small>(per il calendario presenze)</small></legend>
      <div class="chips weekday-chips">
        ${WEEKDAYS.map(([n, label]) => `<label class="chip check-chip"><input type="checkbox" name="wd" value="${n}" ${plannedWeekdays(v).includes(n) ? 'checked' : ''}> ${label}</label>`).join('')}
      </div>
    </fieldset>
    <label>Attività fuori dalla palestra
      <select name="lifestyle">
        ${opt('sedentario', v.lifestyle, 'Sedentaria (lavoro seduto, pochi passi)')}
        ${opt('moderato', v.lifestyle, 'Moderata (in piedi o a piedi spesso)')}
        ${opt('attivo', v.lifestyle, 'Attiva (lavoro fisico)')}
      </select></label>
    <fieldset>
      <legend>Attrezzatura disponibile</legend>
      <div class="chips">
        <button type="button" class="chip" data-action="preset" data-preset="palestra">Palestra completa</button>
        <button type="button" class="chip" data-action="preset" data-preset="casa_manubri">Casa con manubri</button>
        <button type="button" class="chip" data-action="preset" data-preset="corpo_libero">Solo corpo libero</button>
      </div>
      ${EQUIPMENT.map(e => `<label class="check"><input type="checkbox" name="eq" value="${e.id}" ${v.equipment.includes(e.id) ? 'checked' : ''}> ${e.label}</label>`).join('')}
    </fieldset>
    <label>Periodo obiettivo
      <select name="weeksPreset">
        ${weekPresets.map(w => opt(w, weekPresets.includes(Number(v.weeks)) ? v.weeks : 'altro', w === 26 ? '6 mesi (26 settimane)' : w === 52 ? '1 anno (52 settimane)' : w + ' settimane')).join('')}
        ${opt('altro', weekPresets.includes(Number(v.weeks)) ? '' : 'altro', 'Altro…')}
      </select></label>
    <label class="${weekPresets.includes(Number(v.weeks)) ? 'hidden' : ''}" id="weeks-custom">Numero di settimane (4–52)
      <input name="weeksCustom" type="number" inputmode="numeric" min="4" max="52" value="${esc(v.weeks)}"></label>
    <p class="note">Le indicazioni dell'app sono generali e non sostituiscono il parere di un medico. Se hai dolori, infortuni o patologie, chiedi prima a un professionista.</p>
    <div class="row">
      ${p ? '<button type="button" class="btn ghost" data-action="cancel-profile">Annulla</button>' : ''}
      <button class="btn primary" type="submit">${p ? 'Salva' : 'Crea il mio programma'}</button>
    </div>
  </form>`;
}

function readProfileForm(form) {
  const fd = new FormData(form);
  const preset = fd.get('weeksPreset');
  const weeks = preset === 'altro' ? Math.round(num(fd.get('weeksCustom'))) : Number(preset);
  const p = {
    sex: fd.get('sex'),
    age: num(fd.get('age')),
    height: num(fd.get('height')),
    weight: num(fd.get('weight')),
    experience: fd.get('experience'),
    days: Number(fd.get('days')),
    lifestyle: fd.get('lifestyle'),
    equipment: fd.getAll('eq'),
    weekdays: fd.getAll('wd').map(Number),
    weeks,
  };
  if (!p.age || !p.height || !p.weight) throw new Error('Compila età, altezza e peso.');
  if (p.weekdays.length !== p.days) throw new Error(`Hai scelto ${p.days} giorni a settimana: seleziona ${p.days} giorni nel calendario settimanale (ora sono ${p.weekdays.length}).`);
  if (!(weeks >= 4 && weeks <= 52)) throw new Error('Il periodo deve essere tra 4 e 52 settimane.');
  return p;
}

function saveProfile(form) {
  let p;
  try { p = readProfileForm(form); } catch (e) { alert(e.message); return; }
  const old = state.profile;
  state.profile = p;
  if (!old || !state.program) {
    state.program = generateProgram(p);
    state.weights = [{ date: todayStr(), kg: p.weight }];
    requestPersistence();
  } else {
    const keys = ['experience', 'days', 'weeks'];
    const changed = keys.some(k => String(old[k]) !== String(p[k])) || old.equipment.join() !== p.equipment.join();
    if (changed && confirm('Hai cambiato esperienza, giorni, periodo o attrezzatura. Vuoi rigenerare il programma? Lo storico degli allenamenti resta salvato.')) {
      const cur = state.program.cursor;
      state.program = generateProgram(p);
      state.program.cursor = { week: Math.min(cur.week, state.program.weeks.length), day: 0 };
      state.draft = null;
    }
  }
  editingProfile = false;
  tab = 'oggi';
  commit();
}

// ---------- Oggi ----------

function viewToday() {
  const pr = state.program;
  if (isFinished(pr)) {
    return `<section class="card center">
      <h2>Programma completato! 🎉</h2>
      <p>Hai finito tutte le ${pr.weeks.length} settimane. Guarda i tuoi progressi, poi puoi iniziare un nuovo ciclo con i carichi che hai raggiunto.</p>
      <button class="btn primary" data-action="new-cycle">Inizia un nuovo ciclo</button>
    </section>`;
  }
  const backupWarn = needsBackup() ? `<div class="banner warn">Non fai un backup da un po'. <button class="btn small" data-action="backup">Fai backup</button></div>` : '';
  if (state.draft) return backupWarn + workoutView();

  const { week, day } = pr.cursor;
  const w = pr.weeks[week - 1];
  const d = pr.days[day];
  const items = d.slots.map((slot, i) => {
    const rx = prescription(pr, week, slot);
    const sg = suggest(state.sessions, slot.exId, rx);
    const ex = getExercise(slot.exId);
    return `<li><span class="num">${String(i + 1).padStart(2, '0')}</span><div>
      <div class="ex-name">${esc(ex.name)}</div>
      <div class="muted small">${rx.sets} × ${rx.repMin}–${rx.repMax} rip · ${rirText(rx.rir)}${sg.kg != null && !ex.bw ? ` · <b class="kg">${fmt(sg.kg)} kg</b>` : ''}</div></div></li>`;
  }).join('');
  return `${backupWarn}
  <section class="card">
    ${weekBadge(w)}
    <h2>${esc(d.name)}</h2>
    <label class="inline">Giorno
      <select data-action="pick-day">${pr.days.map((dd, i) => `<option value="${i}" ${i === day ? 'selected' : ''}>${i + 1}. ${esc(dd.name)}</option>`).join('')}</select>
    </label>
    <ul class="ex-list">${items}</ul>
    <button class="btn primary big" data-action="start">Inizia allenamento <span class="arrow">→</span></button>
  </section>
  ${w.deload ? `<p class="note">Settimana di scarico: meno serie e carichi più leggeri. Non saltarla: è qui che il corpo recupera e si adatta.</p>` : ''}`;
}

function rirText(rir) {
  return rir >= 4 ? 'molto lontano dal cedimento' : `${rir} rip. di riserva`;
}

function weekBadge(w) {
  return `<div class="badges">
    <span class="badge">Settimana ${w.n} di ${state.program.weeks.length}</span>
    <span class="badge phase-${w.phase}">${PHASES[w.phase].label}</span>
    ${w.deload ? '<span class="badge deload">Scarico</span>' : ''}
  </div>`;
}

function startWorkout() {
  const pr = state.program;
  const { week, day } = pr.cursor;
  const d = pr.days[day];
  state.draft = {
    week, day, startedAt: new Date().toISOString(),
    entries: d.slots.map((slot, i) => newEntry(slot, i, week)),
  };
  commit();
  window.scrollTo(0, 0);
}

function newEntry(slot, slotIndex, week) {
  const rx = prescription(state.program, week, slot);
  const sg = suggest(state.sessions, slot.exId, rx);
  return {
    exId: slot.exId, slotIndex,
    sets: Array.from({ length: rx.sets }, () => ({ kg: sg.kg ?? '', reps: '', done: false })),
  };
}

function workoutView() {
  const dr = state.draft;
  const pr = state.program;
  const w = pr.weeks[dr.week - 1];
  const d = pr.days[dr.day];
  const cards = dr.entries.map((en, ei) => {
    const slot = d.slots[en.slotIndex] || { exId: en.exId, baseSets: 3 };
    const ex = getExercise(en.exId);
    const rx = prescription(pr, dr.week, { ...slot, exId: en.exId });
    const sg = suggest(state.sessions, en.exId, rx);
    const alts = availableForPattern(ex.pattern, state.profile.equipment);
    const last = historyFor(state.sessions, en.exId, { includeDeload: true })[0];
    const lastTxt = last ? `Ultima volta: ${last.sets.map(s => `${ex.bw && !Number(s.kg) ? '' : fmt(s.kg) + '×'}${s.reps}`).join(', ')}` : '';
    const allDone = en.sets.length && en.sets.every(s => s.done);
    const nDone = en.sets.filter(s => s.done).length;
    return `<section class="card ex ${allDone ? 'done' : ''} ${fx.exDone === ei ? 'just-done' : ''}">
      ${allDone ? '<span class="stamp">Fatto</span>' : ''}
      <div class="ex-head">
        <div class="ex-title"><span class="num">${String(ei + 1).padStart(2, '0')}</span><h3>${esc(ex.name)}</h3><span class="count">${nDone}/${en.sets.length}</span></div>
        ${alts.length > 1 ? `<select class="swap" data-action="swap" data-e="${ei}" aria-label="Cambia esercizio">
          <option value="" selected>↔ Cambia esercizio…</option>
          ${alts.filter(a => a.id !== en.exId).map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}
        </select>` : ''}
      </div>
      <div class="target">${rx.sets} × ${rx.repMin}–${rx.repMax} ripetizioni · ${rirText(rx.rir)}</div>
      <p class="hint">${esc(sg.note)}</p>
      ${lastTxt ? `<p class="muted small">${esc(lastTxt)}</p>` : ''}
      <div class="sets">
        <div class="set-row head"><span>Serie</span><span>${ex.bw ? 'kg extra' : 'kg'}</span><span>Rip.</span><span></span></div>
        ${en.sets.map((s, si) => `<div class="set-row ${s.done ? 'ok' : ''} ${fx.ticked === `${ei}-${si}` ? 'just' : ''}">
          <span class="set-n">${si + 1}</span>
          <input type="text" inputmode="decimal" data-e="${ei}" data-s="${si}" data-f="kg" value="${esc(s.kg)}" placeholder="${sg.kg != null ? fmt(sg.kg) : (ex.bw ? '0' : 'kg')}" aria-label="Chili serie ${si + 1}">
          <input type="text" inputmode="numeric" data-e="${ei}" data-s="${si}" data-f="reps" value="${esc(s.reps)}" placeholder="${sg.reps}" aria-label="Ripetizioni serie ${si + 1}">
          <button class="tick" data-action="tick" data-e="${ei}" data-s="${si}" aria-label="Serie fatta">${s.done ? '✓' : ''}</button>
        </div>`).join('')}
      </div>
      <div class="row small-gap">
        <button class="btn small ghost" data-action="add-set" data-e="${ei}">+ Serie</button>
        ${en.sets.length > 1 ? `<button class="btn small ghost" data-action="del-set" data-e="${ei}">− Serie</button>` : ''}
      </div>
    </section>`;
  }).join('');
  const totSets = dr.entries.reduce((n, en) => n + en.sets.length, 0);
  const doneSets = dr.entries.reduce((n, en) => n + en.sets.filter(s => s.done).length, 0);
  const pct = totSets ? Math.round(doneSets / totSets * 100) : 0;
  return `<section class="card slim workout-head">${weekBadge(w)}<h2>${esc(d.name)}</h2>
    <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Serie completate">
      <i data-grow="${pct}" style="width:${lastWorkoutPct ?? pct}%"></i><span>${doneSets}/${totSets} serie</span>
    </div>
    <p class="muted small">Tocca ✓ quando finisci una serie: se lasci vuoti i campi, uso i valori suggeriti. Parte il timer di recupero.</p></section>
    ${cards}
    <div class="row">
      <button class="btn ghost" data-action="cancel-workout">Annulla</button>
      <button class="btn primary" data-action="finish">Termina e salva</button>
    </div>`;
}

function tickSet(ei, si) {
  const en = state.draft.entries[ei];
  const s = en.sets[si];
  if (!s.done) {
    const pr = state.program;
    const slot = pr.days[state.draft.day].slots[en.slotIndex] || { exId: en.exId, baseSets: 3 };
    const rx = prescription(pr, state.draft.week, { ...slot, exId: en.exId });
    const sg = suggest(state.sessions, en.exId, rx);
    const kg = (s.kg === '' || s.kg == null) ? (sg.kg != null ? String(sg.kg) : (getExercise(en.exId).bw ? '0' : '')) : s.kg;
    if (kg === '') { alert('Inserisci il carico usato (kg).'); return; }
    s.kg = kg;
    if (s.reps === '' || s.reps == null) s.reps = String(sg.reps);
    s.done = true;
    fx.ticked = `${ei}-${si}`;
    if (en.sets.every(x => x.done)) fx.exDone = ei;
    unlockAudio();
    // Precompila le serie successive con lo stesso carico.
    en.sets.slice(si + 1).forEach(n => { if (!n.done && (n.kg === '' || n.kg == null)) n.kg = s.kg; });
    const ex = getExercise(en.exId);
    startRest(ex.type === 'C' ? state.settings.restC : state.settings.restI);
  } else {
    s.done = false;
  }
  commit();
}

function finishWorkout() {
  const dr = state.draft;
  const pr = state.program;
  const entries = dr.entries.map(en => ({
    exId: en.exId,
    sets: en.sets
      .filter(s => s.done || num(s.reps) > 0)
      .map(s => ({ kg: num(s.kg) ?? 0, reps: Math.round(num(s.reps) || 0) }))
      .filter(s => s.reps > 0),
  })).filter(en => en.sets.length);
  if (!entries.length) {
    if (!confirm('Non hai registrato nessuna serie. Vuoi chiudere senza salvare?')) return;
    state.draft = null; stopRest(); commit(); return;
  }
  const notDone = dr.entries.reduce((n, en) => n + en.sets.filter(s => !s.done && !(num(s.reps) > 0)).length, 0);
  if (notDone && !confirm(`Ci sono ${notDone} serie non completate. Salvare comunque?`)) return;
  const w = pr.weeks[dr.week - 1];
  state.sessions.push({
    id: Date.now().toString(36),
    date: todayStr(),
    week: dr.week, day: dr.day, dayName: pr.days[dr.day].name,
    deload: !!w?.deload,
    programId: pr.createdAt,
    durationMin: Math.round((Date.now() - Date.parse(dr.startedAt)) / 60000),
    entries,
  });
  const c = pr.cursor;
  if (dr.week === c.week && dr.day === c.day) pr.cursor = nextCursor(pr, c);
  state.draft = null;
  stopRest();
  commit();
  toast('Allenamento salvato 💪');
}

// ---------- Timer di recupero ----------

function startRest(sec) {
  const fresh = !rest;
  rest = { endAt: Date.now() + sec * 1000, total: sec };
  fx.restFresh = fresh;
  clearInterval(restInterval);
  restInterval = setInterval(updateRest, 250);
}
function stopRest() { rest = null; clearInterval(restInterval); }
function restFraction() {
  return rest ? Math.max(0, Math.min(1, (rest.endAt - Date.now()) / (rest.total * 1000))) : 0;
}
function closeRestBar() {
  const bar = document.getElementById('restbar');
  if (!bar) return;
  bar.classList.add('leaving');
  setTimeout(() => bar.remove(), 220);
}
function restBar() {
  if (!rest) return '';
  const left = (rest.endAt - Date.now()) / 1000;
  return `<div class="restbar ${fx.restFresh ? 'fresh' : ''} ${left <= 10 ? 'urgent' : ''}" id="restbar">
    <i class="rest-progress" id="rest-progress" style="transform:scaleX(${restFraction()})"></i>
    <span>Recupero</span><b id="rest-time">${restLeft()}</b>
    <button class="btn small ghost" data-action="rest-add">+30 s</button>
    <button class="btn small" data-action="rest-skip">Chiudi</button></div>`;
}
function restLeft() {
  const s = Math.max(0, Math.ceil((rest.endAt - Date.now()) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function updateRest() {
  if (!rest) return;
  const el = document.getElementById('rest-time');
  if (el) el.textContent = restLeft();
  const prog = document.getElementById('rest-progress');
  if (prog) prog.style.transform = `scaleX(${restFraction()})`;
  document.getElementById('restbar')?.classList.toggle('urgent', rest.endAt - Date.now() <= 10000);
  if (Date.now() >= rest.endAt) {
    beep();
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    stopRest();
    closeRestBar();
    toast('Recupero finito: prossima serie!');
  }
}
let audioCtx;
// Su iPhone l'audio si può attivare solo durante un tocco: lo preparo quando segni una serie.
function unlockAudio() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* audio non disponibile */ }
}
function beep() {
  try {
    if (!audioCtx) return;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = 880; g.gain.value = 0.15;
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + 0.35);
  } catch { /* audio non disponibile */ }
}

// ---------- Calendario presenze ----------

const MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const STATUS_TEXT = {
  fatto: 'Presente: allenamento fatto',
  assente: 'Assente: era un giorno di allenamento',
  giustificato: 'Assenza giustificata',
  oggi: 'Oggi è giorno di allenamento',
  previsto: 'Giorno di allenamento previsto',
  riposo: 'Giorno di riposo',
  fuori: 'Prima dell\'inizio del programma',
};

function viewCalendar() {
  const now = new Date();
  if (!calMonth) calMonth = { y: now.getFullYear(), m: now.getMonth() };
  const ctx = buildContext(state, now);
  const grid = monthGrid(calMonth.y, calMonth.m);
  const st = attendanceStats(ctx);
  const ms = monthStats(ctx, grid);
  const isCurrent = calMonth.y === now.getFullYear() && calMonth.m === now.getMonth();
  const cells = grid.flat().map(key => {
    if (!key) return '<span class="cal-cell empty"></span>';
    const s = dayStatus(key, ctx);
    const day = Number(key.slice(8));
    return `<button class="cal-cell st-${s} ${key === calSel ? 'sel' : ''} ${key === ctx.todayKey ? 'today' : ''}" data-action="cal-day" data-date="${key}" aria-label="${day} ${MONTHS[calMonth.m]}: ${STATUS_TEXT[s]}">
      <span class="d">${day}</span>${s === 'fatto' ? '<i>✓</i>' : s === 'assente' ? '<i>✕</i>' : s === 'giustificato' ? '<i>G</i>' : ''}</button>`;
  }).join('');

  return `<section class="card stats att-stats">
      <div><b>${st.presenze}</b><span>presenze</span></div>
      <div><b>${st.assenze}</b><span>assenze</span></div>
      <div><b>${st.costanza}%</b><span>costanza</span></div>
      <div><b>${st.serie}</b><span>di fila</span></div>
    </section>
    <section class="card cal">
      <div class="cal-head">
        <button class="btn small ghost" data-action="cal-move" data-d="-1" aria-label="Mese precedente">‹</button>
        <h2>${MONTHS[calMonth.m]} ${calMonth.y}</h2>
        <button class="btn small ghost" data-action="cal-move" data-d="1" aria-label="Mese successivo">›</button>
      </div>
      <p class="muted small cal-sub">Questo mese: <b>${ms.presenze}</b> presenze · <b>${ms.assenze}</b> assenze${isCurrent ? '' : ' · <button class="link" data-action="cal-today">torna a oggi</button>'}</p>
      <div class="cal-grid">
        ${WEEKDAYS.map(([, l]) => `<span class="cal-wd">${l}</span>`).join('')}
        ${cells}
      </div>
      <div class="legend cal-legend">
        <span class="lg st-fatto">Presente</span><span class="lg st-assente">Assente</span><span class="lg st-giustificato">Giustificato</span><span class="lg st-previsto">Previsto</span>
      </div>
    </section>
    ${calSel ? dayPanel(calSel, ctx) : '<p class="note">Tocca un giorno per vedere cosa hai fatto o per segnare un\'assenza giustificata.</p>'}
    <p class="muted small">I giorni di allenamento si cambiano in Altro → Modifica profilo.</p>`;
}

function dayPanel(key, ctx) {
  const s = dayStatus(key, ctx);
  const sessions = state.sessions.filter(x => x.date === key);
  const mark = (state.attendance || {})[key];
  const past = key <= ctx.todayKey;
  const detail = sessions.map(x => `<div class="small"><b>${esc(x.dayName)}</b> · settimana ${x.week} · ${x.entries.length} esercizi, ${x.entries.reduce((n, e) => n + e.sets.length, 0)} serie</div>`).join('');
  const actions = [];
  if (past && !sessions.length) {
    if (s !== 'fatto') actions.push('<button class="btn small" data-action="att-set" data-v="fatto">Mi sono allenato</button>');
    if (s !== 'giustificato' && s !== 'riposo' && s !== 'fuori') actions.push('<button class="btn small ghost" data-action="att-set" data-v="giustificato">Assenza giustificata</button>');
    if (mark) actions.push('<button class="btn small ghost" data-action="att-set" data-v="">Togli segno</button>');
  }
  if (key === ctx.todayKey && s === 'oggi') actions.push('<button class="btn small primary" data-action="tab" data-tab="oggi">Vai all\'allenamento →</button>');
  return `<section class="card day-panel st-${s}">
    <h3>${fmtDate(key)}</h3>
    <p class="small"><span class="dot st-${s}"></span> ${STATUS_TEXT[s]}${mark === 'fatto' ? ' (segnato a mano)' : ''}</p>
    ${detail}
    ${actions.length ? `<div class="row small-gap wrap">${actions.join('')}</div>` : ''}
  </section>`;
}

// ---------- Programma ----------

let programWeekView = null;
function viewProgram() {
  const pr = state.program;
  const wn = programWeekView || Math.min(pr.cursor.week, pr.weeks.length);
  const w = pr.weeks[wn - 1];
  const timeline = pr.weeks.map(x => `<button class="wk phase-${x.phase} ${x.deload ? 'deload' : ''} ${x.n === wn ? 'sel' : ''} ${x.n < pr.cursor.week ? 'past' : ''}" data-action="view-week" data-w="${x.n}" aria-label="Settimana ${x.n}">${x.n}</button>`).join('');
  const days = pr.days.map(d => `<div class="card">
    <h3>${esc(d.name)}</h3>
    <ul class="plain">${d.slots.map(slot => {
      const rx = prescription(pr, wn, slot);
      return `<li><span>${esc(getExercise(slot.exId).name)}</span><span class="muted small">${rx.sets}×${rx.repMin}–${rx.repMax}</span></li>`;
    }).join('')}</ul></div>`).join('');
  const phasesUsed = [...new Set(pr.weeks.map(x => x.phase))];
  return `<section class="card">
    <h2>${esc(pr.splitName)}</h2>
    <p class="muted small">${pr.weeks.length} settimane · ${pr.days.length} allenamenti a settimana · iniziato il ${fmtDate(pr.createdAt.slice(0, 10))}</p>
    <div class="timeline">${timeline}</div>
    <div class="legend">${phasesUsed.map(p => `<span class="lg phase-${p}">${PHASES[p].label}</span>`).join('')}<span class="lg deload">Scarico</span></div>
  </section>
  <section class="card slim">${weekBadge(w)}
    <p class="small">${w.deload ? 'Settimana di scarico: circa metà delle serie e carichi ridotti per recuperare.' : esc(PHASES[w.phase].desc) + ` Fermati a circa ${w.rir} ripetizioni dal cedimento.`}</p>
  </section>
  ${days}
  <section class="card">
    <h3>Come funziona</h3>
    <ul class="small">
      <li><b>Sovraccarico progressivo:</b> quando fai il massimo delle ripetizioni in tutte le serie, l'app ti dice di aumentare il carico.</li>
      <li><b>Blocchi:</b> ogni blocco fa crescere gradualmente volume e impegno, poi c'è una settimana di scarico.</li>
      <li><b>Tecnica prima del carico:</b> se un esercizio ti dà dolore, fermati o cambialo (nell'allenamento puoi sceglierne un altro).</li>
    </ul>
  </section>`;
}

// ---------- Progressi ----------

function viewProgress() {
  const pr = state.program;
  const sorted = [...state.weights].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0], lastW = sorted.at(-1);
  const ma = movingAverage(state.weights);
  const t = targets(state.profile, currentWeight(), state.settings.kcalAdjust);
  // La linea obiettivo parte dall'ultima pesata prima dell'inizio del programma (o dalla prima disponibile).
  const progStart = pr.createdAt.slice(0, 10);
  const anchor = [...sorted].reverse().find(w => w.date <= progStart) || first;
  const start = anchor ? Date.parse(anchor.date + 'T12:00:00') : Date.now();
  const startKg = anchor?.kg ?? state.profile.weight;
  const midGain = (t.weeklyGain[0] + t.weeklyGain[1]) / 2;
  const endT = Math.max(Date.now(), lastW ? Date.parse(lastW.date + 'T12:00:00') : 0);
  const targetLine = [{ t: start, y: startKg }, { t: endT, y: startKg + midGain * (endT - start) / (7 * 86400000) }];
  const weightChart = lineChart([
    { points: ma.map(p => ({ t: Date.parse(p.date + 'T12:00:00'), y: p.kg })), cls: 'c-raw', dots: true, label: 'Pesate' },
    { points: ma.map(p => ({ t: Date.parse(p.date + 'T12:00:00'), y: p.avg })), cls: 'c-avg', label: 'Media 7 giorni' },
    { points: targetLine, cls: 'c-target', label: 'Obiettivo' },
  ], { unit: 'kg' });

  const exIds = [...new Set(state.sessions.flatMap(s => s.entries.map(e => e.exId)))];
  if (!progressEx || !exIds.includes(progressEx)) progressEx = exIds[0] || null;
  let exChart = '<p class="muted small">Registra qualche allenamento per vedere i progressi sugli esercizi.</p>';
  if (progressEx) {
    const ex = getExercise(progressEx);
    const hist = historyFor(state.sessions, progressEx, { includeDeload: true }).reverse();
    const useReps = ex.bw && hist.every(h => h.sets.every(s => !Number(s.kg)));
    const pts = hist.map(h => ({ t: Date.parse(h.date + 'T12:00:00'), y: useReps ? Math.max(...h.sets.map(s => s.reps)) : e1rm(h.sets) }));
    exChart = `<select data-action="progress-ex">${exIds.map(id => `<option value="${id}" ${id === progressEx ? 'selected' : ''}>${esc(getExercise(id).name)}</option>`).join('')}</select>
      ${lineChart([{ points: pts, cls: 'c-avg', dots: true, label: useReps ? 'Ripetizioni migliori' : 'Massimale stimato (kg)' }])}
      <p class="muted small">${useReps ? 'Miglior serie per allenamento.' : 'Stima del massimale dalla serie migliore (formula di Epley): serve a vedere la tendenza, non è un test.'}</p>`;
  }

  // Solo gli allenamenti del programma attuale (i cicli precedenti restano nello storico).
  const cycle = state.sessions.filter(s => !s.programId || s.programId === pr.createdAt);
  const weeklySets = pr.weeks.map(w => ({
    label: String(w.n),
    v: cycle.filter(s => s.week === w.n).reduce((n, s) => n + s.entries.reduce((m, e) => m + e.sets.length, 0), 0),
    cls: w.deload ? 'bar deload' : 'bar',
  })).slice(0, Math.max(pr.cursor.week, 1));

  const hist = [...state.sessions].reverse().slice(0, 30).map(s => `
    <li>
      <button class="hist-head" data-action="toggle-hist" data-id="${s.id}">
        <span>${fmtDate(s.date)} · ${esc(s.dayName)}</span><span class="muted small">Sett. ${s.week}${s.deload ? ' · scarico' : ''}</span>
      </button>
      ${historyOpen === s.id ? `<div class="hist-body">${s.entries.map(e => `<div><b>${esc(getExercise(e.exId).name)}</b>: ${e.sets.map(x => `${fmt(x.kg)}×${x.reps}`).join(', ')}</div>`).join('')}
        ${s.durationMin ? `<div class="muted small">Durata: ${s.durationMin} min</div>` : ''}
        <button class="btn small danger" data-action="del-session" data-id="${s.id}">Elimina</button></div>` : ''}
    </li>`).join('');

  const totalSessions = pr.weeks.length * pr.days.length;
  return `<section class="card stats">
      <div><b>${state.sessions.length}</b><span>allenamenti</span></div>
      <div><b>${Math.min(pr.cursor.week, pr.weeks.length)}/${pr.weeks.length}</b><span>settimana</span></div>
      <div><b>${lastW && first ? (lastW.kg - first.kg >= 0 ? '+' : '') + fmt(lastW.kg - first.kg) : '0'} kg</b><span>peso</span></div>
    </section>
    <section class="card"><h3>Peso corporeo</h3>${weightChart}
      <p class="muted small">Il peso oscilla di giorno in giorno: guarda la media a 7 giorni.</p></section>
    <section class="card"><h3>Forza per esercizio</h3>${exChart}</section>
    <section class="card"><h3>Serie per settimana</h3>${barChart(weeklySets)}
      <p class="muted small">In questo programma: ${cycle.length} allenamenti su ${totalSessions} previsti.</p></section>
    <section class="card"><h3>Storico</h3>${hist ? `<ul class="hist">${hist}</ul>` : '<p class="muted small">Nessun allenamento ancora.</p>'}</section>`;
}

// ---------- Nutrizione ----------

function viewNutrition() {
  const w = currentWeight();
  const t = targets(state.profile, w, state.settings.kcalAdjust);
  const rate = trend(state.weights);
  const adv = adjustmentAdvice(rate, t.weeklyGain);
  const recent = [...state.weights].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  const adj = state.settings.kcalAdjust;
  return `<section class="card">
    <h2>Obiettivo giornaliero</h2>
    <div class="big-num">${fmt(t.kcal, 0)} <small>kcal</small></div>
    <div class="macros">
      <div><b>${t.protein} g</b><span>proteine</span></div>
      <div><b>${t.carbs} g</b><span>carboidrati</span></div>
      <div><b>${t.fat} g</b><span>grassi</span></div>
    </div>
    <p class="muted small">Stima del tuo fabbisogno: circa ${fmt(t.tdee, 0)} kcal + un piccolo surplus per costruire muscolo${adj ? ` (correzione manuale ${adj > 0 ? '+' : ''}${adj} kcal)` : ''}. Proteine: ${t.protein} g (va bene tra ${t.proteinRange[0]} e ${t.proteinRange[1]} g).</p>
    <p class="small">Aumento di peso previsto: <b>${fmt(t.weeklyGain[0], 2)}–${fmt(t.weeklyGain[1], 2)} kg a settimana</b>. Più veloce di così di solito significa più grasso, non più muscolo.</p>
    <div class="row small-gap">
      <button class="btn small ghost" data-action="kcal" data-d="-50">−50 kcal</button>
      <button class="btn small ghost" data-action="kcal" data-d="50">+50 kcal</button>
      ${adj ? '<button class="btn small ghost" data-action="kcal-reset">Azzera</button>' : ''}
    </div>
  </section>
  <section class="card">
    <h3>Registra il peso</h3>
    <p class="muted small">Pesati al mattino, dopo il bagno e prima di mangiare, 3–7 volte a settimana.</p>
    <form id="weight-form" class="row">
      <input name="date" type="date" value="${todayStr()}" max="${todayStr()}" aria-label="Data">
      <input name="kg" type="text" inputmode="decimal" placeholder="kg" required aria-label="Peso in kg" class="w-kg">
      <button class="btn primary" type="submit">Salva</button>
    </form>
    <div class="banner ${adv.delta ? 'warn' : 'info'}">${esc(adv.text)}
      ${adv.delta && !adviceRecentlyApplied() ? `<button class="btn small" data-action="kcal" data-advice="1" data-d="${adv.delta}">Applica ${adv.delta > 0 ? '+' : ''}${adv.delta} kcal</button>` : ''}</div>
    <ul class="plain">${recent.map(x => `<li><span>${fmtDate(x.date)}</span><span><b>${fmt(x.kg)} kg</b> <button class="link danger" data-action="del-weight" data-date="${x.date}" aria-label="Elimina">✕</button></span></li>`).join('')}</ul>
  </section>
  <section class="card">
    <h3>Consigli generali</h3>
    <ul class="small">
      <li>Distribuisci le proteine in 3–5 pasti (carne, pesce, uova, latticini, legumi, tofu).</li>
      <li>Basa i pasti su cibi semplici: cereali, patate, frutta, verdura, olio d'oliva, frutta secca.</li>
      <li>Se fai fatica a mangiare abbastanza, aggiungi spuntini facili: yogurt, latte, pane e burro d'arachidi, frutta secca.</li>
      <li>Dormi 7–9 ore: il recupero conta quanto l'allenamento.</li>
      <li>Bevi regolarmente durante la giornata.</li>
    </ul>
    <p class="note">Sono stime generali per persone adulte e in salute, non un piano alimentare medico. Se hai patologie, disturbi alimentari o segui terapie, rivolgiti a un medico o a un dietista.</p>
  </section>`;
}

// ---------- Altro ----------

function viewMore() {
  if (editingProfile) return profileForm(state.profile);
  if (editingTheme) return themeEditor();
  const p = state.profile;
  const lb = state.settings.lastBackup;
  return `<section class="card">
    <h3>Stile grafico</h3>
    <p class="small">Cambia colori, bordi, ombre, angoli, caratteri e modalità scura. Vedi subito il risultato.</p>
    <button class="btn primary" data-action="edit-theme">Personalizza stile</button>
  </section>
  <section class="card">
    <h3>Backup dei dati</h3>
    <p class="small">I dati sono salvati solo su questo telefono. Fai un backup ogni tanto e salvalo in File / iCloud Drive: se cancelli l'app o i dati di Safari, lo puoi ripristinare.</p>
    <p class="muted small">Ultimo backup: ${lb ? fmtDate(lb.slice(0, 10)) : 'mai'}</p>
    <div class="col">
      <button class="btn primary" data-action="backup">Esporta backup (.json)</button>
      <label class="btn ghost file-btn">Ripristina da backup<input type="file" accept="application/json,.json" data-action="import" hidden></label>
      <button class="btn ghost" data-action="csv">Esporta per Excel (.csv)</button>
    </div>
  </section>
  ${cloudCard()}
  <section class="card">
    <h3>Profilo</h3>
    <p class="small">${p.sex === 'F' ? 'Donna' : 'Uomo'}, ${p.age} anni, ${p.height} cm · ${p.experience} · ${p.days} giorni/settimana · ${p.weeks} settimane</p>
    <button class="btn ghost" data-action="edit-profile">Modifica profilo</button>
  </section>
  <section class="card">
    <h3>Recupero tra le serie</h3>
    <div class="grid2">
      <label>Esercizi multiarticolari (s)<input type="number" inputmode="numeric" data-setting="restC" value="${state.settings.restC}"></label>
      <label>Esercizi di isolamento (s)<input type="number" inputmode="numeric" data-setting="restI" value="${state.settings.restI}"></label>
    </div>
  </section>
  <section class="card">
    <h3>Programma</h3>
    <p class="small">Rigenera il programma da capo con il profilo attuale. Lo storico resta.</p>
    <button class="btn ghost" data-action="new-cycle">Ricomincia il programma</button>
  </section>
  <section class="card">
    <h3>App</h3>
    <p class="small">Versione ${APP_VERSION}. Funziona anche offline.</p>
    <button class="btn ghost" data-action="check-update">Controlla aggiornamenti</button>
  </section>
  <section class="card">
    <h3>Avvertenze</h3>
    <p class="small">Questa app dà indicazioni generali di allenamento e alimentazione per adulti in salute. Non è un dispositivo medico e non sostituisce medico, dietista o allenatore. Se senti dolore, vertigini o malessere, fermati.</p>
  </section>
  <section class="card">
    <button class="btn danger" data-action="wipe">Cancella tutti i dati</button>
  </section>`;
}

// ---------- Editor dello stile ----------

function themeEditor() {
  const t = normalize(state.settings.theme);
  const sw = (key, list) => `<div class="swatches">${list.map(c =>
    `<button class="sw ${t[key] === c ? 'sel' : ''}" style="background:${c}" data-action="theme-set" data-key="${key}" data-val="${c}" aria-label="Colore ${c}"></button>`).join('')}
    <input type="color" value="${t[key]}" data-theme="${key}" aria-label="Colore personalizzato"></div>`;
  const range = (key, label, min, max, step, unit) => `
    <div class="range-row"><span>${label}</span><output id="out-${key}">${fmtTheme(key, t[key])}</output></div>
    <input type="range" min="${min}" max="${max}" step="${step}" value="${t[key]}" data-theme="${key}" aria-label="${label}">`;
  const seg = (key, options) => `<div class="seg">${options.map(([val, label]) =>
    `<button class="chip ${String(t[key]) === String(val) ? 'sel' : ''}" data-action="theme-set" data-key="${key}" data-val="${val}">${label}</button>`).join('')}</div>`;
  const check = (key, label) => `<label class="check"><input type="checkbox" data-theme="${key}" ${t[key] ? 'checked' : ''}> ${label}</label>`;
  return `<div class="theme-ed">
  <section class="card theme-sticky slim">
    <div class="preview">
      <div class="badges"><span class="badge">Anteprima</span><span class="badge phase-accumulo">Accumulo</span></div>
      <div class="set-row ok"><span class="set-n">1</span><input value="60" aria-label="kg" readonly><input value="10" aria-label="ripetizioni" readonly><button class="tick" tabindex="-1">✓</button></div>
      <button class="btn primary" tabindex="-1">Inizia allenamento</button>
    </div>
  </section>
  <section class="card">
    <h3>Colore principale</h3>
    ${sw('accent', ACCENTS)}
    <h3 style="margin-top:14px">Colore secondario</h3>
    <p class="muted small">Fasi del programma e avvisi.</p>
    ${sw('hot', HOTS)}
  </section>
  <section class="card">
    <h3>Forme</h3>
    ${range('bw', 'Spessore bordi', 1, 6, 1)}
    ${range('sh', 'Ombra', 0, 12, 1)}
    ${range('radius', 'Angoli arrotondati', 0, 28, 2)}
  </section>
  <section class="card">
    <h3>Testo</h3>
    ${range('fs', 'Grandezza', 0.9, 1.25, 0.05)}
    <p class="muted small" style="margin-top:12px">Carattere</p>
    ${seg('font', Object.entries(FONTS).map(([k, f]) => [k, f.label]))}
    <p class="muted small" style="margin-top:12px">Maiuscolo</p>
    ${check('upTitles', 'Titoli')}
    ${check('upButtons', 'Pulsanti ed etichette')}
    ${check('upNav', 'Menu in basso')}
  </section>
  <section class="card">
    <h3>Modalità</h3>
    ${seg('mode', [['auto', 'Come il telefono'], ['light', 'Sempre chiara'], ['dark', 'Sempre scura']])}
  </section>
  <div class="row">
    <button class="btn ghost" data-action="theme-reset">Ripristina</button>
    <button class="btn primary" data-action="theme-done">Fatto</button>
  </div>
  </div>`;
}

function fmtTheme(key, v) {
  if (key === 'fs') return Math.round(v * 100) + '%';
  return v + ' px';
}

function setTheme(key, raw) {
  const t = normalize(state.settings.theme);
  const v = typeof THEME_DEFAULT[key] === 'number' ? Number(raw) : typeof THEME_DEFAULT[key] === 'boolean' ? !!raw : raw;
  state.settings.theme = { ...t, [key]: v };
  applyTheme(state.settings.theme);
}

let themeSaveTimer = null;
function saveThemeSoon() {
  clearTimeout(themeSaveTimer);
  themeSaveTimer = setTimeout(persist, 400);
}

function cloudCard() {
  const u = cloud.cloudUser();
  if (u) {
    return `<section class="card">
      <h3>Backup nel cloud</h3>
      <p class="small">Collegato come <b>${esc(u.email)}</b>. Dopo ogni allenamento o pesata salvo una copia online in automatico (quando c'è connessione).</p>
      <p class="muted small">Ultima copia online: ${u.lastSync ? new Date(u.lastSync).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }) : 'mai'}</p>
      <div class="col">
        <button class="btn primary" data-action="cloud-up">Salva ora nel cloud</button>
        <button class="btn ghost" data-action="cloud-down">Ripristina dal cloud</button>
        <button class="btn ghost" data-action="cloud-out">Esci</button>
      </div>
    </section>`;
  }
  return `<section class="card">
    <h3>Backup nel cloud (facoltativo)</h3>
    <p class="small">Con un account gratuito i tuoi dati vengono copiati online: se cambi telefono li recuperi. Senza account l'app funziona lo stesso.</p>
    <form id="cloud-form">
      <label>Email<input name="email" type="email" autocomplete="username" required></label>
      <label>Password (almeno 8 caratteri)<input name="password" type="password" autocomplete="current-password" minlength="8" required></label>
      <div class="row">
        <button class="btn ghost" type="submit" value="signup">Crea account</button>
        <button class="btn primary" type="submit" value="signin">Accedi</button>
      </div>
    </form>
  </section>`;
}

async function cloudSubmit(form, mode) {
  const fd = new FormData(form);
  const email = String(fd.get('email')).trim(), password = String(fd.get('password'));
  try {
    if (mode === 'signup') {
      const r = await cloud.signUp(email, password);
      if (r === 'confirm') { alert('Ti ho mandato un\'email: apri il link per confermare l\'account, poi torna qui e tocca "Accedi".'); return; }
    } else {
      await cloud.signIn(email, password);
    }
    const remote = await cloud.download();
    if (remote && confirm(`C'è già un backup online del ${new Date(remote.updated_at).toLocaleDateString('it-IT')}. Vuoi ripristinarlo su questo telefono? (Annulla = tieni i dati di questo telefono e li salvo online)`)) {
      state = validateImport({ app: 'palestra', data: remote.data });
      save(state);
    } else {
      await cloud.upload(state, APP_VERSION);
    }
    render();
    toast('Backup nel cloud attivo');
  } catch (err) { alert(err.message); }
}

// Dopo aver applicato un consiglio sulle calorie aspetto 2 settimane: la tendenza del peso ci mette un po' a cambiare.
function adviceRecentlyApplied() {
  const t = state.settings.adviceAppliedAt;
  return t && Date.now() - Date.parse(t) < 14 * 86400000;
}

function needsBackup() {
  if (state.sessions.length < 3) return false;
  if (cloud.cloudUser()?.lastSync && Date.now() - Date.parse(cloud.cloudUser().lastSync) < 14 * 86400000) return false;
  const lb = state.settings.lastBackup;
  return !lb || Date.now() - Date.parse(lb) > 14 * 86400000;
}

// ---------- Eventi ----------

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('leaving'), 2300);
  setTimeout(() => t.remove(), 2600);
}

$app.addEventListener('click', async e => {
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
  const a = el.dataset.action;
  const ei = Number(el.dataset.e), si = Number(el.dataset.s);
  switch (a) {
    case 'tab': tab = el.dataset.tab; editingProfile = false; editingTheme = false; programWeekView = null; render(); window.scrollTo(0, 0); break;
    case 'preset': {
      const eq = EQUIPMENT_PRESETS[el.dataset.preset];
      document.querySelectorAll('input[name="eq"]').forEach(c => { c.checked = eq.includes(c.value); });
      break;
    }
    case 'cancel-profile': editingProfile = false; render(); break;
    case 'edit-profile': editingProfile = true; render(); window.scrollTo(0, 0); break;
    case 'edit-theme': editingTheme = true; render(); window.scrollTo(0, 0); break;
    case 'theme-set': setTheme(el.dataset.key, el.dataset.val); persist(); render(); break;
    case 'theme-reset':
      if (confirm('Tornare allo stile Brutalista originale?')) { state.settings.theme = { ...THEME_DEFAULT }; persist(); render(); }
      break;
    case 'theme-done': editingTheme = false; persist(); render(); window.scrollTo(0, 0); toast('Stile salvato'); break;
    case 'start': startWorkout(); break;
    case 'tick': tickSet(ei, si); break;
    case 'add-set': {
      const sets = state.draft.entries[ei].sets;
      const prev = sets.at(-1);
      sets.push({ kg: prev ? prev.kg : '', reps: '', done: false });
      commit(); break;
    }
    case 'del-set': state.draft.entries[ei].sets.pop(); commit(); break;
    case 'cancel-workout':
      if (confirm('Annullare l\'allenamento? Le serie inserite andranno perse.')) { state.draft = null; stopRest(); commit(); }
      break;
    case 'finish': finishWorkout(); break;
    case 'rest-add': if (rest) rest.endAt += 30000; updateRest(); break;
    case 'rest-skip': stopRest(); closeRestBar(); break;
    case 'view-week': programWeekView = Number(el.dataset.w); render(); break;
    case 'cal-move': {
      const d = new Date(calMonth.y, calMonth.m + Number(el.dataset.d), 1);
      calMonth = { y: d.getFullYear(), m: d.getMonth() }; calSel = null; render(); break;
    }
    case 'cal-today': calMonth = null; calSel = toKey(new Date()); render(); break;
    case 'cal-day': calSel = calSel === el.dataset.date ? null : el.dataset.date; render(); break;
    case 'att-set': {
      state.attendance = { ...(state.attendance || {}) };
      if (el.dataset.v) state.attendance[calSel] = el.dataset.v; else delete state.attendance[calSel];
      commit(); toast(el.dataset.v === 'fatto' ? 'Segnato come presente' : el.dataset.v ? 'Assenza giustificata' : 'Segno tolto');
      break;
    }
    case 'toggle-hist': historyOpen = historyOpen === el.dataset.id ? null : el.dataset.id; render(); break;
    case 'del-session':
      if (confirm('Eliminare questo allenamento dallo storico?')) { state.sessions = state.sessions.filter(s => s.id !== el.dataset.id); commit(); }
      break;
    case 'kcal':
      state.settings.kcalAdjust += Number(el.dataset.d);
      if (el.dataset.advice) state.settings.adviceAppliedAt = new Date().toISOString();
      commit(); toast('Obiettivo calorie aggiornato'); break;
    case 'kcal-reset': state.settings.kcalAdjust = 0; commit(); break;
    case 'del-weight':
      if (confirm('Eliminare questa pesata?')) { state.weights = state.weights.filter(w => w.date !== el.dataset.date); commit(); }
      break;
    case 'backup':
      if (await exportBackup(state)) { state.settings.lastBackup = new Date().toISOString(); commit(); }
      break;
    case 'csv': exportCSV(state); break;
    case 'new-cycle':
      if (confirm('Ricominciare il programma dalla settimana 1? Lo storico e i pesi restano.')) {
        state.program = generateProgram(state.profile); state.draft = null; tab = 'oggi'; commit();
      }
      break;
    case 'cloud-up':
      try { await cloud.upload(state, APP_VERSION); render(); toast('Salvato nel cloud'); } catch (err) { alert(err.message); }
      break;
    case 'cloud-down':
      try {
        const remote = await cloud.download();
        if (!remote) { alert('Non c\'è ancora nessun backup online.'); break; }
        if (confirm(`Ripristinare il backup online del ${new Date(remote.updated_at).toLocaleString('it-IT')}? I dati di questo telefono verranno sostituiti.`)) {
          state = validateImport({ app: 'palestra', data: remote.data }); save(state); tab = 'oggi'; render(); toast('Backup ripristinato');
        }
      } catch (err) { alert(err.message); }
      break;
    case 'cloud-out':
      if (confirm('Scollegare il backup nel cloud? I dati restano sul telefono e online.')) { cloud.signOut(); render(); }
      break;
    case 'check-update': checkUpdate(true); break;
    case 'apply-update':
      if (updateReady) { reloadOnUpdate = true; updateReady.postMessage('skipWaiting'); }
      break;
    case 'wipe':
      if (confirm('Cancellare TUTTI i dati? Fai prima un backup se vuoi conservarli.') && confirm('Sicuro? Non si può annullare.')) {
        stopRest(); state = emptyState(); persist(); tab = 'oggi'; render();
      }
      break;
  }
});

$app.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.theme) {
    // Cambio dal vivo, senza ridisegnare la pagina (il cursore resta dov'è).
    const key = el.dataset.theme;
    setTheme(key, el.type === 'checkbox' ? el.checked : el.value);
    const out = document.getElementById('out-' + key);
    if (out) out.textContent = fmtTheme(key, Number(el.value));
    document.querySelectorAll(`.sw[data-key="${key}"]`).forEach(b => b.classList.toggle('sel', b.dataset.val === el.value));
    saveThemeSoon();
    return;
  }
  if (el.dataset.f && state.draft) {
    const s = state.draft.entries[Number(el.dataset.e)].sets[Number(el.dataset.s)];
    s[el.dataset.f] = el.value.replace(',', '.');
    persist();
  }
});

$app.addEventListener('change', async e => {
  const el = e.target;
  if (el.name === 'days') {
    // Propone i giorni della settimana adatti al nuovo numero di allenamenti.
    const def = plannedWeekdays({ days: Number(el.value) });
    document.querySelectorAll('input[name="wd"]').forEach(c => { c.checked = def.includes(Number(c.value)); });
    return;
  }
  if (el.name === 'weeksPreset') {
    document.getElementById('weeks-custom').classList.toggle('hidden', el.value !== 'altro');
    return;
  }
  if (el.dataset.setting) {
    const v = Math.round(num(el.value));
    if (v >= 15 && v <= 600) { state.settings[el.dataset.setting] = v; persist(); toast('Salvato'); }
    return;
  }
  switch (el.dataset.action) {
    case 'pick-day': state.program.cursor.day = Number(el.value); commit(); break;
    case 'swap': {
      if (!el.value) return;
      const ei = Number(el.dataset.e);
      const en = state.draft.entries[ei];
      if (en.sets.some(s => s.done) && !confirm('Hai già segnato delle serie di questo esercizio: cambiandolo andranno perse. Continuare?')) { el.value = ''; return; }
      const slot = state.program.days[state.draft.day].slots[en.slotIndex];
      if (slot) slot.exId = el.value; // la scelta vale anche per le prossime settimane
      state.draft.entries[ei] = newEntry(slot || { exId: el.value, baseSets: 3 }, en.slotIndex, state.draft.week);
      commit(); break;
    }
    case 'progress-ex': progressEx = el.value; render(); break;
    case 'import': {
      const file = el.files[0];
      if (!file) return;
      try {
        const data = validateImport(await readFile(file));
        if (confirm('Ripristinare questo backup? I dati attuali su questo telefono verranno sostituiti.')) {
          state = data; persist(); tab = 'oggi'; render(); toast('Backup ripristinato');
        }
      } catch (err) { alert(err.message); }
      el.value = '';
      break;
    }
  }
});

$app.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'profile-form') saveProfile(e.target);
  if (e.target.id === 'cloud-form') cloudSubmit(e.target, e.submitter?.value || 'signin');
  if (e.target.id === 'weight-form') {
    const fd = new FormData(e.target);
    const kg = num(fd.get('kg'));
    const date = fd.get('date') || todayStr();
    if (!(kg > 30 && kg < 300)) { alert('Inserisci un peso valido in kg.'); return; }
    state.weights = state.weights.filter(w => w.date !== date).concat({ date, kg });
    commit();
    toast('Peso salvato');
  }
});

// ---------- Service worker e aggiornamenti ----------

async function checkUpdate(manual) {
  if (!('serviceWorker' in navigator)) { if (manual) alert('Aggiornamenti automatici non disponibili in questo browser.'); return; }
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return;
  try { await reg.update(); } catch { if (manual) alert('Sei offline: riprova quando hai connessione.'); return; }
  // Se una nuova versione si sta ancora scaricando, aspetto che finisca prima di rispondere.
  const nw = reg.installing;
  if (nw) await new Promise(res => { nw.addEventListener('statechange', () => { if (nw.state !== 'installing') res(); }); });
  if (reg.waiting) { updateReady = reg.waiting; render(); }
  else if (manual) toast('Hai già l\'ultima versione');
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) { updateReady = reg.waiting; render(); }
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) { updateReady = nw; render(); }
      });
    });
  });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Ricarico solo quando hai toccato "Aggiorna" (non al primo avvio, per non perdere un modulo a metà).
    if (reloading || !reloadOnUpdate) return;
    reloading = true;
    location.reload();
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(false); });
}

render();
