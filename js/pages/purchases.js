import { S, L, can } from '../state.js';
import { html, raw, icon, money, nf, qtyf, unitName, toNum, r2, fdate, todayStr, monthStart, on, $, $$, toast, busy, emptyState, confirmBox, openModal, downloadCSV } from '../ui.js';
import { run, rpc, fetchAll } from '../api.js';

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('কেনাকাটা', 'Purchases'));
  const qs = new URLSearchParams(location.hash.split('?')[1] || '');
  const f = { from: monthStart(todayStr()), to: todayStr() };
  let products = [], suppliers = [];
  [products, suppliers] = await Promise.all([
    run(S.sb.from('products').select('id,name,unit,buy_price').eq('shop_id', S.shop.id).eq('active', true).order('name')),
    run(S.sb.from('suppliers').select('*').eq('shop_id', S.shop.id).order('name')),
  ]);
  if (!ctx.alive()) return;

  el.innerHTML = html`<div class="stack"><div class="page-head"><div><h1>${L('কেনাকাটা', 'Purchases')}</h1><div class="sub">${L('বাজার থেকে কেনা পণ্য — কিনলে স্টক নিজে থেকেই বাড়ে', 'Goods bought from the market — stock rises automatically')}</div></div>
    <div class="actions"><button class="btn btn-outline btn-sm" id="exp">${icon('download', 'i-sm')} CSV</button><button class="btn btn-primary" id="new">${icon('plus', 'i-sm')} ${L('নতুন কেনাকাটা', 'New purchase')}</button></div></div>
    <div class="card"><div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><div class="field"><label>${L('শুরুর তারিখ', 'From')}</label><input type="date" class="input" id="f-from" value="${f.from}"></div><div class="field"><label>${L('শেষ তারিখ', 'To')}</label><input type="date" class="input" id="f-to" value="${f.to}"></div></div></div>
    <div class="stats" id="sum"></div><div class="card pad0" id="list"></div></div>`.toString();

  let rows = [];
  const load = async () => {
    rows = await run(S.sb.from('purchases').select('*, purchase_items(*)').eq('shop_id', S.shop.id).gte('purchase_date', f.from).lte('purchase_date', f.to).order('created_at', { ascending: false }).limit(500));
    const act = rows.filter((r) => r.status === 'active');
    $('#sum', el).innerHTML = html`<div class="card stat"><div class="label">${L('মোট কেনাকাটা', 'Total purchased')}</div><div class="value">${money(act.reduce((a, r) => a + Number(r.total), 0))}</div><div class="hint">${L(`${nf(act.length, 0)}টি ইনভয়েস`, `${nf(act.length, 0)} invoices`)}</div></div>
      <div class="card stat"><div class="label">${L('পরিশোধ', 'Paid')}</div><div class="value">${money(act.reduce((a, r) => a + Number(r.paid), 0))}</div></div>
      <div class="card stat"><div class="label">${L('বাকি (সাপ্লায়ারকে)', 'Owed to suppliers')}</div><div class="value ${act.some((r) => r.total > r.paid) ? 'due' : ''}">${money(act.reduce((a, r) => a + Number(r.total) - Number(r.paid), 0))}</div></div>`.toString();
    $('#list', el).innerHTML = rows.length ? html`<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('ইনভয়েস', 'Invoice')}</th><th>${L('তারিখ', 'Date')}</th><th>${L('সাপ্লায়ার', 'Supplier')}</th><th class="r">${L('মোট', 'Total')}</th><th class="r">${L('পরিশোধ', 'Paid')}</th></tr></thead><tbody>
      ${rows.map((p) => html`<tr class="tap ${p.status === 'void' ? 'void' : ''}" data-id="${p.id}"><td class="bold" data-l="">${p.invoice_no}${p.status === 'void' ? html` <span class="badge bad">${L('বাতিল', 'Void')}</span>` : ''}</td><td class="sm" data-l="">${fdate(p.purchase_date)}</td><td data-l="">${p.supplier_name || html`<span class="muted">—</span>`}</td><td class="r num bold" data-l="${L('মোট', 'Total')}">${money(p.total)}</td><td class="r num" data-l="${L('পরিশোধ', 'Paid')}">${money(p.paid)}</td></tr>`)}</tbody></table></div>`.toString()
      : emptyState('truck', L('এই সময়ে কোনো কেনাকাটা নেই', 'No purchases in this period')).toString();
  };
  await load();
  $('#f-from', el).onchange = (e) => { f.from = e.target.value; load(); };
  $('#f-to', el).onchange = (e) => { f.to = e.target.value; load(); };

  on(el, 'click', 'tr[data-id]', (e, tr) => {
    const p = rows.find((x) => x.id === tr.dataset.id);
    const m = openModal({ title: p.invoice_no, wide: true,
      body: html`<div class="stack" style="gap:12px"><div class="muted sm">${fdate(p.purchase_date)} · ${p.supplier_name || L('সাপ্লায়ার নেই', 'No supplier')}${p.supplier_phone ? ' · ' + p.supplier_phone : ''}</div>
        ${p.status === 'void' ? html`<div class="err-box"><b>${L('বাতিল', 'Cancelled')}</b> — ${p.void_reason || ''}</div>` : ''}
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('পণ্য', 'Item')}</th><th class="r">${L('পরিমাণ', 'Qty')}</th><th class="r">${L('দর', 'Rate')}</th><th class="r">${L('মোট', 'Amount')}</th></tr></thead><tbody>${p.purchase_items.map((i) => html`<tr><td>${i.name}</td><td class="r num">${qtyf(i.qty)} ${unitName(i.unit)}</td><td class="r num">${money(i.unit_cost)}</td><td class="r num">${money(i.line_total)}</td></tr>`)}</tbody></table></div>
        <div class="totals"><div class="line grand"><span>${L('মোট', 'Total')}</span><span class="num">${money(p.total)}</span></div><div class="line"><span class="muted">${L('পরিশোধ', 'Paid')}</span><span class="num">${money(p.paid)}</span></div></div>${p.note ? html`<p class="muted sm">${p.note}</p>` : ''}</div>`,
      footer: html`${can('void') && p.status === 'active' ? html`<button class="btn btn-soft-danger" id="pv" style="margin-right:auto">${L('বাতিল করুন', 'Cancel purchase')}</button>` : ''}<button class="btn btn-outline" data-close>${L('বন্ধ', 'Close')}</button>`,
      onMount: (mm) => { const b = $('#pv', mm); if (b) b.onclick = async () => {
        const r = await confirmBox({ title: L('কেনাকাটা বাতিল করবেন?', 'Cancel this purchase?'), message: L('কেনা পণ্যের স্টক আবার কমে যাবে। অডিট রেকর্ডে থাকবে।', 'The stock added by this purchase will be removed. Kept in the audit history.'), danger: true, reason: true, confirmText: L('বাতিল করুন', 'Cancel purchase') });
        if (!r.ok) return;
        try { await rpc('void_purchase', { p_shop: S.shop.id, p_purchase: p.id, p_reason: r.reason }); m.close(); toast(L('বাতিল হয়েছে', 'Cancelled'), { type: 'ok' }); load(); } catch (e) { toast(e.message, { type: 'err' }); }
      }; } });
  });

  const newPurchase = () => {
    const lines = [{ pid: '', qty: '', cost: '' }];
    const total = () => r2(lines.reduce((a, l) => a + toNum(l.qty) * toNum(l.cost), 0));
    const m = openModal({ title: L('নতুন কেনাকাটা', 'New purchase'), wide: true,
      body: html`<div class="stack" style="gap:14px">
        <div class="form-grid"><div class="field"><label>${L('সাপ্লায়ার', 'Supplier')}</label><select class="select" id="sup"><option value="">${L('— নেই / অজানা —', '— None —')}</option>${suppliers.map((s) => html`<option value="${s.id}">${s.name}</option>`)}<option value="__new">${L('+ নতুন সাপ্লায়ার', '+ New supplier')}</option></select></div>
          <div class="field"><label>${L('তারিখ', 'Date')}</label><input type="date" class="input" id="pd" value="${todayStr()}" max="${todayStr()}"></div>
          <div class="field hidden" id="sn-w"><label>${L('সাপ্লায়ারের নাম', 'Supplier name')}</label><input class="input" id="sn" maxlength="100"></div><div class="field hidden" id="sp-w"><label>${L('মোবাইল', 'Phone')}</label><input class="input" id="sph" inputmode="tel"></div></div>
        <div id="lines"></div><button class="btn btn-outline btn-sm" id="addl" style="align-self:flex-start">${icon('plus', 'i-sm')} ${L('আরেকটি পণ্য', 'Add item')}</button>
        <div class="form-grid"><div class="field"><label>${L('এখন পরিশোধ করেছেন', 'Paid now')}</label><input class="input" id="paid" inputmode="decimal" placeholder="${L('খালি রাখলে পুরো টাকা', 'Empty = full amount')}"></div><div class="field"><label>${L('নোট', 'Note')}</label><input class="input" id="pn" maxlength="200"></div></div>
        <div class="totals"><div class="line grand"><span>${L('মোট', 'Total')}</span><span class="num" id="gt">${money(0)}</span></div></div><div class="err-box hidden" id="perr"></div></div>`,
      footer: html`<button class="btn btn-outline" data-close>${L('বাতিল', 'Cancel')}</button><button class="btn btn-primary" id="psave">${L('সংরক্ষণ', 'Save')}</button>`,
      onMount: (mm) => {
        const drawLines = () => {
          $('#lines', mm).innerHTML = html`${lines.map((l, i) => html`<div class="card flat" style="padding:10px;margin-bottom:8px" data-i="${i}"><div class="form-grid" style="grid-template-columns:minmax(0,2fr) repeat(2,minmax(0,1fr)) auto;align-items:end;gap:8px">
            <div class="field"><label>${L('পণ্য', 'Product')}</label><select class="select" data-f="pid"><option value="">${L('— বাছুন —', '— Choose —')}</option>${products.map((p) => html`<option value="${p.id}" ${p.id === l.pid ? 'selected' : ''}>${p.name} (${unitName(p.unit)})</option>`)}</select></div>
            <div class="field"><label>${L('পরিমাণ', 'Qty')}</label><input class="input" inputmode="decimal" data-f="qty" value="${l.qty}"></div>
            <div class="field"><label>${L('দর (প্রতি ইউনিট)', 'Unit cost')}</label><input class="input" inputmode="decimal" data-f="cost" value="${l.cost}"></div>
            <button class="btn btn-ghost btn-icon" data-rm="${i}" aria-label="${L('সরান', 'Remove')}">${icon('trash', 'i-sm')}</button></div></div>`)}`.toString();
        };
        drawLines();
        const upd = () => { $('#gt', mm).textContent = money(total()); };
        $('#sup', mm).onchange = (e) => { const n = e.target.value === '__new'; $('#sn-w', mm).classList.toggle('hidden', !n); $('#sp-w', mm).classList.toggle('hidden', !n); };
        $('#addl', mm).onclick = () => { lines.push({ pid: '', qty: '', cost: '' }); drawLines(); };
        on(mm, 'click', '[data-rm]', (e, b) => { if (lines.length > 1) { lines.splice(+b.dataset.rm, 1); drawLines(); upd(); } });
        mm.addEventListener('input', (e) => { const row = e.target.closest('[data-i]'); if (!row || !e.target.dataset.f) return; lines[+row.dataset.i][e.target.dataset.f] = e.target.value; upd(); });
        mm.addEventListener('change', (e) => { const row = e.target.closest('[data-i]'); if (row && e.target.dataset.f === 'pid') { const l = lines[+row.dataset.i]; l.pid = e.target.value; const p = products.find((x) => x.id === l.pid); if (p && !toNum(l.cost) && can('seeCost')) l.cost = p.buy_price || ''; drawLines(); upd(); } });
        $('#psave', mm).onclick = (ev) => busy(ev.currentTarget, async () => {
          const fail = (t) => { const x = $('#perr', mm); x.textContent = t; x.classList.remove('hidden'); };
          const items = lines.filter((l) => l.pid && toNum(l.qty) > 0).map((l) => ({ product_id: l.pid, qty: toNum(l.qty), unit_cost: toNum(l.cost) }));
          if (!items.length) return fail(L('কমপক্ষে একটি পণ্য ও পরিমাণ দিন', 'Add at least one product with a quantity'));
          try {
            let sup = $('#sup', mm).value, name = null, phone = null;
            if (sup === '__new') {
              name = $('#sn', mm).value.trim(); phone = $('#sph', mm).value.trim() || null;
              if (!name) return fail(L('সাপ্লায়ারের নাম লিখুন', 'Enter the supplier name'));
              const s = (await run(S.sb.from('suppliers').insert({ shop_id: S.shop.id, name, phone }).select())).at(0); sup = s.id; suppliers.push(s);
            }
            const paidTxt = $('#paid', mm).value.trim();
            const r = await rpc('create_purchase', { p_shop: S.shop.id, p_items: items, p_supplier: sup || null, p_supplier_name: null, p_supplier_phone: null, p_paid: paidTxt === '' ? null : toNum(paidTxt), p_note: $('#pn', mm).value.trim() || null, p_date: $('#pd', mm).value || null });
            m.close(); toast(L('কেনাকাটা সংরক্ষিত: ', 'Purchase saved: ') + r.invoice_no, { type: 'ok' }); load();
          } catch (e) { fail(e.message); }
        });
      } });
  };
  $('#new', el).onclick = newPurchase;
  $('#exp', el).onclick = async () => {
    downloadCSV('purchases.csv', [['invoice', 'date', 'supplier', 'item', 'qty', 'unit_cost', 'line_total', 'status'], ...rows.flatMap((p) => p.purchase_items.map((i) => [p.invoice_no, p.purchase_date, p.supplier_name || '', i.name, i.qty, i.unit_cost, i.line_total, p.status]))]);
  };
  if (qs.get('new') === '1') newPurchase();
}
