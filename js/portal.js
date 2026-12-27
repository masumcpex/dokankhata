// Customer portal: read-only. The customer opens portal.html?t=<private token>.
import { S, L, setLang, setTheme, applyBrand } from './state.js';
import { html, raw, icon, money, nf, qtyf, unitName, fdate, fdatetime, avatar, bookNo, on, $, $$, emptyState, loadingBox } from './ui.js';
import { printStatement } from './printdoc.js';
import { isConfigured, initClient, explain } from './api.js';

let root = document.getElementById('app');
let extra = {};
const token = new URLSearchParams(location.search).get('t');
let data = null, tab = 'ledger';

async function main() {
  setLang(S.lang); setTheme(S.theme);
  if (!isConfigured() || !token || !/^[0-9a-f-]{36}$/i.test(token)) return fail(L('লিংকটি সঠিক নয়', 'This link is not valid'));
  root.innerHTML = loadingBox().toString();
  try {
    const sb = await initClient({ persist: false });
    const r = await sb.rpc('portal_get', { p_token: token });
    if (r.error) throw r.error;
    data = r.data;
  } catch (e) { return fail(/E:not_found/.test(String(e.message)) ? L('এই লিংকটি আর কাজ করছে না। দোকানদারের কাছ থেকে নতুন লিংক নিন।', 'This link no longer works. Ask the shop for a new one.') : explain(e)); }
  S.shop = { timezone: 'Asia/Kuala_Lumpur' };
  applyBrand(data.shop.brand_color);
  document.title = data.shop.name + ' · ' + data.customer.name;
  draw();
}
function fail(msg) { root.innerHTML = html`<div class="center-screen"><div class="card stack center" style="max-width:420px">${icon('alert', 'i-lg')}<p>${msg}</p></div></div>`.toString(); }


const pctChip = (cur, prev) => {
  if (!(prev > 0)) return '';
  const p = Math.round(((cur - prev) / prev) * 100);
  return html`<span class="db-dl flat">${p === 0 ? '' : p > 0 ? '+' : '−'}${nf(Math.abs(p), 0)}%</span>`;
};
function analysis() {
  const day = {};
  const add = (d, v) => { if (d) day[d] = (day[d] || 0) + Number(v || 0); };
  data.bills.forEach((b) => add(b.sale_date, b.total));
  data.entries.forEach((e) => { if (!e.invoice_no && (e.kind === 'charge' || e.kind === 'cash' || e.kind === 'online_qr')) add(e.entry_date, e.amount); });
  const t = data.today, d = new Date(t + 'T12:00:00Z');
  const iso = (x) => x.toISOString().slice(0, 10);
  const yd = iso(new Date(d.getTime() - 864e5));
  const ym = t.slice(0, 7), dayN = Number(t.slice(8, 10));
  const lm = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1, 12));
  const lmKey = iso(lm).slice(0, 7);
  const sum = (f) => Object.keys(day).filter(f).reduce((a, k) => a + day[k], 0);
  const mtd = sum((k) => k.startsWith(ym));
  const lmFull = sum((k) => k.startsWith(lmKey));
  const lmSame = sum((k) => k.startsWith(lmKey) && Number(k.slice(8, 10)) <= dayN);
  return { today: day[t] || 0, yest: day[yd] || 0, mtd, lmFull, lmSame, any: Object.keys(day).length > 0 };
}
const billCard = (b) => html`<details class="card"><summary class="row between" style="cursor:pointer;list-style:none"><span><b>${b.invoice_no}</b> <span class="muted sm">· ${fdate(b.sale_date)}</span></span><b class="num">${money(b.total)}</b></summary>
        <div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><tbody>${b.items.map((i) => html`<tr><td>${i.name}</td><td class="r num">${qtyf(i.qty)} ${unitName(i.unit)}</td><td class="r num">${money(i.line_total)}</td></tr>`)}</tbody></table></div>
        <div class="row between sm" style="margin-top:8px"><span>${L('পরিশোধ ', 'Paid ')}${money(b.paid)}</span>${b.due > 0 ? html`<span class="due">${L('বাকি ', 'Due ')}${money(b.due)}</span>` : ''}</div></details>`;
