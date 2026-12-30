import { S, L, setLang, setTheme, applyBrand, inEnglish } from './state.js';
import { html, raw, icon, money, nf, qtyf, unitName, fdate, fdatetime, avatar, bookNo, on, $, $$, emptyState, loadingBox } from './ui.js';
import { printStatement, issueReport, stampText } from './printdoc.js';
import { isConfigured, initClient, explain } from './api.js';

let root = document.getElementById('app');
let extra = {};
const qs = new URLSearchParams(location.search);
const token = qs.get('t');
let data = null, tab = 'ledger';

async function main() {
  if (qs.has('v')) return verifyMain();
  setLang(S.lang); setTheme(S.theme);
  if (!isConfigured() || !token || !/^[0-9a-f-]{36}$/i.test(token)) return fail(L('লিংকটি সঠিক নয়', 'This link is not valid'));
  root.innerHTML = loadingBox().toString();
  try {
    const sb = await initClient({ persist: false });
    const r = await sb.rpc('portal_get', { p_token: token });
    if (r.error) throw r.error;
    data = r.data;
  } catch (e) { return fail(/E:not_found/.test(String(e.message)) ? L('এই লিংকটি আর কাজ করছে না। দোকানদারের কাছ থেকে নতুন লিংক নিন।', 'This link no longer works. Ask the shop for a new one.') : explain(e)); }
  S.shop = { ...data.shop, timezone: 'Asia/Kuala_Lumpur' };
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
  $('#pr').onclick = async () => {
    const reg = await issueReport({ portal: true, params: { p_token: token, p_range: fdate(data.today) } });
    inEnglish(() => {
    const rows = [...asc].reverse().map((e) => ({ date: e.entry_date, detail: e.invoice_no || e.note || (e.kind === 'charge' ? L('বাকি', 'Credit') : e.kind === 'opening' ? L('পুরোনো বাকি', 'Opening balance') : e.kind === 'cash' ? L('নগদ', 'Cash') : e.kind === 'online_qr' ? L('অনলাইন', 'Online') : L('জমা', 'Payment')), charge: e.kind === 'charge' || e.kind === 'opening' ? Number(e.amount) : 0, pay: e.kind === 'payment' ? Number(e.amount) : 0, bal: e.bal, void: false }));
    printStatement({ c: { ...c, address: '' }, rows, range: fdate(data.today),
      stats: [{ k: L('বর্তমান বাকি', 'Current due'), v: money(c.balance) }, { k: L('মোট কেনাকাটা', 'Total purchases'), v: money(c.total_purchase) }, { k: L('মোট পরিশোধ', 'Total paid'), v: money(c.total_paid) }, { k: L('মোট বিল', 'Total bills'), v: nf(data.bill_count || 0, 0) }], reg });
    });
  };
  if ($('#so')) $('#so').onclick = extra.signOut;
  if ($('#acc')) $('#acc').onchange = (e) => extra.onSwitch(e.target.value);
  on(root, 'click', '[data-t]', (e, b) => { tab = b.dataset.t; draw(); });
}
const KIND = () => ({ statement: L('কাস্টমার স্টেটমেন্ট', 'Customer statement'), invoice: L('বিল / ইনভয়েস', 'Invoice'), report: L('ব্যবসার রিপোর্ট', 'Business report'), accounts: L('সব হিসাবের রিপোর্ট', 'Complete accounts report') });
const ROLE = () => ({ owner: L('দোকান মালিক', 'Shop owner'), manager: L('ম্যানেজার', 'Manager'), staff: L('কর্মচারী', 'Staff'), viewer: L('দর্শক', 'Viewer'), customer: L('কাস্টমার', 'Customer') });
const ROWL = { 'Current due': ['বর্তমান বাকি'], 'Total purchases': ['মোট কেনাকাটা'], 'Total paid': ['মোট পরিশোধ'], 'Total bills': ['মোট বিল'], 'Bill total': ['বিলের মোট'], Paid: ['পরিশোধ'], Due: ['বাকি'], 'Total sales': ['মোট বিক্রি'], Expenses: ['খরচ'], Collections: ['বাকি সংগ্রহ'], 'New credit': ['নতুন বাকি'], 'Est. profit': ['আনুমানিক লাভ'], Loss: ['ক্ষতি'], 'Total expenses': ['মোট খরচ'], 'Current total due': ['মোট বাকি (এখন)'] };
let vstate = { code: qs.get('v') || '', res: null, err: '', busy: false };
async function verifyMain() {
  setLang(S.lang); setTheme(S.theme);
  document.title = L('রিপোর্ট যাচাই', 'Verify report');
  root = document.getElementById('app');
  if (!isConfigured()) return fail(L('সিস্টেম প্রস্তুত নয়', 'System is not configured'));
  drawVerify();
  if (vstate.code.trim()) doVerify();
}
async function doVerify() {
  const code = vstate.code.trim();
  if (!code) return;
  vstate = { code, res: null, err: '', busy: true };
  drawVerify();
  try {
    const sb = await initClient({ persist: false });
    const r = await sb.rpc('report_verify', { p_code: code });
    if (r.error) throw r.error;
    vstate.res = r.data;
    if (r.data && r.data.found) applyBrand(r.data.shop.brand_color);
  } catch (e) {
    vstate.err = /E:too_many/.test(String(e.message)) ? L('অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।', 'Too many attempts. Please try again in a few minutes.') : L('এখন যাচাই করা যাচ্ছে না। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'Could not verify right now. Check your connection and try again.');
  }
  vstate.busy = false;
  drawVerify();
}
function drawVerify() {
  const { code, res, err, busy } = vstate;
  const row = (k, v) => html`<div class="vr-row"><span class="muted">${k}</span><b>${v}</b></div>`;
  let body = '';
  if (busy) body = html`<div class="center muted" style="padding:24px">${L('যাচাই হচ্ছে...', 'Verifying...')}</div>`;
  else if (err) body = html`<div class="err-box">${err}</div>`;
  else if (res && !res.found) body = html`<div class="vr-banner bad">${icon('alert', 'i-lg')}<div><b>${L('রিপোর্ট পাওয়া যায়নি', 'Report not found')}</b><div class="sm">${L('এই আইডি আমাদের রেকর্ডে নেই। আইডি আবার মিলিয়ে দেখুন। এটি নকল হতে পারে।', 'This ID is not in our records. Check the ID again. The document may be fake.')}</div></div></div>`;
  else if (res) {
    const ok = res.status === 'valid';
    const tz = res.tz || 'Asia/Kuala_Lumpur';
    const lab = (k) => (S.lang === 'bn' && ROWL[k] ? ROWL[k][0] : k);
    const rows = (res.rows || []).map((r) => html`${row(lab(r[0]), r[2] ? money(r[1]) : r[1])}`);
    let live = '';
    if (res.now && res.kind === 'statement') {
      const same = Number(res.now.due) === Number((res.rows || []).find((r) => r[0] === 'Current due') ? String((res.rows.find((r) => r[0] === 'Current due'))[1]).replace(/[^0-9.\-]/g, '') : NaN);
      live = html`<div class="vr-live"><b>${L('এখনকার অবস্থা', 'Status now')}</b>${row(L('এখনকার বাকি', 'Due now'), money(res.now.due))}<div class="xs muted">${same ? L('রিপোর্ট বের হওয়ার পর থেকে বাকির অঙ্ক বদলায়নি।', 'The due amount has not changed since this report was issued.') : L('রিপোর্ট বের হওয়ার পর বাকির অঙ্ক বদলেছে। উপরের অঙ্কগুলো বের হওয়ার সময়ের।', 'The due amount has changed since this report was issued. Figures above are as of issue time.')}</div></div>`;
    } else if (res.now && res.kind === 'invoice') {
      live = html`<div class="vr-live"><b>${L('এখনকার অবস্থা', 'Status now')}</b>${row(L('বিল', 'Bill'), res.now.status === 'active' ? L('চালু আছে', 'Active') : L('পরে বাতিল হয়েছে', 'Cancelled later'))}${row(L('এখনকার বাকি', 'Due now'), money(res.now.due))}</div>`;
    }
    body = html`
      <div class="vr-banner ${ok ? 'ok' : 'bad'}">${icon(ok ? 'check' : 'alert', 'i-lg')}<div><b>${ok ? L('যাচাই সফল: আসল রিপোর্ট', 'Verified: genuine report') : L('এই রিপোর্ট বাতিল করা হয়েছে', 'This report has been revoked')}</b><div class="sm">${ok ? L('এই রিপোর্টটি নিচের দোকান থেকে সত্যিই বের করা হয়েছে।', 'This report was issued by the shop below.') : L('দোকান এটি বাতিল করেছে। এটি আর গ্রহণযোগ্য নয়।', 'The shop has cancelled it. Do not accept it.')}</div></div></div>
      <div class="vr-shop">${res.shop.logo_url ? html`<img src="${res.shop.logo_url}" alt="">` : html`<b>${(res.shop.name || 'C').trim()[0]}</b>`}<div><b>${res.shop.name}</b>${res.shop.phone ? html`<div class="sm muted">${res.shop.phone}</div>` : ''}</div></div>
      <div class="vr-list">
        ${row(L('রিপোর্টের ধরন', 'Report type'), KIND()[res.kind] || res.kind)}
        ${row(L('রিপোর্ট আইডি', 'Report ID'), res.code)}
        ${row(L('বের করার সময়', 'Issued at'), stampText(res.at, tz))}
        ${row(L('বের করেছেন', 'Issued by'), ROLE()[res.by] || res.by)}
        ${res.customer ? row(L('কাস্টমার', 'Customer'), res.customer) : ''}
        ${res.kind === 'invoice' && res.ref ? row(L('বিল নম্বর', 'Bill no.'), res.ref) : ''}
        ${res.range ? row(L('সময়কাল', 'Period'), res.range) : ''}
      </div>
      ${rows.length ? html`<div class="vr-list"><b>${L('বের হওয়ার সময়ের অঙ্ক', 'Figures at time of issue')}</b>${rows}</div>` : ''}
      ${live}`;
  }
  root.innerHTML = html`<div class="center-screen"><div class="card stack" style="max-width:480px;width:100%;gap:14px">
    <div class="row" style="justify-content:space-between"><b style="font-size:1.1rem">${icon('shield', 'i-sm')} ${L('রিপোর্ট যাচাই', 'Verify a report')}</b><button class="btn btn-ghost btn-sm" id="vlg" type="button">${S.lang === 'bn' ? 'English' : 'বাংলা'}</button></div>
    <form id="vf" class="row" style="gap:8px"><input class="input" id="vc" style="flex:1" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="R-000000-XXXX-XXXX" value="${code}"><button class="btn btn-primary" type="submit">${L('যাচাই করুন', 'Verify')}</button></form>
    ${body}
    ${res || err ? html`<button class="btn btn-outline" id="vagain" type="button">${L('আরেকটি যাচাই করুন', 'Verify another')}</button>` : ''}
    <p class="muted xs center">${L('পিডিএফের নিচে থাকা Report ID লিখুন অথবা QR কোড স্ক্যান করুন।', 'Enter the Report ID printed at the bottom of the PDF, or scan its QR code.')}</p>
  </div></div>`.toString();
  $('#vf').onsubmit = (e) => { e.preventDefault(); vstate.code = $('#vc').value; doVerify(); };
  $('#vlg').onclick = () => { vstate.code = $('#vc').value; setLang(S.lang === 'bn' ? 'en' : 'bn'); drawVerify(); };
  if ($('#vagain')) $('#vagain').onclick = () => { vstate = { code: '', res: null, err: '', busy: false }; history.replaceState(null, '', 'portal.html?v'); drawVerify(); $('#vc').focus(); };
}
if (location.pathname.endsWith('portal.html')) main();

export function drawPortal(rootEl, d, ex = {}) {
  root = rootEl; data = d; extra = ex; tab = 'ledger';
  if (!S.shop) S.shop = { ...data.shop, timezone: 'Asia/Kuala_Lumpur' };
  applyBrand(d.shop.brand_color); draw();
}
