// In-memory stand-in for store.js, seeded with sample fills. Test use only.
import seed from './seed.json';
import seedReviews from './seed-reviews.json';
export const configured = true;
const db = { fills: Object.values(seed).flat(), reviews: seedReviews, days: {}, settings: null };
const blobs = new Map();
export const getUser = async () => ({ id: 'u1', email: 'test@example.com' });
export const onAuth = () => {};
export const signIn = async () => ({}); export const signUp = async () => ({});
export const resetPassword = async () => ({}); export const updatePassword = async () => ({});
export const signOut = async () => {};
export const loadAll = async () => JSON.parse(JSON.stringify(db));
export async function put(kind, id, data) { if (kind === 'settings') db.settings = data; else db[kind][id] = data; window.__writes = (window.__writes || 0) + 1; }
export async function insertFills(rows) { const k = new Set(db.fills.map(f => f.b + '-' + f.s)); for (const f of rows) if (!k.has(f.b + '-' + f.s)) db.fills.push(f); }
export async function deleteFills(keys) { db.fills = keys ? db.fills.filter(f => !keys.has(f.b + '-' + f.s)) : []; }
export async function uploadShot(blob) { const p = 'u1/' + Math.random().toString(36).slice(2) + '.png'; blobs.set(p, URL.createObjectURL(blob)); return p; }
export const removeShot = async p => blobs.delete(p);
export const shotUrls = async ps => Object.fromEntries(ps.map(p => [p, blobs.get(p) || '']));
