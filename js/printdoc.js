import { S, L } from './state.js';
import { fdate } from './ui.js';
import { rpc } from './api.js';

const GF_EXP = new Array(512);
const GF_LOG = new Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) { GF_EXP[i] = x; GF_LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();
const gfMul = (a, b) => (a && b ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0);
const rsPoly = (n) => {
  let p = [1];
  for (let i = 0; i < n; i++) {
    const q = new Array(p.length + 1).fill(0);
    for (let j = 0; j < p.length; j++) { q[j] ^= p[j]; q[j + 1] ^= gfMul(p[j], GF_EXP[i]); }
    p = q;
  }
  return p;
};
const rsEcc = (data, n) => {
  const g = rsPoly(n);
  const r = new Array(n).fill(0);
  for (const b of data) {
    const f = b ^ r.shift();
    r.push(0);
    if (f) for (let i = 0; i < n; i++) r[i] ^= gfMul(g[i + 1], f);
  }
  return r;
};
const QR_VER = [null, [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0], [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]];
const QR_ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const qrData = (v) => QR_VER[v][1] * QR_VER[v][2] + QR_VER[v][3] * QR_VER[v][4];
const bitOf = (x, i) => ((x >>> i) & 1) !== 0;

export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let ver = 1;
  while (ver <= 10 && bytes.length > Math.floor((qrData(ver) * 8 - 4 - (ver < 10 ? 8 : 16)) / 8)) ver++;
  if (ver > 10) throw new Error('QR text too long');
  const [ecc, c1, d1, c2, d2] = QR_VER[ver];
  const total = qrData(ver);
  const bits = [];
  const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4);
  put(bytes.length, ver < 10 ? 8 : 16);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, total * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const cw = [];
  for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; cw.length < total; pad ^= 0xfd) cw.push(pad);
  const blocks = [];
  let off = 0;
  for (const [cnt, len] of [[c1, d1], [c2, d2]]) for (let i = 0; i < cnt; i++) { blocks.push(cw.slice(off, off + len)); off += len; }
  const eccs = blocks.map((b) => rsEcc(b, ecc));
  const out = [];
  const longest = Math.max(...blocks.map((b) => b.length));
  for (let i = 0; i < longest; i++) for (const b of blocks) if (i < b.length) out.push(b[i]);
  for (let i = 0; i < ecc; i++) for (const e of eccs) out.push(e[i]);

  const n = 17 + 4 * ver;
  const mod = Array.from({ length: n }, () => new Array(n).fill(false));
  const fn = Array.from({ length: n }, () => new Array(n).fill(false));
  const setFn = (r, c, v) => { mod[r][c] = v; fn[r][c] = true; };
  const finder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
      const r = r0 + dr, c = c0 + dc;
      if (r < 0 || c < 0 || r >= n || c >= n) continue;
      const d = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
      setFn(r, c, d !== 2 && d !== 4);
    }
  };
  finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
  for (let i = 8; i < n - 8; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
  const al = QR_ALIGN[ver];
  for (let i = 0; i < al.length; i++) for (let j = 0; j < al.length; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) continue;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) setFn(al[i] + dr, al[j] + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
  }
  const drawFormat = (mask) => {
    const data = mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const f = ((data << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) setFn(i, 8, bitOf(f, i));
    setFn(7, 8, bitOf(f, 6)); setFn(8, 8, bitOf(f, 7)); setFn(8, 7, bitOf(f, 8));
    for (let i = 9; i < 15; i++) setFn(8, 14 - i, bitOf(f, i));
    for (let i = 0; i < 8; i++) setFn(8, n - 1 - i, bitOf(f, i));
    for (let i = 8; i < 15; i++) setFn(n - 15 + i, 8, bitOf(f, i));
    setFn(n - 8, 8, true);
  };
  drawFormat(0);
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const vb = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const a = n - 11 + (i % 3), b = Math.floor(i / 3);
      setFn(b, a, bitOf(vb, i)); setFn(a, b, bitOf(vb, i));
    }
  }
  let k = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j;
      const up = ((right + 1) & 2) === 0;
      const y = up ? n - 1 - vert : vert;
      if (!fn[y][x] && k < out.length * 8) { mod[y][x] = bitOf(out[k >>> 3], 7 - (k & 7)); k++; }
    }
  }
  const MASKS = [
    (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => ((((x * y) % 2) + ((x * y) % 3)) % 2) === 0, (x, y) => ((((x + y) % 2) + ((x * y) % 3)) % 2) === 0,
  ];
  const applyMask = (m) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fn[y][x] && MASKS[m](x, y)) mod[y][x] = !mod[y][x]; };
  const penalty = () => {
    let p = 0;
    const line = (get) => {
      for (let a = 0; a < n; a++) {
        let run = 1;
        for (let b = 1; b < n; b++) {
          if (get(a, b) === get(a, b - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
        }
        for (let b = 0; b + 11 <= n; b++) {
          const w = []; for (let t = 0; t < 11; t++) w.push(get(a, b + t) ? 1 : 0);
          const s = w.join('');
          if (s === '10111010000' || s === '00001011101') p += 40;
        }
      }
    };
    line((a, b) => mod[a][b]);
    line((a, b) => mod[b][a]);
    let dark = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (mod[y][x]) dark++;
      if (x < n - 1 && y < n - 1 && mod[y][x] === mod[y][x + 1] && mod[y][x] === mod[y + 1][x] && mod[y][x] === mod[y + 1][x + 1]) p += 3;
    }
    p += (Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1) * 10;
    return p;
  };
  let best = 0, bestP = Infinity;
  for (let m = 0; m < 8; m++) {
    applyMask(m); drawFormat(m);
    const p = penalty();
    if (p < bestP) { bestP = p; best = m; }
    applyMask(m);
  }
  applyMask(best); drawFormat(best);
  return mod;
}

