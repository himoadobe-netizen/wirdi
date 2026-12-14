// مزامنة الحالة السحابية عبر Supabase (مشروع مستقل مع RLS — localStorage هو المصدر الأول دائماً)
const SUPA_URL = 'https://mcmjjfutaqbvwfzjrect.supabase.co';
const SUPA_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1jbWpqZnV0YXFidndmempyZWN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4MzEwODEsImV4cCI6MjExMjQwNzA4MX0._jhhDCBQGLaLwlv-c9H2TzkzfDUl6nmtwTCpTJEv1vk';
const AUTH_KEY = 'wirdi.auth';
const TS_KEY = 'wirdi.sync_ts';

let timer = null;

function readAuth() {
  try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { return null; }
}
function writeAuth(a) {
  if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a));
  else localStorage.removeItem(AUTH_KEY);
}

export function getUser() {
  const a = readAuth();
  return a?.user ? { id: a.user.id, email: a.user.email } : null;
}
export function lastSyncAt() {
  return localStorage.getItem(TS_KEY) || '';
}

async function authReq(path, body) {
  const r = await fetch(`${SUPA_URL}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: SUPA_ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.msg || j.message || 'تعذّر تسجيل الدخول');
  if (j.access_token) writeAuth(j);
  return j;
}

export async function signIn(email, password) {
  return authReq('token?grant_type=password', { email, password });
}
export async function signUp(email, password) {
  return authReq('signup', { email, password });
}
export function signOut() {
  writeAuth(null);
}

async function token() {
  let a = readAuth();
  if (!a?.access_token) return null;
  if (a.expires_at && Date.now() / 1000 > a.expires_at - 60 && a.refresh_token) {
    try { a = await authReq('token?grant_type=refresh_token', { refresh_token: a.refresh_token }); }
    catch (e) { writeAuth(null); return null; }
  }
  return a.access_token;
}

export async function pull() {
  const t = await token(), u = getUser();
  if (!t || !u) return null;
  const r = await fetch(`${SUPA_URL}/rest/v1/wirdi_state?user_id=eq.${u.id}&select=data,updated_at`, {
    headers: { apikey: SUPA_ANON, Authorization: `Bearer ${t}` },
  });
  if (!r.ok) throw new Error('تعذّر القراءة من السحابة');
  const rows = await r.json();
  return rows[0] || null;
}

export async function push(state) {
  const t = await token(), u = getUser();
  if (!t || !u) return false;
  const now = new Date().toISOString();
  const r = await fetch(`${SUPA_URL}/rest/v1/wirdi_state`, {
    method: 'POST',
    headers: {
      apikey: SUPA_ANON,
      Authorization: `Bearer ${t}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({ user_id: u.id, data: state, updated_at: now }),
  });
  if (!r.ok) throw new Error('تعذّر الحفظ في السحابة');
  localStorage.setItem(TS_KEY, now);
  return true;
}

export function schedulePush(state) {
  // v41: الرفع التلقائي انتقل إلى js/gate.js (يراقب التخزين ويزامن في الاتجاهين بحلّ التعارض). نُبقي الدالة فارغة كي لا يتضارب رفعان.
  void state;
}
