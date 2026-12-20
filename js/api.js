// Supabase client + helpers
import { CONFIG } from './config.js';
import { S, L } from './state.js';

export const isConfigured = () => !!(window.__SB_MOCK__ || (CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY));
const CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export async function initClient(opts = {}) {
  if (window.__SB_MOCK__) { S.sb = window.__SB_MOCK__; return S.sb; }
  const { createClient } = await import(CDN);
  S.sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
    auth: { persistSession: opts.persist !== false, autoRefreshToken: opts.persist !== false, detectSessionInUrl: opts.persist !== false },
  });
  return S.sb;
}
export const sb = () => S.sb;
export const shopId = () => S.shop.id;

// ---- human-readable errors (database raises 'E:code[:arg]') ----
const MSG = {
  no_auth: ['আবার লগইন করুন', 'Please sign in again'],
  no_permission: ['এই কাজের অনুমতি আপনার নেই', 'You do not have permission for this'],
  bad_input: ['তথ্য সঠিক নয়, আবার দেখুন', 'Some information is not valid'],
  stock_low: ['“{0}” এর স্টক যথেষ্ট নেই', 'Not enough stock for “{0}”'],
  empty_cart: ['কার্ট খালি', 'The cart is empty'],
  customer_required: ['বাকিতে বিক্রি করতে কাস্টমার বাছাই করুন', 'Choose a customer for a credit sale'],
  overpay: ['বাকির চেয়ে বেশি টাকা জমা নেওয়া যাবে না', 'Payment is more than the current due'],
  not_found: ['তথ্য পাওয়া যায়নি', 'Not found'],
  already_void: ['এটি আগেই বাতিল করা হয়েছে', 'Already cancelled'],
  reason_required: ['বাতিলের কারণ লিখুন', 'Please give a reason'],
  use_void_sale: ['এটি বিলের সাথে যুক্ত। বিলটি বাতিল করুন', 'This belongs to a bill. Cancel the bill instead'],
  price_locked: ['এই দোকানে বিক্রির দাম বদলানো বন্ধ আছে', 'Changing the selling price is turned off'],
  shop_limit: ['একজন ব্যবহারকারী সর্বোচ্চ ৫টি দোকান খুলতে পারবেন', 'A user can own at most 5 shops'],
  audit_immutable: ['অডিট রেকর্ড বদলানো যায় না', 'Audit records cannot be changed'],
};
export function explain(err) {
  const raw = (err && (err.message || err.error_description || err.details)) || String(err || '');
  const m = /E:([a-z_]+)(?::(.*))?/.exec(raw);
  if (m && MSG[m[1]]) { const t = L(...MSG[m[1]]); return t.replace('{0}', (m[2] || '').trim()); }
  if (err && (err.code === '23505' || /duplicate key/i.test(raw))) return L('এটি আগে থেকেই আছে', 'This already exists');
  if (err && (err.code === '42501' || /row-level security|permission denied/i.test(raw))) return L('এই কাজের অনুমতি আপনার নেই', 'You do not have permission for this');
  if (/Failed to fetch|NetworkError|Load failed/i.test(raw)) return L('ইন্টারনেট সংযোগ দেখুন', 'Check your internet connection');
  if (/Invalid login credentials/i.test(raw)) return L('ইমেইল বা পাসওয়ার্ড ভুল', 'Wrong email or password');
  if (/Email not confirmed/i.test(raw)) return L('ইমেইল এখনো যাচাই হয়নি। ইনবক্সের লিংকে ক্লিক করুন', 'Email not confirmed yet. Click the link in your inbox');
  if (/already registered/i.test(raw)) return L('এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট আছে', 'An account with this email already exists');
  if (/Password should be/i.test(raw)) return L('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন', 'Password must be at least 6 characters');
  if (/Bucket not found/i.test(raw)) return L('ছবির স্টোরেজ সেটআপ হয়নি (storage.sql চালান)', 'Image storage is not set up (run storage.sql)');
  return raw || L('কিছু একটা সমস্যা হয়েছে', 'Something went wrong');
}

// run a supabase call, throw a friendly Error
export async function run(p) {
  const r = await p;
  if (r && r.error) { const e = new Error(explain(r.error)); e.raw = r.error; throw e; }
  return r.data;
}
export const rpc = (name, args) => run(S.sb.rpc(name, args));

// read all rows of a query in pages of 1000 (for exports)
export async function fetchAll(makeQuery, max = 20000) {
  const out = []; const size = 1000;
  for (let from = 0; from < max; from += size) {
    const rows = await run(makeQuery().range(from, from + size - 1));
    out.push(...rows);
    if (rows.length < size) break;
  }
  return out;
}

// ---- image upload: resize in the browser, then store in the public bucket ----
export async function resizeImage(file, maxDim = 640, quality = 0.82) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error(L('ছবিটি পড়া যায়নি', 'Could not read this image'));
  const k = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('image'))), 'image/jpeg', quality));
}
export async function uploadImage(file, maxDim = 640) {
  const blob = await resizeImage(file, maxDim);
  const path = `${S.shop.id}/${crypto.randomUUID()}.jpg`;
  const r = await S.sb.storage.from('shop-assets').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (r.error) { const e = new Error(explain(r.error)); throw e; }
  return S.sb.storage.from('shop-assets').getPublicUrl(path).data.publicUrl;
}