function billsByMonth() {
  if (!data.bills.length) return emptyState('file', L('কোনো বিল নেই', 'No bills yet'));
  const groups = {};
  data.bills.forEach((b) => { const k = String(b.sale_date).slice(0, 7); (groups[k] = groups[k] || []).push(b); });
  return html`<div class="stack">${Object.keys(groups).sort().reverse().map((k) => html`<div class="row between" style="margin-top:4px"><b>${new Intl.DateTimeFormat(S.lang === 'bn' ? 'bn-BD-u-nu-latn' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(k + '-15T12:00:00Z'))}</b><span class="muted sm">${money(groups[k].reduce((a, b) => a + Number(b.total), 0))}</span></div>${groups[k].map((b) => billCard(b))}`)}</div>`;
}

function draw() {
  const c = data.customer, sh = data.shop;
  let bal = 0; const asc = [...data.entries].reverse().map((e) => { bal += (e.kind === 'charge' || e.kind === 'opening' ? 1 : e.kind === 'payment' ? -1 : 0) * Number(e.amount); return { ...e, bal }; }).reverse();
  const an = analysis();
  const todayBills = data.bills.filter((b) => b.sale_date === data.today);
  root.innerHTML = html`<div class="portal-wrap">
    <header class="row no-print" style="justify-content:space-between"><div class="row">${sh.logo_url ? html`<span class="avatar sm"><img src="${sh.logo_url}" alt=""></span>` : html`<span class="avatar sm">${sh.name.trim()[0]}</span>`}<div><b>${sh.name}</b>${sh.phone ? html`<div class="muted xs"><a href="tel:${sh.phone}">${sh.phone}</a></div>` : ''}</div></div>
      <div class="row">${extra.signOut ? html`<button class="btn btn-ghost btn-sm" id="so" aria-label="${L('লগআউট', 'Sign out')}">${icon('logout', 'i-sm')}</button>` : ''}<button class="btn btn-ghost btn-sm" id="lg"><b>${S.lang === 'bn' ? 'EN' : 'বাং'}</b></button><button class="btn btn-ghost btn-icon btn-sm" id="th" aria-label="theme">${icon(S.theme === 'dark' ? 'sun' : 'moon')}</button></div></header>
    ${extra.accounts && extra.accounts.length > 1 ? html`<select class="select no-print" id="acc">${extra.accounts.map((a) => html`<option value="${a.customer_id}" ${a.customer_id === extra.current ? 'selected' : ''}>${a.shop_name} · ${a.name}</option>`)}</select>` : ''}
    <section class="card print-area"><div class="print-only"><h2>${sh.name}</h2><div>${L('বাকি খাতার স্টেটমেন্ট', 'Credit statement')} — ${fdate(data.today)}</div></div>
      <div class="row" style="gap:14px">${avatar(c.name, c.photo_url, 'sm round')}<div class="grow"><h1>${c.name}</h1><div class="muted sm">${c.book_number ? bookNo(c.book_number) : ''}${c.occupation ? ' · ' + c.occupation : ''}</div></div></div>
      <div style="margin-top:16px"><div class="muted sm">${L('বর্তমান মোট বাকি', 'Current total due')}</div><div class="${c.balance > 0 ? 'due' : 'clear'}" style="font-size:2.2rem;line-height:1.2">${money(c.balance)}</div></div>
      <div class="grid g3" style="margin-top:14px;gap:10px;grid-template-columns:repeat(3,minmax(0,1fr))"><div><div class="muted xs">${L('মোট কেনাকাটা', 'Total purchases')}</div><b class="num">${money(c.total_purchase)}</b></div><div><div class="muted xs">${L('মোট পরিশোধ', 'Total paid')}</div><b class="num">${money(c.total_paid)}</b></div><div><div class="muted xs">${L('মোট বিল', 'Bills')}</div><b class="num">${nf(data.bill_count, 0)}</b></div></div></section>
    ${an.any ? html`<section class="card no-print"><h2 style="margin-bottom:10px">${L('আমার কেনাকাটার হিসাব', 'My purchases')}</h2><div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
      <div><div class="muted xs">${L('আজ', 'Today')}</div><b class="num">${money(an.today)}</b> ${pctChip(an.today, an.yest)}<div class="muted xs">${L('গতকাল ', 'Yesterday ')}${money(an.yest)}</div></div>
      <div><div class="muted xs">${L('এই মাস (এখন পর্যন্ত)', 'This month so far')}</div><b class="num">${money(an.mtd)}</b> ${pctChip(an.mtd, an.lmSame)}<div class="muted xs">${L('গত মাসে একই সময়ে ', 'Same days last month ')}${money(an.lmSame)}</div></div>
      <div><div class="muted xs">${L('গত মাস (পুরো)', 'Last month (full)')}</div><b class="num">${money(an.lmFull)}</b></div></div></section>` : ''}
    ${todayBills.length ? html`<section class="card no-print"><h2 style="margin-bottom:8px">${L('আজকের বিল', "Today's bills")}</h2>${todayBills.map((b) => html`<div class="row between" style="padding:6px 0"><span>${b.invoice_no}</span><b class="num">${money(b.total)}</b></div>`)}</section>` : ''}
    <div class="row between no-print"><div class="seg"><button data-t="ledger" class="${tab === 'ledger' ? 'on' : ''}">${L('লেনদেন', 'Transactions')}</button><button data-t="bills" class="${tab === 'bills' ? 'on' : ''}">${L('বিল', 'Bills')}</button></div><button class="btn btn-outline btn-sm" id="pr">${icon('print', 'i-sm')} PDF</button></div>
    ${tab === 'ledger' ? html`<section class="card pad0">${asc.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('তারিখ', 'Date')}</th><th>${L('বিবরণ', 'Details')}</th><th class="r">${L('বাকি', 'Charge')}</th><th class="r">${L('জমা', 'Paid')}</th><th class="r">${L('ব্যালেন্স', 'Balance')}</th></tr></thead><tbody>
      ${asc.map((e) => html`<tr><td class="sm nowrap">${fdate(e.entry_date)}</td><td>${e.invoice_no || e.note || (e.kind === 'charge' ? L('বাকি', 'Credit') : e.kind === 'opening' ? L('পুরোনো বাকি', 'Opening balance') : e.kind === 'cash' ? L('নগদ ', 'Cash ') + money(e.amount) : e.kind === 'online_qr' ? L('অনলাইন ', 'Online ') + money(e.amount) : L('জমা', 'Payment'))}</td><td class="r num ${e.kind === 'charge' ? 'due' : ''}">${e.kind === 'charge' ? money(e.amount) : ''}</td><td class="r num ${e.kind === 'payment' ? 'clear' : ''}">${e.kind === 'payment' ? money(e.amount) : ''}</td><td class="r num ledger-bal">${money(e.bal)}</td></tr>`)}</tbody></table></div>` : emptyState('book', L('এখনো কোনো লেনদেন নেই', 'No transactions yet'))}</section>`
      : billsByMonth()}
    <p class="muted xs center no-print">${L('এটি শুধু দেখার পেজ। কিছু বদলানো যায় না।', 'This page is read-only.')}</p></div>`.toString();
  $('#lg').onclick = () => { setLang(S.lang === 'bn' ? 'en' : 'bn'); draw(); };
  $('#th').onclick = () => { setTheme(S.theme === 'dark' ? 'light' : 'dark'); applyBrand(sh.brand_color); draw(); };
  $('#pr').onclick = () => {
    const rows = [...asc].reverse().map((e) => ({ date: e.entry_date, detail: e.invoice_no || e.note || (e.kind === 'charge' ? L('বাকি', 'Credit') : e.kind === 'opening' ? L('পুরোনো বাকি', 'Opening balance') : e.kind === 'cash' ? L('নগদ', 'Cash') : e.kind === 'online_qr' ? L('অনলাইন', 'Online') : L('জমা', 'Payment')), charge: e.kind === 'charge' || e.kind === 'opening' ? Number(e.amount) : 0, pay: e.kind === 'payment' ? Number(e.amount) : 0, bal: e.bal, void: false }));
    printStatement({ c: { ...c, address: '' }, rows, range: fdate(data.today),
      stats: [{ k: L('বর্তমান বাকি', 'Current due'), v: money(c.balance) }, { k: L('মোট কেনাকাটা', 'Total purchases'), v: money(c.total_purchase) }, { k: L('মোট পরিশোধ', 'Total paid'), v: money(c.total_paid) }, { k: L('মোট বিল', 'Total bills'), v: nf(data.bill_count || 0, 0) }] });
  };
  if ($('#so')) $('#so').onclick = extra.signOut;
  if ($('#acc')) $('#acc').onchange = (e) => extra.onSwitch(e.target.value);
  on(root, 'click', '[data-t]', (e, b) => { tab = b.dataset.t; draw(); });
}
if (location.pathname.endsWith('portal.html')) main();

export function drawPortal(rootEl, d, ex = {}) {
  root = rootEl; data = d; extra = ex; tab = 'ledger';
  if (!S.shop) S.shop = { timezone: 'Asia/Kuala_Lumpur' };
  applyBrand(d.shop.brand_color); draw();
}
