import { S, L, can, inEnglish } from '../state.js';
import { html, raw, icon, money, nf, qtyf, unitName, fdate, fdatetime, todayStr, on, $, debounce, toast, busy, emptyState, confirmBox, bookNo } from '../ui.js';
import { run, rpc } from '../api.js';
import { printDoc, pdTable, pdStats, issueReport } from '../printdoc.js';

export async function render(ctx) {
  return ctx.params[0] ? detail(ctx, ctx.params[0]) : list(ctx);
}

async function list(ctx) {
  const { el } = ctx; ctx.title(L('বিলসমূহ', 'Bills'));
  const today = todayStr();
  const f = { from: today, to: today, q: '', type: '', status: 'active' };
  const PAGE = 40; let shown = 0;
  el.innerHTML = html`<div class="stack">
    <div class="page-head"><div><h1>${L('বিলসমূহ', 'Bills')}</h1><div class="sub">${L('পুরোনো বিল সার্চ ও দেখুন', 'Search and open past bills')}</div></div>
      ${can('sell') ? html`<a class="btn btn-primary" href="#/pos">${icon('plus', 'i-sm')} ${L('নতুন বিক্রি', 'New sale')}</a>` : ''}</div>
    <div class="card"><div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
      <div class="field"><label>${L('শুরুর তারিখ', 'From')}</label><input type="date" class="input" id="f-from" value="${f.from}"></div>
      <div class="field"><label>${L('শেষ তারিখ', 'To')}</label><input type="date" class="input" id="f-to" value="${f.to}"></div>
      <div class="field"><label>${L('ধরন', 'Type')}</label><select class="select" id="f-type"><option value="">${L('সব', 'All')}</option><option value="cash">${L('নগদ', 'Cash')}</option><option value="credit">${L('বাকি', 'Credit')}</option></select></div>
      <div class="field"><label>${L('অবস্থা', 'Status')}</label><select class="select" id="f-status"><option value="active">${L('চালু বিল', 'Active')}</option><option value="void">${L('বাতিল', 'Cancelled')}</option><option value="">${L('সব', 'All')}</option></select></div>
      <div class="field" style="grid-column:1/-1"><label>${L('সার্চ (বিল নম্বর বা কাস্টমারের নাম)', 'Search (invoice no. or customer)')}</label><div class="search">${icon('search')}<input class="input" id="f-q" autocomplete="off"></div></div></div>
      <div class="row wrap" style="margin-top:12px;gap:8px"><button class="chip" data-p="today">${L('আজ', 'Today')}</button><button class="chip" data-p="week">${L('গত 7 দিন', 'Last 7 days')}</button><button class="chip" data-p="month">${L('এই মাস', 'This month')}</button></div></div>
    <div class="stats" id="sum"></div>
    <div class="card pad0" id="list"></div><div class="center" id="more"></div></div>`.toString();
  const addD = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

  const build = (ids) => {
    let q = S.sb.from('sales').select('id,invoice_no,sale_type,total,paid,due,status,sale_date,created_at,customer_id,customers(name)', { count: 'exact' })
      .eq('shop_id', S.shop.id).gte('sale_date', f.from).lte('sale_date', f.to).order('created_at', { ascending: false });
    if (f.type) q = q.eq('sale_type', f.type);
    if (f.status) q = q.eq('status', f.status);
    const term = f.q.trim().replace(/[,()*%]/g, ' ').trim();
    if (term) q = q.or(`invoice_no.ilike.*${term}*` + (ids.length ? `,customer_id.in.(${ids.join(',')})` : ''));
    return q;
  };
  const custIds = async () => {
    const term = f.q.trim().replace(/[,()*%]/g, ' ').trim();
    if (!term) return [];
    return (await run(S.sb.from('customers').select('id').eq('shop_id', S.shop.id).ilike('name', `%${term}%`).limit(60))).map((c) => c.id);
  };
  const row = (s) => html`<tr class="tap ${s.status === 'void' ? 'void' : ''}" data-id="${s.id}">
    <td data-l="" class="bold">${s.invoice_no}</td><td data-l="${L('সময়', 'When')}" class="muted sm">${fdatetime(s.created_at)}</td>
    <td data-l="${L('কাস্টমার', 'Customer')}">${s.customers ? s.customers.name : html`<span class="muted">${L('সাধারণ বিক্রি', 'Walk-in')}</span>`}</td>
    <td data-l=""><span class="badge ${s.sale_type === 'credit' ? 'warn' : 'ok'}">${s.sale_type === 'credit' ? L('বাকি', 'Credit') : L('নগদ', 'Cash')}</span>${s.status === 'void' ? html` <span class="badge bad">${L('বাতিল', 'Void')}</span>` : ''}</td>
    <td class="r bold num" data-l="">${money(s.total)}</td><td class="r num ${s.due > 0 ? 'due' : 'muted'}" data-l="${L('বাকি', 'Due')}">${money(s.due)}</td></tr>`;

  let rowsHtml = '';
  const load = async (more = false) => {
    const box = $('#list', el);
    if (!more) { shown = 0; rowsHtml = ''; box.innerHTML = '<div class="loading"><div class="spinner"></div></div>'; }
    try {
      const ids = await custIds();
      const { data, error, count } = await build(ids).range(shown, shown + PAGE - 1);
      if (error) throw error;
      if (!ctx.alive()) return;
      shown += data.length;
      rowsHtml += html`${data.map(row)}`.toString();
      box.innerHTML = shown ? html`<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('বিল নং', 'Invoice')}</th><th>${L('সময়', 'Time')}</th><th>${L('কাস্টমার', 'Customer')}</th><th>${L('ধরন', 'Type')}</th><th class="r">${L('মোট', 'Total')}</th><th class="r">${L('বাকি', 'Due')}</th></tr></thead><tbody>${raw(rowsHtml)}</tbody></table></div>`.toString() : emptyState('file', L('এই সময়ে কোনো বিল নেই', 'No bills in this period')).toString();
      $('#more', el).innerHTML = shown < (count || 0) ? html`<button class="btn btn-outline" id="more-btn">${L('আরও দেখুন', 'Load more')}</button>`.toString() : '';
    } catch (e) { box.innerHTML = html`<div class="err-box" style="margin:14px">${e.message || e}</div>`.toString(); }
  };
  const summary = async () => {
    try {
      const ids = await custIds();
      const { data } = await build(ids).range(0, 1999);
      const act = (data || []).filter((r) => r.status === 'active');
      $('#sum', el).innerHTML = html`<div class="card stat"><div class="label">${L('মোট বিল', 'Bills')}</div><div class="value">${nf(act.length, 0)}</div></div>
        <div class="card stat"><div class="label">${L('মোট বিক্রি', 'Total sales')}</div><div class="value">${money(act.reduce((a, r) => a + Number(r.total), 0))}</div></div>
        <div class="card stat"><div class="label">${L('নগদ বিক্রি', 'Cash sales')}</div><div class="value">${money(act.filter((r) => r.sale_type === 'cash').reduce((a, r) => a + Number(r.total), 0))}</div></div>
        <div class="card stat"><div class="label">${L('বাকিতে', 'On credit')}</div><div class="value">${money(act.reduce((a, r) => a + Number(r.due), 0))}</div></div>`.toString();
    } catch (e) { }
  };
  const refresh = () => { load(); summary(); };
  const bind = (id, key, ev = 'change') => { $(id, el).addEventListener(ev, (e) => { f[key] = e.target.value; refresh(); }); };
  bind('#f-from', 'from'); bind('#f-to', 'to'); bind('#f-type', 'type'); bind('#f-status', 'status');
  $('#f-q', el).addEventListener('input', debounce((e) => { f.q = e.target.value; refresh(); }, 300));
  on(el, 'click', '[data-p]', (e, b) => {
    const t = todayStr(); f.to = t; f.from = b.dataset.p === 'today' ? t : b.dataset.p === 'week' ? addD(t, -6) : t.slice(0, 8) + '01';
    $('#f-from', el).value = f.from; $('#f-to', el).value = f.to; refresh();
  });
  on(el, 'click', 'tr[data-id]', (e, tr) => ctx.go('bills/' + tr.dataset.id));
  on(el, 'click', '#more-btn', () => load(true));
  refresh();
}

