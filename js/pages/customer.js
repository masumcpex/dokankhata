import { S, L, can, inEnglish } from '../state.js';
import { html, raw, icon, money, nf, avatar, fdate, on, $, toast, emptyState, confirmBox, downloadCSV, openModal } from '../ui.js';
import { run, rpc, fetchAll } from '../api.js';
import { printStatement, issueReport } from '../printdoc.js';
import { openCustomerForm, openPayment, openCharge, custCodeDialog } from '../forms.js';

export async function render(ctx) {
  const { el } = ctx;
  const id = ctx.params[0];
  const [c, books, entries, sales] = await Promise.all([
    run(S.sb.from('customers').select('*').eq('id', id).eq('shop_id', S.shop.id).maybeSingle()),
    run(S.sb.from('credit_books').select('id,number,title').eq('shop_id', S.shop.id).order('number')),
    fetchAll(() => S.sb.from('credit_entries').select('*, sales(invoice_no)').eq('shop_id', S.shop.id).eq('customer_id', id).order('created_at', { ascending: true })),
    run(S.sb.from('sales').select('id,invoice_no,sale_type,total,paid,due,status,sale_date,created_at').eq('shop_id', S.shop.id).eq('customer_id', id).order('created_at', { ascending: false }).limit(50)),
  ]);
  if (!ctx.alive()) return;
  const sids = [...new Set(entries.filter((e) => e.sale_id).map((e) => e.sale_id))];
  const items = {};
  for (let i = 0; i < sids.length; i += 40) {
    const rows = await run(S.sb.from('sale_items').select('sale_id,name,unit,qty,unit_price,line_total').eq('shop_id', S.shop.id).in('sale_id', sids.slice(i, i + 40)));
    (rows || []).forEach((r) => { (items[r.sale_id] = items[r.sale_id] || []).push(r); });
  }
  if (!ctx.alive()) return;
  if (!c) { el.innerHTML = html`<div class="card">${emptyState('users', L('কাস্টমার পাওয়া যায়নি', 'Customer not found'))}</div>`.toString(); return; }
  ctx.title(c.name);
  const book = books.find((b) => b.id === c.book_id);
  const billCount = sales.filter((x) => x.status === 'active').length + entries.filter((e) => e.status === 'active' && !e.sale_id && e.kind !== 'payment' && e.kind !== 'opening').length;
  let run_ = 0;
  const ledger = entries.map((e) => { if (e.status === 'active') run_ += (e.kind === 'charge' || e.kind === 'opening' ? 1 : e.kind === 'payment' ? -1 : 0) * Number(e.amount); return { ...e, bal: run_ }; });
  const portalUrl = () => new URL('portal.html', location.href).href.split('#')[0] + '?t=' + c.portal_token;
  const sh = S.shop;

  const bkBadge = book ? html`<span class="bk-big">BOOK ${String(book.number).padStart(2, '0')}</span>` : '';
  const canPortal = can('customerEdit');
  const qty = (x) => nf(x, 3);
  const rowHtml = (e) => {
    const its = e.kind === 'charge' && e.sale_id ? items[e.sale_id] || [] : [];
    const label = e.kind === 'opening' ? html`<span class="badge">${L('পুরোনো বাকি (Opening)', 'Opening balance')}</span>`
      : e.kind === 'cash' ? html`<span class="badge ok">${L('নগদ', 'Cash')}</span>` : e.kind === 'online_qr' ? html`<span class="badge">${L('অনলাইন / QR', 'Online / QR')}</span>`
      : e.kind === 'payment' ? html`<span class="badge ok">${L('জমা', 'Payment')}</span>` : e.sales ? '' : html`<span class="badge warn">${L('বাকি', 'Credit')}</span>`;
    return html`<tr class="${e.status === 'void' ? 'void' : ''}"><td data-l="" class="sm nowrap">${fdate(e.entry_date)}</td>
      <td data-l="">${e.sales && e.kind === 'charge' ? html`<a href="#/bills/${e.sale_id}" class="bold">${e.sales.invoice_no}</a>` : e.sales ? html`<span class="muted sm">${e.sales.invoice_no} · ${L('বিলের সাথে জমা', 'paid with bill')}</span>` : label}${e.kind === 'cash' || e.kind === 'online_qr' ? html` ${money(e.amount)}` : ''}${e.note && !e.sales ? html` <span class="muted sm">· ${e.note}</span>` : ''}${e.status === 'void' ? html` <span class="badge bad">${L('বাতিল', 'Void')}</span><span class="muted xs"> ${e.void_reason || ''}</span>` : ''}
        ${its.length ? html`<div class="bill-items">${its.map((x) => html`<div class="bi"><span class="truncate">${x.name}</span><span class="muted">${qty(x.qty)} ${x.unit} × ${nf(x.unit_price, 2)}</span><b>${nf(x.line_total, 2)}</b></div>`)}</div>` : ''}</td>
      <td class="r num ${e.kind === 'charge' ? 'due' : ''}" data-l="${L('বাকি', 'Charge')}">${e.kind === 'charge' || e.kind === 'opening' ? money(e.amount) : ''}</td>
      <td class="r num ${e.kind === 'payment' ? 'clear' : ''}" data-l="${L('জমা', 'Paid')}">${e.kind === 'payment' ? money(e.amount) : ''}</td>
      <td class="r num ledger-bal" data-l="${L('ব্যালেন্স', 'Bal')}">${e.status === 'active' ? money(e.bal) : ''}</td>
      <td class="r no-print">${e.status === 'active' && !e.sale_id && can('credit') ? html`<button class="btn btn-ghost btn-sm" data-void="${e.id}">${can('void') ? L('বাতিল', 'Cancel') : L('ফেরত', 'Undo')}</button>` : ''}${e.status === 'active' && e.kind === 'charge' && !e.sale_id && S.role === 'owner' ? html`<button class="btn btn-ghost btn-sm" data-open="${e.id}" title="${L('পুরোনো বাকি হিসেবে চিহ্নিত করুন', 'Mark as opening balance')}">Opening</button>` : ''}${S.role === 'owner' && !e.sale_id ? html`<button class="btn btn-ghost btn-sm text-danger" data-purge="${e.id}">${L('ডিলিট', 'Delete')}</button>` : ''}</td></tr>`;
  };
  const drawLedger = () => {
    const f = q('#df').value, t = q('#dt').value;
    const rows = [...ledger].filter((e) => (!f || e.entry_date >= f) && (!t || e.entry_date <= t)).reverse();
    q('#lbody').innerHTML = rows.length ? html`<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('তারিখ', 'Date')}</th><th>${L('বিবরণ', 'Details')}</th><th class="r">${L('বাকি', 'Charge')}</th><th class="r">${L('জমা', 'Paid')}</th><th class="r">${L('ব্যালেন্স', 'Balance')}</th><th class="no-print"></th></tr></thead><tbody>${rows.map(rowHtml)}</tbody></table></div>`.toString() : emptyState('book', L('কোনো লেনদেন নেই', 'No transactions')).toString();
    return rows;
  };
  const q = (x) => $(x, el);

  el.innerHTML = html`<div class="stack">
    <div class="page-head no-print"><div class="row" style="align-items:center;min-width:0"><a class="btn btn-ghost btn-icon" href="#/credit" aria-label="${L('পিছনে', 'Back')}">${icon('back')}</a>${avatar(c.name, c.photo_url, 'md round')}<div style="min-width:0"><div class="row wrap" style="gap:8px;align-items:center"><h1>${c.name}</h1>${bkBadge}</div>
      <div class="sub">${c.phone ? html`<a class="phone-chip" href="tel:${c.phone}">${icon('phone', 'i-sm')} ${c.phone}</a>` : ''}${c.occupation ? html` <span>${c.occupation}</span>` : ''}${c.address ? html` <span>· ${c.address}</span>` : ''}</div>
      ${c.foreman_name ? html`<div class="sub">${L('ফোরম্যান: ', 'Foreman: ')}<b>${c.foreman_name}</b>${c.foreman_phone ? html` · <a href="tel:${c.foreman_phone}">${c.foreman_phone}</a>` : ''}</div>` : ''}</div></div>
      <div class="actions">${can('credit') ? html`<button class="btn btn-accent" id="chg">${icon('plus', 'i-sm')} ${L('বাকি যোগ', 'Add credit')}</button><button class="btn btn-primary" id="pay" ${c.balance <= 0 ? 'disabled' : ''}>${icon('wallet', 'i-sm')} ${L('টাকা জমা', 'Payment')}</button>` : ''}
        ${can('customerEdit') ? html`<button class="btn btn-outline btn-icon" id="edit" aria-label="${L('সম্পাদনা', 'Edit')}">${icon('edit')}</button>` : ''}
        <div class="menu-wrap"><button class="btn btn-outline btn-icon" id="more" aria-label="${L('আরও', 'More')}" aria-haspopup="true">${icon('more')}</button>
          <div class="menu" id="menu" hidden>
            ${canPortal ? html`<div class="menu-h">${L('কাস্টমার লিংক', 'Customer link')}${c.portal_enabled === false ? html` · <span class="due">${L('বন্ধ', 'off')}</span>` : ''}</div>
              <button data-m="copy">${icon('copy', 'i-sm')} ${L('লিংক কপি', 'Copy link')}</button>
              <button data-m="wa">${icon('share', 'i-sm')} WhatsApp</button>
              <button data-m="regen">${icon('refresh', 'i-sm')} ${L('নতুন লিংক', 'Regenerate')}</button>
              <button data-m="gcode">${icon('shield', 'i-sm')} ${L('Google কোড (২৪ ঘণ্টা)', 'Google code (24h)')}</button>
              <button data-m="toggle">${icon('shield', 'i-sm')} ${c.portal_enabled === false ? L('লিংক চালু করুন', 'Enable link') : L('লিংক বন্ধ করুন', 'Disable link')}</button><hr>` : ''}
            ${can('credit') && S.role !== 'staff' ? html`<button data-m="open">${icon('book', 'i-sm')} ${L('পুরোনো বাকি (Opening) যোগ', 'Add opening balance')}</button>` : ''}
            <button data-m="pdf">${icon('print', 'i-sm')} ${L('স্টেটমেন্ট PDF', 'Statement PDF')}</button>
            <button data-m="csv">${icon('download', 'i-sm')} CSV</button>
            ${can('customerEdit') ? html`<hr><button data-m="del" class="danger">${icon('trash', 'i-sm')} ${L('কাস্টমার মুছুন', 'Delete customer')}</button>` : ''}</div></div></div></div>

    <div class="stats no-print">
      <div class="card stat"><div class="label">${L('বর্তমান বাকি', 'Current due')}</div><div class="value ${c.balance > 0 ? 'due' : 'clear'}">${money(c.balance)}</div></div>
      <div class="card stat"><div class="label">${L('মোট কেনাকাটা', 'Total purchases')}</div><div class="value">${money(c.total_purchase)}</div></div>
      <div class="card stat"><div class="label">${L('মোট পরিশোধ', 'Total paid')}</div><div class="value">${money(c.total_paid)}</div></div>
      <div class="card stat"><div class="label">${L('মোট বিল', 'Total bills')}</div><div class="value">${nf(billCount, 0)}</div></div></div>

    <div class="card pad0 print-area"><div class="print-only" style="padding:0 0 10px"><h2>${sh.name}</h2><div>${[sh.address, sh.phone].filter(Boolean).join(' · ')}</div>
      <p style="margin-top:8px"><b>${L('বাকি খাতার স্টেটমেন্ট', 'Credit statement')}</b> — ${c.name} ${book ? '· BOOK ' + String(book.number).padStart(2, '0') : ''}${c.phone ? ' · ' + c.phone : ''}<br>${L('তারিখ: ', 'Date: ')}${fdate(new Date().toISOString())} · ${L('বর্তমান বাকি: ', 'Current due: ')}<b>${money(c.balance)}</b></p></div>
      <div class="card-head" style="padding:16px 16px 0;flex-wrap:wrap;gap:8px"><h2>${L('লেনদেনের ইতিহাস', 'Transaction history')}</h2>
        <div class="row no-print" style="gap:6px"><input type="date" class="input" id="df" aria-label="${L('থেকে', 'From')}" style="width:auto"><input type="date" class="input" id="dt" aria-label="${L('পর্যন্ত', 'To')}" style="width:auto"></div></div>
      <div id="lbody"></div></div>

    ${sales.some((x) => x.sale_type === 'cash') ? html`<div class="card pad0 no-print"><div class="card-head" style="padding:16px 16px 0"><h2>${L('নগদ বিল', 'Cash bills')}</h2></div><div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>${L('বিল নং', 'Invoice')}</th><th>${L('তারিখ', 'Date')}</th><th class="r">${L('মোট', 'Total')}</th></tr></thead><tbody>
      ${sales.filter((x) => x.sale_type === 'cash').map((x) => html`<tr class="tap ${x.status === 'void' ? 'void' : ''}" data-bill="${x.id}"><td class="bold" data-l="">${x.invoice_no}</td><td class="sm" data-l="">${fdate(x.sale_date)}</td><td class="r num" data-l="${L('মোট', 'Total')}">${money(x.total)}</td></tr>`)}</tbody></table></div></div>` : ''}</div>`.toString();

  let shown = drawLedger();
  q('#df').onchange = () => { shown = drawLedger(); }; q('#dt').onchange = () => { shown = drawLedger(); };
  const menu = q('#menu');
  const placeMenu = () => {
    const wrap = menu.parentElement.getBoundingClientRect();
    const left = Math.min(Math.max(wrap.left, 8), innerWidth - menu.offsetWidth - 8);
    menu.style.right = 'auto';
    menu.style.left = (left - wrap.left) + 'px';
  };
  q('#more').onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; if (!menu.hidden) placeMenu(); };
  const closeMenu = (e) => { if (!menu.hidden && !e.target.closest('.menu-wrap')) menu.hidden = true; };
  document.addEventListener('click', closeMenu);
  const wa = () => `https://wa.me/${(c.phone || '').replace(/\D/g, '').replace(/^0/, '60')}?text=${encodeURIComponent(L(`${sh.name}: আপনার বাকির হিসাব এই লিংকে দেখুন — `, `${sh.name}: view your account here — `) + portalUrl())}`;
  const openingForm = () => {
    const m = openModal({ title: L('পুরোনো বাকি (Opening)', 'Opening balance'), body: html`<p class="muted sm" style="margin-bottom:10px">${L('আগের খাতার বাকি। এটা নতুন বিক্রি বা কেনাকাটা হিসেবে গণনা হবে না, শুধু বর্তমান বাকি বাড়াবে।', 'Dues carried over from before. It is not counted as a new sale or purchase; it only raises the current due.')}</p><label class="field"><span>${L('টাকা (RM)', 'Amount (RM)')}</span><input class="input" id="oamt" inputmode="decimal"></label><label class="field"><span>${L('নোট', 'Note')}</span><input class="input" id="onote" maxlength="200"></label>`, footer: html`<button class="btn btn-ghost" data-close>${L('বন্ধ', 'Close')}</button><button class="btn btn-primary" id="osave">${L('সংরক্ষণ', 'Save')}</button>` });
    $('#osave', m.el).onclick = async (ev) => {
      const v = Number($('#oamt', m.el).value.replace(',', '.'));
      if (!(v > 0)) return toast(L('টাকার পরিমাণ 0 এর বেশি দিন', 'Enter an amount above 0'), { type: 'err' });
      ev.target.disabled = true;
      try { await rpc('add_opening_balance', { p_shop: S.shop.id, p_customer: c.id, p_amount: v, p_note: $('#onote', m.el).value || null, p_date: null }); m.close(); toast(L('পুরোনো বাকি যোগ হয়েছে', 'Opening balance added'), { type: 'ok' }); reload(); } catch (err) { ev.target.disabled = false; toast(err.message, { type: 'err' }); }
    };
  };

  const csvOut = () => downloadCSV(`statement-${c.name}.csv`, [['date', 'details', 'charge', 'payment', 'balance', 'status'], ...[...shown].reverse().map((e) => [e.entry_date, e.sales ? e.sales.invoice_no : e.note || e.kind, e.kind === 'charge' || e.kind === 'opening' ? e.amount : '', e.kind === 'payment' ? e.amount : '', e.status === 'active' ? e.bal : '', e.status])]);
  on(el, 'click', '#menu [data-m]', async (e, b) => {
    menu.hidden = true; const k = b.dataset.m;
    if (k === 'copy') { try { await navigator.clipboard.writeText(portalUrl()); toast(L('লিংক কপি হয়েছে', 'Link copied'), { type: 'ok' }); } catch (err) { toast(portalUrl()); } }
    else if (k === 'wa') window.open(wa(), '_blank', 'noopener');
    else if (k === 'regen') {
      const r = await confirmBox({ title: L('নতুন লিংক বানাবেন?', 'Create a new link?'), message: L('আগের লিংকটি আর কাজ করবে না। কাস্টমারকে নতুন লিংক দিতে হবে।', 'The old link will stop working. You must give the customer the new one.'), danger: true });
      if (!r.ok) return;
      try { await rpc('regenerate_portal_token', { p_shop: S.shop.id, p_customer: c.id }); toast(L('নতুন লিংক তৈরি', 'New link created'), { type: 'ok' }); reload(); } catch (err) { toast(err.message, { type: 'err' }); }
    } else if (k === 'gcode') custCodeDialog(c);
    else if (k === 'toggle') {
      const off = c.portal_enabled !== false;
      const r = await confirmBox({ title: off ? L('লিংক বন্ধ করবেন?', 'Disable the link?') : L('লিংক চালু করবেন?', 'Enable the link?'), message: off ? L('কাস্টমার আর নিজের হিসাব দেখতে পারবেন না।', 'The customer will no longer be able to view their account.') : L('কাস্টমার আবার হিসাব দেখতে পারবেন।', 'The customer can view their account again.'), danger: off });
      if (!r.ok) return;
      try { await rpc('set_portal_enabled', { p_shop: S.shop.id, p_customer: c.id, p_on: !off }); reload(); } catch (err) { toast(err.message, { type: 'err' }); }
    } else if (k === 'open') openingForm();
    else if (k === 'pdf') {
      const pf = q('#df').value, pt = q('#dt').value;
      const reg = await issueReport({ params: { p_shop: S.shop.id, p_kind: 'statement', p_customer: c.id, p_range: pf || pt ? (pf || '') + ' to ' + (pt || '') : 'All time' } });
      inEnglish(() => {
        const asc = [...shown].reverse();
        const detail = (e) => (e.sales ? e.sales.invoice_no : e.kind === 'opening' ? L('পুরোনো বাকি (Opening)', 'Opening balance') : e.kind === 'cash' ? L('নগদ', 'Cash') : e.kind === 'online_qr' ? L('অনলাইন / QR', 'Online / QR') : e.kind === 'payment' ? L('জমা', 'Payment') : L('বাকি', 'Credit')) + (e.note && !e.sales ? ' · ' + e.note : '');
        const rows = asc.map((e) => ({ date: e.entry_date, detail: detail(e), charge: e.kind === 'charge' || e.kind === 'opening' ? Number(e.amount) : 0, pay: e.kind === 'payment' ? Number(e.amount) : 0, bal: e.bal, void: e.status === 'void' }));
        const f = q('#df').value, t = q('#dt').value;
        printStatement({ c: { ...c, book_number: book ? book.number : null }, rows, range: f || t ? (f ? fdate(f) : '') + ' — ' + (t ? fdate(t) : fdate(new Date().toISOString())) : L('সব সময়', 'All time'),
          stats: [{ k: L('বর্তমান বাকি', 'Current due'), v: money(c.balance) }, { k: L('মোট কেনাকাটা', 'Total purchases'), v: money(c.total_purchase) }, { k: L('মোট পরিশোধ', 'Total paid'), v: money(c.total_paid) }, { k: L('মোট বিল', 'Total bills'), v: nf(billCount, 0), s: L('বিল', 'bills') }], reg });
      });
    }
    else if (k === 'csv') csvOut();
    else if (k === 'del') delFn();
  });
  on(el, 'click', '[data-open]', async (e, b) => {
    const r = await confirmBox({ title: L('পুরোনো বাকি হিসেবে চিহ্নিত করবেন?', 'Mark as opening balance?'), message: L('এই এন্ট্রি “মোট কেনাকাটা” ও “মোট বিল” থেকে বাদ যাবে। বর্তমান বাকি একই থাকবে।', 'This entry is removed from Total purchases and Total bills. The current due stays the same.') });
    if (!r.ok) return;
    try { await rpc('mark_entry_opening', { p_shop: S.shop.id, p_entry: b.dataset.open }); toast(L('চিহ্নিত হয়েছে', 'Marked'), { type: 'ok' }); reload(); } catch (err) { toast(err.message, { type: 'err' }); }
  });
  const reload = () => ctx.rerender();
  if (q('#chg')) q('#chg').onclick = () => openCharge({ customer: c, onDone: reload });
  if (q('#pay')) q('#pay').onclick = () => openPayment({ customer: c, onDone: reload });
  const delFn = async () => {
    const bal = Number(c.balance);
    const owes = Math.abs(bal) > 0.004;
    const warn = owes
      ? (bal > 0
        ? L(`সতর্কতা: এই কাস্টমারের ${money(bal)} বাকি আছে। মুছলে এই টাকা মোট বাকির হিসাব থেকে বাদ যাবে। আগে আদায় করে নেওয়াই ভালো।`, `Warning: this customer still owes ${money(bal)}. Deleting removes it from the total due. It is better to collect it first.`)
        : L(`সতর্কতা: এই কাস্টমারের ${money(-bal)} অগ্রিম জমা আছে। মুছলে সেটা হিসাব থেকে বাদ যাবে।`, `Warning: this customer has ${money(-bal)} paid in advance. Deleting removes it from the books.`))
      : '';
    const r = await confirmBox({ title: L(`“${c.name}” কে মুছবেন?`, `Delete “${c.name}”?`), message: (warn ? warn + ' ' : '') + L('কাস্টমার তালিকা থেকে সরে যাবে এবং বুক নম্বরটি খালি হবে। পুরনো বিল ও এন্ট্রি অডিট রেকর্ডে থেকে যাবে।', 'The customer disappears from the lists and the book number becomes free. Past bills and entries stay in the audit history.'), danger: true, confirmText: owes ? L('বুঝেছি, তবুও মুছুন', 'I understand, delete anyway') : L('হ্যাঁ, মুছুন', 'Yes, delete') });
    if (!r.ok) return;
    try { await run(S.sb.from('customers').update({ active: false }).eq('id', c.id)); toast(L('কাস্টমার মোছা হয়েছে', 'Customer deleted'), { type: 'ok' }); ctx.go('credit'); } catch (err) { toast(err.message, { type: 'err' }); }
  };
  if (q('#edit')) q('#edit').onclick = () => openCustomerForm({ customer: c, books, onSaved: reload });
  on(el, 'click', '[data-bill]', (e, tr) => ctx.go('bills/' + tr.dataset.bill));
  on(el, 'click', '[data-void]', async (e, b) => {
    const entry = entries.find((x) => x.id === b.dataset.void);
    const mine = entry.created_by === S.user.id && Date.now() - new Date(entry.created_at).getTime() < 600000;
    const r = await confirmBox({ title: L('এই এন্ট্রি বাতিল করবেন?', 'Cancel this entry?'), message: `${entry.kind === 'charge' ? L('বাকি', 'Credit') : entry.kind === 'cash' ? L('নগদ', 'Cash') : entry.kind === 'online_qr' ? L('অনলাইন', 'Online') : L('জমা', 'Payment')} ${money(entry.amount)} — ${L('কাস্টমারের বাকি আবার ঠিক হয়ে যাবে। অডিট রেকর্ডে থাকবে।', 'The customer’s due is corrected. This is kept in the audit history.')}`, danger: true, reason: can('void') && !mine, confirmText: L('বাতিল করুন', 'Cancel entry') });
    if (!r.ok) return;
    try { await rpc('void_credit_entry', { p_shop: S.shop.id, p_entry: entry.id, p_reason: r.reason || null }); toast(L('এন্ট্রি বাতিল হয়েছে', 'Entry cancelled'), { type: 'ok' }); reload(); } catch (err) { toast(err.message, { type: 'err' }); }
  });
  on(el, 'click', '[data-purge]', async (e, b) => {
    const entry = entries.find((x) => x.id === b.dataset.purge);
    const kindName = entry.kind === 'charge' ? L('বাকি', 'Credit') : entry.kind === 'opening' ? L('পুরোনো বাকি', 'Opening') : entry.kind === 'payment' ? L('জমা', 'Payment') : L('নগদ', 'Cash');
    const r = await confirmBox({ title: L('স্থায়ীভাবে ডিলিট করবেন?', 'Delete permanently?'), message: `${kindName} ${money(entry.amount)} — ` + (entry.status === 'active' ? L('এটি সব হিসাব, ড্যাশবোর্ড ও রেকর্ড থেকে মুছে যাবে এবং কাস্টমারের বাকি নতুন করে ঠিক হবে। ', 'It will be removed from all totals, the dashboard and records, and the customer’s due will be recalculated. ') : L('এটি সব রেকর্ড থেকে মুছে যাবে। ', 'It will be removed from all records. ')) + L('ফেরত আনা যাবে না। ইতিহাস অ্যাক্টিভিটি লগে থাকবে।', 'This cannot be undone. A history entry stays in the Activity log.'), danger: true, confirmText: L('হ্যাঁ, ডিলিট করুন', 'Yes, delete') });
    if (!r.ok) return;
    try { await rpc('purge_credit_entry', { p_shop: S.shop.id, p_entry: entry.id }); toast(L('ডিলিট হয়েছে', 'Deleted'), { type: 'ok' }); reload(); } catch (err) { toast(err.message, { type: 'err' }); }
  });
  return () => document.removeEventListener('click', closeMenu);
}
