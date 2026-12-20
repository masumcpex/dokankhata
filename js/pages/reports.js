import { S, L, can } from '../state.js';
import { html, icon, money, nf, qtyf, unitName, fdate, todayStr, addDays, monthStart, on, $, $$, toast, emptyState, downloadCSV } from '../ui.js';
import { run, rpc, fetchAll } from '../api.js';

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('রিপোর্ট', 'Reports'));
  const t = todayStr(); const f = { from: monthStart(t), to: t, preset: 'month' };
  const priv = can('seeCost');
  el.innerHTML = html`<div class="stack"><div class="page-head no-print"><div><h1>${L('রিপোর্ট', 'Reports')}</h1><div class="sub">${L('তারিখ বেছে হিসাব দেখুন, PDF বা Excel (CSV) নিন', 'Pick dates, then print as PDF or export to Excel (CSV)')}</div></div>
    <div class="actions"><button class="btn btn-primary" id="print">${icon('print', 'i-sm')} PDF / Print</button></div></div>
    <div class="card no-print stack" style="gap:12px"><div class="chips" id="pre">${[['today', L('আজ', 'Today')], ['week', L('গত ৭ দিন', 'Last 7 days')], ['month', L('এই মাস', 'This month')], ['year', L('এই বছর', 'This year')], ['custom', L('নিজে বাছুন', 'Custom')]].map(([k, v]) => html`<button class="chip ${f.preset === k ? 'on' : ''}" data-p="${k}">${v}</button>`)}</div>
      <div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><div class="field"><label>${L('শুরু', 'From')}</label><input type="date" class="input" id="f-from" value="${f.from}"></div><div class="field"><label>${L('শেষ', 'To')}</label><input type="date" class="input" id="f-to" value="${f.to}"></div></div></div>
    <div id="out" class="stack print-area"></div></div>`.toString();

  let token = 0;
  const load = async () => {
    const my = ++token; const out = $('#out', el);
    out.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    try {
      const r = await rpc('report_summary', { p_shop: S.shop.id, p_from: f.from, p_to: f.to });
      if (my !== token || !ctx.alive()) return;
      const p = r.period; const profit = priv ? p.sales - p.cogs - p.expenses : null;
      const dFmt = (d) => fdate(d);
      out.innerHTML = html`<div class="print-only" style="padding-bottom:8px"><h2>${S.shop.name}</h2><div>${L('রিপোর্ট: ', 'Report: ')}${dFmt(f.from)} – ${dFmt(f.to)}</div></div>
        <div class="stats"><div class="card stat"><div class="label">${L('মোট বিক্রি', 'Sales')}</div><div class="value">${money(p.sales)}</div><div class="hint">${L(`${nf(p.bills, 0)}টি বিল`, `${nf(p.bills, 0)} bills`)}</div></div>
          <div class="card stat"><div class="label">${L('নগদ / বাকি বিক্রি', 'Cash / Credit sales')}</div><div class="value" style="font-size:1.15rem">${money(p.cash_sales)} / ${money(p.credit_sales)}</div></div>
          ${priv ? html`<div class="card stat"><div class="label">${L('কেনাকাটা', 'Purchases')}</div><div class="value">${money(p.purchases)}</div></div>` : ''}
          <div class="card stat"><div class="label">${L('খরচ', 'Expenses')}</div><div class="value">${money(p.expenses)}</div></div>
          <div class="card stat"><div class="label">${L('বাকি আদায়', 'Dues collected')}</div><div class="value">${money(p.collections)}</div></div>
          <div class="card stat"><div class="label">${L('নতুন বাকি পড়েছে', 'New dues')}</div><div class="value">${money(p.new_due)}</div><div class="hint">${L('মোট বাকি এখন ', 'Total due now ')}${money(r.total_due)}</div></div>
          ${priv ? html`<div class="card stat"><div class="label">${L('আনুমানিক লাভ / ক্ষতি', 'Est. profit / loss')}</div><div class="value ${profit < 0 ? 'due' : 'clear'}">${money(profit)}</div><div class="hint">${L('বিক্রি − পণ্যের ক্রয়মূল্য − খরচ', 'Sales − cost of goods − expenses')}</div></div>` : ''}</div>
        <div class="card pad0"><div class="card-head" style="padding:16px 16px 0"><h2>${L('পণ্য অনুযায়ী বিক্রি', 'Product-wise sales')}</h2><button class="btn btn-ghost btn-sm no-print" id="c-prod">${icon('download', 'i-sm')} CSV</button></div>
          ${r.by_product.length ? html`<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('পণ্য', 'Product')}</th><th class="r">${L('বিক্রি পরিমাণ', 'Qty sold')}</th><th class="r">${L('বিক্রয় মূল্য', 'Revenue')}</th>${priv ? html`<th class="r">${L('লাভ', 'Profit')}</th>` : ''}</tr></thead><tbody>${r.by_product.map((x) => html`<tr><td class="bold" data-l="">${x.name}</td><td class="r num" data-l="${L('পরিমাণ', 'Qty')}">${qtyf(x.qty)} ${unitName(x.unit)}</td><td class="r num" data-l="${L('বিক্রয়', 'Revenue')}">${money(x.revenue)}</td>${priv ? html`<td class="r num ${x.revenue - x.cost < 0 ? 'due' : ''}" data-l="${L('লাভ', 'Profit')}">${money(x.revenue - x.cost)}</td>` : ''}</tr>`)}</tbody></table></div>` : emptyState('chart', L('এই সময়ে কোনো বিক্রি নেই', 'No sales in this period'))}</div>
        <div class="grid g2"><div class="card pad0"><div class="card-head" style="padding:16px 16px 0"><h2>${L('দিন অনুযায়ী', 'Day by day')}</h2><button class="btn btn-ghost btn-sm no-print" id="c-day">${icon('download', 'i-sm')} CSV</button></div>
          ${r.by_day.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('তারিখ', 'Date')}</th><th class="r">${L('বিল', 'Bills')}</th><th class="r">${L('বিক্রি', 'Sales')}</th></tr></thead><tbody>${r.by_day.map((d) => html`<tr><td>${dFmt(d.d)}</td><td class="r num">${nf(d.bills, 0)}</td><td class="r num bold">${money(d.sales)}</td></tr>`)}</tbody></table></div>` : emptyState('chart', '—')}</div>
          <div class="card pad0"><div class="card-head" style="padding:16px 16px 0"><h2>${L('খরচের ধরন', 'Expenses by category')}</h2></div>
          ${r.expense_by_category.length ? html`<div class="tbl-wrap"><table class="tbl"><tbody>${r.expense_by_category.map((d) => html`<tr><td>${d.category}</td><td class="r num bold">${money(d.amount)}</td></tr>`)}</tbody></table></div>` : emptyState('wallet', L('কোনো খরচ নেই', 'No expenses'))}</div></div>`.toString();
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
  $('#print', el).onclick = () => window.print();
  load();
}