async function detail(ctx, id) {
  const { el } = ctx;
  const [s, members] = await Promise.all([
    run(S.sb.from('sales').select('*, sale_items(*), customers(id,name,phone,book_id)').eq('id', id).eq('shop_id', S.shop.id).maybeSingle()),
    run(S.sb.from('shop_members').select('user_id,display_name').eq('shop_id', S.shop.id)),
  ]);
  if (!ctx.alive()) return;
  if (!s) { el.innerHTML = html`<div class="card">${emptyState('file', L('বিলটি পাওয়া যায়নি', 'Bill not found'))}</div>`.toString(); return; }
  ctx.title(s.invoice_no);
  const who = (members.find((m) => m.user_id === s.created_by) || {}).display_name;
  const items = [...s.sale_items].sort((a, b) => a.name.localeCompare(b.name));
  const sh = S.shop;
  el.innerHTML = html`<div class="stack">
    <div class="page-head no-print"><div class="row"><a class="btn btn-ghost btn-icon" href="#/bills" aria-label="${L('পিছনে', 'Back')}">${icon('back')}</a><div><h1>${s.invoice_no}</h1><div class="sub">${fdatetime(s.created_at)}${who ? ' · ' + who : ''}</div></div></div>
      <div class="actions"><button class="btn btn-primary" id="print">${icon('print', 'i-sm')} ${L('প্রিন্ট / PDF', 'Print / PDF')}</button>
        ${can('sell') ? html`<a class="btn btn-outline" href="#/pos">${icon('plus', 'i-sm')} ${L('নতুন বিক্রি', 'New sale')}</a>` : ''}
        ${can('void') && s.status === 'active' ? html`<button class="btn btn-soft-danger" id="void">${L('বিল বাতিল', 'Cancel bill')}</button>` : ''}</div></div>
    ${s.status === 'void' ? html`<div class="err-box no-print"><b>${L('এই বিল বাতিল করা হয়েছে', 'This bill is cancelled')}</b> — ${s.void_reason || ''}</div>` : ''}
    <div class="invoice-scroll"><div class="invoice print-area">
      <div class="row between" style="align-items:flex-start;gap:14px"><div><h2>${sh.name}</h2><div style="color:#555;font-size:.9rem">${[sh.address, sh.phone].filter(Boolean).join(' · ')}</div></div>
        <div class="right"><b style="font-size:1.05rem">${L('ইনভয়েস', 'INVOICE')}</b><div>${s.invoice_no}</div><div style="color:#555;font-size:.88rem">${fdate(s.sale_date)}</div>${s.status === 'void' ? html`<div style="margin-top:6px"><span class="stamp">${L('বাতিল', 'VOID')}</span></div>` : ''}</div></div>
      <div style="margin-top:12px;font-size:.92rem"><span style="color:#555">${L('কাস্টমার: ', 'Customer: ')}</span><b>${s.customers ? s.customers.name : L('সাধারণ বিক্রি', 'Walk-in')}</b>${s.customers && s.customers.phone ? ' · ' + s.customers.phone : ''}
        · <span class="badge" style="color:#111">${s.sale_type === 'credit' ? L('বাকি', 'Credit') : L('নগদ', 'Cash')}</span></div>
      <table><thead><tr><th>#</th><th>${L('পণ্য', 'Item')}</th><th class="r">${L('পরিমাণ', 'Qty')}</th><th class="r">${L('দাম', 'Rate')}</th><th class="r">${L('মোট', 'Amount')}</th></tr></thead>
        <tbody>${items.map((i, n) => html`<tr><td>${nf(n + 1, 0)}</td><td>${i.name}</td><td class="r">${qtyf(i.qty)} ${unitName(i.unit)}</td><td class="r">${money(i.unit_price)}</td><td class="r">${money(i.line_total)}</td></tr>`)}</tbody></table>
      <div class="tot"><span>${L('সাব-টোটাল', 'Subtotal')}</span><span>${money(s.subtotal)}</span></div>
      ${Number(s.discount) > 0 ? html`<div class="tot"><span>${L('ছাড়', 'Discount')}</span><span>− ${money(s.discount)}</span></div>` : ''}
      <div class="tot g"><span>${L('সর্বমোট', 'Total')}</span><span>${money(s.total)}</span></div>
      <div class="tot"><span>${L('পরিশোধ', 'Paid')}</span><span>${money(s.paid)}</span></div>
      ${Number(s.due) > 0 ? html`<div class="tot" style="font-weight:700;color:#b23a2b"><span>${L('বাকি', 'Due')}</span><span>${money(s.due)}</span></div>` : ''}
      ${s.note ? html`<p style="margin-top:10px;color:#555;font-size:.88rem">${L('নোট: ', 'Note: ')}${s.note}</p>` : ''}
      <p style="margin-top:18px;text-align:center;color:#555;font-size:.88rem">${sh.invoice_footer || L('ধন্যবাদ, আবার আসবেন', 'Thank you, visit again')}</p>
    </div></div>
    ${s.customers ? html`<div class="no-print center"><a class="btn btn-outline" href="#/customer/${s.customers.id}">${icon('book', 'i-sm')} ${L('কাস্টমারের বাকি খাতা', 'Customer credit book')}</a></div>` : ''}</div>`.toString();
  $('#print', el).onclick = (ev) => busy(ev.currentTarget, async () => {
    const reg = await issueReport({ params: { p_shop: S.shop.id, p_kind: 'invoice', p_ref: s.invoice_no } });
    inEnglish(() => {
      const tot = (k, v, cls = '') => `<p class="${cls}"><span>${k}</span><span>${v}</span></p>`;
      const body = pdTable([{ h: '#' }, { h: L('পণ্য', 'Item') }, { h: L('পরিমাণ', 'Qty'), r: 1 }, { h: L('দাম', 'Rate'), r: 1 }, { h: L('মোট', 'Amount'), r: 1, b: 1 }],
        items.map((i, n) => [nf(n + 1, 0), i.name, qtyf(i.qty) + ' ' + unitName(i.unit), money(i.unit_price), money(i.line_total)]))
        + `<div class="pd-total"><div>${tot(L('সাব-টোটাল', 'Subtotal'), money(s.subtotal))}${Number(s.discount) > 0 ? tot(L('ছাড়', 'Discount'), '− ' + money(s.discount)) : ''}${tot(L('সর্বমোট', 'Total'), money(s.total), 'g')}${tot(L('পরিশোধ', 'Paid'), money(s.paid))}${Number(s.due) > 0 ? tot(L('বাকি', 'Due'), money(s.due), 'due') : ''}</div></div>`
        + (s.note ? `<p class="pd-note">${L('নোট: ', 'Note: ')}${s.note.replace(/[<>&]/g, '')}</p>` : '')
        + `<p class="pd-thanks">${(sh.invoice_footer || L('ধন্যবাদ, আবার আসবেন', 'Thank you, visit again')).replace(/[<>&]/g, '')}</p>`;
      printDoc({ label: L('ইনভয়েস', 'Invoice'), title: s.invoice_no, range: fdate(s.sale_date) + (s.status === 'void' ? ' · ' + L('বাতিল', 'CANCELLED') : ''), party: s.sale_type === 'credit' ? L('বাকি বিল', 'Credit sale') : L('নগদ বিল', 'Cash sale'), partyName: s.customers ? s.customers.name : L('সাধারণ বিক্রি', 'Walk-in customer'), partySub: s.customers && s.customers.phone ? s.customers.phone : '', body, id: s.invoice_no, reg });
    });
  });
  const v = $('#void', el);
  if (v) v.onclick = async () => {
    const r = await confirmBox({ title: L('বিল বাতিল করবেন?', 'Cancel this bill?'), message: L('পণ্যের স্টক ফিরে আসবে এবং কাস্টমারের বাকি থেকে এই বিলের হিসাব কমে যাবে। এটি অডিট রেকর্ডে থাকবে।', 'Stock will be restored and the customer’s due adjusted. This is kept in the audit history.'), confirmText: L('বাতিল করুন', 'Cancel bill'), danger: true, reason: true });
    if (!r.ok) return;
    await busy(v, async () => {
      try { await rpc('void_sale', { p_shop: S.shop.id, p_sale: s.id, p_reason: r.reason }); toast(L('বিল বাতিল হয়েছে', 'Bill cancelled'), { type: 'ok' }); ctx.rerender(); }
      catch (e) { toast(e.message, { type: 'err' }); }
    });
  };
}
