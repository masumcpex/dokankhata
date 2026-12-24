import { S, L, can, ROLE_LABEL } from '../state.js';
import { html, raw, icon, money, nf, fdate, qtyf, unitName, avatar, bookNo, on, $, emptyState } from '../ui.js';
import { rpc } from '../api.js';
import { barChart, donut } from '../charts.js';

const stat = (ic, tone, label, value, hint = '') => html`<div class="card stat"><div class="label"><span class="ic ${tone}">${icon(ic, 'i-sm')}</span>${label}</div><div class="value">${value}</div>${hint ? html`<div class="hint">${hint}</div>` : ''}</div>`;

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('ড্যাশবোর্ড', 'Dashboard'));
  const st = await rpc('dashboard_stats', { p_shop: S.shop.id });
  if (!ctx.alive()) return;
  const priv = can('seeCost');
  const dflt = { sales: 0, bills: 0, cash_sales: 0, credit_sales: 0, online_sales: 0, collections: 0, expenses: 0, purchases: 0, cogs: 0 };
  const y = { ...dflt, ...(st.y || {}) };
  const t = { ...dflt, ...(st.t || {}) }, m = { ...dflt, ...(st.m || {}) };
  st.top_due = st.top_due || []; st.low_stock = st.low_stock || [];
  const profitT = priv ? t.sales - t.cogs - t.expenses : null;
  const profitM = priv ? m.sales - m.cogs - m.expenses : null;
  const s = S.shop;
  let mode = 'daily';
  const dsal = t.sales - y.sales, dpc = y.sales > 0 ? Math.round((dsal / y.sales) * 100) : null;
  const cmpHtml = html`<span class="cmp ${dsal >= 0 ? 'up' : 'down'}">${dsal >= 0 ? '▲' : '▼'} ${money(Math.abs(dsal))}${dpc === null ? '' : ' (' + nf(Math.abs(dpc), 0) + '%)'}</span>`;

  el.innerHTML = html`<div class="stack">
    <section class="hero">
      <div class="cover ${s.cover_url ? 'has-img' : ''}" style="${s.cover_url ? `background-image:url('${encodeURI(s.cover_url).replace(/'/g, '%27')}')` : ''}"></div>
      <div class="body">${s.logo_url ? html`<span class="avatar"><img src="${s.logo_url}" alt=""></span>` : html`<span class="avatar">${s.name.trim()[0].toUpperCase()}</span>`}
        <div class="grow"><h1 class="truncate">${s.name}</h1><div class="muted sm">${fdate(st.today)} · ${ROLE_LABEL()[S.role]}</div></div></div>
    </section>

    <div class="grid g4 keep">
      ${can('sell') ? html`<a class="tile-link" href="#/pos"><span class="ic">${icon('cart')}</span>${L('নতুন বিক্রি', 'New sale')}</a>` : ''}
      ${can('credit') ? html`<a class="tile-link accent" href="#/credit?quick=1"><span class="ic">${icon('book')}</span>${L('বাকি এন্ট্রি', 'Add credit')}</a>` : ''}
      ${can('credit') ? html`<a class="tile-link" href="#/credit?pay=1"><span class="ic">${icon('wallet')}</span>${L('টাকা জমা', 'Take payment')}</a>` : ''}
      ${can('purchase') ? html`<a class="tile-link" href="#/purchases?new=1"><span class="ic">${icon('truck')}</span>${L('নতুন কেনা', 'New purchase')}</a>` : ''}
    </div>

    <div class="stats">
      ${stat('cart', '', L('আজকের মোট বিক্রি', "Today's sales"), money(t.sales), L(`নগদ ${money(t.cash_sales)} · অনলাইন ${money(t.online_sales)}`, `cash ${money(t.cash_sales)} · online ${money(t.online_sales)}`))}
      ${stat('wallet', '', L('আজ আদায় (বাকি জমা)', 'Collected today'), money(t.collections), L('পুরোনো বাকির জমা', 'Credit payments received'))}
      ${priv ? stat('truck', 'warn', L('আজকের কেনাকাটা', "Today's purchase"), money(t.purchases)) : ''}
      ${stat('trend', 'warn', L('আজকের খরচ', "Today's expenses"), money(t.expenses), L('এই মাসে ', 'This month ') + money(m.expenses))}
      ${stat('book', 'bad', L('মোট বাকি', 'Total due'), money(st.total_due), L(`${nf(st.due_customers, 0)} জনের কাছে`, `from ${nf(st.due_customers, 0)} customers`))}
      ${stat('box', '', L('মোট পণ্য', 'Total products'), nf(st.product_count, 0))}
      ${priv ? stat('store', '', L('বর্তমান স্টক মূল্য', 'Stock value'), money(st.stock_value), L('ক্রয়মূল্য অনুযায়ী', 'at purchase price')) : ''}
      ${priv ? stat('trend', profitT >= 0 ? '' : 'bad', L('আনুমানিক লাভ (আজ)', 'Est. profit (today)'), money(profitT), L('এই মাসে ', 'This month ') + money(profitM)) : ''}
      ${stat('alert', st.low_stock_count ? 'bad' : '', L('স্টক কমে গেছে', 'Low stock'), nf(st.low_stock_count, 0), st.low_stock_count ? L('পণ্য কিনতে হবে', 'items need restocking') : L('সব ঠিক আছে', 'All good'))}
    </div>

    <section class="card"><div class="card-head"><h2>${L('আজ বনাম গতকাল', 'Today vs yesterday')}</h2></div>
      <div class="cmp-grid"><div><div class="muted xs">${L('আজ', 'Today')}</div><b class="lg">${money(t.sales)}</b></div><div><div class="muted xs">${L('গতকাল', 'Yesterday')}</div><b class="lg">${money(y.sales)}</b></div>
      <div><div class="muted xs">${L('পার্থক্য', 'Change')}</div>${cmpHtml}</div></div></section>

    <section class="card"><div class="card-head"><h2>${L('বিক্রির ধরন', 'Sales by method')}</h2>
      <div class="seg" id="dseg"><button data-r="t" class="on">${L('আজ', 'Today')}</button><button data-r="m">${L('এই মাস', 'This month')}</button></div></div>
      <div id="dn"></div><div class="dn-sum" id="dsum"></div></section>


    <section class="card"><div class="card-head"><h2>${L('ক্যাটাগরি অনুযায়ী বিক্রি', 'Sales by category')}</h2></div><div id="cats"></div></section>

    <section class="card"><div class="card-head"><h2>${L('এই মাসের সেরা বিক্রি', 'Best sellers this month')}</h2></div>${(st.best || []).length ? (st.best || []).map((x, i) => html`<div class="cat-row"><span class="truncate"><b>${nf(i + 1, 0)}.</b> ${x.name}</span><b>${money(x.amount)}</b><span class="muted" style="text-align:right">${nf(x.qty, 2).replace(/\.?0+$/, '')}</span></div>`).join('') : emptyState('box', L('এখনো বিক্রি নেই', 'No sales yet')).toString()}</section>

    <div class="grid split">
      <section class="card"><div class="card-head"><h2>${L('বিক্রির চার্ট', 'Sales chart')}</h2>
        <div class="seg" id="seg"><button data-m="daily" class="on">${L('দৈনিক', 'Daily')}</button><button data-m="weekly">${L('সাপ্তাহিক', 'Weekly')}</button><button data-m="monthly">${L('মাসিক', 'Monthly')}</button></div></div>
        <div id="chart"></div></section>
      <div class="stack">
        <section class="card"><div class="card-head"><h2>${L('স্টক কম', 'Low stock')}</h2><a class="sm" href="#/products?low=1">${L('সব দেখুন', 'View all')}</a></div>
          ${st.low_stock.length ? html`<div class="list">${st.low_stock.map((p) => html`<div class="list-item"><div class="grow"><b class="truncate" style="display:block">${p.name}</b><span class="muted xs">${L('ন্যূনতম', 'Min')} ${qtyf(p.min_stock)} ${unitName(p.unit)}</span></div><span class="badge bad">${qtyf(p.stock)} ${unitName(p.unit)}</span></div>`)}</div>` : emptyState('check', L('কোনো পণ্যের স্টক কম নয়', 'No low-stock items'))}</section>
        <section class="card"><div class="card-head"><h2>${L('সবচেয়ে বেশি বাকি', 'Highest dues')}</h2><a class="sm" href="#/credit">${L('বাকি খাতা', 'Credit book')}</a></div>
          ${st.top_due.length ? html`<div class="list">${st.top_due.map((c) => html`<a class="list-item" href="#/customer/${c.id}">${avatar(c.name, c.photo_url, 'xs')}<div class="grow"><b class="truncate" style="display:block">${c.name}</b><span class="muted xs">${c.book_number ? bookNo(c.book_number) : ''}</span></div><span class="due">${money(c.balance)}</span></a>`)}</div>` : emptyState('book', L('কোনো বাকি নেই', 'No outstanding dues'))}</section>
      </div>
    </div>
  </div>`.toString();

  const series = { daily: st.series_daily, weekly: st.series_weekly, monthly: st.series_monthly };
  const dFmt = (d, o) => new Intl.DateTimeFormat(S.lang === 'bn' ? 'bn-BD-u-nu-latn' : 'en-GB', { ...o, timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
  const draw = () => {
    const data = series[mode];
    barChart($('#chart', el), data, {
      label: (d) => mode === 'daily' ? dFmt(d.d, { day: 'numeric' }) : mode === 'weekly' ? dFmt(d.d, { day: 'numeric', month: 'short' }) : dFmt(d.d, { month: 'short' }),
      tip: (d) => (mode === 'daily' ? dFmt(d.d, { day: 'numeric', month: 'long' }) : mode === 'weekly' ? L('সপ্তাহ শুরু ', 'Week of ') + dFmt(d.d, { day: 'numeric', month: 'short' }) : dFmt(d.d, { month: 'long', year: 'numeric' })) + ' — ' + money(d.v),
    });
  };
  draw();
  let rng = 't';
  const drawDn = () => {
    const p = rng === 't' ? t : m; const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    donut($('#dn', el), [{ label: L('নগদ', 'Cash'), value: n(p.cash_sales), color: 'var(--ok)' }, { label: L('বাকি', 'Credit'), value: n(p.credit_sales), color: 'var(--accent)' }, { label: L('অনলাইন ব্যাংকিং', 'Online Banking'), value: n(p.online_sales), color: 'var(--online)' }], money, (v) => nf(v, 0), L('মোট বিক্রি', 'Total sales'));
    $('#dsum', el).textContent = `${L('নগদ', 'Cash')} ${money(n(p.cash_sales))} + ${L('বাকি', 'Credit')} ${money(n(p.credit_sales))} + ${L('অনলাইন', 'Online')} ${money(n(p.online_sales))} = ${L('মোট বিক্রি', 'Total sales')} ${money(n(p.cash_sales) + n(p.credit_sales) + n(p.online_sales))}`;
  };
  const drawCats = () => {
    const rows = ((rng === 't' ? st.cat_t : st.cat_m) || []).map((x) => ({ name: x.name === '#daily' ? L('দৈনিক এন্ট্রি (বাকি খাতা)', 'Daily entries') : x.name === '—' ? L('ক্যাটাগরি নেই', 'No category') : x.name, amount: Number(x.amount) || 0 })).filter((x) => x.amount > 0);
    const tot = rows.reduce((a, b) => a + b.amount, 0);
    $('#cats', el).innerHTML = rows.length ? rows.map((x) => html`<div class="cat-row"><span class="truncate">${x.name}</span><b>${money(x.amount)}</b><span class="muted" style="text-align:right">${nf(tot ? Math.round((x.amount / tot) * 100) : 0, 0)}%</span><div class="cat-bar"><i style="width:${tot ? (x.amount / tot) * 100 : 0}%"></i></div></div>`).join('') : emptyState('box', L('এই সময়ে বিক্রি নেই', 'No sales in this period')).toString();
  };
  drawDn(); drawCats();
  on(el, 'click', '#dseg button', (e, b) => { rng = b.dataset.r; el.querySelectorAll('#dseg button').forEach((x) => x.classList.toggle('on', x === b)); drawDn(); drawCats(); });
  on(el, 'click', '#seg button', (e, b) => { mode = b.dataset.m; el.querySelectorAll('#seg button').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
  let w = window.innerWidth;
  const onResize = () => { if (Math.abs(window.innerWidth - w) > 40) { w = window.innerWidth; draw(); } };
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}
