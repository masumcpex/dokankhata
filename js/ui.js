// UI helpers: safe html templates, icons, formatting, modal, toast, csv
import { S, L } from './state.js';

// ---------- safe HTML ----------
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Safe(String(s ?? ''));
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const part = (v) => {
  if (v instanceof Safe) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  if (v === null || v === undefined || v === false) return '';
  return esc(v);
};
export const html = (strings, ...vals) => {
  let out = strings[0];
  vals.forEach((v, i) => { out += part(v) + strings[i + 1]; });
  return new Safe(out);
};

// ---------- icons (feather-style, stroke) ----------
const P = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>',
  box: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
  truck: '<rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  wallet: '<rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
  settings: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  print: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  back: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  edit: '<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  trend: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  store: '<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M10 20v-6h4v6"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  chevron: '<polyline points="6 9 12 15 18 9"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
  barcode: '<path d="M4 5v14"/><path d="M7.5 5v14"/><path d="M11 5v14"/><path d="M14 5v14"/><path d="M17.5 5v14"/><path d="M20 5v14"/><path d="M2 3v3"/><path d="M2 21v-3"/><path d="M22 3v3"/><path d="M22 21v-3"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  mail: '<path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><polyline points="22 6 12 13 2 6"/>',
};
export const icon = (n, cls = '') => raw(`<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`);

