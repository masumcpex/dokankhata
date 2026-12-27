// Premium print / PDF layout: cream paper, gold rules, serif titles, footer with QR.
// printDoc() builds a hidden #pd block, prints it, then removes it.
import { S, L } from './state.js';
import { fdate } from './ui.js';

const QR = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 29 29" shape-rendering="crispEdges"><rect x="-2" y="-2" width="29" height="29" fill="#fff"/><path fill="#0f1b3d" d="M0 0h1v1h-1zM1 0h1v1h-1zM2 0h1v1h-1zM3 0h1v1h-1zM4 0h1v1h-1zM5 0h1v1h-1zM6 0h1v1h-1zM8 0h1v1h-1zM11 0h1v1h-1zM12 0h1v1h-1zM14 0h1v1h-1zM16 0h1v1h-1zM18 0h1v1h-1zM19 0h1v1h-1zM20 0h1v1h-1zM21 0h1v1h-1zM22 0h1v1h-1zM23 0h1v1h-1zM24 0h1v1h-1zM0 1h1v1h-1zM6 1h1v1h-1zM8 1h1v1h-1zM9 1h1v1h-1zM11 1h1v1h-1zM18 1h1v1h-1zM24 1h1v1h-1zM0 2h1v1h-1zM2 2h1v1h-1zM3 2h1v1h-1zM4 2h1v1h-1zM6 2h1v1h-1zM8 2h1v1h-1zM10 2h1v1h-1zM13 2h1v1h-1zM15 2h1v1h-1zM16 2h1v1h-1zM18 2h1v1h-1zM20 2h1v1h-1zM21 2h1v1h-1zM22 2h1v1h-1zM24 2h1v1h-1zM0 3h1v1h-1zM2 3h1v1h-1zM3 3h1v1h-1zM4 3h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM13 3h1v1h-1zM15 3h1v1h-1zM18 3h1v1h-1zM20 3h1v1h-1zM21 3h1v1h-1zM22 3h1v1h-1zM24 3h1v1h-1zM0 4h1v1h-1zM2 4h1v1h-1zM3 4h1v1h-1zM4 4h1v1h-1zM6 4h1v1h-1zM8 4h1v1h-1zM10 4h1v1h-1zM12 4h1v1h-1zM14 4h1v1h-1zM16 4h1v1h-1zM18 4h1v1h-1zM20 4h1v1h-1zM21 4h1v1h-1zM22 4h1v1h-1zM24 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM11 5h1v1h-1zM12 5h1v1h-1zM13 5h1v1h-1zM18 5h1v1h-1zM24 5h1v1h-1zM0 6h1v1h-1zM1 6h1v1h-1zM2 6h1v1h-1zM3 6h1v1h-1zM4 6h1v1h-1zM5 6h1v1h-1zM6 6h1v1h-1zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM19 6h1v1h-1zM20 6h1v1h-1zM21 6h1v1h-1zM22 6h1v1h-1zM23 6h1v1h-1zM24 6h1v1h-1zM9 7h1v1h-1zM11 7h1v1h-1zM13 7h1v1h-1zM16 7h1v1h-1zM0 8h1v1h-1zM3 8h1v1h-1zM4 8h1v1h-1zM5 8h1v1h-1zM6 8h1v1h-1zM7 8h1v1h-1zM8 8h1v1h-1zM9 8h1v1h-1zM10 8h1v1h-1zM11 8h1v1h-1zM14 8h1v1h-1zM15 8h1v1h-1zM16 8h1v1h-1zM17 8h1v1h-1zM20 8h1v1h-1zM22 8h1v1h-1zM23 8h1v1h-1zM24 8h1v1h-1zM0 9h1v1h-1zM4 9h1v1h-1zM5 9h1v1h-1zM8 9h1v1h-1zM9 9h1v1h-1zM10 9h1v1h-1zM13 9h1v1h-1zM14 9h1v1h-1zM15 9h1v1h-1zM19 9h1v1h-1zM20 9h1v1h-1zM21 9h1v1h-1zM22 9h1v1h-1zM23 9h1v1h-1zM0 10h1v1h-1zM2 10h1v1h-1zM4 10h1v1h-1zM6 10h1v1h-1zM7 10h1v1h-1zM8 10h1v1h-1zM9 10h1v1h-1zM12 10h1v1h-1zM13 10h1v1h-1zM15 10h1v1h-1zM17 10h1v1h-1zM18 10h1v1h-1zM19 10h1v1h-1zM20 10h1v1h-1zM21 10h1v1h-1zM24 10h1v1h-1zM0 11h1v1h-1zM3 11h1v1h-1zM4 11h1v1h-1zM8 11h1v1h-1zM9 11h1v1h-1zM10 11h1v1h-1zM11 11h1v1h-1zM14 11h1v1h-1zM16 11h1v1h-1zM18 11h1v1h-1zM19 11h1v1h-1zM20 11h1v1h-1zM21 11h1v1h-1zM22 11h1v1h-1zM23 11h1v1h-1zM24 11h1v1h-1zM0 12h1v1h-1zM1 12h1v1h-1zM3 12h1v1h-1zM6 12h1v1h-1zM9 12h1v1h-1zM11 12h1v1h-1zM12 12h1v1h-1zM15 12h1v1h-1zM18 12h1v1h-1zM19 12h1v1h-1zM24 12h1v1h-1zM0 13h1v1h-1zM1 13h1v1h-1zM4 13h1v1h-1zM5 13h1v1h-1zM8 13h1v1h-1zM9 13h1v1h-1zM14 13h1v1h-1zM15 13h1v1h-1zM16 13h1v1h-1zM17 13h1v1h-1zM20 13h1v1h-1zM23 13h1v1h-1zM0 14h1v1h-1zM1 14h1v1h-1zM4 14h1v1h-1zM6 14h1v1h-1zM10 14h1v1h-1zM11 14h1v1h-1zM12 14h1v1h-1zM13 14h1v1h-1zM14 14h1v1h-1zM15 14h1v1h-1zM18 14h1v1h-1zM20 14h1v1h-1zM21 14h1v1h-1zM22 14h1v1h-1zM23 14h1v1h-1zM24 14h1v1h-1zM0 15h1v1h-1zM2 15h1v1h-1zM5 15h1v1h-1zM7 15h1v1h-1zM8 15h1v1h-1zM10 15h1v1h-1zM11 15h1v1h-1zM15 15h1v1h-1zM16 15h1v1h-1zM17 15h1v1h-1zM19 15h1v1h-1zM21 15h1v1h-1zM22 15h1v1h-1zM24 15h1v1h-1zM0 16h1v1h-1zM2 16h1v1h-1zM3 16h1v1h-1zM6 16h1v1h-1zM9 16h1v1h-1zM14 16h1v1h-1zM15 16h1v1h-1zM16 16h1v1h-1zM17 16h1v1h-1zM18 16h1v1h-1zM19 16h1v1h-1zM20 16h1v1h-1zM22 16h1v1h-1zM23 16h1v1h-1zM8 17h1v1h-1zM9 17h1v1h-1zM11 17h1v1h-1zM12 17h1v1h-1zM13 17h1v1h-1zM16 17h1v1h-1zM20 17h1v1h-1zM22 17h1v1h-1zM23 17h1v1h-1zM0 18h1v1h-1zM1 18h1v1h-1zM2 18h1v1h-1zM3 18h1v1h-1zM4 18h1v1h-1zM5 18h1v1h-1zM6 18h1v1h-1zM8 18h1v1h-1zM9 18h1v1h-1zM10 18h1v1h-1zM11 18h1v1h-1zM16 18h1v1h-1zM18 18h1v1h-1zM20 18h1v1h-1zM24 18h1v1h-1zM0 19h1v1h-1zM6 19h1v1h-1zM8 19h1v1h-1zM10 19h1v1h-1zM12 19h1v1h-1zM14 19h1v1h-1zM15 19h1v1h-1zM16 19h1v1h-1zM20 19h1v1h-1zM23 19h1v1h-1zM24 19h1v1h-1zM0 20h1v1h-1zM2 20h1v1h-1zM3 20h1v1h-1zM4 20h1v1h-1zM6 20h1v1h-1zM8 20h1v1h-1zM10 20h1v1h-1zM12 20h1v1h-1zM13 20h1v1h-1zM14 20h1v1h-1zM15 20h1v1h-1zM16 20h1v1h-1zM17 20h1v1h-1zM18 20h1v1h-1zM19 20h1v1h-1zM20 20h1v1h-1zM23 20h1v1h-1zM24 20h1v1h-1zM0 21h1v1h-1zM2 21h1v1h-1zM3 21h1v1h-1zM4 21h1v1h-1zM6 21h1v1h-1zM8 21h1v1h-1zM14 21h1v1h-1zM15 21h1v1h-1zM16 21h1v1h-1zM17 21h1v1h-1zM18 21h1v1h-1zM23 21h1v1h-1zM24 21h1v1h-1zM0 22h1v1h-1zM2 22h1v1h-1zM3 22h1v1h-1zM4 22h1v1h-1zM6 22h1v1h-1zM10 22h1v1h-1zM12 22h1v1h-1zM14 22h1v1h-1zM16 22h1v1h-1zM20 22h1v1h-1zM21 22h1v1h-1zM22 22h1v1h-1zM23 22h1v1h-1zM24 22h1v1h-1zM0 23h1v1h-1zM6 23h1v1h-1zM9 23h1v1h-1zM10 23h1v1h-1zM14 23h1v1h-1zM18 23h1v1h-1zM19 23h1v1h-1zM20 23h1v1h-1zM22 23h1v1h-1zM23 23h1v1h-1zM24 23h1v1h-1zM0 24h1v1h-1zM1 24h1v1h-1zM2 24h1v1h-1zM3 24h1v1h-1zM4 24h1v1h-1zM5 24h1v1h-1zM6 24h1v1h-1zM8 24h1v1h-1zM9 24h1v1h-1zM13 24h1v1h-1zM14 24h1v1h-1zM16 24h1v1h-1zM18 24h1v1h-1zM21 24h1v1h-1zM24 24h1v1h-1z"/></svg>';
const SITE = 'masumcpex.com';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const pdTable = (cols, rows, opt = {}) => `<table class="pd-tbl"><thead><tr>${cols.map((c) => `<th class="${c.r ? 'r' : ''}">${esc(c.h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr class="${r._cls || ''}">${cols.map((c, i) => `<td class="${c.r ? 'r' : ''} ${c.b ? 'b' : ''}">${c.raw ? r[i] : esc(r[i])}</td>`).join('')}</tr>`).join('')}</tbody>${opt.foot ? `<tfoot><tr>${opt.foot.map((v, i) => `<td class="${cols[i] && cols[i].r ? 'r' : ''}">${esc(v)}</td>`).join('')}</tr></tfoot>` : ''}</table>`;
export const pdHead = (t) => `<h3 class="pd-h">${esc(t)}</h3>`;
export const pdStats = (list) => `<div class="pd-stats">${list.map((s) => `<div><i></i><span class="k">${esc(s.k)}</span><b>${esc(s.v)}</b>${s.s ? `<small>${esc(s.s)}</small>` : ''}</div>`).join('')}</div>`;
export const pdKv = (list) => `<div class="pd-kv">${list.map((s) => `<div><span>${esc(s.k)}</span><b>${esc(s.v)}</b></div>`).join('')}</div>`;

export function printDoc({ label, title, range, party, partyName, partySub, body, id }) {
  const sh = S.shop || {};
  const now = new Date();
  const rid = 'R-' + String(now.getFullYear()).slice(2) + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0') + '-' + (id || Math.random().toString(36).slice(2, 7)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const gen = fdate(now.toISOString());
  const logo = sh.logo_url ? `<img src="${esc(sh.logo_url)}" alt="">` : `<b>${esc((sh.name || 'C').trim()[0] || 'C')}</b>`;
  const old = document.getElementById('pd'); if (old) old.remove();
  const d = document.createElement('div'); d.id = 'pd';
  d.innerHTML = `<div class="pd-frame"></div>
  <div class="pd-foot"><div class="pd-fl"><b>${SITE}</b><span>info@masumcpex.com</span></div><div class="pd-fm"><span>${L('রিপোর্ট আইডি', 'Report ID')}: ${esc(rid)}</span></div><div class="pd-fr"><span>${L('তৈরি', 'Generated')}: ${esc(gen)}</span><em>${L('ভিজিট করতে স্ক্যান করুন', 'SCAN TO VISIT')}</em></div><div class="pd-qr">${QR}</div></div>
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

// rows: [{ date, detail, charge, pay, bal, void }] oldest first
export function printStatement({ c, rows, stats, range }) {
  const body = pdStats(stats)
    + pdHead(L('লেনদেনের বিবরণ', 'Transaction details'))
    + (rows.length ? pdTable(
      [{ h: L('তারিখ', 'Date') }, { h: L('বিবরণ', 'Details') }, { h: L('বাকি', 'Charge'), r: 1 }, { h: L('জমা', 'Paid'), r: 1 }, { h: L('ব্যালেন্স', 'Balance'), r: 1, b: 1 }],
      rows.map((r) => Object.assign([fdate(r.date), r.detail, r.charge ? money(r.charge) : '', r.pay ? money(r.pay) : '', r.void ? '' : money(r.bal)], { _cls: r.void ? 'vd' : '' })),
      { foot: ['', L('বর্তমান মোট বাকি', 'Current total due'), '', '', money(c.balance)] }) : `<p class="pd-note">${L('কোনো লেনদেন নেই', 'No transactions')}</p>`);
  printDoc({ label: L('বাকি খাতার স্টেটমেন্ট', 'Credit statement'), title: L('বাকি খাতার স্টেটমেন্ট', 'Credit Statement'), range: range || '', party: L('কাস্টমার', 'Customer'), partyName: c.name, partySub: [c.book_number ? bookNo(c.book_number) : '', c.phone, c.address].filter(Boolean).join(' · '), body, id: c.book_number ? 'B' + c.book_number : '' });
}
export { nf };
