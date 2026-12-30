import { S, L, can, ROLE_LABEL } from '../state.js';
import { html, raw, icon, money, nf, fdate, qtyf, unitName, avatar, bookNo, on, $, emptyState, openModal } from '../ui.js';
import { rpc, run } from '../api.js';
import { barChart, donut } from '../charts.js';

const svg = (d, cls = '') => raw(`<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
const BELL = '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>';
const UP = '<path d="M12 19V5"/><path d="M5 12l7-7 7 7"/>';
const DOWN = '<path d="M12 5v14"/><path d="M19 12l-7 7-7-7"/>';
const RIGHT = '<path d="M9 6l6 6-6 6"/>';
const FLAT = '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>';

const pctOf = (cur, prev) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);
const delta = (cur, prev, inverse = false) => {
  const p = pctOf(cur, prev);
  if (p === null) return '';
  const good = inverse ? p <= 0 : p >= 0;
  return html`<span class="db-dl ${p === 0 ? 'flat' : good ? 'good' : 'bad'}">${svg(p === 0 ? FLAT : p > 0 ? UP : DOWN, 'i-xs')}${nf(Math.abs(p), 0)}%</span>`;
};

const card = (href, ic, label, value, foot, dl = '') => html`<a class="db-stat" href="${href}"><div class="db-stat-top"><span class="db-ic">${icon(ic, 'i-sm')}</span><span class="db-lb">${label}</span></div><div class="db-stat-val">${value}</div><div class="db-stat-foot"><span class="truncate">${foot}</span>${dl}</div></a>`;

const greeting = () => {
  const h = new Date().getHours();
  if (h < 5) return L('শুভ রাত্রি', 'Good night');
  if (h < 12) return L('শুভ সকাল', 'Good morning');
  if (h < 16) return L('শুভ দুপুর', 'Good afternoon');
  if (h < 19) return L('শুভ বিকেল', 'Good evening');
  return L('শুভ সন্ধ্যা', 'Good evening');
};

const WAVE = '<svg class="db-wave" viewBox="0 0 600 140" preserveAspectRatio="none" aria-hidden="true"><path d="M0 90 C 60 40, 120 40, 180 80 S 300 130, 360 80 S 480 30, 600 70 L600 140 L0 140Z" fill="currentColor" opacity=".10"/><path d="M0 100 C 70 60, 130 60, 200 95 S 320 135, 390 95 S 500 50, 600 85" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".45"/></svg>';

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('ড্যাশবোর্ড', 'Dashboard'));
  const sid = S.shop.id;
  const priv = can('seeCost');
  const safe = (p) => Promise.resolve(p).then((r) => r || []).catch(() => []);
  const payments = can('credit')
    ? safe(run(S.sb.from('credit_entries').select('id,amount,entry_date,created_at,customer_id').eq('shop_id', sid).eq('kind', 'payment').eq('status', 'active').order('created_at', { ascending: false }).limit(5)))
      .then(async (rows) => {
        if (!rows.length) return rows;
        const names = await safe(run(S.sb.from('customers').select('id,name,photo_url').in('id', [...new Set(rows.map((r) => r.customer_id))])));
        const nm = Object.fromEntries(names.map((c) => [c.id, c]));
        return rows.map((r) => ({ ...r, c: nm[r.customer_id] || null }));
      })
    : Promise.resolve([]);
  const [st, sales, pays, purchases, oos] = await Promise.all([
    rpc('dashboard_stats', { p_shop: sid }),
    safe(run(S.sb.from('sales').select('id,invoice_no,total,sale_type,created_at,customers(name)').eq('shop_id', sid).eq('status', 'active').order('created_at', { ascending: false }).limit(6))),
    payments,
    can('purchase') ? safe(run(S.sb.from('purchases').select('id,invoice_no,supplier_name,total,paid,purchase_date,created_at').eq('shop_id', sid).eq('status', 'active').order('created_at', { ascending: false }).limit(20))) : Promise.resolve([]),
    safe(run(S.sb.from('products').select('id,name,unit').eq('shop_id', sid).eq('active', true).eq('track_stock', true).lte('stock', 0).order('name').limit(30))),
  ]);
  if (!ctx.alive()) return;

  const dflt = { sales: 0, bills: 0, cash_sales: 0, credit_sales: 0, online_sales: 0, collections: 0, expenses: 0, purchases: 0, cogs: 0 };
  const y = { ...dflt, ...(st.y || {}) };
  const t = { ...dflt, ...(st.t || {}) }, m = { ...dflt, ...(st.m || {}) };
  st.top_due = st.top_due || []; st.low_stock = st.low_stock || []; st.best = st.best || [];
  const profitT = priv ? t.sales - t.cogs - t.expenses : null;
  const profitM = priv ? m.sales - m.cogs - m.expenses : null;
  const s = S.shop;

  let overdue = [];
  if (can('credit') && st.top_due.length) {
    const d30 = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const paid = await safe(run(S.sb.from('credit_entries').select('customer_id').eq('shop_id', sid).eq('kind', 'payment').eq('status', 'active').gte('entry_date', d30).in('customer_id', st.top_due.map((c) => c.id)).limit(200)));
    const ok = new Set(paid.map((r) => r.customer_id));
    overdue = st.top_due.filter((c) => Number(c.balance) > 0 && !ok.has(c.id));
  }
  if (!ctx.alive()) return;
  const lowN = Number(st.low_stock_count) || 0, oosN = oos.length;
  const alertN = lowN + oosN + overdue.length;

  const loc = S.lang === 'bn' ? 'bn-BD-u-nu-latn' : 'en-GB';
  const tz = s.timezone || undefined;
  const when = (ts) => { try { return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(new Date(ts)); } catch (e) { return ''; } };
  const lowMap = new Set(st.low_stock.map((p) => p.id));

  const sup = {};
  purchases.forEach((p) => { const k = p.supplier_name || L('নাম নেই', 'Unnamed'); const o = sup[k] || (sup[k] = { name: k, total: 0, due: 0, n: 0 }); o.total += Number(p.total); o.due += Math.max(0, Number(p.total) - Number(p.paid)); o.n += 1; });
  const sups = Object.values(sup).sort((a, b) => b.total - a.total).slice(0, 4);

  const head = (title, link, label) => html`<div class="card-head"><h2>${title}</h2>${link ? html`<a class="sm" href="${link}">${label || L('সব দেখুন', 'View all')}</a>` : ''}</div>`;
  const empty = (ic, tx) => emptyState(ic, tx);
  const row = (lead, title, sub, right, href) => html`<${href ? 'a' : 'div'} class="db-row" ${href ? raw(`href="${href}"`) : ''}>${lead}<div class="grow"><b class="truncate">${title}</b><span class="muted xs truncate">${sub}</span></div>${right}</${href ? 'a' : 'div'}>`;

  const dsal = t.sales - y.sales;

  el.innerHTML = html`<div class="db stack">
    <header class="db-top">
      ${s.logo_url ? html`<span class="avatar"><img src="${s.logo_url}" alt=""></span>` : html`<span class="avatar">${s.name.trim()[0].toUpperCase()}</span>`}
      <div class="grow"><h1 class="truncate">${s.name}</h1><div class="muted sm truncate">${fdate(st.today)} · ${ROLE_LABEL()[S.role]}</div></div>
      <button class="db-bell" id="bell" type="button" aria-label="${L('নোটিফিকেশন', 'Notifications')}">${svg(BELL)}${alertN ? html`<i>${alertN > 99 ? '99+' : nf(alertN, 0)}</i>` : ''}</button>
    </header>

    <section class="db-hero ${s.cover_url ? 'has-img' : ''}" style="${s.cover_url ? `background-image:url('${encodeURI(s.cover_url).replace(/'/g, '%27')}')` : ''}">
      ${raw(WAVE)}
      <div class="db-hero-in"><div class="db-hello">${greeting()}</div><div class="db-welcome">${L('আপনার দোকানের সারসংক্ষেপ', 'Your shop at a glance')}</div>
      <div class="db-hero-sub">${L('আজ ', 'Today ')}${nf(t.bills, 0)}${L(' টি বিল · মোট বিক্রি ', ' bills · sales ')}${money(t.sales)}</div></div>
    </section>

    <div class="db-grid">
      ${card('#/bills', 'cart', L('আজকের বিক্রি', "Today's sales"), money(t.sales), L(`নগদ ${money(t.cash_sales)} · অনলাইন ${money(t.online_sales)}`, `cash ${money(t.cash_sales)} · online ${money(t.online_sales)}`), delta(t.sales, y.sales))}
      ${card(can('credit') ? '#/credit' : '#/dashboard', 'wallet', L('আজ আদায়', "Today's collection"), money(t.collections), L('পুরোনো বাকির জমা', 'credit payments received'), delta(t.collections, y.collections))}
      ${card(can('credit') ? '#/credit' : '#/dashboard', 'book', L('মোট বাকি', 'Total outstanding'), money(st.total_due), L(`${nf(st.due_customers, 0)} জনের কাছে`, `from ${nf(st.due_customers, 0)} customers`))}
      ${card(can('expense') ? '#/expenses' : '#/dashboard', 'file', L('আজকের খরচ', "Today's expenses"), money(t.expenses), L('এই মাসে ', 'This month ') + money(m.expenses), delta(t.expenses, y.expenses, true))}
      ${priv ? html`<div class="db-stat"><div class="db-stat-top"><span class="db-ic">${icon('trend', 'i-sm')}</span><span class="db-lb">${L('আনুমানিক লাভ', 'Net profit')}</span><button type="button" class="btn btn-ghost btn-sm" id="pf-eye" aria-label="${L('লাভ দেখান বা লুকান', 'Show or hide profit')}" style="margin-left:auto;padding:4px">${icon('eyeoff', 'i-sm')}</button></div><div class="db-stat-val" id="pf-v">RM ••••</div><div class="db-stat-foot"><span class="truncate" id="pf-m">${L('এই মাসে ', 'This month ')}RM ••••</span></div></div>` : card('#/products', 'box', L('মোট পণ্য', 'Total products'), nf(st.product_count, 0), '')}
      ${card('#/products?low=1', 'alert', L('স্টক কমে গেছে', 'Low stock alerts'), L(`${nf(lowN, 0)} টি`, `${nf(lowN, 0)} items`), oosN ? L(`${nf(oosN, 0)} টি স্টক শেষ`, `${nf(oosN, 0)} out of stock`) : L('সব ঠিক আছে', 'all stocked'))}
    </div>

    ${can('sell') ? html`<a class="db-cta" href="#/pos?scan=1"><span class="db-cta-ic">${icon('barcode', 'i-lg')}</span><span class="grow"><b>${L('নতুন বিক্রি', 'New Sale')}</b><span>${L('বারকোড স্ক্যান করে বিল বানান', 'Scan barcode & create bill')}</span></span>${svg(RIGHT)}</a>` : ''}

    <div class="db-quick">
      ${can('purchase') ? html`<a href="#/purchases?new=1">${icon('truck')}<span>${L('কেনাকাটা', 'Purchase')}</span></a>` : ''}
      ${can('product') ? html`<a href="#/products">${icon('box')}<span>${L('স্টক যোগ', 'Add stock')}</span></a>` : ''}
      ${can('credit') ? html`<a href="#/credit?pay=1">${icon('wallet')}<span>${L('টাকা জমা', 'Receive payment')}</span></a>` : ''}
      ${can('credit') ? html`<a href="#/credit?quick=1">${icon('book')}<span>${L('বাকি এন্ট্রি', 'Credit entry')}</span></a>` : ''}
      ${can('customerNew') ? html`<a href="#/credit?new=1">${icon('users')}<span>${L('কাস্টমার যোগ', 'Add customer')}</span></a>` : ''}
      ${can('expense') ? html`<a href="#/expenses?new=1">${icon('file')}<span>${L('খরচ যোগ', 'Add expense')}</span></a>` : ''}
    </div>

    <section class="card"><div class="card-head"><h2>${L('বিক্রির সারসংক্ষেপ', 'Sales overview')}</h2>
      <div class="seg" id="seg"><button data-m="daily" class="on">${L('দৈনিক', 'Daily')}</button><button data-m="weekly">${L('সাপ্তাহিক', 'Weekly')}</button><button data-m="monthly">${L('মাসিক', 'Monthly')}</button></div></div>
      <div class="db-ov"><b>${money(t.sales)}</b>${delta(t.sales, y.sales)}<span class="muted sm">${L('গতকাল ', 'yesterday ')}${money(y.sales)}${y.sales > 0 || dsal !== 0 ? ' · ' + (dsal >= 0 ? '+' : '−') + money(Math.abs(dsal)) : ''}</span></div>
      <div id="chart"></div></section>

    <div class="grid split">
      <section class="card"><div class="card-head"><h2>${L('পেমেন্টের ধরন', 'Payment methods')}</h2>
        <div class="seg" id="dseg"><button data-r="t" class="on">${L('আজ', 'Today')}</button><button data-r="m">${L('এই মাস', 'This month')}</button></div></div>
        <div id="dn"></div><div class="dn-sum" id="dsum"></div></section>
      <section class="card"><div class="card-head"><h2>${L('ক্যাটাগরি অনুযায়ী বিক্রি', 'Sales by category')}</h2></div><div id="cats"></div></section>
    </div>

    <div class="grid split">
      <section class="card">${head(L('সেরা বিক্রি (এই মাস)', 'Top selling (this month)'))}
        ${st.best.length ? raw(st.best.map((x, i) => html`<div class="cat-row"><span class="truncate"><b>${nf(i + 1, 0)}.</b> ${x.name}</span><b>${money(x.amount)}</b><span class="muted" style="text-align:right">${nf(x.qty, 2).replace(/\.?0+$/, '')}</span></div>`.toString()).join('')) : empty('box', L('এখনো বিক্রি নেই', 'No sales yet'))}</section>
      <section class="card">${head(L('সাম্প্রতিক লেনদেন', 'Recent transactions'), '#/bills')}
        ${sales.length ? html`<div class="db-list">${sales.map((x) => row(html`<span class="db-dot ${x.sale_type === 'credit' ? 'warn' : 'ok'}"></span>`, x.invoice_no, `${x.customers && x.customers.name ? x.customers.name : L('নগদ', 'Cash')} · ${when(x.created_at)}`, html`<b>${money(x.total)}</b>`, '#/bills'))}</div>` : empty('file', L('এখনো কোনো বিক্রি নেই', 'No sales yet'))}</section>
    </div>

    <div class="grid split">
      <section class="card">${head(L('স্টক কম', 'Low stock products'), '#/products?low=1')}
        ${st.low_stock.length ? html`<div class="db-list">${st.low_stock.map((p) => row('', p.name, `${L('ন্যূনতম', 'Min')} ${qtyf(p.min_stock)} ${unitName(p.unit)}`, html`<span class="badge bad">${qtyf(p.stock)} ${unitName(p.unit)}</span>`, '#/products?low=1'))}</div>` : empty('box', L('সব পণ্যের স্টক ঠিক আছে', 'All products are stocked'))}</section>
      <section class="card">${head(L('স্টক শেষ', 'Out of stock'), '#/products')}
        ${oos.length ? html`<div class="db-list">${oos.slice(0, 6).map((p) => row('', p.name, lowMap.has(p.id) ? L('এখনই কিনতে হবে', 'reorder now') : '', html`<span class="badge bad">0 ${unitName(p.unit)}</span>`, '#/products'))}</div>${oos.length > 6 ? html`<div class="muted xs" style="margin-top:8px">${L(`আরও ${nf(oos.length - 6, 0)} টি`, `${nf(oos.length - 6, 0)} more`)}</div>` : ''}` : empty('box', L('কোনো পণ্যের স্টক শেষ নয়', 'Nothing is out of stock'))}</section>
    </div>

    <div class="grid split">
      <section class="card">${head(L('সবচেয়ে বেশি বাকি', 'Outstanding customers'), can('credit') ? '#/credit' : '')}
        ${st.top_due.length ? html`<div class="db-list">${st.top_due.map((c) => row(avatar(c.name, c.photo_url, 'xs'), c.name, c.book_number ? bookNo(c.book_number) : '', html`<b class="due">${money(c.balance)}</b>`, '#/customer/' + c.id))}</div>` : empty('book', L('কারো বাকি নেই', 'No outstanding dues'))}</section>
      ${can('credit') ? html`<section class="card">${head(L('সাম্প্রতিক জমা', 'Recent customer payments'), '#/credit')}
        ${pays.length ? html`<div class="db-list">${pays.map((x) => row(avatar(x.c ? x.c.name : '?', x.c && x.c.photo_url, 'xs'), x.c ? x.c.name : L('কাস্টমার', 'Customer'), when(x.created_at), html`<b class="ok">${money(x.amount)}</b>`, x.c ? '#/customer/' + x.customer_id : ''))}</div>` : empty('wallet', L('এখনো কোনো জমা নেই', 'No payments yet'))}</section>` : ''}
    </div>

    ${can('purchase') ? html`<div class="grid split">
      <section class="card">${head(L('সাম্প্রতিক কেনাকাটা', 'Recent purchases'), '#/purchases')}
        ${purchases.length ? html`<div class="db-list">${purchases.slice(0, 5).map((p) => row('', p.supplier_name || p.invoice_no, `${p.invoice_no} · ${fdate(p.purchase_date)}`, html`<b>${money(p.total)}</b>`, '#/purchases'))}</div>` : empty('truck', L('এখনো কোনো কেনাকাটা নেই', 'No purchases yet'))}</section>
      <section class="card">${head(L('সরবরাহকারী', 'Suppliers'), '#/purchases')}
        ${sups.length ? html`<div class="db-list">${sups.map((x) => row('', x.name, L(`${nf(x.n, 0)} বার কেনা`, `${nf(x.n, 0)} purchases`), html`<span class="db-r"><b>${money(x.total)}</b>${x.due > 0 ? html`<span class="due xs">${L('বাকি ', 'due ')}${money(x.due)}</span>` : ''}</span>`, ''))}</div>` : empty('store', L('সরবরাহকারীর তথ্য নেই', 'No supplier data'))}</section>
    </div>` : ''}
  </div>`.toString();

  const series = { daily: st.series_daily || [], weekly: st.series_weekly || [], monthly: st.series_monthly || [] };
  let mode = 'daily', rng = 't';
  const dFmt = (d, o) => new Intl.DateTimeFormat(loc, { ...o, timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
  const draw = () => {
    const data = series[mode];
    if (!data.length) { $('#chart', el).innerHTML = empty('chart', L('ডেটা নেই', 'No data yet')).toString(); return; }
    barChart($('#chart', el), data, {
      label: (d) => mode === 'daily' ? dFmt(d.d, { day: 'numeric' }) : mode === 'weekly' ? dFmt(d.d, { day: 'numeric', month: 'short' }) : dFmt(d.d, { month: 'short' }),
      tip: (d) => (mode === 'daily' ? dFmt(d.d, { day: 'numeric', month: 'long' }) : mode === 'weekly' ? L('সপ্তাহ শুরু ', 'Week of ') + dFmt(d.d, { day: 'numeric', month: 'short' }) : dFmt(d.d, { month: 'long', year: 'numeric' })) + ' — ' + money(d.v),
    });
  };
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const drawDn = () => {
    const p = rng === 't' ? t : m;
    donut($('#dn', el), [{ label: L('নগদ', 'Cash'), value: n(p.cash_sales), color: 'var(--ok)' }, { label: L('বাকি', 'Credit'), value: n(p.credit_sales), color: 'var(--accent)' }, { label: L('অনলাইন ব্যাংকিং', 'Online Banking'), value: n(p.online_sales), color: 'var(--online)' }], money,
      (v) => nf(v, 0), L('মোট বিক্রি', 'Total sales'));
    $('#dsum', el).textContent = `${L('নগদ', 'Cash')} ${money(n(p.cash_sales))} + ${L('বাকি', 'Credit')} ${money(n(p.credit_sales))} + ${L('অনলাইন', 'Online')} ${money(n(p.online_sales))} = ${L('মোট বিক্রি', 'Total sales')} ${money(n(p.cash_sales) + n(p.credit_sales) + n(p.online_sales))}`;
  };
  const drawCats = () => {
    const rows = ((rng === 't' ? st.cat_t : st.cat_m) || []).map((x) => ({ name: x.name === '#daily' ? L('দৈনিক এন্ট্রি (বাকি খাতা)', 'Daily entries') : x.name === '—' ? L('ক্যাটাগরি নেই', 'No category') : x.name, amount: Number(x.amount) || 0 })).filter((x) => x.amount > 0);
    const tot = rows.reduce((a, b) => a + b.amount, 0);
    $('#cats', el).innerHTML = rows.length ? rows.map((x) => html`<div class="cat-row"><span class="truncate">${x.name}</span><b>${money(x.amount)}</b><span class="muted" style="text-align:right">${nf(tot ? Math.round((x.amount / tot) * 100) : 0, 0)}%</span><div class="cat-bar"><i style="width:${tot ? (x.amount / tot) * 100 : 0}%"></i></div></div>`).join('') : empty('chart', L('এই সময়ে বিক্রি নেই', 'No sales in this period')).toString();
  };
  draw(); drawDn(); drawCats();
  let showP = false;
  on(el, 'click', '#pf-eye', (e, b) => {
    showP = !showP;
    $('#pf-v', el).textContent = showP ? money(profitT) : 'RM ••••';
    $('#pf-m', el).textContent = L('এই মাসে ', 'This month ') + (showP ? money(profitM) : 'RM ••••');
    b.innerHTML = String(icon(showP ? 'eye' : 'eyeoff', 'i-sm'));
  });
  on(el, 'click', '#dseg button', (e, b) => { rng = b.dataset.r; el.querySelectorAll('#dseg button').forEach((x) => x.classList.toggle('on', x === b)); drawDn(); drawCats(); });
  on(el, 'click', '#seg button', (e, b) => { mode = b.dataset.m; el.querySelectorAll('#seg button').forEach((x) => x.classList.toggle('on', x === b)); draw(); });

  $('#bell', el).onclick = () => {
    const items = [];
    if (lowN) items.push(html`<a class="db-al" href="#/products?low=1" data-close><span class="db-dot warn"></span><div class="grow"><b>${L('স্টক কমে গেছে', 'Low stock')}</b><span class="muted xs">${L(`${nf(lowN, 0)} টি পণ্য ন্যূনতম স্টকের নিচে`, `${nf(lowN, 0)} products below minimum`)}</span></div>${svg(RIGHT)}</a>`);
    if (oosN) items.push(html`<a class="db-al" href="#/products" data-close><span class="db-dot bad"></span><div class="grow"><b>${L('স্টক শেষ', 'Out of stock')}</b><span class="muted xs">${oosN >= 30 ? '30+' : nf(oosN, 0)} ${L('টি পণ্যের স্টক শেষ', 'products have run out')}</span></div>${svg(RIGHT)}</a>`);
    overdue.forEach((c) => items.push(html`<a class="db-al" href="#/customer/${c.id}" data-close><span class="db-dot bad"></span><div class="grow"><b>${c.name}</b><span class="muted xs">${L('৩০ দিনে কোনো জমা নেই · বাকি ', 'No payment in 30 days · due ')}${money(c.balance)}</span></div>${svg(RIGHT)}</a>`));
    openModal({ title: L('নোটিফিকেশন', 'Notifications'), body: items.length ? html`<div class="db-list">${items}</div><p class="muted xs" style="margin-top:10px">${L('বাকির সতর্কতা শুধু সবচেয়ে বেশি বাকির কাস্টমারদের জন্য।', 'Overdue alerts cover the customers with the highest dues.')}</p>` : emptyState('check', L('কোনো সতর্কতা নেই', 'No alerts right now')), footer: html`<button class="btn btn-ghost" data-close>${L('বন্ধ', 'Close')}</button>` });
  };

  let w = window.innerWidth;
  const onResize = () => { if (Math.abs(window.innerWidth - w) > 40) { w = window.innerWidth; draw(); } };
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}