// ---------- numbers, money, dates ----------
const BN = '০১২৩৪৫৬৭৮৯';
export const toLatin = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));
export const toNum = (s) => {
  if (typeof s === 'number') return Number.isFinite(s) ? s : 0;
  const t = toLatin(s).replace(/[,\sRM]/gi, '').replace(/[^\d.\-]/g, '');
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
};
export const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const locale = () => (S.lang === 'bn' ? 'bn-BD-u-nu-latn' : 'en-IN');
export const nf = (n, max = 2) => new Intl.NumberFormat(locale(), { maximumFractionDigits: max, minimumFractionDigits: 0 }).format(Number(n) || 0);
export const CURRENCY = 'RM';
export const money = (n) => CURRENCY + ' ' + nf(n, 2);
export const qtyf = (n) => nf(n, 3);
const dFmt = (opts) => new Intl.DateTimeFormat(S.lang === 'bn' ? 'bn-BD-u-nu-latn' : 'en-GB', opts);
export const fdate = (s) => { if (!s) return ''; const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T12:00:00Z') : new Date(s); return dFmt({ day: 'numeric', month: 'short', year: 'numeric', timeZone: /^\d{4}-\d{2}-\d{2}$/.test(s) ? 'UTC' : S.shop?.timezone || 'Asia/Kuala_Lumpur' }).format(d); };
export const fdatetime = (s) => s ? dFmt({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: S.shop?.timezone || 'Asia/Kuala_Lumpur' }).format(new Date(s)) : '';
export const ftime = (s) => s ? dFmt({ hour: 'numeric', minute: '2-digit', timeZone: S.shop?.timezone || 'Asia/Kuala_Lumpur' }).format(new Date(s)) : '';
export const todayStr = () => new Date().toLocaleDateString('en-CA', { timeZone: S.shop?.timezone || 'Asia/Kuala_Lumpur' });
export const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const monthStart = (iso) => iso.slice(0, 8) + '01';
export const bkTag = (n) => { const k = Number(n) || 0; const t = (k < 10 ? '0' : '') + nf(k, 0); return S.lang === 'bn' ? 'বুক ' + (k < 10 ? '0' : '') + nf(k, 0) : '#' + t; };
export const bookNo = (n) => (S.lang === 'bn' ? 'বুক ' : 'Book ') + (n < 10 ? (S.lang === 'bn' ? '0' : '0') : '') + nf(n, 0);

export const UNITS = [
  ['piece', 'পিস', 'Piece'], ['kg', 'কেজি', 'KG'], ['gram', 'গ্রাম', 'Gram'], ['liter', 'লিটার', 'Liter'],
  ['bottle', 'বোতল', 'Bottle'], ['packet', 'প্যাকেট', 'Packet'], ['dozen', 'ডজন', 'Dozen'], ['box', 'বক্স', 'Box'],
  ['bag', 'বস্তা', 'Bag'], ['plate', 'প্লেট', 'Plate'], ['cup', 'কাপ', 'Cup'], ['meter', 'মিটার', 'Meter'],
];
export const unitName = (u) => { const x = UNITS.find((a) => a[0] === u); return x ? (S.lang === 'bn' ? x[1] : x[2]) : u; };
export const initials = (s) => (String(s || '?').trim().match(/\p{L}|\p{N}/u) || ['?'])[0].toUpperCase();
export const avatar = (name, url, cls = 'sm') => url
  ? html`<span class="avatar ${cls}"><img src="${url}" alt="" loading="lazy"></span>`
  : html`<span class="avatar ${cls}">${initials(name)}</span>`;

// ---------- DOM helpers ----------
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function on(root, type, sel, fn) {
  root.addEventListener(type, (e) => { const t = e.target.closest(sel); if (t && root.contains(t)) fn(e, t); });
}
export const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export async function busy(btn, fn) {
  if (btn) btn.classList.add('is-busy');
  try { return await fn(); } finally { if (btn) btn.classList.remove('is-busy'); }
}

// ---------- toast ----------
export function toast(msg, opts = {}) {
  let box = $('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
  if (opts.key) box.querySelectorAll('[data-key="' + opts.key + '"]').forEach((x) => x.remove());
  const el = document.createElement('div');
  if (opts.key) el.dataset.key = opts.key;
  el.className = 'toast ' + (opts.type || '');
  const span = document.createElement('span'); span.textContent = msg; el.appendChild(span);
  if (opts.action) {
    const b = document.createElement('button'); b.textContent = opts.action.label;
    b.onclick = () => { el.remove(); opts.action.fn(); }; el.appendChild(b);
  }
  box.appendChild(el);
  setTimeout(() => el.remove(), opts.ms || (opts.action ? 7000 : opts.type === 'err' ? 5500 : 2800));
}

// ---------- modal ----------
export function openModal({ title, body, footer, wide = false, onMount, onClose } = {}) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = html`<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${title}">
    <div class="modal-head"><h2>${title}</h2><button class="btn btn-ghost btn-icon btn-sm" data-close aria-label="${L('বন্ধ', 'Close')}">${icon('x')}</button></div>
    <div class="modal-body">${body}</div>${footer ? html`<div class="modal-foot">${footer}</div>` : ''}</div>`.toString();
  document.body.appendChild(ov);
  const prevFocus = document.activeElement;
  const api = {
    el: ov, body: ov.querySelector('.modal-body'),
    close() { ov.remove(); document.removeEventListener('keydown', onKey); if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (e) { /* */ } onClose && onClose(); },
    setBody(h) { ov.querySelector('.modal-body').innerHTML = h.toString(); },
  };
  const onKey = (e) => { if (e.key === 'Escape') api.close(); };
  document.addEventListener('keydown', onKey);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) api.close(); });
  ov.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) api.close(); });
  const first = ov.querySelector('input:not([type=hidden]), select, textarea');
  if (first && matchMedia('(pointer:fine)').matches) first.focus();
  onMount && onMount(ov, api);
  return api;
}

export function confirmBox({ title, message, confirmText, danger = false, reason = false, reasonLabel } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const m = openModal({
      title, onClose: () => { if (!done) resolve({ ok: false }); },
      body: html`<p>${message}</p>${reason ? html`<div class="field" style="margin-top:14px"><label>${reasonLabel || L('কারণ লিখুন (অডিট রেকর্ডে থাকবে)', 'Reason (kept in audit history)')}</label><input class="input" data-reason maxlength="200" autocomplete="off"></div><div class="err-box hidden" data-err style="margin-top:10px"></div>` : ''}`,
      footer: html`<button class="btn btn-outline" data-close>${L('না', 'Cancel')}</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${confirmText || L('হ্যাঁ, নিশ্চিত', 'Confirm')}</button>`,
    });
    m.el.querySelector('[data-ok]').onclick = () => {
      const r = m.el.querySelector('[data-reason]');
      const val = r ? r.value.trim() : '';
      if (reason && val.length < 2) { const e = m.el.querySelector('[data-err]'); e.textContent = L('কারণ লিখতে হবে', 'A reason is required'); e.classList.remove('hidden'); r.focus(); return; }
      done = true; m.close(); resolve({ ok: true, reason: val });
    };
  });
}

