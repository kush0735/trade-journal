// Data layer: everything the app reads or writes goes through here.
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = !!(url && key);
export const sb = configured ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null;

let uid = null;
const ts = v => (v ? String(v).replace(' ', 'T').slice(0, 19) : v);
const fail = r => { if (r.error) throw r.error; return r.data; };

export async function getUser() {
  const { data } = await sb.auth.getSession();
  uid = data.session?.user?.id || null;
  return data.session?.user || null;
}
export const onAuth = cb => sb.auth.onAuthStateChange((e, s) => { uid = s?.user?.id || null; cb(s?.user || null, e); });
export const signIn = (email, password) => sb.auth.signInWithPassword({ email, password });
export const signUp = (email, password) => sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
export const resetPassword = email => sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
export const updatePassword = password => sb.auth.updateUser({ password });
export const signOut = () => sb.auth.signOut();

async function all(table, cols) {
  let out = [], from = 0;
  for (;;) {
    const rows = fail(await sb.from(table).select(cols).range(from, from + 999));
    out = out.concat(rows);
    if (rows.length < 1000) return out;
    from += 1000;
  }
}

export async function loadAll() {
  const [f, r, d, s] = await Promise.all([
    all('fills', 'sym,b,s,q,bp,sp,p,bt,st'),
    all('reviews', 'trade_id,data'),
    all('days', 'day,data'),
    sb.from('settings').select('data').maybeSingle().then(fail),
  ]);
  return {
    fills: f.map(x => ({ sym: x.sym, b: x.b, s: x.s, q: +x.q, bp: +x.bp, sp: +x.sp, p: +x.p, bt: ts(x.bt), st: ts(x.st) })),
    reviews: Object.fromEntries(r.map(x => [x.trade_id, x.data || {}])),
    days: Object.fromEntries(d.map(x => [String(x.day).slice(0, 10), x.data || {}])),
    settings: s?.data || null,
  };
}

const now = () => new Date().toISOString();
export async function put(kind, id, data) {
  if (kind === 'reviews') fail(await sb.from('reviews').upsert({ user_id: uid, trade_id: id, data, updated_at: now() }));
  else if (kind === 'days') fail(await sb.from('days').upsert({ user_id: uid, day: id, data, updated_at: now() }));
  else if (kind === 'settings') fail(await sb.from('settings').upsert({ user_id: uid, data, updated_at: now() }));
}

export async function insertFills(rows) {
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500).map(f => ({ user_id: uid, key: f.b + '-' + f.s, ...f }));
    fail(await sb.from('fills').upsert(chunk, { onConflict: 'user_id,key', ignoreDuplicates: true }));
  }
}
export async function deleteFills(keys) {
  if (!keys) { fail(await sb.from('fills').delete().eq('user_id', uid)); return; }
  const k = [...keys];
  for (let i = 0; i < k.length; i += 200) fail(await sb.from('fills').delete().in('key', k.slice(i, i + 200)));
}

// Screenshots live in the private "shots" bucket under <user id>/.
export async function uploadShot(blob) {
  const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
  const path = `${uid}/${crypto.randomUUID()}.${ext}`;
  fail(await sb.storage.from('shots').upload(path, blob, { contentType: blob.type, upsert: false }));
  return path;
}
export const removeShot = path => sb.storage.from('shots').remove([path]);

const urlCache = new Map();
export async function shotUrls(paths) {
  const t = Date.now(), need = paths.filter(p => !(urlCache.get(p)?.exp > t));
  if (need.length) {
    const rows = fail(await sb.storage.from('shots').createSignedUrls(need, 3600));
    for (const r of rows) if (r.signedUrl) urlCache.set(r.path, { url: r.signedUrl, exp: t + 3300e3 });
  }
  return Object.fromEntries(paths.map(p => [p, urlCache.get(p)?.url || '']));
}
