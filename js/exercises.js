// Libreria esercizi.
// req: attrezzatura necessaria (tutte le voci devono essere disponibili). [] = corpo libero.
// inc: incremento di carico suggerito in kg (0 = si progredisce con ripetizioni / varianti).
// bw: esercizio a corpo libero (il "kg" registrato è il carico aggiunto, es. zaino).

export const EQUIPMENT = [
  { id: 'bilanciere', label: 'Bilanciere, dischi e rack' },
  { id: 'manubri', label: 'Manubri' },
  { id: 'panca', label: 'Panca' },
  { id: 'macchine', label: 'Macchine e cavi' },
  { id: 'sbarra', label: 'Sbarra per trazioni' },
  { id: 'elastici', label: 'Elastici' },
];

export const EQUIPMENT_PRESETS = {
  palestra: ['bilanciere', 'manubri', 'panca', 'macchine', 'sbarra', 'elastici'],
  casa_manubri: ['manubri', 'panca', 'elastici'],
  corpo_libero: [],
};

export const PATTERNS = {
  squat: 'Squat',
  hinge: 'Stacco / anca',
  lunge: 'Affondi / una gamba',
  quad: 'Quadricipiti (isolamento)',
  ham: 'Femorali (isolamento)',
  glute: 'Glutei',
  calf: 'Polpacci',
  hpush: 'Spinta orizzontale',
  ipush: 'Spinta inclinata',
  vpush: 'Spinta verticale',
  hpull: 'Tirata orizzontale',
  vpull: 'Tirata verticale',
  lateral: 'Deltoidi laterali',
  fly: 'Pettorali (isolamento)',
  biceps: 'Bicipiti',
  triceps: 'Tricipiti',
  core: 'Addome',
};

