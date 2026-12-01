// Backup nel cloud (Supabase, piano gratuito) tramite le API REST, senza librerie.
// La chiave "publishable" è pubblica per natura: i dati sono protetti dalle regole RLS del database
// (ogni utente legge e scrive solo il proprio backup).

const URL_BASE = 'https://tirrczrjawkketjgzzwr.supabase.co';
const KEY = 'sb_publishable_Kci1rpMTr5H8kSsxLiYKtA_wGAQcydM';
const SESSION_KEY = 'palestra.cloud';

let session = readSession();

function readSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || null; } catch { return null; }
}
function writeSession(s) {
  session = s;
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
}

export function cloudUser() {
  return session ? { email: session.email, lastSync: session.lastSync || null } : null;
}

const MESSAGES = {
  invalid_credentials: 'Email o password sbagliate.',
  email_not_confirmed: 'Devi prima confermare l\'email: apri il link che ti è arrivato.',
  user_already_exists: 'Esiste già un account con questa email: usa "Accedi".',
  weak_password: 'Password troppo debole: usa almeno 8 caratteri.',
  over_email_send_rate_limit: 'Troppi tentativi: riprova tra qualche minuto.',
};

async function call(path, { method = 'GET', body, auth = false, headers = {} } = {}) {
  let res;
  try {
    res = await fetch(URL_BASE + path, {
      method,
      headers: {
        apikey: KEY,
        'Content-Type': 'application/json',
        ...(auth ? { Authorization: `Bearer ${session.access_token}` } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Nessuna connessione: riprova quando sei online.');
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const code = data?.error_code || data?.code || data?.error;
    const err = new Error(MESSAGES[code] || data?.msg || data?.message || data?.error_description || `Errore ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function storeTokens(data, email) {
  writeSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in - 60) * 1000,
    email: email || data.user?.email,
    lastSync: session?.lastSync || null,
  });
}

export async function signUp(email, password) {
  const data = await call('/auth/v1/signup', { method: 'POST', body: { email, password } });
  if (data?.access_token) { storeTokens(data, email); return 'ok'; }
  return 'confirm'; // serve la conferma via email
}

export async function signIn(email, password) {
  const data = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
  storeTokens(data, email);
}

export function signOut() {
  writeSession(null);
}

async function ensureFresh() {
  if (!session) throw new Error('Accedi prima al backup nel cloud.');
  if (Date.now() < session.expires_at) return;
  try {
    const data = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token } });
    storeTokens(data, session.email);
  } catch (e) {
    if (e.status === 400 || e.status === 401) { writeSession(null); throw new Error('Sessione scaduta: accedi di nuovo.'); }
    throw e;
  }
}

export async function upload(state, appVersion) {
  await ensureFresh();
  await call('/rest/v1/backups?on_conflict=user_id', {
    method: 'POST',
    auth: true,
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: { data: state, app_version: appVersion, updated_at: new Date().toISOString() },
  });
  session.lastSync = new Date().toISOString();
  writeSession(session);
}

export async function download() {
  await ensureFresh();
  const rows = await call('/rest/v1/backups?select=data,updated_at', { auth: true });
  return rows && rows[0] ? rows[0] : null;
}