export function qrSvg(text) {
  const m = qrMatrix(text);
  const n = m.length;
  let d = '';
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (!m[y][x]) { x++; continue; }
      let e = x;
      while (e < n && m[y][e]) e++;
      d += `M${x} ${y}h${e - x}v1h-${e - x}z`;
      x = e;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path fill="#0f1b3d" d="${d}"/></svg>`;
}
const SITE = 'masumcpex.com';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const pdTable = (cols, rows, opt = {}) => `<table class="pd-tbl"><thead><tr>${cols.map((c) => `<th class="${c.r ? 'r' : ''}">${esc(c.h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr class="${r._cls || ''}">${cols.map((c, i) => `<td class="${c.r ? 'r' : ''} ${c.b ? 'b' : ''}">${c.raw ? r[i] : esc(r[i])}</td>`).join('')}</tr>`).join('')}</tbody>${opt.foot ? `<tfoot><tr>${opt.foot.map((v, i) => `<td class="${cols[i] && cols[i].r ? 'r' : ''}">${esc(v)}</td>`).join('')}</tr></tfoot>` : ''}</table>`;
export const pdHead = (t) => `<h3 class="pd-h">${esc(t)}</h3>`;
export const pdStats = (list) => `<div class="pd-stats">${list.map((s) => `<div><i></i><span class="k">${esc(s.k)}</span><b>${esc(s.v)}</b>${s.s ? `<small>${esc(s.s)}</small>` : ''}</div>`).join('')}</div>`;
export const pdKv = (list) => `<div class="pd-kv">${list.map((s) => `<div><span>${esc(s.k)}</span><b>${esc(s.v)}</b></div>`).join('')}</div>`;

export const stampText = (iso, tz) => {
  try {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: tz || 'Asia/Kuala_Lumpur', timeZoneName: 'short' }).format(new Date(iso));
  } catch (e) { return String(iso); }
};

export const reportUrl = (code) => new URL('portal.html?v=' + encodeURIComponent(code), location.href).href;

export async function issueReport({ portal = false, params }) {
  try {
    const r = await rpc(portal ? 'report_register_portal' : 'report_register', params);
    return { code: r.code, at: r.at, tz: r.tz, url: reportUrl(r.code) };
  } catch (e) { return null; }
}

export function printDoc({ label, title, range, party, partyName, partySub, body, id, reg, shop }) {
  const sh = shop || S.shop || {};
  const now = new Date();
  const gen = reg ? stampText(reg.at, reg.tz) : stampText(now.toISOString(), (S.shop && S.shop.timezone) || 'Asia/Kuala_Lumpur');
  const logo = sh.logo_url ? `<img src="${esc(sh.logo_url)}" alt="">` : `<b>${esc((sh.name || 'C').trim()[0] || 'C')}</b>`;
  const old = document.getElementById('pd'); if (old) old.remove();
  const d = document.createElement('div'); d.id = 'pd';
  d.innerHTML = `<div class="pd-frame"></div>
  <div class="pd-foot"><div class="pd-fl"><b>${SITE}</b><span>info@masumcpex.com</span></div><div class="pd-fm">${reg ? `<span>${L('রিপোর্ট আইডি', 'Report ID')}</span><b>${esc(reg.code)}</b>` : `<span>${L('যাচাইযোগ্য নয়', 'Unverified copy')}</span>`}</div><div class="pd-fr"><span>${L('তৈরি', 'Generated')}: ${esc(gen)}</span>${reg ? `<em>${L('যাচাই করতে স্ক্যান করুন', 'SCAN TO VERIFY')}</em>` : ''}</div><div class="pd-qr">${reg ? qrSvg(reg.url) : ''}</div></div>
  <table class="pd-flow"><thead><tr><td><div class="pd-sp-t"></div></td></tr></thead><tfoot><tr><td><div class="pd-sp-b"></div></td></tr></tfoot><tbody><tr><td>
    <div class="pd-top"><div class="pd-brand"><span class="pd-logo">${logo}</span><div><b>${esc(sh.name || 'CPEX Shop')}</b><small>${esc([sh.address, sh.phone].filter(Boolean).join(' · ') || L('দোকান ব্যবস্থাপনা', 'Shop management'))}</small></div></div><div class="pd-kind"><b>${esc(label)}</b><small>${esc(range || '')}</small></div></div>
    <div class="pd-rule"></div>
    <h1 class="pd-title">${esc(title)}</h1>${range ? `<div class="pd-range">${esc(range)}</div>` : ''}<div class="pd-bar"></div>
    ${party ? `<div class="pd-party"><small>${esc(party)}</small><b>${esc(partyName || '')}</b>${partySub ? `<span>${esc(partySub)}</span>` : ''}</div>` : ''}
    ${body}
  </td></tr></tbody></table>`;
  document.body.appendChild(d);
  document.body.classList.add('pd-on');
  const done = () => { document.body.classList.remove('pd-on'); d.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  const imgs = [...d.querySelectorAll('img')];
  Promise.all(imgs.map((i) => (i.complete ? 1 : new Promise((r) => { i.onload = i.onerror = r; })))).then(() => setTimeout(() => window.print(), 60));
}

import { money, nf, bookNo } from './ui.js';

export function printStatement({ c, rows, stats, range, reg, shop }) {
  const body = pdStats(stats)
    + pdHead(L('লেনদেনের বিবরণ', 'Transaction details'))
    + (rows.length ? pdTable(
      [{ h: L('তারিখ', 'Date') }, { h: L('বিবরণ', 'Details') }, { h: L('বাকি', 'Charge'), r: 1 }, { h: L('জমা', 'Paid'), r: 1 }, { h: L('ব্যালেন্স', 'Balance'), r: 1, b: 1 }],
      rows.map((r) => Object.assign([fdate(r.date), r.detail, r.charge ? money(r.charge) : '', r.pay ? money(r.pay) : '', r.void ? '' : money(r.bal)], { _cls: r.void ? 'vd' : '' })),
      { foot: ['', L('বর্তমান মোট বাকি', 'Current total due'), '', '', money(c.balance)] }) : `<p class="pd-note">${L('কোনো লেনদেন নেই', 'No transactions')}</p>`);
  printDoc({ label: L('বাকি খাতার স্টেটমেন্ট', 'Credit statement'), title: L('বাকি খাতার স্টেটমেন্ট', 'Credit Statement'), range: range || '', party: L('কাস্টমার', 'Customer'), partyName: c.name, partySub: [c.book_number ? bookNo(c.book_number) : '', c.phone, c.address].filter(Boolean).join(' · '), body, id: c.book_number ? 'B' + c.book_number : '', reg, shop });
}
export { nf };
