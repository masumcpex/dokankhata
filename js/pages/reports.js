import { S, L, can } from '../state.js';
import { html, icon, money, nf, qtyf, unitName, fdate, todayStr, addDays, monthStart, on, $, $$, toast, emptyState, downloadCSV } from '../ui.js';
import { run, rpc, fetchAll } from '../api.js';
import { barChart, donut } from '../charts.js';
import { printDoc, pdStats, issueReport } from '../printdoc.js';

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('রিপোর্ট', 'Reports'));
  const t = todayStr(); const f = { from: monthStart(t), to: t, preset: 'month' };
  const priv = can('seeCost');
  el.innerHTML = html`<div class="stack"><div class="page-head no-print"><div><h1>${L('রিপোর্ট', 'Reports')}</h1><div class="sub">${L('তারিখ বেছে হিসাব দেখুন, PDF বা Excel (CSV) নিন', 'Pick dates, then print as PDF or export to Excel (CSV)')}</div></div>
    <div class="actions"><button class="btn btn-primary" id="print">${icon('print', 'i-sm')} PDF / Print</button></div></div>
    <div class="card no-print stack" style="gap:12px"><div class="chips" id="pre">${[['today', L('আজ', 'Today')], ['week', L('গত 7 দিন', 'Last 7 days')], ['month', L('এই মাস', 'This month')], ['year', L('এই বছর', 'This year')], ['custom', L('নিজে বাছুন', 'Custom')]].map(([k, v]) => html`<button class="chip ${f.preset === k ? 'on' : ''}" data-p="${k}">${v}</button>`)}</div>
      <div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><div class="field"><label>${L('শুরু', 'From')}</label><input type="date" class="input" id="f-from" value="${f.from}"></div><div class="field"><label>${L('শেষ', 'To')}</label><input type="date" class="input" id="f-to" value="${f.to}"></div></div></div>
    <div id="out" class="stack print-area"></div></div>`.toString();

  let token = 0, cur = null;
  const load = async () => {
    const my = ++token; const out = $('#out', el);
    out.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    try {
      const r = await rpc('report_summary', { p_shop: S.shop.id, p_from: f.from, p_to: f.to });
      if (my !== token || !ctx.alive()) return;
      const p = { sales: 0, bills: 0, cash_sales: 0, credit_sales: 0, online_sales: 0, cogs: 0, purchases: 0, expenses: 0, collections: 0, new_due: 0, ...(r.period || {}) }; r.by_product = r.by_product || []; r.by_day = r.by_day || []; r.expense_by_category = r.expense_by_category || []; const profit = priv ? p.sales - p.cogs - p.expenses : null; cur = { p, profit };
      const dFmt = (d) => fdate(d);
      const pct = (v, t) => (t > 0 ? Math.max(0, Math.min(100, Math.round((Number(v) / Number(t)) * 100))) : 0);
      const hbar = (label, v, max, tone) => html`<div class="hbar"><div class="hbar-top"><span class="truncate">${label}</span><b>${money(v)}</b></div><div class="hbar-track"><i class="${tone}" style="width:${Math.max(Number(v) > 0 ? 3 : 0, pct(v, max))}%"></i></div></div>`;
      const top = [...r.by_product].sort((x, y) => y.revenue - x.revenue).slice(0, 5);
      out.innerHTML = html`<div class="print-only" style="padding-bottom:8px"><h2>${S.shop.name}</h2><div>${L('রিপোর্ট: ', 'Report: ')}${dFmt(f.from)} – ${dFmt(f.to)}</div></div>
        <div class="card rep-hero"><div class="muted sm">${L('মোট বিক্রি', 'Total sales')}</div><div class="rep-big">${money(p.sales)}</div>
          <div class="rep-chips"><span class="badge">${L(`${nf(p.bills, 0)}টি বিল`, `${nf(p.bills, 0)} bills`)}</span><span class="badge">${L('গড় বিল ', 'Avg bill ')}${money(p.bills ? p.sales / p.bills : 0)}</span>${priv ? html`<span class="badge ${profit < 0 ? 'bad' : 'ok'}">${profit < 0 ? L('ক্ষতি ', 'Loss ') : L('লাভ ', 'Profit ')}${money(Math.abs(profit))}</span>` : ''}</div></div>
        <div class="grid g2 rep-grid">
          <div class="card stack" style="gap:12px"><h3 class="rep-h">${L('বিক্রির ধরন', 'Sales by method')}</h3>
            <div id="rdn"></div><div class="dn-sum" id="rsum"></div></div>
          <div class="card stack" style="gap:12px"><h3 class="rep-h">${priv ? L('আয়-ব্যয় ও লাভ', 'Income, costs and profit') : L('বিক্রি ও খরচ', 'Sales and expenses')}</h3>
            ${hbar(L('বিক্রি', 'Sales'), p.sales, p.sales, '')}
            ${priv ? hbar(L('পণ্যের ক্রয়মূল্য', 'Cost of goods'), p.cogs, p.sales, 'warn') : ''}
            ${hbar(L('খরচ', 'Expenses'), p.expenses, p.sales, 'warn')}
            ${priv ? hbar(profit < 0 ? L('ক্ষতি', 'Loss') : L('আনুমানিক লাভ', 'Est. profit'), Math.abs(profit), p.sales, profit < 0 ? 'bad' : 'ok') : ''}
            ${priv ? html`<div class="muted xs">${L('কেনাকাটা এই সময়ে ', 'Purchases in this period: ')}${money(p.purchases)}</div>` : ''}</div>
          <div class="card stack" style="gap:12px"><h3 class="rep-h">${L('বাকির অবস্থা', 'Credit position')}</h3>
            ${hbar(L('নতুন বাকি পড়েছে', 'New dues'), p.new_due, Math.max(p.new_due, p.collections), 'bad')}
            ${hbar(L('বাকি আদায়', 'Dues collected'), p.collections, Math.max(p.new_due, p.collections), 'ok')}
            <div class="row between sm" style="border-top:1px solid var(--line);padding-top:10px"><span class="muted">${L('মোট বাকি এখন', 'Total due now')}</span><b class="due">${money(r.total_due)}</b></div></div>
          <div class="card stack" style="gap:12px"><h3 class="rep-h">${L('সেরা 5 পণ্য', 'Top 5 products')}</h3>
            ${top.length ? top.map((x) => hbar(x.name, x.revenue, top[0].revenue, '')) : html`<div class="muted sm">—</div>`}</div>
          <div class="card stack" style="gap:12px"><h3 class="rep-h">${L('খরচের ধরন', 'Where the money went')}</h3>
            ${r.expense_by_category.length ? r.expense_by_category.slice(0, 5).map((d) => hbar(d.category, d.amount, r.expense_by_category[0].amount, 'warn')) : html`<div class="muted sm">${L('কোনো খরচ নেই', 'No expenses')}</div>`}</div>
          <div class="card stack" style="gap:8px"><h3 class="rep-h">${L('দিনের বিক্রির ধারা', 'Daily sales trend')}</h3><div id="trend" class="chart-box"></div></div></div>
        <div class="card pad0"><div class="card-head" style="padding:16px 16px 0"><h2>${L('পণ্য অনুযায়ী বিক্রি', 'Product-wise sales')}</h2><button class="btn btn-ghost btn-sm no-print" id="c-prod">${icon('download', 'i-sm')} CSV</button></div>
          ${r.by_product.length ? html`<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('পণ্য', 'Product')}</th><th class="r">${L('বিক্রি পরিমাণ', 'Qty sold')}</th><th class="r">${L('বিক্রয় মূল্য', 'Revenue')}</th>${priv ? html`<th class="r">${L('লাভ', 'Profit')}</th>` : ''}</tr></thead><tbody>${r.by_product.map((x) => html`<tr><td class="bold" data-l="">${x.name}</td><td class="r num" data-l="${L('পরিমাণ', 'Qty')}">${qtyf(x.qty)} ${unitName(x.unit)}</td><td class="r num" data-l="${L('বিক্রয়', 'Revenue')}">${money(x.revenue)}</td>${priv ? html`<td class="r num ${x.revenue - x.cost < 0 ? 'due' : ''}" data-l="${L('লাভ', 'Profit')}">${money(x.revenue - x.cost)}</td>` : ''}</tr>`)}</tbody></table></div>` : emptyState('chart', L('এই সময়ে কোনো বিক্রি নেই', 'No sales in this period'))}</div>
        <div class="grid g2"><div class="card pad0"><div class="card-head" style="padding:16px 16px 0"><h2>${L('দিন অনুযায়ী', 'Day by day')}</h2><button class="btn btn-ghost btn-sm no-print" id="c-day">${icon('download', 'i-sm')} CSV</button></div>
          ${r.by_day.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('তারিখ', 'Date')}</th><th class="r">${L('বিল', 'Bills')}</th><th class="r">${L('বিক্রি', 'Sales')}</th></tr></thead><tbody>${r.by_day.map((d) => html`<tr><td>${dFmt(d.d)}</td><td class="r num">${nf(d.bills, 0)}</td><td class="r num bold">${money(d.sales)}</td></tr>`)}</tbody></table></div>` : emptyState('chart', '—')}</div>
          <div class="card pad0"><div class="card-head" style="padding:16px 16px 0"><h2>${L('খরচের ধরন', 'Expenses by category')}</h2></div>
          ${r.expense_by_category.length ? html`<div class="tbl-wrap"><table class="tbl"><tbody>${r.expense_by_category.map((d) => html`<tr><td>${d.category}</td><td class="r num bold">${money(d.amount)}</td></tr>`)}</tbody></table></div>` : emptyState('wallet', L('কোনো খরচ নেই', 'No expenses'))}</div></div>`.toString();
      const nn = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
      donut($('#rdn', el), [{ label: L('নগদ', 'Cash'), value: nn(p.cash_sales), color: 'var(--ok)' }, { label: L('বাকি', 'Credit'), value: nn(p.credit_sales), color: 'var(--accent)' }, { label: L('অনলাইন ব্যাংকিং', 'Online Banking'), value: nn(p.online_sales), color: 'var(--online)' }], money, (v) => nf(v, 0), L('মোট বিক্রি', 'Total sales'));
      $('#rsum', el).textContent = `${L('নগদ', 'Cash')} + ${L('বাকি', 'Credit')} + ${L('অনলাইন ব্যাংকিং', 'Online Banking')} = ${L('মোট বিক্রি', 'Total sales')} ${money(nn(p.cash_sales) + nn(p.credit_sales) + nn(p.online_sales))}`;
      if (r.by_day.length) barChart($('#trend', el), r.by_day.map((d) => ({ d: d.d, v: Number(d.sales) })), { label: (d) => fdate(d.d).replace(/,?\s*\d{4}$/, ''), value: (d) => d.v, tip: (d) => `${fdate(d.d)} · ${money(d.v)}` }); else $('#trend', el).innerHTML = '<div class="muted sm">—</div>';
      $('#c-prod', el).onclick = () => downloadCSV('product-sales.csv', [['product', 'unit', 'qty', 'revenue', ...(priv ? ['cost', 'profit'] : [])], ...r.by_product.map((x) => [x.name, x.unit, x.qty, x.revenue, ...(priv ? [x.cost, x.revenue - x.cost] : [])])]);
      $('#c-day', el).onclick = () => downloadCSV('daily-sales.csv', [['date', 'bills', 'sales', 'due'], ...r.by_day.map((d) => [d.d, d.bills, d.sales, d.due])]);
    } catch (e) { if (my === token) out.innerHTML = html`<div class="err-box">${e.message}</div>`.toString(); }
  };
  const setPreset = (k) => {
    const n = todayStr(); f.preset = k;
    if (k === 'today') { f.from = n; f.to = n; } else if (k === 'week') { f.from = addDays(n, -6); f.to = n; } else if (k === 'month') { f.from = monthStart(n); f.to = n; } else if (k === 'year') { f.from = n.slice(0, 4) + '-01-01'; f.to = n; }
    $('#f-from', el).value = f.from; $('#f-to', el).value = f.to; $$('#pre .chip', el).forEach((c) => c.classList.toggle('on', c.dataset.p === k));
  };
  on(el, 'click', '#pre .chip', (e, b) => { setPreset(b.dataset.p); if (b.dataset.p !== 'custom') load(); });
  const dateChange = () => { f.from = $('#f-from', el).value; f.to = $('#f-to', el).value; if (f.from && f.to && f.to >= f.from) { setPreset('custom'); load(); } };
  $('#f-from', el).onchange = dateChange; $('#f-to', el).onchange = dateChange;
  $('#print', el).onclick = async () => {
    if (!cur) return window.print();
    const prev = S.lang;
    if (prev !== 'en') { S.lang = 'en'; await load(); }
    try {
      const { p, profit } = cur;
      const stats = [{ k: L('মোট বিক্রি', 'Total sales'), v: money(p.sales), s: nf(p.bills, 0) + ' ' + L('বিল', 'bills') }, { k: L('খরচ', 'Expenses'), v: money(p.expenses) }, { k: L('বাকি সংগ্রহ', 'Collections'), v: money(p.collections) }, profit == null ? { k: L('নতুন বাকি', 'New credit'), v: money(p.new_due) } : { k: profit < 0 ? L('ক্ষতি', 'Loss') : L('আনুমানিক লাভ', 'Est. profit'), v: money(Math.abs(profit)) }];
      const clone = $('#out', el).cloneNode(true); clone.querySelectorAll('.print-only, .no-print, .rep-hero').forEach((n) => n.remove());
      const range = fdate(f.from) + ' — ' + fdate(f.to);
      const reg = await issueReport({ params: { p_shop: S.shop.id, p_kind: 'report', p_range: range, p_rows: stats.map((x) => [x.k, x.v, false]) } });
      printDoc({ reg, label: L('ব্যবসার রিপোর্ট', 'Business report'), title: L('ব্যবসার রিপোর্ট', 'Business Report'), range: fdate(f.from) + ' — ' + fdate(f.to), party: L('দোকান', 'Shop'), partyName: S.shop.name, body: pdStats(stats) + '<div class="pd-rep">' + clone.innerHTML + '</div>' });
    } finally { S.lang = prev; }
    if (prev !== 'en') load();
  };
  load();
}