// Ordine all'interno di ogni schema = preferenza.
export const EXERCISES = [
  // squat
  { id: 'back_squat', name: 'Squat con bilanciere', pattern: 'squat', type: 'C', req: ['bilanciere'], inc: 2.5 },
  { id: 'leg_press', name: 'Leg press', pattern: 'squat', type: 'C', req: ['macchine'], inc: 5 },
  { id: 'goblet_squat', name: 'Goblet squat con manubrio', pattern: 'squat', type: 'C', req: ['manubri'], inc: 2 },
  { id: 'bw_squat', name: 'Squat a corpo libero (lento, con zaino)', pattern: 'squat', type: 'C', req: [], inc: 0, bw: true },
  // hinge
  { id: 'rdl', name: 'Stacco rumeno con bilanciere', pattern: 'hinge', type: 'C', req: ['bilanciere'], inc: 2.5 },
  { id: 'db_rdl', name: 'Stacco rumeno con manubri', pattern: 'hinge', type: 'C', req: ['manubri'], inc: 2 },
  { id: 'sl_rdl_bw', name: 'Stacco rumeno a una gamba (con zaino)', pattern: 'hinge', type: 'C', req: [], inc: 0, bw: true },
  // lunge
  { id: 'bulgarian_db', name: 'Split squat bulgaro con manubri', pattern: 'lunge', type: 'C', req: ['manubri'], inc: 2 },
  { id: 'walking_lunge_bb', name: 'Affondi con bilanciere', pattern: 'lunge', type: 'C', req: ['bilanciere'], inc: 2.5 },
  { id: 'bulgarian_bw', name: 'Split squat bulgaro a corpo libero', pattern: 'lunge', type: 'C', req: [], inc: 0, bw: true },
  // quad
  { id: 'leg_ext', name: 'Leg extension', pattern: 'quad', type: 'I', req: ['macchine'], inc: 2.5 },
  { id: 'step_up_db', name: 'Step-up con manubri', pattern: 'quad', type: 'I', req: ['manubri'], inc: 2 },
  { id: 'step_up_bw', name: 'Step-up su gradino', pattern: 'quad', type: 'I', req: [], inc: 0, bw: true },
  // ham
  { id: 'leg_curl', name: 'Leg curl', pattern: 'ham', type: 'I', req: ['macchine'], inc: 2.5 },
  { id: 'slider_curl', name: 'Leg curl a terra con asciugamano', pattern: 'ham', type: 'I', req: [], inc: 0, bw: true },
  // glute
  { id: 'hip_thrust', name: 'Hip thrust con bilanciere', pattern: 'glute', type: 'C', req: ['bilanciere', 'panca'], inc: 2.5 },
  { id: 'hip_thrust_db', name: 'Hip thrust con manubrio', pattern: 'glute', type: 'C', req: ['manubri'], inc: 2 },
  { id: 'glute_bridge', name: 'Ponte glutei a una gamba', pattern: 'glute', type: 'C', req: [], inc: 0, bw: true },
  // calf
  { id: 'calf_machine', name: 'Calf raise alla macchina', pattern: 'calf', type: 'I', req: ['macchine'], inc: 5 },
  { id: 'calf_db', name: 'Calf raise in piedi con manubri', pattern: 'calf', type: 'I', req: ['manubri'], inc: 2 },
  { id: 'calf_bw', name: 'Calf raise su gradino', pattern: 'calf', type: 'I', req: [], inc: 0, bw: true },
  // hpush
  { id: 'bench', name: 'Panca piana con bilanciere', pattern: 'hpush', type: 'C', req: ['bilanciere', 'panca'], inc: 2.5 },
  { id: 'db_bench', name: 'Panca piana con manubri', pattern: 'hpush', type: 'C', req: ['manubri', 'panca'], inc: 2 },
  { id: 'chest_press', name: 'Chest press', pattern: 'hpush', type: 'C', req: ['macchine'], inc: 2.5 },
  { id: 'floor_press', name: 'Floor press con manubri', pattern: 'hpush', type: 'C', req: ['manubri'], inc: 2 },
  { id: 'pushup', name: 'Piegamenti (push-up)', pattern: 'hpush', type: 'C', req: [], inc: 0, bw: true },
  // ipush
  { id: 'incline_db', name: 'Panca inclinata con manubri', pattern: 'ipush', type: 'C', req: ['manubri', 'panca'], inc: 2 },
  { id: 'incline_bench', name: 'Panca inclinata con bilanciere', pattern: 'ipush', type: 'C', req: ['bilanciere', 'panca'], inc: 2.5 },
  { id: 'pushup_decline', name: 'Piegamenti con piedi rialzati', pattern: 'ipush', type: 'C', req: [], inc: 0, bw: true },
  // vpush
  { id: 'ohp', name: 'Lento avanti con bilanciere', pattern: 'vpush', type: 'C', req: ['bilanciere'], inc: 2.5 },
  { id: 'db_ohp', name: 'Lento con manubri', pattern: 'vpush', type: 'C', req: ['manubri'], inc: 2 },
  { id: 'machine_shoulder', name: 'Shoulder press alla macchina', pattern: 'vpush', type: 'C', req: ['macchine'], inc: 2.5 },
  { id: 'pike_pushup', name: 'Pike push-up', pattern: 'vpush', type: 'C', req: [], inc: 0, bw: true },
  // hpull
  { id: 'cable_row', name: 'Pulley basso', pattern: 'hpull', type: 'C', req: ['macchine'], inc: 2.5 },
  { id: 'db_row', name: 'Rematore con manubrio a un braccio', pattern: 'hpull', type: 'C', req: ['manubri'], inc: 2 },
  { id: 'bb_row', name: 'Rematore con bilanciere', pattern: 'hpull', type: 'C', req: ['bilanciere'], inc: 2.5 },
  { id: 'band_row', name: 'Rematore con elastico', pattern: 'hpull', type: 'C', req: ['elastici'], inc: 0, bw: true },
  { id: 'inverted_row', name: 'Rematore inverso sotto un tavolo robusto', pattern: 'hpull', type: 'C', req: [], inc: 0, bw: true },
  { id: 'towel_row', name: 'Rematore con asciugamano a una porta robusta', pattern: 'hpull', type: 'C', req: [], inc: 0, bw: true },
  // vpull
  { id: 'lat_pulldown', name: 'Lat machine', pattern: 'vpull', type: 'C', req: ['macchine'], inc: 2.5 },
  { id: 'pullup', name: 'Trazioni alla sbarra', pattern: 'vpull', type: 'C', req: ['sbarra'], inc: 0, bw: true },
  { id: 'band_pulldown', name: 'Lat pulldown con elastico', pattern: 'vpull', type: 'C', req: ['elastici'], inc: 0, bw: true },
  { id: 'db_pullover', name: 'Pullover con manubrio', pattern: 'vpull', type: 'C', req: ['manubri', 'panca'], inc: 2 },
  // lateral
  { id: 'db_lateral', name: 'Alzate laterali con manubri', pattern: 'lateral', type: 'I', req: ['manubri'], inc: 1 },
  { id: 'cable_lateral', name: 'Alzate laterali al cavo', pattern: 'lateral', type: 'I', req: ['macchine'], inc: 1.25 },
  { id: 'band_lateral', name: 'Alzate laterali con elastico', pattern: 'lateral', type: 'I', req: ['elastici'], inc: 0, bw: true },
  // fly
  { id: 'cable_fly', name: 'Croci ai cavi', pattern: 'fly', type: 'I', req: ['macchine'], inc: 2.5 },
  { id: 'db_fly', name: 'Croci con manubri su panca', pattern: 'fly', type: 'I', req: ['manubri', 'panca'], inc: 1 },
  { id: 'band_fly', name: 'Croci con elastico', pattern: 'fly', type: 'I', req: ['elastici'], inc: 0, bw: true },
  { id: 'pushup_wide', name: 'Piegamenti a presa larga, lenti', pattern: 'fly', type: 'I', req: [], inc: 0, bw: true },
  // biceps
  { id: 'db_curl', name: 'Curl con manubri', pattern: 'biceps', type: 'I', req: ['manubri'], inc: 1 },
  { id: 'bb_curl', name: 'Curl con bilanciere', pattern: 'biceps', type: 'I', req: ['bilanciere'], inc: 2.5 },
  { id: 'cable_curl', name: 'Curl al cavo', pattern: 'biceps', type: 'I', req: ['macchine'], inc: 2.5 },
  { id: 'band_curl', name: 'Curl con elastico', pattern: 'biceps', type: 'I', req: ['elastici'], inc: 0, bw: true },
  { id: 'chinup', name: 'Trazioni a presa supina', pattern: 'biceps', type: 'I', req: ['sbarra'], inc: 0, bw: true },
  { id: 'backpack_curl', name: 'Curl con zaino carico', pattern: 'biceps', type: 'I', req: [], inc: 0, bw: true },
  // triceps
  { id: 'pushdown', name: 'Pushdown al cavo', pattern: 'triceps', type: 'I', req: ['macchine'], inc: 2.5 },
  { id: 'db_overhead_ext', name: 'Estensioni sopra la testa con manubrio', pattern: 'triceps', type: 'I', req: ['manubri'], inc: 1 },
  { id: 'band_pushdown', name: 'Pushdown con elastico', pattern: 'triceps', type: 'I', req: ['elastici'], inc: 0, bw: true },
  { id: 'chair_dips', name: 'Dip tra due sedie', pattern: 'triceps', type: 'I', req: [], inc: 0, bw: true },
  // core
  { id: 'cable_crunch', name: 'Crunch al cavo', pattern: 'core', type: 'I', req: ['macchine'], inc: 2.5 },
  { id: 'hanging_raise', name: 'Sollevamento gambe alla sbarra', pattern: 'core', type: 'I', req: ['sbarra'], inc: 0, bw: true },
  { id: 'reverse_crunch', name: 'Crunch inverso', pattern: 'core', type: 'I', req: [], inc: 0, bw: true },
];

const BY_ID = Object.fromEntries(EXERCISES.map(e => [e.id, e]));

export function getExercise(id) {
  return BY_ID[id] || { id, name: id, pattern: 'core', type: 'I', req: [], inc: 0 };
}

export function isAvailable(ex, equipment) {
  return ex.req.every(r => equipment.includes(r));
}

export function availableForPattern(pattern, equipment) {
  return EXERCISES.filter(e => e.pattern === pattern && isAvailable(e, equipment));
}