// ---------- files ----------
export function downloadCSV(filename, rows) {
  const cell = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const body = rows.map((r) => r.map(cell).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  text = text.replace(/^\ufeff/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}

export const emptyState = (ic, title, text = '') => html`<div class="empty">${icon(ic)}<b>${title}</b>${text ? html`<span>${text}</span>` : ''}</div>`;
export const loadingBox = () => html`<div class="loading"><div class="spinner" role="status" aria-label="loading"></div></div>`;

// ---------- barcode scan: coming soon ----------
export const scanButton = () => html`<button type="button" class="scan-btn" data-scan aria-label="${L('বারকোড স্ক্যান', 'Scan barcode')}" title="${L('বারকোড স্ক্যান', 'Scan barcode')}">${icon('barcode')}</button>`;
let actx = null;
const beep = (freq = 1600, len = 0.12) => {
  try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) { /* no vibration */ }
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'square'; o.frequency.value = freq; g.gain.value = 0.15;
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + len);
  } catch (e) { /* no audio */ }
};
export function scanBarcode(onCode, opt = {}) {
  const cont = !!opt.continuous;
  let stream = null, stopped = false, last = '', lastAt = 0, count = 0; const log = [];
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { /* no audio */ }
  const stop = () => { stopped = true; if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; };
  const m = openModal({
    title: L('বারকোড স্ক্যান', 'Barcode scan'),
    body: html`<div class="scan-box"><video id="sv" playsinline muted autoplay></video><div class="scan-line"></div></div><p class="muted sm" id="smsg" style="margin:8px 0">${L('ক্যামেরা চালু হচ্ছে…', 'Starting camera…')}</p>
      <div class="row"><input class="input grow" id="sman" inputmode="numeric" placeholder="${L('অথবা কোড টাইপ করুন', 'Or type the code')}" autocomplete="off"><button class="btn btn-primary" id="sok" type="button">OK</button></div>${cont ? html`<div class="scan-log" id="slog"></div>` : ''}`,
    footer: html`<button class="btn ${cont ? 'btn-primary' : 'btn-ghost'}" data-close id="sdone">${cont ? L('সম্পন্ন', 'Done') : L('বন্ধ', 'Close')}</button>`,
    onClose: () => { stop(); if (opt.onEnd) opt.onEnd(); },
  });
  const done = async (code) => {
    const c = String(code || '').trim(); if (!c) return;
    if (!cont) { if (c === last) return; last = c; beep(); stop(); m.close(); onCode(c); return; }
    const now = Date.now(); if (c === last && now - lastAt < 2200) return;
    last = c; lastAt = now;
    let r; try { r = (await onCode(c)) || { ok: true, text: c }; } catch (e) { r = { ok: false, text: c + ' · ' + (e.message || e) }; }
    if (r.ok === false) { beep(320, 0.3); } else { beep(); count += 1; }
    log.unshift(r); if (log.length > 4) log.pop();
    const box = m.el.querySelector('.scan-box'); if (box) { box.classList.remove('hit', 'miss'); void box.offsetWidth; box.classList.add(r.ok === false ? 'miss' : 'hit'); }
    const lg = m.el.querySelector('#slog');
    if (lg) lg.innerHTML = (r.total ? `<div class="scan-total">${esc(r.total)}</div>` : '') + log.map((x) => `<div class="scan-item ${x.ok === false ? 'bad' : ''}">${esc(x.text)}</div>`).join('');
    const dn = m.el.querySelector('#sdone'); if (dn && count) dn.textContent = L('সম্পন্ন', 'Done') + ' (' + count + ')';
  };
  const man = m.el.querySelector('#sman');
  m.el.querySelector('#sok').onclick = () => { done(man.value); if (cont) man.value = ''; };
  man.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); done(man.value); if (cont) man.value = ''; } });
  const msg = m.el.querySelector('#smsg');
  (async () => {
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg.textContent = L('এই ব্রাউজারে ক্যামেরা স্ক্যান চলে না। কোড টাইপ করুন বা স্ক্যানার ব্যবহার করুন। (Chrome ব্যবহার করুন)', 'Camera scan is not supported in this browser. Type the code or use a scanner. (Try Chrome)'); return; }
    try {
      const det = new window.BarcodeDetector();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (stopped) { stop(); return; }
      const v = m.el.querySelector('#sv'); v.srcObject = stream; await v.play().catch(() => {});
      msg.textContent = L('বারকোড ক্যামেরার সামনে ধরুন', 'Hold the barcode in front of the camera');
      const tick = async () => {
        if (stopped) return;
        try { const r = await det.detect(v); if (r && r.length) { done(r[0].rawValue); if (!cont) return; } } catch (e) { /* frame not ready */ }
        setTimeout(tick, 150);
      };
      tick();
    } catch (e) {
      const n = (e && e.name) || '';
      const why = n === 'NotAllowedError' ? L('ক্যামেরার অনুমতি বন্ধ। Chrome এর Site settings এ Camera চালু করুন।', 'Camera permission is blocked. Allow Camera in Chrome Site settings.')
        : n === 'NotReadableError' ? L('ক্যামেরা অন্য অ্যাপ বা ট্যাব ব্যবহার করছে। সেটা বন্ধ করে আবার চেষ্টা করুন।', 'The camera is in use by another app or tab. Close it and try again.')
        : n === 'NotFoundError' ? L('এই ফোনে ক্যামেরা পাওয়া যায়নি।', 'No camera found on this device.')
        : L('ক্যামেরা চালু করা যায়নি। কোড টাইপ করুন।', 'Could not start the camera. Type the code.');
      msg.textContent = why + (n ? ' (' + n + ')' : '');
    }
  })();
  return m;
}
export const bindScan = (root, onCode, opt) => root.querySelectorAll('[data-scan]').forEach((b) => b.addEventListener('click', () => scanBarcode(onCode || (() => {}), opt)));

