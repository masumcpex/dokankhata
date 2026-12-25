import { S, L, can } from '../state.js';
import { html, icon, money, nf, toNum, r2, fdate, todayStr, monthStart, on, $, toast, busy, emptyState, confirmBox, openModal, downloadCSV } from '../ui.js';
import { run } from '../api.js';

const SUGGEST = () => [L('বিদ্যুৎ বিল', 'Electricity'), L('দোকান ভাড়া', 'Rent'), L('বেতন', 'Salary'), L('পরিবহন', 'Transport'), L('গ্যাস / জ্বালানি', 'Fuel / gas'), L('মেরামত', 'Repairs'), L('নাস্তা / চা', 'Snacks / tea'), L('অন্যান্য', 'Other')];

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('খরচ', 'Expenses'));
  const f = { from: monthStart(todayStr()), to: todayStr() };
  el.innerHTML = html`<div class="stack"><div class="page-head"><div><h1>${L('খরচ', 'Expenses')}</h1><div class="sub">${L('দোকান চালাতে যা খরচ হয়', 'Running costs of the shop')}</div></div>
    <div class="actions"><button class="btn btn-outline btn-sm" id="exp">${icon('download', 'i-sm')} CSV</button>${can('expense') ? html`<button class="btn btn-primary" id="new">${icon('plus', 'i-sm')} ${L('নতুন খরচ', 'Add expense')}</button>` : ''}</div></div>
    <div class="card"><div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><div class="field"><label>${L('শুরুর তারিখ', 'From')}</label><input type="date" class="input" id="f-from" value="${f.from}"></div><div class="field"><label>${L('শেষ তারিখ', 'To')}</label><input type="date" class="input" id="f-to" value="${f.to}"></div></div></div>
    <div class="stats" id="sum"></div><div class="card pad0" id="list"></div></div>`.toString();
  let rows = [];
  const load = async () => {
    rows = await run(S.sb.from('expenses').select('*').eq('shop_id', S.shop.id).gte('expense_date', f.from).lte('expense_date', f.to).order('expense_date', { ascending: false }).order('created_at', { ascending: false }).limit(500));
    const act = rows.filter((r) => r.status === 'active');
    const byCat = {}; act.forEach((r) => { const k = r.category || '—'; byCat[k] = (byCat[k] || 0) + Number(r.amount); });
    const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
    $('#sum', el).innerHTML = html`<div class="card stat"><div class="label">${L('মোট খরচ', 'Total expenses')}</div><div class="value">${money(act.reduce((a, r) => a + Number(r.amount), 0))}</div><div class="hint">${L(`${nf(act.length, 0)}টি এন্ট্রি`, `${nf(act.length, 0)} entries`)}</div></div>${top ? html`<div class="card stat"><div class="label">${L('সবচেয়ে বেশি খরচ', 'Biggest category')}</div><div class="value">${top[0]}</div><div class="hint">${money(top[1])}</div></div>` : ''}`.toString();
    $('#list', el).innerHTML = rows.length ? html`<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('তারিখ', 'Date')}</th><th>${L('বিবরণ', 'Details')}</th><th>${L('ধরন', 'Category')}</th><th class="r">${L('টাকা', 'Amount')}</th><th></th></tr></thead><tbody>
      ${rows.map((r) => html`<tr class="${r.status === 'void' ? 'void' : ''}"><td class="sm nowrap" data-l="">${fdate(r.expense_date)}</td><td data-l=""><b>${r.title}</b>${r.note ? html`<div class="muted xs">${r.note}</div>` : ''}${r.status === 'void' ? html` <span class="badge bad">${L('বাতিল', 'Void')}</span>` : ''}</td><td class="muted sm" data-l="">${r.category || '—'}</td><td class="r num bold" data-l="${L('টাকা', 'Amount')}">${money(r.amount)}</td>
        <td class="r">${can('expense') && r.status === 'active' ? html`<button class="btn btn-ghost btn-sm btn-icon" data-edit="${r.id}" aria-label="${L('সম্পাদনা', 'Edit')}">${icon('edit', 'i-sm')}</button><button class="btn btn-ghost btn-sm btn-icon" data-void="${r.id}" aria-label="${L('বাতিল', 'Cancel')}">${icon('trash', 'i-sm')}</button>` : ''}</td></tr>`)}</tbody></table></div>`.toString() : emptyState('wallet', L('এই সময়ে কোনো খরচ নেই', 'No expenses in this period')).toString();
  };
  await load(); if (!ctx.alive()) return;
  $('#f-from', el).onchange = (e) => { f.from = e.target.value; load(); };
  $('#f-to', el).onchange = (e) => { f.to = e.target.value; load(); };

  const form = (x) => {
    const m = openModal({ title: x ? L('খরচ সম্পাদনা', 'Edit expense') : L('নতুন খরচ', 'New expense'),
      body: html`<form class="form-grid" id="ef" novalidate><div class="field full"><label>${L('খরচের বিবরণ', 'What was it for')} *</label><input class="input" id="et" maxlength="120" value="${x ? x.title : ''}"></div>
        <div class="field"><label>${L('টাকা', 'Amount')} *</label><input class="input lg" id="ea" inputmode="decimal" value="${x ? x.amount : ''}"></div><div class="field"><label>${L('তারিখ', 'Date')}</label><input type="date" class="input" id="ed" value="${x ? x.expense_date : todayStr()}" max="${todayStr()}"></div>
        <div class="field"><label>${L('ধরন', 'Category')}</label><input class="input" id="ec" list="cats" maxlength="60" value="${x ? x.category || '' : ''}"><datalist id="cats">${SUGGEST().map((s) => html`<option value="${s}">`)}</datalist></div><div class="field"><label>${L('নোট', 'Note')}</label><input class="input" id="en" maxlength="200" value="${x ? x.note || '' : ''}"></div><div class="err-box hidden full" id="eerr"></div></form>`,
      footer: html`<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button><button class="btn btn-primary" id="es">${L('সংরক্ষণ', 'Save')}</button>`,
      onMount: (mm) => { const save = (b) => busy(b, async () => {
        const fail = (t) => { const e = $('#eerr', mm); e.textContent = t; e.classList.remove('hidden'); };
        const title = $('#et', mm).value.trim(), amount = r2(toNum($('#ea', mm).value));
        if (!title) return fail(L('বিবরণ লিখুন', 'Enter a description')); if (amount <= 0) return fail(L('টাকার পরিমাণ লিখুন', 'Enter an amount'));
        const row = { title, amount, expense_date: $('#ed', mm).value, category: $('#ec', mm).value.trim() || null, note: $('#en', mm).value.trim() || null };
        try { if (x) await run(S.sb.from('expenses').update(row).eq('id', x.id)); else await run(S.sb.from('expenses').insert({ ...row, shop_id: S.shop.id })); m.close(); toast(L('সংরক্ষণ হয়েছে', 'Saved'), { type: 'ok' }); load(); } catch (e) { fail(e.message); }
      }); $('#es', mm).onclick = (e) => save(e.currentTarget); $('#ef', mm).onsubmit = (e) => { e.preventDefault(); save($('#es', mm)); }; } });
  };
  const nb = $('#new', el); if (nb) nb.onclick = () => form(null);
  if (/[?&]new=1/.test(location.hash) && nb) form(null);
  on(el, 'click', '[data-edit]', (e, b) => form(rows.find((r) => r.id === b.dataset.edit)));
  on(el, 'click', '[data-void]', async (e, b) => {
    const r = await confirmBox({ title: L('খরচ বাতিল করবেন?', 'Cancel this expense?'), message: L('এটি হিসাব থেকে বাদ যাবে, তবে অডিট রেকর্ডে থাকবে।', 'It will be excluded from totals but kept in the audit history.'), danger: true, reason: true, confirmText: L('বাতিল করুন', 'Cancel expense') });
    if (!r.ok) return;
    try { await run(S.sb.from('expenses').update({ status: 'void', void_reason: r.reason }).eq('id', b.dataset.void)); toast(L('বাতিল হয়েছে', 'Cancelled'), { type: 'ok' }); load(); } catch (err) { toast(err.message, { type: 'err' }); }
  });
  $('#exp', el).onclick = () => downloadCSV('expenses.csv', [['date', 'title', 'category', 'amount', 'note', 'status'], ...rows.map((r) => [r.expense_date, r.title, r.category || '', r.amount, r.note || '', r.status])]);
}