// ---------- shared links & the signed-in user's Google photo ----------
export const LINKS = {
  privacy: 'https://masumcpex.bro.bd/legal.html#privacy-policy',
  terms: 'https://masumcpex.bro.bd/legal.html',
  contact: 'https://masumcpex.com/#contact',
};
export const mailto = (to, topic) => {
  const m = (S.user && S.user.user_metadata) || {};
  const name = m.full_name || m.name || '', mail = (S.user && S.user.email) || '';
  const sig = [name ? '— ' + name : '', mail ? 'Email: ' + mail : '', S.shop ? 'Shop: ' + S.shop.name : ''].filter(Boolean).join('\n');
  return 'mailto:' + to + '?subject=' + encodeURIComponent('[CPEX Shop] ' + (topic || 'General message')) + '&body=' + encodeURIComponent('\n\n' + sig);
};
export const userPhoto = () => { const m = (S.user && S.user.user_metadata) || {}; return m.avatar_url || m.picture || null; };
export const legalLinks = () => html`<span class="legal-links"><a href="${LINKS.privacy}" target="_blank" rel="noopener">${L('প্রাইভেসি পলিসি', 'Privacy Policy')}</a><a href="${LINKS.terms}" target="_blank" rel="noopener">${L('শর্তাবলি', 'Terms')}</a><a href="${LINKS.contact}" target="_blank" rel="noopener">${L('যোগাযোগ / সাপোর্ট', 'Contact / Support')}</a></span>`;
